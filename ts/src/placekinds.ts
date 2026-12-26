/** What LynkLayout can lay out (locked as SEAT, owner 25 December 2026; catalog/layouts.v1.json): each kind with its templates and questions, and the whole layout made from the
 *  answers. The person looks at it and says yes, or changes it by hand (ts/src/planview.ts). Names come in the reader's own language; the rules are in ts/src/placeplan.ts. */
import { LAYOUTS } from "./layouts.generated.js";
import { ppAround } from "./placeplan.js";
import type { PlacePlan, PpAnswers, PpDone, PpGuest, PpKind, PpMark, PpPart, PpReady, PpSection, PpThing } from "./placeplan.js";

export type PlWords = (k: string, v?: Record<string, string | number>) => string;
export type PlAsk = keyof typeof LAYOUTS.questions;
export interface PlKind { icon: string; ask: readonly PlAsk[]; start: PpAnswers; least: number; unit: "seat" | "desk" | "bed" | "stall" | "bay"; priv: boolean; fixed: boolean; staff: boolean; templates: readonly { id: string; answers: PpAnswers }[] }
export const PL_KINDS = Object.keys(LAYOUTS.kinds) as PpReady[];
type PlRaw = { icon: string; ask: readonly PlAsk[]; start: Record<string, unknown>; least?: number; unit?: PlKind["unit"]; private?: boolean; fixed?: string; staff_only?: boolean; templates: readonly Record<string, unknown>[] };
export function plKind(k: PpReady): PlKind { const r = LAYOUTS.kinds[k] as unknown as PlRaw; return { icon: r.icon, ask: r.ask, start: r.start as PpAnswers, least: r.least ?? 1, unit: r.unit ?? "seat", priv: !!r.private, fixed: !!r.fixed, staff: !!r.staff_only, templates: r.templates.map(({ id, ...a }) => ({ id: String(id), answers: a as PpAnswers })) }; }
export interface PlQuestion { kind: "number" | "money" | "choice" | "tick"; least: number; most: number; of: readonly string[] }
export function plQuestion(q: PlAsk): PlQuestion { const r = LAYOUTS.questions[q] as { kind: PlQuestion["kind"]; least?: number; most?: number; of?: readonly string[] }; return { kind: r.kind, least: r.least ?? 0, most: r.most ?? 0, of: r.of ?? [] }; }

const plWhole = (n: unknown, a: number, b: number): number => Math.min(b, Math.max(a, Math.round(Number(n)) || 0)), plNum = (a: PpAnswers, k: string, or = 0): number => (typeof a[k] === "number" ? (a[k] as number) : or);
/** Every question of a kind already answered: from the template first, then from what is usual. Prices are filled in only on a sample (unit is one whole unit of its currency). */
export function plStart(kind: PpReady, a: PpAnswers = {}, sample: { unit: number; template?: string } | null = null): PpAnswers {
  const K = plKind(kind), out: PpAnswers = {}, n = plWhole(a["n"] ?? K.start["n"] ?? 0, 0, 100000), P = LAYOUTS.sample_prices as Record<string, number>; out["n"] = n;
  for (const q of K.ask) { const Q = plQuestion(q), s = (K.start as Record<string, unknown>)[q] as number | string | boolean | { share_bp?: number; one_in?: number } | undefined;
    if (a[q] !== undefined) out[q] = a[q]!; else if (Q.kind === "money") out[q] = sample ? (P[q === "vprice" ? `vip.${sample.template ?? ""}` : `${kind}.${sample.template ?? ""}`] ?? P[q === "vprice" ? "vip" : kind] ?? 0) * sample.unit : 0; else if (typeof s === "object") out[q] = s.share_bp ? Math.round((n * s.share_bp) / 10000) : Math.max(1, Math.ceil(n / (s.one_in ?? 100))); else out[q] = s ?? (Q.kind === "tick" ? false : Q.kind === "choice" ? Q.of[0]! : Q.least); }
  return out;
}
/** Answers inside their limits: a part of the places is never more than all of them. */
export function plTidy(kind: PpReady, a: PpAnswers): PpAnswers { const out = { ...a }, n = plWhole(a["n"], plKind(kind).least, LAYOUTS.questions.n.most); out["n"] = n; for (const q of plKind(kind).ask) { const Q = plQuestion(q); if (Q.kind === "number" && q !== "n") out[q] = plWhole(a[q], Q.least, ["vip", "high", "work", "wc"].includes(q) ? Math.min(Q.most, n) : Q.most); if (Q.kind === "money") out[q] = plWhole(a[q], 0, Number.MAX_SAFE_INTEGER); if (Q.kind === "choice" && !Q.of.includes(String(a[q]))) out[q] = Q.of[0]!; } return out; }

