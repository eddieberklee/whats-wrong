#!/usr/bin/env node
import { pathToFileURL } from "node:url";

// IDs and input schemas verified with Micro get_tool; re-check pricing before ordering.
export const PRODUCTS = {
  company: "prd_a0c1707e7fb0e614b9590b72",
  "amazon-search": "prd_c50a4a70c1ec78df2880a9c7",
  "amazon-reviews": "prd_b7e8a3020985a870b9301638",
  "amazon-product": "prd_99a2c8281a79677feadcf85c",
  etsy: "prd_1f2836de0afadc08d6a07fc2",
  reddit: "prd_96aa4fdb1009e755a2466c85",
  meta: "prd_099be7c184d01e3bc20146b5",
  youtube: "prd_87eca3ff993e8495e8fa47c7",
  "youtube-comments": "prd_960afc53c42ad910acec1d86",
  keywords: "prd_57f4ed722c8e6837178dba3a",
};
const LIMIT = 10000000n;
function money(value, name) {
  if (typeof value !== "string" || !/^\d+$/.test(value))
    throw Error(
      `${name} must be a non-negative integer string in microdollars`,
    );
  return BigInt(value);
}
export function makeJobs({
  query,
  domain,
  asin,
  video,
  sources,
  maxCostMicroUsd,
  runId,
}) {
  if (typeof query !== "string" || !query.trim())
    throw Error("A non-empty query is required");
  if (!Array.isArray(sources) || !sources.length)
    throw Error("Select at least one source");
  const selected = [...new Set(sources)];
  const cap =
    maxCostMicroUsd == null ? LIMIT : money(maxCostMicroUsd, "maxCostMicroUsd");
  const perCall = (cap < LIMIT ? cap : LIMIT).toString();
  if (
    runId != null &&
    (typeof runId !== "string" || !/^[a-zA-Z0-9_-]{1,120}$/.test(runId))
  )
    throw Error(
      "--run-id must contain 1–120 letters, numbers, hyphens or underscores",
    );
  return selected.map((source) => {
    const key = runId ? `${runId}:${source}` : source;
    if (!Object.hasOwn(PRODUCTS, source))
      throw Error(`Unknown source: ${source}`);
    if (["amazon-product", "amazon-reviews"].includes(source) && !asin)
      throw Error(`${source} requires --asin`);
    if (source === "youtube-comments" && !video)
      throw Error("youtube-comments requires --video");
    if (source === "company") {
      if (
        !domain ||
        !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain) ||
        /(^|\.)(amazon|etsy)\./i.test(domain)
      )
        throw Error(
          "CompanyEnrich needs --domain for the business, not a marketplace",
        );
      return {
        key,
        productId: PRODUCTS.company,
        input: { query: { domain: domain.replace(/^www\./i, "") } },
        maxCostMicroUsd: perCall,
      };
    }
    const body =
      source === "amazon-search"
        ? { keywords: query, limit: 8 }
        : source === "youtube-comments"
          ? { video, limit: 20 }
          : source === "amazon-reviews"
            ? { product: asin, limit: 8 }
            : source === "amazon-product"
              ? { product: asin }
              : source === "keywords"
                ? {
                    keywords: [query],
                    language_code: "en",
                    location_code: 2840,
                  }
                : { query, limit: source === "etsy" ? 12 : 10 };
    return {
      key,
      productId: PRODUCTS[source],
      input: { body },
      maxCostMicroUsd: perCall,
    };
  });
}

// Only unwrap documented/common containers; do not invent data when a provider changes shape.
function unwrap(value) {
  if (typeof value === "string") {
    try {
      return unwrap(JSON.parse(value));
    } catch {
      return value;
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  if (
    value.content &&
    typeof value.content === "object" &&
    !Array.isArray(value.content)
  )
    return unwrap(value.content);
  if (value.structuredContent != null) return unwrap(value.structuredContent);
  if (
    Array.isArray(value.content) &&
    value.content.length === 1 &&
    value.content[0]?.type === "text"
  )
    return unwrap(value.content[0].text);
  return value;
}
function rows(value, depth = 0) {
  value = unwrap(value);
  if (depth > 8 || value == null) return null;
  if (Array.isArray(value)) return value;
  if (typeof value !== "object") return null;
  for (const key of [
    "items",
    "rows",
    "results",
    "reviews",
    "data",
    "result",
    "tasks",
  ]) {
    if (value[key] != null) {
      const found = rows(value[key], depth + 1);
      if (found) {
        // DataForSEO wraps its result items inside one or more task/result records.
        if (
          found.some(
            (x) =>
              x &&
              typeof x === "object" &&
              (Array.isArray(x.result) || Array.isArray(x.items)),
          )
        ) {
          return found.flatMap((x) => rows(x, depth + 1) ?? []);
        }
        return found;
      }
    }
  }
  return null;
}
const str = (x) => (typeof x === "string" ? x : "");
const compact = (obj) =>
  Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== "" && v != null),
  );
