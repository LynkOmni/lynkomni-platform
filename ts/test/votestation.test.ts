/** LynkVote where people come to vote and to watch: every figure is worked out by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveChamber, LivePollingPlace, LiveSheets, vsKeys, vsNight } from "../src/votestation.js";

const place = () => { const c = { t: 1_000_000 }; let n = 400_000; return { c, P: new LivePollingPlace("North school", ["1", "2", "3"], { helpers: ["ana", "bo"], head: "cy" }, () => c.t, () => ++n, "salt") }; };

test("a voter is let in once, and the booth never learns who they are", () => {
  const { P } = place(); assert.equal(P.admit("dan", "1").why, "not_allowed"); assert.equal(P.admit("ana", "9").why, "not_in_roll"); const p = P.admit("ana", "1").pass!; assert.match(p, /^\d{6}$/); assert.equal(P.admit("bo", "1").why, "already");
  const b = P.enter(p); assert.deepEqual(Object.keys(b).sort(), ["id", "ok"]); assert.equal(b.id, "b1"); assert.equal(P.enter(p).why, "code"); assert.ok(!JSON.stringify([...P.letIn]).includes(p)); assert.ok(!JSON.stringify(P).includes(p));
});

test("a pass that ended unused is replaced by a second helper with a reason, and a used one never is", () => {
  const { P, c } = place(); const old = P.admit("ana", "1").pass!; assert.equal(P.again("bo", "1", "Went to help a child").why, "not_ended"); c.t += 15 * 60_000; assert.equal(P.enter(old).why, "code");
  assert.equal(P.again("ana", "1", "x").why, "own_work"); assert.equal(P.again("bo", "1", " ").why, "reason"); const now = P.again("bo", "1", "Went to help a child").pass!; assert.ok(P.enter(now).ok); assert.equal(P.unused(), 0); assert.equal(P.again("bo", "1", "Once more").why, "not_ended");
});

test("five wrong passes make the booth wait a minute, and a closed place opens nothing", () => {
  const { P, c } = place(); const p = P.admit("ana", "2").pass!; assert.deepEqual([1, 2, 3, 4, 5].map(() => P.enter("000001").why), ["code", "code", "code", "code", "wait"]); assert.equal(P.enter(p).why, "wait"); c.t += 60_000; assert.ok(P.enter(p).ok);
  assert.equal(P.close("ana").why, "not_allowed"); assert.ok(P.close("cy").ok); assert.equal(P.admit("ana", "3").why, "closed"); assert.equal(P.enter(p).why, "closed");
});

const F = { place: "North school", letIn: 100, cast: 100, rows: [{ name: "Lee", votes: 55 }, { name: "Mora", votes: 38 }], blank: 4, aside: 3 };
const sheets = () => new LiveSheets([{ id: "a1", party: "Green" }, { id: "a2", party: "Blue" }, { id: "a3", party: "Gold" }], "cy", () => 5);
test("a sheet adds up by itself, agents sign or say why not, and the head signs last", () => {
  const S = sheets(); assert.equal(S.write("a1", F).why, "not_allowed"); assert.equal(S.write("cy", { ...F, blank: 5 }).why, "adds_up"); assert.equal(S.write("cy", { ...F, letIn: 101 }).why, "difference"); assert.equal(S.write("cy", { ...F, letIn: 99 }).why, "more_than_let_in");
  const id = S.write("cy", { ...F, letIn: 101, why: "One voter left without voting" }).id!, s = S.sheets[0]!; assert.equal(S.write("cy", F).why, "already");
  assert.equal(S.sign("a1", id, "other", true).why, "changed"); assert.ok(S.sign("a1", id, s.print, true).ok); assert.equal(S.sign("a2", id, s.print, false).why, "reason"); assert.ok(S.sign("a2", id, s.print, false, "I came after the count").ok); assert.equal(S.sign("a1", id, s.print, false, "x").why, "already");
  assert.deepEqual(S.missing(id).map((a) => a.party), ["Gold"]); assert.ok(S.finish("cy", id).ok); assert.equal(S.sign("a3", id, s.print, true).why, "state");
  assert.equal(S.write("cy", F, id).why, "reason"); const two = S.write("cy", { ...F, rows: [{ name: "Lee", votes: 54 }, { name: "Mora", votes: 39 }] }, id, "Two figures were swapped").id!; assert.equal(s.replacedBy, two); assert.equal(S.sheets.length, 2); assert.equal(s.signs.length, 2); assert.equal(S.sheets[1]!.version, 2);
  s.rows[0]!.votes = 90; assert.equal(S.whole(s), false);
});

test("results night adds the finished sheets only, says how many are in and hides a small place", () => {
  const S = sheets(); const a = S.write("cy", F).id!; S.write("cy", { ...F, place: "South hall", letIn: 4, cast: 4, rows: [{ name: "Lee", votes: 1 }, { name: "Mora", votes: 3 }], blank: 0, aside: 0 }); assert.equal(vsNight(S.sheets, 3).in, 0);
  S.finish("cy", a); S.finish("cy", "s2"); assert.deepEqual(vsNight(S.sheets, 3), { places: 3, in: 2, cast: 104, rows: [{ name: "Lee", votes: 56, bp: 5773 }, { name: "Mora", votes: 41, bp: 4227 }], blank: 4, small: 1, at: 5 });          // 56 of 97 is 57.73 %, 41 of 97 is 42.27 %
});

test("a chamber: only how many voted until the time ends, then the result; names only in a vote by name", () => {
  const c = { t: 0 }, C = new LiveChamber(["a", "b", "c", "d", "e"].map((id) => ({ id, name: id.toUpperCase() })), "a", 3, () => c.t); C.seat("a", true); C.seat("b", true); assert.equal(C.open("a", "Budget", "simple", 60).why, "quorum"); C.seat("c", true); C.seat("d", true);
  assert.equal(C.open("b", "Budget", "simple", 60).why, "not_allowed"); assert.ok(C.open("a", "Budget", "absolute", 60).ok); assert.equal(C.say("e", "yes").why, "not_here"); C.say("a", "yes"); C.say("b", "no"); C.say("b", "yes"); C.say("c", "abstain"); assert.equal(C.voted(), 3); assert.equal(C.live()!.result, null); assert.equal(C.byName(), null);
  c.t = 60_000; assert.deepEqual(C.live()!.result, { yes: 2, no: 0, abstain: 1, quorum_met: true, passed: false }); assert.equal(C.byName(), null); assert.equal(C.say("d", "yes").why, "closed");          // 2 of 5 members is not more than half of them
  C.open("a", "Minutes", "simple", 60, true); C.say("a", "yes"); C.say("b", "no"); C.say("d", "yes"); C.close("a"); assert.equal(C.live()!.result!.passed, true); assert.deepEqual(C.byName(), [{ name: "A", say: "yes" }, { name: "B", say: "no" }, { name: "D", say: "yes" }]);
});

test("the key ceremony is ready only when every part is in and its proof holds", () => {
  const T = [{ name: "Ana", checks: true }, { name: "Bo", checks: true }, { name: "Cy", checks: null }]; assert.equal(vsKeys(T, 2).ready, false); assert.deepEqual(vsKeys(T, 2).done.map((x) => x.ok), [true, true, false]); assert.equal(vsKeys(T.map((x) => ({ ...x, checks: true })), 2).ready, true);
});
