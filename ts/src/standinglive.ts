/** WARNING's working cases (owner, locked 2026-12-30), on the rules of ts/src/violations.ts: a violation is found, LynkOmni proposes a step, a person
 *  gives it (two to close), whoever got it puts it right or appeals, twice, each time to somebody new. A right appeal takes back the step and
 *  whatever followed from it. Severe danger is paused at once and seen within the hour. The report behind a case stays in LynkSafety and is never
 *  shown here. Times are whole minutes since 1970 (UTC). A refusal's why is a short code. */
import { VIOLATION_RULES } from "./violations.generated.js";
import { voAnswerBy, voCounts, voHighest, voInForce, voLessonOk, voLifted, voMayAppeal, voMayChoose, voMoreTime, voNewStartFrom, voPropose, voRank, voRule, voStanding, voStep } from "./violations.js";
import type { VoAction, VoId, VoMark, VoProposal, VoService, VoStanding, VoStep } from "./violations.js";

const LV = VIOLATION_RULES;
export interface LsRes { ok: boolean; why?: string; id?: string }
export interface LsStaff { id: string; lead: boolean }
export interface LsAppeal { stage: number; at: number; text: string; files: readonly string[]; by: string; answer: "right" | "kept" | null; why: string; answered: number | null }
export interface LsCase {
  id: string; account: string; violation: VoId; service: VoService; label: string; refs: string[]; found: number; joined: number; published: number | null; group: string; because: string;
  proposal: VoProposal; waiting: { step: VoStep; by: string; facts: string; reason: string } | null; by: string[]; decided: number | null; facts: string;
  mark: VoMark | null; fixBy: number | null; fixed: number | null; asked: number; appeals: LsAppeal[]; paused: number | null; looked: number | null; log: { who: string; what: string; at: number }[];
}
export interface LsFound { account: string; violation: VoId; service: VoService; label: string; ref: string; at: number; joined: number; published?: number | null; group?: string; because?: string }
/** What the person affected sees of a case: never who decided, never a report. */
export interface LsMine { id: string; label: string; items: number; violation: VoId; service: VoService; step: VoStep | null; facts: string; day: number | null; fixBy: number | null; fixed: boolean; ends: number | null; stops: readonly VoAction[]; next: VoStep | null; moreTime: boolean; lesson: boolean; appeal: "may" | "waiting" | "again" | "done" | "no"; answerBy: number | null; lifted: boolean; state: VoMark["state"] | null }
export interface LsStart { account: string; at: number; yes: string[]; answer: boolean | null; answered: number | null }

const LS_DAY = 1440;
export class LiveStanding {
  readonly cases: LsCase[] = [];
  readonly starts: LsStart[] = [];
  private n = 0;
  constructor(private readonly staff: readonly LsStaff[]) {}
  find(id: string): LsCase | undefined { return this.cases.find((c) => c.id === id); }
  private who(id: string): LsStaff | undefined { return this.staff.find((s) => s.id === id); }
  private log(c: LsCase, who: string, what: string, at: number): void { c.log.push({ who, what, at }); }
  marks(account: string): VoMark[] { return this.cases.filter((c) => c.account === account && c.mark).map((c) => c.mark!); }

