/** Johnny's tasks GRD-01 and SEN-01 (section 7B): "The motorbike that left at night". For the invented sample company Contoso
 *  Riders: LynkGuard alone, LynkSentry alone, then both together, from the first alarm to the closed case. TST-001: distances are
 *  worked by hand along the equator, where 1 000 micro-degrees are 111.3 m. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGuard } from "../src/guardlive.js";
import { LiveSentry } from "../src/sentrylive.js";
import { locJoin } from "../src/location.js";
import type { LocFix, LocKept } from "../src/location.js";

const T = Date.UTC(2026, 10, 3, 22) / 1000;                       // 3 November 2026, 22:00 UTC
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "dee", role: "driver" }, { id: "op1", role: "operator" }, { id: "lee", role: "staff" }];
let seq = 0;
const fx = (t: number, lon: number, more: Partial<LocFix> = {}): LocFix => ({ device: "b", seq: ++seq, t: T + t, lat: 0, lon: lon + 1, acc_m: 10, speed_mms: 0, engine_on: false, ...more });
const kept = (f: LocFix[]): LocKept[] => locJoin(f, "vehicle", T + 86_400, 7 * 86_400).kept;
const SECRET = "k".repeat(32), still = (t: number) => ({ online: true, speed_mms: 0, speed_t: T + t });

function guard(): { g: LiveGuard; at: (s: number) => void } {
  let t = T;
  const g = new LiveGuard(PEOPLE, () => t);
  assert.ok(g.protect({ unit: "bike", kind: "vehicle", by: "omar", trusted: ["dee"], certified_stop: true }).ok);
  return { g, at: (s) => { t = T + s; } };
}

test("GRD-01: one stray position wakes nobody; two in a row away from the spot do, once", () => {
  const { g } = guard();
  assert.equal(g.protect({ unit: "x", kind: "vehicle", by: "lee" }).why, "not_allowed");
  assert.ok(g.arm("bike", [0, 1], "dee").ok);
  // 900 micro-degrees = 100.2 m, less the 10 m of error, is inside the 100 m; 2 000 = 222.6 m is out.
  assert.deepEqual(g.watch("bike", kept([fx(60, 900), fx(120, 900), fx(180, 2_000), fx(240, 0)])), []);
  const gone = kept([fx(300, 0), fx(360, 2_000, { engine_on: true, speed_mms: 8_000 }), fx(420, 6_000, { engine_on: true, speed_mms: 8_000 })]);
  assert.deepEqual(g.watch("bike", gone).map((a) => [a.alarm, a.level, a.t - T]), [["moved_without_owner", "urgent", 360]]);
  assert.deepEqual(g.watch("bike", gone), [], "the same positions again say nothing new");
  assert.equal(g.itWasMe(g.alarms[0]!.id, "lee").why, "not_allowed");
  assert.ok(g.itWasMe(g.alarms[0]!.id, "dee").ok);
  assert.equal(g.item("bike")!.armed, null);
});

test("GRD-01: towed, after hours, out of its zone, jammed, opened and silent", () => {
  const { g, at } = guard();
  g.arm("bike", [0, 1], "dee");
  assert.deepEqual(g.watch("bike", kept([fx(60, 2_000), fx(120, 4_000)])).map((a) => a.alarm), ["towed"]);
  g.disarm("bike", "omar");
  // Hours 06:00 to 21:00 in a place one hour ahead: 22:00 UTC is 23:00 there. Said once a night, and again the next night.
  g.protect({ unit: "bike", kind: "vehicle", by: "omar", hours: { from_min: 360, to_min: 1_260, offset_min: 60 }, zone: { shape: "circle", lat: 0, lon: 1, radius_m: 1_000 } });
  const go = { speed_mms: 5_000, engine_on: true };
  assert.deepEqual(g.watch("bike", kept([fx(200, 0, go), fx(260, 0, go), fx(8_000, 0, go)])).map((a) => a.alarm), ["after_hours"]);
  assert.deepEqual(g.watch("bike", kept([fx(86_400, 0, go)])).map((a) => a.alarm), ["after_hours"]);
  assert.deepEqual(g.watch("bike", kept([fx(36_000, 0), fx(36_060, 0), fx(36_120, 20_000), fx(36_180, 20_000)])).map((a) => a.alarm), ["zone_breach"]);
  assert.deepEqual(g.watch("bike", kept([fx(40_000, 0, { suspect: true }), fx(40_010, 0, { suspect: true }), fx(40_020, 0, { suspect: true })]), [{ alarm: "tamper", t: T + 40_005 }]).map((a) => a.alarm), ["tamper", "jamming"]);
  at(41_000);
  assert.equal(g.silent("bike", T + 40_200, 60), null, "800 seconds is under fifteen minutes");
  assert.equal(g.silent("bike", T + 40_100, 60, 4), null, "its battery had said goodbye");
  assert.equal(g.silent("bike", T + 40_100, 60)!.alarm, "gone_silent");
  assert.equal(g.silent("bike", T + 40_100, 60), null);
});

test("GRD-01: theft mode, and a recovery link that ends", () => {
  const { g, at } = guard();
  assert.equal(g.link("bike", 24, "Police, report 118", "omar", SECRET).why, "not_in_theft_mode");
  assert.equal(g.reportEvery("bike", "free", true), 60);
  assert.equal(g.theft("bike", true, "dee").why, "not_allowed");
  assert.ok(g.theft("bike", true, "omar").ok);
  assert.equal(g.reportEvery("bike", "free", false, 5), 1, "the fastest pace on every plan");
  assert.equal(g.link("bike", 73, "Police", "omar", SECRET).why, "hours");
  const l = g.link("bike", 24, "Police, report 118", "omar", SECRET);
  assert.ok(!JSON.stringify(g.links).includes(SECRET));
  assert.deepEqual(g.openLink(SECRET), { unit: "bike", ends: T + 86_400 });
  assert.equal(g.openLink("x".repeat(32)), null);
  at(86_400); assert.equal(g.openLink(SECRET), null);
  at(0); assert.ok(g.stopLink(l.id!, "johnny").ok); assert.equal(g.openLink(SECRET), null);
});

test("GRD-01: a safe stop only standing still, by the owner and a second person, and looked at again", () => {
  const { g, at } = guard();
  assert.equal(g.askStop("bike", "johnny", true, "Stolen", still(0)).why, "not_allowed");
  assert.equal(g.askStop("bike", "omar", false, "Stolen", still(0)).why, "pin");
  assert.equal(g.askStop("bike", "omar", true, " ", still(0)).why, "reason_missing");
  assert.deepEqual(g.askStop("bike", "omar", true, "Stolen", { online: false, speed_mms: 9_000, speed_t: T }).problems, ["offline", "moving"]);
  at(31); assert.equal(g.askStop("bike", "omar", true, "Stolen", still(0)).why, "speed_unknown", "31 seconds old is too old");
  at(0);
  const s = g.askStop("bike", "omar", true, "Stolen", still(0)).id!;
  assert.equal(g.stopAnswer(s, true).why, "not_sent");
  assert.equal(g.agreeStop(s, "omar", true, still(0)).why, "same_person");
  at(60);
  assert.equal(g.agreeStop(s, "johnny", true, { online: true, speed_mms: 4_000, speed_t: T + 60 }).why, "moving");
  assert.equal(g.stops[0]!.state, "dropped", "it drove off, so nothing is left waiting");
  const again = g.askStop("bike", "omar", true, "Stolen", still(60)).id!;
  at(361); assert.equal(g.agreeStop(again, "johnny", true, still(361)).why, "too_late");
  const third = g.askStop("bike", "omar", true, "Stolen", still(361)).id!;
  assert.ok(g.agreeStop(third, "johnny", true, still(361)).ok);
  assert.equal(g.stops.at(-1)!.state, "sent");
  assert.ok(g.stopAnswer(third, true).ok);
  assert.equal(g.stops.at(-1)!.state, "confirmed");
  g.protect({ unit: "boat", kind: "vessel", by: "omar", certified_stop: true });
  assert.equal(g.askStop("boat", "omar", true, "Stolen", still(361)).why, "never_for_this_kind");
});

test("SEN-01: one incident, people told in turn, handed over, closed by a person, on LynkSentry alone", () => {
  let t = T;
  const told: string[] = [], s = new LiveSentry(PEOPLE, () => t, (p) => told.push(p));
  s.chain = ["op1", "johnny"];
  const a = (id: string, alarm: "door_opened" | "tamper" | "shock" | "gone_silent", level: "warning" | "urgent" | "notice", at: number) => ({ id, about: "bike", alarm, level, t: T + at });
  assert.equal(s.raise(a("n", "shock", "notice", 0)).id, undefined);
  const i = s.raise(a("1", "door_opened", "warning", 0)).id!;
  t = T + 599; assert.equal(s.tick(), 0);
  // It gets worse: urgent, so the round starts again at once and goes on every two minutes, op1, johnny, op1.
  assert.equal(s.raise(a("2", "tamper", "urgent", 599)).id, i);
  assert.equal(s.raise(a("2", "tamper", "urgent", 599)).id, i);
  t = T + 719; assert.equal(s.tick(), 1);
  t = T + 839; assert.equal(s.tick(), 1);
  assert.deepEqual(told, ["op1", "op1", "johnny", "op1"]);
  assert.deepEqual([s.incident(i)!.kind, s.incident(i)!.level, s.incident(i)!.alarms.length], ["tamper", "urgent", 2]);
  t = T + 900;
  assert.equal(s.hasIt(i, "lee").why, "not_allowed");
  assert.ok(s.hasIt(i, "op1").ok);
  assert.equal(s.hasIt(i, "johnny").why, "someone_has_it");
  t = T + 1_499; assert.equal(s.tick(), 0, "taken at 900 s: ten quiet minutes end at 1,500 s");
  assert.equal(s.handOver(i, "op1", "johnny", "").why, "note_missing");
  assert.ok(s.handOver(i, "op1", "johnny", "Guard is walking over").ok); assert.ok(s.accept(i, "johnny").ok); t = T + 5_000;
  assert.equal(s.close(i, "johnny", "resolved", " ").why, "reason_missing");
  assert.ok(s.close(i, "johnny", "resolved", "Loose cover, refitted").ok);
  assert.deepEqual(s.review(i), { told_s: 0, had_s: 900, closed_s: 5_000, people_told: 2, alarms: 2 });
  // More than half an hour after the last alarm, and closed: a new incident.
  assert.notEqual(s.raise(a("3", "gone_silent", "warning", 5_100)).id, i);
  const r = s.report(i, "omar")!;
  assert.equal(r.fingerprint, s.report(i, "omar")!.fingerprint);
  assert.equal(r.fingerprint.length, 64);
  assert.equal(s.report(i, "lee"), null);
});

test("SEN-01: an SOS tells everyone at once, repeats, and closes only when the person is safe or someone answers for it", () => {
  let t = T;
  const told: string[] = [], s = new LiveSentry(PEOPLE, () => t, (p) => told.push(p));
  s.chain = ["op1", "johnny"];
  const i = s.raise({ id: "h", about: "dee", alarm: "sos", level: "urgent", t: T }).id!;
  assert.deepEqual(told, ["op1", "johnny"]);
  t = T + 120; assert.equal(s.tick(), 2);
  s.hasIt(i, "op1");
  assert.equal(s.close(i, "op1", "resolved", "No answer").why, "person_not_safe");
  assert.equal(s.safe(i, "op1").why, "not_allowed");
  assert.ok(s.safe(i, "dee").ok);
  assert.ok(s.close(i, "op1", "resolved", "Flat tyre on a dark road, picked up").ok);
  const none = new LiveSentry(PEOPLE, () => t, (p) => told.push(p));
  none.raise({ id: "z", about: "dee", alarm: "sos", level: "urgent", t });
  assert.equal(told.at(-1), "omar", "with nobody named, the owner is told");
});

test("GRD-01 and SEN-01 together: from the first alarm to the bike found", () => {
  let t = T + 420;
  const g = new LiveGuard(PEOPLE, () => t), s = new LiveSentry(PEOPLE, () => t);
  g.onAlarm = (a) => { s.raise({ id: a.id, about: a.unit, alarm: a.alarm, level: a.level, t: a.t }); };
  g.protect({ unit: "bike", kind: "vehicle", by: "omar" });
  t = T; g.arm("bike", [0, 1], "omar"); t = T + 420;
  g.watch("bike", kept([fx(360, 3_000, { engine_on: true }), fx(420, 6_000, { engine_on: true })]), [{ alarm: "power_cut", t: T + 400 }]);
  assert.equal(s.incidents.length, 1);
  assert.deepEqual([s.incidents[0]!.kind, s.incidents[0]!.alarms.map((a) => a.alarm)], ["theft", ["power_cut", "moved_without_owner"]]);
  s.hasIt("i1", "omar"); g.theft("bike", true, "omar"); g.link("bike", 12, "Police, report 118", "omar", SECRET);
  s.note("i1", "omar", "Report 118 given to the police by me");
  t = T + 9_000;
  g.theft("bike", false, "omar");
  assert.equal(g.openLink(SECRET), null, "the link stops with theft mode");
  assert.ok(s.close("i1", "omar", "found", "Found behind the market").ok);
});
