/** The inside of a building on LynkMap (MAP 51; section 9 with LynkStock): the organisation's own LynkLayout, opened by its owner or a manager once it is confirmed. Rooms, sections
 *  and goods are found by name, also misspelt, and the way there is worked out on the device round walls, shelves and counters, over stairs or lifts, or without stairs. A phone's
 *  position is not known inside, so a way starts at a door or at a place the person chooses. What the organisation hides is never drawn, named, found or walked through.
 *  Rules: catalog/map.v1.json inside. Words: web/map (mp_in_). */
import { MAP_REG } from "./map.generated.js";
import { mpDiffer } from "./maplive.js";
import { mpFold } from "./mapgeo.js";
import { LAYOUTS } from "./layouts.generated.js";
import { PlacePlan, ppSeats, ppTable } from "./placeplan.js";
import type { PpBook, PpPart } from "./placeplan.js";

const INR = MAP_REG.inside, IN_CM = LAYOUTS.unit_cm, inU = (cm: number): number => cm / IN_CM, inFloor = (p: PpPart): number => p.floor ?? 0;
export interface InGood { name: string; /** The part of the layout where it stands, by its name. */ at: string }
export interface InRes { ok: boolean; why?: "not_allowed" | "not_confirmed" | "plan" | "none" | "no_door" | "many" }
export interface InFound { part: string; name: string; floor: number; good: string }
export interface InPoint { x: number; y: number; floor: number }
export type InStep = { k: "start" | "left" | "right" | "stairs" | "lift" | "there"; m: number; to?: number; by?: string };
export interface InWay { points: InPoint[]; m: number; s: number; steps: InStep[] }
export interface InHost { /** Whether this person is an owner or a manager of the organisation, and whether its LynkMap plan has maps inside buildings. */ role: (who: string, org: string) => string; has: (org: string) => boolean }
interface InShown { org: string; plan: PlacePlan; hidden: Set<string>; goods: InGood[] }

/** What others get: no guests, answers, prices or limits, and nothing hidden. */
export function inPublic(P: PlacePlan, hidden: ReadonlySet<string>): PlacePlan {
  const b = JSON.parse(P.book) as PpBook, out = new PlacePlan(); const parts = b.parts.filter((p) => !hidden.has(p.id)), used = new Set(parts.map((p) => p.section));
  const book: PpBook = { ...b, parts, sections: b.sections.filter((s) => used.has(s.id)).map((s) => ({ id: s.id, name: s.name, colour: s.colour, price: 0 })), guests: [], at_table: {}, answers: {}, most: 0, priv: false }; delete (book as { kept?: unknown }).kept; out.b = book; return out;
}

