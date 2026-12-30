import assert from "node:assert/strict";
import { test } from "node:test";
import { seededRng } from "../src/votecrypto.js";
import { LiveElections, VO_METHODS } from "../src/voteorg.js";
import type { VgSetup } from "../src/voteorg.js";
import { vgAnswer } from "../src/voteorgview.js";
import { VOTE } from "../src/vote.generated.js";
import { VS_EXAMPLES, vsCopy, vsExample, vsRead, vsSecond, vsVoters } from "../src/votestart.js";

const NOW = 1_800_000_000, DAY = 86400, t = (k: string): string => k;
const S = (x: Partial<VgSetup> = {}): VgSetup => ({ title: "Chair 2027", method: "plurality", choices: ["Ama", "Bola", "Chidi"], seats: 1, blank: false, again: false, pressure: false, majority: "simple", quorum_bp: 5000, opens: NOW, closes: NOW + 2 * DAY, phones: false, ...x });
/** A whole vote from its setup to the count. weights: what each voter holds. */
const run = (E: LiveElections, s: VgSetup, votes: number[][], weights: number[] = []): string => {
  const r = E.create("owner", "Olga", s), id = "id" in r ? r.id : ""; assert.deepEqual(E.addVoters(id, "owner", votes.map((_, i) => ({ ref: `M${i + 1}`, name: `Member ${"ABCDEFGHIJ"[i]}`, contact: `m${i}@example.org`, group: "", weight: weights[i] ?? 1 }))), []);
  E.setTrustees(id, "owner", ["R", "S", "T"]); [1, 2, 3].forEach((i) => E.makePart(id, i)); E.lockRoll(id, "owner"); E.test(id, "owner"); assert.equal(E.open(id, "owner", NOW), null); votes.forEach((x, i) => E.sampleVote(id, `M${i + 1}`, x)); E.close(id, "owner", s.closes); E.openPart(id, 1); E.openPart(id, 2); assert.equal(E.count(id), null); return id;
};

