const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icon = (name) => '<i data-icon="' + name + '"></i>';
function icons() {
  document
    .querySelectorAll("i[data-icon]")
    .forEach(
      (i) => (i.style.maskImage = "url(/icons/" + i.dataset.icon + ".svg)"),
    );
}
const unique = (arr) => [...new Set(arr)];
const options = (values, label) =>
  '<option value="">' +
  label +
  "</option>" +
  unique(values)
    .map((v) => "<option>" + esc(v) + "</option>")
    .join("");
const link = (url, label) =>
  url && /^https:\/\//i.test(url)
    ? '<a target="_blank" rel="noopener noreferrer" href="' +
      esc(url) +
      '">' +
      label +
      icon("external-link") +
      "</a>"
    : "";
const marks = { Amazon: "a", Etsy: "E", YouTube: "▶", Reddit: "r" };
function mark(s) {
  return (
    '<span title="' +
    esc(s) +
    '" class="mark ' +
    (Object.hasOwn(marks, s) ? s : "") +
    '">' +
    esc(Object.hasOwn(marks, s) ? marks[s] : s[0]) +
    "</span>"
  );
}
const symbols = {
  "Display failures": "smartphone",
  "Missing promotional credit": "ticket",
  "Camera quality": "camera",
  "Battery & charging": "battery",
  "Warranty & repairs": "shield-check",
  "Surface defects": "scan-search",
  "Missing parts": "package",
  Assembly: "wrench",
  "Strength & stability": "scale",
  "Leaks & spills": "droplets",
  Durability: "hammer",
  "Size & fit": "ruler",
  Insulation: "thermometer",
  Cleaning: "brush",
  "Delivery & packaging": "package",
  "Value for money": "tag",
  "Customer support": "headphones",
};
let data,
  view = "Overview",
  topic = "",
  expanded = false;
