import http from "node:http";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { report, scrape, marketplace, productImage } from "./reviews.mjs";
import { diagnose } from "./engine.mjs";
import { sample } from "./sample.mjs";
const port = Number(process.env.PORT || 4317);
const reports = new Map();
const files = {
  "/": "public/index.html",
  "/style.css": "public/style.css",
  "/app.js": "public/app.js",
  "/sans.woff2":
    "node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
};
const types = {
  html: "text/html; charset=utf-8",
  css: "text/css",
  js: "text/javascript",
  woff2: "font/woff2",
  svg: "image/svg+xml",
};
function save(data, example) {
  const result = report(data);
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
  const id = randomUUID();
  result.reportPath = "/?report=" + id;
  if (reports.size >= 30) reports.delete(reports.keys().next().value);
  reports.set(id, result);
  return result;
}
const saved = new Map();
for (const name of await readdir(
  new URL("./.local-reports/", import.meta.url),
).catch(() => [])) {
  if (!/^[a-z0-9.-]+\.json$/.test(name)) continue;
  const domain = name.slice(0, -5);
  const file = await readFile(
    new URL("./.local-reports/" + name, import.meta.url),
    "utf8",
  );
  saved.set(domain, JSON.parse(file));
}
http
  .createServer(async (req, res) => {
    const json = (data, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' https://m.media-amazon.com https://images-na.ssl-images-amazon.com https://i.etsystatic.com; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
    if (!["localhost:" + port, "127.0.0.1:" + port].includes(req.headers.host))
      return json({ error: "Local use only" }, 403);
    const { pathname, searchParams } = new URL(req.url, "http://localhost");
    try {
      if (req.method === "GET") {
        if (pathname === "/api/saved") return json([...saved.keys()]);
        if (pathname === "/api/report") {
          const r = reports.get(searchParams.get("id"));
          return r
            ? json(r)
            : json(
                { error: "This local report expired. Run the analysis again." },
                404,
              );
        }
        let file = Object.hasOwn(files, pathname) ? files[pathname] : null;
        if (/^\/icons\/[a-z0-9-]+\.svg$/.test(pathname))
          file = "node_modules/lucide-static" + pathname;
        if (!file) return json({ error: "Not found" }, 404);
        const bytes = await readFile(new URL(file, import.meta.url));
        res.setHeader("Content-Type", types[file.split(".").pop()]);
        res.end(bytes);
        return;
      }
      if (
        req.method !== "POST" ||
        !["/api/diagnose", "/api/market"].includes(pathname)
      )
        return json({ error: "Not found" }, 404);
      if (
        (req.headers.origin &&
          req.headers.origin !== "http://" + req.headers.host) ||
        req.headers["content-type"]?.split(";")[0] !== "application/json"
      )
        return json({ error: "Use local JSON requests." }, 403);
      let raw = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        raw += part;
        if (raw.length > 1000000)
          return json({ error: "Import under 1 MB." }, 413);
      }
      const data = JSON.parse(raw);
      if (pathname === "/api/market") return json(save(data));
      if (["all", "etsy", "amazon"].includes(data.example))
        return json(
          save(sample({ etsy: "Etsy", amazon: "Amazon" }[data.example]), true),
        );
      if (typeof data.url !== "string") throw Error("Enter a product URL.");
      if (data.company) {
        const target = new URL(data.url);
        if (
          !["https:", "http:"].includes(target.protocol) ||
          target.username ||
          target.password
        )
          throw Error("Use a public company website.");
        const name = target.hostname.replace(/^www\./, "");
        if (saved.has(name)) return json(save(saved.get(name)));
      }
      if (data.listing || marketplace(data.url))
        return json(save({ reviews: await scrape(data.url) }));
      return json(await diagnose(data.url));
    } catch (err) {
      json(
        {
          error: err.code
            ? "Could not load this page. Check the link or paste reviews."
            : err.message,
        },
        400,
      );
    }
  })
  .listen(port, "127.0.0.1", () =>
    console.log("What’s Wrong? http://127.0.0.1:" + port),
  );
