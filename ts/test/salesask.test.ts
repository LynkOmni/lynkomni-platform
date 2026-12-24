import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { salesAnswer, saMatch } from "../src/salesask.js";
import type { SaAnswer, SaSales, SaWords } from "../src/salesask.js";

const vec = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/sales-ask.v1.json`, "utf8")) as
  { sales: SaSales; words: Record<string, SaWords[]>; cases: { lang: string; question: string; people: number | null; places: number | null; out: SaAnswer }[] };

test("product questions are matched as the Python reference matches them", () => {
  assert.ok(vec.cases.length >= 20);
  for (const c of vec.cases) assert.deepEqual(salesAnswer(vec.sales, vec.words[c.lang]!, c.question, c.people, c.places), c.out, `${c.lang}: ${c.question}`);
});

test("a name that begins another name is not mistaken for it, and two products are never guessed between", () => {
  const w = vec.words["en"]!;
  assert.equal(saMatch(w, "LynkAcademy for our school"), "lynkacademy");
  assert.equal(saMatch(w, "LynkAcc or LynkInv?"), null);
  assert.equal(saMatch(w, ""), null);
});
