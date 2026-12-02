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
  assert.ok(L.received({ date: "2026-11-25", amount: 4000, way: "cash", ref: "", by: "u-amina", customer: "Kofi" }).ok);
  const [row] = L.aged("customers", "2026-12-02");
  assert.deepEqual(row!.buckets, [5000, 0, 6000, 0, 0]);   // the payment settles the oldest invoice first
  assert.equal(L.controls().receivables_agree, true);
  // a hand journal to the control account must name the customer, so the list and the control account always agree
  assert.equal(L.prepareJournal({ date: "2026-11-30", lines: [["1100", 700, 0], ["4200", 0, 700]], ref: "x", by: "u-owner" }).why, "acl_why_party");
  assert.ok(L.prepareJournal({ date: "2026-11-30", lines: [["1100", 700, 0], ["4200", 0, 700]], ref: "x", by: "u-owner", parties: ["Kofi", ""] }).ok); approveAll(L);
  assert.equal(L.controls().receivables_agree, true);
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

/** LynkAcc test 001 (LYNKACC-ENT-001, Omni Manufacturing Ltd, December 2026), in whole cents: the cashbook, the statement and the
 *  four bank-only items, worked end to end through the same actions a person uses. */
export function task001(statementOpening = 12000000): LiveBooks {
  const L = new LiveBooks(PEOPLE), johnny = "u-amina", controller = "u-jean";
  L.prepareOpening({ date: "2026-12-01", by: johnny, lines: [["1020", 12000000, 0], ["1100", 2000000, 0], ["1100", 1000000, 0], ["1100", 800000, 0], ["2000", 0, 1530000], ["2000", 0, 850000], ["3000", 0, 13420000]],
    parties: ["", "GlobalTech", "Apex", "BrightCo", "Steelworks", "PowerGrid", ""] });
  const paid = (date: string, ref: string, customer: string, amount: number) => L.received({ date, amount, way: "bank", ref, by: johnny, customer });
  paid("2026-12-03", "RC101", "GlobalTech", 1500000); paid("2026-12-08", "RC102", "Apex", 600000); paid("2026-12-08", "RC103", "BrightCo", 400000);
  paid("2026-12-10", "RC104", "GlobalTech", 120000); paid("2026-12-20", "RC105", "Apex", 400000);
  // Supplier payments as journals naming the supplier on the payable line: several journals in one go, approved together.
  L.prepareJournal({ date: "2026-12-05", ref: "CHQ-298", by: johnny, lines: [["2000", 850000, 0], ["1020", 0, 850000]], parties: ["Steelworks", ""] });
  L.prepareJournal({ date: "2026-12-12", ref: "PY205", by: johnny, lines: [["2000", 850000, 0], ["1020", 0, 850000]], parties: ["PowerGrid", ""] });
  L.prepareJournal({ date: "2026-12-28", ref: "CHQ-301", by: johnny, lines: [["2000", 680000, 0], ["1020", 0, 680000]], parties: ["Steelworks", ""] });
  assert.deepEqual(L.approveMany(L.pending.map((p) => p.id), controller), { done: 4, refused: [] });   // the opening balance and three journals
  L.sale({ date: "2026-12-15", net: 1220000, taxBp: 0, way: "bank", ref: "SL-1215", by: johnny });
  L.expense({ date: "2026-12-18", account: "6000", net: 400000, taxBp: 0, way: "bank", ref: "PY206", by: johnny });
  L.expense({ date: "2026-12-22", account: "6000", net: 365000, taxBp: 0, way: "bank", ref: "PY207", by: johnny });
  L.sale({ date: "2026-12-31", net: 1250000, taxBp: 0, way: "bank", ref: "DEP-501", by: johnny });
  assert.equal(L.balance("1020"), 14345000);   // the cashbook: 143,450
  const line = (date: string, amount: number, ref: string, kind = "transfer") => assert.ok(L.addBankLine({ date, amount, ref, kind }).ok, ref);
  line("2026-12-03", 1500000, "B002"); line("2026-12-09", 1000000, "DEP 1208"); line("2026-12-11", 120000, "CHQ DEP", "cheque"); line("2026-12-12", -850000, "TRF PY205");
  line("2026-12-15", 1220000, "SL-1215"); line("2026-12-15", -250000, "DD INSURANCE", "direct_debit"); line("2026-12-18", -400000, "PY206"); line("2026-12-18", -120000, "RTN CHQ", "cheque");
  line("2026-12-20", -850000, "CHQ 298", "cheque"); line("2026-12-21", 400000, "RC105"); line("2026-12-24", -365000, "CHQ PY207", "cheque"); line("2026-12-31", -15000, "CHARGES"); line("2026-12-31", 31000, "INTEREST");
  void statementOpening;
  return L;
}