/** The parts of one new layout, put below and beside each other as they come. */
class PlBuild {
  parts: PpPart[] = []; sections: PpSection[] = []; private i = 0;
  constructor(readonly t: PlWords, readonly money: (k: string) => number) {}
  section(name: string, colour = 0, price = 0): string { const had = this.sections.find((s) => s.name === name); if (had) return had.id; const id = `s${++this.i}`; this.sections.push({ id, name, colour, price }); return id; }
  private part(kind: PpKind, m: Partial<PpPart>): PpPart { return { id: `p${++this.i}`, kind, name: "", x: 0, y: 0, turn: 0, lock: false, section: "", seats: [], walks: [], bend: 0, gap: 0, by: "letter", from: 0, chairs: 0, shape: "round", size: 100, whole: true, room: 0, w: 200, h: 200, what: "", marks: {}, ...m }; }
  put(...p: PpPart[]): void { this.parts.push(...p); }
  /** Rows for so many: the last one holds what is left. */
  block(name: string, n: number, wide: number, colour: number, m: Partial<PpPart> = {}): PpPart { const r = Math.max(1, Math.ceil(n / wide)); return this.part("rows", { seats: Array.from({ length: r }, (_, i) => (i < r - 1 ? wide : n - wide * (r - 1))), section: this.section(name, colour), ...m }); }
  area(name: string, room: number, w: number, h: number, colour: number, m: Partial<PpPart> = {}): PpPart { return this.part("area", { room, w: Math.round(w), h: Math.round(h), section: this.section(name, colour), ...m }); }
  table(name: string, chairs: number, zone: string, colour = 0, m: Partial<PpPart> = {}): PpPart { return this.part("table", { name, chairs, section: this.section(zone, colour), ...m }); }
  thing(what: PpThing, x = 0, y = 0, name = ""): PpPart { const [w, h] = PL_SIZE[what]; return this.part("thing", { what, x, y, w, h, name }); }
  wide(p: PpPart, w: number, h = p.h): PpPart { p.w = Math.round(w); p.h = Math.round(h); return p; }
  under(p: PpPart, y: number): PpPart { p.y = Math.round(p.y + y - ppAround(p).y0); return p; }
  low(l: readonly PpPart[] = this.parts): number { return Math.max(...l.map((p) => ppAround(p).y1)); }
  /** A door and an emergency exit under everything. */
  doors(): void { const y = this.low(); this.put(this.thing("door", -90, y + 36), this.thing("exit", 90, y + 36)); }
  grid(l: PpPart[], across: number, dx: number, dy: number, y: number): PpPart[] { l.forEach((p, i) => { const r = Math.floor(i / across), here = Math.min(across, l.length - r * across); p.x = Math.round(((i % across) - (here - 1) / 2) * dx); p.y = Math.round(y + r * dy); }); return l; }
}
/** How large a thing is when it is new. */
export const PL_SIZE: Record<PpThing, readonly [number, number]> = { stage: [300, 70], screen: [340, 26], dance: [220, 150], field: [420, 250], bar: [170, 46], food: [170, 46], cake: [64, 64], music: [90, 52], door: [80, 24], exit: [130, 24], toilet: [100, 46], walkway: [60, 240], front: [60, 44], wall: [260, 10], stairs: [70, 90], lift: [64, 64], object: [56, 56] };
/** The usual size of one of the further objects, in the units of a layout. */
export const plObject = (id: string): readonly [number, number] => { const o = LAYOUTS.objects.list.find((x) => x.id === id); return o ? [Math.max(20, Math.round(o.cm[0]! / LAYOUTS.unit_cm)), Math.max(8, Math.round(o.cm[1]! / LAYOUTS.unit_cm))] : PL_SIZE.object; };
const plWalk = (c: number): number[] => (c > 12 ? [Math.round(c / 4), c - Math.round(c / 4)] : c > 5 ? [Math.floor(c / 2)] : []), plSplit = (n: number, per: number): number[] => { const l: number[] = []; for (let k = n; k > 0; k -= per) l.push(Math.min(per, k)); return l; }, plRound = (per: number): number => 2 * (Math.max(28, per * 4.775 - 10) + 34) + 34;

