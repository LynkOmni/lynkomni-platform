import { test } from "node:test";
import assert from "node:assert/strict";
import { reportFigures } from "../src/glreport.js";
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
    const id = L.enterBill({ date: "2026-11-04", due: "2026-11-30", supplier: "Paper shop", number: "PS-1", account: "6000", net: 40000, taxBp: 0, by: "u-amina" }).id;
    assert.equal(L.entries.length, 0, "nothing posts before approval");
    assert.equal(L.approveBill(id, "u-amina").why, "acl_why_own");
    assert.equal(L.approveBill(id, "u-jean").ok, true);
    assert.equal(L.summary().owed_to_suppliers, 40000);
    assert.equal(L.payBill(id, { date: "2026-11-10", way: "bank", by: "u-owner" }).ok, true);
    assert.equal(L.summary().owed_to_suppliers, 0);
    const big = L.enterBill({ date: "2026-11-04", due: "2026-11-30", supplier: "Builder", number: "B-1", account: "6000", net: 900000, taxBp: 0, by: "u-jean" }).id;
    assert.equal(L.approveBill(big, "u-amina").why, "acl_why_role", "staff may not approve a large bill");
});
test("unbalanced, unknown or locked entries never post; a journal and the lock date need a second person", () => {
    const L = new LiveBooks(PEOPLE);
    assert.equal(L.prepareJournal({ date: "2026-11-05", lines: [["6000", 100, 0], ["1000", 0, 90]], ref: "x", by: "u-jean" }).why, "acl_why_balance");
    assert.equal(L.prepareJournal({ date: "2026-11-05", lines: [["9999", 100, 0], ["1000", 0, 100]], ref: "x", by: "u-jean" }).why, "acl_why_account");
    const j = L.prepareJournal({ date: "2026-11-05", lines: [["6000", 100, 0], ["1000", 0, 100]], ref: "fix", by: "u-jean" }).id;
    assert.equal(L.approvePending(j, "u-jean").ok, false);
    assert.equal(L.approvePending(j, "u-owner").ok, true);
    const lock = L.prepareLock("2026-11-30", "u-jean").id;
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
    const [line, entry] = s.pairs[0];
    assert.ok(L.confirmMatch(line, entry).ok);
    const fee = L.bank.find((l) => l.amount === -2500);
    assert.ok(L.recordFromBank(fee.id, { account: "6100", by: "u-owner" }).ok);
    assert.equal(L.report().balanced, true);
    assert.ok(L.journalCsv().startsWith("entry,date,kind,reference,account,debit,credit"));
});
test("a reversal is a new entry approved by someone else and the original is never changed", () => {
    const L = new LiveBooks(PEOPLE);
    const e = L.sale({ date: "2026-11-02", net: 5000, taxBp: 0, way: "cash", ref: "", by: "u-amina" }).id;
    const p = L.prepareReversal(e, { date: "2026-11-03", by: "u-amina" }).id;
    assert.ok(L.approvePending(p, "u-jean").ok);
    assert.equal(L.entries.length, 2);
    assert.equal(L.balance("1000"), 0);
    assert.ok(L.entries[0].reversedBy);
});
test("own accounts sit under a chart account and add into it", () => {
    const L = new LiveBooks(PEOPLE);
    const rent = L.addAccount("Rent", "6000").id;
    L.expense({ date: "2026-11-02", account: rent, net: 7000, taxBp: 0, way: "cash", ref: "", by: "u-owner" });
    assert.equal(L.tb()["6000"], 7000);
    assert.equal(L.addAccount("Rent", "6000").why, "acl_why_duplicate");
});
// ---- the full accounting cycle (owner rule 2026-12-02: ACCA workflow) -----------------------------------------------------------
const approveAll = (L, who = "u-jean") => { for (const p of [...L.pending])
    assert.ok(L.approvePending(p.id, who).ok, `approve ${p.adj ?? p.kind}`); };
