/** Johnny's LynkMotion task MOT-01 (section 7B): "A week with a delivery fleet". Johnny runs the vans of the invented sample company
 *  Contoso Deliveries on LynkMotion alone: positions become trips, mileage, a service that falls due, an unsafe fault, an expired
 *  licence, fuel use, a mileage claim that never changes, and the cost of a kilometre.
 *
 *  TST-001: every expected figure is worked out by hand beside it. The vans drive east along the equator, where one degree is
 *  6 378 137 m x pi / 180 = 111 319.49 m, so one step of 8 983 micro-degrees is 999.982 m. A step takes 60 seconds. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMotion } from "../src/motionlive.js";
import { locJoin } from "../src/location.js";
import type { LocFix, LocKept } from "../src/location.js";

const MON = Date.UTC(2026, 10, 2, 8) / 1000;                    // Monday 2 November 2026, 08:00 UTC
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "dee", role: "driver" }, { id: "sam", role: "driver" }, { id: "fin", role: "accountant" }];
let seq = 0;

/** A drive of so many steps, then standing still for ten minutes. */
function drive(start: number, steps: number, from = 0): LocFix[] {
  const out: LocFix[] = [];
  for (let i = 0; i <= steps; i++) out.push({ device: "p", seq: ++seq, t: start + i * 60, lat: 0, lon: from + i * 8983 + 1, acc_m: 5, speed_mms: 16_666 });
  for (let i = 1; i <= 10; i++) out.push({ device: "p", seq: ++seq, t: start + (steps + i) * 60, lat: 0, lon: from + steps * 8983 + 1, acc_m: 5, speed_mms: 0 });
  return out;
}
const kept = (f: LocFix[]): LocKept[] => { const j = locJoin(f, "vehicle", MON + 40 * 86_400, 60 * 86_400); assert.equal(j.refused.length, 0); return j.kept; };

function world(): { m: LiveMotion; at: (t: number) => void; van: string } {
  let t = MON;
  const m = new LiveMotion(PEOPLE, () => t);
  const r = m.addUnit({ name: "Van 7", kind: "vehicle", tank: 60_000, reading_m: 48_200_000, by: "johnny" });
  assert.ok(r.ok);
  return { m, at: (x) => { t = x; }, van: r.id! };
}

