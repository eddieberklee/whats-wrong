import { report, productImage, marketplace } from "./reviews.mjs";
import { productPage } from "./creative.mjs";
export function prepare(data, example) {
  const result = report(data);
  result.targetUrl = productPage(data.targetUrl);
  result.example = !!example;
  result.limitations = Array.isArray(data.limitations)
    ? data.limitations
        .filter((x) => typeof x === "string")
        .slice(0, 30)
        .map((x) => x.slice(0, 350))
    : [];
  result.signals = Array.isArray(data.signals)
    ? data.signals
        .filter((s) => s && typeof s.source === "string" && (s.text || s.title))
        .slice(0, 300)
        .map((s) => ({
          source: s.source.slice(0, 60),
          image: productImage(s.image),
          productUrl: marketplace(s.productUrl) ? s.productUrl : undefined,
          negative: typeof s.negative === "boolean" ? s.negative : undefined,
          product:
            typeof s.product === "string" ? s.product.slice(0, 120) : undefined,
          title: String(s.title || "").slice(0, 160),
          text: String(s.text || "").slice(0, 1500),
          url:
            typeof s.url === "string" && /^https:\/\//i.test(s.url)
              ? s.url
              : undefined,
        }))
    : [];
  result.keywords = Array.isArray(data.keywords)
    ? data.keywords
        .filter(
          (k) =>
            typeof k?.term === "string" &&
            Number.isSafeInteger(k.volume) &&
            k.volume >= 0,
        )
        .slice(0, 100)
        .map((k) => ({ term: k.term.slice(0, 100), volume: k.volume }))
    : [];
  return result;
}
