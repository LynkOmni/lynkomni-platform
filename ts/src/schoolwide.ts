/** LynkSchool around the classroom (build section 9B; blueprint 80.1, 80.2, 80.4 and 80.10; rules in catalog/school.v1.json wide), on
 *  LiveSchool: shifts with their clock times, houses, learners who lead, plans for after school, lists for national exams, official letters
 *  with a check code, and the teachers a group of schools is missing. It moves nobody, ranks nobody and brings in no other service. */
import { SCHOOL } from "./school.generated.js";
import { scDayOk } from "./schoollive.js";
import type { LiveSchool, ScRes } from "./schoollive.js";
import type { StLesson } from "./schooltime.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const SWD = SCHOOL.wide;
export type SwdKind = (typeof SWD.after.kinds)[number];
export type SwdLetterKind = (typeof SWD.letters.kinds)[number];
export interface SwdShift { id: string; name: string; from: number; minutes: number; pause: number; classes: string[] }
export interface SwdClash { why: "rest" | "room"; who: string; day: number; a: StLesson; b: StLesson; gap: number }
export interface SwdLeader { id: string; learner: string; role: string; until: string; by: string; approved: string | null; yes: string | null; ended: string | null }
export interface SwdPlan { id: string; learner: string; kind: SwdKind; place: string; due: string; by: string; papers: { name: string; in: string | null }[]; state: "open" | "sent" | "offer" | "refused" | "taken" | "dropped"; sent: string | null; word: { text: string; by: string; approved: string | null } | null }
export interface SwdEntry { learner: string; subjects: string[]; name: string; seen: string | null; number: string; results: Record<string, string> }
export interface SwdList { id: string; name: string; due: string; subjects: { least: number; most: number }; by: string; approved: string | null; replaces: string; rows: SwdEntry[] }
export interface SwdLetter { id: string; learner: string; kind: SwdLetterKind; langs: string[]; asked: string; by: string; day: string; until: string; approved: string | null; digest: string; facts: { name: string; cls: string; since: string; left: string }; stopped: string | null }
export interface SwdNeed { school: string; lessons: number; teachers: number }

const swNo = (why: string): ScRes => ({ ok: false, why });
export const swdCode = (s: string): string => shaHex(sha256(shaUtf8(`lynkschool letter\n${s.toUpperCase().replace(/[^A-Z0-9]/g, "")}`)));
const swdAdd = (d: string, n: number): string => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/** Teachers each school of a group is missing (below nothing: over) in one subject at the group's own weekly number, and which schools could help. Schools without a gap or a teacher to spare are left out of the help. */
export function swdTeachers(rows: readonly SwdNeed[], weekly: number): { rows: { school: string; need: number; missing: number }[]; short: number; help: { from: string; to: string; n: number }[] } | null {
  if (!Number.isInteger(weekly) || weekly < 1 || rows.some((r) => ![r.lessons, r.teachers].every((x) => Number.isInteger(x) && x >= 0))) return null;
  const out = rows.map((r) => { const need = Math.ceil(r.lessons / weekly); return { school: r.school, need, missing: need - r.teachers }; }), over = out.filter((r) => r.missing < 0).map((r) => ({ s: r.school, n: -r.missing })).sort((a, b) => b.n - a.n), help: { from: string; to: string; n: number }[] = []; let short = 0;
  for (const r of out.filter((x) => x.missing > 0).sort((a, b) => b.missing - a.missing)) { let m = r.missing; for (const o of over) { const n = Math.min(m, o.n); if (n) { help.push({ from: o.s, to: r.school, n }); o.n -= n; m -= n; } } short += m; }
  return { rows: out, short, help };
}

