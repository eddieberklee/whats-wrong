import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, diagnose, fetchPage, isPublicAddress } from "./engine.mjs";

const complete = `<!doctype html><html><head><title>Acme — easier team planning</title></head><body>
<h1>Plan your team's work in one place</h1><p>Bring your projects and people together and make progress every day with a shared plan.</p>
<a href="/signup">Start free</a><a href="/pricing">Pricing</a><p>Trusted by thousands of customers</p></body></html>`;

test("recognizes grounded signals on a complete homepage", () => {
  const result = analyze(complete, "https://example.com/");
  assert.equal(result.title, "Acme — easier team planning");
  assert.equal(result.headline, "Plan your team's work in one place");
  assert.deepEqual(result.findings, []);
  assert.equal(result.passed.length, 5);
});

test("reports absent signals without inventing evidence", () => {
  const result = analyze(
    "<html><body><p>Welcome to our site. We make things for teams and individuals all over the world every day.</p></body></html>",
    "https://example.com/",
  );
  assert.equal(result.title, "");
  assert.equal(result.headline, "");
  assert.ok(
    result.findings.some(
      (f) =>
        f.title === "Add a clear main headline" &&
        f.evidence.includes("No visible H1"),
    ),
  );
  assert.ok(
    result.findings.some((f) => f.title === "Make the next step clear"),
  );
  for (const f of result.findings) {
    assert.ok(f.evidence && f.fix);
    assert.ok(["High", "Medium", "Low"].includes(f.priority));
  }
});

test("does not count hidden text, scripts, or empty anchor actions as visible proof", () => {
  const result = analyze(
    `<html><body><h1 hidden>A hidden but long headline</h1><script>reviews pricing</script><div style="display: none">trusted by customers</div><a href="#">Start free</a><p>${"Visible filler ".repeat(10)}</p></body></html>`,
    "https://example.com",
  );
  assert.equal(result.headline, "");
  assert.ok(
    result.findings.some((f) => f.title === "Add evidence that builds trust"),
  );
  assert.ok(
    result.findings.some((f) => f.title === "Make pricing easier to find"),
  );
  assert.ok(
    result.findings.some((f) => f.title === "Make the next step clear"),
  );
});

