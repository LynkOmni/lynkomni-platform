import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mxGoes, mxGoesProblem, mxSuggest } from "../src/markethelps.js";
import { mkAct, mkBasketCount, mkHints, mkHtml, mkReceive, mkStart } from "../src/marketview.js";
import type { MkLook, MkWorld } from "../src/marketview.js";
import { OfferDesk } from "../src/marketofferdesk.js";
import type { OdLook } from "../src/marketofferdesk.js";
import type { MkListing } from "../src/market.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).helps;
test("suggestions and what goes together agree with the cloud", () => {
  for (const c of V.suggest) assert.deepEqual(mxSuggest(V.goods, c.typed, V.labels), c.out, c.typed);
  for (const c of V.problems) assert.equal(mxGoesProblem(V.own, c.item, c.ids), c.out, JSON.stringify(c)); for (const c of V.goes) assert.deepEqual(mxGoes(V.pairs, c.item), c.out);
});
const t = (k: string, v?: Record<string, string | number>): string => (v ? `${k}(${Object.values(v).join(",")})` : k), esc = (s: string): string => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
const look = { t, esc, num: (n: number) => String(n), money: (n: number, c: string) => `${n} ${c}`, icon: () => "", btn: { primary: "p", secondary: "s" }, lang: "en", searchHint: "", amountHint: "", listHint: "" } as unknown as MkLook;
const item = (id: string, price: number, more: object = {}): MkListing => ({ id, shop: "s", name: `Item ${id}`, category: "pantry", price, currency: "KES", live: true, in_stock: true, listed: 1, ...more });
const world = (): MkWorld => ({ listings: [item("a", 500, { goes: ["b", "c"] }), item("b", 300), item("c", 200, { in_stock: false }), item("d", 100)], shops: [{ id: "s", name: "Shop", handle: "shop", avatarHtml: "", own: { rule: "fixed", fee: 50, by: "own_rider" }, metres: 100, show_offers: false, pays_up_to: 0 }], offers: [], currency: "KES", shareBps: 0, online: true } as unknown as MkWorld);
test("saved for later leaves the basket and comes back with its number", () => {
  const w = world(), s = mkStart(); for (const a of ["add:a", "add:a", "add:d", "basket", "later:a"]) mkAct(s, w, a);
  assert.deepEqual([s.baskets, s.later], [{ s: { d: 1 } }, { a: 2 }]); assert.match(mkHtml(s, w, look), /mko_x_laters.*mk:putback:a/s); mkAct(s, w, "putback:a"); assert.deepEqual([s.baskets, s.later], [{ s: { d: 1, a: 2 } }, {}]);
  mkAct(s, w, "later:d"); mkAct(s, w, "laterout:d"); assert.deepEqual(s.later, {});
});
test("buying one item now never touches the basket, and shows the full amount first", () => {
  const w = world(), s = mkStart(); mkAct(s, w, "add:d"); mkAct(s, w, "now:b"); mkAct(s, w, "now_more"); mkAct(s, w, "way:pickup"); assert.equal(mkReceive(s, w, "s").totals?.total, 600); assert.match(mkHtml(s, w, look), /mk:now_less.*600 KES/s);
  assert.deepEqual(s.baskets, { s: { d: 1 } }); mkAct(s, w, "basket"); assert.equal(mkReceive(s, w, "s").totals?.goods, 100); mkAct(s, w, "now:c"); assert.equal(s.place.at, "basket");
});
test("what goes well together is added at once, only what can be bought", () => {
  const w = world(), s = mkStart(); mkAct(s, w, "item:a"); assert.match(mkHtml(s, w, look), /mko_x_goes.*mko_x_together\(800 KES\)/s); mkAct(s, w, "goesall:a"); assert.deepEqual(s.baskets, { s: { a: 1, b: 1 } }); assert.equal(mkBasketCount(s), 2);
  mkAct(s, w, "home"); s.query = "item b"; assert.match(mkHints(s, w, look), /mk:hint:item:b/); mkAct(s, w, "hint:item:b"); assert.deepEqual(s.place, { at: "item", id: "b" }); s.query = "<"; assert.equal(mkHints(s, w, look), "");
});
test("the shop chooses what goes with an item, never the item itself", () => {
  const L = { t, esc, num: (n: number) => String(n), lang: "en", money: String, parse: () => null, decimals: 2, online: true, now: 0 } as unknown as OdLook, it = (id: string, category = "pantry") => ({ id, name: id, category, price: 1, listed: 0, prices: [] });
  const d = new OfferDesk({ currency: "KES", items: [it("a"), it("b"), it("c")], offers: [], orders: [] }); d.act("open:goes", L); assert.doesNotMatch(d.html(L), /mate:a"/); d.act("mate:b", L); assert.deepEqual(d.act("savegoes", L), { what: "goes", id: "a", ids: ["b"] }); assert.equal(d.act("savegoes", { ...L, online: false }), null);
});
