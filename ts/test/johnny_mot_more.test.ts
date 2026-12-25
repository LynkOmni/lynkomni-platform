/** Johnny's MOT-03 to MOT-20 (section 7B, beat the leader for LynkMotion Land): eighteen more real-life days for the invented sample
 *  company Contoso Deliveries, from one motorbike with a phone to a dispatched fleet, on LynkMotion alone. Every expected figure is
 *  worked by hand beside it (TST-001). Along the equator one step of 8 983 micro-degrees is 999.982 m and takes a minute; 0.01 degree
 *  is 1 113.195 m, by road (three tenths more) 1 447 m, and at 8.3 m a second that takes 175 s. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMotion } from "../src/motionlive.js";
import { LiveDispatch, dsRoute, dsWay } from "../src/dispatchlive.js";
import type { DsDriver } from "../src/dispatchlive.js";
import { locJoin } from "../src/location.js";
import type { LocFix, LocKept, LocPlace } from "../src/location.js";

const MON = Date.UTC(2026, 10, 2, 8) / 1000, DAY = 86_400;      // Monday 2 November 2026, 08:00 UTC
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "dee", role: "driver" }, { id: "sam", role: "driver" }, { id: "ada", role: "driver" }, { id: "fin", role: "accountant" }, { id: "lee", role: "staff" }];
let seq = 0;
/** A drive of so many steps, then standing still for ten minutes. */
function drive(start: number, steps: number): LocFix[] {
  const out: LocFix[] = [];
  for (let i = 0; i <= steps; i++) out.push({ device: "p", seq: ++seq, t: start + i * 60, lat: 0, lon: i * 8983 + 1, acc_m: 5, speed_mms: 16_666 });
  for (let i = 1; i <= 10; i++) out.push({ device: "p", seq: ++seq, t: start + (steps + i) * 60, lat: 0, lon: steps * 8983 + 1, acc_m: 5, speed_mms: 0 });
  return out;
}
const kept = (f: LocFix[]): LocKept[] => locJoin(f, "vehicle", MON + 40 * DAY, 60 * DAY).kept;
function world(unit: Partial<Parameters<LiveMotion["addUnit"]>[0]> = {}): { m: LiveMotion; at: (t: number) => void; van: string } {
  let t = MON;
  const m = new LiveMotion(PEOPLE, () => t), van = m.addUnit({ name: "Van 7", kind: "vehicle", tank: 60_000, reading_m: 48_200_000, by: "johnny", ...unit }).id!;
  return { m, at: (x) => { t = x; }, van };
}
const east = (hundredths: number): LocPlace => [0, hundredths * 10_000];
function desk(): { d: LiveDispatch; at: (t: number) => void } { let t = MON; return { d: new LiveDispatch(PEOPLE, () => t), at: (x) => { t = x; } }; }
const crew = (over: Partial<Record<string, Partial<DsDriver>>> = {}): DsDriver[] => ["dee", "sam", "ada"].map((id, i) => ({ id, on_duty: true, place: east(i + 1), room: 100, skills: [], ...over[id] }));
const stop = (id: string, h: number, more: object = {}) => ({ id, place: east(h), from: null, to: null, stay_s: 0, load: 1, ...more });
const ask = (stops: ReturnType<typeof stop>[], more: object = {}) => ({ start: east(0), leave: MON, speed: "vehicle" as const, room: 100, hours_s: DAY, stops, ...more });

test("MOT-03: a motorbike taxi with only a phone keeps its private ride apart", () => {
  const { m, at, van } = world({ name: "Bike 3", tank: 12_000, reading_m: 0 });
  m.give(van, "dee", "johnny"); at(MON + DAY);
  m.readTrips(van, kept(drive(MON + 60, 15)));
  // 15 steps = 14 999.73 m = 15 000 m in 900 s.
  assert.deepEqual(m.trips.map((t) => [t.distance_m, t.duration_s, t.purpose]), [[15_000, 900, null]]);
  assert.equal(m.setPurpose(m.trips[0]!.id, "holiday" as never, "dee").why, "purpose");
  m.setPurpose(m.trips[0]!.id, "private", "dee");
  assert.deepEqual(m.mileage({ driver: "dee", from: MON, to: MON + 7 * DAY }), { business: 0, private: 15_000, unsaid: 0, trips: 1 });
  assert.equal(m.claim("dee", MON, MON + 7 * DAY, "dee", "EXP-1").why, "nothing_to_claim", "a private ride is never claimed");
  assert.equal(m.odometer(van), 15_000);
});

