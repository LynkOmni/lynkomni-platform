/** LynkLayout's rules (locked as SEAT by the owner, 25 December 2026; section 8; blueprint 64.12.12; project doc lynkomni-lynkbooking-plan-maker; catalog/layouts.v1.json): one layout of
 *  rows, tables, open areas and things for every service that sells or gives places. It keeps every version, checks itself, and never takes a sold place away. Whole steps of 1.8
 *  centimetres and whole degrees only; money in whole minor units. It brings in no other engine; the kinds and templates are in ts/src/placekinds.ts. */
import { LAYOUTS } from "./layouts.generated.js";

export type PpKind = "rows" | "table" | "area" | "thing";
/** kept: put aside for somebody until a day; companion: for who comes with a wheelchair; poor: a poor view, told before paying; women: for women only. */
export type PpMark = "wheelchair" | "sofa" | "closed" | "gone" | "kept" | "companion" | "poor" | "women";
export type PpThing = "stage" | "screen" | "dance" | "field" | "bar" | "food" | "cake" | "music" | "door" | "exit" | "toilet" | "walkway" | "wall" | "front" | "stairs" | "lift" | "object";
export type PpReady = keyof typeof LAYOUTS.kinds;
export type PpAnswers = Record<string, number | string | boolean>;
export interface PpSection { id: string; name: string; colour: number; price: number; /** The most people this part of the place may hold. */ most?: number }
export interface PpPart {
  id: string; kind: PpKind; name: string; x: number; y: number; turn: number; lock: boolean; section: string;
  /** Rows: seats in each row, a walkway after which seat, the bend of the outer seats, the space between, names by letter or number. */
  seats: number[]; walks: number[]; bend: number; gap: number; by: "letter" | "number" | "vehicle"; /** The name the first row starts at: 0 is A or 1. */ from: number;
  /** Tables: how many chairs (an open area: how many of its places are for wheelchairs), which shape, and its own size in percent. */
  chairs: number; shape: "round" | "long" | "bar"; size: number; /** Sold as one table, never by the chair. */ whole: boolean;
  /** Open areas: only a number of places. Things and areas have a width and a depth. */
  room: number; w: number; h: number; what: PpThing | ""; /** Which of the further objects it is (catalog/layouts.v1.json objects). */ obj?: string;
  marks: Record<string, PpMark>; /** The floor it stands on; the first is 0. */ floor?: number; /** Names that places here were given before the layout changed, and keep. */ called?: Record<string, string>;
}
export interface PpPlace { id: string; part: string; label: string; x: number; y: number; section: string; price: number; mark: PpMark | ""; row: string; no: number }
export interface PpGuest { id: string; name: string; group: string; need: string; /** What the guest answered, what they eat, and with whom they sit or never sit; the last two are for the host alone. */ reply?: "yes" | "no" | ""; food?: string; near?: string[]; apart?: string[] }
export interface PpProblem { why: "overlap" | "no_wheelchair" | "no_door" | "same_name" | "too_many" | "no_table" | "full_table" | "empty" | "section_many" | "apart" | "together"; parts: string[]; n: number }
/** What is kept of a layout: what it is for, the answers it was made from, whether it is by invitation, and whether its maker said yes to it. */
export interface PpBook { kind: PpReady; name: string; answers: PpAnswers; priv: boolean; ok: boolean; parts: PpPart[]; sections: PpSection[]; guests: PpGuest[]; at_table: Record<string, string>; most: number; /** The names of its floors, from two on. */ floors?: string[]; /** For whom the places put aside are, and the day they are sold after all. */ kept?: { who: string; until: string }; feet?: boolean }
export type PpDone = "ok" | "locked" | "sold" | "number" | "none" | "full" | "fixed";

/** Seats stand 34 apart in a row, rows 38, a walkway is 30 wide. */
const PP_STEP = 5, PP_MOST = 60, PP_SEAT = 34, PP_ROW = 38, PP_WALK = 30, PP_AIR = 6, ppWhole = (n: number, a: number, b: number): boolean => Number.isInteger(n) && n >= a && n <= b;
const ppSnap = (n: number): number => Math.round(n / PP_STEP) * PP_STEP, ppTurn = (n: number): number => ((Math.round(n / 5) * 5) % 360 + 360) % 360;
export const ppLetter = (i: number): string => (i < 26 ? "" : ppLetter(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
/** A point of a part, turned around the part's middle. */
const ppAt = (p: PpPart, dx: number, dy: number): [number, number] => { const a = (p.turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [Math.round(p.x + dx * c - dy * s), Math.round(p.y + dx * s + dy * c)]; };
/** Where each seat of a row stands from its middle, with its walkways. */
function ppRow(p: PpPart, n: number): number[] { const out: number[] = []; let x = 0; for (let i = 0; i < n; i++) { out.push(x); x += PP_SEAT + p.gap + (p.walks.includes(i + 1) && i + 1 < n ? PP_WALK : 0); } const mid = n ? (out[n - 1]! / 2) : 0; return out.map((v) => v - mid); }
/** The table's own width and depth: more chairs make a larger one, its size changes it on top, and its chairs never overlap. */
export function ppTable(p: PpPart): { w: number; h: number; pitch: number } { const s = p.size / 100; if (p.shape === "round") { const r = Math.max(18, (p.chairs * 21) / 6.283 - 19, Math.max(28, (p.chairs * 30) / 6.283 - 10) * s); return { w: Math.round(2 * r), h: Math.round(2 * r), pitch: 0 }; } const pitch = Math.max(21, 34 * s), side = p.shape === "bar" ? p.chairs : Math.ceil(p.chairs / 2); return { w: Math.round(side * pitch + 4), h: Math.round(2 * Math.max(17, 20 * s)), pitch }; }
/** Chairs around a table, the first one at the top and on by the clock. */
export function ppChairs(p: PpPart): [number, number][] { const { w, h, pitch } = ppTable(p); if (p.shape === "round") return Array.from({ length: p.chairs }, (_, i) => { const a = (2 * Math.PI * i) / p.chairs - Math.PI / 2, r = w / 2 + 19; return [Math.round(r * Math.cos(a)), Math.round(r * Math.sin(a))]; }); const top = p.shape === "bar" ? p.chairs : Math.ceil(p.chairs / 2), line = (n: number, y: number): [number, number][] => Array.from({ length: n }, (_, i) => [Math.round((i - (n - 1) / 2) * pitch), Math.round(y)]); return [...line(top, -(h / 2 + 18)), ...line(p.chairs - top, h / 2 + 18)]; }
export interface PpBox { x0: number; y0: number; x1: number; y1: number; w: number; h: number }
const ppB = (x0: number, y0: number, x1: number, y1: number): PpBox => ({ x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1), w: Math.round(x1 - x0), h: Math.round(y1 - y0) });
/** Where a seat of a section stands from its middle; the curve pulls the outer seats towards the stage. */
export function ppSeats(p: PpPart): { r: number; no: number; x: number; y: number }[] { const rows = p.seats.map((n) => ppRow(p, n)), wide = Math.max(1, ...rows.map((l) => l.at(-1) ?? 0)); return rows.flatMap((l, r) => l.map((x, i) => ({ r, no: i + 1, x, y: (r - (rows.length - 1) / 2) * (PP_ROW + p.gap) - p.bend * (x / wide) * (x / wide) }))); }
/** The box a part fills from its middle, with its chairs and the names of its rows, before it is turned. */
export function ppBox(p: PpPart): PpBox {
  if (p.kind === "table") { const t = ppTable(p); if (p.shape === "round") { const r = t.w / 2 + 34; return ppB(-r, -r, r, r); } return ppB(-t.w / 2 - 4, -t.h / 2 - 34, t.w / 2 + 4, p.shape === "bar" ? t.h / 2 + 6 : t.h / 2 + 34); }
  if (p.kind === "rows") { const l = ppSeats(p), w = Math.max(...l.map((q) => Math.abs(q.x)), 0); return ppB(-w - 46, Math.min(...l.map((q) => q.y), 0) - 42, w + 46, Math.max(...l.map((q) => q.y), 0) + 20); }
  return ppB(-p.w / 2, -p.h / 2, p.w / 2, p.h / 2);
}
const ppCorners = (p: PpPart): [number, number][] => { const b = ppBox(p); return ([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]] as const).map(([x, y]) => ppAt(p, x, y)); };
/** The box around a part as it stands on the layout, turned or not. */
export function ppAround(p: PpPart): PpBox { const c = ppCorners(p), x = c.map((q) => q[0]), y = c.map((q) => q[1]); return ppB(Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)); }
/** Two turned boxes on top of each other; a little is allowed. */
export function ppOver(a: PpPart, b: PpPart): boolean { const A = ppCorners(a), B = ppCorners(b); for (const P of [A, B]) for (let i = 0; i < 2; i++) { const nx = P[i + 1]![1] - P[i]![1], ny = P[i]![0] - P[i + 1]![0], on = (Q: [number, number][]): [number, number] => { const v = Q.map(([x, y]) => x * nx + y * ny); return [Math.min(...v), Math.max(...v)]; }, [a0, a1] = on(A), [b0, b1] = on(B), len = Math.hypot(nx, ny) || 1; if (a1 <= b0 + PP_AIR * len || b1 <= a0 + PP_AIR * len) return false; } return true; }
/** Nothing is wrong when a walkway or a wall lies under something. */
const ppFlat = (p: PpPart): boolean => p.kind === "thing" && (p.what === "walkway" || p.what === "wall");

