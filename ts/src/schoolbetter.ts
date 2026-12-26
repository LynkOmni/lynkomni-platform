/** LynkSchool's help from outside and its own plan to get better (build section 9B; blueprint 80.8 and 80.9; rules in
 *  catalog/school.v1.json better), on LiveSchool: grants for each learner against what really came, sponsors of named learners with the
 *  family's yes and a report to them, the school's improvement plan, and a comparison with averages of schools that are never named.
 *  Nothing here moves money, judges a teacher or ranks a school, and it brings in no other service. */
import { SCHOOL } from "./school.generated.js";
import { scDayOk, scRound } from "./schoollive.js";
import type { LiveSchool, ScRes } from "./schoollive.js";

const SBT = SCHOOL.better;
export interface SbtGrant { id: string; name: string; each: number; day: string; classes: string[]; by: string; count: number; got: { amount: number; day: string; paper: string; by: string }[]; closed: { by: string; note: string } | null }
export interface SbtSponsor { id: string; sponsor: string; learner: string; amount: number; from: string; to: string; by: string; yes: string | null; ended: string | null; got: { amount: number; day: string; by: string }[]; told: { id: string; from: string; to: string; words: string; here_bp: number | null; by: string; approved: string | null }[] }
export interface SbtGoal { id: string; name: string; unit: string; start: number; target: number; due: string; who: string; by: string; approved: string | null; steps: { what: string; done: string | null }[]; looks: { day: string; value: number; by: string; note: string }[]; ended: { by: string; note: string } | null }
export type SbtFigure = (typeof SBT.compare.figures)[number];
export type SbtSent = Partial<Record<SbtFigure, number>>;

const sbtNo = (why: string): ScRes => ({ ok: false, why });
const sbtMoney = (n: number): boolean => Number.isSafeInteger(n) && n > 0;
/** The averages of schools that said yes. A figure from fewer schools than the rule asks is left out, and no school is named or counted out. */
export function sbtAverages(sent: readonly SbtSent[]): { figure: SbtFigure; avg: number; schools: number }[] {
  return SBT.compare.figures.flatMap((figure) => { const v = sent.flatMap((s) => (s[figure] === undefined ? [] : [s[figure]!])); return v.length < SBT.compare.least ? [] : [{ figure, avg: scRound(v.reduce((n, x) => n + BigInt(x), 0n), BigInt(v.length)), schools: v.length }]; });
}

export class LiveSchoolBetter {
  grants: SbtGrant[] = []; sponsors: SbtSponsor[] = []; goals: SbtGoal[] = []; shares = false; private n = 0;
  constructor(public school: LiveSchool) {}
  private can(who: string, list: readonly string[]): boolean { return this.school.can(who, list); }
  private speaks(who: string, learner: string): boolean { const l = this.school.learner(learner); return !!l && ((l.adult && who === learner) || (!l.adult && this.school.guardians.some((g) => g.learner === learner && g.person === who && g.limit === "none"))); }

  // ---- grants for each learner ----
  /** Learners on the roll that day, in these classes or in the whole school. */
  onRoll(day: string, classes: readonly string[] = []): number { return this.school.learners.filter((l) => l.since <= day && (l.state === "enrolled" || (!!l.left && l.left.day > day)) && (!classes.length || classes.includes(l.cls ?? ""))).length; }
  /** The count is taken once, on its day or later, and never moves afterwards. */
  addGrant(by: string, d: { name: string; each: number; day: string; classes: readonly string[] }): ScRes {
    if (!this.can(by, SBT.grants.write)) return sbtNo("not_allowed"); if (!d.name.trim() || this.grants.some((g) => g.name.toLowerCase() === d.name.trim().toLowerCase() && g.day === d.day)) return sbtNo("name"); if (!sbtMoney(d.each)) return sbtNo("figure"); if (!scDayOk(d.day) || d.day > this.school.today()) return sbtNo("days"); if (d.classes.some((c) => !this.school.cls(c))) return sbtNo("class");
    const count = this.onRoll(d.day, d.classes); if (!count) return sbtNo("no_learner"); const id = `g${++this.n}`; this.grants.push({ id, name: d.name.trim(), each: d.each, day: d.day, classes: [...d.classes], by, count, got: [], closed: null }); return { ok: true, id };
  }
  got(by: string, id: string, amount: number, day: string, paper: string): ScRes { const g = this.grants.find((x) => x.id === id && !x.closed); if (!this.can(by, SBT.grants.write)) return sbtNo("not_allowed"); if (!g) return sbtNo("state"); if (!sbtMoney(amount)) return sbtNo("figure"); if (!scDayOk(day) || day > this.school.today()) return sbtNo("days"); if (!paper.trim()) return sbtNo("paper_missing"); if (g.got.some((x) => x.paper.toLowerCase() === paper.trim().toLowerCase())) return sbtNo("same_paper"); g.got.push({ amount, day, paper: paper.trim(), by }); return { ok: true }; }
  /** What should come, what came and what is open; less than nothing open means more came than was counted. */
  grant(id: string): { due: number; came: number; open: number } | null { const g = this.grants.find((x) => x.id === id); if (!g) return null; const due = g.each * g.count, came = g.got.reduce((n, x) => n + x.amount, 0); return { due, came, open: due - came }; }
  /** Closed by an owner or a head who did not write it; with a difference left, only with a word on why. */
  closeGrant(by: string, id: string, note: string): ScRes { const g = this.grants.find((x) => x.id === id && !x.closed); if (!this.can(by, SCHOOL.record.lead)) return sbtNo("not_allowed"); if (!g) return sbtNo("state"); if (g.by === by) return sbtNo("own_work"); if (this.grant(id)!.open !== 0 && !note.trim()) return sbtNo("reason_missing"); g.closed = { by, note: note.trim() }; return { ok: true }; }