type PlMake = (b: PlBuild, n: number, a: PpAnswers) => void;
const plParty: PlMake = (b, n, a) => {
  const per = plNum(a, "per", 10), shape = a["shape"], high = Math.min(n, plNum(a, "high")), t = b.t; let y = 0;
  if (shape === "rows") { b.put(b.wide(b.thing("stage", 0, 0, t("pp_i_ceremony")), 220, 56)); const l = Math.ceil(n / 2), c = plWhole(Math.ceil(Math.sqrt(l * 0.9)), 2, 12); ([["pp_i_left", l, -1, 0], ["pp_i_right", n - l, 1, 2]] as const).forEach(([w, k, d, col]) => { if (k < 1) return; const p = b.block(t(w), k, c, col); p.x = Math.round(d * (ppAround(p).x1 + 18)); b.put(b.under(p, 60)); }); const low = b.low(); b.put(b.wide(b.thing("walkway", 0, Math.round(60 + (low - 60) / 2), t("pp_i_aisle")), 30, Math.max(60, low - 60))); y = low; }
  else {
    const top = high ? b.table(t("pp_i_high"), high, t("pp_g_side1"), 2, { shape: "bar" }) : null; if (top) b.put(top); const box = top ? ppAround(top) : { x0: -40, x1: 40 }; let right = box.x1;
    if (a["cake"]) { b.put(b.thing("cake", top ? right + 60 : 0, 0)); if (top) right += 100; } if (a["music"]) b.put(b.thing("music", box.x0 - 75, 0)); if (a["food"]) b.put(b.thing("food", right + 110, 0)); y = b.parts.length ? b.low() : 0; if (a["dance"]) { b.put(b.under(b.thing("dance"), y + 30)); y = b.low(); }
    const long = shape === "long", l = plSplit(n - high, per).map((c, i) => b.table(t("pp_table_n", { name: i + 1 }), c, t("bo_guests"), 0, { shape: long ? "long" : "round" })), dx = long ? Math.ceil(per / 2) * 34 + 60 : plRound(per), dy = long ? 136 : dx; b.grid(l, plWhole(Math.ceil(Math.sqrt(l.length * (long ? 0.9 : 1.5))), 1, 8), dx, dy, y + dy / 2 + (b.parts.length ? 24 : 0)); b.put(...l); y = b.low();
  }
  if (a["play"]) b.put(b.under(b.wide(b.thing("dance", 0, 0, t("pp_i_play")), 220, 110), y + 24)); b.doors();
};
const PL_MAKE: Record<PpReady, PlMake> = {
  cinema: (b, n, a) => { const c = plWhole(Math.sqrt(n * 1.6), 4, 24), p = b.block(b.t("pp_i_hall", { n: 1 }), n, c, 0, { walks: plWalk(c), bend: c > 10 ? 15 : 0 }); if (a["sofa"]) p.seats.forEach((k, r) => { if (r >= p.seats.length - 2) for (let s = 1; s <= k; s++) p.marks[`${r}-${s}`] = "sofa"; }); b.put(b.wide(b.thing("screen"), Math.max(260, c * 30)), b.under(p, 60)); b.doors(); },
  theatre: (b, n, a) => { const c = plWhole(Math.sqrt(n) * 1.2, 6, 26), first = a["balc"] ? Math.round(n * 0.65) : n; b.put(b.wide(b.thing("stage"), Math.max(280, c * 26)), b.under(b.block(b.t("pp_i_stalls"), first, c, 0, { walks: plWalk(c), bend: 35 }), 70)); if (n > first) b.put(b.under(b.block(b.t("pp_name_eg"), n - first, c + 2, 1, { walks: plWalk(c + 2), bend: 35 }), b.low() + 24)); b.doors(); },
  concert: (b, n, a) => {
    const t = b.t, vip = Math.min(n, plNum(a, "vip")), side = a["side"] ? Math.round((n - vip) * 0.18) : 0, rest = n - vip - 2 * side, vc = plWhole(Math.ceil(vip / 4), 4, 20), sc = plWhole(Math.ceil(side / 11), 3, 10); b.put(b.wide(b.thing("stage"), Math.max(360, vc * 32), 90)); let w = Math.max(380, vc * 36), y = 80;
    if (vip) { const p = b.under(b.block(t("pp_i_vip"), vip, vc, 1, { walks: plWalk(vc) }), 80); b.put(p); w = Math.max(w, ppAround(p).x1 * 2); y = b.low([p]) + 24; }
    if (rest > 0) { let p: PpPart; if (a["stand"]) p = b.area(t("pp_i_standing"), rest, w, plWhole(rest * 0.7, 120, 330), 0); else { const c = plWhole(Math.sqrt(rest * 2), 6, 30); p = b.block(t("pp_i_floor"), rest, c, 0, { walks: plWalk(c) }); } b.put(b.under(p, y)); w = Math.max(w, ppAround(p).x1 * 2); }
    if (side) for (const d of [-1, 1]) { const p = b.block(t(d < 0 ? "pp_i_left" : "pp_i_right"), side, sc, d < 0 ? 3 : 4); p.x = Math.round(d * (w / 2 + ppAround(p).w / 2 + 20)); b.put(b.under(p, 80)); }
    y = b.low(); b.put(b.thing("door", -220, y + 36, t("pp_i_gate", { n: 1 })), b.thing("exit", 0, y + 36), b.thing("toilet", 220, y + 44));
  },
  wedding: plParty, birthday: plParty,
  conference: (b, n, a) => {
    const t = b.t, per = plNum(a, "per", 8); if (a["sit"] === "board") { b.put(b.wide(b.thing("screen"), 240)); const l = plSplit(n, 24).map((c, i) => b.table(i ? t("pp_table_n", { name: i + 1 }) : t("pp_i_board"), c, t("pp_i_room"), 0, { shape: "long", size: 120, whole: false })); b.put(...b.grid(l, 1, 1, 170, 140)); b.put(b.thing("door", 0, b.low() + 36)); return; }
    const front = a["sit"] === "round" ? 0 : n - Math.min(n, plNum(a, "work")); b.put(b.wide(b.thing("screen", 0, -62), 240), b.thing("stage")); if (front) { const c = plWhole(Math.sqrt(front * 1.8), 3, 22); b.put(b.under(b.block(t("pp_i_main"), front, c, 0, { walks: plWalk(c) }), 90)); }
    const l = plSplit(n - front, per).map((c, i) => b.table(t("pp_i_team", { n: i + 1 }), c, t(front ? "pp_i_workshop" : "vt_tables"), 1, { whole: false })), d = plRound(per); b.put(...b.grid(l, front ? 4 : plWhole(Math.ceil(Math.sqrt(l.length * 1.5)), 1, 6), d, d, b.low() + d / 2 + 20)); b.doors();
  },
  restaurant: (b, n, a) => {
    const t = b.t, sizes = { "2": [2, 2, 4, 2], "4": [2, 4, 4, 6, 2, 8], "6": [6, 4, 8, 6] }[String(a["big"])] ?? [4], l: number[] = []; for (let k = n, i = 0; k > 0; i++) { const c = Math.min(k, sizes[i % sizes.length]!); l.push(c); k -= c; }
    const inside = a["ter"] ? Math.ceil(l.length * 0.65) : l.length, T = l.map((c, i) => b.table(t("pp_table_n", { name: i + 1 }), c, t(i < inside ? "pp_i_inside" : "pp_i_terrace"), i < inside ? 0 : 3, { shape: c > 5 ? "long" : "round" })), y = b.low(b.grid(T.slice(0, inside), 4, 176, 150, 130)), out = b.grid(T.slice(inside), 4, 176, 150, y + 120);
    if (a["bar"]) b.put(b.wide(b.thing("bar", -80, 0), 240)); b.put(b.thing("door", 150, 0), b.thing("toilet", 270, 0), ...T.slice(0, inside)); if (out.length) b.put(b.wide(b.thing("wall", 0, y + 22, t("pp_i_terrace")), 620), ...out);
  },
  stadium: (b, n) => {
    const q = Math.round(n / 4); b.put(b.thing("field")); let left = n, side = 230;
    ([["pp_i_south", 0, 16], ["pp_i_north", 180, 16], ["pp_i_west", 90, 10], ["pp_i_east", 270, 10]] as const).forEach(([w, turn, c], i) => { const k = i < 3 ? Math.min(q, left) : left; left -= k; if (k < 1) return; const p = b.block(b.t(w), k, c, i, { turn, walks: plWalk(c) }), z = ppAround(p); if (i === 0) { p.y = 145 - z.y0; side = Math.max(side, z.x1); } if (i === 1) p.y = -145 - z.y1; if (i === 2) p.x = -side - 14 - z.x1; if (i === 3) p.x = side + 14 - z.x0; b.put(p); });
    const y = b.low(); b.put(b.thing("door", -120, y + 36, b.t("pp_i_gate", { n: "A" })), b.thing("exit", 120, y + 36));
  },
  exam: (b, n, a) => { const c = plWhole(Math.ceil(Math.sqrt(n)), 3, 12); b.put(b.wide(b.thing("stage", 0, 0, b.t("pp_i_teacher")), 150, 46), b.under(b.block(b.t("pp_i_room_n", { n: 1 }), n, c, 0, { gap: plNum(a, "gap", 26) }), 70)); b.put(b.thing("door", 0, b.low() + 36)); },
  /** The last row of a bus goes across the walkway. */
  bus: (b, n, a) => { const x = Number(a["across"]) || 4, back = x + 1, seats = n <= back ? [n] : [...plSplit(n - back, x), back], p = b.block(b.t("pp_i_seats"), 1, 1, 0, { seats, walks: [x > 4 ? 3 : 2], by: "number" }); b.put(b.thing("front", -60, 0, b.t("pp_i_driver")), b.thing("door", 66, 0), b.under(p, 50)); },
  boat: (b, n, a) => { const t = b.t, k = a["deck"] ? Math.round(n * 0.8) : n, c = n < 30 ? 4 : 10; b.put(b.wide(b.thing("stage", 0, 0, t("pp_i_bow")), 220, 44), b.under(b.block(t("pp_i_lounge"), k, c, 0, { walks: c < 5 ? [2] : [3, 7] }), 60)); if (n > k) b.put(b.under(b.area(t("pp_q_deck"), n - k, 400, 110, 3), b.low() + 24)); const y = b.low(); b.put(b.thing("door", -90, y + 36), b.thing("exit", 90, y + 36, t("pp_i_vests"))); },
  /** Only a sample: a real flight's layout always comes from the airline. */
  flight: (b, n) => { const first = n > 40 ? 16 : 0; b.put(b.wide(b.thing("front"), 90, 36)); if (first) b.put(b.under(b.block(b.t("pp_i_business"), first, 4, 1, { walks: [2], by: "vehicle", gap: 8 }), 45)); b.put(b.under(b.block(b.t("pp_i_economy"), n - first, 6, 0, { walks: [3], by: "vehicle", from: first ? 4 : 0 }), b.low() + 24)); { const e = b.parts.at(-1)!; e.marks[`0-${Math.min(3, e.seats[0]!)}`] = "wheelchair"; } const y = b.low(); b.put(b.thing("exit", -80, y + 36), b.thing("toilet", 80, y + 36)); },
  office: (b, n, a) => { const per = plNum(a, "per", 6); b.put(...b.grid(plSplit(n, per).map((c, i) => b.table(b.t("pp_i_team", { n: i + 1 }), c, b.t("pp_i_desks"), 0, { shape: "long", whole: false })), 3, Math.ceil(per / 2) * 34 + 60, 136, 60)); b.doors(); },
  ward: (b, n) => { b.put(b.wide(b.thing("stage", 0, 0, b.t("pp_i_nurses")), 170, 46), b.under(b.block(b.t("pp_i_side", { n: "A" }), Math.ceil(n / 2), 6, 0, { gap: 30 }), 60)); if (n > 1) b.put(b.under(b.block(b.t("pp_i_side", { n: "B" }), Math.floor(n / 2), 6, 3, { gap: 30 }), b.low() + 60)); b.doors(); },
  market: (b, n) => { const c = plWhole(Math.ceil(n / 6), 2, 12); b.put(b.wide(b.thing("door", 0, 0, b.t("pp_i_way_in")), 110), b.under(b.block(b.t("pp_i_food"), Math.ceil(n / 2), c, 0, { gap: 14, walks: plWalk(c) }), 40)); if (n > 1) b.put(b.under(b.block(b.t("pp_i_clothes"), Math.floor(n / 2), c, 1, { gap: 14, walks: plWalk(c) }), b.low() + 40)); const y = b.low(); b.put(b.thing("toilet", -90, y + 44), b.thing("exit", 90, y + 44)); },
  parking: (b, n) => { b.put(b.thing("door", -90, 0, b.t("pp_i_way_in")), b.thing("exit", 90, 0, b.t("pp_i_way_out"))); plSplit(n, 20).forEach((k, i) => b.put(b.under(b.block(b.t("pp_i_zone", { n: String.fromCharCode(65 + (i % 26)) + (i > 25 ? String(Math.floor(i / 26)) : "") }), k, 10, i % 6, { gap: 10 }), b.low() + (i ? 26 : 20)))); },
  empty: () => undefined,
};
/** The wheelchair places that were asked for: at both ends of the front rows first, then at tables and in open areas by turns. */
function plWheels(b: PlBuild, n: number): void {
  let left = n; const rows = b.parts.filter((p) => p.kind === "rows"), rest = b.parts.filter((p) => p.kind === "table" || p.kind === "area");
  for (const p of rows) { const k = p.seats[0] ?? 0, order = Array.from({ length: k }, (_, i) => i + 1).sort((x, y) => Math.min(x - 1, k - x) - Math.min(y - 1, k - y) || x - y); for (const s of order) { if (!left) return; if (p.marks[`0-${s}`]) continue; p.marks[`0-${s}`] = "wheelchair"; left--; } }
  for (let turn = 1; left > 0 && turn <= 30 && rest.length; turn++) for (const p of rest) { if (!left) return; if (p.kind === "area" ? p.chairs < p.room : turn <= p.chairs) { if (p.kind === "area") p.chairs++; else p.marks[String(turn)] = "wheelchair" as PpMark; left--; } }
}
export interface PlMade { kind: PpReady; answers: PpAnswers; priv: boolean; parts: PpPart[]; sections: PpSection[] }
/** The whole layout from the answers. A section that costs otherwise keeps its own price only on a sample; in a real one every section starts from the price that was given. */
export function plMake(kind: PpReady, answers: PpAnswers, t: PlWords, sample: { unit: number } | null = null): PlMade {
  const a = plTidy(kind, answers), P = LAYOUTS.sample_prices as Record<string, number>, b = new PlBuild(t, (k) => (P[k] ?? 0) * (sample?.unit ?? 0)), price = plNum(a, "price"), K = plKind(kind); if (kind !== "empty") PL_MAKE[kind](b, plNum(a, "n"), a);
  const own: Record<string, string> = { [t("pp_i_left")]: "side", [t("pp_i_right")]: "side", [t("pp_name_eg")]: "balcony", [t("pp_q_deck")]: "deck", [t("pp_i_workshop")]: "workshop", [t("pp_i_business")]: "business" }; for (const s of b.sections) s.price = s.name === t("pp_i_vip") ? plNum(a, "vprice") : K.priv ? 0 : sample && own[s.name] ? b.money(own[s.name]!) : kind === "flight" ? b.money("flight") : price;
  if (typeof a["wc"] === "number") plWheels(b, a["wc"]); else if (kind === "bus") plWheels(b, 1); return { kind, answers: a, priv: K.priv, parts: b.parts, sections: b.sections };
}
export function plPut(P: PlacePlan, kind: PpReady, answers: PpAnswers, name: string, t: PlWords, sample: { unit: number } | null = null, guests?: PpGuest[]): PpDone { return P.build({ ...plMake(kind, answers, t, sample), name, ...(guests ? { guests } : {}) }); }
