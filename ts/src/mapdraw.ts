/** LynkMap's drawing (MAP, owner 24 December 2026): one light map for every LynkOmni screen, drawn on a canvas from what is on the
 *  phone, so it needs no internet and no outside code. From the whole globe to a door in one move, turned and tilted, in the five
 *  styles of design/tokens.v1.json map_styles. The violet is only for the route, the person and what is chosen; an organisation colours
 *  only its own pins, areas and routes. Words are the caller's; the map data's credit is always drawn. */
import { MAP_REG } from "./map.generated.js";
import { MAP_STYLES } from "./mapstyle.generated.js";
import type { LocPlace } from "./location.js";
import type { MpStyle } from "./mapgeo.js";

/** turn: degrees the map is turned; tilt: 0 flat to 60 leaning back. pivot: how far down the screen the centre sits, in hundredths. */
export interface MpCam { at: LocPlace; zoom: number; turn: number; tilt: number; w: number; h: number; pivot?: number }
export type MpClass = "motorway" | "main" | "road" | "path" | "border";
export interface MpLineIn { c: MpClass; pts: readonly LocPlace[]; name?: string }
export interface MpAreaIn { c: "land" | "water" | "park" | "building"; pts: readonly LocPlace[]; high_m?: number; name?: string }
export interface MpLabelIn { at: LocPlace; name: string; rank: number; water?: boolean }
export interface MpPin { id: string; at: LocPlace; name?: string; chosen?: boolean; colour?: string; n?: number; turn?: number }
export interface MpOver { route?: readonly LocPlace[]; done?: readonly LocPlace[]; areas?: readonly { pts: readonly LocPlace[]; colour?: string; name?: string }[]; pins?: readonly MpPin[]; me?: { at: LocPlace; turn: number | null; acc_m: number; estimated?: boolean } | null; news?: readonly LocPlace[]; grid?: boolean }

