/** LynkSchool's teaching (build section 9B; blueprint 78.18; rules in catalog/school.v1.json teaching), on the working records of
 *  LiveSchool: the school's own curriculum, lessons planned and taught, homework with what an evening already holds, catch-up for a
 *  learner who was away, learning from home, learning plans, and the head's report. LynkAssist writes, judges and ends nothing here,
 *  and it brings in no other service. */
import { SCHOOL } from "./school.generated.js";
import { scDayOk, scRound } from "./schoollive.js";
import type { LiveSchool, ScRes } from "./schoollive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const SLT = SCHOOL.teaching;
export type SltHanded = (typeof SLT.homework.states)[number];
export type SltWay = (typeof SLT.homework.ways)[number];
export interface SltPoint { id: string; cls: string; subject: string; text: string; source: string; ended: boolean }
export interface SltLesson { id: string; cls: string; subject: string; day: string; title: string; points: string[]; minutes: number; steps: string; home: string; draft: boolean; taught: { t: number; by: string } | null; by: string }
export interface SltHomework { id: string; cls: string; subject: string; title: string; set: string; due: string; minutes: number; kind: (typeof SLT.homework.kinds)[number]; over: string; by: string; hand: Record<string, { state: Exclude<SltHanded, "open">; day: string; way: SltWay | ""; reason: string }> }
export interface SltCatch { learner: string; kind: "lesson" | "homework"; about: string; day: string }
export interface SltHome { id: string; cls: string; from: string; to: string; reason: string; by: string; ended: string | null; took: Record<string, { learner: string; way: SltWay }[]> }
export interface SltStep { what: string; who: string }
export interface SltPlan { id: string; learner: string; goal: string; why: string; steps: SltStep[]; review: string; by: string; state: "draft" | "running" | "ended"; agreed: string | null; approved: string | null; looks: { day: string; by: string; note: string; next: string | null }[] }
export interface SltReport { term: string; day: string; registers: { open: number; of: number }; curriculum: { subject: string; cls: string; taught: number; of: number; bp: number | null }[]; lessons: { planned: number; taught: number }; homework: { set: number; over: number }; catch_up: number; plans: { running: number; past: number }; print: string }