  /** Something was found. Things that come from one mistake join one case. Severe danger is paused at once, until a person looks. */
  found(x: LsFound): LsRes {
    if (x.account === "" || x.ref === "") return { ok: false, why: "empty" };
    const g = x.group ?? "", same = g ? this.cases.find((c) => c.account === x.account && c.group === g && c.violation === x.violation && c.service === x.service && c.mark?.state !== "overturned") : undefined;
    if (same) { if (!same.refs.includes(x.ref)) { same.refs.push(x.ref); if (same.fixed !== null) { same.fixed = null; if (same.mark?.state === "fixed") same.mark.state = "on"; const days = LV.severities[voRule(x.violation).severity].fix_days; same.fixBy = days ? x.at + days * LS_DAY : null; } } return { ok: true, id: same.id }; }
    const proposal = voPropose({ violation: x.violation, service: x.service, at: x.at, joined: x.joined, marks: this.marks(x.account), published: x.published ?? null, group: g, because: x.because ?? "" });
    if (proposal.why === "not_here") return { ok: false, why: "not_here" };
    const c: LsCase = { id: `st${++this.n}`, account: x.account, violation: x.violation, service: x.service, label: x.label, refs: [x.ref], found: x.at, joined: x.joined, published: x.published ?? null, group: g, because: x.because ?? "", proposal,
      waiting: null, by: [], decided: null, facts: "", mark: null, fixBy: null, fixed: null, asked: 0, appeals: [], paused: null, looked: null, log: [] };
    this.cases.push(c); if (voRule(x.violation).severity === "severe" && proposal.step) c.paused = x.at; this.log(c, "lynkomni", "found", x.at); return { ok: true, id: c.id };
  }
  /** The desk's work: severe first, then the oldest. */
  queue(): LsCase[] { const s = (c: LsCase): number => (voRule(c.violation).severity === "severe" ? 0 : 1); return this.cases.filter((c) => c.decided === null).sort((a, b) => s(a) - s(b) || a.found - b.found); }
  /** Severe cases nobody looked at within the hour. */
  late(at: number): LsCase[] { return this.cases.filter((c) => c.paused !== null && c.looked === null && c.decided === null && at > c.paused + LV.severe.look_minutes); }
  look(who: string, id: string, at: number): LsRes { const c = this.find(id); if (!c || !this.who(who)) return { ok: false, why: "unknown" }; c.looked ??= at; this.log(c, who, "looked", at); return { ok: true, id }; }
  /** Earlier decisions about the same violation, the newest first, so the same thing gets the same answer. */
  like(id: string, max = 5): LsCase[] { const c = this.find(id); return c ? this.cases.filter((o) => o.id !== id && o.violation === c.violation && o.decided !== null).sort((a, b) => b.decided! - a.decided!).slice(0, max) : []; }

  /** A person gives a step, or none. To close, a second person agrees. */
  give(who: string, id: string, step: VoStep | null, facts: string, at: number, reason = ""): LsRes {
    const c = this.find(id), s = this.who(who); if (!c || !s) return { ok: false, why: "unknown" }; if (c.decided !== null || c.waiting) return { ok: false, why: "step" };
    c.looked ??= at;
    if (step === null) { this.settle(c, null, [who], "", at); return { ok: true, id }; }
    if ((LV.never_counts as readonly string[]).includes(c.because)) return { ok: false, why: c.because };
    if (facts.trim() === "") return { ok: false, why: "facts" };
    // What was right when it was found may have changed since: the proposal is worked out again on the day of the decision.
    c.proposal = voPropose({ violation: c.violation, service: c.service, at, joined: c.joined, marks: this.marks(c.account), published: c.published === null ? null : c.published + (at - c.found), because: c.because });
    if (voRank(step) > voRank(voHighest(c.violation))) return { ok: false, why: "highest" };
    const no = voMayChoose(c.proposal.step, step, s.lead, reason); if (no) return { ok: false, why: no };
    if (voStep(step).people > 1) { c.waiting = { step, by: who, facts: facts.trim(), reason: reason.trim() }; this.log(c, who, "asked_second", at); return { ok: true, id }; }
    this.settle(c, step, [who], facts.trim(), at); return { ok: true, id };
  }
  second(who: string, id: string, agree: boolean, at: number): LsRes {
    const c = this.find(id); if (!c || !this.who(who)) return { ok: false, why: "unknown" }; if (!c.waiting) return { ok: false, why: "step" }; if (c.waiting.by === who) return { ok: false, why: "same_person" };
    const w = c.waiting; c.waiting = null; if (agree) this.settle(c, w.step, [w.by, who], w.facts, at); else this.log(c, who, "sent_back", at); return { ok: true, id };
  }
  private settle(c: LsCase, step: VoStep | null, by: string[], facts: string, at: number): void {
    c.decided = at; c.by = by; c.facts = facts; c.paused = null;
    if (step) {
      const lengths = voStep(step).days, days = step === c.proposal.step ? c.proposal.days : lengths ? lengths[0]! : 0;
      c.mark = { id: c.id, violation: c.violation, service: c.service, step, days, at, state: "on", group: c.group };
    }
    c.fixBy = step === "closed" || c.proposal.fix_by === null ? null : c.proposal.fix_by;
    for (const w of by) this.log(c, w, step ?? "nothing", at);
  }

