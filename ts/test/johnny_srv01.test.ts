/** Johnny's task SRV-01 (catalog/requirements.v1.json): "Global feedback programme", at Microsoft with an invented sample
 *  organisation and customers. A relationship NPS survey in 10 languages across regions, countries and branches, and an anonymous
 *  satisfaction survey in two; launch only when every language is complete and someone other than the builder approves; the
 *  contact rules; results hidden below 5 answers at every level (and a second part hidden so nothing can be worked out by
 *  subtraction); each viewer sees only their own part and every look is logged; anonymous answers carry nobody; and every unhappy
 *  customer who agreed to be contacted gets a follow-up that closes only with an outcome, on LynkSurvey alone and then as a case on
 *  LynkCRM's service desk. Every expected figure is worked out beside it (TST-001). Proves the LynkSurvey door of SVC-005. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveFeedback, fbCasesFor, fbSuppress } from "../src/feedlive.js";
import type { FbCases } from "../src/feedlive.js";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveService, sampleCalendar } from "../src/servicelive.js";

const LANGS = ["en", "fr", "es", "pt", "de", "ar", "zh-Hans", "ja", "sw", "hi"];
const TEXT: Record<string, string> = { intro: "{company} would like your view (sample).", score: "How likely are you to recommend us? (sample)", reason: "What is it mostly about? (sample)", comment: "Anything else? (sample)", contact_ok: "May we contact you about your answer? (sample)" };

/** The organisation: Global, two regions, three countries, four branches; its people; and 24 sample customers. */
function org(cases: FbCases | null = null) {
  const F = new LiveFeedback(cases);
  const u = (id: string, parent: string | null, kind: "global" | "region" | "country" | "branch") => assert.ok(F.addUnit({ id, name: `${id} (sample)`, parent, kind }).ok, id);
  u("g", null, "global"); u("emea", "g", "region"); u("apac", "g", "region");
  u("fr", "emea", "country"); u("ke", "emea", "country"); u("jp", "apac", "country");
  u("paris", "fr", "branch"); u("lyon", "fr", "branch"); u("nairobi", "ke", "branch"); u("tokyo", "jp", "branch");
  const p = (id: string, role: "owner" | "cx_lead" | "unit_lead" | "analyst" | "follow_up", unit: string) => F.addPerson({ id, name: `${id} (sample)`, role, unit });
  p("owner", "owner", "g"); p("amara", "cx_lead", "g"); p("ben", "cx_lead", "g");
  p("elena", "unit_lead", "emea"); p("kenji", "unit_lead", "apac"); p("ana", "analyst", "fr"); p("paul", "follow_up", "paris");
  const c = (id: string, unit: string, lang: string) => F.addContact({ id, unit, lang });
  for (let i = 1; i <= 8; i++) c(`p${i}`, "paris", "fr");
  for (let i = 1; i <= 3; i++) c(`l${i}`, "lyon", "fr");
  for (let i = 1; i <= 4; i++) c(`n${i}`, "nairobi", "sw");
  c("n5", "nairobi", "en"); c("n6", "nairobi", "en");
  for (let i = 1; i <= 5; i++) c(`t${i}`, "tokyo", "ja");
  c("r1", "paris", "it"); c("r2", "paris", "fr");
  return F;
}
/** The relationship NPS survey, built by Amara in all 10 languages and approved by Ben. */
function liveNps(F: LiveFeedback): string {
  const s = F.build("amara", { name: "Global NPS 2027 (sample)", kind: "relationship", metric: "nps", languages: LANGS, anonymous: false, day: "2027-01-02" }).id!;
  for (const l of LANGS) for (const [k, v] of Object.entries(TEXT)) assert.ok(F.write("amara", s, l, k as never, `${v} [${l}]`).ok);
  assert.ok(F.submit("amara", s).ok); assert.ok(F.approve("ben", s).ok);
  return s;
}
/** January's 22 answers on 8 January 2027. Scores per branch, with the reason, the language and whether the customer may be contacted. */
const JAN: [string, number, string | null, boolean][] = [
  ["p1", 10, null, false], ["p2", 10, null, false], ["p3", 9, null, false], ["p4", 9, null, false], ["p5", 8, null, false], ["p6", 7, null, false], ["p7", 6, "service", true], ["p8", 3, "price", false],
  ["l1", 10, null, false], ["l2", 9, null, false], ["l3", 5, "delivery", true],
  ["n1", 10, null, false], ["n2", 9, null, false], ["n3", 9, null, false], ["n4", 8, null, false], ["n5", 2, "quality", true], ["n6", 0, "quality", true],
  ["t1", 9, null, false], ["t2", 8, null, false], ["t3", 7, null, false], ["t4", 6, "delivery", false], ["t5", 6, "service", true],
];
function january(F: LiveFeedback, s: string): Record<string, string> {
  const sent = F.invite("amara", s, JAN.map((r) => r[0]), "2027-01-05");
  assert.equal(sent.sent.length, 22);
  const inv: Record<string, string> = {};
  sent.sent.forEach((id) => { const v = F.invites.find((i) => i.id === id)!; inv[v.contact] = id; });
  for (const [c, score, reason, ok] of JAN) assert.ok(F.answer({ invite: inv[c]! }, { score, reason: reason as never, comment: c === "l3" ? "The delivery came a week late (sample)." : "", contactOk: ok }, "2027-01-08").ok, c);
  return inv;
}