test("MOT-04: an electric van counts watt-hours the way others count fuel", () => {
  const { m, at, van } = world({ name: "E-Van", energy: "electric", tank: 75_000 });
  const charge = (amount: number) => m.addFill({ unit: van, amount, cost: 900, currency: "USD", full: true, by: "dee" });
  assert.equal(charge(60_000).per_100km, null);
  at(MON + DAY); m.readTrips(van, kept(drive(MON + 60, 10)));
  // 10 steps = 10 000 m on 2 000 Wh = 20 000 Wh in 100 km.
  assert.deepEqual([charge(2_000).per_100km, m.fills.at(-1)!.check], [20_000, []]);
  assert.deepEqual(charge(80_000).check, ["over_tank"], "more than the 75 kWh battery holds");
  assert.equal(charge(0).why, "not_whole");
});

test("MOT-05: a service by engine time is soon in its last tenth and then due", () => {
  const { m, at, van } = world(), plan = m.addPlan({ unit: van, name: "Belt", engine_seconds: 3_600, by: "johnny" }).id!;
  assert.equal(m.addPlan({ unit: van, name: "Nothing", by: "johnny" }).why, "interval_missing");
  at(MON + 2 * DAY); m.readTrips(van, kept([...drive(MON, 20), ...drive(MON + DAY, 35)]));
  // 20 + 35 minutes = 3 300 s of 3 600 s: 300 s left, inside the last tenth (360 s).
  assert.deepEqual(m.due(van).map((d) => [d.state, d.left_s, d.left_m, d.left_days]), [["soon", 300, null, null]]);
  at(MON + 3 * DAY); m.readTrips(van, kept(drive(MON + 2 * DAY, 10)));
  assert.deepEqual(m.due(van).map((d) => [d.state, d.left_s]), [["due", -300]]);
  assert.equal(m.serviced(plan, "dee").why, "not_allowed");
  assert.ok(m.serviced(plan, "johnny").ok);
  assert.deepEqual(m.due(van).map((d) => [d.state, d.left_s]), [["ok", 3_600]]);
});

test("MOT-06: a service by days is soon in its last fourteen", () => {
  const { m, at, van } = world();
  m.addPlan({ unit: van, name: "Inspection", days: 30, by: "johnny" });
  at(MON + 15 * DAY); assert.deepEqual(m.due(van).map((d) => [d.state, d.left_days]), [["ok", 15]]);
  at(MON + 16 * DAY); assert.deepEqual(m.due(van).map((d) => [d.state, d.left_days]), [["soon", 14]]);
  at(MON + 30 * DAY); assert.deepEqual(m.due(van).map((d) => [d.state, d.left_days]), [["due", 0]]);
  assert.equal(m.statusFor(van)!.service, "due");
});

test("MOT-07: two drivers share a van, and each trip belongs to who had it", () => {
  const { m, at, van } = world();
  m.give(van, "dee", "johnny");
  at(MON + 3_600); assert.ok(m.takeBack(van, "johnny").ok); assert.ok(m.give(van, "sam", "johnny").ok);
  at(MON + DAY); m.readTrips(van, kept([...drive(MON + 60, 10), ...drive(MON + 7_200, 20)]));
  // 10 steps = 9 999.82 m = 10 000 m with Dee; 20 steps = 19 999.64 m = 20 000 m with Sam.
  assert.deepEqual(m.trips.map((t) => [t.driver, t.distance_m]), [["dee", 10_000], ["sam", 20_000]]);
  assert.equal(m.setPurpose(m.trips[1]!.id, "business", "dee").why, "not_allowed", "not her trip");
  m.setPurpose(m.trips[1]!.id, "business", "sam");
  assert.deepEqual(m.mileage({ driver: "sam", from: MON, to: MON + DAY }), { business: 20_000, private: 0, unsaid: 0, trips: 1 });
  assert.deepEqual(m.claim("sam", MON, MON + DAY, "sam", "EXP-7").metres, 20_000);
  assert.equal(m.claim("sam", MON, MON + DAY, "sam", " ").why, "ref_missing");
});

