/** Johnny's CRM-11 to CRM-14 (catch-up 5, beat the leader for LynkCRM), at Microsoft with invented sample accounts, partners and
 *  figures: the forecast across currencies at the organisation's own dated rates (CRM-11), an estimate of the quarter from deal history
 *  that never becomes a call (CRM-12), leads offered to partners with a time to answer, a partner that keeps its own CRM exchanging
 *  registrations through the open API and partner deals in the forecast (CRM-13), and marketing funds with claims and proof posted to
 *  LynkAcc once, beside a moderated partner community (CRM-14). CRM-11, CRM-12 and the community use LynkCRM alone; CRM-13 joins the
 *  partner channel to the forecast and CRM-14 joins LynkAcc. Every expected figure is worked out by hand beside it (TST-001).
 *  Amounts in US cents unless a currency is named. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveDeals } from "../src/deallive.js";
import { LiveForecast, FcStaffList, fcPartnersFrom } from "../src/forecastlive.js";
import type { Territory } from "../src/forecastlive.js";
import { LivePartners, ptHasContact } from "../src/partnerlive.js";
import type { PtBenefits, PtTierName } from "../src/partnerlive.js";
import { SandboxPayoutRail } from "../src/explive.js";
import { LiveBooks } from "../src/acclive.js";

const usd = (d: number): number => d * 100;
const PEOPLE = [{ id: "johnny", role: "owner" }, { id: "ana", role: "manager" }, { id: "cam", role: "staff" }, { id: "rep-a", role: "staff" }, { id: "rep-b", role: "staff" }];
const TIERS: Record<PtTierName, PtBenefits> = {
  registered: { min_won: 0, protection_days: 60, fee_bp: 500, discount_bp: 1000 },
  silver: { min_won: usd(100_000), protection_days: 90, fee_bp: 800, discount_bp: 1500 },
  gold: { min_won: usd(500_000), protection_days: 90, fee_bp: 1000, discount_bp: 2000 },
  platinum: { min_won: usd(1_000_000), protection_days: 120, fee_bp: 1200, discount_bp: 2500 },
};

/** LynkCRM with a pipeline, sample accounts and one live territory model (a global territory over two regions). */
function world(start = "2026-12-15") {
  const clock = { day: start };
  const crm = new LiveCRM(PEOPLE, () => clock.day), deals = new LiveDeals(crm, PEOPLE.map((p) => ({ ...p, team: "sales" })));
  assert.ok(deals.savePipeline({ id: "P1", name: "Enterprise", chances: {}, exit: {}, playbook: {} }, "johnny").ok);
  const acc: Record<string, string> = {};
  for (const [name, country] of [["Northwind (sample)", "GB"], ["Fabrikam (sample)", "DE"], ["Contoso (sample)", "US"], ["Wingtip (sample)", "JP"], ["Adatum (sample)", "US"], ["Tailspin (sample)", "CH"]] as const) {
    const r = crm.addAccount({ name, country }, "johnny"); assert.ok(r.ok, r.why); acc[name.split(" ")[0]!] = r.id!;
  }
  /** A deal moved through the stages to the one given; won and lost name a reason. */
  const deal = (name: string, account: string, amount: number, stage: string, close: string, currency = "USD", owner = "rep-a"): number => {
    const r = deals.open({ name, account: acc[account]!, pipeline: "P1", amount, currency, close, owner }, owner); assert.ok(r.ok, r.why);
    const n = Number(r.id), path: Record<string, string[]> = { new: [], qualified: ["qualified"], proposal: ["qualified", "proposal"] };
    for (const s of path[stage] ?? []) assert.ok(deals.move(n, s, owner).ok);
    assert.equal(deals.deal(n)!.stage, stage); return n;
  };
  const close = (n: number, to: "won" | "lost", owner = "rep-a"): void => { assert.ok(deals.move(n, to, owner, { reason: to === "won" ? "price" : "timing" }).ok); };
  const staff = new FcStaffList(); staff.list = ["rep-a", "rep-b"].map((id) => ({ id, joined: "2024-01-01" }));
  const fc = new LiveForecast(crm, deals, staff, "USD");
  const territories: Territory[] = [
    { code: "GLOBAL", name: "Global", parent: null, kind: "geography", accounts: [], countries: [], industries: [], owner: "johnny", members: [] },
    { code: "EMEA", name: "Europe", parent: "GLOBAL", kind: "geography", accounts: [], countries: ["GB", "DE", "CH"], industries: [], owner: "rep-b", members: [] },
    { code: "REST", name: "Rest of the world", parent: "GLOBAL", kind: "geography", accounts: [], countries: ["US", "JP"], industries: [], owner: "rep-a", members: [] },
  ];
  const m = fc.newModel("FY27", "ana"); for (const t of territories) assert.ok(fc.setTerritory(m.id!, t, "ana").ok);
  assert.ok(fc.simulate(m.id!, start, "ana").ok); assert.ok(fc.activate(m.id!, "johnny").ok);
  return { clock, crm, deals, acc, deal, close, fc };
}

