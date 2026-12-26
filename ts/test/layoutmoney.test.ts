import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { lmCount, lmDayOf, lmPeriod, lmRows, lmView, lmEarn, lmEntry, lmLeft, lmReceive, lmRefund, lmShare, lmState, lmTerms } from "../src/layoutmoney.js";
import type { LmDay, LmEntry, LmMore } from "../src/layoutmoney.js";
type Run = { steps: { make: [string, string, string, string, number, number, number, string]; do: [string, number, number][]; state: string; left: number }[]; all: object; month: [number, number, object]; rows: LmDay[]; views: ["day" | "week" | "month" | "year", "earning" | "channel" | "land" | null, number, number, object][] };
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/layout-money.v1.json", import.meta.url), "utf-8")) as { shares: (LmMore & { earning: string; amount: number; share: number | string })[]; runs: Run[] };
const D = 86400, T = 1_800_000_000;

test("the same shares and states as the reference", () => {
  for (const x of V.shares) { let got: number | string; try { got = lmShare(x.earning, x.amount, x); } catch (e) { got = (e as Error).message; } assert.equal(got, x.share, JSON.stringify(x)); }
  for (const r of V.runs) { const l = r.steps.map((s) => { let e: LmEntry = lmEntry(...s.make); for (const [k, n, t] of s.do) e = k === "earn" ? lmEarn(e, t) : k === "refund" ? lmRefund(e, n, t) : lmReceive(e, n, t); assert.equal(lmState(e), s.state); assert.equal(lmLeft(e), s.left); return e; }); assert.deepEqual(lmCount(l), r.all); assert.deepEqual(lmCount(l, r.month[0], r.month[1]), r.month[2]); assert.deepEqual(lmRows(l), r.rows); for (const [k, by, a, z, v] of r.views) { assert.deepEqual(lmPeriod(k, lmDayOf(r.month[0])), [a, z]); assert.deepEqual(lmView(r.rows, a, z, by), v); } }
});
test("the wedding for 200: $151, and $183 with delivery and workers", () => {
  const parts: [string, number, string][] = [["E2", 100000, "online"], ["E1h", 60000, "cash"], ["E1g", 15000, "online"], ["E3s", 50000, "online"], ["E3r", 10000, "online"]], more: [string, number, string][] = [["E14", 8000, "online"], ["E15", 30000, "online"]];
  const make = (l: typeof parts): LmEntry[] => l.map(([e, n, how], i) => lmEarn(lmEntry(`w${i}`, e, how, "USD", n, lmShare(e, n), T), T + D)); let l = make(parts), c = lmCount(l).USD!;
  assert.deepEqual([c.income, c.lines["booking"], c.lines["storefront"], c.channels[1], c.channels[2]], [15100, 13900, 1200, 11500, 3600]);
  c = lmCount(make([...parts, ...more])).USD!; assert.deepEqual([c.income, c.lines["booking"], c.lines["storefront"], c.lines["delivery"]], [18300, 13900, 3600, 800]);
  l = parts.map(([e, n, how], i) => lmEntry(`w${i}`, e, how, "USD", n, lmShare(e, n), T)); l[0] = lmRefund(l[0]!, 100000, T + 5); l = l.map((e) => lmEarn(e, T + D)); c = lmCount(l).USD!; assert.deepEqual([c.income, c.back], [9100, 6000]);
  assert.deepEqual(lmTerms(60000, 3600, 1800), { price: 60000, charge: 1800, share: 3600, gets: 54600 }); assert.throws(() => lmTerms(100, 90, 20)); assert.equal(lmShare("E1g", 900000000, { tier: "max" }), 5000);
});
