import * as cheerio from "cheerio";
import ipaddr from "ipaddr.js";
import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 4;
const spaces = (s) => (s || "").replace(/\s+/g, " ").trim();
const clip = (s, n = 180) => spaces(s).slice(0, n);
const removeHidden = ($) =>
  $(
    'script, style, template, noscript, svg, [hidden], [aria-hidden="true"], [style*="display:none"], [style*="display: none"], [style*="visibility:hidden"], [style*="visibility: hidden"]',
  ).remove();
const bodyText = ($) =>
  spaces(
    $("body")
      .find("*")
      .addBack()
      .contents()
      .filter((_, el) => el.type === "text")
      .map((_, el) => $(el).text())
      .get()
      .join(" "),
  );
function assertNotChallenge($, body) {
  if (
    $(
      'form[action*="validateCaptcha"], form[action*="challenge-platform"], input[name="amzn"]',
    ).length ||
    /\b(?:enter the characters you see below|verify you are human|verify you're human|unusual traffic from your computer|sorry, we just need to make sure you're not a robot|captcha challenge)\b/i.test(
      body,
    )
  ) {
    throw new Error(
      "The website returned a verification or blocking page instead of the requested page.",
    );
  }
}

// Require globally routable addresses, including for IPv4-mapped IPv6 addresses.
export function isPublicAddress(address) {
  try {
    let ip = ipaddr.parse(address);
    if (ip.kind() === "ipv6" && ip.isIPv4MappedAddress())
      ip = ip.toIPv4Address();
    if (ip.range() !== "unicast") return false;
    if (ip.kind() === "ipv6" && !ip.match(ipaddr.parseCIDR("2000::/3")))
      return false;
    return true;
  } catch {
    return false;
  }
}

function validateURL(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a valid public HTTP or HTTPS URL.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.port && !["80", "443"].includes(url.port))
  ) {
    throw new Error(
      "Only public HTTP or HTTPS URLs without credentials or unusual ports are supported.",
    );
  }
  url.hash = "";
  return url;
}

async function resolvePublic(url) {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const literal = net.isIP(hostname);
  const records = literal
    ? [{ address: hostname, family: literal }]
    : await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records.length || records.some((r) => !isPublicAddress(r.address)))
    throw new Error("The URL must resolve only to public internet addresses.");
  return records[0];
}

export async function fetchPage(initial, image = false) {
  let url = validateURL(initial);
  const deadline = Date.now() + TIMEOUT_MS;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const remaining = () => Math.max(0, deadline - Date.now());
    const record = await Promise.race([
      resolvePublic(url),
      new Promise((_, reject) => {
        const t = setTimeout(
          () => reject(new Error("The website took too long to respond.")),
          remaining(),
        );
        t.unref();
      }),
    ]);
    if (!remaining()) throw new Error("The website took too long to respond.");
    const response = await new Promise((resolve, reject) => {
      const transport = url.protocol === "https:" ? https : http;
      const req = transport.get(
        url,
        {
          agent: false,
          family: record.family,
          headers: {
            "user-agent": "WhatsWrong/1.0 (+homepage diagnostic)",
            accept: image
              ? "image/jpeg,image/webp,image/png"
              : "text/html,application/xhtml+xml",
          },
          lookup: (_host, _options, callback) =>
            callback(null, record.address, record.family),
        },
        (res) => {
          const status = res.statusCode || 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            resolve({ redirect: res.headers.location });
            return;
          }
          if (status === 403 || status === 429) {
            res.resume();
            reject(
              new Error(`The website blocked the request (HTTP ${status}).`),
            );
            return;
          }
          if (status < 200 || status >= 300) {
            res.resume();
            reject(new Error(`Website returned HTTP ${status}.`));
            return;
          }
          if (
            image
              ? !/^image\/(png|jpeg|webp)$/i.test(
                  res.headers["content-type"]?.split(";")[0],
                )
              : !/^\s*(text\/html|application\/xhtml\+xml)(?:\s*;|\s*$)/i.test(
                  res.headers["content-type"] || "",
                )
          ) {
            res.resume();
            reject(new Error("The URL did not return an HTML page."));
            return;
          }
          const chunks = [];
          let size = 0;
          res.on("data", (chunk) => {
            size += chunk.length;
            if (size > MAX_BYTES) {
              req.destroy(new Error("The page is too large to analyze."));
              return;
            }
            chunks.push(chunk);
          });
          res.on("end", () =>
            resolve(
              image
                ? {
                    bytes: Buffer.concat(chunks),
                    type: res.headers["content-type"].split(";")[0],
                  }
                : { html: Buffer.concat(chunks).toString("utf8") },
            ),
          );
          res.on("error", reject);
          res.on("aborted", () =>
            reject(new Error("The website closed the response early.")),
          );
        },
      );
      const timer = setTimeout(
        () => req.destroy(new Error("The website took too long to respond.")),
        remaining(),
      );
      req.on("close", () => clearTimeout(timer));
      req.on("error", reject);
    });
    if (!response.redirect) {
      if (image) return response;
      const $ = cheerio.load(response.html);
      removeHidden($);
      assertNotChallenge($, bodyText($));
      return { url: url.href, html: response.html };
    }
    if (redirects === MAX_REDIRECTS)
      throw new Error("The website redirected too many times.");
    url = validateURL(new URL(response.redirect, url).href);
  }
}

