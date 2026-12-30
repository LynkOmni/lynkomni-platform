/** LynkHR's feedback, goals, words beside a rating and thanks (EVERY OPTION, piece 2; rules in catalog/workforce.v1.json growth, on top
 *  of catalog/hr.v1.json reviews). An answer never carries who wrote it, and there is never a score, a count or a ranking of people. */
import { WORKFORCE } from "./workforce.generated.js";
import { HR } from "./hr.generated.js";
import { hrDay, hrIso, reviewShown } from "./hr.js";
import type { HrRegister } from "./hr.js";
import type { LiveWorkforce, WfRes } from "./workforcelive.js";
import { randomBelow } from "./emulator.js";

const HGR = WORKFORCE.growth, HGH = HR as unknown as HrRegister;
export type FeedbackKind = (typeof HGR.feedback_kinds)[number];
/** `asked` and `done` say only who may still answer; an answer itself has no name and no place in time. */
export interface Feedback { id: string; about: string; kind: FeedbackKind; question: string; by: string; day: string; until: string; asked: string[]; done: string[]; answers: string[] }
export interface Goal { id: string; person: string; text: string; until: string; by: string; at: number; end: "" | (typeof HGR.goal_ends)[number]; why: string }
export interface Thanks { id: string; from: string; to: string; words: string; day: string; shown: boolean }
const hrGNo = (why: string): WfRes => ({ ok: false, why });

export class LiveHrGrowth {
  feedback: Feedback[] = []; goals: Goal[] = []; thanks: Thanks[] = []; /** cycle, then person: the words beside each rating. */ words: Record<string, Record<string, { self?: string; manager?: string }>> = {}; private n = 1000;
  constructor(readonly w: LiveWorkforce) {}
  private boss(by: string, person: string): boolean { const u = this.w.user(by); return !!u && u.role !== "staff" && by !== person && this.w.covers(by, this.w.placed(person)?.country ?? ""); }
  private leads(by: string, person: string): boolean { return this.boss(by, person) || (!!this.w.placed(by) && this.w.above(by, person)); }

  // ---- feedback ----------------------------------------------------------------------------------------------------------------
  /** Whom a request may ask: colleagues for peer, the people somebody leads for upward; never the person it is about, nor their manager as a colleague. */
  mayAsk(about: string, kind: FeedbackKind): string[] { const boss = this.w.placed(about)?.manager; return [...this.w.placedOn(this.w.today()).values()].filter((p) => p.id !== about && (kind === "upward" ? p.manager === about : p.manager !== about && p.id !== boss)).map((p) => p.id); }
  ask(f: { about: string; kind: FeedbackKind; question: string; asked: string[] }, by: string): WfRes {
    if (!this.w.placed(f.about)) return hrGNo("wf_why_person"); if (by !== f.about && !this.leads(by, f.about)) return hrGNo("wf_why_scope"); if (!f.question.trim()) return hrGNo("lr_why_empty");
    const may = new Set(this.mayAsk(f.about, f.kind)), asked = [...new Set(f.asked)].filter((p) => p !== by); if (asked.some((p) => !may.has(p))) return hrGNo("wf_why_person");
    if (asked.length < HGH.reviews.min_answers || asked.length > HGR.ask_most) return { ok: false, why: "lr_why_ask_more", value: HGH.reviews.min_answers };
    const id = `FBK-${++this.n}`, day = this.w.today(); this.feedback.push({ id, about: f.about, kind: f.kind, question: f.question.trim().slice(0, 300), by, day, until: hrIso(hrDay(day) + HGR.answer_days), asked, done: [], answers: [] }); return { ok: true, id };
  }
  toAnswer(person: string): Feedback[] { const t = this.w.today(); return this.feedback.filter((f) => f.asked.includes(person) && !f.done.includes(person) && f.until >= t); }
  answer(id: string, words: string, by: string): WfRes {
    const f = this.feedback.find((x) => x.id === id); if (!f || !this.toAnswer(by).includes(f)) return hrGNo("wf_why_state"); if (!words.trim()) return hrGNo("lr_why_empty");
    f.done.push(by); f.done.sort(); f.answers.splice(randomBelow(f.answers.length + 1), 0, words.trim().slice(0, 1000)); return { ok: true };
  }
  /** Who may read: the person always; whoever asked too, unless the person asked for themself. Below the least number only the number is told. */
  read(viewer: string): { id: string; about: string; kind: FeedbackKind; question: string; until: string; answers: string[] | null }[] {
    return this.feedback.filter((f) => f.about === viewer || (f.by === viewer && this.leads(viewer, f.about))).map((f) => ({ id: f.id, about: f.about, kind: f.kind, question: f.question, until: f.until, answers: reviewShown(HGH, f.kind, f.answers.length) ? [...f.answers] : null }));
  }

