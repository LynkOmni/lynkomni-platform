import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks, sampleBooks, taxOf } from "../src/acclive.js";

const PEOPLE = [{ id: "u-amina", role: "staff" }, { id: "u-jean", role: "manager" }, { id: "u-owner", role: "owner" }];

test("a sale, a cost and money in post balanced entries and the statements follow them", () => {
  const L = new LiveBooks(PEOPLE);
  assert.ok(L.ownerIn({ date: "2026-11-01", amount: 100000, way: "bank", by: "u-owner" }).ok);
  assert.ok(L.sale({ date: "2026-11-02", net: 50000, taxBp: 1800, way: "cash", ref: "", by: "u-amina" }).ok);
  assert.ok(L.expense({ date: "2026-11-03", account: "6000", net: 20000, taxBp: 0, way: "bank", ref: "", by: "u-owner" }).ok);
  const r = L.report();
  assert.equal(r.balanced, true);
  assert.equal(r.income, 50000);
  assert.equal(L.balance("1000"), 50000 + taxOf(50000, 1800));
  assert.equal(L.balance("1020"), 80000);
  assert.equal(L.summary().tax_due, 9000);
});

test("a bill waits for another person whose role may approve its amount, then is owed, then paid", () => {
  const L = new LiveBooks(PEOPLE);
  const id = L.enterBill({ date: "2026-11-04", due: "2026-11-30", supplier: "Paper shop", account: "6000", net: 40000, taxBp: 0, by: "u-amina" }).id!;
  assert.equal(L.entries.length, 0, "nothing posts before approval");
  assert.equal(L.approveBill(id, "u-amina").why, "acl_why_own");
  assert.equal(L.approveBill(id, "u-jean").ok, true);
  assert.equal(L.summary().owed_to_suppliers, 40000);
  assert.equal(L.payBill(id, { date: "2026-11-10", way: "bank", by: "u-owner" }).ok, true);
  assert.equal(L.summary().owed_to_suppliers, 0);
  const big = L.enterBill({ date: "2026-11-04", due: "2026-11-30", supplier: "Builder", account: "6000", net: 900000, taxBp: 0, by: "u-jean" }).id!;
  assert.equal(L.approveBill(big, "u-amina").why, "acl_why_role", "staff may not approve a large bill");
});

test("unbalanced, unknown or locked entries never post; a journal and the lock date need a second person", () => {
  const L = new LiveBooks(PEOPLE);
  assert.equal(L.prepareJournal({ date: "2026-11-05", lines: [["6000", 100, 0], ["1000", 0, 90]], ref: "x", by: "u-jean" }).why, "acl_why_balance");
  assert.equal(L.prepareJournal({ date: "2026-11-05", lines: [["9999", 100, 0], ["1000", 0, 100]], ref: "x", by: "u-jean" }).why, "acl_why_account");
  const j = L.prepareJournal({ date: "2026-11-05", lines: [["6000", 100, 0], ["1000", 0, 100]], ref: "fix", by: "u-jean" }).id!;
  assert.equal(L.approvePending(j, "u-jean").ok, false);
  assert.equal(L.approvePending(j, "u-owner").ok, true);
  const lock = L.prepareLock("2026-11-30", "u-jean").id!;
  assert.equal(L.lock, null);
  L.approvePending(lock, "u-owner");
  assert.equal(L.lock, "2026-11-30");
  assert.equal(L.sale({ date: "2026-11-20", net: 1000, taxBp: 0, way: "cash", ref: "", by: "u-amina" }).why, "acl_why_locked");
  assert.equal(L.trail[0]?.ok, false, "the refusal is in the trail");
});

