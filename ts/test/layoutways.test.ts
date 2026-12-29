import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { LW_LAST, lwInParts, lwMissed, lwOnce, lwSafe, lwSetting, lwShares, lwStricter } from "../src/layoutways.js";
import type { LwSetting, LwTake } from "../src/layoutways.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/layout-ways.v1.json", import.meta.url), "utf-8")) as { today: number; cases: { a: LwSetting; b: LwSetting | null; s: LwSetting; amount: number; day: number; n: number; limit: number | null; once: LwTake[]; parts: LwTake[] | null; share: number; shares: number[]; safe: [object, object | null] }[] };

test("the same plans as the reference, and every plan adds up to the price", () => {
  for (const c of V.cases) {
    const s = c.b ? lwStricter(c.a, c.b) : lwSetting(c.a); assert.deepEqual(s, c.s); const o = lwOnce(s, c.amount, V.today, c.day, c.limit), p = lwInParts(s, c.amount, V.today, c.day, c.n, null, c.limit); assert.deepEqual(o, c.once); assert.deepEqual(p, c.parts);
    const sh = lwShares(c.share, p ?? o); assert.deepEqual(sh, c.shares); assert.deepEqual([lwSafe(o, 1), p ? lwSafe(p, 2) : null], c.safe); for (const l of [o, ...(p ? [p] : [])]) assert.equal(l.reduce((a, x) => a + x.amount, 0), c.amount); assert.equal(sh.reduce((a, x) => a + x, 0), c.share);
  }
});
test("a country nobody confirmed has the last way, and a missed part has three days", () => {
  assert.equal(lwSetting({ ...LW_LAST, fails: { way: "A", keep_days: null } }), LW_LAST); assert.equal(lwSetting(null).parts.way, "D"); assert.deepEqual([9, 10, 12, 13].map((d) => lwMissed(10, d)), ["open", "remind", "remind", "over"]);
});
