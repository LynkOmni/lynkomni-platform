/** Amounts as people type them (ts/src/medmoney.ts), and paying from the person's own phone (ts/src/medmine.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { medAmount, medAmountText } from "../src/medmoney.js";
import { LiveMedMine, MedSandMine } from "../src/medmine.js";

test("an amount is read exactly or not at all", () => {
  for (const [x, places, want] of [["12", 2, 1200], ["12.5", 2, 1250], ["12,05", 2, 1205], ["1500", 0, 1500], ["1.5", 0, null], ["1,500", 2, null], ["-3", 2, null], ["", 2, null], ["3 000", 0, null], ["1.250", 3, 1250]] as const) assert.equal(medAmount(x, places), want, x);
  assert.deepEqual([medAmountText(1205, 2), medAmountText(5, 2), medAmountText(1500, 0)], ["12.05", "0.05", "1500"]);
});
test("a bill is paid only once the partner said yes, and never asked with no internet", async () => {
  let at = 1_000_000, on = true; const S = new MedSandMine(() => on, () => at, () => "X"), e = (id: string, kind: string, d: Record<string, unknown>) => ({ id, at: 1, by: "rex", p: "P1", kind, d });
  S.records = [{ place: "north", p: "P1", entries: [e("d1:1", "bill", { cents: 7000, lines: [{ code: "C1", what: "Visit", n: 1, cents: 5000 }, { code: "L1", what: "Test", n: 1, cents: 2000 }] }), e("d1:2", "covered", { bill: "d1:1", line: 0, cents: 4000 })] }] as typeof S.records;
  const L = new LiveMedMine(S, () => on, () => at); await L.round(); const b = L.bills()[0]!; assert.deepEqual([b.key, b.bill.left, b.page], ["north/d1:1", 3000, null]);
  on = false; assert.deepEqual(await L.pay(b.key), { ok: false, why: "offline" }); on = true; assert.ok((await L.pay(b.key)).ok); await L.round(); assert.deepEqual([L.bills()[0]!.bill.left, L.bills()[0]!.page!.ready], [3000, true]);
  at += 9; await L.round(); assert.deepEqual([L.bills()[0]!.bill.left, L.bills()[0]!.page, L.bills()[0]!.bill.paid.map((x) => [x.how, x.cents])], [0, null, [["electronic", 3000]]]); assert.deepEqual(await L.pay(b.key), { ok: false, why: "unknown" });
});
