/** LynkSafety (build section 6; rules in catalog/safety.v1.json, read through ts/src/safety.generated.ts). Every report about something
 *  unsafe, false or unfair comes through here. Reports about the same thing for the same reason join one case. Danger to a person goes
 *  first. Only a person decides, from a fixed list with the rule and the facts; closing an account needs two people. The person
 *  affected gets a statement with a way to ask for another look, answered by someone else. The reporter is never shown to the other
 *  side: a statement is refused when its facts name them. Times are whole minutes since 1970 (UTC). A refusal's why is a short code. */
import { SAFETY_RULES } from "./safety.generated.js";

const SF = SAFETY_RULES;
export type SaThing = keyof typeof SF.things;
export type SaReason = keyof typeof SF.reasons;
export type SaDecision = keyof typeof SF.decisions;
export type SaMeasure = (typeof SF.interim.measures)[number];
export type SaDesk = (typeof SF.desks)[number];
export type SaStep = (typeof SF.steps)[number];
export type SaUrgency = keyof typeof SF.first_look_minutes;
export interface SaRes { ok: boolean; why?: string; id?: string }
export interface SaTarget { kind: SaThing; ref: string; label: string; owner: string; lang: string }       // owner "": outside LynkOmni or not known
export interface SaReport { id: string; case: string; reporter: string; text: string; at: number; good: boolean | null }
export interface SaStatement { decision: SaDecision; rule: SaReason; facts: string; days: number; foundBy: (typeof SF.found_by)[number]; at: number; until: number }
export interface SaAppeal { at: number; text: string; answer: "restored" | "kept" | null; by: string; why: string; answered: number | null }
export interface SaCase {
  id: string; target: SaTarget; reason: SaReason; urgency: SaUrgency; desk: SaDesk; opened: number; due: number; foundBy: (typeof SF.found_by)[number];
  by: string | null; looked: number | null; interim: { measure: SaMeasure; by: string; from: number; to: number } | null;
  proposed: { decision: SaDecision; rule: SaReason; facts: string; days: number; by: string } | null;
  decided: { decision: SaDecision; by: string[]; at: number } | null; statement: SaStatement | null; appeal: SaAppeal | null; log: { who: string; what: string; at: number }[];
}
export interface SaStaff { id: string; desk: SaDesk }
export interface SaTotals { reports: number | null; byReason: Partial<Record<SaReason, number>>; decisions: Partial<Record<SaDecision, number>>; medianHours: number | null; appeals: number | null; restored: number | null }

const SA_DAY = 1440;
const saRule = (k: SaReason): { urgency: SaUrgency; desk: SaDesk; only?: readonly string[]; not?: readonly string[] } => SF.reasons[k];
const saOutside = (k: SaThing): boolean => (SF.things[k] as { outside?: boolean }).outside === true;
/** What can be wrong with this kind of thing, in the register's order. */
export function saReasons(kind: SaThing): SaReason[] { return (Object.keys(SF.reasons) as SaReason[]).filter((k) => { const r = saRule(k); return (r.only ? r.only.includes(kind) : true) && !(r.not?.includes(kind)); }); }
/** The latest moment a person first looks. Counted day and night. */
export const saDue = (reason: SaReason, at: number): number => at + SF.first_look_minutes[saRule(reason).urgency];
export const saUrgent = (reason: SaReason): boolean => saRule(reason).urgency === "now";
/** The middle value of whole numbers; of two middle ones the lower, so nothing is estimated. */
export function saMiddle(v: readonly number[]): number | null { if (v.length === 0) return null; const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]!; }

export class LiveSafety {
  readonly cases: SaCase[] = [];
  readonly reports: SaReport[] = [];
  private n = 0;
  /** mint: a new public report number (LORPT-, core/ids.py); prefix: the start of an identifier by its code. */
  constructor(private readonly staff: readonly SaStaff[], private readonly mint: () => string, private readonly prefix: (code: string) => string) {}