/** One floor as squares somebody can stand on. */
class InGrid {
  readonly x0: number; readonly y0: number; readonly c: number; readonly w: number; readonly h: number; private shut: Uint8Array; private solid: PpPart[];
  constructor(parts: readonly PpPart[], box: { x0: number; y0: number; x1: number; y1: number }, closed: ReadonlySet<string>) {
    this.solid = parts.filter(inSolid); const o = inU(140); this.x0 = box.x0 - o; this.y0 = box.y0 - o; const W = box.x1 - box.x0 + 2 * o, H = box.y1 - box.y0 + 2 * o; let c = inU(INR.cell_cm); while ((W / c) * (H / c) > INR.most_cells) c *= 1.25; this.c = c; this.w = Math.max(1, Math.ceil(W / c)); this.h = Math.max(1, Math.ceil(H / c)); this.shut = new Uint8Array(this.w * this.h);
    const r = inU(INR.body_cm); for (const p of parts) { if (closed.has(p.id)) { this.fill(p, 0, 0, ...inHalf(p), 0, false); continue; } if (!inSolid(p)) continue; if (p.kind === "table") { const t = ppTable(p); this.fill(p, 0, 0, t.w / 2, t.h / 2, r, p.shape === "round"); } else if (p.kind === "rows") for (const s of ppSeats(p)) this.fill(p, s.x, s.y, 14, 14, 0, false); else this.fill(p, 0, 0, p.w / 2, p.h / 2, r, false); }
    // a door stays open in the wall it stands in
    for (const p of parts) if (!closed.has(p.id) && (p.what === "door" || p.what === "exit" || p.what === "stairs" || p.what === "lift")) this.fill(p, 0, 0, p.w / 2, Math.max(p.h / 2, inU(60)), 0, false, 0);
  }
  private fill(p: PpPart, ox: number, oy: number, hw: number, hh: number, r: number, round: boolean, to = 1): void {
    const t = (p.turn * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t), X = p.x + ox * cs - oy * sn, Y = p.y + ox * sn + oy * cs, R = Math.hypot(hw, hh) + r, a = this.at(X - R, Y - R), z = this.at(X + R, Y + R);
    for (let j = a.j; j <= z.j; j++) for (let i = a.i; i <= z.i; i++) { const q = this.mid(i, j), dx = q.x - X, dy = q.y - Y, u = dx * cs + dy * sn, v = -dx * sn + dy * cs; if (round ? Math.hypot(u, v) < hw + r : Math.abs(u) < hw + r && Math.abs(v) < hh + r) this.shut[j * this.w + i] = to; }
  }
  at(x: number, y: number): { i: number; j: number } { const pull = (n: number, m: number): number => Math.max(0, Math.min(m - 1, n)); return { i: pull(Math.floor((x - this.x0) / this.c), this.w), j: pull(Math.floor((y - this.y0) / this.c), this.h) }; }
  mid(i: number, j: number): { x: number; y: number } { return { x: this.x0 + (i + 0.5) * this.c, y: this.y0 + (j + 0.5) * this.c }; }
  free(i: number, j: number): boolean { return i >= 0 && j >= 0 && i < this.w && j < this.h && !this.shut[j * this.w + i]; }
  /** Every free square a person can touch this part from. */
  round(p: PpPart): number[] {
    const [w, h] = inHalf(p), t = (p.turn * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t), open = !inSolid(p) || p.kind === "area", far = open ? 0 : inU(INR.reach_cm), R = Math.hypot(w, h) + far + this.c, near = far ? this.solid.filter((o) => o !== p && o.kind !== "rows" && o.id !== p.id && Math.hypot(o.x - p.x, o.y - p.y) < R + Math.hypot(...inHalf(o))) : [], a = this.at(p.x - R, p.y - R), z = this.at(p.x + R, p.y + R), out: number[] = [];
    for (let j = a.j; j <= z.j; j++) for (let i = a.i; i <= z.i; i++) { if (!this.free(i, j)) continue; const q = this.mid(i, j), dx = q.x - p.x, dy = q.y - p.y; if (Math.max(Math.abs(dx * cs + dy * sn) - w, Math.abs(-dx * sn + dy * cs) - h) <= Math.max(far, this.c / 2) && this.touches(q, w, h, near, p, cs, sn)) out.push(j * this.w + i); } return out;
  }
  /** Not through a wall: nothing else stands between this square and the nearest edge of the part. */
  private touches(q: { x: number; y: number }, w: number, h: number, near: readonly PpPart[], p: PpPart, cs: number, sn: number): boolean {
    const dx = q.x - p.x, dy = q.y - p.y, u = Math.max(-w, Math.min(w, dx * cs + dy * sn)), v = Math.max(-h, Math.min(h, -dx * sn + dy * cs)), X = p.x + u * cs - v * sn, Y = p.y + u * sn + v * cs, n = Math.max(1, Math.ceil(Math.hypot(X - q.x, Y - q.y) / inU(5)));
    return !near.some((o) => { const t = (o.turn * Math.PI) / 180, c = Math.cos(t), z = Math.sin(t), [a, b] = inHalf(o); for (let k = 0; k < n; k++) { const ex = q.x + ((X - q.x) * k) / n - o.x, ey = q.y + ((Y - q.y) * k) / n - o.y; if (Math.abs(ex * c + ey * z) < a && Math.abs(-ex * z + ey * c) < b) return true; } return false; });
  }
  /** Whether somebody walks straight from one square to another. */
  sees(a: InPoint, b: InPoint): boolean { const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / (this.c / 3))); for (let k = 0; k <= n; k++) { const q = this.at(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n); if (!this.free(q.i, q.j)) return false; } return true; }
}
const IN_FLAT: readonly string[] = ["dance", "walkway", "field", "door", "exit", "stairs", "lift", "toilet", "front"], IN_OPEN: readonly string[] = ["red_carpet", "tent", "canopy", "play", "prayer", "smoking", "photo_corner", "arch", "vehicles"];
const inSolid = (p: PpPart): boolean => p.kind === "table" || p.kind === "rows" || (p.kind === "thing" && !IN_FLAT.includes(p.what) && !IN_OPEN.includes(p.obj ?? ""));
const inHalf = (p: PpPart): [number, number] => { if (p.kind === "table") { const t = ppTable(p); return [t.w / 2, t.h / 2]; } if (p.kind === "rows") { const l = ppSeats(p); return [Math.max(14, ...l.map((s) => Math.abs(s.x) + 14)), Math.max(14, ...l.map((s) => Math.abs(s.y) + 14))]; } return [p.w / 2, p.h / 2]; };

