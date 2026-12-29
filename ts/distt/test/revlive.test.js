/** LynkAcc's revenue engine (ts/src/revlive.ts, catalog/revenue.v1.json): milestones, variable consideration with the constraint and
 *  a cumulative catch-up, a separate contract, the residual method and the refusals. Figures in whole minor units, worked out beside. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveRevenue, rvToDay } from "../src/revlive.js";
function setup(day = "2027-01-01") {
    const clock = { day };
    const books = new LiveBooks([{ id: "a", role: "manager" }, { id: "f", role: "manager" }]);
    books.now = () => `${clock.day} 10:00`;
    const rev = new LiveRevenue(books.gl.entity.currency, () => clock.day);
    rev.users = [{ id: "a", role: "accountant" }, { id: "f", role: "finance" }, { id: "pm", role: "project_manager" }];
    return { clock, books, rev };
}
test("milestones: each accepted share counts from its day; only a project manager or the owner accepts", () => {
    const { books, rev } = setup();
    // An implementation of 100,000.00 in three milestones: 30%, 30%, 40%.
    assert.equal(rev.create({ customer: "X", day: "2027-01-01", currency: rev.base, price: 10_000_000, lines: [{ kind: "services", text: "Implementation", ssp: 10_000_000, milestones: [{ text: "Design", bp: 3000 }, { text: "Build", bp: 3000 }, { text: "Go-live", bp: 3000 }] }] }, "a").why, "rv_why_milestones");
    const c = rev.create({ customer: "X", day: "2027-01-01", currency: rev.base, price: 10_000_000, lines: [{ kind: "services", text: "Implementation", ssp: 10_000_000, milestones: [{ text: "Design", bp: 3000 }, { text: "Build", bp: 3000 }, { text: "Go-live", bp: 4000 }] }] }, "a");
    assert.ok(rev.approve(c.id, "f").ok);
    const ms = rev.milestones();
    assert.deepEqual(ms.map((m) => m.amount), [3_000_000, 3_000_000, 4_000_000]);
    assert.equal(rev.acceptMilestone(c.id, ms[0].id, "2027-01-20", "a").why, "rv_why_role");
    assert.ok(rev.acceptMilestone(c.id, ms[0].id, "2027-01-20", "pm").ok);
    assert.equal(rev.acceptMilestone(c.id, ms[0].id, "2027-01-21", "pm").why, "rv_why_twice");
    const r = rev.recognise("2027-01", books, "a");
    assert.ok(r.ok);
    //    January: the design milestone, 30,000.00, with nothing billed: a contract asset.
    assert.equal(r.value, 3_000_000);
    assert.deepEqual(rev.runs[0].lines, [["1160", 3_000_000, 0], ["4040", 0, 3_000_000]]);
    // A prospective change is refused once a milestone is accepted (a catch-up instead).
    assert.equal(rev.change({ contract: c.id, kind: "prospective", day: "2027-02-01", reason: "More scope", priceChange: 1_000_000, ssp: {} }, "a").why, "rv_why_milestone_change");
});
test("variable consideration: only the constrained estimate counts, and a new estimate catches up in one step", () => {
    const { books, rev } = setup();
    // Managed service 2027 for 120,000.00 a year plus a bonus of up to 12,000.00 if uptime is met. Most likely amount 12,000.00, but
    // only 6,000.00 is highly probable not to reverse (the constraint). Transaction price 126,000.00.
    assert.equal(rev.create({ customer: "Y", day: "2027-01-01", currency: rev.base, price: 12_000_000, variable: { amount: 600_000, method: "most_likely", reason: "" }, lines: [{ kind: "support", text: "Managed service", ssp: 12_600_000, start: "2027-01-01", end: "2027-12-31" }] }, "a").why, "rv_why_variable");
    const c = rev.create({ customer: "Y", day: "2027-01-01", currency: rev.base, price: 12_000_000, variable: { amount: 600_000, method: "most_likely", reason: "Half the bonus is highly probable" }, lines: [{ kind: "support", text: "Managed service", ssp: 12_600_000, start: "2027-01-01", end: "2027-12-31" }] }, "a");
    rev.approve(c.id, "f");
    for (const m of ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"])
        assert.ok(rev.recognise(m, books, "a").ok, m);
    // To 30 June (181 days): 12,600,000 × 181 / 365 = 6,248,219.18 → 6,248,219.
    assert.equal(rev.contract(c.id).recognised, 6_248_219);
    // 1 July: uptime was met all half-year; the estimate rises to the full 12,000.00. Transaction price 132,000.00.
    const ch = rev.change({ contract: c.id, kind: "estimate", day: "2027-07-01", reason: "Uptime met", variable: { amount: 1_200_000, method: "most_likely", reason: "Uptime met for six months" } }, "a");
    assert.ok(rev.approveChange(ch.id, "f").ok);
    // July catches up: to 31 July (212 days) 13,200,000 × 212 / 365 = 7,666,849.32 → 7,666,849; July = 7,666,849 − 6,248,219 = 1,418,630
    // (1,121,096 for July's days and 297,534 caught up for January to June).
    assert.equal(rev.recognise("2027-07", books, "a").value, 1_418_630);
});
test("a separate contract is priced at the selling price; the residual method takes what is left", () => {
    const { rev } = setup();
    const c = rev.create({ customer: "Z", day: "2027-01-01", currency: rev.base, price: 10_000_000, lines: [
            { kind: "licence", text: "Licence", ssp: 0, method: "residual", delivered: "2027-01-01" },
            { kind: "support", text: "Support", ssp: 3_000_000, start: "2027-01-01", end: "2027-12-31" },
        ] }, "a");
    // Residual: 100,000.00 − 30,000.00 = 70,000.00 for the licence, the support at its selling price.
    assert.deepEqual(rev.contract(c.id).obligations.map((o) => o.alloc), [7_000_000, 3_000_000]);
    rev.approve(c.id, "f");
    // Added training at its selling price: a separate contract. Not at its selling price: refused as a separate contract.
    const add = [{ kind: "services", text: "Training", ssp: 500_000, milestones: [{ text: "Delivered", bp: 10000 }] }];
    assert.equal(rev.change({ contract: c.id, kind: "separate_contract", day: "2027-03-01", reason: "Training", priceChange: 400_000, add }, "a").why, "rv_why_not_at_ssp");
    const ch = rev.change({ contract: c.id, kind: "separate_contract", day: "2027-03-01", reason: "Training", priceChange: 500_000, add }, "a");
    const r = rev.approveChange(ch.id, "f");
    assert.ok(r.ok);
    assert.equal(rev.contract(r.id).parent, c.id);
    assert.equal(rev.contract(c.id).obligations.length, 2, "the first contract is unchanged");
    // Two residual lines are refused.
    assert.equal(rev.create({ customer: "Z", day: "2027-01-01", currency: rev.base, price: 1, lines: [{ kind: "licence", text: "A", ssp: 0, method: "residual" }, { kind: "licence", text: "B", ssp: 0, method: "residual" }] }, "a").why, "rv_why_residual");
});
test("a point-in-time line counts from the day control passes", () => {
    const { rev } = setup();
    const c = rev.create({ customer: "P", day: "2027-01-01", currency: rev.base, price: 500_000, lines: [{ kind: "goods", text: "Server", ssp: 500_000 }] }, "a");
    rev.approve(c.id, "f");
    const o = rev.contract(c.id).obligations[0];
    assert.equal(rvToDay(o, "2027-12-31"), 0);
    assert.deepEqual(rev.remaining("2027-01-31").map((r) => r.unscheduled), [500_000]);
    assert.ok(rev.deliver(c.id, o.id, "2027-02-10", "a").ok);
    assert.equal(rvToDay(o, "2027-02-09"), 0);
    assert.equal(rvToDay(o, "2027-02-10"), 500_000);
});
