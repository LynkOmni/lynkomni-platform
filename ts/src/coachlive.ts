/** LynkMotion's driver coaching and driving hours (section 7B; rules in catalog/motion.v1.json coaching and hours), on LiveMotion's
 *  trips. The driver always sees their own figures first; a figure is a help and never an accusation. Driving hours follow only the
 *  organisation's own approved rule and a country's confirmed one, and are never a certified logbook. Whole numbers only: metres,
 *  seconds, basis points. Times are UTC seconds. */
import { MOTION } from "./motion.generated.js";
import type { LocKept } from "./location.js";
import type { LiveMotion, MoRes, MoTrip } from "./motionlive.js";

const COACH_REG = MOTION.coaching, HOURS_REG = MOTION.hours, COACH_WEEK_S = HOURS_REG.week_s;
export type CoEvent = keyof typeof COACH_REG.events;
export type CoTip = (typeof COACH_REG.tips)[number];
export type HoLimit = (typeof HOURS_REG.limits)[number];
export type HoLimits = Record<HoLimit, number>;
export interface CoSeen { id: string; unit: string; driver: string; kind: CoEvent; t: number; source: (typeof COACH_REG.sources)[number]; said: string | null; answer: { by: string; accepted: boolean; why: string } | null }
export interface CoWeek { driver: string; from: number; metres: number; score: number | null; counts: Record<CoEvent, number>; left_out: number }
export interface CoPlan { id: string; driver: string; tip: CoTip; by: string; t: number; agreed: number | null }
export interface HoRule { id: string; limits: HoLimits; source: string; by: string; t: number; ok: { by: string; t: number } | null }
export interface HoNow { drive_day_s: number; drive_unbroken_s: number; drive_week_s: number; left_s: number; first: HoLimit; state: "ok" | "soon" | "over"; since: number | null }
export interface HoOver { limit: HoLimit; t: number; by_s: number }
export interface HoDay { id: string; driver: string; day: string; drive_s: number; other_s: number; t: number; corrects: string | null; reason: string }
export interface HoExtra { driver: string; from: number; to: number; note: string }

const coachNo = (why: string): MoRes => ({ ok: false, why });
const coachWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const coachDay = (t: number): string => new Date(t * 1000).toISOString().slice(0, 10);

export class LiveCoach {
  seen: CoSeen[] = [];
  looked: { driver: string; from: number; t: number }[] = [];
  tips: CoPlan[] = [];
  rules: HoRule[] = [];
  days: HoDay[] = [];
  extra: HoExtra[] = [];
  private n = 0;
  /** `country`: the confirmed limits of the business's country pack, or nothing. `offset_s`: the business's own time beside UTC. */
  constructor(public motion: LiveMotion, public max_mms: number | null = null, public country: () => Partial<HoLimits> | null = () => null, public offset_s: () => number = () => 0) {}

  private id(p: string): string { return `${p}${++this.n}`; }
  private now(): number { return this.motion.now(); }
  private boss(who: string): boolean { const r = this.motion.people.find((p) => p.id === who)?.role; return !!r && (HOURS_REG.set as readonly string[]).includes(r); }

  // ---- coaching
  private tripAt(unit: string, t: number): MoTrip | undefined { return this.motion.trips.find((x) => x.unit === unit && x.start <= t && t <= x.end); }
  /** Something a tracker or phone felt. It counts only on a business trip with a known driver; anything else is not kept. */
  felt(x: { unit: string; kind: Exclude<CoEvent, "too_fast">; t: number; source: CoSeen["source"] }): MoRes {
    const trip = this.tripAt(x.unit, x.t);
    if (!Object.hasOwn(COACH_REG.events, x.kind) || (x.kind as CoEvent) === "too_fast" || !(COACH_REG.sources as readonly string[]).includes(x.source)) return coachNo("kind");
    if (!trip?.driver || trip.purpose !== "business") return coachNo("not_on_business");
    const was = this.seen.find((s) => s.unit === x.unit && s.kind === x.kind && s.t === x.t);
    if (was) return { ok: true, id: was.id };                                                     // told by both the tracker and the phone
    const id = this.id("e");
    this.seen.push({ id, unit: x.unit, driver: trip.driver, kind: x.kind, t: x.t, source: x.source, said: null, answer: null });
    return { ok: true, id };
  }
  /** Faster than the organisation's own limit, twice in a row: one odd reading says nothing. Told once for each stretch. */
  readSpeed(unit: string, kept: readonly LocKept[]): number {
    if (this.max_mms === null) return 0;
    let fast = 0, added = 0;
    for (const k of kept) {
      if (k.state !== "ok") continue;
      fast = (k.speed_mms ?? 0) > this.max_mms ? fast + 1 : 0;
      const trip = fast === 2 ? this.tripAt(unit, k.t) : undefined;
      if (!trip?.driver || trip.purpose !== "business" || this.seen.some((s) => s.unit === unit && s.kind === "too_fast" && s.t === k.t)) continue;
      this.seen.push({ id: this.id("e"), unit, driver: trip.driver, kind: "too_fast", t: k.t, source: "tracker", said: null, answer: null }); added++;
    }
    return added;
  }

