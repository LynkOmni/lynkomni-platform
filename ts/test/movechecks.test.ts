/** LynkCheck's driver, vehicle, custody and hand-over checks (section 7B; ts/src/movechecks.ts). Dates are worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MC_NEEDS, mcCustody, mcHandOver, mcPaper, mcStartWork, mcWalkRound } from "../src/movechecks.js";
import { checkOutcome } from "../src/checks.js";
import { LiveMotion } from "../src/motionlive.js";
import { LiveTrace } from "../src/tracelive.js";

const T = Date.UTC(2026, 11, 1, 8) / 1000, DAY = 86_400;                     // 1 December 2026, 08:00 UTC
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "dee", role: "driver" }, { id: "sam", role: "driver" }];
let now = T;
function motion(): { m: LiveMotion; van: string } {
  now = T;
  const m = new LiveMotion(PEOPLE, () => now);
  return { m, van: m.addUnit({ name: "Van", kind: "vehicle", by: "johnny" }).id! };
}

test("a paper counts on its last day, warns thirty days before, and a newer one replaces it", () => {
  const { m, van } = motion(), say = (): [string, string, number | null] => { const p = mcPaper(m, van, "insurance"); return [p.native, p.result, p.left_days]; };
  assert.deepEqual(say(), ["missing", "not_passed", null]);
  m.addDoc({ of: van, kind: "insurance", ends: "2027-01-01", by: "johnny" });          // 31 days on
  assert.deepEqual(say(), ["ok", "passed", 31]);
  now = T + DAY; assert.deepEqual(say(), ["ends_soon", "passed", 30]);
  now = T + 31 * DAY; assert.deepEqual(say(), ["ends_soon", "passed", 0]);
  now = T + 32 * DAY; assert.deepEqual(say(), ["ended", "not_passed", -1]);
  m.addDoc({ of: van, kind: "insurance", ends: "2028-01-01", by: "johnny" });
  assert.equal(say()[0], "ok");
});

test("a driver starts only when everything the business asks for is there, and every reason is named at once", () => {
  const { m, van } = motion(), go = (given = {}) => mcStartWork(m, "dee", van, MC_NEEDS, given);
  assert.deepEqual([go().result, go().reasons.map((r) => [r.what, r.paper, r.check.native])], ["not_passed", [["driver_paper", "driver_licence", "missing"], ["vehicle_paper", "insurance", "missing"], ["vehicle_paper", "registration", "missing"], ["walk_round", null, "not_done"]]]);
  m.addDoc({ of: "dee", kind: "driver_licence", ends: "2026-12-10", by: "johnny" });
  for (const kind of ["insurance", "registration"] as const) m.addDoc({ of: van, kind, ends: "2027-06-01", by: "johnny" });
  assert.deepEqual([go().result, go().acts_alone], ["waiting", false], "the look round is not done yet");
  const c = m.check(van, "dee", [{ item: "lights", fault: "minor", note: "Left one is dim" }]).id!;
  assert.deepEqual([go().result, go().soon.map((r) => r.paper)], ["passed", ["driver_licence"]]);
  assert.equal(mcStartWork(m, "sam", van).result, "not_passed", "his own licence, not his colleague's");
  assert.equal(go({ person: checkOutcome("account.identity", "sent") }).result, "waiting");
  const look = go({ register: checkOutcome("motion.vehicle_register", "reported_stolen") });
  assert.deepEqual([look.result, look.acts_alone, look.person_decides], ["please_check", false, true], "a person looks; nothing stops by itself");
  assert.equal(go({ register: checkOutcome("motion.vehicle_register", "differs"), person: checkOutcome("account.identity", "failed") }).result, "not_passed");
  now = T + DAY; assert.equal(mcWalkRound(m, van).native, "not_done", "a new day, a new look");
  m.check(van, "sam", [{ item: "brakes", fault: "unsafe", note: "Soft" }]);
  assert.deepEqual([go().result, go().reasons.at(-1)!.check.native, mcWalkRound(m, van).unsafe], ["not_passed", "unsafe", ["brakes"]]);
  assert.ok(c);
  assert.equal(mcStartWork(m, "dee", van, { driver: [], vehicle: [], walk_round: false }).result, "passed", "a business that asks for nothing");
});

test("custody: a proof missing, a gap and a changed record each answer in their own way", () => {
  now = T;
  const t = new LiveTrace(PEOPLE, () => now), leg = { mode: "road" as const, carrier: "Own", from: "a", to: "b", leave: T, arrive: T + 3_600, cost: 0, currency: "USD" };
  const id = t.send({ ref: "V-1", weights: [1_000, 1_000], legs: [leg], by: "johnny" }).id!;
  now = T + 7_200;
  const hand = (pieces: number[], from: "sender" | "rider" | "carrier", to: "rider" | "carrier" | "receiver", at: number, proof_ok = true) => mcHandOver(t.handOver(id, { pieces, from, to, method: "code", proof_ok, t: T + at, by: "dee" }));
  assert.deepEqual([mcCustody(t, id).native, mcCustody(t, id).result], ["none", "waiting"]);
  assert.equal(hand([1, 2], "sender", "rider", 60)!.result, "passed");
  assert.deepEqual([mcCustody(t, id).result, mcCustody(t, id).hand_overs, mcCustody(t, id).at], ["passed", 1, null]);
  assert.equal(hand([1], "rider", "receiver", 120, false)!.result, "not_passed");
  assert.equal(mcCustody(t, id).hand_overs, 1, "refused, so it never happened");
  assert.equal(hand([1], "rider", "receiver", 30), null, "before the last one: nothing to check");
  assert.equal(hand([2], "carrier", "receiver", 180)!.result, "please_check");
  assert.deepEqual([mcCustody(t, id).native, mcCustody(t, id).at], ["gap", 2]);
  t.get(id)!.hands[0]!.t += 60;
  assert.deepEqual([mcCustody(t, id).native, mcCustody(t, id).result, mcCustody(t, id).at], ["changed", "not_passed", 1]);
});
