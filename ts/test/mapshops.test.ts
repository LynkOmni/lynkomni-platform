/** Shops on the map (MAP 21): hours by the place's clock, stars only from enough reviews, nearest and open first. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mbAsked, mbFind, mbOpen, mbStars } from "../src/mapshops.js";
import type { MbShop } from "../src/mapshops.js";

const MON = Date.parse("2027-03-01T00:00:00Z") / 1000, H = 3600, day = (d: number[], open: number, close: number) => d.map((x) => ({ day: x, open: open * 60, close: close * 60 })), week = [0, 1, 2, 3, 4, 5, 6];
test("open until, opens at, past midnight, around the clock and unknown", () => {
  const work = day([1, 2, 3, 4, 5], 8, 17);
  assert.deepEqual(mbOpen(work, MON + 9 * H, 0), { open: true, until: MON + 17 * H, opens: null }); assert.deepEqual(mbOpen(work, MON + 17 * H, 0), { open: false, until: null, opens: MON + 32 * H });
  assert.deepEqual(mbOpen(work, MON - 10 * H, 0), { open: false, until: null, opens: MON + 8 * H }, "Sunday: it opens on Monday"); assert.deepEqual(mbOpen(work, MON + 6 * H, 120), { open: true, until: MON + 15 * H, opens: null }, "two hours ahead");
  assert.deepEqual(mbOpen(day([1], 20, 26), MON + 25 * H, 0), { open: true, until: MON + 26 * H, opens: null }); assert.deepEqual(mbOpen(day([6], 20, 26), MON - 23 * H, 0), { open: true, until: MON - 22 * H, opens: null }); assert.deepEqual(mbOpen(day(week, 0, 24), MON + 5 * H, 0), { open: true, until: null, opens: null });
  assert.deepEqual([mbOpen(null, MON, 0).open, mbOpen([], MON, 0)], [null, { open: false, until: null, opens: null }]);
});
test("stars only from five reviews; the nearest open ones first; a misspelling and what a shop offers find it", () => {
  assert.deepEqual([mbStars({ reviews: 4, stars_sum: 20 }), mbStars({ reviews: 5, stars_sum: 21 }), mbStars({ reviews: 6, stars_sum: 29 })], [null, 42, 48]);
  const s = (id: string, name: string, lon: number, offers: string[], hours: MbShop["hours"], x: Partial<MbShop> = {}): MbShop => ({ id, name, at: [0, lon], offers, hours, ...x }), all = day(week, 0, 24), shops = [s("a", "Café Kilimo", 1_000, ["coffee", "bread"], day([2], 8, 9)), s("b", "Mama Bakery", 20_000, ["bread"], all, { reviews: 10, stars_sum: 45 }), s("c", "Tyre House", 5_000, ["tyres", "repair"], null), s("d", "Gone", 100, ["bread"], all, { ended: true }), s("e", "Far", 900_000, ["bread"], all)];
  const ids = (text?: string, open?: boolean): string[] => mbFind(shops, [0, 0], { ...(text ? { text } : {}), ...(open ? { open } : {}), at: MON + H, offset: () => 0 }).map((x) => x.shop.id);
  assert.deepEqual([ids(), ids("bread"), ids("bakry"), ids("cafe"), ids("tyre repair"), ids("bread", true), ids("shoes")], [["b", "c", "a"], ["b", "a"], ["b"], ["a"], ["c"], ["b"], []]); assert.equal(mbFind(shops, [0, 0], { text: "mama", at: MON, offset: () => 0 })[0]!.stars, 45);
});
test("a question names what is wanted: only the shops that offer it answer, also in a script without spaces", () => {
  const all = day(week, 0, 24), s = (id: string, name: string, lon: number, offers: string[]): MbShop => ({ id, name, at: [0, lon], offers, hours: all }), shops = [s("a", "Mama Bakery", 20_000, ["bread"]), s("b", "Tyre House", 5_000, ["tyres", "wheel repair"]), s("c", "Lin", 9_000, ["面包"])];
  const ids = (q: string): string[] => mbAsked(q, shops, [0, 0], { at: MON, offset: () => 0 }).map((x) => x.shop.id);
  assert.deepEqual([ids("Where can I buy bread?"), ids("who sells a tyre"), ids("wheel"), ids("附近哪里有面包"), ids("how far is Karen"), ids("")], [["a"], ["b"], [], ["c"], [], []]);
});
