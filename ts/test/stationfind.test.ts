/** Fuel and charging nearby (ts/src/stationfind.ts), worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fsFind, fsNow, fsOld, fsShow } from "../src/stationfind.js";
import type { FsStation } from "../src/stationfind.js";

const at = (d: number, h: number, m = 0): number => Date.UTC(2026, 11, d, h, m) / 1000;              // 28 December 2026 is a Monday
const week = (a: number, b: number): [number, number, number][] => Array.from({ length: 7 }, (_, d) => [d, a, b]);
test("open now, until when, and when it opens again", () => {
  const day = { hours: [[0, 360, 1320], [1, 360, 1320], [5, 480, 720]] as [number, number, number][], offset: 0 };                                       // Monday and Tuesday 6 to 22, Saturday 8 to 12
  assert.deepEqual(fsNow(day, at(28, 6)), { open: true, always: false, next: at(28, 22) }); assert.deepEqual(fsNow(day, at(28, 22)), { open: false, always: false, next: at(29, 6) }); assert.equal(fsNow(day, at(29, 23)).next, at(33, 8), "the next one is on Saturday 2 January"); assert.equal(fsNow(day, at(28, 5, 59) + 59).open, false);
  assert.deepEqual(fsNow({ hours: [], offset: 0 }, 0), { open: true, always: true, next: null });
});
test("past midnight, past Sunday, and in the station's own time", () => {
  const night = { hours: [[6, 1200, 120]] as [number, number, number][], offset: 0 };                  // Sunday 20:00 to Monday 02:00
  assert.deepEqual(fsNow(night, at(28, 1)), { open: true, always: false, next: at(28, 2) }); assert.equal(fsNow(night, at(28, 2)).open, false); assert.equal(fsNow(night, at(27, 20)).next, at(28, 2));
  assert.equal(fsNow({ hours: [[1, 0, 60]], offset: 3600 }, at(28, 23)).open, true, "23:00 on Monday is midnight on Tuesday there"); assert.equal(fsNow({ hours: [[1, 0, 60]], offset: 3600 }, at(29, 0)).open, false);
  assert.equal(fsNow({ hours: [[0, 0, 0], [1, 0, 60]], offset: 0 }, at(28, 5)).next, at(29, 1), "two spans that touch are one"); assert.equal(fsNow({ hours: week(0, 0), offset: 0 }, at(28, 5)).always, true);
});
test("the cheapest that is open comes first; a closed one only when asked for, and last", () => {
  const s = (id: string, petrol: number | undefined, hours: FsStation["hours"] = []): FsStation => ({ id, name: id, at: [0, 0], offset: 0, currency: "EUR", hours, price: { ...(petrol === undefined ? {} : { petrol }), charge: 5 }, told: at(28, 4) }), all = [s("b", 200), s("a", 200), s("c", 100, [[2, 0, 60]]), s("d", 190), s("e", undefined)];
  assert.deepEqual(fsFind(all, "petrol", at(28, 5), "EUR").map((x) => x.s.id), ["d", "a", "b"]); assert.deepEqual(fsFind(all, "petrol", at(28, 5), "EUR", true).map((x) => x.s.id), ["d", "a", "b", "c"]); assert.equal(fsFind(all, "charge", at(28, 5), "EUR").length, 4);
  assert.equal(fsOld({ told: at(27, 5) }, at(28, 5)), false); assert.equal(fsOld({ told: at(27, 5) - 1 }, at(28, 5)), true); assert.deepEqual(fsFind([{ ...s("old", 1), told: at(27, 4) }, ...all], "petrol", at(28, 5), "EUR", true).map((x) => x.s.id), ["d", "a", "b", "old", "c"], "a day-old price is never the cheapest");
  assert.deepEqual(fsFind([{ ...s("chf", 1), currency: "CHF" }, ...all], "petrol", at(28, 5), "EUR", true).map((x) => x.s.id), ["d", "a", "b", "chf", "c"], "another money is never compared");
  const m = fsShow(fsFind(all, "petrol", at(28, 5), "EUR"), "petrol", "a", "at", "Stations", (n) => String(n))!; assert.deepEqual(m.marks!.map((x) => [x.text, x.press!.on]), [["190", false], ["200", true], ["200", false]]); assert.equal(fsShow([], "petrol", "", "at", "", (n: number) => String(n)), null);
  const g = fsShow(fsFind(all, "petrol", at(28, 5), "EUR"), "petrol", "b", "at", "", (n: number) => String(n), [], false, [{ x: 50, y: 50 }, { x: 60, y: 50 }, { x: 300, y: 50 }])!; assert.deepEqual(g.marks!.map((x) => [x.text, x.press!.on]), [["190 +1", false], ["200", true]], "two that would cover each other are one mark, with the cheaper price");
});
