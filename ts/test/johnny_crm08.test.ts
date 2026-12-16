/** Johnny's task CRM-08 (catalog/requirements.v1.json): "Service at scale", at Microsoft with an invented sample support team and
 *  customers. 500 cases across chat, email and the portal; routing by skills, language, entitlement, availability, business hours
 *  and workload; service levels timed in business hours with pauses and a holiday; escalation; notes that never reach the customer;
 *  the collision guard and saved replies; knowledge with review, versions and translations; quality reviews; satisfaction hidden
 *  below 5 answers; root causes, reopening and closing; and a field visit captured offline with its clash. Passes when service
 *  levels are timed correctly, internal notes never reach the customer and results are hidden below 5. Every expected figure is
 *  worked out beside it (TST-001). Proves SVC-001 to SVC-005, ENG-001 and MOB-001. Times are minutes since 1970 (UTC). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveService, businessMinutes, addBusiness, sampleCalendar } from "../src/servicelive.js";
import type { SvCalendar } from "../src/servicelive.js";

const T = (y: number, m: number, d: number, h: number, mi = 0): number => Date.UTC(y, m - 1, d, h, mi) / 60_000;

function team() {
  const inbox = new LiveInbox();
  const asked: string[] = [];
  const S = new LiveService(inbox, { ask: (c) => { asked.push(c); return `srv-${c}`; } });
  // Office hours Monday to Friday 09:00 to 17:00 UTC, with Christmas Day 2026 (a Friday) as a holiday.
  const cal: SvCalendar = { ...sampleCalendar(), holidays: ["2026-12-25"] };
  S.calendars = [cal];
  const agent = (id: string, role: "agent" | "lead" | "qa_reviewer" | "knowledge_editor" | "service_manager" | "owner", skills: string[], langs: string[], ents: ("standard" | "premium")[], team = "t1") =>
    S.addAgent({ id, name: id, role, skills, langs, entitlements: ents, online: true, calendar: cal.id, team });
  agent("ana", "agent", ["billing"], ["en", "fr"], ["standard", "premium"]);
  agent("ben", "agent", ["technical"], ["en"], ["standard"]);
  agent("chloe", "agent", ["billing", "technical"], ["fr"], ["premium"]).online = false;
  agent("max", "lead", ["billing"], ["en"], ["standard"], "t2");
  agent("kim", "knowledge_editor", [], [], []);
  agent("lee", "qa_reviewer", [], [], []);
  agent("sam", "service_manager", [], [], []);
  S.addCategory({ id: "billing", skills: ["billing"], rootCause: false });
  S.addCategory({ id: "technical", skills: ["technical"], rootCause: true });
  S.addCustomer({ id: "c-contoso", org: "contoso", entitlement: "standard", calendar: cal.id });
  S.addCustomer({ id: "c-fabrikam", org: "fabrikam", entitlement: "premium", calendar: cal.id });
  const conv = (customer: string, channel: "chat" | "email" | "portal" | "phone", at: number, lang = "en") => { const id = inbox.open(channel, customer, customer === "c-contoso" ? "contoso" : "fabrikam", lang, "Sample question", at).id!; inbox.fromCustomer(id, "Hello, I need help (sample).", at); return id; };
  return { inbox, S, cal, conv, asked };
}

test("CRM-08: business minutes skip nights, weekends and the holiday", () => {
  const { cal } = team();
  // Friday 18 Dec 16:00 to Monday 21 Dec 10:00: Friday 16:00-17:00 = 60, the weekend 0, Monday 09:00-10:00 = 60. 60 + 60 = 120.
  assert.equal(businessMinutes(cal, T(2026, 12, 18, 16), T(2026, 12, 21, 10)), 120);
  // Thursday 24 Dec 16:00 to Monday 28 Dec 10:00: Thursday 60, Friday 25 Dec the holiday 0, weekend 0, Monday 60. = 120.
  assert.equal(businessMinutes(cal, T(2026, 12, 24, 16), T(2026, 12, 28, 10)), 120);
  // 90 business minutes after Thursday 24 Dec 16:30: 30 that day (to 17:00), 60 more on Monday 28 Dec from 09:00 = 10:00.
  assert.equal(addBusiness(cal, T(2026, 12, 24, 16, 30), 90), T(2026, 12, 28, 10));
});

test("CRM-08: service levels timed in business hours, paused while waiting, met and missed", () => {
  const { S, inbox, conv } = team();
  // Case A: Contoso, standard, normal priority: first answer 240, resolve 1920 business minutes (scale 10000).
  const A = S.open({ conv: conv("c-contoso", "email", T(2026, 12, 14, 16)), category: "billing", priority: "normal", severity: "sev3", at: T(2026, 12, 14, 16) }).id!;
  assert.equal(S.case(A)!.agent, "ana");                                         // billing, English, standard, online, in hours: Ana or Max; both 0 open, both last 0: "ana" < "max"
  S.answer(A, "ana", "note", "Check the invoice run first (internal).", T(2026, 12, 15, 10));
  S.answer(A, "ana", "public", "We are looking at it (sample).", T(2026, 12, 15, 10, 30));
  // First answer: Monday 16:00-17:00 = 60 + Tuesday 09:00-10:30 = 90 → 150 ≤ 240: met (the note at 10:00 does not count).
  assert.deepEqual([S.sla(A, "first", T(2026, 12, 17, 12)).elapsed, S.sla(A, "first", T(2026, 12, 17, 12)).state], [150, "met"]);
  S.setState(A, "waiting_on_customer", "ana", T(2026, 12, 15, 11));
  assert.equal(S.sla(A, "resolve", T(2026, 12, 16, 12)).state, "paused");
  S.customerWrites(A, "Here is the file (sample).", T(2026, 12, 16, 14));        // the waiting case starts again
  S.solve(A, "ana", T(2026, 12, 17, 12));
  // Resolve: Monday 16:00 to Tuesday 11:00 = 60 + 120 = 180; paused until Wednesday 14:00; Wednesday 14:00-17:00 = 180 and
  // Thursday 09:00-12:00 = 180 → 180 + 180 + 180 = 540 ≤ 1920: met.
  assert.deepEqual([S.sla(A, "resolve", T(2026, 12, 18, 9)).elapsed, S.sla(A, "resolve", T(2026, 12, 18, 9)).state], [540, "met"]);

  // Case B: Fabrikam, premium (scale 5000), high priority: first = 60 × 5000 / 10000 = 30, resolve = 960 × 0.5 = 480.
  const B = S.open({ conv: conv("c-fabrikam", "chat", T(2026, 12, 18, 16, 50)), category: "billing", priority: "high", severity: "sev2", at: T(2026, 12, 18, 16, 50) }).id!;
  assert.equal(S.target(S.case(B)!, "first"), 30);
  assert.equal(S.target(S.case(B)!, "resolve"), 480);
  S.answer(B, "ana", "public", "On it (sample).", T(2026, 12, 21, 9, 30));
  // Friday 16:50-17:00 = 10, weekend 0, Monday 09:00-09:30 = 30 → 40 > 30: missed (a 24-hour clock would have said 64 hours).
  assert.deepEqual([S.sla(B, "first", T(2026, 12, 21, 12)).elapsed, S.sla(B, "first", T(2026, 12, 21, 12)).state], [40, "missed"]);

  // Case C: Contoso, opened low with severity 1: the severity's floor makes it urgent (first 30, resolve 240).
  const C = S.open({ conv: conv("c-contoso", "phone", T(2026, 12, 24, 16, 45)), category: "billing", priority: "low", severity: "sev1", at: T(2026, 12, 24, 16, 45) }).id!;
  assert.equal(S.case(C)!.priority, "urgent");
  assert.equal(S.case(C)!.outside, true);                                         // phone is not in the standard entitlement's channels: marked, still answered
  // Monday 28 Dec 09:10: Thursday 16:45-17:00 = 15, Christmas Day and the weekend 0, Monday 10 → 25; 25 × 10000 ≥ 30 × 7500 (250,000 ≥ 225,000): at risk.
  const s = S.sla(C, "first", T(2026, 12, 28, 9, 10));
  assert.deepEqual([s.elapsed, s.state, s.due], [25, "at_risk", T(2026, 12, 28, 9, 15)]);   // due when 5 more minutes have passed: 09:15
  S.tick(T(2026, 12, 28, 9, 10));
  assert.equal(S.case(C)!.level, 1);                                              // moved to the lead by itself
  S.tick(T(2026, 12, 28, 9, 20));                                                 // 35 > 30: missed
  assert.equal(S.case(C)!.level, 2);                                              // the service manager
  assert.equal(S.escalate(C, "max", "", T(2026, 12, 28, 9, 25)).why, "reason");
  void inbox;
});

test("CRM-08: routing by skills, language, entitlement, availability, hours and workload; 500 cases", () => {
  const { S, conv, inbox } = team();
  // A technical case in French for Fabrikam (premium): skills leave Ben and Chloé, French leaves Chloé, premium keeps Chloé, but
  // Chloé is offline: it waits in the queue with the reason "availability".
  const q = S.open({ conv: conv("c-fabrikam", "portal", T(2026, 12, 15, 10), "fr"), category: "technical", priority: "normal", severity: "sev3", lang: "fr", at: T(2026, 12, 15, 10) }).id!;
  assert.deepEqual([S.case(q)!.agent, S.case(q)!.queueWhy], [null, "availability"]);
  S.agents.find((a) => a.id === "chloe")!.online = true;
  assert.equal(S.routeQueue(T(2026, 12, 15, 10, 5)), 1);
  assert.equal(S.case(q)!.agent, "chloe");
  // Outside hours (Tuesday 20:00) nobody is inside business hours.
  const late = S.open({ conv: conv("c-contoso", "chat", T(2026, 12, 15, 20)), category: "billing", priority: "normal", severity: "sev3", at: T(2026, 12, 15, 20) }).id!;
  assert.equal(S.case(late)!.queueWhy, "business_hours");

  // 500 billing cases in English for Contoso on Wednesday 16 Dec from 09:00, one a minute, on chat, email and the portal in turn.
  // Eligible: Ana and Max (billing, English, standard); Chloé has no English. Each takes at most 20 open cases (max_open), so
  // 2 × 20 = 40 are assigned. Case i arrives at 09:00 + i minutes: cases 0 to 479 arrive by 16:59, inside hours; cases 480 to
  // 499 arrive from 17:00, after hours, and wait with the reason "business_hours" (20). The rest, 480 − 40 = 440, wait with
  // the reason "workload". The late case above waits too, until routeQueue tries again inside hours.
  const ids: string[] = [];
  for (let i = 0; i < 500; i++) {
    const at = T(2026, 12, 16, 9) + i, ch = (["chat", "email", "portal"] as const)[i % 3]!;
    ids.push(S.open({ conv: conv("c-contoso", ch, at), category: "billing", priority: "normal", severity: "sev3", at }).id!);
  }
  const by = (a: string) => ids.filter((id) => S.case(id)!.agent === a).length;
  const why = (w: string) => ids.filter((id) => S.case(id)!.queueWhy === w).length;
  assert.deepEqual([by("ana"), by("max"), why("workload"), why("business_hours")], [20, 20, 440, 20]);
  // Alternating while both have room: Ana takes the 1st (0 open each, "ana" first), Max the 2nd (Ana now has 1), and so on.
  assert.deepEqual([S.case(ids[0]!)!.agent, S.case(ids[1]!)!.agent, S.case(ids[2]!)!.agent], ["ana", "max", "ana"]);
  // Channels: 500 / 3 → chat 167, email 167, portal 166.
  const ch = (c: string) => ids.filter((id) => S.case(id)!.channel === c).length;
  assert.deepEqual([ch("chat"), ch("email"), ch("portal")], [167, 167, 166]);
  // Ana solves 10 of hers at 13:00: the queue gives the 10 places out again, oldest first (the late case of Tuesday 20:00 first).
  for (const id of ids.filter((x) => S.case(x)!.agent === "ana").slice(0, 10)) S.solve(id, "ana", T(2026, 12, 16, 13));
  assert.equal(S.routeQueue(T(2026, 12, 16, 13, 1)), 10);
  assert.equal(S.case(late)!.agent, "ana");
  assert.equal(S.openFor("ana"), 20);
  const r = S.report(T(2026, 12, 16, 13, 2));
  // All cases: 1 (French) + 1 (late) + 500 = 502; solved 10. Waiting before the run: 1 late + 440 + 20 = 461; the run gives 10
  // places (1 to the late case, 9 to the oldest "workload" ones; the after-hours 20 are newer), so 461 − 10 = 451 still wait.
  assert.deepEqual([Object.values(r.byState).reduce((a, b) => a + b, 0), r.byState["solved"], r.queued], [502, 10, 451]);
  void inbox;
});

test("CRM-08: notes never reach the customer; collision guard; saved replies; portal", () => {
  const { S, inbox, conv } = team();
  const c = conv("c-contoso", "portal", T(2026, 12, 15, 10));
  const id = S.open({ conv: c, category: "billing", priority: "normal", severity: "sev3", at: T(2026, 12, 15, 10) }).id!;
  S.answer(id, "ana", "note", "Customer is on the old plan (internal).", T(2026, 12, 15, 10, 5));
  inbox.look(c, "max", T(2026, 12, 15, 10, 6));
  const held = S.answer(id, "ana", "public", "Thank you, we have it (sample).", T(2026, 12, 15, 10, 7));
  assert.deepEqual([held.ok, held.why], [false, "someone_else"]);                // Max opened it a minute ago (inside 120 seconds)
  assert.equal(S.answer(id, "ana", "public", "Thank you, we have it (sample).", T(2026, 12, 15, 10, 7), true).ok, true);
  // Staff see 3 messages (the customer's, the note, the answer); the customer and the portal see 2, never the note.
  assert.equal(inbox.staffView(c).length, 3);
  assert.equal(inbox.customerView(c).length, 2);
  const portal = S.portalCases("contoso").find((x) => x.case.id === id)!;
  assert.equal(portal.messages.some((m) => m.kind === "note"), false);
  assert.equal(S.portalCases("fabrikam").some((x) => x.case.id === id), false); // another organisation never sees it
  // Saved replies: refused while a placeholder is empty; a public answer with a placeholder left is refused too.
  const sr = inbox.addSaved("Refund", "Hello {name}, your refund of {amount} is on its way (sample).").id!;
  assert.deepEqual(inbox.fill(sr, { name: "Dana" }).missing, ["amount"]);
  assert.equal(inbox.fill(sr, { name: "Dana", amount: "20.00" }).text, "Hello Dana, your refund of 20.00 is on its way (sample).");
  assert.equal(S.answer(id, "ana", "public", "Hello {name}", T(2026, 12, 15, 11), true).why, "placeholder");
  // The customer solves it from the portal; writing again within 7 days reopens it, after 7 days opens a new linked case.
  assert.equal(S.customerSolves(id, "contoso", T(2026, 12, 15, 12)).ok, true);
  S.customerWrites(id, "It came back (sample).", T(2026, 12, 18, 9));
  assert.deepEqual([S.case(id)!.state, S.case(id)!.reopened], ["open", 1]);
  S.solve(id, "ana", T(2026, 12, 18, 10));
  const n = S.customerWrites(id, "Again (sample).", T(2026, 12, 18, 10) + 8 * 1440);
  assert.equal(S.case(n.id!)!.linkedTo, id);
  // Closed by itself 7 days after it was solved (the regular run on Friday 25 Dec 10:00, exactly 7 × 1440 minutes later).
  S.tick(T(2026, 12, 25, 10));
  assert.equal(S.case(id)!.state, "closed");
});

test("CRM-08: knowledge, quality, satisfaction, root causes and an offline field visit", () => {
  const { S, conv, asked } = team();
  // Knowledge: Ana writes, cannot approve her own; Kim (knowledge editor) publishes version 1; a French translation from version
  // 1 goes out of date when version 2 is published; a customers-only article is not shown on the portal to someone signed out.
  const kb = S.draftArticle("ana", "Change your billing address (sample)", "customers", "Open Billing, then Address.", T(2026, 12, 14, 9)).id!;
  S.submit(kb, "ana");
  assert.equal(S.approve(kb, "ana", T(2026, 12, 14, 10)).why, "role");            // Ana is not a knowledge editor
  assert.equal(S.approve(kb, "kim", T(2026, 12, 14, 10)).value, 1);
  S.translate(kb, "fr", "Ouvrez Facturation, puis Adresse.", "chloe");
  S.revise(kb, "ana", "Open Billing, then Address, then Save.", T(2026, 12, 15, 9)); S.submit(kb, "ana"); S.approve(kb, "kim", T(2026, 12, 15, 10));
  assert.deepEqual(S.outOfDate(kb), ["fr"]);
  assert.deepEqual([S.portalArticles(false).length, S.portalArticles(true).length], [0, 1]);
  const own = S.draftArticle("kim", "Own (sample)", "public", "Text.", T(2026, 12, 15, 9)).id!; S.submit(own, "kim");
  assert.equal(S.approve(own, "kim", T(2026, 12, 15, 10)).why, "own_work");

  // Root cause: a technical case needs one; "other" needs a few words.
  S.agents.find((a) => a.id === "ben")!.online = true;
  const t1 = S.open({ conv: conv("c-contoso", "chat", T(2026, 12, 15, 10)), category: "technical", priority: "normal", severity: "sev3", at: T(2026, 12, 15, 10) }).id!;
  assert.equal(S.solve(t1, "ben", T(2026, 12, 15, 11)).why, "root_cause");
  assert.equal(S.solve(t1, "ben", T(2026, 12, 15, 11), "other").why, "root_cause_note");
  S.answer(t1, "ben", "public", "Fixed (sample).", T(2026, 12, 15, 10, 30));
  assert.equal(S.solve(t1, "ben", T(2026, 12, 15, 11), "product_fault").ok, true);
  assert.deepEqual(asked, [t1]);                                                 // the satisfaction question went out through LynkSurvey once

  // Quality: Ben cannot be reviewed by himself; Lee scores accuracy 4, tone 3, resolution 4, process 2 out of 4:
  // (3500 × 4 + 2000 × 3 + 3000 × 4 + 1500 × 2) / 4 = (14,000 + 6,000 + 12,000 + 3,000) / 4 = 35,000 / 4 = 8,750 bp (87.5%).
  assert.equal(S.review(t1, "ben", { accuracy: 4, tone: 3, resolution: 4, process: 2 }, T(2026, 12, 16, 9)).why, "role");
  assert.equal(S.review(t1, "lee", { accuracy: 4, tone: 3, resolution: 4, process: 2 }, T(2026, 12, 16, 9)).value, 8750);

  // Satisfaction: Ben's 5 answers 5, 4, 4, 3, 5 = 21 / 5 = 4.20 → 420; Ana's 4 answers are hidden (fewer than 5).
  const rate = (agent: string, rating: number, i: number) => {
    const id = S.open({ conv: conv("c-contoso", "email", T(2026, 12, 16, 10) + i), category: agent === "ben" ? "technical" : "billing", priority: "normal", severity: "sev3", at: T(2026, 12, 16, 10) + i }).id!;
    S.case(id)!.agent = agent;
    S.solve(id, agent, T(2026, 12, 16, 12), agent === "ben" ? "how_to" : undefined); S.rate(id, rating);
  };
  assert.equal(S.rate(t1, 9).why, "rating");
  [3, 4, 4, 5].forEach((r, i) => rate("ben", r, i));                              // with t1 below: 5 answers
  S.rate(t1, 5);
  [5, 4, 4, 2].forEach((r, i) => rate("ana", r, 10 + i));
  const sat = S.satisfaction("agent");
  assert.deepEqual(sat.find((g) => g.group === "ben"), { group: "ben", count: 5, avg100: 420, hidden: false });   // 3+4+4+5+5 = 21 → 4.20
  assert.deepEqual(sat.find((g) => g.group === "ana"), { group: "ana", count: 4, avg100: null, hidden: true });
  const r = S.report(T(2026, 12, 16, 13));
  assert.deepEqual([r.causes["product_fault"], r.causes["how_to"]], [1, 4]);

  // Field visit: planned with parts "none"; the office changes parts to "filter" (cloud version 1); Ben's device, offline from
  // version 0, changes parts to "pump" and notes to "done": notes join, parts is a clash. Ben cannot settle it himself; Max (a
  // lead who made neither change) keeps the device's value. Sending the same sealed record again changes nothing.
  const v = S.planVisit(t1, "ben", { arrival: "10:00", parts: "none", notes: "" }).id!;
  S.cloudEdit(v, "sam", { parts: "filter" });
  const sync = S.sync(v, { device: "ben-phone", seq: 7, by: "ben", base: 0, changes: { parts: "pump", notes: "done" }, state: "done" });
  assert.deepEqual([sync.joined, sync.clashes], [["notes"], ["parts"]]);
  const clash = S.clashes[0]!;
  assert.equal(S.settle(clash.id, "ben", "device").why, "role");
  assert.equal(S.settle(clash.id, "sam", "device").why, "own_work");             // Sam made the office change
  assert.equal(S.settle(clash.id, "max", "device").ok, true);
  const visit = S.visits.find((x) => x.id === v)!;
  assert.deepEqual([visit.fields["parts"], visit.fields["notes"], visit.state], ["pump", "done", "done"]);
  assert.equal(S.sync(v, { device: "ben-phone", seq: 7, by: "ben", base: 0, changes: { parts: "other" } }).why, "repeat");
});
