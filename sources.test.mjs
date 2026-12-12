import test from "node:test";
import assert from "node:assert/strict";
import {
  collect,
  makeJobs,
  normalize,
  parseArgs,
  PRODUCTS,
  recoveryDetails,
} from "./sources.mjs";

test("builds the verified source inputs and bounds each order", () => {
  const jobs = makeJobs({
    query: "travel mug",
    asin: "B012345678",
    video: "dQw4w9WgXcQ",
    domain: "example.org",
    sources: Object.keys(PRODUCTS),
    maxCostMicroUsd: "5000",
  });
  assert.deepEqual(jobs.find((x) => x.key === "amazon-reviews").input, {
    body: { product: "B012345678", limit: 8 },
  });
  assert.deepEqual(jobs.find((x) => x.key === "keywords").input, {
    body: {
      keywords: ["travel mug"],
      language_code: "en",
      location_code: 2840,
    },
  });
  assert.equal(
    jobs.every((x) => x.maxCostMicroUsd === "5000"),
    true,
  );
  assert.equal(
    makeJobs({ query: "x", sources: ["reddit", "reddit"] }).length,
    1,
  );
  assert.throws(
    () => makeJobs({ query: "x", sources: ["amazon-reviews"] }),
    /requires --asin/,
  );
});

test("requires explicit cap for execution and defaults to quote only", async () => {
  assert.throws(
    () => parseArgs(["--query", "x", "--source", "reddit", "--execute"]),
    /requires --max-cost-micro/,
  );
  const options = parseArgs(["--query", "x", "--source", "reddit,youtube"]);
  const fakeClient = {};
  const result = await collect(options, {
    client: fakeClient,
    runPurchases: async (jobs, settings) => {
      assert.equal(settings.execute, false);
      assert.equal(settings.client, fakeClient);
      assert.deepEqual(
        jobs.map((x) => x.key),
        ["reddit", "youtube"],
      );
      return jobs.map((x) => ({ key: x.key, quote: { amount: "900" } }));
    },
  });
  assert.equal(result.quotes.length, 2);
  assert.deepEqual(result.signals, []);
});