const sltNo = (why: string): ScRes => ({ ok: false, why });
const sltIn = (n: number, r: readonly number[]): boolean => Number.isSafeInteger(n) && n >= r[0]! && n <= r[1]!;
const sltPrint = (x: unknown): string => shaHex(sha256(shaUtf8(JSON.stringify(x))));
const sltDay = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export class LiveTeaching {
  points: SltPoint[] = []; lessons: SltLesson[] = []; homework: SltHomework[] = []; homes: SltHome[] = []; plans: SltPlan[] = [];
  /** How many minutes of homework an evening holds, by class; the head's own choice, else the register's. */
  night: Record<string, number> = {};
  private caught = new Set<string>(); private sheets = new Map<string, { homework: string; learner: string }>(); private n = 0;
  /** `code` gives a new unguessable code for a paper sheet. */
  constructor(public school: LiveSchool, private code: () => string) {}

  private teaches(who: string, cls: string, subject: string): boolean { return !!this.school.cls(cls)?.subjects.some((s) => s.subject === subject && s.teacher === who); }
  private ofClass(who: string, cls: string): boolean { const c = this.school.cls(cls); return !!c && (c.teacher === who || c.subjects.some((s) => s.teacher === who)); }
  private lead(who: string, list: readonly string[]): boolean { return this.school.can(who, list); }

  // ---- the school's own curriculum ----
  addPoint(by: string, d: { cls: string; subject: string; text: string; source: string }): ScRes {
    if (!this.lead(by, SLT.curriculum.write)) return sltNo("not_allowed");
    if (!this.school.cls(d.cls)?.subjects.some((s) => s.subject === d.subject)) return sltNo("subject");
    if (!d.text.trim() || !d.source.trim()) return sltNo(d.text.trim() ? "source_missing" : "name");
    if (this.points.some((p) => p.cls === d.cls && p.subject === d.subject && !p.ended && p.text.toLowerCase() === d.text.trim().toLowerCase())) return sltNo("same_point");
    const id = `p${++this.n}`; this.points.push({ id, cls: d.cls, subject: d.subject, text: d.text.trim(), source: d.source.trim(), ended: false }); return { ok: true, id };
  }
  /** Takes a point out. One that a lesson names is ended and stays in the record; another simply goes. */
  endPoint(by: string, id: string): ScRes {
    const p = this.points.find((x) => x.id === id); if (!this.lead(by, SLT.curriculum.write)) return sltNo("not_allowed"); if (!p || p.ended) return sltNo("no_point");
    if (this.lessons.some((l) => l.points.includes(id))) p.ended = true; else this.points = this.points.filter((x) => x !== p);
    return { ok: true };
  }
  /** What has been taught: a point counts once, however many lessons taught it, and only when a lesson was really taught. */
  covered(cls: string, subject: string): { taught: string[]; left: string[]; bp: number | null } {
    const all = this.points.filter((p) => p.cls === cls && p.subject === subject && !p.ended), done = new Set(this.lessons.filter((l) => l.taught).flatMap((l) => l.points)), taught = all.filter((p) => done.has(p.id)).map((p) => p.id);
    return { taught, left: all.filter((p) => !done.has(p.id)).map((p) => p.id), bp: all.length ? scRound(BigInt(taught.length) * 10000n, BigInt(all.length)) : null };
  }

  // ---- lessons ----
  /** `home`: what a learner does alone when the class learns from home or somebody was away. */
  plan(by: string, d: { cls: string; subject: string; day: string; title: string; points: readonly string[]; minutes: number; steps: string; home?: string }, from = ""): ScRes {
    if (!this.teaches(by, d.cls, d.subject)) return sltNo("not_allowed");
    if (!d.title.trim()) return sltNo("name");
    if (!scDayOk(d.day)) return sltNo("days");
    if (!this.school.isSchoolDay(d.day)) return sltNo("no_school");
    if (!sltIn(d.minutes, SLT.lessons.minutes)) return sltNo("minutes");
    const own = new Set(this.points.filter((p) => p.cls === d.cls && p.subject === d.subject && !p.ended).map((p) => p.id));
    if (d.points.some((p) => !own.has(p))) return sltNo("no_point");
    const id = `n${++this.n}`; this.lessons.push({ id, cls: d.cls, subject: d.subject, day: d.day, title: d.title.trim(), points: [...new Set(d.points)], minutes: d.minutes, steps: d.steps.trim(), home: (d.home ?? "").trim(), draft: from === "lynkassist", taught: null, by }); return { ok: true, id };
  }
  private mine(by: string, id: string): SltLesson | null { const l = this.lessons.find((x) => x.id === id); return l && this.teaches(by, l.cls, l.subject) ? l : null; }
  /** The teacher read LynkAssist's draft and makes it their own. */
  keep(by: string, id: string): ScRes { const l = this.mine(by, id); if (!l) return sltNo("not_allowed"); if (!l.draft) return sltNo("state"); l.draft = false; return { ok: true }; }
  moveTo(by: string, id: string, day: string): ScRes { const l = this.mine(by, id); if (!l) return sltNo("not_allowed"); if (l.taught) return sltNo("state"); if (!scDayOk(day)) return sltNo("days"); if (!this.school.isSchoolDay(day)) return sltNo("no_school"); l.day = day; return { ok: true }; }
  /** Said by whoever stood in front of the class: the subject's teacher, or a head for a cover lesson. Never before its day. */
  taught(by: string, id: string): ScRes {
    const l = this.lessons.find((x) => x.id === id); if (!l || (!this.teaches(by, l.cls, l.subject) && !this.lead(by, SLT.curriculum.write))) return sltNo("not_allowed");
    if (l.taught) return { ok: true }; if (l.draft) return sltNo("draft"); if (l.day > this.school.today()) return sltNo("too_early");
    l.taught = { t: this.school.now(), by }; return { ok: true };
  }
  /** Planned for a day that has passed and never said to be taught. */
  untold(cls: string): SltLesson[] { return this.lessons.filter((l) => l.cls === cls && !l.taught && !l.draft && l.day < this.school.today()); }

  // ---- homework and what an evening already holds ----
  setNight(by: string, cls: string, minutes: number): ScRes { if (!this.lead(by, SLT.homework.night_set)) return sltNo("not_allowed"); if (!this.school.cls(cls)) return sltNo("class"); if (!sltIn(minutes, [0, 600])) return sltNo("minutes"); this.night[cls] = minutes; return { ok: true }; }
  nightOf(cls: string): number { return this.night[cls] ?? SLT.homework.night_default; }
  /** The minutes due on a day, over all subjects of the class. Work for longer than one evening is shared out evenly over the evenings
   *  from the day it is set to the day before it is due, the first evenings taking the minutes that are left over. */
  evenings(cls: string, more: { set: string; due: string; minutes: number } | null = null): Map<string, number> {
    const out = new Map<string, number>();
    for (const h of [...this.homework.filter((x) => x.cls === cls && x.kind === "homework"), ...(more ? [more] : [])]) {
      const n = Math.max(1, Math.round((Date.parse(h.due) - Date.parse(h.set)) / 86_400_000)), each = Math.floor(h.minutes / n), left = h.minutes - each * n;
      for (let i = 0; i < n; i++) { const d = sltDay(h.set, i); out.set(d, (out.get(d) ?? 0) + each + (i < left ? 1 : 0)); }
    }
    return out;
  }
  /** Evenings that would hold more than the head allows if this were set too, the first one first. */
  tooMuch(cls: string, d: { set: string; due: string; minutes: number }): { day: string; minutes: number }[] {
    const was = this.evenings(cls), now = this.evenings(cls, d), most = this.nightOf(cls); return [...now].filter(([day, m]) => m > most && m > (was.get(day) ?? 0)).map(([day, minutes]) => ({ day, minutes })).sort((a, b) => (a.day < b.day ? -1 : 1));
  }
  setHomework(by: string, d: { cls: string; subject: string; title: string; due: string; minutes: number; kind?: SltHomework["kind"] }, reason = ""): ScRes & { over?: { day: string; minutes: number }[] } {
    const set = this.school.today(), kind = d.kind ?? "homework";
    if (!this.teaches(by, d.cls, d.subject)) return sltNo("not_allowed");
    if (!d.title.trim()) return sltNo("name");
    if (!scDayOk(d.due) || d.due <= set) return sltNo("days");
    if (!sltIn(d.minutes, SLT.homework.minutes)) return sltNo("minutes");
    if (kind === "homework" && !this.school.isSchoolDay(d.due)) return sltNo("no_school");
    const over = kind === "homework" ? this.tooMuch(d.cls, { set, due: d.due, minutes: d.minutes }) : [];
    if (over.length && !reason.trim()) return { ...sltNo("too_much"), over };
    const id = `h${++this.n}`; this.homework.push({ id, cls: d.cls, subject: d.subject, title: d.title.trim(), set, due: d.due, minutes: d.minutes, kind, over: over.length ? reason.trim() : "", by, hand: {} }); return { ok: true, id };
  }
  stateOf(id: string, learner: string): SltHanded { return this.homework.find((h) => h.id === id)?.hand[learner]?.state ?? "open"; }
  /** Handed in by the learner's account, on paper to a teacher, or by phone. A second time changes nothing. */
  handIn(id: string, learner: string, way: SltWay, day = this.school.today()): ScRes {
    const h = this.homework.find((x) => x.id === id); if (!h || !this.school.roll(h.cls).some((l) => l.id === learner)) return sltNo("no_learner");
    if (!scDayOk(day) || day < h.set || day > this.school.today()) return sltNo("days");
    const had = h.hand[learner]; if (had && had.state !== "excused") return { ok: true };
    h.hand[learner] = { state: day > h.due && h.kind === "homework" ? "late" : "handed_in", day, way, reason: "" }; return { ok: true };
  }
  excuse(by: string, id: string, learner: string, reason: string): ScRes {
    const h = this.homework.find((x) => x.id === id); if (!h || !this.teaches(by, h.cls, h.subject)) return sltNo("not_allowed"); if (!reason.trim()) return sltNo("reason_missing"); if (h.hand[learner]) return sltNo("state");
    h.hand[learner] = { state: "excused", day: this.school.today(), way: "", reason: reason.trim() }; return { ok: true };
  }
  /** Still open after its day. Revision is by choice, so it never appears here. */
  missing(id: string): string[] { const h = this.homework.find((x) => x.id === id); return !h || h.kind === "revision" || this.school.today() <= h.due ? [] : this.school.roll(h.cls).filter((l) => l.since <= h.set && !h.hand[l.id]).map((l) => l.id); }
  /** One paper sheet for each learner, each with its own code and no name. The codes are given out once and kept only as fingerprints. */
  paper(by: string, id: string): { learner: string; code: string }[] | null {
    const h = this.homework.find((x) => x.id === id); if (!h || !this.ofClass(by, h.cls)) return null;
    for (const [k, v] of this.sheets) if (v.homework === id) this.sheets.delete(k);
    return this.school.roll(h.cls).map((l) => { const code = this.code(); this.sheets.set(sltPrint(code), { homework: id, learner: l.id }); return { learner: l.id, code }; });
  }
  /** A sheet comes back: its code says whose it is. */
  scan(by: string, code: string): ScRes & { learner?: string } {
    const s = this.sheets.get(sltPrint(code.trim())), h = s && this.homework.find((x) => x.id === s.homework); if (!s || !h) return sltNo("no_sheet"); if (!this.ofClass(by, h.cls)) return sltNo("not_allowed");
    const r = this.handIn(h.id, s.learner, "paper"); return r.ok ? { ...r, id: h.id, learner: s.learner } : r;
  }

  // ---- catching up after being away ----
  /** The lessons taught and the homework set on days the learner was away, the earliest first, without a word about why. */
  catchUp(learner: string): SltCatch[] {
    const l = this.school.learner(learner), cls = l?.cls; if (!l || !cls || l.state !== "enrolled") return [];
    const days = new Set(this.school.sessions.filter((s) => s.cls === cls && ["absent", "excused"].includes(s.ticks[learner]?.at(-1)?.mark ?? "")).map((s) => s.day)), open = (x: SltCatch): boolean => !this.caught.has(`${learner}/${x.about}`);
    return [...this.lessons.filter((x) => x.cls === cls && x.taught && days.has(x.day)).map((x): SltCatch => ({ learner, kind: "lesson", about: x.id, day: x.day })), ...this.homework.filter((x) => x.cls === cls && x.kind === "homework" && days.has(x.set) && !x.hand[learner]).map((x): SltCatch => ({ learner, kind: "homework", about: x.id, day: x.set }))]
      .filter(open).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.kind < b.kind ? 1 : -1));
  }
  caughtUp(by: string, learner: string, about: string): ScRes {
    const x = this.catchUp(learner).find((y) => y.about === about); if (!x) return sltNo("state"); if (!this.ofClass(by, this.school.learner(learner)!.cls!)) return sltNo("not_allowed");
    this.caught.add(`${learner}/${about}`); return { ok: true };
  }

  // ---- learning from home ----
  fromHome(by: string, cls: string, from: string, to: string, reason: string): ScRes {
    if (!this.lead(by, SLT.from_home.set)) return sltNo("not_allowed"); if (!this.school.cls(cls)) return sltNo("class");
    if (!scDayOk(from) || !scDayOk(to) || to < from || sltDay(from, SLT.from_home.days_max - 1) < to) return sltNo("days");
    if (!reason.trim()) return sltNo("reason_missing"); if (this.homes.some((h) => h.cls === cls && from <= (h.ended ?? h.to) && h.from <= to)) return sltNo("already_home");
    const id = `e${++this.n}`; this.homes.push({ id, cls, from, to, reason: reason.trim(), by, ended: null, took: {} }); return { ok: true, id };
  }
  homeOn(cls: string, day: string): SltHome | undefined { return this.homes.find((h) => h.cls === cls && h.from <= day && day <= (h.ended ?? h.to)); }
  /** Back at school: today is the last day at home. */
  backAtSchool(by: string, id: string): ScRes { const h = this.homes.find((x) => x.id === id), d = this.school.today(); if (!this.lead(by, SLT.from_home.set)) return sltNo("not_allowed"); if (!h || h.ended || d < h.from || d > h.to) return sltNo("state"); h.ended = d; return { ok: true }; }
  /** A learner took part that day, online, on paper or by phone: all three count the same, and the register says present. */
  tookPart(by: string, cls: string, learner: string, way: SltWay, day = this.school.today()): ScRes {
    const h = this.homeOn(cls, day); if (!h) return sltNo("not_home"); if (h.took[day]?.some((x) => x.learner === learner)) return { ok: true };
    const r = this.school.tick(by, cls, day, learner, "present"); if (r.ok) (h.took[day] ??= []).push({ learner, way }); return r;
  }
  /** Who has not been heard from at home. They are asked and helped; nobody is marked absent here. */
  quiet(cls: string, day = this.school.today()): string[] { const h = this.homeOn(cls, day), s = this.school.session(cls, day); return h && this.school.isSchoolDay(day) ? this.school.roll(cls).filter((l) => !s?.ticks[l.id]).map((l) => l.id) : []; }

  // ---- learning plans ----
  planFor(by: string, d: { learner: string; goal: string; why: string; steps: readonly SltStep[]; review: string }): ScRes {
    if (!this.lead(by, SLT.plans.write)) return sltNo("not_allowed"); const l = this.school.learner(d.learner); if (!l || l.state !== "enrolled") return sltNo("no_learner");
    if (!d.goal.trim()) return sltNo("name"); if (this.plans.some((p) => p.learner === d.learner && p.state !== "ended")) return sltNo("has_plan");
    if (!d.steps.length || d.steps.length > SLT.plans.steps_max || d.steps.some((s) => !s.what.trim() || !this.school.role(s.who))) return sltNo("steps");
    if (!this.reviewOk(d.review)) return sltNo("days");
    const id = `g${++this.n}`; this.plans.push({ id, learner: d.learner, goal: d.goal.trim(), why: d.why.trim(), steps: d.steps.map((s) => ({ what: s.what.trim(), who: s.who })), review: d.review, by, state: "draft", agreed: null, approved: null, looks: [] }); return { ok: true, id };
  }
  private reviewOk(day: string): boolean { return scDayOk(day) && sltIn(Math.round((Date.parse(day) - Date.parse(this.school.today())) / 86_400_000), SLT.plans.review_days); }
  private start(p: SltPlan): ScRes { if (p.agreed && p.approved) p.state = "running"; return { ok: true }; }
  /** A guardian who may see the learner's record, or the grown learner. */
  agree(who: string, id: string): ScRes {
    const p = this.plans.find((x) => x.id === id), l = p && this.school.learner(p.learner); if (!p || !l || p.state !== "draft") return sltNo("state");
    if (!((l.adult && who === l.id) || (!l.adult && this.school.guardians.some((g) => g.learner === l.id && g.person === who && g.limit === "none")))) return sltNo("not_allowed");
    p.agreed = who; return this.start(p);
  }
  approvePlan(by: string, id: string): ScRes { const p = this.plans.find((x) => x.id === id); if (!this.lead(by, SLT.plans.approve)) return sltNo("not_allowed"); if (!p || p.state !== "draft") return sltNo("state"); if (p.by === by) return sltNo("own_work"); p.approved = by; return this.start(p); }
  /** On its day somebody looks again: it goes on to a new day, or a head ends it with what was reached. */
  lookAgain(by: string, id: string, note: string, next: string | null): ScRes {
    const p = this.plans.find((x) => x.id === id); if (!this.lead(by, next === null ? SLT.plans.approve : SLT.plans.write)) return sltNo("not_allowed"); if (!p || p.state !== "running") return sltNo("state"); if (!note.trim()) return sltNo("reason_missing"); if (next !== null && !this.reviewOk(next)) return sltNo("days");
    p.looks.push({ day: this.school.today(), by, note: note.trim(), next }); if (next === null) p.state = "ended"; else p.review = next; return { ok: true };
  }
  /** What a person may see of a plan: whoever writes or approves plans, a guardian or the grown learner all of it; a teacher of the class
   *  only the goal and what to do. Every look is written down in the school's own list. */
  planSeen(who: string, learner: string): { goal: string; steps: SltStep[]; review: string; why?: string } | null {
    const p = this.plans.find((x) => x.learner === learner && x.state === "running"), l = this.school.learner(learner); if (!p || !l) return null;
    const all = this.lead(who, SLT.plans.write) || (l.adult && who === learner) || this.school.guardians.some((g) => g.learner === learner && g.person === who && g.limit === "none"), some = !!l.cls && this.ofClass(who, l.cls);
    this.school.looks.push({ t: this.school.now(), who, learner, what: "plan", ok: all || some }); if (!all && !some) return null;
    return { goal: p.goal, steps: p.steps.map((s) => ({ ...s })), review: p.review, ...(all ? { why: p.why } : {}) };
  }

  // ---- what a family sees, and the head's report ----
  /** A learner's homework, catch-up and days at home, for a guardian the school allows or the grown learner. */
  family(who: string, learner: string): { homework: { id: string; title: string; subject: string; due: string; minutes: number; kind: SltHomework["kind"]; state: SltHanded }[]; catch_up: SltCatch[]; home: { from: string; to: string } | null } | null {
    const l = this.school.learner(learner), ok = !!l?.cls && ((l.adult && who === learner) || this.school.guardians.some((g) => g.learner === learner && g.person === who && g.limit === "none")); this.school.looks.push({ t: this.school.now(), who, learner, what: "homework", ok }); if (!ok) return null;
    const day = this.school.today(), h = this.homeOn(l!.cls!, day);
    return { homework: this.homework.filter((x) => x.cls === l!.cls && (x.due >= day || (x.kind === "homework" && !x.hand[learner]))).map((x) => ({ id: x.id, title: x.title, subject: x.subject, due: x.due, minutes: x.minutes, kind: x.kind, state: this.stateOf(x.id, learner) })).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)), catch_up: this.catchUp(learner), home: h ? { from: h.from, to: h.ended ?? h.to } : null };
  }
  report(by: string, term: string): SltReport | null {
    const E = this.school, t = E.term(term); if (!t || !this.lead(by, SLT.head_report.read)) return null;
    const day = E.today(), last = day < t.to ? day : t.to, days: string[] = []; for (let d = t.from; d <= last; d = sltDay(d, 1)) if (E.isSchoolDay(d) && E.sessions.some((s) => s.day === d)) days.push(d);
    const inTerm = (d: string): boolean => d >= t.from && d <= last, x: Omit<SltReport, "print"> = { term, day,
      registers: { open: E.classes.reduce((n, c) => n + days.filter((d) => E.open(c.id, d).length).length, 0), of: E.classes.length * days.length },
      curriculum: E.classes.flatMap((c) => c.subjects.map((s) => { const v = this.covered(c.id, s.subject); return { cls: c.id, subject: s.subject, taught: v.taught.length, of: v.taught.length + v.left.length, bp: v.bp }; })),
      lessons: { planned: this.lessons.filter((l) => inTerm(l.day) && !l.draft).length, taught: this.lessons.filter((l) => inTerm(l.day) && l.taught).length },
      homework: { set: this.homework.filter((h) => inTerm(h.set) && h.kind === "homework").length, over: E.classes.reduce((n, c) => n + [...this.evenings(c.id)].filter(([d, m]) => inTerm(d) && m > this.nightOf(c.id)).length, 0) },
      catch_up: E.learners.reduce((n, l) => n + this.catchUp(l.id).length, 0), plans: { running: this.plans.filter((p) => p.state === "running").length, past: this.plans.filter((p) => p.state === "running" && p.review < day).length } };
    return { ...x, print: sltPrint(x) };
  }
  reportUnchanged(r: SltReport): boolean { const { print, ...x } = r; return sltPrint(x) === print; }
}
