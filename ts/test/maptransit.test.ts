/** Public transport with a timetable (MAP; the leader's options, 29 December 2026). Every figure is worked by hand beside its test. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mtrBest, mtrBy, mtrHolds, mtrNext, MtrRiders, mtrWays } from "../src/maptransit.js";
import type { MtrTable } from "../src/maptransit.js";

/** Stops on the equator: a at 0 km, b about 3.3 km east, c about 6.7 km, d about 10 km; b2 is 111 m from b. */
const T: MtrTable = { source: "City Bus", until: "2027-03-31",
  stops: [{ id: "a", name: "A", at: [0, 0], step_free: true }, { id: "b", name: "B", at: [0, 30_000], step_free: true }, { id: "b2", name: "B2", at: [1_000, 30_000] }, { id: "c", name: "C", at: [0, 60_000], step_free: true }, { id: "d", name: "D", at: [0, 90_000], step_free: true }],
  lines: [{ id: "1", name: "1", kind: "bus", fare: 5_000, currency: "KES" }, { id: "2", name: "2", kind: "train", fare: 8_000, currency: "KES" }, { id: "3", name: "3", kind: "bus", fare: 6_000, currency: "KES" }, { id: "n", name: "N", kind: "bus" }],
  trips: [ { id: "1a", line: "1", stops: ["a", "b", "c", "d"], at: [28_800, 29_700, 30_600, 31_500], days: [1, 2, 3, 4, 5] },          // 08:00, 08:15, 08:30, 08:45
    { id: "1b", line: "1", stops: ["a", "b", "c", "d"], at: [30_600, 31_500, 32_400, 33_300], days: [1, 2, 3, 4, 5] },                  // 08:30 … 09:15
    { id: "2a", line: "2", stops: ["b2", "d"], at: [30_000, 30_420], days: [1, 2, 3, 4, 5] },                                          // 08:20, 08:27
    { id: "na", line: "n", stops: ["a", "d"], at: [85_800, 87_000], days: [5] } ] };                                                      // Friday 23:50, 00:10
const A: [number, number] = [0, 0], D: [number, number] = [0, 90_000];

test("the quickest way changes at B; the way with the fewest changes stays on the bus", () => {
  // From A at 07:50. Bus 1 leaves 08:00 and is at B at 08:15. B to B2 is 111 m, 139 m with the detour, 112 s: there by 08:17, and the train of 08:20 is at D at 08:27.
  const W = mtrBest(T, A, D, 28_200, 1); assert.equal(W.length, 2); const [q, f] = W; assert.deepEqual(q!.why, ["quick"]); assert.equal(q!.there, 30_420); assert.equal(q!.changes, 1); assert.deepEqual(q!.fare, { minor: 13_000, currency: "KES" }); assert.equal(q!.go, 28_800, "nobody leaves home before they must"); assert.equal(q!.walk_m, 139);
  assert.deepEqual(q!.legs.map((l) => (l.walk ? `walk ${l.s}` : `${l.line} ${l.from}-${l.to} ${l.stops}`)), ["1 a-b 1", "walk 112", "2 b2-d 1"]);
  assert.deepEqual(f!.why, ["few_changes", "little_walk"]); assert.equal(f!.there, 31_500); assert.equal(f!.changes, 0); assert.deepEqual(f!.fare, { minor: 5_000, currency: "KES" });
});
test("without steps only stops that are called step-free are used", () => { const W = mtrBest(T, A, D, 28_200, 1, { step_free: true }); assert.equal(W.length, 1); assert.deepEqual(W[0]!.why, ["quick", "few_changes", "little_walk"]); assert.equal(W[0]!.there, 31_500); });
test("a day without buses has no way, and a missed bus means the next one", () => { assert.deepEqual(mtrBest(T, A, D, 28_200, 0), []); const W = mtrBest(T, A, D, 28_801, 1); assert.equal(W[0]!.legs.find((l) => !l.walk && l.line === "1") && W[0]!.there, 33_300); });
test("a bus that is late misses the train: the change is not promised", () => { const L = { ...T, trips: T.trips.map((x) => (x.id === "1a" ? { ...x, late_s: 300 } : x)) }; const W = mtrBest(L, A, D, 28_200, 1); assert.equal(W[0]!.there, 31_800); assert.equal(W[0]!.changes, 0); });
test("past midnight belongs to the day it began", () => { const W = mtrWays(T, A, D, 85_500, 5).filter((w) => w.legs.some((l) => !l.walk)); assert.equal(W[0]!.there, 87_000); assert.deepEqual(mtrNext(T, "a", 0, 6), [], "it already left on Friday"); const late: MtrTable = { ...T, trips: [{ id: "x", line: "n", stops: ["a", "d"], at: [87_000, 88_000], days: [5] }] }; assert.equal(mtrNext(late, "a", 0, 6)[0]!.at, 600, "00:10 on Saturday"); });
test("to be there by 09:00 the last way leaves as late as it can", () => { const w = mtrBy(T, A, D, 32_400, 1)!; assert.equal(w.go, 28_800); assert.equal(w.there, 31_500, "leaving at the same time, the way without a change wins"); assert.equal(mtrBy(T, A, D, 33_300, 1)!.go, 30_600); assert.equal(mtrBy(T, A, D, 29_000, 1), null); });
test("what leaves next: the first one first, and nothing from the last stop", () => { assert.deepEqual(mtrNext(T, "a", 28_000, 1).map((x) => [x.line, x.at, x.toward]), [["1", 28_800, "d"], ["1", 30_600, "d"]]); assert.deepEqual(mtrNext(T, "d", 0, 1), []); });
test("a timetable whose last day is over speaks no more", () => { assert.equal(mtrHolds(T, "2027-03-31"), true); assert.equal(mtrHolds(T, "2027-04-01"), false); assert.equal(mtrHolds(null, "2027-01-01"), false); });
test("how full a line is comes from five riders or more, each counted once, and fades", () => {
  const R = new MtrRiders(); for (const [i, f] of (["seats", "standing", "standing", "full"] as const).entries()) R.tell("1", f, `p${i}`, 100); assert.equal(R.full("1", 100), null); R.tell("1", "full", "p3", 110); assert.equal(R.full("1", 110), null, "the same rider twice is one rider");
  R.tell("1", "full", "p4", 120); assert.deepEqual(R.full("1", 120), { full: "standing", riders: 5 }); assert.equal(R.full("1", 100 + 1_800), null); assert.equal(R.full("2", 120), null);
});
