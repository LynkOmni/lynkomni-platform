/** LynkMap's roads (MAP, owner 24 December 2026; rules in catalog/map.v1.json): routes for every way of travelling on a road
 *  network kept on the phone, so a route, a new route and the spoken steps need no internet. It keeps to one way roads, turns that
 *  are not allowed, height, weight and length, opening hours of borders and ferries, and fresh road reports. Whole numbers only:
 *  metres, milliseconds inside a sum, whole seconds outside. */
import { MAP_REG } from "./map.generated.js";
import { LOCATION } from "./location.generated.js";
import { locDistanceMm, locOffLineMm } from "./location.js";
import type { LocPlace } from "./location.js";
import { mpAlong, mpBearing, mpTurn } from "./mapgeo.js";

export type MpMode = (typeof MAP_REG.modes)[number];
export type MpKind = keyof typeof MAP_REG.kinds;
export type MpChoice = (typeof MAP_REG.choices)[number];
export type MpReportKind = keyof typeof MAP_REG.reports.kinds;
/** A crossing: a landmark beside it is what a person is told to look for. */
export interface MpNode { id: number; at: LocPlace; landmark?: string; light?: boolean; crossing?: boolean; country?: string }
/** One piece of road between two crossings. ring: part of a roundabout. hours: seconds after local midnight it opens and closes, with the clock of that place. */
export interface MpRoad {
  id: string; a: number; b: number; m?: number; kind: MpKind; name?: string; oneway?: boolean; surface?: keyof typeof MAP_REG.surfaces; via?: LocPlace[];
  limit_kmh?: number; h_cm?: number; w_cm?: number; l_cm?: number; kg?: number; no_danger?: boolean; no?: readonly MpMode[]; only?: readonly MpMode[];
  toll?: { minor: number; currency: string }; lit?: boolean; narrow?: boolean; tunnel?: boolean; ring?: boolean; hours?: { open_s: number; close_s: number; offset_min: number; wait_s?: number };
  bans?: readonly string[]; checked_at?: number; sure?: "checked" | "seen" | "unsure";
}
export interface MpVehicle { h_cm?: number; w_cm?: number; l_cm?: number; kg?: number; danger?: boolean; fuel_ml_km?: number; wh_km?: number; fuel_minor_l?: number; currency?: string }
export interface MpReport { road: string; kind: MpReportKind; t: number; by: string; state: "warns" | "stands"; age_s?: number }
export interface MpAsk { from: number; to: number; mode: MpMode; choice?: MpChoice; at: number; vehicle?: MpVehicle; news?: readonly MpReport[]; checked_only?: boolean; /** Never by ferry. */ no_ferry?: boolean; night?: boolean; avoid?: readonly string[]; /** Planned closures: is this road closed at the moment it is reached (ts/src/mapday.ts)? */ shut?: (road: string, t: number) => boolean; /** Live traffic: the speed on a road in one direction when it is reached (ts/src/maptraffic.ts), or null. */ flow?: (road: string, on: boolean, after_ms: number) => number | null }
export interface MpLeg { road: string; from: number; to: number; m: number; ms: number; wait_ms: number; /** Of ms: how much of it is traffic now. */ slow_ms?: number }
export interface MpRoute { ok: true; legs: MpLeg[]; m: number; s: number; wait_s: number; arrive: number; tolls: { minor: number; currency: string }[]; fuel_ml: number | null; wh: number | null; cost: { minor: number; currency: string } | null; warned: MpReport[]; unsure_m: number; /** How much longer the way takes because of traffic now. */ traffic_s?: number; estimate: true }
export type MpNoRoute = { ok: false; why: "same_place" | "no_place" | "no_way" | "mode" };

interface Arc { road: MpRoad; from: number; to: number; m: number; inB: number; outB: number }
const mpKindOf = MAP_REG.kinds as unknown as Record<string, Record<string, number>>;
/** Grams of CO2 that leave the exhaust for so much fuel (MAP 37); null for a fuel the register does not know. */
export const mpExhaust = (fuel_ml: number, fuel: string): number | null => { const g = (MAP_REG.exhaust.g_per_l as Record<string, number>)[fuel]; return g ? Math.round((fuel_ml * g) / 1000) : null; };
const mpUse = (mode: MpMode): { fuel_ml: number; wh: number } | null => (MAP_REG.use_per_km as Record<string, { fuel_ml: number; wh: number }>)[mode] ?? null;

class MpHeap {
  private k: number[] = []; private v: number[] = [];
  get size(): number { return this.k.length; }
  push(key: number, val: number): void {
    const { k, v } = this; let i = k.length; k.push(key); v.push(val);
    while (i) { const p = (i - 1) >> 1; if (k[p]! <= key) break; k[i] = k[p]!; v[i] = v[p]!; i = p; }
    k[i] = key; v[i] = val;
  }
  pop(): [number, number] {
    const { k, v } = this, out: [number, number] = [k[0]!, v[0]!], key = k.pop()!, val = v.pop()!, n = k.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1]! < k[c]!) c++; if (k[c]! >= key) break; k[i] = k[c]!; v[i] = v[c]!; i = c; } k[i] = key; v[i] = val; }
    return out;
  }
}