export function normalize(query, outputs) {
  const report = {
    query,
    reviews: [],
    signals: [],
    keywords: [],
    limitations: [],
    unparsed: [],
  };
  for (const { key, result } of outputs) {
    if (result == null) continue;
    if (result.pending || (result.order && !Object.hasOwn(result, "output"))) {
      report.limitations.push(
        `${key}: order is pending or failed; inspect the order state and resume the original order`,
      );
      report.unparsed.push({ key, result });
      continue;
    }
    let data = unwrap(result.output ?? result);
    if (data && typeof data === "object" && !Array.isArray(data)) {
      if (data.status_code && data.status_code !== 20000) {
        report.limitations.push(
          key + ": " + String(data.status_message || "Provider error"),
        );
        report.unparsed.push({ key, result });
        continue;
      }
      if (key === "company" && data.name) {
        report.signals.push({
          source: "CompanyEnrich",
          title: str(data.name),
          text: str(data.description),
          url: str(data.website),
        });
        continue;
      }
      const warnings = [
        data.warning,
        ...(Array.isArray(data.data?.meta?.warnings)
          ? data.data.meta.warnings
          : []),
        ...(Array.isArray(data.warnings) ? data.warnings : [data.warnings]),
      ].filter((x) => typeof x === "string" && x);
      for (const warning of warnings)
        report.limitations.push(`${key}: ${warning}`);
    }
    if (key === "amazon-product") {
      let item = rows(data)?.[0] ?? data;
      for (
        let i = 0;
        i < 5 &&
        item &&
        typeof item === "object" &&
        !Array.isArray(item) &&
        !item.title &&
        !item.asin &&
        (item.result || item.data);
        i++
      )
        item = unwrap(item.result || item.data);
      if (
        item &&
        typeof item === "object" &&
        !Array.isArray(item) &&
        (item.title || item.asin)
      ) {
        const details = [
          item.price != null ? `Price: ${item.price}` : "",
          ...(Array.isArray(item.bullets) ? item.bullets : []),
        ].filter((x) => typeof x === "string" && x);
        report.signals.push(
          compact({
            source: "Amazon",
            title: str(item.title),
            image: str(item.image),
            text: details.join(" | "),
            url: str(item.url),
          }),
        );
      } else {
        report.limitations.push(
          `${key}: unrecognized result; inspect unparsed output`,
        );
        report.unparsed.push({ key, result });
      }
      continue;
    }
    const list = rows(data);
    if (!list) {
      report.limitations.push(
        `${key}: unrecognized result; inspect unparsed output`,
      );
      report.unparsed.push({ key, result });
      continue;
    }
    const before =
      report.reviews.length + report.signals.length + report.keywords.length;
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      if (key === "amazon-reviews") {
        const rating = Number(item.rating);
        const asin = str(item.asin) || str(item.product);
        const reviewId = str(item.review_id);
        const url = /^R[A-Z0-9]{9,20}$/i.test(reviewId)
          ? `https://www.amazon.com/gp/customer-reviews/${reviewId}`
          : str(item.url) ||
            (/^[A-Z0-9]{10}$/i.test(asin)
              ? `https://www.amazon.com/dp/${asin}`
              : "");
        if (
          str(item.text) &&
          Number.isInteger(rating) &&
          rating >= 1 &&
          rating <= 5
        )
          report.reviews.push(
            compact({
              text: item.text,
              rating,
              title: str(item.title),
              product: asin,
              source: "Amazon",
              url,
            }),
          );
      } else if (key === "keywords") {
        const term = str(item.keyword) || str(item.term);
        const raw =
          item.keyword_info?.search_volume ?? item.search_volume ?? item.volume;
        if (
          term &&
          raw != null &&
          raw !== "" &&
          Number.isInteger(Number(raw)) &&
          Number(raw) >= 0
        )
          report.keywords.push({ term, volume: Number(raw) });
      } else {
        const source = {
          "amazon-search": "Amazon",
          etsy: "Etsy",
          reddit: "Reddit",
          meta: "Meta Ad Library",
          youtube: "YouTube",
          "youtube-comments": "YouTube comments",
        }[key];
        if (!source) continue;
        const title =
          str(item.title) || (key === "meta" ? str(item.page_name) : "");
        let text = str(item.text) || str(item.body) || str(item.description);
        if (key === "amazon-search")
          text = [item.asin, item.price].filter(Boolean).join(" · ");
        if (key === "etsy")
          text = [
            item.price != null
              ? `Price: ${item.price}${item.currency ? " " + item.currency : ""}`
              : "",
            item.shop ? `Shop: ${item.shop}` : "",
            item.rating != null ? `Shop rating: ${item.rating}` : "",
            item.reviews != null ? `Shop reviews: ${item.reviews}` : "",
          ]
            .filter(Boolean)
            .join(" | ");
        const url = str(key === "meta" ? item.ad_url : item.url);
        if (title || text)
          report.signals.push(
            compact({ source, title, text, url, image: str(item.image) }),
          );
      }
    }
    if (
      list.length &&
      before ===
        report.reviews.length + report.signals.length + report.keywords.length
    ) {
      report.limitations.push(
        `${key}: no recognizable rows; inspect unparsed output`,
      );
      report.unparsed.push({ key, result });
    }
  }
  if (outputs.some((x) => x.key === "amazon-reviews" && x.result != null))
    report.limitations.push(
      "Amazon reviews are a limited sample of top reviews, not a negative-only or representative sample.",
    );
  if (outputs.some((x) => x.key === "reddit" && x.result != null))
    report.limitations.push(
      "Reddit search text may be truncated to 300 characters.",
    );
  if (outputs.some((x) => x.key === "meta" && x.result != null))
    report.limitations.push(
      "Ads show advertiser claims, not verified customer outcomes.",
    );
  if (outputs.some((x) => x.key === "keywords" && x.result != null))
    report.limitations.push(
      "Amazon keyword volume is an estimate for the requested US/English market, not measured sales.",
    );
  return report;
}
export function parseArgs(args) {
  const out = { sources: [] };
  const names = {
    "--domain": "domain",
    "--query": "query",
    "--asin": "asin",
    "--video": "video",
    "--source": "source",
    "--max-cost-micro": "maxCostMicroUsd",
    "--run-id": "runId",
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--execute") {
      out.execute = true;
      continue;
    }
    if (arg === "--help") {
      out.help = true;
      continue;
    }
    const name = names[arg];
    if (!name || i + 1 >= args.length || args[i + 1].startsWith("--"))
      throw Error(`Unknown or incomplete argument: ${arg}`);
    const value = args[++i];
    if (name === "source") out.sources.push(...value.split(","));
    else out[name] = value;
  }
  if (out.execute && out.maxCostMicroUsd == null)
    throw Error("--execute requires --max-cost-micro");
  if (out.execute && !out.runId) throw Error("--execute requires --run-id");
  if (out.maxCostMicroUsd != null)
    money(out.maxCostMicroUsd, "--max-cost-micro");
  return out;
}
export async function collect(options, { client, runPurchases }) {
  const jobs = makeJobs(options);
  const outputs = await runPurchases(jobs, {
    client,
    execute: !!options.execute,
    maxCostMicroUsd: options.maxCostMicroUsd,
  });
  const names = new Map(
    jobs.map((job, index) => [job.key, [...new Set(options.sources)][index]]),
  );
  const report = normalize(
    options.query,
    outputs.map((output) => ({
      ...output,
      key: names.get(output.key) ?? output.key,
    })),
  );
  report.quotes = outputs.map(({ key, quote }) => ({ key, quote }));
  return report;
}
async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(
      "Usage: node sources.mjs --query TEXT --source SOURCE[,SOURCE...] [--domain DOMAIN] [--asin ASIN] [--video VIDEO] [--execute --max-cost-micro INTEGER --run-id ID]\nSources: " +
        Object.keys(PRODUCTS).join(", "),
    );
    return;
  }
  // Construct and validate the plan before connecting or making any request.
  makeJobs(options);
  const { createMicroClient, runPurchases } = await import("./micro.mjs");
  const report = await collect(options, {
    client: await createMicroClient(),
    runPurchases,
  });
  console.log(JSON.stringify(report, null, 2));
}
export function recoveryDetails(error, options) {
  const detail = compact({
    error: error.message,
    orderId: error.orderId,
    idempotencyKey: error.idempotencyKey,
    orderPayload: error.orderPayload,
    partialResults: error.partialResults,
  });
  if (
    Array.isArray(error.partialResults) &&
    options?.query &&
    Array.isArray(options.sources)
  ) {
    const jobs = makeJobs(options);
    const names = new Map(
      jobs.map((job, index) => [job.key, [...new Set(options.sources)][index]]),
    );
    detail.partialReport = normalize(
      options.query,
      error.partialResults.map((output) => ({
        ...output,
        key: names.get(output.key) ?? output.key,
      })),
    );
  }
  return detail;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    let options;
    try {
      options = parseArgs(process.argv.slice(2));
    } catch {}
    console.error(JSON.stringify(recoveryDetails(error, options), null, 2));
    process.exitCode = 1;
  });
