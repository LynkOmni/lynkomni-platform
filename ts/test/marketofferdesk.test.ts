import { test } from "node:test";
import assert from "node:assert/strict";
import { OfferDesk } from "../src/marketofferdesk.js";
import type { OdLook } from "../src/marketofferdesk.js";
import { mofCodeHtml, mofFound, mofPriceHtml } from "../src/marketofferview.js";
import type { MkListing } from "../src/market.js";
import type { MoOffer } from "../src/marketoffers.js";

const NOW = 100 * 86_400, L: OdLook = { t: (k, v) => (v ? `${k}(${Object.values(v).join(",")})` : k), esc: (s) => s, num: (n) => String(n), lang: "en", money: (n) => `$${n}`, parse: (s) => (/^\d+$/.test(s.trim()) ? Number(s) * 100 : null), decimals: 2, online: true, now: NOW };
const desk = () => new OfferDesk({ currency: "KES", items: [{ id: "a", name: "Tea", category: "pantry", price: 1000, listed: 0, prices: [] }, { id: "b", name: "Cup", category: "fashion", price: 3000, listed: 0, prices: [] }], offers: [], orders: [[[{ id: "a", category: "pantry", price: 1000 }, 2000]]] });
test("an offer is asked for only when it is whole, and its cost is shown first as an estimate", () => {
  const d = desk(); d.act("open:new", L); assert.equal(d.act("save", L), null); assert.match(d.html(L), /mkd_f_e_percent\(1%,90%\)/); d.input("bp", "20"); d.act("see", L); assert.match(d.html(L), /mkd_f_est\(1,\$400,\$2000\)/);
  assert.equal(d.act("save", { ...L, online: false }), null); assert.deepEqual(d.act("save", L), { what: "offer", offer: { id: "new", kind: "percent", from: NOW, to: NOW + 7 * 86_400, bp: 2000 } });
  d.act("kind:n_for", L); d.act("some:yes", L); d.act("sku:a", L); d.input("n", "3"); d.input("price", "30"); assert.equal(d.act("save", L), null); assert.match(d.html(L), /mkd_f_e_saves/); d.input("price", "25"); d.input("code", "tea-3"); d.act("once", L); d.input("most", "9"); d.act("days:30", L);
  assert.deepEqual(d.act("save", L), { what: "offer", offer: { id: "new", kind: "n_for", from: NOW, to: NOW + 30 * 86_400, skus: ["a"], n: 3, price: 2500, code: "TEA3", most: 9, once: true } }); d.done(L, false); assert.match(d.html(L), /mkd_f_e_taken/); d.done(L, true); assert.equal(d.open, "");
});
test("prices for larger numbers name the wrong row", () => {
  const d = desk(); d.act("open:steps", L); d.input("ods:0:from", "10"); d.input("ods:0:price", "10"); assert.equal(d.act("savesteps", L), null); assert.match(d.html(L), /mkd_f_e_step/); d.input("ods:0:price", "9"); assert.deepEqual(d.act("savesteps", L), { what: "steps", id: "a", steps: [{ from: 10, price: 900 }] });
});
test("a buyer sees a price before only when it is true, never a code, and every offer page item once", () => {
  const x = (id: string, more: object = {}): MkListing => ({ id, shop: "s", name: id, category: "fashion", price: 1000, currency: "KES", live: true, in_stock: true, listed: 0, ...more }), o = (m: Partial<MoOffer>): MoOffer => ({ id: "o", shop: "s", kind: "percent", bp: 2000, from: NOW - 10, to: NOW + 10, ...m }), l = { ...L, btn: { primary: "", secondary: "" } };
  assert.match(mofPriceHtml(x("a"), [o({})], NOW, l, "p"), /\$800.*-20%.*mko_was\(30,\$1000\)/); assert.doesNotMatch(mofPriceHtml(x("a", { listed: NOW - 5 }), [o({})], NOW, l, "p"), /mko_was/); assert.doesNotMatch(mofPriceHtml(x("a"), [o({ code: "SECRET" })], NOW, l, "p"), /800|SECRET/);
  assert.deepEqual(mofFound([x("a", { group: "g" }), x("b", { group: "g" }), x("c", { in_stock: false }), x("d", { shop: "z" })], [o({})], NOW).map((y) => y.id), ["a"]); assert.match(mofCodeHtml("s", "X", "X", "unknown", l, true), /mko_unknown/); assert.match(mofCodeHtml("s", "X", "X", "over", l, true), /mko_code_over/);
});
