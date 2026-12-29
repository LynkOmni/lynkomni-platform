/** LynkProj's demand, scenarios, sprints in the plan and the risk forecast (section 6 leader gaps). Invented sample people and
 *  figures; every expected figure is worked out by hand beside it. Amounts in US cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LivePortfolio, PfList } from "../src/portlive.js";
import { LiveDemand, dmScore } from "../src/demandlive.js";
const STATUS = "2027-03-05";
function setUp() {
    const people = new PfList();
    people.list = [["u-own", "Satya (sample)"], ["u-pfm", "Johnny (sample)"], ["u-pm", "Priya (sample)"], ["u-fin", "Femi (sample)"], ["u-ana", "Ana (sample)"]].map(([id, name]) => ({ id: id, name: name }));
    const P = new LivePortfolio({ today: STATUS, people, base: "2027-03-01" });
    P.setRole("u-own", "owner", "u-own");
    for (const [p, r] of [["u-pfm", "portfolio_manager"], ["u-pm", "project_manager"], ["u-fin", "finance"], ["u-ana", "team_member"]])
        P.setRole(p, r, "u-own");
    const pf = P.addPortfolio("Growth (sample)", "u-pfm", "u-pfm").id;
    return { P, D: new LiveDemand(P), pf };
}
test("demand: weighted scores, averaged across scorers, never by the asker", () => {
    // value 5 x 3500 + fit 4 x 2500 + urgency 3 x 2000 + risk (5 - 1) x 2000 = 41500, over 5 = 8300
    assert.equal(dmScore({ value: 5, fit: 4, urgency: 3, risk: 1 }), 8300);
    // 4 x 3500 + 4 x 2500 + 2 x 2000 + 3 x 2000 = 34000, over 5 = 6800
    assert.equal(dmScore({ value: 4, fit: 4, urgency: 2, risk: 2 }), 6800);
    const { D, pf } = setUp();
    const a = D.ask({ code: "NEW-1", title: "New shop (sample)", portfolio: pf, cost: 5_000_000, days: 40 }, "u-pm").id;
    assert.equal(D.scoreIt(a, { value: 5, fit: 4, urgency: 3, risk: 1 }, "u-pm").why, "dm_why_own_request");
    assert.equal(D.scoreIt(a, { value: 9, fit: 4, urgency: 3, risk: 1 }, "u-pfm").why, "dm_why_scale");
    assert.equal(D.scoreIt(a, { value: 5, fit: 4, urgency: 3, risk: 1 }, "u-pfm").value, 8300);
    assert.equal(D.scoreIt(a, { value: 4, fit: 4, urgency: 2, risk: 2 }, "u-fin").value, 7550); // (8300 + 6800) / 2
    assert.equal(D.scoreIt(a, { value: 4, fit: 4, urgency: 2, risk: 2 }, "u-ana").why, "role");
});
test("demand: only a decider who did not ask approves, which opens the project as proposed; a rejection needs a reason", () => {
    const { P, D, pf } = setUp();
    const a = D.ask({ code: "NEW-1", title: "New shop (sample)", portfolio: pf, cost: 5_000_000, days: 40 }, "u-pfm").id;
    assert.equal(D.approve(a, { pm: "u-pm", start: STATUS }, "u-own").why, "dm_why_not_scored");
    D.scoreIt(a, { value: 3, fit: 3, urgency: 3, risk: 3 }, "u-fin");
    assert.equal(D.approve(a, { pm: "u-pm", start: STATUS }, "u-pfm").why, "dm_why_own_request");
    assert.equal(D.approve(a, { pm: "u-pm", start: STATUS }, "u-fin").why, "role");
    const r = D.approve(a, { pm: "u-pm", start: STATUS }, "u-own");
    assert.equal(r.ok, true);
    assert.equal(P.project(r.id).state, "proposed");
    assert.equal(P.project("NEW-1").name, "New shop (sample)");
    const b = D.ask({ code: "NEW-2", title: "Kiosk (sample)", portfolio: pf, cost: 1_000_000, days: 10 }, "u-pm").id;
    assert.equal(D.reject(b, " ", "u-own").why, "reason");
    assert.equal(D.reject(b, "Not this year", "u-own").ok, true);
    const c = D.ask({ code: "NEW-3", title: "App (sample)", portfolio: pf, cost: 1_000_000, days: 10 }, "u-pm").id;
    assert.equal(D.withdraw(c, "u-own").why, "dm_why_asker_only");
    assert.equal(D.withdraw(c, "u-pm").ok, true);
});
test("scenarios: totals, the labelled suggestion by score for each unit of cost, and applying by the same rules", () => {
    const { P, D, pf } = setUp();
    const mk = (code, cost, s) => {
        const id = D.ask({ code, title: code, portfolio: pf, cost, days: 20 }, "u-pm").id;
        D.scoreIt(id, s, "u-fin");
        return id;
    };
    const A = mk("A", 5_000_000, { value: 5, fit: 4, urgency: 3, risk: 1 }); // 8300
    const B = mk("B", 3_000_000, { value: 3, fit: 3, urgency: 3, risk: 3 }); // (10500 + 7500 + 6000 + 4000) / 5 = 5600
    const C = mk("C", 4_000_000, { value: 4, fit: 4, urgency: 2, risk: 2 }); // 6800
    // per unit of cost: A 8300 / 50000 = 0.166, B 5600 / 30000 = 0.1867, C 6800 / 40000 = 0.17 -> B, C, A.
    // Budget 80,000.00: B (30,000) + C (40,000) = 70,000; A would make 120,000.
    assert.deepEqual(D.suggest(8_000_000, 0), [B, C]);
    // With 30 working days only B fits (20), C would make 40.
    assert.deepEqual(D.suggest(8_000_000, 30), [B]);
    const s = D.addScenario({ name: "Plan 1", budget: 8_000_000, days: 60, picks: [A, C] }, "u-pfm").id;
    const t = D.totals(D.scenario(s));
    assert.deepEqual([t.cost, t.days, t.score, t.fits, t.over], [9_000_000, 40, 15100, false, 1_000_000]);
    assert.equal(D.apply(s, { pm: "u-pm", start: STATUS }, "u-pfm").why, "dm_why_not_fit");
    const s2 = D.addScenario({ name: "Plan 2", budget: 8_000_000, days: 60, picks: [B, C] }, "u-pfm").id;
    const ap = D.apply(s2, { pm: "u-pm", start: STATUS }, "u-pfm");
    assert.deepEqual(ap.done, [B, C]);
    assert.equal(P.projects.length, 2);
    assert.equal(D.request(A).state, "scored");
});
test("sprints count in earned value through units; unfinished items go back; velocity", () => {
    const { P, D, pf } = setUp();
    const pj = P.addProject({ code: "APP", name: "App (sample)", portfolio: pf, pm: "u-pm", start: STATUS }, "u-pfm").id;
    assert.equal(P.addWbs(pj, "1", "Build", "units", "u-pm").ok, true);
    assert.equal(P.addWbs(pj, "2", "Launch", "percent", "u-pm").ok, true);
    assert.equal(D.addSprint({ project: pj, wbs: "2", name: "S0", start: STATUS, days: 10 }, "u-pm").why, "dm_why_units");
    assert.equal(D.addItem({ project: pj, wbs: "1", title: "Sign in", points: 4 }, "u-pm").why, "dm_why_points");
    const i5 = D.addItem({ project: pj, wbs: "1", title: "Sign in", points: 5 }, "u-ana").id;
    const i3 = D.addItem({ project: pj, wbs: "1", title: "Search", points: 3 }, "u-ana").id;
    const i8 = D.addItem({ project: pj, wbs: "1", title: "Pay", points: 8 }, "u-ana").id;
    const s1 = D.addSprint({ project: pj, wbs: "1", name: "S1", start: STATUS, days: 10 }, "u-pm").id;
    assert.equal(D.addSprint({ project: pj, wbs: "1", name: "S9", start: STATUS, days: 31 }, "u-pm").why, "days");
    D.plan(i5, s1, "u-pm");
    D.plan(i3, s1, "u-pm");
    assert.equal(D.start(s1, "u-pm").ok, true);
    // burndown ideal line from 8 points to nothing over 10 days: day 5 is 8 - 4 = 4
    assert.equal(D.burndown(s1).planned[5], 4);
    D.finishItem(i5, "u-ana");
    assert.equal(D.close(s1, "u-pm").value, 5);
    // units 5 done of 16 in the backlog: 5 x 10000 / 16 = 3125 basis points
    assert.equal(P.progressBp(P.el(pj, "1")), 3125);
    assert.equal(D.items.find((i) => i.id === i3).sprint, null);
    const s2 = D.addSprint({ project: pj, wbs: "1", name: "S2", start: "2027-03-19", days: 10 }, "u-pm").id;
    D.plan(i3, s2, "u-pm");
    D.plan(i8, s2, "u-pm");
    D.start(s2, "u-pm");
    D.finishItem(i3, "u-ana");
    D.finishItem(i8, "u-ana");
    assert.equal(D.close(s2, "u-pm").value, 11);
    assert.equal(P.progressBp(P.el(pj, "1")), 10000);
    assert.deepEqual(D.velocity(pj, "1"), [5, 11]);
});
test("risk forecast: named signals add up with their points; the summary is a draft", () => {
    const { P, D, pf } = setUp();
    const pj = P.addProject({ code: "OPS", name: "Ops (sample)", portfolio: pf, pm: "u-pm", start: "2027-03-01" }, "u-pfm").id;
    assert.equal(D.risk(pj, STATUS).level, "low");
    assert.equal(D.risk(pj, STATUS).points, 0);
    P.addWbs(pj, "1", "Work", "units", "u-pm");
    assert.equal(P.prepareBudget(pj, [{ wbs: "1", kind: "labour", amount: 10_000_000 }], "u-pm").ok, true);
    assert.equal(P.approveBudget(pj, "u-fin").ok, true);
    const i = D.addItem({ project: pj, wbs: "1", title: "Part", points: 5 }, "u-pm").id;
    D.addItem({ project: pj, wbs: "1", title: "Rest", points: 3 }, "u-pm");
    const s = D.addSprint({ project: pj, wbs: "1", name: "S1", start: "2027-03-01", days: 5 }, "u-pm").id;
    D.plan(i, s, "u-pm");
    D.start(s, "u-pm");
    D.finishItem(i, "u-pm");
    D.close(s, "u-pm");
    const c = P.addCost({ project: pj, wbs: "1", source: "expense", day: "2027-03-03", amount: 15_000_000, text: "Contractors (sample)" }, "u-pm").id;
    assert.equal(P.approveActual(c, "u-fin").ok, true);
    assert.equal(P.commit({ project: pj, wbs: "1", kind: "purchase_order", supplier: "Supplier (sample)", amount: 1_000_000 }, "u-fin").ok, true);
    // EV = 100,000.00 x 5/8 = 62,500.00; AC 150,000.00; CPI 62500 / 150000 = 4167 bp, below red: 35.
    // Over budget by 50,000.00: 20. Committed 10,000.00 with nothing left: 15. SPI has no planned value. 35 + 20 + 15 = 70, high.
    const r = D.risk(pj, STATUS);
    assert.deepEqual(r.reasons.map((x) => [x.key, x.points]), [["cpi", 35], ["over_budget", 20], ["commitments_over", 15]]);
    assert.equal(r.points, 70);
    assert.equal(r.level, "high");
    const sum = D.summary(pj, STATUS).map((l) => l.key);
    assert.deepEqual(sum.slice(0, 2), ["dm_sum_head", "dm_sum_rag_red"]);
    assert.ok(sum.includes("dm_sum_risk_high"));
    assert.equal(D.summary(pj, STATUS).find((l) => l.key === "dm_sum_progress").vars.pct, "62");
});
test("the four pages draw from the sample and their buttons work", async () => {
    const { PortView } = await import("../src/portview.js");
    const { DemandView, DEMAND_PAGES } = await import("../src/demandview.js");
    const t = (k, v) => (v ? `${k}(${Object.values(v).join(",")})` : k);
    const port = new PortView({ t, money: (n) => `$${n}`, icon: () => "", today: "2027-03-05" });
    const dv = new DemandView({ t, money: (n) => `$${n}`, icon: () => "", today: "2027-03-05", port: () => port });
    assert.match(dv.draw("pj_intake"), /wf_load_sample/);
    dv.act("wk:dm:sample");
    for (const pg of DEMAND_PAGES) {
        const h = dv.draw(pg);
        assert.match(h, new RegExp(`wk_page_${pg}`));
        assert.doesNotMatch(h, /undefined|NaN/);
    }
    const D = dv.Dm;
    assert.equal(D.requests.length, 4);
    assert.equal(D.scenarios.length, 1);
    assert.ok(D.sprints.some((s) => s.state === "open"));
    // As Johnny (portfolio manager), suggest within a budget and save it.
    dv.input("wk:dm:who", "po-pfm");
    dv.input("wk:dm:f:budget", "70000");
    dv.input("wk:dm:f:sname", "Plan B");
    dv.act("wk:dm:suggest");
    assert.ok(dv.suggested && dv.picks.length > 0);
    dv.act("wk:dm:save");
    assert.equal(D.scenarios.length, 2);
    // The risk page drafts a summary for the first project.
    dv.act(`wk:dm:sum:${port.P.projects[0].id}`);
    assert.match(dv.draw("pj_risk"), /dm_sum_head/);
});