export class PlacePlan {
  /** The layout itself; only ppHall touches it from outside. */
  b: PpBook = { kind: "empty", name: "", answers: {}, priv: false, ok: false, parts: [], sections: [{ id: "s0", name: "", colour: 0, price: 0 }], guests: [], at_table: {}, most: 0 };
  /** Places that are sold: they stay until their guest has a new place or the money back. */
  sold = new Set<string>();
  /** Every version with who made it, so that yesterday's can be opened again. */
  versions: { t: number; by: string; book: string }[] = [];
  /** A layout that stays as it is: a provider's, which nobody here changes, or the user's own, which only they or someone they allow opens again. */
  fixed: { by: "provider" | "user"; who: string } | null = null; readonly may = new Set<string>();
  /** The floor that is looked at. */
  floor = 0;
  /** Whether something was changed by hand since it was made from the answers. */
  byHand = false;
  private back: string[] = []; private on: string[] = []; private n = 0;
  constructor(private now: () => number = () => 0, /** How a new table is called, in the reader's language. */ private table = (n: number): string => String(n)) {}
  get kind(): PpReady { return this.b.kind; } get name(): string { return this.b.name; } get answers(): Readonly<PpAnswers> { return this.b.answers; } get priv(): boolean { return this.b.priv; } get ok(): boolean { return this.b.ok; }
  /** The whole layout as it is kept, and one that was kept. */
  get book(): string { return JSON.stringify(this.b); }
  static from(book: string, now?: () => number, table?: (n: number) => string): PlacePlan { const P = new PlacePlan(now, table); P.b = JSON.parse(book) as PpBook; P.n = Math.max(0, ...[...P.b.parts, ...P.b.sections, ...P.b.guests].map((x) => Number(x.id.slice(1)) || 0)); return P; }
  stay(who: string): PpDone { if (this.fixed) return "fixed"; if (!this.b.ok) return "none"; this.fixed = { by: "user", who }; return "ok"; }
  release(who: string): PpDone { if (!this.fixed) return "none"; if (this.fixed.by === "provider" || (this.fixed.who !== who && !this.may.has(who))) return "fixed"; this.fixed = null; return "ok"; }
  /** A provider sent its layout again: it is shown as it arrives. Told are the sold places that are not in it any more, so that their people hear of it. */
  arrive(next: PlacePlan): string[] { const was = this.names(), sold = [...this.sold].map((i) => was.get(i) ?? i); this.b = JSON.parse(next.book) as PpBook; this.b.ok = true; this.back = []; this.on = []; const now = new Map([...this.names()].map(([i, w]) => [w, i])); this.sold = new Set(sold.flatMap((l) => now.get(l) ?? [])); return sold.filter((l) => !now.has(l)); }
  get parts(): readonly PpPart[] { return this.b.parts; } get sections(): readonly PpSection[] { return this.b.sections; } get guests(): readonly PpGuest[] { return this.b.guests; } get most(): number { return this.b.most; }
  /** The parts of the floor that is looked at. */
  get seen(): readonly PpPart[] { return this.floors.length > 1 ? this.b.parts.filter((p) => (p.floor ?? 0) === this.floor) : this.b.parts; }
  get floors(): readonly string[] { return this.b.floors ?? []; }
  part(id: string): PpPart | undefined { return this.b.parts.find((p) => p.id === id); }

  // ---- one step at a time, each of which can be taken back
  private step<T extends PpDone>(f: () => T): T | "sold" | "fixed" { if (this.fixed) return "fixed"; const was = JSON.stringify(this.b), r = f(); if (r !== "ok") { this.b = JSON.parse(was) as PpBook; return r; } if (this.sold.size) { const have = new Map(this.places().map((x) => [x.id, x.mark])); for (const s of this.sold) if (!have.has(s) || have.get(s) === "closed") { this.b = JSON.parse(was) as PpBook; return "sold"; } } if (JSON.stringify(this.b) !== was) { this.back.push(was); this.on = []; this.byHand = true; if (this.back.length > 200) this.back.shift(); } return r; }
  private safe(book: string): boolean { const was = this.b; this.b = JSON.parse(book) as PpBook; const have = new Map(this.places().map((x) => [x.id, x.mark])); if ([...this.sold].every((s) => have.has(s) && have.get(s) !== "closed")) return true; this.b = was; return false; }
  /** Taken back; a step that was only tried while a hand still pulls is not kept for Redo. */
  undo(tried = false): boolean { const x = this.back.at(-1); if (x === undefined || this.fixed) return false; const was = JSON.stringify(this.b); if (!this.safe(x)) return false; this.back.pop(); if (!tried) this.on.push(was); return true; }
  /** How many steps can be taken back, and brought again. */
  get steps(): { back: number; on: number } { return { back: this.back.length, on: this.on.length }; }
  redo(): boolean { const x = this.on.at(-1); if (x === undefined || this.fixed) return false; const was = JSON.stringify(this.b); if (!this.safe(x)) return false; this.on.pop(); this.back.push(was); return true; }
  save(by: string): number { this.versions.push({ t: this.now(), by, book: JSON.stringify(this.b) }); return this.versions.length; }
  open(version: number): PpDone { const v = this.versions[version - 1]; if (!v) return "none"; if (this.fixed) return "fixed"; const was = JSON.stringify(this.b); if (!this.safe(v.book)) return "sold"; this.back.push(was); this.on = []; return "ok"; }
  /** The same plan for the next event: nothing is sold in it and nobody sits in it. */
  again(): PlacePlan { const p = new PlacePlan(this.now, this.table); p.b = { ...(JSON.parse(JSON.stringify(this.b)) as PpBook), guests: [], at_table: {} }; p.n = this.n; return p; }