test("SRV-01 on its own: a survey in 10 languages goes live only when complete and approved by someone else; the contact rules hold", () => {
  const F = org();
  const s = F.build("amara", { name: "Global NPS 2027 (sample)", kind: "relationship", metric: "nps", languages: LANGS, anonymous: false, day: "2027-01-02" }).id!;
  for (const l of LANGS) if (l !== "ja") for (const [k, v] of Object.entries(TEXT)) F.write("amara", s, l, k as never, l === "fr" && k === "intro" ? "Votre avis compte (exemple)." : `${v} [${l}]`);
  // Missing: the 5 Japanese questions, and the French intro lost its {company}: 5 + 1 = 6.
  assert.deepEqual(F.submit("amara", s), { ok: false, why: "translations", value: 6 });
  assert.deepEqual(F.missing(s).filter((m) => m.why === "placeholders"), [{ lang: "fr", key: "intro", why: "placeholders" }]);
  for (const [k, v] of Object.entries(TEXT)) F.write("amara", s, "ja", k as never, `${v} [ja]`);
  F.write("amara", s, "fr", "intro", "{company} aimerait votre avis (exemple).");
  assert.equal(F.missing(s).length, 0);
  assert.deepEqual(F.approve("ben", s), { ok: false, why: "state" });          // not yet submitted
  assert.ok(F.submit("amara", s).ok);
  assert.deepEqual(F.approve("amara", s), { ok: false, why: "own" });          // the builder never approves her own survey
  assert.deepEqual(F.approve("elena", s), { ok: false, why: "role" });         // a unit lead does not approve
  assert.ok(F.approve("ben", s).ok);
  assert.equal(F.survey(s)!.state, "live");
  assert.deepEqual(F.write("amara", s, "en", "score", "Changed (sample)"), { ok: false, why: "state" });   // a live survey's words never change

  // Sending: the opted-out customer is never asked, an Italian speaker gets the first language, a unit lead may not send.
  F.optOut("r2");
  const a = F.invite("amara", s, ["r1", "r2"], "2027-01-05");
  assert.deepEqual([a.sent.length, a.skipped], [1, { opted_out: 1 }]);
  assert.equal(F.invites.find((i) => i.id === a.sent[0])!.lang, "en");          // "it" is not offered: the survey's first language
  assert.equal(F.questions(a.sent[0]!)!.score, `${TEXT.score} [en]`);
  assert.equal(F.invite("elena", s, ["p1"], "2027-01-05").why, "role");
  assert.deepEqual(F.invite("ana", s, ["t1", "p1"], "2027-01-05").skipped, { scope: 1 });   // Ana works in France: Tokyo is outside her part
  // r1 asked on 5 Jan: on 20 Jan 15 days < 30 rest days; on 10 Feb 36 days: sent; on 20 Mar 5 Jan is 74 days and 10 Feb 38 days back,
  // both inside the 90-day window: 2 = the most, so too often.
  assert.deepEqual(F.invite("amara", s, ["r1"], "2027-01-20").skipped, { resting: 1 });
  assert.equal(F.invite("amara", s, ["r1"], "2027-02-10").sent.length, 1);
  assert.deepEqual(F.invite("amara", s, ["r1"], "2027-03-20").skipped, { too_often: 1 });
  // An answer must be a whole number on the scale, once.
  const p = F.invite("amara", s, ["p8"], "2027-02-10").sent[0]!;
  assert.equal(F.answer({ invite: p }, { score: 11 }, "2027-02-11").why, "score");
  assert.equal(F.answer({ invite: p }, { score: 7.5 }, "2027-02-11").why, "score");
  assert.ok(F.answer({ invite: p }, { score: 8 }, "2027-02-11").ok);
  assert.equal(F.answer({ invite: p }, { score: 9 }, "2027-02-11").why, "answered");
});

