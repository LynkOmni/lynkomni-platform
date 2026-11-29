import { test } from "node:test";
import assert from "node:assert/strict";
import { addressIn, pathOf, usd } from "../src/site.js";
import { langUrl } from "../src/pagehead.js";

test("the website's addresses follow the page head's rule in every language", () => {
  for (const path of ["/", "/pricing", "/motion/land"]) for (const lang of ["en", "fr", "zh-Hans", "ar"])
    assert.equal(addressIn(`https://lynkomni.com${path}`, lang), langUrl(`https://lynkomni.com${path}`, lang), `${path} ${lang}`);
});
test("prices come from whole cents and keep their cents only when there are some", () => {
  assert.equal(usd(1200, "en-US"), "$12");
  assert.equal(usd(199, "en-US"), "$1.99");
  assert.equal(usd(4950, "en-US"), "$49.50");
});
test("a product on its own host has no website path", () => {
  const p = { family: "x", name: "x", page: "https://booking.lynkomni.com", group: "", tiers: [], cents: [], gate: null, picture: { light: "", dark: "" } };
  assert.equal(pathOf(p), null);
  assert.equal(pathOf({ ...p, page: "/pos" }), "/pos");
});
