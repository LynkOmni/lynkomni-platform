/** LynkExchange in LynkAcc and LynkInv (build table 66.10, section 10): invented sums, worked by hand. */
import { test } from "node:test"; import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js"; import { LiveInvoices } from "../src/invlive.js"; import { LiveRates } from "../src/xcratelive.js";
const D = 86_400, DAY = 20_700;   // 4 September 2026
test("the rate of a month end: the last one of that day or of the weekend before it, either way round, and never an older one", () => {
  const R = new LiveRates(() => (DAY + 9) * D); R.put({ pair: "EUR-USD", rate: [11, 10], t: DAY * D + 100, source: "Feed" }); R.put({ pair: "EUR-USD", rate: [12, 10], t: DAY * D + 200, source: "Feed" }); R.put({ pair: "EUR-USD", rate: [13, 10], t: (DAY + 8) * D, source: "Feed" });
  assert.deepEqual(R.on("EUR", "USD", DAY)?.rate, [12, 10]); assert.deepEqual(R.on("EUR", "USD", DAY + 3)?.rate, [12, 10]); assert.equal(R.on("EUR", "USD", DAY + 4), null); assert.deepEqual(R.on("USD", "EUR", DAY)?.rate, [10, 12]); assert.equal(R.on("EUR", "USD", DAY - 1), null);
});
test("an invoice in euros paid from abroad: what arrived beside what the books had, the difference on its own line, once", () => {
  const B = new LiveBooks([{ id: "u-owner", role: "owner", name: "Ann" }, { id: "u-a", role: "accountant", name: "Al" }] as never), L = new LiveInvoices([{ id: "u-owner", role: "owner", name: "Ann" }, { id: "u-a", role: "accountant", name: "Al" }] as never, () => "2026-09-04"); L.link(B); const base = L.base, cur = base === "EUR" ? "USD" : "EUR"; const c = L.addCustomer({ name: "Northwind", currency: cur }); assert.ok(c.ok, c.why);
  const d = L.draft({ customer: c.id!, lines: [{ text: "Design", qty: 1000, unit: 100_000, tax_bp: 0 }], rate: { num: 11, den: 10, source: "central_bank" } } as never, "u-a"); assert.ok(d.ok, d.why); L.issue(d.id!, "u-a"); L.approve(d.id!, "u-owner");
  const i = L.invoices[0]!; assert.equal(L.open(i), 100_000); const r = L.receive({ customer: c.id!, currency: cur, amount: 100_000, way: "bank", ref: "X-1", invoices: [i.no!] }, "u-a"); assert.ok(r.ok, r.why);
  assert.equal(L.confirmReceipt(r.id!, true, "u-a", 0).ok, false); assert.ok(L.confirmReceipt(r.id!, true, "u-a", 108_700).ok); const x = L.receipts[0]!; assert.equal(x.fx, -1_300, "1,087.00 arrived, 1,100.00 was booked"); assert.equal(i.state, "paid"); assert.equal(L.confirmReceipt(r.id!, true, "u-a", 108_700).ok, false);
  const sum = (a: string): number => B.entries.flatMap((e) => e.lines).filter(([k]) => k === a).reduce((n, [, db, cr]) => n + db - cr, 0); assert.equal(sum("1020"), 108_700); assert.equal(sum("6700"), 1_300); assert.equal(sum("1100"), 0);
});
