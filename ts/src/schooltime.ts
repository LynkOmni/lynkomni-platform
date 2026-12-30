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
const schNo = (why: string): ScRes => ({ ok: false, why });

export class LiveTimetable {
  rooms: StRoom[] = []; tables: StTable[] = []; covers: StCover[] = []; exams: StExam[] = [];
  /** When a teacher cannot come: "teacher:day:period". */
  away = new Set<string>();
  extra = new Map<string, { bp: number; apart: boolean }>();
  /** The shift of a class, where a school runs in shifts (ts/src/schoolwide.ts): the same lesson number in two shifts is another time of day. */
  shiftOf: (cls: string) => string = () => "";
  private n = 0;
  constructor(public school: LiveSchool, public days: number, public periods: number) {}

  addRoom(by: string, id: string, seats: number, kind = "class"): ScRes {
    if (!this.school.can(by, STT.make)) return schNo("not_allowed");
    if (!id.trim() || this.rooms.some((r) => r.id === id) || !Number.isSafeInteger(seats) || seats < 1) return schNo("room");
    this.rooms.push({ id, seats, kind }); return { ok: true };
  }
  private teacherOf(cls: string, subject: string): string | null { return this.school.cls(cls)?.subjects.find((s) => s.subject === subject)?.teacher ?? null; }

