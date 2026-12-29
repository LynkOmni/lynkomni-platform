import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mpoOrders } from "../src/marketpayouts.js";
import { mkStanding } from "../src/market.js";
import { mitChanged, mitChangeProblem, mitProblems, mitRows } from "../src/marketitems.js";

const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).items;
test("the shop's items follow the cloud's rules", () => {
  for (const c of V.one) assert.deepEqual(mitProblems(c.item), c.out, JSON.stringify(c.item).slice(0, 80)); assert.deepEqual(mitRows(V.rows.rows), V.rows.out);
  for (const c of V.changes) { assert.equal(mitChangeProblem(c.change), c.why, JSON.stringify(c.change)); if (!c.why) assert.deepEqual(V.goods.map((x: any) => mitChanged(x, c.change)), c.out); }
});
test("how the shop is doing says nothing while there are too few orders", () => { for (const c of (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).standing) assert.deepEqual(mkStanding(c.orders), c.out); });
test("a payout leads to its orders and adds up exactly", () => { for (const c of (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).payouts) { assert.deepEqual(mpoOrders(c.payouts, c.lines, c.orders), c.out); for (const p of c.out.payouts) assert.equal(p.rows.reduce((a: number, r: any) => a + r.left, p.other), p.amount); } });
