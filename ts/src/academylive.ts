/** LynkAcademy's engine (build section 7, blueprint 78; rules in catalog/academy.v1.json through ts/src/academy.generated.ts and
 *  ts/src/academy.ts): courses built, checked and published by two different people; versions that never change; enrolment, progress
 *  on any device with what was done offline joined once; quizzes, exams and assignments marked with a person's word where one is
 *  needed; training given to a person, a role, a place or a group with renewals, exemptions and a record as it stood on any day;
 *  certificates; skills with consent; live classes; and figures that hide small groups. It works alone: LynkHR's skills record and
 *  the video partner are doors handed in, never brought in as running code. Days are ISO dates, moments are whole milliseconds.
 *  Every refusal is a word the screen explains; nothing here decides about a person by itself. */
import { ACADEMY_RULES, ACADEMY_PLANS } from "./academy.generated.js";
import { acMark, acNumber, acSitMinutes, acOpens, acPaper, acPickProblem, acPrint, acTidy, acUntil } from "./academy.js";
import type { AcAnswer, AcMark, AcPick, AcQuestion, AcRelease, AcTurn } from "./academy.js";
import type { AcCodeTest } from "./academycode.js";
import { addMonths, dayNumber, fromDayNumber } from "./books.js";

const AL = ACADEMY_RULES;
export type AcRole = keyof typeof AL.roles;
export type AcPlan = keyof typeof ACADEMY_PLANS;
export type AcLessonKind = (typeof AL.course.lesson_kinds)[number];
export type AcCourseState = (typeof AL.course.states)[number];
export type AcProblem = { why: (typeof AL.course.checks)[number]; lesson?: string; question?: string; lang?: string };
export interface AcRes { ok: boolean; why?: string; id?: string }
/** A person. boss: whose team they are in. group: null for the organisation's own people, else an outside group. extra: more exam time, in hundredths, never shown to others. */
export interface AcPerson { id: string; name: string; role: AcRole; job: string; unit: string; boss: string | null; group: string | null; adult: boolean; extra: number; from: string; left: string | null }
export interface AcCue { at: number; text: string }
/** A film, a sound or slides: its length in seconds, its words in time for each language, and what each size takes. */
export interface AcMedia { seconds: number; cues: Record<string, AcCue[]>; sizes: { id: "full" | "light" | "sound" | "words"; bytes: number }[] }
export interface AcPaperToKeep { id: string; name: string; lines: string[] }
export interface AcWorkFile { name: string; kind: string; bytes: number }
/** Training a person did somewhere else, with its paper; it counts only once somebody else said yes. */
export interface AcElsewhere { id: string; person: string; course: string; day: string; where: string; file: AcWorkFile | null; asked: string; by: string | null; agreed: string | null }
/** How this business's certificates look; what they say never changes with it. */
export interface AcLook { frame: (typeof ACADEMY_RULES.look.frames)[number]; line: string; signer: string; logo: string }
export interface AcNews { id: string; course: string; by: string; text: string; day: string }
export interface AcLesson {
  id: string; title: string; kind: AcLessonKind; minutes: number; release: AcRelease; text: Record<string, string>; simple?: Record<string, string>;
  picks?: AcPick[]; pass?: number; attempts?: number; limit?: number; supervised?: boolean; talk?: AcTurn[]; code?: AcCodeTest[]; points?: number; preview?: boolean;
  /** a film, a sound or slides with their words (ts/src/acplay.ts) */ media?: AcMedia; /** papers to keep */ papers?: AcPaperToKeep[]; /** the part of the course it belongs to */ section?: string;
}
/** What a course says about itself, and its first and last words. */
export interface AcAbout { text: string; topic: string; level: string; learn: string[]; needs: string[]; who: string[]; teacher: string; welcome: string; bye: string; picture: string; /** the LynkSurvey people are asked to answer afterwards */ survey?: string }
export interface AcCourse {
  id: string; title: string; by: string; teachers: string[]; langs: string[]; state: AcCourseState; lessons: AcLesson[]; bank: AcQuestion[]; versions: AcVersion[]; note: string;
  months: number | null; skill: string | null; groups: string[]; open: boolean; sent: string | null; children: boolean; about?: AcAbout;
}
export interface AcVersion { n: number; day: string; by: string; print: string; lessons: readonly AcLesson[]; retake: string | null }
export interface AcTry { id: string; lesson: string; paper: { ids: string[]; options: Record<string, number[]> }; bank: readonly AcQuestion[]; answers: Record<string, AcAnswer>; by: Record<string, number>; start: number; ends: number | null; sent: number | null; mark: AcMark | null; day: string; flags: { why: string; note: string; settled: "stands" | "sit_again" | null; by: string | null }[]; place: string | null; watcher: string | null; late: string[]; void: boolean; marker: string | null; second: { asked: string; by: string | null; was: number } | null }
export interface AcEnrol { id: string; person: string; course: string; version: number; started: string; lessons: Record<string, string>; tries: AcTry[]; work: Record<string, AcWork>; done: string | null; seen: string }
export interface AcWork { lesson: string; text: string; day: string; file?: AcWorkFile; points: number | null; note: string; by: string | null; suggested: { points: number; note: string } | null; second: { asked: string; by: string | null; was: number } | null }
export interface AcCert { id: string; person: string; course: string; version: number; day: string; until: string | null; code: string; withdrawn: { day: string; reason: string; by: string; second: string } | null; asked: { by: string; reason: string } | null }
export interface AcAssign { id: string; by: string; courses: string[]; to: { kind: (typeof AL.compliance.to)[number]; id: string }; days: number; from: string; renew: boolean; told: Record<string, string[]>; stopped: string | null }
export interface AcExempt { id: string; person: string; course: string; reason: string; asked: string; until: string; by: string | null; day: string | null }
export type AcDuty = { person: string; course: string; assign: string; due: string; state: "to_do" | "late" | "done" | "exempt" | "renew"; until: string | null };
export interface AcTell { kind: "remind" | "late" | "manager" | "renew" | "own"; to: string; about: string; course: string; due: string; day: string }
export interface AcNote { lesson: string; text: string; device: string; n: number; /** the second of the film it belongs to */ at?: number }
export interface AcRecord { device: string; n: number; kind: (typeof AL.offline.kinds)[number]; course: string; lesson: string; day: string; text?: string; card?: { box: number; due: string }; at?: number; answers?: Record<string, AcAnswer>; paper?: string }
export interface AcLive { id: string; course: string; lesson: string; teacher: string; start: number; minutes: number; seats: number; children: boolean; going: string[]; waiting: string[]; there: Record<string, [number, number][]>; room: string | null; over: boolean; approved: boolean; place: string | null }
export interface AcHrDoor { join(person: string, skill: string, course: string, day: string, until: string | null): AcRes }
export interface AcVideoDoor { open(seats: number): string | null }
export interface AcFigure { name: string; n: number | null; done: number | null; late: number | null; bp: number | null; hidden: boolean }

const acNo = (why: string): AcRes => ({ ok: false, why });
const acYes = (id?: string): AcRes => (id === undefined ? { ok: true } : { ok: true, id });
const acClone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const acPlus = (d: string, n: number): string => fromDayNumber(dayNumber(d) + n);
/** Groups too small to show, and one more when the total would give the only hidden one away. */
export function acHide(counts: readonly number[]): boolean[] {
  const out = counts.map((n) => n > 0 && n < AL.min_group);
  if (out.filter(Boolean).length === 1) { let k = -1; counts.forEach((n, i) => { if (!out[i] && n > 0 && (k < 0 || n < counts[k]!)) k = i; }); if (k >= 0) out[k] = true; }
  return out;
}

