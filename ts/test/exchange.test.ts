import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { levelBps, partBps, quote, aboveMidBps, costOut, xcArrives, xcCross, xcNeed, xcReached, xcShares, xcWhy } from "../src/exchange.js";
import { XC_LEVELS } from "../src/exchange.generated.js";

const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/exchange.v1.json`, "utf8"));
const attempt = (f: () => unknown) => { try { return { value: f() }; } catch { return { error: true }; } };

test("levels, parts and the one full price agree with the Python reference (EXCHANGE UPDATE 65)", () => {
  for (const c of V.levels) assert.deepEqual(attempt(() => levelBps(XC_LEVELS, c.v)), c.expect, String(c.v));
  for (const c of V.part) assert.deepEqual(attempt(() => partBps(c.t, XC_LEVELS, c.v)), c.expect, JSON.stringify(c));
  for (const c of V.quote) assert.deepEqual(attempt(() => quote(...(c.a as [number, number, number, number]))), c.expect, JSON.stringify(c.a));
});
test("the distance from the mid-market rate and the cost of money spent agree with the Python reference", () => {
  for (const c of V.mid) assert.deepEqual(attempt(() => aboveMidBps(...(c.a as [number, number, number, number]))), c.expect, JSON.stringify(c.a));
  for (const c of V.cost) assert.deepEqual(attempt(() => costOut(...(c.a as [number, number, number]))), c.expect, JSON.stringify(c.a));
});
test("fees of the way, the least to pay, why this price and worked-out rates agree with the Python reference", () => {
  type Q = [number, number, number, number, number]; const R = V as Record<string, { a: unknown; expect: unknown }[]>;
  for (const c of R.arrives!) assert.deepEqual(attempt(() => xcArrives(...(c.a as Q))), c.expect, JSON.stringify(c.a));
  for (const c of R.need!) assert.deepEqual(attempt(() => xcNeed(...(c.a as Q))), c.expect, JSON.stringify(c.a));
  for (const c of R.why!) assert.deepEqual(attempt(() => xcWhy(...(c.a as Parameters<typeof xcWhy>))), c.expect, JSON.stringify(c.a));
  for (const c of R.cross!) assert.deepEqual(attempt(() => xcCross(...(c.a as Parameters<typeof xcCross>))), c.expect, JSON.stringify(c.a));
  for (const c of R.reached!) assert.deepEqual(attempt(() => xcReached(...(c.a as Parameters<typeof xcReached>))), c.expect, JSON.stringify(c.a));
  for (const c of R.shares!) assert.deepEqual(attempt(() => xcShares(...(c.a as Parameters<typeof xcShares>))), c.expect, JSON.stringify(c.a));
});
