import { photoURL } from "./creative.mjs";
import reports from "./.deploy/reports.json";
import { savedKey } from "./saved.mjs";
import { prepare } from "./prepare.mjs";
import { sample } from "./sample.mjs";
import { marketplace, extract } from "./reviews.mjs";
import { load } from "cheerio/slim";
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
async function bounded(stream, max, binary = false) {
  if (!stream) throw Error("Empty response.");
  const reader = stream.getReader(),
    decoder = new TextDecoder(),
    chunks = [];
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return binary ? new Blob(chunks) : text + decoder.decode();
    max -= value.byteLength;
    if (max < 0) {
      await reader.cancel();
      throw Error("Input too large.");
    }
    if (binary) chunks.push(value);
    else text += decoder.decode(value, { stream: true });
  }
}
async function page(target, host, image = false) {
  for (let n = 0; n < 4; n++) {
    savedKey(target);
    if (
      target.protocol !== "https:" ||
      target.hostname === host ||
      !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(target.hostname) ||
      /\.(local|internal|localhost|test|invalid)$/i.test(target.hostname)
    )
      throw Error("Enter a public HTTPS website.");
    if (!image) target.search = "";
    target.hash = "";
    const r = await fetch(target.href, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: {
        accept: image ? "image/jpeg,image/png,image/webp" : "text/html",
      },
    });
    if (r.status >= 300 && r.status < 400 && r.headers.has("location")) {
      target = new URL(r.headers.get("location"), target);
      continue;
    }
    if (image) {
      const type = r.headers.get("content-type")?.split(";")[0];
      if (!r.ok || !/^image\/(jpeg|png|webp)$/i.test(type))
        throw Error("No usable image.");
      return new Response(await bounded(r.body, 1500000, true), {
        headers: {
          "Content-Type": type,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (!r.ok || !r.headers.get("content-type")?.includes("text/html"))
      throw Error(
        "This site could not be read. Try importing reviews instead.",
      );
    return { html: await bounded(r.body, 1500000), url: target.href };
  }
  throw Error("Too many redirects.");
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
      if (url.pathname === "/api/saved") return json(Object.keys(reports));
      if (url.pathname === "/api/report") {
        const id = url.searchParams.get("id");
        return Object.hasOwn(reports, id)
          ? json(reports[id])
          : json(
              { error: "Open this report in its original browser tab." },
              404,
            );
      }
      if (
        req.method !== "POST" ||
        !req.headers.get("content-type")?.startsWith("application/json") ||
        (req.headers.has("origin") && req.headers.get("origin") !== url.origin)
      )
        return json({ error: "Expected JSON." }, 400);
      const data = JSON.parse(await bounded(req.body, 1000000));
      if (url.pathname === "/api/market")
        return json({ ...prepare(data), temporary: true });
      if (url.pathname === "/api/photo") {
        const site = await page(new URL(data.url), url.hostname);
        return await page(new URL(photoURL(site)), url.hostname, true);
      }
      if (url.pathname !== "/api/diagnose")
        return json({ error: "Not found" }, 404);
      if (data.example === "all") return json(prepare(sample(), true));
      const target = new URL(data.url),
        key = savedKey(target);
      if (Object.hasOwn(reports, key)) return json(reports[key]);
      if (data.listing && !marketplace(target.href))
        throw Error("Use an Etsy or Amazon listing.");
      const result = await page(target, url.hostname);
      if (data.listing || marketplace(result.url))
        return json({
          ...prepare({ reviews: extract(result.html, result.url) }),
          temporary: true,
        });
      const $ = load(result.html);
      return json({
        title: $("title").first().text().trim().slice(0, 180),
        headline: $("h1").first().text().trim().slice(0, 180),
      });
    } catch (e) {
      return json({ error: e.message.slice(0, 220) }, 400);
    }
  },
};
