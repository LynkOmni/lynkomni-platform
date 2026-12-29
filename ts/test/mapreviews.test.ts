import { test } from "node:test";
import assert from "node:assert/strict";
import { mrvList } from "../src/mapreviews.js";
import { mbFind, mbPark, mbThere } from "../src/mapshops.js";
import type { LocPlace } from "../src/location.js";

const R = [{ id: "a", stars: 5, text: "Friendly people", t: 300 }, { id: "b", stars: 4, text: "Good, long queue", t: 200, answer: "We added a till" }, { id: "c", stars: 2, text: "Fermé à midi", t: 100 }, { id: "d", stars: 5, text: "All I needed", t: 50 }], ids = (l: readonly { id: string }[]): string => l.map((x) => x.id).join("");
test("other people's reviews: newest, best or worst first, and only those with the words looked for", () => {
  assert.equal(ids(mrvList(R, "new", "")), "abcd"); assert.equal(ids(mrvList(R, "high", "")), "adbc"); assert.equal(ids(mrvList(R, "low", "")), "cbad");
  assert.equal(ids(mrvList(R, "new", "ferme")), "c"); assert.equal(ids(mrvList(R, "new", "till queue")), "b"); assert.equal(ids(mrvList(R, "new", "parking")), "");
});
const T = Date.UTC(2026, 11, 28, 9, 0) / 1000, hours = [1, 2, 3, 4, 5].map((day) => ({ day, open: 480, close: 1080 }));                    // Monday, 12:00 in Nairobi; open 8:00 to 18:00
test("what waits at the end of the way: open, shut soon after, or shut", () => {
  assert.equal(mbThere({ hours }, T, 180), null); assert.deepEqual(mbThere({ hours }, T + 5 * 3600 + 2400, 180), { left_s: 1200 });          // 17:40, twenty minutes left
  assert.deepEqual(mbThere({ hours }, T + 6 * 3600, 180), { opens: T + 20 * 3600 }); assert.equal(mbThere({ hours: null }, T, 180), null);   // 18:00 sharp is shut; Tuesday 8:00
  assert.deepEqual(mbThere({ hours: [], off: { from: "2026-12-28", to: "2026-12-28" } }, T, 180), { opens: null });
});
test("parking near: only who says so, within 800 metres, the nearest three", () => {
  const at: LocPlace = [-1_283_000, 36_822_000], s = (id: string, d: number, has: ("parking" | "cash")[] = ["parking"]) => ({ id, name: id, at: [at[0] + d, at[1]] as LocPlace, has, offers: ["Bread"], hours: null });
  assert.equal(ids(mbPark(at, [s("far", 9_000), s("b", 4_000), s("a", 1_000), s("no", 500, ["cash"]), s("c", 5_000), s("d", 6_000), { ...s("gone", 100), ended: true }])), "abc");   // 9,000 millionths of a degree are about 1,000 m
  const stars = [{ ...s("x", 0), reviews: 10, stars_sum: 45 }, { ...s("y", 10), reviews: 10, stars_sum: 35 }, { ...s("z", 20), reviews: 2, stars_sum: 10 }]; assert.equal(mbFind(stars, at, { at: T, offset: () => 180, stars: 40 }).map((x) => x.shop.id).join(""), "x");
});
