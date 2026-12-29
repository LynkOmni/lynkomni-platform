/** The staff desk of LynkSafety (build section 12; leaders register safety: notice_and_action, trusted_flaggers, transparency), a part of LynkOmni's
 *  Control Center. The cases and decisions are ts/src/safetylive.ts; this adds what the desk needs around them: every new case sorted by itself
 *  (automation safety-triage), reports from recognised bodies right after danger to a person, who is told what once a decision stands (automation
 *  listing-review-notice), and the yearly report approved by two people. A tool never decides. Rules: catalog/safety.v1.json desk.
 *  Times are whole minutes since 1970 (UTC). */
import { SAFETY_RULES } from "./safety.generated.js";
import { GOODS_CHECKS } from "./goodschecks.generated.js";
import { LiveSafety } from "./safetylive.js";
import type { SaCase, SaDecision, SaDesk, SaReason, SaRes, SaStaff, SaTarget, SaTotals } from "./safetylive.js";

const SZ = SAFETY_RULES.desk;
/** Against an offer, a shop or an ad called a copy, two people decide (catalog/goods-checks.v1.json). */
export const szTwo = (c: SaCase | undefined, x: { decision: SaDecision; rule: SaReason }): boolean => !!c && (c.reason === GOODS_CHECKS.decisions.reason || x.rule === GOODS_CHECKS.decisions.reason) && (GOODS_CHECKS.decisions.two_people as readonly string[]).includes(x.decision);
/** A body named by LynkOmni through the Partner Hub, for its own subjects and until a day. */
export interface SzBody { id: string; name: string; reasons: readonly SaReason[]; until: number; stopped: boolean }
export interface SzSorted { case: string; desk: SaDesk; urgency: SaCase["urgency"]; due: number; reports: number; at: number; why: string }
/** One thing to tell: the message kind, whom, about which report or case, and only what that person may know. */
export interface SzNotice { message: (typeof SZ.told)["owner" | "reporter"]; account: string; about: string; decision: SaDecision | null; rule: SaReason | null; acted: boolean; until: number; restored: boolean }
export interface SzYear { year: number; totals: SaTotals; edition: number; reason: string; yes: string[]; day: number | null }
export const szStaff = (people: Readonly<Record<string, string>>): SaStaff[] => Object.entries(people).flatMap(([id, role]) => ((SZ.staff as Readonly<Record<string, readonly SaDesk[]>>)[role] ?? []).map((desk) => ({ id, desk })));
const szYearStart = (y: number): number => Date.UTC(y, 0, 1) / 60_000;

export class SafetyDesk {
  readonly live: LiveSafety;
  readonly sorted: SzSorted[] = [];
  readonly years: SzYear[] = [];
  private readonly from = new Map<string, string>();                                    // report -> the recognised body that made it
  private readonly told = new Set<string>();
  constructor(readonly people: Readonly<Record<string, string>>, mint: () => string, prefix: (code: string) => string, readonly bodies: SzBody[] = []) { this.live = new LiveSafety(szStaff(people), mint, prefix); }
  desks(who: string): readonly SaDesk[] { return (SZ.staff as Readonly<Record<string, readonly SaDesk[]>>)[this.people[who] ?? ""] ?? []; }
  lead(who: string): boolean { return this.people[who] === "safety_lead"; }

  /** Automation safety-triage: each new case once. It sorts by the register's urgency and says why; it never decides, hides or writes to anyone. */
  triage(at: number): SzSorted[] {
    const fresh = this.live.cases.filter((c) => !this.sorted.some((s) => s.case === c.id)).map((c): SzSorted => ({ case: c.id, desk: c.desk, urgency: c.urgency, due: c.due, reports: this.live.reports.filter((r) => r.case === c.id).length, at, why: `${c.reason}:${c.urgency}` }));
    this.sorted.push(...fresh); return fresh;
  }