  // ---- parts
  private blank(kind: PpKind, x: number, y: number): PpPart { return { id: `p${++this.n}`, kind, name: "", x: ppSnap(x), y: ppSnap(y), turn: 0, lock: false, section: this.b.sections[0]!.id, seats: [], walks: [], bend: 0, gap: 0, by: "letter", from: 0, chairs: 0, shape: "round", size: 100, whole: true, room: 0, w: 200, h: 200, what: "", marks: {}, ...(this.floor ? { floor: this.floor } : {}) }; }
  add(kind: PpKind, x: number, y: number, more: Partial<PpPart> = {}): string { let id = ""; this.step(() => { const p = { ...this.blank(kind, x, y), ...(kind === "rows" && !more.seats ? { seats: [10, 10, 10] } : {}), ...(kind === "table" && !more.chairs ? { chairs: 8 } : {}), ...(kind === "area" ? { room: 100, w: 340, h: 160 } : {}), ...(kind === "thing" && !more.what ? { what: "stage" as const } : {}), ...more }; if (!p.name && kind === "table") p.name = this.free_name(); id = p.id; this.b.parts.push(p); return "ok"; }); return id; }
  private free_name(): string { const has = new Set(this.b.parts.filter((p) => p.kind === "table").map((p) => p.name)); for (let i = 1; ; i++) if (!has.has(this.table(i))) return this.table(i); }
  /** The next name after this one: Table 3 is followed by Table 4, Balcony by Balcony 2. */
  private next_name(name: string): string { const m = /^(.*?)(\d+)$/.exec(name), base = m ? m[1]! : `${name} `, has = new Set(this.b.parts.map((p) => this.title(p).toLowerCase())); for (let i = m ? Number(m[2]) + 1 : 2; ; i++) if (!has.has(`${base}${i}`.toLowerCase())) return `${base}${i}`; }
  /** What a part is called: a section with rows and an open area have the name of their section. */
  title(p: PpPart): string { return p.kind === "rows" || p.kind === "area" ? this.sec(p)?.name || p.name : p.name; }
  sec(p: PpPart): PpSection | undefined { return this.b.sections.find((s) => s.id === p.section); }
  /** Its own section, when others share it. */
  private own(p: PpPart): PpSection { const s = this.sec(p); if (s && !this.b.parts.some((q) => q !== p && q.kind !== "thing" && q.section === s.id)) return s; const c = { id: `s${++this.n}`, name: "", colour: s?.colour ?? 0, price: s?.price ?? 0 }; this.b.sections.push(c); p.section = c.id; return c; }
  private change(id: string, f: (p: PpPart) => PpDone, even_locked = false): PpDone { return this.step(() => { const p = this.part(id); return !p ? "none" : p.lock && !even_locked ? "locked" : f(p); }); }
  move(ids: readonly string[], dx: number, dy: number): PpDone { return this.step(() => { const l = ids.map((i) => this.part(i)).filter((p): p is PpPart => !!p); if (!l.length) return "none"; if (l.some((p) => p.lock)) return "locked"; for (const p of l) { p.x = ppSnap(p.x + dx); p.y = ppSnap(p.y + dy); } return "ok"; }); }
  turn(id: string, to: number): PpDone { return this.change(id, (p) => { p.turn = ppTurn(to); return "ok"; }); }
  lock(id: string, on: boolean): PpDone { return this.change(id, (p) => { p.lock = on; return "ok"; }, true); }
  rename(id: string, name: string): PpDone { return this.change(id, (p) => { const v = name.trim().slice(0, 40); if (!v) return "none"; if (p.kind === "rows" || p.kind === "area") this.own(p).name = v; else p.name = v; return "ok"; }); }
  /** The section of a table by its name: an old one, or a new one with the same price. */
  zone(id: string, name: string): PpDone { return this.change(id, (p) => { const v = name.trim().slice(0, 40), s = this.b.sections.find((x) => x.name.toLowerCase() === v.toLowerCase()); if (!v) return "none"; if (s) p.section = s.id; else this.own(p).name = v; return "ok"; }); }
  /** The price and the colour of a part are those of its section. */
  price(id: string, n: number): PpDone { return this.change(id, (p) => { const s = this.sec(p); if (!s || !ppWhole(n, 0, Number.MAX_SAFE_INTEGER)) return "number"; s.price = n; return "ok"; }); }
  colour(id: string, n: number): PpDone { return this.change(id, (p) => { const s = this.sec(p); if (!s) return "none"; s.colour = n; return "ok"; }); }
  remove(ids: readonly string[]): PpDone { return this.step(() => { const l = ids.map((i) => this.part(i)).filter((p): p is PpPart => !!p); if (!l.length) return "none"; if (l.some((p) => p.lock)) return "locked"; this.b.parts = this.b.parts.filter((p) => !ids.includes(p.id)); for (const [g, t] of Object.entries(this.b.at_table)) if (ids.includes(t)) delete this.b.at_table[g]; return "ok"; }); }
  /** Copies beside the first one; table names go on by themselves. */
  copy(id: string, times = 1, to: readonly [number, number] | null = null): string[] { const out: string[] = []; this.step(() => { const p = this.part(id); if (!p) return "none"; if (!ppWhole(times, 1, LAYOUTS.limits.copies)) return "number"; const b = ppAround(p), w = b.w + 14, h = b.h + 14, per = Math.max(2, Math.ceil(Math.sqrt(times + 1))), low = this.edges().y1 + 14 - b.y0, sec = this.sec(p), free = (x: number, y: number): boolean => !this.b.parts.some((q) => { const o = ppAround(q); return b.x0 + x < o.x1 - 5 && o.x0 < b.x1 + x - 5 && b.y0 + y < o.y1 - 5 && o.y0 < b.y1 + y - 5; }), beside = times === 1 && free(w, 0); for (let i = 0; i < times; i++) { const c: PpPart = { ...(JSON.parse(JSON.stringify(p)) as PpPart), id: `p${++this.n}`, x: ppSnap(to ? to[0] : beside ? p.x + w : p.x + (i % per) * w), y: ppSnap(to ? to[1] : beside ? p.y : p.y + low + Math.floor(i / per) * h), lock: false }; if (p.kind === "table") c.name = this.next_name(p.name); else if (p.kind !== "thing") { const q = { id: `s${++this.n}`, name: this.next_name(this.title(p)), colour: sec?.colour ?? 0, price: sec?.price ?? 0 }; this.b.sections.push(q); c.section = q.id; } this.b.parts.push(c); out.push(c.id); } return "ok"; }); return out; }
  /** Two tables change places, with their guests on them. */
  swap(a: string, b: string): PpDone { return this.step(() => { const p = this.part(a), q = this.part(b); if (!p || !q) return "none"; if (p.lock || q.lock) return "locked"; [p.x, q.x] = [q.x, p.x]; [p.y, q.y] = [q.y, p.y]; return "ok"; }); }
  line_up(ids: readonly string[], way: "row" | "column"): PpDone { return this.step(() => { const l = ids.map((i) => this.part(i)).filter((p): p is PpPart => !!p); if (l.length < 2) return "none"; if (l.some((p) => p.lock)) return "locked"; const k = way === "row" ? "y" : "x", m = ppSnap(l.reduce((n, p) => n + p[k], 0) / l.length); for (const p of l) p[k] = m; return "ok"; }); }
  spread(ids: readonly string[], way: "row" | "column"): PpDone { return this.step(() => { const k = way === "row" ? "x" : "y", l = ids.map((i) => this.part(i)).filter((p): p is PpPart => !!p).sort((a, b) => a[k] - b[k]); if (l.length < 3) return "none"; if (l.some((p) => p.lock)) return "locked"; const a = l[0]![k], b = l.at(-1)![k]; l.forEach((p, i) => { p[k] = ppSnap(a + ((b - a) * i) / (l.length - 1)); }); return "ok"; }); }