function listingMarketplace(value) {
  try {
    const { hostname, pathname } = new URL(value);
    if (
      /^(?:www\.|smile\.)?amazon\.(?:com|ca|co\.uk|de|fr|it|es|nl|se|pl|com\.au|co\.jp|in|com\.mx|com\.br)$/i.test(
        hostname,
      ) &&
      /\/dp\/[a-z0-9]{10}(?:[/?]|$)/i.test(pathname)
    )
      return "Amazon";
    if (
      /^(?:www\.)?etsy\.com$/i.test(hostname) &&
      /^\/listing\/\d+(?:\/|$)/i.test(pathname)
    )
      return "Etsy";
  } catch {
    /* Leave unknown URLs to the general page analysis. */
  }
  return null;
}

function analyzeListing($, url, pageTitle, headline, body, marketplace) {
  const productTitle =
    clip(
      marketplace === "Amazon"
        ? $("#productTitle").first().text()
        : $("h1").first().text(),
    ) || headline;
  const title = productTitle || pageTitle;
  const findings = [];
  const passed = [];
  const add = (title, evidence, fix, priority) =>
    findings.push({ title, evidence, fix, priority });
  if (productTitle)
    passed.push(`A product title is present: “${productTitle}”.`);
  else
    add(
      "Make the product title clear",
      `No product title was found in the ${marketplace} listing HTML.`,
      "Give the listing a specific product title that identifies the item.",
      "High",
    );
  const priceText =
    marketplace === "Amazon"
      ? spaces(
          $(
            ".a-price .a-offscreen, #priceblock_ourprice, #priceblock_dealprice",
          )
            .first()
            .text(),
        )
      : spaces(
          $(
            '[data-buy-box-region="price"], [data-selector="price-only"], [data-testid="price"]',
          )
            .first()
            .text(),
        );
  if (priceText || /(?:[$£€]\s?\d|\b(?:USD|GBP|EUR|CAD|AUD)\s*\d)/i.test(body))
    passed.push("A price appears in the listing HTML.");
  else
    add(
      "Check the listing price",
      "No recognizable price was found in the listing HTML.",
      "Make sure shoppers can see the current price and any required options.",
      "High",
    );
  if (
    /\b(?:reviews?|ratings?|stars?)\b/i.test(body) ||
    $(
      '[data-hook="rating-out-of-text"], #acrCustomerReviewText, [data-testid="reviews-panel"]',
    ).length
  )
    passed.push("The listing includes a review or rating signal.");
  else
    add(
      "Build buyer confidence",
      "No recognizable review or rating signal was found in the listing HTML.",
      "Make product details and policies clear, and invite eligible buyers to leave honest reviews.",
      "Medium",
    );
  const detail =
    marketplace === "Amazon"
      ? spaces($("#feature-bullets").text())
      : spaces(
          $(
            '[data-product-details-description-text-content], [data-testid="listing-description"], #listing-page-cart',
          ).text(),
        );
  if (
    detail.length >= 40 ||
    /\b(?:product details|item details|item description|about this item)\b/i.test(
      body,
    )
  )
    passed.push("The listing includes product-detail text.");
  else
    add(
      "Explain the product details",
      "No recognizable product details section was found in the listing HTML.",
      "Describe the materials, dimensions, contents, and other details buyers need.",
      "Medium",
    );
  if (
    /\b(?:shipping|delivery|dispatch|delivers|returns?|returnable)\b/i.test(
      body,
    )
  )
    passed.push("The listing mentions delivery or returns.");
  else
    add(
      "Make delivery and returns clear",
      "No recognizable delivery or return language was found in the listing HTML.",
      "Check that delivery estimates and return terms are visible to shoppers.",
      "Medium",
    );
  return { url, title, headline: productTitle, findings, passed };
}

