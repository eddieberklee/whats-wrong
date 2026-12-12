import { load } from "cheerio/slim";
import { savedKey } from "./saved.mjs";

export function productPage(input) {
  if (typeof input !== "string" || !input || input.length > 2048) return;
  try {
    savedKey(input);
    const url = new URL(input);
    url.search = url.hash = "";
    return url.href;
  } catch {
    return;
  }
}

export function photoURL({ html, url }) {
  const $ = load(html);
  for (const selector of [
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
    '[itemprop="image"]',
    "main img",
  ]) {
    const element = $(selector).first();
    const value = element.attr("content") || element.attr("src");
    if (!value) continue;
    try {
      const image = new URL(value, url);
      if (
        image.protocol === "https:" &&
        !image.username &&
        !image.password &&
        !image.port
      )
        return image.href;
    } catch {}
  }
  throw Error("No product photo found.");
}
