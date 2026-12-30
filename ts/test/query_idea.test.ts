/** Keyword ideas from pages that were read, groups with their searches and what is inside them, names in a search, and the first three places. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { qyGroupsBy, qyHostName, qyIdeasBy, qyNameIn, qyPageIdeas, qyTopThree } from "../src/queryidea.js";

const P = [{ address: "a", title: "Rye bread in Kigali | Ama's Bread", heads: ["Our rye bread"], lang: "en" }, { address: "b", title: "Birthday cakes | Ama's Bread", heads: ["Birthday cakes for children"], lang: "en" }, { address: "c", title: "Pain de seigle | Ama's Bread", heads: ["Le pain de seigle et les prix"], lang: "fr" }];
test("ideas come from titles and headings, each with its pages and language, never the website's own name or small words", () => {
  const l = qyPageIdeas(P), of = (w: string) => l.find((x) => x.word === w); assert.deepEqual(of("pain de seigle")?.langs, ["fr"]); assert.deepEqual(of("birthday cakes for children")?.pages, ["b"]); assert.ok(of("rye bread in kigali"));
  assert.ok(!l.some((x) => /ama/.test(x.word)), "the name at the end of every title"); assert.ok(!l.some((x) => /^(our|le|les|for|in) | (for|et|les|in|de)$/.test(x.word))); assert.ok(!of("birthday"), "a piece of a longer idea from the same page");
  const two = qyPageIdeas([{ address: "a", title: "rye bread", heads: [] }, { address: "b", title: "fresh rye bread", heads: [] }]); assert.deepEqual(two[0], { word: "rye bread", pages: ["a", "b"], langs: ["en"], points: 8 }); // title 3 + 1 for more than one word, twice
  assert.ok(qyPageIdeas([{ address: "z", title: "东京面包店", heads: [], lang: "zh" }]).length > 0); assert.deepEqual(qyPageIdeas([]), []);
});
test("all words in any order, and what stands beside a word, from two websites at least", () => {
  const T = [{ site: "a", text: "bread made of rye . opening hours" }, { site: "b", text: "Bread made of rye . Opening hours" }, { site: "c", text: "bread for rye fans" }];
  assert.deepEqual(qyIdeasBy("all", "rye bread", T), [{ word: "bread made of rye", sites: 2 }]); assert.deepEqual(qyIdeasBy("near", "rye", T), [{ word: "opening hours", sites: 2 }]); assert.deepEqual(qyIdeasBy("all", " ", T), []);
});
test("a name in a search is the own one, a rival's, or none", () => {
  const N = (w: string) => qyNameIn(w, [qyHostName("www.amas-bread.example"), "Ama's"], [qyHostName("good-oven.example")]);
  assert.deepEqual([N("amasbread kigali"), N("amas bread"), N("good oven prices"), N("goodoven"), N("good bread oven"), N("rye bread")], ["mine", "mine", "rival", "rival", "none", "none"]);
});
test("groups by their searches together, with the smaller ones inside; words without a figure are not counted", () => {
  const w = (word: string, n: number | null) => ({ word, low: n, high: n }), l = [w("rye bread kigali", 10), w("rye bread price", 20), w("white bread", null), w("birthday cake", 500), w("wedding cake", 100), w("carrot cake", 1)];
  const big = qyGroupsBy(l, "most"); assert.deepEqual(big.map((x) => [x.term, x.low, x.known]), [["cake", 601, 3], ["bread", 30, 2]]); assert.deepEqual(big[1]!.inside, [{ term: "rye", words: ["rye bread kigali", "rye bread price"] }]); assert.deepEqual(qyGroupsBy(l, "az").map((x) => x.term), ["bread", "cake"]);
});
test("the first three places by the own words' real clicks, and nothing from one word alone", () => {
  // 1,000 to 2,000 searches; own words there are clicked 10 % and 25 % of the time: 100 to 500
  const own = [{ place_x10: 12, click_bp: 1000 }, { place_x10: 30, click_bp: 2500 }, { place_x10: 31, click_bp: 9000 }, { place_x10: 0, click_bp: 9000 }];
  assert.deepEqual(qyTopThree([{ low: 400, high: 900 }, { low: 600, high: 1100 }], own), { low: 100, high: 500 }); assert.equal(qyTopThree([{ low: 1, high: 1 }], own.slice(0, 1)), null); assert.equal(qyTopThree([], own), null);
});
