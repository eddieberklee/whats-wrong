import { fetchPage } from "./engine.mjs";
import { extract, marketplace } from "./reviews.mjs";
export async function scrape(input) {
  const u = new URL(input.includes("://") ? input : "https://" + input);
  u.search = "";
  u.hash = "";
  if (!marketplace(u.href))
    throw Error("Use an Amazon product URL or Etsy listing URL.");
  const { html, url } = await fetchPage(u.href);
  return extract(html, url);
}