test("MOT-08: a reading taken in the middle of a trip counts only the part driven after it", () => {
  const { m, at, van } = world();
  at(MON + 60 + 1_800);
  assert.deepEqual(m.setReading(van, 48_300_000, "dee"), { ok: true, differs_m: 100_000 });
  assert.equal(m.setReading(van, 48_300_000.5, "dee").why, "not_whole");
  at(MON + DAY); m.readTrips(van, kept(drive(MON + 60, 60)));
  // 60 steps = 59 998.92 m = 59 999 m in 3 600 s; the half after the reading is 29 999.5 m, counted as 30 000 m.
  assert.equal(m.odometer(van), 48_330_000);
});

test("MOT-09: the insurance is reminded about four times, once each, and a renewed paper clears the van", () => {
  const { m, at, van } = world();
  m.addDoc({ of: van, kind: "insurance", ends: "2026-12-12", by: "johnny" });                // 40 days after 2 November
  assert.equal(m.addDoc({ of: van, kind: "insurance", ends: "2026-12-12", by: "dee" }).why, "not_allowed");
  assert.deepEqual(m.remind(), []);
  const told: number[] = [];
  for (const day of [10, 11, 26, 33, 39, 40]) { at(MON + day * DAY); told.push(...m.remind().map((r) => r.left_days)); }
  assert.deepEqual(told, [30, 14, 7, 1]);
  at(MON + 41 * DAY);
  assert.deepEqual(m.blocks(van, "dee"), { unsafe: [], expired: ["insurance"] });
  assert.equal(m.give(van, "dee", "johnny").why, "expired_needs_reason");
  m.addDoc({ of: van, kind: "insurance", ends: "2027-12-12", by: "johnny" });
  assert.ok(m.give(van, "dee", "johnny").ok);
});

test("MOT-10: a small fault is kept on the list and stops nobody", () => {
  const { m, van } = world(), c = m.check(van, "dee", [{ item: "mirrors", fault: "minor", note: "Small crack" }]).id!;
  assert.ok(m.give(van, "dee", "johnny").ok);
  assert.equal(m.statusFor(van)!.unsafe, false);
  assert.equal(m.check(van, "lee", []).why, "not_allowed");
  assert.equal(m.fixed(c, "tyres", "sam").why, "no_fault");
  assert.ok(m.check(van, "sam", []).ok, "a check with nothing to report is a check");
  assert.equal(m.checks.length, 2);
});

test("MOT-11: a part fill waits for the next full one before use is worked out", () => {
  const { m, at, van } = world();
  const fill = (amount: number, full: boolean, more: object = {}) => m.addFill({ unit: van, amount, cost: 100, currency: "USD", full, by: "dee", ...more });
  fill(40_000, true);
  at(MON + DAY); m.readTrips(van, kept(drive(MON + 60, 10)));
  assert.deepEqual([fill(300, false).per_100km, m.fills.at(-1)!.check], [null, []]);
  at(MON + 2 * DAY); m.readTrips(van, kept(drive(MON + DAY + 60, 10)));
  // 300 ml and 1 300 ml on 20 000 m = 8 000 ml in 100 km.
  assert.equal(fill(1_300, true).per_100km, 8_000);
  // 0.017 degree = 1 892 m from the van is near enough; 0.019 degree = 2 115 m is not.
  assert.deepEqual(fill(100, false, { place: [0, 17_000], unit_place: [0, 0] }).check, []);
  assert.deepEqual(fill(100, false, { place: [0, 19_000], unit_place: [0, 0] }).check, ["far_from_unit"]);
  assert.equal(fill(100, false, { currency: "usd" }).why, "currency");
});

