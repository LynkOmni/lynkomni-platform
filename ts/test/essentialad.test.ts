import test from "node:test";
import assert from "node:assert/strict";
import { LiveEssential, esSample } from "../src/essentiallive.js";
import { MySuggest } from "../src/mysuggest.js";
import { EssentialView, type EsLook } from "../src/essentialview.js";

function page(ads: { country_on: boolean; ad_free: boolean; lite: boolean } | null) {
  const k = new LiveEssential(esSample("GB", "GBP", 100, 20_000), "me", () => 1_728_000_000 * 1000);
  const c = { t: (x: string) => x, icon: () => "", lang: () => "en", prefix: "es:", online: () => true, country: () => "GB", now: () => 1_728_000_000_000, money: (n: number) => String(n), decimals: () => 2, phone: () => "", number: () => null, chip: () => "", copy: () => {}, pay: () => {}, stepUp: () => {}, draw: () => {}, ...(ads ? { ads: () => ads } : {}) } as unknown as EsLook;
  return new EssentialView(k, c);
}
const on = { country_on: true, ad_free: false, lite: false };
test("LynkEssential Free shows one labelled card on its first page only: none on a paid plan, in lite mode, or before the country's sign-off", () => {
  const v = page(on), h = v.html(); assert.equal(h.split('data-ad="essential_offer"').length, 2); assert.match(h, /ad_sponsored/); assert.ok(h.indexOf("es_mine") < h.indexOf("data-ad="));
  for (const a of [null, { ...on, country_on: false }, { ...on, ad_free: true }, { ...on, lite: true }]) assert.doesNotMatch(page(a).html(), /data-ad=/);
  v.doAct("es:service:power_token"); assert.doesNotMatch(v.html(), /data-ad=/);
});
test("Why am I seeing this? and Report this ad answer on the card, and other presses are not the card's", () => {
  const v = page(on); assert.doesNotMatch(v.html(), /ad_why_text/); assert.ok(v.adAct("ad:why:sample-ad")); assert.match(v.html(), /ad_why_text/); assert.ok(v.adAct("ad:report:sample-ad")); assert.match(v.html(), /ad_reported/); assert.equal(v.adAct("ad:new"), false);
});
test("LynkEssential suggests LynkAcc once three purchases arrived, one card a day over the whole account, and never after No", () => {
  const m = new MySuggest(20_000, ["lynkessential"], () => ({ t: (k: string) => k, name: (f: string) => f, online: true }));
  assert.doesNotMatch(m.end("lynkessential", { "essential-acc": 2 }), /data-sg=/); assert.match(m.end("lynkessential", { "essential-acc": 2 }), /sg-panel/);
  assert.match(m.end("lynkessential", { "essential-acc": 3 }), /data-sg="lynkacc"/); assert.equal(m.host.shownToday, 1); m.end("lynkessential", { "essential-acc": 4 }); assert.equal(m.host.shownToday, 1);
  assert.ok(m.act("sg:never:mine-lynkessential")); m.host.shownToday = 0; assert.doesNotMatch(m.end("lynkessential", { "essential-acc": 9 }), /data-sg=/); assert.equal(m.act("es:mine"), false);
});
test("what the page puts at the end is told how many purchases arrived, and never shows while buying", () => {
  const v = page(null); (v as unknown as { c: { after: (n: number) => string } }).c.after = (n) => `[after ${n}]`; assert.match(v.html(), /\[after 0\]/); v.doAct("es:service:power_token"); assert.doesNotMatch(v.html(), /\[after/);
});