  /** What is wrong with a timetable: nothing twice at once, nobody when they cannot come, everyone fits the room. */
  clashes(lessons: readonly StLesson[]): { why: "teacher" | "class" | "room" | "away" | "seats"; a: StLesson; b?: StLesson }[] {
    const out: { why: "teacher" | "class" | "room" | "away" | "seats"; a: StLesson; b?: StLesson }[] = [];
    lessons.forEach((a, i) => {
      if (this.away.has(`${a.teacher}:${a.day}:${a.period}`)) out.push({ why: "away", a });
      const r = this.rooms.find((x) => x.id === a.room); if (!r || r.seats < this.school.roll(a.cls).length) out.push({ why: "seats", a });
      for (const b of lessons.slice(i + 1)) if (a.day === b.day && a.period === b.period && this.shiftOf(a.cls) === this.shiftOf(b.cls)) for (const k of ["teacher", "cls", "room"] as const) if (a[k] === b[k]) out.push({ why: k === "cls" ? "class" : k, a, b });
    });
    return out;
  }
  /** Proposes a timetable. The hardest lessons go first; a subject comes twice in one day only when the week leaves no other way. */
  propose(by: string, needs: readonly StNeed[]): ScRes & { left?: { cls: string; subject: string; missing: number }[] } {
    if (!this.school.can(by, STT.make)) return schNo("not_allowed");
    if (needs.some((n) => !this.teacherOf(n.cls, n.subject) || !Number.isSafeInteger(n.per_week) || n.per_week < 1)) return schNo("needs");
    const slots = this.days * this.periods, work = [...needs].sort((a, b) => (a.cls + a.subject < b.cls + b.subject ? -1 : 1)).flatMap((n) => {
      const teacher = this.teacherOf(n.cls, n.subject)!, size = this.school.roll(n.cls).length, comes = Array.from({ length: this.days }, (_, d) => d).filter((d) => Array.from({ length: this.periods }, (_, p) => p).some((p) => !this.away.has(`${teacher}:${d}:${p}`))).length;
      const rooms = this.rooms.filter((r) => r.kind === n.kind && r.seats >= size).sort((a, b) => a.seats - b.seats || (a.id < b.id ? -1 : 1)).map((r) => r.id);
      return Array.from({ length: n.per_week }, () => ({ cls: n.cls, subject: n.subject, teacher, rooms, cap: Math.max(1, Math.ceil(n.per_week / Math.max(1, comes))) }));
    });
    // Each lesson takes the slot that disturbs least; whoever was there looks for another one. Counting how often a lesson sat in a slot keeps
    // it from going round in circles. The same numbers every time, so the same needs give the same week.
    const at = new Map<string, number>(), put: ({ slot: number; room: string } | null)[] = work.map(() => null), sat = new Map<number, number>(), onDay = new Map<string, number[]>(), load = new Map<string, number>();
    let seed = 7, waiting = work.map((_, i) => i), best: StLesson[] = [];
    const dice = (n: number): number => { seed = (seed * 48_271) % 2_147_483_647; return seed % n; };
    const sh = work.map((w) => this.shiftOf(w.cls)), keys = (i: number, slot: number, room: string): string[] => [`t${work[i]!.teacher}:${sh[i]}:${slot}`, `c${work[i]!.cls}:${slot}`, `r${room}:${sh[i]}:${slot}`];
    const dayKey = (i: number, slot: number): string => `${work[i]!.cls}|${work[i]!.subject}|${Math.floor(slot / this.periods)}`, loadKey = (i: number, slot: number): string => `${work[i]!.teacher}|${Math.floor(slot / this.periods)}`;
    const seat = (i: number, slot: number, room: string): void => { for (const k of keys(i, slot, room)) at.set(k, i); put[i] = { slot, room }; onDay.set(dayKey(i, slot), [...(onDay.get(dayKey(i, slot)) ?? []), i]); load.set(loadKey(i, slot), (load.get(loadKey(i, slot)) ?? 0) + 1); };
    const lift = (i: number): void => { const { slot, room } = put[i]!; for (const k of keys(i, slot, room)) at.delete(k); put[i] = null; onDay.set(dayKey(i, slot), onDay.get(dayKey(i, slot))!.filter((x) => x !== i)); load.set(loadKey(i, slot), load.get(loadKey(i, slot))! - 1); };
    const lessons = (): StLesson[] => put.flatMap((x, i) => (x ? [{ cls: work[i]!.cls, subject: work[i]!.subject, teacher: work[i]!.teacher, room: x.room, day: Math.floor(x.slot / this.periods), period: x.slot % this.periods }] : []));
    for (let step = 0; step < STT.tries && waiting.length; step++) {
      const i = waiting.shift()!, w = work[i]!; let pick: { slot: number; room: string; out: number[] } | null = null, low = Infinity, same = 0;
      for (let slot = 0; slot < slots; slot++) {
        if (this.away.has(`${w.teacher}:${Math.floor(slot / this.periods)}:${slot % this.periods}`) || !w.rooms.length) continue;
        const out = new Set<number>(); for (const k of [`t${w.teacher}:${sh[i]}:${slot}`, `c${w.cls}:${slot}`]) { const x = at.get(k); if (x !== undefined) out.add(x); }
        const today = (onDay.get(dayKey(i, slot)) ?? []).filter((x) => !out.has(x)); if (today.length >= w.cap) out.add(today[0]!);
        if ((load.get(loadKey(i, slot)) ?? 0) - [...out].filter((x) => work[x]!.teacher === w.teacher && loadKey(x, put[x]!.slot) === loadKey(i, slot)).length >= STT.teacher_day_max) continue;
        const room = w.rooms.find((r) => { const x = at.get(`r${r}:${sh[i]}:${slot}`); return x === undefined || out.has(x); }) ?? w.rooms[dice(w.rooms.length)]!;
        const inRoom = at.get(`r${room}:${sh[i]}:${slot}`); if (inRoom !== undefined) out.add(inRoom);
        const cost = out.size * 60 + today.length * 8 + (sat.get(i * slots + slot) ?? 0) * 20 + (slot % this.periods);
        if (cost < low) { low = cost; same = 1; pick = { slot, room, out: [...out] }; } else if (cost === low && dice(++same) === 0) pick = { slot, room, out: [...out] };
      }
      if (!pick) { waiting.push(i); if (waiting.every((x) => !work[x]!.rooms.length)) break; continue; }
      for (const x of pick.out) { lift(x); waiting.push(x); }
      sat.set(i * slots + pick.slot, (sat.get(i * slots + pick.slot) ?? 0) + 1); seat(i, pick.slot, pick.room);
      if (work.length - waiting.length > best.length) best = lessons();
    }
    if (waiting.length) return { ok: false, why: "does_not_fit", left: needs.map((n) => ({ cls: n.cls, subject: n.subject, missing: n.per_week - best.filter((l) => l.cls === n.cls && l.subject === n.subject).length })).filter((x) => x.missing > 0) };
    const out = lessons();
    return this.save(by, out);
  }
  /** A timetable made or changed by hand, held to the same rules. */
  save(by: string, lessons: readonly StLesson[]): ScRes {
    if (!this.school.can(by, STT.make)) return schNo("not_allowed");
    if (!lessons.length || lessons.some((l) => l.day < 0 || l.day >= this.days || l.period < 0 || l.period >= this.periods || this.teacherOf(l.cls, l.subject) !== l.teacher)) return schNo("lesson");
    if (this.clashes(lessons).length) return schNo("clash");
    const id = `m${++this.n}`; this.tables = this.tables.filter((t) => t.state !== "draft");
    this.tables.push({ id, version: Math.max(0, ...this.tables.map((t) => t.version)) + 1, lessons: lessons.map((l) => ({ ...l })), by, state: "draft", approved_by: null }); return { ok: true, id };
  }
  approve(id: string, by: string): ScRes {
    const t = this.tables.find((x) => x.id === id);
    if (!this.school.can(by, STT.approve)) return schNo("not_allowed");
    if (!t || t.state !== "draft") return schNo("nothing_waiting");
    if (this.clashes(t.lessons).length) return schNo("clash");                       // someone's days changed since it was made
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
    if (!this.school.can(by, STT.make)) return schNo("not_allowed");
    if (d === null || !this.now()) return schNo("no_school");
    const gone = new Set([teacher, ...this.covers.filter((c) => c.date === date).map((c) => c.away)]);
    const made: StCover[] = [];
    // who was to cover someone today and is now away themself: that lesson needs somebody else, confirmed again
    for (const c of this.covers) if (c.date === date && c.cover === teacher) { c.cover = null; c.by = null; c.cover = this.freeFor(c, gone)[0] ?? null; }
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
    if (!this.school.can(by, STT.approve)) return schNo("not_allowed");
    if (!c || c.by) return schNo("nothing_waiting");
    if (!t || !this.freeFor(c).includes(t)) return schNo("not_free");
    c.cover = t; c.by = by; return { ok: true };
  }

