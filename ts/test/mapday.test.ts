/** The map on another day (MAP 43): closures confirmed by a second person, and markets of any week. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveDays } from "../src/mapday.js";
import { MpNet } from "../src/mapnet.js";
import type { LocPlace } from "../src/location.js";

const T = Date.parse("2027-03-01T08:00:00Z") / 1000, H = 3600, D = 86_400;
const net = new MpNet([[0, 0], [0, 10_000], [0, 20_000], [10_000, 10_000]].map((at, id) => ({ id, at: at as unknown as LocPlace })), [{ id: "a", a: 0, b: 1, m: 1100, kind: "main" }, { id: "b", a: 1, b: 2, m: 1100, kind: "main" }, { id: "c", a: 0, b: 3, m: 1500, kind: "main" }, { id: "d", a: 3, b: 2, m: 1500, kind: "main" }]);
const way = (L: LiveDays, at: number): string[] => { const r = net.route({ from: 0, to: 2, mode: "car", at, shut: L.shut }); return r.ok ? r.legs.map((l) => l.road) : []; };

test("a closure counts only once another person confirms it, and only while it lasts", () => {
  const L = new LiveDays(), c = L.plan({ road: "b", from: T + D, to: T + 2 * D, by: "ama" }, T); assert.ok(c.ok); assert.deepEqual(way(L, T + D + H), ["a", "b"]);
  assert.deepEqual(L.confirm(c.id, "ama"), { ok: false, why: "own" }); assert.ok(L.confirm(c.id, "kofi").ok);
  assert.deepEqual([way(L, T), way(L, T + D + H), way(L, T + 2 * D)], [["a", "b"], ["c", "d"], ["a", "b"]]);
  assert.deepEqual(way(L, T + D - 20), ["c", "d"], "the road closes before the traveller reaches it"); assert.deepEqual(L.between(T, T + D), []); assert.equal(L.between(T, T + D + 1).length, 1);
});
test("days that cannot be are refused", () => {
  const L = new LiveDays(); for (const [from, to] of [[T + D, T + D], [T - 2 * D, T - D], [T, T + 401 * D], [T + 500 * D, T + 501 * D], [T + 0.5, T + D]] as const) assert.deepEqual(L.plan({ road: "a", from, to, by: "ama" }, T), { ok: false, why: "days" });
  assert.ok(L.plan({ road: "a", from: T, to: T + D, by: "ama" }, T).ok); assert.deepEqual(L.plan({ road: "a", from: T + H, to: T + 3 * D, by: "kofi" }, T), { ok: false, why: "twice" }); assert.deepEqual(L.confirm("c9", "kofi"), { ok: false, why: "not_there" });
});
test("a market every eight days, as in the Grassfields, and one every seven", () => {
  const L = new LiveDays(), here: LocPlace = [6_000_000, 10_000_000]; assert.ok(L.market({ at: here, name: "Big market", every: 8, since: "2027-03-01" }).ok); assert.ok(L.market({ at: [6_001_000, 10_000_000], name: "Small market", every: 7, since: "2027-03-02" }).ok);
  const on = (d: string): string[] => L.held(d, here).map((m) => m.name); assert.deepEqual([on("2027-03-01"), on("2027-03-02"), on("2027-03-08"), on("2027-03-09"), on("2027-02-21"), on("2027-04-26")], [["Big market"], ["Small market"], [], ["Big market", "Small market"], [], ["Big market"]]);
  assert.deepEqual(L.held("2027-03-09", [7_000_000, 10_000_000]), []);
  for (const bad of [{ every: 1 }, { every: 15 }, { every: 2.5 }]) assert.equal(L.market({ at: here, name: "x", since: "2027-03-01", ...bad }).ok, false); assert.ok(L.market({ at: here, name: "Moved", every: 8, since: "2027-03-05" }).ok); assert.deepEqual(on("2027-03-05"), ["Moved"], "a later word replaces the earlier one at the same place");
});
