/** Johnny's task HR-01 (catalog/requirements.v1.json): "Global workforce", at Microsoft with invented sample people and figures.
 *  2,000 people in 5 countries: units, positions and reporting lines; leave policies per country (monthly and upfront accrual,
 *  carry-over caps, a waiting time, holidays); requests, approvals, a clash and a cancellation; effective-dated changes (a future
 *  transfer, a back-dated promotion, a leaver, a correction); recruitment from the requisition to the hire and the joining
 *  checklist; a review cycle with objectives, calibration and release; skills and required training. LynkHR on its own: no books,
 *  no other service. Every expected figure is worked out by hand beside it (TST-001). Proves HCM-002 and HCM-004; HCM-001 and
 *  HCM-003 are exercised here and proved with pay, time and cost in step 5b (ERP-07). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveWorkforce, wfAddMonths } from "../src/workforcelive.js";
import type { Policy } from "../src/workforcelive.js";

const COUNTRIES = ["US", "IE", "DE", "IN", "JP"];
const WEEK = ["mon", "tue", "wed", "thu", "fri"];
// Each team m (1 to 12) has 32 people k (1 to 32); i = (m - 1) × 32 + (k - 1) runs 0 to 383.
const idx = (m: number, k: number): number => (m - 1) * 32 + (k - 1);
const took = (i: number): boolean => i % 4 === 0;          // k = 1, 5, 9 ... 29: 8 a team, 96 a country
const contractor = (i: number): boolean => i % 50 === 25;  // i = 25, 75 ... 375: 8 a country, none of them took leave (all odd)

test("HR-01: 2,000 people in 5 countries, exact leave, nobody approves their own, scope by reporting line, on its own", () => {
  const clock = { day: "2025-12-15" };
  const w = new LiveWorkforce(() => clock.day);
  w.users = [{ id: "owner", role: "owner" }, { id: "johnny", role: "hr" }, { id: "hr-de", role: "hr", countries: ["DE"] }];
  const pid = (ref: string): string => w.person(ref)!.id;

  // 1. The organisation (HCM-001): the company, a division per country, 3 departments and 12 teams in each. In each country a lead,
  //    3 heads (each over 4 teams), 12 managers and 384 people: 1 + 3 + 12 + 384 = 400 a country, 2,000 in all. Only the owner and
  //    HR set it up; a manager cannot.
  assert.equal(w.addUnit({ id: "MS", name: "Microsoft (sample)", kind: "company", parent: null }, "e-manager").why, "wf_why_role");
  assert.ok(w.addUnit({ id: "MS", name: "Microsoft (sample)", kind: "company", parent: null }, "owner").ok);
  assert.equal(w.addUnit({ id: "X", name: "Nowhere", kind: "team", parent: "NOPE" }, "owner").why, "wf_why_parent");
  for (const c of COUNTRIES) {
    assert.ok(w.addUnit({ id: c, name: `${c} division`, kind: "division", parent: "MS" }, "johnny").ok);
    assert.ok(w.addPosition({ id: `${c}-LEAD`, title: "Country lead", unit: c, reportsTo: null, budget: 30_000_000, currency: "USD" }, "johnny").ok);
    for (let h = 1; h <= 3; h++) {
      assert.ok(w.addUnit({ id: `${c}-D${h}`, name: `Department ${h}`, kind: "department", parent: c, costCentre: `CC-${c}-${h}` }, "johnny").ok);
      assert.ok(w.addPosition({ id: `${c}-H${h}`, title: "Head", unit: `${c}-D${h}`, reportsTo: `${c}-LEAD`, budget: 20_000_000, currency: "USD", courses: c === "DE" ? ["SEC-101"] : [] }, "johnny").ok);
    }
    for (let m = 1; m <= 12; m++) {
      const h = Math.ceil(m / 4);
      assert.ok(w.addUnit({ id: `${c}-T${m}`, name: `Team ${m}`, kind: "team", parent: `${c}-D${h}` }, "johnny").ok);
      assert.ok(w.addPosition({ id: `${c}-M${m}`, title: "Manager", unit: `${c}-T${m}`, reportsTo: `${c}-H${h}`, budget: 12_000_000, currency: "USD", courses: c === "DE" ? ["SEC-101"] : [] }, "johnny").ok);
      for (let k = 1; k <= 32; k++) assert.ok(w.addPosition({ id: `${c}-S${m}-${k}`, title: "Engineer", unit: `${c}-T${m}`, reportsTo: `${c}-M${m}`, budget: 9_000_000, currency: "USD" }, "johnny").ok);
    }
  }
  assert.equal(w.positions.length, 2000);
  //    Everyone joins on 1 January 2026 (a future day: no reason needed). HR for Germany cannot hire in the United States.
  assert.equal(w.hire({ ref: "E-US-LEAD", name: "Sample US lead", kind: "permanent", day: "2026-01-01", position: "US-LEAD", country: "US" }, "hr-de").why, "wf_why_scope");
  for (const c of COUNTRIES) {
    const by = c === "DE" ? "hr-de" : "johnny";
    assert.ok(w.hire({ ref: `E-${c}-LEAD`, name: `Sample ${c} lead`, kind: "permanent", day: "2026-01-01", position: `${c}-LEAD`, country: c }, by).ok);
    for (let h = 1; h <= 3; h++) assert.ok(w.hire({ ref: `E-${c}-H${h}`, name: `Sample ${c} head ${h}`, kind: "permanent", day: "2026-01-01", position: `${c}-H${h}`, country: c }, by).ok);
    for (let m = 1; m <= 12; m++) {
      assert.ok(w.hire({ ref: `E-${c}-M${m}`, name: `Sample ${c} manager ${m}`, kind: "permanent", day: "2026-01-01", position: `${c}-M${m}`, country: c }, by).ok);
      for (let k = 1; k <= 32; k++) assert.ok(w.hire({ ref: `E-${c}-S${m}-${k}`, name: `Sample ${c} person ${m}.${k}`, kind: contractor(idx(m, k)) ? "contractor" : "permanent", day: "2026-01-01", position: `${c}-S${m}-${k}`, country: c }, by).ok);
    }
  }
  assert.equal(w.staff.length, 2000);
  assert.ok(w.staff.every((e) => /^LOSTF-\d{4}-\d{4}-\d{4}$/.test(e.id)), "staff ids come from the id registry");
  assert.equal(w.placed(pid("E-DE-S1-1"), "2025-12-31"), null, "not on staff before the first day");
  assert.equal(w.placed(pid("E-DE-S1-1"), "2026-01-01")!.manager, pid("E-DE-M1"));
  assert.equal(w.placed(pid("E-DE-M5"), "2026-01-01")!.manager, pid("E-DE-H2"), "manager 5 reports to head ⌈5/4⌉ = 2");

  // 2. Leave policies (HCM-003), each the organisation's own, in half days a year:
  //    US 30 monthly, cap 10; IE 40 upfront, cap 10; DE 60 upfront, cap 20, holidays; IN 48 monthly, cap 30, 6 months' wait; JP 20 upfront, cap 40.
  const pol = (country: string, per: number, accrual: "monthly" | "upfront", cap: number, wait: number, holidays: string[] = []): Policy =>
    ({ id: `POL-${country}`, country, week: WEEK, holidays, kinds: { annual: { perYear: per, accrual, carryCap: cap, waitingMonths: wait }, sick: { perYear: 20, accrual: "upfront", carryCap: 0, waitingMonths: 0 }, unpaid: { perYear: null, accrual: "upfront", carryCap: 0, waitingMonths: 0 } } });
  assert.ok(w.setPolicy(pol("US", 30, "monthly", 10, 0), "johnny").ok);
  assert.ok(w.setPolicy(pol("IE", 40, "upfront", 10, 0), "johnny").ok);
  assert.ok(w.setPolicy(pol("DE", 60, "upfront", 20, 0, ["2026-10-03", "2026-12-25", "2026-12-26"]), "johnny").ok);
  assert.ok(w.setPolicy(pol("IN", 48, "monthly", 30, 6), "johnny").ok);
  assert.ok(w.setPolicy(pol("JP", 20, "upfront", 40, 0), "johnny").ok);
  //    Working days, Monday 21 to Thursday 31 December 2026 in Germany: 21-24 (4) + 28-31 (4) = 8; the 25th is a holiday.
  assert.equal(w.workingDays(w.policies.find((p) => p.country === "DE")!, "2026-12-21", "2026-12-31"), 8);

  //    In 2026, 96 people a country (k = 1, 5 ... 29) take Monday 3 to Friday 7 August: 5 days = 10 half days, approved by their
  //    manager. India's first try in June is refused: the 6 months' wait ends on 1 July 2026.
  clock.day = "2026-06-01";
  assert.equal(w.requestLeave({ person: pid("E-IN-S1-1"), kind: "annual", from: "2026-06-08", to: "2026-06-12" }, pid("E-IN-S1-1")).why, "wf_why_waiting");
  assert.equal(wfAddMonths("2026-01-01", 6), "2026-07-01");
  clock.day = "2026-07-20";
  for (const c of COUNTRIES) for (let m = 1; m <= 12; m++) for (let k = 1; k <= 32; k++) {
    if (!took(idx(m, k))) continue;
    const me = pid(`E-${c}-S${m}-${k}`), r = w.requestLeave({ person: me, kind: "annual", from: "2026-08-03", to: "2026-08-07" }, me);
    assert.ok(r.ok, `${c} ${m}.${k} ${r.why}`); assert.equal(r.value, 10);
    assert.ok(w.decideLeave(r.id!, true, pid(`E-${c}-M${m}`)).ok);
  }
  assert.equal(w.leave.length, 480, "96 × 5 countries");
  // LynkAssist's "Who is on leave?": the owner sees all 480, a manager only the 8 of their own 32 (96 over 12 managers), somebody without a team nothing at all, and never the reason.
  const away = w.awayFor("owner", "2026-08-05", "2026-08-05")!, own = w.awayFor(pid("E-US-M1"), "2026-08-05", "2026-08-05")!; assert.equal(away.length, 480); assert.equal(own.length, 8);
  assert.ok(own.every((x) => x.from === "2026-08-03" && x.to === "2026-08-07" && Object.keys(x).length === 3)); assert.equal(w.awayFor(pid("E-US-S1-2"), "2026-08-05", "2026-08-05"), null); assert.deepEqual(w.awayFor("owner", "2026-08-08", "2026-08-08"), []);

  // 3. Balances on 15 March 2027, worked by hand (carried into 2027 = the 2026 remainder up to the cap):
  //    US: carried min(10, 30 − 10 = 20) = 10 or min(10, 30) = 10; earned Jan and Feb ⌊30 × 2 / 12⌋ = 5        → 15 for all
  //    IE: carried 10 either way; upfront 40                                                                   → 50
  //    DE: carried min(20, 50) = 20 or min(20, 60) = 20; upfront 60                                            → 80
  //    IN: carried min(30, 38) = 30 or min(30, 48) = 30; earned ⌊48 × 2 / 12⌋ = 8                              → 38
  //    JP: carried 20 − 10 = 10 (took) or 20; upfront 20                                                       → 30 or 40
  //    Contractors earn none. Per country 392 on payroll (8 contractors); JP: 96 took and 296 did not.
  //    Total = 392×15 + 392×50 + 392×80 + 392×38 + (96×30 + 296×40) = 5,880 + 19,600 + 31,360 + 14,896 + 14,720 = 86,456 half days.
  clock.day = "2027-03-15";
  const all = w.scope("owner");
  assert.equal(all.length, 2000);
  assert.equal(all.reduce((a, p) => a + w.balance(p.id, "annual").available, 0), 86_456);
  assert.deepEqual(w.balance(pid("E-US-S1-1"), "annual"), { carried: 10, earned: 5, taken: 0, asked: 0, available: 15 });
  assert.deepEqual(w.balance(pid("E-JP-S1-1"), "annual"), { carried: 10, earned: 20, taken: 0, asked: 0, available: 30 });
  assert.deepEqual(w.balance(pid("E-JP-S1-2"), "annual"), { carried: 20, earned: 20, taken: 0, asked: 0, available: 40 });
  assert.equal(w.balance(pid("E-DE-S1-26"), "annual").available, 0, "k = 26 is i = 25, a contractor");
  //    Lapsed in the United States at the end of 2026: 96 × (20 − 10) + 296 × (30 − 10) = 960 + 5,920 = 6,880.
  assert.equal(w.scope("owner").filter((p) => p.country === "US").reduce((a, p) => a + w.lapsed(p.id, "annual", 2026), 0), 6_880);

  //    US person 1.5 asks for 12 to 23 April: 10 working days = 20 half days. A request is checked against the balance on its first
  //    day: on 12 April Jan to Mar are earned, ⌊30 × 3 / 12⌋ = 7, + 10 carried = 17. Refused, with the balance 17.
  const s15 = pid("E-US-S1-5"), m1 = pid("E-US-M1");
  const over = w.requestLeave({ person: s15, kind: "annual", from: "2027-04-12", to: "2027-04-23" }, s15);
  assert.equal(over.why, "wf_why_balance"); assert.equal(over.value, 17);
  const wk = w.requestLeave({ person: s15, kind: "annual", from: "2027-04-05", to: "2027-04-09" }, s15);   // 5 days = 10
  const half = w.requestLeave({ person: s15, kind: "annual", from: "2027-04-12", to: "2027-04-12", halfStart: true }, s15);   // 2 − 1 = 1
  assert.equal(wk.value, 10); assert.equal(half.value, 1);
  assert.equal(w.balance(s15, "annual").available, 4, "15 − 10 − 1 asked");
  assert.equal(w.requestLeave({ person: s15, kind: "annual", from: "2027-04-07", to: "2027-04-07" }, s15).why, "wf_why_overlap");
  assert.equal(w.requestLeave({ person: s15, kind: "annual", from: "2027-04-19", to: "2027-04-19" }, pid("E-US-S1-6")).why, "wf_why_own_only");
  //    Nobody approves their own; a peer manager is not above them; HR for Germany is out of scope; the manager approves.
  const mine = w.requestLeave({ person: m1, kind: "annual", from: "2027-04-19", to: "2027-04-20" }, m1);
  assert.equal(w.decideLeave(mine.id!, true, m1).why, "wf_why_own");
  assert.equal(w.decideLeave(mine.id!, true, pid("E-US-M2")).why, "wf_why_approver");
  assert.equal(w.decideLeave(mine.id!, true, "hr-de").why, "wf_why_approver");
  assert.ok(w.decideLeave(mine.id!, true, pid("E-US-H1")).ok, "manager 1's head is above them");
  assert.ok(w.decideLeave(wk.id!, true, m1).ok); assert.ok(w.decideLeave(half.id!, true, pid("E-US-LEAD")).ok, "the lead is above too");
  assert.equal(w.decideLeave(half.id!, false, m1, "").why, "wf_why_state");
  //    Cancelled before it starts, the 10 half days come back: 15 − 1 = 14.
  clock.day = "2027-03-20";
  assert.ok(w.cancelLeave(wk.id!, s15).ok);
  assert.equal(w.balance(s15, "annual").available, 14);
  //    A clash is shown, never refused: in team US 3 (32 people) half may be away. With 15 approved on 3 May the 16th is no clash
  //    ((15 + 1) × 10,000 = 160,000, not above 5,000 × 32); with 16 approved the 17th is ((16 + 1) × 10,000 = 170,000 > 160,000).
  const team3 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18];   // k = 12 is i = 75, a contractor
  const ids = team3.map((k) => { const me = pid(`E-US-S3-${k}`); const r = w.requestLeave({ person: me, kind: "annual", from: "2027-05-03", to: "2027-05-03" }, me); assert.ok(r.ok, `${k} ${r.why}`); return r.id!; });
  ids.slice(0, 15).forEach((id) => assert.ok(w.decideLeave(id, true, pid("E-US-M3")).ok));
  assert.deepEqual(w.clashes(ids[15]!), []);
  assert.ok(w.decideLeave(ids[15]!, true, pid("E-US-M3")).ok);
  assert.deepEqual(w.clashes(ids[16]!), ["2027-05-03"]);
  assert.ok(w.decideLeave(ids[16]!, true, pid("E-US-M3")).ok, "shown, not refused");
  //    Manager 3 sees only their team's requests: these 17 + the 8 of August 2026 = 25; person 3.1 sees their own 2 (2026 and 2027).
  assert.equal(w.leaveFor(pid("E-US-M3")).length, 25);
  assert.equal(w.leaveFor(pid("E-US-S3-1")).length, 2);

  // 4. Changes that take effect from a day (HCM-001).
  clock.day = "2027-03-15";
  //    A new position in team DE 2; DE person 1.3 moves there from 1 April (a future day). Transfers wait for a second person.
  assert.ok(w.addPosition({ id: "DE-S2-33", title: "Engineer", unit: "DE-T2", reportsTo: "DE-M2", budget: 9_000_000, currency: "USD" }, "hr-de").ok);
  const tr = w.change({ person: pid("E-DE-S1-3"), kind: "transfer", day: "2027-04-01", data: { position: "DE-S2-33" } }, "johnny");
  assert.ok(tr.ok);
  assert.equal(w.decideChange(tr.id!, true, "johnny").why, "wf_why_own");
  assert.equal(w.decideChange(tr.id!, true, pid("E-DE-M1")).why, "wf_why_role");
  assert.ok(w.decideChange(tr.id!, true, "hr-de").ok);
  //    A back-dated promotion (1 March, entered 15 March) needs a reason.
  assert.ok(w.addPosition({ id: "DE-S3-L", title: "Team lead", unit: "DE-T3", reportsTo: "DE-M3", budget: 10_000_000, currency: "USD" }, "hr-de").ok);
  assert.equal(w.change({ person: pid("E-DE-S3-1"), kind: "promotion", day: "2027-03-01", data: { position: "DE-S3-L" } }, "johnny").why, "wf_why_reason");
  const pr = w.change({ person: pid("E-DE-S3-1"), kind: "promotion", day: "2027-03-01", reason: "Agreed in February, entered late", data: { position: "DE-S3-L" } }, "johnny");
  assert.ok(w.decideChange(pr.id!, true, "hr-de").ok);
  assert.equal(w.placed(pid("E-DE-S3-1"), "2027-02-28")!.position, "DE-S3-1");
  assert.equal(w.placed(pid("E-DE-S3-1"), "2027-03-01")!.position, "DE-S3-L");
  assert.equal(w.positionState("DE-S3-1"), "open", "the old position is open again");
  //    DE person 1.2 leaves on 31 March (approved by a second person). The totals above were taken before these changes.
  const end = w.change({ person: pid("E-DE-S1-2"), kind: "end", day: "2027-03-31", data: {} }, "hr-de");
  assert.ok(w.decideChange(end.id!, true, "johnny").ok);
  //    A wrong part-time change is corrected, never edited: 80% entered, corrected to 60% with a reason.
  const fte = w.change({ person: pid("E-JP-S1-2"), kind: "fte_change", day: "2027-04-01", data: { fte: 8000 } }, "johnny");
  assert.equal(w.correct(fte.id!, { fte: 6000 }, "", "johnny").why, "wf_why_reason");
  assert.ok(w.correct(fte.id!, { fte: 6000 }, "Agreed 3 days a week", "johnny").ok);
  assert.equal(w.placed(pid("E-JP-S1-2"), "2027-04-02")!.fte, 6000);
  assert.deepEqual(w.history(pid("E-JP-S1-2")).map((c) => c.state), ["in_force", "corrected", "in_force"], "hire, the wrong change kept, the correction");

  //    Scope: managers see only their own people. Before 1 April DE manager 1 sees themself + 32 = 33 and head 1 sees
  //    1 + 4 managers + 4 × 32 = 133. On 1 April manager 1 has lost the leaver and the transfer: 1 + 30 = 31; head 1: 133 − 1 = 132
  //    (the transfer stays under head 1); manager 2: 1 + 33 = 34. HR for Germany sees 400, Johnny and the owner everyone.
  const dm1 = pid("E-DE-M1"), dm2 = pid("E-DE-M2"), dh1 = pid("E-DE-H1");
  assert.equal(w.scope(dm1, "2027-03-15").length, 33); assert.equal(w.scope(dh1, "2027-03-15").length, 133);
  assert.equal(w.scope(dm1, "2027-04-01").length, 31); assert.equal(w.scope(dh1, "2027-04-01").length, 132); assert.equal(w.scope(dm2, "2027-04-01").length, 34);
  assert.equal(w.scope("hr-de", "2027-03-15").length, 400); assert.equal(w.scope("johnny", "2027-03-15").length, 2000);
  assert.equal(w.scope(pid("E-DE-S5-5"), "2027-03-15").length, 1, "a person sees themself");
  assert.equal(w.inScope(dm1, pid("E-DE-S2-1")), false, "another team is out of scope");
  assert.equal(w.inScope("hr-de", pid("E-US-S1-1")), false);

  //    New joiners (back-dated ones with a reason) and their first balances, worked by hand:
  //    US joined 15 Feb (monthly 30): whole months Mar and Apr by 30 April → ⌊30 × 2 / 12⌋ = 5.
  //    IE joined 1 Apr (upfront 40): Apr to Dec = 9 months → ⌊40 × 9 / 12⌋ = 30; 0 the day before.
  //    DE joined 10 Apr (upfront 60): May to Dec = 8 → ⌊60 × 8 / 12⌋ = 40.   JP joined 1 Jul (upfront 20): 6 → ⌊20 × 6 / 12⌋ = 10.
  //    IN joined 20 Mar (monthly 48): Apr, May, Jun by 30 June → ⌊48 × 3 / 12⌋ = 12; annual leave waits until 20 September.
  for (const [c, day] of [["US", "2027-02-15"], ["IE", "2027-04-01"], ["DE", "2027-04-10"], ["JP", "2027-07-01"], ["IN", "2027-03-20"]] as const) {
    assert.ok(w.addPosition({ id: `${c}-S1-33`, title: "Engineer", unit: `${c}-T1`, reportsTo: `${c}-M1`, budget: 9_000_000, currency: "USD" }, "johnny").ok);
    assert.ok(w.hire({ ref: `E-${c}-NEW`, name: `Sample ${c} joiner`, kind: "permanent", day, position: `${c}-S1-33`, country: c, reason: day < clock.day ? "Paperwork arrived late" : "" }, "johnny").ok, c);
  }
  assert.equal(w.balance(pid("E-US-NEW"), "annual", "2027-04-30").available, 5);
  assert.equal(w.balance(pid("E-IE-NEW"), "annual", "2027-04-01").available, 30);
  assert.equal(w.balance(pid("E-IE-NEW"), "annual", "2027-03-31").available, 0);
  assert.equal(w.balance(pid("E-DE-NEW"), "annual", "2027-04-10").available, 40);
  assert.equal(w.balance(pid("E-JP-NEW"), "annual", "2027-07-01").available, 10);
  assert.equal(w.balance(pid("E-IN-NEW"), "annual", "2027-06-30").available, 12);
  assert.equal(w.requestLeave({ person: pid("E-IN-NEW"), kind: "annual", from: "2027-07-05", to: "2027-07-05" }, pid("E-IN-NEW")).why, "wf_why_waiting");

  // 5. Recruitment to onboarding (HCM-002): the leaver's position is open from 1 April.
  clock.day = "2027-04-01";
  assert.equal(w.positionState("DE-S1-2"), "open");
  const rq = w.askRequisition("DE-S1-2", "Replace the leaver", dm1);
  assert.equal(w.decideRequisition(rq.id!, true, dm1).why, "wf_why_own");
  assert.ok(w.decideRequisition(rq.id!, true, "johnny").ok);
  const a = w.apply(rq.id!, "Sample applicant A", "careers page").id!, b = w.apply(rq.id!, "Sample applicant B", "referral").id!, cId = w.apply(rq.id!, "Sample applicant C", "agency").id!;
  assert.equal(w.advance(a, pid("E-DE-S5-5")).why, "wf_why_role", "only the hiring manager or HR moves applicants");
  assert.ok(w.advance(a, dm1).ok); assert.ok(w.advance(a, dm1).ok);   // applied → screening → interview
  assert.ok(w.endApplicant(cId, "withdrawn", "Took another job").ok);
  assert.ok(w.addInterviewer(a, dm1).ok); assert.ok(w.addInterviewer(a, dm2).ok); assert.ok(w.addInterviewer(a, "johnny").ok);
  assert.ok(w.declareConflict(a, "johnny").ok, "Johnny knows the applicant");
  assert.equal(w.advance(a, dm1).why, "wf_why_scores");
  assert.ok(w.score(a, dm1, [4, 5, 4]).ok);
  assert.equal(w.scores(a), null, "sealed until manager 2 has scored");
  assert.equal(w.score(a, "johnny", [5, 5, 5]).why, "wf_why_conflict");
  assert.equal(w.score(a, dm2, [3, 4, 6]).why, "wf_why_score", "6 is above the scale of 5");
  assert.ok(w.score(a, dm2, [3, 4, 5]).ok);
  //    (4 + 5 + 4 + 3 + 4 + 5) / 6 = 25 / 6 = 4.1666… → 4.17, kept as 417 hundredths.
  assert.equal(w.scores(a), 417);
  assert.ok(w.advance(a, dm1).ok);
  //    The offer (95,000.00 a year) is above the position's budget (90,000.00): HR cannot approve it, the owner can; never the maker.
  assert.ok(w.makeOffer(a, 9_500_000, "2027-05-03", dm1).ok);
  assert.equal(w.approveOffer(a, dm1).why, "wf_why_own");
  assert.equal(w.approveOffer(a, "hr-de").why, "wf_why_owner_budget");
  assert.ok(w.approveOffer(a, "owner").ok);
  const hired = w.acceptOffer(a, { kind: "permanent", country: "DE" }, "hr-de");
  assert.ok(hired.ok);
  assert.equal(w.placed(hired.id!, "2027-05-02"), null); assert.equal(w.placed(hired.id!, "2027-05-03")!.manager, dm1);
  assert.equal(w.positionState("DE-S1-2", "2027-05-03"), "filled");
  assert.deepEqual(w.funnel(rq.id!), { applied: 0, screening: 0, interview: 0, offer: 0, hired: 1, rejected: 1, withdrawn: 1 }, "B was closed when the position was filled");
  assert.equal(w.app(b)!.why, "filled");
  assert.equal(w.joiningStep(hired.id!, "contract_signed", hired.id!).why, "wf_why_own");
  assert.ok(w.joiningStep(hired.id!, "contract_signed", "hr-de").ok);
  //    Applicants not hired lose their details 180 days after they ended: 1 April + 180 = 28 September (Apr 30 − 1 = 29, May 31 → 60,
  //    Jun 30 → 91... Sep 27 more: 29 + 31 + 30 + 31 + 31 + 28 = 180). Not on the 27th; both on the 28th. The hire keeps theirs.
  clock.day = "2027-09-27"; assert.equal(w.purge(), 0);
  clock.day = "2027-09-28"; assert.equal(w.purge(), 2);
  assert.equal(w.app(b)!.name, ""); assert.equal(w.app(a)!.name, "Sample applicant A");

  // 6. A review cycle (HCM-004) from 1 April: everyone reviewed who is on staff that day, contractors left out:
  //    2,000 − 1 leaver + 3 joiners by 1 April (US, IN, IE) − 40 contractors = 1,962.
  clock.day = "2027-04-01";
  const cy = w.createCycle("FY27 mid-year", "2027-04-01", "2027-09-30", "johnny");
  assert.equal(cy.value, 1962);
  const ds = pid("E-DE-S2-1");
  assert.equal(w.setObjectives(cy.id!, ds, [{ text: "Ship the sample feature", weight: 6000 }, { text: "Mentor a joiner", weight: 3000 }], ds).why, "wf_why_weights");
  assert.ok(w.setObjectives(cy.id!, ds, [{ text: "Ship the sample feature", weight: 6000 }, { text: "Mentor a joiner", weight: 4000 }], ds).ok);
  assert.ok(w.nextPhase(cy.id!, "johnny").ok);   // setup → self
  assert.equal(w.selfReview(cy.id!, ds, 4, dm2).why, "wf_why_own_only");
  assert.ok(w.selfReview(cy.id!, ds, 4, ds).ok);
  assert.ok(w.nextPhase(cy.id!, "johnny").ok);   // self → manager
  clock.day = "2027-08-01";
  assert.equal(w.managerReview(cy.id!, ds, 4, ds).why, "wf_why_own");
  assert.equal(w.managerReview(cy.id!, ds, 4, dh1).why, "wf_why_manager", "only the direct manager writes it");
  //    DE manager 2 rates their 33 people: three 5s, ten 4s, fifteen 3s, four 2s, one 1 (3 + 10 + 15 + 4 + 1 = 33); head 1 rates them 4.
  const team2 = w.directReports(dm2).map((p) => p.id);
  assert.equal(team2.length, 33);
  const plan = [...Array(3).fill(5), ...Array(10).fill(4), ...Array(15).fill(3), ...Array(4).fill(2), 1] as number[];
  team2.forEach((p, i) => assert.ok(w.managerReview(cy.id!, p, plan[i]!, dm2).ok));
  assert.ok(w.managerReview(cy.id!, dm2, 4, dh1).ok);
  //    Release waits: 1,962 − 34 = 1,928 reviews left.
  assert.ok(w.nextPhase(cy.id!, "johnny").ok);   // manager → calibration
  assert.equal(w.nextPhase(cy.id!, "johnny").value, 1928);
  //    The rest: every other person gets a 3 from their manager; the 5 country leads have no manager in the cycle and are excused.
  w.cycle(cy.id!)!.phase = "manager";
  let excused = 0;
  for (const p of w.cycle(cy.id!)!.people) {
    if (w.cycle(cy.id!)!.mgr[p]) continue;
    const m = w.placed(p)!.manager;
    if (m) assert.ok(w.managerReview(cy.id!, p, 3, m).ok); else { assert.ok(w.excuse(cy.id!, p, "No manager in this cycle", "johnny").ok); excused++; }
  }
  assert.equal(excused, 5);
  assert.ok(w.nextPhase(cy.id!, "johnny").ok);   // manager → calibration
  //    Manager 2 sees counts for their scope on 1 April (themself + 33): 1s 1, 2s 4, 3s 15, 4s 10 + 1 = 11, 5s 3. Never a curve.
  assert.deepEqual(w.distribution(cy.id!, dm2), [1, 4, 15, 11, 3]);
  const two = team2[plan.indexOf(2)]!;
  assert.equal(w.calibrate(cy.id!, two, 3, "", "hr-de").why, "wf_why_reason");
  assert.equal(w.calibrate(cy.id!, two, 3, "Evidence from the project review", dm2).why, "wf_why_role");
  assert.ok(w.calibrate(cy.id!, two, 3, "Evidence from the project review", "hr-de").ok);
  assert.deepEqual(w.distribution(cy.id!, dm2), [1, 3, 16, 11, 3]);
  assert.ok(w.nextPhase(cy.id!, "johnny").ok);   // calibration → released
  assert.equal(w.cycle(cy.id!)!.phase, "released");
  assert.equal(Object.keys(w.cycle(cy.id!)!.mgr).length, 1957, "1,962 − 5 excused");

  // 7. Skills and training (HCM-004): SEC-101 lasts 12 months and is required of Germany's 3 heads and 12 managers (15 people):
  //    heads 1 to 3 and managers 1 to 7 did it on 1 June 2026 (valid until 1 June 2027), managers 8 to 10 on 1 March 2026
  //    (lapsed 1 March 2027), managers 11 and 12 never.
  clock.day = "2027-04-01";
  assert.ok(w.addCourse({ id: "SEC-101", name: "Security basics", months: 12 }, "johnny").ok);
  const de15 = [...[1, 2, 3].map((h) => pid(`E-DE-H${h}`)), ...Array.from({ length: 12 }, (_, i) => pid(`E-DE-M${i + 1}`))];
  de15.slice(0, 10).forEach((p) => assert.ok(w.complete(p, "SEC-101", "2026-06-01", "hr-de").ok));
  de15.slice(10, 13).forEach((p) => assert.ok(w.complete(p, "SEC-101", "2026-03-01", "hr-de").ok));
  const gaps = w.gaps("hr-de");
  assert.equal(gaps.length, 5, "3 lapsed + 2 never");
  assert.equal(gaps.filter((g) => g.lapsed === "2027-03-01").length, 3);
  assert.equal(w.gaps(dm1).length, 0, "manager 1 did it in June, and their people's positions need no course");
  assert.equal(w.gaps(pid("E-DE-M11")).length, 1, "manager 11 sees only their own gap");
  //    On 15 April the 10 June completions are 47 days from lapsing (Apr 15 → May 15 = 30, → Jun 1 = 17): the 60-day reminder.
  assert.deepEqual([...new Set(w.expiring("hr-de", "2027-04-15").map((x) => x.stage))], [60]);
  assert.equal(w.expiring("hr-de", "2027-04-15").length, 10);
  assert.ok(w.addSkill("TS", "TypeScript", "johnny").ok);
  assert.equal(w.setLevel(ds, "TS", 3, ds).why, "wf_why_own");
  assert.equal(w.setLevel(ds, "TS", 3, dm1).why, "wf_why_scope");
  assert.ok(w.setLevel(ds, "TS", 3, dm2).ok);
  assert.equal(w.setLevel(ds, "TS", 5, dm2).why, "wf_why_score", "levels run 1 to 4");
});