  find(id: string): SaCase | undefined { return this.cases.find((c) => c.id === id); }
  private at(who: string, c: SaCase): boolean { return this.staff.some((s) => s.id === who && s.desk === c.desk); }
  private log(c: SaCase, who: string, what: string, at: number): void { c.log.push({ who, what, at }); }
  private badTarget(t: SaTarget): string {
    if (!(t.kind in SF.things)) return "thing"; if (t.ref.trim() === "") return "ref";
    const code = (SF.things[t.kind] as { id?: string }).id; return code && t.owner !== "" && !t.ref.startsWith(this.prefix(code)) ? "ref" : "";
  }
  private join(target: SaTarget, reason: SaReason, at: number, foundBy: SaCase["foundBy"]): SaCase {
    const same = this.cases.find((c) => c.decided === null && c.reason === reason && c.target.kind === target.kind && c.target.ref === target.ref.trim()); if (same) return same;
    const r = saRule(reason), c: SaCase = { id: `case${++this.n}`, target: { ...target, ref: target.ref.trim() }, reason, urgency: r.urgency, desk: saOutside(target.kind) && r.urgency !== "now" ? "security" : r.desk, opened: at, due: saDue(reason, at), foundBy,
      by: null, looked: null, interim: null, proposed: null, decided: null, statement: null, appeal: null, log: [] };
    this.cases.push(c); return c;
  }
  /** May this person report now? Only repeated bad faith makes anyone wait, and never for danger, a child or a threat. */
  waits(reporter: string, at: number): number | null {
    if (reporter === "") return null; const R = SF.reporters;
    const last = this.reports.filter((r) => r.reporter === reporter && r.good !== null).slice(-R.limit_after); if (last.length < R.limit_after || last.some((r) => r.good) || last[last.length - 1]!.at - last[0]!.at > R.window_days * SA_DAY) return null;
    const until = last[last.length - 1]!.at + R.limit_days * SA_DAY; return at < until ? until : null;
  }
  /** A report, with or without an account (reporter ""). The same person reporting the same thing twice adds to their first report. */
  report(x: { reporter: string; target: SaTarget; reason: SaReason; text: string; at: number }): SaRes {
    const bad = this.badTarget(x.target); if (bad) return { ok: false, why: bad };
    if (!saReasons(x.target.kind).includes(x.reason)) return { ok: false, why: "reason" };
    if (Array.from(x.text).length > SF.text_max) return { ok: false, why: "long" };
    if (x.reporter !== "" && x.reporter === x.target.owner) return { ok: false, why: "own" };
    if (!saUrgent(x.reason) && this.waits(x.reporter, x.at) !== null) return { ok: false, why: "wait" };
    const c = this.join(x.target, x.reason, x.at, "report"), mine = x.reporter === "" ? undefined : this.reports.find((r) => r.case === c.id && r.reporter === x.reporter);
    if (mine) { if (x.text.trim()) mine.text = [mine.text, x.text.trim()].filter(Boolean).join("\n"); return { ok: true, id: mine.id }; }
    const id = this.mint(); this.reports.push({ id, case: c.id, reporter: x.reporter, text: x.text.trim(), at: x.at, good: null }); this.log(c, "reporter", "reported", x.at); return { ok: true, id };
  }
  /** LynkOmni's own check found something: it only opens a case, it never decides. */
  ownCheck(target: SaTarget, reason: SaReason, at: number): SaRes { const bad = this.badTarget(target); if (bad) return { ok: false, why: bad }; if (!saReasons(target.kind).includes(reason)) return { ok: false, why: "reason" }; return { ok: true, id: this.join(target, reason, at, "own_check").id }; }
  /** The desk's work: danger first, then what is due soonest, then what most people reported. */
  queue(desk: SaDesk): SaCase[] { const rank = (c: SaCase): number => (c.urgency === "now" ? 0 : 1), n = (c: SaCase): number => this.reports.filter((r) => r.case === c.id).length; return this.cases.filter((c) => c.desk === desk && c.decided === null).sort((a, b) => rank(a) - rank(b) || a.due - b.due || n(b) - n(a) || this.cases.indexOf(a) - this.cases.indexOf(b)); }
  late(at: number): string[] { return this.cases.filter((c) => c.looked === null && c.decided === null && at > c.due).map((c) => c.id); }
  take(who: string, id: string, at: number): SaRes { const c = this.find(id); if (!c) return { ok: false, why: "unknown" }; if (!this.at(who, c)) return { ok: false, why: "desk" }; if (c.decided) return { ok: false, why: "step" }; c.by = who; c.looked ??= at; this.log(c, who, "looked", at); return { ok: true, id }; }
  /** A step before the decision that can be undone; it ends by itself. */
  hold(who: string, id: string, measure: SaMeasure, at: number): SaRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" }; if (c.by !== who || c.decided) return { ok: false, why: "not_yours" };
    if (!(SF.interim.urgency as readonly string[]).includes(c.urgency) || !(SF.interim.for[measure] as readonly string[]).includes(c.target.kind)) return { ok: false, why: "measure" };
    if (c.interim) return { ok: false, why: "once" };
    c.interim = { measure, by: who, from: at, to: at + SF.interim.max_minutes }; this.log(c, who, measure, at); return { ok: true, id };
  }
  held(id: string, at: number): SaMeasure | null { const h = this.find(id)?.interim; return h && at >= h.from && at < h.to ? h.measure : null; }
  private namesReporter(c: SaCase, facts: string): boolean { const f = facts.toLowerCase(); return this.reports.some((r) => r.case === c.id && (f.includes(r.id.toLowerCase()) || (r.reporter !== "" && f.split(/[^\p{L}\p{N}_.@]+/u).some((w) => w.replace(/^@|\.$/g, "") === r.reporter.toLowerCase())))); }
  /** The decision, by the person who looked. Closing an account waits for a second person; so does any other step the desk asks it for (second). */
  decide(who: string, id: string, x: { decision: SaDecision; rule: SaReason; facts: string; days?: number; second?: boolean }, at: number): SaRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" }; if (c.by !== who || c.decided) return { ok: false, why: "not_yours" };
    if (!(x.decision in SF.decisions)) return { ok: false, why: "decision" };
    const D = SF.decisions[x.decision] as { told: boolean; two_people?: boolean; days?: readonly number[] };
    if (D.told && saOutside(c.target.kind)) return { ok: false, why: "outside" };
    if (D.told && x.facts.trim() === "") return { ok: false, why: "facts" }; if (this.namesReporter(c, x.facts)) return { ok: false, why: "names_reporter" };
    if (D.days ? !D.days.includes(x.days ?? 0) : (x.days ?? 0) !== 0) return { ok: false, why: "days" };
    c.proposed = { decision: x.decision, rule: x.rule, facts: x.facts.trim(), days: x.days ?? 0, by: who };
    if (D.two_people || x.second) { this.log(c, who, "asked_second", at); return { ok: true, id }; }
    this.settle(c, [who], at); return { ok: true, id };
  }
  /** The second person agrees, or sends it back to be looked at again. */
  second(who: string, id: string, agree: boolean, at: number): SaRes {
    const c = this.find(id); if (!c || !c.proposed || c.decided) return { ok: false, why: "step" }; if (!this.at(who, c)) return { ok: false, why: "desk" }; if (c.proposed.by === who) return { ok: false, why: "same_person" };
    if (agree) this.settle(c, [c.proposed.by, who], at); else { c.proposed = null; this.log(c, who, "sent_back", at); } return { ok: true, id };
  }
  private settle(c: SaCase, by: string[], at: number): void {
    const p = c.proposed!; c.decided = { decision: p.decision, by, at }; if (c.interim && c.interim.to > at) c.interim.to = at;
    if (p.decision !== "no_action") c.statement = { decision: p.decision, rule: p.rule, facts: p.facts, days: p.days, foundBy: c.foundBy, at, until: at + SF.appeal.days * SA_DAY };
    for (const w of by) this.log(c, w, p.decision, at);
  }
  /** Only a person marks a report as made in bad faith, and only after the decision; anything else counts as made in good faith. */
  faith(who: string, report: string, good: boolean): SaRes { const r = this.reports.find((x) => x.id === report), c = r && this.find(r.case); if (!r || !c) return { ok: false, why: "unknown" }; if (!this.at(who, c)) return { ok: false, why: "desk" }; if (!c.decided) return { ok: false, why: "step" }; r.good = good; return { ok: true, id: report }; }

  /** The person affected asks for another look, once per decision. */
  appeal(owner: string, id: string, text: string, at: number): SaRes {
    const c = this.find(id); if (!c || !c.statement || c.target.owner !== owner || owner === "") return { ok: false, why: "unknown" };
    if (text.trim() === "") return { ok: false, why: "empty" }; if (c.appeal) return { ok: false, why: "once" }; if (at > c.statement.until) return { ok: false, why: "late" };
    c.appeal = { at, text: text.trim(), answer: null, by: "", why: "", answered: null }; this.log(c, "owner", "appealed", at); return { ok: true, id };
  }
  /** Answered by someone who took no part in the decision. */
  answerAppeal(who: string, id: string, restore: boolean, why: string, at: number): SaRes {
    const c = this.find(id); if (!c || !c.appeal || c.appeal.answer) return { ok: false, why: "step" }; if (!this.at(who, c)) return { ok: false, why: "desk" };
    if (c.decided!.by.includes(who) || c.interim?.by === who) return { ok: false, why: "same_person" }; if (why.trim() === "") return { ok: false, why: "reason" }; if (this.namesReporter(c, why)) return { ok: false, why: "names_reporter" };
    Object.assign(c.appeal, { answer: restore ? "restored" : "kept", by: who, why: why.trim(), answered: at }); this.log(c, who, restore ? "restored" : "kept", at); return { ok: true, id };
  }
  /** Is a decision in force now? A limit ends after its days; a restored one never counts. */
  inForce(id: string, at: number): boolean { const c = this.find(id), s = c?.statement; return !!s && c!.appeal?.answer !== "restored" && (s.days === 0 || at < s.at + s.days * SA_DAY); }

  /** What the reporter may see: the step and whether LynkOmni acted, nothing about the other side. */
  status(report: string): { id: string; step: SaStep; acted: boolean | null; due: number } | null { const r = this.reports.find((x) => x.id === report); if (!r) return null; const c = this.find(r.case)!; return { id: r.id, step: c.decided ? "decided" : c.looked !== null ? "in_progress" : "received", acted: c.decided ? c.decided.decision !== "no_action" : null, due: c.due }; }
  mine(reporter: string): SaReport[] { return reporter === "" ? [] : this.reports.filter((r) => r.reporter === reporter).reverse(); }
  /** What the person affected may see: steps before a decision that are on now, and decisions with their statement. Never a report. */
  about(owner: string, at: number): { id: string; label: string; held: SaMeasure | null; statement: SaStatement | null; appeal: SaAppeal | null }[] {
    if (owner === "") return []; return this.cases.filter((c) => c.target.owner === owner && (c.statement !== null || this.held(c.id, at) !== null)).map((c) => ({ id: c.id, label: c.target.label, held: this.held(c.id, at), statement: c.statement, appeal: c.appeal && { ...c.appeal, by: "" } })).reverse();
  }
  /** The yearly report between two moments: real counts only, anything under 5 hidden. */
  totals(from: number, to: number): SaTotals {
    const inside = (x: number): boolean => x >= from && x < to, show = (n: number): number | null => (n < SF.totals.hide_below ? null : n);
    const rep = this.reports.filter((r) => inside(r.at)), dec = this.cases.filter((c) => c.decided && inside(c.decided.at)), app = this.cases.filter((c) => c.appeal && inside(c.appeal.at));
    const byReason: SaTotals["byReason"] = {}, decisions: SaTotals["decisions"] = {};
    for (const k of Object.keys(SF.reasons) as SaReason[]) { const n = show(rep.filter((r) => this.find(r.case)!.reason === k).length); if (n !== null) byReason[k] = n; }
    for (const k of Object.keys(SF.decisions) as SaDecision[]) { const n = show(dec.filter((c) => c.decided!.decision === k).length); if (n !== null) decisions[k] = n; }
    return { reports: show(rep.length), byReason, decisions, medianHours: show(dec.length) === null ? null : saMiddle(dec.map((c) => Math.floor((c.decided!.at - c.opened) / 60))), appeals: show(app.length), restored: show(app.filter((c) => c.appeal!.answer === "restored").length) };
  }
}
