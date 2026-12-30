import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { atcAnswerNo, atcCard, atcFixNo, atcMark, atcRuleWrong, atcSpan, atcState } from "../src/attendrules.js";
import * as P from "../src/attendplan.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/attend-rules.v1.json", import.meta.url) as unknown as string, "utf8"));
test("the twins agree on every case", () => {
  for (const [a, w] of V.rule) assert.deepEqual(atcRuleWrong(a), w, JSON.stringify(a));
  for (const [r, u, d, w] of V.card) assert.deepEqual(atcCard(r, u, d), w); for (const [r, u, d, w] of V.mark) assert.equal(atcMark(r, u, d), w);
  for (const [a, w] of V.state) assert.equal(atcState(...(a as [string, null, null])), w); for (const [a, w] of V.answer) assert.equal(atcAnswerNo(...(a as [string, string, boolean, number, number, number])), w);
  for (const [a, w] of V.fix) assert.equal(atcFixNo(...(a as [number, number, [], number, string])), w, JSON.stringify(a)); for (const [s, d, w] of V.span) assert.deepEqual(atcSpan(s, d), w);
});
test("rounding never takes time from a person, and a meal never brings a day under the length it starts from", () => {
  const c = atcCard([{ id: "a", day: 1, in: 487, out: 1027 }], { step: 15, meal: { after: 360, minutes: 30 } });
  assert.equal(c.exact, 510); assert.equal(c.counted, 510);
  assert.equal(atcCard([{ id: "a", day: 1, in: 488, out: 1027 }], { step: 15 }).counted, 539);                              // rounded 495 to 1020 = 525: the exact 539 count
  assert.equal(atcCard([{ id: "a", day: 1, in: 480, out: 850 }], { meal: { after: 360, minutes: 30 } }).exact, 360);        // 370 minutes: only 10 are taken off
});
test("the plan's twins agree on every case", () => {
  const X = V.plan;
  for (const [a, w] of X.shift) assert.deepEqual(P.aplnShiftWrong(a), w); for (const [a, s, w] of X.pattern) assert.deepEqual(P.aplnPatternWrong(a, s), w, JSON.stringify(a)); for (const [a, w] of X.day) assert.deepEqual(P.aplnDay(...(a as [null, {}, number])), w, JSON.stringify(a));
  for (const [r, s, w] of X.rest) assert.deepEqual(P.aplnRestShort(r, s), w); for (const [a, w] of X.need) assert.deepEqual(P.aplnNeedWrong(a), w); for (const [a, w] of X.cover) assert.deepEqual(P.aplnCover(...(a as [[], []])), w); for (const [l, o, w] of X.leave) assert.equal(P.aplnLeaveWrong(l, o), w);
  for (const [l, m, a, b, w] of X.over) assert.deepEqual(P.aplnOver(l, m, a, b), w); for (const [h, t, w] of X.hand) assert.equal(P.aplnHandWrong(h, t), w); for (const [a, w] of X.after) assert.equal(P.aplnAfter(...(a as [{}, [], string, null, number])), w, JSON.stringify(a));
});