  // ---- seats, rows and tables
  /** Another number of rows; the new ones are like the last. */
  rows(id: string, n: number): PpDone { return this.change(id, (p) => { if (p.kind !== "rows" || !ppWhole(n, 1, PP_MOST)) return "number"; const last = p.seats.at(-1) ?? 10; p.seats = Array.from({ length: n }, (_, i) => p.seats[i] ?? last); for (const k of Object.keys(p.marks)) if (Number(k.split("-")[0]) >= n) delete p.marks[k]; return "ok"; }); }
  /** Another number of seats, in one row or in all; a mark on the last seat goes along with the end of its row. */
  seats(id: string, n: number, row: number | null = null): PpDone { return this.change(id, (p) => { if (p.kind !== "rows" || !ppWhole(n, 1, 200) || (row !== null && !(row in p.seats))) return "number"; p.seats.forEach((was, r) => { if (row !== null && r !== row) return; const end = p.marks[`${r}-${was}`]; if (end && was !== n) { delete p.marks[`${r}-${was}`]; for (let s = n + 1; s < was; s++) delete p.marks[`${r}-${s}`]; p.marks[`${r}-${n}`] = end; } else for (let s = n + 1; s <= was; s++) delete p.marks[`${r}-${s}`]; p.seats[r] = n; }); return "ok"; }); }
  /** Rows of different length, all at once; a mark on the last seat goes along with the end of its row. */
  lengths(id: string, l: readonly number[]): PpDone { return this.change(id, (p) => { if (p.kind !== "rows" || !l.length || l.length > PP_MOST || l.some((n) => !ppWhole(n, 1, 200))) return "number"; l.forEach((n, r) => { const was = p.seats[r] ?? n, end = p.marks[`${r}-${was}`]; for (let s = Math.min(n, was - 1) + 1; s <= was; s++) delete p.marks[`${r}-${s}`]; if (end) { delete p.marks[`${r}-${was}`]; p.marks[`${r}-${n}`] = end; } }); for (const k of Object.keys(p.marks)) if (Number(k.split("-")[0]) >= l.length) delete p.marks[k]; p.seats = [...l]; p.walks = p.walks.filter((w) => w < Math.max(...l)); return "ok"; }); }
  walks(id: string, l: readonly number[]): PpDone { return this.change(id, (p) => { if (p.kind !== "rows" || l.some((n) => !ppWhole(n, 1, Math.max(...p.seats) - 1))) return "number"; p.walks = [...new Set(l)].sort((a, b) => a - b); return "ok"; }); }
  /** A walkway after a seat, or none any more. */
  walk(id: string, after: number): PpDone { return this.change(id, (p) => { if (p.kind !== "rows" || !ppWhole(after, 1, Math.max(...p.seats) - 1)) return "number"; p.walks = p.walks.includes(after) ? p.walks.filter((x) => x !== after) : [...p.walks, after].sort((a, b) => a - b); return "ok"; }); }
  chairs(id: string, n: number): PpDone { return this.change(id, (p) => { if (p.kind !== "table" || !ppWhole(n, 1, LAYOUTS.limits.chairs)) return "number"; if (this.at(id).length > n) return "full"; for (const k of Object.keys(p.marks)) if (Number(k) > n) delete p.marks[k]; p.chairs = n; return "ok"; }); }
  /** Anything else about a part, each inside its limits. */
  set(id: string, x: Partial<Pick<PpPart, "bend" | "gap" | "by" | "from" | "shape" | "size" | "room" | "w" | "h" | "section" | "what" | "whole">>): PpDone { return this.change(id, (p) => { const lim: Record<string, [number, number]> = { bend: [0, LAYOUTS.limits.bend], gap: [0, LAYOUTS.limits.gap], size: [...LAYOUTS.limits.size], room: [0, 100000], w: [8, 3000], h: [8, 3000], from: [0, 700] }; for (const [k, v] of Object.entries(x)) if (lim[k] && !ppWhole(v as number, lim[k]![0], lim[k]![1])) return "number"; if (x.section && !this.b.sections.some((s) => s.id === x.section)) return "none"; Object.assign(p, x); return "ok"; }); }
  /** What was set on one part, for all of the same kind in its section. */
  same_for_all(id: string): PpDone { return this.step(() => { const p = this.part(id); if (!p) return "none"; for (const q of this.b.parts) if (q !== p && q.kind === p.kind && q.section === p.section && !q.lock) { if (p.kind === "table") { if (this.at(q.id).length > p.chairs) return "full"; for (const k of Object.keys(q.marks)) if (Number(k) > p.chairs) delete q.marks[k]; q.chairs = p.chairs; q.shape = p.shape; q.size = p.size; q.whole = p.whole; } else { q.gap = p.gap; q.bend = p.bend; q.by = p.by; } } return "ok"; }); }
  /** How many places of a table or an open area are for wheelchairs. */
  wheels(id: string, n: number): PpDone { return this.change(id, (p) => { if (p.kind === "area") { if (!ppWhole(n, 0, p.room)) return "number"; p.chairs = n; return "ok"; } if (p.kind !== "table" || !ppWhole(n, 0, p.chairs)) return "number"; for (const [k, m] of Object.entries(p.marks)) if (m === "wheelchair") delete p.marks[k]; for (let c = 1, left = n; c <= p.chairs && left; c++) if (!p.marks[String(c)]) { p.marks[String(c)] = "wheelchair"; left--; } return "ok"; }); }
  /** The first wheelchair places: both ends of the front row, or one at the first table. */
  private wheel(): void { const l = this.places().filter((q) => !q.mark && !this.sold.has(q.id)), p = l.length ? this.part(l[0]!.part)! : null, row = l.filter((q) => q.part === p?.id && (p.kind === "table" || q.row === l[0]!.row)); if (p) for (const x of p.kind === "rows" ? new Set([row[0]!, row.at(-1)!]) : [row[0]!]) p.marks[x.id.slice(p.id.length + 1)] = "wheelchair"; else { const a = this.b.parts.find((q) => q.kind === "area" && q.room > 0); if (a) a.chairs = 1; } }
  one_wheel(): PpDone { return this.step(() => { this.wheel(); return "ok"; }); }
  /** Marks on places, many at once; the same mark again takes it away. */
  mark(ids: readonly string[], m: PpMark | ""): PpDone { return this.step(() => { let n = 0; for (const i of ids) { const [part = "", ...r] = i.split(":"), p = this.part(part), k = r.join(":"); if (!p || (p.kind !== "rows" && p.kind !== "table")) continue; n++; if (m) p.marks[k] = m; else delete p.marks[k]; } return n ? "ok" : "none"; }); }
  section(name: string, price: number, colour = this.b.sections.length % 8): string { const id = `s${++this.n}`; this.step(() => { this.b.sections.push({ id, name: name.trim().slice(0, 40), colour, price }); return "ok"; }); return id; }
  set_section(id: string, x: Partial<Omit<PpSection, "id">>): PpDone { return this.step(() => { const s = this.b.sections.find((y) => y.id === id); if (!s) return "none"; if (x.price !== undefined && !ppWhole(x.price, 0, Number.MAX_SAFE_INTEGER)) return "number"; Object.assign(s, x); return "ok"; }); }
  limit(most: number): PpDone { return this.step(() => { if (!ppWhole(most, 0, 1000000)) return "number"; this.b.most = most; return "ok"; }); }

