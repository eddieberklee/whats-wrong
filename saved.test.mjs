import test from "node:test";
import assert from "node:assert/strict";
import { savedKey } from "./saved.mjs";
test("product reports ignore ads and fragments but remain scoped to the exact page", () => {
  const key = savedKey(
    "https://www.example.com/phone-duo/?afid=A%7CB&cid=foo#top",
  );
  assert.equal(key, "example.com/phone-duo");
  assert.equal(key, savedKey("https://example.com/phone-duo"));
  assert.notEqual(key, savedKey("https://example.com/"));
  assert.notEqual(key, savedKey("https://example.com/phone-duo-pro/"));
  assert.equal(savedKey("https://www.example.com/"), "example.com");
  assert.throws(() => savedKey("https://example.com:1234/"));
});