async function api(path, payload) {
  const response = await fetch(
    path,
    payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {},
  );
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
const concepts = {
  "whalebone.shop": {
    "Surface defects": ["finish", "A finish worth showing off."],
    "Missing parts": ["parts", "One piece. Zero screws."],
    Assembly: ["assembly", "Skip the assembly."],
  },
  "apple.com/iphone-duo": {
    "Display failures": ["display", "Protection on the inside."],
    "Missing promotional credit": ["credit", "Where’s my credit?"],
    "Camera quality": ["camera", "See it in low light."],
  },
};
function suggestedFix(f) {
  if (
    data.targetUrl &&
    /^(www\.)?whalebone\.shop$/.test(new URL(data.targetUrl).hostname)
  ) {
    const fixes = {
      "Surface defects":
        "Wrap each stand separately. Inspect the finish under bright light after a transit test.",
      "Missing parts":
        "Show the one-piece stand beside the opened box so buyers know exactly what to expect.",
      Assembly:
        "Film the setup from unboxing to placing the keyboard. Show that the stand arrives in one piece.",
    };
    if (Object.hasOwn(fixes, f.title)) return fixes[f.title];
  }
  return f.fix;
}
const hooks = {
  "Surface defects": "What protects the finish?",
  "Missing parts": "What’s in the box?",
  Assembly: "How easy is setup?",
  "Display failures": "How tough is the display?",
  "Missing promotional credit": "When will your credit arrive?",
  "Camera quality": "How do night shots look?",
  "Battery & charging": "How long does a charge last?",
  "Buttons & controls": "How do the controls feel?",
  "Warranty & repairs": "What does a repair cost?",
  "Slipping & stability": "Will it stay put?",
  "Strength & stability": "How much can it hold?",
  "Leaks & spills": "Will it leak in your bag?",
  Durability: "How does it hold up?",
  "Size & fit": "Will it fit your space?",
  Insulation: "Still hot at lunchtime?",
  Cleaning: "How easy is cleanup?",
  "Delivery & packaging": "How will it arrive?",
  "Listing accuracy": "What will yours look like?",
  "Value for money": "What does the price include?",
  "Customer support": "Who can help after checkout?",
};
let productPhoto;
const replacements = new Map();
function adBlock(topic) {
  return (
    '<div class="ad" data-topic="' +
    esc(topic) +
    '"><div class="line"><strong>Ad concept</strong><button class="blue change">Change photo</button></div><div class="creative" aria-live="polite">Preparing image…</div><input type="file" accept="image/jpeg,image/png,image/webp" hidden><div class="line"><small></small><button class="blue save" hidden>Save PNG</button></div><details class="adtools"><summary>Use Micro</summary><p>Copy a brief for your Micro agent. Review its quote, then import the square ad here.</p><button class="blue brief">Copy brief</button> · <button class="blue import-ad">Import ad</button></details></div>'
  );
}
async function sitePhoto(url) {
  const response = await fetch("/api/photo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!response.ok) throw Error();
  return createImageBitmap(await response.blob());
}
async function drawAd(box) {
  const topic = box.dataset.topic,
    url = data.targetUrl && new URL(data.targetUrl);
  const brand = url?.hostname.replace(/^www\./, "") || data.title;
  const key = url && brand + url.pathname.replace(/\/+$/, "");
  const concept = concepts[key]?.[topic],
    replacement = replacements.get(topic);
  const area = box.querySelector(".creative"),
    save = box.querySelector(".save"),
    label = box.querySelector("small"),
    file = box.querySelector("input");
  let finished = false;
  box.querySelector(".change").onclick = () => {
    finished = false;
    file.click();
  };
  box.querySelector(".import-ad").onclick = () => {
    finished = true;
    file.click();
  };
  box.querySelector(".brief").onclick = async (event) => {
    const button = event.currentTarget;
    try {
      await navigator.clipboard.writeText(
        "Use the whats-wrong skill and Micro to create one square ad for " +
          JSON.stringify(url?.href || brand) +
          ". Address this competitor complaint: " +
          JSON.stringify(topic) +
          ". Use the target product photo as the reference. Verify claims on the product site. Quote Replicate GPT Image 2.5 Flare first and ask before spending. Return the finished image file.",
      );
      button.textContent = "Brief copied";
    } catch {
      button.textContent = "Clipboard unavailable";
    }
  };
  file.onchange = async () => {
    const photo = file.files[0];
    if (!photo) return;
    try {
      if (photo.size > 10000000) throw Error();
      const bitmap = await createImageBitmap(photo);
      if (!box.isConnected) return;
      if (finished && bitmap.width !== bitmap.height) {
        bitmap.close();
        label.textContent = "Choose a square ad.";
        return;
      }
      replacement?.bitmap.close();
      replacements.set(topic, { bitmap, finished });
      render();
    } catch {
      label.textContent = "Use an image under 10 MB.";
    }
  };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  let generated = replacement?.finished;
  if (generated) ctx.drawImage(replacement.bitmap, 0, 0, 1080, 1080);
  if (concept && !replacement) {
    try {
      const img = new Image();
      img.src = "/ads/" + concept[0] + ".webp";
      await img.decode();
      ctx.drawImage(img, 0, 0, 1080, 1080);
      generated = true;
    } catch {}
  }
  const hook = replacement?.finished
    ? "Imported ad"
    : generated
      ? concept[1]
      : hooks[topic] || topic;
  if (!generated) {
    let img = replacement?.bitmap;
    if (!img && url) {
      try {
        img = await (productPhoto ??= sitePhoto(url.href));
      } catch {}
    }
    if (!box.isConnected) return;
    if (!img) {
      area.textContent =
        "Choose a product photo to create an ad for “" + topic + "”.";
      box.querySelector(".change").textContent = "Add photo";
      return;
    }
    await document.fonts.ready;
    const tone = ["#152447", "#362353", "#004e49"][
      Number(box.closest(".card").className.match(/rank(\d)/)[1])
    ];
    ctx.fillStyle = tone;
    ctx.fillRect(0, 0, 1080, 1080);
    ctx.fillStyle = "#fff";
    ctx.font = "600 40px DM";
    ctx.fillText(brand, 60, 83, 950);
    ctx.font = "800 74px DM";
    const words = hook.split(" ");
    let line = "",
      y = 200;
    for (const word of words) {
      if (ctx.measureText(line + word).width > 955) {
        ctx.fillText(line, 60, y);
        y += 83;
        line = "";
      }
      line += word + " ";
    }
    ctx.fillText(line, 60, y, 955);
    const h = 1080 - y - 66,
      scale = Math.min(1080 / img.width, h / img.height);
    ctx.fillStyle = "white";
    ctx.fillRect(0, 1080 - h, 1080, h);
    ctx.drawImage(
      img,
      (1080 - img.width * scale) / 2,
      1080 - (h + img.height * scale) / 2,
      img.width * scale,
      img.height * scale,
    );
  }
  canvas.setAttribute("role", "img");
  canvas.setAttribute(
    "aria-label",
    brand + " ad concept for " + topic + ". " + hook,
  );
  const preview = document.createElement("button");
  preview.className = "ad-preview";
  preview.setAttribute("aria-label", "Enlarge ad for " + topic);
  preview.append(canvas);
  area.replaceChildren(preview);
  preview.onclick = () => {
    modal(
      "Ad concept · " + esc(topic),
      '<canvas class="full-ad" width="1080" height="1080"></canvas><p></p><div class="line"></div>',
    );
    $("#body canvas").getContext("2d").drawImage(canvas, 0, 0);
    $("#body p").textContent =
      label.textContent +
      " · " +
      (generated && !replacement
        ? {
            display:
              "Scratch resistance addresses surface wear. It does not establish how long the screen will function.",
            camera:
              "The scene is AI-generated. Replace it with a real camera sample before using this ad.",
            credit:
              "Confirm eligibility and credit timing for the specific promotion.",
            assembly:
              "Compare the rendered stand with the real design before publishing.",
            parts:
              "Verify the model and included accessories before publishing.",
            finish:
              "Confirm the texture and finish against the product photo before publishing.",
          }[concept[0]]
        : "Check product details and claims before publishing.");
    if (url) {
      const link = document.createElement("a");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "View product page ↗";
      $("#body .line").append(link);
    }
    const download = save.cloneNode(true);
    download.onclick = () => save.click();
    $("#body .line").append(download);
  };
  label.textContent = replacement?.finished
    ? "Imported draft"
    : generated
      ? "AI draft · Micro"
      : "Photo layout";
  save.hidden = false;
  save.onclick = () => {
    const a = document.createElement("a");
    a.download =
      brand.replace(/[^a-z0-9.-]/gi, "-") +
      "-" +
      topic.toLowerCase().replace(/\W+/g, "-") +
      ".png";
    a.href = canvas.toDataURL();
    a.click();
  };
}

function show(result) {
  productPhoto = undefined;
  for (const photo of replacements.values()) photo.bitmap.close();
  replacements.clear();
  data = result;
  $("#home").hidden = true;
  $("nav").hidden = false;
  $("main").hidden = false;
  $("#source").innerHTML = options(
    data.reviews.map((r) => r.source),
    "All sources",
  );
  $("#product").innerHTML = options(
    data.reviews.map((r) => r.product),
    "All competitors",
  );
  $("#sample").textContent = data.example
    ? "Sample data"
    : data.snapshot
      ? "Saved · negative excerpts"
      : data.temporary
        ? "This tab only"
        : "Local report";
  if (data.temporary) {
    const key = "tab-" + crypto.randomUUID();
    data.reportPath = "/?report=" + key;
    sessionStorage.setItem(key, JSON.stringify(data));
  }
  const kind = $("#kind");
  kind.textContent = data.title;
  if (data.targetUrl && /^https?:\/\//i.test(data.targetUrl)) {
    const name = data.title.split(" · ")[0];
    const link = document.createElement("a");
    link.href = data.targetUrl;
    link.textContent = name;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    kind.replaceChildren(link, data.title.slice(name.length));
  }
  if (!data.example && location.search !== data.reportPath.slice(1))
    history.pushState(null, "", data.reportPath);
  view = "Overview";
  topic = "";
  expanded = false;
  render();
}
function productCard(r) {
  const swatches = {
    "Summit Travel Mug": "#547e70",
    "Clayline Studio Cup": "#cd8162",
    "Orbit Commuter": "#436693",
    "Fieldwork Tumbler": "#c89f4d",
  };
  const color =
    data.example && Object.hasOwn(swatches, r.product) && swatches[r.product];
  const placeholder = color
    ? '<svg viewBox="0 0 64 64" width="56" aria-hidden="true"><path fill="' +
      color +
      '" d="M15 14h34l-4 40q-1 5-6 5H25q-5 0-6-5Z"/><path d="M22 16l3 37" stroke="#fff" stroke-opacity=".26" stroke-width="5"/><rect x="13" y="10" width="38" height="7" rx="3" fill="#233049"/><rect x="19" y="6" width="26" height="6" rx="3" fill="#475974"/></svg>'
    : icon("package");
  const photo =
    '<span class="thumb">' +
    placeholder +
    (r.image
      ? '<img loading="eager" alt="" referrerpolicy="no-referrer" src="' +
        esc(r.image) +
        '">'
      : "") +
    "</span>";
  const name =
    '<span class="identity"><strong>' +
    esc(r.product) +
    "</strong>" +
    (r.productTitle && r.productTitle !== r.product
      ? '<span class="listingTitle">' + esc(r.productTitle) + "</span>"
      : "") +
    "</span>";
  return r.productUrl
    ? '<a class="productCard" href="' +
        esc(r.productUrl) +
        '" target="_blank" rel="noopener noreferrer">' +
        photo +
        name +
        icon("external-link") +
        "</a>"
    : '<div class="productCard">' + photo + name + "</div>";
}
function review(r) {
  const sourceLink =
    r.productUrl && /\/(dp|listing|gp\/product)\//i.test(r.url)
      ? ""
      : link(r.url, "Open source");
  return (
    '<article class="comment">' +
    productCard(r) +
    '<div class="byline">' +
    mark(r.source) +
    esc(r.source) +
    (r.rating
      ? '<span class="stars" aria-label="' +
        r.rating +
        ' stars">' +
        "★".repeat(r.rating) +
        "<span>" +
        "★".repeat(5 - r.rating) +
        "</span></span>"
      : "") +
    "</div><blockquote>“" +
    esc(r.text) +
    '”</blockquote><div class="line"><small>' +
    esc(r.topic || "4–5 stars") +
    "</small>" +
    sourceLink +
    "</div></article>"
  );
}
function render() {
  document
    .querySelectorAll("[data-view]")
    .forEach((el) =>
      el.setAttribute(
        "aria-current",
        el.dataset.view === view ? "page" : "false",
      ),
    );
  $("#heading").textContent = view === "Overview" ? "Competitor reviews" : view;
  const rows = data.reviews.filter(
    (r) =>
      (!$("#source").value || r.source === $("#source").value) &&
      (!$("#product").value || r.product === $("#product").value),
  );
  $("#reset").hidden = !($("#source").value || $("#product").value);
  const negatives = rows.filter((r) => r.topic);
  const issues = data.findings
    .map((f) => ({ ...f, items: negatives.filter((r) => r.topic === f.title) }))
    .filter((f) => f.items.length)
    .sort((a, b) => b.items.length - a.items.length);
  const ranked = issues.filter((f) => f.title !== "Other feedback");
  const top = expanded ? ranked : ranked.slice(0, 3);
  const sourceCount = unique(
    negatives.map((r) => r.source).filter((s) => s !== "Imported"),
  ).length;
  let html = "";
  if (view === "Overview") {
    html =
      '<div class="summary"><b>' +
      (data.snapshot ? "" : rows.length + "</b> entries <span>·</span> <b>") +
      negatives.length +
      "</b> negative comments <span>·</span> <b>" +
      sourceCount +
      "</b> source" +
      (sourceCount === 1 ? "" : "s") +
      "</div>";
    html +=
      '<div class="section line"><h2>' +
      (expanded ? "All complaints" : "Top complaints") +
      "</h2>" +
      (ranked.length > 3
        ? '<button class="blue" id="more">' +
          (expanded ? "Show top 3" : "See all " + ranked.length) +
          icon("chevron-down") +
          "</button>"
        : "") +
      "</div>";
    html +=
      '<div class="grid">' +
      top
        .map((f, i) => {
          const names = unique(
            f.items.map((r) => r.source).filter((s) => s !== "Imported"),
          );
          const pct = Math.round((f.items.length * 100) / negatives.length);
          return (
            '<section class="card rank' +
            (i % 3) +
            '"><div class="line"><div class="symbol">' +
            icon(symbols[f.title] || "message-square") +
            '</div><span class="rank">#' +
            (i + 1) +
            "</span></div><h3>" +
            esc(f.title) +
            '</h3><div class="metric"><strong>' +
            pct +
            '%</strong> of negative comments</div><div class="track"><div style="width:' +
            pct +
            '%"></div></div><div class="sources">' +
            names.map(mark).join("") +
            "<span>" +
            names.length +
            " source" +
            (names.length === 1 ? "" : "s") +
            '</span></div><div class="solution"><strong>' +
            icon("lightbulb") +
            "Suggested fix</strong><p>" +
            esc(suggestedFix(f)) +
            '</p></div><button class="blue evidence" data-issue="' +
            esc(f.title) +
            '">View ' +
            f.items.length +
            " comment" +
            (f.items.length === 1 ? "" : "s") +
            icon("arrow-right") +
            "</button>" +
            (i < 3 && !data.example ? adBlock(f.title) : "") +
            "</section>"
          );
        })
        .join("") +
      "</div>";
    if (!ranked.length)
      html +=
        '<p class="empty">No matching complaint patterns. Review the original comments or add more evidence.</p>';
    html +=
      '<div class="section line"><h2>Competitor breakdown</h2><button class="blue" data-go="Reviews">All reviews ' +
      icon("arrow-right") +
      '</button></div><div class="panel scroll"><table><thead><tr><th>Competitor</th><th>Source</th><th>Comments</th>' +
      (data.snapshot ? "" : "<th>Negative</th>") +
      "<th>Most common issue</th></tr></thead><tbody>";
    for (const product of unique(rows.map((r) => r.product))) {
      const group = rows.filter((r) => r.product === product),
        bad = group.filter((r) => r.topic);
      const first = ranked
        .map((f) => [f.title, bad.filter((r) => r.topic === f.title).length])
        .sort((a, b) => b[1] - a[1])[0];
      html +=
        "<tr><td>" +
        productCard(group.find((r) => r.image) || group[0]) +
        "</td><td>" +
        unique(group.map((r) => r.source))
          .map((s) => mark(s) + " " + esc(s))
          .join(" ") +
        "</td><td>" +
        '<button class="blue" data-product="' +
        esc(product) +
        '">' +
        group.length +
        (group.length === 1 ? " comment" : " comments") +
        "</button>" +
        (data.snapshot ? "" : "</td><td>" + bad.length) +
        "</td><td>" +
        (first?.[1] ? esc(first[0]) : "—") +
        "</td></tr>";
    }
    html += "</tbody></table></div>";
  } else if (view === "Reviews") {
    html =
      '<div class="section line"><h2>Original comments</h2><select aria-label="Complaint topic" id="topics">' +
      options(
        issues.map((f) => f.title),
        "All reviews",
      ) +
      '</select></div><div class="panel">' +
      (rows
        .filter((r) => !topic || r.topic === topic)
        .sort((a, b) => Number(!!b.topic) - Number(!!a.topic))
        .map(review)
        .join("") || '<p class="empty">No reviews match these filters.</p>') +
      "</div>";
  } else {
    html =
      '<div class="section"><h2>What to test next</h2></div><div class="panel">' +
      (ranked
        .map(
          (f) =>
            "<article><h3>" +
            esc(f.title) +
            "</h3><p>" +
            esc(suggestedFix(f)) +
            '</p><button class="blue" data-issue="' +
            esc(f.title) +
            '">Read evidence ' +
            icon("arrow-right") +
            "</button></article>",
        )
        .join("") || '<p class="empty">No recurring topics identified.</p>') +
      "</div>";
    html +=
      '<div class="section"><h2>Market context</h2><p>Across the full report. These signals do not count as reviews.</p></div><div class="panel">' +
      data.keywords
        .map(
          (k) =>
            '<article class="line"><strong>' +
            esc(k.term) +
            "</strong>" +
            k.volume.toLocaleString() +
            " estimated monthly Amazon searches</article>",
        )
        .join("") +
      data.signals
        .map(
          (s) =>
            "<article><small>" +
            esc(s.source) +
            "</small><h3>" +
            esc(s.title) +
            "</h3><p>" +
            esc(s.text) +
            "</p>" +
            link(s.url, "Open source") +
            "</article>",
        )
        .join("") +
      data.etsyListings
        .map((t) => "<article>Etsy · " + esc(t) + "</article>")
        .join("") +
      (!data.signals.length &&
      !data.keywords.length &&
      !data.etsyListings.length
        ? '<p class="empty">Import a Micro research file to compare workarounds, ads and keyword demand.</p>'
        : "") +
      "</div>";
  }
  if (data.limitations?.length)
    html +=
      '<details class="panel"><summary>Source notes</summary>' +
      data.limitations.map((x) => "<p>" + esc(x) + "</p>").join("") +
      "</details>";
  $("#content").innerHTML = html;
  document.querySelectorAll(".ad").forEach(drawAd);
  document.querySelectorAll(".thumb img").forEach((img) => {
    img.onerror = () => img.remove();
    if (img.complete && !img.naturalWidth) img.remove();
  });
  if ($("#topics")) $("#topics").value = topic;
  icons();
}
function modal(title, html) {
  $("#dialogTitle").textContent = title;
  $("#body").innerHTML = html;
  $("#dialog").showModal();
  $("#dialog").scrollTop = 0;
  icons();
}
$("#close").onclick = () => $("#dialog").close();
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || !data) return;
  const { view: v, go, issue, product } = b.dataset;
  if (v || go || issue || product) {
    if (product) $("#product").value = product;
    view = v || go || "Reviews";
    topic = issue || "";
    history.replaceState(
      null,
      "",
      location.pathname +
        location.search +
        (issue ? "#" + encodeURIComponent(issue) : ""),
    );
    render();
    window.scrollTo(0, 0);
  }
  if (b.id === "more") {
    expanded = !expanded;
    render();
  }
  if (b.id === "reset") {
    $("#source").value = $("#product").value = topic = "";
    render();
  }
});
$("#filters").onchange = () => {
  topic = "";
  render();
};
$("#content").onchange = (e) => {
  if (e.target.id === "topics") {
    topic = e.target.value;
    history.replaceState(
      null,
      "",
      location.pathname +
        location.search +
        (topic ? "#" + encodeURIComponent(topic) : ""),
    );
    render();
  }
};
$("#skill").onclick = () =>
  modal(
    "Agent skill",
    "<p>Connect Micro to your agent and install the skill from the repository. Start this local server before running it.</p><pre>npx skills add eddieberklee/whats-wrong --skill whats-wrong</pre><p>Try asking your agent to find recurring complaints about a competing product. It should show quotes before placing paid orders.</p>" +
      link(
        "https://github.com/eddieberklee/whats-wrong/tree/main/skills/whats-wrong",
        "View skill",
      ),
  );
