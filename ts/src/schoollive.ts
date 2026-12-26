/** LynkSchool's working records, the core (build section 9B; blueprint 69.5, 78.18 and 80; rules in catalog/school.v1.json record):
 *  learners and their guardians, the school year, classes and who teaches what, the register, marks, the term's mark and the report
 *  card. Figures are whole points, basis points and exact fractions rounded once. It brings in no other service: fees, lessons and
 *  messages are doors handed in elsewhere. LynkAssist never grades, admits, promotes or disciplines. */
import { SCHOOL } from "./school.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const SCR = SCHOOL.record, SCA = SCR.attendance, SCM = SCR.marks;
export type ScRole = (typeof SCR.roles)[number];
export type ScHere = (typeof SCA.marks)[number];
export type ScLimit = (typeof SCR.guardians.limits)[number];
export interface ScRes { ok: boolean; why?: string; id?: string }
export interface ScStaff { id: string; name: string; role: ScRole }
export interface ScTerm { id: string; name: string; from: string; to: string }
export interface ScLearner { id: string; name: string; adult: boolean; state: (typeof SCR.learner_states)[number]; cls: string | null; since: string; left: { day: string; reason: string } | null }
export interface ScGuardian { learner: string; person: string; household: string; relation: string; limit: ScLimit; paper: string }
export interface ScClass { id: string; name: string; teacher: string; subjects: { subject: string; teacher: string }[] }
export interface ScTick { t: number; by: string; mark: ScHere; reason: string }
export interface ScSession { cls: string; day: string; part: number; ticks: Record<string, ScTick[]> }
export interface ScWork { id: string; cls: string; subject: string; term: string; title: string; max: number; weight: number; by: string }
export interface ScMark { /** When the mark was last given, in seconds. */ t?: number; state: (typeof SCM.mark_states)[number]; points: number | null; excused: string; by: string; from: string; was: { points: number | null; excused: string; by: string; reason: string }[] }
export interface ScCard { id: string; learner: string; term: string; version: number; cls: string; subjects: ScSubject[]; here_bp: number | null; sessions: number; comment: string; by: string; state: "draft" | "published" | "replaced"; approved_by: string | null; reason: string; print: string }
/** `bp` is the mark in basis points of the full marks; null when nothing counts yet. `missing` names work without a mark. */
export interface ScSubject { subject: string; bp: number | null; band: string; missing: string[] }
export interface ScTold { learner: string; day: string; part: number; person: string }
export interface ScLook { t: number; who: string; learner: string; what: string; ok: boolean }

const scNo = (why: string): ScRes => ({ ok: false, why });
/** A real calendar day, written year-month-day. */
export function scDayOk(d: string): boolean { const t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d; }
/** Half away from zero, once, on whole numbers. */
export function scRound(num: bigint, den: bigint): number { return Number((2n * num + den) / (2n * den)); }

export class LiveSchool {
  learners: ScLearner[] = []; guardians: ScGuardian[] = []; classes: ScClass[] = []; terms: ScTerm[] = [];
  sessions: ScSession[] = []; works: ScWork[] = []; cards: ScCard[] = []; told: ScTold[] = []; looks: ScLook[] = [];
  closed = new Set<string>();                                                    // days without school: holidays, strikes, storms
  /** The school's own bands, the highest first: from this many basis points up, this word. Empty: the percentage alone. */
  bands: { from: number; name: string }[] = [];
  private marks = new Map<string, ScMark>();
  private n = 0;
  constructor(public staff: readonly ScStaff[], public today: () => string, public now: () => number, public tell: (person: string, learner: string, day: string) => void = () => undefined) {}

  role(who: string): ScRole | null { return this.staff.find((s) => s.id === who)?.role ?? null; }
  can(who: string, list: readonly string[]): boolean { return list.includes(this.role(who) ?? ""); }
  learner(id: string): ScLearner | undefined { return this.learners.find((l) => l.id === id); }
  cls(id: string): ScClass | undefined { return this.classes.find((c) => c.id === id); }
  term(id: string): ScTerm | undefined { return this.terms.find((t) => t.id === id); }
  roll(cls: string): ScLearner[] { return this.learners.filter((l) => l.cls === cls && l.state === "enrolled"); }

