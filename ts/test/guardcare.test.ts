/** LynkGuard's lending, second tracker, anything owned, health and evidence: every figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveGuard } from "../src/guardlive.js";
import { LiveGuardCare } from "../src/guardcare.js";
import type { GcBreach } from "../src/guardcare.js";
import { locJoin } from "../src/location.js";
import type { LocFix, LocKept } from "../src/location.js";

const T = Date.UTC(2026, 10, 3, 12) / 1000, H = 3600, D = 86_400;     // 3 November 2026, 12:00 UTC
const ZONE = { shape: "circle", lat: 0, lon: 0, radius_m: 1000 } as const;
let seq = 0;
const fx = (t: number, lon: number, v = 8000): LocFix => ({ device: "b", seq: ++seq, t: T + t, lat: 0, lon: lon + 1, acc_m: 10, speed_mms: v });
const kept = (f: LocFix[]): LocKept[] => locJoin(f, "vehicle", T + 40 * D, 90 * D).kept;
function make() {
  const c = { t: T, unsafe: false }, told: string[] = [];
  const g = new LiveGuard([{ id: "omar", role: "owner" }, { id: "mia", role: "manager" }, { id: "dee", role: "driver" }], () => c.t);
  const k = new LiveGuardCare(g, (to, b: GcBreach) => told.push(`${to}:${b.what}`), () => ({ service: "soon", unsafe: c.unsafe }));
  assert.ok(k.protectThing({ unit: "car", type: "car", by: "omar" }).ok);
  return { c, g, k, told };
}
const LOAN = { unit: "car", kind: "rental", driver: "rita", adult: true, from: T, until: T + D, by: "mia" } as const;

test("anything owned has its own usual distance; an animal needs a zone; a person is never a thing", () => {
  const { g, k } = make();
  assert.ok(k.protectThing({ unit: "drill", type: "tool", by: "omar" }).ok);
  assert.deepEqual([g.item("drill")!.kind, g.item("drill")!.moved_m, g.item("car")!.moved_m], ["thing", 50, 100]);
  assert.equal(k.protectThing({ unit: "cow", type: "animal", by: "omar" }).why, "needs_zone");
  assert.equal(k.protectThing({ unit: "x", type: "person" as never, by: "omar" }).why, "not_a_thing");
  assert.equal(k.protectThing({ unit: "x", type: "tool", by: "dee" }).why, "not_allowed");
});

test("a loan starts only after an adult has been told of the trackers and agreed, and one person has it at a time", () => {
  const { c, g, k } = make();
  assert.equal(k.lend({ ...LOAN, adult: false }).why, "adult_only");
  assert.equal(k.lend({ ...LOAN, by: "dee" }).why, "not_allowed");
  assert.equal(k.lend({ ...LOAN, until: T + 367 * D }).why, "time");
  const id = k.lend(LOAN).id!;
  assert.equal(k.lend({ ...LOAN, driver: "sam", from: T + 23 * H, until: T + 30 * H }).why, "lent_then");
  assert.ok(k.lend({ ...LOAN, driver: "sam", from: T + D, until: T + 2 * D }).ok);            // the moment one ends the next may begin
  assert.equal(k.take(id, "rita", 1000).why, "not_agreed");
  k.pair({ unit: "car", main: "m1", backup: "b1", every_s: 6 * H, hint: "behind the seat", by: "omar" });
  assert.equal(k.told(id, "rita")!.trackers, 2); assert.ok(!JSON.stringify(k.told(id, "rita")).includes("seat"));
  assert.equal(k.told(id, "sam"), null); assert.equal(k.hint("car", "rita"), null); assert.equal(k.hint("car", "omar"), "behind the seat");
  assert.equal(k.agree(id, "sam").why, "no_loan"); assert.ok(k.agree(id, "rita").ok);
  g.arm("car", [0, 1], "omar");
  c.unsafe = true; assert.equal(k.take(id, "rita", 1000).why, "unsafe"); c.unsafe = false;
  assert.ok(k.take(id, "rita", 1000, "Scratch on the door").ok);
  assert.equal(g.item("car")!.armed, null); assert.equal(k.watchSpot("car", [0, 1], "omar").why, "lent_now");
  assert.deepEqual(g.watch("car", kept([fx(60, 9000), fx(120, 18000)])), []);               // driving it is what it was lent for
  assert.equal(k.confirm(id, "out", "rita").why, "other_side"); assert.ok(k.confirm(id, "out", "mia").ok);
  c.t = T + 5 * H;
  assert.equal(k.giveBack(id, "rita", 999).why, "odometer");
  assert.equal(k.giveBack(id, "rita", 1182, "", [0, 1]).km, 182);                             // 1182 - 1000
  assert.ok(g.item("car")!.armed); assert.equal(k.told(id, "rita"), null);
});

test("a passed limit is told to the driver first, once, and late is never stolen", () => {
  const { c, g, k, told } = make();
  const id = k.lend({ ...LOAN, limits: { hours: { from_min: 360, to_min: 1320, offset_min: 60 }, zone: ZONE, max_mms: 25_000 } }).id!;
  k.agree(id, "rita"); k.take(id, "rita", 0);
  // local time is UTC+1: 20:59 UTC is 21:59 and allowed; 21:00 UTC is 22:00 and is not
  assert.deepEqual(k.watchLoan("car", kept([fx(8 * H + 3540, 100)])), []);
  assert.deepEqual(k.watchLoan("car", kept([fx(9 * H, 100), fx(9 * H + 60, 200)])).map((b) => b.what), ["outside_hours"]);
  assert.deepEqual(told, ["driver:outside_hours", "owner:outside_hours"]);
  assert.deepEqual(k.watchLoan("car", kept([fx(15 * H, 300)])), []);                          // 04:00 the same night: said already
  // one reading of 26 m/s says nothing, two in a row do
  assert.deepEqual(k.watchLoan("car", kept([fx(60, 0, 26_000), fx(120, 0, 25_000), fx(180, 0, 26_000)])), []);
  assert.deepEqual(k.watchLoan("car", kept([fx(240, 0, 26_000), fx(300, 0, 26_000)])).map((b) => b.what), ["too_fast"]);
  // 1000 micro-degrees are 111.3 m: 8 000 is 890 m, inside 1 000 m; 12 000 is 1 336 m, outside
  assert.deepEqual(k.watchLoan("car", kept([fx(600, 8000), fx(700, 8100), fx(800, 12_000), fx(900, 12_100)])).map((b) => b.what), ["left_zone"]);
  c.t = T + D + 1799; assert.equal(k.lateNow().length, 0);
  c.t = T + D + 1800; assert.equal(k.lateNow().length, 1); assert.equal(k.lateNow().length, 0);
  assert.equal(g.item("car")!.theft, null); assert.equal(g.alarms.length, 0);
});

test("the second tracker takes over when the first is taken off, and its own battery is watched", () => {
  const { c, g, k } = make();
  assert.equal(k.pair({ unit: "car", main: "m1", backup: "m1", every_s: H, hint: "", by: "omar" }).why, "tracker");
  assert.equal(k.pair({ unit: "car", main: "m1", backup: "b1", every_s: 3599, hint: "", by: "omar" }).why, "pace");
  k.pair({ unit: "car", main: "m1", backup: "b1", every_s: H, hint: "", by: "omar" });
  c.t = T + 899; assert.deepEqual(k.pairState("car", 300), { use: "m1", says: [] });           // silent from 3 x 300 = 900 s
  c.t = T + 2 * H; assert.deepEqual(k.pairState("car", 300).says, []);                         // both quiet: perhaps only no network
  k.heard("b1", T + 2 * H, 19);
  assert.deepEqual(k.pairState("car", 300), { use: "b1", says: ["tamper", "backup_battery"] });
  assert.deepEqual(k.pairState("car", 300).says, []); assert.deepEqual(g.alarms.map((a) => a.alarm), ["tamper"]);
  k.heard("m1", T + 2 * H); assert.equal(k.pairState("car", 300).use, "m1");
  c.t = T + 5 * H + 1; k.heard("m1", c.t);                                                     // 3 hours and 1 s without the second one
  assert.deepEqual(k.pairState("car", 300).says, ["backup_silent"]);
});

test("the evidence pack is the owner's, holds no secret and no position, and shows any change", () => {
  const { c, g, k } = make();
  g.arm("car", [0, 1], "omar"); g.watch("car", kept([fx(60, 5000), fx(120, 9000)]));
  c.t = T + 200; g.theft("car", true, "omar"); g.link("car", 24, "Central police", "omar", "s".repeat(32));
  assert.equal(k.evidence("car", T, T + D, "mia"), null); assert.equal(k.evidence("car", T, T + 91 * D, "omar"), null);
  const e = k.evidence("car", T, T + D, "omar")!, text = JSON.stringify(e.pack);
  assert.equal((e.pack["alarms"] as unknown[]).length, 1); assert.match(text, /Central police/);
  assert.ok(!/digest|"lat"|"lon"|place|ssss/.test(text));
  assert.equal(k.evidence("car", T, T + D, "omar")!.fingerprint, e.fingerprint);
  g.itWasMe(g.alarms[0]!.id, "omar"); assert.notEqual(k.evidence("car", T, T + D, "omar")!.fingerprint, e.fingerprint);
  assert.deepEqual(k.healthOf("car"), { service: "soon", unsafe: false }); assert.equal(k.healthOf("none"), null);
});