  /** The most people in one section: an open area, its rows or its tables together. 0 takes the limit away. */
  section_limit(id: string, most: number): PpDone { return this.step(() => { const s = this.b.sections.find((y) => y.id === id); if (!s) return "none"; if (!ppWhole(most, 0, 1000000)) return "number"; if (most) s.most = most; else delete s.most; return "ok"; }); }
  /** How many more a section may take. */
  left(section: string, n: number): number { const m = this.b.sections.find((s) => s.id === section)?.most; return m ? Math.max(0, m - n) : Infinity; }
  /** The free places beside the wheelchair places become places for who comes with them. */
  companions(): number { let n = 0; this.step(() => { const l = this.places(), at = new Map(l.map((x) => [`${x.part}|${x.row}|${x.no}`, x])); for (const x of l) if (x.mark === "wheelchair") { const by = (d: number): PpPlace | undefined => at.get(`${x.part}|${x.row}|${x.no + d}`); if (by(1)?.mark === "companion" || by(-1)?.mark === "companion") continue; const c = [by(1), by(-1)].find((y) => y && !y.mark && !this.sold.has(y.id)); if (!c) continue; c.mark = "companion"; this.part(c.part)!.marks[c.id.slice(c.part.length + 1)] = "companion"; n++; } return n ? "ok" : "none"; }); return n; }
  /** Whether a place for a companion has its wheelchair place among the chosen ones, of the same person. */
  beside(id: string, mine: ReadonlySet<string>): boolean { const l = this.places(), x = l.find((y) => y.id === id); return !!x && l.some((y) => y.part === x.part && y.row === x.row && Math.abs(y.no - x.no) === 1 && y.mark === "wheelchair" && mine.has(y.id)); }
  /** Places put aside, for whom, and the first day on which they are sold after all (yyyy-mm-dd; empty: until a person lets them go). */
  keep(who: string, until: string): PpDone { return this.step(() => { if (until && (!/^\d{4}-\d\d-\d\d$/.test(until) || Number.isNaN(Date.parse(until)))) return "number"; this.b.kept = { who: who.trim().slice(0, 60), until }; return "ok"; }); }
  /** Still put aside at this moment. */
  private aside(): boolean { const u = this.b.kept?.until; return !u || this.now() < Date.parse(u) / 1000; }
  /** One floor more, or its name. Something on every floor stays where it is. */
  add_floor(first: string, name: string): PpDone { return this.step(() => { const l = this.b.floors ?? [first]; if (l.length >= 12) return "number"; this.b.floors = [...l, name.trim().slice(0, 30)]; this.floor = l.length; return "ok"; }); }
  name_floor(i: number, name: string): PpDone { return this.step(() => { if (!this.b.floors?.[i] || !name.trim()) return "none"; this.b.floors[i] = name.trim().slice(0, 30); return "ok"; }); }
  /** An empty floor goes away; the ones above it move down. */
  drop_floor(i: number): PpDone { const r = this.step(() => { const l = this.b.floors; if (!l || l.length < 2 || !(i in l)) return "none"; if (this.b.parts.some((p) => (p.floor ?? 0) === i)) return "full"; for (const p of this.b.parts) if ((p.floor ?? 0) > i) p.floor!--; l.splice(i, 1); if (l.length < 2) delete this.b.floors; return "ok"; }); if (r === "ok") this.floor = 0; return r; }
  to_floor(ids: readonly string[], i: number): PpDone { return this.step(() => { const l = ids.map((q) => this.part(q)).filter((p): p is PpPart => !!p); if (!l.length || !(i in this.floors)) return "none"; if (l.some((p) => p.lock)) return "locked"; for (const p of l) p.floor = i; return "ok"; }); }
  feet(on: boolean): PpDone { return this.step(() => { this.b.feet = on; return "ok"; }); }
  /** How wide and deep the floor is, in metres. */
  span(): { w: number; h: number } { const c = this.seen.flatMap(ppCorners); if (!c.length) return { w: 0, h: 0 }; const x = c.map((q) => q[0]), y = c.map((q) => q[1]), m = LAYOUTS.unit_cm / 100; return { w: (Math.max(...x) - Math.min(...x)) * m, h: (Math.max(...y) - Math.min(...y)) * m }; }

  // ---- what it is for, and yes to it
  /** A whole new layout from a template or from answers; Undo brings the old one back. A sold place is never thrown away by it. */
  build(x: Pick<PpBook, "kind" | "name" | "answers" | "priv" | "parts" | "sections"> & { guests?: PpGuest[] }): PpDone { if (this.sold.size) return "sold"; return this.step(() => { const kept = x.guests ?? (x.priv ? this.b.guests : []); this.b = { ...this.b, ...x, ok: false, guests: kept, at_table: {} }; delete this.b.floors; delete this.b.kept; this.floor = 0; this.n = Math.max(this.n, ...[...x.parts, ...x.sections].map((q) => Number(q.id.slice(1)) || 0)); if (kept.length) this.seat(); return "ok"; }); }
  /** Nothing is used or sold before its maker has said yes. */
  confirm(by: string): PpDone { const hand = this.byHand, r = this.step(() => { if (!this.b.parts.length) return "none"; this.b.ok = true; return "ok"; }); this.byHand = hand; if (r === "ok") this.save(by); return r; }
  title_all(name: string): PpDone { return this.step(() => { if (!name.trim()) return "none"; this.b.name = name.trim().slice(0, 60); return "ok"; }); }
  invitation(on: boolean): PpDone { return this.step(() => { this.b.priv = on; return "ok"; }); }

