import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planFinder } from "../src/planfinder.js";
import type { PfData, PfResult } from "../src/planfinder.js";

const root = `${process.cwd()}/..`;
const vec = JSON.parse(readFileSync(`${root}/contract/vectors/plan-finder.v1.json`, "utf8")) as
  { data: PfData; currency: string; cases: { needs: Record<string, string>; yearly: boolean; out: PfResult }[] };

test("the plan finder agrees with the Python reference on every case", () => {
  assert.ok(vec.cases.length >= 90);
  for (const c of vec.cases) assert.deepEqual(planFinder(vec.data, c.needs, c.yearly, vec.currency), c.out, JSON.stringify(c.needs));
});

test("hand-worked: the four office services at Plus cost 31.00 apart and 21.00 as the bundle", () => {
  // 6.00 + 7.00 + 6.00 + 12.00 = 31.00 apart; the bundle of the four is 21.00; saved 10.00
  const r = planFinder(vec.data, { lynkacc: "plus", lynkinv: "plus", lynkcrm: "plus", lynkstat: "plus" });
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.separate_cents, 3100); assert.equal(r.total_cents, 2100); assert.equal(r.saves_cents, 1000); assert.deepEqual(r.picks.map((p) => p.family), ["lynkops"]); }
});

test("hand-worked: a plan that includes another product's plan is never paid twice", () => {
  // the till at Pro (35.00) includes loyalty at Plus (3.00): 38.00 apart, 35.00 to pay
  const r = planFinder(vec.data, { lynkpos: "pro", lynkrewards: "plus" });
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.total_cents, 3500); assert.equal(r.saves_cents, 300); }
});

test("hand-worked: the highest tier wins beside a bundle", () => {
  // accounting at Max (49.00) beside the bundle at Plus (21.00) is 70.00; apart 49.00 + 7.00 + 6.00 + 12.00 = 74.00
  const r = planFinder(vec.data, { lynkacc: "max", lynkinv: "plus", lynkcrm: "plus", lynkstat: "plus" });
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.total_cents, 7000); assert.equal(r.separate_cents, 7400); }
});
