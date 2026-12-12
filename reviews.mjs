import { load } from "cheerio/slim";

const rules = [
  [
    "Display failures",
    /inner (?:screen|display)|internal display|outer display|folding (?:screen|crease)|display.{0,24}(?:flicker|shut off)|screen.{0,52}(?:black|broke|fail|flash|stop|crack|doesn.t work|damage|gone crazy)|(?:left|cover|front) screen|sticking the screen|when expanded does not function|tap to wake/i,
    "Run repeated fold tests and check touch response at the crease. Offer a clear screen replacement price before purchase.",
  ],
  [
    "Missing promotional credit",
    /gift card|tarjeta de regalo|trade[ -]in/i,
    "Show the promised credit, eligibility and delivery date in the order tracker. Add a way to report a missing credit.",
  ],
  [
    "Camera quality",
    /camera.{0,38}(?:terrible|horrible|went out|quality|sensors)|quality of camera|terrible cameras|lens.{0,24}condensation/i,
    "Test indoor shots and lens fogging after temperature changes. Show unedited sample photos in matching conditions.",
  ],
  [
    "Battery & charging",
    /charging port|charg(?:e|ing).{0,40}(?:multiple|capped|fail)|battery.{0,20}(?:drain|night)|loses 30%|wallwort/i,
    "Measure idle drain overnight and charging speed with common adapters. State which accessories come in the box.",
  ],
  [
    "Buttons & controls",
    /volume (?:rocker|buttons)|lock and unlock button/i,
    "Cycle the volume keys during durability tests and provide an on-screen alternative if a button fails.",
  ],
  [
    "Warranty & repairs",
    /warranty|care plus|repair center/i,
    "Show repair eligibility and expected out-of-pocket costs before customers book a service visit.",
  ],
  [
    "Slipping & stability",
    /slides off|non-slip pads|sliding off/i,
    "Add non-slip feet and a raised front lip. Check that a fully loaded stand stays put when the desk moves.",
  ],

  [
    "Missing parts",
    /missing (?:the |a |one |some )?(?:necessary )?(?:parts?|hardware|pieces?|bars?|rods?|screws?)|bars? missing|only came with one bar|rods? .{0,40}fallen out/i,
    "Pack hardware in a sealed, labeled bag. Check the weight of each kit and add a parts checklist.",
  ],
  [
    "Surface defects",
    /scratch|scuff|smudge|black dye|stained my hands/i,
    "Separate metal hardware from finished surfaces. Unpack a shipment after a transit test and inspect it under bright light.",
  ],
  [
    "Assembly",
    /no instructions|without (?:any )?instruction|difficult to assemble|hard to assemble|assembly (?:is |was )?(?:hard|difficult|confusing)|peel the film/i,
    "Include a parts diagram and a short assembly video. Ask someone new to assemble a sample without help.",
  ],
  [
    "Strength & stability",
    /too thin|thinner|super thin|flims|wobbl|unstable|tipp?ing over|too weak|not sturdy/i,
    "Test the maximum supported load and show how the product behaves when bumped. Publish the measured limit.",
  ],
  [
    "Leaks & spills",
    /\b(leak\w*|spill\w*|drip\w*|soaked|seal fails)\b/i,
    "Fill a sample, invert it over paper for ten minutes and repeat after washing. Show the result before promising a leakproof seal.",
  ],
  [
    "Durability",
    /\b(broke\w*|break\w*|crack\w*|chipped|peel\w*|rust\w*|fell apart|snapped|flimsy|tore|ripped|scratched|stopped working)\b/i,
    "Identify the failed part in these reviews. Repeat that use on a sample and check for damage before shipping.",
  ],
  [
    "Size & fit",
    /\b(fit\w*|small\w*|large\w*|too (big|tight|loose|wide|narrow|short|tall)|size|bulky)\b/i,
    "Publish exact measurements with a scale photo. Test the fit against the most common use case in these reviews.",
  ],
  [
    "Insulation",
    /\b(warm|cold|hot|ice melted|temperature|lukewarm|insulat\w*)\b/i,
    "Measure temperature after two, four and eight hours. List the tested conditions alongside the result.",
  ],
  [
    "Cleaning",
    /\b(clean\w*|mold\w*|smell\w*|odor|dishwash\w*|stain\w*)\b/i,
    "Run a wash test, inspect hard-to-reach areas and include illustrated care instructions.",
  ],
  [
    "Delivery & packaging",
    /\b(shipp\w*|deliver\w*|arrived|late|package\w*|packaging|damaged|dented)\b/i,
    "Check delivery promises against actual transit times and test the packaging with a drop from counter height.",
  ],
  [
    "Listing accuracy",
    /misleading|not as (pictured|described|advertised)|different colo[u]?r|wrong (item|colo[u]?r)|looks nothing|promo pictures|not transparent/i,
    "Compare the shipped item to the listing photos and description. Show each variant in natural light.",
  ],
  [
    "Value for money",
    /overpriced|expensive|waste of money|not worth|too much money/i,
    "Explain what the price includes and compare the supplied quantity and materials with alternatives.",
  ],
  [
    "Customer support",
    /customer (service|support)|no response|refund|return policy|never replied/i,
    "Test a return request end to end. Publish a realistic reply time and a clear escalation path.",
  ],
  [
    "Other feedback",
    /./s,
    "Read these reviews individually before deciding whether they share a cause.",
  ],
];
export function marketplace(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return;
    if (
      /^(www\.)?etsy\.com$/.test(u.hostname) &&
      /\/listing\/\d+/.test(u.pathname)
    )
      return "Etsy";
    if (
      /^(www\.)?amazon\.(com|ca|co\.uk|de|in|com\.au|fr|it|es|co\.jp)$/.test(
        u.hostname,
      ) &&
      /\/(dp|gp\/product|product-reviews)\/[a-z0-9]{10}\b/i.test(u.pathname)
    )
      return "Amazon";
  } catch {}
}
const clean = (v, max = 3000) =>
  typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