test("MOT-01: positions become trips, the clock, a service and mileage", () => {
  const { m, at, van } = world();
  assert.equal(m.addUnit({ name: "van 7", kind: "vehicle", by: "johnny" }).why, "name_taken");
  assert.equal(m.addUnit({ name: "Van 8", kind: "vehicle", by: "dee" }).why, "not_allowed");
  const plan = m.addPlan({ unit: van, name: "Oil", metres: 200_000, days: 180, by: "johnny" }).id!;
  assert.ok(m.give(van, "dee", "johnny").ok);
  assert.equal(m.give(van, "sam", "johnny").why, "already_given");

  const day1 = drive(MON + 60, 120), day2 = drive(MON + 86_400, 80);
  at(MON + 2 * 86_400);
  assert.deepEqual(m.readTrips(van, kept([...day1, ...day2])), { ok: true, added: 2, changed: 0 });
  // 120 steps x 999.982 m = 119 997.84 m = 119 998 m; 80 steps = 79 998.56 m = 79 999 m. Each step is a minute.
  assert.deepEqual(m.trips.map((t) => [t.distance_m, t.duration_s, t.driver]), [[119_998, 7_200, "dee"], [79_999, 4_800, "dee"]]);
  // 48 200 000 + 119 998 + 79 999 = 48 399 997 m on the clock; 200 000 - 199 997 = 3 m left before the oil.
  assert.equal(m.odometer(van), 48_399_997);
  assert.deepEqual(m.due(van), [{ plan, unit: van, name: "Oil", state: "soon", left_m: 3, left_s: null, left_days: 178 }]);

  // The same positions sent again change nothing, and the tail of a trip never cuts it short.
  assert.deepEqual(m.readTrips(van, kept([...day1, ...day2])), { ok: true, added: 0, changed: 0 });
  assert.deepEqual(m.readTrips(van, kept(day1.slice(60))), { ok: true, added: 0, changed: 0 });

  const [a, b] = m.trips.map((t) => t.id) as [string, string];
  assert.equal(m.setPurpose(a, "business", "sam").why, "not_allowed");
  assert.ok(m.setPurpose(a, "business", "dee").ok);
  assert.deepEqual(m.mileage({ unit: van, from: MON, to: MON + 7 * 86_400 }), { business: 119_998, private: 0, unsaid: 79_999, trips: 2 });
  assert.ok(m.setPurpose(b, "private", "dee").ok);

  // Dee claims the business trip once. Later positions for it never change the claim; the difference is shown.
  assert.deepEqual(m.claim("dee", MON, MON + 7 * 86_400, "dee", "EXP-31"), { ok: true, metres: 119_998, trips: [a] });
  assert.equal(m.claim("dee", MON, MON + 7 * 86_400, "dee", "EXP-32").why, "nothing_to_claim");
  assert.equal(m.claim("dee", MON, MON + 7 * 86_400, "johnny", "EXP-33").why, "not_allowed");
  assert.equal(m.setPurpose(a, "private", "dee").why, "claimed");
  // The phone's last positions of the day arrive: the trip was 125 steps = 124 997.75 m = 124 998 m, 5 000 m more than claimed.
  assert.equal(m.readTrips(van, kept(drive(MON + 60, 125))).changed, 1);
  assert.deepEqual([m.trips[0]!.distance_m, m.trips[0]!.differs_m], [119_998, 5_000]);

  // 200 minutes = 12 000 s of a 7-day week of 604 800 s = 1.98 % = 198 basis points; it moved on 2 of 7 days.
  assert.deepEqual(m.use(van, MON - 8 * 3600, MON - 8 * 3600 + 604_800), { driven_s: 12_000, used_bp: 198, still_days: 5 });

  // Read from the dashboard: 48 401 000 m, 1 003 m more than the trips say. It never goes back.
  assert.deepEqual(m.setReading(van, 48_401_000, "dee"), { ok: true, differs_m: 1_003 });
  assert.equal(m.setReading(van, 48_400_000, "dee").why, "goes_back");
  assert.equal(m.due(van)[0]!.state, "due");
  assert.ok(m.serviced(plan, "johnny", { amount: 12_900, currency: "USD", ref: "G-1" }).ok);
  assert.deepEqual([m.due(van)[0]!.state, m.due(van)[0]!.left_m], ["ok", 200_000]);
});

test("MOT-01: a late trip keeps its purpose until it is claimed", () => {
  const { m, at, van } = world();
  at(MON + 86_400);
  const all = drive(MON, 30);
  m.readTrips(van, kept([...all.slice(0, 21), ...drive(MON + 20 * 60, 0, 20 * 8983).slice(1)]));       // the last ten minutes had no network
  assert.equal(m.trips[0]!.distance_m, 20_000);                                                          // 20 x 999.982 = 19 999.64
  m.setPurpose(m.trips[0]!.id, "business", "johnny");
  assert.deepEqual(m.readTrips(van, kept(all)), { ok: true, added: 0, changed: 1 });
  assert.deepEqual([m.trips.length, m.trips[0]!.distance_m, m.trips[0]!.purpose], [1, 29_999, "business"]);   // 30 x 999.982 = 29 999.46
});