export class LiveAcademy {
  people = new Map<string, AcPerson>(); units = new Map<string, string | null>(); groups = new Map<string, { id: string; kind: string; courses: string[] }>();
  courses: AcCourse[] = []; enrols = new Map<string, AcEnrol[]>(); certs: AcCert[] = []; assigns: AcAssign[] = []; exempts: AcExempt[] = []; paths: { id: string; title: string; steps: string[][] }[] = [];
  told: AcTell[] = []; notes = new Map<string, AcNote[]>(); marks = new Map<string, string[]>(); cards = new Map<string, Record<string, { box: number; due: string }>>(); lives: AcLive[] = []; places: { id: string; name: string }[] = [];
  asks: { id: string; person: string; course: string; lesson: string; text: string; answer: string | null; day: string }[] = []; skills: { person: string; skill: string; course: string; day: string; until: string | null }[] = [];
  elsewhere: AcElsewhere[] = []; fields: { id: string; name: string; why: string }[] = []; own = new Map<string, Record<string, string>>();
  look: AcLook = { frame: "line", line: "", signer: "", logo: "" }; news: AcNews[] = []; /** the days (1 is Monday) and the time a person wants to be reminded of learning */ study = new Map<string, { days: number[]; at: string; told: string }>(); /** where a person is in a film, in seconds */ spots = new Map<string, Record<string, number>>();
  log: { day: string; by: string; what: string; about: string; ok: boolean }[] = [];
  /** The next number for a record made on the page itself. */
  seq = 0;
  private tries = new Map<string, { e: AcEnrol; t: AcTry }>(); private byPerson = new Map<string, AcCert[]>(); private joined = new Set<string>(); private active = new Map<string, Set<string>>(); private n = 0;
  constructor(public org: string, public plan: AcPlan = "free", public hr: AcHrDoor | null = null, public video: AcVideoDoor | null = null) {}
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }
  may(by: string, what: "builds" | "approves" | "assigns" | "marks"): boolean { const p = this.people.get(by); return !!p && !p.left && AL.roles[p.role][what]; }
  private wrote(day: string, by: string, what: string, about: string, ok = true): void { this.log.push({ day, by, what, about, ok }); }
  course(id: string): AcCourse | undefined { return this.courses.find((c) => c.id === id); }
  version(c: AcCourse, n = c.versions.length): AcVersion | undefined { return c.versions[n - 1]; }
  get limits(): (typeof ACADEMY_PLANS)[AcPlan] { return ACADEMY_PLANS[this.plan]; }

  // ---- people, places and outside groups ------------------------------------------------------------------------------------------
  addUnit(id: string, parent: string | null = null): AcRes { if (this.units.has(id)) return acNo("same"); if (parent !== null && !this.units.has(parent)) return acNo("unit"); this.units.set(id, parent); return acYes(id); }
  addGroup(id: string, kind: (typeof AL.groups.kinds)[number], courses: readonly string[] = []): AcRes { if (this.groups.has(id)) return acNo("same"); this.groups.set(id, { id, kind, courses: [...courses] }); return acYes(id); }
  addPerson(p: Partial<AcPerson> & { id: string; name: string }): AcRes {
    if (this.people.has(p.id)) return acNo("same"); if (p.unit && !this.units.has(p.unit)) return acNo("unit"); if (p.group && !this.groups.has(p.group)) return acNo("group");
    if (p.group && p.role && AL.roles[p.role].sees === "all") return acNo("role");   // an outside contact never sees the whole organisation
    this.people.set(p.id, { role: "learner", job: "", unit: "", boss: null, group: null, adult: true, extra: 0, from: "2000-01-01", left: null, ...p }); return acYes(p.id);
  }
  inUnit(unit: string, top: string): boolean { let u: string | null | undefined = unit; for (let i = 0; u && i < 50; i++) { if (u === top) return true; u = this.units.get(u); } return false; }
  /** Whose training this person may see: everyone, the people they teach, the people below them, or only their own; an outside contact only their own group. */
  sees(by: string, who: string): boolean {
    if (by === who) return true;
    const b = this.people.get(by), p = this.people.get(who); if (!b || !p || b.left) return false;
    if (b.group !== null && b.group !== p.group) return false;
    const s = AL.roles[b.role].sees;
    if (s === "all") return true;
    if (s === "taught") return (this.enrols.get(who) ?? []).some((e) => this.course(e.course)?.teachers.includes(by));
    if (s === "team") { if (b.group !== null) return b.group === p.group; let x: string | null = p.boss; for (let i = 0; x && i < 50; i++) { if (x === by) return true; x = this.people.get(x)?.boss ?? null; } }
    return false;
  }

  // ---- building a course ----------------------------------------------------------------------------------------------------------
  build(by: string, o: { title: string; langs: readonly string[]; day: string; months?: number | null; skill?: string | null; open?: boolean; groups?: readonly string[]; children?: boolean }): AcRes {
    if (!this.may(by, "builds")) return acNo("role");
    const most = this.limits.own_courses; if (most !== null && this.courses.filter((c) => c.state !== "archived").length >= most) return acNo("plan");
    if (!o.langs.length) return acNo("language");
    const id = this.id("course");
    this.courses.push({ id, title: o.title, by, teachers: [], langs: [...o.langs], state: "draft", lessons: [], bank: [], versions: [], note: "", months: o.months ?? null, skill: o.skill ?? null, groups: [...(o.groups ?? [])], open: o.open ?? false, sent: null, children: o.children ?? false });
    this.wrote(o.day, by, "built", id); return acYes(id);
  }
  /** The draft may be changed only while it is a draft; a published course gets a new draft with revise. */
  private draft(by: string, id: string): AcCourse | string { const c = this.course(id); if (!c) return "course"; if (!this.may(by, "builds")) return "role"; return c.state === "draft" ? c : "state"; }
  addLesson(by: string, id: string, l: Partial<AcLesson> & { title: string; kind: AcLessonKind }): AcRes {
    const c = this.draft(by, id); if (typeof c === "string") return acNo(c); if (c.lessons.length >= AL.course.most_lessons) return acNo("lessons");
    const lid = l.id ?? `${id}.l${c.lessons.length + 1}`; if (c.lessons.some((x) => x.id === lid)) return acNo("same");
    c.lessons.push({ id: lid, minutes: 5, release: { kind: "all" }, text: {}, ...acClone(l), title: l.title, kind: l.kind } as AcLesson); (c.lessons[c.lessons.length - 1]!).id = lid; return acYes(lid);
  }
  editLesson(by: string, id: string, lesson: string, x: Partial<AcLesson>): AcRes { const c = this.draft(by, id); if (typeof c === "string") return acNo(c); const l = c.lessons.find((y) => y.id === lesson); if (!l) return acNo("lesson"); Object.assign(l, acClone(x), { id: lesson }); return acYes(lesson); }
  moveLesson(by: string, id: string, lesson: string, to: number): AcRes { const c = this.draft(by, id); if (typeof c === "string") return acNo(c); const i = c.lessons.findIndex((y) => y.id === lesson); if (i < 0) return acNo("lesson"); const [l] = c.lessons.splice(i, 1); c.lessons.splice(Math.max(0, Math.min(to, c.lessons.length)), 0, l!); return acYes(lesson); }
  dropLesson(by: string, id: string, lesson: string): AcRes { const c = this.draft(by, id); if (typeof c === "string") return acNo(c); const n = c.lessons.length; c.lessons = c.lessons.filter((x) => x.id !== lesson); return c.lessons.length < n ? acYes(lesson) : acNo("lesson"); }
  addQuestion(by: string, id: string, x: Omit<AcQuestion, "id"> & { id?: string }): AcRes { const c = this.draft(by, id); if (typeof c === "string") return acNo(c); const q = { ...acClone(x), id: x.id ?? `${id}.q${c.bank.length + 1}` }; if (c.bank.some((y) => y.id === q.id)) return acNo("same"); if (!acQuestionOk(q)) return acNo("question"); c.bank.push(q); return acYes(q.id); }
  /** What the course says about itself; the title, the months it counts and who may open it too. Lines that are too long are refused, never cut. */
  describe(by: string, id: string, x: Partial<AcAbout>, more: { title?: string; months?: number | null; open?: boolean } = {}): AcRes {
    const c = this.draft(by, id), A = AL.about; if (typeof c === "string") return acNo(c); const long = (v: string | undefined, n: number): boolean => [...(v ?? "")].length > n;
    if (long(x.text, A.text) || long(x.teacher, A.words) || long(x.welcome, A.words) || long(x.bye, A.words) || [...(x.learn ?? []), ...(x.needs ?? []), ...(x.who ?? [])].some((v) => long(v, A.line)) || (x.learn ?? []).length > AL.shop.learn_most || (x.needs ?? []).length > AL.shop.needs_most || (x.who ?? []).length > AL.shop.who_most) return acNo("long");
    if (more.title !== undefined) { if (!more.title.trim()) return acNo("title"); c.title = more.title.trim(); } if (more.months !== undefined) c.months = more.months; if (more.open !== undefined) c.open = more.open;
    c.about = { ...acAbout(c), ...acClone(x) }; return acYes(id);
  }
  /** Another language of the course: its lessons then need words in it too. The last one stays. */
  setLangs(by: string, id: string, langs: readonly string[]): AcRes { const c = this.draft(by, id); if (typeof c === "string") return acNo(c); const l = [...new Set(langs)]; if (!l.length) return acNo("language"); c.langs = l; return acYes(id); }
  /** More time in exams and tests for one person, in hundredths of the time; only those who approve know it. */
  setExtra(by: string, person: string, extra: number): AcRes { const p = this.people.get(person); if (!p || p.left) return acNo("to"); if (!this.may(by, "approves")) return acNo("role"); if (!Number.isInteger(extra) || extra < 0 || extra > AL.exam.extra_time_most) return acNo("points"); p.extra = extra; return acYes(person); }
  addPlace(by: string, name: string): AcRes { const n = name.trim(); if (!this.may(by, "approves")) return acNo("role"); if (!n) return acNo("empty"); if (this.places.some((p) => p.name === n)) return acNo("same"); const id = this.id("place"); this.places.push({ id, name: n }); return acYes(id); }
  /** The LynkSurvey asked after a course: it may be set any time, since it changes nothing people learn. Its answers live only in LynkSurvey. */
  setSurvey(by: string, id: string, address: string): AcRes { const c = this.course(id); if (!c) return acNo("course"); if (!this.may(by, "approves") && !this.may(by, "builds")) return acNo("role"); c.about = { ...acAbout(c), survey: address }; return acYes(id); }
  setLook(by: string, x: Partial<AcLook>): AcRes { const L = AL.look; if (!this.may(by, "approves")) return acNo("role"); if ([...(x.line ?? "")].length > L.line || [...(x.signer ?? "")].length > L.signer) return acNo("long"); this.look = { ...this.look, ...x }; return acYes(); }
  setTeachers(by: string, id: string, who: readonly string[]): AcRes { const c = this.course(id); if (!c) return acNo("course"); if (!this.may(by, "approves")) return acNo("role"); if (who.some((w) => !this.may(w, "marks"))) return acNo("teacher"); c.teachers = [...who]; return acYes(id); }
  /** Everything still missing before a course may be looked at, all at once. */
  problems(id: string): AcProblem[] {
    const c = this.course(id), out: AcProblem[] = []; if (!c) return [{ why: "lessons" }];
    if (c.about && acClaims([c.title, ...Object.values(c.about).flat()].join(" "))) out.push({ why: "claims" });
    if (!c.title.trim()) out.push({ why: "title" }); if (!c.lessons.length) out.push({ why: "lessons" });
    for (const q of c.bank) if (!q.retired && !acQuestionOk(q)) out.push({ why: "question", question: q.id });
    for (const l of c.lessons) {
      if (l.kind === "quiz" || l.kind === "exam") {
        const p = l.picks?.length ? acPickProblem(c.bank, l.picks) : "bank_small"; if (p) out.push({ why: p, lesson: l.id });
        const pass = l.pass ?? AL.marks.pass_default; if (!Number.isInteger(pass) || pass < 1 || pass > AL.marks.full) out.push({ why: "pass", lesson: l.id });
      } else if (l.kind === "talk") { if (!l.talk?.length || l.talk.some((t) => !t.say.trim() || !t.goals.length || t.goals.some((g) => !g.words.length))) out.push({ why: "talk", lesson: l.id }); }
      else if (l.kind === "code") { if (!l.code?.length) out.push({ why: "code", lesson: l.id }); }
      if (l.kind === "live") continue;
      const has = c.langs.filter((g) => (l.text[g] ?? "").trim());
      if (!has.length && !["quiz", "exam", "talk"].includes(l.kind)) out.push({ why: (AL.course.needs_words as readonly string[]).includes(l.kind) ? "words" : "empty", lesson: l.id });
      else if (has.length) for (const g of c.langs) if (!has.includes(g)) out.push({ why: "language", lesson: l.id, lang: g });
    }
    return out;
  }
  send(by: string, id: string, day: string): AcRes { const c = this.draft(by, id); if (typeof c === "string") return acNo(c); if (this.problems(id).length) return acNo("problems"); c.state = "review"; c.sent = by; this.wrote(day, by, "sent", id); return acYes(id); }
  /** Someone else publishes it or sends it back. retake: from this day, people who learned an earlier version must learn it again. */
  decide(by: string, id: string, publish: boolean, day: string, o: { note?: string; retake?: string | null } = {}): AcRes {
    const c = this.course(id); if (!c) return acNo("course"); if (!this.may(by, "approves")) return acNo("role"); if (c.state !== "review") return acNo("state");
    if (by === c.by || by === c.sent) return acNo("own");
    if (!publish) { if (!o.note?.trim()) return acNo("reason"); c.state = "draft"; c.note = o.note; this.wrote(day, by, "sent_back", id); return acYes(id); }
    const lessons = acClone(c.lessons); c.versions.push({ n: c.versions.length + 1, day, by, print: acPrint(c.title, lessons, c.bank), lessons, retake: o.retake ?? null });
    c.state = "published"; c.note = ""; this.wrote(day, by, "published", id); return acYes(id);
  }
  revise(by: string, id: string, day: string): AcRes { const c = this.course(id); if (!c) return acNo("course"); if (!this.may(by, "builds")) return acNo("role"); if (c.state !== "published") return acNo("state"); c.state = "draft"; c.by = by; this.wrote(day, by, "revised", id); return acYes(id); }
  archive(by: string, id: string, day: string): AcRes { const c = this.course(id); if (!c) return acNo("course"); if (!this.may(by, "approves")) return acNo("role"); c.state = "archived"; this.wrote(day, by, "archived", id); return acYes(id); }

  // ---- who may learn, and the plan ------------------------------------------------------------------------------------------------
  /** Whether a person may open a course: their own group's courses only, for somebody outside; an open course, or one given to them. */
  mayLearn(person: string, id: string, day: string): boolean {
    const p = this.people.get(person), c = this.course(id); if (!p || p.left || !c?.versions.length) return false;
    if ((this.enrols.get(person) ?? []).some((e) => e.course === id)) return true;
    if (c.state === "archived" || (!p.adult && !c.children)) return false;
    if (p.group !== null) return this.groups.get(p.group)!.courses.includes(id);
    return c.open || this.assigns.some((a) => a.courses.includes(id) && this.reaches(a, p, day));
  }
  learnersIn(month: string): number { return this.active.get(month)?.size ?? 0; }
  /** What the plan includes this month, what is over it in hundreds, and what that costs, in cents. */
  bill(month: string): { learners: number; included: number; hundreds: number; cents: number } {
    const n = this.learnersIn(month), inc = this.limits.learners_included, each = this.limits.extra_100_learners_cents, h = each === null ? 0 : Math.ceil(Math.max(0, n - inc) / 100);
    return { learners: n, included: inc, hundreds: h, cents: h * (each ?? 0) };
  }
  /** Starts a course on its newest version. On a plan with no extra learners a new learner waits for the next month; nobody already learning ever waits. */
  start(person: string, id: string, day: string): AcRes {
    if (!this.mayLearn(person, id, day)) return acNo("not_yours");
    const c = this.course(id)!, mine = this.enrols.get(person) ?? [], now = mine.find((e) => e.course === id && !e.done); if (now) { this.touch(person, day); return acYes(now.id); }
    if (!mine.some((e) => !e.done) && this.limits.extra_100_learners_cents === null && !this.active.get(day.slice(0, 7))?.has(person) && this.learnersIn(day.slice(0, 7)) >= this.limits.learners_included) return acNo("plan");
    const e: AcEnrol = { id: this.id("learn"), person, course: id, version: c.versions.length, started: day, lessons: {}, tries: [], work: {}, done: null, seen: day };
    this.enrols.set(person, [...mine, e]); this.touch(person, day); return acYes(e.id);
  }
  private touch(person: string, day: string): void { const m = day.slice(0, 7), s = this.active.get(m) ?? new Set<string>(); s.add(person); this.active.set(m, s); }
  enrol(person: string, id: string): AcEnrol | undefined { const m = (this.enrols.get(person) ?? []).filter((e) => e.course === id); return m.find((e) => !e.done) ?? m[m.length - 1]; }
  lessonsOf(e: AcEnrol): readonly AcLesson[] { return this.version(this.course(e.course)!, e.version)!.lessons; }
  opens(e: AcEnrol, lesson: string, day: string): { open: boolean; day: string | null } { const ls = this.lessonsOf(e), i = ls.findIndex((l) => l.id === lesson); return i < 0 ? { open: false, day: null } : acOpens(ls[i]!.release, e.started, day, ls.slice(0, i).every((l) => e.lessons[l.id])); }
  /** What this person does next in a course: the first lesson not finished, and whether it is open. */
  next(e: AcEnrol, day: string): { lesson: string; open: boolean; day: string | null } | null { const l = this.lessonsOf(e).find((x) => !e.lessons[x.id]); return l ? { lesson: l.id, ...this.opens(e, l.id, day) } : null; }
  progress(e: AcEnrol): { done: number; all: number; minutes: number } { const ls = this.lessonsOf(e); return { done: ls.filter((l) => e.lessons[l.id]).length, all: ls.length, minutes: ls.filter((l) => !e.lessons[l.id]).reduce((n, l) => n + l.minutes, 0) }; }

  /** A lesson read, watched or tried to its end. Quizzes, exams, assignments and live classes finish only through their own steps. */
  finish(person: string, id: string, lesson: string, day: string): AcRes {
    const e = this.enrol(person, id); if (!e) return acNo("not_yours"); if (e.lessons[lesson]) return acYes(e.id);
    const l = this.lessonsOf(e).find((x) => x.id === lesson); if (!l) return acNo("lesson"); if (["quiz", "exam", "assignment", "live"].includes(l.kind)) return acNo("own_step");
    if (!this.opens(e, lesson, day).open) return acNo("not_open");
    this.reached(e, lesson, day); return acYes(e.id);
  }
  private reached(e: AcEnrol, lesson: string, day: string): void {
    if (!e.lessons[lesson]) e.lessons[lesson] = day; e.seen = day > e.seen ? day : e.seen; this.touch(e.person, day);
    if (e.done || !this.lessonsOf(e).every((l) => e.lessons[l.id])) return;
    e.done = Object.values(e.lessons).reduce((a, b) => (a > b ? a : b));
    const c = this.course(e.course)!, was = this.certsOf(e.person).filter((x) => x.course === e.course && !x.withdrawn).map((x) => x.until).filter((u): u is string => u !== null).sort().pop() ?? null;
    const cert: AcCert = { id: this.id("cert"), person: e.person, course: e.course, version: e.version, day: e.done, until: acUntil(e.done, c.months, was), code: acPrint(this.org, e.id, e.done, e.version).slice(0, 16), withdrawn: null, asked: null };
    this.certs.push(cert); this.byPerson.set(e.person, [...this.certsOf(e.person), cert]);
  }
  certsOf(person: string): readonly AcCert[] { return this.byPerson.get(person) ?? []; }

  // ---- quizzes, exams and marking -------------------------------------------------------------------------------------------------
  /** Starts a quiz or an exam. An exam needs the cloud for its paper; a supervised one also needs its place and somebody who neither teaches nor wrote the course. */
  sit(person: string, id: string, lesson: string, at: number, day: string, o: { online?: boolean; place?: string; watcher?: string } = {}): AcRes {
    const e = this.enrol(person, id), c = this.course(id); if (!e || !c) return acNo("not_yours"); const l = this.lessonsOf(e).find((x) => x.id === lesson); if (!l || (l.kind !== "quiz" && l.kind !== "exam")) return acNo("lesson");
    if (e.lessons[lesson]) return acNo("passed"); if (!this.opens(e, lesson, day).open) return acNo("not_open");
    const was = e.tries.filter((t) => t.lesson === lesson), open = was.find((t) => !t.sent); if (open) return acYes(open.id);
    if (was.some((t) => t.mark?.open.length && !t.void)) return acNo("waits_mark");
    const counted = was.filter((t) => !t.void); if (counted.length >= (l.attempts ?? AL.marks.attempts_default)) return acNo("tries");
    if (l.kind === "exam") {
      if (o.online === false) return acNo("online");
      const last = counted[counted.length - 1]; if (last?.sent && at - last.sent < AL.marks.wait_hours * 3600000) return acNo("wait");
      if (l.supervised) { if (!this.limits.supervised_exams) return acNo("plan"); if (!this.places.some((p) => p.id === o.place)) return acNo("place"); const w = this.people.get(o.watcher ?? ""); if (!w || w.left || w.role === "learner" || w.id === person) return acNo("watcher"); if (c.teachers.includes(w.id) || c.by === w.id) return acNo("watcher_teaches"); }
    }
    const t: AcTry = { id: this.id("try"), lesson, paper: acPaper(c.bank, l.picks ?? [], `${e.id}|${lesson}|${was.length + 1}`, was.flatMap((x) => x.paper.ids)), bank: [], answers: {}, by: {}, start: at, ends: l.limit ? at + acSitMinutes(l.limit, this.people.get(person)!.extra) * 60000 : null, sent: null, mark: null, day, flags: [], place: o.place ?? null, watcher: o.watcher ?? null, late: [], void: false, marker: null, second: null };
    t.bank = t.paper.ids.map((q) => acClone(c.bank.find((b) => b.id === q)!)); e.tries.push(t); this.tries.set(t.id, { e, t }); this.touch(person, day); return acYes(t.id);
  }
  private tryOf(id: string): { e: AcEnrol; t: AcTry } | null { return this.tries.get(id) ?? null; }
  /** Hands a paper in. Each answer carries the moment the device says it was written; one written after the end is kept and not counted.
   *  When the device's own clock and the cloud disagree by more than the allowed gap, a person looks; nothing fails by itself. */
  handIn(id: string, answers: Readonly<Record<string, { a: AcAnswer; at: number }>>, at: number, day: string, deviceNow = at, decimal: "." | "," = "."): AcRes {
    const f = this.tryOf(id); if (!f) return acNo("try"); const { e, t } = f; if (t.sent) return acYes(id);
    const off = deviceNow - at, gap = Math.abs(off) > AL.exam.clock_gap_minutes * 60000;
    for (const [q, x] of Object.entries(answers)) { if (!t.paper.ids.includes(q)) continue; if (t.ends !== null && x.at - off > t.ends) t.late.push(q); else t.answers[q] = x.a; }
    if (gap) t.flags.push({ why: "clock", note: "", settled: null, by: null }); if (t.late.length) t.flags.push({ why: "late_answers", note: "", settled: null, by: null });
    t.sent = at; t.day = day; this.work(e, t, decimal); return acYes(id);
  }
  private work(e: AcEnrol, t: AcTry, decimal: "." | "," = "."): void {
    const l = this.lessonsOf(e).find((x) => x.id === t.lesson)!; t.mark = acMark(t.bank, t.answers, l.pass ?? AL.marks.pass_default, t.by, decimal);
    if (t.mark.passed && !t.void && !t.flags.some((x) => l.kind === "exam" && x.settled === null)) this.reached(e, t.lesson, t.day);
  }
  /** What the learner may see of the right answers: at once in a quiz they finished, and in an exam only when nobody else can still sit it. */
  explained(id: string, closed: boolean): readonly AcQuestion[] | null { const f = this.tryOf(id); if (!f?.t.sent) return null; const l = this.lessonsOf(f.e).find((x) => x.id === f.t.lesson)!; const more = !f.t.mark?.passed && f.e.tries.filter((t) => t.lesson === l.id && !t.void).length < (l.attempts ?? AL.marks.attempts_default); return l.kind === "exam" ? (closed ? f.t.bank : null) : more ? null : f.t.bank; }
  /** A teacher's points for one open question. */
  markOpen(by: string, id: string, question: string, points: number): AcRes {
    const f = this.tryOf(id); if (!f) return acNo("try"); const c = this.course(f.e.course)!; if (!this.may(by, "marks") || (c.teachers.length && !c.teachers.includes(by))) return acNo("role"); if (by === f.e.person) return acNo("own");
    const q = f.t.bank.find((x) => x.id === question); if (!q || q.kind !== "open" || !f.t.mark) return acNo("question"); if (!Number.isInteger(points) || points < 0 || points > q.points) return acNo("points"); if (f.t.by[question] !== undefined) return acNo("marked");
    f.t.by[question] = points; f.t.marker = by; this.work(f.e, f.t); return acYes(id);
  }
  flag(by: string, id: string, why: (typeof AL.exam.flags)[number], note: string): AcRes { const f = this.tryOf(id); if (!f) return acNo("try"); if (f.t.watcher !== by && !this.may(by, "marks")) return acNo("role"); f.t.flags.push({ why, note, settled: null, by }); return acYes(id); }
  /** A person settles the flags on a sitting: it stands, or the learner sits again without losing a try. Never the one who raised them. */
  settle(by: string, id: string, outcome: (typeof AL.exam.outcomes)[number], reason: string, day: string): AcRes {
    const f = this.tryOf(id); if (!f) return acNo("try"); if (!this.may(by, "approves")) return acNo("role"); if (f.t.flags.some((x) => x.by === by && x.settled === null)) return acNo("own"); if (!reason.trim()) return acNo("reason"); if (!f.t.flags.some((x) => x.settled === null)) return acNo("state");
    for (const x of f.t.flags) if (x.settled === null) x.settled = outcome; if (outcome === "sit_again") f.t.void = true; else this.work(f.e, f.t); this.wrote(day, by, outcome, id); return acYes(id);
  }
  /** A wrong key found later: every paper that had the question is marked again. Nobody loses a pass or a mark they already had. */
  fixKey(by: string, id: string, question: string, x: Partial<Pick<AcQuestion, "right" | "words" | "number" | "retired">>, day: string): { ok: boolean; why?: string; again: number; passed: string[] } {
    const c = this.course(id), bad = (why: string) => ({ ok: false, why, again: 0, passed: [] as string[] }); if (!c) return bad("course"); if (!this.may(by, "approves")) return bad("role"); const q = c.bank.find((b) => b.id === question); if (!q) return bad("question");
    const fixed = { ...q, ...acClone(x) }; if (!acQuestionOk(fixed)) return bad("question"); Object.assign(q, fixed);
    let again = 0; const passed: string[] = [];
    for (const es of this.enrols.values()) for (const e of es) if (e.course === id) for (const t of e.tries) {
      const i = t.bank.findIndex((b) => b.id === question); if (i < 0 || !t.mark) continue;
      const was = t.mark, l = this.lessonsOf(e).find((y) => y.id === t.lesson)!, bank = t.bank.map((b, k) => (k === i ? { ...b, ...acClone(x) } : b)); again += 1;
      const now = x.retired ? acMark(bank.filter((b) => b.id !== question), t.answers, l.pass ?? AL.marks.pass_default, t.by) : acMark(bank, t.answers, l.pass ?? AL.marks.pass_default, t.by);
      if (now.bp <= was.bp) continue;
      t.bank = x.retired ? bank.filter((b) => b.id !== question) : bank; const had = !!e.lessons[t.lesson]; this.work(e, t); if (!had && e.lessons[t.lesson]) passed.push(e.person);
    }
    this.wrote(day, by, "key_fixed", question); return { ok: true, again, passed };
  }

  // ---- assignments ----------------------------------------------------------------------------------------------------------------
  giveWork(person: string, id: string, lesson: string, text: string, day: string, file: AcWorkFile | null = null): AcRes { const e = this.enrol(person, id); if (!e) return acNo("not_yours"); const l = this.lessonsOf(e).find((x) => x.id === lesson); if (l?.kind !== "assignment") return acNo("lesson"); if (!text.trim() && !file) return acNo("empty"); if (file && acFileProblem(file)) return acNo(acFileProblem(file)!); if (e.lessons[lesson]) return acNo("passed"); if (e.work[lesson] && e.work[lesson]!.points === null && e.work[lesson]!.suggested === null && e.work[lesson]!.text === text && e.work[lesson]!.file?.name === file?.name) return acYes(e.id); e.work[lesson] = { lesson, text, day, ...(file ? { file: { ...file } } : {}), points: null, note: "", by: null, suggested: null, second: null }; this.touch(person, day); return acYes(e.id); }
  /** LynkAssist's idea of a mark: shown to the teacher only, labelled a suggestion, and it moves nothing. */
  suggest(person: string, id: string, lesson: string, points: number, note: string): AcRes { const w = this.enrol(person, id)?.work[lesson]; if (!w || w.points !== null) return acNo("state"); w.suggested = { points, note }; return acYes(); }
  markWork(by: string, person: string, id: string, lesson: string, points: number, note: string, day: string): AcRes {
    const e = this.enrol(person, id), c = this.course(id), w = e?.work[lesson]; if (!e || !c || !w) return acNo("lesson"); if (!this.may(by, "marks") || (c.teachers.length && !c.teachers.includes(by))) return acNo("role"); if (by === person) return acNo("own");
    const l = this.lessonsOf(e).find((x) => x.id === lesson)!, all = l.points ?? AL.questions.max_points; if (!Number.isInteger(points) || points < 0 || points > all) return acNo("points"); if (w.points !== null) return acNo("marked");
    const pass = BigInt(points) * BigInt(AL.marks.full) >= BigInt(l.pass ?? AL.marks.pass_default) * BigInt(all); if (!pass && !note.trim()) return acNo("reason");   // a mark that does not pass always says why
    w.points = points; w.note = note; w.by = by; if (pass) this.reached(e, lesson, day); return acYes(e.id);
  }
  /** The learner asks for a second look; another teacher gives it, and the better mark stays. */
  askSecond(person: string, id: string, lesson: string, day: string): AcRes { const w = this.enrol(person, id)?.work[lesson]; if (!w || w.points === null) return acNo("state"); if (w.second) return acNo("same"); w.second = { asked: day, by: null, was: w.points }; return acYes(); }
  second(by: string, person: string, id: string, lesson: string, points: number, note: string, day: string): AcRes {
    const w = this.enrol(person, id)?.work[lesson]; if (!w?.second || w.second.by) return acNo("state"); if (by === w.by) return acNo("own"); if (!this.may(by, "marks")) return acNo("role");
    const first = w.by, was = w.second.was, asked = w.second.asked; w.points = null; const teachers = this.course(id)!.teachers, r = ((): AcRes => { this.course(id)!.teachers = []; const x = this.markWork(by, person, id, lesson, Math.max(points, was), note || "-", day); this.course(id)!.teachers = teachers; return x; })();
    if (!r.ok) { w.points = was; w.by = first; return r; } w.second = { asked, by, was }; w.by = first; return r;
  }

  // ---- training that is given, renewals and proof ---------------------------------------------------------------------------------
  assign(by: string, o: { courses: readonly string[]; to: AcAssign["to"]; days: number; day: string; renew?: boolean }): AcRes {
    if (!this.may(by, "assigns")) return acNo("role"); if (!this.limits.assigned_training) return acNo("plan"); if (!o.courses.length || o.courses.some((c) => !this.course(c)?.versions.length)) return acNo("course"); if (!Number.isInteger(o.days) || o.days < 1) return acNo("due");
    const b = this.people.get(by)!; if (AL.roles[b.role].sees !== "all" && !(o.to.kind === "person" && o.to.id !== by && this.sees(by, o.to.id))) return acNo("team");
    if (o.to.kind === "person" ? !this.people.has(o.to.id) : o.to.kind === "unit" ? !this.units.has(o.to.id) : o.to.kind === "group" ? !this.groups.has(o.to.id) : !o.to.id) return acNo("to");
    if (o.to.kind === "group") { const g = this.groups.get(o.to.id)!; for (const c of o.courses) if (!g.courses.includes(c)) g.courses.push(c); }
    const id = this.id("give"); this.assigns.push({ id, by, courses: [...o.courses], to: { ...o.to }, days: o.days, from: o.day, renew: o.renew ?? true, told: {}, stopped: null }); this.wrote(o.day, by, "assigned", id); return acYes(id);
  }
  private reaches(a: AcAssign, p: AcPerson, day: string): boolean {
    if ((a.stopped && a.stopped <= day) || (p.left && p.left <= day) || p.from > day) return false; const t = a.to;
    return t.kind === "person" ? t.id === p.id : t.kind === "group" ? t.id === p.group : p.group === null && (t.kind === "role" ? t.id === p.job : this.inUnit(p.unit, t.id));
  }
  /** Until when a person's training in a course counts, as it was known to stand on a day. "ever" when it never ends; null when it did not count. */
  valid(person: string, id: string, day: string): string | null {
    const c = this.course(id); if (!c) return null; const again = c.versions.filter((v) => v.retake !== null && v.retake <= day).map((v) => v.n).pop() ?? 0; let best: string | null = null;
    for (const x of this.certsOf(person)) { if (x.course !== id || x.day > day || (x.withdrawn && x.withdrawn.day <= day) || x.version < again) continue; if (x.until === null) return "ever"; if (x.until >= day && (best === null || x.until > best)) best = x.until; }
    const since = c.versions.filter((v) => v.retake !== null && v.retake <= day).map((v) => v.retake!).pop() ?? "";
    for (const x of this.elsewhere) { if (x.person !== person || x.course !== id || !x.agreed || x.agreed > day || x.day < since) continue; if (c.months === null) return "ever"; const until = addMonths(x.day, c.months); if (until >= day && (best === null || until > best)) best = until; }
    return best;
  }
  exempted(person: string, id: string, day: string): boolean { return this.exempts.some((x) => x.person === person && x.course === id && x.by !== null && x.day! <= day && day <= x.until); }
  /** Everything a person must learn, as it stood on a day: the earliest date when it is given more than once. */
  duties(person: string, day: string): AcDuty[] {
    const p = this.people.get(person); if (!p) return []; const out = new Map<string, AcDuty>();
    for (const a of this.assigns) {
      if (a.from > day || !this.reaches(a, p, day)) continue;
      for (const course of a.courses) {
        const v = this.valid(person, course, day), first = acPlus(p.from > a.from ? p.from : a.from, a.days), again = this.course(course)!.versions.filter((x) => x.retake !== null).pop()?.retake ?? null;
        const ran = this.certsOf(person).filter((x) => x.course === course && x.day <= day && x.until !== null && !x.withdrawn).map((x) => x.until!).sort().pop() ?? null;
        let due = first; if (v !== null && v !== "ever") due = v; else if (v === null && ran && ran < day) due = ran; if (v === null && again && again <= day && this.certsOf(person).some((x) => x.course === course && x.day <= day)) due = acPlus(again, a.days) > due ? acPlus(again, a.days) : due;
        const state: AcDuty["state"] = this.exempted(person, course, day) ? "exempt" : v === "ever" ? "done" : v !== null ? (a.renew && dayNumber(v) - dayNumber(day) <= AL.compliance.renew_open_days ? "renew" : "done") : due < day ? "late" : "to_do";
        const d: AcDuty = { person, course, assign: a.id, due, state, until: v === "ever" ? null : v }, had = out.get(course); if (!had || d.due < had.due) out.set(course, d);
      }
    }
    return [...out.values()].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.course < b.course ? -1 : 1));
  }
  askExempt(by: string, person: string, id: string, reason: (typeof AL.compliance.exempt_reasons)[number], until: string, day: string): AcRes { if (by !== person && !this.sees(by, person)) return acNo("team"); if (until <= day) return acNo("due"); if (!(AL.compliance.exempt_reasons as readonly string[]).includes(reason)) return acNo("reason"); const x = this.id("free"); this.exempts.push({ id: x, person, course: id, reason, asked: by, until, by: null, day: null }); return acYes(x); }
  exempt(by: string, id: string, ok: boolean, day: string): AcRes { const x = this.exempts.find((y) => y.id === id); if (!x || x.by) return acNo("state"); if (!this.may(by, "approves")) return acNo("role"); if (by === x.asked || by === x.person) return acNo("own"); if (ok) { x.by = by; x.day = day; } else this.exempts = this.exempts.filter((y) => y !== x); this.wrote(day, by, ok ? "exempted" : "not_exempted", id); return acYes(id); }
  /** Once a day: who is reminded, who is late and whose manager is told. Running it twice, or after days without it, tells nobody twice and catches up with one message. */
  tick(day: string): AcTell[] {
    const out: AcTell[] = [];
    for (const p of this.people.values()) for (const d of this.duties(p.id, day)) {
      if (d.state === "done" || d.state === "exempt") continue; const a = this.assigns.find((x) => x.id === d.assign)!, left = dayNumber(d.due) - dayNumber(day), seen = (a.told[`${p.id}|${d.course}|${d.due}`] ??= []);
      const say = (key: string, kind: AcTell["kind"], to: string): void => { if (seen.includes(key)) return; seen.push(key); out.push({ kind, to, about: p.id, course: d.course, due: d.due, day }); };
      if (left >= 0) { const step = AL.compliance.remind_days.filter((n) => left <= n).pop(); if (step !== undefined) { const fresh = !seen.includes(`b${step}`); for (const n of AL.compliance.remind_days) if (n > step && !seen.includes(`b${n}`)) seen.push(`b${n}`); if (fresh) say(`b${step}`, d.state === "renew" ? "renew" : "remind", p.id); } }
      else { const step = AL.compliance.late_days.filter((n) => -left >= n).pop(); if (step !== undefined) { const fresh = !seen.includes(`l${step}`); for (const n of AL.compliance.late_days) if (n < step && !seen.includes(`l${n}`)) seen.push(`l${n}`); if (fresh) say(`l${step}`, "late", p.id); } if (-left >= AL.compliance.tell_manager_after && p.boss) say("m", "manager", p.boss); }
    }
    for (const [who, s] of this.study) {   // the days a person chose for themselves: never twice, never when they already learned that day
      const p = this.people.get(who), e = (this.enrols.get(who) ?? []).filter((x) => !x.done).sort((a, b) => (a.seen < b.seen ? 1 : -1))[0]; if (!p || p.left || !e || s.told === day || !this.studyDay(who, day)) continue;
      s.told = day; out.push({ kind: "own", to: who, about: who, course: e.course, due: day, day });
    }
    this.told.push(...out); return out;
  }
  /** The proof for an inspector: every person who had to be trained on that day, how it stood, and a fingerprint that changes with any row. */
  proof(by: string, id: string, day: string): { rows: { person: string; state: AcDuty["state"]; done: string | null; until: string | null; version: number | null; code: string | null }[]; print: string } | null {
    const all = [...this.people.values()].filter((p) => this.sees(by, p.id)); this.wrote(day, by, "proof", id, all.length > 0); if (!all.length || !this.may(by, "assigns")) return null;
    const rows = all.flatMap((p) => { const d = this.duties(p.id, day).find((x) => x.course === id); if (!d) return []; const x = this.certsOf(p.id).filter((c) => c.course === id && c.day <= day && !(c.withdrawn && c.withdrawn.day <= day)).pop(); return [{ person: p.id, state: d.state, done: x?.day ?? this.awayFor(p.id, id, day)?.day ?? null, until: x?.until ?? (d.state === "done" || d.state === "renew" ? d.until : null), version: x?.version ?? null, code: x?.code ?? null }]; });
    return { rows, print: acPrint(id, day, rows) };
  }

  // ---- news from the teacher, and the days a person chose ----------------------------------------------------------------------------
  /** News for everyone who learns a course, from somebody who teaches it: short, and at most a few in a week. */
  tell(by: string, id: string, text: string, day: string): AcRes {
    const c = this.course(id), x = text.trim(); if (!c?.versions.length) return acNo("course"); if (!this.may(by, "marks") || (c.teachers.length && !c.teachers.includes(by) && !this.may(by, "approves"))) return acNo("role"); if (!x) return acNo("empty"); if ([...x].length > AL.news.letters) return acNo("news_long");
    if (this.news.filter((n) => n.course === id && dayNumber(day) - dayNumber(n.day) < AL.news.most_days).length >= AL.news.most) return acNo("news_many"); const n = this.id("news"); this.news.push({ id: n, course: id, by, text: x, day }); return acYes(n);
  }
  /** What a learner reads: the news of a course since they started it, newest first. */
  newsFor(person: string, id: string): AcNews[] { const e = this.enrol(person, id); return e ? this.news.filter((n) => n.course === id && dayNumber(n.day) >= dayNumber(e.started) - AL.news.most_days).reverse() : []; }
  setStudy(person: string, days: readonly number[], at: string): AcRes { const d = [...new Set(days)].filter((x) => Number.isInteger(x) && x >= 1 && x <= 7).sort((a, b) => a - b); if (!this.people.has(person)) return acNo("not_yours"); if (!d.length) { this.study.delete(person); return acYes(); } if (!(AL.study.times as readonly string[]).includes(at)) return acNo("empty"); this.study.set(person, { days: d, at, told: this.study.get(person)?.told ?? "" }); return acYes(); }
  /** Whether today is a day the person chose and they have not learned anything on it yet. */
  studyDay(person: string, day: string): boolean { const s = this.study.get(person); return !!s && s.days.includes(((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7) + 1) && !(this.enrols.get(person) ?? []).some((e) => e.seen === day); }

  // ---- certificates and skills ----------------------------------------------------------------------------------------------------
  /** What anyone sees who checks a certificate: the course, who issued it, the days and whether it still counts. Never a mark or a contact. */
  check(code: string, day: string): { state: (typeof AL.certificate.states)[number]; course: string; organisation: string; day: string; until: string | null } | null {
    const x = this.certs.find((c) => c.code === code); if (!x) return null; const c = this.course(x.course)!;
    const state = x.withdrawn && x.withdrawn.day <= day ? "withdrawn" : x.until && x.until < day ? "expired" : x.until && dayNumber(x.until) - dayNumber(day) <= AL.compliance.renew_open_days ? "expiring" : "valid";
    return { state, course: c.title, organisation: this.org, day: x.day, until: x.until };
  }
  askWithdraw(by: string, id: string, reason: string): AcRes { const x = this.certs.find((c) => c.id === id); if (!x || x.withdrawn || x.asked) return acNo("state"); if (!this.may(by, "approves")) return acNo("role"); if (!reason.trim()) return acNo("reason"); x.asked = { by, reason }; return acYes(id); }
  withdraw(by: string, id: string, ok: boolean, day: string): AcRes { const x = this.certs.find((c) => c.id === id); if (!x?.asked) return acNo("state"); if (!this.may(by, "approves")) return acNo("role"); if (by === x.asked.by || by === x.person) return acNo("own"); if (ok) x.withdrawn = { day, reason: x.asked.reason, by: x.asked.by, second: by }; x.asked = null; this.wrote(day, by, ok ? "withdrawn" : "kept", id); return acYes(id); }
  /** A finished course becomes a skill, and joins LynkHR's record, only with the person's own yes. */
  shareSkill(person: string, id: string, agreed: boolean, day: string): AcRes {
    const c = this.course(id), v = this.valid(person, id, day); if (!c?.skill) return acNo("skill"); if (!this.limits.skills_records) return acNo("plan"); if (!agreed) return acNo("consent"); if (v === null) return acNo("not_done"); const until = v === "ever" ? null : v;
    const had = this.skills.find((s) => s.person === person && s.skill === c.skill); if (had && had.until === until) return acYes(); if (had) Object.assign(had, { day, until, course: id }); else this.skills.push({ person, skill: c.skill, course: id, day, until });
    return this.hr ? this.hr.join(person, c.skill, id, day, until) : acYes();
  }
  /** Skills a job needs that will be missing in the next days unless something is done: counts only. */
  ahead(by: string, days: number = AL.figures.ahead_days, day = ""): { course: string; runs_out: number; missing: number }[] {
    if (!this.may(by, "assigns")) return []; const out = new Map<string, { course: string; runs_out: number; missing: number }>();
    for (const p of this.people.values()) if (this.sees(by, p.id)) for (const d of this.duties(p.id, day)) { const r = out.get(d.course) ?? { course: d.course, runs_out: 0, missing: 0 }; if (d.state === "to_do" || d.state === "late") r.missing += 1; else if (d.until && dayNumber(d.until) - dayNumber(day) <= days) r.runs_out += 1; out.set(d.course, r); }
    return [...out.values()].filter((r) => r.runs_out || r.missing);
  }

  // ---- learning paths -------------------------------------------------------------------------------------------------------------
  /** A path: steps in order, and in each step one course or a choice of courses. */
  addPath(by: string, title: string, steps: readonly (readonly string[])[]): AcRes { if (!this.may(by, "builds")) return acNo("role"); if (!this.limits.learning_paths) return acNo("plan"); if (!steps.length || steps.some((s) => !s.length || s.some((c) => !this.course(c)?.versions.length))) return acNo("course"); const flat = steps.flat(); if (new Set(flat).size < flat.length) return acNo("path_circle"); const id = this.id("path"); this.paths.push({ id, title, steps: steps.map((s) => [...s]) }); return acYes(id); }
  /** The person, or who runs their training, says a course was learned somewhere else. A day that has not come yet is refused. */
  addElsewhere(by: string, x: { person: string; course: string; day: string; where: string; file?: AcWorkFile | null }, today: string): AcRes {
    if (by !== x.person && !this.sees(by, x.person)) return acNo("team"); if (!this.course(x.course)?.versions.length) return acNo("course"); if (!/^\d{4}-\d{2}-\d{2}$/.test(x.day) || Number.isNaN(Date.parse(x.day)) || new Date(x.day).toISOString().slice(0, 10) !== x.day || x.day > today) return acNo("due"); if (!x.where.trim()) return acNo("empty"); if ([...x.where].length > AL.elsewhere.where) return acNo("long");
    if (x.file && acFileProblem(x.file)) return acNo(acFileProblem(x.file)!); if (this.elsewhere.some((y) => y.person === x.person && y.course === x.course && y.day === x.day)) return acNo("state"); const id = this.id("else"); this.elsewhere.push({ id, person: x.person, course: x.course, day: x.day, where: x.where.trim(), file: x.file ?? null, asked: by, by: null, agreed: null }); this.wrote(today, by, "elsewhere", id); return acYes(id);
  }
  agreeElsewhere(by: string, id: string, ok: boolean, today: string): AcRes { const x = this.elsewhere.find((y) => y.id === id); if (!x || x.by) return acNo("state"); if (!this.may(by, "approves")) return acNo("role"); if (by === x.asked || by === x.person) return acNo("own"); if (ok) { x.by = by; x.agreed = today; } else this.elsewhere = this.elsewhere.filter((y) => y !== x); this.wrote(today, by, ok ? "elsewhere_yes" : "elsewhere_no", id); return acYes(id); }
  /** Something of its own the organisation wants to know of each learner, and why. */
  addField(by: string, name: string, why: string): AcRes { const L = AL.own_fields; if (!this.may(by, "approves")) return acNo("role"); if (!name.trim() || !why.trim()) return acNo("empty"); if (this.fields.length >= L.most) return acNo("fields"); if ([...name].length > L.name || [...why].length > L.why) return acNo("long"); if (this.fields.some((f) => f.name.toLowerCase() === name.trim().toLowerCase())) return acNo("state"); const id = this.id("own"); this.fields.push({ id, name: name.trim(), why: why.trim() }); return acYes(id); }
  /** The newest agreed training of a person in a course somewhere else, as it was known on a day. */
  awayFor(person: string, id: string, day: string): AcElsewhere | undefined { return this.elsewhere.filter((x) => x.person === person && x.course === id && x.agreed && x.agreed <= day).sort((a, b) => (a.day < b.day ? -1 : 1)).pop(); }
  dropField(by: string, id: string): AcRes { if (!this.may(by, "approves")) return acNo("role"); if (!this.fields.some((f) => f.id === id)) return acNo("state"); this.fields = this.fields.filter((f) => f.id !== id); for (const r of this.own.values()) delete r[id]; return acYes(id); }
  setOwn(by: string, person: string, id: string, value: string): AcRes { if (by !== person && !this.sees(by, person)) return acNo("team"); if (!this.fields.some((f) => f.id === id)) return acNo("state"); if ([...value].length > AL.own_fields.value) return acNo("long"); const r = this.own.get(person) ?? {}; if (value.trim()) r[id] = value.trim(); else delete r[id]; this.own.set(person, r); return acYes(id); }
  dropPath(by: string, id: string): AcRes { if (!this.may(by, "builds")) return acNo("role"); const n = this.paths.length; this.paths = this.paths.filter((p) => p.id !== id); return this.paths.length < n ? acYes() : acNo("state"); }
  /** Everything one person learned here: each course they began or had to do, how it stands and until when it counts. The person sees their own
   *  results too; those who run the training never see a mark here. */
  record(by: string, person: string, day: string): { course: string; started: string | null; done: string | null; until: string | null; state: AcDuty["state"]; bp: number | null; code: string | null; elsewhere: boolean }[] | null {
    if (by !== person && !this.sees(by, person)) { this.wrote(day, by, "record", person, false); return null; } if (by !== person) this.wrote(day, by, "record", person);
    const duty = new Map(this.duties(person, day).map((d) => [d.course, d])), ids = [...new Set([...duty.keys(), ...(this.enrols.get(person) ?? []).map((e) => e.course), ...this.elsewhere.filter((x) => x.person === person && x.agreed && x.agreed <= day).map((x) => x.course)])];
    return ids.map((id) => { const e = this.enrol(person, id), x = this.certsOf(person).filter((c) => c.course === id && !c.withdrawn).pop(), best = (e?.tries ?? []).filter((t) => !t.void && t.mark).map((t) => t.mark!.bp); const o = this.awayFor(person, id, day), here = x?.day ?? e?.done ?? null, far = !!o && (!here || o.day > here), v = this.valid(person, id, day); return { course: id, elsewhere: far, started: e?.started ?? null, done: far ? o!.day : here, until: v && v !== "ever" ? v : far && this.course(id)!.months !== null ? addMonths(o!.day, this.course(id)!.months!) : x?.until ?? null, state: duty.get(id)?.state ?? (e?.done || v ? "done" : "to_do"), bp: by === person && best.length ? Math.max(...best) : null, code: x?.code ?? null }; });
  }
  /** Where a person is on a path: a step counts when any of its courses counts today. */
  onPath(person: string, id: string, day: string): { step: number; of: number; next: string[] } | null { const p = this.paths.find((x) => x.id === id); if (!p) return null; const i = p.steps.findIndex((s) => !s.some((c) => this.valid(person, c, day) !== null)); return { step: i < 0 ? p.steps.length : i, of: p.steps.length, next: i < 0 ? [] : [...p.steps[i]!] }; }

  // ---- without internet -----------------------------------------------------------------------------------------------------------
  /** What a device takes with it: the lessons a person may open while away, never an exam, for so many days. */
  pack(person: string, id: string, day: string): { course: string; version: number; until: string; lessons: AcLesson[] } | null { const e = this.enrol(person, id); if (!e || !this.mayLearn(person, id, day)) return null; const until = acPlus(day, AL.offline.pack_days); return { course: id, version: e.version, until, lessons: acClone(this.lessonsOf(e).filter((l) => l.kind !== "exam" && l.kind !== "live" && (l.release.kind === "in_order" || acOpens(l.release, e.started, until, true).open))) }; }
  /** Joins what a device kept, once each and in the order it happened there. What cannot join is given back with its reason, never lost. */
  join(person: string, records: readonly AcRecord[], today: string): { joined: number; again: number; back: { n: number; why: string }[] } {
    let joined = 0, again = 0; const back: { n: number; why: string }[] = [];
    for (const r of [...records].sort((a, b) => (a.device < b.device ? -1 : a.device > b.device ? 1 : a.n - b.n))) {
      const key = `${person}|${r.device}|${r.n}`; if (this.joined.has(key)) { again += 1; continue; }
      if (r.day > today) { back.push({ n: r.n, why: "day" }); continue; }
      const e = this.enrol(person, r.course), l = e && this.lessonsOf(e).find((x) => x.id === r.lesson); let why = !e ? "not_yours" : !l ? "lesson" : "";
      if (!why) switch (r.kind) {
        case "opened": this.touch(person, r.day); break;
        case "finished": { const x = this.finish(person, r.course, r.lesson, r.day); if (!x.ok) why = x.why!; break; }
        case "note": { const mine = this.notes.get(person) ?? [], same = mine.find((x) => x.lesson === r.lesson && x.device === r.device && x.at === r.at); if (mine.some((x) => x.lesson === r.lesson && x.text === r.text && x.at === r.at)) break; if (same) { same.text = r.text ?? ""; same.n = r.n; } else mine.push({ lesson: r.lesson, text: r.text ?? "", device: r.device, n: r.n, ...(r.at === undefined ? {} : { at: r.at }) }); this.notes.set(person, mine); break; }
        case "bookmark": { const m = this.marks.get(person) ?? []; this.marks.set(person, r.text === "off" ? m.filter((x) => x !== r.lesson) : m.includes(r.lesson) ? m : [...m, r.lesson]); break; }
        case "spot": { const m = this.spots.get(person) ?? {}; m[r.lesson] = Math.max(0, Math.floor(r.at ?? 0)); this.spots.set(person, m); break; }
        case "card": { const m = this.cards.get(person) ?? {}, k = `${r.lesson}|${r.text}`; if (r.card && (!m[k] || m[k]!.due < r.card.due)) m[k] = { ...r.card }; this.cards.set(person, m); break; }
        case "quiz": { if (l!.kind !== "quiz") { why = "online"; break; } if (e!.lessons[r.lesson]) break; const s = this.sit(person, r.course, r.lesson, 0, r.day); if (!s.ok) { why = s.why!; break; } const t = this.tryOf(s.id!)!.t; if (r.paper !== undefined && r.paper !== acPrint(t.paper.ids)) { e!.tries = e!.tries.filter((x) => x !== t); why = "paper"; break; } this.handIn(s.id!, Object.fromEntries(Object.entries(r.answers ?? {}).map(([q, a]) => [q, { a, at: 0 }])), 1, r.day, 1); break; }
      }
      if (why) back.push({ n: r.n, why }); else { this.joined.add(key); joined += 1; }
    }
    return { joined, again, back };
  }

  // ---- questions to the teacher, and live classes ---------------------------------------------------------------------------------
  ask(person: string, id: string, lesson: string, text: string, day: string): AcRes { if (!this.enrol(person, id)) return acNo("not_yours"); if (!text.trim()) return acNo("empty"); const x = this.id("ask"); this.asks.push({ id: x, person, course: id, lesson, text, answer: null, day }); return acYes(x); }
  answerAsk(by: string, id: string, text: string): AcRes { const q = this.asks.find((x) => x.id === id), c = q && this.course(q.course); if (!q || !c) return acNo("state"); if (!this.may(by, "marks") || (c.teachers.length && !c.teachers.includes(by))) return acNo("role"); if (!text.trim()) return acNo("empty"); q.answer = text; return acYes(id); }
  /** Answered questions everyone in the course may read: never who asked. */
  answered(id: string): { lesson: string; text: string; answer: string }[] { return this.asks.filter((x) => x.course === id && x.answer).map(({ lesson, text, answer }) => ({ lesson, text, answer: answer! })); }
  planLive(by: string, o: { course: string; lesson: string; teacher: string; start: number; minutes: number; seats: number; children?: boolean; place?: string }): AcRes { const c = this.course(o.course); if (!c?.versions.length) return acNo("course"); if (!this.may(by, "assigns") && !c.teachers.includes(by)) return acNo("role"); if (!this.may(o.teacher, "marks")) return acNo("teacher"); if (o.seats < 1 || o.seats > AL.live.most_seats || o.minutes < 1) return acNo("seats"); if (o.children && !c.children) return acNo("children"); if (this.lives.some((l) => !l.over && l.teacher === o.teacher && l.start < o.start + o.minutes * 60000 && o.start < l.start + l.minutes * 60000)) return acNo("clash"); const id = this.id("live"); this.lives.push({ id, course: o.course, lesson: o.lesson, teacher: o.teacher, start: o.start, minutes: o.minutes, seats: o.seats, children: o.children ?? false, going: [], waiting: [], there: {}, room: null, over: false, approved: !o.children, place: o.place ?? null }); return acYes(id); }
  /** Someone other than the teacher approves a class for children. */
  approveLive(by: string, id: string): AcRes { const l = this.lives.find((x) => x.id === id); if (!l) return acNo("state"); if (!this.may(by, "approves")) return acNo("role"); if (by === l.teacher) return acNo("own"); l.approved = true; return acYes(id); }
  book(person: string, id: string): AcRes { const l = this.lives.find((x) => x.id === id), p = this.people.get(person); if (!l || l.over || !p) return acNo("state"); if (!this.enrol(person, l.course)) return acNo("not_yours"); if (!p.adult && (!l.children || !l.approved)) return acNo("children"); if (l.going.includes(person) || l.waiting.includes(person)) return acYes(id); if (l.going.length < l.seats) { l.going.push(person); return acYes(id); } l.waiting.push(person); return { ok: true, id, why: "waiting" }; }
  unbook(person: string, id: string): string | null { const l = this.lives.find((x) => x.id === id); if (!l || l.over) return null; l.waiting = l.waiting.filter((x) => x !== person); if (!l.going.includes(person)) return null; l.going = l.going.filter((x) => x !== person); const n = l.waiting.shift() ?? null; if (n) l.going.push(n); return n; }
  /** Somebody comes into the class or leaves it. A child is let in only when another learner is there too, so nobody under age is alone with one adult. */
  enter(person: string, id: string, at: number): AcRes { const l = this.lives.find((x) => x.id === id); if (!l || l.over) return acNo("state"); if (!l.going.includes(person)) return acNo("not_booked"); if (!l.room) { l.room = l.place ?? (this.video ? this.video.open(l.seats) : null); if (!l.room) return acNo("video"); } if (l.children) { const others = Object.entries(l.there).filter(([k, v]) => k !== person && v.some((x) => x[1] === 0)).length; if (others === 0 && l.going.length < 2) return acNo("alone"); } const t = (l.there[person] ??= []); if (!t.some((x) => x[1] === 0)) t.push([at, 0]); return acYes(l.room); }
  leave(person: string, id: string, at: number): void { const l = this.lives.find((x) => x.id === id); for (const x of l?.there[person] ?? []) if (x[1] === 0) x[1] = Math.max(at, x[0]); }
  /** The class ends: present are those who were there for most of it, coming back after a cut line included. */
  endLive(id: string, at: number, day: string): { present: string[]; absent: string[] } {
    const l = this.lives.find((x) => x.id === id)!; if (!l.over) { for (const p of Object.keys(l.there)) this.leave(p, id, at); l.over = true; }
    const end = l.start + l.minutes * 60000, there = (p: string): number => { let n = 0, upto = l.start; for (const [a, b] of [...(l.there[p] ?? [])].sort((x, y) => x[0] - y[0])) { const f = Math.max(a, upto), t = Math.min(b, end); if (t > f) { n += t - f; upto = t; } } return n; };
    const present = l.going.filter((p) => there(p) * AL.marks.full >= AL.live.attend_bp * l.minutes * 60000);
    for (const p of present) { const e = this.enrol(p, l.course); if (e && this.lessonsOf(e).some((x) => x.id === l.lesson && x.kind === "live")) this.reached(e, l.lesson, day); }
    return { present, absent: l.going.filter((p) => !present.includes(p)) };
  }

  // ---- figures --------------------------------------------------------------------------------------------------------------------
  /** How training stands by place, job or group, for the people this person may see. A small group is hidden, and one more when the total would give it away. */
  figures(by: string, id: string, split: "unit" | "job" | "group", day: string): { all: AcFigure; rows: AcFigure[] } | null {
    if (!this.may(by, "assigns") && !this.may(by, "marks")) return null; const m = new Map<string, { n: number; done: number; late: number }>(), all = { n: 0, done: 0, late: 0 };
    for (const p of this.people.values()) { if (!this.sees(by, p.id)) continue; const d = this.duties(p.id, day).find((x) => x.course === id); if (!d || d.state === "exempt") continue; const k = p[split] ?? "", r = m.get(k) ?? { n: 0, done: 0, late: 0 }; for (const x of [r, all]) { x.n += 1; if (d.state === "done" || d.state === "renew") x.done += 1; if (d.state === "late") x.late += 1; } m.set(k, r); }
    const keys = [...m.keys()].sort(), hide = acHide(keys.map((k) => m.get(k)!.n)), row = (name: string, r: typeof all, h: boolean): AcFigure => ({ name, n: h ? null : r.n, done: h ? null : r.done, late: h ? null : r.late, bp: h || !r.n ? null : Math.floor((r.done * AL.marks.full) / r.n), hidden: h });
    return { all: row("", all, all.n > 0 && all.n < AL.min_group), rows: keys.map((k, i) => row(k, m.get(k)!, hide[i]!)) };
  }
  /** Where learners stop: how many reached each lesson of the newest version. Nothing below the smallest group. */
  stops(id: string): { lesson: string; reached: number }[] | null { const c = this.course(id); if (!c?.versions.length) return null; const v = this.version(c)!, es = [...this.enrols.values()].flat().filter((e) => e.course === id && e.version === v.n); return es.length < AL.min_group ? null : v.lessons.map((l) => ({ lesson: l.id, reached: es.filter((e) => e.lessons[l.id]).length })); }
  /** Questions worth another look, from enough answers: almost nobody gets it right, or people who do well get it wrong more often than people who do not. Please check, nothing more. */
  oddQuestions(id: string): { question: string; n: number; right_bp: number; why: "too_hard" | "turned_round" }[] {
    const ts = [...this.enrols.values()].flat().filter((e) => e.course === id).flatMap((e) => e.tries.filter((t) => t.mark && !t.void && !t.mark.open.length)), out: { question: string; n: number; right_bp: number; why: "too_hard" | "turned_round" }[] = [];
    for (const q of this.course(id)?.bank ?? []) {
      const rows = ts.filter((t) => t.paper.ids.includes(q.id) && t.answers[q.id] !== undefined).map((t) => ({ ok: acMark([t.bank.find((b) => b.id === q.id) ?? q], t.answers, AL.marks.full, t.by).passed, bp: t.mark!.bp })).sort((a, b) => b.bp - a.bp); if (rows.length < AL.figures.question_least) continue;
      const n = Math.max(1, Math.floor((rows.length * AL.figures.top_share_bp) / AL.marks.full)), top = rows.slice(0, n).filter((r) => r.ok).length, low = rows.slice(-n).filter((r) => r.ok).length, bp = Math.floor((rows.filter((r) => r.ok).length * AL.marks.full) / rows.length);
      if (top < low) out.push({ question: q.id, n: rows.length, right_bp: bp, why: "turned_round" }); else if (bp < AL.figures.too_hard_bp) out.push({ question: q.id, n: rows.length, right_bp: bp, why: "too_hard" });
    }
    return out;
  }
  /** Everything LynkAcademy keeps about one person, for them to take along or to have deleted. */
  mine(person: string): Record<string, unknown> { return acClone({ courses: this.enrols.get(person) ?? [], certificates: this.certsOf(person), notes: this.notes.get(person) ?? [], bookmarks: this.marks.get(person) ?? [], cards: this.cards.get(person) ?? {}, questions: this.asks.filter((a) => a.person === person), skills: this.skills.filter((s) => s.person === person) }); }
}

