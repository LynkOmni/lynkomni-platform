/** The Suppliers' Calendar on the device (LL piece 3; ts/src/supplycal.ts) counts like core/supply_calendar.py. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SupplyCal, scDate, scDay } from "../src/supplycal.js";
import type { ScThing, ScUse } from "../src/supplycal.js";

const root = new URL("../../..", import.meta.url).pathname, V = JSON.parse(readFileSync(`${root}/contract/vectors/supply.v1.json`, "utf8")) as { cases: { thing: ScThing; uses: ScUse[]; now: number; asks: [number, number][]; free: number[]; short: number[] }[] };
test("free and too many are the same as in the cloud", () => { for (const c of V.cases) { const S = new SupplyCal(() => c.now); S.put(c.thing); S.uses = c.uses; assert.deepEqual(c.asks.map(([a, b]) => S.free("c", a, b)), c.free); assert.deepEqual(S.short("c"), c.short); } });
test("two hosts ask for the last 100 chairs and only one gets them", () => {
  const D = scDay("2026-01-01"); let now = D * 86400; const S = new SupplyCal(() => now), chair: ScThing = { id: "c", by: "s", item: "chair", size: 0, name: "Chair", have: 100, out: 0, price: 200, gap: 0 }; assert.ok(S.put(chair).ok); assert.ok(S.hold("ama", "c", 100, D + 5, D + 5).ok); assert.deepEqual(S.hold("leo", "c", 100, D + 5, D + 5), { ok: false, why: "few", free: 0 });
  now += 31 * 60; assert.ok(S.hold("leo", "c", 100, D + 5, D + 5).ok); assert.ok(S.confirm("leo").ok); assert.deepEqual(S.confirm("ama"), { ok: false, why: "few", free: 0 }); assert.equal(S.put({ ...chair, price: 1.5 }).ok, false); assert.equal(scDate(D), "2026-01-01"); assert.ok(Number.isNaN(scDay("2026-02-30")));
});