test("CRM-11 the forecast across currencies: the organisation's own dated rates, line by line, rounded once, kept in the snapshot", () => {
  const { clock, deal, deals, fc } = world();
  clock.day = "2027-01-20";
  const a = deal("Contoso platform", "Contoso", usd(100_000), "proposal", "2027-03-20");
  const b = deal("Fabrikam spares", "Fabrikam", 7_000_000, "proposal", "2027-03-05", "EUR");          // EUR 70,000.00
  const c = deal("Northwind renewal", "Northwind", 5_000_000, "proposal", "2027-02-26", "GBP", "rep-b"); // GBP 50,000.00
  const w = deal("Wingtip robots", "Wingtip", 1_234_567, "qualified", "2027-03-31", "JPY");           // JPY 1,234,567 (no minor unit)
  const t = deal("Tailspin trial", "Tailspin", 2_000_000, "new", "2027-02-10", "CHF");                // CHF 20,000.00, never given a rate
  assert.ok(fc.setCategory(c, "commit", "rep-b").ok, "the rep calls Northwind commit");

  // 1. Before any rate, every deal in another currency is listed apart: nothing is converted by guess.
  let q = fc.lines("2027-Q1");
  assert.deepEqual(q.lines.map((l) => l.n), [a]);
  assert.deepEqual(q.other.map((l) => l.n).sort(), [b, c, w, t].sort());

  // 2. Rates are typed by an owner or manager with their source; never twice for one day, never the forecast's own currency.
  const rate = (currency: string, from: string, num: number, den: number, source = "central_bank", who = "ana") => fc.setRate({ currency, from, num, den, source }, who);
  assert.equal(rate("EUR", "2027-01-01", 108, 100, "central_bank", "rep-a").why, "fc_why_role");
  assert.equal(rate("XYZ", "2027-01-01", 1, 1).why, "fc_why_currency", "not a currency");
  assert.equal(rate("USD", "2027-01-01", 1, 1).why, "fc_why_currency", "the forecast's own currency needs no rate");
  assert.equal(rate("EUR", "2027-02-30", 108, 100).why, "fc_why_day");
  assert.equal(rate("EUR", "2027-01-01", 0, 100).why, "fc_why_rate");
  assert.equal(rate("EUR", "2027-01-01", 108, 100, "a friend").why, "fc_why_source");
  assert.ok(rate("EUR", "2027-01-01", 108, 100).ok);                 // 1 EUR = 1.08 USD
  assert.equal(rate("EUR", "2027-01-01", 110, 100).why, "fc_why_rate_twice", "a typed rate is never changed");
  assert.ok(rate("GBP", "2027-01-01", 127, 100, "bank").ok);         // 1 GBP = 1.27 USD
  assert.ok(rate("JPY", "2027-01-01", 67, 10_000, "agreed").ok);     // 1 JPY = 0.0067 USD
  assert.ok(rate("EUR", "2027-02-01", 11, 10).ok);                   // from 1 February: 1 EUR = 1.10 USD

  // 3. On 20 January the January EUR rate applies; each line is converted on its own and rounded once, half up:
  //    EUR 7,000,000 cents x 108/100 = 7,560,000; GBP 5,000,000 x 127/100 = 6,350,000;
  //    JPY 1,234,567 x 0.0067 = 8,271.5989 USD = 827,159.89 cents, rounded once to 827,160. CHF stays apart.
  q = fc.lines("2027-Q1");
  const amt = (n: number) => q.lines.find((l) => l.n === n)!;
  assert.equal(amt(b).amount, 7_560_000); assert.deepEqual(amt(b).orig, { amount: 7_000_000, currency: "EUR", num: 108, den: 100, from: "2027-01-01", source: "central_bank" });
  assert.equal(amt(c).amount, 6_350_000); assert.equal(amt(w).amount, 827_160);
  assert.deepEqual(q.other.map((l) => l.n), [t]);
  assert.equal(deals.deal(b)!.amount, 7_000_000, "the deal itself keeps its own currency");

  // 4. On 2 February the February EUR rate takes over: 7,000,000 x 11/10 = 7,700,000. The figures add the categories:
  //    closed 0; commit = Northwind 6,350,000; best case = commit + Contoso 10,000,000 + Fabrikam 7,700,000 = 24,050,000;
  //    pipeline = best case + Wingtip 827,160 = 24,877,160. The roll-up's top territory gives the same.
  clock.day = "2027-02-02";
  q = fc.lines("2027-Q1"); assert.equal(amt(b).amount, 7_700_000);
  const top = fc.rollup("2027-Q1").find((r) => r.territory === "GLOBAL")!;
  assert.deepEqual(top.computed, { closed: 0, commit: 6_350_000, best_case: 24_050_000, pipeline: 24_877_160 });
  //    Europe holds Fabrikam and Northwind: commit 6,350,000, best case 6,350,000 + 7,700,000 = 14,050,000.
  const emea = fc.rollup("2027-Q1").find((r) => r.territory === "EMEA")!;
  assert.equal(emea.computed.best_case, 14_050_000);

  // 5. A snapshot keeps the rate each line used; a later rate changes the live forecast, never the snapshot.
  const s = fc.snapshot("2027-Q1", "ana"); assert.ok(s.ok);
  clock.day = "2027-02-03"; assert.ok(rate("EUR", "2027-02-03", 12, 10).ok);
  q = fc.lines("2027-Q1"); assert.equal(amt(b).amount, 8_400_000, "7,000,000 x 12/10 live");
  const snap = fc.snapshots.find((x) => x.id === s.id)!;
  assert.equal(snap.lines.find((l) => l.n === b)!.amount, 7_700_000); assert.equal(snap.lines.find((l) => l.n === b)!.orig!.num, 11);
  assert.deepEqual(snap.other.map((l) => l.n), [t]);
  assert.ok(fc.recheck(s.id!).same, "worked again from its own lines: the same figures and fingerprint");
  assert.ok(Object.isFrozen(snap.lines[0]), "a snapshot never changes");
  assert.ok(fc.log.some((e) => e.kind === "rate" && e.ref === "EUR" && e.who === "ana"), "every rate is logged with who typed it");
});