/** Whether a question can be marked fairly: its text, its points, and a right answer that is really among the choices. */
export function acQuestionOk(q: AcQuestion): boolean {
  if (!acTidy(q.text) || !Number.isInteger(q.points) || q.points < 1 || q.points > AL.questions.max_points) return false;
  const o = q.options ?? [], r = q.right ?? [], inside = r.every((x) => Number.isInteger(x) && x >= 0 && x < o.length), differ = new Set(o.map(acTidy)).size === o.length && o.every((x) => x.trim() !== "");
  switch (q.kind) {
    case "one": return o.length >= 2 && differ && r.length === 1 && inside;
    case "many": return o.length >= 2 && differ && r.length >= 1 && inside && new Set(r).size === r.length;
    case "yes_no": return r.length === 1 && (r[0] === 0 || r[0] === 1);
    case "short": return (q.words ?? []).some((w) => acTidy(w) !== "");
    case "number": return /^-?\d+(\.\d+)?$/.test(q.number?.is ?? "") && /^\d+(\.\d+)?$/.test(q.number?.within ?? "0");
    case "order": return o.length >= 2 && differ && r.length === o.length && inside && new Set(r).size === r.length;
    case "match": return o.length >= 2 && differ && (q.left ?? []).length === r.length && r.length >= 2 && inside;
    case "open": return true;
  }
}
/** Why a file cannot be handed in, or nothing. The kind comes from what is inside the file. */
export function acFileProblem(f: AcWorkFile): string | null { return f.bytes > AL.work_files.most_bytes ? "file_big" : (AL.work_files.types as readonly string[]).includes(f.kind) ? null : "file_kind"; }
export const acAbout = (c: AcCourse): AcAbout => c.about ?? { text: "", topic: "", level: "", learn: [], needs: [], who: [], teacher: "", welcome: "", bye: "", picture: "" };
/** Whether words promise something nobody can promise. */
export const acClaims = (text: string): boolean => { const t = acTidy(text); return AL.market.claims_refused.some((x) => t.includes(acTidy(x))); };
/** Words in time, typed one on each line: "0:12 Rub your hands". A line without its time gets one worked out from how long the line before takes to say.
 *  Times never go back; what cannot be read is given back by its line number. */
export function acCues(text: string): { cues: AcCue[]; seconds: number; bad: number[] } {
  const cues: AcCue[] = [], bad: number[] = [], A = AL.about, takes = (s: string): number => Math.max(A.cue_least_seconds, Math.ceil([...s].length / A.letters_a_second)); let at = 0;
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim(); if (!line) return; const m = /^(\p{Nd}{1,3})[:٫.](\p{Nd}{2})[\s\-–—]+(.+)$/u.exec(line), num = (d: string): number => Number(acNumber(d)?.[0] ?? -1n), say = (m ? m[3]! : line).trim();
    const t = m ? num(m[1]!) * 60 + num(m[2]!) : at, last = cues[cues.length - 1]; if ((m && num(m[2]!) > 59) || (last && t <= last.at) || [...say].length > A.cue) { bad.push(i + 1); return; } cues.push({ at: t, text: say }); at = t + takes(say);
  });
  return { cues, seconds: at, bad };
}
/** The same words as lines to change, each with its time. */
export const acCueLines = (cues: readonly AcCue[], timed = true): string => cues.map((c) => (timed ? `${Math.floor(c.at / 60)}:${String(c.at % 60).padStart(2, "0")} ${c.text}` : c.text)).join("\n");
