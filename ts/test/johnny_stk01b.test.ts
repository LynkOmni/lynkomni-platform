/** Johnny's task STK-01B (catalog/requirements.v1.json): "Supplier portal", at Microsoft with invented sample suppliers and figures.
 *  A supplier signs in and registers itself with its documents and certificates, renews a certificate, answers an invitation with a
 *  sealed bid and replaces it before the closing day, and sees its own release orders and scorecard; nobody else's bids or records
 *  are ever shown. Proven first on LynkStock alone (the sourcing engine, no books, no supplier list), then joined with LynkAcc's
 *  supplier list. Every expected figure is worked out by hand beside it (TST-001). Proves PRC-001. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSourcing, SandboxScreening } from "../src/sourcelive.js";
import { LiveSupplierPortal } from "../src/supportal.js";
import type { SuView } from "../src/supportal.js";
import { LiveSuppliers } from "../src/suplive.js";

const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }];
const IBAN = "GB33 BUKB 2020 1555 5555 55";
const company = (name: string, tax: string) => ({ name, legal_name: `${name} Sample Ltd`, tax_id: tax, country: "GB", currency: "USD", terms: 30, bank: { iban: IBAN, holder: `${name} Sample Ltd` }, categories: ["hardware"] });
const isView = (v: SuView | { ok: boolean }): v is SuView => "invitations" in v;

/** Fabrikam signs up itself (Lena), Contoso is registered by the business and its Carl is invited; both are approved. */
function setup(withSupplierList: boolean) {
  const clock = { day: "2026-12-01" }, today = (): string => clock.day;
  const s = new LiveSourcing(today); s.people = PEOPLE; s.screening = new SandboxScreening();
  if (withSupplierList) s.sups = new LiveSuppliers(PEOPLE, null, today);
  const P = new LiveSupplierPortal(s);
  const lena = P.signUp("acct-lena", company("Fabrikam", "TX80001")).id!;
  const fab = P.supplierOf(lena)!;
  assert.ok(s.register(company("Contoso", "TX70001"), "ana").ok);
  const con = s.reg("Contoso")!.id;
  const carl = P.invite("johnny", "acct-carl", con, "supplier_admin").id!;
  assert.ok(P.join(carl, "acct-carl").ok);
  return { clock, s, P, lena, fab, con, carl };
}
/** Fabrikam's evidence and certificate are accepted by Johnny; Contoso's checks are ticked by Ana; both screened clear; approved. */
function approveBoth(x: ReturnType<typeof setup>): void {
  const { s, P, lena, fab, con } = x;
  const e1 = P.sendEvidence(lena, fab, "tax_registration", "LODOC-FAB-TAX").id!, e2 = P.sendEvidence(lena, fab, "bank_letter", "LODOC-FAB-BANK").id!;
  const c1 = P.sendCertificate(lena, fab, { kind: "quality", number: "Q-1001", expires: "2027-03-31" }, "LODOC-FAB-ISO").id!;
  for (const id of [e1, e2, c1]) assert.ok(P.decide("johnny", id, true).ok);
  assert.ok(s.tick(con, "tax_registration", "LODOC-CON-TAX", "ana").ok); assert.ok(s.tick(con, "bank_letter", "LODOC-CON-BANK", "ana").ok);
  for (const r of [fab, con]) { assert.ok(s.screen(r).ok); assert.ok(s.screeningAnswer(s.reg(r)!.screeningTicket!, "clear").ok); }
  assert.ok(s.approve(fab, "owner").ok); assert.ok(s.approve(con, "johnny").ok);
}

