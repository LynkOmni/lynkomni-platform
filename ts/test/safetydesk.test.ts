/** LynkSafety's staff desk (ts/src/safetydesk.ts and safetydeskview.ts; build section 12). Every figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SafetyDesk, szStaff } from "../src/safetydesk.js";
import type { SzBody } from "../src/safetydesk.js";
import { newSzView, safetyDeskAct, safetyDeskHtml, safetyDeskInput } from "../src/safetydeskview.js";
import { szYearHtml } from "../src/safetyyear.js";
import { cpParts } from "../src/controlview.js";

const read = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../${p}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN = Object.assign({}, read("web/fields"), read("web/shell"), read("web/emulators/control-center"));
const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_: string, x: string) => String(v[x])); };
const L = { t, esc: (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), lang: "en", person: (x: string) => x, when: (m: number) => `m${m}` };
const T = Date.UTC(2026, 5, 1) / 60_000, STAFF = { nia: "safety_lead", tom: "safety_lead", omar: "safety_staff", sue: "security_staff", ola: "owner" };
const make = (bodies: SzBody[] = [{ id: "b1", name: "Consumer Office", reasons: ["counterfeit"], until: T + 1000, stopped: false }]): SafetyDesk => { let n = 0; return new SafetyDesk(STAFF, () => `LORPT-${++n}`, () => "LOLST-", bodies); };
const target = (ref: string, owner = "shop1") => ({ kind: "offer" as const, ref: `LOLST-${ref}`, label: ref, owner, lang: "en" });
const report = (D: SafetyDesk, ref: string, reason: Parameters<SafetyDesk["live"]["report"]>[0]["reason"], who: string, at = T, owner = "shop1"): string => { const r = D.live.report({ reporter: who, target: target(ref, owner), reason, text: `${ref} text`, at }); assert.ok(r.ok, r.why); return D.live.reports.find((x) => x.id === r.id)!.case; };

test("each report is sorted once by itself, and sorting decides nothing", () => {
  const D = make(); report(D, "a", "untrue", "p1"); report(D, "a", "untrue", "p2"); report(D, "b", "danger", "p1"); const s = D.triage(T + 1);
  // untrue is usual: 4,320 minutes; danger is now: 60 minutes; two people about the same thing make one case
  assert.deepEqual(s.map((x) => [x.case, x.urgency, x.due - T, x.reports, x.why]), [["case1", "usual", 4_320, 2, "untrue:usual"], ["case2", "now", 60, 1, "danger:now"]]);
  assert.deepEqual(D.triage(T + 2), []); assert.ok(D.live.cases.every((c) => c.decided === null && c.interim === null && c.by === null)); assert.deepEqual(D.notices(), []);
});
test("danger first, then a recognised body, then what is due soonest; a body only for its subjects and its time", () => {
  const D = make(); report(D, "a", "illegal", "p1"); assert.ok(D.bodyReport("b1", { target: target("bag"), reason: "counterfeit", text: "", at: T }).ok); report(D, "c", "threat", "p2", T + 5);
  // illegal is due in 1,440 and the copy in 4,320, but the copy comes from a recognised body
  assert.deepEqual(D.queue("nia").map((c) => c.target.label), ["c", "bag", "a"]); assert.equal(D.bodyReport("b1", { target: target("x"), reason: "danger", text: "", at: T }).why, "subject"); assert.equal(D.bodyReport("b1", { target: target("x"), reason: "counterfeit", text: "", at: T + 1000 }).why, "body"); D.bodies[0]!.stopped = true; assert.equal(D.bodyReport("b1", { target: target("x"), reason: "counterfeit", text: "", at: T }).why, "body");
  assert.deepEqual(D.queue("sue"), []); assert.deepEqual(D.queue("ola"), []); assert.equal(szStaff({ nia: "safety_lead" }).length, 3);
});
test("the facts never name who reported, a person or a body, and each side is told once and only what it may know", () => {
  const D = make(), id = report(D, "bag", "counterfeit", "p1"); D.bodyReport("b1", { target: target("bag"), reason: "counterfeit", text: "", at: T }); D.live.report({ reporter: "", target: target("bag"), reason: "counterfeit", text: "", at: T }); D.live.take("omar", id, T + 1);
  assert.equal(D.decide("omar", id, { decision: "remove", rule: "counterfeit", facts: "The consumer office told us" }, T + 2).why, "names_reporter"); assert.equal(D.decide("omar", id, { decision: "remove", rule: "counterfeit", facts: "p1 told us" }, T + 2).why, "names_reporter"); assert.ok(D.decide("omar", id, { decision: "remove", rule: "counterfeit", facts: "It is a copy" }, T + 2).ok); assert.deepEqual(D.notices(), []); assert.equal(D.live.second("omar", id, true, T + 3).why, "same_person"); assert.ok(D.live.second("tom", id, true, T + 3).ok);
  // the owner, the person and the body are told; the one without an account cannot be
  const n = D.notices(); assert.deepEqual(n.map((x) => [x.message, x.account, x.decision, x.acted]), [["safety_decided", "shop1", "remove", true], ["safety_report_decided", "p1", null, true], ["safety_report_decided", "body-b1", null, true]]); assert.deepEqual(D.notices(), []);
  D.live.appeal("shop1", id, "I have the receipt", T + 10); assert.equal(D.answer("omar", id, true, "x", T + 11).why, "same_person"); assert.ok(D.answer("nia", id, true, "The receipt is real", T + 12).ok); assert.deepEqual(D.notices().map((x) => [x.account, x.restored]), [["shop1", true]]);
});
test("a body whose reports are often wrong is shown to the lead after 20 decisions, and nothing else happens", () => {
  const D = make(), go = (n: number, right: boolean): void => { D.bodyReport("b1", { target: target(`x${n}`), reason: "counterfeit", text: "", at: T }); const c = D.live.cases.at(-1)!.id; D.live.take("omar", c, T); D.decide("omar", c, { decision: right ? "hide" : "no_action", rule: "counterfeit", facts: right ? "A copy" : "" }, T); if (right) D.live.second("nia", c, true, T); };
  for (let n = 0; n < 19; n++) go(n, n < 9); assert.equal(D.bodyFigures()[0]!.look, false); go(19, false); assert.deepEqual((({ decided, right, look }) => [decided, right, look])(D.bodyFigures()[0]!), [20, 9, true]); assert.equal(D.bodies[0]!.stopped, false);
});
test("the yearly report: after the year, real counts, under 5 hidden, two different people, and it never changes", () => {
  const D = make(), Y = Date.UTC(2025, 2, 1) / 60_000; for (let n = 0; n < 9; n++) { const c = report(D, `y${n}`, n < 6 ? "counterfeit" : "untrue", `q${n}`, Y, `s${n}`); D.live.take("omar", c, Y); D.decide("omar", c, { decision: n < 5 ? "remove" : "no_action", rule: "counterfeit", facts: n < 5 ? "A copy" : "" }, Y + (n + 1) * 60); if (n < 5) D.live.second("tom", c, true, Y + (n + 1) * 60); }
  assert.equal(D.draft("omar", 2025, T).why, "role"); assert.equal(D.draft("nia", 2026, T).why, "year"); assert.ok(D.draft("nia", 2025, T).ok); const y = D.years[0]!;
  // 9 reports; 6 copies shown, 3 untrue hidden; 5 removed, 4 without a step hidden; hours 1 to 9, the middle is 5; no appeal
  assert.deepEqual(y.totals, { reports: 9, byReason: { counterfeit: 6 }, decisions: { remove: 5 }, medianHours: 5, appeals: null, restored: null });
  D.approveYear("nia", 2025, T); assert.equal(D.approveYear("nia", 2025, T).why, "same_person"); assert.equal(D.approveYear("omar", 2025, T).why, "role"); assert.deepEqual(D.publicYears(), []); D.approveYear("ola", 2025, T); assert.equal(D.publicYears().length, 1);
  assert.equal(D.draft("nia", 2025, T).why, "reason"); assert.ok(D.draft("nia", 2025, T, "Two cases were counted twice").ok); assert.equal(D.publicYears()[0]!.edition, 1); assert.ok(szYearHtml(L, D.publicYears()[0]!).includes(EN["sz_few"]!));
});
test("on screen: look, decide with rule and facts, a second person for an account, never who reported", () => {
  const D = make(), st = newSzView(), log: string[] = [], id = report(D, "bag", "scam", "p1-secret"); let me = "sue"; const act = (a: string, on = true): boolean => safetyDeskAct(D, st, L, me, on, T + 9, a, (c, w) => log.push(`${c} ${w}`)), html = (): string => safetyDeskHtml(D, L, st, me, T + 9), put = (k: string, v: string): string => safetyDeskInput(st, `szd:${k}`, v), focus = (): string | undefined => (st.msg!.fix as { focus?: string }).focus;
  assert.ok(html().includes("bag text") && !html().includes("p1-secret") && !html().includes("szd:decide")); act("szd:take", false); assert.equal(D.live.find(id)!.by, null); act("szd:take"); act("szd:decide"); assert.equal(focus(), "szDo"); assert.equal(put("decision", "close_account"), "chosen"); act("szd:decide"); assert.equal(focus(), "szFacts"); put("facts", "<b>x"); act("szd:hold:pause_orders"); assert.ok(html().includes(EN["sz_m_pause"]!)); act("szd:decide"); assert.equal(D.live.find(id)!.decided, null);
  assert.ok(html().includes(EN["ctv_second"]!) && !html().includes("szd:agree") && !html().includes("<b>x")); me = "nia"; act("szd:agree"); assert.deepEqual(D.live.find(id)!.decided!.by, ["sue", "nia"]); assert.deepEqual(log, ["case1 take", "case1 hold", "case1 decide", "case1 agree"]);
  D.live.appeal("shop1", id, "I am honest", T + 10); assert.ok(html().includes("I am honest") && !html().includes("szd:restore")); me = "tom"; act("szd:keep"); assert.equal(focus(), "szWhy"); put("why", "We checked again"); act("szd:keep"); assert.equal(D.live.find(id)!.appeal!.answer, "kept");
  me = "ola"; assert.ok(!html().includes("szd:take") && html().includes(EN["sz_year"]!)); assert.deepEqual(cpParts("safety_staff"), ["safety"]);
});