  // ---- sponsors of named learners ----
  addSponsor(by: string, d: { sponsor: string; learner: string; amount: number; from: string; to: string }): ScRes { if (!this.can(by, SBT.sponsors.write)) return sbtNo("not_allowed"); if (this.school.learner(d.learner)?.state !== "enrolled") return sbtNo("no_learner"); if (!d.sponsor.trim()) return sbtNo("name"); if (!sbtMoney(d.amount)) return sbtNo("figure"); if (!scDayOk(d.from) || !scDayOk(d.to) || d.to < d.from) return sbtNo("days"); const id = `s${++this.n}`; this.sponsors.push({ id, sponsor: d.sponsor.trim(), learner: d.learner, amount: d.amount, from: d.from, to: d.to, by, yes: null, ended: null, got: [], told: [] }); return { ok: true, id }; }
  /** The family says yes before anything about the learner goes to a sponsor, and can take it back at any time. */
  agree(who: string, id: string, yes: boolean): ScRes { const s = this.sponsors.find((x) => x.id === id && !x.ended); if (!s) return sbtNo("state"); if (!this.speaks(who, s.learner)) return sbtNo("not_allowed"); s.yes = yes ? who : null; return { ok: true }; }
  private agreed(s: SbtSponsor): boolean { return !!s.yes && this.speaks(s.yes, s.learner); }
  gave(by: string, id: string, amount: number, day: string): ScRes { const s = this.sponsors.find((x) => x.id === id && !x.ended); if (!this.can(by, SBT.sponsors.write)) return sbtNo("not_allowed"); if (!s) return sbtNo("state"); if (!sbtMoney(amount)) return sbtNo("figure"); if (!scDayOk(day) || day > this.school.today()) return sbtNo("days"); s.got.push({ amount, day, by }); return { ok: true }; }
  /** A report to the sponsor: a few words and how often the learner was here. Never marks, health, family or what other learners do. */
  draftReport(by: string, id: string, from: string, to: string, words: string): ScRes { const s = this.sponsors.find((x) => x.id === id && !x.ended); if (!this.can(by, SBT.sponsors.write) && !this.can(by, ["teacher"])) return sbtNo("not_allowed"); if (!s) return sbtNo("state"); if (!this.agreed(s)) return sbtNo("no_yes"); if (!words.trim()) return sbtNo("text_missing"); if (!scDayOk(from) || !scDayOk(to) || to < from) return sbtNo("days"); const r = `r${++this.n}`; s.told.push({ id: r, from, to, words: words.trim(), here_bp: this.school.here(s.learner, from, to).bp, by, approved: null }); return { ok: true, id: r }; }
  approveReport(by: string, id: string): ScRes { const s = this.sponsors.find((x) => x.told.some((r) => r.id === id)), r = s?.told.find((x) => x.id === id); if (!this.can(by, SCHOOL.record.lead)) return sbtNo("not_allowed"); if (!s || !r || r.approved || s.ended) return sbtNo("state"); if (r.by === by) return sbtNo("own_work"); if (!this.agreed(s)) return sbtNo("no_yes"); r.approved = by; return { ok: true }; }
  /** What a sponsor may read: approved reports only, and nothing once the family took its yes back. */
  forSponsor(id: string): { from: string; to: string; words: string; here_bp: number | null }[] { const s = this.sponsors.find((x) => x.id === id); return s && !s.ended && this.agreed(s) ? s.told.filter((r) => r.approved).map(({ from, to, words, here_bp }) => ({ from, to, words, here_bp })) : []; }
  endSponsor(by: string, id: string, why: string): ScRes { const s = this.sponsors.find((x) => x.id === id && !x.ended); if (!this.can(by, SBT.sponsors.write)) return sbtNo("not_allowed"); if (!s) return sbtNo("state"); if (!why.trim()) return sbtNo("reason_missing"); s.ended = why.trim(); return { ok: true }; }

