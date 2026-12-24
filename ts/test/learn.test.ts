/** Learn this screen: a lesson made from the screen itself (ACADEMY UPDATE 78.10). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { lnAct, lnChoices, lnHtml, lnLesson, lnPoint } from "../src/learn.js";
import type { ExLine } from "../src/explain.js";

const t = (k: string): string => k, esc = (s: string): string => s.replace(/</g, "&lt;");
const line = (at: number, label: string, off = "", kind: "press" | "fill" = "press"): ExLine => ({ at, label, act: "a", off, kind, more: 0 });
const lines = [line(0, "Search", "", "fill"), line(1, "Pay", "Add an item first"), ...[2, 3, 4, 5, 6, 7].map((i) => line(i, `B${i}`))];

test("the service, six parts that work now, two questions, the end", () => {
  const l = lnLesson("LynkPOS", lines, t);
  assert.deepEqual(l.steps.map((s) => s.kind), ["start", "part", "part", "part", "part", "part", "part", "name", "paid", "end"]);
  assert.deepEqual(l.steps.flatMap((s) => (s.kind === "part" ? [s.line.at] : [])), [0, 2, 3, 4, 5, 6]);      // Pay cannot be used now, so it is left out
  assert.deepEqual(lnLesson("LynkOmni", [], t).steps.map((s) => s.kind), ["start", "paid", "end"]);            // no service of its own and nothing to press
});
test("a question waits for its answer, once, and nothing is scored", () => {
  let l = lnLesson("LynkPOS", [line(0, "Pay")], t);
  l = lnAct(lnAct(l, "next"), "next"); assert.equal(l.steps[l.at]!.kind, "name"); assert.equal(lnAct(l, "next").at, 2);
  const right = lnChoices("LynkPOS", t)!.right, wrong = (right + 1) % 3;
  l = lnAct(l, `pick:${wrong}`); assert.match(lnHtml(l, t, esc), /ln_wrong/); assert.equal(lnAct(l, `pick:${right}`).picked, wrong);
  l = lnAct(l, "next"); assert.equal(l.steps[l.at]!.kind, "paid"); assert.match(lnHtml(lnAct(l, "pick:1"), t, esc), /ln_right/); assert.match(lnHtml(lnAct(l, "pick:0"), t, esc), /ln_wrong/);
  l = lnAct(lnAct(l, "pick:1"), "next"); assert.equal(lnAct(l, "next").at, l.at); assert.equal(lnAct(l, "again").at, 0);
});
test("every service has three different choices, the right one among them, always the same", () => {
  for (const n of ["LynkPOS", "LynkInv", "LynkAcc", "LynkFiles", "LynkHR", "LynkQueue", "LynkBet", "LynkMotion"]) {
    const c = lnChoices(n, t)!; assert.equal(new Set(c.choices).size, 3, n); assert.deepEqual(lnChoices(n, t), c);
  }
  assert.equal(lnChoices("LynkOmni", t), null);
});
test("it points only at the part it speaks about, and a label is written safely", () => {
  const l = lnLesson("LynkPOS", [line(4, "<b>")], t); assert.equal(lnPoint(l), null); assert.equal(lnPoint(lnAct(l, "next")), 4);
  assert.match(lnHtml(lnAct(l, "next"), t, esc), /&lt;b>/); assert.doesNotMatch(lnHtml(l, t, esc), /learn:back/);
});
