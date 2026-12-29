import { test } from "node:test";
import assert from "node:assert/strict";
import { mdyOpen, mdyPlan } from "../src/mapdays.js";

const daily = (o: number, c: number, days = [0, 1, 2, 3, 4, 5, 6]) => days.map((day) => ({ day, open: o * 60, close: c * 60 }));
test("when a visit fits into the opening hours", () => {
  assert.equal(mdyOpen(null, 1, 540, 60), 540); assert.equal(mdyOpen(daily(10, 12), 1, 540, 60), 600); assert.equal(mdyOpen(daily(10, 12), 1, 661, 60), null);   // 11:01 and one hour is past 12:00
  assert.equal(mdyOpen(daily(10, 12, [2]), 1, 540, 60), null); assert.equal(mdyOpen([{ day: 1, open: 480, close: 600 }, { day: 1, open: 840, close: 1080 }], 1, 570, 60), 840);
  assert.equal(mdyOpen([{ day: 1, open: 1200, close: 2040 }], 2, 540, 60), 540);                                                                              // open Monday 20:00 to Tuesday 10:00
});
test("three places on two days, worked by hand", () => {
  // Monday: two of three (the half, rounded up). B opens at 9, A at 10, C only on Tuesday. Half an hour between any two.
  const p = mdyPlan([{ id: "A", hours: daily(10, 18) }, { id: "B", hours: daily(9, 18) }, { id: "C", hours: daily(9, 18, [2]) }], { days: 2, first: 1, stay_min: 60 }, () => 1800);
  assert.deepEqual(p, { days: [{ day: 1, stops: [{ id: "B", from: 540, to: 600, way_s: 0 }, { id: "A", from: 630, to: 690, way_s: 1800 }] }, { day: 2, stops: [{ id: "C", from: 540, to: 600, way_s: 0 }] }], left: [] });
});
test("what is left out says why", () => {
  const many = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, hours: null })), p = mdyPlan([...many, { id: "shut", hours: daily(9, 18, [0]) }], { days: 1, first: 1, stay_min: 120 }, () => 0);
  assert.equal(p.days[0]!.stops.length, 5); assert.equal(p.days[0]!.stops[4]!.to, 1140);                                                                       // 9:00 to 19:00 holds five visits of two hours
  assert.deepEqual(p.left, [{ id: "p5", why: "full" }, { id: "shut", why: "shut" }]);
});
