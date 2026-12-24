/** A business's own adverts: the page writes, sends, follows and pays by the real rules of ts/src/adsales.ts. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { adpCents, sampleAdverts } from "../src/adpagesview.js";
import type { AdpHost, AdpLook } from "../src/adpagesview.js";

const AT = 29_900_000, T = (k: string, v?: Record<string, string | number>): string => (v && Object.keys(v).length ? `${k}(${Object.values(v).join(",")})` : k), E = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const money = (c: number): string => `$${(c / 100).toFixed(2)}`;
const L: AdpLook = { t: T, esc: E, icon: () => "", lang: "en", locale: "en", btn: { primary: "p", secondary: "s" }, money, day: (d) => `d${d}`, country: (c) => c, language: "English" };
const make = (): { p: ReturnType<typeof sampleAdverts>; log: string[]; act: (a: string) => boolean; net: { on: boolean } } => {
  const log: string[] = [], net = { on: true }, c = { index: 100, blocked: [], allowed: [], on: true };
  const h: AdpHost = { me: "una", org: "acme", at: () => AT, online: () => net.on, home: () => "RW", sample: true, countries: () => ({ RW: c, KE: { ...c, index: 50 }, FR: { ...c, on: false } }), log: (t) => { log.push(t); } };
  const p = sampleAdverts(h, "en", { bread: "Bread", beds: "Beds", why: "Wrong price" }); return { p, log, net, act: (a) => p.act(a, T, money, "en") };
};
test("an amount is read as typed, in any script's digits, and nothing else is", () => {
  assert.deepEqual(["5", "5.5", "5,50", " $12.05 ", "٥٫٢٥", "५०", "5.555", "", "-3", "1e3"].map(adpCents), [500, 550, 550, 1205, 525, 5000, -1, -1, -1, -1]);
});
test("writing: everything wrong at once, a closed country is never offered, then it waits for a person", () => {
  const { p, log, act, net } = make(); act("adp:new"); assert.doesNotMatch(p.html(L), /value="FR"/); act("adp:send");
  assert.deepEqual(p.wrong, [["name", "name"], ["category", "category"], ["words", "words"]]);
  p.input("adp:name", "Six"); p.input("adp:words", "Hot <b>bread</b>"); assert.equal(p.input("adp:about", "special"), "redraw"); assert.match(p.html(L), /adp_special/); act("adp:send"); assert.deepEqual(p.wrong, [["category", "category"]]);
  p.input("adp:about", "food"); p.input("adp:price", "0.09"); act("adp:send"); assert.deepEqual(p.wrong, [["price", "price"]]); assert.match(p.html(L), /adp_e_price\(\$0\.10\)/);
  p.input("adp:price", "0,10"); net.on = false; act("adp:send"); assert.equal(p.msg?.text, "offline"); assert.ok(p.form); net.on = true; act("adp:send");
  const a = p.D.ads.get(p.open)!; assert.equal(a.state, "checking"); assert.deepEqual([a.price, a.day, a.total, a.words], [10, 500, 5000, { en: "Hot <b>bread</b>" }]); assert.match(p.html(L), /Hot &lt;b>bread/); assert.deepEqual(log, ["adsale.sent"]);
});
test("a sponsor's price follows its days and countries; a share has no price to type", () => {
  const { p, act } = make(); act("adp:new"); assert.equal(p.input("adp:stream", "sponsor"), "redraw"); p.input("adp:country", "KE"); assert.match(p.html(L), /\$400\.00/); assert.doesNotMatch(p.html(L), /adpDay/);
  p.input("adp:stream", "bookings"); assert.doesNotMatch(p.html(L), /id="adpPrice"/); assert.match(p.html(L), /adp_h_share\(1,000,5%\)/);
});
test("following: what it cost, a change asked with its reason, a budget never under what is spent, and new words wait", () => {
  const { p, act } = make(); const spent = Math.floor(Object.values(p.counts["ad1"]!.days).reduce((n, d) => n + d[0], 0) * 12); act("adp:open:ad1"); assert.match(p.html(L), new RegExp(`\\$${(spent / 100).toFixed(2)} / \\$50\\.00`.replace(".", "\\.")));
  act("adp:budget"); p.input("adp:b_total", "6"); act("adp:budget_save"); assert.equal(p.msg?.text, "adp_e_spent"); p.input("adp:b_day", "0.50"); act("adp:budget_save"); assert.equal(p.msg?.text, "adp_e_day($1.00)");
  p.input("adp:b_day", "8"); p.input("adp:b_total", "80"); act("adp:budget_save"); assert.deepEqual([p.D.ads.get("ad1")!.day, p.D.ads.get("ad1")!.total], [800, 8000]);
  act("adp:words"); p.input("adp:new_words", "x".repeat(91)); act("adp:words_save"); assert.equal(p.msg?.text, "adp_e_long(90)"); p.input("adp:new_words", "New bread"); act("adp:words_save"); assert.deepEqual([p.D.ads.get("ad1")!.words["en"], p.D.ads.get("ad1")!.new], ["Bread", { en: "New bread" }]);
  act("adp:pause"); assert.equal(p.D.ads.get("ad1")!.state, "paused"); act("adp:resume"); act("adp:end"); assert.equal(p.D.ads.get("ad1")!.state, "ended");
  act("adp:back"); act("adp:open:ad2"); assert.match(p.html(L), /adp_r_untrue\. Wrong price/); act("adp:edit"); p.input("adp:words", "Beds, half price"); act("adp:send"); assert.equal(p.D.ads.get("ad2")!.state, "checking");
});
