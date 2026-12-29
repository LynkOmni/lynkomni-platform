/** Johnny's task ERP-07 (catalog/requirements.v1.json): "Workforce and payroll", at Microsoft with invented sample people and figures.
 *  Hires, pay records, an allowance and a benefit, shifts with rest time, timesheets to projects approved by the manager, overtime,
 *  leave building up and unpaid leave, payroll for January, February and March 2027 in the sandbox country engine (made-up rates:
 *  employee tax 10%, employee social 5%, employer social 8%), a back-dated raise paid as arrears, a leaver held until the leaving
 *  checklist is ready and paid their unused leave, a joiner part of the month; each run approved by a second person and posted to
 *  LynkAcc as one journal that a second person approves there; wages paid on the partner's confirmation; the control check; cost on
 *  each cost centre and project. Every expected figure is worked out by hand beside it (TST-001). Proves HCM-001, HCM-003, HCM-005
 *  and PAY-001. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LivePay, SandboxPayrollEngine, SandboxWageRail, paySplit } from "../src/paylive.js";
import { LiveBooks } from "../src/acclive.js";
const W5 = ["mon", "tue", "wed", "thu", "fri"];
test("ERP-07: workforce and payroll, the journal agrees to the run, cost on the right centres and projects", () => {
    const clock = { day: "2026-12-20" };
    const w = new LiveWorkforce(() => clock.day);
    w.users = [{ id: "owner", role: "owner" }, { id: "johnny", role: "hr" }];
    const pay = new LivePay(w), rail = new SandboxWageRail();
    pay.rail = rail;
    pay.engine = new SandboxPayrollEngine();
    const books = new LiveBooks([{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "acc", role: "manager" }]);
    books.gl.entity = { ...books.gl.entity, currency: "EUR" };
    // 1. The organisation: engineering (cost centre CC-ENG) with a lead and two engineers, support (CC-SUP) under the lead.
    w.addUnit({ id: "MS", name: "Microsoft (sample)", kind: "company", parent: null }, "owner");
    w.addUnit({ id: "ENG", name: "Engineering", kind: "department", parent: "MS", costCentre: "CC-ENG" }, "owner");
    w.addUnit({ id: "SUP", name: "Support", kind: "team", parent: "ENG", costCentre: "CC-SUP" }, "owner");
    w.addPosition({ id: "LEAD", title: "Engineering lead", unit: "ENG", reportsTo: null, budget: 12_000_000, currency: "EUR" }, "owner");
    w.addPosition({ id: "ENG-1", title: "Engineer", unit: "ENG", reportsTo: "LEAD", budget: 7_500_000, currency: "EUR" }, "owner");
    w.addPosition({ id: "ENG-2", title: "Engineer", unit: "ENG", reportsTo: "LEAD", fte: 6000, budget: 4_000_000, currency: "EUR" }, "owner");
    w.addPosition({ id: "SUP-1", title: "Support agent", unit: "SUP", reportsTo: "LEAD", budget: 4_000_000, currency: "EUR" }, "owner");
    w.addPosition({ id: "SUP-2", title: "Support agent", unit: "SUP", reportsTo: "LEAD", budget: 5_000_000, currency: "EUR" }, "owner");
    w.addPosition({ id: "ENG-C", title: "Contractor", unit: "ENG", reportsTo: "LEAD", budget: 0, currency: "EUR" }, "owner");
    w.setPolicy({ id: "POL-IE", country: "IE", week: W5, holidays: ["2027-03-17"], kinds: { annual: { perYear: 40, accrual: "upfront", carryCap: 10, waitingMonths: 0 }, unpaid: { perYear: null, accrual: "upfront", carryCap: 0, waitingMonths: 0 } } }, "owner");
    const hire = (ref, name, pos, day = "2027-01-01", kind = "permanent") => { const r = w.hire({ ref, name, kind, day, position: pos, country: "IE", reason: day < clock.day ? "Started before the paperwork was entered" : "" }, "johnny"); assert.ok(r.ok, `${ref} ${r.why}`); return r.id; };
    const ava = hire("E-AVA", "Ava (sample)", "LEAD"), ben = hire("E-BEN", "Ben (sample)", "ENG-1"), cara = hire("E-CARA", "Cara (sample)", "ENG-2"), dan = hire("E-DAN", "Dan (sample)", "SUP-1");
    const eve = hire("E-EVE", "Eve (sample)", "ENG-C", "2027-01-01", "contractor");
    assert.equal(w.placed(cara, "2027-01-04").fte, 6000, "Cara works 60% of full time");
    // 2. Pay records (yearly, in cents): Ava 120,000.00, Ben 60,000.00, Cara 60,000.00 full-time (paid at 60%), Dan 39,000.00.
    //    A first record is in force at once; only HR or the owner sets pay. Ben has a transport allowance of 200.00 a month and Ava a
    //    health plan of 150.00 a month paid by the employer (a benefit: cost, never pay).
    assert.equal(pay.setPay({ person: ben, from: "2027-01-01", yearly: 6_000_000, currency: "EUR" }, ava).why, "wf_why_role");
    for (const [p, y] of [[ava, 12_000_000], [ben, 6_000_000], [cara, 6_000_000], [dan, 3_900_000]])
        assert.ok(pay.setPay({ person: p, from: "2027-01-01", yearly: y, currency: "EUR" }, "johnny").ok);
    assert.ok(pay.addExtra({ person: ben, kind: "allowance", name: "Transport", monthly: 20_000, from: "2027-01-01" }, "johnny").ok);
    assert.ok(pay.addExtra({ person: ava, kind: "benefit", name: "Health plan", monthly: 15_000, from: "2027-01-01" }, "johnny").ok);
    assert.ok(pay.addProject("P-AZURE", "Azure migration", "owner").ok);
    assert.ok(pay.addProject("P-TEAMS", "Teams rollout", "owner").ok);
    // 3. January timesheets (HCM-003): Ben, week of 4 January: 1,800 minutes on P-AZURE and 600 on no project; Cara, week of 11
    //    January: 1,440 minutes on P-TEAMS. Nobody approves their own; Dan is not above Ben; Ava, the manager, approves.
    clock.day = "2027-01-25";
    const tsBen = pay.submitTimesheet({ person: ben, week: "2027-01-04", lines: [{ day: "2027-01-04", minutes: 480, project: "P-AZURE" }, { day: "2027-01-05", minutes: 480, project: "P-AZURE" }, { day: "2027-01-06", minutes: 480, project: "P-AZURE" }, { day: "2027-01-07", minutes: 360, project: "P-AZURE" }, { day: "2027-01-08", minutes: 600, project: "" }] }, ben);
    assert.ok(tsBen.ok);
    assert.equal(pay.submitTimesheet({ person: ben, week: "2027-01-05", lines: [{ day: "2027-01-05", minutes: 60, project: "" }] }, ben).why, "pay_why_week", "a week starts on a Monday");
    assert.equal(pay.submitTimesheet({ person: cara, week: "2027-01-11", lines: [{ day: "2027-01-11", minutes: 60, project: "P-NOPE" }] }, cara).why, "pay_why_project");
    const tsCara = pay.submitTimesheet({ person: cara, week: "2027-01-11", lines: [{ day: "2027-01-11", minutes: 480, project: "P-TEAMS" }, { day: "2027-01-12", minutes: 480, project: "P-TEAMS" }, { day: "2027-01-13", minutes: 480, project: "P-TEAMS" }] }, cara);
    assert.equal(pay.decideTimesheet(tsBen.id, true, ben).why, "wf_why_own");
    assert.equal(pay.decideTimesheet(tsBen.id, true, dan).why, "wf_why_approver");
    assert.ok(pay.decideTimesheet(tsBen.id, true, ava).ok);
    assert.ok(pay.decideTimesheet(tsCara.id, true, ava).ok);
    assert.equal(pay.submitTimesheet({ person: eve, week: "2027-01-04", lines: [{ day: "2027-01-04", minutes: 480, project: "P-AZURE" }] }, eve).ok, true, "a contractor may log time; it never reaches payroll");
    // 4. January run (31 days). Salary = yearly × full-time share × days on staff ÷ (12 × days in the month):
    //    Ava 1,000,000; Ben 500,000 + transport 20,000 = 520,000; Cara 6,000,000 × 60% ÷ 12 = 300,000; Dan 3,900,000 ÷ 12 = 325,000.
    //    Gross 1,000,000 + 520,000 + 300,000 + 325,000 = 2,145,000. Sandbox engine at 10%, 5% and 8%:
    //    tax 100,000 + 52,000 + 30,000 + 32,500 = 214,500; employee social 50,000 + 26,000 + 15,000 + 16,250 = 107,250;
    //    employer social 80,000 + 41,600 + 24,000 + 26,000 = 171,600; net 2,145,000 − 214,500 − 107,250 = 1,823,250. Benefit 15,000.
    clock.day = "2027-01-28";
    assert.equal(pay.calculate("2027-01", ava).why, "wf_why_role");
    const jan = pay.calculate("2027-01", "johnny");
    assert.ok(jan.ok);
    assert.equal(jan.value, 4, "the contractor is never on payroll");
    const J = pay.run(jan.id);
    assert.deepEqual(J.total, { gross: 2_145_000, net: 1_823_250, tax: 214_500, social: 278_850, employer: 171_600, benefits: 15_000, reimbursed: 0, accrued: 0 });
    assert.deepEqual(J.engine, { name: "sandbox", version: "1", sample: true }, "a sandbox run is labelled Sample");
    //    Cost on projects by the share of approved hours: Ben 520,000 × 1,800 / 2,400 = 390,000 to P-AZURE, 130,000 to CC-ENG; his
    //    employer social 41,600 × 1,800 / 2,400 = 31,200 and 10,400. Cara's 300,000 and 24,000 all to P-TEAMS.
    assert.deepEqual(J.slips.find((s) => s.person === ben).costs, [{ cc: "CC-ENG", project: "P-AZURE", wages: 390_000, employer: 31_200 }, { cc: "CC-ENG", project: "", wages: 130_000, employer: 10_400 }]);
    assert.deepEqual(paySplit(100, [1, 1, 1]), [33, 33, 34], "the parts always add up to the whole");
    //    Payslips: the person, HR and the owner; never the manager.
    assert.equal(pay.payslip(jan.id, ben, ben).net, 520_000 - 52_000 - 26_000);
    assert.equal(pay.payslip(jan.id, ben, ava), null, "a manager never sees pay");
    assert.ok(pay.payslip(jan.id, ben, "johnny"));
    assert.ok(pay.payslip(jan.id, ben, "owner"));
    //    Approved by a second person, posted to LynkAcc as one journal, approved there by someone other than the preparer.
    assert.equal(pay.approveRun(jan.id, "johnny").why, "wf_why_own");
    assert.ok(pay.approveRun(jan.id, "owner").ok);
    const pj = pay.post(jan.id, books, "johnny");
    assert.ok(pj.ok, pj.why);
    assert.equal(books.approvePending(pj.id, "johnny").why, "acl_why_own");
    assert.ok(books.approvePending(pj.id, "acc").ok);
    assert.ok(books.gl.posted(`payroll:${jan.id}`), "posted once, under the run's key");
    //    The journal agrees to the run: debits 2,145,000 + 171,600 + 15,000 = 2,331,600 = credits 1,823,250 + 214,500 + 278,850 + 15,000.
    assert.equal(books.balance("6300"), 2_145_000);
    assert.equal(books.balance("6310"), 171_600);
    assert.equal(books.balance("6320"), 15_000);
    assert.equal(books.balance("2400"), 1_823_250);
    assert.equal(books.balance("2410"), 214_500);
    assert.equal(books.balance("2420"), 278_850);
    assert.equal(books.balance("2430"), 15_000);
    //    Wages by cost centre: CC-ENG 1,000,000 + 130,000 + 390,000 + 300,000 = 1,820,000; CC-SUP 325,000.
    assert.deepEqual(books.byDimension("6300", "cost_centre"), { "CC-ENG": 1_820_000, "CC-SUP": 325_000 });
    assert.deepEqual(books.byDimension("6300", "project"), { "P-AZURE": 390_000, "": 1_455_000, "P-TEAMS": 300_000 });
    //    Wages paid only when the payment partner confirms.
    assert.equal(pay.paymentConfirmed(jan.id, books, "2027-01-31").why, "wf_why_state", "nothing was sent yet");
    assert.ok(pay.sendPayment(jan.id, "johnny").ok);
    assert.equal(rail.sent.length, 1);
    assert.ok(pay.paymentConfirmed(jan.id, books, "2027-01-31").ok);
    assert.equal(books.balance("2400"), 0, "January's net wages are paid");
    // 5. February (28 days). Dan takes one day of annual leave (2 half days). Ben works 2,700 minutes on P-AZURE in the week of
    //    1 February: 300 minutes above the 2,400 threshold at 150%: 6,000,000 × 300 × 15,000 ÷ (2,080 × 60 × 10,000) = 21,634.6 → 21,635.
    clock.day = "2027-02-10";
    const dl = w.requestLeave({ person: dan, kind: "annual", from: "2027-02-12", to: "2027-02-12" }, dan);
    assert.ok(w.decideLeave(dl.id, true, ava).ok);
    const tsB2 = pay.submitTimesheet({ person: ben, week: "2027-02-01", lines: ["01", "02", "03", "04", "05"].map((d) => ({ day: `2027-02-${d}`, minutes: 540, project: "P-AZURE" })) }, ben);
    assert.ok(pay.decideTimesheet(tsB2.id, true, ava).ok);
    //    Shifts: Ava plans Fay's... first Ben's on-call shifts. 09:00 to 18:00, then 02:00 to 06:00 the next night: rest 8 hours, below 11,
    //    refused unless Ben agreed (then kept and flagged). Overlaps and shifts over 12 hours are refused; Ben cannot plan his own.
    assert.ok(pay.planShift({ person: ben, day: "2027-02-15", start: 540, end: 1080 }, ava).ok);
    assert.equal(pay.planShift({ person: ben, day: "2027-02-16", start: 120, end: 360 }, ava).why, "pay_why_rest");
    const short = pay.planShift({ person: ben, day: "2027-02-16", start: 120, end: 360, agreed: true }, ava);
    assert.ok(short.ok);
    assert.equal(pay.shifts.find((s) => s.id === short.id).shortRest, true);
    assert.equal(pay.planShift({ person: ben, day: "2027-02-15", start: 1000, end: 1100 }, ava).why, "pay_why_overlap");
    assert.equal(pay.planShift({ person: ben, day: "2027-02-20", start: 0, end: 780 }, ava).why, "pay_why_long_shift");
    assert.equal(pay.planShift({ person: ben, day: "2027-02-20", start: 540, end: 600 }, ben).why, "wf_why_scope");
    clock.day = "2027-02-26";
    //    Gross: Ava 1,000,000; Ben 500,000 + 20,000 + 21,635 = 541,635; Cara 300,000; Dan 325,000 (paid leave costs nothing extra)
    //    = 2,166,635. Ben's tax 54,163.5 → 54,164 and social 27,081.75 → 27,082 (half away from zero).
    //    Tax 100,000 + 54,164 + 30,000 + 32,500 = 216,664; employee social 50,000 + 27,082 + 15,000 + 16,250 = 108,332;
    //    net 2,166,635 − 216,664 − 108,332 = 1,841,639; employer 80,000 + 43,331 + 24,000 + 26,000 = 173,331.
    const feb = pay.calculate("2027-02", "johnny");
    const F = pay.run(feb.id);
    assert.equal(F.slips.find((s) => s.person === ben).lines.find((l) => l.kind === "overtime").amount, 21_635);
    assert.deepEqual(F.total, { gross: 2_166_635, net: 1_841_639, tax: 216_664, social: 108_332 + 173_331, employer: 173_331, benefits: 15_000, reimbursed: 0, accrued: 0 });
    assert.ok(pay.approveRun(feb.id, "owner").ok);
    const pf = pay.post(feb.id, books, "johnny");
    assert.ok(books.approvePending(pf.id, "acc").ok);
    // 6. March (31 days, today 20 March). A back-dated raise for Ben to 72,000.00 from 1 February needs a reason and a second person;
    //    the person paid never approves it.
    clock.day = "2027-03-20";
    assert.equal(pay.setPay({ person: ben, from: "2027-02-01", yearly: 7_200_000, currency: "EUR" }, "johnny").why, "wf_why_reason");
    const raise = pay.setPay({ person: ben, from: "2027-02-01", yearly: 7_200_000, currency: "EUR", reason: "Annual review agreed in January" }, "johnny");
    assert.equal(pay.approvePay(raise.id, true, "johnny").why, "wf_why_own");
    assert.equal(pay.approvePay(raise.id, true, ben).why, "wf_why_own");
    assert.ok(pay.approvePay(raise.id, true, "owner").ok);
    //    Cara takes 2 days unpaid (22 and 23 March, 4 half days): 6,000,000 × 60% × 4 ÷ (260 × 2) = 27,692.3 → −27,692.
    const ul = w.requestLeave({ person: cara, kind: "unpaid", from: "2027-03-22", to: "2027-03-23" }, cara);
    assert.equal(ul.value, 4);
    assert.ok(w.decideLeave(ul.id, true, ava).ok);
    //    Dan leaves on 15 March (approved by a second person). Fay joins Support on 10 March at 48,000.00.
    const end = w.change({ person: dan, kind: "end", day: "2027-03-15", reason: "Resigned; notice given in February", data: {} }, "johnny");
    assert.ok(w.decideChange(end.id, true, "owner").ok);
    const fay = hire("E-FAY", "Fay (sample)", "SUP-2", "2027-03-10");
    assert.ok(pay.setPay({ person: fay, from: "2027-03-10", yearly: 4_800_000, currency: "EUR", reason: "Starts 10 March" }, "johnny").ok);
    //    Dan's final pay waits for his leaving checklist (notice, equipment back, access closed).
    let mar = pay.calculate("2027-03", "johnny");
    assert.deepEqual(pay.run(mar.id).held, [dan]);
    assert.equal(pay.leavingStep(dan, "notice_recorded", dan).why, "wf_why_own");
    for (const s of ["notice_recorded", "equipment_back", "access_closed"])
        assert.ok(pay.leavingStep(dan, s, "johnny").ok);
    mar = pay.calculate("2027-03", "johnny");
    const M = pay.run(mar.id);
    assert.deepEqual(M.held, []);
    //    Ben: March 600,000 + transport 20,000 + arrears for February (600,000 − 500,000 paid) 100,000, and February's
    //    300 minutes of overtime at the new pay (7,200,000 × 300 × 15,000 ÷ (2,080 × 60 × 10,000) = 25,961.5 → 25,962, less 21,635 paid) 4,327:
    //    arrears 104,327, in all 724,327. January is unchanged.
    assert.deepEqual(M.slips.find((s) => s.person === ben).lines.map((l) => [l.kind, l.amount]), [["salary", 600_000], ["allowance", 20_000], ["arrears", 104_327]]);
    //    Cara: 300,000 − 27,692 = 272,308.
    assert.equal(M.slips.find((s) => s.person === cara).gross, 272_308);
    //    Dan: 15 of 31 days: 3,900,000 × 15 ÷ 372 = 157,258.06 → 157,258. Unused leave on 15 March: whole months on staff Jan and Feb,
    //    ⌊40 × 2 ÷ 12⌋ = 6 half days, less the 2 taken = 4; paid at 3,900,000 × 4 ÷ (260 × 2) = 30,000. Total 187,258.
    assert.deepEqual(M.slips.find((s) => s.person === dan).lines.map((l) => [l.kind, l.amount]), [["salary", 157_258], ["leave_payout", 30_000]]);
    //    Fay: 10 to 31 March is 22 days: 4,800,000 × 22 ÷ 372 = 283,870.97 → 283,871.
    assert.equal(M.slips.find((s) => s.person === fay).gross, 283_871);
    //    Gross 1,000,000 + 724,327 + 272,308 + 187,258 + 283,871 = 2,467,764.
    //    Tax 100,000 + 72,433 + 27,231 + 18,726 + 28,387 = 246,777; employee social 50,000 + 36,216 + 13,615 + 9,363 + 14,194 = 123,388;
    //    employer 80,000 + 57,946 + 21,785 + 14,981 + 22,710 = 197,422; net 2,467,764 − 246,777 − 123,388 = 2,097,599.
    assert.deepEqual(M.total, { gross: 2_467_764, net: 2_097_599, tax: 246_777, social: 123_388 + 197_422, employer: 197_422, benefits: 15_000, reimbursed: 0, accrued: 0 });
    assert.ok(pay.approveRun(mar.id, "owner").ok);
    const pm = pay.post(mar.id, books, "johnny");
    assert.ok(books.approvePending(pm.id, "acc").ok);
    assert.equal(pay.calculate("2027-03", "johnny").why, "wf_why_state", "a posted run is never changed");
    // 7. The control check: LynkAcc's payroll accounts agree with the runs. Net still owed: February 1,841,639 + March 2,097,599 =
    //    3,939,238 (January paid); tax 214,500 + 216,664 + 246,777 = 677,941.
    const rec = pay.reconcile(books);
    assert.ok(rec.every((r) => r.difference === 0), JSON.stringify(rec));
    assert.equal(rec.find((r) => r.account === "2400").books, 3_939_238);
    assert.equal(rec.find((r) => r.account === "2410").books, 677_941);
    //    Cost by cost centre in the books: CC-SUP 325,000 + 325,000 + 187,258 + 283,871 = 1,121,129.
    assert.equal(books.byDimension("6300", "cost_centre")["CC-SUP"], 1_121_129);
    //    Project cost for LynkProj (wages and employer social): P-AZURE 390,000 + 31,200 (January) + 541,635 + 43,331 (February, all of
    //    Ben's week) = 1,006,166; P-TEAMS 300,000 + 24,000 = 324,000. Approved minutes: 1,800 + 2,700 = 4,500 and 1,440.
    assert.deepEqual(pay.projectCosts(), [{ project: "P-AZURE", minutes: 4_500, cost: 1_006_166 }, { project: "P-TEAMS", minutes: 1_440, cost: 324_000 }]);
    assert.equal(books.byDimension("6300", "project")["P-AZURE"], 931_635);
});
