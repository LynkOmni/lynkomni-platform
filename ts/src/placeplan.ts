/** The place plan of LynkBooking (section 8; blueprint 64.12.12; project doc lynkomni-lynkbooking-plan-maker): one plan of rows, tables, open areas and things for every service
 *  that sells or gives places. It starts from a ready plan or an empty one, checks itself, keeps every version, and never takes a sold place away. Whole centimetres and whole
 *  degrees only; money in whole minor units. It brings in no other engine. */
export type PpKind = "rows" | "table" | "area" | "thing";
export type PpMark = "wheelchair" | "sofa" | "closed" | "gone";
export type PpThing = "stage" | "screen" | "dance" | "field" | "bar" | "food" | "cake" | "music" | "door" | "exit" | "toilet" | "walkway" | "wall" | "front";
export type PpReady = "cinema" | "concert" | "theatre" | "wedding" | "birthday" | "conference" | "restaurant" | "stadium" | "class" | "bus" | "boat" | "empty";
export interface PpSection { id: string; name: string; colour: number; price: number }
export interface PpPart {
  id: string; kind: PpKind; name: string; x: number; y: number; turn: number; lock: boolean; section: string;
  /** Rows: seats in each row, a walkway after which seat, the bend of the outer seats, the space between, names by letter or number. */
  seats: number[]; walks: number[]; bend: number; gap: number; row_gap: number; by: "letter" | "number" | "vehicle"; /** The name the first row starts at: 0 is A or 1. */ from: number;
  /** Tables: how many chairs, which shape, and its own size in percent. */
  chairs: number; shape: "round" | "long" | "bar"; size: number; /** Sold as one table, never by the chair. */ whole: boolean;
  /** Open areas: only a number of places. Things and areas have a width and a depth. */
  room: number; w: number; h: number; what: PpThing | "";
  marks: Record<string, PpMark>;
}
export interface PpPlace { id: string; part: string; label: string; x: number; y: number; section: string; price: number; mark: PpMark | ""; row: string; no: number }
export interface PpGuest { id: string; name: string; group: string; need: string }
export interface PpProblem { why: "overlap" | "no_wheelchair" | "no_door" | "same_name" | "too_many" | "no_table" | "full_table"; parts: string[]; n: number }
interface PpBook { parts: PpPart[]; sections: PpSection[]; guests: PpGuest[]; at_table: Record<string, string>; most: number }
export type PpDone = "ok" | "locked" | "sold" | "number" | "none" | "full";