  // ---- goals -------------------------------------------------------------------------------------------------------------------
  addGoal(g: { person: string; text: string; until: string }, by: string): WfRes {
    if (!this.w.placed(g.person)) return hrGNo("wf_why_person"); if (by !== g.person && !this.leads(by, g.person)) return hrGNo("wf_why_scope"); if (!g.text.trim()) return hrGNo("lr_why_empty"); if (!/^\d{4}-\d{2}-\d{2}$/.test(g.until) || g.until < this.w.today()) return hrGNo("lr_why_from");
    const id = `GOAL-${++this.n}`; this.goals.push({ id, person: g.person, text: g.text.trim().slice(0, 300), until: g.until, by, at: 0, end: "", why: "" }); return { ok: true, id };
  }
  goalsFor(viewer: string): Goal[] { return this.goals.filter((g) => g.person === viewer || this.leads(viewer, g.person)); }
  /** Only the person says how far it is; the last step ends it as done. */
  move(id: string, at: number, by: string): WfRes { const g = this.goals.find((x) => x.id === id); if (!g || g.end) return hrGNo("wf_why_state"); if (by !== g.person) return hrGNo("wf_why_own_only"); if (!(HGR.goal_steps as readonly number[]).includes(at)) return hrGNo("wf_why_number"); g.at = at; if (at === 100) g.end = "done"; return { ok: true }; }
  drop(id: string, why: string, by: string): WfRes { const g = this.goals.find((x) => x.id === id); if (!g || g.end) return hrGNo("wf_why_state"); if (by !== g.person && !this.leads(by, g.person)) return hrGNo("wf_why_scope"); if (!why.trim()) return hrGNo("wf_why_reason"); g.end = "dropped"; g.why = why.trim(); return { ok: true }; }

  // ---- words beside a rating ---------------------------------------------------------------------------------------------------
  write(cycle: string, person: string, words: string, by: string): WfRes {
    const c = this.w.cycle(cycle); if (!c || !c.people.includes(person)) return hrGNo("wf_why_person"); const who = by === person ? "self" : "manager";
    if (c.phase !== who) return hrGNo("wf_why_phase"); if (who === "manager" && this.w.placed(person)?.manager !== by) return hrGNo("wf_why_manager"); if (!words.trim()) return hrGNo("lr_why_empty");
    ((this.words[cycle] ??= {})[person] ??= {})[who] = words.trim().slice(0, 2000); return { ok: true };
  }
  /** The person reads the manager's words once the cycle is released; their manager and HR read both. */
  wordsFor(cycle: string, person: string, viewer: string): { self: string; manager: string } {
    const x = this.words[cycle]?.[person] ?? {}, c = this.w.cycle(cycle), out = c?.phase === "released" || c?.phase === "closed", lead = this.leads(viewer, person);
    return { self: viewer === person || (lead && c?.phase !== "self") ? x.self ?? "" : "", manager: lead || (viewer === person && out) ? x.manager ?? "" : "" };
  }

  // ---- thanks ------------------------------------------------------------------------------------------------------------------
  thank(to: string, words: string, by: string): WfRes { if (!this.w.placed(by)) return hrGNo("lr_why_staff"); if (!this.w.placed(to) || to === by) return hrGNo("wf_why_person"); if (!words.trim()) return hrGNo("lr_why_empty"); const id = `THX-${++this.n}`; this.thanks.push({ id, from: by, to, words: words.trim().slice(0, 300), day: this.w.today(), shown: false }); return { ok: true, id }; }
  /** The person thanked alone decides whether everybody may read it. */
  show(id: string, on: boolean, by: string): WfRes { const x = this.thanks.find((y) => y.id === id); if (!x || x.to !== by) return hrGNo("wf_why_own_only"); x.shown = on; return { ok: true }; }
  thanksFor(viewer: string): Thanks[] { return this.thanks.filter((x) => x.shown || x.to === viewer || x.from === viewer).slice().reverse(); }
}
