/** A walk through the hall (LynkLayout H15; owner 26 December 2026; section 8; blueprint 64.12.12): the layout as somebody sees it who stands and walks in it, drawn on the device
 *  from the layout itself, so it works without internet and nothing is loaded. One press is one step: nothing moves by itself. Nobody walks through a table or a wall. It shows
 *  shapes and sizes, not photographs, and it is no proof that a hall is safe. Words pp_wk_ (web/office). */
import { LAYOUTS } from "./layouts.generated.js";
import { ppTable } from "./placeplan.js";
import type { PlacePlan, PpPart } from "./placeplan.js";
import { pdBox, pdName } from "./plandraw.js";

type P3 = readonly [number, number, number];
/** One flat face: its corners, its class, and how dark it is (0 to 2). */
interface PwFace { c: P3[]; cls: string; far: number }
const PW_M = LAYOUTS.unit_cm / 100, PW_EYE = 1.6, PW_W = 640, PW_H = 360, PW_LENS = 330, PW_NEAR = 0.2, PW_WALL = 3.2, PW_MOST = 420, PW_STEP = 0.7, PW_TURN = Math.PI / 12, PW_BODY = 0.25;
/** Open to walk under or into: drawn on the floor. */
const PW_OPEN: readonly string[] = ["red_carpet", "tent", "canopy", "play", "prayer", "smoking", "photo_corner", "arch"], PW_TALL: readonly string[] = ["tree", "pillar", "cloakroom", "changing", "first_aid", "fridge", "statue", "mirror"], pwFlat = (p: PpPart): boolean => PW_FLAT.includes(p.what) || PW_OPEN.includes(p.obj ?? ""), pwHigh = (p: PpPart): number => (PW_TALL.includes(p.obj ?? "") ? 2.2 : PW_HIGH[p.what] ?? 1);
const PW_HIGH: Record<string, number> = { stage: 0.9, bar: 1.1, food: 0.9, cake: 0.9, music: 1, screen: 3, door: 2.1, exit: 2.1, toilet: 2.4, wall: 2.6 }, PW_FLAT: readonly string[] = ["dance", "walkway", "field"];
export class PlanWalk {
  open = false; x = 0; y = 0; /** Where the person looks: 0 is towards the front of the layout, on by the clock. */ a = 0; /** The last step was into something. */ stopped = false; private at = "";
  constructor(private P: () => PlacePlan) {}
  /** The hall around everything, with room to walk along its walls. */
  private room(): { x: number; y: number; w: number; h: number } { const B = pdBox(this.P(), 0), o = 1.4 / PW_M; return { x: B.x - o, y: B.y - o, w: B.w + 2 * o, h: B.h + 2 * o }; }
  private solid(): PpPart[] { const P = this.P(); return P.parts.filter((p) => (p.floor ?? 0) === P.floor && (p.kind === "table" || (p.kind === "thing" && !pwFlat(p) && p.what !== "door" && p.what !== "exit"))); }
  private half(p: PpPart): [number, number] { if (p.kind === "table") { const t = ppTable(p); return [t.w / 2, t.h / 2]; } return [p.w / 2, p.h / 2]; }
  /** Whether somebody can stand there. */
  free(x: number, y: number): boolean {
    const B = this.room(), r = PW_BODY / PW_M; if (x < B.x + r || y < B.y + r || x > B.x + B.w - r || y > B.y + B.h - r) return false;
    return !this.solid().some((p) => { const t = (-p.turn * Math.PI) / 180, dx = x - p.x, dy = y - p.y, u = dx * Math.cos(t) - dy * Math.sin(t), v = dx * Math.sin(t) + dy * Math.cos(t), [w, h] = this.half(p); return p.kind === "table" && p.shape === "round" ? Math.hypot(u, v) < w + r : Math.abs(u) < w + r && Math.abs(v) < h + r; });
  }
  /** In at the door, or at the back where there is none, looking at the front. */
  start(): void {
    const P = this.P(), B = this.room(), d = P.parts.find((p) => (p.floor ?? 0) === P.floor && p.what === "door"), cx = B.x + B.w / 2, F = P.near(cx, B.y + B.h, P.floor)?.part, tx = F?.x ?? cx, ty = F?.y ?? B.y, r = (PW_BODY + 0.1) / PW_M, pull = (n: number, a: number, z: number): number => Math.max(a, Math.min(z, n)); this.x = pull(d?.x ?? cx, B.x + r, B.x + B.w - r); this.y = pull(d?.y ?? B.y + B.h, B.y + r, B.y + B.h - r);
    this.a = Math.atan2(tx - this.x, this.y - ty); for (let i = 0; i < 60 && !this.free(this.x, this.y); i++) { this.x += (cx - this.x) * 0.1 + (i % 2 ? 9 : -9); this.y += (B.y + B.h * 0.7 - this.y) * 0.1; this.y = pull(this.y, B.y + r, B.y + B.h - r); this.x = pull(this.x, B.x + r, B.x + B.w - r); } this.stopped = false; this.open = true; this.at = P.book;
  }
  step(k: "fwd" | "back" | "left" | "right"): void {
    this.stopped = false; if (k === "left" || k === "right") { this.a += k === "left" ? -PW_TURN : PW_TURN; return; }
    const d = ((k === "fwd" ? 1 : -1) * PW_STEP) / PW_M, sx = Math.sin(this.a) * d, sy = -Math.cos(this.a) * d; if (this.free(this.x + sx, this.y + sy)) { this.x += sx; this.y += sy; return; }
    // along something when the way straight on is closed
    if (Math.abs(sx) > d * 0.2 && this.free(this.x + sx, this.y)) this.x += sx; else if (Math.abs(sy) > Math.abs(d) * 0.2 && this.free(this.x, this.y + sy)) this.y += sy; else this.stopped = true;
  }
  /** The nearest thing in front of the person, for who cannot see the picture. */
  before(t: (k: string, v?: Record<string, string | number>) => string): { name: string; m: number } | null {
    let best: PpPart | null = null, d = Infinity; const P = this.P(); for (const p of P.parts) { if ((p.floor ?? 0) !== P.floor) continue; const dx = p.x - this.x, dy = p.y - this.y, on = dx * Math.sin(this.a) - dy * Math.cos(this.a), far = Math.hypot(dx, dy); if (on > far * 0.82 && far < d) { d = far; best = p; } } return best ? { name: pdName(P, best, t), m: Math.max(1, Math.round(d * PW_M)) } : null;
  }