  // ---- the year, classes and people ----
  addTerm(by: string, name: string, from: string, to: string): ScRes {
    if (!this.can(by, SCR.lead)) return scNo("not_allowed");
    if (!name.trim() || !scDayOk(from) || !scDayOk(to) || to <= from) return scNo("days");
    if (this.terms.some((t) => t.from <= to && from <= t.to)) return scNo("terms_overlap");
    const id = `t${++this.n}`; this.terms.push({ id, name: name.trim(), from, to }); this.terms.sort((a, b) => (a.from < b.from ? -1 : 1));
    return { ok: true, id };
  }
  /** A day without school. One that already has a register keeps it: nothing a teacher wrote is lost. */
  close(by: string, day: string): ScRes {
    if (!this.can(by, SCR.lead)) return scNo("not_allowed");
    if (!scDayOk(day)) return scNo("days");
    if (this.sessions.some((s) => s.day === day)) return scNo("has_register");
    this.closed.add(day); return { ok: true };
  }
  isSchoolDay(day: string): boolean { return !this.closed.has(day) && this.terms.some((t) => t.from <= day && day <= t.to); }
  addClass(by: string, name: string, teacher: string, subjects: readonly { subject: string; teacher: string }[]): ScRes {
    if (!this.can(by, SCR.enrol)) return scNo("not_allowed");
    if (!name.trim() || this.classes.some((c) => c.name.toLowerCase() === name.trim().toLowerCase())) return scNo("name");
    if ([teacher, ...subjects.map((s) => s.teacher)].some((t) => !["teacher", "head"].includes(this.role(t) ?? ""))) return scNo("teacher");
    if (subjects.some((s, i) => !s.subject.trim() || subjects.findIndex((x) => x.subject === s.subject) !== i)) return scNo("subject");
    const id = `c${++this.n}`; this.classes.push({ id, name: name.trim(), teacher, subjects: subjects.map((s) => ({ ...s })) });
    return { ok: true, id };
  }
  /** A named person admits a learner; nothing else ever does. */
  enrol(by: string, d: { name: string; adult: boolean; cls: string; since?: string }): ScRes {
    if (!this.can(by, SCR.enrol)) return scNo("not_allowed");
    if (!d.name.trim()) return scNo("name");
    if (!this.cls(d.cls)) return scNo("class");
    if (this.roll(d.cls).length >= SCR.class_max[1]) return scNo("class_full");
    const since = d.since ?? this.today(); if (!scDayOk(since)) return scNo("days");
    const id = `l${++this.n}`; this.learners.push({ id, name: d.name.trim(), adult: d.adult, state: "enrolled", cls: d.cls, since, left: null });
    return { ok: true, id };
  }
  move(by: string, learner: string, cls: string): ScRes {
    const l = this.learner(learner);
    if (!this.can(by, SCR.enrol)) return scNo("not_allowed");
    if (!l || l.state !== "enrolled" || !this.cls(cls)) return scNo("class");
    if (l.cls !== cls && this.roll(cls).length >= SCR.class_max[1]) return scNo("class_full");
    l.cls = cls; return { ok: true };
  }
  leave(by: string, learner: string, day: string, reason: string): ScRes {
    const l = this.learner(learner);
    if (!this.can(by, SCR.enrol)) return scNo("not_allowed");
    if (!l || l.state !== "enrolled") return scNo("no_learner");
    if (!scDayOk(day) || day < l.since) return scNo("days");
    if (!reason.trim()) return scNo("reason_missing");
    l.state = "left"; l.left = { day, reason: reason.trim() }; return { ok: true };
  }

  // ---- guardians: each sees only their own learners, within the limits a court or the school set ----
  addGuardian(by: string, learner: string, person: string, household: string, relation: string): ScRes {
    if (!this.can(by, SCR.enrol)) return scNo("not_allowed");
    if (!this.learner(learner)) return scNo("no_learner");
    if (!person.trim() || !household.trim() || this.guardians.some((g) => g.learner === learner && g.person === person)) return scNo("guardian");
    const homes = new Set(this.guardians.filter((g) => g.learner === learner).map((g) => g.household)); homes.add(household);
    if (homes.size > SCR.guardians.households_max) return scNo("households");
    this.guardians.push({ learner, person, household, relation: relation.trim(), limit: "none", paper: "" });
    return { ok: true };
  }
  /** A limit is set or lifted only by a head, with the paper it rests on, and holds at once. */
  limit(by: string, learner: string, person: string, limit: ScLimit, paper: string): ScRes {
    const g = this.guardians.find((x) => x.learner === learner && x.person === person);
    if (!this.can(by, SCR.lead)) return scNo("not_allowed");
    if (!g) return scNo("guardian");
    if (!paper.trim()) return scNo("paper_missing");
    g.limit = limit; g.paper = paper.trim(); return { ok: true };
  }
  private reach(learner: string): string[] { return this.guardians.filter((g) => g.learner === learner && g.limit !== "no_contact").map((g) => g.person); }