const PP_STEP = 10, PP_MOST = 60, PP_WALK = 90, PP_CHAIR = 45, ppWhole = (n: number, a: number, b: number): boolean => Number.isInteger(n) && n >= a && n <= b;
const ppSnap = (n: number): number => Math.round(n / PP_STEP) * PP_STEP, ppTurn = (n: number): number => ((Math.round(n / 5) * 5) % 360 + 360) % 360;
export const ppLetter = (i: number): string => (i < 26 ? "" : ppLetter(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
/** A point of a part, turned around the part's middle. */
const ppAt = (p: PpPart, dx: number, dy: number): [number, number] => { const a = (p.turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [Math.round(p.x + dx * c - dy * s), Math.round(p.y + dx * s + dy * c)]; };
/** Where each seat of a row stands from its middle, with its walkways. */
function ppRow(p: PpPart, n: number): number[] { const out: number[] = []; let x = 0; for (let i = 0; i < n; i++) { out.push(x); x += p.gap + (p.walks.includes(i + 1) && i + 1 < n ? PP_WALK : 0); } const mid = n ? (out[n - 1]! / 2) : 0; return out.map((v) => v - mid); }
/** The table's own width and depth; more chairs make a larger one, and its size changes it on top. */
export function ppTable(p: PpPart): { w: number; h: number } { const s = p.size / 100; if (p.shape === "round") { const d = Math.max(90, Math.ceil((p.chairs * 60) / Math.PI)); return { w: Math.round(d * s), h: Math.round(d * s) }; } const side = p.shape === "bar" ? p.chairs : Math.ceil(p.chairs / 2); return { w: Math.round(Math.max(80, side * 60) * s), h: Math.round((p.shape === "bar" ? 50 : 80) * s) }; }
/** Chairs around a table, the first one at the top and on by the clock. */
function ppChairs(p: PpPart): [number, number][] { const { w, h } = ppTable(p); if (p.shape === "round") return Array.from({ length: p.chairs }, (_, i) => { const a = (2 * Math.PI * i) / p.chairs - Math.PI / 2, r = w / 2 + PP_CHAIR / 2 + 5; return [Math.round(r * Math.cos(a)), Math.round(r * Math.sin(a))]; }); const top = p.shape === "bar" ? p.chairs : Math.ceil(p.chairs / 2), y = h / 2 + PP_CHAIR / 2 + 5, line = (n: number, yy: number): [number, number][] => Array.from({ length: n }, (_, i) => [Math.round(-w / 2 + (w * (2 * i + 1)) / (2 * n)), Math.round(yy)]); return [...line(top, p.shape === "bar" ? y : -y), ...line(p.chairs - top, y).reverse()]; }
/** The box a part fills, with its chairs, before it is turned. */
export function ppBox(p: PpPart): { w: number; h: number } {
  if (p.kind === "table") { const t = ppTable(p), c = PP_CHAIR + 5; return p.shape === "bar" ? { w: t.w, h: t.h + 2 * c } : { w: t.w + (p.shape === "round" ? 2 * c : 0), h: t.h + 2 * c }; }
  if (p.kind === "rows") { const w = Math.max(...p.seats.map((n) => { const x = ppRow(p, n); return x.length ? x[x.length - 1]! - x[0]! : 0; }), 0) + PP_CHAIR; return { w: Math.round(w), h: Math.round((p.seats.length - 1) * p.row_gap + PP_CHAIR + Math.abs(p.bend)) }; }
  return { w: p.w, h: p.h };
}
const ppCorners = (p: PpPart): [number, number][] => { const { w, h } = ppBox(p); return ([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] as const).map(([x, y]) => ppAt(p, x, y)); };
/** Two turned boxes on top of each other; touching is allowed. */
export function ppOver(a: PpPart, b: PpPart): boolean { const A = ppCorners(a), B = ppCorners(b); for (const P of [A, B]) for (let i = 0; i < 2; i++) { const nx = P[i + 1]![1] - P[i]![1], ny = P[i]![0] - P[i + 1]![0], on = (Q: [number, number][]): [number, number] => { const v = Q.map(([x, y]) => x * nx + y * ny); return [Math.min(...v), Math.max(...v)]; }, [a0, a1] = on(A), [b0, b1] = on(B), len = Math.hypot(nx, ny) || 1; if (a1 <= b0 + 2 * len || b1 <= a0 + 2 * len) return false; } return true; }
/** People may walk over it, so nothing is wrong when it lies under something. */
const ppFlat = (p: PpPart): boolean => p.kind === "thing" && (p.what === "walkway" || p.what === "dance" || p.what === "field");

export class PlacePlan {
  private b: PpBook = { parts: [], sections: [{ id: "s1", name: "", colour: 0, price: 0 }], guests: [], at_table: {}, most: 0 };
  /** Places that are sold: they stay until their guest has a new place or the money back. */
  sold = new Set<string>();
  /** Every version with who made it, so that yesterday's can be opened again. */
  versions: { t: number; by: string; book: string }[] = [];
  private back: string[] = []; private on: string[] = []; private n = 0;
  constructor(private now: () => number = () => 0) {}
  get parts(): readonly PpPart[] { return this.b.parts; } get sections(): readonly PpSection[] { return this.b.sections; } get guests(): readonly PpGuest[] { return this.b.guests; } get most(): number { return this.b.most; }
  part(id: string): PpPart | undefined { return this.b.parts.find((p) => p.id === id); }

  // ---- one step at a time, each of which can be taken back
  private step<T extends PpDone>(f: () => T): T | "sold" { const was = JSON.stringify(this.b), r = f(); if (r !== "ok") { this.b = JSON.parse(was) as PpBook; return r; } if (this.sold.size) { const have = new Map(this.places().map((x) => [x.id, x.mark])); for (const s of this.sold) if (!have.has(s) || have.get(s) === "closed") { this.b = JSON.parse(was) as PpBook; return "sold"; } } if (JSON.stringify(this.b) !== was) { this.back.push(was); this.on = []; if (this.back.length > 200) this.back.shift(); } return r; }
  private safe(book: string): boolean { const was = this.b; this.b = JSON.parse(book) as PpBook; const have = new Map(this.places().map((x) => [x.id, x.mark])); if ([...this.sold].every((s) => have.has(s) && have.get(s) !== "closed")) return true; this.b = was; return false; }
  /** Taken back; a step that was only tried while a hand still pulls is not kept for Redo. */
  undo(tried = false): boolean { const x = this.back.at(-1); if (x === undefined) return false; const was = JSON.stringify(this.b); if (!this.safe(x)) return false; this.back.pop(); if (!tried) this.on.push(was); return true; }
  /** How many steps can be taken back, and brought again. */
  get steps(): { back: number; on: number } { return { back: this.back.length, on: this.on.length }; }
  redo(): boolean { const x = this.on.at(-1); if (x === undefined) return false; const was = JSON.stringify(this.b); if (!this.safe(x)) return false; this.on.pop(); this.back.push(was); return true; }
  save(by: string): number { this.versions.push({ t: this.now(), by, book: JSON.stringify(this.b) }); return this.versions.length; }
  open(version: number): PpDone { const v = this.versions[version - 1]; if (!v) return "none"; const was = JSON.stringify(this.b); if (!this.safe(v.book)) return "sold"; this.back.push(was); this.on = []; return "ok"; }
  /** The same plan for the next event: nothing is sold in it and nobody sits in it. */
  again(): PlacePlan { const p = new PlacePlan(this.now); p.b = { ...(JSON.parse(JSON.stringify(this.b)) as PpBook), guests: [], at_table: {} }; p.n = this.n; return p; }

  // ---- parts
  private blank(kind: PpKind, x: number, y: number): PpPart { return { id: `p${++this.n}`, kind, name: "", x: ppSnap(x), y: ppSnap(y), turn: 0, lock: false, section: this.b.sections[0]!.id, seats: [], walks: [], bend: 0, gap: 55, row_gap: 95, by: "letter", from: 0, chairs: 0, shape: "round", size: 100, whole: false, room: 0, w: 200, h: 200, what: "", marks: {} }; }
  add(kind: PpKind, x: number, y: number, more: Partial<PpPart> = {}): string { let id = ""; this.step(() => { const p = { ...this.blank(kind, x, y), ...(kind === "rows" && !more.seats ? { seats: [10, 10, 10] } : {}), ...(kind === "table" && !more.chairs ? { chairs: 8 } : {}), ...(kind === "area" ? { room: 50, w: 400, h: 300 } : {}), ...(kind === "thing" && !more.what ? { what: "stage" as const } : {}), ...more }; if (!p.name && kind === "table") p.name = this.free_name(); id = p.id; this.b.parts.push(p); return "ok"; }); return id; }
  private free_name(): string { const has = new Set(this.b.parts.filter((p) => p.kind === "table").map((p) => p.name)); for (let i = 1; ; i++) if (!has.has(String(i))) return String(i); }
  private change(id: string, f: (p: PpPart) => PpDone, even_locked = false): PpDone { return this.step(() => { const p = this.part(id); return !p ? "none" : p.lock && !even_locked ? "locked" : f(p); }); }
  move(ids: readonly string[], dx: number, dy: number): PpDone { return this.step(() => { const l = ids.map((i) => this.part(i)).filter((p): p is PpPart => !!p); if (!l.length) return "none"; if (l.some((p) => p.lock)) return "locked"; for (const p of l) { p.x = ppSnap(p.x + dx); p.y = ppSnap(p.y + dy); } return "ok"; }); }
  turn(id: string, to: number): PpDone { return this.change(id, (p) => { p.turn = ppTurn(to); return "ok"; }); }
  lock(id: string, on: boolean): PpDone { return this.change(id, (p) => { p.lock = on; return "ok"; }, true); }
  rename(id: string, name: string): PpDone { return this.change(id, (p) => { p.name = name.trim().slice(0, 40); return "ok"; }); }
  remove(ids: readonly string[]): PpDone { return this.step(() => { const l = ids.map((i) => this.part(i)).filter((p): p is PpPart => !!p); if (!l.length) return "none"; if (l.some((p) => p.lock)) return "locked"; this.b.parts = this.b.parts.filter((p) => !ids.includes(p.id)); for (const [g, t] of Object.entries(this.b.at_table)) if (ids.includes(t)) delete this.b.at_table[g]; return "ok"; }); }
  /** Copies beside the first one; table names go on by themselves. */
  copy(id: string, times = 1, to: readonly [number, number] | null = null): string[] { const out: string[] = []; this.step(() => { const p = this.part(id); if (!p) return "none"; if (!ppWhole(times, 1, 100)) return "number"; const w = ppBox(p).w + 60; for (let i = 1; i <= times; i++) { const c: PpPart = { ...(JSON.parse(JSON.stringify(p)) as PpPart), id: `p${++this.n}`, x: ppSnap(to ? to[0] : p.x + w * i), y: ppSnap(to ? to[1] : p.y), lock: false }; c.name = p.kind === "table" ? this.free_name() : p.name; this.b.parts.push(c); out.push(c.id); } return "ok"; }); return out; }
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
  chairs(id: string, n: number): PpDone { return this.change(id, (p) => { if (p.kind !== "table" || !ppWhole(n, 1, 60)) return "number"; if (this.at(id).length > n) return "full"; for (const k of Object.keys(p.marks)) if (Number(k) > n) delete p.marks[k]; p.chairs = n; return "ok"; }); }
  /** Anything else about a part, each inside its limits. */
  set(id: string, x: Partial<Pick<PpPart, "bend" | "gap" | "row_gap" | "by" | "shape" | "size" | "room" | "w" | "h" | "section" | "what" | "whole">>): PpDone { return this.change(id, (p) => { const lim: Record<string, [number, number]> = { bend: [-600, 600], gap: [45, 200], row_gap: [70, 300], size: [50, 300], room: [0, 100000], w: [20, 20000], h: [20, 20000] }; for (const [k, v] of Object.entries(x)) if (lim[k] && !ppWhole(v as number, lim[k]![0], lim[k]![1])) return "number"; if (x.section && !this.b.sections.some((s) => s.id === x.section)) return "none"; Object.assign(p, x); return "ok"; }); }
  /** What was set on one part, for all of the same kind in its section. */
  same_for_all(id: string): PpDone { return this.step(() => { const p = this.part(id); if (!p) return "none"; for (const q of this.b.parts) if (q !== p && q.kind === p.kind && q.section === p.section && !q.lock) { if (p.kind === "table") { if (this.at(q.id).length > p.chairs) return "full"; for (const k of Object.keys(q.marks)) if (Number(k) > p.chairs) delete q.marks[k]; q.chairs = p.chairs; q.shape = p.shape; q.size = p.size; q.whole = p.whole; } else { q.gap = p.gap; q.row_gap = p.row_gap; q.bend = p.bend; q.by = p.by; } } return "ok"; }); }
  /** Marks on places, many at once; the same mark again takes it away. */
  mark(ids: readonly string[], m: PpMark | ""): PpDone { return this.step(() => { let n = 0; for (const i of ids) { const [part = "", ...r] = i.split(":"), p = this.part(part), k = r.join(":"); if (!p || (p.kind !== "rows" && p.kind !== "table")) continue; n++; if (m) p.marks[k] = m; else delete p.marks[k]; } return n ? "ok" : "none"; }); }
  section(name: string, price: number, colour = this.b.sections.length % 8): string { const id = `s${++this.n}`; this.step(() => { this.b.sections.push({ id, name: name.trim().slice(0, 40), colour, price }); return "ok"; }); return id; }
  set_section(id: string, x: Partial<Omit<PpSection, "id">>): PpDone { return this.step(() => { const s = this.b.sections.find((y) => y.id === id); if (!s) return "none"; if (x.price !== undefined && !ppWhole(x.price, 0, Number.MAX_SAFE_INTEGER)) return "number"; Object.assign(s, x); return "ok"; }); }
  limit(most: number): PpDone { return this.step(() => { if (!ppWhole(most, 0, 1000000)) return "number"; this.b.most = most; return "ok"; }); }

  // ---- places
  private row_name(p: PpPart, r: number): string { return p.by === "letter" ? ppLetter(r + (p.from || 0)) : String(r + 1 + (p.from || 0)); }
  /** Every place with its name and where it stands; places that were taken out are not there. */
  places(): PpPlace[] {
    const price = new Map(this.b.sections.map((s) => [s.id, s.price])), out: PpPlace[] = [];
    for (const p of this.b.parts) {
      const put = (k: string, dx: number, dy: number, label: string, row: string, no: number): void => { const m = p.marks[k] ?? ""; if (m === "gone") return; const [x, y] = ppAt(p, dx, dy); out.push({ id: `${p.id}:${k}`, part: p.id, label, x, y, section: p.section, price: price.get(p.section) ?? 0, mark: m, row, no }); };
      if (p.kind === "rows") { const deep = ((p.seats.length - 1) * p.row_gap) / 2, wide = Math.max(1, ppBox(p).w / 2); p.seats.forEach((n, r) => { const name = this.row_name(p, r); ppRow(p, n).forEach((x, i) => put(`${r}-${i + 1}`, x, r * p.row_gap - deep - p.bend * (x / wide) * (x / wide), p.by === "vehicle" ? `${name}${ppLetter(i)}` : `${name}${p.by === "number" ? "-" : ""}${i + 1}`, name, i + 1)); }); }
      if (p.kind === "table") ppChairs(p).forEach(([x, y], i) => put(String(i + 1), x, y, `${p.name}-${i + 1}`, p.name, i + 1));
    }
    return out;
  }
  /** Places that can be sold, with the people an open area takes. */
  totals(): { places: number; tables: number; wheelchair: number; sections: { id: string; n: number; worth: number }[]; worth: number } { const l = this.places().filter((x) => x.mark !== "closed"), area = this.b.parts.filter((p) => p.kind === "area"), sections = this.b.sections.map((s) => { const n = l.filter((x) => x.section === s.id).length + area.filter((p) => p.section === s.id).reduce((m, p) => m + p.room, 0); return { id: s.id, n, worth: n * s.price }; }); return { places: sections.reduce((n, s) => n + s.n, 0), tables: this.b.parts.filter((p) => p.kind === "table").length, wheelchair: l.filter((x) => x.mark === "wheelchair").length, sections, worth: sections.reduce((n, s) => n + s.worth, 0) }; }
  /** How far a place is from the stage or the screen, in metres; not known without one. */
  far(place: string): number | null { const s = this.b.parts.find((p) => p.what === "stage" || p.what === "screen" || p.what === "field"), x = this.places().find((q) => q.id === place); return s && x ? Math.round(Math.hypot(s.x - x.x, s.y - x.y) / 100) : null; }
  /** The best free places together: one row or one table, nearest to the stage and to its middle, and none that leaves one seat alone when others are as good. */
  best(n: number, taken: ReadonlySet<string>, section = ""): string[] | null {
    if (!ppWhole(n, 1, 200)) return null; const s = this.b.parts.find((p) => p.what === "stage" || p.what === "screen" || p.what === "field"), all = this.places().filter((x) => (!section || x.section === section) && x.mark !== "closed" && x.mark !== "wheelchair" && !this.sold.has(x.id) && !taken.has(x.id)), rows = new Map<string, PpPlace[]>(); for (const x of all) { const k = `${x.part}|${x.row}`; (rows.get(k) ?? rows.set(k, []).get(k)!).push(x); }
    let best: { ids: string[]; worth: number } | null = null;
    for (const l of rows.values()) { l.sort((a, b) => a.no - b.no); const p = this.part(l[0]!.part)!, free = new Set(l.map((x) => x.no)); for (let i = 0; i + n <= l.length; i++) { const g = l.slice(i, i + n), a = g[0]!.no, z = g[n - 1]!.no; if (p.kind === "rows" && (z - a !== n - 1 || p.walks.some((w) => w >= a && w < z))) continue; const lone = p.kind === "rows" && ((free.has(a - 1) && !free.has(a - 2)) || (free.has(z + 1) && !free.has(z + 2))), far = s ? g.reduce((m, x) => m + Math.hypot(s.x - x.x, s.y - x.y), 0) / n : i, worth = far + (lone ? 150 : 0) + (p.kind === "table" ? (l.length - n) * 100 : 0); if (!best || worth < best.worth - 0.001) best = { ids: g.map((x) => x.id), worth }; } }
    return best?.ids ?? null;
  }

  // ---- looking at the plan itself
  checks(): PpProblem[] {
    const l = this.b.parts, out: PpProblem[] = [], hard = l.filter((p) => !ppFlat(p)); for (let i = 0; i < hard.length; i++) for (let j = i + 1; j < hard.length; j++) if (ppOver(hard[i]!, hard[j]!)) out.push({ why: "overlap", parts: [hard[i]!.id, hard[j]!.id], n: 0 });
    const t = this.totals(); if (t.places && !t.wheelchair) out.push({ why: "no_wheelchair", parts: [], n: 0 }); if (t.places && !l.some((p) => p.what === "door" || p.what === "exit")) out.push({ why: "no_door", parts: [], n: 0 });
    const names = new Map<string, string[]>(); for (const p of l) if (p.kind === "table" && p.name) (names.get(p.name.toLowerCase()) ?? names.set(p.name.toLowerCase(), []).get(p.name.toLowerCase())!).push(p.id); for (const ids of names.values()) if (ids.length > 1) out.push({ why: "same_name", parts: ids, n: ids.length });
    if (this.b.most && t.places > this.b.most) out.push({ why: "too_many", parts: [], n: t.places - this.b.most }); const alone = this.b.guests.filter((g) => !this.b.at_table[g.id]).length; if (alone) out.push({ why: "no_table", parts: [], n: alone }); for (const p of l) if (p.kind === "table") { const more = this.at(p.id).length - this.room_at(p); if (more > 0) out.push({ why: "full_table", parts: [p.id], n: more }); } return out;
  }
  /** What can be put right without asking: things apart, a door, a wheelchair place, names that differ and a table for each guest. Too many places is for a person. */
  fix(): PpProblem[] {
    this.step(() => {
      for (let round = 0; round < 60; round++) { const o = this.checks().find((c) => c.why === "overlap" && !c.parts.every((i) => this.part(i)!.lock)); if (!o) break; const [a, b] = o.parts.map((i) => this.part(i)!) as [PpPart, PpPart], m = b.lock ? a : b, k = m === b ? a : b, A = ppBox(k), B = ppBox(m), dy = m.y >= k.y ? 1 : -1; const deep = Math.ceil(Math.hypot(A.w, A.h) / 2 + Math.hypot(B.w, B.h) / 2), flat = k.turn % 180 === 0 && m.turn % 180 === 0; m.y = Math.ceil((k.y + dy * (flat ? (A.h + B.h) / 2 + 10 : deep)) / PP_STEP) * PP_STEP; }
      const seen = new Set<string>(); for (const p of this.b.parts) if (p.kind === "table") { if (!p.name || seen.has(p.name.toLowerCase())) p.name = this.free_name(); seen.add(p.name.toLowerCase()); }
      if (this.b.parts.length && !this.b.parts.some((p) => p.what === "door" || p.what === "exit")) { const e = this.edges(); this.b.parts.push({ ...this.blank("thing", (e.x0 + e.x1) / 2, e.y1 + 80), what: "door", w: 160, h: 40 }); }
      if (!this.totals().wheelchair) { const x = this.places().filter((q) => !q.mark && !this.sold.has(q.id)).sort((a, b) => b.y - a.y || a.x - b.x)[0]; if (x) this.part(x.part)!.marks[x.id.slice(x.part.length + 1)] = "wheelchair"; } this.seat(); return "ok";
    }); return this.checks();
  }
  edges(): { x0: number; y0: number; x1: number; y1: number } { const c = this.b.parts.flatMap(ppCorners); return c.length ? { x0: Math.min(...c.map((q) => q[0])), y0: Math.min(...c.map((q) => q[1])), x1: Math.max(...c.map((q) => q[0])), y1: Math.max(...c.map((q) => q[1])) } : { x0: 0, y0: 0, x1: 1000, y1: 800 }; }

  // ---- guests of a private party
  private room_at(p: PpPart): number { return p.chairs - Object.values(p.marks).filter((m) => m === "gone" || m === "closed").length; }
  at(table: string): PpGuest[] { return this.b.guests.filter((g) => this.b.at_table[g.id] === table); }
  invite(l: readonly Omit<PpGuest, "id">[]): string[] { const ids: string[] = []; this.step(() => { for (const g of l) { const id = `g${++this.n}`; ids.push(id); this.b.guests.push({ id, ...g }); } return "ok"; }); return ids; }
  sit(guest: string, table: string): PpDone { return this.step(() => { const p = this.part(table); if (!p || p.kind !== "table" || !this.b.guests.some((g) => g.id === guest)) return "none"; if (this.b.at_table[guest] !== table && this.at(table).length >= this.room_at(p)) return "full"; this.b.at_table[guest] = table; return "ok"; }); }
  /** Families and groups stay together where a table has room for them all; the largest group chooses first, the smallest table that fits takes it. */
  private seat(): void { const left = new Map<string, PpGuest[]>(); for (const g of this.b.guests) if (!this.b.at_table[g.id]) { const k = g.group || `one ${g.id}`; (left.get(k) ?? left.set(k, []).get(k)!).push(g); } const free = (p: PpPart): number => this.room_at(p) - this.at(p.id).length, tables = (): PpPart[] => this.b.parts.filter((p) => p.kind === "table" && free(p) > 0).sort((a, b) => free(a) - free(b)); for (const l of [...left.values()].sort((a, b) => b.length - a.length)) { const own = l[0]!.group ? this.b.guests.find((g) => g.group === l[0]!.group && this.b.at_table[g.id]) : undefined, with_them = own ? this.part(this.b.at_table[own.id]!) : undefined, all = with_them && free(with_them) >= l.length ? with_them : tables().find((p) => free(p) >= l.length); if (all) { for (const g of l) this.b.at_table[g.id] = all.id; continue; } for (const g of l) { const t = tables().at(-1); if (!t) return; this.b.at_table[g.id] = t.id; } } }
  place_all(): number { this.step(() => { this.seat(); return "ok"; }); return this.b.guests.filter((g) => !this.b.at_table[g.id]).length; }
  /** A guest types their own name: only their table, nobody else's. */
  find(name: string): { table: string }[] { const n = name.trim().toLowerCase(); return n.length < 2 ? [] : this.b.guests.filter((g) => g.name.trim().toLowerCase() === n && this.b.at_table[g.id]).map((g) => ({ table: this.part(this.b.at_table[g.id]!)!.name })); }

  // ---- ready plans, for the number of people that come
  /** A sold place is never thrown away by a new plan. */
  make(kind: PpReady, people: number, at_each?: number): PpDone {
    if (this.sold.size) return "sold"; if (!ppWhole(people, 1, 100000)) return "number";
    return this.step(() => {
      this.b = { ...this.b, parts: [], at_table: {}, sections: [this.b.sections[0]!] }; const put = (k: PpKind, x: number, y: number, m: Partial<PpPart>): PpPart => { const p = { ...this.blank(k, x, y), ...m }; if (k === "table") p.name = this.free_name(); this.b.parts.push(p); return p; }, thing = (what: PpThing, x: number, y: number, w: number, h: number): PpPart => put("thing", x, y, { what, w, h });
      /** Rows for so many people: the last row holds what is left. */
      const block = (n: number, wide: number, y: number, m: Partial<PpPart> = {}): PpPart => { const r = Math.max(1, Math.ceil(n / wide)), seats = Array.from({ length: r }, (_, i) => (i < r - 1 ? wide : n - wide * (r - 1))), p = put("rows", 0, 0, { seats, ...m }); p.y = ppSnap(y + ppBox(p).h / 2); return p; };
      const width = (n: number): number => Math.min(40, Math.max(6, Math.round(Math.sqrt(n * 1.6)))), end = (p: PpPart, r: number, m: PpMark): void => { p.marks[`${r}-${p.seats[r]!}`] = m; };
      const tables = (n: number, each: number, y: number, m: Partial<PpPart> = {}): void => { const t = Math.ceil(n / each), per = Math.max(1, Math.ceil(Math.sqrt(t * 1.4))), one = ppBox({ ...this.blank("table", 0, 0), chairs: each, ...m }), dx = one.w + 100, dy = one.h + 100; this.n--; let left = n; for (let i = 0; i < t; i++) { const in_row = Math.min(per, t - Math.floor(i / per) * per), c = Math.min(each, left); left -= c; put("table", (i % per - (in_row - 1) / 2) * dx, y + dy / 2 + Math.floor(i / per) * dy, { chairs: Math.max(c, 1), ...m }); } };
      const doors = (n = 2): void => { const e = this.edges(), mid = (e.x0 + e.x1) / 2, w = Math.max(e.x1 - e.x0, (n + 1) * 200); for (let i = 0; i < n; i++) thing(i ? "exit" : "door", mid - w / 2 + (w * (i + 1)) / (n + 1), e.y1 + 100, 160, 40); };
      if (kind === "empty") return "ok";
      if (kind === "bus") { thing("front", 0, -20, 220, 40); thing("door", 160, 0, 80, 40); const p = block(people, 4, 80, { walks: [2], gap: 50, row_gap: 80, by: "vehicle" }); p.marks["0-1"] = "wheelchair"; return "ok"; }
      if (kind === "boat") { const p = block(people, 8, 100, { walks: [4], by: "number" }); end(p, 0, "wheelchair"); thing("door", 0, 20, 160, 40); return "ok"; }
      if (kind === "cinema" || kind === "theatre" || kind === "conference" || kind === "class") { const w = width(people), p = block(people, w, 300, { walks: w >= 12 ? [Math.floor(w / 2)] : [], bend: kind === "theatre" ? 60 : 0, ...(kind === "class" ? { gap: 100, row_gap: 130 } : {}) }); thing(kind === "cinema" ? "screen" : "stage", 0, 60, Math.max(300, Math.round((ppBox(p).w * 7) / 10)), kind === "cinema" ? 30 : 160); end(p, p.seats.length - 1, "wheelchair"); doors(); return "ok"; }
      if (kind === "concert") { const stand = Math.floor(people / 2), sit = people - stand; thing("stage", 0, 100, 1000, 300); if (stand) put("area", 0, 620, { room: stand, w: 1200, h: 600 }); const p = block(sit, width(sit), 1000); end(p, p.seats.length - 1, "wheelchair"); doors(3); return "ok"; }
      if (kind === "stadium") { thing("field", 0, 0, 3000, 1800); const part = [0, 1, 2, 3].map((i) => Math.floor(people / 4) + (i < people % 4 ? 1 : 0)); part.forEach((n, i) => { if (!n) return; const p = put("rows", 0, 0, { seats: [], turn: [180, 0, 90, 270][i]! }), w = Math.min(50, Math.max(4, width(n))), r = Math.ceil(n / w); p.seats = Array.from({ length: r }, (_, j) => (j < r - 1 ? w : n - w * (r - 1))); const d = ppBox(p).h / 2 + 100; [p.x, p.y] = ([[0, -900 - d], [0, 900 + d], [-1500 - d, 0], [1500 + d, 0]] as const)[i]!.map(ppSnap) as [number, number]; end(p, 0, "wheelchair"); }); doors(4); return "ok"; }
      const each = at_each ?? (kind === "wedding" ? 10 : kind === "birthday" ? 8 : 4), top = kind === "restaurant" ? 100 : 560; if (kind !== "restaurant") { thing(kind === "wedding" ? "stage" : "cake", 0, 80, kind === "wedding" ? 500 : 120, kind === "wedding" ? 160 : 120); thing("dance", 0, 360, 500, 300); thing("music", 420, 80, 160, 120); thing("food", -480, 80, 300, 100); } else thing("bar", 0, 0, 400, 80); tables(people, each, top); const last = this.b.parts.filter((p) => p.kind === "table").at(-1)!; last.marks[String(last.chairs)] = "wheelchair"; doors(); return "ok";
    });
  }
}
/** The plan of a hall or a vehicle whose seats are already known (rows of seats, one below the other, with what stands in front), for the services that keep their own seats. */
export function ppHall(front: PpThing, rows: readonly { n: number; price: number; by?: PpPart["by"]; from?: number; count?: number; mark?: PpMark; name?: string }[], walks: readonly number[] = [], areas: readonly { room: number; price: number; name: string }[] = []): PlacePlan {
  const P = new PlacePlan(), widest = Math.max(4, ...rows.map((r) => r.n)), wide = widest * 55 + walks.length * PP_WALK; P.add("thing", 0, 0, { what: front, w: Math.max(220, ppSnap(wide * 0.7)), h: front === "stage" ? 120 : 40 }); let y = front === "stage" ? 200 : 130;
  const section = (price: number, name = ""): string => { if (P.parts.some((p) => p.kind !== "thing")) return P.section(name, price); const id = P.sections[0]!.id; P.set_section(id, { price, name }); return id; };
  for (const r of rows) { const c = r.count ?? 1, id = section(r.price, r.name), at = P.add("rows", 0, y + ((c - 1) * 95) / 2, { seats: Array<number>(c).fill(r.n), walks: walks.filter((w) => w < r.n), by: r.by ?? "letter", from: r.from ?? 0, section: id }); if (r.mark) P.mark(P.places().filter((x) => x.part === at).map((x) => x.id), r.mark); y += c * 95 + 60; }
  for (const a of areas) { P.add("area", 0, y + 90, { room: a.room, w: Math.max(400, wide), h: 180, name: a.name, section: section(a.price, a.name) }); y += 250; } return P;
}