  /** The start of the week a time is in: Monday 00:00 in the business's own time. */
  weekOf(t: number): number { const o = this.offset_s(), days = Math.floor((t + o) / 86_400), monday = days - ((days + 3) % 7); return monday * 86_400 - o; }

  private figure(driver: string, from: number): CoWeek {
    const to = from + COACH_WEEK_S, metres = this.motion.trips.filter((t) => t.driver === driver && t.purpose === "business" && t.start >= from && t.start < to).reduce((s, t) => s + t.distance_m, 0);
    const mine = this.seen.filter((s) => s.driver === driver && s.t >= from && s.t < to), counted = mine.filter((s) => !s.answer?.accepted);
    const counts = Object.fromEntries((Object.keys(COACH_REG.events) as CoEvent[]).map((k) => [k, counted.filter((s) => s.kind === k).length])) as Record<CoEvent, number>;
    const points = counted.reduce((s, e) => s + COACH_REG.events[e.kind], 0);
    // 100 less the points for every 100 km, rounded once, never below 0
    const score = metres < COACH_REG.min_m ? null : Math.max(0, 100 - Math.floor((2 * points * 100_000 + metres) / (2 * metres)));
    return { driver, from, metres, score, counts, left_out: mine.length - counted.length };
  }
  /** A driver's week, for the driver at any time and for a manager only after the driver's own look or three days after the week. */
  week(driver: string, from: number, who: string): CoWeek | "driver_first" | null {
    if (who === driver) {
      if (!this.looked.some((l) => l.driver === driver && l.from === from) && this.now() >= from + COACH_WEEK_S) this.looked.push({ driver, from, t: this.now() });
      return this.figure(driver, from);
    }
    if (!this.boss(who)) return null;
    const open = this.looked.some((l) => l.driver === driver && l.from === from) || this.now() >= from + COACH_WEEK_S + COACH_REG.first_look_s;
    return open ? this.figure(driver, from) : "driver_first";
  }
  /** What happened in a week, under the same rule. */
  events(driver: string, from: number, who: string): readonly CoSeen[] | null {
    const w = this.week(driver, from, who);
    return w === null || w === "driver_first" ? null : this.seen.filter((s) => s.driver === driver && s.t >= from && s.t < from + COACH_WEEK_S).sort((a, b) => a.t - b.t);
  }
  /** The driver says why: a child ran out, the road was closed. */
  say(id: string, who: string, why: string): MoRes {
    const e = this.seen.find((s) => s.id === id);
    if (!e || e.driver !== who) return coachNo("not_yours");
    if (!why.trim()) return coachNo("reason_missing");
    if (e.answer) return coachNo("answered");
    e.said = why.trim();
    return { ok: true };
  }
  /** A manager who is not the driver answers what the driver said; an answer of no needs its reason. */
  answer(id: string, who: string, accepted: boolean, why = ""): MoRes {
    const e = this.seen.find((s) => s.id === id);
    if (!e?.said || e.answer) return coachNo("nothing_said");
    if (!this.boss(who) || who === e.driver) return coachNo("not_allowed");
    if (!accepted && !why.trim()) return coachNo("reason_missing");
    e.answer = { by: who, accepted, why: why.trim() };
    return { ok: true };
  }
  tip(driver: string, tip: CoTip, by: string): MoRes {
    if (!this.boss(by) && by !== driver) return coachNo("not_allowed");
    if (!(COACH_REG.tips as readonly string[]).includes(tip) || !this.motion.people.some((p) => p.id === driver)) return coachNo("tip");
    if (this.tips.some((x) => x.driver === driver && x.tip === tip && x.t > this.now() - 4 * COACH_WEEK_S)) return coachNo("already_given");
    const id = this.id("c");
    this.tips.push({ id, driver, tip, by, t: this.now(), agreed: by === driver ? this.now() : null });
    return { ok: true, id };
  }
  agreeTip(id: string, who: string): MoRes {
    const x = this.tips.find((y) => y.id === id);
    if (!x || x.driver !== who) return coachNo("not_yours");
    x.agreed ??= this.now();
    return { ok: true };
  }
  /** The last full week before a tip was agreed beside the last full week now, for those who may see both. */
  since(id: string, who: string): { before: number | null; now: number | null } | null {
    const x = this.tips.find((y) => y.id === id);
    if (!x || x.agreed === null) return null;
    const a = this.week(x.driver, this.weekOf(x.agreed) - COACH_WEEK_S, who), b = this.weekOf(this.now()) - COACH_WEEK_S, c = b > this.weekOf(x.agreed) - COACH_WEEK_S ? this.week(x.driver, b, who) : null;
    if (a === null || a === "driver_first" || c === "driver_first") return null;
    return { before: a.score, now: c?.score ?? null };
  }
  /** The whole team's week: only from five drivers with a figure, and never who is who. */
  team(from: number, who: string): { drivers: number; score: number } | null {
    if (!this.boss(who)) return null;
    const s = [...new Set(this.motion.trips.map((t) => t.driver).filter((d): d is string => d !== null))].map((d) => this.figure(d, from).score).filter((x): x is number => x !== null);
    return s.length < COACH_REG.team_min ? null : { drivers: s.length, score: Math.floor((2 * s.reduce((a, b) => a + b, 0) + s.length) / (2 * s.length)) };
  }

