/** The last small parts of LynkAds (ADS piece 13): the page and the cloud agree, and the form, the book and the keys behave. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adKeyFor, adRight, adRightsBook } from "../src/adrest.js";
import { AdRestPage } from "../src/adrestview.js";
import { slotHtml } from "../src/ads.js";

const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/ad-rest.v1.json`, "utf8")) as any;
test("the page and the cloud agree on every case", () => { for (const [a, out] of V.right) assert.equal(adRight(a[0], a[1]), out); for (const [a, out] of V.book) assert.deepEqual(adRightsBook(a, 100), out); });
test("a key only counts while nobody types", () => { assert.equal(adKeyFor("N", false, false), "new"); assert.equal(adKeyFor("n", true, false), ""); assert.equal(adKeyFor("n", false, true), ""); assert.equal(adKeyFor("z", false, false), ""); });
const page = (): AdRestPage => new AdRestPage({ today: () => 100, languages: () => ["en", "fr", "ar"], log: () => undefined });
const L = { t: (k: string) => k, esc: (s: string) => s, lang: "en", locale: "en", btn: { primary: "p", secondary: "s" }, day: (d: number) => String(d) };
test("the same words in another language, once each, and away again", () => {
  const p = page(); assert.equal(p.input("o_re_lang", "fr"), "redraw"); p.input("o_re_s_fr", "Pain frais"); p.input("o_re_lang", "xx"); assert.deepEqual(p.f.said, { fr: "Pain frais" }); const h = p.ownHtml(L, ""); assert.ok(h.includes('id="adReS_fr"') && !h.includes('value="fr"') && !h.includes('value="en"') && h.includes('value="ar"')); p.act("o_re_off", "fr"); assert.deepEqual(p.f.said, {});
});
test("a right is written once, and one bought for ever names who sold it", () => {
  const p = page(); assert.equal(p.act("o_re_write", ""), "adReName"); p.input("o_re_name", "Bread"); p.input("o_re_kind", "bought"); assert.equal(p.act("o_re_write", ""), "adReMade"); p.input("o_re_until", "1970-04-10"); assert.equal(p.act("o_re_write", ""), ""); assert.deepEqual(p.rights, [{ name: "Bread", kind: "bought", made_by: "", until: 99 }]);
  assert.ok(p.bookHtml(L, "").includes("adp_re_over")); p.input("o_re_name", "Bread"); assert.equal(p.act("o_re_write", ""), "adReName");
});
test("quick keys can be switched off", () => { const p = page(); assert.equal(p.key("r", false, false), "results"); p.act("o_re_keys", ""); assert.equal(p.key("r", false, false), ""); });
test("a countdown stands in the shared slot only when the ad has one", () => {
  const S = { t: (k: string, v?: Record<string, string | number>) => `${k}${v ? `:${v["n"]}` : ""}`, esc: (s: string) => s, icon: () => "" }, ad = { id: "a", text: "x", sample: false };
  assert.ok(slotHtml("p", { ...ad, left: 3 }, S).includes("ad_left:3")); assert.ok(slotHtml("p", { ...ad, left: 0 }, S).includes("ad_last")); assert.ok(!/ad_left|ad_last/.test(slotHtml("p", ad, S)));
});