test("blocks private, reserved, mapped, and special-purpose addresses", () => {
  for (const ip of [
    "127.0.0.1",
    "10.0.0.1",
    "169.254.169.254",
    "100.64.0.1",
    "192.0.0.9",
    "192.0.2.1",
    "198.18.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "2001:db8::1",
    "2002:0808:0808::1",
    "not an address",
  ]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  for (const ip of [
    "8.8.8.8",
    "1.1.1.1",
    "2606:4700:4700::1111",
    "::ffff:8.8.8.8",
  ])
    assert.equal(isPublicAddress(ip), true, ip);
});

test("rejects unsafe URL forms before requesting them", async () => {
  for (const url of [
    "file:///etc/passwd",
    "http://127.0.0.1/",
    "http://[::1]/",
    "http://169.254.169.254/",
    "http://user:pass@example.com/",
    "http://example.com:8080/",
  ]) {
    await assert.rejects(diagnose(url), undefined, url);
  }
});

test("validates every redirect and pins the resolved address", async (t) => {
  const dns = (await import("node:dns/promises")).default;
  const http = (await import("node:http")).default;
  const { EventEmitter } = await import("node:events");
  const { PassThrough } = await import("node:stream");
  let requests = 0;
  t.mock.method(dns, "lookup", async () => [{ address: "8.8.8.8", family: 4 }]);
  t.mock.method(http, "get", (url, options, callback) => {
    requests++;
    options.lookup(url.hostname, {}, (_error, address, family) => {
      assert.equal(address, "8.8.8.8");
      assert.equal(family, 4);
    });
    const req = new EventEmitter();
    req.destroy = (error) => req.emit("error", error);
    queueMicrotask(() => {
      const res = new PassThrough();
      res.statusCode = 302;
      res.headers = { location: "http://127.0.0.1/admin" };
      callback(res);
      res.end();
      req.emit("close");
    });
    return req;
  });
  await assert.rejects(
    diagnose("http://public.example/"),
    /public internet addresses/,
  );
  assert.equal(requests, 1);
});

test("rejects mixed public and private DNS answers", async (t) => {
  const dns = (await import("node:dns/promises")).default;
  t.mock.method(dns, "lookup", async () => [
    { address: "8.8.8.8", family: 4 },
    { address: "10.0.0.1", family: 4 },
  ]);
  await assert.rejects(
    diagnose("http://mixed.example/"),
    /public internet addresses/,
  );
});

test("rejects oversized HTML responses", async (t) => {
  const dns = (await import("node:dns/promises")).default;
  const http = (await import("node:http")).default;
  const { EventEmitter } = await import("node:events");
  const { PassThrough } = await import("node:stream");
  t.mock.method(dns, "lookup", async () => [{ address: "8.8.8.8", family: 4 }]);
  t.mock.method(http, "get", (_url, _options, callback) => {
    const req = new EventEmitter();
    req.destroy = (error) => {
      req.emit("error", error);
      req.emit("close");
    };
    queueMicrotask(() => {
      const res = new PassThrough();
      res.statusCode = 200;
      res.headers = { "content-type": "text/html; charset=utf-8" };
      callback(res);
      res.end(Buffer.alloc(1_500_001));
    });
    return req;
  });
  await assert.rejects(diagnose("http://large.example/"), /too large/);
});

test("separates adjacent compact text and does not treat customers alone or a link without href as proof", () => {
  const html = `<html><body><h1>Tools that help teams work together</h1><p>Some introductory words for potential customers.</p><p>Reviews</p><p>are available for readers to see.</p><p>Pricing</p><a>Start free</a></body></html>`;
  const result = analyze(html, "https://example.com");
  assert.ok(
    result.passed.includes("The page mentions customer proof or a guarantee."),
  );
  assert.ok(
    result.passed.includes(
      "The page includes a pricing signal or pricing link.",
    ),
  );
  assert.ok(
    result.findings.some((f) => f.title === "Make the next step clear"),
  );
  const noProof = analyze(
    "<body><h1>A specific product headline here</h1><p>We help customers every single day with our product.</p></body>",
    "https://example.com",
  );
  assert.ok(
    noProof.findings.some((f) => f.title === "Add evidence that builds trust"),
  );
});

test("analyzes an Amazon product listing with product-specific checks", () => {
  const html = `<html><head><title>Amazon.com: Product</title></head><body><h1 id="productTitle">Reusable Water Bottle</h1><span class="a-price"><span class="a-offscreen">$24.99</span></span><span id="acrCustomerReviewText">245 ratings</span><div id="feature-bullets"><ul><li>Insulated stainless steel keeps your drink cold all day long.</li></ul></div><p>Free delivery and returns</p></body></html>`;
  const result = analyze(html, "https://www.amazon.com/dp/B012345678");
  assert.equal(result.title, "Reusable Water Bottle");
  assert.deepEqual(result.findings, []);
  assert.equal(result.passed.length, 5);
});

test("analyzes Etsy product listing gaps without homepage CTA findings", () => {
  const html = `<html><head><title>Handmade Pottery - Etsy</title></head><body><h1>Handmade pottery bowl</h1><div data-buy-box-region="price">$32.00</div><p>One handmade bowl, hand thrown in a small pottery studio.</p></body></html>`;
  const result = analyze(
    html,
    "https://www.etsy.com/listing/1234567/handmade-bowl",
  );
  assert.equal(result.headline, "Handmade pottery bowl");
  assert.ok(result.passed.includes("A price appears in the listing HTML."));
  assert.ok(
    result.findings.some((f) => f.title === "Explain the product details"),
  );
  assert.ok(
    result.findings.some((f) => f.title === "Make delivery and returns clear"),
  );
  assert.ok(
    !result.findings.some((f) => f.title === "Make the next step clear"),
  );
});

test("reports verification pages instead of diagnosing them as listings", () => {
  assert.throws(
    () =>
      analyze(
        "<html><body>Sorry, we just need to make sure you're not a robot. Enter the characters you see below.</body></html>",
        "https://www.amazon.com/dp/B012345678",
      ),
    /verification or blocking page/,
  );
});

test("raw fetch rejects HTTP 200 verification pages", async (t) => {
  const dns = (await import("node:dns/promises")).default;
  const http = (await import("node:http")).default;
  const { EventEmitter } = await import("node:events");
  const { PassThrough } = await import("node:stream");
  t.mock.method(dns, "lookup", async () => [{ address: "8.8.8.8", family: 4 }]);
  t.mock.method(http, "get", (_url, _options, callback) => {
    const req = new EventEmitter();
    req.destroy = (error) => {
      req.emit("error", error);
      req.emit("close");
    };
    queueMicrotask(() => {
      const res = new PassThrough();
      res.statusCode = 200;
      res.headers = { "content-type": "text/html" };
      callback(res);
      res.end(
        '<html><body><form action="/errors/validateCaptcha">Enter the characters you see below</form></body></html>',
      );
      req.emit("close");
    });
    return req;
  });
  await assert.rejects(
    fetchPage("http://public.example/"),
    /verification or blocking page/,
  );
});