  // ---- driving hours
  /** The organisation's own rule, with where it comes from. It counts once someone else approves it. */
  setRule(limits: HoLimits, source: string, by: string): MoRes {
    if (!this.boss(by)) return coachNo("not_allowed");
    if (!source.trim()) return coachNo("source_missing");
    if (!HOURS_REG.limits.every((k) => coachWhole(limits[k]))) return coachNo("limits");
    if (limits.drive_unbroken_s > limits.drive_day_s || limits.drive_day_s > 86_400 || limits.break_s >= limits.rest_s || limits.rest_s >= 86_400 || limits.drive_day_s > limits.drive_week_s || limits.drive_week_s > COACH_WEEK_S) return coachNo("limits");
    const id = this.id("r");
    this.rules.push({ id, limits: { ...limits }, source: source.trim(), by, t: this.now(), ok: null });
    return { ok: true, id };
  }
  approveRule(id: string, by: string): MoRes {
    const r = this.rules.find((x) => x.id === id);
    if (!r || r.ok) return coachNo("nothing_waiting");
    if (!this.boss(by) || by === r.by) return coachNo("someone_else");
    r.ok = { by, t: this.now() };
    return { ok: true };
  }
  /** The limits in force: the organisation's last approved rule, made stricter by the country's confirmed one. */
  limits(): HoLimits | null {
    const own = this.rules.filter((r) => r.ok).at(-1)?.limits ?? null, c = this.country();
    if (!own) return c && HOURS_REG.limits.every((k) => coachWhole(c[k])) ? { ...(c as HoLimits) } : null;
    if (!c) return { ...own };
    return Object.fromEntries(HOURS_REG.limits.map((k) => { const x = c[k]; return [k, !coachWhole(x) ? own[k] : k === "break_s" || k === "rest_s" ? Math.max(own[k], x) : Math.min(own[k], x)]; })) as HoLimits;
  }

  /** Driving of a driver in order, touching or overlapping stretches joined, with what is being driven now. */
  private drives(driver: string, open_since: number | null, at: number): [number, number][] {
    const all = this.motion.trips.filter((t) => t.driver === driver && t.start < at).map((t): [number, number] => [t.start, Math.min(t.end, at)]);
    if (open_since !== null && open_since < at) all.push([open_since, at]);
    all.sort((a, b) => a[0] - b[0]);
    const out: [number, number][] = [];
    for (const [a, b] of all) { const l = out.at(-1); if (l && a <= l[1]) l[1] = Math.max(l[1], b); else out.push([a, b]); }
    return out;
  }
  /** Other work of the driver between two times, in seconds: loading is no break and no rest. */
  private otherIn(driver: string, a: number, b: number): number { return this.extra.filter((e) => e.driver === driver && e.from < b && e.to > a).reduce((s, e) => s + Math.min(e.to, b) - Math.max(e.from, a), 0); }
  addWork(driver: string, from: number, to: number, note: string, who: string): MoRes {
    if (who !== driver) return coachNo("not_yours");
    if (!coachWhole(from) || !coachWhole(to) || to <= from || to > this.now()) return coachNo("time");
    if (!note.trim()) return coachNo("reason_missing");
    if (this.extra.some((e) => e.driver === driver && e.from < to && e.to > from)) return coachNo("time");
    this.extra.push({ driver, from, to, note: note.trim() });
    return { ok: true };
  }