  // ---- places
  row_name(p: PpPart, r: number): string { return p.by === "letter" ? ppLetter(r + (p.from || 0)) : String(r + 1 + (p.from || 0)); }
  /** Every place with its name and where it stands; places that were taken out are not there. */
  places(): PpPlace[] {
    const price = new Map(this.b.sections.map((s) => [s.id, s.price])), out: PpPlace[] = [], aside = this.aside();
    for (const p of this.b.parts) {
      const put = (k: string, dx: number, dy: number, label: string, row: string, no: number): void => { const own = p.marks[k] ?? "", m = own === "kept" ? (aside ? "closed" : "") : own; if (own === "gone") return; const [x, y] = ppAt(p, dx, dy); out.push({ id: `${p.id}:${k}`, part: p.id, label, x, y, section: p.section, price: m === "sofa" ? Math.round(((price.get(p.section) ?? 0) * LAYOUTS.sofa_bp) / 10000) : price.get(p.section) ?? 0, mark: m, row, no }); };
      if (p.kind === "rows") for (const q of ppSeats(p)) { const name = this.row_name(p, q.r); put(`${q.r}-${q.no}`, q.x, q.y, p.by === "vehicle" ? `${name}${ppLetter(q.no - 1)}` : `${name}${p.by === "number" ? "-" : ""}${q.no}`, name, q.no); }
      if (p.kind === "table") ppChairs(p).forEach(([x, y], i) => put(String(i + 1), x, y, `${p.name}-${i + 1}`, p.name, i + 1));
    }
    return out;
  }
  /** Places that can be sold, with the people an open area takes. */
  totals(): { places: number; tables: number; wheelchair: number; sections: { id: string; n: number; worth: number }[]; worth: number } { const l = this.places().filter((x) => x.mark !== "closed"), area = this.b.parts.filter((p) => p.kind === "area"), by = new Map(this.b.sections.map((s) => [s.id, { id: s.id, n: 0, worth: 0, price: s.price }])); for (const x of l) { const s = by.get(x.section); if (s) { s.n++; s.worth += x.price; } } for (const p of area) { const s = by.get(p.section); if (s) { s.n += p.room; s.worth += p.room * s.price; } } const sections = [...by.values()].filter((s) => s.n).map(({ id, n, worth }) => ({ id, n, worth })); return { places: sections.reduce((n, s) => n + s.n, 0), tables: this.b.parts.filter((p) => p.kind === "table").length, wheelchair: l.filter((x) => x.mark === "wheelchair").length + area.reduce((n, p) => n + (p.chairs || 0), 0), sections, worth: sections.reduce((n, s) => n + s.worth, 0) }; }
  /** What people look at: a stage, a screen or a field. */
  private front(): PpPart[] { return this.b.parts.filter((p) => p.what === "stage" || p.what === "screen" || p.what === "field"); }
  /** The nearest of them and how far it is, about, in metres; not known without one. */
  near(x: number, y: number, floor = this.floor): { part: PpPart; m: number } | null { const l = this.front().filter((p) => (p.floor ?? 0) === floor).map((p) => ({ part: p, m: Math.hypot(Math.max(0, Math.abs(p.x - x) - p.w / 2), Math.max(0, Math.abs(p.y - y) - p.h / 2)) })).sort((a, b) => a.m - b.m)[0]; return l ? { part: l.part, m: Math.max(1, Math.round((l.m * LAYOUTS.unit_cm) / 100)) } : null; }
  far(place: string): number | null { const x = this.places().find((q) => q.id === place); return x ? this.near(x.x, x.y, this.part(x.part)!.floor ?? 0)?.m ?? null : null; }
  /** The name that belongs to one place alone. Where two sections both have an A1, their own name comes first: Balcony A1. */
  names(): Map<string, string> {
    const l = this.places(), n = new Map<string, number>(), out = new Map<string, string>(), used = new Set<string>(), row = (x: PpPlace): string => (this.part(x.part)!.kind === "rows" ? `${x.part}|${x.row}` : x.id); for (const x of l) n.set(x.label, (n.get(x.label) ?? 0) + 1);
    const long = new Set(l.filter((x) => n.get(x.label)! > 1).map(row)); for (const x of l) { const w = this.part(x.part)!.called?.[x.id.split(":")[1]!]; if (w && !used.has(w)) { used.add(w); out.set(x.id, w); } }
    for (const x of l) { if (out.has(x.id)) continue; const p = this.part(x.part)!; let w = long.has(row(x)) ? `${this.title(p)} ${x.label}`.trim() : x.label; for (let i = 2; used.has(w); i++) w = `${this.title(p)} ${i} ${x.label}`.trim(); used.add(w); out.set(x.id, w); } return new Map(l.map((x) => [x.id, out.get(x.id)!]));
  }
  /** The next version of a layout in use: every place that stays keeps its name, also when a section beside it came or went, so that nobody's ticket names another place. */
  keep_names(was: PlacePlan | null): void {
    for (const p of this.b.parts) delete p.called; if (!was) return; const old = was.names(), lab = new Map(was.places().map((x) => [x.id, x.label])), key = (P: PlacePlan, p: PpPart): string => `${p.kind}|${P.title(p)}`, now = this.names(), used = new Set<string>(), pair = new Map<string, string>(), all = this.places();
    for (const p of this.b.parts) { const o = was.part(p.id); if (o && key(was, o) === key(this, p)) { pair.set(p.id, p.id); used.add(p.id); } } for (const p of this.b.parts) { if (pair.has(p.id)) continue; const l = was.parts.filter((o) => !used.has(o.id) && key(was, o) === key(this, p)); if (l.length === 1) { pair.set(p.id, l[0]!.id); used.add(l[0]!.id); } }
    for (const x of all) { const o = `${pair.get(x.part) ?? ""}:${x.id.split(":")[1]!}`; if (lab.get(o) === x.label && old.get(o) !== now.get(x.id)) (this.part(x.part)!.called ??= {})[x.id.split(":")[1]!] = old.get(o)!; }
  }
  /** The best free places together: one row or one table, nearest to the stage and to its middle, and none that leaves one seat alone when others are as good. */
  best(n: number, taken: ReadonlySet<string>, section = ""): string[] | null {
    if (!ppWhole(n, 1, 200)) return null; const s = this.front()[0], all = this.places().filter((x) => (!section || x.section === section) && !["closed", "wheelchair", "companion", "women"].includes(x.mark) && !this.sold.has(x.id) && !taken.has(x.id)), rows = new Map<string, PpPlace[]>(); for (const x of all) { const k = `${x.part}|${x.row}`; (rows.get(k) ?? rows.set(k, []).get(k)!).push(x); }
    let best: { ids: string[]; worth: number } | null = null;
    for (const l of rows.values()) { l.sort((a, b) => a.no - b.no); const p = this.part(l[0]!.part)!, free = new Set(l.map((x) => x.no)); for (let i = 0; i + n <= l.length; i++) { const g = l.slice(i, i + n), a = g[0]!.no, z = g[n - 1]!.no; if (p.kind === "rows" && (z - a !== n - 1 || p.walks.some((w) => w >= a && w < z))) continue; const poor = g.filter((x) => x.mark === "poor").length, lone = p.kind === "rows" && ((free.has(a - 1) && !free.has(a - 2)) || (free.has(z + 1) && !free.has(z + 2))), far = s ? g.reduce((m, x) => m + Math.hypot((s.x - x.x) * 1.4, Math.abs(x.y - s.y) - 230), 0) / n : i, worth = far + (lone ? 150 : 0) + poor * 400 + (p.kind === "table" ? 5000 + (l.length - n) * 100 : 0); if (!best || worth < best.worth - 0.001) best = { ids: g.map((x) => x.id), worth }; } }
    return best?.ids ?? null;
  }

