/** LynkSchool's timetable, cover lessons and exams (build section 9B; blueprint 69.5 and 78.18; rules in catalog/school.v1.json
 *  timetable and exams), on LiveSchool. The same needs always give the same proposal; a head approves. */
import { SCHOOL } from "./school.generated.js";
import { scDayOk } from "./schoollive.js";
import type { LiveSchool, ScRes } from "./schoollive.js";

const STT = SCHOOL.timetable;
export interface StRoom { id: string; seats: number; kind: string }
export interface StNeed { cls: string; subject: string; per_week: number; kind: string }
export interface StLesson { cls: string; subject: string; teacher: string; room: string; day: number; period: number }
export interface StTable { id: string; version: number; lessons: StLesson[]; by: string; state: "draft" | "approved" | "replaced"; approved_by: string | null }
export interface StCover { id: string; date: string; lesson: StLesson; away: string; cover: string | null; by: string | null }
export interface StExam { id: string; paper: string; date: string; from: number; minutes: number; takers: string[]; room: string }
export interface StSeat { room: string; row: number; seat: number; learner: string; paper: string; minutes: number }
const stNo = (why: string): ScRes => ({ ok: false, why });

export class LiveTimetable {
  rooms: StRoom[] = []; tables: StTable[] = []; covers: StCover[] = []; exams: StExam[] = [];
  /** When a teacher cannot come: "teacher:day:period". */
  away = new Set<string>();
  extra = new Map<string, { bp: number; apart: boolean }>();
  private n = 0;
  constructor(public school: LiveSchool, public days: number, public periods: number) {}

  addRoom(by: string, id: string, seats: number, kind = "class"): ScRes {
    if (!this.school.can(by, STT.make)) return stNo("not_allowed");
    if (!id.trim() || this.rooms.some((r) => r.id === id) || !Number.isSafeInteger(seats) || seats < 1) return stNo("room");
    this.rooms.push({ id, seats, kind }); return { ok: true };
  }
  private teacherOf(cls: string, subject: string): string | null { return this.school.cls(cls)?.subjects.find((s) => s.subject === subject)?.teacher ?? null; }

