/** Johnny's task PRJ-01 (catalog/requirements.v1.json): "Project portfolio", at Microsoft with invented sample people and figures.
 *  Forty projects in one portfolio: a work breakdown, tasks with links on a working-day calendar with a holiday, people shared
 *  across projects (an overload shown, never blocked), budgets approved by someone other than their preparer, a commitment,
 *  actual costs from approved time, expenses and supplier bills, earned value with four ways to forecast, health with its
 *  reasons, and billing by time and materials, fixed price, milestone and percentage of completion, every item billed once.
 *  LynkProj on its own (its own list of people, no LynkInv), then with LynkInv as a door. Every expected figure is worked out by
 *  hand beside it (TST-001), and the 35 other projects against an independent working written apart from the engine. Proves
 *  PRJ-001, PRJ-002 and PRJ-003. Amounts in US cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LivePortfolio, PfList, PfCalendar, eacFor, pfInvoicerFor } from "../src/portlive.js";
import { LiveInvoices } from "../src/invlive.js";
const STATUS = "2027-01-29"; // a Friday
/** Independent working: half away from zero on whole numbers, done with BigInt, not the engine's helpers. */
const half = (n, d) => { const neg = (n < 0n) !== (d < 0n), a = n < 0n ? -n : n, b = d < 0n ? -d : d; const q = (2n * a + b) / (2n * b); return Number(neg ? -q : q); };
/** Independent calendar: Monday to Friday less one holiday, by stepping through the dates. */
const HOLIDAY = "2027-01-18";
const iso = (t) => t.toISOString().slice(0, 10);
function workDaysFrom(start, n) { const out = []; const t = new Date(start + "T00:00:00Z"); while (out.length < n) {
    const d = iso(t), w = t.getUTCDay();
    if (w > 0 && w < 6 && d !== HOLIDAY)
        out.push(d);
    t.setUTCDate(t.getUTCDate() + 1);
} return out; }
function setUp() {
    const people = new PfList();
    people.list = [["u-own", "Satya (sample)"], ["u-pfm", "Johnny (sample)"], ["u-pm", "Priya (sample)"], ["u-pm2", "Lee (sample)"], ["u-fin", "Femi (sample)"], ["u-res", "Rosa (sample)"], ["u-ana", "Ana (sample)"], ["u-ben", "Ben (sample)"]].map(([id, name]) => ({ id: id, name: name }));
    const pf = new LivePortfolio({ today: STATUS, people, base: "2027-01-04" });
    pf.cal.holidays.add(HOLIDAY);
    assert.equal(pf.setRole("u-own", "owner", "u-own").ok, true);
    for (const [p, r] of [["u-pfm", "portfolio_manager"], ["u-pm", "project_manager"], ["u-pm2", "project_manager"], ["u-fin", "finance"], ["u-res", "resource_manager"], ["u-ana", "team_member"], ["u-ben", "team_member"]])
        assert.equal(pf.setRole(p, r, "u-own").ok, true);
    assert.equal(pf.setRole("u-ben", "owner", "u-pm").why, "owner_only");
    const r = pf.addPortfolio("Client work (sample)", "u-pfm", "u-pfm");
    assert.equal(r.ok, true);
    return { pf, people, pfId: r.id };
}
test("PRJ-01: the working-day calendar counts Monday to Friday less the holiday", () => {
    const c = new PfCalendar("2027-01-04");
    c.holidays.add(HOLIDAY);
    assert.equal(c.isWork("2027-01-09"), false); // Saturday
    assert.equal(c.isWork(HOLIDAY), false);
    assert.equal(c.index("2027-01-11"), 5); // Jan 4 to 8 are 0 to 4
    assert.equal(c.index("2027-01-19"), 10); // Jan 18 is the holiday
    assert.equal(c.day(14), "2027-01-25");
    assert.equal(c.next("2027-01-16"), "2027-01-19"); // Saturday, Sunday, the holiday
    assert.equal(c.between("2027-01-04", "2027-01-29"), 19); // 20 weekdays less the holiday
});
test("PRJ-01: forty projects, the schedule, shared people, earned value, health and billing, on its own", () => {
    const { pf, pfId } = setUp();
    const pg = pf.addProgramme(pfId, "Delivery (sample)", "u-pfm").id;
    assert.equal(pf.addProgramme(pfId, "x", "u-pm").why, "role");
    // Shared resources, kept by the resource manager only.
    assert.equal(pf.addResource({ name: "Ana", kind: "person", capacity: 480, costRate: 6000, billRate: 12000, person: "u-ana" }, "u-pm").why, "role");
    const ana = pf.addResource({ name: "Ana (sample)", kind: "person", capacity: 480, costRate: 6000, billRate: 12000, person: "u-ana" }, "u-res").id;
    const ben = pf.addResource({ name: "Ben (sample)", kind: "person", capacity: 480, costRate: 4500, billRate: 9000, person: "u-ben" }, "u-res").id;
    assert.equal(pf.addResource({ name: "x", kind: "person", capacity: 480, costRate: 1, billRate: 1, person: "u-nobody" }, "u-res").why, "person");
    // ---- P01: time and materials -------------------------------------------------------------------------------------------
    const p1 = pf.addProject({ code: "P01", name: "Data platform (sample)", portfolio: pfId, programme: pg, pm: "u-pm", start: "2027-01-04", billing: "time_materials", customer: "C-1" }, "u-pm").id;
    assert.match(p1, /^LOPRJ-\d{4}-\d{4}-\d{4}$/);
    assert.equal(pf.addProject({ code: "P01", name: "again", portfolio: pfId, pm: "u-pm", start: "2027-01-04" }, "u-pm").why, "code");
    for (const [c, n, m] of [["1", "Design and build", "percent"], ["1.1", "Design", "percent"], ["1.2", "Build", "percent"], ["2", "Test", "fifty_fifty"]])
        assert.equal(pf.addWbs(p1, c, n, m, "u-pm").ok, true);
    assert.equal(pf.addWbs(p1, "3.1", "no parent", "percent", "u-pm").why, "wbs_parent");
    assert.equal(pf.addWbs(p1, "1.1", "twice", "percent", "u-pm").why, "wbs_twice");
    assert.equal(pf.addWbs(p1, "4", "not mine", "percent", "u-pm2").why, "role");
    assert.deepEqual(pf.leaves(p1).map((e) => e.code), ["1.1", "1.2", "2"]);
    assert.equal(pf.addTask({ project: p1, wbs: "1", name: "on a parent", days: 1 }, "u-pm").why, "wbs_leaf");
    const t1 = pf.addTask({ project: p1, wbs: "1.1", name: "Design", days: 5 }, "u-pm").id;
    const t2 = pf.addTask({ project: p1, wbs: "1.2", name: "Build", days: 10 }, "u-pm").id;
    const t3 = pf.addTask({ project: p1, wbs: "2", name: "Test", days: 5 }, "u-pm").id;
    const m1 = pf.addTask({ project: p1, wbs: "2", name: "Go live", days: 0 }, "u-pm").id;
    assert.equal(pf.link(t2, t1, "finish_start", 0, "u-pm").ok, true);
    assert.equal(pf.link(t3, t2, "finish_start", 2, "u-pm").ok, true);
    assert.equal(pf.link(m1, t3, "finish_start", 0, "u-pm").ok, true);
    assert.equal(pf.link(t1, m1, "finish_start", 0, "u-pm").why, "circle"); // Go live waits on Design through the chain
    assert.equal(pf.link(t2, t1, "start_start", 0, "u-pm").why, "link_twice");
    // Working days (index): Jan 4-8 = 0-4, Jan 11-15 = 5-9, Jan 18 holiday, Jan 19-22 = 10-13, Jan 25-29 = 14-18, Feb 1-5 = 19-23.
    // Design 0-4 (Jan 4 to 8); Build 5-14 (Jan 11 to 25); Test starts 15 + 2 lag = 17 (Jan 28) and runs 17-21 (to Feb 3); Go live 22 (Feb 4).
    assert.deepEqual([pf.startDay(t1), pf.finishDay(t1)], ["2027-01-04", "2027-01-08"]);
    assert.deepEqual([pf.startDay(t2), pf.finishDay(t2)], ["2027-01-11", "2027-01-25"]);
    assert.deepEqual([pf.startDay(t3), pf.finishDay(t3)], ["2027-01-28", "2027-02-03"]);
    assert.deepEqual([pf.startDay(m1), pf.finishDay(m1)], ["2027-02-04", "2027-02-04"]);
    assert.deepEqual(pf.critical(p1).map((t) => t.name), ["Design", "Build", "Test", "Go live"]); // one chain: no float anywhere
    assert.equal(pf.projectFinish(p1), "2027-02-04");
    assert.equal(pf.assign(t1, ana, 480, "u-pm").ok, true);
    assert.equal(pf.assign(t2, ben, 480, "u-pm").ok, true);
    assert.equal(pf.assign(t3, ana, 300, "u-pm").ok, true);
    // Budget: prepared by the project manager, approved by someone else.
    const b1 = [{ wbs: "1.1", kind: "labour", amount: 400_000 }, { wbs: "1.2", kind: "labour", amount: 1_000_000 }, { wbs: "1.2", kind: "material", amount: 200_000 }, { wbs: "2", kind: "labour", amount: 300_000 }];
    assert.equal(pf.prepareBudget(p1, [{ wbs: "1", kind: "labour", amount: 1 }], "u-pm").why, "wbs_leaf");
    assert.equal(pf.prepareBudget(p1, b1.map((l) => ({ ...l })), "u-pm").value, 1);
    assert.equal(pf.prepareBudget(p1, b1.map((l) => ({ ...l })), "u-pm").why, "budget_waiting");
    assert.equal(pf.approveBudget(p1, "u-pm").why, "role");
    assert.equal(pf.approveBudget(p1, "u-pfm").value, 1);
    assert.equal(pf.bacOf(p1), 1_900_000); // 400,000 + 1,000,000 + 200,000 + 300,000
    // Time: logged by the person, approved by the project manager; never by the person who did it.
    const anaT1 = workDaysFrom("2027-01-04", 5).map((d) => pf.logTime({ task: t1, resource: ana, day: d, minutes: 480, billable: true }, "u-ana").id);
    const benT2 = workDaysFrom("2027-01-11", 10).map((d) => pf.logTime({ task: t2, resource: ben, day: d, minutes: 480, billable: true }, "u-ben").id);
    assert.equal(pf.logTime({ task: t2, resource: ben, day: "2027-01-12", minutes: 60, billable: true }, "u-ana").why, "own_time");
    const anaT3 = pf.logTime({ task: t3, resource: ana, day: "2027-01-28", minutes: 300, billable: true }, "u-ana").id;
    const benLate = pf.logTime({ task: t2, resource: ben, day: "2027-01-29", minutes: 480, billable: true }, "u-ben").id; // waits
    assert.equal(pf.approveActual(anaT1[0], "u-ana").why, "own_work");
    assert.equal(pf.approveActual(anaT1[0], "u-pm2").why, "role"); // another project's manager
    for (const id of [...anaT1, ...benT2, anaT3])
        assert.equal(pf.approveActual(id, "u-pm").ok, true);
    assert.equal(pf.approveActual(anaT3, "u-pm").why, "done_already");
    // Supplier bill against a commitment, and an expense billed on with a 10% mark-up.
    const c1 = pf.commit({ project: p1, wbs: "1.2", kind: "purchase_order", supplier: "Contoso Parts (sample)", amount: 800_000 }, "u-fin").id;
    assert.equal(pf.commit({ project: p1, wbs: "1.2", kind: "purchase_order", supplier: "x", amount: 1 }, "u-pm").why, "role");
    const sb = pf.addCost({ project: p1, wbs: "1.2", source: "supplier_bill", day: "2027-01-20", amount: 650_000, text: "Servers (sample)", commitment: c1 }, "u-fin").id;
    const ex = pf.addCost({ project: p1, wbs: "2", source: "expense", day: "2027-01-28", amount: 30_000, text: "Test devices (sample)", billable: true, markupBp: 1000 }, "u-pm").id;
    assert.equal(pf.approveActual(sb, "u-fin").why, "own_work");
    assert.equal(pf.approveActual(sb, "u-own").ok, true);
    assert.equal(pf.approveActual(ex, "u-pm2").why, "role"); // costs: finance or the owner
    assert.equal(pf.approveActual(ex, "u-fin").ok, true);
    assert.equal(pf.open(pf.commitments.find((c) => c.id === c1)), 150_000); // 800,000 - 650,000
    // Progress: Design 100%, Build 80%, Test started (50/50).
    assert.equal(pf.setProgress(p1, "1.1", { percentBp: 10000 }, "u-pm").ok, true);
    assert.equal(pf.setProgress(p1, "1.2", { percentBp: 8000 }, "u-pm").ok, true);
    assert.equal(pf.setProgress(p1, "2", { percentBp: 5000 }, "u-pm").why, "percent"); // Test is measured 50/50
    assert.equal(pf.setProgress(p1, "2", { started: true }, "u-pm").ok, true);
    // Earned value at Friday 29 January (working days before Saturday: index below 19):
    //  PV 1.1 = 400,000 x 5/5 = 400,000; PV 1.2 = 1,200,000 x 10/10 = 1,200,000; PV 2 = 300,000 x (Test 2 of 5 days, Go live not yet) 2/5 = 120,000.
    //  PV = 1,720,000. EV = 400,000 x 100% + 1,200,000 x 80% + 300,000 x 50% = 400,000 + 960,000 + 150,000 = 1,510,000.
    //  AC = Ana 5 x 480 min x 60.00/h = 240,000 + Ben 10 x 480 x 45.00/h = 360,000 + Ana 300 min = 30,000 + servers 650,000 + devices 30,000
    //     = 1,310,000 (Ben's 29 January hours wait for approval and are not counted).
    const f1 = pf.ev(p1, STATUS);
    assert.deepEqual([f1.bac, f1.pv, f1.ev, f1.ac], [1_900_000, 1_720_000, 1_510_000, 1_310_000]);
    assert.equal(f1.cv, 200_000); // 1,510,000 - 1,310,000
    assert.equal(f1.sv, -210_000); // 1,510,000 - 1,720,000
    assert.equal(f1.cpi, 11527); // 1,510,000 / 1,310,000 = 1.152671... -> 11,527 bp
    assert.equal(f1.spi, 8779); // 1,510,000 / 1,720,000 = 0.877906... -> 8,779 bp
    assert.equal(f1.eac, 1_648_344); // 1,310,000 + 390,000 x 1,310,000 / 1,510,000 = 1,310,000 + 338,344.37
    assert.equal(f1.etc, 338_344);
    assert.equal(f1.vac, 251_656); // 1,900,000 - 1,648,344
    assert.equal(f1.tcpi, 6610); // 390,000 / 590,000 = 0.661016 -> 6,610 bp
    assert.equal(f1.committed, 150_000);
    assert.equal(eacFor("cpi_spi", 1_900_000, 1_510_000, 1_310_000, 1_720_000, null), 1_695_399); // 1,310,000 + 390,000 x 1,310,000 x 1,720,000 / 1,510,000^2 = + 385,398.8...
    assert.equal(eacFor("plan", 1_900_000, 1_510_000, 1_310_000, 1_720_000, null), 1_700_000); // 1,310,000 + 390,000
    // ---- P02: fixed price, sharing Ben ---------------------------------------------------------------------------------------
    const p2 = pf.addProject({ code: "P02", name: "Portal (sample)", portfolio: pfId, pm: "u-pm2", start: "2027-01-04", billing: "fixed", contract: 3_000_000, customer: "C-2" }, "u-pm2").id;
    assert.equal(pf.addWbs(p2, "1", "Build", "percent", "u-pm2").ok, true);
    const b2 = pf.addTask({ project: p2, wbs: "1", name: "Build portal", days: 10 }, "u-pm2").id; // index 0-9, Jan 4 to 15
    assert.equal(pf.assign(b2, ben, 240, "u-pm2").ok, true); // never blocked
    // Ben: Build (P01) 480 min on index 5-14 and Build portal (P02) 240 min on 0-9: 720 > 480 on index 5-9, Jan 11 to 15.
    const over = pf.overloads().filter((o) => o.resource === ben);
    assert.deepEqual(over.map((o) => o.day), ["2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15"]);
    assert.deepEqual([over[0].minutes, over[0].capacity, over[0].projects.sort()], [720, 480, [p1, p2].sort()]);
    assert.equal(pf.overloads().filter((o) => o.resource === ana).length, 0);
    pf.prepareBudget(p2, [{ wbs: "1", kind: "labour", amount: 2_400_000 }], "u-pm2");
    assert.equal(pf.approveBudget(p2, "u-fin").ok, true);
    pf.setProgress(p2, "1", { percentBp: 3000 }, "u-pm2");
    const m2 = pf.addCost({ project: p2, wbs: "1", source: "material", day: "2027-01-12", amount: 900_000, text: "Licences (sample)" }, "u-fin").id;
    pf.approveActual(m2, "u-own");
    // PV = 2,400,000 x 10/10; EV = 2,400,000 x 30% = 720,000; AC = 900,000. CPI 720,000/900,000 = 8,000; SPI 720,000/2,400,000 = 3,000.
    // EAC = 900,000 + 1,680,000 x 900,000 / 720,000 = 900,000 + 2,100,000 = 3,000,000; margin 3,000,000 - 3,000,000 = 0.
    const f2 = pf.ev(p2, STATUS);
    assert.deepEqual([f2.pv, f2.ev, f2.ac, f2.cpi, f2.spi, f2.eac, f2.margin, f2.marginBp], [2_400_000, 720_000, 900_000, 8000, 3000, 3_000_000, 0, 0]);
    assert.deepEqual(pf.health(p2, STATUS), { rag: "red", reasons: [{ key: "cpi", value: 8000 }, { key: "spi", value: 3000 }, { key: "overloads", value: 5 }] });
    assert.deepEqual(pf.health(p1, STATUS), { rag: "red", reasons: [{ key: "spi", value: 8779 }, { key: "overloads", value: 5 }] }); // CPI above 1 is fine
    assert.equal(pf.ev(p1, STATUS).margin, null); // time and materials has no contract value
    // ---- P03: milestones, one late -------------------------------------------------------------------------------------------
    const p3 = pf.addProject({ code: "P03", name: "Migration (sample)", portfolio: pfId, pm: "u-pm", start: "2027-01-04", billing: "milestone", contract: 1_200_000, customer: "C-3" }, "u-pm").id;
    pf.addWbs(p3, "1", "Migration", "milestone_weights", "u-pm");
    const d3 = pf.addTask({ project: p3, wbs: "1", name: "Design and delivery", days: 15 }, "u-pm").id; // index 0-14, to Jan 25
    const s3 = pf.addTask({ project: p3, wbs: "1", name: "Delivery sign-off", days: 0 }, "u-pm").id;
    pf.link(s3, d3, "finish_start", 0, "u-pm"); // index 15: Jan 26
    assert.equal(pf.finishDay(s3), "2027-01-26");
    assert.equal(pf.setProgress(p3, "1", { weights: [{ name: "Design", weightBp: 2500, done: false }, { name: "Delivery", weightBp: 7000, done: false }] }, "u-pm").why, "weights"); // not 100%
    pf.setProgress(p3, "1", { weights: [{ name: "Design", weightBp: 2500, done: false }, { name: "Delivery", weightBp: 7500, done: false }] }, "u-pm");
    pf.setProgress(p3, "1", { milestone: "Design" }, "u-pm");
    pf.prepareBudget(p3, [{ wbs: "1", kind: "labour", amount: 1_000_000 }], "u-pm");
    pf.approveBudget(p3, "u-pfm");
    assert.equal(pf.setMilestones(p3, [{ name: "Design", amount: 300_000 }, { name: "Delivery", amount: 800_000 }], "u-pm").why, "not_contract"); // 1,100,000
    pf.setMilestones(p3, [{ name: "Design", amount: 300_000 }, { name: "Delivery", amount: 900_000 }], "u-pm");
    // PV = 1,000,000 x 15/15 (the sign-off has no days) = 1,000,000; EV = 1,000,000 x 25% = 250,000; nothing spent: CPI none.
    const f3 = pf.ev(p3, STATUS);
    assert.deepEqual([f3.pv, f3.ev, f3.ac, f3.cpi, f3.spi, f3.eac], [1_000_000, 250_000, 0, null, 2500, 750_000]); // EAC = 0 + 750,000 left
    assert.deepEqual(pf.health(p3, STATUS), { rag: "red", reasons: [{ key: "spi", value: 2500 }, { key: "late_milestones", value: 1 }] });
    const ms = pf.milestones.filter((m) => m.project === p3);
    assert.equal(pf.prepareBill(p3, STATUS, "u-pm").why, "nothing_due"); // nothing accepted yet
    assert.equal(pf.accept(ms[0].id, "2027-01-20", "", "u-pm").why, "reference");
    assert.equal(pf.accept(ms[0].id, "2027-01-20", "Customer email of 20 January (sample)", "u-pm").ok, true);
    const bl3 = pf.prepareBill(p3, STATUS, "u-pm").id;
    assert.equal(pf.bills.find((b) => b.id === bl3).total, 300_000);
    assert.equal(pf.approveBill(bl3, "u-pm").why, "role");
    assert.equal(pf.approveBill(bl3, "u-fin").ok, true);
    assert.equal(pf.prepareBill(p3, STATUS, "u-pm").why, "nothing_due"); // Design billed once; Delivery not accepted
    // ---- P01 billing: time and materials -------------------------------------------------------------------------------------
    // Ana 5 x 480 min x 120.00/h = 5 x 96,000 = 480,000; Ben 10 x 480 x 90.00/h = 10 x 72,000 = 720,000; Ana 300 min = 60,000;
    // devices 30,000 + 10% = 33,000. Total 1,293,000. The servers are not billable; Ben's waiting hours are not approved.
    const bl1 = pf.prepareBill(p1, STATUS, "u-pm").id;
    const bill1 = pf.bills.find((b) => b.id === bl1);
    assert.equal(bill1.lines.length, 17); // 5 + 10 + 1 + 1
    assert.equal(bill1.total, 1_293_000);
    assert.equal(pf.prepareBill(p1, STATUS, "u-pm").why, "bill_waiting");
    assert.equal(pf.approveBill(bl1, "u-pm").why, "role");
    assert.equal(pf.approveBill(bl1, "u-own").ok, true);
    assert.equal(pf.recordOutside(bl1, "INV-OUT-77 (sample)", "u-fin").ok, true); // made outside LynkOmni: its reference
    assert.equal(pf.prepareBill(p1, STATUS, "u-pm").why, "nothing_due"); // every hour billed once
    assert.equal(pf.approveActual(benLate, "u-pm").ok, true);
    const bl1b = pf.prepareBill(p1, STATUS, "u-pm").id;
    assert.equal(pf.bills.find((b) => b.id === bl1b).total, 72_000); // only Ben's 29 January, 480 min x 90.00/h
    assert.equal(pf.cancelBill(bl1b, "u-pm", "").why, "reason");
    assert.equal(pf.cancelBill(bl1b, "u-pm", "Wrong customer contact (sample)").ok, true);
    const bl1c = pf.prepareBill(p1, STATUS, "u-pm").id; // the hours are free again, still billed once
    assert.equal(pf.bills.find((b) => b.id === bl1c).total, 72_000);
    assert.equal(pf.approveBill(bl1c, "u-fin").ok, true);
    assert.equal(pf.billedSoFar(p1), 1_365_000); // 1,293,000 + 72,000 (the cancelled bill does not count)
    // ---- P02 billing: fixed price ----------------------------------------------------------------------------------------------
    assert.equal(pf.setSchedule(p2, [{ day: "2027-01-15", amount: 1_000_000 }, { day: "2027-02-15", amount: 1_000_000 }], "u-pm2").why, "not_contract");
    assert.equal(pf.setSchedule(p2, [{ day: "2027-01-15", amount: 1_000_000 }, { day: "2027-02-15", amount: 1_000_000 }, { day: "2027-03-15", amount: 1_000_000 }], "u-pm2").ok, true);
    const bl2 = pf.prepareBill(p2, STATUS, "u-pm2").id;
    assert.equal(pf.bills.find((b) => b.id === bl2).total, 1_000_000); // only the 15 January line is due
    pf.approveBill(bl2, "u-fin");
    assert.equal(pf.prepareBill(p2, STATUS, "u-pm2").why, "nothing_due");
    assert.equal(pf.prepareBill(p2, "2027-02-15", "u-pm2").ok, true); // the next line on its day
    // ---- P04: percentage of completion (cost to cost) --------------------------------------------------------------------------
    const p4 = pf.addProject({ code: "P04", name: "Factory line (sample)", portfolio: pfId, pm: "u-pm", start: "2027-01-04", billing: "percent_complete", contract: 5_000_000, customer: "C-4", eac: "plan" }, "u-pm").id;
    pf.addWbs(p4, "1", "Line", "percent", "u-pm");
    pf.addTask({ project: p4, wbs: "1", name: "Build the line", days: 40 }, "u-pm");
    pf.prepareBudget(p4, [{ wbs: "1", kind: "subcontract", amount: 4_000_000 }], "u-pm");
    pf.approveBudget(p4, "u-pfm");
    const c4 = pf.commit({ project: p4, wbs: "1", kind: "subcontract", supplier: "Fabrikam Works (sample)", amount: 1_500_000 }, "u-fin").id;
    const a4 = pf.addCost({ project: p4, wbs: "1", source: "supplier_bill", day: "2027-01-14", amount: 1_000_000, text: "Stage 1 (sample)", commitment: c4 }, "u-fin").id;
    pf.approveActual(a4, "u-own");
    pf.setProgress(p4, "1", { percentBp: 2000 }, "u-pm");
    // 15 January: AC 1,000,000; EV 800,000; EAC (at plan) 1,000,000 + 4,000,000 - 800,000 = 4,200,000;
    // earned 5,000,000 x 1,000,000 / 4,200,000 = 1,190,476.19 -> 1,190,476.
    const bl4 = pf.prepareBill(p4, "2027-01-15", "u-pm").id;
    assert.equal(pf.bills.find((b) => b.id === bl4).total, 1_190_476);
    pf.approveBill(bl4, "u-fin");
    const a4b = pf.addCost({ project: p4, wbs: "1", source: "material", day: "2027-01-27", amount: 500_000, text: "Steel (sample)" }, "u-fin").id;
    pf.approveActual(a4b, "u-own");
    pf.setProgress(p4, "1", { percentBp: 3500 }, "u-pm");
    // 29 January: AC 1,500,000; EV 1,400,000; EAC 1,500,000 + 4,000,000 - 1,400,000 = 4,100,000;
    // earned 5,000,000 x 1,500,000 / 4,100,000 = 1,829,268.29 -> 1,829,268, less 1,190,476 billed = 638,792.
    const bl4b = pf.prepareBill(p4, STATUS, "u-pm").id;
    assert.equal(pf.bills.find((b) => b.id === bl4b).total, 638_792);
    pf.approveBill(bl4b, "u-fin");
    assert.equal(pf.prepareBill(p4, STATUS, "u-pm").why, "nothing_due"); // nothing more earned on the same day
    assert.equal(pf.open(pf.commitments.find((c) => c.id === c4)), 500_000); // 1,500,000 - 1,000,000; the steel was no supplier bill on it
    // ---- P05: a capital project, never billed ------------------------------------------------------------------------------------
    assert.equal(pf.addProject({ code: "P05x", name: "x", portfolio: pfId, pm: "u-pm2", start: "2027-01-04", billing: "fixed", contract: 1, capital: true }, "u-pm2").why, "capital_not_billed");
    const p5 = pf.addProject({ code: "P05", name: "New warehouse (sample)", portfolio: pfId, pm: "u-pm2", start: "2027-01-04", capital: true }, "u-pm2").id;
    pf.addWbs(p5, "1", "Construction", "percent", "u-pm2");
    const a5 = pf.addCost({ project: p5, wbs: "1", source: "supplier_bill", day: "2027-01-20", amount: 700_000, text: "Foundations (sample)" }, "u-fin").id;
    pf.approveActual(a5, "u-own");
    assert.equal(pf.capitalCost(p5, STATUS), 700_000); // construction in progress, settled into the asset register in LynkAcc
    assert.equal(pf.prepareBill(p5, STATUS, "u-pm2").why, "capital_not_billed");
    // An element with costs is closed, never deleted.
    assert.equal(pf.removeWbs(p5, "1", "u-pm2").why, "closed");
    assert.equal(pf.addCost({ project: p5, wbs: "1", source: "material", day: "2027-01-21", amount: 1, text: "x" }, "u-fin").why, "wbs_leaf");
    // ---- P06 to P40: 35 more projects against the independent working ------------------------------------------------------------
    const methods = ["cpi", "cpi_spi", "plan"];
    const want = [];
    for (let i = 6; i <= 40; i++) {
        const pm = i % 2 ? "u-pm" : "u-pm2", code = `P${String(i).padStart(2, "0")}`;
        const id = pf.addProject({ code, name: `Project ${i} (sample)`, portfolio: pfId, programme: i % 3 ? pg : null, pm, start: "2027-01-04", eac: methods[i % 3] }, pm).id;
        pf.addWbs(id, "1", "Work", "percent", pm);
        const days = 5 * (1 + (i % 4)), bac = 50_000 * i, prog = (i * 373) % 10001, cost = 40_000 * i + 1_000 * (i % 7), day = `2027-01-${String(10 + (i % 22)).padStart(2, "0")}`;
        pf.addTask({ project: id, wbs: "1", name: "Work", days }, pm);
        pf.prepareBudget(id, [{ wbs: "1", kind: "labour", amount: bac }], pm);
        assert.equal(pf.approveBudget(id, i % 2 ? "u-pfm" : "u-fin").ok, true);
        pf.setProgress(id, "1", { percentBp: prog }, pm);
        const a = pf.addCost({ project: id, wbs: "1", source: "material", day, amount: cost, text: "Materials (sample)" }, "u-fin").id;
        pf.approveActual(a, "u-own");
        let etc = null;
        if (i % 5 === 0) {
            etc = 10_000 * i;
            pf.setEtc(id, etc, pm);
        }
        // Independent working: the task runs on the first `days` working days from 4 January; days up to the status date have passed.
        const run = workDaysFrom("2027-01-04", days), passed = run.filter((d) => d <= STATUS).length;
        const pv = half(BigInt(bac) * BigInt(passed), BigInt(days)), ev = half(BigInt(bac) * BigInt(prog), 10000n), ac = day <= STATUS ? cost : 0;
        const m = etc !== null ? "bottom_up" : methods[i % 3], left = bac - ev;
        const eac = m === "bottom_up" ? ac + etc : m === "plan" ? ac + left : ev <= 0 || ac <= 0 || (m === "cpi_spi" && pv <= 0) ? ac + left
            : m === "cpi" ? ac + half(BigInt(left) * BigInt(ac), BigInt(ev)) : ac + half(BigInt(left) * BigInt(ac) * BigInt(pv), BigInt(ev) * BigInt(ev));
        want.push({ id, bac, pv, ev, ac, eac });
    }
    for (const w of want) {
        const f = pf.ev(w.id, STATUS);
        assert.deepEqual({ id: w.id, bac: f.bac, pv: f.pv, ev: f.ev, ac: f.ac, eac: f.eac }, w);
    }
    // A sample hand check: P07 runs 20 days (index 0-19, to 1 February); 19 passed. BAC 350,000, progress 7 x 373 = 2,611 bp;
    // PV 350,000 x 19/20 = 332,500; EV 350,000 x 26.11% = 91,385; AC 280,000 on 17 January; EAC (cpi_spi) =
    // 280,000 + 258,615 x 280,000 x 332,500 / 91,385^2 = 280,000 + 2,883,059.19... = 3,163,059.
    const p7 = pf.ev(pf.project("P07").id, STATUS);
    assert.deepEqual([p7.bac, p7.pv, p7.ev, p7.ac, p7.eac], [350_000, 332_500, 91_385, 280_000, 3_163_059]);
    // The roll-up: 40 projects, the sum of their figures.
    assert.equal(pf.projects.length, 40);
    const r = pf.rollup(pfId, STATUS);
    const sum = (k) => [p1, p2, p3, p4, p5].map((id) => pf.ev(id, STATUS)[k]).reduce((s, n) => s + n, 0) + want.reduce((s, w) => s + w[k], 0);
    assert.deepEqual([r.projects, r.bac, r.pv, r.ev, r.ac, r.eac], [40, sum("bac"), sum("pv"), sum("ev"), sum("ac"), sum("eac")]);
    assert.equal(r.red + r.amber + r.green, 40);
    // A team member never sees rates or margins.
    assert.equal(pf.seesMoney("u-ana"), false);
    assert.equal(pf.seesMoney("u-fin"), true);
    // Every approval in the audit names a different person from its preparer.
    for (const b of pf.bills.filter((x) => x.approvedBy))
        assert.notEqual(b.approvedBy, b.preparedBy);
    for (const v of [...pf.budgets.values()].flat())
        assert.notEqual(v.approvedBy, v.by);
});
test("PRJ-01: a revised budget needs a reason and another approver; the baseline stays", () => {
    const { pf, pfId } = setUp();
    const p = pf.addProject({ code: "R1", name: "Rollout (sample)", portfolio: pfId, pm: "u-pm", start: "2027-01-04" }, "u-pm").id;
    pf.addWbs(p, "1", "Rollout", "zero_hundred", "u-pm");
    pf.prepareBudget(p, [{ wbs: "1", kind: "labour", amount: 100_000 }], "u-pm");
    pf.approveBudget(p, "u-fin");
    assert.equal(pf.prepareBudget(p, [{ wbs: "1", kind: "labour", amount: 120_000 }], "u-pm").why, "reason");
    assert.equal(pf.prepareBudget(p, [{ wbs: "1", kind: "labour", amount: 120_000 }], "u-pm", "Scope added by the customer (sample)").value, 2);
    assert.equal(pf.bacOf(p), 100_000); // waits for approval
    assert.equal(pf.approveBudget(p, "u-pfm").ok, true);
    assert.equal(pf.bacOf(p), 120_000);
    assert.equal(pf.baseline(p).lines[0].amount, 100_000);
    assert.equal(pf.versions(p).map((v) => v.kind).join(","), "original,revised");
});
test("PRJ-01: links of every kind with lags and leads, and float", () => {
    const { pf, pfId } = setUp();
    const p = pf.addProject({ code: "L1", name: "Links (sample)", portfolio: pfId, pm: "u-pm", start: "2027-01-04" }, "u-pm").id;
    pf.addWbs(p, "1", "Work", "percent", "u-pm");
    const a = pf.addTask({ project: p, wbs: "1", name: "A", days: 10 }, "u-pm").id; // 0-9
    const b = pf.addTask({ project: p, wbs: "1", name: "B", days: 4 }, "u-pm").id;
    const c = pf.addTask({ project: p, wbs: "1", name: "C", days: 3 }, "u-pm").id;
    const d = pf.addTask({ project: p, wbs: "1", name: "D", days: 2 }, "u-pm").id;
    pf.link(b, a, "start_start", 3, "u-pm"); // B starts 3 days after A starts: 3-6
    pf.link(c, a, "finish_finish", -2, "u-pm"); // C finishes 2 days before A: ef 8, so 5-7
    pf.link(d, a, "finish_start", -1, "u-pm"); // a lead of one day: D starts at 9, 9-10
    const s = pf.schedule();
    assert.deepEqual([a, b, c, d].map((x) => [s.get(x).es, s.get(x).ef]), [[0, 10], [3, 7], [5, 8], [9, 11]]);
    // Project ends at 11. D is critical, and so is A (D starts one day before A ends: A may end at 10 at the latest);
    // B and C wait on A but nothing waits on them: B may end at 11 (float 11 - 7 = 4), C at 11 (float 11 - 8 = 3).
    assert.deepEqual([a, b, c, d].map((x) => s.get(x).float), [0, 4, 3, 0]);
    const e = pf.addTask({ project: p, wbs: "1", name: "E", days: 2 }, "u-pm").id;
    assert.equal(pf.link(e, a, "start_finish", 1, "u-pm").ok, true); // E finishes 1 day after A starts: ef >= 1, so es = max(0, -1) = 0
    assert.deepEqual([pf.schedule().get(e).es, pf.schedule().get(e).ef], [0, 2]);
    assert.equal(pf.link(a, a, "finish_start", 0, "u-pm").why, "task");
    assert.equal(pf.link(a, e, "finish_start", 400, "u-pm").why, "lag");
});
test("PRJ-01: with LynkInv as a door, an approved bill becomes a LynkInv draft", () => {
    const { pf, pfId } = setUp();
    const inv = new LiveInvoices([{ id: "u-fin", role: "manager" }, { id: "u-own", role: "owner" }], () => STATUS);
    const cust = inv.addCustomer({ name: "Contoso (sample)", currency: "USD" }).id;
    pf.invoicer = pfInvoicerFor(inv);
    const p = pf.addProject({ code: "I1", name: "Invoiced (sample)", portfolio: pfId, pm: "u-pm", start: "2027-01-04", billing: "milestone", contract: 500_000, customer: cust }, "u-pm").id;
    pf.setMilestones(p, [{ name: "Kick-off", amount: 200_000 }, { name: "Handover", amount: 300_000 }], "u-pm");
    pf.accept(pf.milestones.find((m) => m.project === p).id, "2027-01-11", "Signed note (sample)", "u-pm");
    const b = pf.prepareBill(p, STATUS, "u-pm").id;
    const r = pf.approveBill(b, "u-fin");
    assert.equal(r.ok, true);
    const draft = inv.invoices.find((x) => x.id === r.id);
    assert.deepEqual([draft.state, draft.source, draft.total, draft.ref], ["draft", "milestone", 200_000, `I1:${b}`]);
    assert.equal(pf.recordOutside(b, "x", "u-fin").why, "bill"); // it already has its LynkInv draft
});
