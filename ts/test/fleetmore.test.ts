/** LynkMotion's office, more of it: zones and visits, groups, put away, standing time, work orders, fuel cards and own rules.
 *  Every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { fmoCode, LiveFleetMore } from "../src/fleetmore.js";
import type { LocKept } from "../src/location.js";
import { LiveMotion } from "../src/motionlive.js";

const T = Date.UTC(2026, 10, 2) / 1000, H = 3600;                                          // Monday 2 November 2026, midnight
const make = () => {
  const c = { t: T }, m = new LiveMotion([{ id: "owe", role: "owner" }, { id: "mia", role: "manager" }, { id: "acc", role: "accountant" }, { id: "dis", role: "dispatcher" }, { id: "dan", role: "driver" }], () => c.t);
  const a = m.addUnit({ name: "Truck A", kind: "vehicle", tank: 100_000, by: "owe" }).id!, b = m.addUnit({ name: "Van B", kind: "vehicle", by: "owe" }).id!; c.t = T + 20 * H; const F = new LiveFleetMore(m); let n = 0;
  const trip = (unit: string, start: number, x: Partial<{ idle_s: number; top_mms: number; purpose: "business" | "private" }> = {}): void => { m.trips.push({ id: `t${++n}`, unit, driver: "dan", purpose: null, claimed: null, differs_m: 0, start, end: start + H, distance_m: 30_000, duration_s: H, stopped_s: 0, stops: 0, idle_s: 0, gaps: 0, top_mms: 15_000, open: false, ...x }); };
  return { c, m, F, a, b, trip };
};
const path = (rows: [number, boolean][]): LocKept[] => rows.map(([t, inn], seq) => ({ device: "a", seq, t, lat: inn ? 0 : 100_000, lon: 0, acc_m: 5, state: "ok" }));   // 100,000 micro-degrees north is about 11 km away
const yard = { shape: "circle" as const, lat: 0, lon: 0, radius_m: 200 };

test("own zones and visits: in, out, still there, there from the start, and nothing of a private trip", () => {
  const { F, a, b, trip } = make(); assert.equal(F.addZone("dan", "Yard", yard).why, "not_allowed"); assert.equal(F.addZone("owe", "Yard", { ...yard, radius_m: 5 }).why, "zone"); const z = F.addZone("owe", "Yard", yard).id!; assert.equal(F.addZone("owe", "yard", yard).why, "name_taken");
  const A = path([[T, true], [T + 60, true], [T + 120, false], [T + 180, false], [T + 300, true], [T + 360, true]]), B = path([[T, false], [T + 60, false], [T + 600, true], [T + 660, true], [T + 900, false], [T + 960, false]]);
  // Two positions in a row count from the first of them: A left at 120 and came back at 300; B came at 600 and left at 900.
  assert.deepEqual(F.visits("mia", { [a]: A, [b]: B }), [{ zone: z, unit: b, from: T + 600, to: T + 900, began: false }, { zone: z, unit: a, from: T + 300, to: null, began: false }, { zone: z, unit: a, from: T, to: T + 120, began: true }]);
  trip(b, T + 500, { purpose: "private" }); assert.equal(F.visits("dis", { [b]: B })!.length, 0, "a private trip is left out"); assert.equal(F.visits("dan", { [a]: A }), null);
});
test("groups decide who sees which vehicle; one put away keeps its history and is no longer given out", () => {
  const { F, m, a, b, c } = make(); assert.equal(F.addGroup("owe", "North", ["none"], []).why, "no_unit"); const g = F.addGroup("owe", "North", [a, a], ["dis"]).id!; assert.deepEqual([F.sees("dis"), F.sees("mia"), F.sees("dan")], [[a], [a, b], []]);
  assert.ok(m.give(b, "dan", "owe").ok); assert.deepEqual(F.sees("dan"), [b]); assert.equal(F.putAway("owe", b, "Sold").why, "already_given"); c.t += 60; m.takeBack(b, "owe"); assert.equal(F.putAway("owe", b, " ").why, "reason_missing"); m.addDoc({ of: b, kind: "insurance", ends: "2026-11-05", by: "owe" });
  assert.ok(F.putAway("owe", b, "Sold").ok); assert.equal(m.give(b, "dan", "owe").why, "put_away"); assert.equal(m.remind().length, 0); assert.equal(m.unit(b)!.away!.day, "2026-11-02"); F.bringBack("owe", b); assert.equal(m.remind().length, 1); assert.ok(F.dropGroup("owe", g).ok);
});
test("standing with the engine running, in minutes, fuel and money", () => {
  const { F, m, a, b, trip } = make(); trip(a, T + 8 * H, { idle_s: 1200 }); trip(a, T + 10 * H, { idle_s: 600 }); trip(a, T + 12 * H, { idle_s: 900, purpose: "private" }); trip(b, T + 8 * H, { idle_s: 300 });
  assert.ok(m.addFill({ unit: a, amount: 50_000, cost: 8_000, currency: "EUR", full: true, by: "dan" }).ok);
  // A: 1,800 s at 2,400 ml an hour = 1,200 ml; 8,000 cents for 50,000 ml is 0.16 a ml: 192 cents. B: no figure an hour, so no money.
  assert.deepEqual(F.idling("acc", T, T + 24 * H, { [a]: 2400 }), [{ unit: a, s: 1800, fuel: 1200, cost: 192, currency: "EUR" }, { unit: b, s: 300, fuel: null, cost: null, currency: "" }]); assert.equal(F.idling("dan", T, T + 24 * H, {}), null);
});
test("fault codes in plain parts, and a work order whose cost counts once", () => {
  const { F, m, a } = make(); assert.deepEqual([fmoCode("p0301"), fmoCode("P0A80")?.part, fmoCode("C1234")?.part, fmoCode("U0100")?.part, fmoCode("X0100"), fmoCode("P030")], [{ code: "P0301", part: "ignition" }, "engine", "chassis", "wiring", null, null]);
  assert.ok(F.fault("dan", a, "p0301").ok); assert.equal(F.fault("dan", a, "P0301").why, "already_there"); assert.equal(F.addWork("owe", { unit: a, what: "Misfire", garage: "City garage", currency: "EUR", codes: ["P0420"] }).why, "code"); const w = F.addWork("owe", { unit: a, what: "Misfire", garage: "City garage", currency: "EUR", codes: ["P0301"] }).id!;
  assert.equal(F.finish("owe", w).why, "no_lines"); assert.equal(F.addLine("owe", w, { kind: "part", name: "Spark plugs", amount: 4_350.5 }).why, "amount"); F.addLine("owe", w, { kind: "part", name: "Spark plugs", amount: 4_350 }); F.addLine("mia", w, { kind: "hours", name: "Two hours", amount: 9_000 }); assert.equal(F.putAway("owe", a, "Sold").why, "work_open");
  assert.ok(F.finish("owe", w).ok); assert.equal(F.work[0]!.done!.total, 13_350, "4,350 + 9,000"); assert.deepEqual(m.costs.map((x) => [x.kind, x.amount, x.ref]), [["repair", 13_350, w]]); assert.equal(F.faults.length, 0); assert.equal(F.finish("owe", w).why, "state"); assert.equal(F.addLine("owe", w, { kind: "part", name: "x", amount: 1 }).why, "state");
});
test("a fuel card file: every mistake with its row, nothing joins while one stands, and each row once", () => {
  const { F, m, a, b } = make(), row = (unit: string, when: string, amount: number | null, ref: string, currency = "EUR") => ({ unit, when, amount, cost: 5_000, currency, ref });
  const bad = F.lookCards([row("Truck Z", "2026-11-02", 1, "1"), row("truck a", "2026-02-30", 1, "2"), row("Truck A", "2026-11-03", 1, "3"), row("Truck A", "2026-11-02 08:00", null, "4"), row("Van B", "2026-11-02 08:00", 9, "5", "euro"), row("Van B", "2026-11-02 08:00", 9, "6"), row("Van B", "2026-11-02 08:00", 9, "6")]);
  assert.deepEqual(bad.bad, [{ row: 1, why: "no_unit" }, { row: 2, why: "day" }, { row: 3, why: "day" }, { row: 4, why: "amount" }, { row: 5, why: "currency" }, { row: 7, why: "twice" }]); assert.equal(F.takeCards("owe", bad).why, "rows"); assert.equal(m.fills.length, 0);
  const l = F.lookCards([row("Van B", "2026-11-02 09:00", 30_000, "7"), row("Truck A", "2026-11-02 08:00", 120_000, "8")]); assert.deepEqual(F.takeCards("owe", l), { ok: true, joined: 2, check: 1 }, "120 litres in a tank of 100: please check"); assert.deepEqual(m.fills.map((x) => [x.unit, x.t]), [[a, T + 8 * H], [b, T + 9 * H]]);
  assert.deepEqual([F.lookCards([row("Van B", "2026-11-02 09:00", 30_000, "7")]).there, F.takeCards("owe", l).joined], [1, 0]);
});
test("own rules: tried first, told once, never about a private trip or before the rule began", () => {
  const { F, a, b, c, trip } = make(); trip(a, T + 8 * H, { top_mms: 30_000 }); trip(a, T + 10 * H, { top_mms: 31_000, purpose: "private" }); trip(b, T + 9 * H, { top_mms: 26_000 });
  const d = { name: "Over 90", kind: "speed" as const, limit: 25_000, to: 0, zone: null, group: null }; assert.equal(F.tryRule("dan", d).why, "not_allowed"); assert.equal(F.tryRule("owe", { ...d, limit: 0 }).why, "amount"); assert.deepEqual(F.tryRule("owe", d).times!.map((x) => [x.unit, x.value]), [[a, 30_000], [b, 26_000]]); assert.equal(F.warned.length, 0, "trying tells nobody");
  const r = F.addRule("owe", d).id!; assert.equal(F.watch().length, 0); trip(b, T + 21 * H, { top_mms: 27_000 }); c.t = T + 23 * H; assert.deepEqual(F.watch(), [{ rule: r, unit: b, t: T + 21 * H, value: 27_000 }]); assert.equal(F.watch().length, 0, "told once");
  const h = { name: "Night", kind: "hours" as const, limit: 6 * 60, to: 20 * 60, zone: null, group: null }; assert.deepEqual(F.tryRule("owe", h).times!.map((x) => x.value), [1260], "21:00 is minute 1,260"); assert.equal(F.tryRule("owe", { ...h, limit: 20 * 60, to: 6 * 60 }).times!.length, 2, "a night shift from 20 to 6: the two day trips");
  const z = F.addZone("owe", "Yard", yard).id!, k = { [a]: path([[T, false], [T + 60, false], [T + 600, true], [T + 660, true], [T + 4000, true]]) }; assert.equal(F.tryRule("owe", { ...d, kind: "zone_enter", zone: null }).why, "no_zone"); assert.deepEqual(F.tryRule("owe", { ...d, kind: "zone_enter", zone: z }, k).times!.map((x) => x.t), [T + 600]); assert.deepEqual(F.tryRule("owe", { ...d, kind: "zone_stay", zone: z, limit: 1800 }, k).times!.map((x) => x.t), [T + 4000], "3,400 s is more than 1,800");
  F.addRule("owe", { ...d, name: "Yard", kind: "zone_leave", zone: z }); assert.equal(F.dropZone("owe", z).why, "in_use"); F.setRule("owe", F.rules[1]!.id, false); assert.ok(F.dropZone("owe", z).ok);
});
