/** The cameras of a place on a drawing of its building, and new cameras tried on it before anybody buys them (CCTV UPDATE 89;
 *  catalog/cctv.v1.json "drawing"). The drawing is a layout as LynkLayout keeps it (ts/src/placeplan.ts), to scale: rooms, doors and walls.
 *  A wall stops what a camera sees and a door does not. How far a camera sees somebody, knows them again or tells who it is comes from its
 *  angle and pixels, as EN IEC 62676-4 counts them; it is always an estimate. Screens: ts/src/camdraw.ts. */
import { CCTV_RULES } from "./cctv.generated.js";
import { cvBytesADay } from "./cctv.js";
import { cmNo, type CmRes, type LiveCameras } from "./camlive.js";
import { LAYOUTS } from "./layouts.generated.js";
import { PlacePlan, ppAround, type PpPart } from "./placeplan.js";

const CD = CCTV_RULES.drawing;
export type CdKind = keyof typeof CD.kinds;
export const CD_KINDS = Object.keys(CD.kinds) as CdKind[];
/** How many steps of the drawing one metre is. */
export const CD_M = 100 / LAYOUTS.unit_cm;
/** A camera on the drawing: a real one, or one that is only planned (camera is empty). Its place is in steps of the drawing. */
export interface CdSpot { id: string; camera: string; kind: CdKind; x: number; y: number; dir: number }
export interface CdBox { x: number; y: number; w: number; h: number }
export interface CdDrawing { P: PlacePlan; box: CdBox; photo: { src: string; k: number } | null; spots: CdSpot[]; back: string[] }
type CdLine = readonly [number, number, number, number];

/** How far, in whole metres, a camera shows somebody with this many pixels on a metre. */
export function cdFar(kind: CdKind, ppm: number): number { const k = CD.kinds[kind], wide = k.view >= 180 ? (k.view * Math.PI) / 180 : 2 * Math.tan((k.view * Math.PI) / 360); return Math.floor(k.pixels / (wide * ppm)); }
/** Steps across and down: every square is as wide as it is high. */
export function cdSquares(b: CdBox, across: number = CD.across): { cols: number; rows: number; side: number } { const cols = across, side = b.w / cols; return { cols, rows: Math.max(1, Math.round(b.h / side)), side }; }