test("the voters of a file: every column found by its heading, then by what stands in it, and corrected by hand", () => {
  const f = vsRead("roll.csv", [["Member no", "Full name", "E-mail", "Branch", "Shares"], ["A-1", "Ama Keza", "ama@example.org", "North", "3"], ["A-2", "Ben Uwase", "ben@example.org", "North", ""], ["A-3", "Cy", "+250 788 123 456", "South", "2.5"], ["", "", "", "", ""]])!;
  assert.deepEqual(f.map, { ref: 0, name: 1, contact: 2, group: 3, weight: 4 }); const v = vsVoters(f); assert.deepEqual(v.map((x) => x.weight), [3, 1, NaN]); assert.deepEqual(v[1], { ref: "A-2", name: "Ben Uwase", contact: "ben@example.org", group: "North", weight: 1 }); f.map.group = -1; assert.equal(vsVoters(f)[0]!.group, "");
  // no heading at all: contacts by their shape, names by their letters; numbers are given and skip those in use
  const g = vsRead("x.txt", [["Ama Keza", "ama@example.org"], ["Ben Uwase", "ben@example.org"]])!; assert.deepEqual([g.rows.length, g.map.name, g.map.contact, g.map.ref], [2, 0, 1, -1]); assert.deepEqual(vsVoters(g, new Set(["m1"])).map((x) => x.ref), ["M2", "M3"]);
  assert.equal(vsRead("own", [["Num\u00e9ro", "Nom"], ["7", "Ama"]], { ref: "Num\u00e9ro" })!.map.ref, 0); assert.equal(vsRead("empty.csv", [["", ""]]), null);
});
test("a copy keeps what is asked and the rules, never the voters, the trustees or a result; every example can be set up", () => {
  const E = new LiveElections(seededRng("copy")), id = run(E, S({ more: [{ method: "approval", candidates: ["Park", "Well"], least: 1, most: 2 }], show: [{}, { title: "Works" }] }), [[1, 0, 0], [0, 1, 0], [1, 0, 0]]), v = E.votes.get(id)!, c = vsCopy(v, NOW + 9 * DAY, "Copy"), k = E.create("owner", "Olga", c), n = "id" in k ? E.votes.get(k.id)! : null;
  assert.ok(n); assert.deepEqual([n.roll.length, n.trustees.length, n.result, n.tested, n.state, n.closes - n.opens], [0, 0, null, null, "set_up", 2 * DAY]); assert.deepEqual([n.choices, n.more, n.show], [v.choices, v.more, v.show]); c.more![0]!.candidates.push("Road"); assert.equal(v.more![0]!.candidates.length, 2, "a change of the copy never reaches the old vote");
  for (const x of VS_EXAMPLES) { const e = vsExample(x, t), r = E.create("owner", "Olga", { ...e, opens: NOW, closes: NOW + DAY }); assert.ok("id" in r, x); }
});
test("nobody above half: the first two go to a second vote on the same rules", () => {
  // Ama 2, Bola 2, Chidi 1 of 5: nobody has more than half
  const E = new LiveElections(seededRng("round")), id = run(E, S({ method: "two_round", show: [{ names: [{ about: "a" }, { about: "b" }, { about: "c" }] }] }), [[1, 0, 0], [1, 0, 0], [0, 1, 0], [0, 1, 0], [0, 0, 1]]), v = E.votes.get(id)!; assert.deepEqual([[...v.result!.second_round!].sort(), v.result!.winners], [["Ama", "Bola"], []]);
  const s = vsSecond(v, ["Bola", "Ama"], NOW, "Second"); assert.deepEqual([s.method, s.choices, s.show![0]!.names, s.more], ["plurality", ["Bola", "Ama"], [{ about: "b" }, { about: "a" }], []]);
});
test("shares: a choice is worth what its voter holds, the least turnout counts shares, and only one choice can be marked", () => {
  // 60 + 25 for, 15 against, abstain nobody: 85 of 100 is above two thirds; three people of four took part and hold 100 of 110
  const E = new LiveElections(seededRng("shares")), id = run(E, S({ method: "yes_no", choices: ["yes", "no", "abstain"], majority: "two_thirds", quorum_bp: 9000 }), [[1, 0, 0], [1, 0, 0], [0, 1, 0]], [60, 25, 15]), v = E.votes.get(id)!;
  assert.deepEqual([v.result!.totals, v.result!.passed, E.held(v)], [{ yes: 85, no: 15, abstain: 0 }, true, 100]); assert.equal(E.enough(v), true); assert.deepEqual(E.contests(v, "M1")[0]!.values, [0, 60]);
  const r = E.create("owner", "Olga", S({ method: "approval" })), q = "id" in r ? r.id : ""; E.addVoters(q, "owner", [{ ref: "A", name: "Ama", contact: "a@b.co", group: "", weight: 2 }, { ref: "B", name: "Bola", contact: "b@b.co", group: "", weight: 1 }]); assert.deepEqual(E.look(q, 0).find((x) => x.what === "weight_choose"), { what: "weight_choose", n: 1 });
});
test("every way of counting on the list can be set up, voted and counted, and points and budgets keep their own numbers", () => {
  assert.equal(new Set(VO_METHODS).size, VO_METHODS.length); assert.deepEqual(Object.keys(VOTE.methods).filter((m) => !(VO_METHODS as readonly string[]).includes(m)), ["weighted"], "shares are a vote where people hold several votes");
  for (const m of VO_METHODS) {
    const yes = m === "yes_no", s = S({ method: m, choices: yes ? ["yes", "no", "abstain"] : ["Ama", "Bola", "Chidi"], seats: /^(stv|dhondt|.*sainte.*|largest.*)$/.test(m) ? 2 : 1, points: m === "cumulative" || m === "budget" ? 12 : null, ...(m === "budget" ? { costs: { Ama: 500, Bola: 300, Chidi: 400 }, budget_total: 800 } : {}) });
    const E = new LiveElections(seededRng(m)), votes = [0, 1, 0, 2, 0].map((i) => vgAnswer({ method: m, candidates: s.choices, points: s.points ?? null }, i * 3)), v = E.votes.get(run(E, s, votes))!, R = v.result!; assert.ok(yes ? R.passed !== undefined : R.seats || (R.funded ?? R.winners)!.length, m);
  }
  // three people give 12 points: 8 and 4. Ama 8+8+8 = 24, Bola 4+4+4 = 12; 500 + 300 = 800 is all the money
  const E = new LiveElections(seededRng("money")), v = E.votes.get(run(E, S({ method: "budget", points: 12, costs: { Ama: 500, Bola: 300, Chidi: 400 }, budget_total: 800 }), [[8, 4, 0], [8, 4, 0], [8, 4, 0]]))!; assert.deepEqual([v.result!.totals, v.result!.funded, v.result!.left], [{ Ama: 24, Bola: 12, Chidi: 0 }, ["Ama", "Bola"], 0]);
});
test("a ballot that spends more wishes than allowed is not counted, and the organiser is told how many", () => {
  // 3 + 3 + 3 votes cost 27 of 9 points; Ama 2 + 3 = 5 stays
  const E = new LiveElections(seededRng("wish")), v = E.votes.get(run(E, S({ method: "quadratic" }), [[2, 2, 1], [3, 0, 0], [3, 3, 3]]))!; assert.deepEqual([v.result!.winners, v.result!.refused], [["Ama"], 1]);
});
