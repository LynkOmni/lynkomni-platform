/** LynkMap learns from finished trips how long a way really takes (MAP 45, 46 and 58): by the hour and by the kind of day at the place (a
 *  working day, the weekend, a public holiday, a market day), so it can say the best time to leave; and how long people usually wait at a
 *  border, a port, an airport or a weighbridge. Nothing is said from too few trips, and a wait only from enough different vehicles.
 *  A person's own trips are kept only after they asked for it, only on their device. Everything said is "usually", never a promise.
 *  Rules: catalog/map.v1.json times. Words: web/map (mp_w_). */
import { MAP_REG } from "./map.generated.js";
import type { LocPlace } from "./location.js";

export type MtDay = "work" | "weekend" | "holiday" | "market";
/** One finished trip: which way, the minute of the day it left by the clock of the place, the kind of day, and how long it took in parts of
 *  ten thousand of what was planned. */
export interface MtTrip { way: string; min: number; day: MtDay; bp: number }
export interface MtUsual { bp: number; trips: number }
export interface MtWait { place: string; vehicle: string; t: number; s: number }
const MT_R = MAP_REG.times, MT_DAY_MIN = 1440;

const mtMiddle = (x: readonly number[]): number => { const s = [...x].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2]! : Math.round((s[n / 2 - 1]! + s[n / 2]!) / 2); };
/** The same way for everybody who starts and ends near the same places, by the same way of travelling. */
export function mtWay(from: LocPlace, to: LocPlace, mode: string): string { const c = (p: LocPlace): string => `${Math.round(p[0] / MT_R.near_udeg)},${Math.round(p[1] / MT_R.near_udeg)}`; return `${c(from)}>${c(to)}/${mode}`; }
/** The kind of day at a place; what the person knows (a market day) comes first. weekday: 1 is Monday. */
export function mtDay(x: { market?: boolean; holiday: boolean; weekday: number; weekend: readonly number[] }): MtDay { return x.market ? "market" : x.holiday ? "holiday" : x.weekend.includes(x.weekday) ? "weekend" : "work"; }

export class LiveTimes {
  trips: MtTrip[] = []; waits: MtWait[] = [];
  /** Trips that cannot be true (no time at all, or far too long) are not kept: a person who stopped for lunch teaches nothing about the road. */
  finished(x: { way: string; min: number; day: MtDay; took_s: number; planned_s: number }): boolean {
    if (!(x.planned_s > 0) || !(x.took_s > 0)) return false; const bp = Math.round((x.took_s * 10_000) / x.planned_s); if (bp < MT_R.least_bp || bp > MT_R.most_bp) return false;
    this.trips.push({ way: x.way, min: ((x.min % MT_DAY_MIN) + MT_DAY_MIN) % MT_DAY_MIN, day: x.day, bp }); if (this.trips.length > MT_R.keep) this.trips.shift(); return true;
  }
  /** How many finished trips there are on this way on days of this kind. */
  count(way: string, day: MtDay): number { return this.trips.filter((t) => t.way === way && t.day === day).length; }
  /** Around this minute on a day of this kind; null when too few trips know it. */
  usual(way: string, day: MtDay, min: number): MtUsual | null {
    const m = ((min % MT_DAY_MIN) + MT_DAY_MIN) % MT_DAY_MIN, near = this.trips.filter((t) => { const d = Math.abs(t.min - m); return t.way === way && t.day === day && Math.min(d, MT_DAY_MIN - d) <= MT_R.band_min; });
    return near.length >= MT_R.min_trips ? { bp: mtMiddle(near.map((t) => t.bp)), trips: near.length } : null;
  }
  /** The quietest time to leave from now on, today and at most some hours ahead. best is null when leaving now is as good, or when not known. */
  best(way: string, day: MtDay, now_min: number, planned_s: number): { now: { s: number; trips: number } | null; best: { in_min: number; s: number; trips: number } | null } {
    const s = (u: MtUsual): number => Math.round((planned_s * u.bp) / 10_000), u = this.usual(way, day, now_min), now = u && { s: s(u), trips: u.trips }; let best: { in_min: number; s: number; trips: number } | null = null;
    const first = MT_R.step_min - (now_min % MT_R.step_min);
    for (let d = first; d <= MT_R.ahead_min && now_min + d < MT_DAY_MIN; d += MT_R.step_min) { const x = this.usual(way, day, now_min + d); if (x && (!best || s(x) < best.s)) best = { in_min: d, s: s(x), trips: x.trips }; }
    if (best && now && (now.s - best.s < MT_R.worth_s || best.s * 10_000 > now.s * (10_000 - MT_R.worth_bp))) best = null;
    return { now, best };
  }
  waited(x: MtWait): boolean { if (!(x.s >= 0) || x.s > MT_R.wait_max_s) return false; this.waits.push(x); if (this.waits.length > MT_R.keep) this.waits.shift(); return true; }
  /** The usual wait at a place now: only from enough different vehicles in the last day, each counted once with its newest wait. */
  wait(place: string, now: number): { s: number; vehicles: number } | null {
    const by = new Map<string, MtWait>(); for (const w of this.waits) if (w.place === place && w.t <= now && now - w.t < MT_R.wait_window_s && (by.get(w.vehicle)?.t ?? -1) <= w.t) by.set(w.vehicle, w);
    return by.size >= MT_R.min_vehicles ? { s: mtMiddle([...by.values()].map((w) => w.s)), vehicles: by.size } : null;
  }
  forget(): void { this.trips = []; }
}