test("bank lines are matched only when a person confirms, and an unknown line can be recorded from itself", () => {
  const L = sampleBooks(PEOPLE, 1800);
  const s = L.suggestions();
  assert.ok(s.pairs.length >= 2);
  const [line, entry] = s.pairs[0]!;
  assert.ok(L.confirmMatch(line, entry).ok);
  const fee = L.bank.find((l) => l.amount === -2500)!;
  assert.ok(L.recordFromBank(fee.id, { account: "6100", by: "u-owner" }).ok);
  assert.equal(L.report().balanced, true);
  assert.ok(L.journalCsv().startsWith("entry,date,kind,reference,account,debit,credit"));
});

test("a reversal is a new entry approved by someone else and the original is never changed", () => {
  const L = new LiveBooks(PEOPLE);
  const e = L.sale({ date: "2026-11-02", net: 5000, taxBp: 0, way: "cash", ref: "", by: "u-amina" }).id!;
  const p = L.prepareReversal(e, { date: "2026-11-03", by: "u-amina" }).id!;
  assert.ok(L.approvePending(p, "u-jean").ok);
  assert.equal(L.entries.length, 2);
  assert.equal(L.balance("1000"), 0);
  assert.ok(L.entries[0]!.reversedBy);
});

test("own accounts sit under a chart account and add into it", () => {
  const L = new LiveBooks(PEOPLE);
  const rent = L.addAccount("Rent", "6000").id!;
  L.expense({ date: "2026-11-02", account: rent, net: 7000, taxBp: 0, way: "cash", ref: "", by: "u-owner" });
  assert.equal(L.tb()["6000"], 7000);
  assert.equal(L.addAccount("Rent", "6000").why, "acl_why_duplicate");
});

// ---- the full accounting cycle (owner rule 2026-12-02: ACCA workflow) -----------------------------------------------------------
const approveAll = (L: LiveBooks, who = "u-jean"): void => { for (const p of [...L.pending]) assert.ok(L.approvePending(p.id, who).ok, `approve ${p.adj ?? p.kind}`); };

test("customers and suppliers: each sale on credit belongs to a customer, ageing follows due dates and the lists agree with the control accounts", () => {
  const L = new LiveBooks(PEOPLE);
  assert.equal(L.sale({ date: "2026-10-01", net: 10000, taxBp: 0, way: "credit", ref: "", by: "u-amina" }).why, "acl_why_customer");
  assert.ok(L.sale({ date: "2026-10-01", net: 10000, taxBp: 0, way: "credit", ref: "A", by: "u-amina", customer: "Kofi", due: "2026-10-15" }).ok);
  assert.ok(L.sale({ date: "2026-11-20", net: 5000, taxBp: 0, way: "credit", ref: "B", by: "u-amina", customer: "Kofi", due: "2026-12-10" }).ok);
  assert.equal(L.received({ date: "2026-11-25", amount: 99999, way: "cash", ref: "", by: "u-amina", customer: "Kofi" }).why, "acl_why_more_than_owed");
  assert.ok(L.received({ date: "2026-11-25", amount: 4000, way: "cash", ref: "", by: "u-amina", customer: "Kofi" }).ok);
  const [row] = L.aged("customers", "2026-12-02");
  assert.deepEqual(row!.buckets, [5000, 0, 6000, 0, 0]);   // the payment settles the oldest invoice first
  assert.equal(L.controls().receivables_agree, true);
  // a hand journal to the control account with no customer is exactly what the reconciliation must show
  assert.ok(L.prepareJournal({ date: "2026-11-30", lines: [["1100", 700, 0], ["4200", 0, 700]], ref: "x", by: "u-owner" }).ok); approveAll(L);
  assert.equal(L.controls().receivables_agree, false);
});

