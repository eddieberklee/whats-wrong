import { createHash } from "node:crypto";

// Micro API: https://www.trymicro.io/docs and https://www.trymicro.io/openapi.json
function money(value, name = "maxCostMicroUsd") {
  if (
    (typeof value !== "string" &&
      typeof value !== "number" &&
      typeof value !== "bigint") ||
    (typeof value === "number" && !Number.isSafeInteger(value)) ||
    !/^\d+$/.test(String(value))
  ) {
    throw new Error(
      `${name} must be a non-negative integer number of microdollars.`,
    );
  }
  return BigInt(value);
}
function requiredId(id, name) {
  if (typeof id !== "string" || !id.trim() || id.length > 200)
    throw new Error(`${name} is required.`);
  return id;
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
}
function inputObject(input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Error("Input must be a JSON object.");
  const serialized = JSON.stringify(canonical(input));
  return JSON.parse(serialized);
}

export function createMicroClient({
  apiKey = process.env.MICRO_API_KEY,
  baseUrl = "https://www.trymicro.io",
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  maxPolls = 8,
  pollIntervalMs = 1000,
  timeoutMs = 30000,
} = {}) {
  if (
    !Number.isInteger(maxPolls) ||
    maxPolls < 0 ||
    maxPolls > 100 ||
    !Number.isFinite(pollIntervalMs) ||
    pollIntervalMs < 0 ||
    !Number.isFinite(timeoutMs) ||
    timeoutMs <= 0
  )
    throw new Error("Invalid Micro polling configuration.");
  const base = new URL(baseUrl);
  if (
    base.protocol !== "https:" &&
    base.hostname !== "localhost" &&
    base.hostname !== "127.0.0.1"
  )
    throw new Error("Micro API requires HTTPS.");
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    (base.pathname !== "/" && base.pathname !== "")
  )
    throw new Error("Invalid Micro API origin.");
  const root = `${base.origin}/api/live/v1`;
  async function request(path, { method = "GET", body, idempotencyKey } = {}) {
    if (!apiKey || typeof apiKey !== "string")
      throw new Error("MICRO_API_KEY is required.");
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const headers = { authorization: `Bearer ${apiKey}` };
    if (payload !== undefined) headers["content-type"] = "application/json";
    if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;
    let response;
    for (let attempt = 0; attempt < (idempotencyKey ? 2 : 1); attempt++) {
      try {
        response = await fetchImpl(root + path, {
          method,
          headers,
          body: payload,
          redirect: "error",
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (
          idempotencyKey &&
          attempt === 0 &&
          [429, 503].includes(response.status)
        ) {
          await sleep(250);
          continue;
        }
        break;
      } catch (error) {
        if (!idempotencyKey || attempt) {
          const failure = new Error(
            idempotencyKey
              ? `Micro request failed; recover using idempotency key ${idempotencyKey} and the identical request.`
              : "Micro request failed.",
          );
          failure.cause = error;
          if (idempotencyKey) failure.idempotencyKey = idempotencyKey;
          throw failure;
        }
        await sleep(250);
      }
    }
    if (!response.ok) {
      const error = new Error(`Micro API returned HTTP ${response.status}.`);
      error.status = response.status;
      if (idempotencyKey) error.idempotencyKey = idempotencyKey;
      throw error;
    }
    return response.json();
  }
  function payload(productId, input, maximum) {
    return {
      product_id: requiredId(productId, "productId"),
      input: inputObject(input),
      max_cost_microusd: money(maximum).toString(),
    };
  }
  async function getOrder(id) {
    return request(`/orders/${encodeURIComponent(requiredId(id, "orderId"))}`);
  }
  async function getResult(id) {
    return request(
      `/orders/${encodeURIComponent(requiredId(id, "orderId"))}/result`,
    );
  }
  async function follow(initial) {
    let order = initial.order || initial;
    const id = order.id || order.order_id || initial.order_id;
    if (!id)
      throw new Error(
        "Micro did not return an order ID; recover the original order using the same idempotency key and payload.",
      );
    for (let attempt = 0; ; attempt++) {
      const state =
        order.state ||
        order.status ||
        order.execution_state ||
        order.execution_status;
      if (state === "succeeded") {
        try {
          return { order, output: await getResult(id) };
        } catch (error) {
          if (error.status !== 409) throw error;
        }
      } else if (
        state === "failed" ||
        state === "canceled" ||
        state === "cancelled"
      ) {
        return { order };
      }
      if (attempt >= maxPolls) return { order, pending: true };
      await sleep(Math.min(pollIntervalMs * 2 ** Math.min(attempt, 4), 15000));
      const next = await getOrder(id);
      order = next.order || next;
    }
  }
  return {
    getTool: (productId) =>
      request(
        `/catalog/products/${encodeURIComponent(requiredId(productId, "productId"))}`,
      ),
    quote: (productId, input, maximum) =>
      request("/quotes", {
        method: "POST",
        body: payload(productId, input, maximum),
      }),
    async order(productId, input, maximum, idempotencyKey) {
      if (
        typeof idempotencyKey !== "string" ||
        idempotencyKey.length < 8 ||
        idempotencyKey.length > 200
      )
        throw new Error("An 8–200 character idempotency key is required.");
      const orderPayload = payload(productId, input, maximum);
      let initial;
      try {
        initial = await request("/orders", {
          method: "POST",
          body: orderPayload,
          idempotencyKey,
        });
        return await follow(initial);
      } catch (error) {
        error.idempotencyKey = idempotencyKey;
        error.orderPayload = orderPayload;
        if (initial)
          error.orderId = (initial.order || initial).id || initial.order_id;
        throw error;
      }
    },
    getOrder,
    getResult,
    follow,
  };
}

// Each job key must be a durable, unique operation identity, reused on retry.
// A fresh intended purchase requires a fresh key; no random keys are generated.
export async function runPurchases(
  jobs,
  { client, execute = false, maxCostMicroUsd } = {},
) {
  if (!Array.isArray(jobs) || !client)
    throw new Error("jobs and client are required.");
  if (execute !== true && execute !== false)
    throw new Error("execute must be true or false.");
  const aggregateCap =
    maxCostMicroUsd === undefined ? null : money(maxCostMicroUsd);
  if (execute && aggregateCap === null)
    throw new Error("An explicit aggregate maximum is required to execute.");
  const keys = new Set();
  const prepared = jobs.map((job) => {
    const key = requiredId(job.key, "job key");
    if (keys.has(key))
      throw new Error("Job keys must be unique within a batch.");
    keys.add(key);
    const maximum = money(
      job.maxCostMicroUsd ?? maxCostMicroUsd,
      "job maximum",
    );
    return {
      key,
      productId: requiredId(job.productId, "productId"),
      input: inputObject(job.input),
      maximum,
    };
  });
  const results = [];
  for (const job of prepared) {
    const tool = await client.getTool(job.productId);
    if (tool.purchasable === false || tool.enabled === false)
      throw new Error(`Product ${job.productId} is not purchasable.`);
    let quote = await client.quote(
      job.productId,
      job.input,
      job.maximum.toString(),
    );
    if (money(quote.maximum_micro, "quote maximum") > job.maximum)
      throw new Error("Quote exceeds the authorized maximum.");
    const minimum = money(
      quote.minimum_authorization_micro,
      "minimum authorization",
    );
    if (minimum > job.maximum)
      throw new Error("Minimum authorization exceeds the job maximum.");
    // The exact reduced ceiling is re-quoted before it becomes the order payload.
    if (minimum < job.maximum) {
      job.maximum = minimum;
      quote = await client.quote(
        job.productId,
        job.input,
        job.maximum.toString(),
      );
      if (
        money(quote.maximum_micro, "quote maximum") > job.maximum ||
        money(quote.minimum_authorization_micro, "minimum authorization") >
          job.maximum
      )
        throw new Error("Refreshed quote exceeds the authorized maximum.");
    }
    results.push({ key: job.key, quote });
  }
  const total = prepared.reduce((sum, job) => sum + job.maximum, 0n);
  if (aggregateCap !== null && total > aggregateCap)
    throw new Error(
      "The sum of order authorization ceilings exceeds the aggregate maximum.",
    );
  if (execute) {
    for (let index = 0; index < prepared.length; index++) {
      const job = prepared[index];
      const idempotencyKey = `whats-wrong-${createHash("sha256").update(job.key).digest("hex")}`;
      try {
        results[index].result = await client.order(
          job.productId,
          job.input,
          job.maximum.toString(),
          idempotencyKey,
        );
      } catch (error) {
        error.partialResults = results;
        throw error;
      }
    }
  }
  return results;
}
