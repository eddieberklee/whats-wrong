import { test } from "node:test";
import assert from "node:assert/strict";
import { createMicroClient, runPurchases } from "./micro.mjs";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json" },
  });
const mockClient = () => {
  const calls = [];
  return {
    calls,
    async getTool(id) {
      calls.push(["tool", id]);
      return { id, purchasable: true };
    },
    async quote(id, input, max) {
      calls.push(["quote", id, input, max]);
      return {
        estimated_micro: "1",
        maximum_micro: max,
        minimum_authorization_micro: max,
        expires_in: 60,
      };
    },
    async order(id, input, max, key) {
      calls.push(["order", id, input, max, key]);
      return { order: { id: "ord1", state: "succeeded" }, output: {} };
    },
  };
};
const jobs = [
  {
    key: "job-one",
    productId: "prd_1",
    input: { body: { q: "test" } },
    maxCostMicroUsd: "100",
  },
  { key: "job-two", productId: "prd_2", input: {}, maxCostMicroUsd: "150" },
];

test("defaults to quote-only", async () => {
  const client = mockClient();
  const result = await runPurchases(jobs, { client });
  assert.equal(result.length, 2);
  assert.deepEqual(
    client.calls.map((x) => x[0]),
    ["tool", "quote", "tool", "quote"],
  );
  assert.equal(result[0].quote.maximum_micro, "100");
});

test("checks aggregate of authorized ceilings rather than optimistic prices", async () => {
  const client = mockClient();
  await assert.rejects(
    runPurchases(jobs, { client, execute: true, maxCostMicroUsd: "249" }),
    /sum of order authorization/,
  );
  assert.ok(!client.calls.some((c) => c[0] === "order"));
  await assert.rejects(
    runPurchases(jobs, { client, execute: true }),
    /explicit aggregate maximum/,
  );
});

test("uses stable distinct idempotency keys and identical order payloads across retries", async () => {
  const client = mockClient();
  await runPurchases(jobs, { client, execute: true, maxCostMicroUsd: "250" });
  await runPurchases(jobs, { client, execute: true, maxCostMicroUsd: "250" });
  const orders = client.calls.filter((call) => call[0] === "order");
  assert.deepEqual(orders[0], orders[2]);
  assert.notEqual(orders[0][4], orders[1][4]);
  assert.ok(orders[0][4].length >= 8);
});

test("rejects invalid caps, duplicate keys, unavailable products and malformed quotes before orders", async () => {
  const client = mockClient();
  await assert.rejects(
    runPurchases([{ ...jobs[0], maxCostMicroUsd: -1 }], { client }),
    /non-negative integer/,
  );
  await assert.rejects(runPurchases([jobs[0], jobs[0]], { client }), /unique/);
  client.getTool = async () => ({ purchasable: false });
  await assert.rejects(
    runPurchases([jobs[0]], { client, execute: true, maxCostMicroUsd: "100" }),
    /not purchasable/,
  );
  client.getTool = async () => ({});
  client.quote = async () => ({ maximum_micro: "101" });
  await assert.rejects(
    runPurchases([jobs[0]], { client, execute: true, maxCostMicroUsd: "100" }),
    /exceeds/,
  );
  assert.ok(!client.calls.some((c) => c[0] === "order"));
});

test("uses documented REST paths, request body, bearer auth, and idempotency header", async () => {
  const calls = [];
  const client = createMicroClient({
    apiKey: "test",
    maxPolls: 0,
    fetchImpl: async (url, options) => {
      calls.push({ url, ...options });
      if (url.endsWith("/quotes"))
        return json({ id: "quo", maximum_micro: "100" });
      if (url.endsWith("/orders"))
        return json({ id: "ord_1", state: "running" }, 202);
      return json({ id: "prd_1" });
    },
  });
  await client.getTool("prd_1");
  await client.quote("prd_1", { z: 1, a: 2 }, "100");
  const result = await client.order(
    "prd_1",
    { z: 1, a: 2 },
    "100",
    "operation-key",
  );
  assert.match(calls[0].url, /\/api\/live\/v1\/catalog\/products\/prd_1$/);
  assert.match(calls[1].url, /\/api\/live\/v1\/quotes$/);
  assert.match(calls[2].url, /\/api\/live\/v1\/orders$/);
  assert.equal(calls[2].headers["idempotency-key"], "operation-key");
  assert.equal(calls[2].headers.authorization, "Bearer test");
  assert.deepEqual(JSON.parse(calls[2].body), {
    product_id: "prd_1",
    input: { a: 2, z: 1 },
    max_cost_microusd: "100",
  });
  assert.equal(calls[2].redirect, "error");
  assert.equal(result.pending, true);
  assert.equal(result.order.id, "ord_1");
});