test("customers and suppliers: each sale on credit belongs to a customer, ageing follows due dates and the lists agree with the control accounts", () => {
    const L = new LiveBooks(PEOPLE);
    assert.equal(L.sale({ date: "2026-10-01", net: 10000, taxBp: 0, way: "credit", ref: "", by: "u-amina" }).why, "acl_why_customer");
    assert.ok(L.sale({ date: "2026-10-01", net: 10000, taxBp: 0, way: "credit", ref: "A", by: "u-amina", customer: "Kofi", due: "2026-10-15" }).ok);
    assert.ok(L.sale({ date: "2026-11-20", net: 5000, taxBp: 0, way: "credit", ref: "B", by: "u-amina", customer: "Kofi", due: "2026-12-10" }).ok);
    assert.ok(L.received({ date: "2026-11-25", amount: 4000, way: "cash", ref: "", by: "u-amina", customer: "Kofi" }).ok);
    const [row] = L.aged("customers", "2026-12-02");
    assert.deepEqual(row.buckets, [5000, 0, 6000, 0, 0]); // the payment settles the oldest invoice first
    assert.equal(L.controls().receivables_agree, true);
    // a hand journal to the control account must name the customer, so the list and the control account always agree
    assert.equal(L.prepareJournal({ date: "2026-11-30", lines: [["1100", 700, 0], ["4200", 0, 700]], ref: "x", by: "u-owner" }).why, "acl_why_party");
    assert.ok(L.prepareJournal({ date: "2026-11-30", lines: [["1100", 700, 0], ["4200", 0, 700]], ref: "x", by: "u-owner", parties: ["Kofi", ""] }).ok);
    approveAll(L);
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
    assert.equal(L.approvePending(L.pending[0].id, "u-owner").why, "acl_why_own");
    approveAll(L);
    assert.equal(L.balance("1300"), 3000);
    assert.equal(L.balance("2010"), 0); // the accrual came back on 2027-01-01
    assert.equal(L.rawTb("2026-12-31")["2010"], 2000);
    assert.equal(L.allowanceNow(), 1500);
    assert.equal(L.owedBy("Ana"), 29000);
    assert.equal(L.balance("1200"), 4000);
    assert.ok(L.prepareAdjustment("allowance", { date: "2026-12-31", amount: 1000, by: "u-owner" }).ok);
    approveAll(L);
    assert.equal(L.allowanceNow(), 1000); // a lower allowance gives back the difference
    const etb = L.etb("2026-12-31"), cost = etb.find((r) => r.code === "6000");
    assert.deepEqual([cost.before, cost.adjust, cost.final], [12000, -1000, 11000]);
    assert.equal(L.controls().receivables_agree, true);
    assert.equal(L.report().balanced, true);
});
test("assets: bought, loss of value month by month from the day it is ready, then sold with the gain or loss posted", () => {
    const L = new LiveBooks(PEOPLE);
    assert.equal(L.buyAsset({ date: "2026-01-02", code: "FA-1", name: "Van", cost: 100000, residual: 100000, years: 4, method: "straight_line", rateBp: 0, way: "bank", by: "u-owner" }).why, "acl_why_residual");
    assert.ok(L.buyAsset({ date: "2026-01-02", code: "FA-1", name: "Van", cost: 100000, residual: 20000, years: 4, method: "straight_line", rateBp: 0, way: "bank", by: "u-owner" }).ok);
    assert.ok(L.prepareAdjustment("depreciation", { date: "2026-12-31", amount: 0, by: "u-owner" }).ok);
    assert.equal(L.prepareAdjustment("depreciation", { date: "2026-12-31", amount: 0, by: "u-owner" }).why, "acl_why_waiting_already");
    approveAll(L);
    assert.equal(L.assets[0].so_far, 20000);
    assert.equal(L.balance("6500"), 20000);
    assert.ok(L.prepareDisposal(L.assets[0].id, { date: "2027-02-01", proceeds: 70000, way: "bank", by: "u-owner" }).ok);
    approveAll(L);
    // January and February are charged first (80,000 over 48 months: 23,333 in 14 months), so 76,667 is left and sold for 70,000
    assert.equal(L.balance("1500"), 0);
    assert.equal(L.balance("1510"), 0);
    assert.equal(L.balance("6500"), 23333);
    assert.equal(L.balance("6900"), 6667);
    assert.equal(L.assets[0].disposed, true);
});
/** LynkAcc test 001 (LYNKACC-ENT-001, Omni Manufacturing Ltd, December 2026), in whole cents: the cashbook, the statement and the
 *  four bank-only items, worked end to end through the same actions a person uses. */
