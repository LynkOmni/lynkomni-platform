import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { maDayProblem, maNotYet, maPrice, maServe } from "../src/marketahead.js";
import { mkAct, mkHtml, mkReceive, mkStart } from "../src/marketview.js";
import type { MkLook, MkWorld } from "../src/marketview.js";
import { OfferDesk } from "../src/marketofferdesk.js";
import type { OdLook } from "../src/marketofferdesk.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).ahead;
test("ordering ahead follows the cloud's rules", () => {
  for (const c of V.not_yet) assert.equal(maNotYet(c.day, c.today), c.out); for (const c of V.day) assert.equal(maDayProblem(c.day, c.today, c.moved), c.out); for (const c of V.price) assert.equal(maPrice(c.asked, c.now), c.out); for (const c of V.serve) assert.deepEqual(maServe(c.waiting, c.free), c.out);
});
const t = (k: string, v?: Record<string, string | number>): string => (v ? `${k}(${Object.values(v).join(",")})` : k), esc = (s: string): string => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`), NOW = 100 * 86_400 + 50;
const look = { t, esc, num: (n: number) => String(n), money: (n: number, c: string) => `${n} ${c}`, icon: () => "", btn: { primary: "p", secondary: "s" }, lang: "en", searchHint: "", amountHint: "", listHint: "" } as unknown as MkLook;
const world = (day: number | null, price = 500): MkWorld => ({ listings: [{ id: "a", shop: "s", name: "Item a", category: "pantry", price, currency: "KES", live: true, in_stock: true, listed: 1, from_day: day }], shops: [{ id: "s", name: "Shop", handle: "shop", avatarHtml: "", own: null, metres: 1, show_offers: false, pays_up_to: 0 }], offers: [], currency: "KES", shareBps: 0, online: true, now: NOW } as unknown as MkWorld);
test("an item that is not on sale yet can only be ordered ahead, and nothing is paid", () => {
  const w = world(105), s = mkStart(); mkAct(s, w, "item:a"); assert.match(mkHtml(s, w, look), /mko_a_from.*mk:a_do:a/s); assert.doesNotMatch(mkHtml(s, w, look), /mk:add:a|mk:now:a/); for (const a of ["add:a", "now:a"]) mkAct(s, w, a); assert.deepEqual([s.baskets, s.place.at], [{}, "item"]);
  mkAct(s, { ...w, online: false }, "a_do:a"); assert.deepEqual(s.ahead, {}); mkAct(s, w, "a_do:a"); assert.deepEqual(s.ahead, { a: { qty: 1, price: 500, until: null } }); mkAct(s, w, "again"); assert.match(mkHtml(s, w, look), /mko_a_title/); mkAct(s, w, "a_drop:a"); assert.deepEqual(s.ahead, {});
});
test("once it is here the person pays the price they saw, or a lower one", () => {
  const w = world(null, 700), s = mkStart(); s.ahead = { a: { qty: 1, price: 500, until: 103 } }; mkAct(s, w, "item:a"); assert.match(mkHtml(s, w, look), /mko_a_here/); mkAct(s, w, "add:a"); mkAct(s, w, "way:pickup"); assert.equal(mkReceive(s, w, "s").totals?.total, 500);
  s.ahead["a"]!.until = 99; assert.equal(mkReceive(s, w, "s").totals?.total, 700);
});
test("the shop says the first day of sale and sees how many wait, never who", () => {
  const L = { t, esc, num: String, lang: "en", money: String, parse: () => null, decimals: 2, online: true, now: NOW } as unknown as OdLook, d = new OfferDesk({ currency: "KES", items: [{ id: "a", name: "A", category: "pantry", price: 1, listed: 0, prices: [], day: 110, ahead: 4 }], offers: [], orders: [] }), iso = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);
  d.act("open:day", L); assert.match(d.html(L), /mkd_a_n\(4\)/); d.input("day", iso(99)); assert.equal(d.act("saveday", L), null); assert.match(d.html(L), /mkd_a_e/); d.input("day", iso(120)); assert.deepEqual(d.act("saveday", L), { what: "day", id: "a", day: 120 }); assert.deepEqual(d.act("onsale", L), { what: "day", id: "a", day: null });
});