/** Which reports are alive now: one person warns, two different people (or a checker) make it stand, and it fades out by itself. */
export function mpNews(raw: readonly { road: string; kind: MpReportKind; t: number; by: string; gone?: boolean; checker?: boolean }[], now: number): MpReport[] {
  const r = MAP_REG.reports, by = new Map<string, { road: string; kind: MpReportKind; says: Map<string, number>; gone: Set<string>; checked: boolean }>();
  for (const x of [...raw].sort((a, b) => a.t - b.t)) {
    if (x.t > now || now - x.t >= r.kinds[x.kind].live_s) continue;
    const key = JSON.stringify([x.road, x.kind]), g = by.get(key) ?? { road: x.road, kind: x.kind, says: new Map<string, number>(), gone: new Set<string>(), checked: false };
    if (x.gone) { g.gone.add(x.by); g.says.delete(x.by); if (x.checker || g.gone.size >= r.gone_after) { by.delete(key); continue; } }
    else { g.says.set(x.by, x.t); g.gone.delete(x.by); g.checked ||= !!x.checker; }
    by.set(key, g);
  }
  return [...by.values()].filter((g) => g.says.size).map((g) => { const t = Math.max(...g.says.values()); return { road: g.road, kind: g.kind, t, by: "", state: g.checked || g.says.size >= r.blocks_after ? "stands" as const : "warns" as const, age_s: now - t }; });
}

export class MpNet {
  readonly nodes = new Map<number, MpNode>();
  readonly roads = new Map<string, MpRoad>();
  private arcs: Arc[] = [];
  private out = new Map<number, number[]>();
  /** made: when this map was made; an old one still works and says how old it is. */
  constructor(nodes: readonly MpNode[], roads: readonly MpRoad[], readonly made = 0) {
    for (const n of nodes) this.nodes.set(n.id, n);
    for (const r of roads) this.addRoad(r);
  }
  addRoad(r: MpRoad): void {
    const a = this.nodes.get(r.a), b = this.nodes.get(r.b);
    if (!a || !b || this.roads.has(r.id)) return;
    const line = [a.at, ...(r.via ?? []), b.at], m = r.m ?? Math.max(1, Math.round(line.slice(1).reduce((s, p, i) => s + locDistanceMm(line[i]!, p), 0) / 1000));
    this.roads.set(r.id, r);
    const arc = (from: number, to: number, l: LocPlace[]): void => { this.arcs.push({ road: r, from, to, m, inB: mpBearing(l[0]!, l[1]!), outB: mpBearing(l.at(-2)!, l.at(-1)!) }); (this.out.get(from) ?? this.out.set(from, []).get(from)!).push(this.arcs.length - 1); };
    arc(r.a, r.b, line);
    arc(r.b, r.a, [...line].reverse());                                              // against a one way road only on foot
  }
  line(leg: MpLeg): LocPlace[] { const r = this.roads.get(leg.road)!, l = [this.nodes.get(r.a)!.at, ...(r.via ?? []), this.nodes.get(r.b)!.at]; return r.a === leg.from ? l : l.reverse(); }
  ageDays(now: number): number { return Math.floor((now - this.made) / 86_400); }
  old(now: number): boolean { return this.ageDays(now) > MAP_REG.offline.stale_days; }

  /** The nearest crossing this way of travelling can use. */
  nearest(p: LocPlace, mode: MpMode): { node: number; m: number } | null {
    let best: { node: number; m: number } | null = null, box = 20_000;
    const usable = (id: number): boolean => (this.out.get(id) ?? []).some((i) => this.speed(this.arcs[i]!, mode, {}) > 0);
    for (; box <= 20_480_000 && !best; box *= 4) for (const n of this.nodes.values()) {
      if (Math.abs(n.at[0] - p[0]) > box || Math.abs(((n.at[1] - p[1] + 540_000_000) % 360_000_000) - 180_000_000) > box || !usable(n.id)) continue;
      const m = Math.round(locDistanceMm(p, n.at) / 1000);
      if (!best || m < best.m || (m === best.m && n.id < best.node)) best = { node: n.id, m };
    }
    return best;
  }