test("CRM-12 an estimate from history: each stage's open amount times the share of closed deals that reached it and were won", () => {
  const { clock, deal, close, fc } = world("2025-06-01");
  // 1. Deals closed in the 24 months before 20 January 2027 (invented history), and one too old to count.
  const old = deal("Old win", "Adatum", usd(10_000), "proposal", "2024-11-30"); close(old, "won");
  //    Only four closed deals so far: too few, so no stage is estimated and nothing is shown as a figure.
  const wins = [1, 2, 3, 4].map((i) => deal(`Win ${i}`, "Contoso", usd(50_000), "proposal", `2026-0${i}-15`));
  for (const n of wins) close(n, "won");
  clock.day = "2027-01-20";
  const open = { n1: deal("New lead", "Adatum", usd(90_000), "new", "2027-03-30"), q1: deal("Qualified A", "Northwind", usd(200_000), "qualified", "2027-03-15"),
    q2: deal("Qualified B", "Wingtip", usd(60_000), "qualified", "2027-02-20"), p1: deal("Proposal A", "Fabrikam", usd(120_000), "proposal", "2027-03-01"),
    p2: deal("Proposal B", "Contoso", usd(80_000), "proposal", "2027-02-27") };
  let e = fc.estimate("2027-Q1");
  assert.equal(e.history, 4, "the 2024 win is outside the 24-month window");
  assert.ok(e.rows.every((r) => r.estimate === null && r.rateBp === null), "fewer than 5 closed deals: no estimate");
  //    Open amounts: new 9,000,000; qualified 20,000,000 + 6,000,000 = 26,000,000; proposal 12,000,000 + 8,000,000 = 20,000,000.
  assert.equal(e.notEstimated, 55_000_000); assert.equal(e.estimated, 0);

  // 2. Six more closed deals: two lost at proposal, two lost after qualifying, two lost while new.
  clock.day = "2026-08-01";
  for (const [stage, i] of [["proposal", 1], ["proposal", 2], ["qualified", 3], ["qualified", 4], ["new", 5], ["new", 6]] as const) close(deal(`Lost ${i}`, "Adatum", usd(40_000), stage, `2026-0${7 + (i % 2)}-10`), "lost");
  clock.day = "2027-01-20";
  e = fc.estimate("2027-Q1");
  //    Ten closed deals. Reached new: all 10, 4 won: 4/10 = 4,000 bp. Reached qualified: 4 won + 2 lost at proposal + 2 lost at
  //    qualified = 8, 4 won: 5,000 bp. Reached proposal: 4 + 2 = 6, 4 won: 4/6 = 6,666.67 bp, rounded once to 6,667.
  assert.equal(e.history, 10);
  assert.deepEqual(e.rows.map((r) => [r.stage, r.reached, r.won, r.rateBp]), [["new", 10, 4, 4000], ["qualified", 8, 4, 5000], ["proposal", 6, 4, 6667]]);
  //    Estimates, rounded once per stage: new 9,000,000 x 4/10 = 3,600,000; qualified 26,000,000 x 4/8 = 13,000,000;
  //    proposal 20,000,000 x 4/6 = 13,333,333.33 -> 13,333,333. Total 3,600,000 + 13,000,000 + 13,333,333 = 29,933,333.
  assert.deepEqual(e.rows.map((r) => r.estimate), [3_600_000, 13_000_000, 13_333_333]);
  assert.equal(e.estimated, 29_933_333); assert.equal(e.notEstimated, 0);

  // 3. An estimate is never a call: the roll-up and the calls are unchanged, and a closed deal in this quarter is not "history" yet.
  const before = JSON.stringify(fc.rollup("2027-Q1"));
  fc.estimate("2027-Q1"); assert.equal(JSON.stringify(fc.rollup("2027-Q1")), before); assert.equal(fc.calls.length, 0);
  //    Proposal B is won today (its close day is in February, after today): history still counts only deals closed by today.
  close(open.p2, "won");
  e = fc.estimate("2027-Q1");
  assert.equal(e.history, 10, "a deal closing on 27 February is not history on 20 January");
  //    Proposal now holds only Proposal A: 12,000,000 x 4/6 = 8,000,000.
  assert.equal(e.rows.find((r) => r.stage === "proposal")!.estimate, 8_000_000);
  void open;
});

