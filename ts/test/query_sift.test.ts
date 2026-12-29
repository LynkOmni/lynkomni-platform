import { test } from "node:test";
import assert from "node:assert/strict";
import { qyAllLands, qyBeside, qyCommas, qyOrder, qyPlaceList, qySift, qyStepOf, qySums, qyCount, qyWay, qyWeeks, type QyPath, type QySiftRow } from "../src/querysift.js";

const row = (word: string, low: number | null, high = low, more: Partial<QySiftRow> = {}): QySiftRow => ({ word, low, high, hard: null, want: null, price: 0, tags: [], ...more });
const R = [row("rye bread", 2_000, 2_400, { price: 80, want: "buy", hard: { score: 63, level: "middle" }, tags: ["Loaves"] }), row("bread kigali", 8_000), row("birthday cake kigali", 900, 900, { price: 250, hard: { score: 20, level: "easy" } }), row("free bread recipe", null)];
const names = (l: QySiftRow[]): string[] => l.map((x) => x.word);

test("filters: a word without a figure never passes a filter on that figure", () => {
  assert.deepEqual(names(qySift(R, { low: 2_200 })), ["rye bread", "bread kigali"], "a range that reaches the number passes"); assert.deepEqual(names(qySift(R, { high: 2_000 })), ["rye bread", "birthday cake kigali"]);
  assert.deepEqual(names(qySift(R, { from: 80, to: 200 })), ["rye bread"]); assert.deepEqual(names(qySift(R, { to: 300 })), ["rye bread", "birthday cake kigali"]); assert.deepEqual(names(qySift(R, { level: "easy" })), ["birthday cake kigali"]); assert.deepEqual(names(qySift(R, { want: "buy", tag: "Loaves" })), ["rye bread"]);
  assert.deepEqual(names(qySift(R, { has: ["cake", "rye"] })), ["rye bread", "birthday cake kigali"]); assert.deepEqual(names(qySift(R, { has: ["bread"], not: ["free", "kigali"] })), ["rye bread"]); assert.deepEqual(names(qySift(R, { size: 3 })), ["birthday cake kigali", "free bread recipe"]); assert.equal(qySift(R, {}).length, 4);
});
test("order: what is not known stands last, whichever way", () => {
  assert.deepEqual(names(qyOrder(R, "most")), ["bread kigali", "rye bread", "birthday cake kigali", "free bread recipe"]); assert.deepEqual(names(qyOrder(R, "least")), ["birthday cake kigali", "rye bread", "bread kigali", "free bread recipe"]);
  assert.deepEqual(names(qyOrder(R, "tough")).slice(0, 2), ["rye bread", "birthday cake kigali"]); assert.deepEqual(names(qyOrder(R, "cheap")), ["rye bread", "birthday cake kigali", "bread kigali", "free bread recipe"]); assert.equal(names(qyOrder(R, "dear"))[0], "birthday cake kigali"); assert.equal(names(qyOrder(R, "az"))[0], "birthday cake kigali");
});
test("totals, all countries, and typed numbers", () => {
  assert.deepEqual(qySums(R), { words: 4, known: 3, low: 10_900, high: 11_300, hard: 42 });   // 2000 + 8000 + 900; 2400 + 8000 + 900; (63 + 20) / 2 = 41.5
  const f = (value: number, country?: string, source = "planner_file") => ({ value, day: "2026-12-01", source, ...(country ? { country } : {}) }) as never;
  assert.deepEqual(qyAllLands([f(9_000), f(40, "KE"), f(700, "RW"), f(900, "RW")]), { low: 740, high: 940, lands: [{ country: "RW", low: 700, high: 900 }, { country: "KE", low: 40, high: 40 }] }, "what names no country is not counted twice"); assert.equal(qyAllLands([f(5)]), null);
  assert.deepEqual([qyCount(""), qyCount("1,200"), qyCount("٥٠٠"), qyCount("many")], [null, 1_200, 500, undefined]); assert.deepEqual(qyCommas("Rye, cake،خبز\nrye"), ["rye", "cake", "خبز"]);
});
test("places: averages, ways, steps and who stands beside", () => {
  const p: QyPath = { days: ["d1", "d2"], rows: { a: [30, 14], b: [0, 105], c: [250, 0] } };
  assert.deepEqual(qyWeeks(p, ["a", "b", "c"], [3, 10, 20]), [{ day: "d1", average: 140, seen: 2, firsts: [1, 1, 1] }, { day: "d2", average: 60, seen: 2, firsts: [1, 1, 2] }]);   // (30 + 250) / 2; (14 + 105) / 2 = 59.5; 10.5 is place 11
  assert.equal(qyWeeks(p, ["z"], [3])[0]!.average, null); assert.deepEqual([[14, 30], [30, 14], [20, 20], [0, 0], [105, 0], [0, 250]].map(([now, before]) => qyWay({ now: now!, before: before! })), ["rose", "fell", "same", null, "rose", "fell"]);
  assert.deepEqual([14, 105, 0, 990].map((x) => qyStepOf(x, [3, 10, 20, 50])), [0, 2, 5, 4]); const l = [{ word: "a", now: 14, before: 30 }, { word: "b", now: 105, before: 0 }, { word: "c", now: 0, before: 250 }];
  assert.deepEqual([qyPlaceList(l, "best"), qyPlaceList(l, "rise"), qyPlaceList(l, "fall")].map((x) => x.map((y) => y.word).join("")), ["abc", "bac", "cab"]);
  assert.deepEqual(qyBeside([{ word: "a", sites: ["x.example", "me.example"] }, { word: "b", sites: ["x.example", "y.example"] }, { word: "a", sites: ["y.example", "x.example"] }], new Set(["me.example"]), 2), [{ site: "x.example", words: ["a", "b"] }, { site: "y.example", words: ["a", "b"] }]);
});