test("period-end adjustments: worked out from the books, prepared by one person, posted by another; an accrual reverses the next day", () => {
  const L = new LiveBooks(PEOPLE);
  L.expense({ date: "2026-12-01", account: "6000", net: 12000, taxBp: 0, way: "cash", ref: "", by: "u-owner" });
  L.sale({ date: "2026-12-01", net: 30000, taxBp: 0, way: "credit", ref: "", by: "u-owner", customer: "Ana" });
  assert.equal(L.prepareAdjustment("prepayment", { date: "2026-12-31", amount: 13000, account: "6000", by: "u-owner" }).why, "acl_why_more_than_spent");
  assert.ok(L.prepareAdjustment("prepayment", { date: "2026-12-31", amount: 3000, account: "6000", by: "u-owner" }).ok);
  assert.ok(L.prepareAdjustment("accrual", { date: "2026-12-31", amount: 2000, account: "6000", by: "u-owner" }).ok);
  assert.ok(L.prepareAdjustment("allowance", { date: "2026-12-31", amount: 1500, by: "u-owner" }).ok);
  assert.ok(L.prepareAdjustment("bad_debt", { date: "2026-12-31", amount: 1000, customer: "Ana", by: "u-owner" }).ok);
  assert.ok(L.prepareAdjustment("closing_stock", { date: "2026-12-31", amount: 4000, by: "u-owner" }).ok);
  assert.equal(L.approvePending(L.pending[0]!.id, "u-owner").why, "acl_why_own");
  approveAll(L);
  assert.equal(L.balance("1300"), 3000); assert.equal(L.balance("2010"), 0);   // the accrual came back on 2027-01-01
  assert.equal(L.rawTb("2026-12-31")["2010"], 2000);
  assert.equal(L.allowanceNow(), 1500); assert.equal(L.owedBy("Ana"), 29000); assert.equal(L.balance("1200"), 4000);
  assert.ok(L.prepareAdjustment("allowance", { date: "2026-12-31", amount: 1000, by: "u-owner" }).ok); approveAll(L);
  assert.equal(L.allowanceNow(), 1000);   // a lower allowance gives back the difference
  const etb = L.etb("2026-12-31"), cost = etb.find((r) => r.code === "6000")!;
  assert.deepEqual([cost.before, cost.adjust, cost.final], [12000, -1000, 11000]);
  assert.equal(L.controls().receivables_agree, true);
  assert.equal(L.report().balanced, true);
});

test("assets: bought, a year's loss of value at a time, then sold with the gain or loss posted", () => {
  const L = new LiveBooks(PEOPLE);
  assert.equal(L.buyAsset({ date: "2026-01-02", name: "Van", cost: 100000, residual: 100000, years: 4, method: "straight_line", rateBp: 0, way: "bank", by: "u-owner" }).why, "acl_why_residual");
  assert.ok(L.buyAsset({ date: "2026-01-02", name: "Van", cost: 100000, residual: 20000, years: 4, method: "straight_line", rateBp: 0, way: "bank", by: "u-owner" }).ok);
  assert.ok(L.prepareAdjustment("depreciation", { date: "2026-12-31", amount: 0, by: "u-owner" }).ok);
  assert.equal(L.prepareAdjustment("depreciation", { date: "2026-12-31", amount: 0, by: "u-owner" }).why, "acl_why_waiting_already");
  approveAll(L);
  assert.equal(L.assets[0]!.so_far, 20000); assert.equal(L.balance("6500"), 20000);
  assert.ok(L.prepareDisposal(L.assets[0]!.id, { date: "2027-02-01", proceeds: 70000, way: "bank", by: "u-owner" }).ok); approveAll(L);
  assert.equal(L.balance("1500"), 0); assert.equal(L.balance("1510"), 0); assert.equal(L.balance("6900"), 10000);   // 80,000 left, sold for 70,000
  assert.equal(L.assets[0]!.disposed, true);
});

