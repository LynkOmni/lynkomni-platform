/** Johnny's task FIL-01 (catalog/requirements.v1.json): "Contract lifecycle". Johnny, at Microsoft, keeps the master agreement with the
 *  invented sample customer Fabrikam Global in LynkFiles: clauses from the library, a change while it is out for signature, an
 *  identity-checked signature, an amendment, a repeating obligation, renewal alerts, an automatic renewal and a legal hold. Passes when
 *  a signer signs only the exact version they saw and nothing under hold changes. Proves CPQ-003 (its contract part) and DOC-001.
 *
 *  TST-001: every expected figure and date is a constant worked out by hand (the working is beside it), never computed by the code
 *  under test. Money is whole cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveContracts, ctAddMonths } from "../src/contractlive.js";
import type { Terms } from "../src/contractlive.js";

const PEOPLE = [{ id: "johnny", role: "staff" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }];
const ACCOUNT = "Fabrikam Global (sample)";
const TERMS: Terms = { start: "2027-01-01", end: "2027-12-31", value: 120_000_000, currency: "USD", renewal: "auto", notice_days: 60, term_months: 12 };

function setUp() {
  const clock = { day: "2026-12-10" };
  const k = new LiveContracts(PEOPLE, () => clock.day);
  assert.ok(k.saveClause("scope", "Scope", "Microsoft supplies laptops and care plans to Fabrikam Global.").ok);
  assert.ok(k.saveClause("pay", "Payment", "Invoices are paid within 30 days.").ok);
  assert.ok(k.saveClause("law", "Governing law", "The law named in the order form applies.").ok);
  return { clock, k };
}

test("FIL-01: the signer signs only the exact version seen; a change while out makes a new version and cancels the request", () => {
  const { clock, k } = setUp();
  const d = k.draft({ kind: "master", title: "Master supply agreement", account: ACCOUNT, clauses: ["scope", "pay", "law"], terms: TERMS }, "johnny");
  assert.ok(d.ok); const n = Number(d.id);
  assert.equal(k.contract(n)!.versions.length, 1);
  assert.ok(k.send(n, ["buyer@fabrikam.example"], "identity_checked", "johnny").ok);
  const first = k.contract(n)!.sign!, v1 = k.current(k.contract(n)!).hash;
  assert.ok(k.signer.see(first, "buyer@fabrikam.example", v1).ok);
  // The payment clause changes in the library and Johnny takes it into the contract while it is out.
  assert.ok(k.saveClause("pay", "Payment", "Invoices are paid within 45 days.").ok);
  assert.ok(k.revise(n, { clauses: ["scope", "pay", "law"] }, "johnny").ok);
  assert.equal(k.contract(n)!.versions.length, 2);                      // v1 kept, v2 added
  assert.equal(k.signer.state(k.signer.req(first)!), "cancelled");      // the old request is cancelled
  assert.equal(k.contract(n)!.state, "draft");
  assert.equal(k.signer.sign(first, "buyer@fabrikam.example", v1).ok, false);   // signing the old version is refused
  assert.equal(k.contract(n)!.versions[0]!.clauses[1]!.text, "Invoices are paid within 30 days.");   // v1 stays as it was
  assert.equal(k.contract(n)!.versions[1]!.clauses[1]!.text, "Invoices are paid within 45 days.");
  assert.notEqual(k.contract(n)!.versions[1]!.hash, v1);
  // v2 goes out; the signer saw v1 only, so signing v2 without seeing it is refused, and a wrong fingerprint is refused.
  assert.ok(k.send(n, ["buyer@fabrikam.example"], "identity_checked", "johnny").ok);
  const second = k.contract(n)!.sign!, v2 = k.current(k.contract(n)!).hash;
  assert.equal(k.signer.sign(second, "buyer@fabrikam.example", v2).why, "sg_why_not_seen");
  assert.ok(k.signer.see(second, "buyer@fabrikam.example", v1).ok);
  assert.equal(k.signer.sign(second, "buyer@fabrikam.example", v1).why, "sg_why_changed");
  assert.ok(k.signer.see(second, "buyer@fabrikam.example", v2).ok);
  clock.day = "2026-12-14";
  assert.ok(k.signer.sign(second, "buyer@fabrikam.example", v2).ok);
  assert.equal(k.settle(n), "out_for_signature");                       // waiting for the identity partner
  assert.ok(k.signer.partnerAnswer(second, "buyer@fabrikam.example", true).ok);
  assert.equal(k.settle(n), "active");
  assert.equal(k.contract(n)!.signedVersion, 2);
  assert.equal(k.contract(n)!.active_from, "2026-12-14");
  // A signed contract never changes again, and a sent one is never deleted.
  assert.equal(k.revise(n, { terms: { value: 1 } }, "johnny").why, "ct_why_signed");
  assert.equal(k.remove(n, "omar").why, "ct_why_keep");
});

test("FIL-01: amendments, obligations, renewal alerts, automatic renewal", () => {
  const { clock, k } = setUp();
  const n = Number(k.draft({ kind: "master", title: "Master supply agreement", account: ACCOUNT, clauses: ["scope", "pay", "law"], terms: TERMS }, "johnny").id);
  // An amendment needs an active master.
  assert.equal(k.draft({ kind: "amendment", parent: n, title: "Amendment 1", account: ACCOUNT, clauses: ["pay"], terms: TERMS }, "johnny").why, "ct_why_master_active");
  assert.ok(k.send(n, ["buyer@fabrikam.example"], "simple", "johnny").ok);
  const h = k.current(k.contract(n)!).hash, r = k.contract(n)!.sign!;
  k.signer.see(r, "buyer@fabrikam.example", h); k.signer.sign(r, "buyer@fabrikam.example", h);
  assert.equal(k.settle(n), "active");
  assert.equal(k.inForce(n)!.value, 120_000_000);

  // Amendment 1 raises the value to $1,500,000.00 = 150,000,000 cents; the end date stays.
  clock.day = "2027-03-15";
  const a = Number(k.draft({ kind: "amendment", parent: n, title: "Amendment 1", account: ACCOUNT, clauses: ["pay"], terms: { ...TERMS, value: 150_000_000 } }, "johnny").id);
  assert.equal(k.inForce(n)!.value, 120_000_000);                        // not in force before it is signed
  assert.ok(k.send(a, ["buyer@fabrikam.example"], "simple", "johnny").ok);
  const ah = k.current(k.contract(a)!).hash, ar = k.contract(a)!.sign!;
  k.signer.see(ar, "buyer@fabrikam.example", ah); k.signer.sign(ar, "buyer@fabrikam.example", ah);
  assert.equal(k.settle(a), "active");
  assert.equal(k.inForce(n)!.value, 150_000_000);
  assert.equal(k.inForce(n)!.end, "2027-12-31");

  // Fabrikam sends a usage report every 3 months from 31 March 2027. A month with no 31st takes its last day:
  // 31 Mar, 30 Jun (June has 30), 30 Sep (September has 30), 31 Dec.
  assert.ok(k.addObligation(n, { party: "them", text: "Usage report", first: "2027-03-31", every_months: 3, owner: "johnny" }, "johnny").ok);
  const ob = k.contract(n)!.obligations[0]!;
  assert.deepEqual(k.dates(k.contract(n)!, ob, "2027-12-31"), ["2027-03-31", "2027-06-30", "2027-09-30", "2027-12-31"]);
  assert.equal(ctAddMonths("2028-01-31", 1), "2028-02-29");             // 2028 is a leap year
  clock.day = "2027-07-05";
  assert.ok(k.markDone(n, 1, "2027-03-31", "johnny").ok);
  assert.deepEqual(k.overdue(n), [{ obligation: 1, due: "2027-06-30" }]);
  assert.equal(k.markDone(n, 1, "2027-04-30", "johnny").why, "ct_why_dates");   // not one of its dates

  // Notice by: 31 Dec 2027 less 60 days = 1 Nov 2027 (30 days back is 1 Dec, 30 more is 1 Nov).
  assert.equal(k.noticeBy(n), "2027-11-01");
  // Aug 2 -> Nov 1 = 29 + 30 + 31 + 1 = 91 days: no alert yet.
  assert.equal(k.alert(n, "2027-08-02"), null);
  assert.equal(k.alert(n, "2027-08-03"), 90);                            // Aug 3 -> Nov 1 = 28 + 30 + 31 + 1 = 90
  assert.equal(k.alert(n, "2027-09-02"), 60);                            // Sep 2 -> Nov 1 = 28 + 31 + 1 = 60
  assert.equal(k.alert(n, "2027-10-02"), 30);                            // Oct 2 -> Nov 1 = 29 + 1 = 30
  assert.equal(k.alert(n, "2027-11-02"), null);                          // past the notice day
  // No notice was given, so on 1 Jan 2028 the term runs on by 12 months to 31 Dec 2028.
  clock.day = "2028-01-01";
  assert.equal(k.giveNotice(n, "omar").why, "ct_why_notice_late");
  assert.deepEqual(k.tick(), { renewed: [n], expired: [], held: [] });
  assert.equal(k.inForce(n)!.end, "2028-12-31");
  assert.equal(k.contract(n)!.state, "active");
  // This time notice is given in time (by 31 Dec 2028 less 60 days = 1 Nov 2028; 2028 is a leap year but the days back are in Nov and Dec).
  assert.equal(k.noticeBy(n), "2028-11-01");
  clock.day = "2028-10-01";
  assert.ok(k.giveNotice(n, "omar").ok);
  clock.day = "2029-01-01";
  assert.deepEqual(k.tick(), { renewed: [], expired: [n], held: [] });
  assert.equal(k.contract(n)!.state, "expired");
});

test("FIL-01: nothing under legal hold changes; only an owner or manager sets and lifts it, with a reason", () => {
  const { clock, k } = setUp();
  const n = Number(k.draft({ kind: "master", title: "Master supply agreement", account: ACCOUNT, clauses: ["scope", "pay", "law"], terms: TERMS }, "johnny").id);
  assert.ok(k.send(n, ["buyer@fabrikam.example"], "simple", "johnny").ok);
  const h = k.current(k.contract(n)!).hash, r = k.contract(n)!.sign!;
  k.signer.see(r, "buyer@fabrikam.example", h); k.signer.sign(r, "buyer@fabrikam.example", h); k.settle(n);
  assert.ok(k.addObligation(n, { party: "us", text: "Quarterly review", first: "2027-03-31", every_months: 3, owner: "ana" }, "ana").ok);

  assert.equal(k.setHold(n, "johnny", "Dispute over delivery").why, "ct_why_hold_role");
  assert.equal(k.setHold(n, "ana", "  ").why, "ct_why_reason");
  assert.ok(k.setHold(n, "ana", "Dispute over delivery").ok);
  const before = JSON.stringify(k.contract(n));
  clock.day = "2027-04-02";
  assert.equal(k.revise(n, { terms: { value: 1 } }, "ana").why, "ct_why_held");
  assert.equal(k.addObligation(n, { party: "us", text: "x", first: "2027-05-01", every_months: 0, owner: "ana" }, "ana").why, "ct_why_held");
  assert.equal(k.markDone(n, 1, "2027-03-31", "ana").why, "ct_why_held");
  assert.equal(k.attach(n, "Delivery note 7", "ana").why, "ct_why_held");
  assert.equal(k.giveNotice(n, "omar").why, "ct_why_held");
  assert.equal(k.terminate(n, "omar", "Breach").why, "ct_why_held");
  assert.equal(k.remove(n, "omar").why, "ct_why_held");
  assert.equal(k.draft({ kind: "amendment", parent: n, title: "Amendment 1", account: ACCOUNT, clauses: ["pay"], terms: TERMS }, "ana").why, "ct_why_held");
  // The term ends while held: the record stays exactly as it was.
  clock.day = "2028-01-02";
  assert.deepEqual(k.tick(), { renewed: [], expired: [], held: [n] });
  assert.equal(JSON.stringify(k.contract(n)), before);
  // LynkCRM sees a frozen copy marked held.
  const copy = k.statusFor(ACCOUNT);
  assert.equal(copy.length, 1); assert.equal(copy[0]!.held, true); assert.ok(Object.isFrozen(copy) && Object.isFrozen(copy[0]));
  // Lifted by the owner with a reason; the next day's check catches up the renewal (31 Dec 2027 + 12 months = 31 Dec 2028).
  assert.equal(k.liftHold(n, "johnny", "Settled").why, "ct_why_hold_role");
  assert.ok(k.liftHold(n, "omar", "Settled").ok);
  assert.deepEqual(k.tick(), { renewed: [n], expired: [], held: [] });
  assert.equal(k.inForce(n)!.end, "2028-12-31");
  assert.deepEqual(k.contract(n)!.history.filter((x) => x.what.startsWith("hold")).map((x) => [x.what, x.who, x.note]),
    [["hold_set", "ana", "Dispute over delivery"], ["hold_lifted", "omar", "Settled"]]);
  assert.ok(k.terminate(n, "omar", "Ended by agreement").ok);
});
