import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sbPage, sbStart, sbStep } from "../src/stationphone.js";
import type { SbCtx } from "../src/stationphone.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/station-phone.v1.json", import.meta.url), "utf8"));
const num = (t: string): number | null => (/^\d*\.?\d*$/.test(t) && /\d/.test(t) ? Math.round(Number(t) * 1000) : null);
const ctx = (more: object): SbCtx => ({ ...V.data, good: (g: string) => V.good[g], pin_ok: (t: string) => t === V.pin, pin_duress: (t: string) => t === V.duress,
  reading: (m: string, t: string) => { const v = num(t); return v === null || v < V.last[m] || v - V.last[m] > 5_000_000 ? null : [v, new Intl.NumberFormat("en", { minimumFractionDigits: 2 }).format(v / 1000)] as const; },
  amount: (g: string, t: string) => { const v = num(t); return v !== null && v >= V.range[g][0] && v <= V.range[g][1] ? v : null; },
  quote: (g: string, q: number, b: number) => (q === 99 ? null : { what: `${g} ${q}`, total: `T${q}`, fee: "$15.00", deposit: `D${q < 100 ? q - b : 0}` }), ...more });
test("LynkStation on a basic phone gives the same pages as the Python reference", () => {
  for (const c of V.cases) { const x = ctx(c.more); let s = sbStart(); assert.deepEqual(sbPage(s, x), c.steps[0].page); for (const w of c.steps.slice(1)) { const [n, ends, action] = sbStep(s, w.input, x); s = n; assert.deepEqual([sbPage(s, x), ends, action], [w.page, w.ends, w.action], w.input); } }
});
test("meters read ahead on a basic phone wait in the open shift and sell nothing by themselves", async () => {
  const { LiveStation } = await import("../src/stationlive.js"), { FuShifts } = await import("../src/stationstock.js"), nz = (id: string, grade: "petrol" | "diesel") => ({ id, grade, tank: "T1", meter: 1000 });
  const p = new LiveStation({ id: "S", unit: "litre", currency: "USD", cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: [{ id: "P1", mode: "manual", nozzles: [nz("a", "petrol"), nz("b", "diesel")] }], prices: { petrol: 1000, diesel: 1000 }, people: [{ id: "c", role: "cashier" }, { id: "k", role: "kitchen_staff" }] }, "d", () => 100), h = new FuShifts(p);
  h.open("c", { a: 1000, b: 1000 }); const id = h.list[0]!.id;
  assert.equal(h.note(id, { a: 5000 }, "c").ok, false); assert.equal(h.note(id, { a: 5000, b: 1000 }, "k").ok, false); assert.equal(h.note(id, { a: 5000, b: 1000 }, "c").ok, true);
  assert.deepEqual([h.list[0]!.noted, h.list[0]!.to, p.manual.length], [{ a: 5000, b: 1000 }, null, 0]); h.close(id, { a: 5000, b: 1000 }, 4, 0, "c"); assert.equal(h.list[0]!.total, 4);   // 4 litres at 1 cent
});