test("retries an ambiguous order using the identical key and body, then polls the original ID", async () => {
  const calls = [];
  const client = createMicroClient({
    apiKey: "test",
    sleep: async () => {},
    maxPolls: 3,
    fetchImpl: async (url, options) => {
      calls.push({ url, ...options });
      if (calls.length === 1) throw new Error("connection reset");
      if (url.endsWith("/orders"))
        return json({ id: "ord_1", state: "queued" }, 202);
      if (url.endsWith("/result")) return json({ value: "ok" });
      return json({ id: "ord_1", state: "succeeded" });
    },
  });
  const result = await client.order(
    "prd_1",
    { body: { q: "hello" } },
    "100",
    "operation-key",
  );
  assert.equal(calls[0].body, calls[1].body);
  assert.equal(
    calls[0].headers["idempotency-key"],
    calls[1].headers["idempotency-key"],
  );
  assert.match(calls[2].url, /\/orders\/ord_1$/);
  assert.match(calls[3].url, /\/orders\/ord_1\/result$/);
  assert.deepEqual(result.output, { value: "ok" });
});

test("does not replace unknown orders and reports pending after bounded polling", async () => {
  const calls = [];
  const client = createMicroClient({
    apiKey: "test",
    sleep: async () => {},
    maxPolls: 2,
    fetchImpl: async (url) => {
      calls.push(url);
      return json({ id: "ord_1", state: "unknown" });
    },
  });
  const result = await client.order("prd_1", {}, "100", "operation-key");
  assert.equal(result.pending, true);
  assert.equal(calls.length, 3);
  assert.equal(calls.filter((url) => url.endsWith("/orders")).length, 1);
});

test("re-quotes using minimum authorization and caps the resulting order amounts", async () => {
  const client = mockClient();
  client.quote = async (id, input, max) => {
    client.calls.push(["quote", id, input, max]);
    return {
      estimated_micro: id === "prd_1" ? "40" : "50",
      minimum_authorization_micro: id === "prd_1" ? "40" : "50",
      maximum_micro: max,
      expires_in: 60,
    };
  };
  const fullCapJobs = jobs.map((job) => ({ ...job, maxCostMicroUsd: "100" }));
  await runPurchases(fullCapJobs, {
    client,
    execute: true,
    maxCostMicroUsd: "100",
  });
  assert.deepEqual(
    client.calls.filter((c) => c[0] === "quote").map((c) => c[3]),
    ["100", "40", "100", "50"],
  );
  assert.deepEqual(
    client.calls.filter((c) => c[0] === "order").map((c) => c[3]),
    ["40", "50"],
  );
});

test("does not submit any order if reduced authorizations exceed the batch cap", async () => {
  const client = mockClient();
  client.quote = async (_id, _input, max) => ({
    maximum_micro: max,
    minimum_authorization_micro: "60",
  });
  await assert.rejects(
    runPurchases(
      jobs.map((job) => ({ ...job, maxCostMicroUsd: "100" })),
      { client, execute: true, maxCostMicroUsd: "100" },
    ),
    /sum of order authorization/,
  );
  assert.ok(!client.calls.some((c) => c[0] === "order"));
});

test("preserves recovery information after an ambiguous submission", async () => {
  const client = createMicroClient({
    apiKey: "test",
    sleep: async () => {},
    fetchImpl: async () => {
      throw new Error("timeout");
    },
  });
  await assert.rejects(
    client.order("prd_1", { body: { x: 1 } }, "20", "operation-key"),
    (error) => {
      assert.equal(error.idempotencyKey, "operation-key");
      assert.deepEqual(error.orderPayload, {
        product_id: "prd_1",
        input: { body: { x: 1 } },
        max_cost_microusd: "20",
      });
      return true;
    },
  );
});