  private mineCase(account: string, id: string): LsCase | undefined { const c = this.find(id); return c && c.account === account && c.decided !== null ? c : undefined; }
  /** Put right. In time, a reminder, a warning or a final warning stops counting; a limit or suspension ends when a person checked it (checked). */
  putRight(account: string, id: string, at: number): LsRes {
    const c = this.mineCase(account, id); if (!c) return { ok: false, why: "unknown" }; if (c.fixed !== null) return { ok: false, why: "once" }; if (voRule(c.violation).fix === "none") return { ok: false, why: "no_fix" };
    c.fixed = at; if (c.mark && c.mark.state === "on" && c.fixBy !== null && at <= c.fixBy && !voStep(c.mark.step).blocks) c.mark.state = "fixed"; this.log(c, "owner", "put_right", at); return { ok: true, id };
  }
  /** A person looked at what was put right: yes ends a limit or suspension early, though it still counts; no sends it back. */
  checked(who: string, id: string, right: boolean, at: number): LsRes {
    const c = this.find(id); if (!c || !this.who(who)) return { ok: false, why: "unknown" }; if (c.fixed === null) return { ok: false, why: "step" };
    if (right) { if (c.mark && c.mark.step !== "closed" && voInForce(c.mark, at)) c.mark.days = Math.max(1, Math.ceil((at - c.mark.at) / LS_DAY)); }
    else { c.fixed = null; if (c.mark?.state === "fixed") c.mark.state = "on"; }
    this.log(c, who, right ? "checked" : "not_right", at); return { ok: true, id };
  }
  moreTime(account: string, id: string, at: number): LsRes {
    const c = this.mineCase(account, id); if (!c) return { ok: false, why: "unknown" }; if (c.fixed !== null || c.fixBy === null || at > c.fixBy) return { ok: false, why: "late" };
    const to = voMoreTime(c.violation, c.asked, c.fixBy); if (to === null) return { ok: false, why: "once" }; c.fixBy = to; c.asked++; this.log(c, "owner", "more_time", at); return { ok: true, id };
  }
  private lastLesson(account: string, v: VoId): number | null { const t = this.cases.filter((c) => c.account === account && c.violation === v && c.mark?.state === "learned").map((c) => c.log.filter((l) => l.what === "lesson").pop()!.at); return t.length ? Math.max(...t) : null; }
  lesson(account: string, id: string, passed: boolean, at: number): LsRes {
    const c = this.mineCase(account, id); if (!c || !c.mark) return { ok: false, why: "unknown" }; if (!voLessonOk(c.mark, at, this.lastLesson(account, c.violation))) return { ok: false, why: "not_now" }; if (!passed) return { ok: false, why: "not_passed" };
    c.mark.state = "learned"; this.log(c, "owner", "lesson", at); return { ok: true, id };
  }