test("the bank reconciliation statement agrees once every difference is explained", () => {
  const L = new LiveBooks(PEOPLE);
  L.ownerIn({ date: "2026-11-01", amount: 50000, way: "bank", by: "u-owner" });
  L.expense({ date: "2026-11-02", account: "6000", net: 8000, taxBp: 0, way: "bank", ref: "", by: "u-owner" });   // a cheque not yet presented
  L.addBankLine({ date: "2026-11-01", amount: 50000, ref: "" });
  L.addBankLine({ date: "2026-11-05", amount: -300, ref: "fee" });   // a charge not yet in the books
  const s = L.suggestions(); for (const [l, e] of s.pairs) L.confirmMatch(l, e);
  const b = L.bankRec();
  assert.deepEqual([b.statement, b.unpresented, b.adjusted_statement, b.books, b.unrecorded, b.adjusted_books, b.agrees], [49700, 8000, 41700, 42000, -300, 41700, true]);
});

test("statements and the year-end close: cash flow, changes in equity, profit into retained earnings, drawings into equity, then locked", () => {
  const L = new LiveBooks(PEOPLE);
  L.ownerIn({ date: "2026-01-05", amount: 100000, way: "bank", by: "u-owner" });
  L.sale({ date: "2026-02-01", net: 60000, taxBp: 0, way: "cash", ref: "", by: "u-amina" });
  L.expense({ date: "2026-03-01", account: "6000", net: 10000, taxBp: 0, way: "cash", ref: "", by: "u-owner" });
  L.buyAsset({ date: "2026-04-01", name: "Till", cost: 30000, residual: 0, years: 3, method: "straight_line", rateBp: 0, way: "bank", by: "u-owner" });
  L.drawings({ date: "2026-05-01", amount: 5000, way: "cash", by: "u-owner" });
  const cf = L.cashFlowFor("2026-01-01", "2026-12-31");
  assert.deepEqual([cf.operating, cf.investing, cf.financing, cf.net, cf.closing], [50000, -30000, 95000, 115000, 115000]);
  const eq = L.equityFor("2026-01-01", "2026-12-31");
  assert.deepEqual([eq.opening, eq.profit, eq.put_in, eq.drawn, eq.closing], [0, 50000, 100000, 5000, 145000]);
  assert.equal(eq.closing, L.report().equity_with_profit);
  L.prepareJournal({ date: "2026-06-01", lines: [["1900", 100, 0], ["4200", 0, 100]], ref: "difference", by: "u-owner" }); approveAll(L);
  assert.equal(L.prepareAdjustment("year_end", { date: "2026-12-31", amount: 0, by: "u-owner" }).why, "acl_why_suspense");
  L.prepareJournal({ date: "2026-06-02", lines: [["4200", 100, 0], ["1900", 0, 100]], ref: "found", by: "u-owner" }); approveAll(L);
  assert.ok(L.prepareAdjustment("year_end", { date: "2026-12-31", amount: 0, by: "u-owner" }).ok); approveAll(L);
  assert.equal(L.balance("4000"), 0); assert.equal(L.balance("6000"), 0); assert.equal(L.balance("3100"), 50000);
  assert.equal(L.balance("3050"), 0); assert.equal(L.balance("3000"), 95000);
  assert.equal(L.lock, "2026-12-31");
  assert.equal(L.sale({ date: "2026-12-30", net: 1, taxBp: 0, way: "cash", ref: "", by: "u-amina" }).why, "acl_why_locked");
  assert.equal(L.report().balanced, true);
});

test("opening balances: once, balanced, and approved by a second person", () => {
  const L = new LiveBooks(PEOPLE);
  assert.equal(L.prepareOpening({ date: "2026-01-01", lines: [["1020", 500, 0], ["3000", 0, 400]], by: "u-owner" }).why, "acl_why_balance");
  assert.ok(L.prepareOpening({ date: "2026-01-01", lines: [["1020", 500, 0], ["3000", 0, 500]], by: "u-owner" }).ok);
  assert.equal(L.prepareOpening({ date: "2026-01-01", lines: [["1020", 1, 0], ["3000", 0, 1]], by: "u-owner" }).why, "acl_why_opening_once");
  approveAll(L);
  assert.equal(L.entries[0]!.kind, "opening"); assert.equal(L.balance("1020"), 500);
});