  /** The usual speed on a road in one direction (on: from its first end to its other), 0 where it may not be used. */
  pace(road: string, on: boolean, mode: MpMode): number { const r = this.roads.get(road), a = r && (this.out.get(on ? r.a : r.b) ?? []).map((i) => this.arcs[i]!).find((x) => x.road.id === road && x.from === (on ? r.a : r.b)); return a ? this.speed(a, mode, {}) : 0; }
  /** The line of a road, from its first end to its other. */
  along(road: string): LocPlace[] { const r = this.roads.get(road)!; return [this.nodes.get(r.a)!.at, ...(r.via ?? []), this.nodes.get(r.b)!.at]; }
  /** Millimetres a second on this piece, 0 when this vehicle may not or cannot use it. */
  private speed(a: Arc, mode: MpMode, v: MpVehicle): number {
    const r = a.road, foot = mode === "walk" || mode === "wheelchair", top = mpKindOf[r.kind]![mode]!;
    if (!top || (r.oneway && a.from !== r.a && !foot) || r.no?.includes(mode) || (r.only && !r.only.includes(mode))) return 0;
    if ((r.h_cm && v.h_cm && v.h_cm >= r.h_cm) || (r.w_cm && v.w_cm && v.w_cm > r.w_cm) || (r.l_cm && v.l_cm && v.l_cm > r.l_cm) || (r.kg && v.kg && v.kg > r.kg) || (r.no_danger && v.danger)) return 0;
    if (mode === "wheelchair" && r.surface && r.surface !== "paved") return 0;
    const s = Math.floor((top * (foot ? 10_000 : MAP_REG.surfaces[r.surface ?? "paved"])) / 10_000);
    return r.limit_kmh && !foot ? Math.min(s, Math.floor((r.limit_kmh * 100 * (MAP_REG.limit_share_bp as Record<string, number>)[mode]!) / 3600)) : s;
  }

  route(q: MpAsk): MpRoute | MpNoRoute {
    if (!this.nodes.has(q.from) || !this.nodes.has(q.to)) return { ok: false, why: "no_place" };
    if (q.from === q.to) return { ok: false, why: "same_place" };
    const v = q.vehicle ?? {}, choice = q.choice ?? "fastest", w = MAP_REG.weights, rep = MAP_REG.reports, turn = MAP_REG.turn_s, foot = q.mode === "walk" || q.mode === "wheelchair", use = mpUse(q.mode);
    const news = new Map<string, MpReport[]>();
    for (const n of q.news ?? []) (news.get(n.road) ?? news.set(n.road, []).get(n.road)!).push(n);
    const avoid = new Set(q.avoid ?? []), g = new Map<number, number>(), time = new Map<number, number>(), waits = new Map<number, number>(), spent = new Map<number, number>(), from = new Map<number, number>(), done = new Set<number>(), late = new Map<number, number>(), heap = new MpHeap();
    const relax = (i: number, prev: number, key: number, ms: number): void => {
      const a = this.arcs[i]!, r = a.road, s0 = this.speed(a, q.mode, v);
      if (!s0 || avoid.has(r.id) || (choice === "paved_only" && r.surface && r.surface !== "paved") || (q.checked_only && r.sure === "unsure") || (q.no_ferry && r.kind === "ferry") || q.shut?.(r.id, q.at + Math.floor(ms / 1000))) return;
      const f = foot ? null : q.flow?.(r.id, a.from === r.a, ms) ?? null, s1 = f ? Math.min(s0, f) : s0; let s = s1, add = 0;
      for (const n of news.get(r.id) ?? []) {
        const does = rep.kinds[n.kind].does;
        if (does === "blocks") { if (n.state === "stands") return; } else if (does === "slows") s = Math.min(s, Math.max(1, Math.floor((s0 * rep.slow_bp) / 10_000))); else add += rep.wait_s * 1000;
      }
      if (prev >= 0) {
        const p = this.arcs[prev]!;
        if (p.road.bans?.includes(r.id)) return;
        const d = mpTurn(p.outB, a.inB), back = p.road.id === r.id;
        if (back && !foot && (this.out.get(a.from) ?? []).length > 1) return;           // turning round in the road only at a dead end
        if (!foot) add += (back ? turn.u : d <= -MAP_REG.navigate.turn_deg ? turn.left : d >= MAP_REG.navigate.turn_deg ? turn.right : 0) * 1000;
        if (this.nodes.get(a.from)!.light) add += turn.light * 1000;
      }
      let wait = 0;
      if (r.hours) {
        const local = q.at + Math.floor(ms / 1000) + r.hours.offset_min * 60, day = ((local % 86_400) + 86_400) % 86_400, { open_s, close_s } = r.hours;
        const open = open_s <= close_s ? day >= open_s && day < close_s : day >= open_s || day < close_s;
        wait = ((open ? 0 : (((open_s - day) % 86_400) + 86_400) % 86_400) + (r.hours.wait_s ?? 0)) * 1000;
      }
      const go = Math.ceil((a.m * 1_000_000) / s), t = ms + go + add + wait;
      let cost = go + add + wait;
      if (choice === "shortest") cost = a.m;
      else if (choice === "least_fuel") cost = Math.ceil((a.m * 10_000) / MAP_REG.surfaces[r.surface ?? "paved"]) + Math.ceil(add / 1000) * w.idle_m;
      else if (choice === "cheapest") cost = (r.toll?.minor ?? 0) * 1_000_000 + a.m * (v.fuel_ml_km ?? use?.fuel_ml ?? 0) * (v.fuel_minor_l ?? 100) + Math.ceil(go / 1000);
      else if (choice === "avoid_big_roads" && (r.kind === "motorway" || r.kind === "trunk")) cost = Math.round((cost * w.big_road_bp) / 10_000);
      else if (choice === "safest_at_night" && r.lit === false) cost = Math.round((cost * w.unlit_bp) / 10_000);
      else if (choice === "easiest") cost = Math.round((cost * (r.narrow || r.kind === "lane" ? w.narrow_easiest_bp : 10_000)) / 10_000) + (prev >= 0 && Math.abs(mpTurn(this.arcs[prev]!.outB, a.inB)) >= MAP_REG.navigate.turn_deg ? w.turn_easiest_s * 1000 : 0);
      const k = key + cost;
      if (k < (g.get(i) ?? Infinity)) { g.set(i, k); time.set(i, t); waits.set(i, wait); spent.set(i, t - ms); late.set(i, Math.max(0, go - Math.ceil((a.m * 1_000_000) / Math.min(s0, s === s1 ? s0 : s)))); from.set(i, prev); heap.push(k, i); }
    };
    for (const i of this.out.get(q.from) ?? []) relax(i, -1, 0, 0);
    let end = -1;
    while (heap.size) {
      const [k, i] = heap.pop();
      if (done.has(i) || k > g.get(i)!) continue;
      done.add(i);
      if (this.arcs[i]!.to === q.to) { end = i; break; }
      for (const j of this.out.get(this.arcs[i]!.to) ?? []) if (!done.has(j)) relax(j, i, k, time.get(i)!);
    }
    if (end < 0) return { ok: false, why: "no_way" };
    const legs: MpLeg[] = [];
    for (let i = end; i >= 0; i = from.get(i)!) { const a = this.arcs[i]!; legs.unshift({ road: a.road.id, from: a.from, to: a.to, m: a.m, ms: spent.get(i)!, wait_ms: waits.get(i)!, ...(late.get(i) ? { slow_ms: late.get(i)! } : {}) }); }
    return this.sum(legs, q);
  }