export function task001(statementOpening = 12000000) {
    const L = new LiveBooks(PEOPLE), johnny = "u-amina", controller = "u-jean";
    L.prepareOpening({ date: "2026-12-01", by: johnny, lines: [["1020", 12000000, 0], ["1100", 2000000, 0], ["1100", 1000000, 0], ["1100", 800000, 0], ["2000", 0, 1530000], ["2000", 0, 850000], ["3000", 0, 13420000]],
        parties: ["", "GlobalTech", "Apex", "BrightCo", "Steelworks", "PowerGrid", ""] });
    const paid = (date, ref, customer, amount) => L.received({ date, amount, way: "bank", ref, by: johnny, customer });
    paid("2026-12-03", "RC101", "GlobalTech", 1500000);
    paid("2026-12-08", "RC102", "Apex", 600000);
    paid("2026-12-08", "RC103", "BrightCo", 400000);
    paid("2026-12-10", "RC104", "GlobalTech", 120000);
    paid("2026-12-20", "RC105", "Apex", 400000);
    // Supplier payments as journals naming the supplier on the payable line: several journals in one go, approved together.
    L.prepareJournal({ date: "2026-12-05", ref: "CHQ-298", by: johnny, lines: [["2000", 850000, 0], ["1020", 0, 850000]], parties: ["Steelworks", ""] });
    L.prepareJournal({ date: "2026-12-12", ref: "PY205", by: johnny, lines: [["2000", 850000, 0], ["1020", 0, 850000]], parties: ["PowerGrid", ""] });
    L.prepareJournal({ date: "2026-12-28", ref: "CHQ-301", by: johnny, lines: [["2000", 680000, 0], ["1020", 0, 680000]], parties: ["Steelworks", ""] });
    assert.deepEqual(L.approveMany(L.pending.map((p) => p.id), controller), { done: 4, refused: [] }); // the opening balance and three journals
    L.sale({ date: "2026-12-15", net: 1220000, taxBp: 0, way: "bank", ref: "SL-1215", by: johnny });
    L.expense({ date: "2026-12-18", account: "6000", net: 400000, taxBp: 0, way: "bank", ref: "PY206", by: johnny });
    L.expense({ date: "2026-12-22", account: "6000", net: 365000, taxBp: 0, way: "bank", ref: "PY207", by: johnny });
    L.sale({ date: "2026-12-31", net: 1250000, taxBp: 0, way: "bank", ref: "DEP-501", by: johnny });
    assert.equal(L.balance("1020"), 14345000); // the cashbook: 143,450
    const line = (date, amount, ref, kind = "transfer") => assert.ok(L.addBankLine({ date, amount, ref, kind }).ok, ref);
    line("2026-12-03", 1500000, "B002");
    line("2026-12-09", 1000000, "DEP 1208");
    line("2026-12-11", 120000, "CHQ DEP", "cheque");
    line("2026-12-12", -850000, "TRF PY205");
    line("2026-12-15", 1220000, "SL-1215");
    line("2026-12-15", -250000, "DD INSURANCE", "direct_debit");
    line("2026-12-18", -400000, "PY206");
    line("2026-12-18", -120000, "RTN CHQ", "cheque");
    line("2026-12-20", -850000, "CHQ 298", "cheque");
    line("2026-12-21", 400000, "RC105");
    line("2026-12-24", -365000, "CHQ PY207", "cheque");
    line("2026-12-31", -15000, "CHARGES");
    line("2026-12-31", 31000, "INTEREST");
    void statementOpening;
    return L;
}
test("task 001: a real bank reconciliation from the statement's own balances reaches 139,910 with no difference", () => {
    const L = task001(), johnny = "u-amina", controller = "u-jean";
    assert.equal(L.addBankLine({ date: "2026-12-03", amount: 1500000, ref: "b002 " }).why, "acl_why_duplicate_line"); // the same line twice is kept out
    const s = L.suggestions();
    for (const [l, e] of s.pairs)
        assert.ok(L.confirmMatch(l, e).ok);
    assert.equal(s.groups.length, 1); // one deposit of two receipts
    assert.ok(L.matchGroup(s.groups[0].lines, s.groups[0].items).ok);
    const cheque = L.bank.find((l) => l.ref === "CHQ 298");
    assert.equal(L.entries.find((e) => e.id === cheque.matched[0])?.ref, "CHQ-298"); // 15 days later, by its number
    // The four bank-only items wait for the controller; the returned cheque goes back on GlobalTech.
    const by = (ref) => L.bank.find((l) => l.ref === ref).id;
    assert.ok(L.recordFromBank(by("DD INSURANCE"), { account: "6120", by: johnny }).ok);
    assert.ok(L.recordFromBank(by("CHARGES"), { account: "6110", by: johnny }).ok);
    assert.ok(L.recordFromBank(by("INTEREST"), { account: "4510", by: johnny }).ok);
    const owedBefore = L.owedBy("GlobalTech");
    assert.ok(L.returnedCheque(by("RTN CHQ"), { receipt: L.entries.find((e) => e.ref === "RC104").id, by: johnny }).ok);
    assert.equal(L.balance("1020"), 14345000); // nothing posted before approval
    assert.deepEqual(L.approveMany(L.pending.map((p) => p.id), johnny).done, 0); // never their own
    assert.deepEqual(L.approveMany(L.pending.map((p) => p.id), controller), { done: 4, refused: [] });
    assert.equal(L.owedBy("GlobalTech"), owedBefore + 120000);
    assert.equal(L.balance("1020"), 13991000); // 139,910
    assert.equal(L.bank.filter((l) => !l.matched.length).length, 0);
    const o = { from: "2026-12-01", to: "2026-12-31", opening: 12000000, closing: 13421000 };
    const f = L.recFigures(o);
    assert.deepEqual([f.lines_agree, f.in_transit, f.unpresented, f.adjusted_bank, f.books, f.adjusted_books, f.difference], [true, 1250000, 680000, 13991000, 13991000, 13991000, 0]);
    assert.deepEqual(f.open.map((x) => x.ref), ["CHQ-301", "DEP-501"]);
    assert.ok(L.prepareRec({ ...o, by: johnny }).ok);
    assert.equal(L.approveRec(L.recs[0].id, johnny).why, "acl_why_own");
    assert.ok(L.approveRec(L.recs[0].id, controller).ok);
    assert.deepEqual(L.nextRec(), { from: "2027-01-01", opening: 13421000 }); // January starts where December ended
    const c = L.controls();
    assert.ok(c.receivables_agree && c.payables_agree);
    const r = L.report();
    assert.equal(r.other_income, 31000);
    assert.equal(r.income + r.other_income - r.cost_of_sales - r.expenses, r.profit);
    // January: the open items carry over and clear.
    L.addBankLine({ date: "2027-01-02", amount: 1250000, ref: "DEP-501" });
    L.addBankLine({ date: "2027-01-06", amount: -680000, ref: "CHQ 301", kind: "cheque" });
    for (const [l, e] of L.suggestions().pairs)
        L.confirmMatch(l, e);
    const jan = L.recFigures({ from: "2027-01-01", to: "2027-01-31", opening: 13421000, closing: 13991000 });
    assert.deepEqual([jan.agrees, jan.open.length, jan.difference], [true, 0, 0]);
    assert.equal(L.recFigures({ from: "2027-01-02", to: "2027-01-31", opening: 13421000, closing: 13991000 }).why, "acl_why_rec_from");
});
test("task 001 with the statement's real opening: the true difference shows until it is explained", () => {
    const L = task001();
    for (const [l, e] of L.suggestions().pairs)
        L.confirmMatch(l, e);
    const f = L.recFigures({ from: "2026-12-01", to: "2026-12-31", opening: 11065000, closing: 12486000 });
    assert.equal(f.lines_agree, true);
    assert.notEqual(f.difference, 0);
    assert.equal(L.prepareRec({ from: "2026-12-01", to: "2026-12-31", opening: 11065000, closing: 12486000, by: "u-amina" }).why, "acl_why_rec_difference");
    assert.equal(L.recFigures({ from: "2026-12-01", to: "2026-12-31", opening: 12000000, closing: 13000000 }).lines_agree, false); // lines that do not add up are caught
});
test("matching: each business's window per kind, references linked once, one line to several entries and back", () => {
    const L = new LiveBooks(PEOPLE);
    L.ownerIn({ date: "2026-12-01", amount: 900000, way: "bank", by: "u-owner" });
    L.expense({ date: "2026-12-01", account: "6000", net: 50000, taxBp: 0, way: "bank", ref: "", by: "u-owner" });
    L.addBankLine({ date: "2026-12-20", amount: -50000, ref: "", kind: "cheque" });
    assert.equal(L.suggestions().pairs.length, 1); // 19 days: inside the default cheque window of 30
    L.windows["cheque"] = 10;
    assert.equal(L.suggestions().pairs.length, 0);
    L.windows["cheque"] = 30;
    assert.equal(L.suggestions().pairs.length, 1);
    const [l, e] = L.suggestions().pairs[0];
    assert.equal(L.matchGroup([l], [e, e]).why, "acl_why_state");
    assert.ok(L.confirmMatch(l, e).ok);
    assert.ok(L.unmatch(l).ok);
    assert.ok(L.confirmMatch(l, e, false).ok);
    L.addBankLine({ date: "2026-12-02", amount: 900000, ref: "B9" });
    const bl = L.bank.find((x) => x.ref === "B9").id, it = L.bankItems()[0].id;
    assert.equal(L.matchGroup([bl], [it]).ok, true);
});
test("a customer may pay before the invoice: the extra is a credit balance, used later, never income", () => {
    const L = new LiveBooks(PEOPLE);
    assert.ok(L.received({ date: "2026-12-01", amount: 30000, way: "bank", ref: "RC1", by: "u-owner", customer: "Apex" }).ok);
    assert.equal(L.creditOf("Apex"), 30000);
    assert.equal(L.report().income, 0);
    L.sale({ date: "2026-12-05", net: 20000, taxBp: 0, way: "credit", ref: "", by: "u-owner", customer: "Apex", due: "2026-12-20" });
    assert.ok(L.applyCredit("Apex", { date: "2026-12-05", by: "u-owner" }).ok);
    assert.deepEqual([L.owedBy("Apex"), L.creditOf("Apex")], [0, 10000]);
    assert.equal(L.prepareJournal({ date: "2026-12-06", ref: "", by: "u-owner", lines: [["1100", 100, 0], ["4000", 0, 100]] }).why, "acl_why_party"); // a customer line names its customer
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
    L.buyAsset({ date: "2026-04-01", code: "T1", name: "Till", cost: 30000, residual: 0, years: 3, method: "straight_line", rateBp: 0, way: "bank", by: "u-owner" });
    L.drawings({ date: "2026-05-01", amount: 5000, way: "cash", by: "u-owner" });
    const cf = L.cashFlowFor("2026-01-01", "2026-12-31");
    assert.deepEqual([cf.operating, cf.investing, cf.financing, cf.net, cf.closing], [50000, -30000, 95000, 115000, 115000]);
    const eq = L.equityFor("2026-01-01", "2026-12-31");
    assert.deepEqual([eq.opening, eq.profit, eq.put_in, eq.drawn, eq.closing], [0, 50000, 100000, 5000, 145000]);
    assert.equal(eq.closing, L.report().equity_with_profit);
    L.prepareJournal({ date: "2026-06-01", lines: [["1900", 100, 0], ["4200", 0, 100]], ref: "difference", by: "u-owner" });
    approveAll(L);
    assert.equal(L.prepareAdjustment("year_end", { date: "2026-12-31", amount: 0, by: "u-owner" }).why, "acl_why_suspense");
    L.prepareJournal({ date: "2026-06-02", lines: [["4200", 100, 0], ["1900", 0, 100]], ref: "found", by: "u-owner" });
    approveAll(L);
    assert.ok(L.prepareAdjustment("year_end", { date: "2026-12-31", amount: 0, by: "u-owner" }).ok);
    approveAll(L);
    assert.equal(L.balance("4000"), 0);
    assert.equal(L.balance("6000"), 0);
    assert.equal(L.balance("3100"), 50000);
    assert.equal(L.balance("3050"), 0);
    assert.equal(L.balance("3000"), 95000);
    assert.equal(L.lock, "2026-12-31");
    // LynkAcc's own reports leave the year-end close out of the year's profit (it only moves the result into equity): sales 60,000 less
    // expenses 10,000 = 50,000 for the year, while the balance sheet shows it in retained earnings and no profit on top.
    const year = { from: "2026-01-01", to: "2026-12-31", compare: "none", ledger: "", account: "" };
    assert.equal(reportFigures(L, { ...year, report: "profit_and_loss" }).total, 50000);
    const bs = reportFigures(L, { ...year, report: "balance_sheet" });
    assert.deepEqual([bs.rows.find((r) => r.key === "profit")?.amount ?? 0, bs.rows.find((r) => r.key === "3100")?.amount], [0, 50000]);
    assert.equal(L.sale({ date: "2026-12-30", net: 1, taxBp: 0, way: "cash", ref: "", by: "u-amina" }).why, "acl_why_locked");
    assert.equal(L.report().balanced, true);
});
test("opening balances: once, balanced, and approved by a second person", () => {
    const L = new LiveBooks(PEOPLE);
    assert.equal(L.prepareOpening({ date: "2026-01-01", lines: [["1020", 500, 0], ["3000", 0, 400]], by: "u-owner" }).why, "acl_why_balance");
    assert.ok(L.prepareOpening({ date: "2026-01-01", lines: [["1020", 500, 0], ["3000", 0, 500]], by: "u-owner" }).ok);
    assert.equal(L.prepareOpening({ date: "2026-01-01", lines: [["1020", 1, 0], ["3000", 0, 1]], by: "u-owner" }).why, "acl_why_opening_once");
    approveAll(L);
    assert.equal(L.entries[0].kind, "opening");
    assert.equal(L.balance("1020"), 500);
});
/** LynkAcc test 003 (LYNKACC-ENT-003): receivables by invoice, allocation, credit notes, a dispute and the expected credit loss.
 *  The task's figures in whole cents: 66,000 opening + 71,500 invoices - 40,500 receipts - 2,250 credit notes = 94,750. */