test("MOT-12: costs stay in their own money, and a van that stood still has no cost per kilometre", () => {
  const { m, van } = world();
  const cost = (kind: "repair" | "parking", amount: number, currency: string, ref: string, by = "johnny") => m.addCost({ unit: van, day: "2026-11-03", kind, amount, currency, ref, by });
  assert.ok(cost("repair", 20_000, "USD", "R-1").ok); assert.ok(cost("parking", 500, "EUR", "P-1").ok); assert.ok(cost("parking", 700, "EUR", "P-2").ok);
  assert.equal(cost("repair", 20_000, "USD", "R-1").why, "already_there");
  assert.equal(cost("repair", 0, "USD", "R-2").why, "not_whole");
  assert.equal(cost("repair", 5, "USD", "R-3", "dee").why, "not_allowed");
  assert.equal(m.costOf(van, "2026-11-02", "2026-11-08", "sam"), null, "a driver never reads the costs");
  assert.deepEqual(m.costOf(van, "2026-11-02", "2026-11-08", "fin"), [
    { currency: "EUR", total: 1_200, kinds: { parking: 1_200 }, per_km: null },
    { currency: "USD", total: 20_000, kinds: { repair: 20_000 }, per_km: null },
  ]);
  assert.deepEqual(m.costOf(van, "2026-11-04", "2026-11-08", "fin"), []);
});

test("MOT-13: a van that never moved shows as seven still days", () => {
  const { m, at, van } = world(), week = MON - 8 * 3_600;                                       // Monday 00:00
  assert.deepEqual(m.use(van, week, week + 7 * DAY), { driven_s: 0, used_bp: 0, still_days: 7 });
  at(MON + 3 * DAY); m.readTrips(van, kept(drive(MON + 2 * DAY, 84)));
  // 84 minutes = 5 040 s of 604 800 s = 83.3 basis points, shown as 83; it moved on one day.
  assert.deepEqual(m.use(van, week, week + 7 * DAY), { driven_s: 5_040, used_bp: 83, still_days: 6 });
});

test("MOT-14: a driver who already carries a load is not offered more than fits", () => {
  const { d } = desk(), a = d.add({ ref: "SO-1", place: east(0), load: 60, by: "johnny" }).id!;
  d.offer(a, "dee", "johnny"); d.answer(a, "dee", true);
  const b = d.add({ ref: "SO-2", place: east(0), load: 50, by: "johnny" }).id!;
  // Sam is 0.02 degree away: 2 226.4 m, by road 2 894 m. Ada is 0.03 degree away: 3 339.6 m, by road 4 341 m.
  assert.deepEqual(d.suggest(b, crew()), { can: [{ driver: "sam", metres: 2_894, open: 0 }, { driver: "ada", metres: 4_341, open: 0 }], cannot: [{ driver: "dee", why: "room" }] });
  assert.deepEqual(d.suggest(b, crew({ sam: { on_duty: false }, ada: { place: null } })).cannot.map((c) => c.why), ["room", "off_duty", "no_position"]);
  assert.equal(d.offer(b, "lee", "johnny").why, "no_driver");
});

test("MOT-15: a job taken back by the office is not marked by the driver who had it", () => {
  const { d } = desk(), j = d.add({ ref: "SO-1", place: east(0), by: "johnny" }).id!;
  d.offer(j, "dee", "johnny"); d.answer(j, "dee", true);
  assert.equal(d.mark({ job: j, driver: "dee", state: "accepted" }).why, "not_allowed", "accepting is an answer, not a mark");
  assert.equal(d.change(j, "waiting", "dee", "Van broke down").why, "not_allowed");
  assert.ok(d.change(j, "waiting", "johnny", "Van broke down").ok);
  assert.equal(d.mark({ job: j, driver: "dee", state: "on_the_way" }).why, "clash");
  assert.ok(d.settle(j, "office", "johnny", "Sam takes it").ok);
  assert.deepEqual([d.job(j)!.state, d.job(j)!.driver, d.job(j)!.clash], ["waiting", null, null]);
  assert.equal(d.settle(j, "office", "johnny", "Again").why, "no_clash");
  assert.deepEqual(d.suggest(j, crew()).can.map((c) => c.driver), ["dee", "sam", "ada"], "after it was taken back, anybody may be asked again");
});