/** A programme with two active partners (Contoso Partners with Grace, Litware Services with Lee), onboarded and approved. */
function channel(start = "2027-01-04") {
  const w = world("2026-12-15");
  w.clock.day = start;
  const pt = new LivePartners(w.crm, w.deals); pt.rail = new SandboxPayoutRail();
  assert.ok(pt.setProgramme({ currency: "USD", tiers: TIERS }, "ana").ok);
  const contoso = pt.apply({ name: "Contoso Partners (sample)", kind: "referral", country: "GB" }, "portal:grace").id!;
  const litware = pt.apply({ name: "Litware Services (sample)", kind: "services", country: "US" }, "ana").id!;
  for (const id of [contoso, litware]) { for (const s of ["agreement", "details_checked", "training"] as const) assert.ok(pt.recordStep(id, s, `${s} ${id}`, "ana").ok); assert.ok(pt.decidePartner(id, true, "johnny").ok); }
  const grace = pt.people.find((p) => p.account === "grace")!.id;
  const lee = pt.invite("ana", "lee", litware, "partner_admin").id!; assert.ok(pt.join(lee).ok);
  const vic = pt.invite(grace, "vic", contoso, "view_only").id!; assert.ok(pt.join(vic).ok);
  return { ...w, pt, contoso, litware, grace, lee, vic };
}

