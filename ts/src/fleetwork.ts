/** What LynkMotion's units do besides driving (section 7B; LOCATION UPDATE, master blueprint 91; rules in catalog/motion.v1.json work), on
 *  LiveMotion: which trailer was behind which truck, how much each unit is used, how long units were at a place, how much of a field was
 *  worked, the walk to the back of a bus, tanks that fall too fast, readings from on board, and a driver who pays the owner in for each
 *  day. It works on its own. Whole numbers only; times are UTC seconds, days YYYY-MM-DD, money whole minor units. */
import { MOTION } from "./motion.generated.js";
import { locDistanceMm, locInZone, locLonDiff, locZoneMoves, locZoneProblems } from "./location.js";
import type { LocKept, LocPlace, LocZone } from "./location.js";
import type { LiveMotion, MoRes } from "./motionlive.js";

const FWORK = MOTION.work, FW_DAY = 86_400;
export type FwGauge = (typeof FWORK.gauges.kinds)[number];
export interface FwPull { id: string; truck: string; trailer: string; from: number; to: number | null; by: string }
export interface FwUse { unit: string; days: number; used: number; share_bp: number; metres: number; moving_s: number; idle_s: number; hint: "hardly_used" | null }
export interface FwVisits { place: string; visits: number; total_s: number; longest_s: number; now: boolean }
export interface FwArea { field_m2: number; worked_m2: number; twice_m2: number; left_m2: number; outside_m2: number; gaps: number }
export interface FwRound { id: string; unit: string; driver: string; ended: number; closed: number | null; told: boolean }
export interface FwLevel { unit: string; t: number; ml: number; check: "fell_standing" | "fell_fast" | "rose" | null }
export interface FwLimit { unit: string; kind: FwGauge; low: number | null; high: number | null }
export interface FwPayIn { id: string; unit: string; driver: string; amount: number; currency: string; from: string; weekdays: readonly number[]; total: number | null; ended: string | null; off: { day: string; reason: string; by: string }[]; paid: { id: string; day: string; amount: number; way: "cash" | "electronic"; state: "queued" | "confirmed" | "failed"; by: string }[] }
/** One day of a driver, in whole minutes: `work` is driving and the short pauses between trips. Times are UTC seconds. */
export interface FwDayWork { day: string; from: number; to: number; work: number; drive: number; pause: number }
/** The word that says what a tank did. */
export const FW_KINDS = { fell_standing: "dv_w_fell", fell_fast: "dv_w_fast", rose: "dv_w_rose" } as const;
const fwNo = (why: string): MoRes => ({ ok: false, why }), fwInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);
const fwDay = (t: number): string => new Date(t * 1000).toISOString().slice(0, 10), fwNo2 = (d: string): number => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
const fwDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && fwDay(fwNo2(d) * FW_DAY) === d;
/** a x b / c, half up. */
const fwShare = (a: number, b: number, c: number): number => Number((2n * BigInt(a) * BigInt(b) + BigInt(c)) / (2n * BigInt(c)));

/** How often and how long units were at each place: totals only, worked from positions that are not kept here. A short stop at a red light
 *  is no visit. */
export function fwVisits(units: readonly (readonly LocKept[])[], places: readonly { place: string; zone: LocZone }[]): FwVisits[] {
  return places.map(({ place, zone }) => {
    const r: FwVisits = { place, visits: 0, total_s: 0, longest_s: 0, now: false };
    for (const kept of units) {
      const ok = kept.filter((x) => x.state === "ok"), first = ok[0], last = ok.at(-1); if (!first || !last) continue;
      const moves = locZoneMoves(kept, zone).filter((m) => m.what !== "stayed_too_long");
      // The first state is a start, not an entry: a unit that was there from the beginning counts from its first position.
      let since: number | null = moves[0] ? (moves[0].what === "left" ? first.t : null) : locInZone([last.lat, last.lon], zone) ? first.t : null;
      const put = (to: number): void => { const s = to - since!; if (s >= FWORK.visits.min_s) { r.visits++; r.total_s += s; r.longest_s = Math.max(r.longest_s, s); } since = null; };
      for (const m of moves) if (m.what === "entered") since = m.t; else if (since !== null) put(m.t);
      if (since !== null) { r.now = true; put(last.t); }
    }
    return r;
  });
}