  // ---- the school's own plan ----
  addGoal(by: string, d: { name: string; unit: string; start: number; target: number; due: string; who: string; steps: readonly string[] }): ScRes { const steps = d.steps.map((x) => x.trim()).filter(Boolean); if (!this.can(by, SBT.plan.write)) return sbtNo("not_allowed"); if (!d.name.trim() || !d.unit.trim()) return sbtNo("name"); if (![d.start, d.target].every((x) => Number.isSafeInteger(x) && x >= 0) || d.start === d.target) return sbtNo("figure"); if (!scDayOk(d.due) || d.due <= this.school.today()) return sbtNo("days"); if (!this.school.role(d.who)) return sbtNo("teacher"); if (!steps.length || steps.length > SBT.plan.steps_max) return sbtNo("steps"); const id = `p${++this.n}`; this.goals.push({ id, name: d.name.trim(), unit: d.unit.trim(), start: d.start, target: d.target, due: d.due, who: d.who, by, approved: null, steps: steps.map((what) => ({ what, done: null })), looks: [], ended: null }); return { ok: true, id }; }
  approveGoal(by: string, id: string): ScRes { const g = this.goals.find((x) => x.id === id && !x.approved); if (!this.can(by, SCHOOL.record.lead)) return sbtNo("not_allowed"); if (!g) return sbtNo("state"); if (g.by === by) return sbtNo("own_work"); g.approved = by; return { ok: true }; }
  stepDone(by: string, id: string, step: number): ScRes { const g = this.goals.find((x) => x.id === id && x.approved && !x.ended), s = g?.steps[step]; if (!g || !s) return sbtNo("state"); if (g.who !== by && !this.can(by, SCHOOL.record.lead)) return sbtNo("not_allowed"); s.done ??= this.school.today(); return { ok: true }; }
  measure(by: string, id: string, value: number, note: string): ScRes { const g = this.goals.find((x) => x.id === id && x.approved && !x.ended); if (!g) return sbtNo("state"); if (g.who !== by && !this.can(by, SCHOOL.record.lead)) return sbtNo("not_allowed"); if (!Number.isSafeInteger(value) || value < 0) return sbtNo("figure"); g.looks.push({ day: this.school.today(), value, by, note: note.trim() }); return { ok: true }; }
  /** How far from the start to the aim, in basis points: never under nothing or over the whole. Up and down aims work alike. */
  progress(id: string): number { const g = this.goals.find((x) => x.id === id); if (!g) return 0; const now = g.looks.at(-1)?.value ?? g.start, whole = Math.abs(g.target - g.start), way = (now - g.start) * Math.sign(g.target - g.start); return scRound(BigInt(Math.min(Math.max(way, 0), whole)) * 10000n, BigInt(whole)); }
  late(): SbtGoal[] { const d = this.school.today(); return this.goals.filter((g) => g.approved && !g.ended && g.due < d); }
  endGoal(by: string, id: string, note: string): ScRes { const g = this.goals.find((x) => x.id === id && x.approved && !x.ended); if (!this.can(by, SCHOOL.record.lead)) return sbtNo("not_allowed"); if (!g) return sbtNo("state"); if (!note.trim()) return sbtNo("reason_missing"); g.ended = { by, note: note.trim() }; return { ok: true }; }

  // ---- beside other schools ----
  /** The head decides whether the school's own totals join the averages, and can stop at any time. */
  setShare(by: string, on: boolean): ScRes { if (!this.can(by, SCHOOL.record.lead)) return sbtNo("not_allowed"); this.shares = on; return { ok: true }; }
  /** This school's own totals for a term, never about a learner or a teacher; nothing about fewer learners than the rule asks. */
  own(term: string): SbtSent { const E = this.school, t = E.term(term), roll = E.learners.filter((l) => l.state === "enrolled"); if (!t || roll.length < SBT.compare.least) return {}; const to = E.today() < t.to ? E.today() : t.to; let ses = 0, here = 0; for (const l of roll) { const h = E.here(l.id, t.from, to); ses += h.sessions; here += h.here; } const teachers = new Set(E.classes.flatMap((c) => c.subjects.map((s) => s.teacher))).size; return { ...(ses ? { here_bp: scRound(BigInt(here) * 10000n, BigInt(ses)) } : {}), class_size_x10: scRound(BigInt(roll.length) * 10n, BigInt(new Set(roll.map((l) => l.cls)).size)), ...(teachers ? { learners_per_teacher_x10: scRound(BigInt(roll.length) * 10n, BigInt(teachers)) } : {}) }; }
  /** What the cloud receives: nothing until the head said yes. */
  send(term: string): SbtSent | null { return this.shares ? this.own(term) : null; }
}
