import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import * as R from "../src/rianchoice.js"; import { riParse } from "../src/rian.js";
const V = JSON.parse(readFileSync(fileURLToPath(new URL("../../../contract/vectors/rian-choice.v1.json", import.meta.url)), "utf8"));
test("the same model answers, on every device", () => { for (const [a, n, want] of V.choices) assert.deepEqual(R.rcChoose(a, n), want, JSON.stringify([a, n])); });
test("controls and the meter agree", () => {
  const rules: R.RcRules = {}; for (const [[plan, role, name, value], want] of V.controls.sets) assert.deepEqual(R.rcControl(rules, plan, role, name, value), want, name); assert.deepEqual(rules, V.controls.rules);
  const m = { ...R.rcNewMeter(), pack: 2 };
  for (const [[plan, id, model, answered, day], want, after, rows] of V.counts) { assert.equal(R.rcCount(m, plan, id, model, answered, day), want, id); assert.deepEqual(m, after); assert.deepEqual(R.rcMeter({ ...m, seen: [...m.seen] }, plan, day), rows); }
  for (const [p, u, want] of V.meters) assert.deepEqual(R.rcMeter({ ...R.rcNewMeter(), day: "2026-12-30", month: "2026-12", volt_day: u, crux_month: u }, p, "2026-12-30"), want);
});
test("figures and quotes are checked the same way", () => { for (const [v, t, d, want] of V.written) assert.equal(R.rcWritten(riParse2(v), (t as string[]).map((text) => ({ text })), d), want); for (const [t, s, want] of V.checks) assert.deepEqual(R.rcCheck(t, V.sources, s, { F1: riParse("22.5") }), want, t); });
function riParse2(v: string): { n: bigint; d: bigint } { const [n, d] = v.split("/"); return { n: BigInt(n!), d: BigInt(d!) }; }
test("a right sum without its braces is found and shown with its sum; a wrong or uncertain one is held back", () => { for (const [t, want] of V.own_sums) assert.deepEqual(R.rcCheck(t, V.told, "records"), want, t); });
