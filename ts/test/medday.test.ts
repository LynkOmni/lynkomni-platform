/** The calendar and the monthly reports of a health place (MED, section 121; ts/src/medday.ts, medreport.ts). Every time and figure is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMed } from "../src/medcare.js";
import { medAppt, medApptOff, medAppts, medBusy, medDayAdd, medDayOf, medMinuteOf, medWeekOf } from "../src/medday.js";
import { medReport } from "../src/medreport.js";

const TEAM = [{ id: "rex", role: "reception" }, { id: "ama", role: "doctor" }, { id: "ben", role: "doctor" }, { id: "olu", role: "owner" }] as const;
const place = () => { const c = { t: 1000 }, M = new LiveMed("d1", TEAM, () => c.t), ps = ["a", "b"].map((ref) => { const r = M.register("rex", { ref }); assert.ok(r.ok); return r.p; }); return { c, M, a: ps[0]!, b: ps[1]! }; };

test("a day and an hour are read on the place's own clock, also when it changes", () => {
  assert.equal(medMinuteOf("2026-12-31", "09:30", "Africa/Douala"), Date.UTC(2026, 11, 31, 8, 30) / 60_000);                    // one hour ahead of UTC
  assert.equal(medMinuteOf("2026-07-01", "09:30", "Europe/Paris"), Date.UTC(2026, 6, 1, 7, 30) / 60_000);                       // summer: two hours ahead
  assert.equal(medMinuteOf("2026-01-01", "9.05", "Asia/Kathmandu"), Date.UTC(2026, 0, 1, 3, 20) / 60_000);                      // 5 h 45 ahead
  for (const [d, h] of [["2026-02-30", "09:00"], ["2026-03-29", "02:30"], ["2026-12-31", "24:00"], ["31.12.2026", "09:00"], ["2026-12-31", "9"]] as const) assert.equal(medMinuteOf(d, h, "Europe/Paris"), null, `${d} ${h}`);
  assert.equal(medDayOf(Date.UTC(2026, 11, 31, 23, 30) / 60_000, "Africa/Douala"), "2027-01-01"); assert.equal(medDayAdd("2026-12-31", 1), "2027-01-01");
  assert.deepEqual(medWeekOf("2026-12-30"), ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]); assert.equal(medWeekOf("2026-12-30", 7)[0], "2026-12-27"); assert.equal(medWeekOf("2026-12-27", 7)[0], "2026-12-27");
});
test("a taken time is said, and the desk may still go on", () => {
  const { M, a, b } = place(), x = medAppt(M, "rex", { p: a, at: 2000, minutes: 20, who: "ama", room: "1" }); assert.ok(x.ok);
  const y = medAppt(M, "rex", { p: b, at: 2010, minutes: 20, who: "ama", room: "2" }); assert.ok(!y.ok && y.why === "busy" && "busy" in y); assert.deepEqual(y.busy, [{ what: "who", at: 2000, minutes: 20 }]);
  assert.ok(medAppt(M, "rex", { p: b, at: 2010, minutes: 20, who: "ama", room: "2", sure: true }).ok); assert.ok(medAppt(M, "rex", { p: b, at: 2030, minutes: 20, who: "ama", room: "1" }).ok);     // the next one starts when the last one ends
  assert.deepEqual(medBusy(M, { p: a, at: 1990, minutes: 15, who: "ben", room: "1" }).map((z) => z.what), ["room", "person"]);
  assert.deepEqual(["olu", "rex", "rex", "rex", "rex"].map((by, i) => { const r = medAppt(M, by, { p: a, at: i === 1 ? 1000 : i === 2 ? 600_000 : 5000, minutes: i === 3 ? 4 : 20, who: i === 4 ? "nobody" : "", room: "" }); return r.ok ? "" : r.why; }), ["role", "past", "far", "minutes", "unknown"]);
});
test("moving keeps both lines, cancelling frees the time, and only somebody who was awaited can fail to come", () => {
  const { c, M, a, b } = place(), x = medAppt(M, "rex", { p: a, at: 2000, minutes: 20, who: "ama", room: "" }); assert.ok(x.ok); const y = medAppt(M, "rex", { p: a, at: 2005, minutes: 20, who: "ama", room: "", moves: x.id }); assert.ok(y.ok);
  assert.deepEqual(medAppts(M).map((z) => [z.at, z.off]), [[2000, "moved"], [2005, null]]); assert.equal(medAppt(M, "rex", { p: a, at: 2100, minutes: 20, who: "", room: "", moves: x.id }).ok, false);
  assert.deepEqual(medApptOff(M, "rex", y.id, "missed"), { ok: false, why: "early" }); assert.ok(medApptOff(M, "rex", y.id, "person").ok); assert.equal(medBusy(M, { p: b, at: 2005, minutes: 20, who: "ama", room: "" }).length, 0); assert.equal(medApptOff(M, "rex", y.id, "place").ok, false);
  const z = medAppt(M, "rex", { p: b, at: 3000, minutes: 20, who: "", room: "" }); assert.ok(z.ok); c.t = 2990; M.arrive("rex", b); assert.equal(medAppts(M, 3000, 3001)[0]!.came, true); c.t = 3100; assert.equal(medApptOff(M, "rex", z.id, "missed").ok, false);
});
test("two tablets that were apart show the same calendar", () => {
  const { M, a } = place(), N = new LiveMed("d2", TEAM, () => 1500); N.join(M.log.all()); const x = medAppt(M, "rex", { p: a, at: 4000, minutes: 20, who: "ama", room: "" }), y = medAppt(N, "rex", { p: a, at: 4000, minutes: 20, who: "ama", room: "" }); assert.ok(x.ok && y.ok);
  N.join(M.log.all()); M.join(N.log.all()); assert.deepEqual(medAppts(M), medAppts(N)); assert.equal(medAppts(M).length, 2);
});
test("a month's report counts what is written, hides a small count and follows the money", () => {
  const { c, M, a, b } = place(); M.arrive("rex", a); M.arrive("rex", b); for (let i = 0; i < 6; i++) M.order("ama", a, "glucose"); M.order("ama", b, "potassium"); M.order("ama", b, "potassium"); M.seen("ama", a); M.seen("ben", b); M.seen("ama", b);
  const x = M.bill("rex", a, [{ code: "C1", cents: 5000 }]); assert.ok(x.ok); M.cash("rex", x.id, 2000); M.put("cloud", a, "covered", { bill: x.id, line: 0, cents: 1000 }); c.t = 9000; M.put("cloud", a, "paid", { bill: x.id, cents: 500 }); M.arrive("rex", a);
  const r = medReport(M, 1000, 9000), at = (w: string) => r.counts.find((y) => y.what === w)!.n; assert.deepEqual([at("visits"), at("new"), at("tests"), at("referrals"), at("missed")], [2, 2, 8, 0, 0]);
  assert.deepEqual(r.tests, [{ what: "glucose", n: null }, { what: "potassium", n: null }]);                                   // 8 in all less 6 would tell the 2
  assert.deepEqual(r.staff, [{ what: "ama", n: 2 }, { what: "ben", n: 1 }]); assert.deepEqual(r.money.map((m) => m.cents), [5000, 1000, 2000, 0, 1500]); assert.equal(medReport(M, 9000, 9999).money[3]!.cents, 500);
});
