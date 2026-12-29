/** Live traffic (MAP): how fast people really drive on a road now, learned from vehicles that chose to share their speed. A pass is only the
 *  road, its direction, the kind of vehicle, a name that changes every trip and the speed: never a person and never a position. Nothing is said before enough
 *  different vehicles passed in the last minutes, and what traffic is now is never used for a road reached much later. Traffic only ever
 *  makes a planned time longer; a fast driver never makes it shorter. Rules: catalog/map.v1.json learn and traffic. */
import { MAP_REG } from "./map.generated.js";
import type { LocPlace } from "./location.js";
import type { MpMode, MpNet, MpRoute } from "./mapnet.js";

/** Speeds of a road now. Nothing is said before enough different vehicles passed; each counts once. */
export function mpFlow(passes: readonly { road: string; vehicle: string; t: number; mms: number }[], road: string, now: number): { mms: number; vehicles: number; age_s: number } | null {
  const per = new Map<string, { t: number; mms: number }>();
  for (const p of passes) if (p.road === road && p.t <= now && now - p.t < MAP_REG.learn.speed_window_s && (!per.has(p.vehicle) || per.get(p.vehicle)!.t < p.t)) per.set(p.vehicle, p);
  if (per.size < MAP_REG.learn.min_vehicles) return null;
  const s = [...per.values()].map((x) => x.mms).sort((a, b) => a - b);
  return { mms: s[s.length >> 1]!, vehicles: per.size, age_s: now - Math.max(...[...per.values()].map((x) => x.t)) };
}

export type MtfLevel = "flowing" | "slow" | "heavy";
export interface MtfPass { road: string; vehicle: string; t: number; mms: number }
export interface MtfLine { pts: readonly LocPlace[]; level: MtfLevel; road: string }
/** People on foot are in no traffic. A motorbike goes between cars, so the two never teach each other. */
export function mtfGroup(mode: string): string | null { for (const [g, modes] of Object.entries(MAP_REG.traffic.groups)) if ((modes as readonly string[]).includes(mode)) return g; return null; }
/** A road in one direction for one kind of vehicle. */
export const mtfWay = (road: string, on: boolean, group: string): string => `${road}${on ? ">" : "<"}${group}`;
export function mtfLevel(mms: number, usual: number): MtfLevel { const bp = Math.floor((mms * 10_000) / Math.max(1, usual)); return bp < MAP_REG.traffic.heavy_below_bp ? "heavy" : bp < MAP_REG.traffic.slow_below_bp ? "slow" : "flowing"; }

export class LiveTraffic {
  private passes = new Map<string, MtfPass[]>();
  /** False for a pass that cannot be true. Old passes are dropped as new ones come. */
  pass(road: string, on: boolean, mode: string, vehicle: string, mms: number, t: number): boolean {
    const g = mtfGroup(mode); if (!g || !vehicle || !Number.isSafeInteger(mms) || mms <= 0 || mms > MAP_REG.traffic.most_mms) return false;
    const k = mtfWay(road, on, g), l = (this.passes.get(k) ?? []).filter((p) => t - p.t < MAP_REG.learn.speed_window_s); l.push({ road: k, vehicle, t, mms }); this.passes.set(k, l); return true;
  }
  now(road: string, on: boolean, mode: string, t: number): { mms: number; vehicles: number; age_s: number } | null { const g = mtfGroup(mode), k = g && mtfWay(road, on, g); return k && this.passes.has(k) ? mpFlow(this.passes.get(k)!, k, t) : null; }
  /** For the route: the speed on this piece when it is reached, or null when nobody can say. */
  ask(mode: string, t: number): (road: string, on: boolean, after_ms: number) => number | null {
    const kept = new Map<string, number | null>();
    return (road, on, after_ms) => { if (after_ms > MAP_REG.traffic.ahead_s * 1000) return null; const k = `${road}${on}`; if (!kept.has(k)) kept.set(k, this.now(road, on, mode, t)?.mms ?? null); return kept.get(k)!; };
  }
  /** The roads with news, to be drawn: the slower direction of each. */
  lines(net: MpNet, mode: MpMode, t: number): MtfLine[] {
    const out: MtfLine[] = [], rank: Record<MtfLevel, number> = { flowing: 0, slow: 1, heavy: 2 };
    for (const road of new Set([...this.passes.keys()].map((k) => k.slice(0, k.search(/[<>][^<>]*$/))))) {
      let worst: MtfLevel | null = null;
      for (const on of [true, false]) { const f = this.now(road, on, mode, t), usual = f ? net.pace(road, on, mode) : 0; if (!f || !usual) continue; const l = mtfLevel(f.mms, usual); if (!worst || rank[l] > rank[worst]) worst = l; }
      if (worst) out.push({ road, level: worst, pts: net.along(road) });
    }
    return out.sort((a, b) => rank[a.level] - rank[b.level]);
  }
}
/** A trip that teaches: every road driven from end to end with a good position gives one pass, with a name made for this trip alone. */
export class MtfTeacher {
  private route: MpRoute | null = null; private leg = 0; private ends: number[] = []; private since: number | null = null;
  constructor(private name: string, private mode: MpMode, private to: (road: string, on: boolean, mode: MpMode, vehicle: string, mms: number, t: number) => void) {}
  /** m: how far along the route; sure: the position is a real one, not an estimate. */
  at(net: MpNet, route: MpRoute, m: number, t: number, sure: boolean): void {
    if (route !== this.route) { this.route = route; let s = 0; this.ends = route.legs.map((l) => (s += l.m)); this.leg = Math.max(0, this.ends.findIndex((e) => e > m)); this.since = null; if (m === 0 && sure) this.since = t; return; }
    if (!sure) this.since = null;
    while (this.leg < this.ends.length && m >= this.ends[this.leg]!) {
      const l = route.legs[this.leg]!, whole = m < (this.ends[this.leg + 1] ?? Infinity), took = this.since === null ? 0 : t - this.since; this.leg++;
      if (whole && took > 0 && l.m >= MAP_REG.traffic.least_m) this.to(l.road, net.roads.get(l.road)!.a === l.from, this.mode, this.name, Math.round((l.m * 1000) / took), t);
      this.since = whole && sure ? t : null;
    }
  }
}
/** Sample vehicles on a map's larger roads, always the same ones; every screen that uses them says Sample. */
export function mtfSample(net: MpNet, t: number, kinds: readonly string[] = ["trunk", "main", "secondary"]): LiveTraffic {
  const L = new LiveTraffic(), seen = new Map<string, number>();
  for (const r of net.roads.values()) { if (!kinds.includes(r.kind)) continue; const usual = net.pace(r.id, true, "car"), name = r.name ?? r.id, n = seen.get(name) ?? seen.set(name, seen.size).get(name)!, share = [5_500, 9_500, 2_600, 8_800, 6_200, 9_000][n % 6]!; if (!usual) continue; for (let v = 0; v < MAP_REG.learn.min_vehicles + 1; v++) L.pass(r.id, true, "car", `s${v}`, Math.max(1, Math.floor((usual * (share + v * 100)) / 10_000)), t - v * 60); }
  return L;
}