  /** One way through several places in their order: each part leaves when the one before it arrives. */
  through(q: MpAsk, stops: readonly number[]): { ok: true; parts: { r: MpRoute; ask: MpAsk }[]; r: MpRoute } | MpNoRoute {
    const parts: { r: MpRoute; ask: MpAsk }[] = []; let at = q.at, from = q.from;
    for (const to of [...stops, q.to]) { const ask = { ...q, from, to, at }, r = this.route(ask); if (!r.ok) return r; parts.push({ r, ask }); at = r.arrive; from = to; }
    return { ok: true, parts, r: this.sum(parts.flatMap((p) => p.r.legs), q) };
  }
  private sum(legs: MpLeg[], q: MpAsk): MpRoute {
    const m = legs.reduce((s, l) => s + l.m, 0), s = Math.ceil(legs.reduce((x, l) => x + l.ms, 0) / 1000), v = q.vehicle ?? {}, use = mpUse(q.mode), tolls = new Map<string, number>();
    for (const l of legs) { const t = this.roads.get(l.road)!.toll; if (t) tolls.set(t.currency, (tolls.get(t.currency) ?? 0) + t.minor); }
    const fuel = use && !v.wh_km ? Math.round((m * (v.fuel_ml_km ?? use.fuel_ml)) / 1000) : null, wh = v.wh_km ? Math.round((m * v.wh_km) / 1000) : null;
    const cost = fuel !== null && v.fuel_minor_l && v.currency && [...tolls.keys()].every((c) => c === v.currency) ? { minor: Math.round((fuel * v.fuel_minor_l) / 1000) + (tolls.get(v.currency) ?? 0), currency: v.currency } : null;
    const on = new Set(legs.map((l) => l.road));
    return { ok: true, legs, m, s, wait_s: Math.round(legs.reduce((x, l) => x + l.wait_ms, 0) / 1000), arrive: q.at + s, tolls: [...tolls].map(([currency, minor]) => ({ minor, currency })), fuel_ml: fuel, wh, cost, warned: (q.news ?? []).filter((n) => on.has(n.road)), unsure_m: legs.reduce((x, l) => x + (this.roads.get(l.road)!.sure === "unsure" ? l.m : 0), 0), ...(legs.some((l) => l.slow_ms) ? { traffic_s: Math.round(legs.reduce((x, l) => x + (l.slow_ms ?? 0), 0) / 1000) } : {}), estimate: true };
  }