  // ---- the picture
  /** A corner as this person sees it: to the right, up, and how far. */
  private see([x, y, z]: P3): P3 { const dx = (x - this.x) * PW_M, dy = (y - this.y) * PW_M, s = Math.sin(this.a), c = Math.cos(this.a); return [dx * c + dy * s, z - PW_EYE, dx * s - dy * c]; }
  /** Only what is in front of the eye; a face that goes past it is cut there. */
  private cut(l: readonly P3[]): P3[] { const out: P3[] = []; l.forEach((p, i) => { const q = l[(i + 1) % l.length]!, a = p[2] >= PW_NEAR, b = q[2] >= PW_NEAR; if (a) out.push(p); if (a !== b) { const k = (PW_NEAR - p[2]) / (q[2] - p[2]); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, PW_NEAR]); } }); return out; }
  /** Something that stands on the floor: its outline from above, from one height to another. */
  private block(l: readonly (readonly [number, number])[], z0: number, z1: number, cls: string, out: PwFace[]): void {
    const cx = l.reduce((n, p) => n + p[0], 0) / l.length, cy = l.reduce((n, p) => n + p[1], 0) / l.length; if (z1 < PW_EYE) out.push({ c: l.map(([x, y]): P3 => [x, y, z1]), cls: `${cls} pw-top`, far: Math.hypot(cx - this.x, cy - this.y) - 0.5 });
    if (z1 - z0 < 0.03) return; l.forEach((p, i) => { const q = l[(i + 1) % l.length]!, mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if ((mx - cx) * (this.x - mx) + (my - cy) * (this.y - my) <= 0) return; out.push({ c: [[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]], cls: `${cls} ${Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]) ? "pw-a" : "pw-b"}`, far: Math.hypot(mx - this.x, my - this.y) }); });
  }
  private corners(p: PpPart, w: number, h: number, dx = 0, dy = 0, turn = p.turn): [number, number][] { const t = (p.turn * Math.PI) / 180, u = (turn * Math.PI) / 180, X = p.x + dx * Math.cos(t) - dy * Math.sin(t), Y = p.y + dx * Math.sin(t) + dy * Math.cos(t); return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => [X + (a * w * Math.cos(u) - b * h * Math.sin(u)) / 2, Y + (a * w * Math.sin(u) + b * h * Math.cos(u)) / 2]); }
  private faces(): PwFace[] {
    const P = this.P(), out: PwFace[] = [], flat: PwFace[] = [], on = (p: PpPart): boolean => (p.floor ?? 0) === P.floor;
    for (const p of P.parts) { if (!on(p)) continue; if (p.kind === "thing") { if (pwFlat(p)) { flat.push({ c: this.corners(p, p.w, p.h).map(([x, y]): P3 => [x, y, 0]), cls: "pw-flat", far: 0 }); continue; } this.block(this.corners(p, p.w, Math.max(p.what === "wall" || p.what === "door" || p.what === "exit" || p.what === "screen" ? 8 : p.h, Math.min(p.h, 24))), p.what === "screen" ? 1 : 0, pwHigh(p), `pw-${["stage", "screen", "door", "exit", "wall"].includes(p.what) ? p.what : "thing"}`, out); }
      if (p.kind === "table") { const T = ppTable(p), n = 14; this.block(p.shape === "round" ? Array.from({ length: n }, (_, i): [number, number] => [p.x + (T.w / 2) * Math.cos((2 * Math.PI * i) / n), p.y + (T.w / 2) * Math.sin((2 * Math.PI * i) / n)]) : this.corners(p, T.w, T.h), 0, 0.75, "pw-table", out); }
      if (p.kind === "area") flat.push({ c: this.corners(p, p.w, p.h).map(([x, y]): P3 => [x, y, 0]), cls: "pw-area", far: 0 }); }
    // chairs, the nearest ones: a seat and its back, turned to their table or to the front
    const seats = P.places().filter((x) => x.mark !== "closed" && on(P.part(x.part)!)).map((x) => ({ x, d: Math.hypot(x.x - this.x, x.y - this.y) })).sort((a, b) => a.d - b.d).slice(0, PW_MOST);
    for (const { x } of seats) { const p = P.part(x.part)!, a = p.kind === "table" ? Math.atan2(p.x - x.x, x.y - p.y) : (p.turn * Math.PI) / 180, w = 0.21 / PW_M, s = Math.sin(a), c = Math.cos(a), at = (u: number, v: number): [number, number] => [x.x + u * c + v * s, x.y + u * s - v * c]; this.block([at(-w, -w), at(w, -w), at(w, w), at(-w, w)], 0, 0.45, "pw-chair", out); this.block([at(-w, -w - 2), at(w, -w - 2), at(w, -w), at(-w, -w)], 0.45, 0.92, "pw-chair", out); }
    return [...flat, ...out.sort((a, b) => b.far - a.far)];
  }
  html(label: string, esc: (s: string) => string): string {
    if (this.at !== this.P().book) { this.at = this.P().book; if (!this.free(this.x, this.y)) this.start(); } const B = this.room(), room: [number, number][] = [[B.x, B.y], [B.x + B.w, B.y], [B.x + B.w, B.y + B.h], [B.x, B.y + B.h]];
    const path = (c: readonly P3[], cls: string): string => { const l = this.cut(c.map((q) => this.see(q))); if (l.length < 3) return ""; const q = l.map(([x, y, d]): [number, number] => [PW_W / 2 + (x / d) * PW_LENS, PW_H / 2 - (y / d) * PW_LENS]); if (q.every(([x]) => x < 0) || q.every(([x]) => x > PW_W) || q.every(([, y]) => y < 0) || q.every(([, y]) => y > PW_H)) return ""; const n = (v: number): string => Math.max(-9999, Math.min(9999, v)).toFixed(1); return `<path class="${cls}" d="M${q.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z"/>`; };
    const walls = room.map((p, i) => { const q = room[(i + 1) % 4]!; return path([[p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], PW_WALL], [p[0], p[1], PW_WALL]], `pw-room ${i % 2 ? "pw-b" : "pw-a"}`); }).join("");
    return `<svg class="pw" dir="ltr" viewBox="0 0 ${PW_W} ${PW_H}" role="img" aria-label="${esc(label)}"><rect width="${PW_W}" height="${PW_H / 2}" class="pw-sky"/><rect y="${PW_H / 2}" width="${PW_W}" height="${PW_H / 2}" class="pw-ground"/>${walls}${this.faces().map((f) => path(f.c, f.cls)).join("")}</svg>`;
  }
}