/** How much of a field or site was worked: from where the machine was and how wide it works. Always an estimate. */
export function fwArea(kept: readonly LocKept[], field: readonly LocPlace[], width_cm: number, working: (t: number) => boolean = () => true): FwArea | { why: string } {
  const A = FWORK.area, zone: LocZone = { shape: "polygon", points: field };
  if (locZoneProblems(zone).length) return { why: "field" };
  if (!fwInt(width_cm) || width_cm < A.width_cm[0]! || width_cm > A.width_cm[1]!) return { why: "width" };
  const o = field[0]!, up = locDistanceMm(o, [o[0] + 10_000, o[1]]), side = locDistanceMm(o, [o[0], o[1] + 10_000]);      // millimetres in 10,000 micro-degrees here
  const xy = (p: LocPlace): [number, number] => [Math.round(locLonDiff(o[1], p[1]) * side / 10_000), Math.round((p[0] - o[0]) * up / 10_000)];
  const pts = field.map(xy), pad = width_cm * 5, x0 = Math.min(...pts.map((p) => p[0])) - pad, y0 = Math.min(...pts.map((p) => p[1])) - pad, c = A.cell_mm;
  const nx = Math.ceil((Math.max(...pts.map((p) => p[0])) + pad - x0) / c), ny = Math.ceil((Math.max(...pts.map((p) => p[1])) + pad - y0) / c);
  if (nx * ny > A.cells_max) return { why: "too_big" };
  const last = new Float64Array(nx * ny).fill(-1), times = new Uint8Array(nx * ny), half = width_cm * 5;
  const mark = (a: [number, number], b: [number, number], t0: number, t1: number): void => {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
    const xa = Math.max(0, Math.floor((Math.min(a[0], b[0]) - half - x0) / c)), xb = Math.min(nx - 1, Math.floor((Math.max(a[0], b[0]) + half - x0) / c));
    const ya = Math.max(0, Math.floor((Math.min(a[1], b[1]) - half - y0) / c)), yb = Math.min(ny - 1, Math.floor((Math.max(a[1], b[1]) + half - y0) / c));
    for (let j = ya; j <= yb; j++) for (let i = xa; i <= xb; i++) {
      const px = x0 + i * c + c / 2 - a[0], py = y0 + j * c + c / 2 - a[1], along = len ? (px * dx + py * dy) / len : 0;
      if (along < 0 || along > 1) continue;                                                          // the tool works across its way, not in a circle around it
      const off = len ? Math.abs(px * dy - py * dx) / Math.sqrt(len) : 0; if (off > half) continue;
      const k = j * nx + i, t = t0 + (t1 - t0) * along;
      if (last[k]! < 0 || t - last[k]! > A.again_s) times[k] = Math.min(2, times[k]! + 1);
      last[k] = t;
    }
  };
  const ok = kept.filter((x) => x.state === "ok"); let gaps = 0;
  for (let i = 1; i < ok.length; i++) {
    const p = ok[i - 1]!, q = ok[i]!; if (!working(p.t) || !working(q.t)) continue;
    if (q.t - p.t > A.join_s) { gaps++; continue; }                                                  // nobody knows what happened in between
    if (p.lat !== q.lat || p.lon !== q.lon) mark(xy([p.lat, p.lon]), xy([q.lat, q.lon]), p.t, q.t);
  }
  const inside = (x: number, y: number): boolean => { let r = false; for (let i = 0; i < pts.length; i++) { const [xa, ya] = pts[i]!, [xb, yb] = pts[(i + 1) % pts.length]!; if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) r = !r; } return r; };
  const n = { field: 0, worked: 0, twice: 0, outside: 0 };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = times[j * nx + i]!, there = inside(x0 + i * c + c / 2, y0 + j * c + c / 2);
    if (there) { n.field++; if (v) n.worked++; if (v > 1) n.twice++; } else if (v) n.outside++;
  }
  const m2 = (cells: number): number => fwShare(cells, c * c, 1_000_000);
  return { field_m2: m2(n.field), worked_m2: m2(n.worked), twice_m2: m2(n.twice), left_m2: m2(n.field - n.worked), outside_m2: m2(n.outside), gaps };
}

