/** WARNING in the cloud and in the app: every step of contract/vectors/standing.v1.json (core/standing.py) gives the same answer here, and everybody
 *  sees the same afterwards. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveStanding } from "../src/standinglive.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/standing.v1.json", import.meta.url), "utf8"));
const camel: Record<string, string> = { fix_by: "fixBy", more_time: "moreTime", answer_by: "answerBy" };
const named = (x: Record<string, unknown>) => Object.fromEntries(Object.entries(x).map(([k, v]) => [camel[k] ?? k, v]));
test("the same steps, the same answers, the same things seen", () => {
  let n = 0;
  for (const [k, run] of V.runs.entries()) {
    const s = new LiveStanding(Object.entries(V.staff).map(([id, lead]) => ({ id, lead: lead as boolean })));
    for (const [i, x] of run.entries()) {
      const a = x.args, at = a.at, say = `run ${k} step ${i} ${x.op}`; n++;
      const r = x.op === "found" ? s.found(a) : x.op === "give" ? s.give(a.who, a.id, a.step, a.facts, at, a.reason) : x.op === "second" ? s.second(a.who, a.id, a.yes, at) : x.op === "checked" ? s.checked(a.who, a.id, a.yes, at) : x.op === "put_right" ? s.putRight(a.account, a.id, at)
        : x.op === "more_time" ? s.moreTime(a.account, a.id, at) : x.op === "lesson" ? s.lesson(a.account, a.id, a.passed, at) : x.op === "appeal" ? s.appeal(a.account, a.id, a.text, at) : x.op === "answer" ? s.answer(a.who, a.id, a.yes, "Looked at", at) : x.op === "take_back" ? s.takeBack(a.who, a.id, "Our mistake", at)
        : x.op === "look" ? s.look(a.who, a.id, at) : x.op === "ask_start" ? s.askStart(a.account, at) : s.answerStart(a.who, a.account, a.yes, at);
      assert.equal(r.why ?? "", x.res.why, say); if (x.op === "found") assert.equal(r.id ?? "", x.res.id, say); if (x.op === "answer") assert.deepEqual((r as { again?: string[] }).again ?? [], x.res.again, say);
      for (const [who, e] of Object.entries(x.seen) as [string, { standing: string; stopped: Record<string, string[]>; start_from: number | null }][]) { assert.equal(s.standing(who, x.at), e.standing, say); assert.equal(s.startFrom(who), e.start_from, say); for (const [q, v] of Object.entries(e.stopped)) assert.deepEqual(s.stopped(who, q as never, x.at), v, say); }
      assert.deepEqual(s.mine(x.of, x.at), x.mine.map(named), say); assert.deepEqual(s.queue().map((c) => c.id), x.queue, say); assert.deepEqual(s.late(x.at).map((c) => c.id), x.late, say); for (const [w, ids] of Object.entries(x.appeals)) assert.deepEqual(s.appeals(w).map((c) => c.id), ids, say);
    }
  }
  assert.equal(n, 1400);
});