test("STK-01B standalone 1: walk-up registration, evidence and certificates through the business's checks, people and the log", () => {
  const x = setup(false), { s, P, lena, fab, con, carl } = x;
  // Lena registered Fabrikam herself: it is pending, registered by her portal account, and she is its supplier admin.
  assert.equal(s.reg(fab)!.state, "pending"); assert.equal(s.reg(fab)!.by, "portal:acct-lena");
  assert.equal(P.signUp("acct-mallory", company("Fabrikam", "TX80001")).why, "sp_why_twice", "the engine's own checks apply");
  // What she sends waits; screening is never sent by a supplier; an expired certificate is refused; a viewer cannot send.
  assert.equal(P.sendEvidence(lena, fab, "screening", "my own check").why, "su_why_check");
  assert.equal(P.sendCertificate(lena, fab, { kind: "quality", number: "Q-0999", expires: "2026-11-30" }, "LODOC-OLD").why, "su_why_cert_expired");
  const e1 = P.sendEvidence(lena, fab, "tax_registration", "LODOC-FAB-TAX").id!;
  assert.equal(s.reg(fab)!.checks.tax_registration, undefined, "nothing joins before the business accepts it");
  // Ana (staff) may not accept; Johnny (a manager) may; a turn-down needs a reason the supplier sees.
  assert.equal(P.decide("ana", e1, true).why, "su_why_staff");
  assert.ok(P.decide("johnny", e1, true).ok);
  assert.equal(s.reg(fab)!.checks.tax_registration!.ref, "LODOC-FAB-TAX");
  const bad = P.sendEvidence(lena, fab, "bank_letter", "LODOC-FAB-BLURRY").id!;
  assert.equal(P.decide("johnny", bad, false).why, "su_why_reason");
  assert.ok(P.decide("johnny", bad, false, "The letter is not readable; please scan it again").ok);
  // People: Lena invites Oskar as bidder and Vera as viewer; Oskar cannot invite; nobody changes their own role.
  const oskar = P.invite(lena, "acct-oskar", fab, "bidder").id!, vera = P.invite(lena, "acct-vera", fab, "viewer").id!;
  assert.ok(P.join(oskar, "acct-oskar").ok); assert.ok(P.join(vera, "acct-vera").ok);
  assert.equal(P.invite(oskar, "acct-zed", fab, "viewer").why, "su_why_role");
  assert.equal(P.setRole(lena, lena, "viewer").why, "su_why_own");
  assert.equal(P.sendEvidence(vera, fab, "insurance", "LODOC-FAB-INS").why, "su_why_role");
  // Lena cannot open Contoso; Carl cannot open Fabrikam. The invitation expires after 7 days (8 December + 1).
  assert.equal((P.view(lena, con) as { why: string }).why, "su_why_not_yours");
  assert.equal((P.view(carl, fab) as { why: string }).why, "su_why_not_yours");
  const late = P.invite("johnny", "acct-tom", con, "viewer").id!; x.clock.day = "2026-12-09";
  assert.equal(P.join(late, "acct-tom").why, "su_why_expired", "invited 1 December, 8 days > 7");
  // The view shows what Lena's own registration still needs and her turned-down evidence with its reason.
  const v = P.view(lena, fab); assert.ok(isView(v));
  assert.deepEqual([...v.missing], ["bank_letter", "screening"]);
  assert.equal(v.submissions.find((y) => y.id === bad)!.answer, "The letter is not readable; please scan it again");
  // The log keeps refusals: Ana's decision, Oskar's invitation, Vera's evidence, Lena's and Carl's looks at the other supplier.
  const refused = P.log.filter((l) => !l.ok).map((l) => [l.person, l.what]);
  assert.deepEqual(refused, [["portal:acct-mallory", "sign_up"], ["ana", "decide"], [oskar, "invite"], [vera, "evidence"], [lena, "view"], [carl, "view"]]);
});

