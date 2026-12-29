import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveFleetAhead } from "../src/fleetahead.js";
import { LiveMotion } from "../src/motionlive.js";

const T = Date.parse("2026-11-02T00:00:00Z") / 1000, H = 3600, D = 86_400;
const make = () => {
  const c = { t: T }, m = new LiveMotion([{ id: "owe", role: "owner" }, { id: "acc", role: "accountant" }, { id: "dan", role: "driver" }], () => c.t), a = m.addUnit({ name: "Truck A", kind: "vehicle", tank: 100_000, by: "owe" }).id!, b = m.addUnit({ name: "Van B", kind: "vehicle", by: "owe" }).id!, F = new LiveFleetAhead(m); let n = 0;
  const trip = (unit: string, start: number, metres: number, purpose: "business" | "private" | null = null): void => { m.trips.push({ id: `t${++n}`, unit, driver: "dan", purpose, claimed: null, differs_m: 0, start, end: start + H, distance_m: metres, duration_s: H, stopped_s: 0, stops: 0, idle_s: 0, gaps: 0, top_mms: 15_000, open: false }); };
  return { c, m, F, a, b, trip };
};
test("a warranty ends on its last day or at its last kilometre, whichever comes first", () => {
  const { F, a, c, trip } = make(); assert.equal(F.addWarranty("dan", { unit: a, what: "Gearbox", from: "2026-11-02", days: 60, metres: null }).why, "not_allowed"); assert.equal(F.addWarranty("owe", { unit: a, what: "Gearbox", from: "2026-02-30", days: 60, metres: null }).why, "day"); assert.equal(F.addWarranty("owe", { unit: a, what: "Gearbox", from: "2026-11-02", days: null, metres: null }).why, "amount");
  F.addWarranty("owe", { unit: a, what: "Gearbox", from: "2026-11-02", days: 60, metres: null }); F.addWarranty("owe", { unit: a, what: "Battery", from: "2026-11-02", days: 365, metres: 5_000_000 });
  assert.deepEqual(F.covers().map((w) => [w.what, w.state, w.left_days, w.left_m]), [["Gearbox", "ok", 59, null], ["Battery", "ok", 364, 5_000_000]]);
  c.t = T + 59 * D; trip(a, T + D, 4_500_000); assert.deepEqual(F.covers().map((w) => [w.what, w.state, w.left_days, w.left_m]), [["Gearbox", "soon", 0, null], ["Battery", "soon", 305, 500_000]]);
  c.t = T + 60 * D; trip(a, T + 59 * D, 500_000); assert.ok(F.covers().every((w) => w.state === "ended"));
});
test("a recall stays open for each vehicle until somebody says where it was put right; tyres are low only against the own figure", () => {
  const { F, a, b } = make(); assert.equal(F.addRecall("owe", { ref: "R-1", what: "Airbag", units: [] }).why, "no_unit"); assert.ok(F.addRecall("owe", { ref: "R-1", what: "Airbag", units: [a, b, a] }).ok); assert.equal(F.addRecall("owe", { ref: "r-1", what: "Airbag", units: [a] }).why, "already_there");
  assert.equal(F.fixRecall("owe", "R-1", a, " ").why, "garage"); assert.equal(F.fixRecall("owe", "R-1", a, "City garage", "2026-11-03").why, "day"); assert.ok(F.fixRecall("owe", "R-1", a, "City garage").ok); assert.equal(F.fixRecall("owe", "R-1", a, "City garage").why, "state"); assert.deepEqual(F.recalls[0]!.units.map((u) => u.fixed?.day ?? null), ["2026-11-02", null]);
  assert.equal(F.readTyre("dan", a, "Front left", 5).why, "pressure"); F.readTyre("dan", a, "Front left", 700); assert.equal(F.wheels(a)[0]!.low, null); F.setTyre("owe", a, 800); F.readTyre("dan", a, "Front right", 720);
  assert.deepEqual(F.wheels(a).map((w) => [w.wheel, w.low]), [["Front left", true], ["Front right", false]], "90 % of 800 is 720: exactly that is not low"); F.readTyre("dan", a, "Front left", 800); assert.equal(F.wheels(a).find((w) => w.wheel === "Front left")!.low, false);
});
test("which vehicle could be electric, from its own days and never on too few", () => {
  const { F, a, b, c, trip } = make(); c.t = T + 20 * D; for (let i = 0; i < 10; i++) { trip(a, T + i * D + 8 * H, 100_000); trip(a, T + i * D + 14 * H, i === 3 ? 90_000 : 60_000); } trip(a, T + 5 * D + 20 * H, 400_000, "private"); trip(b, T + 8 * H, 10_000);
  // 220 km of range, a fifth spare, leaves 176 km: nine days of 160 km fit, the one of 190 km does not.
  assert.deepEqual(F.electric("owe", 220_000), [{ unit: a, days: 10, fit: 9, longest_m: 190_000, state: "some" }, { unit: b, days: 1, fit: 1, longest_m: 10_000, state: "few_days" }]); assert.equal(F.electric("owe", 240_000)![0]!.state, "all"); assert.equal(F.electric("dan", 220_000), null);
});
test("charging in the cheap hours first, and it says what it cannot reach", () => {
  const { F, c } = make(); c.t = T + 20 * H; const d = { battery_wh: 60_000, level: 20, want: 80, power_w: 11_000, by_t: T + D + 6 * H, cheap: [23 * 60, 5 * 60] as const, price: 30_000, price_cheap: 18_000 };
  // 60 kWh × 60 % × 1.10 = 39.6 kWh; at 11 kW exactly 3 h 36 min, all of it from 23:00. 39.6 × 18 = 712.8 → 713; at the plain price 1,188.
  const r = F.charge(d); assert.ok(r.ok); assert.deepEqual([r.need_wh, r.blocks, r.full, r.ready, r.cost, r.plain], [39_600, [{ from: T + 23 * H, to: T + 26 * H + 2160, cheap: true }], true, 80, 713, 1188]);
  // Ready by 23:30: half an hour cheap, and three hours from now at the plain price: 3.5 h of the 3.6 h.
  const s = F.charge({ ...d, by_t: T + 23 * H + 1800 }); assert.ok(s.ok); assert.deepEqual([s.full, s.blocks.length, s.ready], [false, 2, 78]); assert.equal(s.cost, 99 + 990);
  assert.equal((F.charge({ ...d, level: 80 }) as { why: string }).why, "level"); assert.equal((F.charge({ ...d, by_t: T }) as { why: string }).why, "time");
});
test("kilometres by country add up to the vehicle's own distance, with fuel bought and used", () => {
  const { F, m, a, c, trip } = make(); c.t = T + 60; assert.ok(F.cross("dan", a, "cm", 0, T + 30).ok); assert.equal(F.cross("dan", a, "CM", 0).why, "already_there"); trip(a, T + D, 300_000); c.t = T + D + 2 * H; m.addFill({ unit: a, amount: 60_000, cost: 1, currency: "XAF", full: true, by: "dan" }); assert.equal(F.cross("dan", a, "GA", 300_001).why, "reading"); assert.ok(F.cross("dan", a, "GA", 200_000, T + D + 1800).ok);
  trip(a, T + 2 * D, 100_000); c.t = T + 2 * D + 2 * H; m.addFill({ unit: a, amount: 20_000, cost: 1, currency: "XAF", full: true, by: "dan" });
  // 200 km in the first country and 200 in the second; 80 litres used in all, so 40 each; all of it was bought in the second.
  assert.deepEqual(F.countries("acc", a, T, c.t + 1), { rows: [{ country: "CM", metres: 200_000, bought: 0, used: 40_000 }, { country: "GA", metres: 200_000, bought: 80_000, used: 40_000 }], metres: 400_000, unknown: 0 }); assert.equal(F.countries("dan", a, T, c.t), null);
  const l = F.countries("acc", a, T + 2 * D, c.t + 1)!; assert.deepEqual([l.metres, l.rows.map((r) => [r.country, r.metres])], [100_000, [["GA", 100_000]]]);
});
