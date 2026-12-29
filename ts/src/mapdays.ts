/** A list of places planned over one to seven days (MAP; the leader's options, 29 December 2026): which places on which day, in which order and
 *  when, with the opening hours that are known and the time each way takes. It works on the device alone; the person sees every reason a
 *  place is left out, and only the person starts a day. Rules: catalog/map.v1.json trip_days. */
import { MAP_REG } from "./map.generated.js";
import type { MpHours } from "./maplive.js";

export interface MdyPlace { id: string; hours: readonly MpHours[] | null }
export interface MdyStop { id: string; /** Minutes of the day. */ from: number; to: number; way_s: number }
export interface MdyPlan { days: { day: number; stops: MdyStop[] }[]; left: { id: string; why: "shut" | "full" }[] }
const MDY = MAP_REG.trip_days;
/** The first minute from `at` when the place is open long enough for the whole visit; null when it is not that day. An unknown hour is no reason to leave it out. */
export function mdyOpen(h: readonly MpHours[] | null, day: number, at: number, stay: number): number | null {
  if (!h) return at; let best: number | null = null;
  for (const x of h) for (const back of [0, 1440]) { if (x.day !== (back ? (day + 6) % 7 : day)) continue; const a = x.open - back, b = x.close - back, t = Math.max(at, a); if (t + stay <= b && (best === null || t < best)) best = t; }
  return best;
}
/** Every day takes its share of what is left; next comes the place that can start soonest, and among equals the nearest way. first: the weekday of day one, 0 is Sunday. */
export function mdyPlan(places: readonly MdyPlace[], o: { days: number; first: number; stay_min: number }, way_s: (a: string, b: string) => number | null): MdyPlan {
  const left = [...places], days: MdyPlan["days"] = [];
  for (let d = 0; d < o.days; d++) {
    const day = (o.first + d) % 7, most = Math.ceil(left.length / (o.days - d)), stops: MdyStop[] = []; let t: number = MDY.from_min, last = "";
    while (stops.length < most) {
      let got: { i: number; at: number; s: number } | null = null;
      left.forEach((p, i) => { const s = last ? way_s(last, p.id) : 0; if (s === null) return; const at = mdyOpen(p.hours, day, t + Math.ceil(s / 60), o.stay_min); if (at !== null && at + o.stay_min <= MDY.to_min && (!got || at < got.at || (at === got.at && s < got.s))) got = { i, at, s }; });
      if (!got) break; const g = got as { i: number; at: number; s: number }, p = left.splice(g.i, 1)[0]!; stops.push({ id: p.id, from: g.at, to: g.at + o.stay_min, way_s: g.s }); t = g.at + o.stay_min; last = p.id;
    }
    days.push({ day, stops });
  }
  return { days, left: left.map((p) => ({ id: p.id, why: Array.from({ length: o.days }, (_, d) => (o.first + d) % 7).some((d) => mdyOpen(p.hours, d, MDY.from_min, o.stay_min) !== null) ? "full" : "shut" })) };
}