  /** What is wrong with a timetable: nothing twice at once, nobody when they cannot come, everyone fits the room. */
  clashes(lessons: readonly StLesson[]): { why: "teacher" | "class" | "room" | "away" | "seats"; a: StLesson; b?: StLesson }[] {
    const out: { why: "teacher" | "class" | "room" | "away" | "seats"; a: StLesson; b?: StLesson }[] = [];
    lessons.forEach((a, i) => {
      if (this.away.has(`${a.teacher}:${a.day}:${a.period}`)) out.push({ why: "away", a });
      const r = this.rooms.find((x) => x.id === a.room); if (!r || r.seats < this.school.roll(a.cls).length) out.push({ why: "seats", a });
      for (const b of lessons.slice(i + 1)) if (a.day === b.day && a.period === b.period) for (const k of ["teacher", "cls", "room"] as const) if (a[k] === b[k]) out.push({ why: k === "cls" ? "class" : k, a, b });
    });
    return out;
  }
  /** Proposes a timetable. The hardest lessons go first; a subject comes twice in one day only when the week leaves no other way. */
  propose(by: string, needs: readonly StNeed[]): ScRes & { left?: { cls: string; subject: string; missing: number }[] } {
    if (!this.school.can(by, STT.make)) return stNo("not_allowed");
    if (needs.some((n) => !this.teacherOf(n.cls, n.subject) || !Number.isSafeInteger(n.per_week) || n.per_week < 1)) return stNo("needs");
    const slots = this.days * this.periods, key = (n: StNeed): number => { const t = this.teacherOf(n.cls, n.subject)!, free = slots - [...this.away].filter((a) => a.startsWith(`${t}:`)).length, load = needs.filter((x) => this.teacherOf(x.cls, x.subject) === t).reduce((a, x) => a + x.per_week, 0); return load * 1000 - free * 1000 - this.rooms.filter((r) => r.kind === n.kind).length; };
    const work = [...needs].sort((a, b) => key(b) - key(a) || b.per_week - a.per_week || (a.cls + a.subject < b.cls + b.subject ? -1 : 1)).flatMap((n) => Array.from({ length: n.per_week }, () => n));
    const out: StLesson[] = [], used = new Set<string>(), dayLoad = new Map<string, number>(), dayOf = new Map<string, number>(); let tries = 0, best: StLesson[] = [];
    const add = (l: StLesson, d: 1 | -1): void => {
      for (const k of [`t${l.teacher}`, `c${l.cls}`, `r${l.room}`]) { const s = `${k}:${l.day}:${l.period}`; if (d === 1) used.add(s); else used.delete(s); }
      for (const [m, k] of [[dayLoad, `${l.teacher}:${l.day}`], [dayOf, `${l.cls}:${l.subject}:${l.day}`]] as const) m.set(k, (m.get(k) ?? 0) + d);
      if (d === 1) out.push(l); else out.pop();
    };
    const place = (i: number): boolean => {
      if (out.length > best.length) best = [...out];
      if (i === work.length) return true;
      const n = work[i]!, teacher = this.teacherOf(n.cls, n.subject)!, size = this.school.roll(n.cls).length;
      const rooms = this.rooms.filter((r) => r.kind === n.kind && r.seats >= size).sort((a, b) => a.seats - b.seats || (a.id < b.id ? -1 : 1));
      const at = Array.from({ length: slots }, (_, x) => ({ day: Math.floor(x / this.periods), period: x % this.periods }))
        .sort((a, b) => (dayOf.get(`${n.cls}:${n.subject}:${a.day}`) ?? 0) - (dayOf.get(`${n.cls}:${n.subject}:${b.day}`) ?? 0) || a.period - b.period || a.day - b.day);
      for (const { day, period } of at) {
        if (++tries > STT.tries) return false;
        if (used.has(`t${teacher}:${day}:${period}`) || used.has(`c${n.cls}:${day}:${period}`) || this.away.has(`${teacher}:${day}:${period}`) || (dayLoad.get(`${teacher}:${day}`) ?? 0) >= STT.teacher_day_max) continue;
        const room = rooms.find((r) => !used.has(`r${r.id}:${day}:${period}`)); if (!room) continue;
        const l = { cls: n.cls, subject: n.subject, teacher, room: room.id, day, period }; add(l, 1);
        if (place(i + 1)) return true;
        add(l, -1);
      }
      return false;
    };
    if (!place(0)) return { ok: false, why: "does_not_fit", left: needs.map((n) => ({ cls: n.cls, subject: n.subject, missing: n.per_week - best.filter((l) => l.cls === n.cls && l.subject === n.subject).length })).filter((x) => x.missing > 0) };
    return this.save(by, out);
  }
  /** A timetable made or changed by hand, held to the same rules. */
  save(by: string, lessons: readonly StLesson[]): ScRes {
    if (!this.school.can(by, STT.make)) return stNo("not_allowed");
    if (!lessons.length || lessons.some((l) => l.day < 0 || l.day >= this.days || l.period < 0 || l.period >= this.periods || this.teacherOf(l.cls, l.subject) !== l.teacher)) return stNo("lesson");
    if (this.clashes(lessons).length) return stNo("clash");
    const id = `m${++this.n}`; this.tables = this.tables.filter((t) => t.state !== "draft");
    this.tables.push({ id, version: Math.max(0, ...this.tables.map((t) => t.version)) + 1, lessons: lessons.map((l) => ({ ...l })), by, state: "draft", approved_by: null }); return { ok: true, id };
  }
  approve(id: string, by: string): ScRes {
    const t = this.tables.find((x) => x.id === id);
    if (!this.school.can(by, STT.approve)) return stNo("not_allowed");
    if (!t || t.state !== "draft") return stNo("nothing_waiting");
    if (this.clashes(t.lessons).length) return stNo("clash");                       // someone's days changed since it was made
    for (const o of this.tables) if (o.state === "approved") o.state = "replaced";
    t.state = "approved"; t.approved_by = by; return { ok: true };
  }
  now(): StTable | undefined { return this.tables.find((t) => t.state === "approved"); }
  /** The day in the school's week a date falls on, Monday the first; null when it is not in that week or there is no school. */
  weekday(date: string): number | null { if (!scDayOk(date) || !this.school.isSchoolDay(date)) return null; const d = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; return d < this.days ? d : null; }
  day(date: string, who: { teacher?: string; cls?: string }): (StLesson & { cover: string | null })[] {
    const d = this.weekday(date); if (d === null) return [];
    return (this.now()?.lessons ?? []).filter((l) => l.day === d).map((l) => ({ ...l, cover: this.covers.find((c) => c.date === date && c.by && c.lesson.cls === l.cls && c.lesson.period === l.period)?.cover ?? null }))
      .filter((l) => (who.cls ? l.cls === who.cls : (l.cover ?? l.teacher) === who.teacher)).sort((a, b) => a.period - b.period);
  }