$("#export").onclick = () => {
  if (!data) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = "competitor-reviews.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("#add").onclick = () => {
  modal("Add reviews", $("#import").innerHTML);
  const business = $("#business input"),
    term = $("#suggest input"),
    submit = $("#body form button");
  const prompt = () => {
    $("#suggest textarea").value =
      "Use the whats-wrong skill for " +
      business.value +
      " in the category “" +
      term.value +
      "”. Include the original company or product URL as targetUrl in the evidence JSON. Verify the brand with CompanyEnrich. Find competing listings on Amazon and Etsy, exclude our own brand, then check reviews, Reddit and YouTube for recurring complaints. Quote costs before spending. Return the local report link.";
  };
  term.oninput = prompt;
  business.oninput = () => {
    $("#suggest").hidden = true;
    submit.textContent = "Find search terms";
  };
  const label = () =>
    $("#mode").value !== "business"
      ? "Analyze reviews"
      : $("#suggest").hidden
        ? "Find search terms"
        : "Copy agent request";
  $("#mode").onchange = () => {
    submit.textContent = label();
    document
      .querySelectorAll("form section")
      .forEach((s) => (s.hidden = s.id !== $("#mode").value));
    $("#error").textContent = "";
  };
  $("#body form").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("#body form button");
    btn.disabled = true;
    btn.textContent = "Analyzing…";
    $("#error").textContent = "";
    try {
      let payload;
      if ($("#mode").value === "business") {
        if (!$("#suggest").hidden) {
          await navigator.clipboard.writeText($("#suggest textarea").value);
          $("#dialogTitle").textContent = "Agent request copied";
          return;
        }
        const raw = business.value.trim();
        const url = new URL(raw.includes("://") ? raw : "https://" + raw);
        if (/(^|\.)(amazon|etsy)\./i.test(url.hostname))
          throw Error(
            "Choose the product link option for a marketplace listing.",
          );
        const lookup = await api("/api/diagnose", { url: url.origin });
        term.value =
          lookup.title?.split(/[|–—]/)[0].trim() ||
          lookup.headline ||
          url.hostname;
        $("#suggest").hidden = false;
        prompt();
        return;
      }
      if ($("#mode").value === "link")
        payload = await api("/api/diagnose", {
          url: $("#link input").value.trim(),
          listing: true,
        });
      else if ($("#mode").value === "json")
        payload = JSON.parse($("#json textarea").value);
      else {
        const product = $("#paste input").value.trim();
        if (!product) throw Error("Enter a product name.");
        payload = {
          reviews: $("#paste textarea")
            .value.trim()
            .split(/\n+/)
            .map((line) => {
              const match = line.trim().match(/^([1-5])[\s,:-]+(.+)$/);
              if (!match)
                throw Error(
                  "Start each line with a rating from 1 to 5, then a space and the comment.",
                );
              return {
                product,
                source: $("#paste select").value,
                productUrl: $("#listingUrl").value.trim(),
                image: $("#imageUrl").value.trim(),
                rating: Number(match[1]),
                text: match[2],
              };
            }),
        };
      }
      if (payload?.example)
        throw Error(
          "Sample exports cannot be mixed with live data. Open the home page for sample data.",
        );
      if (!payload || !Array.isArray(payload.reviews))
        throw Error("Import JSON with a reviews array.");
      if (data && !data.example && !data.snapshot) {
        for (const key of ["reviews", "signals", "keywords", "limitations"])
          payload[key] = [...(data[key] || []), ...(payload[key] || [])];
        payload.query ??= data.title;
      }
      if (!payload.targetUrl) {
        const typed = business.value.trim();
        payload.targetUrl = typed
          ? typed.includes("://")
            ? typed
            : "https://" + typed
          : !data?.snapshot
            ? data?.targetUrl
            : undefined;
      }
      payload.reviews = payload.reviews.filter((r) => r?.rating !== null);
      const result = await api("/api/market", payload);
      show(result);
      $("#dialog").close();
    } catch (err) {
      $("#error").textContent = err.message;
    } finally {
      btn.disabled = false;
      btn.textContent = label();
    }
  };
};
icons();
const id = new URLSearchParams(location.search).get("report");
window.onpopstate = () => location.reload();
$("#manual").onclick = () => {
  $("#add").click();
  $("#mode").value = "link";
  $("#mode").onchange();
};
const field = $("#lookup input");
$("#lookup").onsubmit = async (e) => {
  e.preventDefault();
  const btn = $("#lookup button"),
    raw = field.value.trim();
  if (btn.disabled) return;
  btn.disabled = true;
  $("#notice").textContent = "Looking up this company…";
  try {
    const url = new URL(raw.includes("://") ? raw : "https://" + raw);
    if (
      !url.hostname.includes(".") ||
      !/^https?:$/.test(url.protocol) ||
      url.username ||
      url.password
    )
      throw Error("Enter a public company URL, such as example.com.");
    const lookup = await api("/api/diagnose", {
      url: url.origin + url.pathname,
      company: true,
    });
    if (lookup.reviews) {
      show(lookup);
      window.scrollTo(0, 0);
    } else {
      $("#add").click();
      $("#dialogTitle").textContent = url.hostname;
      $("#body form>p").textContent =
        "Check the suggested category. Copy the request to your agent, or choose another import method to add reviews directly.";
      $("#business input").value = url.origin + url.pathname;
      $("#suggest input").value =
        lookup.title?.split(/[|–—]/)[0].trim() ||
        lookup.headline ||
        url.hostname;
      $("#suggest").hidden = false;
      $("#suggest input").oninput();
      $("#mode").onchange();
    }
    $("#notice").textContent = "";
  } catch (err) {
    $("#notice").textContent =
      err.message + " You can also import reviews below.";
  } finally {
    btn.disabled = false;
  }
};
try {
  if (id) {
    if (id.startsWith("tab-") && sessionStorage.getItem(id)) {
      const stored = JSON.parse(sessionStorage.getItem(id));
      stored.temporary = false;
      show(stored);
      $("#sample").textContent = "This tab only";
    } else show(await api("/api/report?id=" + encodeURIComponent(id)));
    const chosen = decodeURIComponent(location.hash.slice(1));
    if (data.findings.some((f) => f.title === chosen)) {
      view = "Reviews";
      topic = chosen;
      render();
    }
  } else {
    const sample = await api("/api/diagnose", { example: "all" });
    if (location.search === "?sample=1") show(sample);
    else {
      const max = sample.findings[0].count;
      $("#mini").innerHTML = sample.findings
        .filter((f) => f.title !== "Other feedback")
        .slice(0, 3)
        .map(
          (f) =>
            '<div class="line"><strong>' +
            esc(f.title) +
            '</strong><div class="track"><div style="width:' +
            (f.count * 100) / max +
            '%"></div></div>' +
            f.count +
            " comments</div>",
        )
        .join("");
      for (const name of await api("/api/saved")) {
        const b = document.createElement("button");
        b.textContent = "Open saved report · " + name;
        b.onclick = () => {
          field.value = name;
          $("#lookup").requestSubmit();
        };
        $("#saved").append(b);
      }
    }
  }
} catch (e) {
  $("#notice").textContent = e.message;
}
