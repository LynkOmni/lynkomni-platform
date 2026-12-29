/** What a business brings and sets itself, on the page (EVERY OPTION piece 3): the same cases as core/ad_own.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../src/adown.js";

const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/ad-own.v1.json`, "utf8")) as Record<string, any[]>;
test("the page and the cloud agree on every shared case", () => {
  const F: Record<string, (...a: any[]) => unknown> = { pick: A.adPick, rule: A.adPickWrong, goods: A.adGoodsFile, sales: A.adSalesFile, stock: A.adStock, made: A.adMade, figure: A.adMadeWrong, bill: A.adBillWrong };
  for (const [k, f] of Object.entries(F)) { assert.ok(V[k]!.length > 2, k); for (const [a, out] of V[k]!) assert.deepEqual(f(...a), out, `${k} ${JSON.stringify(a).slice(0, 300)}`); }
});