export class LiveFleetWork {
  pulls: FwPull[] = []; rounds: FwRound[] = []; levels: FwLevel[] = []; limits: FwLimit[] = []; payIns: FwPayIn[] = [];
  readings: { unit: string; kind: FwGauge; t: number; value: number; told: number | null }[] = [];
  /** The code fixed at the back of each bus, kept only as its print. */
  private codes = new Map<string, string>(); private n = 0;
  constructor(public M: LiveMotion, private print: (code: string) => string, public tell: (what: "seats_unchecked" | "level" | "gauge", unit: string, more: string) => void = () => undefined) {}
  private id(p: string): string { return `${p}${++this.n}`; }
  private may(who: string, roles: readonly string[]): boolean { const r = this.M.people.find((p) => p.id === who)?.role; return !!r && roles.includes(r); }
  private bad(by: string, unit: string, roles: readonly string[] = MOTION.roles.manage): string | null { return !this.may(by, roles) ? "not_allowed" : this.M.unit(unit) ? null : "no_unit"; }

  // ---- trailers ----
  couple(truck: string, trailer: string, by: string, t = this.M.now()): MoRes {
    const w = this.bad(by, truck, MOTION.roles.record) ?? this.bad(by, trailer, MOTION.roles.record); if (w) return fwNo(w);
    if (truck === trailer) return fwNo("coupled");
    if (this.puller(trailer, t) !== null) return fwNo("coupled");
    if (t > this.M.now() || this.pulls.some((p) => p.trailer === trailer && (p.to ?? Infinity) > t)) return fwNo("time");
    if (this.above(truck, t).includes(trailer)) return fwNo("circle");
    const id = this.id("p"); this.pulls.push({ id, truck, trailer, from: t, to: null, by }); return { ok: true, id };
  }
  uncouple(trailer: string, by: string, t = this.M.now()): MoRes {
    const p = this.pulls.find((x) => x.trailer === trailer && x.to === null), w = this.bad(by, trailer, MOTION.roles.record);
    if (w) return fwNo(w); if (!p) return fwNo("not_coupled"); if (t < p.from || t > this.M.now()) return fwNo("time");
    p.to = t; return { ok: true };
  }
  /** Which unit pulled a trailer at a moment; a second trailer may hang behind the first. */
  puller(trailer: string, t = this.M.now()): string | null { return this.pulls.find((p) => p.trailer === trailer && p.from <= t && (p.to === null || p.to > t))?.truck ?? null; }
  behind(truck: string, t = this.M.now()): string[] { return this.pulls.filter((p) => p.truck === truck && p.from <= t && (p.to === null || p.to > t)).map((p) => p.trailer); }
  private above(unit: string, t: number): string[] { const out: string[] = []; for (let u: string | null = unit; u !== null && !out.includes(u); u = this.puller(u, t)) out.push(u); return out; }
  /** A trailer's distance: the trips of whatever pulled it, only the part while it was coupled. */
  pulled(trailer: string, from: number, to: number): { metres: number; by: { truck: string; metres: number }[] } {
    const by = new Map<string, number>();
    for (const p of this.pulls.filter((x) => x.trailer === trailer)) {
      const a = Math.max(from, p.from), b = Math.min(to, p.to ?? to), m = this.distance(p.truck, a, b); if (m) by.set(p.truck, (by.get(p.truck) ?? 0) + m);
    }
    const list = [...by].map(([truck, metres]) => ({ truck, metres })); return { metres: list.reduce((s, x) => s + x.metres, 0), by: list };
  }
  private distance(unit: string, a: number, b: number): number {
    if (b <= a) return 0;
    const own = this.M.trips.filter((t) => t.unit === unit && t.end > a && t.start < b).reduce((s, t) => s + (t.start >= a && t.end <= b ? t.distance_m : fwShare(t.distance_m, Math.min(b, t.end) - Math.max(a, t.start), Math.max(1, t.duration_s))), 0);
    return own || (this.pulls.some((p) => p.trailer === unit) ? this.pulled(unit, a, b).metres : 0);         // a trailer that pulls a trailer
  }