test("STK-01B standalone 2: sealed bids, replaced before closing, only the supplier's own copy and outcome", () => {
  const x = setup(false), { clock, s, P, lena, fab, con, carl } = x; approveBoth(x);
  // RFQ-1001: 10 boxes of bolts (10,000 thousandths), closing 10 December; price 70% (7,000), quality 30% (3,000).
  const ev = s.createEvent({ title: "Bolts 2027", kind: "rfq", lines: [{ sku: "BOLT-10", qty: 10_000, unit: "box" }], closes: "2026-12-10", priceWeight: 7000, criteria: [{ key: "quality", weight: 3000 }] }, "ana").id!;
  // A draft is never shown: before publishing, Lena's invitations are empty.
  assert.ok(s.invite(ev, fab).ok); assert.ok(s.invite(ev, con).ok);
  let v = P.view(lena, fab); assert.ok(isView(v)); assert.equal(v.invitations.length, 0);
  assert.ok(s.publish(ev, "ana").ok);
  // Lena bids 15.00 a box (1,500), then replaces it on 5 December with 14.00 (1,400): version 2. Carl bids 14.50 (1,450).
  assert.ok(P.bid(lena, fab, ev, [1500]).ok);
  clock.day = "2026-12-05"; const fp2 = P.bid(lena, fab, ev, [1400], "Delivery in 5 days").id!;
  assert.ok(P.bid(carl, con, ev, [1450]).ok);
  v = P.view(lena, fab); assert.ok(isView(v));
  const inv = v.invitations[0]!;
  assert.equal(inv.outcome, "open"); assert.deepEqual(inv.mine, { version: 2, at: "2026-12-05", fingerprint: fp2, prices: [1400], note: "Delivery in 5 days" });
  // Nothing of Contoso is in Lena's page: not its name, not its price, not that it was invited.
  const text = JSON.stringify(v); assert.ok(!text.includes("Contoso") && !text.includes(con) && !text.includes("1450"));
  // Before opening, nobody reads a price (the business included); a bid after closing is refused.
  assert.equal(s.bids(ev), null);
  clock.day = "2026-12-11";
  assert.equal(P.bid(lena, fab, ev, [1300]).why, "sr_why_late");
  v = P.view(lena, fab); assert.ok(isView(v)); assert.equal(v.invitations[0]!.outcome, "closed");
  // Opening by two people; evaluation. Totals: Fabrikam 10,000 x 1,400 / 1,000 = 14,000; Contoso 10,000 x 1,450 / 1,000 = 14,500.
  assert.ok(s.open(ev, "ana", "johnny").ok);
  assert.deepEqual(s.bids(ev)!.map((b) => [b.reg, b.total]), [[fab, 14_000], [con, 14_500]]);
  assert.ok(s.declare(ev, "ana", []).ok); assert.ok(s.score(ev, "ana", fab, "quality", 8).ok); assert.ok(s.score(ev, "ana", con, "quality", 9).ok);
  // Points: Fabrikam 7,000 x 14,000/14,000 = 7,000 + 3,000 x 8/10 = 2,400 -> 9,400. Contoso 7,000 x 14,000/14,500 = 6,758.6 -> 6,759
  //         + 3,000 x 9/10 = 2,700 -> 9,459. Contoso ranks first.
  assert.deepEqual(s.rank(ev).map((r) => [r.reg, r.points]), [[con, 9_459], [fab, 9_400]]);
  v = P.view(lena, fab); assert.ok(isView(v)); assert.equal(v.invitations[0]!.outcome, "waiting");
  assert.ok(s.recommend(ev, con, "ana").ok);
  assert.ok(s.award(ev, "johnny", { kind: "contract", from: "2026-12-12", to: "2027-12-11", cap: null }).ok);
  // Each learns only its own outcome; Lena's page still names nobody else.
  v = P.view(lena, fab); assert.ok(isView(v)); assert.equal(v.invitations[0]!.outcome, "not_won"); assert.ok(!JSON.stringify(v).includes("Contoso"));
  assert.equal(v.agreements.length, 0);
  const vc = P.view(carl, con); assert.ok(isView(vc)); assert.equal(vc.invitations[0]!.outcome, "won"); assert.equal(vc.agreements.length, 1);
  assert.ok(!JSON.stringify(vc).includes("Fabrikam") && !JSON.stringify(vc).includes("1400"));
});