export class LiveInside {
  private all = new Map<string, InShown>();
  constructor(private h: InHost) {}
  /** The organisation opens a building: place is where it stands on the map. */
  show(org: string, place: string, P: PlacePlan, by: string, hidden: readonly string[] = []): InRes {
    if (!(INR.roles as readonly string[]).includes(this.h.role(by, org))) return { ok: false, why: "not_allowed" }; if (!this.h.has(org)) return { ok: false, why: "plan" }; if (!P.ok) return { ok: false, why: "not_confirmed" };
    const was = this.all.get(place); if (was && was.org !== org) return { ok: false, why: "not_allowed" }; const h = new Set(hidden.filter((x) => P.part(x))); if (!P.parts.some((p) => inDoor(p) && !h.has(p.id))) return { ok: false, why: "no_door" };
    this.all.set(place, { org, plan: inPublic(P, new Set()), hidden: h, goods: was?.goods ?? [] }); return { ok: true };
  }
  /** Goods and where they stand, from LynkStock or a list of the organisation's own; a good at a part that is not there is left out and told. */
  goods(org: string, place: string, l: readonly InGood[], by: string): InRes & { left: string[] } {
    const x = this.all.get(place); if (!x || x.org !== org) return { ok: false, why: "none", left: [] }; if (!(INR.roles as readonly string[]).includes(this.h.role(by, org))) return { ok: false, why: "not_allowed", left: [] }; if (l.length > INR.goods_most) return { ok: false, why: "many", left: [] };
    const there = new Set(x.plan.parts.map((p) => mpFold(x.plan.title(p))).filter(Boolean)), left: string[] = []; x.goods = l.filter((g) => { const ok = there.has(mpFold(g.at)) && !!g.name.trim(); if (!ok) left.push(g.name); return ok; }).map((g) => ({ name: g.name.trim(), at: g.at })); return { ok: true, left };
  }
  close(org: string, place: string, by: string): InRes { const x = this.all.get(place); if (!x || x.org !== org) return { ok: false, why: "none" }; if (!(INR.roles as readonly string[]).includes(this.h.role(by, org))) return { ok: false, why: "not_allowed" }; this.all.delete(place); return { ok: true }; }
  /** What a visitor sees, or nothing when the building is not open on the map. The plan is asked each time: when it ends, the inside is gone. */
  seen(place: string): PlacePlan | null { const x = this.all.get(place); return x && this.h.has(x.org) ? inPublic(x.plan, x.hidden) : null; }
  hides(place: string): ReadonlySet<string> { return this.all.get(place)?.hidden ?? new Set(); }
  has_goods(place: string): boolean { return !!this.all.get(place)?.goods.length; }