  // ---- the register ----
  private teaches(who: string, c: ScClass): boolean { return c.teacher === who || c.subjects.some((s) => s.teacher === who) || this.can(who, SCR.enrol); }
  session(cls: string, day: string, part = 1): ScSession | undefined { return this.sessions.find((s) => s.cls === cls && s.day === day && s.part === part); }
  /** Marks one learner in one session. The same mark twice changes nothing; another one needs a reason and keeps the first. */
  tick(by: string, cls: string, day: string, learner: string, mark: ScHere, reason = "", part = 1, t = this.now()): ScRes {
    const c = this.cls(cls), l = this.learner(learner);
    if (!c || !this.teaches(by, c)) return scNo("not_allowed");
    if (!scDayOk(day) || day > this.today()) return scNo("days");
    if (!this.isSchoolDay(day)) return scNo("no_school");
    if (!(SCA.marks as readonly string[]).includes(mark)) return scNo("mark");
    if (!l || day < l.since || (l.left && day > l.left.day)) return scNo("no_learner");
    let s = this.session(cls, day, part);
    if (l.cls !== cls && !s?.ticks[learner]) return scNo("no_learner");
    if (mark === "excused" && !reason.trim()) return scNo("reason_missing");
    const had = s?.ticks[learner]?.at(-1);
    if (had?.mark === mark && (had.reason === reason.trim() || !reason.trim())) return { ok: true };
    if (had && !reason.trim()) return scNo("reason_missing");
    if (!s) { s = { cls, day, part, ticks: {} }; this.sessions.push(s); }
    (s.ticks[learner] ??= []).push({ t, by, mark, reason: reason.trim() });
    if (mark === "absent") for (const p of this.reach(learner)) {
      if (this.told.some((x) => x.learner === learner && x.day === day && x.part === part && x.person === p)) continue;
      this.told.push({ learner, day, part, person: p }); this.tell(p, learner, day);
    }
    return { ok: true };
  }
  /** Who has no mark yet, so a register is never thought finished when it is not. */
  open(cls: string, day: string, part = 1): string[] { const s = this.session(cls, day, part); return this.roll(cls).filter((l) => l.since <= day && !s?.ticks[l.id]).map((l) => l.id); }
  /** Sessions and those the learner was here for, in basis points. Excused sessions are left out; null when nothing counts yet. */
  here(learner: string, from: string, to: string): { sessions: number; here: number; late: number; absent: number; excused: number; bp: number | null } {
    const m = this.sessions.filter((s) => s.day >= from && s.day <= to).flatMap((s) => { const x = s.ticks[learner]?.at(-1); return x ? [x.mark] : []; });
    const no = (k: ScHere): number => m.filter((x) => x === k).length, here = no("present") + no("late"), counts = here + no("absent");
    return { sessions: m.length, here, late: no("late"), absent: no("absent"), excused: no("excused"), bp: counts ? scRound(BigInt(here) * 10000n, BigInt(counts)) : null };
  }
  /** Learners away often, for a named person to look at: absences in a row, or a low share after enough sessions. A flag, never a verdict. */
  toCheck(term: string): { learner: string; why: "in_a_row" | "low"; n: number }[] {
    const t = this.term(term); if (!t) return [];
    return this.learners.filter((l) => l.state === "enrolled").flatMap((l): { learner: string; why: "in_a_row" | "low"; n: number }[] => {
      const run = this.sessions.filter((s) => s.day >= t.from && s.day <= t.to && s.ticks[l.id]).sort((a, b) => (a.day === b.day ? a.part - b.part : a.day < b.day ? -1 : 1)).map((s) => s.ticks[l.id]!.at(-1)!.mark);
      let row = 0; for (const m of [...run].reverse()) { if (m !== "absent") break; row++; }
      const h = this.here(l.id, t.from, t.to);
      return row >= SCA.streak ? [{ learner: l.id, why: "in_a_row", n: row }] : h.bp !== null && h.sessions >= SCA.low_from && h.bp < SCA.low_bp ? [{ learner: l.id, why: "low", n: h.bp }] : [];
    });
  }