  /** Up to three different ways, each with what makes it different. */
  ways(q: MpAsk): (MpRoute & { why: MpChoice[] })[] {
    const out: (MpRoute & { why: MpChoice[] })[] = [];
    for (const choice of MAP_REG.choices) {
      if (choice === "safest_at_night" && !q.night) continue;
      const r = this.route({ ...q, choice });
      if (!r.ok) continue;
      const key = r.legs.map((l) => l.road).join(), same = out.find((o) => o.legs.map((l) => l.road).join() === key);
      if (same) same.why.push(choice); else if (out.length < 3) out.push({ ...r, why: [choice] });
    }
    return out;
  }

  /** Every crossing that can be reached within the time, with its seconds. */
  reach(from: number, mode: MpMode, max_s: number, vehicle: MpVehicle = {}): Map<number, number> {
    const best = new Map<number, number>([[from, 0]]), heap = new MpHeap(), max = max_s * 1000;
    heap.push(0, from);
    while (heap.size) {
      const [k, n] = heap.pop();
      if (k > best.get(n)!) continue;
      for (const i of this.out.get(n) ?? []) { const a = this.arcs[i]!, s = this.speed(a, mode, vehicle); if (!s) continue; const t = k + Math.ceil((a.m * 1_000_000) / s); if (t <= max && t < (best.get(a.to) ?? Infinity)) { best.set(a.to, t); heap.push(t, a.to); } }
    }
    return new Map([...best].map(([n, t]) => [n, Math.ceil(t / 1000)]));
  }

  /** An electric vehicle: the way with the fewest seconds that never goes below the reserve, charging only where it must. */
  electric(q: MpAsk, b: { wh: number; now_wh: number }, chargers: readonly { node: number; kw: number }[]): { ok: true; stops: { node: number; in_wh: number; out_wh: number; charge_s: number }[]; routes: MpRoute[]; m: number; s: number; left_wh: number } | MpNoRoute | { ok: false; why: "battery" } {
    const c = MAP_REG.charge, use = q.vehicle?.wh_km ?? mpUse(q.mode)?.wh;
    if (!use) return { ok: false, why: "mode" };
    const keep = Math.ceil((b.wh * c.reserve_percent) / 100), full = Math.floor((b.wh * c.fill_percent) / 100), vehicle = { ...q.vehicle, wh_km: use };
    const direct = this.route({ ...q, vehicle });
    if (!direct.ok) return direct;
    if (b.now_wh - direct.wh! >= keep) return { ok: true, stops: [], routes: [direct], m: direct.m, s: direct.s, left_wh: b.now_wh - direct.wh! };
    interface At { node: number; s: number; wh: number; stops: { node: number; in_wh: number; out_wh: number; charge_s: number }[]; routes: MpRoute[] }
    const best = new Map<number, number>(), open: At[] = [{ node: q.from, s: 0, wh: b.now_wh, stops: [], routes: [] }];
    let win: At | null = null;
    while (open.length) {
      open.sort((x, y) => x.s - y.s);
      const x = open.shift()!;
      if (x.node === q.to) { win = x; break; }
      if (x.s > (best.get(x.node) ?? Infinity)) continue;
      const here = chargers.find((k) => k.node === x.node), hold = here && x.routes.length ? Math.max(x.wh, full) : x.wh;
      for (const to of [q.to, ...chargers.map((k) => k.node)]) {
        if (to === x.node) continue;
        const r = this.route({ ...q, from: x.node, to, at: q.at + x.s, vehicle });
        if (!r.ok || hold - r.wh! < keep) continue;
        const need = to === q.to ? Math.max(x.wh, r.wh! + keep) : hold, add = need - x.wh, charge_s = add > 0 ? c.stop_s + Math.ceil((add * 3600) / (here!.kw * 1000)) : 0;
        const s = x.s + charge_s + r.s;
        if (s >= (best.get(to) ?? Infinity)) continue;
        best.set(to, s);
        open.push({ node: to, s, wh: need - r.wh!, stops: add > 0 ? [...x.stops, { node: x.node, in_wh: x.wh, out_wh: need, charge_s }] : x.stops, routes: [...x.routes, r] });
      }
    }
    return win ? { ok: true, stops: win.stops, routes: win.routes, m: win.routes.reduce((s, r) => s + r.m, 0), s: win.s, left_wh: win.wh } : { ok: false, why: "battery" };
  }

