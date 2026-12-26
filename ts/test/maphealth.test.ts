/** The health of a tracker (MAP 57); every figure worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { MhTold, mhSigns } from "../src/maphealth.js";
import type { MhDay } from "../src/maphealth.js";

const T = 20_800, d = (ago: number, x: Partial<MhDay> = {}): MhDay => ({ day: T - ago, battery: null, fixes: 100, poor: 5, sent: 100, came: 99, near_bp: 9900, cuts: 0, ...x }), days = (n: number, f: (ago: number) => Partial<MhDay> = () => ({})): MhDay[] => Array.from({ length: n }, (_, i) => d(n - 1 - i, f(n - 1 - i)));
test("the battery's end is worked out from its own fall since the last charge", () => {
  // 80, 70, 60, 50, 40, 30: 10 a day. From 30 to 5 is 25, so 2 whole days and a half are left.
  assert.deepEqual(mhSigns(days(6, (a) => ({ battery: 30 + a * 10 })), T), [{ what: "battery", left_days: 2, percent: 30 }]);
  assert.deepEqual(mhSigns(days(6, (a) => ({ battery: 70 + a * 2 })), T), [], "2 a day: 32 days left");
  assert.deepEqual(mhSigns(days(6, (a) => ({ battery: a > 1 ? 20 + a * 10 : 95 - (1 - a) * 5 })), T), [], "charged two days ago: too early to say");
  assert.deepEqual(mhSigns(days(6, (a) => ({ battery: 30 + a * 10 })).filter((x) => x.day <= T - 2), T), [{ what: "battery", left_days: 2, percent: 50 }], "last heard two days ago at 50: 4 whole days, less the 2 gone");
});
test("a bad fitting, a loose wire and a dying SIM need three days in a row, and a weak network is not the tracker's fault", () => {
  assert.deepEqual(mhSigns(days(14, (a) => (a < 3 ? { poor: 40 } : {})), T), [{ what: "fitting", poor_bp: 4000, usual_bp: 500 }]);
  assert.deepEqual(mhSigns(days(14, (a) => (a < 2 ? { poor: 40 } : {})), T), []); assert.deepEqual(mhSigns(days(14, () => ({ poor: 40 })), T), [], "always so there: a valley, not the fitting");
  assert.deepEqual(mhSigns(days(4, (a) => ({ cuts: a < 3 ? 4 : 0 })), T), [{ what: "wire", cuts: 12, days: 3 }]);
  assert.deepEqual(mhSigns(days(4, (a) => (a < 3 ? { came: 60 } : {})), T), [{ what: "sim", came_bp: 6000, near_bp: 9900 }]);
  assert.deepEqual(mhSigns(days(4, (a) => (a < 3 ? { came: 60, near_bp: 7000 } : {})), T), []); assert.deepEqual(mhSigns(days(4, (a) => (a < 3 ? { came: 60, near_bp: null } : {})), T), []); assert.deepEqual(mhSigns([], T), []);
});
test("said once, and again only after it was gone for a week", () => {
  const m = new MhTold(), s = mhSigns(days(4, () => ({ cuts: 3 })), T); assert.equal(s.length, 1); assert.deepEqual([m.news("v1", s, T).length, m.news("v1", s, T + 1).length, m.news("v2", s, T + 1).length, m.news("v1", s, T + 7).length, m.news("v1", s, T + 15).length], [1, 0, 1, 0, 1]);
});
