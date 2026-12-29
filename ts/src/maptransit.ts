/** Public transport with a timetable (MAP; the leader's options, 29 December 2026): the ways from door to door by bus, train and on foot,
 *  the quickest, the one with the fewest changes and the one with the least walking, without steps when that is needed, the last way that
 *  is there in time, what leaves next from a stop, and how full a line is, told only by five riders or more. Everything is worked out on
 *  the device from the timetable file of the transport company; nothing is guessed where a timetable is missing or its day is over.
 *  Rules: catalog/map.v1.json timetable. Words: web/map (mp_tt_). */
import { MAP_REG } from "./map.generated.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

const MTT = MAP_REG.timetable;
export type MtrWish = (typeof MTT.wishes)[number];
export interface MtrStop { id: string; name: string; at: LocPlace; /** No steps from the street to the vehicle; left out, it is not known. */ step_free?: boolean }
export interface MtrLine { id: string; name: string; kind: "bus" | "train" | "tram" | "ferry"; fare?: number; currency?: string }
/** One run of a line. at[i]: seconds after midnight at stops[i]; more than 86,400 is after midnight. days: 0 is Sunday. late_s: from the company, live. */
export interface MtrTrip { id: string; line: string; stops: readonly string[]; at: readonly number[]; days: readonly number[]; late_s?: number }
export interface MtrTable { source: string; until: string; stops: readonly MtrStop[]; lines: readonly MtrLine[]; trips: readonly MtrTrip[] }
export type MtrLeg = { walk: true; to: string | null; m: number; s: number } | { walk: false; line: string; trip: string; from: string; to: string; dep: number; arr: number; stops: number; toward: string; late_s: number };
export interface MtrWay { legs: MtrLeg[]; go: number; there: number; changes: number; walk_m: number; fare: { minor: number; currency: string } | null; why: MtrWish[] }

/** The seconds a person walks so far: straight lines are lengthened, because streets are never straight. */
const mtrWalk = (m: number, slow: boolean): { m: number; s: number } => { const x = Math.round((m * MTT.detour_bp) / 10_000); return { m: x, s: Math.ceil((x * 1000) / (slow ? MTT.walk_slow_mms : MTT.walk_mms)) }; };
/** A timetable speaks only for its own days. date: the day there, as 2026-12-29. */
export const mtrHolds = (T: MtrTable | null, date: string): T is MtrTable => !!T && date <= T.until;