test("CRM-13 leads offered to partners, a partner's own CRM through the open API, and partner deals in the forecast", () => {
  const { clock, pt, contoso, litware, grace, lee, vic, fc, deal } = channel();
  const lead = (id: string, name: string, country: string, amount: number) => ({ lead: id, customer: { name, country, industry: "Retail" }, product: "Data platform", amount, currency: "USD", close: "2027-03-20" });

  // 1. Offers: only an owner or manager offers, one partner at a time, with 1 to 7 days to answer.
  assert.equal(pt.offerLead(lead("LEAD-1", "Northwind (sample)", "GB", usd(40_000)), contoso, 2, "cam").why, "prt_why_role");
  assert.equal(pt.offerLead(lead("LEAD-1", "Northwind (sample)", "GB", usd(40_000)), contoso, 0, "ana").why, "prt_why_days");
  assert.equal(pt.offerLead(lead("LEAD-1", "Northwind (sample)", "GB", usd(40_000)), contoso, 8, "ana").why, "prt_why_days");
  const o1 = pt.offerLead(lead("LEAD-1", "Northwind (sample)", "GB", usd(40_000)), contoso, 2, "ana").id!;   // 4 January, due 6 January
  assert.equal(pt.offers[0]!.due, "2027-01-06");
  const o2 = pt.offerLead(lead("LEAD-2", "Wingtip (sample)", "JP", usd(30_000)), litware, 3, "ana").id!;
  assert.equal(pt.offerLead(lead("LEAD-2", "Wingtip (sample)", "JP", usd(30_000)), contoso, 2, "ana").why, "prt_why_offered", "one partner at a time");
  //    Lee declines at once with a reason from the list; Vic only views, so he cannot answer.
  assert.equal(pt.answerLead(o2, false, lee, "busy").why, "prt_why_reason");
  assert.ok(pt.answerLead(o2, false, lee, "no_capacity").ok);
  assert.equal(pt.answerLead(o1, true, vic).why, "prt_why_portal_role");
  assert.equal(pt.answerLead(o1, true, lee).why, "prt_why_not_yours", "never another partner's offer");
  //    Back with the business, LEAD-2 goes to Contoso (due 6 January) and is never answered.
  const o3 = pt.offerLead(lead("LEAD-2", "Wingtip (sample)", "JP", usd(30_000)), contoso, 2, "ana").id!;
  //    On 5 January Grace accepts LEAD-1: it becomes Contoso's approved registration, protected for the registered tier's 60 days
  //    from today: 5 January + 60 days = 6 March 2027.
  clock.day = "2027-01-05";
  const r1 = pt.answerLead(o1, true, grace); assert.ok(r1.ok);
  const reg1 = pt.reg(r1.id!)!;
  assert.deepEqual([reg1.state, reg1.outcome, reg1.expires, reg1.decidedBy], ["approved", "partner", "2027-03-06", "ana"]);
  assert.equal(pt.offerLead(lead("LEAD-1", "Northwind (sample)", "GB", usd(40_000)), litware, 2, "ana").why, "prt_why_offered");
  assert.equal(pt.offerLead(lead("LEAD-9", "Northwind (sample)", "GB", usd(5_000)), litware, 2, "ana").why, "prt_why_protected", "Contoso protects Northwind");
  //    On 7 January the time for LEAD-2 has passed (due 6 January): it expired and came back; answering now is refused.
  clock.day = "2027-01-07";
  assert.equal(pt.answerLead(o3, true, grace).why, "prt_why_expired");
  assert.equal(pt.offers.find((x) => x.id === o3)!.state, "expired");
  //    Times to answer: Contoso was offered 2, accepted 1 (after 1 day), 1 expired: average 1.0 day = 10 tenths. Litware declined
  //    on the day it was offered: 0 tenths.
  assert.deepEqual(pt.responseTimes().map((x) => [x.partner, x.offered, x.accepted, x.declined, x.expired, x.avgTenths]), [[contoso, 2, 1, 0, 1, 10], [litware, 1, 0, 1, 0, 0]]);
  assert.ok(pt.log.some((x) => x.what === "accept_lead" && x.who === vic && !x.ok), "a refused answer is logged");

  // 2. Litware keeps its own CRM: registrations come through the open API with Litware's own reference.
  const msg = (over: Record<string, unknown> = {}) => ({ format: "partner-registration.v1", partner_ref: "LW-2027-001", customer: { name: "Adatum (sample)", country: "US", industry: "Retail" },
    product: "Analytics", amount: usd(75_000), currency: "USD", close: "2027-03-25", ...over });
  assert.equal(pt.importRegistration(lee, msg({ format: "csv" })).why, "prt_why_format");
  assert.equal(pt.importRegistration(lee, msg({ partner_ref: "LW 2027/001" })).why, "prt_why_ref");
  assert.equal(pt.importRegistration(vic, msg()).why, "prt_why_portal_role");
  const i1 = pt.importRegistration(lee, msg()); assert.ok(i1.ok); assert.equal(i1.value, 1, "a new registration");
  const again = pt.importRegistration(lee, msg()); assert.equal(again.id, i1.id); assert.equal(again.value, 0, "the same reference and content: the same registration");
  assert.equal(pt.importRegistration(lee, msg({ amount: usd(80_000) })).why, "prt_why_changed", "other content under the same reference");
  assert.equal(pt.regs.filter((r) => r.partner === litware).length, 1);
  //    Lee reads back Litware's updates in order; never a customer's contact details, never Contoso's registrations.
  let up = pt.exportUpdates(lee); assert.ok(up.ok);
  assert.deepEqual(up.ok && up.updates.map((u) => [u.seq, u.id, u.partner_ref, u.state]), [[1, i1.id, "LW-2027-001", "submitted"]]);
  assert.deepEqual(up.ok && Object.keys(up.updates[0]!).sort(), ["deal_stage", "expires", "format", "id", "outcome", "partner_ref", "seq", "state"]);
  assert.ok(pt.decide(i1.id!, "partner", "ana").ok);
  //    Approved on 7 January for the registered tier's 60 days: 7 January + 60 = 8 March 2027.
  up = pt.exportUpdates(lee, 1);
  assert.deepEqual(up.ok && up.updates.map((u) => [u.seq, u.state, u.expires]), [[2, "approved", "2027-03-08"]]);
  up = pt.exportUpdates(lee, 2); assert.deepEqual(up.ok && up.updates, [], "nothing new, nothing sent twice");
  const g = pt.exportUpdates(grace); assert.ok(g.ok && g.updates.every((u) => u.id !== i1.id), "Grace never reads Litware's");

  // 3. Both registrations become deals; partner deals show in the forecast by partner beside the direct ones.
  const dC = Number(pt.convert(reg1.id, { pipeline: "P1", owner: "rep-b" }, "ana").id), dL = Number(pt.convert(i1.id!, { pipeline: "P1", owner: "rep-a" }, "ana").id);
  up = pt.exportUpdates(lee, 2);
  assert.deepEqual(up.ok && up.updates.map((u) => [u.seq, u.state, u.deal_stage]), [[3, "converted", "new"]]);
  const direct = deal("Contoso direct", "Contoso", usd(100_000), "proposal", "2027-03-31");
  fc.partnerDoor = fcPartnersFrom(pt);
  const pf = fc.partnerFigures("2027-Q1");
  //    Contoso Partners: Northwind 4,000,000 (new: pipeline only); Litware Services: Adatum 7,500,000 (new); direct: 10,000,000
  //    (proposal: best case). Totals: best case 10,000,000, pipeline 21,500,000; the rows add up to the same totals.
  assert.deepEqual(pf.rows.map((r) => [r.partner, r.figures.best_case, r.figures.pipeline]), [[contoso, 0, 4_000_000], [litware, 0, 7_500_000], ["direct", 10_000_000, 10_000_000]]);
  assert.deepEqual(pf.total, { closed: 0, commit: 0, best_case: 10_000_000, pipeline: 21_500_000 });
  for (const f of ["closed", "commit", "best_case", "pipeline"] as const) assert.equal(pf.rows.reduce((a, r) => a + r.figures[f], 0), pf.total[f]);
  void dC; void dL; void direct;
});

