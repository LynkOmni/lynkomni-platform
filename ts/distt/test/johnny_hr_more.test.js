/** Johnny's tasks HR-02 to HR-19 (catalog/requirements.v1.json): the other 18 of LynkHR's 20, at Microsoft with invented sample
 *  people and figures. The sandbox payroll engine's made-up rates are employee tax 10%, employee social 5% and employer social 8%.
 *  Most people are paid 37,200.00 a year (3,720,000 cents), so a whole month is 310,000 and a day of a 31-day month 10,000.
 *  Every expected figure is worked out by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LivePay } from "../src/paylive.js";
import { LiveTalent } from "../src/talentlive.js";
import { LiveBooks } from "../src/acclive.js";
const W5 = ["mon", "tue", "wed", "thu", "fri"], Y = 3_720_000;
const kinds = (perYear, carryCap = 10, accrual = "upfront") => ({ annual: { perYear, accrual, carryCap, waitingMonths: 0 }, unpaid: { perYear: null, accrual: "upfront", carryCap: 0, waitingMonths: 0 } });
const booksIn = (currency) => { const b = new LiveBooks([{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "acc", role: "manager" }]); b.gl.entity = { ...b.gl.entity, currency }; return b; };
/** A company in Ireland: a lead, a head under the lead and `n` engineers E1 … under the head, on staff from 1 January 2027. */
function org(n, day = "2026-12-20") {
    const clock = { day }, w = new LiveWorkforce(() => clock.day);
    w.users = [{ id: "owner", role: "owner" }, { id: "johnny", role: "hr" }];
    const pay = new LivePay(w), books = booksIn("EUR"), why = "Entered late";
    w.addUnit({ id: "MS", name: "Microsoft (sample)", kind: "company", parent: null, costCentre: "CC-MS" }, "owner");
    w.addPosition({ id: "LEAD", title: "Lead", unit: "MS", reportsTo: null, budget: 9_000_000, currency: "EUR" }, "owner");
    w.addPosition({ id: "HEAD", title: "Head", unit: "MS", reportsTo: "LEAD", budget: 9_000_000, currency: "EUR" }, "owner");
    assert.ok(w.setPolicy({ id: "POL-IE", country: "IE", week: W5, holidays: [], kinds: kinds(40) }, "owner").ok);
    const job = (id, over = {}) => { assert.ok(w.addPosition({ id, title: "Engineer", unit: "MS", reportsTo: "HEAD", budget: 5_000_000, currency: "EUR", ...over }, "owner").ok); };
    const hire = (ref, position, from = "2027-01-01", yearly = Y, o = {}) => {
        const r = w.hire({ ref, name: `${ref} (sample)`, kind: "permanent", day: from, position, country: o.country ?? "IE", reason: why }, "owner");
        assert.ok(r.ok, `${ref} ${r.why}`);
        if (yearly)
            assert.ok(pay.setPay({ person: r.id, from, yearly, currency: o.currency ?? "EUR", reason: why }, "owner").ok);
        return r.id;
    };
    const lead = hire("LEAD", "LEAD", "2027-01-01", 0), head = hire("HEAD", "HEAD", "2027-01-01", 0), e = [];
    for (let i = 1; i <= n; i++) {
        job(`E${i}`);
        e.push(hire(`E${i}`, `E${i}`));
    }
    /** Calculates, approves and posts a month, and approves its journal in the books. */
    const close = (period, b = books) => {
        const c = pay.calculate(period, "johnny");
        assert.ok(c.ok, `${period} ${c.why}`);
        assert.ok(pay.approveRun(c.id, "owner").ok);
        const p = pay.post(c.id, b, "johnny");
        assert.ok(p.ok, `${period} ${p.why}`);
        if (p.id)
            assert.ok(b.approvePending(p.id, "acc").ok);
        return pay.run(c.id);
    };
    const leave = (person, kind, from, to, half = {}) => { const r = w.requestLeave({ person, kind, from, to, ...half }, person); assert.ok(r.ok, r.why); assert.ok(w.decideLeave(r.id, true, "owner").ok); return r.value; };
    const end = (person, day) => { const r = w.change({ person, kind: "end", day, reason: why }, "johnny"); assert.ok(r.ok, r.why); assert.ok(w.decideChange(r.id, true, "owner").ok); };
    const ready = (person) => { for (const s of ["notice_recorded", "equipment_back", "access_closed"])
        assert.ok(pay.leavingStep(person, s, "johnny").ok); };
    const lines = (period, person, cur = "EUR") => (pay.runs.find((r) => r.period === period && r.currency === cur)?.slips.find((s) => s.person === person)?.lines ?? []).map((l) => [l.kind, l.amount]);
    return { clock, w, pay, books, lead, head, e, job, hire, close, leave, end, ready, lines };
}
test("HR-02: somebody hired after the month was paid gets the days they missed, once", () => {
    const { clock, pay, w, hire, job, close, lines } = org(1);
    clock.day = "2027-03-28";
    close("2027-03");
    // Fay started on 10 March, entered on 5 April: 10 to 31 March is 22 days = 220,000. April is whole: 310,000.
    clock.day = "2027-04-05";
    job("NEW");
    const fay = hire("FAY", "NEW", "2027-03-10");
    assert.equal(w.placed(fay, "2027-03-09"), null);
    const run = close("2027-04");
    assert.deepEqual(lines("2027-04", fay), [["salary", 310_000], ["arrears", 220_000]]);
    // Gross: E1 310,000 + Fay 530,000 = 840,000; tax 84,000, social 42,000, net 714,000.
    assert.equal(run.total.gross, 840_000);
    assert.equal(run.total.net, 714_000);
    clock.day = "2027-05-28";
    close("2027-05");
    assert.deepEqual(lines("2027-05", fay), [["salary", 310_000]], "paid once");
    assert.ok(pay.payslip(run.id, fay, fay));
});
test("HR-03: a leaver entered after a full month was paid: held until ready, the overpayment set against their leave, the rest asked back", () => {
    const { clock, pay, books, e, close, end, ready, lines } = org(2);
    clock.day = "2027-03-28";
    close("2027-03");
    // E1's last day was 15 March, entered on 2 April. March should have been 15 days = 150,000; 310,000 was paid: 160,000 too much.
    clock.day = "2027-04-02";
    end(e[0], "2027-03-15");
    let c = pay.calculate("2027-04", "johnny");
    assert.deepEqual(pay.run(c.id).held, [e[0]], "the final pay still waits for the leaving steps");
    // Unused leave: January and February whole = ⌊40 × 2 ÷ 12⌋ = 6 half days: 3,720,000 × 6 ÷ 520 = 42,923.08 → 42,923.
    // It is all set against the 160,000; pay never goes below zero, and 160,000 − 42,923 = 117,077 is asked back.
    ready(e[0]);
    close("2027-04");
    assert.deepEqual(lines("2027-04", e[0]), [["arrears", -42_923], ["leave_payout", 42_923]]);
    const slip = pay.payslip(pay.runs[1].id, e[0], "owner");
    assert.equal(slip.net, 0);
    assert.equal(pay.runs[1].total.gross, 310_000, "E2 alone");
    assert.deepEqual(pay.owedBack("owner"), [{ person: e[0], amount: 117_077, currency: "EUR" }]);
    assert.deepEqual(pay.owedBack(e[1]), []);
    clock.day = "2027-05-28";
    c = pay.calculate("2027-05", "johnny");
    assert.equal(c.value, 1, "never on another run");
    assert.ok(pay.reconcile(books).every((r) => r.difference === 0));
});
test("HR-04: unpaid leave across a month end, approved after the first month was paid, and a whole month unpaid", () => {
    const { clock, e, close, leave, lines } = org(2);
    // E2 is away unpaid all of March: 23 working days = 46 half days, 3,720,000 × 46 ÷ 520 = 329,076.9, more than the month's 310,000:
    // the whole salary comes off and never more.
    assert.equal(leave(e[1], "unpaid", "2027-03-01", "2027-03-31"), 46);
    clock.day = "2027-03-26";
    const mar = close("2027-03");
    assert.deepEqual(lines("2027-03", e[1]), [["salary", 310_000], ["unpaid_leave", -310_000]]);
    assert.equal(mar.total.gross, 310_000);
    // E1 asks on 28 March for Monday 29 March to Friday 2 April: 5 days = 10 half days, 6 in March and 4 in April.
    // April: 310,000 − 3,720,000 × 4 ÷ 520 (28,615.4 → 28,615), and March's 3,720,000 × 6 ÷ 520 = 42,923.1 → 42,923 as arrears.
    clock.day = "2027-03-28";
    assert.equal(leave(e[0], "unpaid", "2027-03-29", "2027-04-02"), 10);
    clock.day = "2027-04-28";
    close("2027-04");
    assert.deepEqual(lines("2027-04", e[0]), [["salary", 310_000], ["unpaid_leave", -28_615], ["arrears", -42_923]]);
});
test("HR-05: a raise, an allowance and overtime all entered after two months were paid, across the year end", () => {
    const { clock, pay, w, job, close, lines } = org(0, "2026-10-20");
    job("OLD");
    const r = w.hire({ ref: "GUS", name: "Gus (sample)", kind: "permanent", day: "2026-11-01", position: "OLD", country: "IE" }, "owner"), gus = r.id;
    assert.ok(pay.setPay({ person: gus, from: "2026-11-01", yearly: Y, currency: "EUR" }, "owner").ok);
    clock.day = "2026-11-28";
    close("2026-11");
    clock.day = "2026-12-22";
    close("2026-12");
    // Overtime: the week of 7 December, 2,640 minutes, 240 above 2,400, approved on 5 January.
    clock.day = "2027-01-05";
    const ts = pay.submitTimesheet({ person: gus, week: "2026-12-07", lines: ["07", "08", "09", "10", "11"].map((d) => ({ day: `2026-12-${d}`, minutes: 528, project: "" })) }, gus);
    assert.ok(pay.decideTimesheet(ts.id, true, "owner").ok);
    // A raise to 44,640.00 from 1 November: 372,000 a month, 62,000 more for each of 2 months = 124,000.
    const up = pay.setPay({ person: gus, from: "2026-11-01", yearly: 4_464_000, currency: "EUR", reason: "Agreed in October" }, "johnny");
    assert.ok(pay.approvePay(up.id, true, "owner").ok);
    // An allowance of 200.00 a month from 15 December: 17 of 31 days = 10,967.7 → 10,968.
    assert.ok(pay.addExtra({ person: gus, kind: "allowance", name: "Transport", monthly: 20_000, from: "2026-12-15" }, "johnny").ok);
    // The overtime at December's pay: 4,464,000 × 240 × 1.5 ÷ (2,080 × 60) = 12,876.9 → 12,877. Arrears 124,000 + 10,968 + 12,877 = 147,845.
    clock.day = "2027-01-28";
    close("2027-01");
    assert.deepEqual(lines("2027-01", gus), [["salary", 372_000], ["allowance", 20_000], ["arrears", 147_845]]);
    clock.day = "2027-02-26";
    close("2027-02");
    assert.deepEqual(lines("2027-02", gus), [["salary", 372_000], ["allowance", 20_000]]);
});
test("HR-06: people paid in two currencies: a run and a set of books for each, never added together", () => {
    const { clock, pay, books, w, e, job, hire, lines } = org(1), usBooks = booksIn("USD");
    job("US1");
    const bob = hire("BOB", "US1", "2027-01-01", 6_000_000, { currency: "USD" });
    clock.day = "2027-03-28";
    assert.equal(pay.calculate("2027-03", "johnny").value, 2);
    const eur = pay.runs.find((r) => r.currency === "EUR"), usd = pay.runs.find((r) => r.currency === "USD");
    assert.equal(eur.total.gross, 310_000);
    assert.equal(usd.total.gross, 500_000, "6,000,000 ÷ 12");
    for (const r of [eur, usd])
        assert.ok(pay.approveRun(r.id, "owner").ok);
    assert.equal(pay.post(usd.id, books, "johnny").why, "pay_why_books_currency");
    assert.ok(books.approvePending(pay.post(eur.id, books, "johnny").id, "acc").ok);
    assert.ok(usBooks.approvePending(pay.post(usd.id, usBooks, "johnny").id, "acc").ok);
    assert.equal(books.balance("6300"), 310_000);
    assert.equal(usBooks.balance("6300"), 500_000);
    assert.ok([books, usBooks].every((b) => pay.reconcile(b).every((x) => x.difference === 0)), "each set of books agrees with its own runs");
    // E1 moves to dollars on 16 April at 48,000.00: 15 of 30 days in euros = 155,000; 4,800,000 × 15 ÷ 360 = 200,000 in dollars.
    const up = pay.setPay({ person: e[0], from: "2027-04-16", yearly: 4_800_000, currency: "USD" }, "johnny");
    assert.ok(pay.approvePay(up.id, true, "owner").ok);
    clock.day = "2027-04-28";
    assert.equal(pay.calculate("2027-04", "johnny").value, 3, "E1 is on both");
    assert.deepEqual(lines("2027-04", e[0]), [["salary", 155_000]]);
    assert.deepEqual(lines("2027-04", e[0], "USD"), [["salary", 200_000]]);
    assert.deepEqual(lines("2027-04", bob, "USD"), [["salary", 500_000]]);
    assert.equal(pay.runFor(e[0], "2027-04").currency, "USD");
    assert.ok(w.placed(bob));
});
test("HR-07: somebody in HR can never decide their own pay, leave, place or allowance, nor correct a move past the second person", () => {
    const { clock, w, pay, e, job } = org(3), hr = e[0];
    w.users.push({ id: hr, role: "hr" });
    clock.day = "2027-03-01";
    const raise = pay.setPay({ person: hr, from: "2027-04-01", yearly: 9_000_000, currency: "EUR" }, hr);
    assert.equal(pay.approvePay(raise.id, true, hr).why, "wf_why_own");
    assert.equal(pay.payOn(hr, "2027-04-01").yearly, Y);
    assert.ok(pay.approvePay(raise.id, false, "owner", "Not agreed").ok);
    assert.equal(pay.records.find((r) => r.id === raise.id).refusal, "Not agreed");
    assert.equal(pay.addExtra({ person: hr, kind: "allowance", name: "Car", monthly: 50_000, from: "2027-03-01" }, hr).why, "wf_why_own");
    assert.equal(w.setOpening(hr, "annual", 2027, 60, hr).why, "wf_why_own");
    // A first pay record they set for themself waits too.
    job("HR2");
    const h2 = w.hire({ ref: "HR2", name: "HR two (sample)", kind: "permanent", day: "2027-03-01", position: "HR2", country: "IE" }, "owner").id;
    w.users.push({ id: h2, role: "hr" });
    const own = pay.setPay({ person: h2, from: "2027-03-01", yearly: 9_000_000, currency: "EUR" }, h2);
    assert.equal(pay.payOn(h2, "2027-03-01"), null);
    assert.ok(pay.approvePay(own.id, true, "johnny").ok);
    // Their own hours: a change for somebody else counts at once, for themself it waits.
    assert.ok(w.change({ person: e[1], kind: "fte_change", day: "2027-04-01", data: { fte: 8000 } }, hr).ok);
    assert.equal(w.placed(e[1], "2027-04-01").fte, 8000);
    const f = w.change({ person: hr, kind: "fte_change", day: "2027-04-01", data: { fte: 5000 } }, hr);
    assert.equal(w.placed(hr, "2027-04-01").fte, 10_000);
    assert.equal(w.decideChange(f.id, true, hr).why, "wf_why_own");
    assert.ok(w.decideChange(f.id, true, "owner").ok);
    assert.equal(w.placed(hr, "2027-04-01").fte, 5000);
    // An approved move is corrected only with a second person again; until then the first stands.
    job("P1");
    job("P2");
    const mv = w.change({ person: e[2], kind: "transfer", day: "2027-04-01", data: { position: "P1" } }, hr);
    assert.ok(w.decideChange(mv.id, true, "johnny").ok);
    const fix = w.correct(mv.id, { position: "P2" }, "Wrong desk", hr);
    assert.ok(fix.ok);
    assert.equal(w.placed(e[2], "2027-04-01").position, "P1");
    assert.equal(w.decideChange(fix.id, true, hr).why, "wf_why_own");
    assert.ok(w.decideChange(fix.id, true, "johnny").ok);
    assert.equal(w.placed(e[2], "2027-04-01").position, "P2");
    assert.deepEqual(w.history(e[2]).map((c) => c.state), ["in_force", "corrected", "in_force"], "nothing is erased");
});
test("HR-08: leaves, is paid out, comes back and leaves again: each final pay once, leave never paid twice", () => {
    const { clock, pay, w, e, close, leave, end, ready, lines } = org(2), cleo = e[0];
    // 2 days in February = 4 half days. Last day 31 March: 3 whole months = ⌊40 × 3 ÷ 12⌋ = 10, less 4 = 6: 42,923 (as HR-03).
    assert.equal(leave(cleo, "annual", "2027-02-08", "2027-02-09"), 4);
    end(cleo, "2027-03-31");
    ready(cleo);
    clock.day = "2027-03-31";
    close("2027-03");
    assert.deepEqual(lines("2027-03", cleo), [["salary", 310_000], ["leave_payout", 42_923]]);
    assert.equal(w.balance(cleo, "annual", "2027-03-31").available, 0, "paid out is used up");
    clock.day = "2027-04-28";
    assert.equal(close("2027-04").slips.length, 1, "Cleo is not on it");
    // Back on 1 July, last day 30 September: 6 whole months = 20 half days, less 4 taken and 6 paid out = 10: 3,720,000 × 10 ÷ 520 = 71,538.
    clock.day = "2027-06-20";
    assert.equal(w.change({ person: e[1], kind: "hire", day: "2027-07-01", data: { position: "E1", country: "IE" } }, "johnny").why, "wf_why_twice", "E2 is on staff");
    assert.ok(w.change({ person: cleo, kind: "hire", day: "2027-07-01", data: { position: "E1", country: "IE" } }, "johnny").ok);
    for (const m of ["2027-05", "2027-06", "2027-07", "2027-08"]) {
        clock.day = `${m}-28`;
        close(m);
    }
    assert.deepEqual(lines("2027-07", cleo), [["salary", 310_000]]);
    end(cleo, "2027-09-30");
    clock.day = "2027-09-30";
    const c = pay.calculate("2027-09", "johnny");
    assert.deepEqual(pay.run(c.id).held, [cleo], "the leaving steps start again");
    ready(cleo);
    close("2027-09");
    assert.deepEqual(lines("2027-09", cleo), [["salary", 310_000], ["leave_payout", 71_538]]);
});
test("HR-09: leave earned month by month at each country's rules, and a new year's rules never change the year before", () => {
    const { clock, w, e, job, leave } = org(1), me = e[0];
    assert.ok(w.setPolicy({ id: "POL-DE", country: "DE", since: 2026, week: W5, holidays: [], kinds: kinds(60, 45) }, "owner").ok);
    clock.day = "2027-05-03";
    assert.equal(w.balance(me, "annual").available, 40, "Ireland's whole year, given on 1 January");
    // Moves to Germany on 1 July: 6 months at 40 and 6 at 60 = (240 + 360) ÷ 12 = 50. Before the move, Ireland's 6 months: 240 ÷ 12 = 20.
    job("DE1");
    const mv = w.change({ person: me, kind: "transfer", day: "2027-07-01", data: { position: "DE1", country: "DE" } }, "johnny");
    assert.ok(w.decideChange(mv.id, true, "owner").ok);
    assert.equal(w.balance(me, "annual", "2027-06-30").earned, 20);
    assert.equal(w.balance(me, "annual", "2027-07-01").earned, 50);
    assert.equal(leave(me, "annual", "2027-08-02", "2027-08-06"), 10);
    // In 2028 Germany gives 72. 2027 stays at 50: 50 − 10 = 40 carried (cap 45); re-counting 2027 at 72 would have carried 45.
    clock.day = "2028-01-10";
    assert.ok(w.setPolicy({ id: "POL-DE", country: "DE", week: W5, holidays: ["2028-10-03"], kinds: kinds(72, 45) }, "owner").ok);
    assert.deepEqual(w.balance(me, "annual"), { carried: 40, earned: 72, taken: 0, asked: 0, available: 112 });
    assert.equal(w.setPolicy({ id: "X", country: "DE", since: 2027, week: W5, holidays: [], kinds: kinds(10) }, "owner").why, "wf_why_state", "the past is never set again");
});
test("HR-10: final pay counts only leave up to the last day, half days exactly", () => {
    const { clock, e, w, close, leave, end, ready, lines } = org(1), dee = e[0];
    clock.day = "2027-03-01";
    assert.equal(leave(dee, "annual", "2027-03-05", "2027-03-05", { halfStart: true }), 1);
    // Saturday 6 to Monday 8 March "from midday Saturday": Saturday is not worked, so the Monday is a whole day: 2, not 1.
    assert.equal(leave(dee, "annual", "2027-03-06", "2027-03-08", { halfStart: true }), 2);
    assert.equal(leave(dee, "annual", "2027-04-15", "2027-04-20"), 8, "15, 16, 19 and 20 April");
    assert.equal(leave(dee, "annual", "2027-04-21", "2027-04-23"), 6);
    // Then Dee leaves on Friday 16 April: only the 15th and 16th are taken (4). Taken 1 + 2 + 4 = 7; earned January to March = 10; 3 left:
    // 3,720,000 × 3 ÷ 520 = 21,461.5 → 21,462. Salary 16 of 30 days: 3,720,000 × 16 ÷ 360 = 165,333.3 → 165,333.
    end(dee, "2027-04-16");
    assert.equal(w.balance(dee, "annual", "2027-04-16").taken, 7);
    ready(dee);
    clock.day = "2027-04-16";
    close("2027-04");
    assert.deepEqual(lines("2027-04", dee), [["salary", 165_333], ["leave_payout", 21_462]]);
});
test("HR-11: rosters and timesheets: nobody on leave is planned, rest after a night shift, a joiner's first week, no hours ahead of time", () => {
    const { clock, w, pay, head, e, job, hire, leave } = org(3);
    clock.day = "2027-03-01";
    leave(e[0], "annual", "2027-03-15", "2027-03-15");
    leave(e[1], "annual", "2027-03-16", "2027-03-16", { halfStart: true });
    const plan = (p, day, start, end) => pay.planShift({ person: p, day, start, end }, head).why;
    assert.equal(plan(e[0], "2027-03-15", 540, 1020), "pay_why_on_leave");
    assert.equal(plan(e[1], "2027-03-16", 780, 1020), undefined, "half a day off leaves the other half");
    // Two people needed 09:00 to 17:00 on the 15th; of three, E1 is on leave: E2 and E3, 8 hours each, nobody missing.
    const need = Array.from({ length: 24 }, (_, h) => (h >= 9 && h < 17 ? 2 : 0)), s = pay.suggestRoster({ day: "2027-03-15", need, people: e }, head);
    assert.deepEqual(s.suggestions.map((x) => [x.person, x.start, x.end]), [[e[2], 540, 1020], [e[1], 540, 1020]], "E3 has the fewest minutes that week");
    assert.deepEqual(s.unmet, []);
    const open = pay.postOpenShift({ day: "2027-03-15", start: 540, end: 1020 }, head);
    assert.equal(pay.claimOpenShift(open.id, e[0]).why, "pay_why_on_leave");
    // A night, 22:00 to 06:00 on the 18th: 14:00 on the 19th is 8 hours later (refused), 17:00 is 11 (allowed).
    assert.equal(plan(e[2], "2027-03-18", 1320, 1800), undefined);
    assert.equal(plan(e[2], "2027-03-19", 840, 1080), "pay_why_rest");
    assert.equal(plan(e[2], "2027-03-19", 1020, 1260), undefined);
    // Hal joins on Wednesday 10 March; the head approves his first week. On the 11th he cannot send hours for the 12th.
    job("HAL");
    clock.day = "2027-03-11";
    const hal = hire("HAL", "HAL", "2027-03-10"), line = (d) => ({ day: `2027-03-${d}`, minutes: 480, project: "" });
    assert.equal(pay.submitTimesheet({ person: hal, week: "2027-03-08", lines: [line("10"), line("12")] }, hal).why, "pay_why_future");
    assert.equal(pay.submitTimesheet({ person: hal, week: "2027-03-08", lines: [line("09")] }, hal).why, "wf_why_not_on_staff");
    const ts = pay.submitTimesheet({ person: hal, week: "2027-03-08", lines: [line("10"), line("11")] }, hal);
    assert.ok(pay.decideTimesheet(ts.id, true, head).ok);
    assert.ok(w.placed(hal));
});
test("HR-12: a reorganisation of 510 people: no circles, a leaver's team goes to the person above, decisions follow the day", () => {
    const clock = { day: "2027-01-04" }, w = new LiveWorkforce(() => clock.day);
    w.users = [{ id: "owner", role: "owner" }, { id: "johnny", role: "hr" }];
    w.addUnit({ id: "MS", name: "Microsoft (sample)", kind: "company", parent: null }, "owner");
    w.setPolicy({ id: "P", country: "IE", week: W5, holidays: [], kinds: kinds(40) }, "owner");
    const add = (id, up) => { w.addPosition({ id, title: id, unit: "MS", reportsTo: up, budget: 1, currency: "EUR" }, "owner"); const r = w.hire({ ref: id, name: id, kind: "permanent", day: "2027-01-04", position: id, country: "IE" }, "johnny"); assert.ok(r.ok); return r.id; };
    // A lead, 9 heads and 500 people: 50 under each of heads 1 to 5, 62 or 63 under heads 6 to 9 (250 + 250). 1 + 9 + 500 = 510.
    const lead = add("LEAD", null), heads = Array.from({ length: 9 }, (_, h) => add(`H${h + 1}`, "LEAD")), p = Array.from({ length: 500 }, (_, i) => add(`P${i}`, `H${i < 250 ? Math.floor(i / 50) + 1 : 6 + ((i - 250) % 4)}`));
    assert.equal(w.scope(lead).length, 510);
    assert.equal(w.scope(heads[0]).length, 51);
    assert.equal(w.scope(heads[5]).length, 1 + 63, "⌈250 ÷ 4⌉");
    // Head 1 cannot report to somebody below them, nor anyone to themself.
    const to = (person, manager, day = "2027-02-01") => w.change({ person, kind: "manager_change", day, data: { manager } }, "johnny").why;
    assert.equal(to(heads[0], p[0]), "wf_why_circle");
    assert.equal(to(p[0], p[0]), "wf_why_circle");
    assert.equal(to(p[60], heads[0]), undefined);
    assert.equal(w.scope(heads[0], "2027-02-01").length, 52);
    // Head 1 leaves on 30 April: from 1 May their 50 and the one moved to them (whose position is under head 2) report to the lead and head 2.
    const l = w.requestLeave({ person: p[0], kind: "annual", from: "2027-05-03", to: "2027-05-04" }, p[0]), end = w.change({ person: heads[0], kind: "end", day: "2027-04-30" }, "johnny");
    assert.ok(w.decideChange(end.id, true, "owner").ok);
    assert.equal(w.placed(p[0], "2027-04-30").manager, heads[0]);
    assert.equal(w.placed(p[0], "2027-05-01").manager, lead);
    assert.equal(w.placed(p[60], "2027-05-01").manager, heads[1]);
    // Lead's direct reports on 1 May: 8 heads + 50 = 58. The leave is in May, so head 1 may not decide it; the lead may.
    assert.equal(w.directReports(lead, "2027-05-01").length, 58);
    assert.equal(w.decideLeave(l.id, true, heads[0]).why, "wf_why_approver");
    assert.ok(w.decideLeave(l.id, true, lead).ok);
    assert.equal(w.change({ person: heads[0], kind: "promotion", day: "2027-06-01", data: { position: "LEAD" } }, "johnny").why, "wf_why_not_on_staff", "nobody moves after they left");
});
test("HR-13: recruitment when the job is filled from inside meanwhile, offers only from the hiring side, and 180 days of keeping", () => {
    const { clock, w, head, e, job } = org(2);
    clock.day = "2027-03-01";
    job("NEW", { budget: 4_000_000 });
    job("NEW2", { budget: 4_000_000 });
    const ask = (pos) => { const r = w.askRequisition(pos, "More customers", head); assert.ok(w.decideRequisition(r.id, true, "johnny").ok); return r.id; };
    const r1 = ask("NEW"), r2 = ask("NEW2");
    const toOffer = (req, name) => { const a = w.apply(req, name, "careers page").id; assert.ok(w.advance(a, head).ok); assert.ok(w.advance(a, head).ok); assert.ok(w.addInterviewer(a, head).ok); assert.ok(w.score(a, head, [4, 5]).ok); assert.ok(w.advance(a, head).ok); return a; };
    const a = toOffer(r1, "Applicant A"), b = toOffer(r2, "Applicant B");
    assert.equal(w.scores(a), 450);
    assert.equal(w.makeOffer(a, 3_900_000, "2027-05-03", e[0]).why, "wf_why_role", "an engineer cannot make an offer");
    for (const x of [a, b]) {
        assert.ok(w.makeOffer(x, 3_900_000, "2027-05-03", head).ok);
        assert.ok(w.approveOffer(x, "johnny").ok);
    }
    // E1 moves into NEW from 1 April: the offer for it can no longer be accepted; the other can.
    const mv = w.change({ person: e[0], kind: "transfer", day: "2027-04-01", data: { position: "NEW" } }, "johnny");
    assert.ok(w.decideChange(mv.id, true, "owner").ok);
    assert.equal(w.acceptOffer(a, { kind: "permanent", country: "IE" }, "johnny").why, "wf_why_not_open");
    assert.equal(w.staff.length, 4);
    const h = w.acceptOffer(b, { kind: "permanent", country: "IE" }, "johnny");
    assert.ok(h.ok);
    assert.equal(w.placed(h.id, "2027-05-03").manager, head);
    assert.ok(w.endApplicant(a, "rejected", "The job was filled from inside").ok);
    // 1 March + 180 days = 28 August (30 left of March, 30, 31, 30, 31 = 152 by 31 July; 28 more).
    clock.day = "2027-08-27";
    assert.equal(w.purge(), 0);
    clock.day = "2027-08-28";
    assert.equal(w.purge(), 1);
    assert.equal(w.app(a).name, "");
    assert.equal(w.funnel(r1)["rejected"], 1);
});
test("HR-14: a review cycle in which the manager changes, somebody leaves and HR is reviewed too", () => {
    const { clock, w, lead, head, e, job, hire, end } = org(6);
    w.users.push({ id: e[5], role: "hr" });
    clock.day = "2027-02-01";
    const c = w.createCycle("2027", "2027-02-01", "2027-07-31", "johnny");
    assert.equal(c.value, 8, "6 engineers, the head and the lead");
    const id = c.id;
    assert.ok(w.nextPhase(id, "johnny").ok);
    assert.ok(w.nextPhase(id, "johnny").ok);
    // On 1 April a new head takes E1 and E2. On 1 May only the new head writes their ratings.
    job("HEAD2", { reportsTo: "LEAD" });
    const h2 = hire("HEAD2", "HEAD2", "2027-03-01");
    for (const p of [e[0], e[1]])
        assert.ok(w.change({ person: p, kind: "manager_change", day: "2027-04-01", data: { manager: h2 } }, "johnny").ok);
    end(e[2], "2027-04-15");
    clock.day = "2027-05-01";
    assert.equal(w.managerReview(id, e[0], 4, head).why, "wf_why_manager");
    assert.ok(w.managerReview(id, e[0], 4, h2).ok);
    assert.ok(w.managerReview(id, e[1], 3, h2).ok);
    for (const p of [e[3], e[4], e[5]])
        assert.ok(w.managerReview(id, p, 3, head).ok);
    assert.ok(w.managerReview(id, head, 5, lead).ok);
    assert.equal(w.managerReview(id, e[2], 3, head).why, "wf_why_manager", "E3 has left");
    assert.ok(w.nextPhase(id, "johnny").ok);
    assert.equal(w.nextPhase(id, "johnny").value, 2, "the leaver and the lead are left");
    assert.equal(w.excuse(id, e[5], "No time", e[5]).why, "wf_why_own");
    assert.equal(w.calibrate(id, e[5], 5, "Good year", e[5]).why, "wf_why_own");
    assert.ok(w.excuse(id, e[2], "Left on 15 April", e[5]).ok);
    assert.ok(w.excuse(id, lead, "Reviewed by the board", "johnny").ok);
    assert.ok(w.calibrate(id, e[1], 4, "Project evidence", "johnny").ok);
    assert.ok(w.calibrate(id, e[1], 5, "Second look", "johnny").ok);
    assert.deepEqual(w.cycle(id).calib[e[1]], { from: 3, to: 5, reason: "Second look", by: "johnny" }, "the manager's own rating is kept");
    // 3s: E4, E5, E6 = 3; 4s: E1 = 1; 5s: E2 and the head = 2.
    assert.deepEqual(w.distribution(id, "owner"), [0, 0, 3, 1, 2]);
    assert.ok(w.nextPhase(id, "johnny").ok);
    assert.equal(w.selfReview(id, e[0], 5, e[0]).why, "wf_why_phase");
});
test("HR-15: required training of 300 people, a leap day, and reminders at 60, 30, 7 and 0 days", () => {
    const clock = { day: "2028-02-01" }, w = new LiveWorkforce(() => clock.day);
    w.users = [{ id: "johnny", role: "hr" }];
    w.addUnit({ id: "MS", name: "Microsoft (sample)", kind: "company", parent: null }, "johnny");
    assert.ok(w.addCourse({ id: "SAFE", name: "Safety", months: 12 }, "johnny").ok);
    assert.ok(w.addCourse({ id: "ETHICS", name: "Ethics", months: null }, "johnny").ok);
    const p = Array.from({ length: 300 }, (_, i) => { w.addPosition({ id: `P${i}`, title: "Technician", unit: "MS", reportsTo: null, budget: 1, currency: "EUR", courses: ["SAFE", "ETHICS"] }, "johnny"); return w.hire({ ref: `P${i}`, name: `P${i}`, kind: "permanent", day: "2028-02-01", position: `P${i}`, country: "IE" }, "johnny").id; });
    assert.equal(w.gaps("johnny").length, 600, "both courses, everyone");
    // SAFE: 100 people on 29 February 2028 (valid until 28 February 2029), 100 on 31 March 2028 (until 31 March 2029), 100 never. ETHICS: all but 7.
    clock.day = "2028-04-03";
    p.forEach((x, i) => { if (i < 200)
        assert.ok(w.complete(x, "SAFE", i < 100 ? "2028-02-29" : "2028-03-31", "johnny").ok); if (i < 293)
        assert.ok(w.complete(x, "ETHICS", "2028-04-03", "johnny").ok); });
    assert.equal(w.validUntil("SAFE", "2028-02-29"), "2029-02-28");
    assert.equal(w.validUntil("ETHICS", "2028-02-29"), null);
    assert.equal(w.gaps("johnny").length, 100 + 7);
    const at = (day) => { const x = w.expiring("johnny", day).map((r) => r.stage); return [60, 30, 7, 0].map((s) => x.filter((y) => y === s).length); };
    // 30 December to 28 February is 60 days (1 + 31 + 28); the day before, nobody. From 29 January 30 days; 21 February 7; on the day 0.
    assert.deepEqual(at("2028-12-29"), [0, 0, 0, 0]);
    assert.deepEqual(at("2028-12-30"), [100, 0, 0, 0]);
    assert.deepEqual(at("2029-01-29"), [0, 100, 0, 0]);
    // On 21 February the second hundred (31 March) is 38 days away: at the 60-day step; on 28 February 31 days away: still 60.
    assert.deepEqual(at("2029-01-30"), [100, 100, 0, 0]);
    assert.deepEqual(at("2029-02-21"), [100, 0, 100, 0]);
    assert.deepEqual(at("2029-02-28"), [100, 0, 0, 100]);
    assert.equal(w.gaps("johnny", "2029-02-28").filter((g) => g.lapsed === "2029-02-28").length, 100);
    assert.equal(w.gaps("johnny", "2029-02-28").length, 100 + 100 + 7);
    clock.day = "2029-03-01";
    assert.ok(w.complete(p[0], "SAFE", "2029-03-01", "johnny").ok);
    assert.equal(w.gaps("johnny").length, 206);
});
test("HR-16: internal moves, succession and a workforce plan while people are away, leaving or do not want to be suggested", () => {
    const { clock, w, head, e, job, end } = org(5), t = new LiveTalent(w);
    clock.day = "2027-03-01";
    w.addSkill("TS", "TypeScript", "johnny");
    w.addSkill("SQL", "SQL", "johnny");
    job("SENIOR", { fte: 8000 });
    job("FROZEN");
    assert.ok(w.holdPosition("FROZEN", "frozen", "johnny").ok);
    for (const p of ["SENIOR", "FROZEN"])
        assert.ok(t.setNeeds(p, [{ skill: "TS", level: 4 }, { skill: "SQL", level: 2 }], "johnny").ok);
    const lv = (i, ts, sql) => { if (ts)
        assert.ok(w.setLevel(e[i], "TS", ts, head).ok); if (sql)
        assert.ok(w.setLevel(e[i], "SQL", sql, head).ok); };
    lv(0, 4, 2);
    lv(1, 3, 2);
    lv(2, 2, 1);
    lv(3, 1, 1);
    lv(4, 4, 4);
    assert.ok(t.setSuggestMe(e[4], false, e[4]).ok);
    // E1 100%. E2 (75% + 100%) ÷ 2 = 87.5%. E3 (50% + 50%) ÷ 2 = 50%, just in. E4 (25% + 50%) ÷ 2 = 37.5%, out. E5 said no. Nothing for the frozen job.
    assert.deepEqual(t.moves("johnny").map((m) => [m.person, m.position, m.share]), [[e[0], "SENIOR", 10_000], [e[1], "SENIOR", 8750], [e[2], "SENIOR", 5000]]);
    assert.ok(t.markKey("HEAD", true, "johnny").ok);
    assert.ok(t.nominate("HEAD", e[0], "now", "johnny").ok);
    assert.ok(t.nominate("HEAD", e[1], "one_year", "johnny").ok);
    assert.equal(t.nominate("HEAD", head, "now", "johnny").why, "tl_why_holder");
    assert.equal(t.bench("johnny")[0].atRisk, false);
    end(e[0], "2027-03-31");
    clock.day = "2027-04-01";
    assert.equal(t.bench("johnny")[0].atRisk, true, "the person ready now has left");
    assert.equal(t.bench(head), null);
    // Plan for May: 8 full-time. In place on 1 May: the lead, the head, E2, E3, E4 and E5 less E2 (on leave of absence) = 5. Gap 3.
    // Open: SENIOR 80% and E1's old job 100% = 1.8; the frozen job is not counted.
    assert.ok(w.change({ person: e[1], kind: "leave_of_absence", day: "2027-04-15" }, "johnny").ok);
    assert.ok(t.planFte("MS", "2027-05", 80_000, "johnny").ok);
    assert.deepEqual(t.planGaps("2027-05", "johnny"), [{ unit: "MS", planned: 80_000, actual: 50_000, gap: 30_000, open: 18_000 }]);
});
test("HR-17: pay equity over 610 people: the usual pay by group, small groups hidden, two currencies never compared", () => {
    const { w, pay } = org(0), t = new LiveTalent(w, pay);
    const add = (i, group, yearly, currency) => { w.addPosition({ id: `Q${i}`, title: "Analyst", unit: "MS", reportsTo: "HEAD", budget: 1, currency }, "owner"); const p = w.hire({ ref: `Q${i}`, name: `Q${i}`, kind: "permanent", day: "2027-01-01", position: `Q${i}`, country: "IE" }, "owner").id; assert.ok(pay.setPay({ person: p, from: "2027-01-01", yearly, currency }, "owner").ok); assert.ok(t.setGroup(p, group, "johnny").ok); };
    // Euros: X 300 people at 50,000.00 rising by 10.00: the 150th = 5,000,000 + 149 × 1,000 = 5,149,000. Y 296 at 48,000.00 rising by
    // 10.00: the 148th = 4,800,000 + 147 × 1,000 = 4,947,000. Z 4 people: hidden. Dollars: X 5 at 70,000.00 and Y 5 at 63,000.00.
    let i = 0;
    for (let k = 0; k < 300; k++)
        add(i++, "X", 5_000_000 + k * 1000, "EUR");
    for (let k = 0; k < 296; k++)
        add(i++, "Y", 4_800_000 + k * 1000, "EUR");
    for (let k = 0; k < 4; k++)
        add(i++, "Z", 9_000_000, "EUR");
    for (let k = 0; k < 5; k++) {
        add(i++, "X", 7_000_000, "USD");
        add(i++, "Y", 6_300_000, "USD");
    }
    assert.equal(i, 610);
    // Gaps: (5,149,000 − 4,947,000) ÷ 5,149,000 = 3.923% → 392 basis points; (7,000,000 − 6,300,000) ÷ 7,000,000 = 10% = 1,000.
    assert.deepEqual(t.equity("johnny", "2027-01-01"), [{ job: "Analyst", currency: "EUR", groups: [{ group: "X", people: 300, median: 5_149_000, gapBp: 0 }, { group: "Y", people: 296, median: 4_947_000, gapBp: 392 }], hidden: 4 },
        { job: "Analyst", currency: "USD", groups: [{ group: "X", people: 5, median: 7_000_000, gapBp: 0 }, { group: "Y", people: 5, median: 6_300_000, gapBp: 1000 }], hidden: 0 }]);
});
test("HR-18: 2,000 people paid for 12 months, a raise back-dated three months for 500 of them, the books agree to the cent", () => {
    const clock = { day: "2026-12-20" }, w = new LiveWorkforce(() => clock.day), pay = new LivePay(w), books = booksIn("EUR");
    w.users = [{ id: "owner", role: "owner" }, { id: "johnny", role: "hr" }];
    w.addUnit({ id: "MS", name: "Microsoft (sample)", kind: "company", parent: null, costCentre: "CC-MS" }, "owner");
    // Person i earns 1,000.00 + 100.00 × (i mod 10) a month: 1,450.00 on average, 290,000,000 cents a month for 2,000 people.
    const yearly = (i) => 1_200_000 + 120_000 * (i % 10), p = Array.from({ length: 2000 }, (_, i) => { w.addPosition({ id: `P${i}`, title: "Engineer", unit: "MS", reportsTo: null, budget: 1, currency: "EUR" }, "owner"); const id = w.hire({ ref: `P${i}`, name: `P${i}`, kind: "permanent", day: "2027-01-01", position: `P${i}`, country: "IE" }, "owner").id; assert.ok(pay.setPay({ person: id, from: "2027-01-01", yearly: yearly(i), currency: "EUR" }, "owner").ok); return id; });
    const gross = [];
    for (let m = 1; m <= 12; m++) {
        const period = `2027-${String(m).padStart(2, "0")}`;
        clock.day = `${period}-28`;
        // In July the first 500 get 10% from 1 April: 145.00 on average × 500 = 7,250,000 a month, three months of it as arrears.
        if (m === 7)
            for (let i = 0; i < 500; i++) {
                const r = pay.setPay({ person: p[i], from: "2027-04-01", yearly: (yearly(i) * 11) / 10, currency: "EUR", reason: "Annual review" }, "johnny");
                assert.ok(pay.approvePay(r.id, true, "owner").ok);
            }
        const c = pay.calculate(period, "johnny");
        assert.ok(c.ok, c.why);
        assert.equal(c.value, 2000);
        assert.ok(pay.approveRun(c.id, "owner").ok);
        assert.ok(books.approvePending(pay.post(c.id, books, "johnny").id, "acc").ok);
        gross.push(pay.run(c.id).total.gross);
    }
    // January to June 290,000,000; July 290,000,000 + 7,250,000 + 21,750,000 = 319,000,000; August to December 297,250,000.
    assert.deepEqual(gross, [...Array(6).fill(290_000_000), 319_000_000, ...Array(5).fill(297_250_000)]);
    // The year: 12 × 290,000,000 + 9 × 7,250,000 = 3,545,250,000. Tax 10% 354,525,000; employer social 8% 283,620,000.
    assert.equal(books.balance("6300"), 3_545_250_000);
    assert.equal(books.balance("2410"), 354_525_000);
    assert.equal(books.balance("6310"), 283_620_000);
    assert.ok(pay.reconcile(books).every((r) => r.difference === 0));
});
test("HR-19: HR for one country sees and does only that country's part, and what is approved is what is true now", () => {
    const { clock, w, pay, head, e, job, hire, leave } = org(2);
    w.users.push({ id: "hr-de", role: "hr", countries: ["DE"] });
    job("DE1");
    const dora = hire("DORA", "DE1", "2027-03-10", Y, { country: "DE" });
    clock.day = "2027-03-20";
    assert.equal(pay.setPay({ person: e[0], from: "2027-04-01", yearly: 1, currency: "EUR" }, "hr-de").why, "wf_why_scope");
    assert.equal(pay.addExtra({ person: e[0], kind: "benefit", name: "Health", monthly: 1, from: "2027-04-01" }, "hr-de").why, "wf_why_scope");
    assert.equal(pay.calculate("2027-03", "hr-de").why, "wf_why_scope", "a run covers everyone");
    assert.equal(pay.leavingStep(e[0], "notice_recorded", "hr-de").why, "wf_why_scope");
    const mv = w.change({ person: e[1], kind: "end", day: "2027-04-30" }, "johnny");
    assert.equal(w.decideChange(mv.id, true, "hr-de").why, "wf_why_scope");
    const c = pay.calculate("2027-03", "johnny"), id = c.id;
    assert.equal(pay.run(id).total.gross, 310_000 * 2 + 220_000);
    // Dora joined on the 10th: HR for Germany still sees her March payslip, and nobody else's; her manager never does.
    assert.equal(pay.payslip(id, dora, "hr-de").gross, 220_000);
    assert.equal(pay.payslip(id, e[0], "hr-de"), null);
    assert.equal(pay.payslip(id, dora, head), null);
    // Unpaid leave approved after the run was worked out: the owner cannot approve old figures. 2 days: 3,720,000 × 4 ÷ 520 = 28,615.
    leave(e[0], "unpaid", "2027-03-25", "2027-03-26");
    assert.equal(pay.approveRun(id, "owner").why, "pay_why_changed");
    assert.equal(pay.calculate("2027-03", "johnny").id, id, "the same run");
    assert.ok(pay.approveRun(id, "owner").ok);
    assert.equal(pay.run(id).total.gross, 840_000 - 28_615);
    // April waits until March is in the books, so nothing is paid twice.
    assert.equal(pay.calculate("2027-04", "johnny").why, "pay_why_order");
});
