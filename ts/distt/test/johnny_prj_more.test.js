/** Johnny's tasks PRJ-02 to PRJ-20 (catalog/requirements.v1.json): the other 19 of LynkProj's 20, at Microsoft with invented sample
 *  people and figures. Amounts are in cents. Working days are numbered from Monday 4 January 2027 (day 0): 8 January is day 4,
 *  15 January day 9, 22 January day 14, 29 January day 19. Every expected figure is worked out by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LivePortfolio, PfList } from "../src/portlive.js";
import { LiveDemand } from "../src/demandlive.js";
import { PortView } from "../src/portview.js";
function org(today = "2027-01-29", base = "2027-01-04") {
    const people = new PfList();
    people.list = ["own", "own2", "pfm", "pm", "pm2", "fin", "res", "ana", "ben"].map((id) => ({ id, name: `${id} (sample)` }));
    const P = new LivePortfolio({ today, people, base });
    assert.ok(P.setRole("own", "owner", "own").ok);
    for (const [p, r] of [["pfm", "portfolio_manager"], ["pm", "project_manager"], ["pm2", "project_manager"], ["fin", "finance"], ["res", "resource_manager"], ["ana", "team_member"], ["ben", "team_member"]])
        assert.ok(P.setRole(p, r, "own").ok);
    const pf = P.addPortfolio("Work (sample)", "pfm", "pfm").id;
    const ana = P.addResource({ name: "Ana", kind: "person", capacity: 480, costRate: 6000, billRate: 12_000, person: "ana" }, "res").id, ben = P.addResource({ name: "Ben", kind: "person", capacity: 480, costRate: 4500, billRate: 9000, person: "ben" }, "res").id;
    const proj = (code, o = {}, pm = "pm") => { const r = P.addProject({ code, name: `${code} (sample)`, portfolio: pf, pm, start: base, ...o }, pm); assert.ok(r.ok, `${code} ${r.why}`); return r.id; };
    const el = (p, code, method = "percent", pm = "pm") => { const r = P.addWbs(p, code, `Part ${code}`, method, pm); assert.ok(r.ok, `${code} ${r.why}`); };
    const task = (p, wbs, days, pm = "pm") => { const r = P.addTask({ project: p, wbs, name: `Task ${wbs}`, days }, pm); assert.ok(r.ok, r.why); return r.id; };
    const budget = (p, list, pm = "pm", why = "") => { const r = P.prepareBudget(p, list.map(([wbs, amount]) => ({ wbs, kind: "labour", amount })), pm, why); assert.ok(r.ok, r.why); assert.ok(P.approveBudget(p, "pfm").ok); };
    const cost = (p, wbs, day, amount, o = {}) => { const r = P.addCost({ project: p, wbs, source: "material", day, amount, text: "Cost", ...o }, "fin"); assert.ok(r.ok, r.why); assert.ok(P.approveActual(r.id, "own").ok); return r.id; };
    const time = (t, r, day, minutes, who) => { const x = P.logTime({ task: t, resource: r, day, minutes, billable: true }, who); assert.ok(x.ok, x.why); return x.id; };
    return { P, pf, ana, ben, proj, el, task, budget, cost, time, D: new LiveDemand(P) };
}
test("PRJ-02: a plan that slips after its budget was approved shows as late, until a second person approves a new plan", () => {
    const { P, proj, el, task, budget } = org("2027-01-22"), p = proj("A");
    el(p, "1");
    el(p, "2");
    const a = task(p, "1", 10), b = task(p, "2", 10);
    assert.ok(P.link(b, a, "finish_start", 0, "pm").ok);
    budget(p, [["1", 1_000_000], ["2", 1_000_000]]);
    // Friday 22 January, 15 working days in: part 1 all planned (10 of 10), part 2 half (5 of 10): planned value 1,500,000.
    assert.equal(P.ev(p, "2027-01-22").pv, 1_500_000);
    // Part 1 now takes 15 days, so part 2 moves to day 15. The dates move; the planned value does not. Earned 80% of part 1 = 800,000:
    // SPI 800,000 ÷ 1,500,000 = 0.5333. Measured against the moved plan it would have looked like 0.80.
    assert.ok(P.setDays(a, 15, "pm").ok);
    assert.equal(P.startDay(b), "2027-01-25");
    assert.ok(P.setProgress(p, "1", { percentBp: 8000 }, "pm").ok);
    const f = P.ev(p, "2027-01-22");
    assert.deepEqual([f.pv, f.ev, f.sv, f.spi], [1_500_000, 800_000, -700_000, 5333]);
    // A new version with its reason, approved by somebody else, takes the new dates: part 1 15 of 15, part 2 nothing yet = 1,000,000; SPI 0.80.
    budget(p, [["1", 1_000_000], ["2", 1_000_000]], "pm", "Client asked for a second design round");
    assert.deepEqual([P.ev(p, "2027-01-22").pv, P.ev(p, "2027-01-22").spi], [1_000_000, 8000]);
});
test("PRJ-03: holidays listed after the plan was made move every date over the year end", () => {
    const { P, proj, el, task } = org("2026-12-21", "2026-12-21"), p = proj("Y");
    el(p, "1");
    const a = task(p, "1", 10), b = task(p, "1", 5);
    assert.ok(P.link(b, a, "finish_start", 2, "pm").ok);
    // Ten weekdays from Monday 21 December: to Friday 1 January. Then two days between, 4 and 5 January; five days 6 to 12 January.
    assert.equal(P.finishDay(a), "2027-01-01");
    assert.deepEqual([P.startDay(b), P.finishDay(b)], ["2027-01-06", "2027-01-12"]);
    assert.equal(P.setHolidays(["2026-12-25"], "ana").why, "role");
    assert.equal(P.setHolidays(["2027-02-30"], "pfm").why, "day");
    // 25 December and 1 January off: the ten days end on Tuesday 5 January; 6 and 7 between; 8, 11, 12, 13 and 14 January.
    assert.ok(P.setHolidays(["2026-12-25", "2027-01-01"], "pfm").ok);
    assert.equal(P.finishDay(a), "2027-01-05");
    assert.deepEqual([P.startDay(b), P.finishDay(b)], ["2027-01-08", "2027-01-14"]);
    assert.ok(P.setHolidays(["2026-12-25", "2027-01-01", "2027-01-11"], "own").ok);
    assert.equal(P.projectFinish(p), "2027-01-15");
    assert.equal(P.critical(p).length, 2);
});
test("PRJ-04: 500 projects with 5,000 tasks and 50 shared people: the roll-up, every health and every overload", () => {
    const { P, proj, el, task, budget, cost } = org("2027-01-15");
    const res = Array.from({ length: 50 }, (_, i) => P.addResource({ name: `R${i}`, kind: "person", capacity: 480, costRate: 1, billRate: 1 }, "res").id);
    for (let i = 0; i < 500; i++) {
        const p = proj(`S${i}`);
        el(p, "1");
        let last = "";
        for (let k = 0; k < 10; k++) {
            const t = task(p, "1", 2);
            if (last)
                assert.ok(P.link(t, last, "finish_start", 0, "pm").ok);
            assert.ok(P.assign(t, res[i % 50], 60, "pm").ok);
            last = t;
        }
        budget(p, [["1", 1_000_000]]);
        assert.ok(P.setProgress(p, "1", { percentBp: 100 * (i % 101) }, "pm").ok);
        cost(p, "1", "2027-01-12", 500_000);
    }
    // Each runs 20 days (10 × 2); on 15 January 10 have passed: planned 500,000 each = 250,000,000. Costs the same.
    // Earned 10,000 × (i mod 101): four rounds of 0 to 100 (5,050 each) and 0 to 95 (4,560) = 24,760 → 247,600,000. SPI and CPI 0.9904.
    const r = P.rollup(null, "2027-01-15");
    assert.deepEqual([r.bac, r.pv, r.ev, r.ac, r.spi, r.cpi], [500_000_000, 250_000_000, 247_600_000, 250_000_000, 9904, 9904]);
    // Each person is on 10 projects at 60 minutes = 600 over 480, on 20 days: 50 × 20 = 1,000 overloads, so nobody is green.
    // Red below 0.90: earned under 450,000, i mod 101 from 0 to 44: 45 × 5 rounds = 225. The other 275 amber.
    assert.equal(P.overloads().length, 1000);
    assert.deepEqual([r.projects, r.red, r.amber, r.green], [500, 225, 275, 0]);
});
test("PRJ-05: one person on three projects: too much work shown, and gone when a project is cancelled or they are taken off", () => {
    const { P, ben, proj, el, task } = org("2027-01-04"), a = proj("A"), b = proj("B"), c = proj("C");
    for (const p of [a, b, c])
        el(p, "1");
    assert.ok(P.assign(task(a, "1", 10), ben, 480, "pm").ok);
    const tb = task(b, "1", 5);
    assert.ok(P.assign(tb, ben, 240, "res").ok);
    // Days 0 to 4: 480 + 240 = 720 of 480.
    assert.deepEqual(P.overloads().map((o) => [o.day, o.minutes]), ["04", "05", "06", "07", "08"].map((d) => [`2027-01-${d}`, 720]));
    assert.deepEqual(P.health(a, "2027-01-04").reasons, [{ key: "overloads", value: 5 }]);
    assert.equal(P.move(b, "cancelled", "pfm").why, "reason");
    assert.ok(P.move(b, "cancelled", "pfm", "Client stopped").ok);
    assert.equal(P.overloads().length, 0, "a cancelled project needs nobody");
    assert.equal(P.health(a, "2027-01-04").rag, "green");
    const tc = task(c, "1", 3);
    assert.ok(P.assign(tc, ben, 60, "pm").ok);
    assert.equal(P.overloads().length, 3);
    assert.ok(P.assign(tc, ben, 0, "pm").ok);
    assert.equal(P.overloads().length, 0);
    assert.equal(P.assign(tb, ben, 60, "pm").why, "ended");
    assert.equal(P.assign(tc, ben, 60, "pm2").why, "role");
});
test("PRJ-06: time and materials with a ceiling: billed to the cent up to it and never above", () => {
    const { P, ana, proj, el, task, time } = org("2027-01-29"), p = proj("T", { billing: "time_materials", contract: 1_000_000, customer: "C-1" });
    el(p, "1");
    const t = task(p, "1", 20);
    // Twelve days of 8 hours at 120.00: 96,000 a day. Five days first: 480,000.
    const days = ["04", "05", "06", "07", "08", "11", "12", "13", "14", "15", "18", "19"].map((d) => `2027-01-${d}`);
    for (const d of days)
        assert.ok(P.approveActual(time(t, ana, d, 480, "ana"), "pm").ok);
    const b1 = P.prepareBill(p, "2027-01-08", "pm").id;
    assert.equal(P.bills[0].total, 480_000);
    assert.ok(P.approveBill(b1, "fin").ok);
    // 520,000 is left: five more days = 480,000 and 40,000 of the eleventh. The twelfth cannot be billed.
    const b2 = P.prepareBill(p, "2027-01-29", "pm").id;
    assert.deepEqual(P.bills[1].lines.map((l) => l.amount), [96_000, 96_000, 96_000, 96_000, 96_000, 40_000]);
    assert.ok(P.cancelBill(b2, "fin", "Wrong date").ok);
    const b3 = P.prepareBill(p, "2027-01-29", "pm").id;
    assert.equal(P.bills[2].total, 520_000, "free again, billed once");
    assert.ok(P.approveBill(b3, "fin").ok);
    assert.equal(P.billedSoFar(p), 1_000_000);
    assert.equal(P.prepareBill(p, "2027-01-29", "pm").why, "nothing_due");
});
test("PRJ-07: a fixed price in LynkInv: a refused draft changes nothing, a second try makes one invoice for each bill", () => {
    const { P, proj, el } = org("2027-03-31"), p = proj("F", { billing: "fixed", contract: 900_001, customer: "C-1" });
    el(p, "1");
    assert.equal(P.setSchedule(p, [{ day: "2027-01-31", amount: 300_000 }, { day: "2027-02-28", amount: 300_000 }, { day: "2027-03-31", amount: 300_000 }], "pm").why, "not_contract", "one cent short");
    assert.ok(P.setSchedule(p, [{ day: "2027-01-31", amount: 300_000 }, { day: "2027-02-28", amount: 300_000 }, { day: "2027-03-31", amount: 300_001 }], "pm").ok);
    const made = [];
    let up = false;
    P.invoicer = { has: (c) => c === "C-1", draft: (_c, _k, lines, ref) => { if (!up)
            return { ok: false, why: "invoice" }; made.push(`${ref}=${lines.reduce((s, l) => s + l.amount, 0)}`); return { ok: true, id: `D${made.length}` }; } };
    const b = P.prepareBill(p, "2027-02-28", "pm").id;
    assert.equal(P.bills[0].total, 600_000, "two dates have come");
    assert.equal(P.approveBill(b, "pm").why, "role");
    assert.equal(P.approveBill(b, "fin").why, "invoice");
    assert.equal(P.bills[0].state, "prepared");
    up = true;
    assert.equal(P.approveBill(b, "fin").id, "D1");
    assert.equal(P.approveBill(b, "own").why, "bill");
    assert.equal(P.recordOutside(b, "X-1", "fin").why, "bill", "it is already an invoice");
    assert.equal(P.setSchedule(p, [{ day: "2027-01-31", amount: 900_001 }], "pm").why, "billed_already");
    const b2 = P.prepareBill(p, "2027-03-31", "pm").id;
    assert.ok(P.approveBill(b2, "own").ok);
    assert.deepEqual(made, [`F:${b}=600000`, `F:${b2}=300001`]);
    assert.equal(P.billedSoFar(p), 900_001);
});
test("PRJ-08: percentage of completion on a project that turns to a loss: never a negative bill, never more than the contract", () => {
    const { P, proj, el, task, budget, cost } = org("2027-06-30"), p = proj("L", { billing: "percent_complete", contract: 5_000_000, customer: "C", eac: "plan" });
    el(p, "1");
    task(p, "1", 100);
    budget(p, [["1", 4_000_000]]);
    const bill = (day) => { const b = P.prepareBill(p, day, "pm"); if (!b.ok) {
        assert.equal(b.why, "nothing_due");
        return 0;
    } assert.ok(P.approveBill(b.id, "fin").ok); return P.bills.find((x) => x.id === b.id).total; };
    // Cost 2,000,000, 40% done: forecast 2,000,000 + 4,000,000 − 1,600,000 = 4,400,000; earned 5,000,000 × 2,000,000 ÷ 4,400,000 = 2,272,727.3.
    cost(p, "1", "2027-01-29", 2_000_000);
    P.setProgress(p, "1", { percentBp: 4000 }, "pm");
    assert.equal(bill("2027-01-31"), 2_272_727);
    // Cost 2,400,000, still 40%: forecast 4,800,000; earned 2,500,000, less 2,272,727 = 227,273.
    cost(p, "1", "2027-02-26", 400_000);
    assert.equal(bill("2027-02-28"), 227_273);
    // 5,600,000 still to spend: forecast 8,000,000; earned 1,500,000, below the 2,500,000 billed: no bill. Margin −3,000,000 = −60%.
    assert.ok(P.setEtc(p, 5_600_000, "pm").ok);
    assert.equal(bill("2027-03-31"), 0);
    const f = P.ev(p, "2027-03-31");
    assert.deepEqual([f.eac, f.margin, f.marginBp], [8_000_000, -3_000_000, -6000]);
    cost(p, "1", "2027-05-28", 5_600_000);
    assert.ok(P.setEtc(p, 0, "pm").ok);
    assert.equal(bill("2027-05-31"), 2_500_000);
    cost(p, "1", "2027-06-15", 100_000);
    assert.equal(bill("2027-06-30"), 0);
    assert.equal(P.billedSoFar(p), 5_000_000);
});
test("PRJ-09: milestones: accepted by the customer with proof, never ahead of time, each billed once", () => {
    const { P, proj, el } = org("2027-02-15"), p = proj("M", { billing: "milestone", contract: 1_000_000, customer: "C" });
    el(p, "1");
    const list = [{ name: "Design", amount: 333_333 }, { name: "Build", amount: 333_333 }, { name: "Go live", amount: 333_334 }];
    assert.equal(P.setMilestones(p, list.slice(0, 2), "pm").why, "not_contract");
    assert.ok(P.setMilestones(p, list, "pm").ok);
    const [a, b, c] = P.milestones.map((m) => m.id);
    assert.equal(P.accept(a, "2027-02-01", " ", "pm").why, "reference");
    assert.equal(P.accept(a, "2027-02-16", "Email", "pm").why, "future");
    assert.equal(P.accept(a, "2027-02-01", "Email", "pm2").why, "role");
    assert.ok(P.accept(a, "2027-02-01", "Email of 1 February", "pm").ok);
    assert.ok(P.accept(b, "2027-02-10", "Signed note", "pm").ok);
    assert.equal(P.setMilestones(p, list, "pm").why, "billed_already");
    // On 5 February only Design; on the 15th Build too; Go live is not accepted.
    const x = P.prepareBill(p, "2027-02-05", "pm").id;
    assert.equal(P.bills[0].total, 333_333);
    assert.equal(P.prepareBill(p, "2027-02-15", "pm").why, "bill_waiting");
    assert.ok(P.approveBill(x, "fin").ok);
    assert.deepEqual(P.due(p, "2027-02-15").map((l) => l.text), ["Build"]);
    assert.ok(P.approveBill(P.prepareBill(p, "2027-02-15", "pm").id, "fin").ok);
    P.today = "2027-03-01";
    assert.ok(P.accept(c, "2027-03-01", "Handover", "pm").ok);
    assert.ok(P.approveBill(P.prepareBill(p, "2027-03-01", "pm").id, "own").ok);
    assert.equal(P.billedSoFar(p), 1_000_000);
});
test("PRJ-10: a budget sent back, a new one approved, a change withdrawn, another approved: every version kept", () => {
    const { P, proj, el } = org(), p = proj("B");
    el(p, "1");
    const prep = (n, why = "") => P.prepareBudget(p, [{ wbs: "1", kind: "labour", amount: n }], "pm", why);
    assert.ok(prep(900_000).ok);
    assert.equal(prep(1).why, "budget_waiting");
    assert.equal(P.refuseBudget(p, "ana", "x").why, "role");
    assert.equal(P.refuseBudget(p, "pfm", "").why, "reason");
    assert.ok(P.refuseBudget(p, "pfm", "Testing is missing").ok);
    assert.equal(P.bacOf(p), 0);
    assert.equal(P.approveBudget(p, "fin").why, "nothing_waiting");
    assert.ok(prep(800_000).ok);
    assert.ok(P.approveBudget(p, "fin").ok);
    assert.ok(prep(2_000_000, "Typed wrong").ok);
    assert.ok(P.refuseBudget(p, "pm", "Typed wrong").ok, "whoever prepared it may take it back");
    assert.equal(prep(950_000).why, "reason");
    assert.ok(prep(950_000, "More testing").ok);
    assert.equal(P.bacOf(p), 800_000, "until it is approved");
    assert.ok(P.approveBudget(p, "pfm").ok);
    assert.deepEqual(P.versions(p).map((v) => [v.n, v.kind, v.lines[0].amount, v.refusedBy ?? v.approvedBy]), [[1, "original", 900_000, "pfm"], [2, "original", 800_000, "fin"], [3, "revised", 2_000_000, "pm"], [4, "revised", 950_000, "pfm"]]);
    assert.equal(P.bacOf(p), 950_000);
    assert.equal(P.baseline(p).n, 2);
});
test("PRJ-11: time: 24 hours in a day over every project, no future, sent back and entered again, only approved time costs", () => {
    const { P, ana, ben, proj, el, task, time } = org("2027-01-13"), a = proj("A"), b = proj("B");
    el(a, "1");
    el(b, "1");
    const ta = task(a, "1", 5), tb = task(b, "1", 5), log = (t, day, m, who = "ana", r = ana) => P.logTime({ task: t, resource: r, day, minutes: m, billable: true }, who).why;
    const x = time(ta, ana, "2027-01-12", 480, "ana"), y = time(tb, ana, "2027-01-12", 600, "ana");
    // 480 + 600 = 1,080 minutes on one day; 361 more would be 1,441.
    assert.equal(log(ta, "2027-01-12", 361), "minutes");
    assert.equal(log(ta, "2027-01-12", 360), undefined);
    assert.equal(log(ta, "2027-01-14", 60), "future");
    assert.equal(log(ta, "2027-01-12", 60, "ben"), "own_time");
    assert.equal(log(ta, "2027-01-12", 60, "ben", ben), undefined);
    assert.equal(P.refuseActual(y, "pm2", "Too much").why, "role");
    assert.equal(P.refuseActual(y, "pm", " ").why, "reason");
    assert.ok(P.refuseActual(y, "pm", "Six hours, not ten").ok);
    assert.equal(P.approveActual(y, "pm").why, "done_already");
    const z = time(tb, ana, "2027-01-12", 360, "ana");
    assert.equal(P.approveActual(z, "ana").why, "own_work");
    for (const id of [x, z])
        assert.ok(P.approveActual(id, "pm").ok);
    // Ana at 60.00 an hour: 8 hours on A = 48,000, 6 hours on B = 36,000. The rest waits or was sent back.
    assert.equal(P.acOf(a, "2027-01-31"), 48_000);
    assert.equal(P.acOf(b, "2027-01-31"), 36_000);
    assert.equal(P.waiting(a).length, 2);
    assert.equal(P.waiting(b).length, 0);
});
test("PRJ-12: a commitment paid by several bills, one of them after the project has closed", () => {
    const { P, proj, el, budget } = org("2027-04-30"), p = proj("C");
    el(p, "1");
    el(p, "2");
    budget(p, [["1", 1_000_000], ["2", 100_000]]);
    assert.ok(P.move(p, "approved", "pfm").ok);
    assert.ok(P.move(p, "active", "pm").ok);
    const c = P.commit({ project: p, wbs: "1", kind: "purchase_order", supplier: "Contoso (sample)", amount: 500_000 }, "fin").id, com = P.commitments[0];
    const bill = (amount, o = {}) => P.addCost({ project: p, wbs: "1", source: "supplier_bill", day: "2027-03-01", amount, text: "Bill", commitment: c, ...o }, "fin");
    assert.equal(bill(1, { wbs: "2" }).why, "commitment");
    const b1 = bill(300_000).id;
    assert.equal(P.open(com), 500_000, "not before it is approved");
    assert.ok(P.approveActual(b1, "own").ok);
    assert.equal(P.open(com), 200_000);
    assert.equal(P.ev(p, "2027-04-30").committed, 200_000);
    const late = bill(1000).id;
    assert.equal(P.move(p, "closed", "pm").why, "still_waiting");
    assert.ok(P.refuseActual(late, "fin", "Twice").ok);
    assert.ok(P.move(p, "closed", "pm").ok);
    assert.equal(P.addCost({ project: p, wbs: "1", source: "material", day: "2027-03-01", amount: 1, text: "x" }, "fin").why, "ended");
    assert.equal(P.commit({ project: p, wbs: "1", kind: "other", supplier: "x", amount: 1 }, "fin").why, "ended");
    // The last bill, 250,000, comes after closing: 550,000 of 500,000 billed, nothing left open, all of it cost.
    const b2 = bill(250_000).id;
    assert.ok(P.approveActual(b2, "own").ok);
    assert.equal(P.open(com), 0);
    assert.equal(P.acOf(p, "2027-04-30"), 550_000);
});
test("PRJ-13: the breakdown changed half way: nothing counted twice, nothing with money or time lost", () => {
    const { P, proj, el, task, budget, cost } = org(), p = proj("W");
    el(p, "1");
    el(p, "2");
    const t = task(p, "1", 5);
    budget(p, [["1", 600_000], ["2", 400_000]]);
    cost(p, "1", "2027-01-08", 100_000);
    assert.equal(P.addWbs(p, "1.1", "Below", "percent", "pm").why, "wbs_in_use");
    assert.equal(P.addWbs(p, "2.1", "Below", "percent", "pm").why, "wbs_in_use");
    el(p, "3");
    el(p, "3.1");
    el(p, "3.2");
    assert.equal(P.ev(p, "2027-01-29").bac, 1_000_000);
    // Part 2 has only a budget: taken out, it closes and its 400,000 stays until a new version moves it. 3.2 has nothing: it goes.
    assert.equal(P.removeWbs(p, "2", "pm").why, "closed");
    assert.equal(P.ev(p, "2027-01-29").bac, 1_000_000);
    assert.equal(P.addTask({ project: p, wbs: "2", name: "x", days: 1 }, "pm").why, "wbs_closed");
    assert.equal(P.addWbs(p, "2.1", "x", "percent", "pm").ok, false);
    assert.ok(P.removeWbs(p, "3.2", "pm").ok);
    assert.equal(P.el(p, "3.2"), undefined);
    budget(p, [["1", 600_000], ["3.1", 400_000]], "pm", "Part 2 moved to 3.1");
    assert.equal(P.bacOf(p, "3"), 400_000);
    assert.equal(P.bacOf(p, "2"), 0);
    P.setProgress(p, "1", { percentBp: 5000 }, "pm");
    P.setProgress(p, "3.1", { percentBp: 2500 }, "pm");
    const f = P.ev(p, "2027-01-29");
    assert.deepEqual([f.bac, f.ev, f.ac], [1_000_000, 300_000 + 100_000, 100_000]);
    assert.ok(P.markDone(t, "pm").ok);
});
test("PRJ-14: five parts, each measured its own way", () => {
    const { P, proj, el, budget } = org(), p = proj("G");
    ["percent", "milestone_weights", "zero_hundred", "fifty_fifty", "units"].forEach((m, i) => el(p, String(i + 1), m));
    budget(p, ["1", "2", "3", "4", "5"].map((c) => [c, 100_000]));
    const set = (c, o) => P.setProgress(p, c, o, "pm").why, ws = (list) => ({ weights: list.map(([name, weightBp]) => ({ name, weightBp, done: false })) });
    assert.equal(set("1", { percentBp: 3500 }), undefined);
    assert.equal(set("3", { percentBp: 3500 }), "percent");
    assert.equal(set("2", ws([["A", 5000], ["A", 5000]])), "weights", "two of one name");
    assert.equal(set("2", ws([["A", 3000], ["B", 2500], ["C", 4500]])), undefined);
    for (const m of ["A", "B"])
        assert.equal(set("2", { milestone: m }), undefined);
    assert.equal(set("4", { started: true }), undefined);
    assert.equal(set("5", { units: [10, 9] }), "units");
    assert.equal(set("5", { units: [7, 9] }), undefined);
    // 35% = 35,000; 30% + 25% = 55,000; nothing until done; half at the start 50,000; 7 of 9 = 77.78% = 77,780. Together 217,780.
    assert.equal(P.ev(p, "2027-01-29").ev, 217_780);
    set("3", { done: true });
    set("4", { done: true });
    assert.equal(P.ev(p, "2027-01-29").ev, 217_780 + 100_000 + 50_000);
});
test("PRJ-15: three sprints while the backlog grows, inside the project's earned value", () => {
    const { P, D, proj, el, budget } = org("2027-02-19"), p = proj("S");
    el(p, "1", "units");
    budget(p, [["1", 5_200_000]]);
    const item = (n) => { const r = D.addItem({ project: p, wbs: "1", title: `Story ${n}`, points: n }, "ana"); assert.ok(r.ok); return r.id; }, it = [5, 8, 3, 13, 2, 5].map(item);
    assert.equal(D.addSprint({ project: p, wbs: "1", name: "S", start: "2027-02-30", days: 5 }, "pm").why, "day");
    const run = (name, start, all, done) => { const s = D.addSprint({ project: p, wbs: "1", name, start, days: 5 }, "pm").id; for (const i of all)
        assert.ok(D.plan(i, s, "pm").ok); assert.ok(D.start(s, "pm").ok); for (const i of done)
        assert.ok(D.finishItem(i, "ana").ok); const c = D.close(s, "pm"); assert.ok(c.ok); return c.value; };
    // Sprint 1: 5 + 8 done of 36 points: 13 ÷ 36 = 36.11%.
    assert.equal(run("S1", "2027-01-04", it.slice(0, 3), it.slice(0, 2)), 13);
    assert.equal(P.progressBp(P.el(p, "1")), 3611);
    assert.equal(D.items[2].sprint, null, "the 3 goes back");
    // Two stories of 8 are added: 52 points. Sprint 2: 3 + 13 = 16, so 29 ÷ 52 = 55.77%. Sprint 3: only the 2: 31 ÷ 52 = 59.62%.
    const more = [8, 8].map(item);
    assert.equal(run("S2", "2027-01-11", [it[2], it[3]], [it[2], it[3]]), 16);
    assert.equal(P.progressBp(P.el(p, "1")), 5577);
    assert.equal(run("S3", "2027-01-18", [it[4], it[5], more[0]], [it[4]]), 2);
    assert.deepEqual(D.velocity(p, "1"), [13, 16, 2]);
    assert.equal(P.ev(p, "2027-02-19").ev, 3_100_240, "5,200,000 × 59.62%");
    assert.deepEqual(D.risk(p, "2027-02-19").reasons.map((r) => [r.key, r.points]), [["velocity_down", 10]]);
});
test("PRJ-16: five requests, a budget of 600,000.00: the suggestion, a plan applied in two goes by two people", () => {
    const { P, D, pf } = org("2027-01-04");
    const ask = (code, cost, v, by) => { const id = D.ask({ code, title: code, portfolio: pf, cost, days: 10 }, by).id; assert.ok(D.scoreIt(id, { value: v, fit: v, urgency: v, risk: 5 - v }, "fin").ok); return id; };
    // A mark of v on everything (risk turned round) scores v × 2,000. For each 10,000.00: A 10,000 ÷ 50 = 200, B 8,000 ÷ 20 = 400,
    // C 6,000 ÷ 20 = 300, D 4,000 ÷ 5 = 800, E 2,000 ÷ 10 = 200 (A before E: the higher score).
    const a = ask("A", 50_000_000, 5, "pm"), b = ask("B", 20_000_000, 4, "ana"), c = ask("C", 20_000_000, 3, "pfm"), d = ask("D", 5_000_000, 2, "pm"), e = ask("E", 10_000_000, 1, "pm2");
    // D 5, B 25, C 45, A would be 95 of 60, E 55.
    const picks = D.suggest(60_000_000, 0);
    assert.deepEqual(picks, [d, b, c, e]);
    assert.deepEqual(D.suggest(60_000_000, 25), [d, b], "25 days hold two of 10");
    const s = D.addScenario({ name: "Plan", budget: 60_000_000, days: 40, picks }, "pfm").id, t = D.totals(D.scenario(s));
    assert.deepEqual([t.cost, t.days, t.score, t.fits], [55_000_000, 40, 20_000, true]);
    // The portfolio manager asked for C, so it waits; the owner applies the rest of the plan. Nothing is made twice.
    const one = D.apply(s, { pm: "pm", start: "2027-02-01" }, "pfm");
    assert.deepEqual([one.done, one.failed], [[d, b, e], [{ id: c, why: "dm_why_own_request" }]]);
    assert.equal(D.scenario(s).applied, false);
    const two = D.apply(s, { pm: "pm", start: "2027-02-01" }, "own");
    assert.deepEqual(two.done, [c]);
    assert.equal(D.scenario(s).applied, true);
    assert.equal(P.projects.length, 4);
    assert.equal(D.apply(s, { pm: "pm", start: "2027-02-01" }, "own").why, "state");
    assert.equal(P.move("C", "approved", "pfm").why, "own_work", "whoever asked never approves");
    assert.ok(P.move("D", "approved", "pfm").ok);
    assert.ok(D.withdraw(a, "pm").ok);
    assert.equal(D.ranked().length, 0);
});
test("PRJ-17: the finish forecast before the date, after the date and with no work done", () => {
    const { P, D, proj, el, task, budget } = org("2027-01-29"), p = proj("R");
    el(p, "1");
    const t = task(p, "1", 10), m = task(p, "1", 0);
    assert.ok(P.link(m, t, "finish_start", 0, "pm").ok);
    budget(p, [["1", 1_000_000]]);
    // Friday 8 January (day 4): 5 of 10 days planned, 25% done: SPI 0.50. The finish is day 10; 6 days left ÷ 0.50 = 12: day 16, 26 January.
    P.setProgress(p, "1", { percentBp: 2500 }, "pm");
    assert.deepEqual([D.risk(p, "2027-01-08").finish, D.risk(p, "2027-01-08").forecast], ["2027-01-18", "2027-01-26"]);
    // Friday 29 January (day 19), past the finish, 40% done after 19 days: 19 × 60 ÷ 40 = 28.5 → 29 more: day 48, Thursday 11 March.
    P.setProgress(p, "1", { percentBp: 4000 }, "pm");
    const r = D.risk(p, "2027-01-29");
    assert.equal(r.forecast, "2027-03-11");
    // SPI 0.40 (35 points) and the milestone late (15) = 50: medium. No cost yet, so no cost signal.
    assert.deepEqual([r.points, r.level, r.reasons.map((x) => x.key)], [50, "medium", ["spi", "late_milestones"]]);
    P.setProgress(p, "1", { percentBp: 0 }, "pm");
    assert.equal(D.risk(p, "2027-01-29").forecast, null, "no pace yet: no date is made up");
    assert.ok(!D.summary(p, "2027-01-29").some((l) => l.key.startsWith("dm_sum_finish")));
    P.setProgress(p, "1", { percentBp: 10_000 }, "pm");
    assert.equal(D.risk(p, "2027-01-29").forecast, "2027-01-18");
});
test("PRJ-18: who may do what: nobody approves their own project, an owner always stays, an ended project takes nothing more", () => {
    const { P, pf, proj, el, task, ana } = org();
    const mine = P.addProject({ code: "OWN", name: "Own (sample)", portfolio: pf, pm: "pm", start: "2027-01-04" }, "pfm").id;
    assert.equal(P.move(mine, "approved", "pfm").why, "own_work");
    assert.equal(P.move(mine, "active", "own").why, "move");
    assert.equal(P.move(mine, "approved", "pm").why, "role");
    assert.ok(P.move(mine, "approved", "own").ok);
    assert.equal(P.setRole("own", "finance", "own").why, "state");
    assert.ok(P.setRole("own2", "owner", "own").ok);
    assert.ok(P.setRole("own", "finance", "own2").ok);
    assert.equal(P.setRole("ana", "owner", "own").why, "owner_only");
    assert.equal(P.seesMoney("ana"), false);
    const p = proj("X");
    el(p, "1");
    const t = task(p, "1", 5);
    assert.equal(P.addCost({ project: p, wbs: "1", source: "expense", day: "2027-01-05", amount: 1, text: "x" }, "pm2").why, "role", "another project's manager");
    assert.ok(P.move(p, "approved", "pfm").ok);
    assert.ok(P.move(p, "active", "pm").ok);
    assert.equal(P.move(p, "on_hold", "pm").why, "reason");
    assert.ok(P.move(p, "cancelled", "pm", "No budget").ok);
    assert.equal(P.move(p, "active", "own2").why, "move");
    assert.deepEqual([P.addWbs(p, "2", "x", "percent", "pm").why, P.addTask({ project: p, wbs: "1", name: "x", days: 1 }, "pm").why, P.setDays(t, 3, "pm").why, P.setProgress(p, "1", { percentBp: 1 }, "pm").why, P.prepareBudget(p, [{ wbs: "1", kind: "labour", amount: 1 }], "pm").why, P.logTime({ task: t, resource: ana, day: "2027-01-05", minutes: 1, billable: false }, "ana").why], Array(6).fill("ended"));
});
test("PRJ-19: a chain over three projects: a delay in one moves the others, and no circle through any of them", () => {
    const { P, proj, el, task } = org("2027-01-04"), a = proj("A"), b = proj("B", {}, "pm2"), c = proj("C");
    el(a, "1");
    el(b, "1", "percent", "pm2");
    el(c, "1");
    const ta = task(a, "1", 5), tb = task(b, "1", 5, "pm2"), tx = task(b, "1", 2, "pm2"), tc = task(c, "1", 3);
    assert.ok(P.link(tb, ta, "finish_start", 0, "pm2").ok);
    assert.ok(P.link(tc, tb, "start_start", 1, "pm").ok);
    assert.equal(P.link(ta, tc, "finish_start", 0, "pm").why, "circle");
    // A days 0 to 4; B 5 to 9, its other task 0 to 1 with 10 − 2 = 8 days of float; C starts a day after B: 6 to 8.
    const at = () => [ta, tb, tc].map((t) => P.schedule().get(t).es);
    assert.deepEqual(at(), [0, 5, 6]);
    assert.equal(P.schedule().get(tx).float, 8);
    assert.equal(P.projectFinish(b), "2027-01-15");
    assert.equal(P.setDays(ta, 8, "pm2").why, "role");
    assert.ok(P.setDays(ta, 8, "pm").ok);
    assert.deepEqual(at(), [0, 8, 9]);
    assert.equal(P.projectFinish(b), "2027-01-20", "day 12");
    assert.equal(P.projectFinish(c), "2027-01-19", "day 11");
    assert.equal(P.schedule().get(tx).float, 11);
    assert.equal(P.unlink(tb, tx, "pm2").why, "task");
    assert.ok(P.unlink(tb, ta, "pm2").ok);
    assert.deepEqual(at(), [0, 0, 1]);
    assert.ok(P.link(ta, tc, "finish_start", 0, "pm").ok, "no longer a circle");
    assert.deepEqual(at(), [4, 0, 1]);
});
test("PRJ-20: a whole project by the pages' own buttons, from its first line to closed", () => {
    const EN = { ...JSON.parse(readFileSync(new URL("../../../web/fields/strings.en.json", import.meta.url), "utf-8")), ...JSON.parse(readFileSync(new URL("../../../web/office/strings.en.json", import.meta.url), "utf-8")), ...JSON.parse(readFileSync(new URL("../../../web/work/strings.en.json", import.meta.url), "utf-8")) };
    const t = (k, v) => { let s = EN[k] ?? `!!${k}`; for (const [a, b] of Object.entries(v ?? {}))
        s = s.split(`{${a}}`).join(String(b)); return s; };
    const v = new PortView({ t, money: (n) => String(n), icon: () => "", today: "2027-03-01" });
    v.act("wk:po:sample");
    const P = v.P;
    const as = (w) => { v.input("wk:po:who", w); }, set = (o) => { for (const [k, x] of Object.entries(o))
        v.input(`wk:po:f:${k}`, x); }, ok = (a) => { v.act(`wk:po:${a}`); assert.equal(v.note?.ok, true, `${a}: ${v.note?.text}`); for (const p of ["pj_portfolio", "pj_plan", "pj_resources", "pj_money", "pj_billing"]) {
        const h = v.draw(p);
        assert.ok(!h.includes("!!"), h.match(/!![a-z_0-9]+/)?.[0]);
    } };
    const no = (a) => { v.act(`wk:po:${a}`); assert.equal(v.note?.ok, false, a); };
    as("po-pm");
    set({ pc: "P-10", pn: "Depot (sample)", ppm: "po-pm", ps: "2027-02-01", pk: "fixed", pv: "10000", pcu: "C-9" });
    ok("project");
    const p = P.project("P-10");
    assert.equal(v.pick, p.id);
    v.wg.rows = [{ code: "1", name: "Doors", method: "units" }, { code: "2", name: "Permits", method: "milestone_weights" }, { code: "3", name: "Handover", method: "fifty_fifty" }, { code: "4", name: "Clean up", method: "zero_hundred" }];
    ok("wbs");
    v.tg.rows = [{ wbs: "1", name: "Fit doors", days: "4" }, { wbs: "3", name: "Hand over", days: "1" }];
    ok("tasks");
    const [t1, t3] = P.tasks.filter((x) => x.project === p.id);
    set({ lt: t3.id, lf: t1.id, lk: "finish_start", ll: "" });
    ok("link");
    set({ dt: t1.id, dd: "10" });
    ok("days");
    assert.equal(P.finishDay(t1.id), "2027-02-12");
    const budget = (n) => { v.bg.rows = ["1", "2", "3", "4"].map((wbs) => ({ wbs, kind: "labour", amount: n })); ok("budget"); };
    budget("9999");
    as("po-pfm");
    v.act(`wk:po:budgetno:${p.id}`);
    assert.ok(v.draw("pj_money").includes("wk:po:nobudget"));
    no("nobudget");
    set({ no: "Too high" });
    ok("nobudget");
    as("po-pm");
    budget("2000");
    as("po-pfm");
    ok(`budgetyes:${p.id}`);
    assert.equal(P.bacOf(p.id), 800_000);
    ok(`move:${p.id}:approved`);
    ok(`move:${p.id}:active`);
    as("po-pm");
    set({ uw: "1", ud: "3", up: "12" });
    ok("units");
    v.qg.rows = [{ name: "Fire", share: "60" }, { name: "Power", share: "40" }];
    set({ ww: "2" });
    ok("weights");
    ok("mark:2:w0");
    ok("mark:3:start");
    ok("mark:4:done");
    // 3 of 12 doors 25% = 50,000; fire permit 60% = 120,000; handover started 100,000; clean up done 200,000: 470,000 of 800,000.
    assert.equal(P.ev(p.id, "2027-03-01").ev, 470_000);
    as("po-fin");
    set({ cw: "1", cs: "Doors Ltd (sample)", ca: "1500" });
    ok("commit");
    const c = P.commitments.at(-1);
    set({ xc: c.id, xs: "supplier_bill", xd: "2027-02-10", xt: "Doors", xa: "1000" });
    ok("cost");
    const a = P.actuals.at(-1);
    assert.deepEqual([a.commitment, a.wbs], [c.id, "1"]);
    as("po-own");
    ok(`actyes:${a.id}`);
    assert.equal(P.open(c), 50_000);
    as("po-pm");
    v.mg.rows = [{ a: "2027-02-15", amount: "10000" }];
    ok("schedule");
    ok("bill");
    const b = P.bills.at(-1);
    set({ cp: p.id, cst: "closed", cr: "" });
    no("state");
    as("po-fin");
    ok(`billyes:${b.id}`);
    set({ bo: "INV-7" });
    ok(`outside:${b.id}`);
    as("po-pm");
    set({ cp: p.id, cst: "closed" });
    ok("state");
    assert.equal(p.state, "closed");
    as("po-res");
    set({ hol: "2027-02-02, 2027-02-03" });
    ok("holidays");
    assert.equal(P.finishDay(t1.id), "2027-02-16", "two holidays later");
});
