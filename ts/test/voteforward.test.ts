import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { seededRng } from "../src/votecrypto.js";
import { LiveElections } from "../src/voteorg.js";
import type { VgSetup } from "../src/voteorg.js";
import { LiveForward, vfAnswerProblem, vfBallot, vfDecideProblem, vfFind, vfPlanProblem, vfPutProblem, vfReady, vfState, vfWhen } from "../src/voteforward.js";
import type { VfPlan, VfStand, VfState } from "../src/voteforward.js";
import type { VbName } from "../src/voteballot.js";

const D = JSON.parse(readFileSync(new URL("../../../contract/vectors/vote-forward.v1.json", import.meta.url), "utf8")), P = D.plan as VfPlan;
test("every rule of putting people forward agrees with the reference", () => {
  for (const [kw, e] of D.plans) assert.equal(vfPlanProblem({ ...P, ...kw }, ["main", "q2", "q3"], 300), e); for (const [n, r, e] of D.finds) assert.equal(vfFind(D.roll, n, r), e); for (const [at, e] of D.whens) assert.equal(vfWhen(P, at), e);
  for (const [x, over, e] of D.states as [VfStand, boolean, string][]) assert.equal(vfState(x, 2, over), e); for (const [a, e] of D.puts) assert.equal(vfPutProblem({ ...P, own: a[5] }, a[0], a[1], a[2], a[3], a[4]), e);
  for (const [a, e] of D.answers as [[number, VfState, boolean, VbName], string][]) assert.equal(vfAnswerProblem(P, ...a), e); for (const [a, e] of D.decides) assert.equal(vfDecideProblem(a[0], a[1], a[2]), e);
  assert.deepEqual(vfBallot(D.people), D.ballot); for (const [n, s, e] of D.ready) assert.equal(vfReady(n, s), e);
});