export function analyze(html, url) {
  const $ = cheerio.load(String(html));
  const title = clip($("title").first().text());
  removeHidden($);
  const headline = clip($("h1").first().text());
  const body = bodyText($);
  assertNotChallenge($, body);
  const marketplace = listingMarketplace(url);
  if (marketplace)
    return analyzeListing($, String(url), title, headline, body, marketplace);
  const findings = [];
  const passed = [];
  const add = (title, evidence, fix, priority) =>
    findings.push({ title, evidence, fix, priority });
  if (!title)
    add(
      "Add a page title",
      "No HTML title was found.",
      "Write a concise title that names the product and its main benefit.",
      "Medium",
    );
  else if (title.length < 15)
    add(
      "Make the page title more descriptive",
      `The title is “${title}”.`,
      "Add a clear description of the product or its benefit to the title.",
      "Low",
    );
  else passed.push("The page has a descriptive title.");
  if (!headline)
    add(
      "Add a clear main headline",
      "No visible H1 heading was found in the page HTML.",
      "Add a prominent H1 that tells visitors what you offer and who it helps.",
      "High",
    );
  else if (headline.length < 15)
    add(
      "Make the main headline more specific",
      `The H1 reads “${headline}”.`,
      "Explain the offer and its main benefit in the headline.",
      "Medium",
    );
  else passed.push("The page has a main headline.");
  const actions = $('a, button, input[type="submit"]')
    .toArray()
    .map((el) => {
      const element = $(el);
      return {
        text: clip(
          element.text() || element.attr("value") || element.attr("aria-label"),
          100,
        ),
        href: element.attr("href"),
        isAnchor: el.name === "a",
      };
    })
    .filter(
      (a) =>
        a.text &&
        (!a.isAnchor ||
          (a.href &&
            a.href.trim() &&
            !/^(?:#|javascript:)/i.test(a.href.trim()))),
    );
  const cta = actions.find((a) =>
    /\b(get started|start (?:free|now|today)|try (?:it |for )?free|sign up|create (?:an )?account|book (?:a |your )?(?:demo|call|consultation)|request (?:a )?demo|buy now|shop now|add to cart|order now|contact (?:us|sales)|join (?:now|the waitlist)|download|subscribe)\b/i.test(
      a.text,
    ),
  );
  if (!cta)
    add(
      "Make the next step clear",
      "No recognizable primary action was found in visible links or buttons.",
      "Add a specific action such as “Start free,” “Book a demo,” or “Shop now” near the main offer.",
      "High",
    );
  else passed.push(`A recognizable action is present: “${cta.text}”.`);
  if (
    !/\b(review|reviews|testimonial|testimonials|rated|rating|trusted by|case stud(?:y|ies)|as seen (?:in|on)|money.back guarantee|guarantee)\b/i.test(
      body,
    )
  )
    add(
      "Add evidence that builds trust",
      "No recognizable reviews, customer proof, or guarantee text was found in the page HTML.",
      "Show a relevant review, customer example, or specific guarantee near the offer.",
      "Medium",
    );
  else passed.push("The page mentions customer proof or a guarantee.");
  const priceLink = $("a")
    .toArray()
    .some((el) => /\b(pricing|prices|plans)\b/i.test(spaces($(el).text())));
  if (
    !priceLink &&
    !/(?:[$€£]\s?\d|\b(?:pricing|price|per month|per year|free trial)\b)/i.test(
      body,
    )
  )
    add(
      "Make pricing easier to find",
      "No pricing link, price, or pricing language was found in the page HTML.",
      "Show a starting price or link to pricing; if pricing varies, explain how visitors can get a quote.",
      "Medium",
    );
  else passed.push("The page includes a pricing signal or pricing link.");
  if (!body || body.length < 80)
    add(
      "Check what visitors can see",
      `Only ${body.length} characters of visible page text were found in the HTML.`,
      "Make sure the main offer and actions are available when the page first loads.",
      "High",
    );
  return { url: String(url), title, headline, findings, passed };
}

export async function diagnose(url) {
  const page = await fetchPage(url);
  return analyze(page.html, page.url);
}
