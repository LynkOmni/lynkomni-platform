/** Johnny's task STA-01 (catalog/requirements.v1.json): "Executive reporting", at Microsoft with invented sample figures. A board pack
 *  for November 2026: pipeline, revenue, margin, cash, headcount, service, health and renewals, each figure with its definition and
 *  reconciled to its source (LynkAcc's own profit and loss and balance sheet, LynkCRM's own forecast, LynkHR's own scope, the service
 *  desk's own report, the subscription and renewal lists); any breakdown of people hides groups below 5. Prepared by one person,
 *  approved by another, issued; an issued pack never changes, keeps its parameters and its fingerprint and runs again to show what
 *  changed since. Questions are answered only from the pack. Passes when every figure reconciles to its source and groups below 5 are
 *  hidden. Proves ANL-001 and LynkStat's door to GL-016. Every expected figure is worked out by hand beside it (TST-001). Amounts in
 *  US cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBoard, bdBooksDoor, bdCrmDoor, bdHrDoor, bdServiceDoor, bdSuccessDoor, bdHideSmall, bdHash, BD_METRICS } from "../src/boardlive.js";
import { LiveBooks } from "../src/acclive.js";
import { reportFigures } from "../src/glreport.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveDeals } from "../src/deallive.js";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveService, sampleCalendar } from "../src/servicelive.js";
import { LiveSuccess } from "../src/successlive.js";
const usd = (d) => d * 100;
const PEOPLE = [{ id: "johnny", role: "owner" }, { id: "ana", role: "manager" }, { id: "cam", role: "staff" }, { id: "bo", role: "board" }];
const fig = (figs, m) => figs.find((f) => f.metric === m);
const NAMES = { revenue: "revenue", cost_of_sales: "cost of sales", gross_margin: "gross margin", headcount: "headcount", revenue_per_head: "revenue per head" };
test("STA-01 on its own: typed figures with evidence, approval by another person, the board reads issued packs only, measures, questions and running it again", () => {
    const clock = { at: "2026-12-03T09:00:00Z" };
    const B = new LiveBoard(PEOPLE, () => clock.at);
    const pack = { period: "2026-11", compare: "previous_period", currency: "USD", sections: ["revenue", "margin", "cash", "headcount"] };
    // 1. Staff never prepare a pack; the refusal is logged.
    assert.equal(B.prepare(pack, "cam").why, "bd_why_role");
    assert.deepEqual(B.log.at(-1), { n: 1, at: clock.at, who: "cam", what: "prepare", ref: "2026-11", ok: false });
    // 2. With no service joined every figure is typed by an owner or manager, with its evidence. Nothing typed yet: nothing to submit.
    const id = B.prepare(pack, "ana").id;
    assert.equal(B.pack(id).figures.length, 9, "revenue 1 + margin 5 + cash 2 + headcount 1");
    assert.equal(B.submit(id, "ana").why, "bd_why_missing");
    assert.equal(B.typeFigure({ metric: "revenue", period: "2026-11", value: usd(1_250_000), evidence: "" }, "ana").why, "bd_why_evidence");
    assert.equal(B.typeFigure({ metric: "revenue", period: "2026-11", value: usd(1_250_000), evidence: "Ledger close" }, "cam").why, "bd_why_role");
    assert.equal(B.typeFigure({ metric: "headcount", period: "2026-11", value: -1, evidence: "HR list" }, "ana").why, "bd_why_value");
    const typed = [
        ["revenue", usd(1_250_000), "Ledger close, November (sample)"], ["cost_of_sales", usd(500_000), "Ledger close"],
        // 1,250,000 − 500,000 = 750,000; 750,000 / 1,250,000 = 0.6000 = 6,000 basis points
        ["gross_margin", usd(750_000), "Ledger close"], ["gross_margin_bp", 6000, "Ledger close"],
        ["operating_expenses", usd(400_000), "Ledger close"], ["net_profit", usd(350_000), "750,000 − 400,000"],
        ["cash", usd(2_000_000), "Bank statements 30 Nov"], ["cash_change", usd(150_000), "Bank statements"], ["headcount", 42, "HR list 30 Nov"]
    ];
    for (const [m, v, e] of typed)
        assert.ok(B.typeFigure({ metric: m, period: "2026-11", value: v, evidence: e }, "ana").ok, m);
    //    Only the person who prepared a draft reads it again.
    assert.equal(B.refresh(id, "johnny").why, "bd_why_preparer");
    assert.ok(B.refresh(id, "ana").ok);
    const p = B.pack(id);
    assert.ok(p.figures.every((f) => f.source === "typed" && f.typed && f.agrees), "typed figures say so, with who typed them and the evidence");
    assert.equal(fig(p.figures, "revenue").typed.by, "ana");
    // 3. An own measure: revenue per head = revenue / headcount = 125,000,000 / 42 = 2,976,190.476... → 2,976,190 (half away from zero:
    //    42 × 2,976,190 = 124,999,980, 20 left, 20/42 < 1/2). A measure is a formula of the pack's figures, never code.
    assert.equal(B.addMeasure({ name: "revenue_per_head", formula: "revenue / headcount", unit: "money" }, "cam").why, "bd_why_role");
    assert.equal(B.addMeasure({ name: "x", formula: "revenue / salaries", unit: "money" }, "ana").why, "bd_why_formula", "only the pack's figures");
    assert.equal(B.addMeasure({ name: "x", formula: "alert(1)", unit: "money" }, "ana").why, "bd_why_formula");
    assert.equal(B.addMeasure({ name: "revenue", formula: "revenue", unit: "money" }, "ana").why, "bd_why_name");
    assert.ok(B.addMeasure({ name: "revenue_per_head", formula: "revenue / headcount", unit: "money" }, "ana").ok);
    //    A check the owner keeps: revenue − cost of sales − gross margin = 125,000,000 − 50,000,000 − 75,000,000 = 0.
    assert.ok(B.addMeasure({ name: "margin_check", formula: "revenue - cost_of_sales - gross_margin", unit: "money" }, "ana").ok);
    assert.ok(B.refresh(id, "ana").ok);
    assert.deepEqual(B.pack(id).measures.map((m) => [m.name, m.value]), [["revenue_per_head", 2_976_190], ["margin_check", 0]]);
    // 4. Ana submits; she cannot approve her own pack; staff cannot; Johnny approves and issues.
    assert.ok(B.submit(id, "ana").ok);
    assert.equal(B.approve(id, "ana").why, "bd_why_own");
    assert.equal(B.approve(id, "cam").why, "bd_why_role");
    assert.ok(B.approve(id, "johnny").ok);
    assert.ok(B.issue(id, "johnny").ok);
    const issued = B.pack(id);
    assert.equal(issued.state, "issued");
    assert.match(issued.hash, /^[0-9a-f]{64}$/);
    assert.equal(issued.hash, bdHash(issued));
    assert.deepEqual(issued.history.map((h) => [h.state, h.by]), [["draft", "ana"], ["in_review", "ana"], ["approved", "johnny"], ["issued", "johnny"]]);
    assert.throws(() => { issued.figures[0].value = 1; }, "an issued pack never changes");
    assert.equal(B.sendBack(id, "johnny", "late invoice").why, "bd_why_state");
    // 5. Who reads it: the board reads issued packs only; staff never; every look is logged, refusals included.
    assert.ok(B.view(id, "bo"));
    assert.equal(B.view(id, "cam"), null);
    const dec = B.prepare({ ...pack, period: "2026-12" }, "johnny").id;
    assert.equal(B.view(dec, "bo"), null, "the board never reads a draft");
    assert.deepEqual(B.log.filter((l) => l.what === "view").map((l) => [l.who, l.ok]), [["bo", true], ["cam", false], ["bo", false]]);
    //    December compares with the November pack issued for the earlier month: typed figures come from the pack, never made up.
    assert.equal(fig(B.pack(dec).figures, "revenue").compare, usd(1_250_000));
    assert.equal(fig(B.pack(dec).figures, "revenue").value, null, "December has nothing typed yet");
    // 6. Questions are answered only from the pack, in the reader's own words for each figure.
    const a = B.ask(id, "bo", "What was revenue in 2026-11?", NAMES);
    assert.deepEqual([a.ok, a.metric, a.value, a.unit, a.typed, a.source], [true, "revenue", usd(1_250_000), "money", true, "typed"]);
    assert.equal(B.ask(id, "bo", "Quel est le chiffre d'affaires ?", { revenue: "chiffre d'affaires" }).value, usd(1_250_000), "the names are the reader's own words");
    assert.equal(B.ask(id, "bo", "And the revenue per head?", NAMES).value, 2_976_190, "the longest name found wins: revenue per head, not revenue");
    const no = B.ask(id, "bo", "How many people are on parental leave?", NAMES);
    assert.equal(no.why, "bd_why_not_held");
    assert.ok(no.holds.includes("headcount"), "it says what the pack holds instead");
    assert.equal(B.ask(id, "cam", "revenue", NAMES).why, "bd_why_role");
    assert.equal(B.ask(id, "bo", "revenue in 2025-11", NAMES).why, "bd_why_no_pack", "never a month the reader has no pack for");
    // 7. Running the issued pack again: unchanged, then a corrected revenue is typed (a late invoice of 1,000.00).
    assert.deepEqual(B.reproduce(id, "johnny"), { ok: true, same: true, hash: issued.hash, rows: [] });
    assert.ok(B.typeFigure({ metric: "revenue", period: "2026-11", value: usd(1_251_000), evidence: "Late invoice found 2 Dec (sample)" }, "ana").ok);
    const again = B.reproduce(id, "johnny");
    assert.equal(again.same, false);
    assert.deepEqual(again.rows, [{ metric: "revenue", issued: usd(1_250_000), now: usd(1_251_000), diff: usd(1_000) }]);
    assert.equal(fig(issued.figures, "revenue").value, usd(1_250_000), "the issued pack keeps what it said");
    assert.equal(B.typed.filter((t) => t.metric === "revenue").length, 2, "the older typed figure is kept");
});
test("STA-01 joined: LynkAcc, LynkCRM and LynkHR read at the moment of preparing, each figure agreeing to the source's own report", () => {
    const day = { d: "2026-12-04" };
    // LynkAcc: Johnny types, Ana approves each journal.
    const books = new LiveBooks([{ id: "johnny", role: "owner" }, { id: "ana", role: "manager" }]);
    books.now = () => `${day.d} 10:00`;
    const post = (date, lines, ref) => {
        const s = books.sendKeyed({ date, lines, ref, by: "johnny" });
        assert.ok(s.ok, s.why ?? "");
        const a = books.approvePending(s.id, "ana");
        assert.ok(a.ok, a.why ?? "");
    };
    post("2026-10-15", [["1020", usd(5_000), 0], ["3000", 0, usd(5_000)]], "Capital (sample)");
    post("2026-10-20", [["1020", usd(2_000), 0], ["4000", 0, usd(2_000)]], "October sale");
    post("2026-11-05", [["1160", usd(10_000), 0], ["4000", 0, usd(10_000)]], "Licence sale");
    post("2026-11-05", [["5000", usd(4_000), 0], ["1200", 0, usd(4_000)]], "Cost of the licences");
    post("2026-11-10", [["6000", usd(1_200), 0], ["1020", 0, usd(1_200)]], "Rent");
    post("2026-11-12", [["4050", usd(500), 0], ["1160", 0, usd(500)]], "Return");
    post("2026-11-20", [["1020", usd(6_000), 0], ["1160", 0, usd(6_000)]], "Customer paid");
    post("2026-11-25", [["1020", usd(100), 0], ["4510", 0, usd(100)]], "Interest");
    post("2026-11-30", [["1020", usd(3_000), 0], ["4020", 0, usd(3_000)]], "Subscriptions");
    // LynkAcc's own profit and loss for November takes the return off (a contra account) and leaves the year-end close out:
    // income 1,000,000 + 300,000 − 50,000 + 10,000 = 1,260,000; costs 400,000 + 120,000 = 520,000; profit 740,000.
    const pl = reportFigures(books, { report: "profit_and_loss", from: "2026-11-01", to: "2026-11-30", compare: "none", ledger: "", account: "" });
    assert.equal(pl.total, usd(7_400));
    // LynkCRM: four deals. Contoso qualified 400,000.00 and Fabrikam proposal 600,000.00 in dollars, Adatum 1,000,000.00 in euros
    // (new), Northwind won.
    const crm = new LiveCRM([{ id: "johnny", role: "owner" }], () => day.d), D = new LiveDeals(crm, [{ id: "johnny", role: "owner", team: "sales" }]);
    assert.ok(D.savePipeline({ id: "P1", name: "Enterprise", chances: {}, exit: {}, playbook: {} }, "johnny").ok);
    const deal = (name, amount, currency, to) => {
        const acc = crm.addAccount({ name: `${name} (sample)`, country: "US" }, "johnny").id;
        const n = Number(D.open({ name: `${name} platform`, account: acc, pipeline: "P1", amount, currency, close: "2027-03-31", owner: "johnny" }, "johnny").id);
        for (const s of to)
            assert.ok(D.move(n, s, "johnny", s === "won" ? { reason: "price" } : undefined).ok, s);
    };
    deal("Contoso", usd(400_000), "USD", ["qualified"]);
    deal("Fabrikam", usd(600_000), "USD", ["qualified", "proposal"]);
    deal("Adatum", usd(1_000_000), "EUR", []);
    deal("Northwind", usd(250_000), "USD", ["qualified", "proposal", "won"]);
    // LynkHR: Engineering 12, Sales 6, Finance 5, Legal 3 people, all from 1 January 2026: 26 in all.
    const W = new LiveWorkforce(() => "2025-12-15");
    W.users = [{ id: "owner", role: "owner" }];
    assert.ok(W.addUnit({ id: "MS", name: "Microsoft (sample)", kind: "company", parent: null }, "owner").ok);
    for (const [u, name, n] of [["ENG", "Engineering", 12], ["SAL", "Sales", 6], ["FIN", "Finance", 5], ["LEG", "Legal", 3]]) {
        assert.ok(W.addUnit({ id: u, name, kind: "department", parent: "MS" }, "owner").ok);
        for (let k = 1; k <= n; k++) {
            assert.ok(W.addPosition({ id: `${u}-${k}`, title: "Engineer", unit: u, reportsTo: null, budget: 9_000_000, currency: "USD" }, "owner").ok);
            assert.ok(W.hire({ ref: `E-${u}-${k}`, name: `Sample ${name} ${k}`, kind: "permanent", day: "2026-01-01", position: `${u}-${k}`, country: "US" }, "owner").ok);
        }
    }
    const clock = { at: "2026-12-04T09:00:00Z" };
    const B = new LiveBoard(PEOPLE, () => clock.at);
    B.join(bdBooksDoor(books, reportFigures));
    B.join(bdCrmDoor(D, "johnny"));
    B.join(bdHrDoor(W, "owner"));
    const id = B.prepare({ period: "2026-11", compare: "previous_period", currency: "USD", sections: ["pipeline", "revenue", "margin", "cash", "headcount"] }, "ana").id;
    const p = B.pack(id), f = (m) => fig(p.figures, m);
    // Every figure agrees to its source's own report and its parts add up to it.
    assert.ok(p.figures.every((x) => x.agrees && (x.diff === null || x.diff === 0)), JSON.stringify(p.figures.filter((x) => !x.agrees)));
    // Revenue: 10,000.00 + 3,000.00 − 500.00 = 12,500.00 (the interest is other income, below the margin).
    assert.equal(f("revenue").value, usd(12_500));
    assert.equal(f("revenue").check, usd(12_500));
    assert.deepEqual(f("revenue").rows, [{ group: "4000", value: usd(10_000) }, { group: "4020", value: usd(3_000) }, { group: "4050", value: -usd(500) }]);
    assert.equal(f("cost_of_sales").value, usd(4_000));
    assert.equal(f("gross_margin").value, usd(8_500)); // 12,500 − 4,000
    assert.equal(f("gross_margin_bp").value, 6800); // 8,500 / 12,500 = 0.68
    assert.equal(f("operating_expenses").value, usd(1_200));
    assert.equal(f("net_profit").value, usd(7_400)); // 12,500 + 100 − 4,000 − 1,200, the same as LynkAcc's report
    // Cash at 30 November: 5,000 + 2,000 (October) − 1,200 + 6,000 + 100 + 3,000 = 14,900.00; at 31 October 7,000.00; change 7,900.00.
    assert.equal(f("cash").value, usd(14_900));
    assert.equal(f("cash_change").value, usd(7_900));
    // Compared with October, worked out again from the books: revenue 2,000.00, margin 100% (10,000 basis points).
    assert.equal(f("revenue").compare, usd(2_000));
    assert.equal(f("gross_margin_bp").compare, 10000);
    assert.equal(f("cash_change").compare, usd(7_000));
    // Pipeline: open dollar deals 400,000 + 600,000 = 1,000,000.00; weighted 30% × 400,000 + 60% × 600,000 = 120,000 + 360,000 =
    // 480,000.00, always labelled an estimate; the euro deal is listed apart, never converted; three deals open (the won one is not).
    assert.equal(f("pipeline_open").value, usd(1_000_000));
    assert.equal(f("pipeline_open").check, usd(1_000_000));
    assert.deepEqual(f("pipeline_open").other, [{ currency: "EUR", value: usd(1_000_000) }]);
    assert.equal(f("pipeline_weighted").value, usd(480_000));
    assert.ok(f("pipeline_weighted").estimate);
    assert.equal(f("deals_open").value, 3);
    assert.equal(f("deals_open").check, 3);
    // Headcount 26, agreeing to the owner's scope in LynkHR. Legal (3) is below 5 and hidden; it is the only one hidden, so the next
    // smallest, Finance (5), is hidden too: 26 − 12 − 6 would otherwise give Legal away. The parts still add up to 26.
    assert.equal(f("headcount").value, 26);
    assert.equal(f("headcount").check, 26);
    assert.equal(f("headcount").parts, 26);
    assert.deepEqual(f("headcount").rows, [{ group: "Engineering", value: 12 }, { group: "Finance", value: null, hidden: true }, { group: "Legal", value: null, hidden: true }, { group: "Sales", value: 6 }]);
    // In euros the books are never converted: each LynkAcc figure is held apart in dollars.
    const eur = B.prepare({ period: "2026-11", compare: "previous_period", currency: "EUR", sections: ["revenue"] }, "ana").id;
    assert.deepEqual([fig(B.pack(eur).figures, "revenue").value, fig(B.pack(eur).figures, "revenue").other], [null, [{ currency: "USD", value: usd(12_500) }]]);
    // Approved by Johnny (not the preparer) and issued.
    assert.ok(B.submit(id, "ana").ok);
    assert.ok(B.approve(id, "johnny").ok);
    assert.ok(B.issue(id, "johnny").ok);
    assert.deepEqual(B.reproduce(id, "bo").rows, [], "nothing changed yet");
    // A late bill of 300.00 rent is posted on 28 November after the pack was issued. Running it again shows exactly what moved:
    // expenses +300.00, profit −300.00, cash −300.00 and its change −300.00; revenue, margin, pipeline and headcount stay.
    post("2026-11-28", [["6000", usd(300), 0], ["1020", 0, usd(300)]], "Late rent bill");
    const again = B.reproduce(id, "bo");
    assert.equal(again.same, false);
    assert.deepEqual(again.rows.map((r) => [r.metric, r.diff]), [["operating_expenses", usd(300)], ["net_profit", -usd(300)], ["cash", -usd(300)], ["cash_change", -usd(300)]]);
    assert.equal(fig(B.pack(id).figures, "net_profit").value, usd(7_400), "the issued pack keeps what it said");
    // The board asks a question: answered from the pack with the comparison and the change (12,500 − 2,000 = 10,500).
    const a = B.ask(id, "bo", "revenue?", NAMES);
    assert.deepEqual([a.value, a.compare, a.change, a.source], [usd(12_500), usd(2_000), usd(10_500), "lynkacc"]);
});
test("STA-01 joined: the service desk and customer success, and hiding small groups", () => {
    // The service desk: three cases opened in November; one answered within its target, one past it, one solved.
    const inbox = new LiveInbox(), S = new LiveService(inbox, { ask: (c) => `srv-${c}` }), cal = sampleCalendar();
    S.calendars = [cal];
    S.addAgent({ id: "ana", name: "ana", role: "agent", skills: ["billing"], langs: ["en"], entitlements: ["standard"], online: true, calendar: cal.id, team: "t1" });
    S.addCategory({ id: "billing", skills: ["billing"], rootCause: false });
    S.addCustomer({ id: "c1", org: "contoso", entitlement: "standard", calendar: cal.id });
    const T = (d, h) => Date.UTC(2026, 10, d, h) / 60_000;
    const open = (at) => { const conv = inbox.open("email", "c1", "contoso", "en", "Sample", at).id; inbox.fromCustomer(conv, "Help (sample)", at); return S.open({ conv, category: "billing", priority: "normal", severity: "sev3", at }).id; };
    const a1 = open(T(2, 10));
    S.answer(a1, "ana", "public", "On it (sample).", T(2, 11)); // Monday: answered after 60 business minutes
    const a2 = open(T(3, 10));
    S.answer(a2, "ana", "public", "On it (sample).", T(5, 10)); // two days later: past the 240-minute target
    const a3 = open(T(4, 10));
    S.answer(a3, "ana", "public", "Done (sample).", T(4, 10));
    S.solve(a3, "ana", T(4, 12));
    // LynkCRM's customer success: three subscriptions ending within 90 days of 30 November; one red, one amber, one green.
    const C = new LiveSuccess(() => "2026-11-30");
    C.users = [{ id: "csm", role: "csm" }];
    const sub = (account, seats) => C.addSubscription({ account, billTo: "x", start: "2026-01-15", months: 12, seats, unit: usd(300) }, "csm").id;
    const red = sub("Contoso (sample)", 100), amber = sub("Fabrikam (sample)", 50), green = sub("Adatum (sample)", 20);
    // Red: usage under 50% (0 points × 30%), 2 urgent cases (20 × 20%), 31 days overdue (0 × 20%), engagement and onboarding full
    // (100 × 15% each): 0 + 4 + 0 + 15 + 15 = 34. Amber: usage 60% (40 × 30% = 12), 1 urgent (60 × 20% = 12), 30 days overdue
    // (60 × 20% = 12), 15 + 15: 66. Green: no inputs, every factor full: 100.
    assert.ok(C.setInputs(red, { activeSeats: 40, urgentCases: 2, overdueDays: 31 }, "csm").ok);
    assert.ok(C.setInputs(amber, { activeSeats: 30, urgentCases: 1, overdueDays: 30 }, "csm").ok);
    assert.deepEqual([C.health(red, "2026-11-30").score, C.health(amber, "2026-11-30").score, C.health(green, "2026-11-30").score], [34, 66, 100]);
    //    The daily run on 30 November opens the three renewals (each ends 14 January 2027, 45 days ahead, inside the 90-day lead).
    assert.equal(C.run("2026-11-30").length, 3);
    const B = new LiveBoard(PEOPLE, () => "2026-12-04T09:00:00Z");
    B.join(bdServiceDoor(S));
    B.join(bdSuccessDoor(C));
    const id = B.prepare({ period: "2026-11", compare: "previous_period", currency: "USD", sections: ["service", "health", "renewals"] }, "ana").id;
    const p = B.pack(id), f = (m) => fig(p.figures, m);
    assert.ok(p.figures.every((x) => x.agrees), JSON.stringify(p.figures.filter((x) => !x.agrees)));
    // Two cases open at the end of November (the third solved); first answers: two met, one missed: 2 / 3 = 0.66666... = 6,667 basis
    // points (half away from zero), the same in the desk's own report.
    assert.equal(f("cases_open").value, 2);
    assert.equal(f("cases_open").check, 2);
    assert.equal(f("first_reply_met_bp").value, 6667);
    assert.equal(f("first_reply_met_bp").check, 6667);
    // One account at risk (red); the parts green 1, amber 1, red 1 add up to the 3 active subscriptions.
    assert.equal(f("accounts_at_risk").value, 1);
    assert.deepEqual(f("accounts_at_risk").rows.map((r) => [r.group, r.value]), [["green", 1], ["amber", 1], ["red", 1]]);
    assert.equal(f("accounts_at_risk").whole, 3);
    // Renewals due: 100 × 300.00 + 50 × 300.00 + 20 × 300.00 = 30,000 + 15,000 + 6,000 = 51,000.00, agreeing to the subscriptions.
    // At risk: the red one may churn (30,000.00); Fabrikam uses 30 of 50 seats (60%, under 80%): contraction of 20 × 300.00 = 6,000.00;
    // Contoso uses 40 of 100 (40%): contraction 60 × 300.00 = 18,000.00 as well. 30,000 + 6,000 + 18,000 = 54,000.00.
    assert.equal(f("renewals_due").value, usd(51_000));
    assert.equal(f("renewals_due").whole, usd(51_000));
    assert.equal(f("renewals_at_risk").value, usd(54_000));
    assert.deepEqual(Object.fromEntries(f("renewals_at_risk").rows.map((r) => [r.group, r.value])), { contraction: usd(24_000), churn: usd(30_000) });
    // Hiding small groups: two below 5 are hidden on their own; one below 5 takes the next smallest with it; none below 5 hides none.
    assert.deepEqual(bdHideSmall([{ group: "A", value: 4 }, { group: "B", value: 3 }, { group: "C", value: 9 }]).map((r) => !!r.hidden), [true, true, false]);
    assert.deepEqual(bdHideSmall([{ group: "A", value: 7 }, { group: "B", value: 2 }, { group: "C", value: 9 }]).map((r) => !!r.hidden), [true, true, false]);
    assert.deepEqual(bdHideSmall([{ group: "A", value: 5 }, { group: "B", value: 6 }]).map((r) => !!r.hidden), [false, false]);
    // Every metric of the register is reached by one of the doors.
    assert.equal(BD_METRICS.length, 17);
});