  /** The first appeal within 183 days, a second within 15 days of a refusal. Nothing else is possible after that inside LynkOmni. */
  appeal(account: string, id: string, text: string, at: number, files: readonly string[] = []): LsRes {
    const c = this.mineCase(account, id); if (!c || !c.mark) return { ok: false, why: "unknown" }; if (text.trim() === "") return { ok: false, why: "empty" };
    const last = c.appeals[c.appeals.length - 1]; if (last && last.answer === null) return { ok: false, why: "waiting" }; if (last?.answer === "right") return { ok: false, why: "done" }; if (c.appeals.length >= 2) return { ok: false, why: "twice" };
    const stage = c.appeals.length + 1; if (!voMayAppeal(stage, last ? last.answered! : c.decided!, at)) return { ok: false, why: "late" };
    c.appeals.push({ stage, at, text: text.trim(), files: [...files], by: "", answer: null, why: "", answered: null }); this.log(c, "owner", "appealed", at); return { ok: true, id };
  }
  /** May this person answer? Never anybody who decided, or who answered the first appeal. */
  mayAnswer(who: string, c: LsCase): boolean { return !!this.who(who) && !c.by.includes(who) && !c.appeals.some((a) => a.by === who); }
  /** Waiting appeals this person may answer, the one that is due first on top. */
  appeals(who: string): LsCase[] { const due = (c: LsCase): number => voAnswerBy(c.mark!.step, c.appeals[c.appeals.length - 1]!.at); return this.cases.filter((c) => c.appeals.some((a) => a.answer === null) && this.mayAnswer(who, c)).sort((a, b) => due(a) - due(b)); }
  /** A right appeal puts everything back: the step, and lower or shorter steps for whatever rose because of it. Returns what else to look at again. */
  answer(who: string, id: string, right: boolean, why: string, at: number): LsRes & { again?: string[] } {
    const c = this.find(id), a = c?.appeals[c.appeals.length - 1]; if (!c || !a || a.answer !== null) return { ok: false, why: "step" }; if (!this.who(who)) return { ok: false, why: "unknown" }; if (!this.mayAnswer(who, c)) return { ok: false, why: "same_person" }; if (why.trim() === "") return { ok: false, why: "reason" };
    Object.assign(a, { by: who, answer: right ? "right" : "kept", why: why.trim(), answered: at }); this.log(c, who, right ? "right" : "kept", at); if (!right) return { ok: true, id };
    c.mark!.state = "overturned"; const again = this.cases.filter((o) => o.account === c.account && o.id !== c.id && o.mark?.state === "on" && o.decided! >= c.decided! && this.lower(o)).map((o) => o.id); return { ok: true, id, again };
  }
  /** After an earlier step was taken back: a step that only rose because of it comes down to what it would have been that day. */
  private lower(c: LsCase): boolean {
    const m = c.mark!, p = voPropose({ violation: c.violation, service: c.service, at: m.at, joined: c.joined, marks: this.marks(c.account).filter((x) => x.id !== m.id && x.at < m.at), published: null, because: c.because });
    if (p.step === null || voRank(p.step) > voRank(m.step) || (p.step === m.step && p.days >= m.days)) return false; m.step = p.step; m.days = p.days; this.log(c, "lynkomni", "lowered", m.at); return true;
  }
  /** Other people's cases with the same mistake as one that was wrong; a person looks at each without waiting for their appeal. */
  sameWrong(id: string): string[] { const c = this.find(id); return c?.mark?.state === "overturned" ? this.cases.filter((o) => o.id !== id && o.mark?.state === "on" && o.violation === c.violation && o.service === c.service && o.group !== "" && o.group === c.group).map((o) => o.id) : []; }
  /** LynkOmni's own correction, without an appeal: a lead takes a step back. */
  takeBack(who: string, id: string, why: string, at: number): LsRes { const c = this.find(id), s = this.who(who); if (!c?.mark || !s) return { ok: false, why: "unknown" }; if (!s.lead) return { ok: false, why: "lead" }; if (why.trim() === "") return { ok: false, why: "reason" }; c.mark.state = "overturned"; this.log(c, who, "taken_back", at); for (const o of this.cases) if (o.account === c.account && o.id !== id && o.mark?.state === "on" && o.decided! >= c.decided!) this.lower(o); return { ok: true, id }; }