export function productImage(value) {
  try {
    const u = new URL(value);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      [
        "m.media-amazon.com",
        "images-na.ssl-images-amazon.com",
        "i.etsystatic.com",
      ].includes(u.hostname)
    )
      return u.href;
  } catch {}
}
function listing(value) {
  const source = marketplace(value);
  if (!source) return;
  const u = new URL(value);
  if (source === "Etsy")
    return u.origin + "/listing/" + u.pathname.match(/\/listing\/(\d+)/)[1];
  return (
    u.origin.replace("://amazon.", "://www.amazon.") +
    "/dp/" +
    u.pathname
      .match(/\/(?:dp|gp\/product|product-reviews)\/([a-z0-9]{10})/i)[1]
      .toUpperCase()
  );
}
function productDetails(row, catalog) {
  const asin = row.asin || row.product;
  const productUrl =
    listing(row.productUrl) ||
    listing(row.url) ||
    (row.source === "Amazon" && /^[A-Z0-9]{10}$/.test(asin)
      ? "https://www.amazon.com/dp/" + asin
      : undefined);
  const info = catalog.get(productUrl);
  return {
    productUrl,
    productTitle: clean(row.productTitle || info?.title, 200),
    image: productImage(row.image) || productImage(info?.image),
  };
}
export function report({
  reviews = [],
  query,
  amazon,
  etsy,
  signals = [],
  keywords = [],
}) {
  if (
    !Array.isArray(reviews) ||
    (!reviews.length && !signals?.length && !keywords?.length) ||
    reviews.length > 1000
  )
    throw Error("Supply 1 to 1,000 reviews with star ratings.");
  const catalog = new Map();
  for (const item of [
    ...(Array.isArray(signals) ? signals : []),
    ...(Array.isArray(etsy) ? etsy : []),
    amazon,
  ]) {
    const url = listing(item?.url);
    if (url) catalog.set(url, item);
  }
  const seen = new Set(),
    rows = [];
  for (const r of reviews) {
    const text = clean(r?.text),
      rating = Number(r?.rating);
    if (!text || !Number.isInteger(rating) || rating < 1 || rating > 5)
      throw Error(
        "Each review needs text and a whole star rating from 1 to 5.",
      );
    const source = [
      "Amazon",
      "Etsy",
      "TikTok Shop",
      "App Store",
      "Trustpilot",
      "Google Maps",
    ].includes(r.source)
      ? r.source
      : "Imported";
    const product =
      clean(r.product, 120) ||
      (source === "Amazon" && clean(amazon?.title, 120)) ||
      "Unnamed product";
    const details = productDetails(r, catalog);
    const key = JSON.stringify([
      source,
      details.productUrl || product,
      text.toLowerCase(),
    ]);
    if (seen.has(key)) continue;
    seen.add(key);
    const title = clean(r.title, 200);
    const topic =
      rating <= 3
        ? rules.find(([, re]) => re.test(title + " " + text))[0]
        : null;
    rows.push({
      source,
      product,
      ...details,
      rating,
      text,
      title,
      topic,
      url:
        typeof r.url === "string" && /^https:\/\//i.test(r.url)
          ? r.url
          : undefined,
    });
  }
  if (Array.isArray(signals))
    for (const s of signals.slice(0, 300)) {
      const text = clean(s?.text),
        source = s?.source === "YouTube comments" ? "YouTube" : s?.source;
      if (
        ![
          "Reddit",
          "YouTube",
          "Samsung Community",
          "Linus Tech Tips",
          "note.com",
        ].includes(source) ||
        !text ||
        !(
          s.negative === true ||
          (s.negative == null &&
            s.source !== "YouTube" &&
            /\b(broke|broken|cracked|leaks|leaked|scratched|damaged|missing parts|fell apart|wobbles|flimsy|doesn.t fit)\b/i.test(
              text,
            ) &&
            !/\b(no|never|not|doesn.t) (leaks?|broken|damaged|flimsy|wobble|scratches)\b/i.test(
              text,
            ))
        )
      )
        continue;
      const key = JSON.stringify([source, text.toLowerCase()]);
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        source,
        product: clean(s.product, 120) || "Product unspecified",
        ...productDetails(s, catalog),
        rating: null,
        text,
        title: "",
        topic: rules.find(([, re]) => re.test(text))[0],
        url:
          typeof s.url === "string" && /^https:\/\//i.test(s.url)
            ? s.url
            : undefined,
      });
    }
  const findings = rules
    .flatMap(([title, , fix]) => {
      const matches = rows.filter((r) => r.topic === title);
      return matches.length
        ? [
            {
              title,
              fix,
              sources: [
                ...new Set(
                  matches.map((r) => r.source).filter((s) => s !== "Imported"),
                ),
              ],
              count: matches.length,
              evidence: matches[0].text,
              priority:
                matches.length >= 3
                  ? "High"
                  : matches.length === 2
                    ? "Medium"
                    : "Low",
            },
          ]
        : [];
    })
    .sort((a, b) => b.count - a.count);
  const negative = rows.filter((r) => r.topic).length;
  return {
    title: clean(query, 100) || "Competitor reviews",
    headline: negative + " negative comments in " + rows.length + " entries",
    findings,
    passed: [],
    reviews: rows,
    etsyListings: Array.isArray(etsy)
      ? etsy
          .slice(0, 64)
          .map((e) => clean(e?.title, 160))
          .filter(Boolean)
      : [],
  };
}
export function extract(html, url) {
  const source = marketplace(url);
  if (!source) throw Error("Use an Etsy or Amazon product link.");
  const $ = load(html),
    product = clean(
      $("#productTitle, h1").first().text() || $("title").text(),
      120,
    );
  const image = productImage(
    $("#landingImage").attr("src") ||
      $('meta[property="og:image"]').attr("content"),
  );
  const reviews = [];
  function add(text, stars, title) {
    const rating = Number(
      String(stars)
        .trim()
        .match(/^([1-5])(?:[.,]0+)?(?:\s|$)/)?.[1],
    );
    if (clean(text) && rating)
      reviews.push({ text, rating, title, source, product, url, image });
  }
  if (source === "Amazon")
    $('[data-hook="review"]').each((_, el) => {
      const row = $(el);
      add(
        row.find('[data-hook="review-body"]').text(),
        row
          .find(
            '[data-hook="review-star-rating"],[data-hook="cmps-review-star-rating"]',
          )
          .first()
          .text(),
        row
          .find('[data-hook="review-title"] span:not(.a-icon-alt)')
          .last()
          .text(),
      );
    });
  else
    $('[data-review-id], [data-review-region="review"]').each((_, el) => {
      const row = $(el);
      add(
        row.find('[id^="review-preview"], [data-review-text]').first().text(),
        row.find('input[name="rating"]').val() ||
          row.find('[aria-label*="out of 5"]').attr("aria-label"),
      );
    });
  if (!reviews.length) {
    function visit(obj, depth = 0) {
      if (!obj || typeof obj !== "object" || depth > 12) return;
      if (Array.isArray(obj)) return obj.forEach((o) => visit(o, depth + 1));
      if ([obj["@type"]].flat().includes("Product"))
        for (const r of [obj.review].flat())
          if (r) add(r.reviewBody, r.reviewRating?.ratingValue, r.name);
      visit(obj["@graph"], depth + 1);
      visit(obj.mainEntity, depth + 1);
    }
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        visit(JSON.parse($(el).text()));
      } catch {}
    });
  }
  if (!reviews.length)
    throw Error(
      "No readable rated reviews on this page. Paste reviews or use the Micro skill.",
    );
  return reviews;
}