  // ---- how much each unit is used ----
  /** Days are UTC days from `from` to `to`, both counted. A unit that joined later is judged only from its own first day. */
  use(from: string, to: string, by: string): FwUse[] | null {
    if (!this.may(by, MOTION.roles.manage) || !fwDayOk(from) || !fwDayOk(to) || from > to) return null;
    return this.M.units.map((u) => {
const first = this.M.trips.reduce((m, t) => (t.unit === u.id ? Math.min(m, t.start) : m), u.reading_t), start = Math.max(fwNo2(from), fwNo2(fwDay(first))) * FW_DAY, end = (fwNo2(to) + 1) * FW_DAY;
      const days = Math.max(0, Math.round((end - start) / FW_DAY)), trips = this.M.trips.filter((t) => t.unit === u.id && t.end > start && t.start < end), used = new Set<number>();
      for (const t of trips) for (let d = Math.floor(Math.max(t.start, start) / FW_DAY); d * FW_DAY < Math.min(t.end, end); d++) used.add(d);
      const share_bp = days ? fwShare(used.size, 10_000, days) : 0;
      return { unit: u.id, days, used: used.size, share_bp, metres: this.distance(u.id, start, end), moving_s: trips.reduce((s, t) => s + t.duration_s - t.stopped_s, 0), idle_s: trips.reduce((s, t) => s + t.idle_s, 0), hint: days >= FWORK.use.min_days && share_bp < FWORK.use.hardly_bp && !this.pulls.some((p) => p.trailer === u.id) ? "hardly_used" as const : null };
    }).sort((x, y) => x.share_bp - y.share_bp || (x.unit < y.unit ? -1 : 1));
  }

  // ---- a driver's working hours, from the trips ----
  /** The days of a week from `from` (UTC seconds of its first midnight there), worked from business trips. `unsaid` trips have no purpose
   *  yet and are not counted. Two vehicles at one time count once, and a trip over midnight is shared between its days. */
  workDays(driver: string, from: number, offset_s: number, who: string): { days: FwDayWork[]; unsaid: number } | null {
    if (who !== driver && !this.may(who, MOTION.roles.manage)) return null;
    const to = from + 7 * FW_DAY, mine = this.M.trips.filter((t) => t.driver === driver && t.end > from && t.start < to), J = FWORK.day.join_s;
    const spans = mine.filter((t) => t.purpose === "business").map((t) => [t.start, t.end] as [number, number]).sort((a, b) => a[0] - b[0]);
    const union = (join: number): [number, number][] => { const r: [number, number][] = []; for (const [a, b] of spans) { const l = r.at(-1); if (l && a - l[1] <= join) l[1] = Math.max(l[1], b); else r.push([a, b]); } return r; };
    const drives = union(0), blocks = union(J), days: FwDayWork[] = [];
    const inside = (list: [number, number][], a: number, b: number): [number, number][] => list.map(([x, y]) => [Math.max(a, x), Math.min(b, y)] as [number, number]).filter(([x, y]) => y > x), sum = (list: [number, number][]): number => list.reduce((s, [x, y]) => s + y - x, 0);
    for (let a = from; a < to; a += FW_DAY) {
      const w = inside(blocks, a, a + FW_DAY); if (!w.length) continue;
      const work = sum(w), first = w[0]![0], last = w.at(-1)![1];
      days.push({ day: fwDay(a + offset_s), from: first, to: last, work: fwShare(work, 1, 60), drive: fwShare(sum(inside(drives, a, a + FW_DAY)), 1, 60), pause: fwShare(last - first - work, 1, 60) });
    }
    return { days, unsaid: mine.filter((t) => t.purpose === null).length };
  }

  // ---- the walk to the back of the bus ----
  setCode(unit: string, code: string, by: string): MoRes { const w = this.bad(by, unit); if (w) return fwNo(w); if (code.trim().length < FWORK.seats.code_min) return fwNo("code"); this.codes.set(unit, this.print(code.trim())); return { ok: true }; }
  /** The driver ends the round. It closes only with the code from the back. */
  endRound(unit: string, driver: string): MoRes {
    const w = this.bad(driver, unit, MOTION.roles.record); if (w) return fwNo(w); if (!this.codes.has(unit)) return fwNo("no_code");
    if (this.rounds.some((r) => r.unit === unit && r.closed === null)) return fwNo("still_open");
    const id = this.id("r"); this.rounds.push({ id, unit, driver, ended: this.M.now(), closed: null, told: false }); return { ok: true, id };
  }
  readBack(round: string, code: string): MoRes {
    const r = this.rounds.find((x) => x.id === round); if (!r) return fwNo("no_round"); if (r.closed !== null) return { ok: true };
    if (this.codes.get(r.unit) !== this.print(code.trim())) return fwNo("other_code");
    r.closed = this.M.now(); return { ok: true };
  }