const NOW = 1_800_000_000, DAY = 86400, S: VgSetup = { title: "Board 2027", method: "plurality", choices: [], seats: 1, blank: false, again: false, pressure: false, majority: "simple", quorum_bp: null, opens: NOW + 20 * DAY, closes: NOW + 22 * DAY, phones: false, more: [{ method: "approval", candidates: [], seats: 2 }], show: [{ title: "Chair" }, { title: "Board" }] };
const start = (kw: Partial<VfPlan> = {}): { E: LiveElections; W: LiveForward; id: string } => {
  const E = new LiveElections(seededRng("f")), r = E.create("owner", "Olga", S), id = "id" in r ? r.id : ""; E.addVoters(id, "owner", ["Ama", "Ben", "Cy", "Dina", "Eva", "Dina"].map((name, i) => ({ ref: `M${i + 1}`, name, contact: `m${i}@example.org`, group: "", weight: 1 })));
  const W = new LiveForward(E); assert.equal(W.plan(id, "owner", { starts: NOW, ends: NOW + 5 * DAY, answer_by: NOW + 8 * DAY, asks_for: ["main", "q2"], each: 2, needs: 2, own: true, asks: ["about", "photo"], ...kw }, ), null); return { E, W, id };
};
test("nobody is on the ballot without two supporters, their own yes and the organiser's look", () => {
  const { E, W, id } = start(); const at = NOW + DAY, late = NOW + 6 * DAY, put = (who: string, q: string, name: string, ref = ""): string | null => W.put(id, who, q, name, ref, at), names = (): VfState[] => W.rounds.get(id)!.names.map((x) => W.state(id, x, at)), one = (ref: string, q: string): number => W.rounds.get(id)!.names.find((x) => x.ref === ref && x.q === q)!.id;
  assert.deepEqual([put("M1", "main", "Ben"), put("M1", "main", "Ben"), put("M3", "main", "", "m2"), put("M1", "main", "Cy"), put("M1", "main", "Eva")], [null, "twice", null, null, "most"]); assert.deepEqual(names(), ["asked", "gathering"]);
  // a stranger and a name two people share arrive just like any other; only the organiser hears that they are nobody on the list
  assert.deepEqual([put("M4", "main", "Zed"), put("M4", "main", "Dina")], [null, null]); assert.deepEqual(W.rounds.get(id)!.lost.map((x) => x.name), ["Zed", "Dina"]); assert.equal(W.add(id, "cashier", "main", "M6"), "role"); assert.equal(W.add(id, "owner", "main", "M6", W.rounds.get(id)!.lost[1]!.id), null); assert.equal(W.rounds.get(id)!.lost.length, 1);
  assert.equal(W.asked(id, "M3", at).length, 0, "Cy has one supporter of two: he is not asked yet"); assert.equal(put("M5", "main", "Cy"), null); assert.deepEqual(W.asked(id, "M3", at).map((x) => x.supporters), [2]); assert.equal(W.unput(id, "M5", one("M3", "main"), at), "over", "he was asked: support is not taken back behind his back");
  assert.equal(W.answer(id, "M1", one("M2", "main"), true, {}, at), "state", "nobody says yes for somebody else"); assert.equal(W.answer(id, "M2", one("M2", "main"), true, { about: "More light", video: "https://a.example.org/v" }, at), null); assert.deepEqual(W.rounds.get(id)!.names[0]!.shown, { about: "More light" }, "only what the organiser asks for is kept");
  assert.equal(W.answer(id, "M3", one("M3", "main"), false, {}, at), null); assert.equal(W.answer(id, "M6", one("M6", "main"), true, {}, at), null); assert.equal(W.ballot(id, "owner", at), "still_open"); assert.equal(W.ballot(id, "owner", late), "undecided");
  assert.equal(W.decide(id, "owner", one("M3", "main"), true, "", late), "state", "a no stays a no"); assert.equal(W.decide(id, "owner", one("M2", "main"), false, "", late), "reason"); assert.equal(W.decide(id, "owner", one("M2", "main"), true, "", late), null); assert.equal(W.decide(id, "owner", one("M6", "main"), true, "", late), null);
  assert.equal(W.ballot(id, "owner", late), "too_few", "the board has nobody yet"); for (const r of ["M1", "M5"]) { W.add(id, "owner", "q2", r); W.answer(id, r, one(r, "q2"), true, {}, late); W.decide(id, "owner", one(r, "q2"), true, "", late); } assert.equal(W.ballot(id, "owner", late), null);
  const v = E.votes.get(id)!; assert.deepEqual([v.choices, v.more![0]!.candidates, v.show![0]!.names, v.show![1]!.title], [["Ben", "Dina"], ["Ama", "Eva"], [{ about: "More light" }, {}], "Board"]); assert.equal(W.rounds.get(id)!.names.some((x) => x.by.size > 0), false, "who supported whom is gone"); assert.equal(W.put(id, "M1", "main", "Eva", "", at), "over");
});
test("one supporter is enough where the organiser says so, a person may put themself forward, and somebody listed may still step back", () => {
  const { W, id } = start({ needs: 1, own: false }), at = NOW + DAY; assert.equal(W.put(id, "M1", "main", "Ama", "", at), "own"); assert.equal(W.put(id, "M2", "main", "Ama", "", at), null); const x = W.rounds.get(id)!.names[0]!; assert.equal(W.answer(id, "M1", x.id, true, {}, at), null); assert.equal(W.decide(id, "owner", x.id, true, "", at), null); assert.equal(W.answer(id, "M1", x.id, false, {}, NOW + 30 * DAY), null); assert.equal(W.state(id, x, at), "withdrawn"); assert.equal(W.listed(id, "main").length, 0);
  const again = W.plan(id, "owner", { ...W.rounds.get(id)!.plan, asks_for: ["q2"] }); assert.equal(again, "has_names"); assert.equal(W.stop(id, "owner"), "has_names");
});
