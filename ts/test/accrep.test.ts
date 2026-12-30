import test from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { akCashMoves, akFigures, akOwn, akParties, akParty, akPeriods, akSettlements, akTable, akYear } from "../src/accrep.js";

const P = [{ id: "o", role: "owner" }, { id: "g", role: "manager" }, { id: "s", role: "staff" }];
const ok = (r: { ok: boolean; why: string | null; id: string | null }): string => { assert.ok(r.ok, r.why ?? ""); return r.id ?? ""; };
/** September: 1,000.00 sold to Kojo (tax 160.00), half of it paid; 400.00 billed by Ada; 50.00 spent in cash. October: the rest of both. */
function books(): LiveBooks {
  const B = new LiveBooks(P); B.actor = "g"; ok(B.ownerIn({ date: "2026-09-01", amount: 200_000, way: "bank", by: "g" })); ok(B.ownerIn({ date: "2026-09-01", amount: 20_000, way: "cash", by: "g" }));
  ok(B.sale({ date: "2026-09-10", net: 100_000, taxBp: 1_600, way: "credit", ref: "A1", by: "g", customer: "Kojo", due: "2026-10-10" })); ok(B.received({ date: "2026-09-20", amount: 58_000, way: "bank", ref: "", by: "g", customer: "Kojo" }));
  const b = ok(B.enterBill({ date: "2026-09-15", supplier: "Ada", account: "6000", net: 40_000, taxBp: 0, by: "s", number: "7" })); ok(B.approveBill(b, "g")); ok(B.expense({ date: "2026-09-25", account: "6000", net: 5_000, taxBp: 0, way: "cash", ref: "Taxi", by: "g" }));
  ok(B.received({ date: "2026-10-05", amount: 58_000, way: "mobile", ref: "", by: "g", customer: "Kojo" })); ok(B.payBill(b, { date: "2026-10-10", way: "bank", by: "g" })); return B;
}
const P2 = [{ from: "2026-09-01", to: "2026-09-30" }, { from: "2026-10-01", to: "2026-10-31" }];
test("only money received and paid: an invoice counts bit by bit, and the bridge to the books adds up", () => {
  const B = books(), K = akTable(B, { kind: "profit", basis: "books", periods: P2 }), C = akTable(B, { kind: "profit", basis: "cash", periods: P2 });
  assert.deepEqual(K.income, [100_000, 0]); assert.deepEqual(K.cost, [45_000, 0]); assert.deepEqual(K.profit, [55_000, 0]);
  assert.deepEqual(C.income, [50_000, 50_000]); assert.deepEqual(C.cost, [5_000, 40_000]); assert.deepEqual(C.profit, [45_000, 10_000]); assert.deepEqual(C.wait, { customers: [50_000, -50_000], suppliers: [-40_000, 40_000] });
  P2.forEach((_, i) => assert.equal(K.profit[i]! - C.wait.customers[i]! - C.wait.suppliers[i]!, C.profit[i]!));
});
test("what is owned and owed stays level in both ways of counting", () => {
  const B = books(); for (const basis of ["books", "cash"] as const) { const T = akTable(B, { kind: "balance", basis, periods: P2 }); P2.forEach((_, i) => assert.equal(T.assets[i]!, T.owes[i]! + T.equity[i]! + T.profit[i]!)); }
  const T = akTable(B, { kind: "balance", basis: "cash", periods: P2 }), row = (c: string) => T.rows.find((r) => r.code === c)?.vals; assert.deepEqual(row("1100"), [8_000, 0]); assert.equal(row("2000"), undefined);   // 580.00 open, 500.00 of it income: only its tax stays
});
test("a credit note, a reversal and money that came first", () => {
  const B = books(); ok(B.sale({ date: "2026-10-12", net: 20_000, taxBp: 0, way: "credit", ref: "A2", by: "g", customer: "Esi" })); ok(B.creditNote({ date: "2026-10-13", customer: "Esi", invoice: "A2", net: 5_000, taxBp: 0, reason: "damaged", ref: "C1", by: "g" })); ok(B.received({ date: "2026-11-02", amount: 15_000, way: "cash", ref: "", by: "g", customer: "Esi" }));
  const sum = (from: string, to: string): number => akTable(B, { kind: "profit", basis: "cash", periods: [{ from, to }] }).profit[0]!; assert.equal(sum("2026-10-11", "2026-10-31"), 0); assert.equal(sum("2026-11-01", "2026-11-30"), 15_000);
  const e = B.entries.find((x) => x.ref === "A2")!; assert.equal(akCashMoves(B).moves.filter((m) => m.date >= "2026-10-11" && m.code === "4000").reduce((s, m) => s + m.amount, 0), 20_000); assert.equal(akSettlements(B, "customers").filter((x) => x.entry === e.id).reduce((s, x) => s + x.amount, 0), 20_000);
});
test("periods: months over a year's end, quarters, years", () => {
  assert.deepEqual(akPeriods("2027-01-15", 1, 3).map((p) => p.to), ["2026-11-30", "2026-12-31", "2027-01-31"]); assert.deepEqual(akPeriods("2026-08-15", 3, 2), [{ from: "2026-04-01", to: "2026-06-30" }, { from: "2026-07-01", to: "2026-09-30" }]); assert.deepEqual(akPeriods("2028-02-01", 12, 1), [{ from: "2028-01-01", to: "2028-12-31" }]);
});
test("a person's own report: sums since the heading, a sum of all, a share, and only its maker changes it", () => {
  const B = books(), R = B.reps, rows = [{ kind: "head", label: "In" }, { kind: "accounts", label: "Sales", codes: ["4000"] }, { kind: "head", label: "Out" }, { kind: "accounts", label: "Running", codes: ["6000"] }, { kind: "sum", label: "All costs" }, { kind: "all", label: "Left" }, { kind: "share", label: "Left of sales", a: 5, b: 1 }] as const;
  const o = { name: "My month", basis: "books" as const, step: 1, n: 2, rows: rows.map((x) => ({ ...x, codes: "codes" in x ? [...x.codes] : undefined })) as never }; assert.equal(R.saveOwn({ ...o, name: " " }, "g").why, "cpq_why_name"); const id = R.saveOwn(o, "g").id!; assert.equal(R.saveOwn(o, "g").why, "ak_why_same_name"); assert.equal(R.saveOwn(o, "s", id).why, "ak_why_not_yours");
  const T = akOwn(B, R.own[0]!, "2026-10-31"); assert.deepEqual(T.rows.map((r) => r.vals[0]), [null, 100_000, null, 45_000, 45_000, 55_000, 5_500]); assert.equal(T.rows[6]!.vals[1], null); assert.equal(R.dropOwn(id, "s").why, "ak_why_not_yours");
  R.noteFigure("profit:2026-09:4000", "Big order", "g"); assert.equal(R.dropFigNote(0, "s").why, "ad_why_own_note"); const L = LiveBooks.restore(P, B.snapshot()); assert.equal(L.reps.own.length, 1); assert.equal(L.reps.figNotes[0]!.text, "Big order");
});
test("key figures come with the amounts behind them, and nothing is guessed", () => {
  const B = books(), F = akFigures(B, P2[0]!), v = (id: string) => F.find((f) => f.id === id)!.value;
  // September: profit 550.00 of 1,000.00; cash 2,200 + 580 - 50 = 2,730.00, owed in 580.00, owed out 400.00 and tax 160.00
  assert.equal(v("profit"), 5_500); assert.equal(v("gross"), 10_000); assert.equal(v("growth"), null); assert.equal(v("current"), 591); assert.equal(v("quick"), 591); assert.equal(v("days_in"), 15); assert.equal(v("days_out"), 30); assert.equal(v("days_stock"), null); assert.equal(v("runway"), null); assert.equal(v("debt"), 1_692); assert.equal(v("biggest"), 10_000);
});
test("everything about one name, and the year's total for each supplier", () => {
  const B = books(), k = akParty(B, "customers", "Kojo", "2026-10-31"); assert.deepEqual(akParties(B, "customers"), ["Kojo"]); assert.equal(k.owed, 0); assert.deepEqual(k.years, [{ year: "2026", net: 100_000, tax: 16_000, settled: 116_000 }]); assert.equal(k.days, 18); assert.deepEqual(k.moves.map((m) => m.balance), [116_000, 58_000, 0]); assert.deepEqual(k.accounts, [{ code: "4000", amount: 100_000 }]);   // 10 and 25 days, half each: 17.5
  const s = akParty(B, "customers", "Kojo", "2026-09-30"); assert.equal(s.owed, 58_000); assert.equal(s.late, 0); assert.equal(akParty(B, "suppliers", "Ada", "2026-10-31").days, 25);
  const Y = akYear(B, "2026-01-01", "2026-12-31", 40_000, ["Ada"], "paid"); assert.equal(Y.length, 1); assert.deepEqual(Y[0], { party: "Ada", net: 40_000, tax: 0, notes: 0, paid: 40_000, ways: { cash: 0, bank: 40_000, mobile: 0, electronic: 0 }, owed: 0, over: true, out: true }); assert.equal(akYear(B, "2026-01-01", "2026-12-31", null, [], "paid")[0]!.over, false);
});