test("CRM-14 marketing funds claimed with proof and posted to LynkAcc once; a moderated partner community", () => {
  const { clock, pt, contoso, litware, grace, lee, vic } = channel("2027-01-04");

  // 1. Funds: an owner or manager budgets them per partner and quarter in the programme's currency.
  assert.equal(pt.setFund(contoso, "2027-Q1", usd(20_000), "cam").why, "prt_why_role");
  assert.equal(pt.setFund(contoso, "2027-1", usd(20_000), "ana").why, "prt_why_quarter");
  assert.ok(pt.setFund(contoso, "2027-Q1", usd(20_000), "ana").ok);
  assert.ok(pt.setFund(litware, "2027-Q1", usd(10_000), "ana").ok);

  // 2. Claims, each with its activity, day, amount and proof (a kept file's reference).
  clock.day = "2027-02-15";
  const c = (o: Partial<{ quarter: string; activity: string; day: string; amount: number; proofs: { kind: string; ref: string }[] }>, by = grace, partner = contoso) =>
    pt.claim(partner, { quarter: "2027-Q1", activity: "Partner day in London", day: "2027-02-10", amount: usd(8_000), proofs: [{ kind: "invoice", ref: "FILE-101" }], ...o }, by);
  assert.equal(c({ proofs: [] }).why, "prt_why_proof");
  assert.equal(c({ proofs: [{ kind: "selfie", ref: "FILE-1" }] }).why, "prt_why_proof");
  assert.equal(c({ day: "2027-04-10" }).why, "prt_why_date", "outside the fund's quarter and still to come");
  assert.equal(c({}, vic).why, "prt_why_portal_role", "Vic only views");
  assert.equal(c({}, lee).why, "prt_why_not_yours", "never another partner's fund");
  const k1 = c({}).id!;                                                                       // 8,000 of 20,000: 12,000 left
  assert.equal(pt.fundLeft(contoso, "2027-Q1"), usd(12_000));
  assert.equal(c({ activity: "Webinar series", amount: usd(13_000), proofs: [{ kind: "report", ref: "FILE-102" }] }).why, "prt_why_over_fund", "13,000 is above the 12,000 left");
  const k2 = c({ activity: "Webinar series", amount: usd(12_000), proofs: [{ kind: "report", ref: "FILE-102" }] }).id!; // 0 left
  assert.equal(pt.setFund(contoso, "2027-Q1", usd(15_000), "ana").why, "prt_why_below_claimed", "20,000 is already claimed");
  //    The business may claim for a partner, but never approves its own claim.
  const k3 = pt.claim(litware, { quarter: "2027-Q1", activity: "Joint campaign", day: "2027-02-01", amount: usd(4_000), proofs: [{ kind: "invoice", ref: "FILE-201" }] }, "ana").id!;
  assert.equal(pt.decideClaim(k3, true, "ana").why, "prt_why_own");
  assert.equal(pt.decideClaim(k1, true, grace).why, "prt_why_role", "a partner's people never approve");
  assert.ok(pt.decideClaim(k1, true, "ana").ok); assert.ok(pt.decideClaim(k3, true, "johnny").ok);
  assert.equal(pt.decideClaim(k2, false, "johnny").why, "prt_why_reason");
  assert.ok(pt.decideClaim(k2, false, "johnny", "No list of who attended").ok);
  assert.equal(pt.fundLeft(contoso, "2027-Q1"), usd(12_000), "a rejected claim gives its amount back: 20,000 - 8,000");
  //    90 days after the activity, a claim is too late: 10 February + 90 days = 11 May; on 20 May it is refused.
  clock.day = "2027-05-20"; assert.equal(c({ activity: "Late one", amount: usd(1_000) }).why, "prt_why_too_late");
  clock.day = "2027-02-20";

  // 3. Paid standalone: through the payment partner, counting as paid only on its confirmation.
  const sent = pt.payClaim(k3, "ana"); assert.ok(sent.ok);
  assert.equal(pt.claims.find((x) => x.id === k3)!.state, "sent");
  assert.ok(pt.claimPaid(sent.id!, "2027-02-22").ok); assert.equal(pt.claims.find((x) => x.id === k3)!.state, "paid");

  // 4. Joined with LynkAcc: one journal per claim (key mdf:<claim>), approved there by a second person, then paid.
  const books = new LiveBooks([{ id: "johnny", role: "owner" }, { id: "ana", role: "manager" }, { id: "acc", role: "manager" }] as never);
  assert.equal(pt.payClaim(k1, "ana", books).why, "prt_why_not_in_books");
  const j = pt.postClaim(k1, books, "ana"); assert.ok(j.ok); assert.equal(j.value, usd(8_000));
  assert.equal(pt.postClaim(k1, books, "ana").why, "prt_why_state", "posted once");
  assert.equal(pt.payClaim(k1, "ana", books).why, "prt_why_not_in_books", "waiting for the second person in LynkAcc");
  assert.equal(books.approvePending(j.id!, "ana").why, "acl_why_own");
  assert.ok(books.approvePending(j.id!, "acc").ok);
  assert.ok(books.gl.posted(`mdf:${k1}`));
  //    Dr 6380 partner marketing funds 800,000; Cr 2460 owed to partners 800,000.
  assert.equal(books.balance("6380"), 800_000); assert.equal(books.balance("2460"), 800_000);
  const p1 = pt.payClaim(k1, "ana", books); assert.ok(p1.ok);
  assert.equal(books.balance("2460"), 800_000, "nothing leaves before the payment partner confirms");
  assert.ok(pt.claimPaid(p1.id!, "2027-02-25", books).ok);
  assert.equal(books.balance("2460"), 0); assert.equal(books.balance("1020"), -800_000);

  // 5. The community: a partner's post is held until an owner or manager shows it; contact details are refused.
  assert.ok(ptHasContact("write to sam@contoso.example")); assert.ok(ptHasContact("call +44 20 7946 0958")); assert.ok(!ptHasContact("We ran 3 sessions for 120 people"));
  assert.equal(pt.writePost(grace, { kind: "tip", text: "Email sam@contoso.example for the deck", audience: "all" }).why, "prt_why_contact");
  assert.equal(pt.writePost(grace, { kind: "tip", text: "x".repeat(2001), audience: "all" }).why, "prt_why_text");
  assert.equal(pt.writePost("cam", { kind: "news", text: "Hello", audience: "all" }).why, "prt_why_role");
  assert.equal(pt.writePost(vic, { kind: "question", text: "Hello", audience: "all" }).why, "prt_why_portal_role");
  const tip = pt.writePost(grace, { kind: "tip", text: "How we ran our partner day: 3 sessions for 120 people", audience: "all" }).id!;
  const seen = (person: string): string[] => { const f = pt.feed(person); assert.ok(f.ok); return f.ok ? f.posts.map((x) => x.id) : []; };
  assert.deepEqual(seen(lee), [], "held: not shown to other partners yet");
  assert.deepEqual(seen(grace), [tip], "Grace sees her own partner's held post");
  assert.ok(pt.moderate(tip, true, "ana").ok); assert.deepEqual(seen(lee), [tip]); assert.deepEqual(seen(vic), [tip], "view only reads the community");
  //    A post for a tier: Litware is moved to gold; its gold post is seen only at gold and above, never by Contoso (registered).
  assert.ok(pt.setTier(litware, "gold", "johnny", "Strategic services partner").ok);
  const gold = pt.writePost(lee, { kind: "news", text: "Gold partners: the new services kit is out", audience: "tier" }).id!;
  assert.ok(pt.moderate(gold, true, "ana").ok);
  assert.deepEqual(seen(lee), [tip, gold]); assert.deepEqual(seen(grace), [tip]);
  assert.equal(pt.report(gold, grace).why, "prt_why_state", "Grace cannot report what she cannot see");
  //    A reply joins its post; a report puts a post back for a moderator; removal needs a reason from the list.
  assert.ok(pt.writePost(lee, { kind: "question", text: "Did you use the event kit?", audience: "all", parent: tip }).ok);
  assert.ok(pt.report(tip, lee).ok); assert.equal(pt.posts.find((x) => x.id === tip)!.state, "held");
  assert.equal(pt.moderate(tip, false, "ana", "boring").why, "prt_why_reason");
  assert.ok(pt.moderate(tip, false, "ana", "off_topic").ok); assert.equal(pt.posts.find((x) => x.id === tip)!.state, "removed");
  assert.ok(!seen(grace).includes(tip));
  assert.ok(pt.log.some((x) => x.what === "post" && x.who === vic && !x.ok), "refusals are logged");
});