interface Mark { at: number; walk: number; by: { from: string | null; leg: MtrLeg } | null; prev: Mark | null }
/** All good ways from one place to another, leaving at or after `t` (seconds after midnight there) on this weekday. */
export function mtrWays(T: MtrTable, from: LocPlace, to: LocPlace, t: number, weekday: number, o: { step_free?: boolean; most_walk_m?: number } = {}): MtrWay[] {
  const most = o.most_walk_m ?? MTT.walk_most_m, slow = !!o.step_free, ok = T.stops.filter((s) => !slow || s.step_free === true), S = new Map(ok.map((s) => [s.id, s])), line = new Map(T.lines.map((l) => [l.id, l]));
  const near = (p: LocPlace): { s: MtrStop; m: number; sec: number }[] => ok.flatMap((s) => { const w = mtrWalk(locDistanceM(p, s.at), slow); return w.m <= most ? [{ s, m: w.m, sec: w.s }] : []; });
  // trips of today, and those of yesterday that run past midnight
  const runs = T.trips.flatMap((x) => { const late = x.late_s ?? 0, out: { x: MtrTrip; at: number[] }[] = []; if (x.days.includes(weekday)) out.push({ x, at: x.at.map((a) => a + late) }); if (x.days.includes((weekday + 6) % 7) && x.at[x.at.length - 1]! > 86_400) out.push({ x, at: x.at.map((a) => a + late - 86_400) }); return out; });
  let round = new Map<string, Mark>(); for (const n of near(from)) round.set(n.s.id, { at: t + n.sec, walk: n.m, by: { from: null, leg: { walk: true, to: n.s.id, m: n.m, s: n.sec } }, prev: null });
  const best = new Map([...round].map(([k, m]) => [k, m.at])), ends = new Map(near(to).map((n) => [n.s.id, n])), out: MtrWay[] = [];
  const direct = mtrWalk(locDistanceM(from, to), slow); if (direct.m <= most) out.push({ legs: [{ walk: true, to: null, m: direct.m, s: direct.s }], go: t, there: t + direct.s, changes: 0, walk_m: direct.m, fare: null, why: [] });
  for (let k = 0; k <= MTT.changes_most; k++) {
    const next = new Map<string, Mark>();
    for (const r of runs) {
      let on: { i: number; m: Mark } | null = null;
      r.x.stops.forEach((id, i) => {
        if (on && S.has(id)) { const a = r.at[i]!; if (a < (best.get(id) ?? Infinity) && a < (next.get(id)?.at ?? Infinity)) next.set(id, { at: a, walk: on.m.walk, prev: on.m, by: { from: r.x.stops[on.i]!, leg: { walk: false, line: r.x.line, trip: r.x.id, from: r.x.stops[on.i]!, to: id, dep: r.at[on.i]!, arr: a, stops: i - on.i, toward: r.x.stops[r.x.stops.length - 1]!, late_s: r.x.late_s ?? 0 } } }); }
        const m = round.get(id); if (!on && m && r.at[i]! >= m.at + (k ? MTT.change_s : 0)) on = { i, m };
      });
    }
    for (const [id, m] of next) { best.set(id, Math.min(best.get(id) ?? Infinity, m.at)); const e = ends.get(id); if (e) out.push(mtrWay(m, { walk: true, to: null, m: e.m, s: e.sec }, line)); }
    // walk from one stop to another that is close
    for (const [id, m] of [...next]) for (const s of ok) { if (s.id === id) continue; const w = mtrWalk(locDistanceM(S.get(id)!.at, s.at), slow); if (w.m > MTT.between_m || m.at + w.s >= (best.get(s.id) ?? Infinity)) continue; best.set(s.id, m.at + w.s); next.set(s.id, { at: m.at + w.s, walk: m.walk + w.m, prev: m, by: { from: id, leg: { walk: true, to: s.id, m: w.m, s: w.s } } }); }
    if (!next.size) break; round = next;
  }
  // nobody waits at the stop for what could be waited for at home: the first walk begins just in time
  for (const w of out) { const ride = w.legs.findIndex((l) => !l.walk); if (ride === 1) { const f = w.legs[0] as { s: number }, r = w.legs[1] as { dep: number }; w.go = r.dep - f.s; } else if (ride === 0) w.go = (w.legs[0] as { dep: number }).dep; }
  return out.filter((w, i) => !out.some((x, j) => j !== i && x.there <= w.there && x.changes <= w.changes && x.walk_m <= w.walk_m && x.go >= w.go && (x.there < w.there || x.changes < w.changes || x.walk_m < w.walk_m || x.go > w.go || j < i)));
}
function mtrWay(m: Mark, last: MtrLeg, line: ReadonlyMap<string, MtrLine>): MtrWay {
  const legs: MtrLeg[] = [last]; for (let x: Mark | null = m; x?.by; x = x.prev) legs.unshift(x.by.leg); const all = legs.filter((l) => !(l.walk && l.m === 0)), rides = all.filter((l) => !l.walk) as Extract<MtrLeg, { walk: false }>[], paid = rides.map((r) => line.get(r.line)), cur = paid[0]?.currency;
  return { legs: all, go: 0, there: m.at + (last as { s: number }).s, changes: Math.max(0, rides.length - 1), walk_m: all.reduce((s, l) => s + (l.walk ? l.m : 0), 0), fare: cur && paid.every((p) => p?.fare !== undefined && p.currency === cur) ? { minor: paid.reduce((s, p) => s + p!.fare!, 0), currency: cur } : null, why: [] };
}
/** One way for each wish, each said once: the quickest, the fewest changes, the least walking. */
export function mtrBest(T: MtrTable, from: LocPlace, to: LocPlace, t: number, weekday: number, o: { step_free?: boolean } = {}): MtrWay[] {
  const all = MTT.walk_steps_m.flatMap((m) => mtrWays(T, from, to, t, weekday, { ...o, most_walk_m: m })).filter((w) => w.legs.some((l) => !l.walk)); if (!all.length) return [];
  const pick: Record<MtrWish, MtrWay> = { quick: [...all].sort((a, b) => a.there - b.there || b.go - a.go || a.changes - b.changes)[0]!, few_changes: [...all].sort((a, b) => a.changes - b.changes || a.there - b.there)[0]!, little_walk: [...all].sort((a, b) => a.walk_m - b.walk_m || a.there - b.there)[0]! }, out: MtrWay[] = [], key = (w: MtrWay): string => w.legs.map((l) => (l.walk ? "w" : `${l.trip}/${l.from}/${l.to}`)).join();
  for (const k of MTT.wishes) { const w = pick[k], had = out.find((x) => key(x) === key(w)); if (had) had.why.push(k); else out.push({ ...w, why: [k] }); } return out;
}
/** The way that leaves last and is still there in time; null when none is. */
export function mtrBy(T: MtrTable, from: LocPlace, to: LocPlace, by: number, weekday: number, o: { step_free?: boolean } = {}): MtrWay | null {
  let best: MtrWay | null = null; for (let t = Math.max(0, by - MTT.look_back_s); t <= by; t += MTT.look_step_s) for (const w of mtrWays(T, from, to, t, weekday, o)) if (w.there <= by && w.legs.some((l) => !l.walk) && (!best || w.go > best.go || (w.go === best.go && w.changes < best.changes))) best = w; return best;
}
export interface MtrNext { line: string; toward: string; at: number; late_s: number; trip: string }
/** What leaves next from a stop, the first one first. The last stop of a trip is no departure. */
export function mtrNext(T: MtrTable, stop: string, t: number, weekday: number, most: number = MTT.next_most): MtrNext[] {
  return T.trips.flatMap((x) => { const i = x.stops.indexOf(stop); if (i < 0 || i === x.stops.length - 1) return []; const late = x.late_s ?? 0, toward = x.stops[x.stops.length - 1]!, one = (d: number, at: number): MtrNext[] => (x.days.includes((weekday + d + 7) % 7) && at >= t ? [{ line: x.line, toward, at, late_s: late, trip: x.id }] : []); return [...one(0, x.at[i]! + late), ...one(-1, x.at[i]! + late - 86_400)]; }).sort((a, b) => a.at - b.at || (a.trip < b.trip ? -1 : 1)).slice(0, most);
}

export type MtrFull = (typeof MTT.full)[number];
/** How full a line is, from riders on it now: the middle answer of five or more different people in the last half hour, never fewer. */
export class MtrRiders {
  private said: { line: string; full: MtrFull; by: string; t: number }[] = [];
  tell(line: string, full: MtrFull, by: string, t: number): void { this.said = [...this.said.filter((x) => !(x.line === line && x.by === by) && t - x.t < MTT.full_s), { line, full, by, t }]; }
  full(line: string, t: number): { full: MtrFull; riders: number } | null { const on = this.said.filter((x) => x.line === line && t - x.t < MTT.full_s && x.t <= t).map((x) => MTT.full.indexOf(x.full)).sort((a, b) => a - b); return on.length >= MTT.riders_from ? { full: MTT.full[on[on.length >> 1]!]!, riders: on.length } : null; }
}
