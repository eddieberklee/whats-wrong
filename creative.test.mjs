import test from "node:test";
import assert from "node:assert/strict";
import { photoURL, productPage } from "./creative.mjs";
import { prepare } from "./prepare.mjs";

test("reference image belongs to the target page, separate from review listings", () => {
  const result = prepare({
    targetUrl: "https://www.example.com/stand?campaign=123#reviews",
    reviews: [
      {
        rating: 1,
        text: "The box is missing screws.",
        product: "A competitor",
      },
    ],
  });
  assert.equal(result.targetUrl, "https://www.example.com/stand");
  assert.equal(
    photoURL({
      url: result.targetUrl,
      html: '<meta property="og:image" content="/assets/stand.jpg"><main><img src="/logo.png"></main>',
    }),
    "https://www.example.com/assets/stand.jpg",
  );
});
test("reject active content and credentials in product references", () => {
  for (const x of [
    "javascript:alert(1)",
    "https://user:pass@example.com",
    "data:text/html,test",
  ])
    assert.equal(productPage(x), undefined);
  assert.throws(() =>
    photoURL({
      url: "https://example.com",
      html: '<meta property="og:image" content="data:text/html,test">',
    }),
  );
});