  private walk(driver: string, open_since: number | null, at: number, L: HoLimits): { day: number; unbroken: number; over: HoOver[] } {
    let day = 0, unbroken = 0, last: number | null = null, oDay: HoOver | null = null, oUnbroken: HoOver | null = null, oWeek: HoOver | null = null;
    const over: HoOver[] = [], done: [number, number][] = [];
    // The first second over a limit opens a line; driving on without the break or rest that clears it makes that line longer.
    const pass = (o: HoOver | null, limit: HoLimit, had: number, a: number, b: number): HoOver | null => {
      if (o) { o.by_s += b - a; return o; }
      if (had + b - a <= L[limit]) return null;
      const n: HoOver = { limit, t: a + L[limit] - had, by_s: had + b - a - L[limit] };
      over.push(n); return n;
    };
    for (const [a, b] of this.drives(driver, open_since, at)) {
      const free = last === null ? L.rest_s : this.longest(driver, last, a);
      if (free >= L.rest_s) { day = 0; oDay = null; }
      if (free >= L.break_s) { unbroken = 0; oUnbroken = null; }
      oDay = pass(oDay, "drive_day_s", day, a, b); oUnbroken = pass(oUnbroken, "drive_unbroken_s", unbroken, a, b);
      const week = b - a + done.reduce((s, [x, y]) => s + Math.max(0, y - Math.max(x, b - COACH_WEEK_S)), 0), by_s = week - L.drive_week_s;
      if (by_s <= 0) oWeek = null; else if (oWeek) oWeek.by_s = Math.max(oWeek.by_s, by_s); else over.push(oWeek = { limit: "drive_week_s", t: b, by_s });
      day += b - a; unbroken += b - a; last = b; done.push([a, b]);
    }
    const free = last === null ? L.rest_s : this.longest(driver, last, at);
    return { day: free >= L.rest_s ? 0 : day, unbroken: free >= L.break_s ? 0 : unbroken, over };
  }
  /** The longest free stretch between two times, with the driver's other work taken out. */
  private longest(driver: string, a: number, b: number): number {
    const w = this.extra.filter((e) => e.driver === driver && e.from < b && e.to > a).sort((x, y) => x.from - y.from);
    let best = 0, from = a;
    for (const e of w) { best = Math.max(best, e.from - from); from = Math.max(from, e.to); }
    return Math.max(best, b - from);
  }
  /** Where a driver stands now. `open_since`: when the trip under way began. Nothing without a rule in force. */
  hoursNow(driver: string, who: string, open_since: number | null = null): HoNow | null {
    const L = this.limits(), at = this.now();
    if (!L || (who !== driver && !this.boss(who))) return null;
    const w = this.walk(driver, open_since, at, L), week = this.drives(driver, open_since, at).reduce((s, [a, b]) => s + Math.max(0, b - Math.max(a, at - COACH_WEEK_S)), 0);
    const left: [HoLimit, number][] = [["drive_unbroken_s", L.drive_unbroken_s - w.unbroken], ["drive_day_s", L.drive_day_s - w.day], ["drive_week_s", L.drive_week_s - week]];
    const [first, left_s] = left.reduce((x, y) => (y[1] < x[1] ? y : x));
    return { drive_day_s: w.day, drive_unbroken_s: w.unbroken, drive_week_s: week, left_s, first, state: left_s < 0 ? "over" : left_s <= HOURS_REG.soon_s ? "soon" : "ok", since: open_since };
  }
  /** Each time a limit was passed between two days, for the driver and a manager: a fact with how long, never an accusation. */
  overs(driver: string, from: number, to: number, who: string): HoOver[] | null {
    const L = this.limits();
    if (!L || (who !== driver && !this.boss(who))) return null;
    return this.walk(driver, null, this.now(), L).over.filter((o) => o.t >= from && o.t < to);
  }

  // ---- the driver's own days
  private dayStart(day: string): number | null { const t = Date.parse(`${day}T00:00:00Z`) / 1000; return /^\d{4}-\d\d-\d\d$/.test(day) && Number.isSafeInteger(t) && coachDay(t) === day ? t - this.offset_s() : null; }
  dayFigure(driver: string, day: string): { drive_s: number; other_s: number } | null {
    const a = this.dayStart(day);
    if (a === null) return null;
    const b = a + 86_400;
    return { drive_s: this.drives(driver, null, this.now()).reduce((s, [x, y]) => s + Math.max(0, Math.min(y, b) - Math.max(x, a)), 0), other_s: this.otherIn(driver, a, b) };
  }
  /** The driver confirms a finished day. A confirmed day never changes; a later difference needs a correction with its reason. */
  confirmDay(driver: string, day: string, who: string, reason = ""): MoRes {
    const f = this.dayFigure(driver, day), a = this.dayStart(day), was = this.days.filter((d) => d.driver === driver && d.day === day).at(-1);
    if (who !== driver) return coachNo("not_yours");
    if (!f || a === null) return coachNo("time");
    if (this.now() < a + 86_400) return coachNo("day_not_over");
    if (was && was.drive_s === f.drive_s && was.other_s === f.other_s) return coachNo("already_confirmed");
    if (was && !reason.trim()) return coachNo("reason_missing");
    const id = this.id("d");
    this.days.push({ id, driver, day, ...f, t: this.now(), corrects: was?.id ?? null, reason: reason.trim() });
    return { ok: true, id };
  }
}
