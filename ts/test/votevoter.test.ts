import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { seededRng } from "../src/votecrypto.js";
import type { Contest, LockedContest } from "../src/votecrypto.js";
import { vvEqual, vvGroups, vvLockedWith, vvLook, vvMakeSheet, vvOpenNumber, vvOrder, vvPrint, vvReadTest, vvSeed, vvShareBp, vvSheetPrint, vvWindow } from "../src/votevoter.js";
import { vbAsked, vbContest, vbFewOrMany, vbNumberProblem, vbOnlyProblem, vbSeated, vbShowProblems, vbStanding, vbUnequal } from "../src/voteballot.js";
import type { VvBallot, VvMarks, VvRules } from "../src/votevoter.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/vote-voter.v1.json", import.meta.url), "utf8")) as {
  looks: { ballot: VvBallot; marks: VvMarks; rules: VvRules; expect: unknown }[]; names: string[]; orders: { seed: string; expect: number[] }[]; windows: { a: [number | null, number | null, number, number | null, string[], string | null]; expect: string }[]; key: string; vote_id: string; contests: Contest[]; seed: string; print: string;
  ballot: { contest: string; cts: [string, string][] }[]; read: number[][]; sheet: { seed: string; id: string; paper: { code: string; check: string }[]; prints: string[]; sealed: string[] }; groups: { counts: Record<string, number>; expect: [Record<string, number>, number] }[]; talk: Record<string, string[]>; shares: [number, number, number][] };
const h = BigInt("0x" + V.key), one = V.contests[0]!;
test("the device and the reference agree on marks, order, times, groups, sides and shares", () => {
  for (const c of V.looks) assert.deepEqual(vvLook(c.ballot, 3, c.marks, c.rules), c.expect, JSON.stringify(c)); for (const o of V.orders) assert.deepEqual(vvOrder(V.names, o.seed), o.expect);
  for (const w of V.windows) assert.equal(vvWindow(...w.a), w.expect); for (const g of V.groups) assert.deepEqual([vvGroups(g.counts).shown, vvGroups(g.counts).hidden], g.expect); assert.deepEqual(vvEqual({ for: ["1", "2", "3", "4"], against: ["5", "6"] }, "7"), V.talk); for (const [c, n, x] of V.shares) assert.equal(vvShareBp(c, n), x);
});
test("a ballot locked with one seed is the same everywhere, and a second device reads what was really locked", () => {
  const b = vvLockedWith(V.seed, h, V.vote_id, V.contests, [[0, 1, 0], [0, 0, 0]]); assert.equal(vvPrint(b), V.print);
  const sent = V.ballot.map((c) => ({ contest: c.contest, cts: c.cts.map((ct) => ct.map((x) => BigInt("0x" + x))), proofs: [], total_proof: [] })) as unknown as LockedContest[];
  assert.deepEqual(vvReadTest(V.seed, h, V.contests, sent), V.read); assert.equal(vvReadTest("another seed", h, V.contests, sent), null); assert.equal(vvReadTest(V.seed, h, [one], sent), null); assert.notEqual(vvSeed(), vvSeed()); assert.equal(vvSeed().length, 64);
});
test("a code sheet is the same everywhere, and its check number opens only with its own code", () => {
  const s = vvMakeSheet(h, V.vote_id, one, V.sheet.id, seededRng(V.sheet.seed)); assert.deepEqual(s.paper.map((p) => [p.code, p.check]), V.sheet.paper.map((p) => [p.code, p.check])); assert.deepEqual(s.rows.map((r) => r.print), V.sheet.prints); assert.deepEqual(s.rows.map((r) => r.sealed), V.sheet.sealed);
  for (const p of s.paper) { const row = s.rows.find((r) => r.print === vvSheetPrint(V.vote_id, V.sheet.id, p.code.toLowerCase()))!; assert.equal(vvOpenNumber(V.vote_id, V.sheet.id, p.code, row.sealed), p.check); }
});

test("the device and the reference agree on several questions, how many may be chosen, and what stands beside the names", () => {
  const B = (V as unknown as { ballots: any }).ballots; for (const x of B.numbers) assert.equal(vbNumberProblem(x.q), x.why, JSON.stringify(x.q)); for (const x of B.contests) assert.deepEqual(vbContest(x.q, "q2"), x.expect); for (const [o, g, e, p] of B.only) { const qs = [{ id: "main", only: o[0] }, { id: "q2", only: o[1] }]; assert.deepEqual(vbAsked(qs, g).map((q) => q.id), e); assert.deepEqual(vbOnlyProblem(qs, [...Array(6).fill("North"), ...Array(3).fill("south "), null]), p); } for (const [p, n, e] of B.seated) assert.deepEqual(vbSeated(p, n), e);
  for (const [w, k, m] of [["fine", 120, 50], ["long", 121, 1], ["many", 3, 51]] as const) assert.deepEqual(vbShowProblems([{ names: [{ people: Array(m).fill("x".repeat(k)) }] }], [{ candidates: ["L"] }]), B.people.find((x: [string]) => x[0] === w)[1]);
  for (const x of B.many) assert.equal(vbFewOrMany(x.q, x.n), x.expect);
  for (const x of B.shows) { assert.deepEqual(vbShowProblems(x.show, B.two), x.problems); assert.equal(vbUnequal(x.show, B.two), x.unequal); } for (const x of B.standing) assert.deepEqual(vbStanding(B.names, x.way ?? undefined, "a", vvOrder), x.expect);
});
