/** Snapchat on the page (ADS piece 10): the answers from the shop's own lines, places on the map, codes to print and the platforms' own advice. Worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adFactAnswer, adFactLoose, adFactPriced } from "../src/adfacts.js";
import { AdExtrasPage } from "../src/adextrasview.js";
import { AdCodesPage, adCodeLink } from "../src/adcodesview.js";
import { adHints, adTurn } from "../src/adchoices.js";

const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/ad-facts.v1.json`, "utf8")) as { loose: [string, boolean, string[]][]; answer: [string[], string, Record<string, string>, string | null][] };
test("the page and the cloud give the same answers", () => {
  for (const [t, l, p] of V.loose) { assert.equal(adFactLoose(t), l, t); assert.deepEqual(adFactPriced(t), p); } for (const [f, q, shelf, out] of V.answer) assert.equal(adFactAnswer(f, q, (p) => shelf[p] ?? null), out, q);
});
const L = { t: (k: string, v?: Record<string, unknown>) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (s: string) => s, locale: "en", day: (d: number) => String(d), money: (c: number) => `$${(c / 100).toFixed(2)}`, btn: { primary: "p", secondary: "s" } } as any;
test("a product's name in brackets brings its price from the shop, a typed price is refused, and what is unknown is said", () => {
  const goods = [{ id: "p1", name: "White bread", price: "1,000 RWF", left: 9 }, { id: "p2", name: "Cake", price: "5,000 RWF", left: 0 }], day = Math.floor(Date.now() / 86_400_000);
  const p = new AdExtrasPage({ formats: () => ["snap_chat_ai", "snap_places"], goal: () => "", name: (k) => k, goods: () => goods, offers: () => ({}), first: () => day, last: () => day + 6, places: () => [{ id: "b1", name: "Riyadh", cc: "SA" }, { id: "b2", name: "Huye", cc: "RW" }] });
  p.act("o_ex_on", "sc_talk"); p.input("o_ex_l_sc_talk", "We bake at six every morning.\nWe deliver on Sundays.\nWhite bread costs"); p.act("o_ex_price", "sc_talk~p1"); assert.deepEqual(p.ask()["sc_talk"], ["We bake at six every morning.", "We deliver on Sundays.", "White bread costs {price:p1}"]); assert.deepEqual(p.wrong(L), []);
  p.input("o_ex_q", "How much is white bread?"); assert.match(p.html(L), /adp_ai<\/strong> <span dir="auto" data-names="off">White bread costs 1,000 RWF/); p.input("o_ex_q", "Is it halal?"); assert.match(p.html(L), /adp_ex_unknown/);
  p.input("o_ex_l_sc_talk", "A.\nB.\nCake [cake]\nBread for 500 RWF"); assert.deepEqual(p.wrong(L).map((x) => x.text), ["adp_ex_talk: adp_ex_e_price{\"n\":\"60\"}"]); p.input("o_ex_l_sc_talk", "A.\nB.\n[Pizza] is good"); assert.deepEqual(p.wrong(L).map((x) => x.text), ["adp_ex_talk: adp_ex_e_gone{\"n\":\"60\"}"]);
  p.act("o_ex_on", "sc_talk"); p.act("o_ex_on", "sc_places"); assert.match(p.html(L), /Riyadh/); assert.doesNotMatch(p.html(L), /Huye/); assert.equal(p.wrong(L).length, 1); p.act("o_ex_place", "b1"); assert.deepEqual(p.ask(), { sc_places: ["b1"] }); assert.deepEqual(p.wrong(L), []);
});
test("each printed code has its own address and count; advice only shows", () => {
  const log: string[] = [], p = new AdCodesPage({ may: () => true, log: (t) => { log.push(t); }, name: (k) => k }), r = { id: "c1", link: "https://shop.lynkomni.com/una", codes: [{ n: 1, name: "Flyer", scans: 7, orders: 1 }, { n: 2, name: "Bags", scans: 3, orders: 2 }], advice: { google: [{ id: "a", kind: "budget" as const, cents: 40_000 }] }, live: true };
  assert.equal(adCodeLink(r, 2), "https://shop.lynkomni.com/una?ad=c1.print~2"); const h = p.html(L, r); assert.ok(h.indexOf("Bags") < h.indexOf("Flyer")); assert.match(h, /adp_av_budget[\s\S]*\$400\.00/); assert.doesNotMatch(h, /<svg/);
  p.input("o_co_name", " bags "); p.act(r, "o_co_make", ""); assert.equal(p.bad, "adp_wh_e_twice"); p.input("o_co_name", "Poster"); p.act(r, "o_co_make", ""); assert.deepEqual(r.codes[2], { n: 3, name: "Poster", scans: 0, orders: 0 }); assert.deepEqual(log, ["adcode.made"]); assert.match(p.html(L, r), /<svg/); assert.equal(p.html(L, { ...r, link: "", advice: {} }).trim(), "");
});
test("a job ad is for everybody: no platform looks further by itself", () => {
  assert.deepEqual(adTurn("snapchat", { countries: ["RW"], about: "jobs", alone: true })[0], { countries: ["RW"] }); assert.deepEqual(adHints("snapchat", { countries: ["RW"], interests: ["food"], alone: true }), ["interests"]);
});
