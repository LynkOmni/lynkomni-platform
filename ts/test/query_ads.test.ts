/** Planning ads: lowest and highest price of a click and competition from the own file, what more money brings, ad groups, the months to come. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { qyFindTable, qyReadTable } from "../src/queryfile.js";
import { qyReadHistory } from "../src/queryhist.js";
import { qyAdGroups, qyAhead, qyKeptOut, qySpend } from "../src/querywords.js";

const FILE = "Keyword Stats\nKeyword\tCurrency\tAvg. monthly searches\tCompetition\tCompetition (indexed value)\tTop of page bid (low range)\tTop of page bid (high range)\tSearches: Jan 2025\tSearches: Feb 2025\nbread kigali\tUSD\t1,300\tLow\t12\t0.20\t0.80\t1,000\t1,600\nrye bread\tUSD\t90\tHigh\t88\t\t1.10\t80\t100\ncake\tUSD\t50\t\t\t\t\t40\t60";
test("the Google file gives both prices, how many advertise and its months", () => {
  const T = qyFindTable(FILE)!, r = qyReadTable(T); assert.deepEqual([...r.good], [["bread kigali", 1300], ["rye bread", 90], ["cake", 50]]);
  assert.deepEqual([...r.prices], [["bread kigali", 80], ["rye bread", 110]]); assert.deepEqual([...r.bids], [["bread kigali", { low: 20, comp: 1 }], ["rye bread", { comp: 3 }]]);
  const h = qyReadHistory([T.head, ...T.rows.map((x) => x.cells)], "searches")!; assert.equal(h.rows.length, 6); assert.deepEqual(h.rows[1], { word: "bread kigali", country: "", day: "2025-02-01", value: 1600 });
});
test("more money buys dearer clicks until none are left", () => {
  // 1,000 searches at 4 % = 40 clicks at 50 = 2,000; 500 at 10 % = 50 clicks at 100 = 5,000; all clicks cost 7,000
  const s = qySpend([{ word: "a", searches: 1000, click_bp: 400, price: 50 }, { word: "b", searches: 500, click_bp: 1000, price: 100 }], 1000, 2000);
  assert.equal(s.enough, 7000); // 1,000 buys 20; 2,000 buys 40 at 50; 3,000: 10 more at 100; 4,000: 60; 6,000: 80; 10,000: 90
  assert.deepEqual(s.steps, [{ budget: 1000, clicks: 20, orders: 2, next: null }, { budget: 2000, clicks: 40, orders: 4, next: 50 }, { budget: 3000, clicks: 50, orders: 5, next: 100 }, { budget: 4000, clicks: 60, orders: 6, next: 100 }, { budget: 6000, clicks: 80, orders: 8, next: 100 }, { budget: 10000, clicks: 90, orders: 9, next: 100 }]);
});
test("words that share a term go into one ad group and unwanted ones into none", () => {
  assert.deepEqual([qyKeptOut("freedom bread", ["free"]), qyKeptOut("Bread for free", ["free"]), qyKeptOut("bread rye", ["rye bread"]), qyKeptOut("面包免费", ["免费"])], [false, true, false, true]);
  const g = qyAdGroups(["rye bread", "fresh bread", "free bread", "birthday cake", "wedding cake", "opening hours"], ["free"]);
  assert.deepEqual(g.map((x) => [x.name, [...x.words].sort()]).sort(), [["", ["opening hours"]], ["bread", ["fresh bread", "rye bread"]], ["cake", ["birthday cake", "wedding cake"]]]);
});
test("the coming months say how wrong the last try was, and nothing on too little", () => {
  const m = (n: number, f: (i: number) => number): { month: string; n: number }[] => Array.from({ length: n }, (_, i) => ({ month: `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, n: f(i) }));
  assert.equal(qyAhead(m(14, () => 100)), null);
  // fifteen months: 100 each in the first year, then 150: base 100 x 450/300 = 150; not tried yet, so 20 % each way
  assert.deepEqual(qyAhead(m(15, (i) => (i < 12 ? 100 : 150))), { rows: [{ month: "2025-04", low: 120, high: 180 }, { month: "2025-05", low: 120, high: 180 }, { month: "2025-06", low: 120, high: 180 }], wrong_pct: null });
  // eighteen: always 100, so the try was right and the range is the least, 5 %
  assert.deepEqual(qyAhead(m(18, () => 100)), { rows: [{ month: "2025-07", low: 95, high: 105 }, { month: "2025-08", low: 95, high: 105 }, { month: "2025-09", low: 95, high: 105 }], wrong_pct: 0 });
  // the last three jumped to 200 after the try said 100: wrong by half; 100 x 600/300 = 200, 50 % each way
  assert.deepEqual(qyAhead(m(18, (i) => (i > 14 ? 200 : 100)))!.rows[0], { month: "2025-07", low: 100, high: 300 }); assert.equal(qyAhead([...m(18, () => 100)].filter((_, i) => i !== 16)), null);
});