  // ---- spoken steps
  /** Does a road this way of travelling can take leave the roundabout here? */
  private exits(node: number, mode: MpMode): boolean { return (this.out.get(node) ?? []).some((i) => !this.arcs[i]!.road.ring && this.speed(this.arcs[i]!, mode, {}) > 0); }
  steps(r: MpRoute, mode: MpMode = "car"): MpStep[] {
    const N = MAP_REG.navigate, out: MpStep[] = [], first = r.legs[0]!, dirB = (l: MpLeg, last: boolean): number => { const p = this.line(l); return last ? mpBearing(p.at(-2)!, p.at(-1)!) : mpBearing(p[0]!, p[1]!); };
    const name = (l: MpLeg): string | null => this.roads.get(l.road)!.name ?? null, B = (d: number): MpStep["toward"] => (["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const)[Math.round(d / 45) % 8]!;
    out.push({ do: "start", toward: B(dirB(first, false)), name: name(first), at: null, m: 0, node: first.from, leg: 0, cross: false, light: false });
    r.legs.forEach((l, i) => {
      out.at(-1)!.m += l.m;
      const next = r.legs[i + 1];
      if (!next) return;
      const inRing = !!this.roads.get(l.road)!.ring, toRing = !!this.roads.get(next.road)!.ring;
      if (toRing) { if (!inRing) out.push({ do: "roundabout", toward: null, name: null, at: this.nodes.get(l.to)!.landmark ?? null, m: 0, node: l.to, leg: i + 1, cross: false, light: false, exit: 0 }); else if (this.exits(l.to, mode)) out.at(-1)!.exit!++; return; }
      if (inRing) { const o = out.at(-1)!; if (o.do === "roundabout") { o.exit!++; o.name = name(next); o.toward = B(dirB(next, false)); return; } }
      const d = mpTurn(dirB(l, true), dirB(next, false)), n = this.nodes.get(l.to)!, k = Math.abs(d), side = d < 0 ? "left" : "right", kind = this.roads.get(next.road)!.kind, was = this.roads.get(l.road)!.kind;
      const act: MpStep["do"] | null = kind !== was && kind === "steps" ? "steps" : kind !== was && kind === "lift" ? "lift" : kind !== was && kind === "ferry" ? "ferry" : k >= N.u_deg ? "turn_round" : k >= N.sharp_deg ? `sharp_${side}` : k >= N.turn_deg ? side : k >= N.slight_deg && name(next) !== name(l) ? `slight_${side}` : name(next) !== name(l) && name(next) ? "go_on" : n.crossing && (this.out.get(l.to)?.length ?? 0) > 0 ? "cross" : null;
      if (act) out.push({ do: act, toward: B(dirB(next, false)), name: name(next), at: n.landmark ?? null, m: 0, node: l.to, leg: i + 1, cross: !!n.crossing, light: !!n.light });
    });
    const end = r.legs.at(-1)!;
    out.push({ do: "arrive", toward: null, name: name(end), at: this.nodes.get(end.to)!.landmark ?? null, m: 0, node: end.to, leg: r.legs.length, cross: false, light: false });
    return out;
  }
}
export interface MpStep { /** What a person sees at the turn (mapmarks.ts). */ by?: string; do: "start" | "go_on" | "left" | "right" | "slight_left" | "slight_right" | "sharp_left" | "sharp_right" | "turn_round" | "cross" | "steps" | "lift" | "ferry" | "roundabout" | "arrive"; toward: "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw" | null; name: string | null; at: string | null; m: number; node: number; leg: number; cross: boolean; light: boolean; exit?: number }

// ---- live guidance
export interface MpFix { t: number; at: LocPlace; acc_m: number; speed_mms?: number; satellites?: number; moving?: boolean; network?: LocPlace | null }
export interface MpNow { state: "on_route" | "estimated" | "lost" | "off_route" | "arrived"; at: LocPlace; left_m: number; left_s: number; arrive: number; step: number; next_m: number; say: number | null; limit_kmh: number | null; locked: boolean; doubts: MpDoubt[] }
export type MpDoubt = "too_few_satellites" | "network_elsewhere" | "moves_but_phone_still" | "jump" | "no_position";

/** Why a position may not be real. Never proof: the screen says please check. */
export function mpDoubts(x: MpFix, before: MpFix | null, top_mms = 90_000): MpDoubt[] {
  const f = MAP_REG.fake, out: MpDoubt[] = [], d = before ? locDistanceMm(before.at, x.at) : 0, dt = before ? Math.max(1, x.t - before.t) : 1;
  if (x.at[0] === 0 && x.at[1] === 0) out.push("no_position");
  if (x.satellites !== undefined && x.satellites < f.min_satellites) out.push("too_few_satellites");
  if (x.network && locDistanceMm(x.network, x.at) > (f.network_m + x.acc_m) * 1000) out.push("network_elsewhere");
  if (before && x.moving === false && d / dt > f.still_mms && d > (before.acc_m + x.acc_m) * 1000) out.push("moves_but_phone_still");
  if (before && d > top_mms * dt + (before.acc_m + x.acc_m) * 1000) out.push("jump");
  return out;
}

export class MpGuide {
  steps: MpStep[] = [];
  private ends: number[] = [];                                                       // metres from the start to each leg's end
  private lines: LocPlace[][] = [];
  private done_m = 0; private off = 0; private last: MpFix | null = null; private away: MpFix[] = []; private speed = 0; private said = new Set<string>();
  route!: MpRoute;
  rerouted = 0;
  constructor(readonly net: MpNet, public ask: MpAsk, route?: MpRoute) { const r = route ?? net.route(ask); if (!r.ok) throw new Error(r.why); this.take(r); }
  private take(r: MpRoute): void {
    this.route = r; this.steps = this.net.steps(r, this.ask.mode); this.lines = r.legs.map((l) => this.net.line(l)); this.done_m = 0; this.off = 0; this.said.clear();
    let m = 0; this.ends = r.legs.map((l) => (m += l.m));
  }
  private leg(m = this.done_m): number { const i = this.ends.findIndex((e) => m < e); return i < 0 ? this.ends.length - 1 : i; }
  /** The place this many metres along the route. */
  place(m: number): LocPlace {
    const i = this.leg(m), l = this.lines[i]!, part = (m - (this.ends[i]! - this.route.legs[i]!.m)) / this.route.legs[i]!.m, d = l.slice(1).map((p, k) => locDistanceMm(l[k]!, p)), all = d.reduce((a, b) => a + b, 0);
    let go = Math.max(0, Math.min(1, part)) * all;
    for (let k = 0; k < d.length; k++) { if (go <= d[k]! || k === d.length - 1) return mpAlong(l[k]!, l[k + 1]!, d[k] ? Math.min(1, go / d[k]!) : 0); go -= d[k]!; }
    return l[0]!;
  }
  /** How far along the route the nearest point is, looking only ahead of what is done (a little behind for a shaky position). */
  private match(p: LocPlace): { m: number; off_mm: number } {
    let best = { m: this.done_m, off_mm: Infinity };
    for (let i = Math.max(0, this.leg() - 1); i < this.lines.length; i++) {
      const l = this.lines[i]!, start = this.ends[i]! - this.route.legs[i]!.m, d = l.slice(1).map((q, k) => locDistanceMm(l[k]!, q)), all = Math.max(1, d.reduce((a, b) => a + b, 0));
      let run = 0;
      for (let k = 0; k < d.length; k++) {
        const off = locOffLineMm(p, [l[k]!, l[k + 1]!]), a = locDistanceMm(l[k]!, p), along = Math.min(d[k]!, Math.sqrt(Math.max(0, a * a - off * off)) * (Math.abs(mpTurn(mpBearing(l[k]!, l[k + 1]!), mpBearing(l[k]!, p))) > 90 ? 0 : 1)), m = start + ((run + along) / all) * this.route.legs[i]!.m;
        if (off < best.off_mm - 500 || (Math.abs(off - best.off_mm) <= 500 && Math.abs(m - this.done_m) < Math.abs(best.m - this.done_m))) best = { m: Math.round(m), off_mm: off };
        run += d[k]!;
      }
    }
    return best;
  }
  private tell(state: MpNow["state"], t: number, at: LocPlace, doubts: MpDoubt[]): MpNow {
    const N = MAP_REG.navigate, i = this.leg(), leg = this.route.legs[i]!, part = Math.max(0, (this.ends[i]! - this.done_m) / leg.m), left_ms = Math.round(leg.ms * part) + this.route.legs.slice(i + 1).reduce((s, l) => s + l.ms, 0), left_m = Math.max(0, this.ends.at(-1)! - this.done_m);
    const next = this.steps.findIndex((s, k) => k > 0 && s.leg > i), step = next < 0 ? this.steps.length - 1 : next, next_m = Math.max(0, (this.steps[step]!.leg ? this.ends[this.steps[step]!.leg - 1]! : 0) - this.done_m);
    let say: number | null = null;
    if (state === "on_route" || state === "estimated") for (const d of N.say_at_m) if (next_m <= d && !this.said.has(`${step}:${d}`)) { say = d; this.said.add(`${step}:${d}`); }
    return { state, at, left_m, left_s: Math.ceil(left_ms / 1000), arrive: t + Math.ceil(left_ms / 1000), step, next_m, say, limit_kmh: this.net.roads.get(leg.road)!.limit_kmh ?? null, locked: this.speed >= MAP_REG.driving.lock_mms, doubts };
  }
  /** A new position. One that may not be real never moves the traveller. */
  fix(x: MpFix, news: readonly MpReport[] = this.ask.news ?? []): MpNow {
    const N = MAP_REG.navigate;
    let doubts = mpDoubts(x, this.last);
    // The location core's rule: when three jumps in a row agree with each other, the new place is real (a ferry, a phone that slept).
    if (doubts.length === 1 && doubts[0] === "jump" && x.acc_m <= N.poor_accuracy_m) { const b = this.away.at(-1); this.away = b && !mpDoubts(x, b).length ? [...this.away, x] : [x]; if (this.away.length >= LOCATION.fix.new_place_after) { doubts = []; this.last = null; this.away = []; } } else this.away = [];
    this.ask = { ...this.ask, news };
    if (doubts.length || x.acc_m > N.poor_accuracy_m) return this.quiet(x.t, doubts);
    const hit = this.match(x.at);
    this.speed = x.speed_mms ?? (this.last ? Math.floor(locDistanceMm(this.last.at, x.at) / Math.max(1, x.t - this.last.t)) : 0);
    this.last = x;
    if (hit.off_mm > (N.off_route_m + x.acc_m) * 1000) {
      if (++this.off < N.off_route_fixes) return this.tell("on_route", x.t, x.at, doubts);
      const near = this.net.nearest(x.at, this.ask.mode), r = near ? this.net.route({ ...this.ask, from: near.node, at: x.t }) : null;
      if (r?.ok) { this.take(r); this.rerouted++; return this.tell("on_route", x.t, x.at, doubts); }
      return this.tell("off_route", x.t, x.at, doubts);
    }
    this.off = 0; this.done_m = Math.max(this.done_m, hit.m);
    const gone = this.ends.at(-1)! - this.done_m;
    return this.tell(gone <= N.arrived_m ? "arrived" : "on_route", x.t, x.at, doubts);
  }
  /** No good position (a tunnel, a covered car park, jamming): the last speed along the route, marked as estimated. */
  quiet(t: number, doubts: MpDoubt[] = []): MpNow {
    const N = MAP_REG.navigate;
    if (!this.last) return this.tell("lost", t, this.place(0), doubts);
    const gap = t - this.last.t;
    if (gap < N.lost_after_s) return this.tell("on_route", t, this.place(this.done_m), doubts);
    const was = this.done_m;
    if (gap > N.estimate_max_s) return this.tell("lost", t, this.place(was), doubts);
    const m = Math.min(this.ends.at(-1)!, was + Math.floor((this.speed * gap) / 1000));
    this.done_m = m; const now = this.tell("estimated", t, this.place(m), doubts); this.done_m = was;
    return now;
  }
  /** A quicker way from the next crossing on, with the news and the traffic of now; null when none saves enough. Nothing changes until it is taken. */
  better(news: readonly MpReport[], t: number, flow: MpAsk["flow"] | null = null): { r: MpRoute; saves_s: number } | null {
    const i = this.leg(), here = this.route.legs[i]!, ahead = this.route.legs.slice(i + 1); if (ahead.length < 2) return null; const J = MAP_REG.journey, K = MAP_REG.reports, r = this.net.route({ ...this.ask, choice: "fastest", news, ...(flow ? { flow } : {}), from: here.to, at: t }); if (!r.ok) return null;
    let ms = 0; for (const l of ahead) { const on = news.filter((n) => n.road === l.road), a = this.net.roads.get(l.road)!, now = flow?.(l.road, a.a === l.from, ms) ?? null, slow = on.some((n) => K.kinds[n.kind].does === "slows"); let go = slow ? Math.ceil((l.ms * 10_000) / K.slow_bp) : l.ms; if (now) go = Math.max(go, Math.ceil((l.m * 1_000_000) / now)); ms += go + on.filter((n) => K.kinds[n.kind].does === "waits").length * K.wait_s * 1000; }
    const left = Math.ceil(ms / 1000), saves_s = left - r.s; return saves_s >= J.better_s && saves_s * 10_000 >= left * J.better_bp ? { r, saves_s } : null;
  }
  /** The person took the quicker way. */
  switch(r: MpRoute, news: readonly MpReport[]): void { this.ask = { ...this.ask, news }; const i = this.leg(), here = this.route.legs[i]!, gone = here.m - Math.max(1, this.ends[i]! - this.done_m); this.take({ ...r, legs: [here, ...r.legs], m: r.m + here.m, s: r.s + Math.ceil(here.ms / 1000) }); this.done_m = gone; this.rerouted++; }
  /** Fresh road news: a road ahead that now stands closed gives a new route at once. Returns the seconds it adds, or null. */
  hear(news: readonly MpReport[], t: number): number | null {
    this.ask = { ...this.ask, news };
    const i = this.leg(), ahead = this.route.legs.slice(i + 1), shut = ahead.some((l) => news.some((n) => n.road === l.road && n.state === "stands" && MAP_REG.reports.kinds[n.kind].does === "blocks"));
    if (!shut) return null;
    const before = this.tell("lost", t, this.place(this.done_m), []).left_s, here = this.route.legs[i]!, r = this.net.route({ ...this.ask, from: here.to, at: t });
    if (!r.ok) return null;
    const keep = { ...here, m: Math.max(1, this.ends[i]! - this.done_m), ms: Math.round((here.ms * (this.ends[i]! - this.done_m)) / here.m) };
    this.take({ ...r, legs: [here, ...r.legs], m: r.m + here.m, s: r.s + Math.ceil(here.ms / 1000) });
    this.done_m = here.m - keep.m; this.rerouted++;
    return this.tell("lost", t, this.place(this.done_m), []).left_s - before;
  }
}
