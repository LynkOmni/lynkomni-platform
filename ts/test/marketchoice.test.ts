import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chCard, chChartProblem, chExchange, chFit, chInOrder, chMeasured, chProblem, chRows } from "../src/marketchoice.js";
import { mkCounts, mkFind } from "../src/market.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).choices, G = V.group;
const by = (id: string) => G.find((x: { id: string }) => x.id === id);

test("choices, charts, fit and exchange agree with the cloud", () => {
  for (const c of V.rows) assert.deepEqual(chRows(G, by(c.here)), c.out, c.here);
  for (const c of V.card) assert.deepEqual(chCard(G.filter((x: { id: string }) => c.ids.includes(x.id))), c.out);
  for (const c of V.order) assert.deepEqual(chInOrder(c.in), c.out);
  for (const c of V.problems) assert.deepEqual(chProblem(c.kinds, c.picks), c.out);
  for (const c of V.charts) assert.deepEqual(chChartProblem(c.chart, ["M", "L"]), c.out);
  for (const c of V.measured) assert.equal(chMeasured(c.mm, c.unit), c.out);
  for (const c of V.fit) assert.equal(chFit(c.counts), c.out);
  for (const c of V.exchange) assert.equal(chExchange(by("a"), c.paid, by(c.to), c.qty_milli, c.free), c.out, c.to);
});
test("the finding shows an item with choices once, as its best match", () => {
  assert.deepEqual(mkFind(G, "", { currency: "KES" }, "price_low").ids, ["d"]); assert.deepEqual(mkFind(G, "", { currency: "KES" }, "price_high").ids, ["e"]); assert.equal(mkCounts(G)["fashion"], 1);
});