test("STK-01B standalone 3: release orders confirmed with a ship day, the scorecard and a certificate renewed", () => {
  const x = setup(false), { clock, s, P, lena, fab, con, carl } = x; approveBoth(x);
  const ev = s.createEvent({ title: "Bolts 2027", kind: "rfq", lines: [{ sku: "BOLT-10", qty: 10_000, unit: "box" }], closes: "2026-12-10", priceWeight: 7000, criteria: [{ key: "quality", weight: 3000 }] }, "ana").id!;
  s.invite(ev, fab); s.invite(ev, con); s.publish(ev, "ana");
  P.bid(lena, fab, ev, [1400]); P.bid(carl, con, ev, [1450]);
  clock.day = "2026-12-11"; s.open(ev, "ana", "johnny"); s.declare(ev, "ana", []); s.score(ev, "ana", fab, "quality", 8); s.score(ev, "ana", con, "quality", 9);
  s.recommend(ev, con, "ana"); s.award(ev, "johnny", { kind: "contract", from: "2026-12-12", to: "2027-12-11", cap: null });
  const ag = s.events[0]!.agreement!;
  // REL-1001 on 12 December: 5 boxes (5,000) at 14.50 -> 5,000 x 1,450 / 1,000 = 7,250 (72.50), due 20 December.
  clock.day = "2026-12-12"; const rel = s.release(ag, [{ sku: "BOLT-10", qty: 5_000 }], "2026-12-20", "ana");
  assert.equal(rel.value, 7_250);
  // Carl confirms shipping by 18 December (on time); Lena cannot confirm or even see Contoso's order.
  assert.equal(P.confirmRelease(lena, fab, rel.id!, "2026-12-18").why, "su_why_not_yours");
  assert.ok(P.confirmRelease(carl, con, rel.id!, "2026-12-22").ok);
  assert.equal(P.confirmations()[0]!.late, true, "22 December is after the due day 20 December: shown as late, not refused");
  assert.ok(P.confirmRelease(carl, con, rel.id!, "2026-12-18").ok);
  let vc = P.view(carl, con); assert.ok(isView(vc));
  assert.deepEqual(vc.releases[0]!.confirmed, { day: "2026-12-12", shipBy: "2026-12-18", late: false });
  // Goods in on 19 December, all 5,000 good. Carl's scorecard: on time 1 of 1 = 10,000; quality 5,000/5,000 = 10,000; bids
  // answered 1 of 1 = 10,000; overall 10,000 x 40% + 10,000 x 40% + 10,000 x 20% = 10,000.
  assert.ok(s.receiveRelease(rel.id!, "2026-12-19", 5_000, 0).ok);
  vc = P.view(carl, con); assert.ok(isView(vc));
  assert.deepEqual(vc.scorecard, { on_time: 10_000, quality: 10_000, response: 10_000, overall: 10_000, deliveries: 1 });
  // Lena: no deliveries (0 and 0), bids answered 1 of 1 = 10,000; overall 0 + 0 + 10,000 x 20% = 2,000. No release order shows.
  const v = P.view(lena, fab); assert.ok(isView(v));
  assert.deepEqual(v.scorecard, { on_time: 0, quality: 0, response: 10_000, overall: 2_000, deliveries: 0 }); assert.equal(v.releases.length, 0);
  // Renewal: on 25 March 2027 Fabrikam's quality certificate (31 March) is expiring (6 days <= 30). On 1 April it has expired: the
  // supplier is held out of new events. Lena sends the renewal (to 31 March 2028); once Johnny accepts it, Fabrikam is eligible again.
  clock.day = "2027-03-25"; let lv = P.view(lena, fab); assert.ok(isView(lv)); assert.equal(lv.certs[0]!.state, "expiring");
  clock.day = "2027-04-01"; lv = P.view(lena, fab); assert.ok(isView(lv)); assert.equal(lv.standing, "certificate_expired");
  const ev2 = s.createEvent({ title: "Nuts 2027", kind: "rfq", lines: [{ sku: "NUT-10", qty: 1_000, unit: "box" }], closes: "2027-04-15", priceWeight: 10000, criteria: [] }, "ana").id!;
  assert.equal(s.invite(ev2, fab).why, "sr_why_not_eligible");
  const ren = P.sendCertificate(lena, fab, { kind: "quality", number: "Q-1001", expires: "2028-03-31" }, "LODOC-FAB-ISO-2028").id!;
  assert.ok(P.decide("johnny", ren, true).ok);
  lv = P.view(lena, fab); assert.ok(isView(lv)); assert.equal(lv.standing, "approved"); assert.deepEqual(lv.certs.map((c) => [c.number, c.expires, c.state]), [["Q-1001", "2028-03-31", "valid"]]);
  assert.ok(s.invite(ev2, fab).ok);
});