  // ---- cover lessons ----
  /** A teacher is away: each lesson gets a suggestion, or says that nobody is free. */
  teacherAway(by: string, teacher: string, date: string): ScRes & { covers?: StCover[] } {
    const d = this.weekday(date);
    if (!this.school.can(by, STT.make)) return stNo("not_allowed");
    if (d === null || !this.now()) return stNo("no_school");
    const gone = new Set([teacher, ...this.covers.filter((c) => c.date === date).map((c) => c.away)]);
    const made: StCover[] = [];
    for (const l of this.now()!.lessons.filter((x) => x.day === d && x.teacher === teacher).sort((a, b) => a.period - b.period)) {
      if (this.covers.some((c) => c.date === date && c.lesson.cls === l.cls && c.lesson.period === l.period)) continue;
      const c: StCover = { id: `q${++this.n}`, date, lesson: l, away: teacher, cover: null, by: null };
      c.cover = this.freeFor(c, gone)[0] ?? null; this.covers.push(c); made.push(c);
    }
    return { ok: true, covers: made };
  }
  /** Who could cover, the best first: teaches the subject, then has covered least, then has the lightest day. */
  freeFor(c: StCover, gone: ReadonlySet<string> = new Set(this.covers.filter((x) => x.date === c.date).map((x) => x.away))): string[] {
    const all = this.now()!.lessons, d = c.lesson.day, p = c.lesson.period;
    const load = (t: string): number => all.filter((l) => l.day === d && l.teacher === t).length + this.covers.filter((x) => x !== c && x.date === c.date && x.cover === t).length;
    const teaches = (t: string): number => (this.school.classes.some((k) => k.subjects.some((s) => s.subject === c.lesson.subject && s.teacher === t)) ? 0 : 1), times = (t: string): number => this.covers.filter((x) => x !== c && x.cover === t).length;
    return this.school.staff.filter((s) => s.role === "teacher" && !gone.has(s.id) && !this.away.has(`${s.id}:${d}:${p}`) && !all.some((l) => l.day === d && l.period === p && l.teacher === s.id)
      && !this.covers.some((x) => x !== c && x.date === c.date && x.lesson.period === p && x.cover === s.id) && load(s.id) < STT.teacher_day_max).map((s) => s.id)
      .sort((a, b) => teaches(a) - teaches(b) || times(a) - times(b) || load(a) - load(b) || (a < b ? -1 : 1));
  }
  confirmCover(id: string, by: string, teacher?: string): ScRes {
    const c = this.covers.find((x) => x.id === id), t = teacher ?? c?.cover;
    if (!this.school.can(by, STT.approve)) return stNo("not_allowed");
    if (!c || c.by) return stNo("nothing_waiting");
    if (!t || !this.freeFor(c).includes(t)) return stNo("not_free");
    c.cover = t; c.by = by; return { ok: true };
  }