export class LiveCameraDrawing {
  readonly at: Record<string, CdDrawing> = {};
  private n = 0;
  /** How many squares lie side by side: fewer on a phone, so that a finger never takes the wrong one. */
  across: number = CD.across;
  constructor(private cams: LiveCameras) {}
  private may(by: string): boolean { return this.cams.may(by, "set_up"); }
  /** A drawing made here is one floor of this many metres. */
  start(site: string, wide: number, deep: number, by: string): CmRes {
    if (!this.may(by)) return cmNo("not_allowed"); if (!this.cams.site(site)) return cmNo("no_site");
    if ([wide, deep].some((n) => !Number.isInteger(n) || n < CD.least_m || n > CD.most_m) || deep > wide * 3 || wide > deep * 5) return cmNo("not_whole");
    this.at[site] = { P: new PlacePlan(), box: { x: 0, y: 0, w: Math.round(wide * CD_M), h: Math.round(deep * CD_M) }, photo: null, spots: this.at[site]?.spots.filter((s) => s.camera) ?? [], back: [] }; this.inside(site); return { ok: true };
  }
  /** A layout made in LynkLayout, already read and checked by ts/src/planfile.ts plfRead. Its guests stay out. */
  open(site: string, book: string, by: string): CmRes {
    if (!this.may(by)) return cmNo("not_allowed"); const P = PlacePlan.from(JSON.stringify({ ...(JSON.parse(book) as object), guests: [], at_table: {}, answers: {} })), l = P.seen.map(ppAround); if (!l.length) return cmNo("shape");
    const x = Math.min(...l.map((b) => b.x0)) - 30, y = Math.min(...l.map((b) => b.y0)) - 30, box = { x, y, w: Math.max(...l.map((b) => b.x1)) + 30 - x, h: Math.max(...l.map((b) => b.y1)) + 30 - y };
    this.at[site] = { P, box, photo: null, spots: this.at[site]?.spots ?? [], back: [] }; this.inside(site); return { ok: true };
  }
  private inside(site: string): void { const d = this.at[site]!, b = d.box; for (const s of d.spots) { s.x = Math.max(b.x, Math.min(b.x + b.w, s.x)); s.y = Math.max(b.y, Math.min(b.y + b.h, s.y)); } }
  private keep(d: CdDrawing): void { d.back.push(JSON.stringify([d.P.book, d.spots])); if (d.back.length > 50) d.back.shift(); }
  undo(site: string, by: string): CmRes { const d = this.at[site], x = d?.back.pop(); if (!d || !x || !this.may(by)) return cmNo("not_allowed"); const [book, spots] = JSON.parse(x) as [string, CdSpot[]]; d.P = PlacePlan.from(book); d.spots = spots; return { ok: true }; }
  /** A picture of a plan under the drawing; `k` is its height for a width of one. */
  photo(site: string, src: string, k: number, by: string): CmRes { const d = this.at[site]; if (!d || !this.may(by)) return cmNo("not_allowed"); d.photo = src ? { src, k } : null; return { ok: true }; }
  /** The middle of a square. */
  spotOf(site: string, i: number): [number, number] { const d = this.at[site]!, q = cdSquares(d.box, this.across); return [Math.round(d.box.x + ((i % q.cols) + 0.5) * q.side), Math.round(d.box.y + (Math.floor(i / q.cols) + 0.5) * (d.box.h / q.rows))]; }
  /** A room from one square to another, both of them in it. */
  room(site: string, a: number, b: number, name: string, by: string): CmRes {
    const d = this.at[site]; if (!d || !this.may(by)) return cmNo("not_allowed"); if (!name.trim()) return cmNo("name_missing");
    const q = cdSquares(d.box, this.across), tall = d.box.h / q.rows, c = [a % q.cols, b % q.cols].sort((x, y) => x - y) as [number, number], r = [Math.floor(a / q.cols), Math.floor(b / q.cols)].sort((x, y) => x - y) as [number, number], w = (c[1] - c[0] + 1) * q.side, h = (r[1] - r[0] + 1) * tall;
    this.keep(d); const id = d.P.add("area", Math.round(d.box.x + c[0] * q.side + w / 2), Math.round(d.box.y + r[0] * tall + h / 2), { room: 1, w: Math.round(w), h: Math.round(h), section: d.P.section("", 0) }); d.P.rename(id, name); return { ok: true, id };
  }
  /** A door in the nearest wall of a room. */
  door(site: string, i: number, by: string): CmRes {
    const d = this.at[site]; if (!d || !this.may(by)) return cmNo("not_allowed"); const [x, y] = this.spotOf(site, i); let best: [number, number, number, boolean] | null = null;
    for (const [x0, y0, x1, y1] of cdWalls(d.P)) { const px = Math.max(Math.min(x0, x1), Math.min(Math.max(x0, x1), x)), py = Math.max(Math.min(y0, y1), Math.min(Math.max(y0, y1), y)), far = Math.hypot(px - x, py - y); if (!best || far < best[0]) best = [far, px, py, Math.abs(x1 - x0) >= Math.abs(y1 - y0)]; }
    if (!best) return cmNo("no_wall"); this.keep(d); const long = Math.round(CD_M), id = d.P.add("thing", Math.round(best[1]), Math.round(best[2]), { what: "door", w: best[3] ? long : 20, h: best[3] ? 20 : long }); return { ok: true, id };
  }
  /** A room or a door goes. */
  away(site: string, part: string, by: string): CmRes { const d = this.at[site]; if (!d || !this.may(by)) return cmNo("not_allowed"); this.keep(d); return d.P.remove([part]) === "ok" ? { ok: true } : cmNo("shape"); }
  /** A camera of the site, or a new one that is only planned, on a square of the drawing. */
  put(site: string, i: number, what: { camera?: string; kind: CdKind; dir?: number }, by: string): CmRes {
    const d = this.at[site]; if (!d || !this.may(by)) return cmNo("not_allowed"); const c = what.camera ?? ""; if (c && this.cams.camera(c)?.site !== site) return cmNo("no_camera"); if (!c && d.spots.filter((s) => !s.camera).length >= CD.most_new) return cmNo("too_many");
    const [x, y] = this.spotOf(site, i), was = c ? d.spots.find((s) => s.camera === c) : undefined; this.keep(d); if (was) { Object.assign(was, { x, y, kind: what.kind }); return { ok: true, id: was.id }; }
    const id = `cd${++this.n}`, b = d.box; d.spots.push({ id, camera: c, kind: what.kind, x, y, dir: what.dir ?? cdTurn(Math.round((Math.atan2(b.y + b.h / 2 - y, b.x + b.w / 2 - x) * 180) / Math.PI / 15) * 15) }); return { ok: true, id };
  }
  spot(site: string, id: string): CdSpot | undefined { return this.at[site]?.spots.find((s) => s.id === id); }
  /** Half a metre to a side, never off the drawing; or turned by so many degrees; or another kind. */
  change(site: string, id: string, x: { dx?: number; dy?: number; turn?: number; kind?: CdKind; camera?: string }, by: string): CmRes {
    const d = this.at[site], s = this.spot(site, id); if (!d || !s || !this.may(by)) return cmNo("not_allowed"); if (x.camera && (this.cams.camera(x.camera)?.site !== site)) return cmNo("no_camera"); this.keep(d); const half = CD_M / 2;
    s.x = Math.round(s.x + (x.dx ?? 0) * half); s.y = Math.round(s.y + (x.dy ?? 0) * half); s.dir = cdTurn(s.dir + (x.turn ?? 0)); if (x.kind) s.kind = x.kind; if (x.camera) { d.spots = d.spots.filter((q) => q === s || q.camera !== x.camera); s.camera = x.camera; } this.inside(site); return { ok: true, id };
  }
  out(site: string, id: string, by: string): CmRes { const d = this.at[site]; if (!d || !this.may(by)) return cmNo("not_allowed"); this.keep(d); d.spots = d.spots.filter((s) => s.id !== id); return { ok: true }; }
  /** What a camera sees of the floor, as the corners of a shape: as far as it sees that somebody can be known again, and never through a wall. */
  sees(site: string, s: CdSpot, ppm: number = CD.know_ppm): [number, number][] {
    const d = this.at[site]!, k = CD.kinds[s.kind], far = Math.max(1, cdFar(s.kind, ppm)) * CD_M, walls = cdWalls(d.P), doors = cdDoors(d.P), all = k.angle >= 360, steps = all ? 72 : Math.max(8, Math.round(k.angle / 4)), out: [number, number][] = all ? [] : [[s.x, s.y]];
    for (let i = 0; i <= steps - (all ? 1 : 0); i++) { const a = ((all ? (360 * i) / steps : s.dir - k.angle / 2 + (k.angle * i) / steps) * Math.PI) / 180, r = cdRay(s.x, s.y, Math.cos(a), Math.sin(a), far, walls, doors); out.push([Math.round(s.x + Math.cos(a) * r), Math.round(s.y + Math.sin(a) * r)]); }
    return out;
  }
  /** How much of the rooms (or of the whole floor while no room is drawn) the cameras see, in whole percent. */
  covered(site: string, which: (s: CdSpot) => boolean = () => true): number {
    const d = this.at[site]!, shapes = d.spots.filter((s) => which(s) && (!s.camera || !this.cams.camera(s.camera)?.off)).map((s) => this.sees(site, s)), rooms = d.P.seen.filter((p) => p.kind === "area").map(ppAround), l = rooms.length ? rooms : [{ x0: d.box.x, y0: d.box.y, x1: d.box.x + d.box.w, y1: d.box.y + d.box.h }];
    let all = 0, hit = 0; const step = Math.max(d.box.w, d.box.h) / 60; for (const r of l) for (let x = r.x0 + step / 2; x < r.x1; x += step) for (let y = r.y0 + step / 2; y < r.y1; y += step) { all++; if (shapes.some((p) => cdIn(p, x, y))) hit++; }
    return all ? Math.floor((hit * 100) / all) : 0;
  }
  /** What the planned cameras need: how many of each kind, room on a disk for the days the place keeps, and what they send together. */
  needs(site: string, days: number): { kinds: { kind: CdKind; n: number }[]; n: number; bytes: number; kbps: number } {
    const l = this.at[site]?.spots.filter((s) => !s.camera) ?? [], rate = (s: CdSpot): number => CD.kinds[s.kind].kbps;
    return { kinds: CD_KINDS.map((kind) => ({ kind, n: l.filter((s) => s.kind === kind).length })).filter((x) => x.n), n: l.length, bytes: l.reduce((n, s) => n + cvBytesADay(rate(s), 1440, 10_000), 0) * days, kbps: l.reduce((n, s) => n + rate(s), 0) };
  }
}
const cdTurn = (n: number): number => ((n % 360) + 360) % 360;
/** The walls of a drawing: the sides of its rooms and every wall that was drawn. */
export function cdWalls(P: PlacePlan): CdLine[] {
  return P.seen.filter((p) => p.kind === "area" || p.what === "wall").flatMap((p): CdLine[] => { if (p.kind !== "area") { const a = (p.turn * Math.PI) / 180, long = p.w >= p.h, r = (long ? p.w : p.h) / 2, c = long ? Math.cos(a) : -Math.sin(a), s = long ? Math.sin(a) : Math.cos(a); return [[p.x - r * c, p.y - r * s, p.x + r * c, p.y + r * s]]; } const b = ppAround(p); return [[b.x0, b.y0, b.x1, b.y0], [b.x1, b.y0, b.x1, b.y1], [b.x1, b.y1, b.x0, b.y1], [b.x0, b.y1, b.x0, b.y0]]; });
}
const cdDoors = (P: PlacePlan): PpPart[] => P.seen.filter((p) => p.what === "door" || p.what === "exit");
function cdRay(x: number, y: number, dx: number, dy: number, far: number, walls: readonly CdLine[], doors: readonly PpPart[]): number {
  let r = far; const open = doors.map(ppAround);
  for (const [x0, y0, x1, y1] of walls) {
    const ex = x1 - x0, ey = y1 - y0, det = dx * ey - dy * ex; if (Math.abs(det) < 1e-9) continue; const t = ((x0 - x) * ey - (y0 - y) * ex) / det, u = ((x0 - x) * dy - (y0 - y) * dx) / det;
    if (t < 8 || t >= r || u < -0.001 || u > 1.001) continue; const px = x + dx * t, py = y + dy * t; if (open.some((b) => px >= b.x0 - 8 && px <= b.x1 + 8 && py >= b.y0 - 8 && py <= b.y1 + 8)) continue; r = t;
  }
  return r;
}
/** Whether a place lies inside a shape. */
export function cdIn(p: readonly (readonly [number, number])[], x: number, y: number): boolean { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i]!, [xj, yj] = p[j]!; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on; } return on; }