test("SRV-01 on its own: results add up through the tree, hidden below 5 and protected from subtraction, each viewer in their own part", () => {
  const F = org(); const s = liveNps(F); january(F, s);
  const jan = { from: "2027-01-01", to: "2027-01-31" };
  // Global: 22 answers, promoters (9-10) 10, detractors (0-6) 7: NPS (10 - 7) / 22 = 13.64 → 136 tenths.
  // Margin: z^2 x ((P + D)n - (P - D)^2) / n^3 = 1.96^2 x (17 x 22 - 9) / 22^3 = 1.96^2 x 365 / 10648; root 36.29 → 363 tenths (±36.3 points).
  const G = F.results("owner", { surveys: [s], ...jan, unit: "g" }, "2027-01-31")!;
  assert.deepEqual([G.n, G.value, G.margin, G.good, G.mid, G.bad], [22, 136, 363, 10, 5, 7]);
  // EMEA = France 11 (P 6, D 3) + Kenya 6 (P 3, D 2) = 17, P 9, D 5: 4 / 17 = 23.53 → 235. Asia-Pacific: Tokyo 5 (P 1, D 2): -1/5 → -200.
  assert.deepEqual(G.children.map((c) => [c.unit, c.n, c.value]), [["emea", 17, 235], ["apac", 5, -200]]);
  // France: Paris 8 (P 4, D 2) and Lyon 3. Lyon is below 5, and with France's 11 shown, Paris (11 - 3) would give Lyon away: both hidden.
  const FR = F.results("owner", { surveys: [s], ...jan, unit: "fr" }, "2027-01-31")!;
  assert.deepEqual([FR.n, FR.value], [11, 273]);                                    // (6 - 3) / 11 = 27.27 → 273
  assert.deepEqual(FR.children.map((c) => [c.unit, c.hidden, c.why, c.value]), [["paris", true, "protect", null], ["lyon", true, "few", null]]);
  assert.deepEqual(FR.comments, ["The delivery came a week late (sample)."]);      // 11 answers: comments show, never a name
  // Lyon itself: 3 answers, nothing shown, not even its comment.
  const LY = F.results("owner", { surveys: [s], ...jan, unit: "lyon" }, "2027-01-31")!;
  assert.deepEqual([LY.hidden, LY.n, LY.value, LY.comments, LY.reasons], [true, null, null, [], []]);
  // Paris on its own: 8 answers, (4 - 2) / 8 = 25.0 → 250; margin 1.96^2 x (6 x 8 - 4) / 512: root 57.46 → 575.
  const PA = F.results("owner", { surveys: [s], ...jan, unit: "paris" }, "2027-01-31")!;
  assert.deepEqual([PA.n, PA.value, PA.margin], [8, 250, 575]);
  // By language at Global: English 2 and Swahili 4 are below 5; two hidden, so neither can be worked out alone.
  assert.deepEqual(G.languages.map((l) => [l.lang, l.hidden ? null : l.n, l.why]), [["en", null, "few"], ["fr", 11, null], ["ja", 5, null], ["sw", null, "few"]]);
  assert.deepEqual(fbSuppress([8, 3], true), ["protect", "few"]);
  assert.deepEqual(fbSuppress([8, 3, 2], true), [null, "few", "few"]);
  // Each viewer sees their own part; every look is logged, refusals included.
  assert.ok(F.results("elena", { surveys: [s], ...jan, unit: "emea" }, "2027-01-31"));
  assert.equal(F.results("elena", { surveys: [s], ...jan, unit: "apac" }, "2027-01-31"), null);
  assert.equal(F.results("ana", { surveys: [s], ...jan, unit: "emea" }, "2027-01-31"), null);
  assert.equal(F.results("paul", { surveys: [s], ...jan, unit: "paris" }, "2027-01-31"), null);
  assert.deepEqual(F.log.slice(-4).map((l) => [l.by, l.unit, l.ok]), [["elena", "emea", true], ["elena", "apac", false], ["ana", "emea", false], ["paul", "paris", false]]);

  // February at Paris: 8 open-link answers 10, 10, 10, 9, 9, 9, 8, 7: P 6, D 0 → 75.0 → 750, against January's 250: +500 tenths.
  for (const x of [10, 10, 10, 9, 9, 9, 8, 7]) assert.ok(F.answer({ survey: s, unit: "paris", lang: "fr" }, { score: x }, "2027-02-15").ok);
  // Real change? The margin of the difference: 1.96^2 x (44/512 + 12/512); root 64.82 → 648. 500 < 648: it could be chance.
  assert.deepEqual(F.compare("owner", { surveys: [s], unit: "paris", a: ["2027-01-01", "2027-01-31"], b: ["2027-02-01", "2027-02-28"] }, "2027-02-28"), { a: 250, b: 750, diff: 500, margin: 648, real: false });
});

