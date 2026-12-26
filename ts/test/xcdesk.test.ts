// LynkExchange for a business on screen (ts/src/xcdesk.ts, build section 10): what a person presses reaches the engine, a payment waits
// for the shared Confirm it's you card, and nothing is lost or guessed on the way. Sample business, partners and rates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { XdView, XD_PAGES } from "../src/xcdesk.js";
import { xcTyped, xcUnit } from "../src/exchange.js";
import { XD_STATES } from "../src/officepages.js";

const open = (cur = "USD"): XdView => { const V = new XdView({ t: (k, v) => (v ? `${k}(${Object.values(v).join(",")})` : k), icon: () => "", today: "2026-11-20", currency: () => cur, lang: () => "en" }); V.sample(); return V; };

test("without a signed partner every page says it is coming and offers only practice", () => {
  const V = new XdView({ t: (k) => k, icon: () => "", today: "2026-11-20", currency: () => "USD", lang: () => "en" });
  for (const p of XD_PAGES) { const h = V.draw(p); assert.ok(h.includes("coming_soon") && h.includes("of:xd:sample")); }
});
test("a payment waits for the card: nothing is placed before it, and giving the card up places nothing", () => {
  const V = open(); V.show("price"); const n = V.X.orders.length; V.act("of:xd:place"); assert.ok(V.pending); assert.equal(V.X.orders.length, n);
  V.pending = null; V.passed(); assert.equal(V.X.orders.length, n);
  V.act("of:xd:place"); V.passed(); assert.equal(V.X.orders.length, n + 1); assert.equal(V.X.orders.at(-1)!.state, "placed");
});
test("over the owner's amount a second person approves, never the one who prepared it", () => {
  const V = open(), o = V.X.orders.find((k) => k.state === "waiting")!; assert.equal(o.by, "kofi");
  V.who = "kofi"; assert.ok(!V.draw("xd_approve").includes(`of:xd:ok:${o.id}`));
  V.who = "ana"; assert.ok(V.draw("xd_approve").includes(`of:xd:ok:${o.id}`)); V.act(`of:xd:ok:${o.id}`); V.passed(); if (o.state === "waiting") { V.act(`of:xd:yes:${o.id}`); V.passed(); } assert.equal(o.approved, "ana"); assert.equal(o.state, "placed");
});
test("one wrong line makes nothing and names its row; put right, the whole list goes for a second yes", () => {
  const V = open(); V.show("list_wrong"); assert.equal(V.X.batches.length, 0); assert.ok(V.draw("xd_lists").includes("dg-why"));
  const W = open(); W.show("list"); assert.equal(W.X.batches.length, 1); assert.equal(W.X.batches[0]!.orders.length, 2);
});
test("a payment an app prepared waits whatever its amount, and one person sends it", () => {
  const v = open(), o = v.X.orders.find((k) => k.by === "app:Sample Books")!; assert.equal(o.state, "waiting"); assert.match(v.draw("xd_approve"), /Sample Books<span class="of-sub">gl_src_api/);
  const q = v.X.price({ from: o.from, to: o.to, amount: o.amount, country: o.country, purpose: "rent" }, "grace"); assert.equal(v.X.approve(o.id, { checked: v.X.now(), quote: q.id! }, "grace").ok, true); assert.equal(o.state, "placed"); assert.equal(v.X.fromApp("none", o.payee, "Sample Books").why, "no_price"); assert.equal(v.X.fromApp("none", o.payee, " ").why, "not_allowed");
});
test("saving one limit never clears another", () => {
  const V = open(), was = { ...V.X.rules }; V.who = "grace"; V.draw("xd_rules"); V.input("of:xd:f:daymax", "30000"); V.act("of:xd:rules");
  assert.equal(V.X.rules.approve_over, was.approve_over); assert.equal(V.X.rules.each, was.each); assert.equal(V.X.rules.day, 3_000_000);
  V.input("of:xd:f:daymax", "12,5,5"); V.act("of:xd:rules"); assert.equal(V.X.rules.day, 3_000_000); assert.equal(V.note!.ok, false);
});
test("every review step opens its page with no fault, in currencies with two decimals and with none", () => {
  for (const cur of ["USD", "RWF", "INR"]) for (const [step, page] of Object.entries(XD_STATES)) { const V = open(cur); V.show(step); const h = V.draw(page); assert.ok(h.length > 500, `${cur} ${step}`); assert.ok(!/undefined|NaN/.test(h), `${cur} ${step}`); }
});
test("amounts as people type them, and a rate per whole unit", () => {
  assert.equal(xcTyped("1 250,50", 2), 125_050); assert.equal(xcTyped("١٢٣", 0), 123); assert.equal(xcTyped("1.234", 2), null); assert.equal(xcTyped("0", 2), null); assert.equal(xcTyped("abc", 2), null);
  assert.equal(xcUnit([145_000, 10_000], 2, 0), "1450"); assert.equal(xcUnit([92, 100], 2, 2), "0.92");   // 1 USD = 100 cents x 14.5 = 1,450 RWF; 1 USD = 0.92 EUR
});