test("MOT-16: nobody at the door, tried again and delivered with a photo", () => {
  const { d, at } = desk(), j = d.add({ ref: "SO-1", place: east(0), proof: "photo", by: "johnny" }).id!;
  const go = () => { d.offer(j, "dee", "johnny"); d.answer(j, "dee", true); d.mark({ job: j, driver: "dee", state: "on_the_way" }); };
  go();
  assert.ok(d.mark({ job: j, driver: "dee", state: "failed", reason: "nobody_there" }).ok);
  assert.deepEqual(d.statusFor("SO-1"), { ref: "SO-1", state: "failed", since: MON });
  at(MON + DAY); d.change(j, "waiting", "johnny", "Customer is home tomorrow"); go();
  d.mark({ job: j, driver: "dee", state: "arrived" });
  assert.equal(d.mark({ job: j, driver: "dee", state: "done", proof: { kind: "photo", ok: false } }).why, "proof_missing", "a photo that did not save is no proof");
  assert.ok(d.mark({ job: j, driver: "dee", state: "done", proof: { kind: "photo", ok: true } }).ok);
  assert.deepEqual(d.job(j)!.log.map((l) => l.state), ["waiting", "offered", "accepted", "on_the_way", "failed", "waiting", "offered", "accepted", "on_the_way", "arrived", "done"]);
});

test("MOT-17: a round that ends back at the depot counts the way home", () => {
  assert.equal(dsWay(east(2), east(0)), 2_894);
  // Out 1 447 m and 1 447 m, home 2 894 m: 5 788 m. 175 s, 175 s and 2 894 m at 8.3 m a second = 348.7, so 349 s: 699 s.
  // The far stop first is the same round the other way, just as long, so the order that was given is kept.
  const p = dsRoute(ask([stop("b", 2), stop("a", 1)], { back: east(0) }));
  assert.deepEqual([p.stops.map((s) => s.job), p.metres, p.ends - MON], [["b", "a"], 5_788, 699]);
  assert.deepEqual(dsRoute(ask([stop("a", 1), stop("b", 2)], { back: east(0) })).stops.map((s) => s.job), ["a", "b"]);
  assert.deepEqual(dsRoute(ask([], { back: east(0) })), { stops: [], metres: 0, late_s: 0, ends: MON, left_out: [], tolls: [], estimate: true });
});

test("MOT-18: the same round on foot takes a walker's time", () => {
  // 1 447 m at 1.3 m a second = 1 113.1, so 1 114 s for each of the two legs.
  const p = dsRoute(ask([stop("a", 1), stop("b", 2)], { speed: "person" }));
  assert.deepEqual([p.stops.map((s) => s.arrive - MON), p.metres], [[1_114, 2_228], 2_894]);
});

test("MOT-19: waiting for a shop to open is better than driving past it twice", () => {
  // a opens at 1 000 s and takes 60 s; b must be reached by 1 500 s. a first: 175 s, wait, leave at 1 060 s, b at 1 235 s, 2 894 m.
  // b first would also be on time, but 2 894 + 1 447 = 4 341 m.
  const p = dsRoute(ask([stop("b", 2, { to: MON + 1_500 }), stop("a", 1, { from: MON + 1_000, stay_s: 60 })]));
  assert.deepEqual([p.stops.map((s) => s.job), p.late_s, p.metres, p.ends - MON], [["a", "b"], 0, 2_894, 1_235]);
  // If b must be reached by 1 200 s, a first would be 35 s late, so b goes first: 349 s, then a at 524 s, waiting until it opens.
  const q = dsRoute(ask([stop("b", 2, { to: MON + 1_200 }), stop("a", 1, { from: MON + 1_000, stay_s: 60 })]));
  assert.deepEqual([q.stops.map((s) => s.job), q.late_s, q.metres, q.ends - MON], [["b", "a"], 0, 4_341, 1_060]);
});

test("MOT-20: what other services read back holds no driver, place or cost", () => {
  const { m, at, van } = world(), { d } = desk();
  m.give(van, "dee", "johnny"); at(MON + DAY); m.readTrips(van, kept(drive(MON + 60, 10)));
  const u = m.statusFor(van)!;
  assert.deepEqual(u, { unit: van, given: true, last_trip_end: MON + 60 + 600, service: "ok", unsafe: false });
  assert.ok(Object.isFrozen(u));
  assert.equal(m.statusFor("nothing"), null);
  const j = d.add({ ref: "INV-9", place: east(3), by: "johnny" }).id!;
  d.offer(j, "dee", "johnny");
  const s = d.statusFor("INV-9")!;
  assert.deepEqual(Object.keys(s).sort(), ["ref", "since", "state"]);
  assert.ok(Object.isFrozen(s));
  assert.equal(d.statusFor("INV-10"), null);
});