test("task 001: a real bank reconciliation from the statement's own balances reaches 139,910 with no difference", () => {
  const L = task001(), johnny = "u-amina", controller = "u-jean";
  assert.equal(L.addBankLine({ date: "2026-12-03", amount: 1500000, ref: "b002 " }).why, "acl_why_duplicate_line");   // the same line twice is kept out
  const s = L.suggestions();
  for (const [l, e] of s.pairs) assert.ok(L.confirmMatch(l, e).ok);
  assert.equal(s.groups.length, 1);   // one deposit of two receipts
  assert.ok(L.matchGroup(s.groups[0]!.lines, s.groups[0]!.items).ok);
  const cheque = L.bank.find((l) => l.ref === "CHQ 298")!;
  assert.equal(L.entries.find((e) => e.id === cheque.matched[0])?.ref, "CHQ-298");   // 15 days later, by its number
  // The four bank-only items wait for the controller; the returned cheque goes back on GlobalTech.
  const by = (ref: string) => L.bank.find((l) => l.ref === ref)!.id;
  assert.ok(L.recordFromBank(by("DD INSURANCE"), { account: "6120", by: johnny }).ok);
  assert.ok(L.recordFromBank(by("CHARGES"), { account: "6110", by: johnny }).ok);
  assert.ok(L.recordFromBank(by("INTEREST"), { account: "4510", by: johnny }).ok);
  const owedBefore = L.owedBy("GlobalTech");
  assert.ok(L.returnedCheque(by("RTN CHQ"), { receipt: L.entries.find((e) => e.ref === "RC104")!.id, by: johnny }).ok);
  assert.equal(L.balance("1020"), 14345000);   // nothing posted before approval
  assert.deepEqual(L.approveMany(L.pending.map((p) => p.id), johnny).done, 0);   // never their own
  assert.deepEqual(L.approveMany(L.pending.map((p) => p.id), controller), { done: 4, refused: [] });
  assert.equal(L.owedBy("GlobalTech"), owedBefore + 120000);
  assert.equal(L.balance("1020"), 13991000);   // 139,910
  assert.equal(L.bank.filter((l) => !l.matched.length).length, 0);
  const o = { from: "2026-12-01", to: "2026-12-31", opening: 12000000, closing: 13421000 };
  const f = L.recFigures(o);
  assert.deepEqual([f.lines_agree, f.in_transit, f.unpresented, f.adjusted_bank, f.books, f.adjusted_books, f.difference], [true, 1250000, 680000, 13991000, 13991000, 13991000, 0]);
  assert.deepEqual(f.open.map((x) => x.ref), ["CHQ-301", "DEP-501"]);
  assert.ok(L.prepareRec({ ...o, by: johnny }).ok);
  assert.equal(L.approveRec(L.recs[0]!.id, johnny).why, "acl_why_own");
  assert.ok(L.approveRec(L.recs[0]!.id, controller).ok);
  assert.deepEqual(L.nextRec(), { from: "2027-01-01", opening: 13421000 });   // January starts where December ended
  const c = L.controls(); assert.ok(c.receivables_agree && c.payables_agree);
  const r = L.report(); assert.equal(r.other_income, 31000); assert.equal(r.income + r.other_income - r.cost_of_sales - r.expenses, r.profit);
  // January: the open items carry over and clear.
  L.addBankLine({ date: "2027-01-02", amount: 1250000, ref: "DEP-501" }); L.addBankLine({ date: "2027-01-06", amount: -680000, ref: "CHQ 301", kind: "cheque" });
  for (const [l, e] of L.suggestions().pairs) L.confirmMatch(l, e);
  const jan = L.recFigures({ from: "2027-01-01", to: "2027-01-31", opening: 13421000, closing: 13991000 });
  assert.deepEqual([jan.agrees, jan.open.length, jan.difference], [true, 0, 0]);
  assert.equal(L.recFigures({ from: "2027-01-02", to: "2027-01-31", opening: 13421000, closing: 13991000 }).why, "acl_why_rec_from");
});

