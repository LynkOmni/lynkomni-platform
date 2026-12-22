/** Johnny's LynkTrace task TRC-01 (section 7B): "Vaccines from the factory to the clinic". For the invented sample company Contoso
 *  Medical, on LynkTrace alone: three boxes by road, air and road, scans out of order, sealed hand-overs, a warm hour, an arrival
 *  time with its reasons, a box that goes another way, one that comes back, and carriers compared. TST-001: every expected figure is
 *  worked by hand beside it. Hours are 3 600 s. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveTrace } from "../src/tracelive.js";
import type { TrLeg } from "../src/tracelive.js";

const T = Date.UTC(2026, 10, 9, 6) / 1000, H = 3_600;
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "dee", role: "driver" }, { id: "hub", role: "hub" }, { id: "fin", role: "accountant" }, { id: "lee", role: "staff" }];
const leg = (mode: TrLeg["mode"], carrier: string, from: string, to: string, leave: number, arrive: number, cost = 0): Omit<TrLeg, "left" | "came"> => ({ mode, carrier, from, to, leave: T + leave * H, arrive: T + arrive * H, cost, currency: "USD" });
function world(): { l: LiveTrace; at: (h: number) => void } { let t = T; return { l: new LiveTrace(PEOPLE, () => t), at: (h) => { t = T + h * H; } }; }
const three = [leg("road", "Own", "factory", "airport", 0, 2), leg("air", "SkyCo", "airport", "city", 4, 10), leg("road", "Own", "city", "clinic", 12, 14)];

test("TRC-01: a shipment is checked before it goes", () => {
  const { l } = world(), base = { ref: "V-1", weights: [5_000, 5_000, 2_000], legs: three, by: "johnny" };
  assert.equal(l.send({ ...base, by: "lee" }).why, "not_allowed");
  assert.equal(l.send({ ...base, weights: [0] }).why, "pieces");
  assert.equal(l.send({ ...base, legs: [three[0]!, three[2]!] }).why, "legs_apart");
  assert.equal(l.send({ ...base, legs: [three[0]!, leg("air", "SkyCo", "airport", "city", 1, 5)] }).why, "times");
  assert.ok(l.send(base).ok);
  assert.equal(l.send(base).why, "already_there");
});

test("TRC-01: scans in any order, a missing box, and sealed hand-overs", () => {
  const { l, at } = world(), id = l.send({ ref: "V-1", weights: [5_000, 5_000, 2_000], legs: three, by: "johnny" }).id!;
  at(5);
  const scan = (n: string, piece: number, step: "picked_up" | "at_hub", h: number, place: string | null = null) => l.scan(id, { id: n, piece, step, place, t: T + h * H, by: "dee" });
  scan("s3", 1, "at_hub", 2, "airport"); scan("s1", 1, "picked_up", 0); scan("s2", 2, "picked_up", 0); scan("s4", 2, "at_hub", 2, "airport"); scan("s5", 3, "picked_up", 0);
  assert.ok(scan("s1", 1, "picked_up", 0).ok, "the same scan twice changes nothing");
  assert.equal(l.get(id)!.scans.length, 5);
  assert.equal(scan("s9", 4, "picked_up", 0).why, "no_piece");
  assert.deepEqual(l.pieces(id).map((p) => [p.step, p.missing]), [["at_hub", false], ["at_hub", false], ["picked_up", true]]);
  assert.equal(l.receiverView(id)!.step, "picked_up", "the receiver sees the step all boxes reached");

  const hand = (pieces: number[], from: "sender" | "rider" | "carrier", to: "rider" | "carrier" | "receiver", h: number, proof_ok = true) => l.handOver(id, { pieces, from, to, method: "signature", proof_ok, t: T + h * H, by: "dee" });
  assert.equal(hand([1, 2, 3], "sender", "rider", 0).gap, false);
  assert.equal(hand([1, 2], "rider", "carrier", 2).gap, false);
  assert.equal(hand([3], "carrier", "receiver", 4, false).why, "proof_missing");
  assert.equal(hand([3], "carrier", "receiver", 4).gap, true, "the rider last had box 3, so this is a gap to look at");
  assert.deepEqual(l.chain(id), { whole: true, broken_at: null, gaps: [2] });
  assert.equal(hand([3], "rider", "carrier", 4.5).why, "delivered");
  l.get(id)!.hands[1]!.t += 60;
  assert.deepEqual(l.chain(id), { whole: false, broken_at: 1, gaps: [2] });
  l.get(id)!.hands[1]!.t -= 60; l.get(id)!.hands.splice(1, 1);
  assert.equal(l.chain(id).broken_at, 1, "one taken out shows too");
});

test("TRC-01: kept cold, a warm hour, and a silent sensor", () => {
  const { l, at } = world(), cold = { min: 20, max: 80, allow_s: 1_800 };                  // 2.0 to 8.0 degrees, at most half an hour outside
  const run = (d: number[], every = 900): ReturnType<LiveTrace["coldReport"]> => {
    const id = l.send({ ref: `C-${Math.random()}`, weights: [1_000], legs: [leg("road", "Own", "a", "b", 0, 1)], by: "johnny", cold }).id!;
    at(3); l.leg(id, 0, "left", T, "dee"); l.leg(id, 0, "came", T + (d.length - 1) * every, "dee");
    l.read(id, d.map((x, i) => ({ t: T + i * every, d: x })).reverse());
    return l.coldReport(id);
  };
  assert.deepEqual(run([40, 45, 80, 50, 40]), { verdict: "kept", lowest: 40, highest: 80, outside_s: 0, gaps: [], readings: 5 });
  // One reading of 8.1 makes the quarter hours before and after it count: 2 x 900 = 1 800 s, just allowed.
  assert.deepEqual([run([40, 81, 40, 40])!.outside_s, run([40, 81, 40, 40])!.verdict], [1_800, "kept"]);
  assert.deepEqual([run([40, 81, 85, 40])!.outside_s, run([40, 81, 85, 40])!.verdict], [2_700, "out_of_limits"]);
  assert.deepEqual([run([40, 40], 1_801)!.verdict, run([40, 40], 1_801)!.gaps.length], ["please_check", 1], "one second over half an hour without a word");
  const none = l.send({ ref: "C-none", weights: [1_000], legs: [leg("road", "Own", "a", "b", 0, 1)], by: "johnny", cold }).id!;
  assert.equal(l.coldReport(none)!.verdict, "please_check");
});

test("TRC-01: the arrival time, from the plan and then from what really happens", () => {
  const { l, at } = world(), id = l.send({ ref: "V-2", weights: [1_000], legs: three, by: "johnny" }).id!;
  const when = () => { const a = l.arrival(id)!; return [(a.arrive - T) / H, (a.early - T) / H, (a.late - T) / H, a.from, a.reasons]; };
  assert.deepEqual(when(), [14, 14, 14, "plan", []]);
  // An hour late out of the factory still makes the plane: 1 + 2 = 3 is before 4, so 14 stays.
  at(1); l.leg(id, 0, "left", T + H, "dee");
  assert.deepEqual(when(), [14, 14, 14, "plan", ["left_late"]]);
  at(3); l.leg(id, 0, "came", T + 3 * H, "dee");
  assert.equal(l.leg(id, 2, "left", T + 3 * H, "dee").why, "leg_before");
  // The plane leaves at 7 and not at 4: 7 + 6 = 13, then two hours by road = 15.
  at(7); l.leg(id, 1, "left", T + 7 * H, "hub");
  assert.deepEqual(when(), [15, 15, 15, "plan", ["left_late"]]);
  // At 14 it has still not landed: it cannot arrive before now, so 14 + 2 = 16.
  at(14);
  assert.deepEqual(when(), [16, 16, 16, "plan", ["left_late", "running_late"]]);
});

test("TRC-01: five finished trips teach the usual time and its range; four do not", () => {
  const { l, at } = world();
  at(200);
  const done = (n: number, hours: number) => { const i = l.send({ ref: `D-${n}`, weights: [2_000], legs: [leg("road", "Own", "a", "b", 0, 5, 1_000)], by: "johnny" }).id!; l.leg(i, 0, "left", T, "dee"); l.leg(i, 0, "came", T + hours * H, "dee"); };
  [6, 4, 7, 5].forEach((h, n) => done(n, h));
  const id = l.send({ ref: "D-x", weights: [2_000], legs: [leg("road", "Own", "a", "b", 200, 205)], by: "johnny" }).id!;
  assert.deepEqual([l.arrival(id)!.from, (l.arrival(id)!.arrive - T) / H], ["plan", 205]);
  done(4, 12);
  // Sorted 4 5 6 7 12: the middle is the 3rd = 6; one tenth of five is the 1st = 4; nine tenths the 5th = 12.
  const a = l.arrival(id)!;
  assert.deepEqual([(a.arrive - T) / H, (a.early - T) / H, (a.late - T) / H, a.from, a.reasons], [206, 204, 212, "history", ["usual_slower"]]);
  // On time means within 5 hours: 4 and 5 of five = 40 %. 5 x $10.00 over 5 x 2 kg = $5.00 a kilogram.
  assert.equal(l.carriers("dee"), null);
  assert.deepEqual(l.carriers("fin"), [{ carrier: "Own", legs: 5, on_time: 2, on_time_bp: 4_000, per_kg: [{ currency: "USD", amount: 500 }] }]);
});

test("TRC-01: a problem offers only what fits; a box goes another way; one comes back once", () => {
  const { l, at } = world(), id = l.send({ ref: "V-3", weights: [1_000, 2_000, 3_000], legs: three, by: "johnny" }).id!;
  at(14);
  const p = l.problem(id, "nobody_home", "dee");
  assert.deepEqual(l.receiverView(id)!.choices, ["new_time", "pickup_point", "return_to_sender"]);
  assert.equal(l.choose(id, p.id!, "retry_payment").why, "not_offered");
  assert.ok(l.choose(id, p.id!, "new_time").ok);
  assert.ok(l.arrival(id)!.reasons.includes("problem_open"));

  const way = [leg("road", "Moto", "city", "village", 15, 17)], s = l.split(id, [2], "V-3b", way, "johnny");
  assert.deepEqual([l.get(s.id!)!.weights, l.get(s.id!)!.of], [[2_000], { shipment: id, pieces: [2], why: "split" }]);
  assert.equal(l.split(id, [2], "V-3c", way, "johnny").why, "piece_gone");
  assert.equal(l.split(id, [1, 3], "V-3d", way, "johnny").why, "nothing_left");
  assert.equal(l.receiverView(id)!.pieces, 2);

  assert.equal(l.comeBack(id, [1], "R-1", way, "johnny").why, "not_delivered");
  l.handOver(id, { pieces: [1, 3], from: "sender", to: "receiver", method: "code", proof_ok: true, t: T + 14 * H, by: "dee" });
  assert.deepEqual([l.receiverView(id)!.step, l.receiverView(id)!.delivered, l.receiverView(id)!.choices], ["delivered", 2, []]);
  assert.ok(l.comeBack(id, [1], "R-1", way, "johnny").ok);
  assert.equal(l.comeBack(id, [1, 3], "R-2", way, "johnny").why, "already_back");
  const seen = JSON.stringify(l.receiverView(id));
  for (const word of ["Own", "SkyCo", "dee", "airport", "city"]) assert.ok(!seen.includes(word), `the receiver never sees ${word}`);
});