  private lifted(c: LsCase, at: number): boolean { const a = c.appeals[c.appeals.length - 1]; return !!c.mark && voLifted(c.violation, c.mark.step, a?.at ?? null, a ? a.answer !== null : true, at); }
  /** What is stopped for this account now, by service. A service asks this, never the desk. "all" is the whole account. */
  stopped(account: string, service: VoService, at: number): VoAction[] {
    const out = new Set<VoAction>(); for (const c of this.cases) {
      if (c.account !== account) continue; const acts = voRule(c.violation).actions, wide = acts.includes("pause_account"); if (!wide && c.service !== service) continue;
      const pausing = c.paused !== null && at >= c.paused && at < c.paused + LV.steps.suspended.days[0] * LS_DAY; if (pausing || (c.mark && voInForce(c.mark, at, this.lifted(c, at)))) for (const a of acts) out.add(a);
      else if (c.mark && c.mark.state === "on" && c.fixed === null && c.fixBy !== null && at > c.fixBy && acts.includes("hide")) out.add("hide");
    }
    return [...out];
  }
  standing(account: string, at: number): VoStanding { if (this.cases.some((c) => c.account === account && c.paused !== null && at < c.paused + LV.steps.suspended.days[0] * LS_DAY)) return "suspended"; return voStanding(this.cases.filter((c) => c.account === account && c.mark && !(voStep(c.mark.step).blocks && this.lifted(c, at))).map((c) => c.mark!), at); }
  /** Account standing: everything open or kept about this account, the newest first. */
  mine(account: string, at: number): LsMine[] {
    return this.cases.filter((c) => c.account === account && (c.paused !== null || (c.decided !== null && (c.mark !== null || c.fixBy !== null)))).map((c): LsMine => {
      const m = c.mark, a = c.appeals[c.appeals.length - 1], stage = c.appeals.length + 1, lifted = this.lifted(c, at);
      const appeal = !m ? "no" : a?.answer === null ? "waiting" : a?.answer === "right" || m.state === "overturned" ? "done" : stage > 2 || !voMayAppeal(stage, a ? a.answered! : c.decided!, at) ? "no" : stage === 1 ? "may" : "again";
      const again = m && m.state === "on" && voCounts(m, at) ? voPropose({ violation: c.violation, service: c.service, at, joined: c.joined, marks: this.marks(account) }).step : null;
      return { id: c.id, label: c.label, items: c.refs.length, violation: c.violation, service: c.service, step: m ? m.step : c.paused !== null ? "suspended" : null, facts: c.facts, day: c.decided, fixBy: c.fixed === null ? c.fixBy : null, fixed: c.fixed !== null,
        ends: m && voStep(m.step).blocks && m.days > 0 ? m.at + m.days * LS_DAY : null, stops: c.paused !== null || (m && voInForce(m, at, lifted)) ? voRule(c.violation).actions : [], next: again,
        moreTime: c.fixed === null && c.fixBy !== null && at <= c.fixBy && voMoreTime(c.violation, c.asked, c.fixBy) !== null, lesson: !!m && voLessonOk(m, at, this.lastLesson(account, c.violation)), appeal, answerBy: appeal === "waiting" ? voAnswerBy(m!.step, a!.at) : null, lifted, state: m ? m.state : null };
    }).reverse();
  }

  private closedCase(account: string): LsCase | undefined { return this.cases.filter((c) => c.account === account && c.mark?.step === "closed" && c.mark.state === "on").sort((a, b) => b.mark!.at - a.mark!.at)[0]; }
  /** The first moment a closed account may ask for a new start; null when never or not closed. */
  startFrom(account: string): number | null {
    const c = this.closedCase(account); if (!c || this.cases.some((o) => o.account === account && o.mark?.step === "closed" && o.mark.state === "on" && voRule(o.violation).severity === "severe")) return null;
    const no = this.starts.filter((s) => s.account === account && s.answer === false).pop(); return voNewStartFrom(c.violation, c.mark!.at, no ? no.answered : null);
  }
  askStart(account: string, at: number): LsRes { const from = this.startFrom(account); if (from === null) return { ok: false, why: "never" }; if (at < from) return { ok: false, why: "early" }; if (this.starts.some((s) => s.account === account && s.answer === null)) return { ok: false, why: "waiting" }; if (this.starts.some((s) => s.account === account && s.answer === true)) return { ok: false, why: "done" }; this.starts.push({ account, at, yes: [], answer: null, answered: null }); return { ok: true }; }
  /** One no ends it; a yes needs two people, neither of whom closed the account. */
  answerStart(who: string, account: string, yes: boolean, at: number): LsRes {
    const s = this.starts.find((x) => x.account === account && x.answer === null); if (!s || !this.who(who)) return { ok: false, why: "unknown" }; if (s.yes.includes(who) || this.closedCase(account)?.by.includes(who)) return { ok: false, why: "same_person" };
    if (!yes) { s.answer = false; s.answered = at; return { ok: true }; } s.yes.push(who); if (s.yes.length >= LV.new_start.people) { s.answer = true; s.answered = at; const m = this.closedCase(account)!.mark!; m.days = Math.max(1, Math.floor((at - m.at) / LS_DAY)); } return { ok: true };
  }
}
