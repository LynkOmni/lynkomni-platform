/** Johnny's task CRM-10 (catalog/requirements.v1.json): "Sales commission", at Microsoft with invented sample people and figures.
 *  Quarter end for 40 reps (and one overlay engineer) with credit splits, accelerators, a clawback, a cancellation after the window,
 *  a dispute accepted and one rejected, the run prepared by sales operations and approved by finance, the accrual in LynkAcc, payment
 *  through April's payroll in the sandbox country engine (made-up rates: employee tax 10%, employee social 5%, employer social 8%),
 *  and the next two quarters with the clawback carried forward. Every expected figure is worked out by hand beside it (TST-001).
 *  Proves COM-001. Amounts in euro cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LivePay, SandboxPayrollEngine, SandboxWageRail } from "../src/paylive.js";
import { LiveBooks } from "../src/acclive.js";
import { LiveCommission, comPeopleFromWorkforce, comSplit, tierCommission, quarterOf } from "../src/comlive.js";
const W5 = ["mon", "tue", "wed", "thu", "fri"];
test("CRM-10: sales commission, statements match the hand calculation, the books and the payroll journal agree", () => {
    const clock = { day: "2026-12-20" };
    const w = new LiveWorkforce(() => clock.day);
    w.users = [{ id: "owner", role: "owner" }, { id: "johnny", role: "hr" }];
    const pay = new LivePay(w), rail = new SandboxWageRail();
    pay.rail = rail;
    pay.engine = new SandboxPayrollEngine();
    const books = new LiveBooks([{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "acc", role: "manager" }, { id: "u-fin", role: "manager" }]);
    books.gl.entity = { ...books.gl.entity, currency: "EUR" };
    // 1. Sales (cost centre CC-SAL): Mia, the sales director, with 40 account executives and Sam, a solutions engineer, below her.
    w.addUnit({ id: "MS", name: "Microsoft (sample)", kind: "company", parent: null }, "owner");
    w.addUnit({ id: "SAL", name: "Sales", kind: "department", parent: "MS", costCentre: "CC-SAL" }, "owner");
    w.setPolicy({ id: "POL-IE", country: "IE", week: W5, holidays: [], kinds: { annual: { perYear: 40, accrual: "upfront", carryCap: 10, waitingMonths: 0 }, unpaid: { perYear: null, accrual: "upfront", carryCap: 0, waitingMonths: 0 } } }, "owner");
    w.addPosition({ id: "DIR", title: "Sales director", unit: "SAL", reportsTo: null, budget: 10_000_000, currency: "EUR" }, "owner");
    const hire = (ref, name, pos) => { const r = w.hire({ ref, name, kind: "permanent", day: "2027-01-01", position: pos, country: "IE", reason: "" }, "johnny"); assert.ok(r.ok, `${ref} ${r.why}`); return r.id; };
    const mia = hire("E-MIA", "Mia (sample)", "DIR");
    const rep = (code, name) => { w.addPosition({ id: code, title: "Account executive", unit: "SAL", reportsTo: "DIR", budget: 5_000_000, currency: "EUR" }, "owner"); return hire(`E-${code}`, name, code); };
    const regular = Array.from({ length: 36 }, (_, i) => rep(`R${String(i + 1).padStart(2, "0")}`, `Rep ${String(i + 1).padStart(2, "0")} (sample)`));
    const ava = rep("AVA", "Ava (sample)"), ben = rep("BEN", "Ben (sample)"), cara = rep("CARA", "Cara (sample)"), dan = rep("DAN", "Dan (sample)");
    const sam = rep("SAM", "Sam (sample)");
    const reps = [...regular, ava, ben, cara, dan];
    assert.equal(reps.length, 40);
    //    Pay: every rep and Sam 48,000.00 a year (4,000.00 a month), Mia 96,000.00.
    for (const p of [...reps, sam])
        assert.ok(pay.setPay({ person: p, from: "2027-01-01", yearly: 4_800_000, currency: "EUR" }, "johnny").ok);
    assert.ok(pay.setPay({ person: mia, from: "2027-01-01", yearly: 9_600_000, currency: "EUR" }, "johnny").ok);
    const com = new LiveCommission(comPeopleFromWorkforce(w), () => clock.day);
    com.users = [{ id: "u-ops", role: "sales_ops" }, { id: "u-fin", role: "finance" }, { id: "owner", role: "owner" }, { id: mia, role: "manager" }, ...[...reps, sam].map((id) => ({ id, role: "rep" }))];
    // 2. Plans (the organisation's own): account executives 10% up to quota, 15% from 100% to 150%, 20% above (marginal);
    //    solutions engineers 2%. Only sales operations or the owner keep plans; tiers must rise from 0.
    assert.equal(com.setPlan({ id: "AE", name: "Account executive", tiers: [{ fromBp: 0, rateBp: 1000 }] }, ben).why, "cm_why_role");
    assert.equal(com.setPlan({ id: "AE", name: "Account executive", tiers: [{ fromBp: 5000, rateBp: 1000 }] }, "u-ops").why, "cm_why_tiers");
    assert.equal(com.setPlan({ id: "AE", name: "Account executive", tiers: [{ fromBp: 0, rateBp: 1000 }, { fromBp: 0, rateBp: 1500 }] }, "u-ops").why, "cm_why_tiers");
    assert.ok(com.setPlan({ id: "AE", name: "Account executive", tiers: [{ fromBp: 0, rateBp: 1000 }, { fromBp: 10000, rateBp: 1500 }, { fromBp: 15000, rateBp: 2000 }] }, "u-ops").ok);
    assert.ok(com.setPlan({ id: "SE", name: "Solutions engineer", tiers: [{ fromBp: 0, rateBp: 200 }] }, "u-ops").ok);
    for (const p of reps)
        assert.ok(com.assign(p, "AE", "2027-01-01", "u-ops").ok);
    assert.ok(com.assign(sam, "SE", "2027-01-01", "u-ops").ok);
    //    Quarterly quotas: 100,000.00 for each account executive, 300,000.00 for Sam, the same in Q1, Q2 and Q3.
    for (const q of ["2027-Q1", "2027-Q2", "2027-Q3"]) {
        for (const p of reps)
            assert.ok(com.setQuota(p, q, 10_000_000, "u-ops").ok);
        assert.ok(com.setQuota(sam, q, 30_000_000, "u-ops").ok);
    }
    assert.equal(com.setQuota(ben, "2027-Q5", 1, "u-ops").why, "cm_why_quarter");
    // 3. Q1 won deals from LynkCRM (frozen copies).
    clock.day = "2027-03-31";
    //    36 regular reps: one deal of 80,000.00 each, all theirs.
    regular.forEach((p, i) => assert.ok(com.credit({ deal: `D-R${String(i + 1).padStart(2, "0")}`, day: "2027-02-15", value: 8_000_000, splits: [{ person: p, bp: 10000 }] }, "u-ops").ok));
    //    A split deal of 120,000.00: Ava 60%, Ben 40%, Sam overlay 100% (on top, it takes nothing from them). Splits that do not
    //    add up to 100% and an overlay above 100% are refused; the same deal twice is refused.
    assert.equal(com.credit({ deal: "D-SPLIT", day: "2027-03-10", value: 12_000_000, splits: [{ person: ava, bp: 6000 }, { person: ben, bp: 3000 }] }, "u-ops").why, "cm_why_split");
    assert.equal(com.credit({ deal: "D-SPLIT", day: "2027-03-10", value: 12_000_000, splits: [{ person: ava, bp: 6000 }, { person: ben, bp: 4000 }], overlays: [{ person: sam, bp: 12000 }] }, "u-ops").why, "cm_why_overlay");
    const split = com.credit({ deal: "D-SPLIT", day: "2027-03-10", value: 12_000_000, splits: [{ person: ava, bp: 6000 }, { person: ben, bp: 4000 }], overlays: [{ person: sam, bp: 10000 }] }, "u-ops");
    assert.ok(split.ok);
    assert.equal(com.credit({ deal: "D-SPLIT", day: "2027-03-10", value: 1, splits: [{ person: ava, bp: 10000 }] }, "u-ops").why, "cm_why_twice");
    //    Ava 12,000,000 × 60% = 7,200,000; Ben the rest, 4,800,000; Sam 12,000,000.
    assert.deepEqual(com.credits.find((c) => c.id === split.id).parts.map((p) => [p.kind, p.amount]), [["split", 7_200_000], ["split", 4_800_000], ["overlay", 12_000_000]]);
    assert.deepEqual(comSplit(100, [3333, 3333, 3334]), [33, 33, 34], "the parts always add up to the whole");
    assert.ok(com.credit({ deal: "D-BEN", day: "2027-01-20", value: 9_000_000, splits: [{ person: ben, bp: 10000 }] }, "u-ops").ok);
    assert.ok(com.credit({ deal: "D-CARA1", day: "2027-02-01", value: 16_000_000, splits: [{ person: cara, bp: 10000 }] }, "u-ops").ok);
    assert.ok(com.credit({ deal: "D-CARA2", day: "2027-03-20", value: 2_000_000, splits: [{ person: cara, bp: 10000 }] }, "u-ops").ok);
    assert.ok(com.credit({ deal: "D-DAN", day: "2027-02-10", value: 10_000_000, splits: [{ person: dan, bp: 10000 }] }, "u-ops").ok);
    //    Rep 36 won 10,000.00 more on 1 March, but the customer cancelled on 15 March, before the quarter was paid: never credited.
    assert.ok(com.credit({ deal: "D-X", day: "2027-03-01", value: 1_000_000, splits: [{ person: regular[35], bp: 10000 }] }, "u-ops").ok);
    assert.equal(com.cancel("D-X", "2027-03-15", "", "u-ops").why, "cm_why_reason");
    assert.ok(com.cancel("D-X", "2027-03-15", "Customer withdrew before go-live", "u-ops").ok);
    // 4. The Q1 run (the independent calculation, by hand):
    //    Regular reps: 8,000,000 at 10% = 800,000 each (attainment 80%).
    //    Ava: 7,200,000 at 10% = 720,000.
    //    Ben: 9,000,000 + 4,800,000 = 13,800,000 (138%): 10,000,000 × 10% + 3,800,000 × 15% = 1,000,000 + 570,000 = 1,570,000.
    //    Cara: 16,000,000 + 2,000,000 = 18,000,000 (180%): 1,000,000 + 5,000,000 × 15% + 3,000,000 × 20% = 1,000,000 + 750,000 + 600,000 = 2,350,000.
    //    Dan: 10,000,000 (exactly 100%): 1,000,000; nothing in the accelerator.
    //    Sam: 12,000,000 of 30,000,000 (40%) at 2% = 240,000.
    assert.equal(com.calculate("2027-Q1", ben).why, "cm_why_role");
    const q1 = com.calculate("2027-Q1", "u-ops");
    assert.ok(q1.ok);
    assert.equal(q1.value, 41, "40 reps and Sam; Mia has no plan");
    const st = (p) => com.run(q1.id).statements.find((s) => s.person === p);
    assert.deepEqual([st(regular[0]).credited, st(regular[0]).attainmentBp, st(regular[0]).earned], [8_000_000, 8000, 800_000]);
    assert.equal(st(regular[35]).credited, 8_000_000, "the deal cancelled in the same quarter gives no credit");
    assert.equal(st(ava).earned, 720_000);
    assert.deepEqual(st(ben).tiers.map((t) => [t.base, t.amount]), [[10_000_000, 1_000_000], [3_800_000, 570_000], [0, 0]]);
    assert.deepEqual([st(ben).credited, st(ben).attainmentBp, st(ben).earned], [13_800_000, 13800, 1_570_000]);
    assert.deepEqual(st(cara).tiers.map((t) => [t.base, t.amount]), [[10_000_000, 1_000_000], [5_000_000, 750_000], [3_000_000, 600_000]]);
    assert.equal(st(cara).earned, 2_350_000);
    assert.deepEqual([st(dan).attainmentBp, st(dan).earned], [10000, 1_000_000]);
    assert.deepEqual([st(sam).credited, st(sam).attainmentBp, st(sam).earned], [12_000_000, 4000, 240_000]);
    assert.deepEqual(tierCommission(13_800_000, 10_000_000, [{ fromBp: 0, rateBp: 1000 }, { fromBp: 10000, rateBp: 1500 }]).map((t) => t.amount), [1_000_000, 570_000], "the tier part on its own");
    //    Statements: the person, the people above them, sales operations, finance and the owner; never another rep.
    assert.ok(com.statementFor(q1.id, ben, ben));
    assert.equal(com.statementFor(q1.id, ben, cara), null);
    assert.ok(com.statementFor(q1.id, ben, mia));
    assert.ok(com.statementFor(q1.id, ben, "u-fin"));
    assert.equal(com.statementsFor(q1.id, ben).length, 1);
    assert.equal(com.statementsFor(q1.id, mia).length, 41);
    // 5. Disputes. Rep 01: "Half of Rep 02's Contoso renewal was mine" (half of 15,000.00 at 10% = 750.00). Rep 03: "My quota should be
    //    lower". Only on your own statement; nobody settles their own; Mia (above them) accepts the first with +75,000, sales operations
    //    rejects the second. The run cannot be approved while a dispute is open.
    assert.equal(com.raise(q1.id, "x", mia).why, "cm_why_own", "Mia has no statement");
    const d1 = com.raise(q1.id, "Half of Rep 02's Contoso renewal was mine", regular[0]);
    assert.ok(d1.ok);
    const d2 = com.raise(q1.id, "My quota should be lower", regular[2]);
    assert.ok(d2.ok);
    assert.equal(com.approve(q1.id, "u-fin").why, "cm_why_disputes");
    assert.equal(com.settle(d1.id, "accepted", 75_000, "Agreed: shared renewal", regular[0]).why, "cm_why_settle_own");
    assert.equal(com.settle(d1.id, "accepted", 75_000, "Agreed", regular[1]).why, "cm_why_role", "another rep never settles");
    assert.equal(com.settle(d1.id, "accepted", 0, "Agreed", mia).why, "cm_why_amount");
    assert.ok(com.settle(d1.id, "accepted", 75_000, "Agreed: the renewal was shared 50/50", mia).ok);
    assert.ok(com.settle(d2.id, "rejected", 0, "Quotas were agreed in January", "u-ops").ok);
    assert.equal(st(regular[0]).payable, 875_000, "800,000 + 75,000");
    assert.equal(st(regular[2]).payable, 800_000, "rejected: no change");
    //    Total: 36 × 800,000 + 75,000 + 720,000 + 1,570,000 + 2,350,000 + 1,000,000 + 240,000 = 34,755,000.
    assert.equal(com.run(q1.id).total, 34_755_000);
    //    Approved by finance, never by sales operations who prepared it, a manager or a rep.
    assert.equal(com.approve(q1.id, "u-ops").why, "cm_why_role");
    assert.equal(com.approve(q1.id, mia).why, "cm_why_role");
    assert.ok(com.approve(q1.id, "u-fin").ok);
    assert.equal(com.credit({ deal: "D-LATE", day: "2027-03-30", value: 1_000, splits: [{ person: ben, bp: 10000 }] }, "u-ops").why, "cm_why_finished", "a finished quarter takes no new credit");
    assert.equal(com.correct(split.id, [{ person: ava, bp: 5000 }, { person: ben, bp: 5000 }], [], "Wrong split", "u-ops").why, "cm_why_finished", "never edited in a finished statement");
    // 6. LynkAcc: one journal (key com:<run>), approved there by someone else: sales commission 34,755,000 on CC-SAL, payable 34,755,000.
    clock.day = "2027-04-02";
    const pj = com.post(q1.id, books, "u-fin");
    assert.ok(pj.ok, pj.why);
    assert.equal(books.approvePending(pj.id, "u-fin").why, "acl_why_own");
    assert.ok(books.approvePending(pj.id, "acc").ok);
    assert.ok(books.gl.posted(`com:${q1.id}`));
    assert.equal(books.balance("6360"), 34_755_000);
    assert.equal(books.balance("2450"), 34_755_000);
    assert.deepEqual(books.byDimension("6360", "cost_centre"), { "CC-SAL": 34_755_000 });
    assert.equal(com.payableOpen(), books.balance("2450"), "open statements agree to the payable account");
    // 7. April payroll pays it. LynkHR's own people take it in; it never joins March or the same run twice.
    assert.equal(com.toPayroll(q1.id, pay, "2027-03", "johnny").why, "cm_why_period");
    assert.equal(com.toPayroll(q1.id, pay, "2027-04", mia).why, "wf_why_role");
    const tp = com.toPayroll(q1.id, pay, "2027-04", "johnny");
    assert.ok(tp.ok);
    assert.equal(tp.value, 41);
    assert.equal(com.toPayroll(q1.id, pay, "2027-04", "johnny").why, "cm_why_twice");
    clock.day = "2027-04-28";
    const apr = pay.calculate("2027-04", "johnny");
    assert.ok(apr.ok, apr.why);
    assert.equal(apr.value, 42);
    //    Salaries 41 × 400,000 + 800,000 = 17,200,000; commission 34,755,000; gross 51,955,000. Sandbox engine 10%, 5%, 8% on each
    //    slip: tax 5,195,500; employee social 2,597,750; employer social 4,156,400; net 51,955,000 − 5,195,500 − 2,597,750 = 44,161,750.
    const A = pay.run(apr.id);
    assert.deepEqual(A.total, { gross: 51_955_000, net: 44_161_750, tax: 5_195_500, social: 2_597_750 + 4_156_400, employer: 4_156_400, benefits: 0, reimbursed: 0, accrued: 34_755_000 });
    //    Ben's payslip: 400,000 salary + 1,570,000 commission = 1,970,000; net 1,970,000 − 197,000 − 98,500 = 1,674,500.
    const bs = pay.payslip(apr.id, ben, ben);
    assert.deepEqual(bs.lines.map((l) => [l.kind, l.amount]), [["salary", 400_000], ["commission", 1_570_000]]);
    assert.equal(bs.net, 1_674_500);
    //    The payroll journal agrees: wages only for salaries (17,200,000), the commission clears 2450 (34,755,000), employer 4,156,400;
    //    debits 56,111,400 = credits 44,161,750 + 5,195,500 + 6,754,150.
    const jl = pay.journalLines(A).lines;
    assert.equal(jl.reduce((a, l) => a + l[1], 0), 56_111_400);
    assert.equal(jl.reduce((a, l) => a + l[2], 0), 56_111_400);
    assert.ok(pay.approveRun(apr.id, "owner").ok);
    const ppj = pay.post(apr.id, books, "johnny");
    assert.ok(ppj.ok, ppj.why);
    assert.ok(books.approvePending(ppj.id, "acc").ok);
    assert.equal(books.balance("6300"), 17_200_000, "commission is never counted as wages a second time");
    assert.equal(books.balance("6360"), 34_755_000);
    assert.equal(books.balance("2450"), 0, "the payroll run cleared the accrual");
    //    Paid only when the payment partner confirms the wages.
    assert.equal(com.settlePaid(q1.id, pay).why, "cm_why_not_paid");
    assert.ok(pay.sendPayment(apr.id, "johnny").ok);
    assert.ok(pay.paymentConfirmed(apr.id, books, "2027-04-30").ok);
    assert.ok(com.settlePaid(q1.id, pay).ok);
    assert.equal(com.run(q1.id).state, "paid");
    assert.equal(com.payableOpen(), 0);
    // 8. Q2. Dan's 100,000.00 deal (closed 10 February) is cancelled on 20 April: 69 days, inside the 90-day window, so his Q1
    //    commission on it comes back: 10,000,000 × 1,000,000 ÷ 10,000,000 = 1,000,000. Cara's 20,000.00 deal (closed 20 March) is
    //    cancelled on 28 June: 100 days, outside the window, nothing comes back.
    clock.day = "2027-06-30";
    assert.equal(com.cancel("D-DAN", "2027-04-20", "Refunded in full", "u-ops").value, 1, "inside the window");
    assert.equal(com.cancel("D-CARA2", "2027-06-28", "Cancelled", "u-ops").value, 0, "outside the window");
    assert.equal(quarterOf("2027-04-20"), "2027-Q2");
    //    Q2 deals: Ben 50,000.00 → 500,000; Dan 30,000.00 → 300,000. Dan: 300,000 − 1,000,000 = −700,000: pays 0, carries −700,000
    //    (never taken from his salary). Q2 total payable 500,000.
    assert.ok(com.credit({ deal: "D-BEN2", day: "2027-05-05", value: 5_000_000, splits: [{ person: ben, bp: 10000 }] }, "u-ops").ok);
    assert.ok(com.credit({ deal: "D-DAN2", day: "2027-05-12", value: 3_000_000, splits: [{ person: dan, bp: 10000 }] }, "u-ops").ok);
    const q2 = com.calculate("2027-Q2", "u-ops");
    assert.ok(q2.ok);
    const s2 = (p) => com.run(q2.id).statements.find((s) => s.person === p);
    assert.deepEqual(s2(dan).clawbacks.map((c) => [c.deal, c.amount]), [["D-DAN", 1_000_000]]);
    assert.deepEqual([s2(dan).earned, s2(dan).total, s2(dan).payable, s2(dan).carriedOut], [300_000, -700_000, 0, -700_000]);
    assert.deepEqual(s2(cara).clawbacks, [], "nothing back after the window");
    assert.equal(com.run(q2.id).total, 500_000);
    assert.ok(com.approve(q2.id, "u-fin").ok);
    const pj2 = com.post(q2.id, books, "u-fin");
    assert.ok(books.approvePending(pj2.id, "acc").ok);
    assert.equal(books.balance("2450"), 500_000, "the negative carried total is never booked");
    // 9. Q3. Dan wins 90,000.00 → 900,000; with −700,000 carried in he is paid 200,000.
    clock.day = "2027-09-30";
    assert.ok(com.credit({ deal: "D-DAN3", day: "2027-08-03", value: 9_000_000, splits: [{ person: dan, bp: 10000 }] }, "u-ops").ok);
    const q3 = com.calculate("2027-Q3", "u-ops");
    assert.ok(q3.ok);
    const d3 = com.run(q3.id).statements.find((s) => s.person === dan);
    assert.deepEqual([d3.earned, d3.carriedIn, d3.payable, d3.carriedOut], [900_000, -700_000, 200_000, 0]);
    assert.equal(com.run(q3.id).total, 200_000);
    assert.ok(com.approve(q3.id, "owner").ok);
    const pj3 = com.post(q3.id, books, "owner");
    assert.ok(books.approvePending(pj3.id, "acc").ok);
    //    LynkAcc holds 500,000 + 200,000 = 700,000 payable, exactly what is posted and not yet paid.
    assert.equal(books.balance("2450"), 700_000);
    assert.equal(com.payableOpen(), 700_000);
    assert.equal(books.balance("6360"), 34_755_000 + 500_000 + 200_000);
    assert.deepEqual(com.forPerson(dan).map((x) => [x.quarter, x.payable, x.carriedOut]), [["2027-Q1", 1_000_000, 0], ["2027-Q2", 0, -700_000], ["2027-Q3", 200_000, 0]]);
});