test("MOT-01: an unsafe van stays in until two people have dealt with it; an expired paper needs a reason", () => {
  const { m, at, van } = world();
  const c = m.check(van, "dee", [{ item: "brakes", fault: "unsafe", note: "Pedal goes to the floor" }, { item: "mirrors", fault: "minor", note: "Small crack" }]).id!;
  assert.equal(m.check(van, "dee", [{ item: "lights", fault: "minor", note: " " }]).why, "note_missing");
  assert.deepEqual(m.give(van, "dee", "johnny"), { ok: false, why: "unsafe", blocks: { unsafe: ["brakes"], expired: [] } });
  assert.equal(m.statusFor(van)!.unsafe, true);
  assert.equal(m.clear(c, "brakes", "johnny").why, "not_fixed");
  assert.equal(m.fixed(c, "brakes", "dee").why, "same_person");
  assert.ok(m.fixed(c, "brakes", "sam").ok);
  assert.equal(m.clear(c, "brakes", "sam").why, "not_allowed");
  assert.ok(m.clear(c, "brakes", "johnny").ok);

  const lic = m.addDoc({ of: "dee", kind: "driver_licence", ends: "2026-11-20", by: "johnny" }).id!;
  assert.equal(m.addDoc({ of: "dee", kind: "permit", ends: "2026-02-30", by: "johnny" }).why, "day");
  // 2 November to 20 November is 18 days: the 30-day reminder. On the 15th, after days offline, only one: 5 days left.
  assert.deepEqual(m.remind(), [{ doc: lic, of: "dee", kind: "driver_licence", left_days: 18 }]);
  assert.deepEqual(m.remind(), []);
  at(MON + 13 * 86_400);
  assert.deepEqual(m.remind().map((r) => r.left_days), [5]);
  at(MON + 19 * 86_400);                                                                                  // 21 November
  assert.equal(m.give(van, "dee", "johnny").why, "expired_needs_reason");
  assert.ok(m.give(van, "dee", "johnny", "New licence issued, card in the post").ok);
  assert.equal(m.takeBack(van, "sam").why, "not_allowed");
  assert.ok(m.takeBack(van, "dee").ok);
  m.addDoc({ of: "dee", kind: "driver_licence", ends: "2031-11-20", by: "johnny" });
  assert.deepEqual(m.blocks(van, "dee"), { unsafe: [], expired: [] });
});

test("MOT-01: fuel use, Please check and the cost of a kilometre", () => {
  const { m, at, van } = world();
  const fill = (amount: number, cost: number, more: object = {}) => m.addFill({ unit: van, amount, cost, currency: "USD", full: true, by: "dee", ...more });
  assert.deepEqual([fill(40_000, 6_000).per_100km, m.fills.length], [null, 1]);                           // the first full fill has nothing to compare with
  for (let d = 1; d <= 3; d++) {
    at(MON + d * 86_400);
    m.readTrips(van, kept(drive(MON + d * 86_400 - 7_200, 10)));
    // 10 steps = 9 999.82 m = 10 000 m on 800 ml = 8 000 ml in 100 km.
    assert.deepEqual([fill(800, 120).per_100km, m.fills.at(-1)!.check], [8_000, []]);
  }
  at(MON + 4 * 86_400);
  m.readTrips(van, kept(drive(MON + 4 * 86_400 - 7_200, 10)));
  // 500 ml part fill and 600 ml to the top = 1 100 ml on 10 000 m = 11 000, above 130 % of 8 000 = 10 400.
  fill(500, 75, { full: false });
  assert.deepEqual(fill(600, 90).check, ["high_use"]);
  assert.deepEqual(fill(61_000, 9_000).check, ["over_tank"]);
  // 0.03 degrees along the equator = 3 339.6 m from the van, above 2 000 m.
  assert.deepEqual(fill(100, 15, { place: [0, 30_000], unit_place: [0, 0] }).check, ["far_from_unit"]);

  assert.ok(m.addCost({ unit: van, day: "2026-11-05", kind: "toll", amount: 1_500, currency: "KES", ref: "T-9", by: "johnny" }).ok);
  assert.equal(m.addCost({ unit: van, day: "2026-11-05", kind: "toll", amount: 1_500, currency: "KES", ref: "T-9", by: "johnny" }).why, "already_there");
  assert.equal(m.costOf(van, "2026-11-02", "2026-11-08", "dee"), null);
  // Dollars: 6 000 + 3 x 120 + 75 + 90 + 9 000 + 15 = 15 540 over 40 000 m = 388.5, so 389 cents a kilometre. Shillings: 1 500 / 40 = 37.5, so 38.
  assert.deepEqual(m.costOf(van, "2026-11-02", "2026-11-08", "fin"), [
    { currency: "KES", total: 1_500, kinds: { toll: 1_500 }, per_km: 38 },
    { currency: "USD", total: 15_540, kinds: { fuel: 15_540 }, per_km: 389 },
  ]);
});
