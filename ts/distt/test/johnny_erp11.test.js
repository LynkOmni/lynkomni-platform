/** Johnny's task ERP-11 (catalog/requirements.v1.json): "Bank reconciliation at scale". Johnny reconciles November 2026 at
 *  Microsoft for the invented sample company Contoso US (US dollars) across six bank accounts in four currencies (dollars, euros,
 *  pounds and yen). He imports MT940, CAMT.053, OFX, QIF, XLSX and CSV statements, meets a duplicate file, a file with a bad row, a bank
 *  reversal, many-to-one, one-to-many, partial and tolerance matches, locks a reconciled month and reopens it with authority. Passes
 *  when duplicates are refused, every difference is explained or held, and a reconciliation locks and reopens only with a second
 *  person. Proves BNK-001, BNK-003, BNK-004 and BNK-005 (owner, 2026-12-03: the cash forecast of BNK-006 is ERP-11B in step 9 and
 *  the bank feeds of BNK-002 are ERP-11C in step 11).
 *
 *  TST-001: every expected figure is a constant worked out by hand from the statements and entries typed here (the working is in
 *  the comment beside it), never computed by the code under test. Money is whole minor units of each account's own currency. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { statementRows } from "../src/accview.js";
import { readStatement, detectFormat, fromTable, readXlsx } from "../src/statements.js";
import { toXlsx } from "../src/outputs.js";
import { fileHash } from "../src/glbank.js";
import { dashboard } from "../src/glreport.js";
const PEOPLE = [{ id: "johnny", role: "accountant" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }, { id: "lee", role: "staff" }];
const CURRENCIES = ["USD", "EUR", "GBP", "JPY"];
const enc = (t) => new TextEncoder().encode(t);
function books() {
    const b = new LiveBooks(PEOPLE);
    b.now = () => "2026-12-02 09:00";
    assert.ok(b.gl.setEntity({ id: "CON-US", name: "Contoso US (sample)", kind: "legal_entity", jurisdiction: "US", currency: "USD", fiscal_start: "01-01", time_zone: "America/Los_Angeles" }, "omar").ok);
    return b;
}
function approveLast(b, who = "ana") {
    const p = b.pending[b.pending.length - 1];
    const r = b.approvePending(p.id, who);
    assert.ok(r.ok, String(r.why));
    return r.id;
}
/** A journal in another currency, approved by a second person; returns the posted journal. */
function fx(b, date, lines, currency, num, den, ref) {
    const d = b.draftJournal({ date, lines, ref, by: "johnny", currency, rate: { num, den, source: "central_bank", date } });
    assert.ok(d.ok, String(d.why));
    assert.ok(b.submitDraft(d.id, "johnny").ok);
    return approveLast(b);
}
/** Reads a statement file the way the Bank page does: format from its content, rows in the account's own decimals, once by its bytes. */
function importFile(b, name, text, decimals) {
    const read = readStatement(text);
    const rows = statementRows(read.header, read.rows, decimals, "2026-12-02");
    return { read, rows, result: b.importStatement({ name, format: read.format, hash: fileHash(enc(text)), rows, by: "johnny" }) };
}
const linesOf = (b) => b.bank.filter(b.onBank);
const line = (b, ref) => linesOf(b).find((l) => l.ref === ref).id;
test("ERP-11: six bank accounts in four currencies reconcile; duplicates refused, every difference explained or held, a locked month reopens only with authority", async () => {
    const b = books();
    // ---- six bank accounts in four currencies (BNK-001) ------------------------------------------------------------------------------
    const add = (name, currency) => { const r = b.addBankAccount({ name, bank: "Sample Bank", currency, by: "omar", currencies: CURRENCIES }); assert.ok(r.ok, String(r.why)); return r.id; };
    const payroll = add("Payroll", "USD"), eurOps = add("Euro operating", "EUR"), eurColl = add("Euro collections", "EUR"), gbp = add("Sterling", "GBP"), jpy = add("Yen", "JPY");
    assert.deepEqual([payroll, eurOps, eurColl, gbp, jpy], ["1020.1", "1020.2", "1020.3", "1020.4", "1020.5"]);
    assert.deepEqual(b.banks.codes(), ["1020", "1020.1", "1020.2", "1020.3", "1020.4", "1020.5"]);
    assert.equal(b.addBankAccount({ name: "Franc", bank: "Sample", currency: "CHF", by: "omar", currencies: CURRENCIES }).why, "gl_why_currency");
    // ==== 1. Main account in dollars, OFX ================================================================================================
    const capital = b.ownerIn({ date: "2026-11-02", amount: 10_000_000, way: "bank", by: "omar" }).id;
    const s1 = b.sale({ date: "2026-11-09", net: 100_000, taxBp: 0, way: "bank", ref: "S-1", by: "lee" }).id;
    const s2 = b.sale({ date: "2026-11-09", net: 250_000, taxBp: 0, way: "bank", ref: "S-2", by: "lee" }).id;
    const s3 = b.sale({ date: "2026-11-09", net: 150_000, taxBp: 0, way: "bank", ref: "S-3", by: "lee" }).id;
    const pay = b.expense({ date: "2026-11-11", account: "6000", net: 400_000, taxBp: 0, way: "bank", ref: "Fabrikam INV-77", by: "johnny" }).id;
    const s4 = b.sale({ date: "2026-11-19", net: 300_000, taxBp: 0, way: "bank", ref: "S-4 Litware", by: "lee" }).id;
    const card = b.expense({ date: "2026-11-21", account: "6000", net: 75_000, taxBp: 0, way: "bank", ref: "Card settlement", by: "johnny" }).id;
    const t = (date, amt, id, name) => `<STMTTRN><TRNTYPE>OTHER<DTPOSTED>${date}<TRNAMT>${amt}<FITID>${id}<NAME>${name}\n`;
    const ofx = `OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>USD<BANKTRANLIST>\n${t("20261102", "100000.00", "CAP-1", "Owner capital")}${t("20261110", "5000.00", "DEP-1110", "Deposit of three receipts")}`
        + `${t("20261112", "-2500.00", "SUP-1", "Fabrikam part 1")}${t("20261113", "-1500.00", "SUP-2", "Fabrikam part 2")}${t("20261120", "1200.00", "PART-1", "Litware part payment")}`
        + `${t("20261122", "-750.04", "CARD-9", "Card settlement")}${t("20261125", "-200.00", "ERR-1", "Debit in error")}${t("20261126", "200.00", "ERR-1R", "Debit in error reversed")}${t("20261130", "-15.00", "FEE-11", "Monthly fee")}`
        + `</BANKTRANLIST><LEDGERBAL><BALAMT>101434.96<DTASOF>20261130</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
    assert.equal(detectFormat(ofx), "ofx");
    const main = importFile(b, "main-nov.ofx", ofx, 2);
    assert.deepEqual([main.result.ok, main.result.added, main.result.kept], [true, 9, 0]);
    // the closing balance by hand: 100,000 + 5,000 - 2,500 - 1,500 + 1,200 - 750.04 - 200 + 200 - 15 = 101,434.96
    assert.equal(main.read.closing, "101434.96");
    assert.deepEqual(importFile(b, "main-nov.ofx", ofx, 2).result.why, "gl_why_same_file", "the same file twice is refused (BNK-004)");
    assert.equal(b.addBankLine({ date: "2026-11-30", amount: -1_500, ref: "FEE-11" }).why, "acl_why_duplicate_line", "a line already in is kept out");
    assert.ok(b.confirmMatch(line(b, "CAP-1"), capital).ok);
    // many-to-one: one deposit of 5,000.00 is three receipts of 1,000 + 2,500 + 1,500
    assert.equal(b.matchGroup([line(b, "DEP-1110")], [s1, s2]).why, "acl_why_not_add_up");
    assert.ok(b.matchGroup([line(b, "DEP-1110")], [s1, s2, s3]).ok);
    // one-to-many: one payment of 4,000.00 left the bank in two parts, 2,500 and 1,500
    assert.ok(b.matchGroup([line(b, "SUP-1"), line(b, "SUP-2")], [pay]).ok);
    // partial: Litware paid 1,200.00 of the 3,000.00; 1,800.00 stays open
    assert.equal(b.matchPartial(line(b, "CAP-1"), s4).why, "acl_why_state", "a matched line is not used twice");
    assert.ok(b.matchPartial(line(b, "PART-1"), s4).ok);
    assert.equal(b.bankItems().find((i) => i.id === s4).amount, 180_000);
    // tolerance: the bank took 750.04 for a 750.00 card settlement; 4 cents is within the 5 cents allowed and is held for evidence
    assert.equal(b.setTolerance(501).why, "gl_why_tolerance", "never above the register's 5.00 maximum");
    assert.equal(b.matchWithTolerance(line(b, "CARD-9"), card, "johnny").why, "gl_why_tolerance_over", "no tolerance set yet");
    assert.ok(b.setTolerance(5).ok);
    const tol = b.matchWithTolerance(line(b, "CARD-9"), card, "johnny");
    assert.ok(tol.ok);
    assert.deepEqual(b.pending.find((p) => p.id === tol.id).lines, [["6110", 4, 0], ["1020", 0, 4]]);
    assert.equal(b.approvePending(tol.id, "ana").why, "gl_why_evidence", "a difference is posted only with its evidence");
    assert.ok(b.attach(line(b, "CARD-9"), { name: "card-settlement-nov.pdf", type: "pdf", size: 18_000 }, "johnny").ok);
    assert.equal(b.approvePending(tol.id, "johnny").why, "acl_why_own");
    assert.ok(b.approvePending(tol.id, "ana").ok);
    // the bank's own reversal: a debit in error and its reversal cancel and need no entry
    assert.equal(b.reverseLines(line(b, "ERR-1"), line(b, "FEE-11")).why, "gl_why_reversal");
    assert.ok(b.reverseLines(line(b, "ERR-1"), line(b, "ERR-1R")).ok);
    // the fee is recorded from the bank line, prepared by one person and approved by another
    assert.ok(b.recordFromBank(line(b, "FEE-11"), { account: "6110", by: "johnny" }).ok);
    approveLast(b);
    assert.deepEqual(b.suggestions().unmatched, [], "every line is matched, reversed or recorded");
    // the reconciliation: statement 10,143,496; books 10,000,000 + 500,000 - 400,000 + 300,000 - 75,000 - 4 - 1,500 = 10,323,496;
    // the only difference is Litware's 1,800.00 not yet in the bank: 10,323,496 - 10,143,496 = 180,000
    const mainRec = b.recFigures({ from: "2026-11-01", to: "2026-11-30", opening: 0, closing: 10_143_496 });
    assert.deepEqual([mainRec.books, mainRec.in_transit, mainRec.unpresented, mainRec.difference, mainRec.agrees], [10_323_496, 180_000, 0, 0, true]);
    assert.deepEqual(mainRec.open.map((x) => [x.id, x.amount]), [[s4, 180_000]], "the difference is explained item by item");
    const r1 = b.prepareRec({ from: "2026-11-01", to: "2026-11-30", opening: 0, closing: 10_143_496, by: "johnny" });
    assert.ok(r1.ok);
    assert.equal(b.approveRec(r1.id, "johnny").why, "acl_why_own");
    assert.ok(b.approveRec(r1.id, "ana").ok);
    // ==== 2. Payroll in dollars, CSV and XLSX: the duplicate file, an overlapping file, a bad row, a bulk match and its undo =========
    assert.ok(b.useBank(payroll).ok);
    const fund = fx(b, "2026-11-03", [[payroll, 2_000_000, 0], ["3000", 0, 2_000_000]], "USD", 1, 1, "Funding");
    const wages = fx(b, "2026-11-28", [["6300", 1_250_000, 0], [payroll, 0, 1_250_000]], "USD", 1, 1, "Payroll November");
    const csvA = "Date,Amount,Reference,Description\n2026-11-03,20000.00,FUND-11,Funding from the owner\n2026-11-28,-12500.00,PAY-NOV,Payroll November\n";
    const a = importFile(b, "payroll-nov.csv", csvA, 2);
    assert.deepEqual([a.result.ok, a.result.added], [true, 2]);
    assert.equal(importFile(b, "payroll-nov (1).csv", csvA, 2).result.why, "gl_why_same_file", "the same file under another name is still the same file");
    // the bank's Excel export of the last days: a title row above its header, the payroll line again and a fee
    const money = (minor) => ({ text: "", minor, decimals: 2 });
    const xlsx = toXlsx({ title: "Payroll", about: [], lang: "en", dir: "ltr", file: "payroll", sections: [{ heading: "Sample Bank statement", table: { head: ["Date", "Amount", "Reference", "Description"],
                    rows: [["2026-11-28", money(-1_250_000), "PAY-NOV", "Payroll November"], ["2026-11-30", money(-3_500), "FEE-P", "Payroll fee"]] } }] });
    const xread = fromTable(await readXlsx(xlsx)), xrows = statementRows(xread.header, xread.rows, 2, "2026-12-02");
    assert.deepEqual(xrows.map((r) => [r.date, r.amount, r.ref]), [["2026-11-28", -1_250_000, "PAY-NOV"], ["2026-11-30", -3_500, "FEE-P"]], "the header is found below the title");
    const dry = b.statementDryRun(xrows);
    assert.deepEqual([dry.good, dry.already, dry.errors], [[2], [1], []]);
    const bFile = { result: b.importStatement({ name: "payroll-nov.xlsx", format: "xlsx", hash: fileHash(xlsx), rows: xrows, by: "johnny" }) };
    assert.deepEqual([bFile.result.added, bFile.result.kept], [1, 1], "the line already in is kept out");
    assert.ok(b.undoStatement(bFile.result.id, "johnny", "2026-12-02").ok, "the whole second file is undone as one");
    assert.equal(linesOf(b).length, 2);
    const bad = importFile(b, "payroll-bad.csv", "Date,Amount,Reference\n2026-11-31,-10.00,X\n", 2);
    assert.equal(bad.result.why, "gl_why_rows", "nothing joins while a row has a problem");
    assert.deepEqual(b.statementDryRun(bad.rows).errors, [{ row: 1, why: "acl_why_date" }]);
    const bulk = b.bulkMatch([[line(b, "FUND-11"), fund], [line(b, "PAY-NOV"), wages]], "johnny");
    assert.deepEqual([bulk.ok, bulk.done, bulk.skipped], [true, 2, 0]);
    assert.ok(b.undoBulk(bulk.id, "johnny", "2026-12-02").ok);
    assert.equal(linesOf(b).filter((l) => l.matched.length).length, 0, "undone as one step");
    assert.equal(b.bulkMatch([[line(b, "FUND-11"), fund], [line(b, "PAY-NOV"), wages]], "johnny").done, 2);
    // statement 20,000.00 - 12,500.00 = 7,500.00 = books 2,000,000 - 1,250,000 = 750,000
    const r2 = b.prepareRec({ from: "2026-11-01", to: "2026-11-30", opening: 0, closing: 750_000, by: "johnny" });
    assert.ok(r2.ok, String(r2.why));
    assert.ok(b.approveRec(r2.id, "ana").ok);
    // ==== 3. Euro operating, MT940: a fee in euros, a reconciled month locked and reopened with authority ===========================
    assert.ok(b.useBank(eurOps).ok);
    assert.equal(b.bankCurrency(), "EUR");
    const inv9 = fx(b, "2026-11-05", [[eurOps, 1_500_000, 0], ["4000", 0, 1_500_000]], "EUR", 108, 100, "INV-EU-9");
    const sup3 = fx(b, "2026-11-18", [["6000", 420_000, 0], [eurOps, 0, 420_000]], "EUR", 108, 100, "SUP-EU-3");
    const mt940 = ":20:STMT-EUR-NOV\n:25:IE00SAMPLE0001\n:28C:11/1\n:60F:C261031EUR0,00\n:61:2611051105C15000,00NTRFINV-EU-9//B1\n:86:Northwind Europe BV (sample)\n"
        + ":61:2611181118D4200,00NTRFSUP-EU-3//B2\n:86:Fabrikam Ireland (sample)\n:61:2611301130D25,00NCHGFEE-NOV//B3\n:86:Account fee\n:62F:C261130EUR10775,00\n";
    assert.equal(detectFormat(mt940), "mt940");
    const m = importFile(b, "eur-ops-nov.sta", mt940, 2);
    assert.deepEqual([m.result.added, m.read.opening, m.read.closing], [3, "0.00", "10775.00"]); // 15,000 - 4,200 - 25 = 10,775.00
    assert.ok(b.confirmMatch(line(b, "INV-EU-9"), inv9).ok);
    assert.ok(b.confirmMatch(line(b, "SUP-EU-3"), sup3).ok);
    // a euro fee cannot be recorded from the line as dollars; it is written as a euro journal and matched
    assert.equal(b.recordFromBank(line(b, "FEE-NOV"), { account: "6110", by: "johnny" }).why, "gl_why_bank_foreign");
    const fee = fx(b, "2026-11-30", [["6110", 2_500, 0], [eurOps, 0, 2_500]], "EUR", 108, 100, "FEE-NOV");
    assert.ok(b.confirmMatch(line(b, "FEE-NOV"), fee).ok);
    assert.equal(b.balance(eurOps), 1_163_700, "in dollars: (1,500,000 - 420,000 - 2,500) x 1.08 = 1,077,500 x 1.08 = 1,163,700");
    const r3 = b.prepareRec({ from: "2026-11-01", to: "2026-11-30", opening: 0, closing: 1_077_500, by: "johnny" });
    assert.ok(r3.ok, String(r3.why));
    assert.equal(b.recFigures({ from: "2026-11-01", to: "2026-11-30", opening: 0, closing: 1_077_500 }).books, 1_077_500, "reconciled in euros");
    assert.ok(b.approveRec(r3.id, "ana").ok);
    // locked: nothing joins a reconciled month, typed or from a file
    assert.equal(b.addBankLine({ date: "2026-11-20", amount: 300, ref: "INT-NOV" }).why, "gl_why_rec_locked");
    assert.deepEqual(b.statementDryRun([{ date: "2026-11-20", amount: 300, ref: "INT-NOV" }]).errors, [{ row: 1, why: "gl_why_rec_locked" }]);
    assert.equal(b.unmatch(line(b, "INV-EU-9")).why, "acl_why_state", "a reconciled match is not taken back");
    // reopened only by a manager or the owner who did not prepare it, with a reason, and approved again by a second person
    assert.equal(b.reopenRec(r3.id, "lee", "Value date").why, "gl_why_reopen_role");
    assert.equal(b.reopenRec(r3.id, "johnny", "Value date").why, "gl_why_reopen_role", "never the preparer");
    assert.equal(b.reopenRec(r3.id, "ana", " ").why, "gl_why_reopen_reason");
    assert.ok(b.reopenRec(r3.id, "ana", "The bank corrected the value date of SUP-EU-3").ok);
    assert.deepEqual(b.banks.reopens.map((x) => [x.by, x.reason]), [["ana", "The bank corrected the value date of SUP-EU-3"]]);
    assert.ok(b.addBankLine({ date: "2026-11-20", amount: 300, ref: "INT-NOV" }).ok, "open again");
    assert.equal(b.approveRec(r3.id, "omar").why, "acl_why_rec_changed", "approving again checks the figures again");
    assert.ok(b.addBankLine({ date: "2026-11-21", amount: -300, ref: "INT-NOV-R" }).ok);
    assert.ok(b.reverseLines(line(b, "INT-NOV"), line(b, "INT-NOV-R")).ok);
    assert.equal(b.approveRec(r3.id, "johnny").why, "acl_why_own");
    assert.ok(b.approveRec(r3.id, "omar").ok);
    // ==== 4. Euro collections, CAMT.053: one credit for two receipts =================================================================
    assert.ok(b.useBank(eurColl).ok);
    const c1 = fx(b, "2026-11-14", [[eurColl, 200_000, 0], ["4000", 0, 200_000]], "EUR", 108, 100, "COLL-A");
    const c2 = fx(b, "2026-11-15", [[eurColl, 300_000, 0], ["4000", 0, 300_000]], "EUR", 108, 100, "COLL-B");
    const bal = (cd, amt) => `<Bal><Tp><CdOrPrtry><Cd>${cd}</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">${amt}</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-11-30</Dt></Dt></Bal>`;
    const camt = `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt>${bal("OPBD", "0.00")}${bal("CLBD", "5000.00")}`
        + `<Ntry><NtryRef>COLL-1116</NtryRef><Amt Ccy="EUR">5000.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><BookgDt><Dt>2026-11-16</Dt></BookgDt><NtryDtls><TxDtls><RmtInf><Ustrd>Collections batch</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry></Stmt></BkToCstmrStmt></Document>`;
    const cm = importFile(b, "eur-coll-nov.xml", camt, 2);
    assert.deepEqual([cm.read.format, cm.result.added, cm.read.closing], ["camt.053", 1, "5000.00"]);
    assert.ok(b.matchGroup([line(b, "COLL-1116")], [c1, c2]).ok, "2,000.00 + 3,000.00 = 5,000.00 euros");
    const r4 = b.prepareRec({ from: "2026-11-01", to: "2026-11-30", opening: 0, closing: 500_000, by: "johnny" });
    assert.ok(r4.ok, String(r4.why));
    assert.ok(b.approveRec(r4.id, "ana").ok);
    // ==== 5. Sterling, QIF ================================================================================================================
    assert.ok(b.useBank(gbp).ok);
    const uk = fx(b, "2026-11-12", [[gbp, 800_000, 0], ["4000", 0, 800_000]], "GBP", 127, 100, "UK-INV-2");
    const qif = "!Type:Bank\nD11/12/2026\nT8,000.00\nNUK-INV-2\nPContoso UK customer (sample)\n^\n";
    const q = importFile(b, "sterling-nov.qif", qif, 2);
    assert.deepEqual([q.read.format, q.rows[0].date, q.rows[0].amount], ["qif", "2026-11-12", 800_000], "month first: 11/12 is 12 November");
    assert.ok(b.confirmMatch(line(b, "UK-INV-2"), uk).ok);
    const r5 = b.prepareRec({ from: "2026-11-01", to: "2026-11-30", opening: 0, closing: 800_000, by: "johnny" });
    assert.ok(r5.ok, String(r5.why));
    assert.ok(b.approveRec(r5.id, "ana").ok);
    // ==== 6. Yen, CSV: a currency with no decimals ======================================================================================
    assert.ok(b.useBank(jpy).ok);
    const jp = fx(b, "2026-11-15", [[jpy, 1_500_000, 0], ["4000", 0, 1_500_000]], "JPY", 67, 10_000, "JP-INV-4");
    assert.equal(b.balance(jpy), 1_005_000, "1,500,000 yen x 0.0067 = 10,050.00 dollars = 1,005,000 cents");
    const jcsv = "Date,Amount,Reference,Description\n2026-11-15,1500000,JP-INV-4,Tanaka Trading (sample)\n";
    assert.equal(statementRows(readStatement(jcsv).header, readStatement(jcsv).rows, 2, "2026-12-02")[0].amount, 150_000_000, "read as cents it would be a hundred times too much");
    const j = importFile(b, "yen-nov.csv", jcsv, 0);
    assert.equal(j.rows[0].amount, 1_500_000, "read in yen, which has no decimals");
    assert.ok(b.confirmMatch(line(b, "JP-INV-4"), jp).ok);
    const r6 = b.prepareRec({ from: "2026-11-01", to: "2026-11-30", opening: 0, closing: 1_500_000, by: "johnny" });
    assert.ok(r6.ok, String(r6.why));
    assert.ok(b.approveRec(r6.id, "ana").ok);
    // ==== the whole picture ==============================================================================================================
    // every account reconciled and approved by someone other than its preparer
    assert.equal(b.recs.length, 6);
    assert.ok(b.recs.every((r) => r.approvedBy && r.approvedBy !== r.by));
    // the bank in dollars: 10,323,496 + 750,000 + 1,163,700 + 540,000 (5,000 euros x 1.08) + 1,016,000 (8,000 pounds x 1.27) + 1,005,000 = 14,798,196
    assert.equal(b.summary().bank, 14_798_196);
    assert.ok(b.useBank("1020").ok);
    const tiles = Object.fromEntries(dashboard(b, "manager", "ana", "2026-12-02").map((x) => [x.id, x.value]));
    assert.equal(tiles["unmatched_lines"], 0, "nothing left unexplained");
    assert.equal(b.pending.length, 0, "nothing held");
});