  /** Rooms, sections and goods by name; a good is told by where it stands, never how many there are. kinds: the word for a part without a name of its own (toilet, lift), in the reader's language. */
  find(place: string, text: string, kinds: (p: PpPart) => string = () => ""): InFound[] {
    const P = this.seen(place), q = mpFold(text); if (!P || q.length < 2) return []; const out: InFound[] = [], put = (p: PpPart, good: string): void => { if (!out.some((f) => f.part === p.id && f.good === good)) out.push({ part: p.id, name: P.title(p) || kinds(p), floor: inFloor(p), good }); }, by = new Map<string, PpPart>();
    for (const p of P.parts) { const n = mpFold(P.title(p)); if (n && !by.has(n)) by.set(n, p); if ([n, mpFold(kinds(p))].some((w) => w && inLike(q, w))) put(p, ""); }
    for (const g of this.all.get(place)!.goods) { const p = by.get(mpFold(g.at)); if (p && inLike(q, mpFold(g.name))) put(p, g.name); }
    const first = (f: InFound): number => (mpFold(f.good || f.name) === q ? 0 : f.good ? 1 : 2); return out.sort((a, b) => first(a) - first(b) || a.floor - b.floor).slice(0, INR.found_most);
  }
  doors(place: string): PpPart[] { return (this.seen(place)?.parts ?? []).filter(inDoor); }
  /** The way from a part (or the nearest door) to a part; flat: without stairs. Nothing when there is none: a way is never made up. */
  way(place: string, to: string, from: string | null = null, flat = false, kinds: (p: PpPart) => string = () => ""): InWay | null {
    const P = this.seen(place), T = P?.part(to); if (!P || !T) return null; const starts = from ? [P.part(from)].filter((p): p is PpPart => !!p) : P.parts.filter(inDoor); if (!starts.length) return null;
    const E = P.edges(), n = Math.max(1, P.floors.length), closed = this.hides(place), whole = this.all.get(place)!.plan, G = Array.from({ length: n }, (_, f) => new InGrid(whole.parts.filter((p) => inFloor(p) === f), E, closed)), size = G[0]!.w * G[0]!.h, W = G[0]!.w, cm = G[0]!.c * IN_CM, cost = new Float64Array(size * n).fill(Infinity), was = new Int32Array(size * n).fill(-1), done = new Uint8Array(size * n), Q = new InHeap();
    const go = new Set(G[inFloor(T)]?.round(T).map((c) => c + inFloor(T) * size)), join = new Map<number, { c: number; s: number }[]>();
    // stairs and lifts: the same one on the next floor stands above it, or has the same name
    const ups = P.parts.filter((p) => p.what === "lift" || (p.what === "stairs" && !flat)); for (const a of ups) for (const b of ups) { const d = Math.abs(inFloor(a) - inFloor(b)); if (a === b || a.what !== b.what || !d || (a.what === "stairs" && d > 1) || !((a.name && mpFold(a.name) === mpFold(b.name)) || Math.hypot(a.x - b.x, a.y - b.y) <= inU(INR.join_cm))) continue; const q = G[inFloor(a)]!.round(a), r = G[inFloor(b)]!.round(b); if (!q.length || !r.length) continue; const s = (a.what === "lift" ? INR.floor_s.lift + (d - 1) * 8 : INR.floor_s.stairs * d), out = inMid(r, G[inFloor(b)]!, b); for (const c of q) (join.get(c + inFloor(a) * size) ?? join.set(c + inFloor(a) * size, []).get(c + inFloor(a) * size)!).push({ c: out + inFloor(b) * size, s }); }
    for (const p of starts) { const l = G[inFloor(p)]!.round(p); if (!l.length) continue; const c = inMid(l, G[inFloor(p)]!, p) + inFloor(p) * size; cost[c] = 0; Q.push(0, c); }
    let end = -1; const sec = cm / (INR.walk_mm_s / 10);
    for (;;) { const c = Q.pop(); if (c < 0) break; if (done[c]) continue; done[c] = 1; if (go.has(c)) { end = c; break; } const f = Math.floor(c / size), k = c - f * size, i = k % W, j = Math.floor(k / W), g = G[f]!, d0 = cost[c]!;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if ((!di && !dj) || !g.free(i + di, j + dj) || (di && dj && (!g.free(i + di, j) || !g.free(i, j + dj)))) continue; const e = c + dj * W + di, d = d0 + (di && dj ? Math.SQRT2 : 1) * sec; if (d < cost[e]! - 1e-9) { cost[e] = d; was[e] = c; Q.push(d, e); } }
      for (const x of join.get(c) ?? []) { const d = d0 + x.s; if (d < cost[x.c]! - 1e-9) { cost[x.c] = d; was[x.c] = c; Q.push(d, x.c); } } }
    if (end < 0) return null; const cells: InPoint[] = []; for (let c = end; c >= 0; c = was[c]!) { const f = Math.floor(c / size), k = c - f * size; cells.push({ ...G[f]!.mid(k % W, Math.floor(k / W)), floor: f }); } cells.reverse();
    // straight lines where somebody can walk them
    const pts: InPoint[] = [cells[0]!]; for (let i = 0; i < cells.length - 1; ) { let j = i + 1; if (cells[j]!.floor === cells[i]!.floor) { let lo = i + 1, hi = i + 2; while (hi < cells.length && cells[hi]!.floor === cells[i]!.floor && G[cells[i]!.floor]!.sees(cells[i]!, cells[hi]!)) { lo = hi; hi++; } j = lo; } pts.push(cells[j]!); i = j; }
    let mm = 0, s = 0; const steps: InStep[] = [], len = (a: InPoint, b: InPoint): number => Math.hypot(b.x - a.x, b.y - a.y) * IN_CM * 10, metres = (x: number): number => Math.max(1, Math.round(x / 1000)); let leg = 0, turn: InStep["k"] = "start", by = "";
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1]!, b = pts[i]!; if (a.floor !== b.floor) { if (leg) steps.push({ k: turn, m: metres(leg), ...(by ? { by } : {}) }); leg = 0; by = ""; const l = ups.some((p) => p.what === "lift" && inFloor(p) === a.floor && inNear(p, a)) && !(ups.some((p) => p.what === "stairs" && inFloor(p) === a.floor && inNear(p, a)) && Math.abs(a.floor - b.floor) === 1); steps.push({ k: l ? "lift" : "stairs", m: 0, to: b.floor }); s += l ? INR.floor_s.lift + (Math.abs(a.floor - b.floor) - 1) * 8 : INR.floor_s.stairs; turn = "start"; continue; }
      const d = len(a, b); mm += d; s += d / INR.walk_mm_s; const z = pts[i - 2]; if (z && z.floor === a.floor) { const t = inTurn(z, a, b); if (Math.abs(t) >= INR.turn_deg && (len(a, b) >= INR.least_cm * 10 || i < pts.length - 1)) { steps.push({ k: turn, m: metres(leg), ...(by ? { by } : {}) }); leg = 0; turn = t > 0 ? "right" : "left"; by = this.beside(P, a, kinds); } } leg += d; }
    if (leg) steps.push({ k: turn, m: metres(leg), ...(by ? { by } : {}) }); steps.push({ k: "there", m: 0 }); return { points: pts, m: metres(mm), s: Math.round(s), steps };
  }
  /** Something with a name within reach of a turn, for who follows the words. */
  private beside(P: PlacePlan, a: InPoint, kinds: (p: PpPart) => string): string { let best = "", d = inU(250); for (const p of P.parts) { if (inFloor(p) !== a.floor || p.what === "wall" || p.what === "walkway") continue; const n = P.title(p) || kinds(p); if (!n) continue; const [w, h] = inHalf(p), t = (p.turn * Math.PI) / 180, dx = a.x - p.x, dy = a.y - p.y, m = Math.hypot(Math.max(0, Math.abs(dx * Math.cos(t) + dy * Math.sin(t)) - w), Math.max(0, Math.abs(-dx * Math.sin(t) + dy * Math.cos(t)) - h)); if (m < d) { d = m; best = n; } } return best; }
}
const inDoor = (p: PpPart): boolean => p.what === "door" && inFloor(p) === 0;
const inNear = (p: PpPart, a: InPoint): boolean => Math.hypot(p.x - a.x, p.y - a.y) <= Math.hypot(...inHalf(p)) + inU(INR.reach_cm);
const inMid = (l: readonly number[], g: InGrid, p: PpPart): number => l.reduce((b, c) => { const d = (k: number): number => { const q = g.mid(k % g.w, Math.floor(k / g.w)); return Math.hypot(q.x - p.x, q.y - p.y); }; return d(c) < d(b) ? c : b; }, l[0]!);
/** How far somebody turns at a point, to the right above nothing. */
const inTurn = (a: InPoint, b: InPoint, c: InPoint): number => { const t = ((Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)) * 180) / Math.PI; return ((t + 540) % 360) - 180; };
const inLike = (q: string, name: string): boolean => { const w = name.split(" "); return q.split(" ").every((a) => w.some((x) => x.startsWith(a) || (a.length > 3 && mpDiffer(a, x, a.length > 7 ? 2 : 1) <= (a.length > 7 ? 2 : 1)))); };
/** The nearest first. */
class InHeap { private k: number[] = []; private v: number[] = [];
  push(d: number, c: number): void { const k = this.k, v = this.v; let i = k.length; k.push(d); v.push(c); while (i) { const p = (i - 1) >> 1; if (k[p]! <= d) break; k[i] = k[p]!; v[i] = v[p]!; i = p; } k[i] = d; v[i] = c; }
  pop(): number { const k = this.k, v = this.v; if (!k.length) return -1; const top = v[0]!, d = k.pop()!, c = v.pop()!, n = k.length; if (n) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= n) break; if (j + 1 < n && k[j + 1]! < k[j]!) j++; if (k[j]! >= d) break; k[i] = k[j]!; v[i] = v[j]!; i = j; } k[i] = d; v[i] = c; } return top; } }