  // ---- marks ----
  private subjectTeacher(who: string, cls: string, subject: string): boolean { return !!this.cls(cls)?.subjects.some((s) => s.subject === subject && s.teacher === who); }
  addWork(by: string, d: { cls: string; subject: string; term: string; title: string; max: number; weight: number }): ScRes {
    if (!this.subjectTeacher(by, d.cls, d.subject)) return scNo("not_allowed");
    if (!this.term(d.term)) return scNo("term");
    if (!d.title.trim()) return scNo("name");
    if (!Number.isSafeInteger(d.max) || d.max < SCM.max_points[0] || d.max > SCM.max_points[1]) return scNo("max");
    if (!Number.isSafeInteger(d.weight) || d.weight < 1 || d.weight > SCM.weight_bp) return scNo("weight");
    const others = this.works.filter((w) => w.cls === d.cls && w.subject === d.subject && w.term === d.term).reduce((a, w) => a + w.weight, 0);
    if (others + d.weight > SCM.weight_bp) return scNo("weights_over");
    const id = `w${++this.n}`; this.works.push({ id, ...d, title: d.title.trim(), by }); return { ok: true, id };
  }
  markOf(work: string, learner: string): ScMark | undefined { return this.marks.get(`${work}:${learner}`); }
  private published(learner: string, term: string): boolean { return this.cards.some((c) => c.learner === learner && c.term === term && c.state === "published"); }
  /** The teacher's own mark, or excused with the reason. Once the report card is out, a change needs a reason. */
  mark(by: string, work: string, learner: string, points: number | null, excused = "", reason = ""): ScRes {
    const w = this.works.find((x) => x.id === work), l = this.learner(learner);
    if (!w || !this.subjectTeacher(by, w.cls, w.subject)) return scNo("not_allowed");
    const had = this.markOf(work, learner);
    if (!l || (l.cls !== w.cls && !had)) return scNo("no_learner");
    if (points === null ? !excused.trim() : !Number.isSafeInteger(points) || points < 0 || points > w.max) return scNo(points === null ? "reason_missing" : "points");
    const now = { points, excused: points === null ? excused.trim() : "" };
    if (had?.state === "final" && had.points === now.points && had.excused === now.excused) return { ok: true };
    if (this.published(learner, w.term) && !reason.trim()) return scNo("reason_missing");
    this.marks.set(`${work}:${learner}`, { t: this.now(), state: "final", ...now, by, from: had?.state === "proposed" ? had.from : "", was: had && had.state === "final" ? [...had.was, { points: had.points, excused: had.excused, by: had.by, reason: reason.trim() }] : had?.was ?? [] });
    return { ok: true };
  }
  /** A mark from a quiz, a lesson or LynkAssist: it waits, counts for nothing and never replaces a teacher's own. */
  propose(from: string, work: string, learner: string, points: number): ScRes {
    const w = this.works.find((x) => x.id === work), had = this.markOf(work, learner);
    if (!w || !this.roll(w.cls).some((l) => l.id === learner)) return scNo("no_learner");
    if (!Number.isSafeInteger(points) || points < 0 || points > w.max) return scNo("points");
    if (had?.state === "final") return scNo("has_mark");
    this.marks.set(`${work}:${learner}`, { state: "proposed", points, excused: "", by: "", from, was: [] }); return { ok: true };
  }
  confirm(by: string, work: string, learner: string): ScRes {
    const m = this.markOf(work, learner);
    return m?.state === "proposed" ? this.mark(by, work, learner, m.points) : scNo("nothing_waiting");
  }
  band(bp: number | null): string { return bp === null ? "" : this.bands.find((b) => bp >= b.from)?.name ?? ""; }
  /** The term's mark in a subject: each work's points over its maximum, by its weight, over the weights that count. Worked as one exact
   *  fraction and rounded once, so nobody loses a mark to rounding along the way. */
  subject(learner: string, cls: string, subject: string, term: string): ScSubject {
    let num = 0n, den = 1n, w = 0; const missing: string[] = [];
    for (const x of this.works.filter((y) => y.cls === cls && y.subject === subject && y.term === term)) {
      const m = this.markOf(x.id, learner);
      if (!m || m.state !== "final") { missing.push(x.title); continue; }
      if (m.points === null) continue;
      num = num * BigInt(x.max) + BigInt(x.weight * m.points) * den; den *= BigInt(x.max); w += x.weight;
    }
    const bp = w ? scRound(num * 10000n, den * BigInt(w)) : null;
    return { subject, bp, band: this.band(bp), missing };
  }

