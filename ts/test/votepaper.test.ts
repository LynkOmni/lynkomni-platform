/** Paper ballots on the scanning table (build section 13): ts/src/votepaper.ts against core/vote_paper.py, and its screens. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VoteBooth } from "../src/votebooth.js";
import { LivePaperTable, pbDraw, pbFigures, pbNumber, pbRead, pbSettle } from "../src/votepaper.js";
import type { PbSay } from "../src/votepaper.js";
import type { VvBallot, VvMarks } from "../src/votevoter.js";
import type { VsLook } from "../src/votestationview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/vote-paper.v1.json", import.meta.url), "utf8")) as { reads: { a: [VvBallot, number, VvMarks, number]; blank: boolean; expect: unknown }[]; settles: { says: PbSay[]; expect: unknown }[]; figures: { a: [number, number, number, number]; expect: unknown }[]; draws: { seed: string; papers: number; expect: string[] }[]; numbers: [string, string | null][] };
const L: VsLook = { t: (k, v = {}) => [k, ...Object.values(v)].join(" "), esc: (s) => s, icon: () => "", num: String, pct: String, time: String, clock: String };
const booth = (): VoteBooth => new VoteBooth({ now: () => 1, pick: () => 7, draw: () => undefined, emit: () => assert.fail("the table writes no event by itself") }, "Hall");

test("the same answers as the cloud", () => {
  for (const c of V.reads) assert.deepEqual(pbRead(...c.a, { blank: c.blank }), c.expect, JSON.stringify(c)); for (const c of V.settles) assert.deepEqual(pbSettle(c.says), c.expect, JSON.stringify(c)); for (const c of V.figures) assert.deepEqual(pbFigures(...c.a), c.expect);
  for (const c of V.draws) assert.deepEqual(pbDraw(c.seed, Array.from({ length: c.papers }, (_, i) => `N|${i + 1}`)), c.expect); for (const [x, y] of V.numbers) assert.equal(pbNumber(x), y);
});
test("a pile: two people for the unsure paper, and never a choice on the screen after it", () => {
  const B = booth(); B.paperSample("paper"); let h = B.paperHtml(L); assert.match(h, /pb_missing<\/dt><dd>6/);                    // 7 given, 1 back
  B.paperInput("pb:count", "0"); B.paperAct("pb:start"); assert.match(B.paperHtml(L), /pb-count/); B.paperInput("pb:count", "6"); B.paperAct("pb:start"); assert.match(B.paperHtml(L), /pb_paper 1 6/); B.paperAct("pb:run"); h = B.paperHtml(L); assert.match(h, /pb_paper 3 6/); assert.match(h, /pb_first/);
  B.paperAct("pb:say"); assert.match(B.paperHtml(L), /pb_first/, "nothing picked, nothing said"); B.paperAct("pb:pick:too_many"); B.paperAct("pb:say"); B.paperAct("pb:pick:0"); B.paperAct("pb:say"); assert.match(B.paperHtml(L), /pb_not_agree/); B.paperAct("pb:pick:too_many"); B.paperAct("pb:say");
  h = B.paperHtml(L); assert.match(h, /pb_done 6/); assert.match(h, /pb_counted<\/dt><dd>5/); assert.match(h, /vs_aside<\/dt><dd>1/); assert.match(h, /pb_missing<\/dt><dd>0/); assert.ok(!/Lee|Mora|Okoro/.test(h));
});
test("a pile counted wrongly by hand is done again", () => { const B = booth(); B.paperSample("paper-differs"); assert.match(B.paperHtml(L), /pb_differs 7 6/); B.paperAct("pb:redo"); assert.match(B.paperHtml(L), /pb_missing<\/dt><dd>6/); });
test("the check by hand: five papers agree; one that differs brings the whole pile and holds the result", () => {
  const B = booth(); B.paperSample("paper-all"); assert.match(B.paperHtml(L), /pb_all_same 5/); B.paperSample("paper-wrong"); assert.match(B.paperHtml(L), /pb_wrong_how/); B.paperSample("paper-number"); assert.match(B.paperHtml(L), /pb-number/);
});
test("the public number is thrown once, and a drawn paper needs two different people", () => {
  const T = new LivePaperTable("choose", 2, { blank: false }, { scan: (() => { let n = 0; return () => (n++ < 1 ? { marks: [0], sure: 99 } : null); })(), lock: (v) => JSON.stringify(v), opens: (l) => JSON.parse(l) as number[] }); T.given = 1;
  assert.equal(T.start(1), null); assert.equal(T.start(1), "open"); T.run(9); assert.equal(T.pile()!.state, "done"); assert.ok(T.throwNumber("12345678")); assert.ok(!T.throwNumber("87654321")); const say = (who: string): PbSay => ({ who, values: [1, 0], aside: null });
  assert.equal(T.hand("1|1", [say("a"), say("a")]), null); assert.equal(T.hand("1|9", [say("a"), say("b")]), null); assert.equal(T.hand("1|1", [say("a"), say("b")]), true); assert.deepEqual(T.todo(), []);
});
