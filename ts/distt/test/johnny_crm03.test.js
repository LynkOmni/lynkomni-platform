/** Johnny's task CRM-03 (catalog/requirements.v1.json): "Enterprise deal". Johnny manages enterprise sales at Microsoft with
 *  invented sample people and companies. One deal with a buying committee of 7, a deal team, a stakeholder map, a mutual action plan,
 *  exit criteria, a competitor and slipped dates; a second deal lost to the same competitor; a third in another pipeline. Passes
 *  when: stage gates enforced, slippage recorded, team access correct. Proves OPP-001, OPP-002 and OPP-004 (COL-001, mentions,
 *  tasks and sync, is CRM-03B in step 11). Every expected figure is worked by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveDeals } from "../src/deallive.js";
let DAY = "2027-01-11";
const TEAM = [
    { id: "owner", role: "owner", team: "" }, { id: "johnny", role: "manager", team: "enterprise" }, { id: "ana", role: "staff", team: "enterprise" },
    { id: "lee", role: "staff", team: "enterprise" }, { id: "omar", role: "staff", team: "smb" }, { id: "kim", role: "manager", team: "smb" }, { id: "zoe", role: "staff", team: "smb" },
];
test("CRM-03: Johnny runs an enterprise deal through its gates", () => {
    const crm = new LiveCRM(TEAM, () => DAY), D = new LiveDeals(crm, TEAM);
    const acc = crm.addAccount({ name: "Contoso Ltd", country: "US", territory: "Americas" }, "ana").id;
    const c = (name, title) => crm.addContact({ name, title, email: `${name.toLowerCase().replace(/ /g, ".")}@contoso.example`, accounts: [{ account: acc, role: "" }] }, "ana").id;
    const ceo = c("Avery Brooks", "Chief Executive"), cfo = c("Morgan Diaz", "Chief Financial Officer"), cio = c("Riley Chen", "Chief Information Officer"), itm = c("Jordan Blake", "IT Manager"), proc = c("Casey Ward", "Procurement Lead"), legal = c("Taylor Quinn", "Legal Counsel"), ops = c("Sky Patel", "Operations Supervisor");
    // Two pipelines on the register's stages; only an owner or manager saves one.
    const P1 = { id: "P1", name: "Enterprise", chances: { new: 500, qualified: 2500, proposal: 6000 },
        exit: { new: ["Pain confirmed", "Budget owner named"], qualified: ["Decision process mapped", "Technical win"], proposal: ["Legal review done"] },
        playbook: { new: ["Discovery call", "Map the committee"], qualified: ["Run the demo", "Agree the mutual plan"], proposal: ["Send the quote", "Negotiate terms"] } };
    assert.equal(D.savePipeline(P1, "ana").why, "dl_why_access");
    assert.ok(D.savePipeline(P1, "johnny").ok);
    assert.equal(D.savePipeline({ id: "P9", name: "Bad", chances: { qualified: 12000 }, exit: {}, playbook: {} }, "johnny").why, "dl_why_chance");
    assert.ok(D.savePipeline({ id: "P2", name: "Renewals", chances: {}, exit: { new: ["Renewal date confirmed"] }, playbook: {} }, "johnny").ok);
    // Deal 1: USD 1,200,000.00 = 120,000,000 cents, closing 31 March 2027, owned by Ana.
    assert.equal(D.open({ name: "Rollout", account: acc, pipeline: "P1", amount: 1.5, currency: "USD", close: "2027-03-31" }, "ana").why, "dl_why_amount", "whole minor units only");
    assert.equal(D.open({ name: "Rollout", account: acc, pipeline: "P1", amount: 100, currency: "USD", close: "2027-02-30" }, "ana").why, "dl_why_date");
    assert.ok(D.open({ name: "Contoso global rollout", account: acc, pipeline: "P1", amount: 120000000, currency: "USD", close: "2027-03-31", source: "lead 10" }, "ana").ok);
    const d1 = D.deal(1);
    // Team access: the team, a manager of the owner's team and the owner. Lee and Zoe join; Omar and Kim never see it.
    assert.equal(D.addMember(1, "zoe", "legal", "omar").why, "dl_why_access");
    assert.equal(D.addMember(1, "lee", "owner", "ana").why, "dl_why_role", "there is one owner");
    assert.ok(D.addMember(1, "lee", "sales_engineer", "ana").ok);
    assert.ok(D.addMember(1, "zoe", "legal", "ana").ok);
    assert.deepEqual(TEAM.map((p) => [p.id, D.maySee(p.id, d1)]), [["owner", true], ["johnny", true], ["ana", true], ["lee", true], ["omar", false], ["kim", false], ["zoe", true]]);
    assert.equal(D.move(1, "qualified", "omar").why, "dl_why_access");
    // The buying committee of 7 (who reports to whom never makes a circle; reports_to must already be in the committee).
    const S = (contact, role, influence, stance, reports_to) => D.setStakeholder(1, { contact, role, influence, stance, reports_to }, "ana");
    assert.ok(S(ceo, "decision_maker", 3, "supporter", null).ok);
    assert.equal(S(proc, "procurement", 2, "neutral", cfo).why, "dl_why_reports", "the CFO is not in the committee yet");
    assert.ok(S(cfo, "economic_buyer", 3, "neutral", ceo).ok);
    assert.deepEqual(D.committeeMap(1).missing, ["champion"]);
    assert.ok(S(cio, "technical_buyer", 3, "supporter", ceo).ok);
    assert.ok(S(itm, "champion", 2, "supporter", cio).ok);
    assert.ok(S(proc, "procurement", 2, "neutral", cfo).ok);
    assert.ok(S(legal, "legal", 2, "against", cfo).ok);
    assert.ok(S(ops, "user", 1, "against", cio).ok);
    assert.equal(S(ceo, "decision_maker", 3, "supporter", itm).why, "crl_why_circle", "IT Manager -> CIO -> CEO: a circle");
    assert.equal(S(ops, "boss", 1, "against", cio).why, "dl_why_role");
    const map = D.committeeMap(1);
    assert.equal(d1.committee.length, 7);
    // CEO at the top; CFO with Procurement and Legal under; CIO with IT Manager and Operations under.
    assert.deepEqual(map.tree.map((x) => [x.contact, x.depth]), [[ceo, 0], [cfo, 1], [proc, 2], [legal, 2], [cio, 1], [itm, 2], [ops, 2]]);
    assert.deepEqual(map.stance, { supporter: 3, neutral: 2, against: 2 }); // CEO, CIO, IT Manager | CFO, Procurement | Legal, Operations
    assert.deepEqual(map.missing, []);
    // Forecast at New: 120,000,000 x 500 / 10,000 = 6,000,000.
    assert.equal(D.forecast("ana").total, 6000000);
    // The stage gate. From New straight to Proposal leaves New and Qualified: 4 questions open.
    assert.deepEqual(D.move(1, "proposal", "ana").missing, ["Pain confirmed", "Budget owner named", "Decision process mapped", "Technical win"]);
    assert.equal(D.answer(1, "Coffee with the CEO", "ana").why, "dl_why_question");
    D.answer(1, "Pain confirmed", "ana");
    assert.deepEqual(D.move(1, "qualified", "ana").missing, ["Budget owner named"]);
    assert.deepEqual(D.guide(d1), { steps: ["Discovery call", "Map the committee"], open: ["Budget owner named"] });
    D.answer(1, "Budget owner named", "lee");
    assert.ok(D.move(1, "qualified", "ana").ok);
    assert.deepEqual(D.guide(d1), { steps: ["Run the demo", "Agree the mutual plan"], open: ["Decision process mapped", "Technical win"] });
    assert.equal(D.forecast("ana").total, 30000000); // 120,000,000 x 2,500 / 10,000
    // The mutual action plan: five dated steps for both sides.
    assert.equal(D.addPlanStep(1, { side: "partner", text: "Lunch", due: "2027-01-20" }, "ana").why, "dl_why_side");
    for (const [side, text, due] of [["seller", "Send security pack", "2027-01-20"], ["buyer", "Security review", "2027-02-10"], ["buyer", "Pilot sign-off", "2027-02-20"],
        ["seller", "Draft order form", "2027-03-01"], ["buyer", "Board approval", "2027-03-20"]])
        assert.ok(D.addPlanStep(1, { side, text, due }, "ana").ok);
    DAY = "2027-01-25";
    assert.deepEqual(D.overdue(d1).map((s) => s.text), ["Send security pack"]); // due 20 January, today 25 January, not done
    D.stepDone(1, 1, "lee");
    assert.equal(D.overdue(d1).length, 0);
    D.attach(1, "Security pack v2", "lee");
    D.attach(1, "Pilot plan", "ana");
    D.attach(1, "Pilot plan", "ana");
    assert.deepEqual(d1.docs, ["Security pack v2", "Pilot plan"]);
    // A competitor and slipped dates. 31 March -> 15 May is 30 + 15 = 45 days; 15 May -> 30 June is 16 + 30 = 46 days.
    D.addCompetitor(1, "Northwind Systems", "ana");
    assert.equal(D.setClose(1, "2027-05-15", "ana").why, "dl_why_slip", "a later date needs its reason");
    assert.ok(D.setClose(1, "2027-05-15", "ana", "legal_review").ok);
    assert.ok(D.setClose(1, "2027-06-30", "johnny", "budget").ok);
    assert.ok(D.setClose(1, "2027-06-15", "ana").ok, "an earlier date is not a slip");
    assert.deepEqual(d1.slips.map((s) => [s.from, s.to, s.days, s.reason, s.by]), [["2027-03-31", "2027-05-15", 45, "legal_review", "ana"], ["2027-05-15", "2027-06-30", 46, "budget", "johnny"]]);
    assert.equal(d1.slips.reduce((t, s) => t + s.days, 0), 91);
    assert.equal(d1.close, "2027-06-15");
    // To Proposal, then Won: the gate first (legal review), then the reason; the win is final.
    D.answer(1, "Decision process mapped", "ana");
    D.answer(1, "Technical win", "lee");
    assert.ok(D.move(1, "proposal", "ana").ok);
    assert.equal(D.forecast("ana").total, 72000000); // 120,000,000 x 6,000 / 10,000
    assert.deepEqual(D.move(1, "won", "ana", { reason: "relationship", competitor: "Northwind Systems" }).missing, ["Legal review done"]);
    D.answer(1, "Legal review done", "zoe");
    assert.equal(D.move(1, "won", "ana").why, "dl_why_reason");
    assert.equal(D.move(1, "won", "ana", { reason: "luck" }).why, "dl_why_reason");
    assert.ok(D.move(1, "won", "ana", { reason: "relationship", competitor: "Northwind Systems", note: "Committee chose the support model" }).ok);
    assert.equal(D.move(1, "lost", "ana", { reason: "price" }).why, "dl_why_move", "a won deal is final");
    assert.deepEqual(d1.reviews.map((r) => [r.outcome, r.reason, r.competitor]), [["won", "relationship", "Northwind Systems"]]);
    assert.deepEqual(d1.history.filter((h) => h.kind === "stage").map((h) => `${h.from}>${h.to}`), ["new>qualified", "qualified>proposal", "proposal>won"]);
    // Deal 2, Renewals pipeline: lost to the same competitor, which must be named.
    assert.ok(D.open({ name: "Contoso pilot extension", account: acc, pipeline: "P2", amount: 8000000, currency: "USD", close: "2027-02-28" }, "ana").ok);
    assert.equal(D.move(2, "lost", "ana", { reason: "competitor" }).why, "dl_why_competitor");
    assert.ok(D.move(2, "lost", "ana", { reason: "competitor", competitor: "northwind systems" }).ok);
    // Deal 3: lost for no need, then reopened (a lost deal may come back to New).
    assert.ok(D.open({ name: "Contoso training", account: acc, pipeline: "P2", amount: 2000000, currency: "USD", close: "2027-04-30" }, "ana").ok);
    assert.ok(D.move(3, "lost", "ana", { reason: "no_need" }).ok);
    assert.ok(D.move(3, "new", "ana").ok);
    // Competitor intelligence: Northwind Systems, won against once (deal 1), lost to once (deal 2, any case of the name).
    assert.deepEqual(D.competitors("ana"), [{ name: "Northwind Systems", open: 0, won: 1, lost: 1 }]);
    assert.deepEqual(D.competitors("omar"), []);
    // Forecast now: only deal 3 is open, Renewals has no own chances -> register's New 1,000: 2,000,000 x 1,000 / 10,000 = 200,000.
    assert.equal(D.forecast("ana").total, 200000);
    // Zoe is on deal 1's team only; Kim, a manager of another team, sees none.
    assert.deepEqual(D.visible("zoe").map((d) => d.n), [1]);
    assert.deepEqual(D.visible("kim").map((d) => d.n), []);
    assert.deepEqual(D.visible("johnny").map((d) => d.n), [1, 2, 3]);
    // The LynkProj door: the mutual action plan as a frozen copy, only for those who see the deal.
    const plans = D.plans("ana");
    assert.equal(plans.length, 1);
    assert.equal(plans[0].steps.length, 5);
    assert.equal(plans[0].account, "Contoso Ltd");
    assert.throws(() => { plans[0].steps[0].text = "changed"; }, TypeError);
    assert.equal(d1.plan[0].text, "Send security pack");
    assert.deepEqual(D.plans("omar"), []);
    // Every step is on the customer's timeline in LynkCRM with who and when.
    const kinds = crm.timeline(acc).map((e) => e.kind);
    assert.ok(["deal_opened", "deal_team", "deal_committee", "deal_answered", "deal_stage", "deal_plan", "deal_slipped", "deal_competitor", "deal_document"].every((k) => kinds.includes(k)));
});
