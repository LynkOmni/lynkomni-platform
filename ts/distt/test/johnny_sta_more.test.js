/** Johnny's tasks STA-03 to STA-18 (catalog/requirements.v1.json): sixteen real-life, enterprise-level analytics tasks for LynkStat,
 *  set at Microsoft with invented sample figures, worked on LynkStat's own engines (ts/src/stats.ts and ts/src/boardlive.ts) and,
 *  where a task says so, joined with LynkAcc's books. Together with CRM-05, ERP-09, STA-01 and STA-02 they make LynkStat's 20
 *  (catalog/leaders.v1.json). Every expected figure is worked out by hand beside it (TST-001). Amounts in US cents unless said. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cohorts, whatIf, evaluate, scope, freshness, exportDates, goal, publicTable } from "../src/stats.js";
import { STATS } from "../src/stats.generated.js";
import { LiveBoard, bdBooksDoor, bdHideSmall } from "../src/boardlive.js";
import { LiveBooks } from "../src/acclive.js";
import { reportFigures } from "../src/glreport.js";
const S = STATS;
const usd = (d) => d * 100;
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "ana", role: "manager" }, { id: "cam", role: "staff" }, { id: "bo", role: "board" }];
/** Types every figure of the given sections for a month and issues the pack (prepared by Ana, approved and issued by Omar). */
function issue(B, month, figs, sections, compare = "previous_period", clock) {
    for (const [m, v] of Object.entries(figs))
        assert.ok(B.typeFigure({ metric: m, period: month, value: v, evidence: `Close ${month} (sample)` }, "ana").ok, m);
    const id = B.prepare({ period: month, compare, currency: "USD", sections }, "ana").id;
    assert.ok(B.submit(id, "ana").ok, `${month} submit`);
    assert.ok(B.approve(id, "omar").ok);
    if (clock)
        clock.at = `${month}-28T10:00:00Z`;
    assert.ok(B.issue(id, "omar").ok);
    return id;
}
test("STA-03 retention cohorts of a subscription retailer: each customer counted once a month, the span capped at 24 months", () => {
    const buys = [
        { customer: "c1", month: "2027-01" }, { customer: "c1", month: "2027-02" }, { customer: "c1", month: "2027-02" }, { customer: "c1", month: "2027-04" },
        { customer: "c2", month: "2027-03" }, { customer: "c2", month: "2027-01" }, { customer: "c3", month: "2027-01" },
        { customer: "c4", month: "2027-02" }, { customer: "c4", month: "2027-03" }, { customer: "c4", month: "2027-04" },
        { customer: "c5", month: "2027-04" }, { customer: "c5", month: "2027-02" }, { customer: "c6", month: "2027-03" }, { customer: "c6", month: "2027-04" }
    ];
    // January: c1, c2, c3 (3). Came back in February: c1 (c1's two February buys count once) → 1; March: c2 → 1; April: c1 → 1.
    // February: c4, c5 (2). March: c4 → 1; April: c4 and c5 → 2. March: c6 (1). April: c6 → 1. Order of the input does not matter.
    assert.deepEqual(cohorts(S, buys), [{ month: "2027-01", size: 3, back: [1, 1, 1] }, { month: "2027-02", size: 2, back: [1, 2] }, { month: "2027-03", size: 1, back: [1] }]);
    // A customer first seen in January 2024 and again in April 2027: 39 months later, so the row stops at 24 months (S.cohorts.max_months).
    const long = cohorts(S, [...buys, { customer: "old", month: "2024-01" }, { customer: "old", month: "2027-04" }]);
    assert.equal(long[0].month, "2024-01");
    assert.equal(long[0].back.length, 24);
    assert.ok(long[0].back.every((n) => n === 0), "April 2027 is beyond the 24 months shown");
    assert.deepEqual(cohorts(S, []), []);
});
test("STA-04 a price rise priced out: elasticity by default and by the owner, cost and staff levers, and every answer labelled an estimate", () => {
    const base = { units: 1000, price_minor: 2500, unit_cost_minor: 1500, staff_minor: 300_000 };
    // Today: 1,000 × 2,500 = 2,500,000 revenue; profit 2,500,000 − 1,000 × 1,500 − 300,000 = 700,000.
    assert.deepEqual(whatIf(S, base, {}), { units: 1000, revenue: 2_500_000, profit: 700_000, estimate: true });
    // Price +10 %: units 1,000 + 1,000 × 1,000 × (−10,000) / 100,000,000 = 1,000 − 100 = 900; price 2,500 + 250 = 2,750;
    // revenue 900 × 2,750 = 2,475,000; profit 2,475,000 − 900 × 1,500 − 300,000 = 825,000.
    assert.deepEqual(whatIf(S, base, { price_bp: 1000 }), { units: 900, revenue: 2_475_000, profit: 825_000, estimate: true });
    // The owner's own elasticity −1.5: units 1,000 − 150 = 850; revenue 850 × 2,750 = 2,337,500; profit 2,337,500 − 1,275,000 − 300,000 = 762,500.
    assert.deepEqual(whatIf(S, base, { price_bp: 1000 }, -15000), { units: 850, revenue: 2_337_500, profit: 762_500, estimate: true });
    // Cost +4 % (1,500 → 1,560) and staff hours −5 % (300,000 → 285,000): profit 2,500,000 − 1,560,000 − 285,000 = 655,000.
    assert.deepEqual(whatIf(S, base, { cost_bp: 400, staff_hours_bp: -500 }), { units: 1000, revenue: 2_500_000, profit: 655_000, estimate: true });
    // 333 units, price +7 %, elasticity −1.2: 333 × 700 × (−12,000) / 100,000,000 = −27.972 → −28 (rounded once) → 305 units at 2,675:
    // revenue 815,875; profit 815,875 − 305 × 1,500 − 300,000 = 58,375.
    assert.deepEqual(whatIf(S, { ...base, units: 333 }, { price_bp: 700 }, -12000), { units: 305, revenue: 815_875, profit: 58_375, estimate: true });
    // Tripling the price would take units below nothing: they stop at 0 and only the staff cost is left.
    assert.deepEqual(whatIf(S, base, { price_bp: 20000 }), { units: 0, revenue: 0, profit: -300_000, estimate: true });
});
test("STA-05 a finance team's own measures: exact whole-number answers, nothing shown on division by zero or overflow, and no code", () => {
    const f = { sales: 1_250_000, refunds: 50_000, cost_of_sales: 600_000, orders: 4000, customers: 1600, visits: 0 };
    assert.equal(evaluate(S, "(sales - refunds) / orders", f), 300, "1,200,000 / 4,000 = 300");
    assert.equal(evaluate(S, "(sales - refunds - cost_of_sales) * 10000 / (sales - refunds)", f), 5000, "600,000 × 10,000 / 1,200,000 = 5,000 bp");
    assert.equal(evaluate(S, "sales / customers", f), 781, "1,250,000 / 1,600 = 781.25 → 781");
    assert.equal(evaluate(S, "sales / 3", f), 416_667, "416,666.67 → 416,667");
    assert.equal(evaluate(S, "(refunds - sales) / 3", f), -400_000);
    assert.equal(evaluate(S, "0 - 7 / 2", f), -4, "−3.5 rounds half away from zero to −4");
    assert.equal(evaluate(S, "sales / visits", f), null, "no visits: nothing, never a made-up number");
    assert.equal(evaluate(S, "sales * sales * sales", f), null, "1.95 × 10^18 is beyond 2^53 − 1: nothing");
    for (const bad of ["alert(1)", "sales; 1", "salary / orders", Array.from({ length: 21 }, () => "1").join(" + "), "sales ** 2"])
        assert.throws(() => evaluate(S, bad, f), bad);
});
test("STA-06 a branch network: the owner sees every branch, each branch manager only their own, and a manager with no branch nothing", () => {
    const rows = [{ branch: "kigali", sales: 400_000 }, { branch: "douala", sales: 300_000 }, { branch: "lagos", sales: 250_000 }, { branch: null, sales: 50_000 }];
    const rules = { branch_manager: "branch", staff: "branch" };
    const total = (r) => r.reduce((s, x) => s + x.sales, 0);
    assert.equal(total(scope(rows, { role: "owner" }, rules)), 1_000_000, "400,000 + 300,000 + 250,000 + 50,000");
    assert.equal(total(scope(rows, { role: "branch_manager", branch: "douala" }, rules)), 300_000);
    assert.deepEqual(scope(rows, { role: "branch_manager" }, rules), [], "no branch: nothing, not everything");
    assert.equal(total(scope(rows, { role: "staff", branch: "lagos" }, rules)), 250_000);
});
test("STA-07 figures that say how fresh they are: live, daily and monthly ages and the sources that have not reported", () => {
    const exp = ["till-1", "till-2", "web", "bank"], present = ["till-1", "web"];
    assert.deepEqual(freshness(S, 1000, 1004, "live", exp, present), { age_minutes: 4, stale: false, missing: ["till-2", "bank"] });
    assert.equal(freshness(S, 1000, 1005, "live", exp, present).stale, false, "5 minutes is the limit, not past it");
    assert.equal(freshness(S, 1000, 1006, "live", exp, present).stale, true);
    assert.equal(freshness(S, 0, 1500, "daily", exp, exp).stale, false);
    assert.equal(freshness(S, 0, 1501, "daily", exp, exp).stale, true);
    assert.equal(freshness(S, 0, 46_080, "monthly", exp, exp).stale, false);
    assert.equal(freshness(S, 0, 46_081, "monthly", exp, exp).stale, true);
    assert.deepEqual(freshness(S, 0, 1, "daily", exp, exp).missing, []);
});
test("STA-08 export calendars that never skip a month-end, a leap day or a new year", () => {
    assert.deepEqual(exportDates("2027-01-31", "month", 6), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31", "2027-06-30"], "a month-end start stays on month-ends");
    assert.deepEqual(exportDates("2027-01-30", "month", 4), ["2027-01-30", "2027-02-28", "2027-03-30", "2027-04-30"], "the 30th falls back only in February");
    assert.deepEqual(exportDates("2027-12-27", "week", 3), ["2027-12-27", "2028-01-03", "2028-01-10"]);
    assert.deepEqual(exportDates("2028-02-28", "day", 3), ["2028-02-28", "2028-02-29", "2028-03-01"]);
});
test("STA-09 quarterly branch goals on Home: progress in basis points and on track against the share of the quarter gone", () => {
    // Day 45 of 90 = 5,000 bp gone. Branch A: 1,260,000 × 10,000 / 2,400,000 = 5,250 bp → on track. Branch B: 1,100,000 / 2,400,000 =
    // 4,583.33 → 4,583 bp → behind. Branch D: 2,600,000 / 2,400,000 = 10,833.33 → 10,833 bp. No target: no progress claimed.
    assert.deepEqual(goal(1_260_000, 2_400_000, 5000), { progress_bp: 5250, on_track: true });
    assert.deepEqual(goal(1_100_000, 2_400_000, 5000), { progress_bp: 4583, on_track: false });
    assert.deepEqual(goal(2_600_000, 2_400_000, 5000), { progress_bp: 10833, on_track: true });
    assert.deepEqual(goal(0, 0, 5000), { progress_bp: null, on_track: null });
    // Day 30 of 90 = 3,333 bp gone: branch B is on track then.
    assert.deepEqual(goal(1_100_000, 2_400_000, 3333), { progress_bp: 4583, on_track: true });
});
test("STA-10 a non-profit's public report: regions with fewer than 5 people hidden, figure and count together", () => {
    assert.deepEqual(publicTable(S, [{ group: "north", n: 12, value: 4800 }, { group: "south", n: 4, value: 1600 }, { group: "east", n: 5, value: 2000 }, { group: "west", n: 0, value: 0 }]), [{ group: "north", n: 12, value: 4800 }, { group: "south", n: null, value: null }, { group: "east", n: 5, value: 2000 }, { group: "west", n: null, value: null }]);
});
test("STA-11 the board compares June with June a year before, not with May", () => {
    const B = new LiveBoard(PEOPLE, () => "2027-07-03T09:00:00Z");
    issue(B, "2026-06", { revenue: usd(900_000) }, ["revenue"]);
    issue(B, "2027-05", { revenue: usd(1_050_000) }, ["revenue"]);
    const id = issue(B, "2027-06", { revenue: usd(1_080_000) }, ["revenue"], "same_period_last_year");
    const r = B.pack(id).figures.find((f) => f.metric === "revenue");
    // 1,080,000 against June 2026's 900,000: +180,000 (May's 1,050,000 is not used).
    assert.deepEqual([r.value, r.compare, r.value - r.compare], [usd(1_080_000), usd(900_000), usd(180_000)]);
    const prev = B.prepare({ period: "2027-06", compare: "previous_period", currency: "USD", sections: ["revenue"] }, "ana").id;
    assert.equal(B.pack(prev).figures[0].compare, usd(1_050_000), "the same month against May when asked so");
});
test("STA-12 joined with LynkAcc: a late January sale after the pack was issued shows up when the pack is run again, and the pack never changes", () => {
    const books = new LiveBooks([{ id: "omar", role: "owner" }, { id: "ana", role: "manager" }]);
    books.now = () => "2027-02-03 09:00";
    assert.ok(books.ownerIn({ date: "2027-01-02", amount: usd(10_000), way: "bank", by: "omar" }).ok);
    assert.ok(books.sale({ date: "2027-01-12", net: usd(25_000), taxBp: 0, way: "cash", ref: "S-1", by: "omar" }).ok);
    const B = new LiveBoard(PEOPLE, () => "2027-02-03T09:00:00Z");
    B.join(bdBooksDoor(books, reportFigures));
    const id = B.prepare({ period: "2027-01", compare: "previous_period", currency: books.gl.entity.currency, sections: ["revenue"] }, "ana").id;
    B.submit(id, "ana");
    B.approve(id, "omar");
    B.issue(id, "omar");
    assert.equal(B.pack(id).figures[0].value, usd(25_000));
    assert.ok(books.sale({ date: "2027-01-30", net: usd(2_500), taxBp: 0, way: "cash", ref: "S-2 late", by: "omar" }).ok);
    const again = B.reproduce(id, "bo");
    // Issued 25,000; now 25,000 + 2,500 = 27,500; a difference of 2,500. The issued pack still says 25,000.
    assert.equal(again.same, false);
    assert.deepEqual(again.rows, [{ metric: "revenue", issued: usd(25_000), now: usd(27_500), diff: usd(2_500) }]);
    assert.equal(B.pack(id).figures[0].value, usd(25_000));
    assert.ok(Object.isFrozen(B.pack(id)), "an issued pack never changes");
});
test("STA-13 the board asks in its own words: the month named in the question, figures it does not hold, and who may ask", () => {
    const B = new LiveBoard(PEOPLE, () => "2027-03-03T09:00:00Z");
    issue(B, "2027-01", { revenue: usd(1_200_000), headcount: 40 }, ["revenue", "headcount"]);
    const feb = issue(B, "2027-02", { revenue: usd(1_150_000), headcount: 46 }, ["revenue", "headcount"]);
    const names = { revenue: "sales", headcount: "people" };
    const a = B.ask(feb, "bo", "How were our sales?", names);
    // February 1,150,000 against January 1,200,000: −50,000.
    assert.deepEqual([a.ok, a.period, a.value, a.compare, a.change], [true, "2027-02", usd(1_150_000), usd(1_200_000), usd(-50_000)]);
    assert.deepEqual([B.ask(feb, "bo", "How many people did we have in 2027-01?", names).value], [40], "the month in the question picks January's pack");
    const no = B.ask(feb, "bo", "What was cash?", names);
    assert.equal(no.ok, false);
    assert.deepEqual(no.holds, ["revenue", "headcount"]);
    assert.equal(B.ask(feb, "cam", "sales", names).why, "bd_why_role", "staff never ask");
    assert.equal(B.ask(feb, "bo", "x".repeat(201), names).why, "bd_why_question");
    assert.equal(B.ask(feb, "bo", "sales in 2026-12", names).why, "bd_why_no_pack");
});
/** A stand-in for a service's records, for tasks that need a breakdown or a report that differs. */
const door = (source, reads) => ({ source, read: (m) => reads[m] ?? null });
test("STA-14 headcount by department: a group under 5 is hidden and the next smallest too, so the total never gives it away", () => {
    const B = new LiveBoard(PEOPLE, () => "2027-04-03T09:00:00Z");
    const rows = [{ group: "Sales", value: 12 }, { group: "Finance", value: 6 }, { group: "Legal", value: 3 }, { group: "R&D", value: 20 }];
    B.join(door("lynkhr", { headcount: { value: 41, check: 41, rows, whole: 41, other: [] } }));
    const id = B.prepare({ period: "2027-03", compare: "previous_period", currency: "USD", sections: ["headcount"] }, "ana").id;
    const h = B.pack(id).figures[0];
    // 12 + 6 + 3 + 20 = 41: the parts agree with the whole. Legal (3) is under 5; with only one hidden, Finance (6, next smallest) goes too.
    assert.deepEqual([h.value, h.parts, h.agrees], [41, 41, true]);
    assert.deepEqual(h.rows, [{ group: "Sales", value: 12 }, { group: "Finance", value: null, hidden: true }, { group: "Legal", value: null, hidden: true }, { group: "R&D", value: 20 }]);
    // Two groups under 5 (Legal 3, Audit 2) hide each other: nothing more is hidden.
    assert.deepEqual(bdHideSmall([{ group: "Sales", value: 12 }, { group: "Legal", value: 3 }, { group: "Audit", value: 2 }]).map((r) => !!r.hidden), [false, true, true]);
});
test("STA-15 a figure that does not agree with its source's own report is shown with the difference, and another currency stays apart", () => {
    const B = new LiveBoard(PEOPLE, () => "2027-04-03T09:00:00Z");
    B.join(door("lynkacc", {
        revenue: { value: usd(1_000_000), check: usd(990_000), rows: [{ group: "4000", value: usd(700_000) }, { group: "4010", value: usd(290_000) }], whole: usd(1_000_000), other: [{ currency: "EUR", value: 1_500_000 }] },
        cost_of_sales: { value: usd(400_000), check: usd(400_000), rows: [], whole: null, other: [] }
    }));
    const id = B.prepare({ period: "2027-03", compare: "previous_period", currency: "USD", sections: ["revenue"] }, "ana").id;
    const r = B.pack(id).figures[0];
    // Records 1,000,000 against the report's 990,000: a difference of 10,000, shown, never hidden. The parts 700,000 + 290,000 = 990,000
    // do not make the whole 1,000,000 either. The EUR 15,000.00 is listed apart, never converted.
    assert.deepEqual([r.agrees, r.diff, r.parts, r.whole], [false, usd(10_000), usd(990_000), usd(1_000_000)]);
    assert.deepEqual(r.other, [{ currency: "EUR", value: 1_500_000 }]);
    assert.equal(r.value, usd(1_000_000), "the figure itself is not changed to make it agree");
});
test("STA-16 who may do what with a pack, and every look logged with the refusals", () => {
    const B = new LiveBoard(PEOPLE, () => "2027-04-03T09:00:00Z");
    B.typeFigure({ metric: "revenue", period: "2027-03", value: usd(1), evidence: "Close" }, "ana");
    const id = B.prepare({ period: "2027-03", compare: "previous_period", currency: "USD", sections: ["revenue"] }, "ana").id;
    assert.equal(B.view(id, "bo"), null, "the board never sees a draft");
    assert.equal(B.view(id, "cam"), null, "staff never see a pack");
    B.submit(id, "ana");
    assert.equal(B.approve(id, "ana").why, "bd_why_own", "the preparer never approves");
    assert.equal(B.sendBack(id, "omar", "  ").why, "bd_why_reason");
    assert.ok(B.sendBack(id, "omar", "Check the March accrual").ok);
    assert.equal(B.pack(id).state, "draft");
    B.submit(id, "ana");
    B.approve(id, "omar");
    B.issue(id, "omar");
    assert.equal(B.sendBack(id, "omar", "too late").why, "bd_why_state", "an issued pack is never sent back");
    assert.ok(B.view(id, "bo"));
    const looks = B.log.filter((l) => l.what === "view").map((l) => [l.who, l.ok]);
    assert.deepEqual(looks, [["bo", false], ["cam", false], ["bo", true]]);
    assert.deepEqual(B.pack(id).history.map((h) => h.state), ["draft", "in_review", "draft", "in_review", "approved", "issued"]);
});
test("STA-17 a corrected typed figure: the older is kept as replaced, a draft takes the new one, an issued pack shows it only when run again", () => {
    const B = new LiveBoard(PEOPLE, () => "2027-04-03T09:00:00Z");
    const id = issue(B, "2027-03", { cash: usd(3_000_000), cash_change: usd(100_000) }, ["cash"]);
    assert.ok(B.typeFigure({ metric: "cash", period: "2027-03", value: usd(2_950_000), evidence: "Bank letter, corrected (sample)" }, "omar").ok);
    assert.deepEqual(B.typed.filter((t) => t.metric === "cash").map((t) => [t.value, t.replaced]), [[usd(3_000_000), true], [usd(2_950_000), false]]);
    assert.equal(B.pack(id).figures.find((f) => f.metric === "cash").value, usd(3_000_000), "the issued pack never changes");
    // Run again: 2,950,000 − 3,000,000 = −50,000.
    assert.deepEqual(B.reproduce(id, "omar").rows, [{ metric: "cash", issued: usd(3_000_000), now: usd(2_950_000), diff: usd(-50_000) }]);
    const d = B.prepare({ period: "2027-03", compare: "previous_period", currency: "USD", sections: ["cash"] }, "ana").id;
    assert.equal(B.pack(d).figures.find((f) => f.metric === "cash").value, usd(2_950_000));
});
test("STA-18 a measure across the months: revenue per head each month, nothing when headcount is nought, and at most 20 measures", () => {
    const B = new LiveBoard(PEOPLE, () => "2027-04-03T09:00:00Z");
    assert.ok(B.addMeasure({ name: "revenue_per_head", formula: "revenue / headcount", unit: "money" }, "ana").ok);
    const jan = issue(B, "2027-01", { revenue: usd(1_200_000), headcount: 40 }, ["revenue", "headcount"]);
    const feb = issue(B, "2027-02", { revenue: usd(1_150_000), headcount: 46 }, ["revenue", "headcount"]);
    const mar = issue(B, "2027-03", { revenue: usd(10_000), headcount: 0 }, ["revenue", "headcount"]);
    // 120,000,000 / 40 = 3,000,000 cents; 115,000,000 / 46 = 2,500,000 cents; March has no people: nothing.
    assert.deepEqual([jan, feb, mar].map((id) => B.pack(id).measures[0].value), [usd(30_000), usd(25_000), null]);
    for (let i = 1; i < 20; i++)
        assert.ok(B.addMeasure({ name: `m${i}`, formula: "revenue", unit: "money" }, "ana").ok);
    assert.equal(B.addMeasure({ name: "m20", formula: "revenue", unit: "money" }, "ana").why, "bd_why_measures", "20 is the most");
});
