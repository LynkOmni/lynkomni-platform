import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sbBill, sbClose, sbDispute, sbDue, sbPaid, sbRemind, sbSettle, sbState, sbWaits } from "../src/sellerbill.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/seller-bill.v1.json", import.meta.url), "utf-8")) as { at: number; runs: { lines: { ref: string; source: "layout" | "saver"; amount: number }[]; least: number; close: object; steps: [string, unknown[], string, number, number, number, string, number][] }[] };
test("the same bill as the reference, step by step", () => {
  for (const r of V.runs) { assert.deepEqual(sbClose(r.lines, r.least), r.close); let b = sbBill("s", "2026-12", "USD", r.lines, V.at);
    for (const [what, a, why, due, waits, now, state, remind] of r.steps) { let got = ""; const x = a[0] as string; try { b = what === "dispute" ? sbDispute(b, x, a[1] as string) : what === "settle" ? sbSettle(b, x, a[1] as boolean, a[2] as number) : sbPaid(b, x, a[1] as number); } catch (e) { got = (e as Error).message; } assert.deepEqual([got, sbDue(b), sbWaits(b), sbState(b, now), sbRemind(b, now)], [why, due, waits, state, remind]); } }
});