  // ---- tanks ----
  /** A reading of the tank's own sensor. What fell while the unit stood, or faster than it can use, is a Please check. */
  level(unit: string, ml: number, t = this.M.now()): FwLevel | null {
    const u = this.M.unit(unit), L = FWORK.levels, was = this.levels.filter((x) => x.unit === unit).at(-1);
    if (!u || u.energy !== "liquid" || !fwInt(ml) || ml < 0 || (u.tank && ml > fwShare(u.tank, 11_000, 10_000)) || (was && t <= was.t) || t > this.M.now()) return null;
    const x: FwLevel = { unit, t, ml, check: null };
    if (was) {
      const filled = this.M.fills.filter((f) => f.unit === unit && f.t > was.t && f.t <= t).reduce((s, f) => s + f.amount, 0), fell = was.ml + filled - ml;
      const least = Math.max(L.drop_min, u.tank ? fwShare(u.tank, L.drop_bp, 10_000) : 0), metres = this.distance(unit, was.t, t), past = this.M.fills.filter((f) => f.unit === unit && f.per_100km !== null).map((f) => f.per_100km!);
      if (fell < -least) x.check = "rose";                                                            // filled up and nobody wrote it down
      else if (fell > least) {
        if (!metres) x.check = "fell_standing";
        else if (past.length >= L.min_history) { const avg = fwShare(past.reduce((a, b) => a + b, 0), 1, past.length), usual = fwShare(avg, metres, 100_000); if (fell - least > fwShare(usual, L.slack_bp, 10_000)) x.check = "fell_fast"; }
      }
      if (x.check) this.tell("level", unit, x.check);
    }
    this.levels.push(x); return x;
  }

  // ---- readings from on board ----
  /** The safe range is the owner's; a reading's unit is the sensor's own, in whole numbers. */
  setLimit(l: FwLimit, by: string): MoRes {
    const w = this.bad(by, l.unit); if (w) return fwNo(w); if (!(FWORK.gauges.kinds as readonly string[]).includes(l.kind)) return fwNo("kind");
    if ((l.low === null && l.high === null) || [l.low, l.high].some((v) => v !== null && !fwInt(v)) || (l.low !== null && l.high !== null && l.low >= l.high)) return fwNo("range");
    this.limits = [...this.limits.filter((x) => x.unit !== l.unit || x.kind !== l.kind), { ...l }]; return { ok: true };
  }
  gauge(unit: string, kind: FwGauge, value: number, t = this.M.now()): "ok" | "low" | "high" | null {
    const l = this.limits.find((x) => x.unit === unit && x.kind === kind), was = this.readings.find((x) => x.unit === unit && x.kind === kind);
    if (!l || !fwInt(value) || t > this.M.now() || (was && t <= was.t)) return null;
    const says = l.low !== null && value < l.low ? "low" : l.high !== null && value > l.high ? "high" : "ok", quiet = was?.told != null && t - was.told < FWORK.gauges.again_s;
    const told = says === "ok" ? null : quiet ? was!.told : t; if (says !== "ok" && !quiet) this.tell("gauge", unit, `${kind}:${says}`);
    this.readings = [...this.readings.filter((x) => x !== was), { unit, kind, t, value, told }]; return says;
  }
  /** What each sensor says now; one that went quiet is silent, never fine. */
  board(unit: string): { kind: FwGauge; value: number | null; says: "ok" | "low" | "high" | "silent" }[] {
    return this.limits.filter((l) => l.unit === unit).map((l) => { const r = this.readings.find((x) => x.unit === unit && x.kind === l.kind); return !r || this.M.now() - r.t > FWORK.gauges.stale_s ? { kind: l.kind, value: r?.value ?? null, says: "silent" as const } : { kind: l.kind, value: r.value, says: l.low !== null && r.value < l.low ? "low" as const : l.high !== null && r.value > l.high ? "high" as const : "ok" as const }; });
  }

