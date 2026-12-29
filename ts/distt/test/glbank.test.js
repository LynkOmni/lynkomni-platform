import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { readStatement } from "../src/statements.js";
import { fileHash } from "../src/glbank.js";
import { comparePeriod, dashboard, journalTrail, reportFigures } from "../src/glreport.js";
// Invented sample figures (enterprise step 2c). Every expected figure below is worked out by hand from the lines written here.
const people = [{ id: "u-prep", role: "accountant" }, { id: "u-ctrl", role: "manager" }, { id: "u-cfo", role: "owner" }, { id: "u-ap", role: "staff" }];
const books = () => { const b = new LiveBooks(people); b.now = () => "2026-12-31 10:00"; b.gl.setEntity({ id: "CONTOSO-US", name: "Contoso (sample)", jurisdiction: "US", currency: "USD" }, "u-cfo"); return b; };
const approveLast = (b, who = "u-ctrl") => { const p = b.pending[b.pending.length - 1]; const r = b.approvePending(p.id, who); assert.ok(r.ok, String(r.why)); return r.id; };
const enc = (t) => new TextEncoder().encode(t);
const rowsOf = (text) => readStatement(text).rows.map(([date, amount, ref, desc, kind]) => ({ date: date, amount: amount ? Math.round(Number(amount) * 100) : null, ref: ref, desc: desc, kind: kind }));
test("many bank accounts in their own currencies; each account has its own lines, matches and reconciliations (BNK-001)", () => {
    const b = books();
    const eur = b.addBankAccount({ name: "Euro account", bank: "Sample Bank Europe", currency: "EUR", by: "u-cfo", currencies: ["USD", "EUR"] });
    assert.ok(eur.ok);
    assert.equal(eur.id, "1020.1");
    assert.equal(b.addBankAccount({ name: "Yen", bank: "Sample", currency: "XXX", by: "u-cfo", currencies: ["USD", "EUR"] }).why, "gl_why_currency");
    // a sale paid into the main account and a receipt written in euros into the euro account
    assert.ok(b.sale({ date: "2026-12-02", net: 50000, taxBp: 0, way: "bank", ref: "INV-1", by: "u-prep" }).ok);
    const d = b.draftJournal({ date: "2026-12-03", lines: [["1020.1", 100000, 0], ["4000", 0, 100000]], ref: "EUR receipt", by: "u-prep", currency: "EUR", rate: { num: 108, den: 100, source: "central_bank", date: "2026-12-03" } });
    assert.ok(d.ok, String(d.why));
    assert.ok(b.submitDraft(d.id, "u-prep").ok);
    approveLast(b);
    assert.equal(b.balance("1020.1"), 108000, "in dollars the euro account counts at its rate");
    assert.equal(b.summary().bank, 50000 + 108000, "the bank figure adds every bank account");
    // the main account sees only its own movement; the euro account sees the euro amount
    assert.deepEqual(b.bankItems().map((i) => i.amount), [50000]);
    assert.ok(b.useBank("1020.1").ok);
    assert.equal(b.bankCurrency(), "EUR");
    const eLine = b.addBankLine({ date: "2026-12-04", amount: 100000, ref: "EUR receipt" }).id;
    assert.equal(b.bank.filter(b.onBank).length, 1);
    assert.deepEqual(b.bankItems().map((i) => i.amount), [100000], "in its own currency: 1,000.00 euros");
    assert.ok(b.confirmMatch(eLine, b.bankItems()[0].id).ok);
    assert.equal(b.recordFromBank(eLine, { account: "6000", by: "u-prep" }).why, "acl_why_state");
    assert.ok(b.useBank("1020").ok);
    assert.equal(b.bank.filter(b.onBank).length, 0, "the main account's lines are its own");
    assert.equal(b.useBank("9999").why, "acl_why_account");
});
test("a statement file joins once: a dry run first, duplicate lines kept out, the same file refused, the whole file undone (BNK-004, MDM-004)", () => {
    const b = books();
    const qif = "!Type:Bank\nD12/01/2026\nT-1,250.00\nN1042\nPOffice Supplies\n^\nD12/02/2026\nT5000.00\nPCustomer A\n^\nD12/02/2026\nT5000.00\nPCustomer A\n^\n";
    const rows = rowsOf(qif), dry = b.statementDryRun(rows);
    assert.deepEqual(dry, { good: [1, 2], already: [3], errors: [] }, "the third row repeats the second and is kept out");
    assert.equal(b.bank.length, 0, "a dry run saves nothing");
    const r = b.importStatement({ name: "december.qif", format: "qif", hash: fileHash(enc(qif)), rows, by: "u-prep" });
    assert.ok(r.ok);
    assert.equal(r.added, 2);
    assert.equal(r.kept, 1);
    assert.equal(b.importStatement({ name: "again.qif", format: "qif", hash: fileHash(enc(qif)), rows, by: "u-prep" }).why, "gl_why_same_file");
    const bad = b.statementDryRun([{ date: "2026-13-01", amount: 5, ref: "" }, { date: "2026-12-05", amount: null, ref: "" }]);
    assert.deepEqual(bad.errors, [{ row: 1, why: "acl_why_date" }, { row: 2, why: "acl_why_amount" }]);
    assert.equal(b.importStatement({ name: "bad.csv", format: "csv", hash: "x", rows: [{ date: "2026-13-01", amount: 5, ref: "" }], by: "u-prep" }).why, "gl_why_rows", "nothing joins while a row has a problem");
    // undo the whole file while nothing in it is used
    assert.ok(b.undoStatement(r.id, "u-prep", "2026-12-31").ok);
    assert.equal(b.bank.length, 0);
    assert.ok(b.importStatement({ name: "december.qif", format: "qif", hash: fileHash(enc(qif)), rows, by: "u-prep" }).ok, "an undone file may come in again");
    const line = b.bank[0];
    assert.ok(b.recordFromBank(line.id, { account: "6000", by: "u-prep" }).ok);
    assert.equal(b.undoStatement(b.banks.batches[1].id, "u-prep", "2026-12-31").why, "gl_why_undo_used", "a line waiting for approval stops the undo");
});
test("partial, tolerance and reversed lines; rules only suggest (BNK-003, BNK-004)", () => {
    const b = books();
    b.sale({ date: "2026-12-01", net: 100000, taxBp: 0, way: "bank", ref: "INV-10", by: "u-prep" });
    b.sale({ date: "2026-12-01", net: 20000, taxBp: 0, way: "bank", ref: "INV-11", by: "u-prep" });
    const [s10, s11] = b.entries.map((e) => e.id);
    // partial: 40,000 then 60,000 against the 100,000 sale
    const l1 = b.addBankLine({ date: "2026-12-05", amount: 40000, ref: "INV-10 part" }).id;
    assert.equal(b.matchPartial(l1, s11).why, "gl_why_partial", "a partial line is smaller than what is open");
    assert.ok(b.matchPartial(l1, s10).ok);
    assert.equal(b.bankItems().find((i) => i.id === s10).amount, 60000, "the rest stays open");
    const l2 = b.addBankLine({ date: "2026-12-09", amount: 60000, ref: "INV-10 rest" }).id;
    assert.ok(b.matchPartial(l2, s10).why === "gl_why_partial");
    assert.ok(b.confirmMatch(l2, s10).ok, "the rest matches one to one");
    assert.equal(b.bankItems().some((i) => i.id === s10), false);
    // tolerance: the bank paid 19,995 for the 20,000 sale; the 5 goes to bank charges after a second person, with evidence
    const l3 = b.addBankLine({ date: "2026-12-06", amount: 19995, ref: "INV-11" }).id;
    assert.equal(b.matchWithTolerance(l3, s11, "u-prep").why, "gl_why_tolerance_over", "no tolerance until the business sets one");
    assert.equal(b.setTolerance(501).why, "gl_why_tolerance");
    assert.ok(b.setTolerance(10).ok);
    assert.ok(b.matchWithTolerance(l3, s11, "u-prep").ok);
    const p = b.pending[b.pending.length - 1];
    assert.deepEqual(p.lines, [["6110", 5, 0], ["1020", 0, 5]]);
    assert.equal(b.approvePending(p.id, "u-ctrl").why, "gl_why_evidence", "the difference needs its evidence first");
    assert.ok(b.attach(l3, { name: "remittance.pdf", type: "pdf", size: 1000 }, "u-prep").ok);
    const diff = approveLast(b);
    assert.deepEqual(b.bank.find((l) => l.id === l3).matched, [s11, diff]);
    assert.equal(b.balance("1020"), 100000 + 19995, "the bank in the books equals the bank on the statement");
    // reversals: the bank paid 300 out and took it back
    const r1 = b.addBankLine({ date: "2026-12-10", amount: -300, ref: "REV" }).id, r2 = b.addBankLine({ date: "2026-12-11", amount: 300, ref: "REV back" }).id;
    assert.equal(b.reverseLines(r1, l1).why, "gl_why_reversal");
    assert.ok(b.reverseLines(r1, r2).ok);
    assert.equal(b.summary().bank_unmatched, 0);
    // a saved rule suggests where a fee line goes; it never records it
    assert.ok(b.banks.addRule({ acct: "1020", text: "fee", min: -5000, max: -1, account: "6110", by: "u-prep" }).ok);
    const fee = b.addBankLine({ date: "2026-12-12", amount: -1500, ref: "", desc: "Monthly FEE" }).id;
    assert.deepEqual(b.ruleSuggestions(), [{ line: fee, rule: "mr1", account: "6110" }]);
    assert.equal(b.bank.find((l) => l.id === fee).matched.length, 0);
});
test("an approved reconciliation is locked and reopened only by a manager or owner who did not prepare it, with a reason (BNK-005)", () => {
    const b = books();
    b.sale({ date: "2026-11-03", net: 30000, taxBp: 0, way: "bank", ref: "INV-1", by: "u-prep" });
    const l = b.addBankLine({ date: "2026-11-04", amount: 30000, ref: "INV-1" }).id;
    assert.ok(b.confirmMatch(l, b.entries[0].id).ok);
    const rec = b.prepareRec({ from: "2026-11-01", to: "2026-11-30", opening: 0, closing: 30000, by: "u-prep" });
    assert.ok(rec.ok, String(rec.why));
    assert.ok(b.approveRec(rec.id, "u-ctrl").ok);
    assert.equal(b.unmatch(l).why, "acl_why_state", "locked: its lines cannot be unmatched");
    assert.equal(b.addBankLine({ date: "2026-11-20", amount: 10, ref: "late" }).why, "gl_why_rec_locked", "no line joins a locked period");
    assert.equal(b.reopenRec(rec.id, "u-ctrl", "").why, "gl_why_reopen_reason");
    assert.equal(b.reopenRec(rec.id, "u-prep", "Bank corrected a line").why, "gl_why_reopen_role", "the preparer never reopens");
    assert.equal(b.reopenRec(rec.id, "u-ap", "Bank corrected a line").why, "gl_why_reopen_role", "staff never reopen");
    assert.ok(b.reopenRec(rec.id, "u-cfo", "Bank corrected a line").ok);
    assert.deepEqual(b.banks.reopens.map((r) => [r.by, r.reason]), [["u-cfo", "Bank corrected a line"]]);
    assert.ok(b.unmatch(l).ok, "reopened: the line may change again");
});
test("reports keep their parameters and run again the same; comparison, budget, ledger and drill-through (GL-015, GL-016)", () => {
    const b = books();
    b.sale({ date: "2025-12-10", net: 40000, taxBp: 0, way: "cash", ref: "Last year", by: "u-prep" });
    b.sale({ date: "2026-12-10", net: 70000, taxBp: 0, way: "cash", ref: "This year", by: "u-prep" });
    b.expense({ date: "2026-12-11", account: "6000", net: 15000, taxBp: 0, way: "cash", ref: "Rent", by: "u-prep" });
    const p = { report: "profit_and_loss", from: "2026-12-01", to: "2026-12-31", compare: "same_period_last_year", ledger: "", account: "" };
    const f = reportFigures(b, p);
    assert.equal(f.total, 70000 - 15000, "profit for December 2026");
    assert.equal(f.compareTotal, 40000, "December 2025 beside it");
    assert.deepEqual([f.cFrom, f.cTo], ["2025-12-01", "2025-12-31"]);
    assert.deepEqual(comparePeriod("2026-12-01", "2026-12-31", "previous_period"), ["2026-10-31", "2026-11-30"]);
    const run = b.reps.run(b, p, "u-ctrl");
    assert.ok(b.reps.again(b, run.run.id).same, "unchanged books: the same figures");
    b.expense({ date: "2026-12-20", account: "6000", net: 1000, taxBp: 0, way: "cash", ref: "Late", by: "u-prep" });
    assert.equal(b.reps.again(b, run.run.id).same, false, "a later entry inside the period shows as a change");
    // budget against actual for 2026
    assert.ok(b.reps.setBudget("2026", "6000", 12000).ok);
    const bva = b.reps.run(b, { ...p, report: "budget_vs_actual", from: "2026-01-01" }, "u-ctrl").figures;
    const rent = bva.rows.find((r) => r.key === "6000");
    assert.deepEqual([rent.amount, rent.compare], [16000, 12000]);
    // trial balance always nets to zero by side; ledger and journals list the entries; drill-through to the journal's trail
    const led = reportFigures(b, { ...p, report: "ledger", account: "6000", compare: "none" });
    assert.equal(led.total, 16000);
    assert.equal(led.rows.length, 2);
    const trail = journalTrail(b, led.rows[0].key);
    assert.equal(trail.entry.ref, "Rent");
    assert.ok(trail.audit.length >= 1, "its audit links come with it");
    assert.equal(reportFigures(b, { ...p, report: "nothing" }), null);
});
test("dashboards by role, saved views, bulk matching with preview and undo, account import with undo (UX-001, MDM-004)", () => {
    const b = books();
    for (const [i, n] of [[1, 1000], [2, 2000], [3, 3000]])
        b.sale({ date: `2026-12-0${i}`, net: n, taxBp: 0, way: "bank", ref: `INV-${i}`, by: "u-prep" });
    for (const [i, n] of [[1, 1000], [2, 2000], [3, 3000]])
        b.addBankLine({ date: `2026-12-0${i + 1}`, amount: n, ref: `INV-${i}` });
    const owner = dashboard(b, "owner", "u-cfo", "2026-12-31").map((t) => t.id), staff = dashboard(b, "staff", "u-ap", "2026-12-31").map((t) => t.id);
    assert.deepEqual(owner, ["cash", "owed_by_customers", "owed_to_suppliers", "profit", "waiting_approvals"]);
    assert.deepEqual(staff, ["my_drafts", "my_tasks"]);
    assert.equal(dashboard(b, "manager", "u-ctrl", "2026-12-31").find((t) => t.id === "unmatched_lines").value, 3);
    // saved views are per person
    assert.ok(b.reps.saveView({ owner: "u-ctrl", name: "December bank", page: "acc_reconcile", filters: { from: "2026-12-01" } }).ok);
    assert.equal(b.reps.viewsOf("u-ctrl").length, 1);
    assert.equal(b.reps.viewsOf("u-prep").length, 0);
    // bulk: the preview is the suggested pairs; it runs once and undoes as one step
    const preview = b.suggestions().pairs;
    assert.equal(preview.length, 3);
    const bulk = b.bulkMatch(preview, "u-prep");
    assert.ok(bulk.ok);
    assert.equal(bulk.done, 3);
    assert.equal(b.summary().bank_unmatched, 0);
    assert.ok(b.undoBulk(bulk.id, "u-prep", "2026-12-31").ok);
    assert.equal(b.summary().bank_unmatched, 3);
    assert.equal(b.undoBulk(bulk.id, "u-prep", "2026-12-31").why, "acl_why_state", "undone once");
    // accounts: dry run with row errors, imported once, undone while unused
    const rows = [{ name: "Travel", parent: "6000" }, { name: "Software", parent: "6000" }];
    assert.deepEqual(b.accountsDryRun([...rows, { name: "", parent: "6000" }, { name: "X", parent: "nope" }]), [{ row: 3, why: "acl_why_name" }, { row: 4, why: "acl_why_account" }]);
    const imp = b.importAccounts(rows, "u-prep");
    assert.ok(imp.ok);
    assert.ok(b.isAccount("6000.1") && b.isAccount("6000.2"));
    assert.equal(b.importAccounts(rows, "u-prep").why, "gl_why_same_rows", "the same rows never join twice");
    b.expense({ date: "2026-12-15", account: "6000.1", net: 100, taxBp: 0, way: "cash", ref: "Taxi", by: "u-prep" });
    assert.equal(b.undoImport(imp.id, "u-prep", "2026-12-31").why, "gl_why_undo_used");
    const again = LiveBooks.restore(people, b.snapshot());
    assert.equal(again.reps.imports.length, 1);
    assert.equal(again.reps.views.length, 1);
    assert.equal(again.banks.rules.length, 0);
});
