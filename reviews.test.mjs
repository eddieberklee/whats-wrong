import test from "node:test";
import assert from "node:assert/strict";
import { report, extract } from "./reviews.mjs";
import { sample } from "./sample.mjs";
import { normalize, makeJobs } from "./sources.mjs";
test("demo distinguishes comments from listings, ads and keyword volume", () => {
  const r = report(sample());
  assert.equal(r.reviews.length, 43);
  assert.equal(r.findings[0].count, 11);
  assert.equal(r.findings[0].sources.length, 4);
});
test("counts platforms once and avoids duplicate comments and ads", () => {
  const review = {
    rating: 2,
    text: "This leaked",
    source: "Etsy",
    product: "Bottle",
  };
  const r = report({
    reviews: [
      review,
      review,
      { ...review, text: "Leaks every day" },
      { ...review, rating: 5, text: "No leaks" },
    ],
    signals: [
      { source: "Meta Ad Library", text: "Leaks", negative: true },
      { source: "Reddit", text: "Mine leaked in my bag" },
      { source: "YouTube comments", text: "No leaks" },
      { source: "YouTube", title: "This leaked", text: "Leaked" },
    ],
  });
  assert.deepEqual(r.findings[0].sources, ["Etsy", "Reddit"]);
  assert.equal(r.findings[0].count, 3);
});
test("positive assembly comments do not hide strength issues", () => {
  assert.equal(
    report({ reviews: [{ rating: 2, text: "Easy to assemble but flimsy" }] })
      .findings[0].title,
    "Strength & stability",
  );
});
test("only individual product reviews count on Etsy", () => {
  const url = "https://www.etsy.com/listing/123/example";
  assert.throws(() => extract("<p>Shop rating 2</p>", url));
  const html =
    '<script type="application/ld+json">' +
    JSON.stringify({
      "@type": "Product",
      review: { reviewBody: "It broke", reviewRating: { ratingValue: 1 } },
    }) +
    "</script>";
  assert.equal(extract(html, url)[0].rating, 1);
});
test("recognizes an Amazon review and rejects an unrelated host", () => {
  const html =
    '<div data-hook="review"><i data-hook="review-star-rating">2.0 out of 5 stars</i><span data-hook="review-body">Missing parts</span></div>';
  assert.equal(
    extract(html, "https://www.amazon.com/dp/B0B18KXBVL")[0].text,
    "Missing parts",
  );
  assert.throws(() =>
    extract(html, "https://amazon.com.example.org/dp/B0B18KXBVL"),
  );
});
test("Micro result envelope is unwrapped and provider errors remain visible", () => {
  const r = normalize("keyboards", [
    {
      key: "amazon-reviews",
      result: { content: { rows: [{ rating: 2, text: "Missing bar" }] } },
    },
    {
      key: "keywords",
      result: {
        content: { status_code: 40503, status_message: "Invalid task" },
      },
    },
  ]);
  assert.equal(r.reviews.length, 1);
  assert.ok(r.limitations.some((x) => x.includes("Invalid task")));
  assert.equal(r.keywords.length, 0);
  assert.deepEqual(
    makeJobs({
      query: "keyboard",
      sources: ["company"],
      domain: "www.example.org",
    })[0].input,
    { query: { domain: "example.org" } },
  );
});