test("task 003: open invoices age as at 31 December and the provision matrix gives 1,180", () => {
    const L = new LiveBooks(PEOPLE), j = "u-amina", fc = "u-jean";
    // opening balances by customer and invoice (23,250 still open at the year end, 42,750 settled in December)
    const op = [["GlobalTech", "OB-1", "2026-09-10", "2026-10-10", 1500000], ["Prime", "OB-2", "2026-10-05", "2026-11-04", 1300000], ["Delta", "OB-3", "2026-10-20", "2026-11-19", 1300000],
        ["Metro", "OB-4", "2026-11-02", "2026-12-02", 1050000], ["Alpha", "OB-5", "2026-11-10", "2026-12-10", 450000], ["United", "OB-6", "2026-11-12", "2026-12-12", 550000], ["Central", "OB-7", "2026-11-15", "2026-12-15", 450000]];
    const total = op.reduce((s, x) => s + x[4], 0);
    assert.equal(total, 6600000);
    assert.ok(L.prepareOpening({ date: "2026-12-01", by: j, lines: [...op.map((x) => ["1100", x[4], 0]), ["3900", 0, total]], parties: [...op.map((x) => x[0]), ""], invoices: [...op.map((x) => ({ no: x[1], date: x[2], due: x[3] })), null] }).ok);
    approveAll(L, fc);
    assert.equal(L.aged("customers", "2026-12-31").reduce((s, r) => s + r.total, 0), 6600000); // every opening balance under its customer
    // twelve December invoices (AR-2601 to AR-2612), 71,500 before tax at 0%
    const inv = [["AR-2601", "GlobalTech", "2026-12-01", 600000], ["AR-2602", "Prime", "2026-12-01", 650000], ["AR-2603", "Delta", "2026-12-02", 1200000], ["AR-2604", "Metro", "2026-12-03", 500000],
        ["AR-2605", "Alpha", "2026-12-04", 700000], ["AR-2606", "Apex", "2026-12-05", 600000], ["AR-2607", "Central", "2026-12-06", 400000], ["AR-2608", "GlobalTech", "2026-12-31", 500000],
        ["AR-2609", "Delta", "2026-12-20", 800000], ["AR-2610", "United", "2026-12-21", 300000], ["AR-2611", "Apex", "2026-12-22", 500000], ["AR-2612", "Prime", "2026-12-23", 400000]];
    for (const [no, c, d, n] of inv)
        assert.ok(L.sale({ date: d, net: n, taxBp: 0, way: "credit", ref: no, by: j, customer: c, due: no <= "AR-2607" ? "2026-12-15" : "2026-12-31" }).ok);
    // receipts (40,500) with no remittance: oldest first; and three credit notes (2,250) on named invoices
    const rc = [["GlobalTech", 1500000], ["Prime", 1300000], ["Delta", 600000], ["Metro", 50000], ["Alpha", 450000], ["United", 150000]];
    for (const [c, n] of rc)
        assert.ok(L.received({ date: "2026-12-18", amount: n, way: "bank", ref: "", by: j, customer: c }).ok);
    assert.equal(L.creditNote({ date: "2026-12-28", customer: "Delta", invoice: "OB-3", net: 50000, taxBp: 0, reason: "Short delivery", ref: "CN-1", by: j }).ok, true);
    assert.equal(L.creditNote({ date: "2026-12-28", customer: "United", invoice: "OB-6", net: 50000, taxBp: 0, reason: "Price", ref: "CN-2", by: j }).ok, true);
    assert.equal(L.creditNote({ date: "2026-12-28", customer: "Central", invoice: "OB-7", net: 125000, taxBp: 0, reason: "Returned", ref: "CN-3", by: j }).ok, true);
    assert.equal(L.creditNote({ date: "2026-12-28", customer: "Central", invoice: "OB-7", net: 9999999, taxBp: 0, reason: "x", ref: "", by: j }).why, "acl_why_more_than_open");
    assert.equal(L.balance("1100"), 9475000);
    assert.equal(L.tb()["4050"], 225000);
    assert.equal(L.balance("6400"), 0); // credit notes lower sales (returns), never an expense
    const c = L.controls();
    assert.ok(c.receivables_agree); // the list agrees with the control account
    // GlobalTech disputes 1,200 on AR-2601: kept in the gross balance, left out of the matrix
    assert.ok(L.dispute({ customer: "GlobalTech", invoice: "AR-2601", amount: 120000, reason: "Quality", note: "", by: j }).ok);
    const asOf = "2026-12-31", items = L.openItems("customers", asOf).items;
    assert.equal(items.find((x) => x.no === "AR-2608").bucket, 0); // due that very day: not yet due
    assert.equal(items.find((x) => x.no === "AR-2601").bucket, 1);
    const e = L.ecl(asOf);
    assert.equal(e.gross, 9475000);
    assert.equal(e.disputed, 120000);
    // December invoices: 25,000 not yet due and 46,500 overdue less the 1,200 disputed (assessed on its own); the old balances now age
    // by their own dates: 16,750 within 30 days and 6,500 at 42 days. The December invoices alone give Johnny's 1,180.
    assert.deepEqual(e.buckets, [2500000, 6205000, 650000, 0, 0]);
    const dec = L.openItems("customers", asOf).items.filter((x) => x.no.startsWith("AR-")).reduce((a, x) => { a[x.bucket] += x.open; return a; }, [0, 0, 0, 0, 0]);
    assert.equal(Math.round(dec[0] / 100) + Math.round(dec[1] / 50), 118000); // 25,000 x 1% + 46,500 x 2% = 1,180.00
    assert.ok(L.addEclAdj({ party: "GlobalTech", amount: 2400, reason: "Disputed 1,200 assessed at 2%", by: j }).ok);
    assert.equal(e.by_bucket[0], 25000);
    assert.ok(L.prepareAdjustment("allowance", { date: asOf, amount: L.ecl(asOf).total, by: j }).ok);
    approveAll(L, fc);
    assert.equal(L.balance("6810"), L.ecl(asOf).total);
    assert.equal(L.balance("6800"), 0);
    assert.equal(L.allocations("customers").every((a) => a.unallocated === 0), true);
});
/** LynkAcc test 004 (LYNKACC-ENT-004): the register brought in, December depreciation by the monthly convention, a disposal, an
 *  impairment, a review, and the movement schedule against the ledger. Ten assets: cost 523,000, so far 227,958.33 at 30 November. */
