import { test } from "node:test";
import assert from "node:assert/strict";
import { sha256, shaHex } from "../src/sha256.js";
import { LiveBooks } from "../src/acclive.js";
import { GlControl, shareOut, driverShares, spread, splitLines, workDay } from "../src/glclose.js";
const people = [{ id: "u-prep", role: "accountant" }, { id: "u-ctrl", role: "manager" }, { id: "u-cfo", role: "owner" }, { id: "u-ap", role: "accountant" }];
const books = (id = "CONTOSO-US") => { const b = new LiveBooks(people); b.now = () => "2026-12-31 10:00"; b.gl.setEntity({ id, name: `${id} (sample)`, jurisdiction: "US", currency: "USD" }, "u-cfo"); return b; };
const approveLast = (b, who = "u-ctrl") => { const p = b.pending[b.pending.length - 1]; const r = b.approvePending(p.id, who); assert.ok(r.ok, String(r.why)); return r.id; };
test("a soft-closed month moves ordinary postings on and takes approved adjustments; a hard close needs its checks", () => {
    const b = books();
    assert.ok(b.closePeriod("2026-11", "soft_closed", "u-ctrl").ok);
    assert.ok(b.sale({ date: "2026-11-28", net: 10000, taxBp: 0, way: "cash", ref: "Late sale", by: "u-prep" }).ok);
    const sale = b.entries[0];
    assert.equal(sale.date, "2026-12-01");
    assert.equal(sale.movedFrom, "2026-11-28", "never refused: posted on the first open day, keeping the day it was meant for");
    b.sendJournal({ date: "2026-11-30", lines: [["6000", 500, 0], ["2010", 0, 500]], ref: "November accrual", by: "u-prep" });
    const adjId = approveLast(b), adj = b.entries.find((e) => e.id === adjId);
    assert.equal(adj.date, "2026-11-30", "an approved adjustment posts in the soft-closed month");
    assert.equal(b.closePeriod("2026-11", "hard_closed", "u-ctrl").why, "gl_why_tasks_open");
    for (const t of b.ctl.calendar("2026-11"))
        assert.ok(b.ctl.markDone("2026-11", t.id, "u-prep").ok);
    b.sendJournal({ date: "2026-11-30", lines: [["1900", 700, 0], ["1020", 0, 700]], ref: "Unknown bank line", by: "u-prep" });
    approveLast(b);
    assert.equal(b.closePeriod("2026-11", "hard_closed", "u-ctrl").why, "gl_why_suspense");
    b.sendJournal({ date: "2026-11-30", lines: [["6110", 700, 0], ["1900", 0, 700]], ref: "Suspense cleared: bank charges", by: "u-prep" });
    approveLast(b);
    assert.deepEqual(b.suspenseItems().reduce((s, x) => s + x.amount, 0), 0);
    assert.ok(b.closePeriod("2026-11", "hard_closed", "u-ctrl").ok);
    // an approved correction for a hard-closed month becomes a prior-period adjustment on the first open day
    b.sendJournal({ date: "2026-11-15", lines: [["6000", 300, 0], ["2010", 0, 300]], ref: "Missed November invoice", by: "u-prep" });
    const ppId = approveLast(b), pp = b.entries.find((e) => e.id === ppId);
    assert.equal(pp.date, "2026-12-01");
    assert.equal(pp.priorPeriod, "2026-11");
    // reopening is asked by one person and approved by another
    const ask = b.askReopen("2026-11", "Auditor's adjustment", "u-prep");
    assert.equal(b.approveReopen(ask.id, "u-prep").why, "acl_why_own");
    assert.ok(b.approveReopen(ask.id, "u-cfo").ok);
    assert.equal(b.ctl.stateOf("2026-11"), "open");
});
test("the close calendar is due on working days and only the task's owner marks it done", () => {
    const c = new GlControl();
    assert.equal(workDay("2027-01-01", 3), "2027-01-05", "1 Jan 2027 is a Friday: Fri, Mon, Tue");
    c.calendar("2026-12");
    c.setOwner("2026-12", "bank", "u-ap");
    assert.equal(c.markDone("2026-12", "bank", "u-prep").why, "gl_why_not_owner");
    assert.ok(c.markDone("2026-12", "bank", "u-ap").ok);
});
test("recurring journals: tried first with nothing written, then made once each, from the template's version", () => {
    const b = books();
    const t = b.ctl.saveTemplate("Office rent", [["6000", 2500000, 0], ["1020", 0, 2500000]], "u-prep").id;
    b.ctl.addRecurrence({ template: t, every: "month", day: 1, from: "2026-10-01", owner: "u-prep" });
    const tried = b.runRecurring("2026-12-31", true);
    assert.equal(tried.length, 3);
    assert.equal(b.pending.length, 0, "a try writes nothing");
    assert.deepEqual(b.runRecurring("2026-12-31").map((x) => x.made), [true, true, true]);
    assert.equal(b.runRecurring("2026-12-31").length, 0, "each date is made once");
    b.ctl.saveTemplate("Office rent", [["6000", 2600000, 0], ["1020", 0, 2600000]], "u-cfo");
    const next = b.runRecurring("2027-01-31");
    assert.equal(next[0].version, 2);
    assert.equal(b.pending.length, 4);
});
test("schedules, allocations and drivers split exactly, with the remainder last", () => {
    assert.deepEqual(spread(1000000, 12).reduce((s, x) => s + x, 0), 1000000);
    assert.deepEqual(spread(100, 3), [33, 33, 34]);
    assert.deepEqual(shareOut(1000, [3333, 3333, 3334]), [333, 333, 334]);
    assert.equal(shareOut(1000, [5000, 4000]), null, "shares must add up to 10000");
    assert.deepEqual(driverShares([221, 59, 20]), [7366, 1966, 668]);
    const b = books();
    b.ctl.addSchedule({ kind: "prepayment", total: 1200000, months: 12, start: "2026-07", day: 31, balance: "1300", result: "6120", owner: "u-prep", ref: "Insurance" });
    assert.equal(b.runSchedules("2026-12-31"), 6);
    assert.equal(b.runSchedules("2026-12-31"), 0);
    assert.ok(b.allocateCost({ date: "2026-12-31", amount: 9000000, from: "6000", targets: [{ account: "6000", qty: 221 }, { account: "6000", qty: 59 }, { account: "6000", qty: 20 }], ref: "IT cost by head count", by: "u-prep" }).ok);
});
test("document splitting balances every segment on the clearing account", () => {
    const s = splitLines([["6000", 700, 0], ["1020", 0, 700]], [{ business_unit: "CLOUD" }, { business_unit: "GAMING" }], "business_unit");
    assert.deepEqual(s.lines.slice(2), [["1900", 0, 700], ["1900", 700, 0]]);
    assert.equal(s.lines.reduce((x, [a, d, c]) => (a === "1900" ? x + d - c : x), 0), 0);
});
test("a charge between group companies is written in both books or in neither", () => {
    const a = books("CONTOSO-US"), b = books("CONTOSO-IE");
    assert.ok(a.chargeGroup(b, { date: "2026-12-31", amount: 4200000, income: "4060", cost: "5050", ref: "IC-1001", by: "u-prep" }).ok);
    assert.equal(a.pending.length, 1);
    assert.equal(b.pending.length, 1);
    assert.equal(a.chargeGroup(b, { date: "2026-12-31", amount: 4200000, income: "4060", cost: "5050", ref: "IC-1001", by: "u-prep" }).why, "gl_why_twice");
    assert.equal(a.chargeGroup(b, { date: "2026-12-31", amount: 100, income: "4060", cost: "9999", ref: "IC-1002", by: "u-prep" }).ok, false);
    assert.equal(a.pending.length, 1, "the failed pair left nothing behind");
});
test("approval rules: each step a different person in its role, delegation, escalation and conflicts", () => {
    const b = books();
    b.ctl.addRule({ kind: "manual_journal", from: 1000000, to: null, risk: "normal", roles: ["manager", "owner"] });
    b.sendJournal({ date: "2026-12-31", lines: [["6000", 5000000, 0], ["2010", 0, 5000000]], ref: "Big accrual", by: "u-prep" });
    const p = b.pending[0];
    assert.equal(b.approvePending(p.id, "u-ap").why, "gl_why_step_role");
    assert.ok(b.approvePending(p.id, "u-ctrl").ok);
    assert.equal(b.entries.length, 0, "the first step does not post");
    assert.equal(b.approvePending(p.id, "u-ctrl").why, "acl_why_own", "one person approves one step");
    assert.ok(b.approvePending(p.id, "u-cfo").ok);
    assert.equal(b.entries.length, 1);
    // delegation: the manager's approvals go to the second accountant for a week
    assert.ok(b.ctl.delegate({ from: "u-ctrl", to: "u-ap", start: "2026-12-30", end: "2027-01-06" }).ok);
    b.sendJournal({ date: "2026-12-31", lines: [["6000", 2000000, 0], ["2010", 0, 2000000]], ref: "Second accrual", by: "u-prep" });
    assert.ok(b.approvePending(b.pending[0].id, "u-ap").ok, "the delegate approves the manager's step");
    // escalation: a manager's step waiting longer than the escalation days moves up to the owner
    b.sendJournal({ date: "2026-12-31", lines: [["6000", 3000000, 0], ["2010", 0, 3000000]], ref: "Third accrual", by: "u-prep" });
    const third = b.pending[b.pending.length - 1];
    third.since = "2026-12-20 09:00";
    assert.equal(b.escalate("2026-12-31"), 1);
    assert.equal(b.approvePending(third.id, "u-ctrl").why, "gl_why_step_role", "after escalation the owner takes the step");
    assert.deepEqual(b.conflicts(), []);
});
test("documents keep a fingerprint, versions, who may open them and their keeping day", () => {
    const c = new GlControl(), bytes = new TextEncoder().encode("Invoice INV-778 from Fabrikam (sample)");
    const d1 = c.store("e1", { name: "invoice.pdf", type: "application/pdf", bytes }, { roles: ["accountant"], keepUntil: "2036-12-31", by: "u-ap" });
    const d2 = c.store("e1", { name: "invoice.pdf", type: "application/pdf", bytes: new TextEncoder().encode("corrected") }, { roles: ["accountant"], keepUntil: "2036-12-31", by: "u-ap" });
    assert.equal(c.docs.find((d) => d.id === d1.id).hash, shaHex(sha256(bytes)));
    assert.equal(c.docs.find((d) => d.id === d2.id).version, 2);
    assert.ok(c.mayOpen(d1.id, "accountant"));
    assert.equal(c.mayOpen(d1.id, "staff"), false);
    assert.equal(c.remove(d1.id, "2030-01-01", false).why, "gl_why_keep_until");
    assert.equal(c.remove(d1.id, "2040-01-01", true).why, "gl_why_in_use");
    assert.ok(c.remove(d1.id, "2040-01-01", false).ok);
    const b = books();
    b.ctl.periods.push({ month: "2026-11", state: "soft_closed", by: "u", at: "" });
    assert.equal(LiveBooks.restore(people, b.snapshot()).ctl.stateOf("2026-11"), "soft_closed", "kept and restored");
});
