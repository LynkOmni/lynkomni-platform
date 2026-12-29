import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { PlanClock, type PcEvery } from "../src/planclock.js"; import type { SvIncludes, SvRule } from "../src/saver.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/plan-clock.v1.json", import.meta.url), "utf8")) as { deals: SvRule[]; includes: SvIncludes; groups: { prices: Record<string, Record<string, number>>; acts: { day: string; act: [string, string, string, unknown]; charged: number; look: unknown }[] }[] };
test("companies counted together cost the same on the device as in the cloud, through joining, leaving, buying and refunds", () => {
  assert.equal(V.groups.length, 24);
  for (const c of V.groups) { const k = new PlanClock(c.prices, V.deals, V.includes);
    for (const { day, act: [what, a, b, x], charged, look } of c.acts) {
      k.run(day);
      if (what === "join") { const o = new PlanClock(c.prices, V.deals, V.includes); for (const [f, t, every] of x as [string, string, PcEvery][]) o.buy(b, f, t, every); k.join(day, o.named(a)); }
      else if (what === "leave") k.leave(day, a); else if (what === "buy") k.buy(day, a, b, x as PcEvery); else if (what === "give_back") k.giveBack(day, a);
      assert.equal(k.charged, charged, `${day} ${what} ${a}`); assert.deepEqual(k.look(day), look, `${day} ${what} ${a}`);
    } }
});
test("twelve companies and one is sold", () => {   // 12 x 55.00 less 25% is 495.00; one alone 55.00 and eleven 453.75
  const one = (n: string): PlanClock => { const k = new PlanClock({ queue: { plus: 5500 } }); k.buy("2027-01-01", "queue", "plus"); return n ? k.named(n) : k; }, g = one("");
  let back = 0; for (let i = 1; i < 12; i++) for (const b of g.join("2027-01-01", one(`c${i}`))) back += b.amount;
  assert.equal(back, -16500); assert.equal(g.look("2027-01-01").price, 49500); g.leave("2027-01-11", "c7"); assert.equal(g.look("2027-01-11").price, 45375); assert.deepEqual(g.run("2027-01-31"), []); assert.equal(g.run("2027-02-01").reduce((a, b) => a + b.amount, 0), 45375);
});
