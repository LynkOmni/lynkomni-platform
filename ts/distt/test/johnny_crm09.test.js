/** Johnny's task CRM-09 (catalog/requirements.v1.json): "Success and renewal", at Microsoft with an invented sample customer and
 *  figures. An onboarding project, a health score with its reasons, a renewal opened 90 days out with contraction risk, and an
 *  expansion deal. Passes when health is explained, the renewal is created on time and the contracted value agrees with deferred
 *  revenue in LynkAcc. Every expected figure is worked out beside it (TST-001). Proves CS-001 and CS-002. Amounts in US cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveInvoices } from "../src/invlive.js";
import { LiveRevenue } from "../src/revlive.js";
import { LivePortfolio } from "../src/portlive.js";
import { LiveSuccess, csRevenueFor, csBillerFor, csProjectsFor, csAddMonths } from "../src/successlive.js";
test("CRM-09: health explained, renewal on time, contracted value agrees with deferred revenue", () => {
    const clock = { day: "2027-01-01" };
    const books = new LiveBooks([{ id: "u-acc", role: "manager" }, { id: "u-fin", role: "manager" }, { id: "owner", role: "owner" }, { id: "u-bill", role: "manager" }]);
    books.now = () => `${clock.day} 10:00`;
    const inv = new LiveInvoices([{ id: "u-bill", role: "manager" }, { id: "u-fin", role: "manager" }, { id: "owner", role: "owner" }], () => clock.day);
    inv.link(books);
    const rev = new LiveRevenue(books.gl.entity.currency, () => clock.day);
    rev.users = [{ id: "u-acc", role: "accountant" }, { id: "u-fin", role: "finance" }, { id: "owner", role: "owner" }];
    inv.contracts = rev;
    const P = new LivePortfolio({ today: "2027-01-01" });
    P.roles.set("owner", "owner");
    P.roles.set("u-csm", "project_manager");
    const pf = P.addPortfolio("Customer onboarding (sample)", "owner", "owner").id;
    const S = new LiveSuccess(() => clock.day);
    S.users = [{ id: "u-csm", role: "csm" }, { id: "u-csm2", role: "csm" }, { id: "u-lead", role: "cs_manager" }, { id: "u-sales", role: "sales" }, { id: "u-acc", role: "finance" }, { id: "owner", role: "owner" }];
    // 1. Contoso (sample) buys 100 seats for 12 months from 1 January 2027 at 360.00 a seat: 100 × 36,000 = 3,600,000.
    //    The term ends the day before the same day a year later: 31 December 2027. Notice 60 days (the register's default).
    assert.equal(S.addSubscription({ account: "Contoso (sample)", billTo: "x", start: "2027-01-01", months: 12, seats: 100, unit: 36_000 }, "u-acc").why, "cs_why_role", "finance only sends to the books");
    assert.equal(S.addSubscription({ account: "Contoso (sample)", billTo: "x", start: "2027-01-01", months: 7, seats: 100, unit: 36_000 }, "u-csm").why, "cs_why_term");
    const co = inv.addCustomer({ name: "Contoso (sample)", currency: inv.base, terms: "net_30" }).id;
    const sub = S.addSubscription({ account: "Contoso (sample)", billTo: co, start: "2027-01-01", months: 12, seats: 100, unit: 36_000 }, "u-csm").id;
    const s = S.sub(sub);
    assert.equal(s.end, "2027-12-31");
    assert.equal(s.notice, 60);
    assert.equal(S.contracted(sub), 3_600_000);
    assert.equal(csAddMonths("2027-01-31", 1), "2027-02-28", "a shorter month takes its last day");
    // 2. LynkAcc: finance sends the term as a contract (an accountant there), approved by a second person; LynkInv bills it a year ahead.
    S.revenue = csRevenueFor(rev);
    S.biller = csBillerFor(inv);
    assert.equal(S.bill(sub, "u-acc").why, "cs_why_contract", "nothing is billed before LynkAcc holds the contract");
    const c1 = S.sendToBooks(sub, "u-acc");
    assert.ok(c1.ok, c1.why);
    assert.equal(S.sendToBooks(sub, "u-acc").why, "cs_why_twice");
    assert.equal(rev.approve(c1.id, "u-acc").why, "rv_why_own");
    assert.ok(rev.approve(c1.id, "u-fin").ok);
    const b1 = S.bill(sub, "u-acc");
    assert.ok(b1.ok, b1.why);
    assert.equal(b1.value, 3_600_000);
    assert.equal(S.bill(sub, "u-acc").why, "cs_why_billed", "billed once");
    //    Above 5,000.00 LynkInv waits for a second person (the bill is issued and approved in LynkInv).
    assert.equal(inv.issue(b1.id, "u-bill").id, "awaiting_approval");
    assert.ok(inv.approve(b1.id, "u-fin").ok);
    assert.equal(books.balance("2520"), 3_600_000, "billed ahead: all of it deferred");
    // 3. Onboarding (CS-001): the template from 1 January, kickoff day 0, setup 14, data 21, training 30, live 45. With LynkProj it is
    //    also a project with one task per step, each waiting on the one before.
    S.projects = csProjectsFor(P, pf, "u-csm");
    const on = S.startOnboarding(sub, "2027-01-01", "u-csm");
    assert.ok(on.ok, on.why);
    const plan = S.onboarding[0];
    assert.deepEqual(plan.steps.map((x) => x.target), ["2027-01-01", "2027-01-15", "2027-01-22", "2027-01-31", "2027-02-15"]);
    assert.ok(plan.project);
    assert.equal(P.tasks.filter((t) => t.project === plan.project).length, 5);
    assert.equal(S.markStep(sub, "setup", "2027-01-10", "u-csm").why, "cs_why_step_order", "steps finish in order");
    S.markStep(sub, "kickoff", "2027-01-04", "u-csm");
    S.markStep(sub, "setup", "2027-01-14", "u-csm");
    S.markStep(sub, "data", "2027-01-20", "u-csm");
    //    On 5 February training (target 31 January) is not done: one late step, and the health says so.
    assert.deepEqual(S.lateSteps(sub, "2027-02-05").map((x) => x.id), ["training"]);
    const feb = S.health(sub, "2027-02-05");
    //    No other input yet: usage, support, payment and engagement score full. Onboarding with 1 late step: 50 points, weight 1,500.
    //    1,500 × 50 / 10,000 = 7.5 points lost; score = (8,500 × 100 + 1,500 × 50) / 10,000 = 925,000 / 10,000 = 92.5 → 93 (half up).
    assert.equal(feb.score, 93);
    assert.equal(feb.rag, "green");
    assert.deepEqual(feb.reasons.map((r) => [r.factor, r.value]), [["onboarding", 1]]);
    S.markStep(sub, "training", "2027-02-08", "u-csm");
    S.markStep(sub, "live", "2027-02-20", "u-csm");
    assert.ok(S.onboardingDone(sub));
    assert.ok(P.tasks.filter((t) => t.project === plan.project).every((t) => t.done), "the project's tasks are done with the steps");
    //    A success plan goal: achieved only with evidence.
    const g = S.addGoal({ sub, text: "Every branch on the new system", measure: "branches live", target: "12", due: "2027-06-30" }, "u-csm").id;
    assert.equal(S.achieve(g, " ", "u-csm").why, "cs_why_evidence");
    assert.ok(S.achieve(g, "Go-live report, 12 of 12 branches (sample)", "u-csm").ok);
    // 4. Expansion (CS-002): on 1 July sales adds 20 seats, co-termed to 31 December: days left 1 July to 31 December = 184; term 365.
    //    20 × 36,000 × 184 / 365 = 132,480,000 / 365 = 362,958.90 → 362,959.
    clock.day = "2027-07-01";
    const ex = S.addExpansion({ sub, seats: 20, from: "2027-07-01", reason: "New team in Seattle (sample)" }, "u-sales");
    assert.ok(ex.ok, ex.why);
    assert.equal(ex.value, 362_959);
    assert.equal(S.win(ex.id, "u-sales").why, "cs_why_role");
    assert.equal(S.win(ex.id, "owner").ok, true, "the owner may approve what they did not record");
    assert.equal(S.seatsOf(sub), 120);
    //    Contracted value: 3,600,000 + 362,959 = 3,962,959.
    assert.equal(S.contracted(sub), 3_962_959);
    //    LynkAcc takes it as a separate contract at its selling price (revenue already earned never changes), approved by a second person.
    const chg = S.sendExpansion(ex.id, "u-acc");
    assert.ok(chg.ok, chg.why);
    assert.equal(S.billExpansion(ex.id, "u-acc").why, "cs_why_contract", "billed only once LynkAcc holds the contract");
    assert.ok(rev.approveChange(chg.id, "u-fin").ok);
    const b2 = S.billExpansion(ex.id, "u-acc");
    assert.ok(b2.ok, b2.why);
    assert.equal(b2.value, 362_959);
    //    3,629.59 is below 5,000.00, so LynkInv issues it at once with the next number.
    assert.equal(inv.issue(b2.id, "u-bill").id, "INV-1002");
    // 5. Revenue earned month by month to 30 September (one journal a month, approved by a second person).
    for (const m of ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06", "2027-07", "2027-08", "2027-09"]) {
        const r = rev.recognise(m, books, "u-acc");
        assert.ok(r.ok, `${m} ${r.why}`);
        assert.ok(books.approvePending(rev.runs.find((x) => x.month === m).journal, "u-fin").ok);
    }
    //    To 30 September: 1 January to 30 September is 273 days. 3,600,000 × 273 / 365 = 982,800,000 / 365 = 2,692,602.74 → 2,692,603.
    //    Expansion: 1 July to 30 September is 92 of 184 days. 362,959 × 92 / 184 = 181,479.5 → 181,480 (half away from zero).
    //    Earned 2,692,603 + 181,480 = 2,874,083. Deferred = 3,962,959 − 2,874,083 = 1,088,876
    //    (907,397 on the term and 181,479 on the expansion).
    const [row] = S.ledger();
    assert.equal(row.contracted, 3_962_959);
    assert.equal(row.inBooks, 3_962_959);
    assert.equal(row.billed, 3_962_959);
    assert.equal(row.billedInBooks, 3_962_959);
    assert.equal(row.recognised, 2_874_083);
    assert.equal(row.deferred, 1_088_876);
    assert.equal(books.balance("2520"), 1_088_876, "deferred revenue in LynkAcc is the same figure");
    assert.ok(row.agrees, "contracted value agrees with deferred revenue");
    // 6. Health on 2 October (CS-001), with its inputs: 90 of 120 seats active, 1 urgent case, nothing overdue, last call 20 August.
    S.setInputs(sub, { activeSeats: 90, urgentCases: 1, overdueDays: 0, lastTouch: "2027-08-20" }, "u-csm");
    const h = S.health(sub, "2027-10-02");
    //    usage 90 / 120 = 7,500 bp → band from 7,000: 70 points, weight 3,000: 3,000 × 30 / 10,000 = 9 lost.
    //    support 1 case → 60 points, weight 2,000: 8 lost. payment 0 days → 100. onboarding 0 late → 100.
    //    engagement 20 August to 2 October = 11 + 30 + 2 = 43 days → up to 60: 60 points, weight 1,500: 6 lost.
    //    Score = (3,000 × 70 + 2,000 × 60 + 2,000 × 100 + 1,500 × 60 + 1,500 × 100) / 10,000 = 770,000 / 10,000 = 77 → green.
    assert.equal(h.score, 77);
    assert.equal(h.rag, "green");
    assert.deepEqual(h.reasons.map((r) => [r.factor, r.value, r.points, r.lost]), [["usage", 7_500, 70, 9], ["support", 1, 60, 8], ["engagement", 43, 60, 6]]);
    assert.equal(100 - h.score, h.reasons.reduce((a, r) => a + r.lost, 0), "every lost point is explained");
    // 7. Renewal 90 days out (CS-002): 2 October to 31 December is 29 + 30 + 31 = 90 days. On 1 October (91 days) nothing opens.
    assert.deepEqual(S.run("2027-10-01"), [], "never earlier than 90 days");
    const made = S.run("2027-10-02");
    assert.equal(made.length, 1, "created on time");
    assert.deepEqual(S.run("2027-10-03"), [], "once");
    const r = S.renewal(made[0]);
    //    Notice deadline: 31 December less 60 days = 1 November. Current 120 × 36,000 = 4,320,000.
    //    Contraction: 90 / 120 = 7,500 bp, below 8,000: proposed 90 × 36,000 = 3,240,000, at risk 30 × 36,000 = 1,080,000. Green: no churn risk.
    assert.equal(r.created, "2027-10-02");
    assert.equal(r.noticeBy, "2027-11-01");
    assert.equal(r.current, 4_320_000);
    assert.equal(r.proposedSeats, 90);
    assert.equal(r.proposed, 3_240_000);
    assert.deepEqual(r.risks, [{ key: "contraction", value: 1_080_000 }]);
    // 8. Outcomes with notice and evidence; nobody approves what they recorded.
    assert.equal(S.record(r.id, { outcome: "churned", reason: "Moving", evidence: "Letter (sample)", noticeDay: "2027-11-15" }, "u-csm").why, "cs_why_notice_late", "late notice renews an auto-renewing subscription");
    assert.equal(S.record(r.id, { outcome: "contracted", seats: 95 }, "u-csm").why, "cs_why_evidence");
    assert.ok(S.record(r.id, { outcome: "contracted", seats: 95, reason: "Seattle team merged (sample)", evidence: "Customer email of 20 October (sample)" }, "u-csm").ok);
    assert.equal(S.approve(r.id, "u-csm").why, "cs_why_role");
    assert.equal(S.approve(r.id, "owner").ok, true);
    //    The next term: 1 January to 31 December 2028, 95 seats. Value 95 × 36,000 = 3,420,000; change 3,420,000 − 4,320,000 = −900,000.
    const nxt = S.sub(r.next);
    assert.equal(nxt.start, "2028-01-01");
    assert.equal(nxt.end, "2028-12-31");
    assert.equal(nxt.seats, 95);
    assert.deepEqual(S.movement().map((m) => [m.outcome, m.before, m.after, m.change]), [["contracted", 4_320_000, 3_420_000, -900_000]]);
    assert.ok(S.audit.some((a) => a.what === "renewal" && a.by === "system"));
});
