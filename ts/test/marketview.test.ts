import { test } from "node:test";
import assert from "node:assert/strict";
import { mkAct, mkAddress, mkBasketCount, mkHtml, mkInput, mkReceive, mkStart } from "../src/marketview.js";
import type { MkLook, MkWorld } from "../src/marketview.js";
import type { MkListing } from "../src/market.js";

const item = (id: string, shop: string, name: string, category: string, price: number, o: Partial<MkListing> = {}): MkListing => ({ id, shop, name, category, price, currency: "KES", live: true, in_stock: true, listed: 1, ...o });
const world = (o: Partial<MkWorld> = {}): MkWorld => ({ currency: "KES", shareBps: 1000, online: true,
  listings: [item("a", "s1", "Rice", "pantry", 300, { unit: { qty_milli: 1000, per: "kg" } }), item("b", "s1", "Oil", "pantry", 500), item("c", "s2", "Soup", "restaurants", 800), item("d", "s2", "Lesson", "lessons", 900), item("e", "s1", "Soap", "pantry", 100, { in_stock: false }), item("w", "s1", "Wine", "alcohol", 100)],
  shops: [{ id: "s1", name: "Corner", handle: "corner.shop", metres: 1500, avatarHtml: "", own: { rule: "distance", base: 100, per_km: 50, most_metres: 5000, by: "own_rider" }, show_offers: true, pays_up_to: 60 }, { id: "s2", name: "Mama", handle: "mama", metres: 100, avatarHtml: "" }],
  offers: [{ id: "p", verified: true, fee: 200, minutes: 20, stars: 46 }, { id: "x", verified: false, fee: 1 }], ...o });
const look: MkLook = { t: (k, v) => (v ? `${k}(${Object.entries(v).map(([a, b]) => `${a}=${b}`).join(",")})` : k), esc: (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), icon: () => "", lang: "en", money: (n, c) => `${c} ${n}`, num: (n) => String(n), btn: { primary: "p", secondary: "s" }, searchHint: "", amountHint: "0" };
const run = (w: MkWorld, ...acts: string[]) => { const s = mkStart(); acts.forEach((a) => mkAct(s, w, a)); return s; };

test("a closed category is never shown, and a seller's own words never become page code", () => {
  const w = world({ listings: [...world().listings, item("z", "s1", "<img onerror=x>", "pantry", 1)] }), h = mkHtml(mkStart(), w, look);
  assert.doesNotMatch(h, /Wine|alcohol/); assert.doesNotMatch(h, /<img/); assert.match(h, /&#60;img/); assert.match(h, /mk_found\(n=6\)/);
});
test("each place has its own address", () => {
  const w = world();
  assert.equal(mkAddress({ at: "category", id: "fresh_food" }, w), "/explore/fresh-food"); assert.equal(mkAddress({ at: "item", id: "c" }, w), "/mama/restaurants/c"); assert.equal(mkAddress({ at: "receive", shop: "s1" }, w), "/corner.shop?step=receive");
});
test("a basket is kept for each shop, and an item out of stock is never added", () => {
  const w = world(), s = run(w, "add:a", "add:a", "add:c", "add:e");
  assert.deepEqual(s.baskets, { s1: { a: 2 }, s2: { c: 1 } }); assert.equal(mkBasketCount(s), 3);
  mkAct(s, w, "less:c"); assert.equal(mkReceive(s, w, "s2").lines.length, 0);
});
test("the full amount, delivery included, is worked before paying", () => {
  const w = world(), s = run(w, "add:a", "add:a", "add:b", "receive:s1", "way:delivery"), r = mkReceive(s, w, "s1");
  // goods 2 x 300 + 500 = 1100; the partner: 200, the shop pays 60 of it, the buyer 140; the shop's own: 100 + 2 started km x 50 = 200
  assert.deepEqual(r.choices.map((c) => [c.id, c.buyer_pays]), [["p", 140], ["own", 200]]); assert.equal(r.totals?.total, 1240);
  mkAct(s, w, "by:own"); assert.equal(mkReceive(s, w, "s1").totals?.total, 1300);
  mkAct(s, w, "way:pickup"); assert.deepEqual(mkReceive(s, w, "s1").totals, { goods: 1100, delivery: 0, total: 1100, cash: true });
  assert.match(mkHtml(s, w, look), /KES 1100/);
});
test("offline, or with nothing chosen, nothing is paid or ordered", () => {
  const s = run(world(), "add:a", "receive:s1");
  assert.equal(mkAct(s, world({ online: false }), "pay"), null); assert.match(mkHtml(s, world({ online: false }), look), /data-act="mk:pay" disabled/); assert.equal(mkAct(s, world(), "pay"), "pay"); assert.equal(mkAct(s, world(), "cash"), "cash");
  assert.equal(mkAct(run(world(), "add:a"), world(), "pay"), null);
});
test("items that cannot be received the same way are never sold as one order", () => {
  const w = world(), s = run(w, "add:c", "add:d", "basket"), h = mkHtml(s, w, look);
  assert.match(h, /mk_split/); assert.doesNotMatch(h, /mk:receive:s2/);
});
test("no more than four items are compared, and the reason comes with its fix", () => {
  const w = world({ listings: ["1", "2", "3", "4", "5"].map((n) => item(n, "s1", `Item ${n}`, "pantry", 100)) }), s = run(w, "compare:1", "compare:2", "compare:3", "compare:4", "compare:5");
  assert.equal(s.compare.length, 4); assert.match(mkHtml(s, w, look), /mk_compare_full\(n=4\)[\s\S]*mk_compare_full_how/);
});
test("typing never redraws, and a price that is not an amount filters nothing", () => {
  const s = mkStart(), num = (x: string) => (/^\d+$/.test(x) ? Number(x) : null);
  assert.equal(mkInput(s, "query", "rice", num), false); assert.equal(mkInput(s, "price", "abc", num), false); assert.equal(s.filters.price_to, undefined); assert.equal(s.priceText, "abc");
  mkInput(s, "price", "400", num); assert.match(mkHtml({ ...s, query: "" }, world(), look), /mk_found\(n=2\)/); assert.equal(mkInput(s, "sort", "price_low", num), true);
});
