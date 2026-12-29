import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { PlanClock, type PcEvery } from "../src/planclock.js"; import type { SvIncludes, SvRule } from "../src/saver.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/plan-clock.v1.json", import.meta.url), "utf8")) as { deals: SvRule[]; includes: SvIncludes; clocks: { prices: Record<string, Record<string, number>>; acts: { act: [string, string, string[], string, string, string?, PcEvery?]; charged: number; look: unknown }[] }[] };
test("plans over time cost the same on the device as in the cloud, day by day", () => {
  for (const c of V.clocks) { const k = new PlanClock(c.prices, V.deals, V.includes);
    for (const { act: [day, , fails, what, f, tier, every], charged, look } of c.acts) {
      k.run(day, fails); const see = k.copy();
      const go = (x: PlanClock): void => { if (what === "buy") x.buy(day, f, tier!, every); else if (what === "change") x.change(day, f, tier!); else if (what === "drop") x.drop(day, f); else if (what === "keep") x.keep(day, f); else if (what === "give_back") x.giveBack(day, f); else if (what === "wake") x.wake(day, f); else if (what === "pause") x.pause(day, f, tier ?? null); else if (what === "swap") x.swap(day, f, tier!, every!); else x.payLate(day, f); };
      go(see); go(k); assert.equal(k.charged, charged, `${day} ${what} ${f}`); assert.equal(see.charged, charged); assert.deepEqual(k.look(day), look);
    } }
});
