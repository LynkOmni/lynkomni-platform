/** Johnny's task STA-02 (catalog/requirements.v1.json): "Monthly board reporting on its own", at Microsoft with invented sample
 *  figures. The finance team of a group issues a board pack each month from January to June 2027 (March is corrected and issued twice,
 *  April stays a draft); the board sees each figure over the months as bars or a table in a layout the finance manager saved, and on the
 *  5th of each month every board member and the manager get a link to last month's issued pack, once, never a draft and never the
 *  figures themselves; a month with no issued pack sends nothing and tells the person who set the schedule once; only LynkOmni's servers
 *  record whether a message arrived. Passes when every chart point comes from the latest issued pack of its month, drafts never appear,
 *  every send happens exactly once and nothing is sent without an issued pack. Closes LynkStat's leader gaps scheduled_delivery and
 *  visual_authoring (catalog/leaders.v1.json). Every expected figure is worked out by hand beside it (TST-001). Amounts in US cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBoard, bdBooksDoor } from "../src/boardlive.js";
import { LiveBooks } from "../src/acclive.js";
import { reportFigures } from "../src/glreport.js";
const usd = (d) => d * 100;
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "ana", role: "manager" }, { id: "cam", role: "staff" }, { id: "bo", role: "board" }, { id: "kim", role: "board" }];
/** The revenue section only: one figure, so each month needs one typed figure with its evidence. */
const SECTIONS = ["revenue", "cash"];
/** Typed revenue and cash per month (invented), in US dollars. */
const MONTHS = {
    "2027-01": [1_200_000, 3_000_000], "2027-02": [1_150_000, 3_100_000], "2027-03": [1_300_000, 2_950_000],
    "2027-04": [1_410_000, 3_400_000], "2027-05": [1_380_000, 3_520_000], "2027-06": [1_500_000, 3_610_000]
};
function issueMonth(B, month, clock) {
    const [rev, cash] = MONTHS[month];
    for (const [m, v] of [["revenue", usd(rev)], ["cash", usd(cash)], ["cash_change", usd(0)]])
        assert.ok(B.typeFigure({ metric: m, period: month, value: v, evidence: `Ledger close ${month} (sample)` }, "ana").ok);
    const id = B.prepare({ period: month, compare: "previous_period", currency: "USD", sections: SECTIONS }, "ana").id;
    assert.ok(B.submit(id, "ana").ok);
    assert.ok(B.approve(id, "omar").ok);
    clock.at = `${month}-28T10:00:00Z`;
    assert.ok(B.issue(id, "omar").ok);
    return id;
}
test("STA-02 on its own: charts read the latest issued pack of each month, never a draft; layouts are saved by an owner or manager", () => {
    const clock = { at: "2027-02-03T09:00:00Z" };
    const B = new LiveBoard(PEOPLE, () => clock.at);
    for (const m of ["2027-01", "2027-02", "2027-03", "2027-05", "2027-06"])
        issueMonth(B, m, clock);
    // March is corrected: revenue 1,300,000 → 1,325,000 after a late credit note, issued again later the same month.
    assert.ok(B.typeFigure({ metric: "revenue", period: "2027-03", value: usd(1_325_000), evidence: "Corrected close (sample)" }, "ana").ok);
    const m2 = B.prepare({ period: "2027-03", compare: "previous_period", currency: "USD", sections: SECTIONS }, "ana").id;
    B.submit(m2, "ana");
    B.approve(m2, "omar");
    clock.at = "2027-03-31T10:00:00Z";
    B.issue(m2, "omar");
    // April is prepared but never issued: a draft.
    for (const [m, v] of [["revenue", usd(1_410_000)], ["cash", usd(3_400_000)], ["cash_change", 0]])
        B.typeFigure({ metric: m, period: "2027-04", value: v, evidence: "Draft (sample)" }, "ana");
    B.prepare({ period: "2027-04", compare: "previous_period", currency: "USD", sections: SECTIONS }, "ana");
    // 1. Revenue over the months, as the board sees it: Jan, Feb, Mar (the corrected pack), May, Jun. April is a draft: no point.
    const rev = B.trend("revenue", "bo", "USD");
    assert.deepEqual(rev.map((p) => [p.period, p.value]), [["2027-01", usd(1_200_000)], ["2027-02", usd(1_150_000)], ["2027-03", usd(1_325_000)], ["2027-05", usd(1_380_000)], ["2027-06", usd(1_500_000)]]);
    assert.ok(rev.every((p) => p.typed && !p.estimate), "typed figures stay marked typed on the chart");
    //    The change month to month, as the table shows it: Feb − Jan = 1,150,000 − 1,200,000 = −50,000; Mar − Feb = 1,325,000 − 1,150,000
    //    = 175,000; May − Mar = 1,380,000 − 1,325,000 = 55,000 (April has no point, so May compares with March); Jun − May = 120,000.
    const diffs = rev.slice(1).map((p, i) => p.value - rev[i].value);
    assert.deepEqual(diffs, [usd(-50_000), usd(175_000), usd(55_000), usd(120_000)]);
    //    The bars: the largest value is June's 1,500,000, so June is 100%; January is 1,200,000 × 100 / 1,500,000 = 80%; February
    //    1,150,000 × 100 / 1,500,000 = 76.67 → 77% (rounded once).
    const top = Math.max(...rev.map((p) => p.value));
    assert.deepEqual(rev.map((p) => Math.round(p.value * 100 / top)), [80, 77, 88, 92, 100]);
    // 2. Staff never see a chart; the look is refused and logged. Another currency has no points: nothing is converted.
    assert.deepEqual(B.trend("revenue", "cam", "USD"), []);
    assert.deepEqual([B.log.at(-1).who, B.log.at(-1).what, B.log.at(-1).ok], ["cam", "trend", false]);
    assert.deepEqual(B.trend("revenue", "bo", "EUR"), []);
    // 3. A layout: revenue as bars, cash as a table. The board cannot save one; a figure twice and thirteen figures are refused.
    assert.equal(B.saveLayout({ name: "Board review", items: [{ metric: "revenue", kind: "bars" }] }, "bo").why, "bd_why_role");
    assert.equal(B.saveLayout({ name: "Board review", items: [{ metric: "revenue", kind: "bars" }, { metric: "revenue", kind: "table" }] }, "ana").why, "bd_why_layout_twice");
    assert.equal(B.saveLayout({ name: "All", items: Array.from({ length: 13 }, (_, i) => ({ metric: "revenue", kind: i % 2 ? "bars" : "table" })) }, "ana").why, "bd_why_layout_items");
    assert.equal(B.saveLayout({ name: "Board review", items: [{ metric: "revenue", kind: "pie" }] }, "ana").why, "bd_why_layout_items", "bars or a table only");
    assert.ok(B.saveLayout({ name: "Board review", items: [{ metric: "revenue", kind: "bars" }, { metric: "cash", kind: "table" }] }, "ana").ok);
    //    Saving with the same name replaces it: one layout, now cash first.
    assert.ok(B.saveLayout({ name: "Board review", items: [{ metric: "cash", kind: "table" }, { metric: "revenue", kind: "bars" }] }, "omar").ok);
    assert.equal(B.layouts.length, 1);
    assert.deepEqual(B.layouts[0].items.map((i) => i.metric), ["cash", "revenue"]);
    //    Cash for the board: 3,000,000; 3,100,000; 2,950,000; 3,520,000; 3,610,000 (April a draft again).
    assert.deepEqual(B.trend("cash", "kim", "USD").map((p) => p.value), [3_000_000, 3_100_000, 2_950_000, 3_520_000, 3_610_000].map(usd));
});
test("STA-02 the schedule: on its day each person gets last month's issued pack once; no pack, nothing sent and the setter told once", () => {
    const clock = { at: "2027-02-03T09:00:00Z" };
    const B = new LiveBoard(PEOPLE, () => clock.at);
    issueMonth(B, "2027-06", clock);
    // 1. Who may set a schedule and to whom: only an owner or manager; never staff; days 1 to 28 only.
    assert.equal(B.setSchedule({ day: 5, currency: "USD", to: ["bo"] }, "cam").why, "bd_why_role");
    assert.equal(B.setSchedule({ day: 5, currency: "USD", to: ["bo", "cam"] }, "ana").why, "bd_why_recipients", "staff never get a pack");
    assert.equal(B.setSchedule({ day: 29, currency: "USD", to: ["bo"] }, "ana").why, "bd_why_day", "29 is missing in February");
    assert.equal(B.setSchedule({ day: 0, currency: "USD", to: ["bo"] }, "ana").why, "bd_why_day");
    const s = B.setSchedule({ day: 5, currency: "USD", to: ["bo", "kim", "ana", "bo"] }, "ana");
    assert.ok(s.ok);
    assert.deepEqual(B.schedules[0].to, ["bo", "kim", "ana"], "a person ticked twice gets one message");
    // 2. 4 July: the day has not come. 5 July: June is issued, so three links are queued (bo, kim, ana), each to June's pack.
    assert.deepEqual(B.runSchedules("2027-07-04"), []);
    const july = B.runSchedules("2027-07-05");
    assert.deepEqual(july.map((d) => [d.to, d.period, d.state, d.message]), [["bo", "2027-06", "queued", "board_pack_ready"], ["kim", "2027-06", "queued", "board_pack_ready"], ["ana", "2027-06", "queued", "board_pack_ready"]]);
    assert.ok(july.every((d) => d.pack === B.packs[0].id), "a link to the issued pack, never its figures");
    //    Run again the same month (the 6th, the 20th): nothing new. Exactly 3 messages for June.
    assert.deepEqual(B.runSchedules("2027-07-06"), []);
    assert.deepEqual(B.runSchedules("2027-07-20"), []);
    assert.equal(B.deliveries.filter((d) => d.period === "2027-06").length, 3);
    // 3. Only LynkOmni's servers record what happened to a message; a device may not, and "queued" is the device's own state.
    const d0 = july[0].id;
    assert.equal(B.delivered(d0, "confirmed", "device").why, "bd_why_cloud");
    assert.equal(B.delivered(d0, "queued", "cloud").why, "bd_why_cloud");
    assert.ok(B.delivered(d0, "sent", "cloud").ok);
    assert.ok(B.delivered(d0, "confirmed", "cloud").ok);
    assert.ok(B.delivered(july[1].id, "failed", "cloud").ok);
    assert.deepEqual(B.deliveries.slice(0, 3).map((d) => d.state), ["confirmed", "failed", "queued"]);
    // 4. 5 August: July is only a draft. Nothing goes to the board; the person who set the schedule is told once, on later days never again.
    for (const [m, v] of [["revenue", usd(1_600_000)], ["cash", usd(3_700_000)], ["cash_change", 0]])
        B.typeFigure({ metric: m, period: "2027-07", value: v, evidence: "Draft" }, "ana");
    const draft = B.prepare({ period: "2027-07", compare: "previous_period", currency: "USD", sections: SECTIONS }, "ana").id;
    const aug = B.runSchedules("2027-08-05");
    assert.deepEqual(aug.map((d) => [d.to, d.state, d.pack, d.message]), [["ana", "waiting", null, "board_pack_waiting"]]);
    assert.deepEqual(B.runSchedules("2027-08-06"), []);
    //    Approved and issued on the 9th: the next run sends July's pack to all three, still once each.
    B.submit(draft, "ana");
    B.approve(draft, "omar");
    clock.at = "2027-08-09T10:00:00Z";
    B.issue(draft, "omar");
    assert.deepEqual(B.runSchedules("2027-08-09").map((d) => [d.to, d.period, d.state]), [["bo", "2027-07", "queued"], ["kim", "2027-07", "queued"], ["ana", "2027-07", "queued"]]);
    assert.deepEqual(B.runSchedules("2027-08-10"), []);
    // 5. Stopped by the owner: September sends nothing. In all: 3 (June) + 1 note + 3 (July) = 7 records.
    assert.equal(B.stopSchedule(s.id, "cam").why, "bd_why_role");
    assert.ok(B.stopSchedule(s.id, "omar").ok);
    assert.deepEqual(B.runSchedules("2027-09-05"), []);
    assert.equal(B.deliveries.length, 7);
});
test("STA-02 joined with LynkAcc: the chart's revenue is read from the books at each month's pack, not typed", () => {
    const books = new LiveBooks(PEOPLE.filter((p) => p.role !== "board").map((p) => ({ id: p.id, role: p.role === "owner" ? "owner" : p.role === "manager" ? "manager" : "cashier" })));
    books.now = () => "2027-03-01 09:00";
    assert.ok(books.ownerIn({ date: "2027-01-02", amount: usd(50_000), way: "bank", by: "omar" }).ok);
    // January sales 20,000 + 5,000 = 25,000; February 30,000 (cash sales, no tax).
    for (const [date, net] of [["2027-01-10", 20_000], ["2027-01-20", 5_000], ["2027-02-14", 30_000]])
        assert.ok(books.sale({ date, net: usd(net), taxBp: 0, way: "cash", ref: `S-${date}`, by: "omar" }).ok);
    const clock = { at: "2027-02-03T09:00:00Z" };
    const B = new LiveBoard(PEOPLE, () => clock.at);
    B.join(bdBooksDoor(books, reportFigures));
    for (const month of ["2027-01", "2027-02"]) {
        const id = B.prepare({ period: month, compare: "previous_period", currency: books.gl.entity.currency, sections: ["revenue"] }, "ana").id;
        assert.ok(B.submit(id, "ana").ok, month);
        B.approve(id, "omar");
        clock.at = `${month}-28T10:00:00Z`;
        B.issue(id, "omar");
    }
    const rev = B.trend("revenue", "bo", books.gl.entity.currency);
    assert.deepEqual(rev.map((p) => [p.period, p.value, p.typed]), [["2027-01", usd(25_000), false], ["2027-02", usd(30_000), false]]);
});
