/** The areas of the map on a device (MAP): the world's countries, towns and main roads and one city's streets, opened when first needed.
 *  It answers which country a point is in, which clocks are right there and what the nearest town is; it guesses nothing. Where two clocks
 *  are possible near a line between them, both are given. A real app gets its areas from LynkOmni's map store; this page carries a sample. */
import { MAP_REG } from "./map.generated.js";
import { mtfSample } from "./maptraffic.js";
import type { LiveTraffic } from "./maptraffic.js";
import { MpScene } from "./mapdraw.js";
import type { MpAreaIn, MpLabelIn, MpLineIn, MpRoadClass } from "./mapdraw.js";
import { mpOffsetMin } from "./mapgeo.js";
import { MpNet } from "./mapnet.js";
import type { MpKind, MpNode, MpRoad } from "./mapnet.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

export interface MlSource { world: string; towns: string; names: string; roads: string; streets: string; made: string }
export interface MlTown { name: string; cc: string; at: LocPlace; size: number; zone: string | null }
export interface MlRoads { net: MpNet; far: boolean; part: Map<number, number>; lines: MpLineIn[]; box: readonly [number, number, number, number] }
type Packed = { n: number[]; s: string[]; e: number[][] };
const open = (steps: readonly number[], unit: number): LocPlace[] => { const o: LocPlace[] = []; let x = 0, y = 0; for (let i = 0; i < steps.length; i += 2) { x += steps[i]!; y += steps[i + 1]!; o.push([y * unit, x * unit]); } return o; };
const ring = (p: LocPlace, r: readonly LocPlace[]): boolean => { let y = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]!, b = r[j]!; if (a[0] > p[0] !== b[0] > p[0] && p[1] < a[1] + ((b[1] - a[1]) * (p[0] - a[0])) / (b[0] - a[0])) y = !y; } return y; };
const CITY_KIND: readonly MpKind[] = ["motorway", "trunk", "main", "secondary", "street"];

