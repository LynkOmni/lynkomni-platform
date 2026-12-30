/** WARNING: ts/src/violations.ts agrees with core/violations.py on every shared case. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voCounts, voForService, voInForce, voLessonOk, voLifted, voMayAppeal, voMayChoose, voMoreTime, voNewStartFrom, voPropose, voStanding } from "../src/violations.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/violations.v1.json", import.meta.url), "utf8")), D = 1440;
test("the proposed step is the same in both languages", () => { assert.ok(V.proposes.length > 1000); for (const c of V.proposes) assert.deepEqual(voPropose(c.in), c.out, JSON.stringify(c.in)); });
test("what is in force, what counts, the standing and the lesson", () => {
  for (const c of V.forces) { assert.equal(voInForce(c.mark, c.at, c.lifted), c.in_force); assert.equal(voCounts(c.mark, c.at), c.counts); assert.equal(voStanding([c.mark], c.at), c.standing);
    assert.deepEqual([null, c.at - 364 * D, c.at - 365 * D].map((x) => voLessonOk(c.mark, c.at, x)), c.lesson); }
});
test("appeals, a missed time, a chosen step, more time and a new start", () => {
  for (const c of V.appeals) assert.equal(voMayAppeal(c.stage, V.at - c.ago * D, V.at), c.out);
  for (const c of V.lifts) assert.equal(voLifted(c.violation, c.step, V.at - c.hours * 60, c.answered, V.at), c.out);
  for (const c of V.choices) assert.equal(voMayChoose(c.proposed, c.chosen, c.lead, c.reason), c.out);
  for (const c of V.starts) assert.equal(voNewStartFrom(c.violation, V.at, c.refused === null ? null : V.at + c.refused * D), c.out);
  for (const c of V.times) assert.equal(voMoreTime(c.violation, c.asked, V.at), c.out);
  for (const [s, v] of Object.entries(V.services)) assert.deepEqual(voForService(s as never), v);
});