export class LiveSchoolWide {
  shifts: SwdShift[] = []; houses: { id: string; name: string }[] = []; inHouse: Record<string, string> = {}; leaders: SwdLeader[] = []; plans: SwdPlan[] = []; lists: SwdList[] = []; letters: SwdLetter[] = []; private n = 0;
  /** `lessons` gives the approved lessons of a shift's own timetable, `merits` the points that still count for a learner. */
  constructor(public school: LiveSchool, private code: () => string, private lessons: (shift: string) => readonly StLesson[] = () => [], private merits: (learner: string) => number = () => 0) {}
  private can(who: string, list: readonly string[]): boolean { return this.school.can(who, list); }
  private lead(who: string): boolean { return this.can(who, SCHOOL.record.lead); }
  /** The learner once an adult, otherwise a guardian nobody limited. */
  speaks(who: string, learner: string): boolean { const l = this.school.learner(learner); return !!l && ((l.adult && who === learner) || (!l.adult && this.school.guardians.some((g) => g.learner === learner && g.person === who && g.limit === "none"))); }

  // ---- shifts ----
  addShift(by: string, d: { name: string; from: number; minutes: number; pause: number; classes: readonly string[] }): ScRes {
    if (!this.can(by, SWD.shifts.write)) return swNo("not_allowed"); if (!d.name.trim() || this.shifts.some((s) => s.name.toLowerCase() === d.name.trim().toLowerCase())) return swNo("name");
    if (![d.from, d.minutes, d.pause].every(Number.isInteger) || d.from < 0 || d.from >= 1440 || d.minutes < SWD.shifts.minutes[0] || d.minutes > SWD.shifts.minutes[1] || d.pause < 0 || d.pause > 60) return swNo("time");
    if (d.classes.some((c) => !this.school.cls(c) || this.shiftOf(c))) return swNo("class"); const id = `h${++this.n}`; this.shifts.push({ id, name: d.name.trim(), from: d.from, minutes: d.minutes, pause: d.pause, classes: [...new Set(d.classes)] }); return { ok: true, id };
  }
  putClass(by: string, shift: string, cls: string): ScRes { const s = this.shifts.find((x) => x.id === shift); if (!this.can(by, SWD.shifts.write)) return swNo("not_allowed"); if (!s || !this.school.cls(cls)) return swNo("class"); for (const x of this.shifts) x.classes = x.classes.filter((c) => c !== cls); s.classes.push(cls); return { ok: true }; }
  shiftOf(cls: string): SwdShift | undefined { return this.shifts.find((s) => s.classes.includes(cls)); }
  /** When a lesson of a shift begins and ends, in minutes of the day. */
  clock(shift: string, period: number): { from: number; to: number } | null { const s = this.shifts.find((x) => x.id === shift); if (!s || period < 0) return null; const from = s.from + period * (s.minutes + s.pause); return { from, to: from + s.minutes }; }
  /** Does somebody teach at any of these minutes? The rota asks this before it puts anybody on a duty. */
  teaches(who: string, weekday: number, from: number, to: number): boolean { return this.shifts.some((s) => this.lessons(s.id).some((l) => { const c = this.clock(s.id, l.period)!; return l.teacher === who && l.day === weekday && c.from < to && from < c.to; })); }
  /** What two shifts do to each other: a room used by both at once, or a teacher without the rest between them. Each pair is said once. */
  between(): SwdClash[] {
    const all = this.shifts.flatMap((s) => this.lessons(s.id).map((l) => ({ s: s.id, l, ...this.clock(s.id, l.period)! }))), out: SwdClash[] = [], seen = new Set<string>(), by = new Map<string, typeof all>(); for (const x of all) for (const k of [`t:${x.l.day}:${x.l.teacher}`, `r:${x.l.day}:${x.l.room}`]) (by.get(k) ?? by.set(k, []).get(k)!).push(x);
    for (const [key, list] of by) { const room = key.startsWith("r:"), L = list.sort((a, b) => a.from - b.from); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i]!, b = L[j]!; if (a.s === b.s) continue; const gap = b.from - a.to; if (gap >= (room ? 0 : SWD.shifts.rest_min)) continue; const k = `${key}:${a.s}:${b.s}`; if (!room && seen.has(k)) continue; seen.add(k); out.push({ why: room ? "room" : "rest", who: room ? a.l.room : a.l.teacher, day: a.l.day, a: a.l, b: b.l, gap }); } }
    return out;
  }

  // ---- houses ----
  addHouse(by: string, name: string): ScRes { if (!this.can(by, SWD.houses.write)) return swNo("not_allowed"); if (!name.trim() || this.houses.some((h) => h.name.toLowerCase() === name.trim().toLowerCase())) return swNo("name"); const id = `o${++this.n}`; this.houses.push({ id, name: name.trim() }); return { ok: true, id }; }
  private roll(): string[] { return this.school.learners.filter((l) => l.state === "enrolled").map((l) => l.id); }
  members(house: string): string[] { return this.roll().filter((l) => this.inHouse[l] === house); }
  /** Everybody without a house gets one: with the children of the same household, otherwise the smallest house. Larger households first, so the houses stay even. */
  fill(by: string): ScRes & { placed?: number } {
    if (!this.can(by, SWD.houses.write)) return swNo("not_allowed"); if (this.houses.length < 2) return swNo("no_house"); const size = new Map(this.houses.map((h) => [h.id, this.members(h.id).length])), home = new Map<string, string>(); for (const g of this.school.guardians) if (!home.has(g.learner)) home.set(g.learner, g.household);
    const sets = new Map<string, string[]>(); for (const l of this.roll()) { const k = home.get(l) ?? l; (sets.get(k) ?? sets.set(k, []).get(k)!).push(l); } let placed = 0;
    for (const set of [...sets.values()].sort((a, b) => b.length - a.length)) { const wait = set.filter((l) => !this.inHouse[l]); if (!wait.length) continue; const to = set.map((l) => this.inHouse[l]).find(Boolean) ?? this.houses.reduce((a, b) => (size.get(b.id)! < size.get(a.id)! ? b : a)).id; for (const l of wait) { this.inHouse[l] = to; placed++; } size.set(to, size.get(to)! + wait.length); } return { ok: true, placed };
  }
  move(by: string, learner: string, house: string): ScRes { if (!this.can(by, SWD.houses.write)) return swNo("not_allowed"); if (this.school.learner(learner)?.state !== "enrolled") return swNo("no_learner"); if (!this.houses.some((h) => h.id === house)) return swNo("no_house"); this.inHouse[learner] = house; return { ok: true }; }
  /** Each house's points, in the order the houses were made; none for a house too small to hide who brought them. */
  points(): { house: string; name: string; learners: number; points: number | null }[] { return this.houses.map((h) => { const m = this.members(h.id); return { house: h.id, name: h.name, learners: m.length, points: m.length < SWD.houses.least ? null : m.reduce((n, l) => n + this.merits(l), 0) }; }); }

  // ---- learners who lead ----
  name(by: string, d: { learner: string; role: string; until: string }): ScRes { if (!this.can(by, SWD.leaders.write)) return swNo("not_allowed"); if (this.school.learner(d.learner)?.state !== "enrolled") return swNo("no_learner"); if (!d.role.trim()) return swNo("name"); if (!scDayOk(d.until) || d.until <= this.school.today()) return swNo("days"); if (this.leaders.some((x) => !x.ended && x.learner === d.learner && x.until >= this.school.today())) return swNo("state"); const id = `e${++this.n}`; this.leaders.push({ id, learner: d.learner, role: d.role.trim(), until: d.until, by, approved: null, yes: null, ended: null }); return { ok: true, id }; }
  private leader(id: string): SwdLeader | undefined { return this.leaders.find((x) => x.id === id && !x.ended); }
  approveLeader(by: string, id: string): ScRes { const x = this.leader(id); if (!this.lead(by)) return swNo("not_allowed"); if (!x || x.approved) return swNo("state"); if (x.by === by) return swNo("own_work"); x.approved = by; return { ok: true }; }
  agreeLeader(who: string, id: string, yes: boolean): ScRes { const x = this.leader(id); if (!x) return swNo("state"); if (!this.speaks(who, x.learner)) return swNo("not_allowed"); x.yes = yes ? who : null; return { ok: true }; }
  endLeader(by: string, id: string, why: string): ScRes { const x = this.leader(id); if (!this.lead(by) && !(x && this.speaks(by, x.learner))) return swNo("not_allowed"); if (!x) return swNo("state"); if (!why.trim()) return swNo("reason_missing"); x.ended = why.trim(); return { ok: true }; }
  /** Who leads today: named, agreed by a head and by the family, and not past the day. */
  leading(): SwdLeader[] { const d = this.school.today(); return this.leaders.filter((x) => !x.ended && x.approved && x.yes && this.speaks(x.yes, x.learner) && x.until >= d && this.school.learner(x.learner)?.state === "enrolled"); }

  // ---- after school ----
  private helps(who: string, learner: string): boolean { return this.lead(who) || (this.can(who, SWD.after.help) && !!this.school.cls(this.school.learner(learner)?.cls ?? "")?.subjects.some((s) => s.teacher === who)) || this.school.cls(this.school.learner(learner)?.cls ?? "")?.teacher === who; }
  addPlan(who: string, d: { learner: string; kind: SwdKind; place: string; due: string; papers: readonly string[] }): ScRes { if (!this.speaks(who, d.learner) && !this.helps(who, d.learner)) return swNo("not_allowed"); if (!(SWD.after.kinds as readonly string[]).includes(d.kind) || !d.place.trim()) return swNo("name"); if (!scDayOk(d.due) || d.due < this.school.today()) return swNo("days"); const id = `a${++this.n}`; this.plans.push({ id, learner: d.learner, kind: d.kind, place: d.place.trim(), due: d.due, by: who, papers: [...new Set(d.papers.map((p) => p.trim()).filter(Boolean))].map((name) => ({ name, in: null })), state: "open", sent: null, word: null }); return { ok: true, id }; }
  private plan(id: string): SwdPlan | undefined { return this.plans.find((x) => x.id === id); }
  /** The plans somebody may see: the family's own, or those of the learners they teach. */
  plansFor(who: string, learner: string): SwdPlan[] { return this.speaks(who, learner) || this.helps(who, learner) ? this.plans.filter((p) => p.learner === learner) : []; }
  paperIn(who: string, id: string, name: string): ScRes { const x = this.plan(id), p = x?.papers.find((y) => y.name === name); if (!x || !p || x.state !== "open") return swNo("state"); if (!this.speaks(who, x.learner) && !this.helps(who, x.learner)) return swNo("not_allowed"); p.in ??= this.school.today(); return { ok: true }; }
  sent(who: string, id: string): ScRes { const x = this.plan(id); if (!x || x.state !== "open") return swNo("state"); if (!this.speaks(who, x.learner)) return swNo("not_allowed"); if (x.papers.some((p) => !p.in)) return swNo("papers"); if (this.school.today() > x.due) return swNo("too_late"); x.state = "sent"; x.sent = this.school.today(); return { ok: true }; }
  answered(who: string, id: string, offer: boolean): ScRes { const x = this.plan(id); if (!x || x.state !== "sent") return swNo("state"); if (!this.speaks(who, x.learner)) return swNo("not_allowed"); x.state = offer ? "offer" : "refused"; return { ok: true }; }
  /** The family takes one place; the others with an offer or still open are given up by the family itself, never by this. */
  take(who: string, id: string): ScRes { const x = this.plan(id); if (!x || x.state !== "offer") return swNo("state"); if (!this.speaks(who, x.learner)) return swNo("not_allowed"); if (this.plans.some((p) => p.learner === x.learner && p.state === "taken")) return swNo("one_taken"); x.state = "taken"; return { ok: true }; }
  drop(who: string, id: string): ScRes { const x = this.plan(id); if (!x || x.state === "dropped") return swNo("state"); if (!this.speaks(who, x.learner)) return swNo("not_allowed"); x.state = "dropped"; return { ok: true }; }
  recommend(by: string, id: string, text: string): ScRes { const x = this.plan(id); if (!x || !["open", "sent"].includes(x.state) || x.word?.approved) return swNo("state"); if (!this.helps(by, x.learner)) return swNo("not_allowed"); if (!text.trim()) return swNo("text_missing"); x.word = { text: text.trim(), by, approved: null }; return { ok: true }; }
  approveWord(by: string, id: string): ScRes { const x = this.plan(id); if (!this.lead(by)) return swNo("not_allowed"); if (!x?.word || x.word.approved) return swNo("state"); if (x.word.by === by) return swNo("own_work"); x.word.approved = by; return { ok: true }; }
  /** What is close or past its day and not sent yet, the nearest first, with the papers still missing. */
  soon(): { plan: SwdPlan; missing: string[]; past: boolean }[] { const d = this.school.today(), to = swdAdd(d, SWD.after.warn_days); return this.plans.filter((p) => p.state === "open" && p.due <= to).sort((a, b) => (a.due < b.due ? -1 : 1)).map((plan) => ({ plan, missing: plan.papers.filter((p) => !p.in).map((p) => p.name), past: plan.due < d })); }

  // ---- lists for national exams ----
  addList(by: string, d: { name: string; due: string; least: number; most: number }, replaces = ""): ScRes {
    if (!this.can(by, SWD.entries.write)) return swNo("not_allowed"); if (!d.name.trim()) return swNo("name"); if (!scDayOk(d.due) || d.due < this.school.today()) return swNo("days"); if (![d.least, d.most].every(Number.isInteger) || d.least < 1 || d.most < d.least) return swNo("figure");
    const old = replaces ? this.lists.find((x) => x.id === replaces && x.approved && !this.lists.some((y) => y.replaces === x.id)) : undefined; if (replaces && !old) return swNo("state");
    const id = `x${++this.n}`; this.lists.push({ id, name: d.name.trim(), due: d.due, subjects: { least: d.least, most: d.most }, by, approved: null, replaces, rows: old ? structuredClone(old.rows) : [] }); return { ok: true, id };
  }
  private open(id: string): SwdList | undefined { return this.lists.find((x) => x.id === id && !x.approved); }
  enter(by: string, id: string, learner: string, name: string, subjects: readonly string[]): ScRes { const x = this.open(id), l = this.school.learner(learner), subs = [...new Set(subjects.map((s) => s.trim()).filter(Boolean))]; if (!this.can(by, SWD.entries.write)) return swNo("not_allowed"); if (!x) return swNo("state"); if (l?.state !== "enrolled") return swNo("no_learner"); if (!name.trim()) return swNo("name"); const was = x.rows.find((r) => r.learner === learner), row: SwdEntry = { learner, subjects: subs, name: name.trim(), seen: was && was.name === name.trim() ? was.seen : null, number: was?.number ?? "", results: was?.results ?? {} }; if (was) x.rows[x.rows.indexOf(was)] = row; else x.rows.push(row); return { ok: true }; }
  out(by: string, id: string, learner: string): ScRes { const x = this.open(id); if (!this.can(by, SWD.entries.write)) return swNo("not_allowed"); if (!x?.rows.some((r) => r.learner === learner)) return swNo("state"); x.rows = x.rows.filter((r) => r.learner !== learner); return { ok: true }; }
  /** Somebody held the birth paper beside the name. Only who and that it agreed is kept, never the paper or its number. */
  sawPaper(by: string, id: string, learner: string): ScRes { const r = this.open(id)?.rows.find((y) => y.learner === learner); if (!this.can(by, SWD.entries.write)) return swNo("not_allowed"); if (!r) return swNo("state"); r.seen = by; return { ok: true }; }
  /** Everything that keeps a list from being approved, learner by learner. */
  missing(id: string): { learner: string; why: "paper" | "few" | "many" | "left" | "twice" }[] { const x = this.lists.find((y) => y.id === id); if (!x) return []; const names = new Map<string, number>(), key = (s: string): string => s.toLowerCase().replace(/\s+/g, " "); for (const r of x.rows) names.set(key(r.name), (names.get(key(r.name)) ?? 0) + 1); return x.rows.flatMap((r) => { const o: { learner: string; why: "paper" | "few" | "many" | "left" | "twice" }[] = [], add = (why: (typeof o)[number]["why"]): void => { o.push({ learner: r.learner, why }); }; if (this.school.learner(r.learner)?.state !== "enrolled") add("left"); if (!r.seen) add("paper"); if (r.subjects.length < x.subjects.least) add("few"); if (r.subjects.length > x.subjects.most) add("many"); if (names.get(key(r.name))! > 1 && !r.seen) add("twice"); return o; }); }
  approveList(by: string, id: string): ScRes { const x = this.open(id); if (!this.lead(by)) return swNo("not_allowed"); if (!x) return swNo("state"); if (x.by === by) return swNo("own_work"); if (this.school.today() > x.due) return swNo("too_late"); if (!x.rows.length || this.missing(id).length) return swNo("missing"); x.approved = by; return { ok: true }; }
  /** What the exam board sent back, written by the cloud alone: a number, or a result for a subject on the list. A number another learner has is refused. */
  fromBoard(id: string, learner: string, d: { number?: string; subject?: string; result?: string }): ScRes { const x = this.lists.find((y) => y.id === id && y.approved), r = x?.rows.find((y) => y.learner === learner); if (!x || !r) return swNo("state"); if (d.number !== undefined) { if (!d.number.trim() || (r.number && r.number !== d.number.trim()) || x.rows.some((y) => y !== r && y.number === d.number!.trim())) return swNo("number"); r.number = d.number.trim(); } if (d.subject !== undefined) { if (!r.number || !r.subjects.includes(d.subject) || !d.result?.trim()) return swNo("result"); r.results[d.subject] = d.result.trim(); } return { ok: true }; }
  /** A learner's own numbers and results, for the family and for whoever writes the lists. */
  mine(who: string, learner: string): { name: string; number: string; subjects: string[]; results: Record<string, string> }[] { if (!this.speaks(who, learner) && !this.can(who, SWD.entries.write)) return []; return this.lists.filter((x) => x.approved && !this.lists.some((y) => y.replaces === x.id && y.approved)).flatMap((x) => x.rows.filter((r) => r.learner === learner).map((r) => ({ name: x.name, number: r.number, subjects: r.subjects, results: r.results }))); }

  // ---- official letters ----
  letter(by: string, d: { learner: string; kind: SwdLetterKind; langs: readonly string[]; asked: string }): ScRes & { code?: string } {
    const l = this.school.learner(d.learner); if (!this.can(by, SWD.letters.write)) return swNo("not_allowed"); if (!l || !this.speaks(d.asked, d.learner)) return swNo("may_not_ask"); if (!(SWD.letters.kinds as readonly string[]).includes(d.kind)) return swNo("name"); if (d.langs.length < 1 || d.langs.length > 2 || new Set(d.langs).size !== d.langs.length) return swNo("languages");
    if ((d.kind === "leaving") !== (l.state !== "enrolled")) return swNo("state"); const day = this.school.today(), code = this.code(), id = `w${++this.n}`; this.letters.push({ id, learner: d.learner, kind: d.kind, langs: [...d.langs], asked: d.asked, by, day, until: swdAdd(day, SWD.letters.valid_days), approved: null, digest: swdCode(code), facts: { name: l.name, cls: this.school.cls(l.cls ?? "")?.name ?? "", since: l.since, left: l.left?.day ?? "" }, stopped: null }); return { ok: true, id, code };
  }
  approveLetter(by: string, id: string): ScRes { const x = this.letters.find((y) => y.id === id); if (!this.lead(by)) return swNo("not_allowed"); if (!x || x.approved || x.stopped) return swNo("state"); if (x.by === by) return swNo("own_work"); x.approved = by; return { ok: true }; }
  stopLetter(by: string, id: string, why: string): ScRes { const x = this.letters.find((y) => y.id === id); if (!this.lead(by)) return swNo("not_allowed"); if (!x || x.stopped) return swNo("state"); if (!why.trim()) return swNo("reason_missing"); x.stopped = why.trim(); return { ok: true }; }
  /** What anybody with the code may learn: real or not, still valid or not, and what kind of letter. Never a name. */
  check(code: string): { real: false } | { real: true; valid: boolean; kind: SwdLetterKind; until: string } { const x = this.letters.find((y) => y.digest === swdCode(code) && y.approved); if (!x) return { real: false }; const on = this.school.learner(x.learner)?.state === "enrolled"; return { real: true, valid: !x.stopped && x.until >= this.school.today() && (x.kind === "leaving" || on), kind: x.kind, until: x.until }; }
}