const DR = Math.PI / 180, MX = (lon: number): number => (lon / 1e6 + 180) / 360;
const MY = (lat: number): number => { const s = Math.sin(Math.max(-85.0511, Math.min(85.0511, lat / 1e6)) * DR); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
export const MP_ZOOM = { globe: 3, min: 0.5, max: 20 } as const;
export const mpGlobe = (c: MpCam): boolean => c.zoom < MP_ZOOM.globe;
const radius = (c: MpCam): number => (256 * 2 ** c.zoom) / (2 * Math.PI) / Math.max(0.2, Math.cos((c.at[0] / 1e6) * DR));

/** Where a place is on the screen, how large things are there, and whether it can be seen (null when it is behind the globe or the eye). */
export function mpProject(c: MpCam, p: LocPlace): { x: number; y: number; k: number } | null {
  const cx = c.w / 2, cy = (c.h * (c.pivot ?? 50)) / 100;
  if (mpGlobe(c)) {
    const a = (p[0] / 1e6) * DR, a0 = (c.at[0] / 1e6) * DR, d = ((p[1] - c.at[1]) / 1e6) * DR, R = radius(c);
    if (Math.sin(a0) * Math.sin(a) + Math.cos(a0) * Math.cos(a) * Math.cos(d) < 0) return null;
    return { x: cx + R * Math.cos(a) * Math.sin(d), y: cy - R * (Math.cos(a0) * Math.sin(a) - Math.sin(a0) * Math.cos(a) * Math.cos(d)), k: 1 };
  }
  const x = MX(p[1]);
  return flat(c, x - Math.round(x - MX(c.at[1])), MY(p[0]), cx, cy);                  // the short way round, so the date line is an ordinary place
}
function flat(c: MpCam, mx: number, my: number, cx: number, cy: number): { x: number; y: number; k: number } | null {
  const S = 256 * 2 ** c.zoom, X = (mx - MX(c.at[1])) * S, Y = (my - MY(c.at[0])) * S, t = -c.turn * DR, x = X * Math.cos(t) - Y * Math.sin(t), y = X * Math.sin(t) + Y * Math.cos(t);
  if (!c.tilt) return { x: cx + x, y: cy + y, k: 1 };
  const D = 1.5 * Math.max(c.h, 1), q = D - y * Math.sin(c.tilt * DR);
  if (q < D * 0.08) return null;
  const k = D / q;
  return { x: cx + x * k, y: cy + y * Math.cos(c.tilt * DR) * k, k };
}
/** The place under a point of the screen, or null in the sky. */
export function mpUnproject(c: MpCam, sx: number, sy: number): LocPlace | null {
  let X = sx - c.w / 2, Y = sy - (c.h * (c.pivot ?? 50)) / 100;
  if (mpGlobe(c)) {
    const R = radius(c), r = Math.hypot(X, Y);
    if (r > R) return null;
    const q = Math.asin(r / R), a0 = (c.at[0] / 1e6) * DR, a = r ? Math.asin(Math.cos(q) * Math.sin(a0) + (-Y * Math.sin(q) * Math.cos(a0)) / r) : a0, d = Math.atan2(X * Math.sin(q), r * Math.cos(a0) * Math.cos(q) + Y * Math.sin(a0) * Math.sin(q));
    return [Math.round((a / DR) * 1e6), wrapLon(Math.round(c.at[1] + (d / DR) * 1e6))];
  }
  if (c.tilt) { const D = 1.5 * Math.max(c.h, 1), s = Math.sin(c.tilt * DR), q = D * Math.cos(c.tilt * DR) + Y * s; if (q <= D * 0.02) return null; const y = (Y * D) / q; X = (X * (D - y * s)) / D; Y = y; }
  const t = c.turn * DR, S = 256 * 2 ** c.zoom, mx = MX(c.at[1]) + (X * Math.cos(t) - Y * Math.sin(t)) / S, my = MY(c.at[0]) + (X * Math.sin(t) + Y * Math.cos(t)) / S;
  if (my < 0 || my > 1) return null;
  return [Math.round((Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) / DR) * 1e6), wrapLon(Math.round((mx * 360 - 180) * 1e6))];
}
const wrapLon = (u: number): number => { const m = (((u + 180_000_000) % 360_000_000) + 360_000_000) % 360_000_000; return m - 180_000_000; };
/** Drag: the place under the finger stays under the finger. */
export function mpDrag(c: MpCam, fx: number, fy: number, tx: number, ty: number): MpCam {
  const a = mpUnproject(c, fx, fy), b = mpUnproject(c, tx, ty);
  if (!a || !b) return c;
  let d = a[1] - b[1]; if (d > 180_000_000) d -= 360_000_000; if (d < -180_000_000) d += 360_000_000;
  return { ...c, at: [Math.max(-85_000_000, Math.min(85_000_000, c.at[0] + a[0] - b[0])), wrapLon(c.at[1] + d)] };
}
/** Nearer or farther around a point, which stays where it is. */
export function mpZoomAt(c: MpCam, zoom: number, x: number, y: number): MpCam {
  const z = Math.max(MP_ZOOM.min, Math.min(MP_ZOOM.max, zoom)), keep = mpUnproject(c, x, y), n = { ...c, zoom: z };
  if (!keep) return n;
  const now = mpProject(n, keep);
  return now ? mpDrag(n, now.x, now.y, x, y) : n;
}
/** The view that holds all these places with room round them. */
export function mpFit(pts: readonly LocPlace[], w: number, h: number, room = 48, max = 17): MpCam {
  const base = pts[0]![1], lon = pts.map((p) => { let d = p[1] - base; if (d > 180_000_000) d -= 360_000_000; if (d < -180_000_000) d += 360_000_000; return base + d; }), lat = pts.map((p) => p[0]), lo = Math.min(...lon), hi = Math.max(...lon), s = Math.min(...lat), n = Math.max(...lat);
  const my = (MY(s) + MY(n)) / 2, at: LocPlace = [Math.round((Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) / DR) * 1e6), wrapLon(Math.round((lo + hi) / 2))];
  const zx = Math.log2(Math.max(1, w - 2 * room) / Math.max(1e-9, ((hi - lo) / 360e6) * 256)), zy = Math.log2(Math.max(1, h - 2 * room) / Math.max(1e-9, (MY(s) - MY(n)) * 256));
  return { at, zoom: Math.max(MP_ZOOM.min, Math.min(max, zx, zy)), turn: 0, tilt: 0, w, h };
}
/** A round length for the scale bar: whole metres (or feet) and its pixels. */
export function mpScale(c: MpCam, miles: boolean, max_px = 120): { value: number; unit: "m" | "km" | "ft" | "mi"; px: number } {
  const mpp = (40_075_016.686 * Math.cos((c.at[0] / 1e6) * DR)) / (256 * 2 ** c.zoom), top = mpp * max_px, big = miles ? 1609.344 : 1000, small = miles ? 0.3048 : 1, far = top >= big, u = far ? big : small, v = top / u, p = 10 ** Math.floor(Math.log10(v)), value = p * (v / p >= 5 ? 5 : v / p >= 2 ? 2 : 1);
  return { value, unit: far ? (miles ? "mi" : "km") : miles ? "ft" : "m", px: Math.round((value * u) / mpp) };
}

