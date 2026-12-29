/** What LynkMotion's units do besides driving. Johnny's MOT-23 to MOT-28; every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { fwArea, fwVisits, LiveFleetWork } from "../src/fleetwork.js";
import type { FwArea } from "../src/fleetwork.js";
import type { LocKept, LocPlace } from "../src/location.js";
import { LiveMotion } from "../src/motionlive.js";

const D = 86_400, T = Date.UTC(2026, 10, 2) / 1000;                                       // Monday 2 November 2026
const make = () => {
  const c = { t: T + 40 * D }, told: string[] = [];
  const m = new LiveMotion([{ id: "owe", role: "owner" }, { id: "mia", role: "manager" }, { id: "acc", role: "accountant" }, { id: "dan", role: "driver" }, { id: "eve", role: "driver" }], () => c.t);
  const w = new LiveFleetWork(m, (s) => `#${s}`, (a, u, more) => told.push(`${a}:${u}:${more}`));
  const at = c.t; c.t = T - D; const unit = (name: string, tank = 0) => m.addUnit({ name, kind: "vehicle", tank, by: "owe" }).id!, a = unit("Truck A", 400_000), b = unit("Truck B"), x = unit("Trailer X"), y = unit("Trailer Y"); c.t = at;
  let n = 0; const trip = (u: string, start: number, hours: number, km: number) => m.trips.push({ id: `t${++n}`, unit: u, driver: "dan", purpose: null, claimed: null, differs_m: 0, start, end: start + hours * 3600, distance_m: km * 1000, duration_s: hours * 3600, stopped_s: 0, stops: 0, idle_s: 600, gaps: 0, top_mms: 20_000, open: false });
  return { c, m, w, told, a, b, x, y, trip };
};
const area = (r: FwArea | { why: string }): FwArea => { if ("why" in r) throw new Error(r.why); return r; };
const kept = (rows: [number, number, number][], acc = 3): LocKept[] => rows.map(([t, lat, lon], seq) => ({ device: "a", seq, t, lat, lon, acc_m: acc, state: "ok" }));

test("MOT-23 a trailer changes trucks half way through a trip: each truck gets its own part and nothing counts twice", () => {
  const { w, a, b, x, y, trip } = make();
  trip(a, T + 8 * 3600, 4, 200); trip(b, T + 11 * 3600, 5, 400);
  assert.ok(w.couple(a, x, "dan", T + 8 * 3600).ok);
  assert.equal(w.couple(b, x, "dan", T + 9 * 3600).why, "coupled");
  assert.ok(w.uncouple(x, "dan", T + 11 * 3600).ok);                                       // 3 of 4 hours behind A: 150 km
  assert.ok(w.couple(b, x, "eve", T + 11 * 3600).ok);
  assert.ok(w.couple(x, y, "eve", T + 12 * 3600).ok);                                      // a second trailer behind the first
  assert.equal(w.couple(y, b, "eve", T + 13 * 3600).why, "circle");
  assert.deepEqual(w.pulled(x, T, T + D), { metres: 550_000, by: [{ truck: a, metres: 150_000 }, { truck: b, metres: 400_000 }] });
  assert.equal(w.pulled(y, T, T + D).metres, 320_000);                                     // 4 of B's 5 hours
  assert.equal(w.puller(x, T + 10 * 3600), a); assert.equal(w.puller(x, T + 12 * 3600), b); assert.deepEqual(w.behind(b, T + 12 * 3600), [x]);
  assert.equal(w.uncouple(x, "acc", T + D).why, "not_allowed");
});

test("MOT-24 how much each unit is used: a hint needs time, a newcomer is not judged, a trailer follows its truck", () => {
  const { c, m, w, a, b, x, trip } = make();
  for (let i = 0; i < 10; i++) trip(a, T + i * 2 * D + 8 * 3600, 2, 50);                    // 10 days, 500 km
  trip(b, T + 23 * 3600, 2, 80);                                                            // over midnight: two days
  c.t = T + 28 * D; const late = m.addUnit({ name: "New van", kind: "vehicle", by: "owe" }).id!; c.t = T + 40 * D;
  const u = w.use("2026-11-02", "2026-11-29", "mia")!, of = (id: string) => u.find((r) => r.unit === id)!;       // 28 days
  assert.deepEqual([of(a).days, of(a).used, of(a).share_bp, of(a).metres, of(a).moving_s, of(a).idle_s, of(a).hint], [28, 10, 3571, 500_000, 72_000, 6000, null]);   // 10/28 = 35.71 %
  assert.deepEqual([of(b).used, of(b).share_bp, of(b).hint], [2, 714, "hardly_used"]);                             // 2/28 = 7.14 %
  assert.equal(of(late).days, 0); assert.equal(of(late).hint, null);                                               // it came on the 30th
  assert.equal(w.use("2026-11-02", "2026-11-28", "mia")!.find((r) => r.unit === b)!.hint, null, "27 days are too few to say anything");
  assert.equal(w.use("2026-11-02", "2026-11-29", "dan"), null);
  w.couple(a, x, "dan", T); assert.deepEqual([w.use("2026-11-02", "2026-11-29", "mia")!.find((r) => r.unit === x)!.metres, w.use("2026-11-02", "2026-11-29", "mia")!.find((r) => r.unit === x)!.hint], [500_000, null]);
});

test("MOT-25 a field of one hectare: worked, worked twice and left out", () => {
  // 100 m north and east near the equator: 100,000 mm is 904.4 and 898.3 micro-degrees.
  const N = (m: number): number => Math.round(m * 9.044), E = (m: number): number => Math.round(m * 8.983), field: LocPlace[] = [[0, 0], [N(100), 0], [N(100), E(100)], [0, E(100)]];
  // Ten passes 10 m wide would cover it all. Nine are driven (the last strip is left out), and the first strip is driven once more at the end.
  const rows: [number, number, number][] = []; let t = T; const pass = (x: number, up: boolean) => { rows.push([t, up ? 0 : N(100), E(x)], [t + 50, up ? N(100) : 0, E(x)]); t += 200; };
  for (let i = 0; i < 9; i++) pass(5 + 10 * i, i % 2 === 0); pass(5, true);
  const r = area(fwArea(kept(rows), field, 1000)); const near = (got: number, want: number, by: number): void => assert.ok(Math.abs(got - want) <= by, `${got} is not about ${want}`);
  near(r.field_m2, 10_000, 100); near(r.worked_m2, 9000, 120); near(r.twice_m2, 1000, 60); near(r.left_m2, 1000, 120); assert.equal(r.worked_m2 + r.left_m2, r.field_m2); assert.equal(r.gaps, 9);      // each turn takes 150 s with no position: never filled in
  const off = area(fwArea(kept(rows), field, 1000, (x) => x < T + 400)); near(off.worked_m2, 2000, 60);                                              // the tool was up after two passes
  assert.deepEqual([fwArea([], field.slice(0, 2), 1000), fwArea([], field, 10), fwArea([], [[0, 0], [100_000, 0], [100_000, 100_000]], 1000)], [{ why: "field" }, { why: "width" }, { why: "too_big" }]);
});

test("a red light is no visit, and a unit that was there from the start counts from its first position", () => {
  const zone = { shape: "circle", lat: 0, lon: 0, radius_m: 200 } as const, far = 10_000;
  const rows: [number, number, number][] = [[0, 0, 0], [60, 0, 0], [600, 0, 0], [660, far, 0], [720, far, 0], [780, 0, 0], [840, 0, 0], [860, far, 0], [920, far, 0], [1000, 0, 0], [1060, 0, 0], [1600, 0, 0]].map(([s, a, b]) => [T + s!, a!, b!]);
  // there 0 to 660; back 780 to 860 (80 s, no visit); there again from 1000 to 1600
  assert.deepEqual(fwVisits([kept(rows), kept([[T, far, 0], [T + 60, far, 0]])], [{ place: "depot", zone }]), [{ place: "depot", visits: 2, total_s: 1260, longest_s: 660, now: true }]);
});

test("MOT-26 a bus round closes only with the code from the back, and the operator hears after ten minutes", () => {
  const { c, w, told, a } = make();
  assert.equal(w.endRound(a, "dan").why, "no_code"); assert.equal(w.setCode(a, "BACK-77", "dan").why, "not_allowed"); assert.equal(w.setCode(a, "77", "mia").why, "code"); assert.ok(w.setCode(a, "BACK-77", "mia").ok);
  const r = w.endRound(a, "dan").id!; assert.equal(w.endRound(a, "dan").why, "still_open"); assert.equal(w.readBack(r, "FRONT-1").why, "other_code");
  c.t += 599; assert.equal(w.tick().length, 0); c.t += 1; assert.equal(w.tick().length, 1); assert.equal(w.tick().length, 0); assert.deepEqual(told, [`seats_unchecked:${a}:${r}`]);
  assert.ok(w.readBack(r, " BACK-77 ").ok); assert.equal(w.rounds[0]!.closed, c.t); assert.ok(!JSON.stringify(w.rounds).includes("BACK"));
});

test("MOT-27 a tank that falls while the truck stands is a Please check, ordinary driving is not", () => {
  const { c, m, w, told, a, trip } = make(), t0 = T + 30 * D; c.t = t0 + 10 * D;
  for (const i of [1, 2, 3]) m.fills.push({ id: `f${i}`, unit: a, t: T + i, amount: 100_000, cost: 1, currency: "XAF", full: true, by: "dan", odometer_m: 0, check: [], per_100km: 30_000 });        // 30 litres in 100 km
  const at = (h: number, l: number) => w.level(a, l * 1000, t0 + h * 3600)?.check;
  assert.equal(at(0, 300), null); assert.equal(at(8, 281), null);                          // 19 litres: under 5 % of a 400 litre tank
  assert.equal(at(16, 241), "fell_standing");                                              // 40 litres overnight and no trip
  trip(a, t0 + 17 * 3600, 4, 200); assert.equal(at(22, 180), null);                        // 61 used; 60 is usual, one and a half times that and the slack is 110
  trip(a, t0 + 23 * 3600, 1, 50); assert.equal(at(25, 130), "fell_fast");                  // 50 used for 50 km: 15 is usual, 22.5 and the slack of 20 are 42.5
  assert.equal(at(26, 330), "rose"); m.fills.push({ id: "f9", unit: a, t: t0 + 27 * 3600, amount: 60_000, cost: 1, currency: "XAF", full: false, by: "dan", odometer_m: 0, check: [], per_100km: null }); assert.equal(at(28, 388), null);
  assert.equal(at(29, 500), undefined, "more than the tank holds is a broken sensor"); assert.equal(at(28, 380), undefined, "an older reading changes nothing"); assert.deepEqual(told.map((x) => x.split(":")[2]), ["fell_standing", "fell_fast", "rose"]);
});

test("a reading out of its range is told once in half an hour, and a silent sensor is never fine", () => {
  const { c, w, told, a } = make(), t0 = c.t;
  assert.equal(w.setLimit({ unit: a, kind: "bilge", low: null, high: 50 }, "dan").why, "not_allowed"); assert.equal(w.setLimit({ unit: a, kind: "bilge", low: 5, high: 5 }, "mia").why, "range"); assert.ok(w.setLimit({ unit: a, kind: "bilge", low: null, high: 50 }, "mia").ok);
  assert.deepEqual(w.board(a), [{ kind: "bilge", value: null, says: "silent" }]);
  const g = (s: number, v: number) => { c.t = t0 + s; return w.gauge(a, "bilge", v); };
  assert.deepEqual([g(0, 20), g(60, 80), g(120, 90), g(1859, 95), g(1860, 95), g(1900, 10), g(1960, 70)], ["ok", "high", "high", "high", "high", "ok", "high"]);
  assert.equal(told.length, 3);                                                            // at 60, at 1,860 and, after it was fine again, at 1,960
  c.t += 3601; assert.equal(w.board(a)[0]!.says, "silent"); assert.equal(w.gauge(a, "battery", 1), null);
});

test("MOT-28 a motorbike taxi pays its owner in for each day until it is the driver's own", () => {
  const { c, w, a } = make(); c.t = T;                                                     // Monday
  const say = { unit: a, driver: "dan", amount: 3000, currency: "XAF", from: "2026-11-02", weekdays: [0, 1, 2, 3, 4, 5], total: 30_000 };
  assert.equal(w.agreePayIn(say, "dan").why, "not_allowed"); assert.equal(w.agreePayIn({ ...say, total: 100 }, "owe").why, "amount"); const p = w.agreePayIn(say, "owe").id!; assert.equal(w.agreePayIn(say, "owe").why, "agreed_already");
  c.t = T + 7 * D;                                                                         // the next Monday: 6 days of the first week and this one
  assert.deepEqual(w.payState(p, "dan"), { days: 7, due: 21_000, paid: 0, waiting: 0, late: 21_000, ahead: 0, left: 30_000, own: false }); assert.deepEqual(w.payState(p, "owe"), w.payState(p, "dan")); assert.equal(w.payState(p, "eve"), null);
  assert.equal(w.dayOff(p, "2026-11-04", " ", "mia").why, "reason_missing"); w.dayOff(p, "2026-11-04", "In the workshop", "mia"); w.dayOff(p, "2026-11-08", "Sunday", "mia");                                   // a Sunday was never due
  assert.equal(w.payIn(p, 15_000, "cash", "dan").why, "not_allowed"); w.payIn(p, 15_000, "cash", "acc"); const e = w.payIn(p, 6000, "electronic", "dan").id!;
  assert.deepEqual(w.payState(p, "dan"), { days: 6, due: 18_000, paid: 15_000, waiting: 6000, late: 3000, ahead: 0, left: 15_000, own: false });
  assert.ok(w.provider(p, e, true).ok); w.provider(p, e, false); assert.equal(w.payState(p, "owe")!.ahead, 3000);  // the provider's first answer stands
  w.payIn(p, 9000, "cash", "owe"); const s = w.payState(p, "dan", "2026-12-31")!; assert.deepEqual([s.due, s.paid, s.late, s.left, s.own], [30_000, 30_000, 0, 0, true]);
});

test("MOT-29 a night driver's week: over midnight, two vans at once, a long rest, a private trip and one nobody explained", () => {
  const { m, w, a, b } = make(), O = 3600;                                                  // the clock there is one hour ahead of UTC
  const put = (u: string, start: number, min: number, purpose: "business" | "private" | null, driver = "dan"): void => { m.trips.push({ id: `n${m.trips.length}`, unit: u, driver, purpose, claimed: null, differs_m: 0, start, end: start + min * 60, distance_m: 1000, duration_s: min * 60, stopped_s: 0, idle_s: 0 } as never); };
  const mon = T - O, h = (d: number, x: number): number => mon + d * D + x * 3600;           // hours on the wall clock there
  put(a, h(0, 22), 90, "business"); put(a, h(0, 23) + 45 * 60, 60, "business");              // 22:00-23:30, a pause of 15 minutes, 23:45-00:45
  put(b, h(1, 9), 60, "business"); put(a, h(1, 9) + 30 * 60, 60, "business");                // two vans at one time: 9:00-10:30
  put(a, h(1, 13), 120, "business");                                                        // two and a half hours later: a break
  put(a, h(2, 8), 300, "private"); put(a, h(3, 8), 45, null); put(b, h(1, 9), 600, "business", "eve");
  const r = w.workDays("dan", mon, O, "dan")!;
  assert.equal(r.unsaid, 1); assert.deepEqual(r.days.map((d) => d.day), ["2026-11-02", "2026-11-03"]);
  assert.deepEqual([r.days[0]!.work, r.days[0]!.drive, r.days[0]!.pause], [120, 105, 0]);   // 22:00-24:00, of which 90 + 15 minutes driving
  // Tuesday: 00:00-00:45, 9:00-10:30, 13:00-15:00 = 45 + 90 + 120 = 255; from 00:00 to 15:00 is 900, so 645 minutes of breaks
  assert.deepEqual([r.days[1]!.work, r.days[1]!.drive, r.days[1]!.pause], [255, 255, 645]);
  assert.equal(w.workDays("dan", mon, O, "eve"), null); assert.equal(w.workDays("dan", mon, O, "mia")!.days.length, 2);
});