  // ---- looking at the plan itself
  checks(): PpProblem[] {
    const l = this.b.parts, out: PpProblem[] = []; if (!l.length) return [{ why: "empty", parts: [], n: 0 }]; const hard = l.filter((p) => !ppFlat(p)); for (let i = 0; i < hard.length; i++) for (let j = i + 1; j < hard.length; j++) if ((hard[i]!.floor ?? 0) === (hard[j]!.floor ?? 0) && ppOver(hard[i]!, hard[j]!)) out.push({ why: "overlap", parts: [hard[i]!.id, hard[j]!.id], n: 0 });
    const t = this.totals(); if (t.places && !t.wheelchair) out.push({ why: "no_wheelchair", parts: [], n: 0 }); if (t.places && !l.some((p) => p.what === "door" || p.what === "exit")) out.push({ why: "no_door", parts: [], n: 0 });
    const names = new Map<string, string[]>(); for (const p of l) { const w = p.kind === "thing" ? "" : this.title(p).toLowerCase(); if (w) (names.get(w) ?? names.set(w, []).get(w)!).push(p.id); } for (const ids of names.values()) if (ids.length > 1) out.push({ why: "same_name", parts: ids, n: ids.length });
    if (this.b.most && t.places > this.b.most) out.push({ why: "too_many", parts: [], n: t.places - this.b.most }); const alone = this.b.guests.filter((g) => !this.b.at_table[g.id] && g.reply !== "no").length; if (alone) out.push({ why: "no_table", parts: [], n: alone }); for (const p of l) if (p.kind === "table") { const more = this.at(p.id).length - this.room_at(p); if (more > 0) out.push({ why: "full_table", parts: [p.id], n: more }); }
    for (const s of this.b.sections) { const n = t.sections.find((x) => x.id === s.id)?.n ?? 0; if (s.most && n > s.most) out.push({ why: "section_many", parts: [l.find((p) => p.kind !== "thing" && p.section === s.id)!.id], n: n - s.most }); }
    const T = this.b.at_table, pairs = (k: "near" | "apart"): [string, string][] => this.b.guests.flatMap((g) => (g[k] ?? []).filter((q) => g.id < q || !this.b.guests.find((x) => x.id === q)?.[k]?.includes(g.id)).map((q): [string, string] => [g.id, q])); for (const [a, b] of pairs("apart")) if (T[a] && T[a] === T[b]) out.push({ why: "apart", parts: [a, b], n: 0 }); for (const [a, b] of pairs("near")) if (T[a] && T[b] && T[a] !== T[b]) out.push({ why: "together", parts: [a, b], n: 0 }); return out;
  }
  /** What can be put right without asking: things apart, a door, a wheelchair place, names that differ and a table for each guest. Too many places is for a person. */
  fix(): PpProblem[] {
    this.step(() => {
      for (let round = 0; round < 400; round++) { const o = this.checks().find((c) => c.why === "overlap" && !c.parts.every((i) => this.part(i)!.lock)); if (!o) break; const [a, b] = o.parts.map((i) => this.part(i)!) as [PpPart, PpPart], m = b.lock ? a : b, k = m === b ? a : b, A = ppAround(k), B = ppAround(m), wide = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), deep = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0), away = (d: number): number => Math.ceil((d + 8) / PP_STEP) * PP_STEP; if (round > 80) m.y += this.edges().y1 + 14 - B.y0; else if (wide < deep) m.x += (m.x < k.x ? -1 : 1) * away(wide); else m.y += (m.y < k.y ? -1 : 1) * away(deep); }
      const seen = new Set<string>(); for (const p of this.b.parts) if (p.kind !== "thing") { const w = this.title(p); if (p.kind === "table" && !w) p.name = this.free_name(); else if (w && seen.has(w.toLowerCase())) { const v = this.next_name(w); if (p.kind === "table") p.name = v; else this.own(p).name = v; } seen.add(this.title(p).toLowerCase()); }
      if (this.b.parts.length && !this.b.parts.some((p) => p.what === "door" || p.what === "exit")) { const e = this.edges(); this.b.parts.push({ ...this.blank("thing", (e.x0 + e.x1) / 2, e.y1 + 40), what: "door", w: 80, h: 24 }); }
      if (!this.totals().wheelchair) this.wheel(); this.seat(); return "ok";
    }); return this.checks();
  }
  edges(): { x0: number; y0: number; x1: number; y1: number } { const c = this.b.parts.flatMap(ppCorners); return c.length ? { x0: Math.min(...c.map((q) => q[0])), y0: Math.min(...c.map((q) => q[1])), x1: Math.max(...c.map((q) => q[0])), y1: Math.max(...c.map((q) => q[1])) } : { x0: 0, y0: 0, x1: 1000, y1: 800 }; }

  // ---- guests of a private party
  private room_at(p: PpPart): number { return p.chairs - Object.values(p.marks).filter((m) => m === "gone" || m === "closed").length; }
  at(table: string): PpGuest[] { return this.b.guests.filter((g) => this.b.at_table[g.id] === table); }
  invite(l: readonly Omit<PpGuest, "id">[]): string[] { const ids: string[] = []; this.step(() => { for (const g of l) { const id = `g${++this.n}`; ids.push(id); this.b.guests.push({ id, ...g }); } return "ok"; }); return ids; }
  sit(guest: string, table: string): PpDone { return this.step(() => { const p = this.part(table); if (!p || p.kind !== "table" || !this.b.guests.some((g) => g.id === guest)) return "none"; if (this.b.at_table[guest] !== table && this.at(table).length >= this.room_at(p)) return "full"; this.b.at_table[guest] = table; return "ok"; }); }
  /** A guest gets up from a table, all of them do, or one does not come after all. */
  stand(guest: string): PpDone { return this.step(() => { delete this.b.at_table[guest]; return "ok"; }); }
  stand_all(): PpDone { return this.step(() => { this.b.at_table = {}; return "ok"; }); }
  uninvite(guest: string): PpDone { return this.step(() => { if (!this.b.guests.some((g) => g.id === guest)) return "none"; this.b.guests = this.b.guests.filter((g) => g.id !== guest); delete this.b.at_table[guest]; return "ok"; }); }
  /** Families and groups stay together where a table has room for them all; the largest group chooses first, the smallest table that fits takes it. */
  private seat(): void { const left = new Map<string, PpGuest[]>(); const root = this.families(); for (const g of this.b.guests) if (!this.b.at_table[g.id] && g.reply !== "no") { const k = root.get(g.id)!; (left.get(k) ?? left.set(k, []).get(k)!).push(g); } const free = (p: PpPart): number => this.room_at(p) - this.at(p.id).length, clash = (l: readonly PpGuest[], p: PpPart): boolean => { const there = this.at(p.id); return l.some((g) => there.some((q) => g.apart?.includes(q.id) || q.apart?.includes(g.id))); }, tables = (l: readonly PpGuest[] = []): PpPart[] => this.b.parts.filter((p) => p.kind === "table" && free(p) > 0 && !clash(l, p)).sort((a, b) => free(a) - free(b)); for (const l of [...left.values()].sort((a, b) => b.length - a.length)) { const own = this.b.guests.find((g) => root.get(g.id) === root.get(l[0]!.id) && this.b.at_table[g.id]), with_them = own ? this.part(this.b.at_table[own.id]!) : undefined, all = with_them && free(with_them) >= l.length && !clash(l, with_them) ? with_them : tables(l).find((p) => free(p) >= l.length), split = l.some((g) => g.apart?.some((q) => l.some((z) => z.id === q))); if (all && !split) { for (const g of l) this.b.at_table[g.id] = all.id; continue; } for (const g of l) { const t = tables([g]).at(-1) ?? tables().at(-1); if (!t) return; this.b.at_table[g.id] = t.id; } } }
  /** Who sits with whom: a group, and everybody who was put together with one of them. */
  private families(): Map<string, string> { const up = new Map(this.b.guests.map((g) => [g.id, g.id])), top = (i: string): string => { let x = i; while (up.get(x) !== x) x = up.get(x) ?? x; return x; }, first = new Map<string, string>(); for (const g of this.b.guests) { if (g.group) { const f = first.get(g.group); if (f) up.set(top(g.id), top(f)); else first.set(g.group, g.id); } for (const q of g.near ?? []) if (up.has(q)) up.set(top(g.id), top(q)); } return new Map(this.b.guests.map((g) => [g.id, top(g.id)])); }
  /** What is known of a guest. Who does not come has no table. */
  guest(id: string, x: Partial<Omit<PpGuest, "id">>): PpDone { return this.step(() => { const g = this.b.guests.find((y) => y.id === id); if (!g) return "none"; Object.assign(g, x); if (g.reply === "no") delete this.b.at_table[id]; return "ok"; }); }
  /** Two guests who sit together or never at one table: once more takes it away. */
  pair(a: string, b: string, how: "near" | "apart"): PpDone { return this.step(() => { const g = this.b.guests.find((x) => x.id === a), h = this.b.guests.find((x) => x.id === b); if (!g || !h || g === h) return "none"; const on = !!(g[how]?.includes(b) || h[how]?.includes(a)); for (const [p, q] of [[g, b], [h, a]] as const) for (const k of ["near", "apart"] as const) p[k] = (p[k] ?? []).filter((i) => i !== q); if (!on) g[how]!.push(b); return "ok"; }); }
  /** A guest answers the invitation for themselves: only a name that is on the list once. */
  answer(name: string, reply: "yes" | "no", food = ""): PpDone { const n = name.trim().toLowerCase(), l = this.b.guests.filter((g) => g.name.trim().toLowerCase() === n); if (n.length < 2 || l.length !== 1) return "none"; const f = this.fixed; this.fixed = null; const r = this.guest(l[0]!.id, { reply, ...(food.trim() ? { food: food.trim().slice(0, 80) } : {}) }); this.fixed = f; return r; }
  /** What the kitchen makes, table by table: the food and how many of it. */
  kitchen(): { table: string; food: Map<string, number> }[] { return this.b.parts.filter((p) => p.kind === "table").map((p) => { const food = new Map<string, number>(); for (const g of this.at(p.id)) { const f = (g.food || g.need || "").trim(); food.set(f, (food.get(f) ?? 0) + 1); } return { table: p.name, food }; }).filter((x) => x.food.size); }

  // ---- on the day
  /** Who is here and who needs help: a guest's id, or a place that is sold. It is not part of the layout and never of its versions. */
  readonly here = new Set<string>(); readonly help = new Set<string>();
  /** How many came, by section or table, and how many are still inside while everybody leaves. */
  counts(all: ReadonlySet<string>): { id: string; name: string; come: number; of: number; help: number }[] { const out = new Map<string, { id: string; name: string; come: number; of: number; help: number }>(), add = (id: string, name: string, who: string): void => { const c = out.get(id) ?? { id, name, come: 0, of: 0, help: 0 }; c.of++; if (this.here.has(who)) c.come++; if (this.help.has(who)) c.help++; out.set(id, c); }; if (this.priv) { for (const g of this.b.guests) { const t = this.b.at_table[g.id]; if (t) add(t, this.part(t)!.name, g.id); } } else for (const x of this.places()) if (all.has(x.id)) add(x.section, this.b.sections.find((s) => s.id === x.section)?.name ?? "", x.id); return [...out.values()]; }
  /** Somebody moves to a free place, with whether they are here. */
  shift(from: string, to: string, taken: Set<string>): PpDone { const x = this.places().find((p) => p.id === to); if (!taken.has(from) || !x) return "none"; if (x.mark === "closed" || taken.has(to)) return "full"; for (const s of [taken, this.sold, this.here, this.help]) if (s.delete(from)) s.add(to); return "ok"; }
  /** The way out nearest to a section, with about how far it is. */
  way_out(section: string): { part: PpPart; m: number } | null { const p = this.b.parts.find((q) => q.kind !== "thing" && q.section === section) ?? this.part(section); if (!p) return null; const l = this.b.parts.filter((q) => (q.what === "exit" || q.what === "door") && (q.floor ?? 0) === (p.floor ?? 0)).map((q) => ({ part: q, m: Math.max(1, Math.round((Math.hypot(q.x - p.x, q.y - p.y) * LAYOUTS.unit_cm) / 100)) })).sort((a, b) => a.m - b.m || Number(b.part.what === "exit") - Number(a.part.what === "exit")); return l[0] ?? null; }
  /** What sells first and what stays empty, with a price to think about: only from 20 sold places on, only a suggestion, and never for what is already sold. */
  selling(taken: ReadonlySet<string>): { id: string; name: string; sold: number; of: number; bp: 1000 | -1000 | 0 }[] { const l = this.places().filter((x) => x.mark !== "closed"), all = l.filter((x) => taken.has(x.id)).length; if (all < 20) return []; const whole = all / l.length; return this.b.sections.map((s) => { const m = l.filter((x) => x.section === s.id), sold = m.filter((x) => taken.has(x.id)).length, part = m.length ? sold / m.length : 0; return { id: s.id, name: s.name, sold, of: m.length, bp: (m.length < 10 || !s.price ? 0 : part >= 0.8 && part > whole ? 1000 : part <= 0.3 && part < whole * 0.7 ? -1000 : 0) as 1000 | -1000 | 0 }; }).filter((x) => x.of).sort((a, b) => b.sold / b.of - a.sold / a.of); }
  place_all(): number { this.step(() => { this.seat(); return "ok"; }); return this.b.guests.filter((g) => !this.b.at_table[g.id] && g.reply !== "no").length; }
  /** A guest types their own name: only their table, nobody else's. */
  find(name: string): { table: string }[] { const n = name.trim().toLowerCase(); return n.length < 2 ? [] : this.b.guests.filter((g) => g.name.trim().toLowerCase() === n && this.b.at_table[g.id]).map((g) => ({ table: this.part(this.b.at_table[g.id]!)!.name })); }
}
/** The plan of a hall or a vehicle whose seats are already known (rows of seats, one below the other, with what stands in front), for the services that keep their own seats. */
export function ppHall(front: PpThing, rows: readonly { n: number; price: number; by?: PpPart["by"]; from?: number; count?: number; mark?: PpMark; name?: string }[], walks: readonly number[] = [], areas: readonly { room: number; price: number; name: string }[] = []): PlacePlan {
  const P = new PlacePlan(), widest = Math.max(4, ...rows.map((r) => r.n)), wide = widest * PP_SEAT + walks.length * PP_WALK; P.add("thing", 0, 0, { what: front, w: front === "front" ? 90 : Math.max(200, ppSnap(wide * 0.8)), h: front === "stage" ? 70 : front === "front" ? 36 : 26 }); let y = front === "stage" ? 45 : 25; const under = (id: string): void => { const p = P.b.parts.find((q) => q.id === id)!, b = ppAround(p); p.y += y - b.y0; y += b.h + 10; };
  const section = (price: number, name = ""): string => { if (P.parts.some((p) => p.kind !== "thing")) return P.section(name, price); const id = P.sections[0]!.id; P.set_section(id, { price, name }); return id; };
  for (const r of rows) { const c = r.count ?? 1, id = section(r.price, r.name), at = P.add("rows", 0, 0, { seats: Array<number>(c).fill(r.n), walks: walks.filter((w) => w < r.n), by: r.by ?? "letter", from: r.from ?? 0, section: id }); if (r.mark) P.mark(P.places().filter((x) => x.part === at).map((x) => x.id), r.mark); under(at); }
  for (const a of areas) under(P.add("area", 0, 0, { room: a.room, w: Math.max(260, wide), h: 90, section: section(a.price, a.name) })); return P;
}
/** The room of a restaurant whose tables are already known: each table is taken as one, the tables of one area stand together. */
export function ppDining(tables: readonly { name: string; fits: number; area?: string }[]): PlacePlan {
  const P = new PlacePlan(); let y = 0; for (const [n, area] of [...new Set(tables.map((x) => x.area ?? ""))].entries()) {
    let id = P.sections[0]!.id; if (n) id = P.section(area, 0); else P.set_section(id, { price: 0, name: area }); let x = 0, low = 0; for (const t of tables.filter((q) => (q.area ?? "") === area)) { const at = P.add("table", 0, 0, { name: t.name, chairs: t.fits, shape: t.fits > 6 ? "long" : "round", whole: true, section: id }), p = P.b.parts.find((q) => q.id === at)!, b = ppAround(p); if (x && x + b.w > 560) { x = 0; y += low + 30; low = 0; } p.x += x - b.x0; p.y += y - b.y0; x += b.w + 30; low = Math.max(low, b.h); } y += low + 60;
  } return P;
}
/** Only what everybody may see of a layout that goes to somebody's family: no guest, no need, no wish. */
export function ppShared(book: string): string { return JSON.stringify({ ...(JSON.parse(book) as PpBook), guests: [], at_table: {}, answers: {}, most: 0 }); }