interface Shape { m: Float64Array; box: [number, number, number, number] }
const shape = (pts: readonly LocPlace[]): Shape => { const m = new Float64Array(pts.length * 2); let a = 1, b = 1, c = 0, d = 0; pts.forEach((p, i) => { let x = MX(p[1]); const y = MY(p[0]); if (i) x -= Math.round(x - m[2 * i - 2]!); m[2 * i] = x; m[2 * i + 1] = y; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }); return { m, box: [a, b, c, d] }; };

/** What the map holds: kept ready for drawing, found quickly by place. */
export class MpScene {
  lines: (Shape & { c: MpClass; name: string; pts: readonly LocPlace[] })[]; areas: (Shape & MpAreaIn)[]; labels: MpLabelIn[];
  private cells = new Map<number, number[]>();
  private static readonly G = 8_192;
  constructor(d: { lines: readonly MpLineIn[]; areas?: readonly MpAreaIn[]; labels?: readonly MpLabelIn[] }) {
    this.lines = d.lines.map((l) => ({ ...shape(l.pts), c: l.c, name: l.name ?? "", pts: l.pts }));
    this.areas = (d.areas ?? []).map((a) => ({ ...shape(a.pts), ...a })); this.labels = [...(d.labels ?? [])].sort((a, b) => a.rank - b.rank);
    this.lines.forEach((l, i) => { const G = MpScene.G, [a, b, c, e] = l.box.map((v) => Math.floor(v * G)) as [number, number, number, number]; if ((c - a) * (e - b) > 4_096) { (this.cells.get(-1) ?? this.cells.set(-1, []).get(-1)!).push(i); return; } for (let x = a; x <= c; x++) for (let y = b; y <= e; y++) { const k = x * G + y; (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push(i); } });
  }
  near(box: readonly [number, number, number, number]): number[] {
    const G = MpScene.G, [a, b, c, d] = box.map((v) => Math.floor(v * G)) as [number, number, number, number], out = new Set<number>(this.cells.get(-1) ?? []);
    if ((c - a + 1) * (d - b + 1) > 20_000) return this.lines.map((_, i) => i);
    for (let x = a; x <= c; x++) for (let y = b; y <= d; y++) for (const i of this.cells.get(x * G + y) ?? []) out.add(i);
    return [...out];
  }
}

/** A road is as wide as it is on the ground once that can be seen, and never thinner than a clear line before. */
const widthOf = (c: MpClass, z: number, mpp: number): number => { const [from, thin, wide] = ({ motorway: [6, 4, 15], main: [9, 3.4, 11], road: [12, 2.6, 7.5], path: [14, 1.6, 2.5], border: [1, 1.6, 0] } as const)[c]; return z < from ? 0 : Math.max(Math.min(thin, 0.8 + (z - from) * 0.45), wide / mpp); };

/** The part of a straight piece that is on the screen, as shares from its start, or null. */
function seenPart(a: { x: number; y: number }, b: { x: number; y: number }, w: number, h: number): [number, number] | null {
  let f = 0, t = 1;
  for (const [p, q] of [[a.x - b.x, a.x], [b.x - a.x, w - a.x], [a.y - b.y, a.y], [b.y - a.y, h - a.y]] as const) { if (p === 0) { if (q < 0) return null; } else if (p < 0) f = Math.max(f, q / p); else t = Math.min(t, q / p); }
  return f < t ? [f, t] : null;
}

/** Draws everything once. Returns what was drawn, so a screen can say it in words and find what was tapped. */
export function mpDraw(g: CanvasRenderingContext2D, s: MpScene, c: MpCam, style: MpStyle, o: MpOver = {}, font = "sans-serif", world: MpScene | null = null): { roads: number; names: string[]; hits: { id: string; x: number; y: number; r: number }[] } {
  const P = MAP_STYLES[style], globe = mpGlobe(c), cx = c.w / 2, cy = (c.h * (c.pivot ?? 50)) / 100, z = c.zoom, mppAt = (40_075_016.686 * Math.cos((c.at[0] / 1e6) * DR)) / (256 * 2 ** c.zoom), names: string[] = [], hits: { id: string; x: number; y: number; r: number }[] = [];
  g.save(); g.lineJoin = "round"; g.lineCap = "round";
  g.fillStyle = globe ? P.halo : world ? P.water : P.land; g.fillRect(0, 0, c.w, c.h);
  if (globe) { g.beginPath(); g.arc(cx, cy, radius(c), 0, 7); g.fillStyle = P.water; g.fill(); }
  const turnOf = (b: readonly number[]): number => Math.round((b[0]! + b[2]!) / 2 - MX(c.at[1]));   // a whole shape is moved round the world, never one of its points
  const put = ({ m, box: b }: Shape, close: boolean): boolean => {
    const off = globe ? 0 : turnOf(b);
    let pen = false, any = false;
    for (let i = 0; i < m.length; i += 2) {
      const q = globe ? mpProject(c, [(Math.atan(Math.sinh(Math.PI * (1 - 2 * m[i + 1]!))) / DR) * 1e6, (m[i]! * 360 - 180) * 1e6]) : flat(c, m[i]! - off, m[i + 1]!, cx, cy);
      if (!q) { if (!close) pen = false; continue; }
      if (pen) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y);
      pen = any = true;
    }
    if (close && any) g.closePath();
    return any;
  };
  const seen = ([[0, 0], [c.w, 0], [0, c.h], [c.w, c.h], [cx, cy]] as const).map(([x, y]) => mpUnproject(c, x, y)), sky = seen.some((q) => !q), far = 2 ** -Math.max(1, z - 4), mx = MX(c.at[1]), my = MY(c.at[0]);
  const near1 = (q: LocPlace | null): number => { const x = MX(q![1]); return x - Math.round(x - mx); };
  const box: [number, number, number, number] = sky || globe ? [mx - far, my - far, mx + far, my + far] : [Math.min(...seen.map(near1)), Math.min(...seen.map((q) => MY(q![0]))), Math.max(...seen.map(near1)), Math.max(...seen.map((q) => MY(q![0])))];
  const hit = (b: readonly number[]): boolean => globe || box[2] - box[0] > 0.5 || (b[0]! - turnOf(b) <= box[2] && b[2]! - turnOf(b) >= box[0] && b[1]! <= box[3] && b[3]! >= box[1]);
  for (const w of world ? [world, s] : [s]) for (const kind of ["land", "park", "water"] as const) { g.beginPath(); let any = false; for (const a of w.areas) if (a.c === kind && hit(a.box) && put(a, true)) any = true; if (any) { g.fillStyle = P[kind]; g.fill("evenodd"); } }
  const vis = s.near(box).map((i) => s.lines[i]!).filter((l) => hit(l.box)), all = world ? [...world.lines, ...vis] : vis;
  let roads = 0;
  for (const cl of ["border", "path", "road", "main", "motorway"] as const) {
    const w = widthOf(cl, z, mppAt);
    if (!w) continue;
    g.beginPath(); let n = 0; for (const l of all) if (l.c === cl && put(l, false)) n++;
    if (!n) continue;
    if (cl !== "border") roads += n;
    if (cl === "border" || cl === "path") { g.setLineDash(cl === "border" ? [6, 4] : [4, 3]); g.strokeStyle = cl === "border" ? P.border : P.path; g.lineWidth = w; g.stroke(); g.setLineDash([]); continue; }
    if (w > 2) { g.strokeStyle = cl === "road" ? P.casing : P.main_casing; g.lineWidth = w + 2; g.stroke(); }
    g.strokeStyle = P[cl === "road" ? "road" : cl]; g.lineWidth = w; g.stroke();
  }
  if (z >= 15 && !globe) for (const a of s.areas) if (a.c === "building" && hit(a.box)) {
    const up = c.tilt && a.high_m ? ((a.high_m * 256 * 2 ** z) / (40_075_016.686 * Math.cos((c.at[0] / 1e6) * DR))) * Math.sin(c.tilt * DR) : 0;
    g.beginPath(); if (put(a, true)) { g.fillStyle = up ? P.casing : P.building; g.fill(); }
    if (up) { g.save(); g.translate(0, -up); g.beginPath(); put(a, true); g.fillStyle = P.building; g.fill(); g.strokeStyle = P.casing; g.lineWidth = 1; g.stroke(); g.restore(); }
  }
  const path = (pts: readonly LocPlace[]): void => { g.beginPath(); let pen = false; for (const p of pts) { const q = mpProject(c, p); if (!q) { pen = false; continue; } if (pen) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); pen = true; } };
  if (o.grid) { g.strokeStyle = P.border; g.lineWidth = 0.7; g.globalAlpha = 0.7; const step = z < 3 ? 30e6 : z < 6 ? 10e6 : z < 9 ? 1e6 : z < 13 ? 1e5 : 1e4; for (let i = -9; i <= 9; i++) { const la = Math.round(c.at[0] / step + i) * step, lo = Math.round(c.at[1] / step + i) * step; if (Math.abs(la) <= 85e6) path(Array.from({ length: 73 }, (_, k) => [la, wrapLon(lo - i * step + (k - 36) * Math.min(5e6, step / 2))] as LocPlace)); g.stroke(); path(Array.from({ length: 69 }, (_, k) => [Math.max(-85e6, Math.min(85e6, c.at[0] + (k - 34) * Math.min(2.5e6, step / 2))), wrapLon(lo)] as LocPlace)); g.stroke(); } g.globalAlpha = 1; }
  for (const a of o.areas ?? []) { path([...a.pts, a.pts[0]!]); g.globalAlpha = 0.18; g.fillStyle = a.colour ?? P.mine; g.fill(); g.globalAlpha = 1; g.strokeStyle = a.colour ?? P.mine; g.lineWidth = 2; g.stroke(); }
  if (o.route?.length) { path(o.route); g.strokeStyle = P.halo; g.lineWidth = 11; g.stroke(); g.strokeStyle = P.mine; g.lineWidth = 7; g.stroke(); }
  if (o.done?.length) { path(o.done); g.strokeStyle = P.border; g.lineWidth = 7; g.stroke(); }

  // names: the most important first, never one over another, each street once
  const taken: [number, number, number, number][] = [], room = (x: number, y: number, w: number, h: number): boolean => { const b: [number, number, number, number] = [x - w / 2 - 3, y - h / 2 - 2, x + w / 2 + 3, y + h / 2 + 2]; if (b[0] < 0 || b[1] < 0 || b[2] > c.w || b[3] > c.h || taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) return false; taken.push(b); return true; };
  const write = (t: string, x: number, y: number, px: number, turn: number, colour: string, bold: boolean): void => { g.save(); g.translate(x, y); g.rotate(turn); g.font = `${bold ? 600 : 500} ${px}px ${font}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 3; g.strokeStyle = P.halo; g.strokeText(t, 0, 0); g.fillStyle = colour; g.fillText(t, 0, 0); g.restore(); };
  for (const p of o.pins ?? []) { const q = mpProject(c, p.at); if (q) taken.push([q.x - 14, q.y - 34, q.x + 14, q.y + 4]); }
  for (const l of [...(world?.labels ?? []), ...s.labels]) { if (l.rank > z) continue; const q = mpProject(c, l.at); if (!q) continue; const px = Math.max(12, Math.min(20, 21 - l.rank)); g.font = `600 ${px}px ${font}`; if (room(q.x, q.y, g.measureText(l.name).width, px)) { write(l.name, q.x, q.y, px, 0, l.water ? P.water_label : P.label, true); names.push(l.name); } }
  if (z >= 14) {
    const long = new Map<string, { x: number; y: number; a: number; n: number }>();
    for (const l of vis) { if (!l.name || (l.c === "road" && z < 15.5)) continue; for (let i = 1; i < l.pts.length; i++) { const a = mpProject(c, l.pts[i - 1]!), b = mpProject(c, l.pts[i]!); if (!a || !b) continue; const v = seenPart(a, b, c.w, c.h); if (!v) continue; const [f, t] = v, n = Math.hypot(b.x - a.x, b.y - a.y) * (t - f), x = a.x + ((b.x - a.x) * (f + t)) / 2, y = a.y + ((b.y - a.y) * (f + t)) / 2; if (n > (long.get(l.name)?.n ?? 0)) long.set(l.name, { x, y, a: Math.atan2(b.y - a.y, b.x - a.x), n }); } }
    for (const [t, l] of [...long].sort((a, b) => b[1].n - a[1].n).slice(0, 60)) { g.font = `500 12px ${font}`; const w = g.measureText(t).width; if (w > l.n * 1.6 + 30) continue; let a = l.a; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; if (room(l.x, l.y, Math.abs(w * Math.cos(a)) + 12, Math.abs(w * Math.sin(a)) + 12)) { write(t, l.x, l.y, 12, a, P.label, false); names.push(t); } }
  }
  for (const p of o.news ?? []) { const q = mpProject(c, p); if (!q) continue; g.beginPath(); g.moveTo(q.x, q.y - 12); g.lineTo(q.x + 12, q.y + 9); g.lineTo(q.x - 12, q.y + 9); g.closePath(); g.fillStyle = P.main; g.strokeStyle = P.label; g.lineWidth = 2; g.fill(); g.stroke(); write("!", q.x, q.y + 2, 13, 0, style === "dark" || style === "satellite" ? P.halo : P.label, true); }
  if (o.me) {
    const q = mpProject(c, o.me.at), mpp = (40_075_016.686 * Math.cos((o.me.at[0] / 1e6) * DR)) / (256 * 2 ** z);
    if (q) { const r = Math.min(200, o.me.acc_m / mpp); if (r > 12) { g.beginPath(); g.ellipse(q.x, q.y, r, r * Math.cos(c.tilt * DR), 0, 0, 7); g.globalAlpha = 0.15; g.fillStyle = P.mine; g.fill(); g.globalAlpha = 1; } g.save(); g.translate(q.x, q.y); if (o.me.estimated) g.setLineDash([3, 3]); g.fillStyle = P.mine; g.strokeStyle = P.halo; g.lineWidth = 3; g.beginPath(); if (o.me.turn === null) g.arc(0, 0, 9, 0, 7); else { g.rotate((o.me.turn - c.turn) * DR); g.moveTo(0, -15); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); } g.fill(); g.stroke(); g.restore(); }
  }
  for (const p of o.pins ?? []) {
    const q = mpProject(c, p.at);
    if (!q || q.x < -40 || q.y < -40 || q.x > c.w + 40 || q.y > c.h + 40) continue;
    const col = p.chosen ? P.mine : p.colour ?? P.label;
    g.fillStyle = col; g.strokeStyle = P.halo; g.lineWidth = 2.5; g.beginPath();
    if (p.n && p.n > 1) { const r = 12 + Math.min(14, 4 * Math.log10(p.n)); g.arc(q.x, q.y, r, 0, 7); g.fill(); g.stroke(); g.fillStyle = P.halo; g.font = `600 12px ${font}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(p.name ?? String(p.n), q.x, q.y); hits.push({ id: p.id, x: q.x, y: q.y, r }); continue; }
    if (p.turn !== undefined) { g.save(); g.translate(q.x, q.y); g.rotate((p.turn - c.turn) * DR); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.fill(); g.stroke(); g.restore(); hits.push({ id: p.id, x: q.x, y: q.y, r: 14 }); }
    else { const r = p.chosen ? 12 : 9, h = p.chosen ? 32 : 25; g.moveTo(q.x, q.y); g.bezierCurveTo(q.x - r * 0.5, q.y - h * 0.4, q.x - r, q.y - h * 0.45, q.x - r, q.y - h + r); g.arc(q.x, q.y - h + r, r, Math.PI, 0); g.bezierCurveTo(q.x + r, q.y - h * 0.45, q.x + r * 0.5, q.y - h * 0.4, q.x, q.y); g.fill(); g.stroke(); g.beginPath(); g.arc(q.x, q.y - h + r, r * 0.38, 0, 7); g.fillStyle = P.halo; g.fill(); hits.push({ id: p.id, x: q.x, y: q.y - h + r, r: 22 }); }
    if (p.name && (p.chosen || z >= 14)) { g.font = `600 13px ${font}`; const w = g.measureText(p.name).width; if (room(q.x, q.y + 12, w, 13)) { write(p.name, q.x, q.y + 12, 13, 0, P.label, true); names.push(p.name); } }
  }
  g.font = `500 11px ${font}`; g.textAlign = "right"; g.textBaseline = "bottom"; g.lineWidth = 3; g.strokeStyle = P.halo; g.strokeText(MAP_REG.credit, c.w - 6, c.h - 4); g.fillStyle = P.label; g.fillText(MAP_REG.credit, c.w - 6, c.h - 4);
  g.restore();
  return { roads, names, hits };
}
/** What a tap touched: the nearest thing, at least a fingertip wide. */
export const mpTap = (hits: readonly { id: string; x: number; y: number; r: number }[], x: number, y: number): string | null => hits.map((h) => ({ id: h.id, d: Math.hypot(h.x - x, h.y - y), r: Math.max(22, h.r) })).filter((h) => h.d <= h.r).sort((a, b) => a.d - b.d)[0]?.id ?? null;
