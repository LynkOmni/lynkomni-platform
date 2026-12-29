import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as K from "../src/cart.js";
import { caPlanDay } from "../src/cartplan.js";
const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/checkout.v1.json`, "utf8")) as Record<string, { in: any[]; out: unknown }[]>;
const FN: Record<string, (...a: any[]) => unknown> = { summary: K.caSummary, spread: K.caSpread, code: K.caCode, code_problem: K.caCodeProblem, offers: K.caOffers, split: K.caSplit, ways: K.caWays, saved: K.caSavedUse, quote: K.caQuote, plan_ok: K.caPlanOk, plan_other: K.caPlanOther, plan_compare: K.caPlanCompare, free_due: K.caFreeDue, plan_day: caPlanDay, plan_due: K.caPlanDue, domain: K.caDomain, funnel: K.caFunnel, layout: K.caLayout, compare: K.caCompare };
test("LynkCart's basket rules give the same answer on a device as in the cloud", () => {
  const names = Object.keys(V).filter((k) => k.startsWith("cart_")).map((k) => k.slice(5)); assert.deepEqual(names.sort(), Object.keys(FN).sort());
  for (const n of names) for (const c of V[`cart_${n}`]!) assert.deepEqual(FN[n]!(...c.in), c.out, `${n} ${JSON.stringify(c.in)}`);
});