test("SRV-01 on its own: anonymous answers carry nobody, and the loop is closed with every unhappy customer who agreed, never by itself", () => {
  const F = org(); const s = liveNps(F); january(F, s);
  // The anonymous satisfaction survey never asks to contact anyone, and an answer cannot say yes.
  const a = F.build("amara", { name: "Store visit (sample)", kind: "transaction", metric: "csat", languages: ["fr", "en"], anonymous: true, day: "2027-01-02" }).id!;
  assert.equal(F.write("amara", a, "fr", "contact_ok", "Pouvons-nous vous contacter ?").why, "anonymous");
  for (const l of ["fr", "en"]) for (const k of ["intro", "score", "reason", "comment"]) F.write("amara", a, l, k as never, `${k} {company} [${l}] (sample)`);
  assert.ok(F.submit("amara", a).ok); assert.ok(F.approve("owner", a).ok);
  assert.equal(F.answer({ survey: a, unit: "paris", lang: "fr" }, { score: 1, contactOk: true }, "2027-01-09").why, "anonymous");
  // 7 visits: 5, 4, 4, 2, 1, 1, 3: good (4-5) 3 of 7 = 42.86% → 429; margin 1.96^2 x 3 x 4 / 343: root 36.66 → 367.
  const reasons = [null, null, null, "service", "service", "quality", null];
  [5, 4, 4, 2, 1, 1, 3].forEach((x, i) => F.answer({ survey: a, unit: "paris", lang: "fr" }, { score: x, reason: reasons[i] as never }, "2027-01-09"));
  assert.ok(F.answers.filter((x) => x.survey === a).every((x) => x.contact === null && !x.contactOk));
  const R = F.results("owner", { surveys: [a], unit: "paris" }, "2027-01-31")!;
  assert.deepEqual([R.n, R.value, R.margin], [7, 429, 367]);

  // January's unhappy answers with consent: Paris 6 → Paul (Paris's follow-up person, normal); Lyon 5 → no one at Lyon or France, so
  // Elena (EMEA lead); Nairobi 2 and 0 → Elena, high (3 and below); Tokyo 6 → Kenji. 5 follow-ups, due two days after 8 Jan: 10 Jan.
  assert.deepEqual(F.follows.map((f) => [f.unit, f.owner, f.priority, f.due, f.state]),
    [["paris", "paul", "normal", "2027-01-10", "open"], ["lyon", "elena", "normal", "2027-01-10", "open"], ["nairobi", "elena", "high", "2027-01-10", "open"], ["nairobi", "elena", "high", "2027-01-10", "open"], ["tokyo", "kenji", "normal", "2027-01-10", "open"]]);
  const [paris, lyon, , , tokyo] = F.follows;
  assert.equal(F.closeFollow("paul", paris!.id, { outcome: "could_not_reach", note: "No answer (sample).", told: false }, "2027-01-09").why, "attempts");
  F.attempt("paul", paris!.id, "Called, no answer (sample).", "2027-01-08");
  F.attempt("paul", paris!.id, "Emailed (sample).", "2027-01-09");
  assert.ok(F.closeFollow("paul", paris!.id, { outcome: "could_not_reach", note: "Two tries (sample).", told: false }, "2027-01-09").ok);
  assert.equal(F.closeFollow("elena", lyon!.id, { outcome: "fixed", note: "Refund sent (sample).", told: false }, "2027-01-09").why, "told");
  assert.equal(F.closeFollow("elena", lyon!.id, { outcome: "fixed", note: "", told: true }, "2027-01-09").why, "note");
  assert.ok(F.closeFollow("elena", lyon!.id, { outcome: "fixed", note: "Refund sent (sample).", told: true }, "2027-01-09").ok);
  // 11 January: the two Nairobi follow-ups and Tokyo's are past their due day: overdue and passed up; nothing closes by itself.
  assert.deepEqual(F.tick("2027-01-11"), { overdue: 3 });
  assert.deepEqual(F.follows.map((f) => f.state), ["closed", "closed", "overdue", "overdue", "overdue"]);
  assert.equal(tokyo!.escalatedTo, "owner");                                   // above Kenji: no one at Japan or APAC, so the owner at Global
  assert.equal(F.closeFollow("paul", tokyo!.id, { outcome: "explained", note: "x", told: true }, "2027-01-12").why, "role");   // Paul sees only his own
  assert.equal(F.attempt("ana", tokyo!.id, "x", "2027-01-12").why, "role");    // an analyst never follows up
  assert.ok(F.closeFollow("kenji", tokyo!.id, { outcome: "explained", note: "Delay explained (sample).", told: true }, "2027-01-12").ok);
  assert.deepEqual(F.followUpsFor("paul").map((f) => f.unit), ["paris"]);
  // The loop at Global: 2 still overdue, 3 closed, 2 of them by their due day; outcomes one each.
  // Unhappy answers no one can be called about: Paris 3 and Tokyo 6 (no consent) + 3 anonymous (2, 1, 1) = 5, shown with reasons:
  // price 1 (Paris 3), quality 1, delivery 1 (Tokyo 6), service 2.
  assert.deepEqual(F.loop("owner", "g", "2027-01-12"), { open: 0, inCase: 0, overdue: 2, closed: 3, onTime: 2, outcomes: { could_not_reach: 1, fixed: 1, explained: 1 }, unreachable: 5,
    byReason: [{ reason: "price", n: 1 }, { reason: "quality", n: 1 }, { reason: "delivery", n: 1 }, { reason: "service", n: 2 }] });
  // At Paris alone: 1 + 3 = 4 such answers, below 5: hidden.
  assert.equal(F.loop("owner", "paris", "2027-01-12")!.unreachable, null);
});

