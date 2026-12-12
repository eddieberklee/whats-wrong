import { createHash } from "node:crypto";
import {
  mkdir,
  readFile,
  writeFile,
  copyFile,
  readdir,
} from "node:fs/promises";
import { prepare } from "./prepare.mjs";
import { savedKey } from "./saved.mjs";
const out = ".deploy/site";
await mkdir(out + "/ads", { recursive: true });
for (const name of await readdir("public/ads")) {
  if (/^[a-z0-9-]+\.webp$/.test(name))
    await copyFile("public/ads/" + name, out + "/ads/" + name);
}
await mkdir(out + "/icons", { recursive: true });
let html = await readFile("public/index.html", "utf8");
for (const name of ["app.js", "style.css"]) {
  const bytes = await readFile("public/" + name);
  const version = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
  html = html.replace("/" + name, "/" + name + "?v=" + version);
  await writeFile(out + "/" + name, bytes);
}
await writeFile(out + "/index.html", html);
await copyFile(
  "node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  out + "/sans.woff2",
);
const code =
  (await readFile("public/app.js", "utf8")) +
  (await readFile("public/index.html", "utf8")) +
  (await readFile("public/style.css", "utf8"));
for (const name of await readdir("node_modules/lucide-static/icons")) {
  if (name.endsWith(".svg") && code.includes(name.slice(0, -4)))
    await copyFile(
      "node_modules/lucide-static/icons/" + name,
      out + "/icons/" + name,
    );
}
await writeFile(
  out + "/_headers",
  `/*
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Content-Security-Policy: default-src 'self'; img-src 'self' https://m.media-amazon.com https://images-na.ssl-images-amazon.com https://i.etsystatic.com; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
`,
);
// Only publish explicitly selected scopes. No reviewer names, raw data or order metadata.
const reports = {};
for (const key of process.argv.slice(2)) {
  if (!["whalebone.shop", "apple.com/iphone-duo"].includes(key))
    throw Error("Unknown demo");
  const input = JSON.parse(
    await readFile(".local-reports/" + key.replace("/", "-") + ".json", "utf8"),
  );
  if (savedKey(input.targetUrl || "https://" + key) !== key)
    throw Error("Scope mismatch");
  const r = prepare(input);
  const reviews = r.reviews
    .filter((x) => x.topic)
    .map(
      ({
        source,
        product,
        productTitle,
        image,
        productUrl,
        url,
        rating,
        text,
        topic,
      }) => {
        const words = text.split(/\s+/);
        const index = words.findIndex((w) =>
          /screen|camera|display|gift|tarjeta|assembly|assemble|scratch|smudge|rod|missing|hardware|dye|broke|charging|trade.in|warranty/i.test(
            w,
          ),
        );
        const start = words.length <= 20 ? 0 : Math.max(index - 6, 0);
        const excerpt =
          (start ? "… " : "") +
          words.slice(start, start + 20).join(" ") +
          (words.length > start + 20 ? " …" : "");
        return {
          source,
          product,
          productTitle,
          image,
          productUrl,
          url,
          rating,
          text: excerpt,
          topic,
        };
      },
    );
  reports[key] = {
    title: r.title,
    targetUrl: r.targetUrl || "https://" + key,
    reportPath: "/?report=" + key,
    snapshot: true,
    reviews,
    findings: r.findings.map(({ title, fix, count, sources }) => ({
      title,
      fix,
      count,
      sources,
    })),
    limitations: [
      "Selected negative excerpts only. Listings can include multiple variants. Topic counts are not failure rates. Amazon links open listings because individual review IDs were unavailable.",
      input.limitations.at(-1),
    ],
    keywords: [],
    signals: [],
    etsyListings: [],
  };
}
await writeFile(".deploy/reports.json", JSON.stringify(reports));