  // ---- exams ----
  /** Extra time in basis points of the paper, and a room apart, agreed by the school. */
  arrange(by: string, learner: string, bp: number, apart: boolean): ScRes {
    if (!this.school.can(by, STT.approve)) return schNo("not_allowed");
    if (!this.school.learner(learner) || !Number.isSafeInteger(bp) || bp < SCHOOL.exams.extra_bp[0] || bp > SCHOOL.exams.extra_bp[1]) return schNo("figure");
    this.extra.set(learner, { bp, apart }); return { ok: true };
  }
  /** Minutes this learner has, rounded up so nobody loses a minute. */
  minutesFor(e: StExam, learner: string): number { return e.minutes + Math.ceil((e.minutes * (this.extra.get(learner)?.bp ?? 0)) / 10_000); }
  private ends(e: StExam): number { return e.from + Math.max(e.minutes, ...e.takers.map((l) => this.minutesFor(e, l))); }
  addExam(by: string, d: { paper: string; date: string; from: number; minutes: number; takers: readonly string[]; room: string }): ScRes & { who?: string[] } {
    if (!this.school.can(by, SCHOOL.exams.plan)) return schNo("not_allowed");
    const room = this.rooms.find((r) => r.id === d.room), takers = [...new Set(d.takers)];
    if (!d.paper.trim() || !takers.length || takers.some((l) => !this.school.learner(l))) return schNo("no_learner");
    if (this.weekday(d.date) === null) return schNo("no_school");
    if (!Number.isSafeInteger(d.from) || d.from < 0 || !Number.isSafeInteger(d.minutes) || d.minutes < 1 || d.from + d.minutes > 1440) return schNo("time");
    if (!room) return schNo("room");
    const e: StExam = { id: `z${++this.n}`, paper: d.paper.trim(), date: d.date, from: d.from, minutes: d.minutes, takers, room: d.room };
    const same = this.exams.filter((x) => x.date === e.date && x.from < this.ends(e) && e.from < this.ends(x));
    const who = takers.filter((l) => same.some((x) => x.takers.includes(l)));
    if (who.length) return { ...schNo("two_at_once"), who };
    const inRoom = (x: StExam): number => x.takers.filter((l) => !this.extra.get(l)?.apart).length;
    if (inRoom(e) + same.filter((x) => x.room === e.room).reduce((a, x) => a + inRoom(x), 0) > room.seats) return schNo("room_full");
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
    // the last few seats can be left with one paper only: change places with someone while that parts neighbours
    const alike = (s: StSeat): number => [at(s.row, s.seat - 1), at(s.row, s.seat + 1), at(s.row - 1, s.seat), at(s.row + 1, s.seat)].filter((x) => x?.paper === s.paper).length;
    const change = (a: StSeat, b: StSeat): void => { const { learner, paper, minutes } = a; a.learner = b.learner; a.paper = b.paper; a.minutes = b.minutes; b.learner = learner; b.paper = paper; b.minutes = minutes; };
    for (const s of seats) while (alike(s)) {
      const o = seats.find((x) => { if (x.paper === s.paper) return false; const was = alike(s) + alike(x); change(s, x); const now = alike(s) + alike(x); change(s, x); return now < was; });
      if (!o) break; change(s, o);
    }
    const beside = seats.reduce((a, s) => a + Number(at(s.row, s.seat - 1)?.paper === s.paper) + Number(at(s.row - 1, s.seat)?.paper === s.paper), 0);
    return { seats, apart: ex.flatMap((e) => e.takers.filter((l) => this.extra.get(l)?.apart)), beside };
  }
}