  // ---- exams ----
  /** Extra time in basis points of the paper, and a room apart, agreed by the school. */
  arrange(by: string, learner: string, bp: number, apart: boolean): ScRes {
    if (!this.school.can(by, STT.approve)) return stNo("not_allowed");
    if (!this.school.learner(learner) || !Number.isSafeInteger(bp) || bp < SCHOOL.exams.extra_bp[0] || bp > SCHOOL.exams.extra_bp[1]) return stNo("figure");
    this.extra.set(learner, { bp, apart }); return { ok: true };
  }
  /** Minutes this learner has, rounded up so nobody loses a minute. */
  minutesFor(e: StExam, learner: string): number { return e.minutes + Math.ceil((e.minutes * (this.extra.get(learner)?.bp ?? 0)) / 10_000); }
  private ends(e: StExam): number { return e.from + Math.max(e.minutes, ...e.takers.map((l) => this.minutesFor(e, l))); }
  addExam(by: string, d: { paper: string; date: string; from: number; minutes: number; takers: readonly string[]; room: string }): ScRes & { who?: string[] } {
    if (!this.school.can(by, SCHOOL.exams.plan)) return stNo("not_allowed");
    const room = this.rooms.find((r) => r.id === d.room), takers = [...new Set(d.takers)];
    if (!d.paper.trim() || !takers.length || takers.some((l) => !this.school.learner(l))) return stNo("no_learner");
    if (this.weekday(d.date) === null) return stNo("no_school");
    if (!Number.isSafeInteger(d.from) || d.from < 0 || !Number.isSafeInteger(d.minutes) || d.minutes < 1 || d.from + d.minutes > 1440) return stNo("time");
    if (!room) return stNo("room");
    const e: StExam = { id: `z${++this.n}`, paper: d.paper.trim(), date: d.date, from: d.from, minutes: d.minutes, takers, room: d.room };
    const same = this.exams.filter((x) => x.date === e.date && x.from < this.ends(e) && e.from < this.ends(x));
    const who = takers.filter((l) => same.some((x) => x.takers.includes(l)));
    if (who.length) return { ...stNo("two_at_once"), who };
    const inRoom = (x: StExam): number => x.takers.filter((l) => !this.extra.get(l)?.apart).length;
    if (inRoom(e) + same.filter((x) => x.room === e.room).reduce((a, x) => a + inRoom(x), 0) > room.seats) return stNo("room_full");
    this.exams.push(e); return { ok: true, id: e.id };
  }
  /** Seats for everyone in a room at a time, column by column, so that who sits beside, in front or behind has another paper wherever it
   *  can be. `beside` counts neighbours who still share a paper. Those who sit apart are named without a reason. */
  seating(room: string, date: string, from: number, wide: number): { seats: StSeat[]; apart: string[]; beside: number } {
    const ex = this.exams.filter((e) => e.room === room && e.date === date && e.from <= from && from < this.ends(e));
    const piles = ex.map((e) => ({ e, l: e.takers.filter((x) => !this.extra.get(x)?.apart).sort((a, b) => (this.school.learner(a)!.name < this.school.learner(b)!.name ? -1 : 1)) }));
    const total = piles.reduce((a, p) => a + p.l.length, 0), seats: StSeat[] = [], at = (r: number, s: number): StSeat | undefined => seats.find((x) => x.row === r && x.seat === s);
    for (let i = 0; i < total; i++) {
      const row = Math.floor(i / wide) + 1, seat = (i % wide) + 1, near = [at(row, seat - 1)?.paper, at(row - 1, seat)?.paper];
      const p = piles.filter((x) => x.l.length).sort((a, b) => Number(near.includes(a.e.paper)) - Number(near.includes(b.e.paper)) || b.l.length - a.l.length || (a.e.id < b.e.id ? -1 : 1))[0]!;
      const learner = p.l.shift()!; seats.push({ room, row, seat, learner, paper: p.e.paper, minutes: this.minutesFor(p.e, learner) });
    }
    const beside = seats.reduce((a, s) => a + Number(at(s.row, s.seat - 1)?.paper === s.paper) + Number(at(s.row - 1, s.seat)?.paper === s.paper), 0);
    return { seats, apart: ex.flatMap((e) => e.takers.filter((l) => this.extra.get(l)?.apart)), beside };
  }
}