test("task 001 with the statement's real opening: the true difference shows until it is explained", () => {
  const L = task001();
  for (const [l, e] of L.suggestions().pairs) L.confirmMatch(l, e);
  const f = L.recFigures({ from: "2026-12-01", to: "2026-12-31", opening: 11065000, closing: 12486000 });
  assert.equal(f.lines_agree, true);
  assert.notEqual(f.difference, 0);
  assert.equal(L.prepareRec({ from: "2026-12-01", to: "2026-12-31", opening: 11065000, closing: 12486000, by: "u-amina" }).why, "acl_why_rec_difference");
  assert.equal(L.recFigures({ from: "2026-12-01", to: "2026-12-31", opening: 12000000, closing: 13000000 }).lines_agree, false);   // lines that do not add up are caught
});

test("matching: each business's window per kind, references linked once, one line to several entries and back", () => {
  const L = new LiveBooks(PEOPLE);
  L.ownerIn({ date: "2026-12-01", amount: 900000, way: "bank", by: "u-owner" });
  L.expense({ date: "2026-12-01", account: "6000", net: 50000, taxBp: 0, way: "bank", ref: "", by: "u-owner" });
  L.addBankLine({ date: "2026-12-20", amount: -50000, ref: "", kind: "cheque" });
  assert.equal(L.suggestions().pairs.length, 1);   // 19 days: inside the default cheque window of 30
  L.windows["cheque"] = 10;
  assert.equal(L.suggestions().pairs.length, 0);
  L.windows["cheque"] = 30;
  assert.equal(L.suggestions().pairs.length, 1);
  const [l, e] = L.suggestions().pairs[0]!;
  assert.equal(L.matchGroup([l], [e, e]).why, "acl_why_state");
  assert.ok(L.confirmMatch(l, e).ok); assert.ok(L.unmatch(l).ok); assert.ok(L.confirmMatch(l, e, false).ok);
  L.addBankLine({ date: "2026-12-02", amount: 900000, ref: "B9" });
  const bl = L.bank.find((x) => x.ref === "B9")!.id, it = L.bankItems()[0]!.id;
  assert.equal(L.matchGroup([bl], [it]).ok, true);
});

test("a customer may pay before the invoice: the extra is a credit balance, used later, never income", () => {
  const L = new LiveBooks(PEOPLE);
  assert.ok(L.received({ date: "2026-12-01", amount: 30000, way: "bank", ref: "RC1", by: "u-owner", customer: "Apex" }).ok);
  assert.equal(L.creditOf("Apex"), 30000); assert.equal(L.report().income, 0);
  L.sale({ date: "2026-12-05", net: 20000, taxBp: 0, way: "credit", ref: "", by: "u-owner", customer: "Apex", due: "2026-12-20" });
  assert.ok(L.applyCredit("Apex", { date: "2026-12-05", by: "u-owner" }).ok);
  assert.deepEqual([L.owedBy("Apex"), L.creditOf("Apex")], [0, 10000]);
  assert.equal(L.prepareJournal({ date: "2026-12-06", ref: "", by: "u-owner", lines: [["1100", 100, 0], ["4000", 0, 100]] }).why, "acl_why_party");   // a customer line names its customer
});

test("the ledger runs by date, then entry number", () => {
  const L = new LiveBooks(PEOPLE);
  L.expense({ date: "2026-12-10", account: "6000", net: 1000, taxBp: 0, way: "bank", ref: "", by: "u-owner" });
  L.ownerIn({ date: "2026-12-01", amount: 5000, way: "bank", by: "u-owner" });
  assert.deepEqual(L.ledger("1020").map((x) => x.balance), [5000, 4000]);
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