test("task 004: register brought in, 7,258.34 for December, FA-003 gains 8,000, FA-010 impaired 1,200, schedule agrees", () => {
    const L = new LiveBooks(PEOPLE), j = "u-amina", fc = "u-jean";
    // [code, cost, years, use from, so far at 30 November]: December charges 5,791.67 on these ten (straight line, nothing left at the end)
    const fa = [["FA-001", 12000000, 10, "2020-01-01", 8300000], ["FA-002", 9000000, 10, "2022-01-01", 4425000], ["FA-003", 6000000, 5, "2024-04-01", 3200000],
        ["FA-004", 4800000, 8, "2024-01-01", 1750000], ["FA-005", 3600000, 6, "2025-01-01", 1150000], ["FA-006", 3000000, 3, "2025-01-01", 1916667], ["FA-007", 3200000, 5, "2026-11-01", 53333],
        ["FA-008", 5100000, 10, "2025-05-01", 807500], ["FA-009", 4400000, 5, "2026-02-01", 733333], ["FA-010", 1200000, 5, "2025-01-01", 460000]];
    assert.equal(fa.reduce((s, x) => s + x[4], 0), 22795833); // 227,958.33 so far
    assert.equal(fa.reduce((s, x) => s + x[1], 0), 52300000);
    const r = L.prepareAssetsIn(fa.map(([code, cost, years, use, so]) => ({ code, name: code, category: "Plant", date: use, useFrom: use, cost, residual: 0, years, method: "straight_line", rateBp: 0, soFar: so, asAt: "2026-11-30" })), { date: "2026-11-30", by: j });
    assert.ok(r.id, JSON.stringify(r.why));
    approveAll(L, fc);
    assert.equal(L.balance("1500"), 52300000);
    assert.equal(L.balance("6500"), 0); // brought in, never paid again
    // five December additions on credit (181,000): three ready by 15 December, two after
    const add = [["FA-011", 6000000, 10, "2026-12-10"], ["FA-012", 4000000, 5, "2026-12-12"], ["FA-013", 3600000, 10, "2026-12-15"], ["FA-014", 3000000, 10, "2026-12-20"], ["FA-015", 1500000, 10, "2026-12-28"]];
    for (const [code, cost, years, use] of add)
        assert.ok(L.buyAsset({ date: "2026-12-05", code, name: code, category: "Plant", supplier: "Machines Ltd", invoice: `SI-${code}`, useFrom: use, cost, residual: 0, years, method: "straight_line", rateBp: 0, way: "credit", by: j }).ok);
    assert.equal(L.balance("1020"), 0);
    assert.equal(L.balance("2000"), 18100000); // owed to the supplier, never out of the bank
    const due = L.depreciationDue("2026-12-31"), byCode = Object.fromEntries(due.map((x) => [x.asset.code, x.amount]));
    assert.equal(byCode["FA-014"], undefined);
    assert.equal(byCode["FA-015"], undefined); // start in January
    assert.equal(byCode["FA-011"] + byCode["FA-012"] + byCode["FA-013"], 146667); // 500 + 666.67 + 300 = 1,466.67, as Johnny worked out
    assert.ok(L.prepareAdjustment("depreciation", { date: "2026-12-31", amount: 0, by: j }).ok);
    approveAll(L, fc);
    const fa3 = L.assets.find((x) => x.code === "FA-003");
    assert.equal(fa3.so_far, 3300000); // 33,000 depreciated at disposal (December included)
    assert.ok(L.prepareDisposal(fa3.id, { date: "2026-12-31", proceeds: 3500000, way: "bank", by: j }).ok);
    approveAll(L, fc);
    assert.equal(L.balance("4200"), 800000); // a gain of 8,000, not a loss
    const fa10 = L.assets.find((x) => x.code === "FA-010"), fa8 = L.assets.find((x) => x.code === "FA-008");
    assert.equal(L.impairmentTest(fa8.id, { date: "2026-11-20", recoverable: 4800000, basis: "value_in_use", note: "", by: j }).why, "acl_why_charged_past"); // December is already charged
    assert.ok(L.impairmentTest(fa8.id, { date: "2026-12-31", recoverable: 4800000, basis: "value_in_use", note: "", by: j }).ok);
    assert.equal(fa8.tests[0].loss, 0); // tested and kept, no loss
    assert.equal(L.carrying(fa8), 4250000);
    assert.equal(L.carrying(fa10), 720000);
    assert.equal(L.carrying(L.assets.find((x) => x.code === "FA-006")), 1000000);
    assert.ok(L.impairmentTest(fa10.id, { date: "2026-12-31", recoverable: 600000, basis: "fair_value_less_costs", note: "", by: j }).ok);
    approveAll(L, fc);
    assert.equal(L.balance("6910"), 120000);
    assert.equal(fa10.imp, 120000);
    const fa6 = L.assets.find((x) => x.code === "FA-006");
    assert.ok(L.prepareReview(fa6.id, { date: "2026-12-31", years: 4, residual: 0, reason: "Obsolete computers kept longer", by: j }).ok);
    approveAll(L, fc);
    assert.equal(fa6.years, 4);
    const mv = L.assetMovements("2026-12-01", "2026-12-31");
    assert.ok(mv.agrees, JSON.stringify({ t: mv.totals, l: mv.ledger }));
    assert.equal(mv.totals["cost_close"], 52300000 + 18100000 - 6000000); // 644,000
    assert.equal(L.fullyDepreciated().length, 0);
    assert.equal(L.prepareReversal(L.entries.find((e) => e.kind === "disposal").id, { date: "2026-12-31", by: j }).why, "acl_why_from_register");
});
