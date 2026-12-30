import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { atcAnswerNo, atcCard, atcFixNo, atcMark, atcRuleWrong, atcSpan, atcState } from "../src/attendrules.js";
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
