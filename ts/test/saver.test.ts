import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { svCut, svGiveBack, svPercent, svPlans, svPrice, svProblems, svUnits, type SvIncludes, type SvItem, type SvPlan, type SvPrice, type SvRule, type SvSteps } from "../src/saver.js";
import { SAVER_REGISTER } from "../src/saver.generated.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/saver.v1.json", import.meta.url), "utf8")) as { deals: SvRule[]; includes: SvIncludes; sets: { held: SvPlan[]; price: unknown }[]; cases: { of: string; items: SvItem[]; steps: SvSteps; least: number; coin: number; price: SvPrice; cuts: number[] }[]; units: { n: number; each: number; steps: SvSteps; units: unknown }[]; problems: { steps: SvSteps; least: number; problems: string[] }[] };
test("LynkSaver gives the same figures on the device as in the cloud", () => {
  for (const c of V.cases) {
    const p = svPrice(c.items, c.steps, c.least, c.of === "plans" ? V.deals : [], c.coin); assert.deepEqual(p, c.price);
    assert.deepEqual((["goods", "regular"] as const).flatMap((g) => (["free", "plus", "pro", "max"] as const).map((t) => svCut(p, g, t, 2500))), c.cuts);
  }
  for (const x of V.sets) assert.deepEqual(svPlans(x.held, SAVER_REGISTER.own.plans.steps, undefined, V.deals, V.includes), x.price);
  for (const u of V.units) assert.deepEqual(svUnits(u.n, u.each, u.steps), u.units);
  for (const b of V.problems) assert.deepEqual(svProblems(b.steps, b.least), b.problems);
});
test("the owner's own examples, worked by hand", () => {
  const S = SAVER_REGISTER.own.plans.steps, of = (...p: number[]): SvPrice => svPrice(p.map((price, i) => ({ id: `p${i}`, price })), S);
  assert.deepEqual([[11500], [11500, 2900], [11500, 2900, 1500], [24900, 4900, 2900], [24900, 4900, 8900], [24900, 4900], [24900, 8900], [24900, 8900, 1500], [24900, 1500, 1500, 1200, 900]].map((x) => of(...x).pay), [11500, 12960, 13515, 27795, 32895, 26820, 30420, 30795, 26175]);
  assert.equal(svPercent(of(24900, 1500, 1500, 1200, 900)), 12);
  const three = [1, 2, 3].map((i) => ({ id: `${i}`, price: 2000 })), st = [[2, 500], [3, 1000]] as const, all = svPrice(three, st), kept = svPrice(three.slice(1), st);
  assert.deepEqual([all.pay, kept.pay, svGiveBack(all.pay, kept), svCut(all, "goods", "pro", 2500)], [5400, 3800, 1600, 36]);
});
test("a set too large to be exact, or a price with a fraction, is refused", () => { assert.throws(() => svPrice([{ id: "a", price: 1.5 }], [[2, 500]])); assert.throws(() => svPrice([{ id: "a", price: 9e12 }], [[2, 500]])); });