test("SRV-01 joined with LynkCRM: each follow-up becomes a case on the service desk; it closes only once the case is solved", () => {
  const inbox = new LiveInbox();
  const S = new LiveService(inbox);
  S.calendars = [{ ...sampleCalendar(), days: [0, 1, 2, 3, 4, 5, 6], open: 0, close: 1440 }];   // a desk open every hour, so routing is not held by office hours
  S.addAgent({ id: "agent-sw", name: "agent-sw", role: "agent", skills: ["feedback"], langs: ["en", "sw", "fr", "ja"], entitlements: ["standard"], online: true, calendar: S.calendars[0]!.id, team: "t1" });
  S.addCategory({ id: "unhappy", skills: ["feedback"], rootCause: false });
  S.addCategory({ id: "late", skills: ["feedback"], rootCause: false });
  // LynkCRM knows the Paris, Lyon and Nairobi customers, not the Tokyo one.
  for (const c of ["p7", "l3", "n5", "n6"]) S.addCustomer({ id: c, org: `org-${c}`, entitlement: "standard", calendar: S.calendars[0]!.id });
  const minuteOf = (day: string): number => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), 10) / 60_000;
  const F = org(fbCasesFor(S, { category: { delivery: "late", other: "unhappy" }, minuteOf }));
  const s = liveNps(F); january(F, s);
  // 5 follow-ups: 4 became cases (Lyon's delivery reason in "late", the rest "unhappy"), routed to the agent; Tokyo's customer is unknown
  // to LynkCRM, so LynkSurvey keeps that follow-up itself.
  assert.deepEqual(F.follows.map((f) => [f.unit, f.state, f.caseWhy]), [["paris", "in_case", null], ["lyon", "in_case", null], ["nairobi", "in_case", null], ["nairobi", "in_case", null], ["tokyo", "open", "customer"]]);
  assert.equal(S.cases.length, 4);
  assert.deepEqual(S.cases.map((c) => [c.customer, c.category, c.priority, c.agent]), [["p7", "unhappy", "normal", "agent-sw"], ["l3", "late", "normal", "agent-sw"], ["n5", "unhappy", "high", "agent-sw"], ["n6", "unhappy", "high", "agent-sw"]]);
  assert.match(F.follows[0]!.caseRef, /^LOCASE-\d{4}-\d{4}-\d{4}$/);            // people see the case's reference, never its key
  assert.equal(inbox.messages.find((m) => m.conv === S.cases[1]!.conv)!.text, "The delivery came a week late (sample).");
  // The case is still open: the follow-up cannot close. Once the agent solves it, it closes with an outcome.
  const lyon = F.follows[1]!;
  assert.equal(F.closeFollow("elena", lyon.id, { outcome: "fixed", note: "Refund sent (sample).", told: true }, "2027-01-09").why, "case_open");
  assert.ok(S.solve(lyon.caseId!, "agent-sw", minuteOf("2027-01-09")).ok);
  assert.ok(F.closeFollow("elena", lyon.id, { outcome: "fixed", note: "Refund sent (sample).", told: true }, "2027-01-09").ok);
  // A case on the desk is timed there: past its due day it stays "in_case", passed up to the lead all the same.
  F.tick("2027-01-11");
  assert.deepEqual(F.follows.map((f) => f.state), ["in_case", "closed", "in_case", "in_case", "overdue"]);
  assert.deepEqual(F.loop("owner", "g", "2027-01-11")!.inCase, 3);
});