export class MapLand {
  lands: { cc: string; rings: LocPlace[][][]; box: [number, number, number, number]; at: LocPlace }[] = []; towns: MlTown[] = []; private last: MapLand["lands"][number] | null = null; private made: number;
  private keep: { city?: MlRoads; wide?: MlRoads; ground?: MpAreaIn[] } = {};
  constructor(private src: MlSource, private zoneOf: (cc: string) => string | null) {
    const w = JSON.parse(src.world) as { a: number[][]; l: [string, number[][][]][] }, arcs = w.a.map((a) => open(a, 10_000)), t = JSON.parse(src.towns) as { z: string[]; t: [string, string, number, number, number, number?][] }; this.made = Math.floor(Date.parse(src.made) / 1000);
    for (const [cc, polys] of w.l) {
      const rings = polys.map((p) => p.map((r) => { const o: LocPlace[] = []; for (const i of r) { const a = i >= 0 ? arcs[i]! : [...arcs[~i]!].reverse(); o.push(...(o.length ? a.slice(1) : a)); } return o; }).filter((r) => r.length > 3)).filter((p) => p.length), box: [number, number, number, number] = [9e9, 9e9, -9e9, -9e9]; let big: LocPlace[] = [], most = -1;
      for (const p of rings) { let a = 0; const r = p[0]!; r.forEach((q, i) => { const n = r[(i + 1) % r.length]!; a += (q[1] * n[0] - n[1] * q[0]) / 1e12; box[0] = Math.min(box[0], q[0]); box[1] = Math.min(box[1], q[1]); box[2] = Math.max(box[2], q[0]); box[3] = Math.max(box[3], q[1]); }); if (Math.abs(a) > most) { most = Math.abs(a); big = r; } }
      if (rings.length) this.lands.push({ cc, rings, box, at: middle(big) });
    }
    this.towns = t.t.map(([name, cc, lon, lat, size, z]) => ({ name, cc, at: [lat * 1000, lon * 1000], size, zone: z ? t.z[z]! : null }));
  }
  country(p: LocPlace): string | null {
    let close: MlTown | null = null, m = 8_000; for (const t of this.towns) if (Math.abs(t.at[0] - p[0]) < 90_000 && Math.abs(t.at[1] - p[1]) < 90_000) { const d = locDistanceM(t.at, p); if (d < m) { m = d; close = t; } } if (close) return close.cc;      // the thinned border may leave a town on the wrong bank of its river
    const inside = (l: MapLand["lands"][number]): boolean => p[0] >= l.box[0] && p[0] <= l.box[2] && p[1] >= l.box[1] && p[1] <= l.box[3] && l.rings.some((g) => ring(p, g[0]!) && !g.slice(1).some((h) => ring(p, h)));
    if (this.last && inside(this.last)) return this.last.cc || null; const l = this.lands.find(inside); if (l) { this.last = l; return l.cc || null; }
    const near = this.towns.filter((t) => Math.abs(t.at[0] - p[0]) < 200_000 && Math.abs(t.at[1] - p[1]) < 200_000).map((t) => ({ t, m: locDistanceM(t.at, p) })).sort((a, b) => a.m - b.m)[0]; return near && near.m < 15_000 ? near.t.cc : null;      // a harbour town the thin coastline leaves in the water
  }
  /** The clocks that may be right there: one, or two near a line between them. At sea the clock of the longitude. */
  zones(p: LocPlace, now: number): string[] {
    const cc = this.country(p), h = Math.round(p[1] / 15_000_000), sea = h ? `Etc/GMT${h > 0 ? "-" : "+"}${Math.abs(h)}` : "Etc/GMT"; if (!cc) return [sea];
    const near = this.towns.filter((t) => t.cc === cc && t.zone).map((t) => ({ z: t.zone!, m: locDistanceM(t.at, p) })).sort((a, b) => a.m - b.m), first = near[0]; if (!first) return [this.zoneOf(cc) ?? sea];
    const other = near.find((x) => mpOffsetMin(x.z, now) !== mpOffsetMin(first.z, now)); return other && other.m < 3 * first.m ? [first.z, other.z] : [first.z];
  }
  town(p: LocPlace, within_m: number): MlTown | null { let best: MlTown | null = null, m = within_m; for (const t of this.towns) { if (Math.abs(t.at[0] - p[0]) > 1_000_000 || Math.abs(t.at[1] - p[1]) > 1_000_000) continue; const d = locDistanceM(t.at, p); if (d < m) { m = d; best = t; } } return best; }
  /** The ground under everything: land with its borders, and the names in the reader's language. */
  scene(name: (cc: string) => string, lines: readonly MpLineIn[] = []): MpScene {
    this.keep.ground ??= this.lands.map((l) => ({ c: "land", rings: l.rings.flat() })); const wide = (l: MapLand["lands"][number]): number => (l.box[2] - l.box[0]) / 1e6 + (l.box[3] - l.box[1]) / 1e6;
    const labels: MpLabelIn[] = [...this.lands.filter((l) => l.cc).map((l): MpLabelIn => ({ at: l.at, name: name(l.cc), kind: "country", size: Math.round(wide(l) * 10) })), ...this.towns.map((t): MpLabelIn => ({ at: t.at, name: t.name, kind: "city", size: t.size }))];
    return new MpScene({ areas: this.keep.ground, borders: this.lands.flatMap((l) => l.rings.map((r) => r[0]!)), labels, lines });
  }
  private build(text: string, far: boolean): MlRoads {
    const d = JSON.parse(text) as Packed, at = open(d.n, far ? 100 : 10), nodes: MpNode[] = at.map((p, id) => ({ id, at: p })), up = at.map((_, i) => i), top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; }, lines: MpLineIn[] = [];
    const roads = d.e.map((e, i): MpRoad => {
      const [a, b] = e as [number, number]; up[top(a)] = top(b);
      if (!far) { const [, , m, c, limit, s, one] = e as [number, number, number, number, number, number, number], name = d.s[s] || undefined; lines.push({ c: c as MpRoadClass, pts: [at[a]!, at[b]!], ...(name ? { name } : {}) }); return { id: `e${i}`, a, b, m: Math.max(1, m), kind: CITY_KIND[c]!, limit_kmh: limit, oneway: !!one, ...(name ? { name } : {}) } as MpRoad; }
      const c = e[2]!, s = e[3]!, m = e[4]!, via = open(e.slice(5), 100).map(([y, x]): LocPlace => [y + at[a]![0], x + at[a]![1]]), name = d.s[s] || undefined; if (c < 5) lines.push({ c: c as MpRoadClass, pts: [at[a]!, ...via, at[b]!], ...(name ? { name } : {}) });
      return { id: `w${i}`, a, b, m, kind: c === 9 ? "ferry" : CITY_KIND[Math.min(3, c)]!, via, ...(name ? { name } : {}) } as MpRoad;
    });
    const la = at.map((p) => p[0]), lo = at.map((p) => p[1]); return { net: new MpNet(nodes, roads, this.made), far, part: new Map(at.map((_, i) => [i, top(i)])), lines, box: [Math.min(...la), Math.min(...lo), Math.max(...la), Math.max(...lo)] };
  }
  /** Sample traffic, made new before it is too old to be used. */
  traffic(t: number): LiveTraffic { const k = this.jam; if (k && t >= k.t && t - k.t < MAP_REG.traffic.sample_again_s) return k.live; this.jam = { t, live: mtfSample(this.city().net, t) }; return this.jam.live; }
  private jam: { t: number; live: LiveTraffic } | null = null;
  city(): MlRoads { return (this.keep.city ??= this.build(this.src.streets, false)); }
  wide(): MlRoads { return (this.keep.wide ??= this.build(this.src.roads, true)); }
  inCity(p: LocPlace): boolean { const b = this.city().box; return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]; }
}
/** A place well inside a ring for its name: the widest stretch along the line through its middle. */
function middle(r: readonly LocPlace[]): LocPlace {
  const la = r.map((p) => p[0]), y = Math.round((Math.min(...la) + Math.max(...la)) / 2) + 1, x: number[] = []; r.forEach((a, i) => { const b = r[(i + 1) % r.length]!; if (a[0] > y !== b[0] > y) x.push(a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0])); }); x.sort((a, b) => a - b);
  let best: LocPlace = r[0]!, w = -1; for (let i = 0; i + 1 < x.length; i += 2) if (x[i + 1]! - x[i]! > w) { w = x[i + 1]! - x[i]!; best = [y, Math.round((x[i]! + x[i + 1]!) / 2)]; } return best;
}
/** The nearest crossing that can be reached the wanted way. part: only on roads joined to this one. */
export function mlNear(r: MlRoads, p: LocPlace, part: number | null = null): { node: number; m: number } { let node = -1, m = Infinity; for (const [id, n] of r.net.nodes) { if (part !== null && r.part.get(id) !== part) continue; const d = Math.abs(n.at[0] - p[0]) + Math.abs(n.at[1] - p[1]) > 4_000_000 ? Infinity : locDistanceM(n.at, p); if (d < m) { m = d; node = id; } } return { node, m }; }
