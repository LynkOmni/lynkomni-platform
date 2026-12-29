import { test } from "node:test"; import assert from "node:assert/strict";
import { mixAmount, mixBudget, type MixSet } from "../src/planmix.js"; import { svPlans } from "../src/saver.js"; import { SAVER_INCLUDES, SAVER_PLAN_DEALS, SAVER_REGISTER } from "../src/saver.generated.js";
const P: Record<string, [number, number, number]> = { lynkqueue: [5500, 11500, 24900], lynkattend: [4950, 9500, 17900], lynkgate: [2900, 8900, 24900], lynkpos: [1500, 3500, 8900], lynkrewards: [300, 900, 2200], lynkstat: [1200, 2900, 7900], lynkmap: [900, 2900, 7900], lynkhr: [900, 2900, 7900] };
const T = ["plus", "pro", "max"], tiers = (f: string): { tier: string; price: number }[] => P[f]!.map((price, i) => ({ tier: T[i]!, price }));
const price = (s: MixSet[]): number => svPlans(s.map((x) => ({ id: x.family, tier: x.tier, tiers: Object.fromEntries(T.map((t, i) => [t, P[x.family]![i]!])) })), SAVER_REGISTER.own.plans.steps, undefined, SAVER_PLAN_DEALS, SAVER_INCLUDES).pay;
test("my budget finds as many services as any possible set, tried one by one with every tier (SAVER test 14)", () => {
  const fams = Object.keys(P); let all: { n: number; pay: number }[] = [];
  for (let c = 1; c < 4 ** fams.length; c++) { const s: MixSet[] = []; for (let i = 0, k = c; i < fams.length; i++, k >>= 2) if (k & 3) s.push({ family: fams[i]!, tier: T[(k & 3) - 1]! }); all.push({ n: s.length, pay: price(s) }); }
  for (const b of [0, 200, 300, 1000, 2500, 3999, 5000, 7500, 10000, 13000, 20000, 60000, 100000]) { const got = mixBudget(fams, tiers, b, price), most = Math.max(0, ...all.filter((x) => x.pay <= b).map((x) => x.n)); assert.equal(got.length, most, `budget ${b}`); assert.ok(price(got) <= b); }
});
test("a typed amount is read exactly or not at all", () => { assert.deepEqual(["50", "49.5", "49,50", "$ 1 200", "٥٠", "1.234", "abc", "", "-5"].map((x) => mixAmount(x, 2)), [5000, 4950, 4950, 120000, 5000, null, null, null, null]); });