  // ---- a driver who pays the owner in ----
  /** `weekdays`: 0 is Monday. `total`: what is paid in all until the vehicle is the driver's own, or null for a daily hire. */
  agreePayIn(x: { unit: string; driver: string; amount: number; currency: string; from: string; weekdays: readonly number[]; total?: number | null }, by: string): MoRes {
    const w = this.bad(by, x.unit); if (w) return fwNo(w); if (!this.M.people.some((p) => p.id === x.driver)) return fwNo("no_driver");
    if (!fwInt(x.amount) || x.amount < 1 || !/^[A-Z]{3}$/.test(x.currency) || (x.total != null && (!fwInt(x.total) || x.total < x.amount))) return fwNo("amount");
    if (!fwDayOk(x.from) || !x.weekdays.length || x.weekdays.some((d) => !fwInt(d) || d < 0 || d > 6)) return fwNo("days");
    if (this.payIns.some((p) => p.unit === x.unit && p.ended === null)) return fwNo("agreed_already");
    const id = this.id("y"); this.payIns.push({ id, unit: x.unit, driver: x.driver, amount: x.amount, currency: x.currency, from: x.from, weekdays: [...new Set(x.weekdays)].sort(), total: x.total ?? null, ended: null, off: [], paid: [] }); return { ok: true, id };
  }
  /** A day nobody pays for: the vehicle was in the workshop, the driver ill, a holiday. */
  dayOff(id: string, day: string, reason: string, by: string): MoRes {
    const p = this.payIns.find((x) => x.id === id); if (!p) return fwNo("no_agreement"); if (!this.may(by, MOTION.roles.manage)) return fwNo("not_allowed"); if (!fwDayOk(day)) return fwNo("days"); if (!reason.trim()) return fwNo("reason_missing");
    if (!p.off.some((o) => o.day === day)) p.off.push({ day, reason: reason.trim(), by }); return { ok: true };
  }
  /** Cash is written by whoever took it; any other way waits until the provider confirms it. */
  payIn(id: string, amount: number, way: "cash" | "electronic", by: string): MoRes {
    const p = this.payIns.find((x) => x.id === id); if (!p) return fwNo("no_agreement"); if (!fwInt(amount) || amount < 1) return fwNo("amount");
    if (way === "cash" ? !this.may(by, FWORK.pay_in.record) || by === p.driver : by !== p.driver && !this.may(by, FWORK.pay_in.record)) return fwNo("not_allowed");
    const k = this.id("m"); p.paid.push({ id: k, day: fwDay(this.M.now()), amount, way, state: way === "cash" ? "confirmed" : "queued", by }); return { ok: true, id: k };
  }
  /** Only the cloud calls this, with the provider's own answer. */
  provider(id: string, payment: string, ok: boolean): MoRes { const x = this.payIns.find((p) => p.id === id)?.paid.find((y) => y.id === payment); if (!x || x.way !== "electronic") return fwNo("no_payment"); if (x.state === "queued") x.state = ok ? "confirmed" : "failed"; return { ok: true }; }
  /** The same figures for the owner and the driver. `ahead` is paid for days to come. */
  payState(id: string, who: string, day = fwDay(this.M.now())): { days: number; due: number; paid: number; waiting: number; late: number; ahead: number; left: number | null; own: boolean } | null {
    const p = this.payIns.find((x) => x.id === id); if (!p || (who !== p.driver && !this.may(who, FWORK.pay_in.record))) return null;
    let days = 0; const last = p.ended !== null && p.ended < day ? p.ended : day;
    for (let d = fwNo2(p.from), i = 0; d <= fwNo2(last) && i < FWORK.pay_in.days_max; d++, i++) if (p.weekdays.includes((d + 3) % 7) && !p.off.some((o) => fwNo2(o.day) === d)) days++;      // 1 January 1970 was a Thursday
    const sum = (s: string): number => p.paid.filter((x) => x.state === s).reduce((n, x) => n + x.amount, 0), paid = sum("confirmed"), due = Math.min(days * p.amount, p.total ?? Infinity);
    return { days, due, paid, waiting: sum("queued"), late: Math.max(0, due - paid), ahead: Math.max(0, paid - due), left: p.total === null ? null : Math.max(0, p.total - paid), own: p.total !== null && paid >= p.total };
  }
  endPayIn(id: string, day: string, by: string): MoRes { const p = this.payIns.find((x) => x.id === id && x.ended === null); if (!p) return fwNo("no_agreement"); if (!this.may(by, MOTION.roles.manage)) return fwNo("not_allowed"); if (!fwDayOk(day) || day < p.from) return fwNo("days"); p.ended = day; return { ok: true }; }

  /** Every minute: a bus whose back was not looked at in time. */
  tick(): FwRound[] { const now = this.M.now(), late = this.rounds.filter((r) => r.closed === null && !r.told && now - r.ended >= FWORK.seats.late_s); for (const r of late) { r.told = true; this.tell("seats_unchecked", r.unit, r.id); } return late; }
}
