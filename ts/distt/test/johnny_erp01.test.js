/** Johnny's task ERP-01 (catalog/requirements.v1.json): "Month-end close". Johnny closes November 2026 at Microsoft for two
 *  invented sample group companies, Contoso US (US dollars) and Contoso Ireland (euros). He posts, accrues and revalues across both
 *  entities, works the close checklist, locks the month, then reopens one period with approval. Passes when every entity closes and
 *  reopening needs a second person and is audited. Proves GL-001 to GL-016, SOD-001, ORG-001, ORG-002, AUD-001, DAT-001, UX-001,
 *  MDM-003 to MDM-005, AUT-001, DOC-001 and TST-001.
 *
 *  TST-001: every expected figure below is a constant worked out by hand from the figures typed here (the working is in the comment
 *  beside it), never computed by the code under test. Money is whole cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { journalTrail, dashboard, GlReports } from "../src/glreport.js";
import { verifyAudit } from "../src/glcore.js";
const PEOPLE = [{ id: "johnny", role: "accountant" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }, { id: "lee", role: "staff" }];
const EUR_AT_108 = { num: 108, den: 100, source: "central_bank", date: "2026-11-03" };
function company(id, name, country, currency, zone) {
    const b = new LiveBooks(PEOPLE);
    b.now = () => "2026-12-02 09:00";
    assert.ok(b.gl.setEntity({ id, name, kind: "legal_entity", jurisdiction: country, currency, fiscal_start: "01-01", time_zone: zone }, "omar").ok);
    return b;
}
/** Approves the newest waiting item as someone else, and returns the posted journal. */
function approveLast(b, who = "ana") {
    const p = b.pending[b.pending.length - 1];
    const r = b.approvePending(p.id, who);
    assert.ok(r.ok, String(r.why));
    return r.id;
}
const posted = (b, id) => b.entries.find((e) => e.id === id);
function closeChecklist(b, month) {
    for (const t of b.ctl.calendar(month))
        assert.ok(b.ctl.markDone(month, t.id, t.owner || "johnny").ok, t.id);
}
test("ERP-01: two entities post, accrue and revalue November, close it, and reopen it only with a second person", () => {
    // ---- the group: two legal entities, each with its own currency, time zone and books (ORG-001) --------------------------------
    const us = company("CON-US", "Contoso US (sample)", "US", "USD", "America/Los_Angeles");
    const ie = company("CON-IE", "Contoso Ireland (sample)", "IE", "EUR", "Europe/Dublin");
    assert.equal(us.gl.setEntity({ jurisdiction: "USA" }, "omar").why, "gl_why_jurisdiction");
    assert.equal(us.gl.setEntity({ currency: "XYZ" }, "omar").why, "gl_why_currency");
    // DAT-001: UTC kept, the business date in the entity's own time zone. 05:00 UTC on 1 December is 21:00 on 30 November in Los Angeles (UTC-8).
    assert.equal(us.gl.businessDate("2026-12-01T05:00:00Z"), "2026-11-30");
    assert.equal(ie.gl.businessDate("2026-12-01T05:00:00Z"), "2026-12-01");
    // ---- the US books: parallel ledgers, dimensions, master records --------------------------------------------------------------
    assert.ok(us.gl.addLedger("local_gaap", "omar").ok); // L2 beside the leading IFRS ledger (GL-001)
    assert.equal(us.gl.addLedger("local_gaap", "omar").why, "gl_why_twice");
    assert.ok(us.gl.addDimValue("department", "FIN", "Finance", "omar").ok);
    assert.ok(us.gl.addDimValue("department", "OPS", "Operations", "omar").ok);
    assert.ok(us.gl.require("6120", ["department"], "omar").ok); // insurance needs a department (GL-013)
    assert.ok(us.gl.setMaster("customer", "C-100", { name: "Northwind Europe (sample)", owner: "johnny" }, { from: "2026-01-01", source: "manual", by: "johnny" }).ok);
    assert.ok(us.gl.setMaster("customer", "C-100", { name: "Northwind Europe BV (sample)", owner: "johnny" }, { from: "2026-07-01", source: "crm", by: "johnny" }).ok);
    assert.equal(us.gl.setMaster("customer", "C-100", { name: "x" }, { from: "2026-03-01", source: "manual", by: "johnny" }).why, "gl_why_back_dated");
    assert.equal(us.gl.masterOn("customer", "C-100", "2026-06-30").data["name"], "Northwind Europe (sample)"); // the version in force that day (MDM-003)
    assert.equal(us.gl.masterOn("customer", "C-100", "2026-11-30").data["name"], "Northwind Europe BV (sample)");
    assert.deepEqual(us.gl.quality("customer", "C-100"), { score: 100, failed: [] }); // five checks, all met: 5 x 20 = 100
    // ---- November in the US: owner's capital, a euro bank account, a euro sale and a euro bill ------------------------------------
    assert.ok(us.ownerIn({ date: "2026-11-02", amount: 50_000_000, way: "bank", by: "omar" }).ok); // 500,000.00 dollars
    const eurBank = us.addBankAccount({ name: "Euro operating", bank: "Sample Bank Europe", currency: "EUR", by: "omar", currencies: ["USD", "EUR"] });
    assert.equal(eurBank.id, "1020.1");
    // 10,000.00 euros bought at 1.10: 1,000,000 x 110 / 100 = 1,100,000 cents of dollars
    let d = us.draftJournal({ date: "2026-11-03", lines: [["1020.1", 1_000_000, 0], ["1020", 0, 1_000_000]], ref: "Buy euros", by: "johnny", currency: "EUR", rate: { num: 110, den: 100, source: "provider", date: "2026-11-03" } });
    assert.equal(d.ok, true, String(d.why));
    assert.equal(us.stateOf("x"), null);
    assert.equal(us.drafts.find((x) => x.id === d.id).state, "draft"); // GL-004: draft, then submitted, then posted
    assert.ok(us.submitDraft(d.id, "johnny").ok);
    assert.equal(us.approvePending(us.pending[0].id, "johnny").why, "acl_why_own"); // never the preparer
    const buy = approveLast(us);
    assert.equal(us.balance("1020.1"), 1_100_000);
    assert.deepEqual(us.entries.find((e) => e.id === buy).cur, { code: "EUR", rate: { num: 110, den: 100, source: "provider", date: "2026-11-03" }, tx: [[1_000_000, 0], [0, 1_000_000]] }, "transaction amounts and the rate with its source and date are kept (GL-002)");
    // a sale of 20,000.00 euros to Northwind at 1.08: 2,000,000 x 108 / 100 = 2,160,000
    d = us.draftJournal({ date: "2026-11-05", lines: [["1100", 2_000_000, 0], ["4000", 0, 2_000_000]], parties: ["Northwind Europe BV (sample)", ""], ref: "INV-EU-1", by: "johnny", currency: "EUR", rate: EUR_AT_108 });
    assert.ok(us.submitDraft(d.id, "johnny").ok);
    approveLast(us);
    // a bill of 3,000.00 euros from Fabrikam at 1.08: 300,000 x 108 / 100 = 324,000
    d = us.draftJournal({ date: "2026-11-06", lines: [["6000", 300_000, 0], ["2000", 0, 300_000]], parties: ["", "Fabrikam Ireland (sample)"], ref: "BILL-EU-7", by: "johnny", currency: "EUR", rate: EUR_AT_108 });
    assert.ok(us.submitDraft(d.id, "johnny").ok);
    approveLast(us);
    // GL-010: two euro costs of 3.33 and the euro bank at 1.0833. Each line on its own, half up: 333 x 1.0833 = 360.7389 -> 361 twice,
    // 666 x 1.0833 = 721.4778 -> 721. Debits 722, credits 721: one visible rounding line of 1 cent to exchange gains (4400).
    d = us.draftJournal({ date: "2026-11-07", lines: [["6000", 333, 0], ["6000", 333, 0], ["1020.1", 0, 666]], ref: "Card fees EUR", by: "johnny", currency: "EUR", rate: { num: 10833, den: 10000, source: "provider", date: "2026-11-07" } });
    assert.deepEqual(us.drafts.find((x) => x.id === d.id).lines, [["6000", 361, 0], ["6000", 361, 0], ["1020.1", 0, 721], ["4400", 0, 1]]);
    assert.ok(us.submitDraft(d.id, "johnny").ok);
    approveLast(us);
    // GL-005: at least two lines, real accounts, debits equal credits
    assert.equal(us.draftJournal({ date: "2026-11-08", lines: [["6000", 100, 0]], ref: "one line", by: "johnny" }).why, "acl_why_two_lines");
    assert.equal(us.draftJournal({ date: "2026-11-08", lines: [["6000", 100, 0], ["1020", 0, 99]], ref: "apart", by: "johnny" }).why, "acl_why_balance");
    assert.equal(us.draftJournal({ date: "2026-11-08", lines: [["9999", 100, 0], ["1020", 0, 100]], ref: "no account", by: "johnny" }).why, "acl_why_account");
    // GL-013: the insurance line needs its department, and only an open one
    assert.equal(us.draftJournal({ date: "2026-11-09", lines: [["6120", 120_000, 0], ["1020", 0, 120_000]], ref: "Insurance", by: "johnny" }).why, "gl_why_needs_dimension");
    d = us.draftJournal({ date: "2026-11-09", lines: [["6120", 120_000, 0], ["1020", 0, 120_000]], dims: [{ department: "OPS" }, {}], ref: "Insurance", by: "johnny" });
    assert.ok(d.ok);
    assert.ok(us.submitDraft(d.id, "johnny").ok);
    approveLast(us);
    // GL-001: a tax-ledger-only adjustment reaches the local ledger and never the leading one
    d = us.draftJournal({ date: "2026-11-10", lines: [["6000", 5_000, 0], ["2900", 0, 5_000]], ledgers: ["L2"], ref: "Local GAAP provision", by: "johnny" });
    assert.ok(us.submitDraft(d.id, "johnny").ok);
    approveLast(us);
    assert.equal(us.balance("2900"), 0, "leading ledger");
    us.readLedger = "L2";
    assert.equal(us.balance("2900"), 5_000);
    us.readLedger = null;
    // GL-009: a statistical journal (head count) never reaches the trial balance
    assert.ok(us.gl.recordMemo({ cls: "statistical", date: "2026-11-30", account: "6300", measure: "people", qty: 42_000, amount: 0, ref: "Head count", by: "johnny" }).ok);
    assert.equal(us.gl.recordMemo({ cls: "statistical", date: "2026-11-30", account: "6300", measure: "people", qty: 1_000, amount: 5, ref: "x", by: "johnny" }).why, "gl_why_statistical");
    assert.equal(us.balance("6300"), 0);
    // ---- an approval rule with delegation (SOD-001): manual journals of 10,000.00 and more need a manager, then the owner ----------
    assert.ok(us.ctl.addRule({ kind: "manual_journal", from: 1_000_000, to: null, risk: "normal", roles: ["manager", "owner"] }).ok);
    const big = us.sendJournal({ date: "2026-11-12", lines: [["6000", 1_500_000, 0], ["1020", 0, 1_500_000]], ref: "Consulting retainer", by: "johnny" });
    assert.ok(big.ok);
    assert.equal(us.approvePending(big.id, "lee").why, "gl_why_step_role"); // staff cannot take the manager's step
    assert.ok(us.approvePending(big.id, "ana").ok); // step 1 of 2: still waiting
    assert.ok(us.pending.some((p) => p.id === big.id));
    assert.equal(us.approvePending(big.id, "ana").why, "acl_why_own", "one person takes one step only");
    assert.ok(us.ctl.delegate({ from: "omar", to: "lee", start: "2026-12-01", end: "2026-12-05" }).ok); // the owner is away; Lee acts for him
    assert.ok(us.approvePending(big.id, "lee").ok);
    assert.ok(!us.pending.some((p) => p.id === big.id), "posted after both steps");
    // ---- November in Ireland and the intercompany charge across currencies ---------------------------------------------------------
    assert.ok(ie.ownerIn({ date: "2026-11-02", amount: 20_000_000, way: "bank", by: "omar" }).ok); // 200,000.00 euros
    // the US charges Ireland 1,200.00 dollars of management fees; Ireland writes it in dollars at 0.92: 120,000 x 92 / 100 = 110,400 euro cents
    assert.equal(us.chargeGroup(ie, { date: "2026-11-20", amount: 120_000, income: "4060", cost: "5050", ref: "IC-NOV", by: "johnny" }).why, "gl_why_rate");
    assert.ok(us.chargeGroup(ie, { date: "2026-11-20", amount: 120_000, income: "4060", cost: "5050", ref: "IC-NOV", by: "johnny", rate: { num: 92, den: 100, source: "contract", date: "2026-11-20" } }).ok);
    assert.equal(us.chargeGroup(ie, { date: "2026-11-20", amount: 120_000, income: "4060", cost: "5050", ref: "IC-NOV", by: "johnny", rate: { num: 92, den: 100, source: "contract", date: "2026-11-20" } }).why, "gl_why_twice", "the same charge once (GL-006)");
    approveLast(us);
    approveLast(ie);
    assert.equal(us.balance("1600"), 120_000);
    assert.equal(ie.balance("2700"), 110_400);
    assert.equal(ie.balance("5050"), 110_400);
    const icIe = ie.entries.find((e) => e.src === "intercompany");
    assert.deepEqual(icIe.cur.tx, [[120_000, 0], [0, 120_000]], "Ireland owes exactly the 1,200.00 dollars the US is owed");
    assert.deepEqual(icIe.dims[1], { intercompany_partner: "CON-US" });
    // ORG-002: each entity's accounts map to the group chart
    for (const a of ["1020", "1020.1", "1100", "1600", "2000", "3000", "4000", "4060", "4400", "6000", "6120", "2010", "2900"])
        us.gl.mapToGroup(a, a.slice(0, 4), "omar");
    assert.deepEqual(us.gl.unmapped(us.entries.flatMap((e) => e.lines.map(([a]) => a))), []);
    assert.deepEqual(ie.gl.unmapped(ie.entries.flatMap((e) => e.lines.map(([a]) => a))), ["1020", "2700", "3000", "5050"], "Ireland still has four to map");
    for (const a of ["1020", "2700", "3000", "5050", "4400"])
        ie.gl.mapToGroup(a, a, "omar");
    // ---- recurring journal (GL-011, AUT-001): tried first on its own, then run once per date --------------------------------------
    const tpl = us.ctl.saveTemplate("Office rent", [["6000", 800_000, 0], ["1020", 0, 800_000]], "johnny");
    assert.ok(us.ctl.addRecurrence({ template: tpl.id, every: "month", day: 25, from: "2026-11-25", owner: "johnny" }).ok);
    const tried = us.runRecurring("2026-11-30", true);
    assert.deepEqual(tried.map((x) => [x.day, x.made]), [["2026-11-25", false]]);
    assert.equal(us.drafts.filter((x) => x.env.src === "recurring").length, 0, "trying writes nothing");
    assert.deepEqual(us.runRecurring("2026-11-30").map((x) => x.made), [true]);
    assert.deepEqual(us.runRecurring("2026-11-30"), [], "each date once");
    approveLast(us);
    // ---- soft close: ordinary postings move to December, approved adjustments still land in November (GL-007, GL-012) ------------
    assert.ok(us.closePeriod("2026-11", "soft_closed", "ana").ok);
    const late = us.sale({ date: "2026-11-29", net: 10_000, taxBp: 0, way: "bank", ref: "Late till sale", by: "lee" });
    const lateE = us.entries.find((e) => e.id === late.id);
    assert.deepEqual([lateE.date, lateE.movedFrom], ["2026-12-01", "2026-11-29"], "never refused: posted on the first open day, keeping the day it was meant for");
    // the accrual of 4,500.00 of audit fees: 6000 debit, 2010 credit, and back out on 1 December
    assert.ok(us.prepareAdjustment("accrual", { date: "2026-11-30", amount: 450_000, account: "6000", by: "johnny" }).ok);
    assert.equal(posted(us, approveLast(us)).date, "2026-11-30");
    assert.equal(us.balance("2010"), 0, "the accrual reverses itself on 1 December");
    assert.equal(us.tb("2026-11-30")["2010"], 450_000, "owed at 30 November, shown on its own (credit) side");
    // ---- the revaluation of euros at the month end, 1.10 (GL-002) ------------------------------------------------------------------
    // The euro bank: 1,000,000 in, 666 out = 999,334 euro cents, booked 1,100,000 - 721 = 1,099,279; at 1.10 = 1,099,267.4 -> 1,099,267; difference -12.
    // Northwind owes 2,000,000 euro cents booked 2,160,000; at 1.10 = 2,200,000; difference +40,000.
    // Fabrikam is owed 300,000 euro cents booked 324,000; at 1.10 = 330,000; the liability grows by 6,000.
    // Net gain 40,000 - 12 - 6,000 = 33,988 to exchange gains (4400).
    const at110 = { num: 110, den: 100, source: "central_bank", date: "2026-11-30" };
    const pre = us.revaluation("EUR", at110, "2026-11-30");
    assert.equal(pre.why, null);
    assert.deepEqual(pre.lines, [["1020.1", 0, 12], ["1100", 40_000, 0], ["2000", 0, 6_000], ["4400", 0, 33_988]]);
    assert.deepEqual(pre.lp, ["", "Northwind Europe BV (sample)", "Fabrikam Ireland (sample)", ""]);
    assert.equal(us.prepareRevaluation({ date: "2026-11-30", currency: "USD", rate: at110, by: "johnny" }).why, "gl_why_currency");
    assert.equal(us.prepareRevaluation({ date: "2026-11-30", currency: "EUR", rate: { ...at110, date: "2026-12-05" }, by: "johnny" }).why, "gl_why_rate", "a rate from after the day");
    const rv = us.prepareRevaluation({ date: "2026-11-30", currency: "EUR", rate: at110, by: "johnny" });
    assert.ok(rv.ok);
    assert.equal(us.prepareRevaluation({ date: "2026-11-30", currency: "EUR", rate: at110, by: "johnny" }).why, "acl_why_waiting_already", "once per currency and day");
    assert.equal(us.approvePending(rv.id, "johnny").why, "acl_why_own");
    const rvE = posted(us, approveLast(us));
    assert.deepEqual([rvE.kind, rvE.date, rvE.reval?.code], ["revaluation", "2026-11-30", "EUR"]);
    assert.equal(us.balance("1020.1"), 1_099_267);
    assert.equal(us.owedBy("Northwind Europe BV (sample)"), 2_200_000);
    assert.equal(us.owedTo("Fabrikam Ireland (sample)"), 330_000);
    assert.equal(us.balance("4400"), 33_989, "33,988 plus the 1 cent of rounding");
    assert.equal(us.revaluation("EUR", at110, "2026-11-30").why, "gl_why_reval_nothing", "nothing left to move at the same rate");
    // Ireland revalues its dollars at 0.91: it owes 120,000 dollar cents booked 110,400; at 0.91 = 109,200, so it owes 1,200 less: a gain.
    const ieRv = ie.prepareRevaluation({ date: "2026-11-30", currency: "USD", rate: { num: 91, den: 100, source: "central_bank", date: "2026-11-30" }, by: "johnny" });
    assert.ok(ieRv.ok);
    assert.deepEqual(ie.pending.find((p) => p.id === ieRv.id).lines, [["2700", 1_200, 0], ["4400", 0, 1_200]]);
    approveLast(ie);
    assert.equal(ie.balance("2700"), 109_200);
    // ---- the close checklist and the hard close (GL-012, GL-014 suspense and control accounts) -------------------------------------
    const tasks = us.ctl.calendar("2026-11").map((t) => t.id);
    assert.deepEqual(tasks, ["bank", "receivables", "payables", "accruals", "depreciation", "revaluation", "intercompany", "suspense", "review"]);
    assert.equal(us.ctl.calendar("2026-11").find((t) => t.id === "revaluation").due, "2026-12-04", "the 4th working day of December (Tue 1, Wed 2, Thu 3, Fri 4)");
    assert.ok(us.ctl.setOwner("2026-11", "review", "ana").ok);
    assert.equal(us.ctl.markDone("2026-11", "review", "johnny").why, "gl_why_not_owner");
    assert.equal(us.closePeriod("2026-11", "hard_closed", "ana").why, "gl_why_tasks_open");
    closeChecklist(us, "2026-11");
    // a difference parked in suspense blocks the hard close until it is cleared
    d = us.draftJournal({ date: "2026-11-30", lines: [["1900", 2_500, 0], ["1020", 0, 2_500]], ref: "Unknown bank debit", by: "johnny" });
    assert.ok(us.submitDraft(d.id, "johnny").ok);
    const sus = approveLast(us);
    assert.equal(us.closePeriod("2026-11", "hard_closed", "ana").why, "gl_why_suspense");
    // GL-008: the reversal names the original, the reason and who authorised it
    assert.equal(us.reverseJournal(sus, { date: "2026-11-30", reason: "", authority: "Ana", by: "johnny" }).why, "gl_why_reason");
    assert.ok(us.reverseJournal(sus, { date: "2026-11-30", reason: "The bank refunded the debit", authority: "Ana (manager)", by: "johnny" }).ok);
    const back = posted(us, approveLast(us));
    assert.deepEqual([back.reverses, back.reason, back.authority, us.stateOf(sus)], [sus, "The bank refunded the debit", "Ana (manager)", "reversed"]);
    assert.equal(us.balance("1900"), 0);
    const c = us.controls();
    assert.deepEqual([c.receivables_agree, c.payables_agree], [true, true], "the customer and supplier lists agree with their control accounts after the revaluation");
    assert.ok(us.closePeriod("2026-11", "hard_closed", "ana").ok);
    // Ireland closes too: every entity closes
    assert.equal(ie.closePeriod("2026-11", "hard_closed", "ana").why, "gl_why_tasks_open");
    closeChecklist(ie, "2026-11");
    assert.ok(ie.closePeriod("2026-11", "hard_closed", "ana").ok);
    assert.deepEqual([us.ctl.stateOf("2026-11"), ie.ctl.stateOf("2026-11")], ["hard_closed", "hard_closed"]);
    // a hard-closed month takes nothing: an approved correction becomes a prior-period adjustment on the first open day
    d = ie.draftJournal({ date: "2026-11-25", lines: [["5050", 3_000, 0], ["1020", 0, 3_000]], ref: "Missed bank fee", by: "johnny" });
    assert.ok(ie.submitDraft(d.id, "johnny").ok);
    const ppa = posted(ie, approveLast(ie));
    assert.deepEqual([ppa.date, ppa.movedFrom, ppa.priorPeriod], ["2026-12-01", "2026-11-25", "2026-11"]);
    // ---- reopen one period with approval: asked by one person with a reason, approved by another, audited ---------------------------
    assert.equal(us.askReopen("2026-11", "  ", "johnny").why, "gl_why_reason");
    const ask = us.askReopen("2026-11", "Northwind credit note missed in November", "johnny");
    assert.ok(ask.ok);
    assert.equal(us.approveReopen(ask.id, "johnny").why, "acl_why_own");
    assert.equal(us.ctl.stateOf("2026-11"), "hard_closed");
    assert.ok(us.approveReopen(ask.id, "ana").ok);
    assert.equal(us.ctl.stateOf("2026-11"), "open");
    const reopened = us.gl.audit.filter((a) => a.action === "acl_t_reopened");
    assert.deepEqual(reopened.map((a) => [a.ref, a.by]), [["2026-11", "ana"]]);
    assert.deepEqual(us.gl.audit.filter((a) => a.action === "acl_t_reopen_asked").map((a) => [a.ref, a.by]), [["2026-11", "johnny"]]);
    assert.deepEqual(us.gl.audit.filter((a) => a.action === "acl_t_hard_closed").map((a) => a.by), ["ana"]);
    // the missed credit note goes into November itself now, then the month is hard closed again
    us.actor = "johnny";
    d = us.draftJournal({ date: "2026-11-28", lines: [["4000", 50_000, 0], ["1020", 0, 50_000]], ref: "CN-EU-1", by: "johnny" });
    assert.ok(us.submitDraft(d.id, "johnny").ok);
    us.actor = "ana";
    assert.equal(posted(us, approveLast(us)).date, "2026-11-28");
    assert.ok(us.closePeriod("2026-11", "hard_closed", "ana").ok);
    // ---- the trail, the audit chain and drill-through (AUD-001, GL-015) ------------------------------------------------------------
    assert.equal(us.gl.verify(), -1, "the audit chain is whole");
    const copy = us.gl.audit.map((a) => ({ ...a }));
    copy[3] = { ...copy[3], by: "someone else" };
    assert.equal(verifyAudit(copy), 3, "a changed link is found");
    const drill = journalTrail(us, rvE.id);
    assert.deepEqual(drill.history.map((h) => [h.state, h.by]), [["submitted", "johnny"], ["approved", "ana"], ["posted", "ana"]]);
    assert.equal(drill.entry.reval.rate.source, "central_bank");
    // DOC-001: the rate evidence is kept with the revaluation, fingerprinted and opened only by the roles allowed
    const doc = us.ctl.store(rvE.id, { name: "ECB rate 30 Nov 2026 (sample).pdf", type: "application/pdf", bytes: new TextEncoder().encode("%PDF-1.7 sample") }, { roles: ["accountant", "manager"], keepUntil: "2036-12-31", by: "johnny" });
    assert.ok(doc.ok);
    assert.equal(journalTrail(us, rvE.id).stored.length, 1);
    assert.equal(us.ctl.mayOpen(doc.id, "staff"), false);
    assert.equal(us.ctl.remove(doc.id, "2026-12-02", true).why, "gl_why_in_use");
    // MDM-005: a record something refers to is never deleted, only closed
    assert.equal(us.gl.deleteMaster("customer", "C-100", true, "omar").why, "gl_why_in_use");
    assert.ok(us.gl.closeMaster("customer", "C-100", "2027-01-01", "omar").ok);
    // ---- reports with their parameters kept (GL-016), dashboards and saved views (UX-001), a bulk import (MDM-004) ------------------
    const reps = new GlReports(), run = reps.run(us, { report: "trial_balance", from: "2026-11-01", to: "2026-11-30", compare: "none", ledger: "", account: "" }, "johnny");
    assert.equal(run.figures.total, 0, "the trial balance balances");
    assert.equal(reps.again(us, run.run.id).same, true, "run again with its kept parameters: the same figures");
    // November's profit and loss, by hand: sales 2,160,000 - credit note 50,000 = 2,110,000; group fees 120,000; exchange gains 33,989.
    // Costs: 324,000 + 361 + 361 + 1,500,000 + 800,000 + 450,000 = 3,074,722 (6000); insurance 120,000 (6120). Result 2,263,989 - 3,194,722 = -930,733.
    const pl = us.reps.run(us, { report: "profit_and_loss", from: "2026-11-01", to: "2026-11-30", compare: "none", ledger: "", account: "" }, "ana");
    assert.equal(pl.figures.total, -930_733);
    assert.deepEqual(dashboard(us, "accountant", "johnny", "2026-12-02").map((x) => [x.id, x.value]), [["drafts", 0], ["unmatched_lines", 0], ["suspense", 0], ["close_tasks", 0]]);
    assert.ok(us.reps.saveView({ owner: "johnny", name: "Euro items", page: "acc_drafts", filters: { currency: "EUR" } }).ok);
    assert.equal(us.accountsDryRun([{ name: "Audit fees", parent: "6000" }, { name: "", parent: "6000" }]).map((e) => e.row).join(), "2");
    const imp = us.importAccounts([{ name: "Audit fees", parent: "6000" }, { name: "Legal fees", parent: "6000" }], "johnny");
    assert.ok(imp.ok);
    assert.equal(us.importAccounts([{ name: "Audit fees", parent: "6000" }, { name: "Legal fees", parent: "6000" }], "johnny").why, "gl_why_same_rows");
    assert.ok(us.undoImport(imp.id, "johnny", "2026-12-02").ok);
    assert.ok(!us.isAccount("6000.1"));
});