test("normalizes distinct evidence and retains source limitations", () => {
  const r = normalize("mug", [
    {
      key: "amazon-reviews",
      result: {
        rows: [
          {
            asin: "B012345678",
            rating: 1,
            text: "The lid leaks.",
            url: "https://amazon.com/dp/B012345678",
          },
        ],
      },
    },
    {
      key: "amazon-product",
      result: {
        data: {
          asin: "B012345678",
          title: "A mug",
          price: "$20",
          bullets: ["Locking lid"],
          url: "https://amazon.com/dp/B012345678",
        },
      },
    },
    {
      key: "etsy",
      result: {
        items: [
          {
            title: "Cup",
            url: "https://etsy.com/listing/1",
            price: 15,
            currency: "USD",
            rating: 4.8,
            reviews: 20,
            shop: "Shop",
          },
        ],
      },
    },
    {
      key: "reddit",
      result: {
        results: [
          {
            title: "Leaks",
            text: "My bag got wet",
            url: "https://reddit.com/r/test/1",
          },
        ],
      },
    },
    {
      key: "meta",
      result: {
        rows: [
          {
            page_name: "Mug brand",
            body: "Leakproof",
            ad_url: "https://facebook.com/ads/library/?id=1",
            link_url: "https://example.com",
          },
        ],
      },
    },
    {
      key: "youtube",
      result: {
        rows: [
          {
            title: "Mug test",
            description: "Testing lids",
            url: "https://youtube.com/watch?v=1",
          },
        ],
      },
    },
    {
      key: "youtube-comments",
      result: {
        rows: [
          {
            text: "This leaked in my bag",
            url: "https://youtube.com/watch?v=1&lc=abc",
          },
        ],
      },
    },
    {
      key: "keywords",
      result: {
        tasks: [
          {
            result: [
              {
                items: [
                  {
                    keyword: "travel mug",
                    keyword_info: { search_volume: 123 },
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  ]);
  assert.deepEqual(r.reviews, [
    {
      text: "The lid leaks.",
      rating: 1,
      product: "B012345678",
      source: "Amazon",
      url: "https://amazon.com/dp/B012345678",
    },
  ]);
  assert.deepEqual(r.keywords, [{ term: "travel mug", volume: 123 }]);
  assert.equal(r.signals.length, 6);
  assert.equal(
    r.signals.find((x) => x.source === "YouTube comments").url,
    "https://youtube.com/watch?v=1&lc=abc",
  );
  assert.match(
    r.signals.find((x) => x.source === "Etsy").text,
    /Shop reviews: 20/,
  );
  assert.equal(
    r.signals.find((x) => x.source === "Meta Ad Library").url,
    "https://facebook.com/ads/library/?id=1",
  );
  assert.ok(r.limitations.some((x) => x.includes("not a negative-only")));
});

test("preserves unrecognized supplier responses and never fabricates rows", () => {
  const r = normalize("x", [
    { key: "reddit", result: { unexpected: "shape" } },
  ]);
  assert.deepEqual(r.signals, []);
  assert.deepEqual(r.unparsed, [
    { key: "reddit", result: { unexpected: "shape" } },
  ]);
  assert.ok(r.limitations.some((x) => x.includes("unrecognized")));
});

test("keeps pending order identity and provider warnings for follow-up", () => {
  const r = normalize("mug", [
    {
      key: "youtube-comments",
      result: {
        output: {
          rows: [
            { text: "lid failed", url: "https://youtube.com/watch?v=1&lc=abc" },
          ],
          warning: "stopped early",
        },
      },
    },
    { key: "reddit", result: { pending: true, order: { id: "order-1" } } },
  ]);
  assert.ok(r.limitations.some((x) => x.includes("stopped early")));
  assert.equal(r.unparsed[0].result.order.id, "order-1");
});

test("execution requires a durable run ID and forwards the explicit cap", async () => {
  assert.throws(
    () =>
      parseArgs([
        "--query",
        "x",
        "--source",
        "reddit",
        "--execute",
        "--max-cost-micro",
        "1000",
      ]),
    /requires --run-id/,
  );
  const options = parseArgs([
    "--query",
    "x",
    "--source",
    "reddit",
    "--execute",
    "--max-cost-micro",
    "1000",
    "--run-id",
    "batch-1",
  ]);
  const result = await collect(options, {
    client: {},
    runPurchases: async (jobs, config) => {
      assert.equal(jobs[0].key, "batch-1:reddit");
      assert.equal(config.execute, true);
      assert.equal(config.maxCostMicroUsd, "1000");
      return [
        {
          key: jobs[0].key,
          quote: {},
          result: {
            output: {
              rows: [{ title: "a", text: "b", url: "https://reddit.com/r/a" }],
            },
          },
        },
      ];
    },
  });
  assert.equal(result.signals[0].source, "Reddit");
  assert.equal(result.quotes[0].key, "batch-1:reddit");
});

test("preserves review titles and prefers valid Amazon review permalinks", () => {
  const r = normalize("mug", [
    {
      key: "amazon-reviews",
      result: {
        rows: [
          {
            review_id: "R123456789ABC",
            asin: "B012345678",
            title: "Poor lid",
            rating: 1,
            text: "It leaks",
          },
          {
            asin: "B012345678",
            title: "Broken",
            rating: "2",
            text: "It broke",
          },
          {
            review_id: "../../evil",
            asin: "bad",
            rating: 3,
            text: "No safe link",
          },
          { rating: 1.5, text: "Invalid fractional rating" },
        ],
      },
    },
  ]);
  assert.deepEqual(
    r.reviews.map((x) => x.url),
    [
      "https://www.amazon.com/gp/customer-reviews/R123456789ABC",
      "https://www.amazon.com/dp/B012345678",
      undefined,
    ],
  );
  assert.equal(r.reviews[0].title, "Poor lid");
  assert.equal(r.reviews.length, 3);
});

test("rejects fractional keyword volume", () => {
  const r = normalize("mug", [
    {
      key: "keywords",
      result: {
        items: [
          { keyword: "valid", search_volume: 12 },
          { keyword: "fractional", search_volume: 1.5 },
        ],
      },
    },
  ]);
  assert.deepEqual(r.keywords, [{ term: "valid", volume: 12 }]);
});

test("failed purchase preserves recovery identity and partial evidence", () => {
  const error = Object.assign(new Error("failed"), {
    orderId: "order-1",
    idempotencyKey: "key-12345",
    orderPayload: {
      product_id: "prd-1",
      input: { body: { query: "mug" } },
      max_cost_microusd: "900",
    },
    partialResults: [
      {
        key: "run-1:reddit",
        quote: { maximum_micro: "900" },
        result: {
          output: {
            rows: [
              { title: "Post", text: "Leaked", url: "https://reddit.com/r/x" },
            ],
          },
        },
      },
    ],
  });
  const details = recoveryDetails(error, {
    query: "mug",
    sources: ["reddit"],
    runId: "run-1",
    maxCostMicroUsd: "1000",
  });
  assert.equal(details.orderId, "order-1");
  assert.equal(details.idempotencyKey, "key-12345");
  assert.equal(details.orderPayload.max_cost_microusd, "900");
  assert.equal(details.partialReport.signals[0].source, "Reddit");
  assert.equal(details.partialResults.length, 1);
});