  /** A recognised body reports. Outside its subjects, after its end day or once stopped, it is not taken as one. */
  bodyReport(body: string, x: { target: SaTarget; reason: SaReason; text: string; at: number }): SaRes {
    const b = this.bodies.find((y) => y.id === body); if (!b || b.stopped || x.at >= b.until) return { ok: false, why: "body" };
    if (!b.reasons.includes(x.reason)) return { ok: false, why: "subject" };
    const r = this.live.report({ ...x, reporter: `body-${b.id}` }); if (r.ok) this.from.set(r.id!, b.id); return r;
  }
  bodyOf(c: SaCase): SzBody | null { const r = this.live.reports.find((y) => y.case === c.id && this.from.has(y.id)); return r ? this.bodies.find((b) => b.id === this.from.get(r.id)) ?? null : null; }
  /** How often a body's decided reports led to a step; look: many decided and fewer than half right. */
  bodyFigures(): { body: SzBody; decided: number; right: number; look: boolean }[] {
    return this.bodies.map((body) => { const cs = new Set(this.live.reports.filter((r) => this.from.get(r.id) === body.id).map((r) => r.case)), done = this.live.cases.filter((c) => cs.has(c.id) && c.decided), right = done.filter((c) => c.decided!.decision !== "no_action" && c.appeal?.answer !== "restored").length;
      return { body, decided: done.length, right, look: done.length >= SZ.recognised.look_after && right * 10_000 < done.length * SZ.recognised.right_bp }; });
  }
  /** This person's work: danger first, then recognised bodies, then what is due soonest; never a case where they already took part in the waiting step. */
  queue(who: string): SaCase[] {
    const all = this.desks(who).flatMap((d) => this.live.queue(d)), rank = (c: SaCase): number => (c.urgency === "now" ? 0 : this.bodyOf(c) ? 1 : 2);
    return all.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.c.due - b.c.due || a.i - b.i).map((x) => x.c);
  }
  appeals(who: string): SaCase[] { const mine = this.desks(who); return this.live.cases.filter((c) => mine.includes(c.desk) && c.appeal !== null && c.appeal.answer === null).sort((a, b) => a.appeal!.at - b.appeal!.at); }
  /** The facts never name who reported: neither the person nor a recognised body. */
  private namesBody(c: SaCase, facts: string): boolean { const f = facts.toLowerCase(); return this.live.reports.some((r) => r.case === c.id && this.from.has(r.id) && f.includes(this.bodies.find((b) => b.id === this.from.get(r.id))!.name.toLowerCase())); }
  decide(who: string, id: string, x: { decision: SaDecision; rule: SaReason; facts: string; days?: number }, at: number): SaRes { const c = this.live.find(id); if (c && this.namesBody(c, x.facts)) return { ok: false, why: "names_reporter" }; return this.live.decide(who, id, { ...x, second: szTwo(c, x) }, at); }
  answer(who: string, id: string, restore: boolean, why: string, at: number): SaRes { const c = this.live.find(id); if (c && this.namesBody(c, why)) return { ok: false, why: "names_reporter" }; return this.live.answerAppeal(who, id, restore, why, at); }

  /** Automation listing-review-notice: who is still to be told, each thing once. The person affected hears the decision and its rule; whoever reported
   *  hears only whether LynkOmni acted; a decision that was changed is told to the person affected again. */
  notices(): SzNotice[] {
    const out: SzNotice[] = [], once = (k: string, n: SzNotice): void => { if (n.account !== "" && !this.told.has(k)) { this.told.add(k); out.push(n); } };
    for (const c of this.live.cases) {
      if (!c.decided) continue; const s = c.statement, acted = c.decided.decision !== "no_action";
      if (s) once(`${c.id}|owner`, { message: SZ.told.owner, account: c.target.owner, about: c.id, decision: s.decision, rule: s.rule, acted, until: s.until, restored: false });
      if (s && c.appeal?.answer) once(`${c.id}|again`, { message: SZ.told.owner, account: c.target.owner, about: c.id, decision: s.decision, rule: s.rule, acted, until: 0, restored: c.appeal.answer === "restored" });
      for (const r of this.live.reports) if (r.case === c.id) once(`${r.id}|reporter`, { message: SZ.told.reporter, account: r.reporter, about: r.id, decision: null, rule: null, acted, until: 0, restored: false });
    }
    return out;
  }

  /** The report of a year that is over, from the desk's own totals. A second edition says why. */
  draft(who: string, year: number, at: number, reason = ""): SaRes {
    if (!this.lead(who)) return { ok: false, why: "role" }; if (at < szYearStart(year + 1)) return { ok: false, why: "year" };
    if (this.years.some((y) => y.year === year && y.day === null)) return { ok: false, why: "twice" };
    const n = this.years.filter((y) => y.year === year).length; if (n > 0 && reason.trim() === "") return { ok: false, why: "reason" };
    this.years.push({ year, totals: this.live.totals(szYearStart(year), szYearStart(year + 1)), edition: n + 1, reason: reason.trim(), yes: [], day: null }); return { ok: true };
  }
  approveYear(who: string, year: number, at: number): SaRes {
    const y = this.years.find((x) => x.year === year && x.day === null); if (!y) return { ok: false, why: "unknown" };
    if (!this.lead(who) && this.people[who] !== "owner") return { ok: false, why: "role" }; if (y.yes.includes(who)) return { ok: false, why: "same_person" };
    y.yes.push(who); if (y.yes.length >= SZ.report.approvals) y.day = Math.floor(at / 1440); return { ok: true };
  }
  /** What the public sees: the newest edition of each approved year, the newest year first. */
  publicYears(): SzYear[] { const by = new Map<number, SzYear>(); for (const y of this.years) if (y.day !== null) by.set(y.year, y); return [...by.values()].sort((a, b) => b.year - a.year); }
}