  // ---- report cards ----
  card(learner: string, term: string): ScCard | undefined { return this.cards.filter((c) => c.learner === learner && c.term === term && c.state !== "replaced").at(-1); }
  /** The class teacher drafts the card from the marks and the register, with their own words. */
  draft(by: string, learner: string, term: string, comment: string, reason = ""): ScRes {
    const l = this.learner(learner), t = this.term(term), c = l?.cls ? this.cls(l.cls) : undefined;
    if (!l || !t || !c) return scNo("no_learner");
    if (c.teacher !== by) return scNo("not_allowed");
    if (!comment.trim()) return scNo("comment_missing");
    const out = this.cards.find((x) => x.learner === learner && x.term === term && x.state === "published");
    if (out && !reason.trim()) return scNo("reason_missing");
    const subjects = c.subjects.map((s) => this.subject(learner, c.id, s.subject, term)), h = this.here(learner, t.from, t.to);
    this.cards = this.cards.filter((x) => !(x.learner === learner && x.term === term && x.state === "draft"));
    const id = `r${++this.n}`;
    this.cards.push({ id, learner, term, version: (out?.version ?? 0) + 1, cls: c.name, subjects, here_bp: h.bp, sessions: h.sessions, comment: comment.trim(), by, state: "draft", approved_by: null, reason: reason.trim(), print: "" });
    return { ok: true, id };
  }
  /** A head who did not write it approves it. Marks still missing or changed since the draft send it back; money never does. */
  publish(id: string, by: string): ScRes {
    const x = this.cards.find((c) => c.id === id);
    if (!x || x.state !== "draft") return scNo("no_card");
    if (!this.can(by, SCR.report_card.approve)) return scNo("not_allowed");
    if (x.by === by) return scNo("own_work");
    if (x.subjects.some((s) => s.missing.length)) return scNo("marks_missing");
    const l = this.learner(x.learner)!, t = this.term(x.term)!, h = this.here(x.learner, t.from, t.to), cls = this.classes.find((c) => c.name === x.cls)!;
    if (JSON.stringify(cls.subjects.map((s) => this.subject(l.id, cls.id, s.subject, x.term))) !== JSON.stringify(x.subjects) || h.bp !== x.here_bp || h.sessions !== x.sessions) return scNo("changed_since");
    for (const o of this.cards) if (o.learner === x.learner && o.term === x.term && o.state === "published") o.state = "replaced";
    x.state = "published"; x.approved_by = by; x.print = this.print(x);
    return { ok: true, id };
  }
  private print(c: ScCard): string { return shaHex(sha256(shaUtf8(JSON.stringify([c.learner, c.term, c.version, c.cls, c.subjects, c.here_bp, c.sessions, c.comment, c.approved_by])))); }
  /** Whether a card is still exactly what was approved. */
  unchanged(id: string): boolean { const c = this.cards.find((x) => x.id === id); return !!c?.print && c.print === this.print(c); }

  // ---- what a guardian or a grown learner sees ----
  /** Published cards and the register of one learner, for a guardian of that learner or the grown learner. Every look is written down. */
  view(who: string, learner: string): { cards: ScCard[]; here: ReturnType<LiveSchool["here"]> | null; name: string } | null {
    const l = this.learner(learner), g = this.guardians.find((x) => x.learner === learner && x.person === who);
    const ok = !!l && ((who === learner && l.adult) || (!!g && g.limit === "none"));
    this.looks.push({ t: this.now(), who, learner, what: "record", ok });
    if (!ok || !l) return null;
    const t = this.terms.find((x) => x.from <= this.today() && this.today() <= x.to) ?? this.terms.at(-1);
    return { name: l.name, here: t ? this.here(learner, t.from, t.to) : null, cards: this.cards.filter((c) => c.learner === learner && c.state === "published").map((c) => structuredClone(c)) };
  }
}
/** What LynkAssist may say in a draft report comment (record.report_card.comment; the same cases as core/school.py comment_parts):
 *  the strongest subjects, those to grow in, how often the learner came and work without a mark. It decides nothing. */
export interface ScCommentParts { strong: string[]; grow: string[]; here_bp: number | null; missing: number }
export function scCommentParts(subjects: readonly { subject: string; bp: number | null; missing: readonly string[] }[], sessions: number, here_bp: number | null): ScCommentParts {
  const r = SCR.report_card.comment, marked = subjects.flatMap((s) => (s.bp === null ? [] : [{ subject: s.subject, bp: s.bp }]));
  return { strong: marked.filter((s) => s.bp >= r.strong_bp).sort((a, b) => b.bp - a.bp).slice(0, r.most).map((s) => s.subject), grow: marked.filter((s) => s.bp < r.grow_bp).sort((a, b) => a.bp - b.bp).slice(0, r.most).map((s) => s.subject),
    here_bp: sessions ? here_bp : null, missing: subjects.reduce((n, s) => n + s.missing.length, 0) };
}