test("STK-01B joined: a self-registered supplier joins LynkAcc's supplier list when approved", () => {
  const x = setup(true), { s, fab, con } = x; approveBoth(x);
  // Fabrikam was registered by Lena's portal account and approved by the owner: it joins LynkAcc's list, approved by the owner.
  const sup = s.sups!.find("Fabrikam")!;
  assert.equal(sup.state, "approved"); assert.equal(sup.approvedBy, "owner"); assert.equal(sup.addedBy, "portal:acct-lena");
  assert.equal(s.reg(fab)!.supplierId, sup.id); assert.equal(s.reg(fab)!.validUntil, "2027-12-01");
  assert.equal(s.sups!.find("Contoso")!.approvedBy, "johnny"); assert.ok(s.reg(con)!.supplierId);
});

test("STK-01B details: a supplier changes its own bank details through the portal; nothing changes until the business says yes", () => {
  const x = setup(true), { s, P, lena, fab } = x; approveBoth(x);
  const old = s.reg(fab)!.bank, view = () => P.view(lena, fab) as SuView, sup = () => s.sups!.find("Fabrikam")!;
  const next = { iban: "DE89 3704 0044 0532 0130 00", holder: "Fabrikam Ltd" };   // the published example IBAN; its last four signs are 3000
  // Refusals in order: a wrong IBAN, no letter from the bank, no step-up.
  assert.ok(P.sendDetail(lena, fab, "bank", { ...next, iban: "DE88 3704 0044 0532 0130 00" }, "LODOC-B1", true).why);
  assert.equal(P.sendDetail(lena, fab, "bank", next, " ", true).why, "su_why_evidence");
  assert.equal(P.sendDetail(lena, fab, "bank", next, "LODOC-B1", false).why, "step_up"); assert.equal(s.sups!.waiting().length, 0);
  const id = P.sendDetail(lena, fab, "bank", next, "LODOC-B1", true).id!; assert.ok(id);
  assert.equal(P.sendDetail(lena, fab, "bank", next, "LODOC-B1", true).why, "su_why_state", "one waiting change per detail");
  assert.deepEqual([s.reg(fab)!.bank, sup().bank], [old, old]); assert.equal(s.sups!.waiting().length, 1, "LynkAcc holds the supplier too");
  const shown = JSON.stringify([view(), P.log]); assert.ok(shown.includes("Fabrikam Ltd · …3000")); assert.ok(!/0532|05320130/.test(shown), "never a whole account number");
  assert.equal(P.decide("ana", id, true).ok, false, "staff cannot accept"); assert.ok(P.decide("johnny", id, true).ok);
  assert.deepEqual([s.reg(fab)!.bank, sup().bank], [next, next]); assert.equal(s.sups!.waiting().length, 0);
  // Turned down with a reason: the old name stays in both places.
  const nm = P.sendDetail(lena, fab, "legal_name", "Fabrikam Holdings Ltd", "", true).id!, was = sup().legal_name;
  assert.ok(P.decide("johnny", nm, false, "No proof").ok); assert.deepEqual([s.reg(fab)!.legal_name, sup().legal_name], [was, was]); assert.equal(s.sups!.waiting().length, 0);
});
