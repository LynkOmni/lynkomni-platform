/** LynkStock's receiving station (rules in catalog/stock.v1.json goods_in): a delivery is opened, every box is scanned, weighed or typed, what
 *  is not right is set aside with its reason, and the rest is received once. It works on its own list of expected deliveries, or on the orders
 *  of the buying service through a door handed in. Quantities are whole thousandths; weights whole grams. Nothing here posts money. */
import { STOCK } from "./stock.generated.js";

const GOODS_IN = STOCK.goods_in;
export type GdAside = (typeof GOODS_IN.aside)[number];
export interface GdLine { sku: string; name: string; code: string; left: number; unit: string; /** What one piece weighs; 0 when nobody knows. */ piece_g: number; tracking: "none" | "lot" | "serial"; expiry: boolean; bin: string; /** Kept cold: the warmest it may arrive, in tenths of a degree. */ warmest?: number }
export interface GdOrder { no: string; supplier: string; due: string; lines: GdLine[] }
export interface GdBox { id: string; sku: string; qty: number; lot: string; expiry: string; serial: string; aside: GdAside | ""; yes: string; by: string; at: number }
export interface GdVisit { id: string; order: string; by: string; station: string; blind: boolean; boxes: GdBox[]; warm: Record<string, number>; warm_yes: string; state: "open" | "done"; receipt: string; /** What it came to, kept when it was finished. */ came?: GdSum[] }
export interface GdSum { line: GdLine; got: number; missing: number; aside: Partial<Record<GdAside, number>> }
export interface GdRes { ok: boolean; why?: string; id?: string }
export interface GdRead { sku: string; code: string; qty?: number; grams?: number; lot?: string; expiry?: string; serial?: string }
export interface GdDoor { orders: () => GdOrder[]; take: (order: string, visit: string, lines: { sku: string; qty: number; lot?: string; expiry?: string; serials?: string[]; bin?: string }[], by: string) => GdRes }
const gdNo = (why: string): GdRes => ({ ok: false, why }), gdDay = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d), gdDays = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** A trade label (the open GS1 standard): goods 01, lot 10, best before 15, expiry 17, serial 21, count 30 or 37, net weight 310n. Brackets or the
 *  separator between parts; null when a part is not known or cut off, so nothing is half read. */
export function gdLabel(text: string): { item: string; qty?: number; grams?: number; lot?: string; expiry?: string; serial?: string } | null {
  let s = text.trim().replace(/^\](C1|d2|Q3|e0)/, ""); const out: { item: string; qty?: number; grams?: number; lot?: string; expiry?: string; serial?: string } = { item: "" }, parts: [string, string][] = [];
  if (s.startsWith("(")) { if (!/^(\(\d{2,4}\)[^()]+)+$/.test(s)) return null; for (const m of s.matchAll(/\((\d{2,4})\)([^()]+)/g)) parts.push([m[1]!, m[2]!]); }
  else { if (!s.startsWith("01")) return null; while (s) { if (s[0] === "\x1d") { s = s.slice(1); continue; } const ai = /^310\d/.test(s) ? s.slice(0, 4) : s.slice(0, 2), fixed: Record<string, number> = { "01": 14, "02": 14, 11: 6, 13: 6, 15: 6, 17: 6 }, len = ai.length === 4 ? 6 : fixed[ai]; s = s.slice(ai.length); if (len) { if (s.length < len) return null; parts.push([ai, s.slice(0, len)]); s = s.slice(len); } else if (["10", "21", "30", "37"].includes(ai)) { const end = s.indexOf("\x1d"), v = end < 0 ? s : s.slice(0, end); parts.push([ai, v]); s = end < 0 ? "" : s.slice(end + 1); } else return null; } }
  for (const [ai, v] of parts) {
    if (ai === "01" || ai === "02") { if (!/^\d{14}$/.test(v)) return null; const d = [...v].map(Number), last = d.pop()!; if ((10 - (d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0) % 10)) % 10 !== last) return null; out.item = v.replace(/^0+/, ""); }
    else if (ai === "10") out.lot = v; else if (ai === "21") out.serial = v; else if (ai === "30" || ai === "37") { if (!/^\d{1,8}$/.test(v)) return null; out.qty = Number(v); }
    else if (ai === "15" || ai === "17") { if (!/^\d{6}$/.test(v)) return null; const y = 2000 + Number(v.slice(0, 2)), m = v.slice(2, 4), d = v.slice(4) === "00" ? String(new Date(Date.UTC(y, Number(m), 0)).getUTCDate()) : v.slice(4), day = `${y}-${m}-${d}`; if (!gdDay(day)) return null; if (ai === "17" || !out.expiry) out.expiry = day; }
    else if (/^310\d$/.test(ai)) { const n = Number(ai[3]); if (!/^\d{6}$/.test(v) || n > 6) return null; const g = (Number(v) * 1000) / 10 ** n; if (!Number.isInteger(g)) return null; out.grams = g; }
    else if (ai !== "11" && ai !== "13") return null;
  }
  return out.item ? out : null;
}

export class LiveGoodsIn {
  visits: GdVisit[] = []; private n = 0;
  constructor(readonly door: GdDoor, public people: readonly { id: string; role: string }[], private readonly today: () => string, private readonly now: () => number, readonly station = "R1") {}
  private boss(by: string): boolean { return ["owner", "manager"].includes(this.people.find((p) => p.id === by)?.role ?? ""); }
  visit(id: string): GdVisit | null { return this.visits.find((v) => v.id === id) ?? null; }
  private at(id: string): GdVisit | null { const v = this.visit(id); return v?.state === "open" ? v : null; }
  order(no: string): GdOrder | null { return this.door.orders().find((o) => o.no === no) ?? null; }
  /** What is expected, the late ones first. A delivery somebody works on says where. */
  expected(): { order: GdOrder; late: number; open: GdVisit | null }[] { const d = this.today(); return this.door.orders().filter((o) => o.lines.some((l) => l.left > 0)).map((order) => ({ order, late: Math.max(0, gdDays(order.due, d)), open: this.visits.find((v) => v.order === order.no && v.state === "open") ?? null })).sort((a, b) => (a.order.due < b.order.due ? -1 : a.order.due > b.order.due ? 1 : a.order.no < b.order.no ? -1 : 1)); }
  /** Opened once; the same station goes on with it, another one is told. A blind delivery hides what was ordered until it is counted. */
  open(no: string, by: string, blind = false): GdRes {
    const o = this.order(no); if (!this.people.some((p) => p.id === by)) return gdNo("gd_why_person"); if (!o || !o.lines.some((l) => l.left > 0)) return gdNo("gd_why_state"); const was = this.visits.find((v) => v.order === no && v.state === "open"); if (was) return was.station === this.station ? { ok: true, id: was.id } : gdNo("gd_why_open");
    const v: GdVisit = { id: `${this.station}-${++this.n}`, order: no, by, station: this.station, blind, boxes: [], warm: {}, warm_yes: "", state: "open", receipt: "" }; this.visits.push(v); return { ok: true, id: v.id };
  }
  /** What a scanned code means on this delivery. null: these goods were not ordered here. */
  read(id: string, text: string): GdRead | null {
    const v = this.visit(id), o = v && this.order(v.order), g = gdLabel(text), c = g ? g.item : text.replace(/[\s-]/g, ""), l = o?.lines.find((x) => x.code.replace(/^0+/, "") === c.replace(/^0+/, "") || x.sku === text.trim()); if (!l) return null;
    return { sku: l.sku, code: c, ...(g?.qty ? { qty: g.qty * 1000 } : {}), ...(g?.grams !== undefined ? { grams: g.grams } : {}), ...(g?.lot ? { lot: g.lot } : {}), ...(g?.expiry ? { expiry: g.expiry } : {}), ...(g?.serial ? { serial: g.serial } : {}) };
  }
  /** Grams on the scale, less the empty box, as a quantity: goods by weight as they are, pieces only when it is close to whole ones. */
  weigh(id: string, sku: string, grams: number, box_g = 0): GdRes & { qty?: number } {
    const v = this.at(id), l = v && this.order(v.order)?.lines.find((x) => x.sku === sku), net = grams - box_g; if (!l) return gdNo("gd_why_state"); if (![grams, box_g].every((x) => Number.isInteger(x) && x >= 0) || net <= 0) return gdNo("gd_why_weight");
    if (l.unit === "kg") return { ok: true, qty: net }; if (l.unit === "g") return { ok: true, qty: net * 1000 }; if (!l.piece_g) return gdNo("gd_why_no_weight");
    const n = Math.round(net / l.piece_g); return n > 0 && Math.abs(net - n * l.piece_g) * 10_000 <= l.piece_g * GOODS_IN.count_tolerance_bp ? { ok: true, qty: n * 1000 } : gdNo("gd_why_weight");
  }
  counted(id: string, sku: string): number { return (this.visit(id)?.boxes ?? []).filter((b) => b.sku === sku && !b.aside).reduce((a, b) => a + b.qty, 0); }
  /** One box (or one piece) counted. What is right counts at once; what is not is set aside and says why. `needs`: a manager's yes. */
  add(id: string, x: { sku: string; qty: number; lot?: string; expiry?: string; serial?: string; damaged?: boolean }, by: string, yes = ""): GdRes & { aside?: GdAside; needs?: "short_life" } {
    const v = this.at(id), l = v && this.order(v.order)?.lines.find((y) => y.sku === x.sku), d = this.today(); if (!v) return gdNo("gd_why_state"); if (!this.people.some((p) => p.id === by)) return gdNo("gd_why_person"); if (!Number.isInteger(x.qty) || x.qty <= 0 || (l && !["kg", "g", "l", "ml", "m"].includes(l.unit) && x.qty % 1000)) return gdNo("gd_why_amount");
    const box = (aside: GdAside | "", qty = x.qty): GdBox => { const b: GdBox = { id: `${v.id}/${v.boxes.length + 1}`, sku: x.sku, qty, lot: (x.lot ?? "").trim(), expiry: x.expiry ?? "", serial: (x.serial ?? "").trim(), aside, yes, by, at: this.now() }; v.boxes.push(b); return b; };
    if (!l) { const b = box("wrong_item"); return { ok: true, id: b.id, aside: "wrong_item" }; } if (x.damaged) { const b = box("damaged"); return { ok: true, id: b.id, aside: "damaged" }; }
    if (l.tracking === "lot" && !(x.lot ?? "").trim()) return gdNo("gd_why_lot"); if (l.tracking === "serial") { const s = (x.serial ?? "").trim(); if (!s || x.qty !== 1000) return gdNo("gd_why_serial"); if (v.boxes.some((b) => b.sku === x.sku && b.serial === s)) return gdNo("gd_why_twice"); }
    if (l.expiry) { if (!gdDay(x.expiry ?? "")) return gdNo("gd_why_expiry"); const left = gdDays(d, x.expiry!); if (left < 0) { const b = box("expired"); return { ok: true, id: b.id, aside: "expired" }; } if (left < GOODS_IN.short_life_days && !this.boss(yes)) return { ok: false, why: "gd_why_short_life", needs: "short_life" }; }
    const room = l.left - this.counted(id, l.sku); if (x.qty > room) { if (room > 0) box("", room); const b = box("too_many", x.qty - Math.max(0, room)); return { ok: true, id: b.id, aside: "too_many" }; } return { ok: true, id: box("").id };
  }
  /** The last box again: taken off while the delivery is open. */
  undo(id: string): GdRes { const v = this.at(id); if (!v?.boxes.length) return gdNo("gd_why_state"); v.boxes.pop(); return { ok: true }; }
  /** How warm the cold goods arrived, in tenths of a degree. True when it is right. */
  warm(id: string, sku: string, t: number): GdRes & { right?: boolean } { const v = this.at(id), l = v && this.order(v.order)?.lines.find((x) => x.sku === sku); if (!v || l?.warmest === undefined) return gdNo("gd_why_state"); if (!Number.isInteger(t) || t < -900 || t > 900) return gdNo("gd_why_amount"); v.warm[sku] = t; v.warm_yes = ""; return { ok: true, right: t <= l.warmest }; }
  /** What still stops the end: cold goods nobody measured, or that came too warm and nobody with the right said yes to. */
  stops(id: string): { why: "measure" | "too_warm"; sku: string }[] { const v = this.visit(id), o = v && this.order(v.order); return (o?.lines ?? []).filter((l) => l.warmest !== undefined && this.counted(id, l.sku) > 0).flatMap((l): { why: "measure" | "too_warm"; sku: string }[] => (v!.warm[l.sku] === undefined ? [{ why: "measure", sku: l.sku }] : v!.warm[l.sku]! > l.warmest! && !v!.warm_yes ? [{ why: "too_warm", sku: l.sku }] : [])); }
  agree(id: string, by: string): GdRes { const v = this.at(id); if (!v) return gdNo("gd_why_state"); if (!this.boss(by)) return gdNo("gd_why_manager"); v.warm_yes = by; return { ok: true }; }
  /** Line by line: ordered, right, missing, and what was set aside with why. */
  result(id: string): GdSum[] { const v = this.visit(id); if (v?.came) return v.came; const o = v && this.order(v.order); return (o?.lines ?? []).filter((l) => l.left > 0).map((line) => { const got = this.counted(id, line.sku), aside: Partial<Record<GdAside, number>> = {}; for (const b of v!.boxes) if (b.sku === line.sku && b.aside) aside[b.aside] = (aside[b.aside] ?? 0) + b.qty; return { line: { ...line }, got, missing: Math.max(0, line.left - got), aside }; }); }
  /** Received once: equal lots become one line, serial numbers stay each their own. */
  finish(id: string, by: string): GdRes {
    const v = this.visit(id); if (!v) return gdNo("gd_why_state"); if (v.state === "done") return { ok: true, id: v.receipt }; const right = v.boxes.filter((b) => !b.aside); if (!v.boxes.length) return gdNo("gd_why_nothing"); const stop = this.stops(id)[0]; if (stop) return gdNo(stop.why === "measure" ? "gd_why_measure" : "gd_why_warm"); const came = this.result(id);
    if (right.length) { const o = this.order(v.order)!, M = new Map<string, { sku: string; qty: number; lot?: string; expiry?: string; serials?: string[]; bin?: string }>(); for (const b of right) { const k = `${b.sku}|${b.lot}|${b.expiry}`, m = M.get(k), bin = o.lines.find((l) => l.sku === b.sku)!.bin; if (m) { m.qty += b.qty; if (b.serial) m.serials!.push(b.serial); } else M.set(k, { sku: b.sku, qty: b.qty, ...(b.lot ? { lot: b.lot } : {}), ...(b.expiry ? { expiry: b.expiry } : {}), ...(b.serial ? { serials: [b.serial] } : {}), ...(bin ? { bin } : {}) }); } const r = this.door.take(v.order, v.id, [...M.values()], by); if (!r.ok) return r; v.receipt = r.id ?? v.id; } else v.receipt = v.id; v.state = "done"; v.came = came; return { ok: true, id: v.receipt };
  }
  /** What is printed for a box: the goods, the lot, the date, how many, the bin, and the same facts as a trade label. */
  labelOf(id: string, box: string): { name: string; qty: number; unit: string; lot: string; expiry: string; serial: string; bin: string; code: string } | null {
    const v = this.visit(id), b = v?.boxes.find((x) => x.id === box), l = v && this.order(v.order)?.lines.find((x) => x.sku === b?.sku); if (!b || !l || b.aside) return null; const digits = l.code.padStart(14, "0"), ok = /^\d{14}$/.test(digits);
    return { name: l.name, qty: b.qty, unit: l.unit, lot: b.lot, expiry: b.expiry, serial: b.serial, bin: l.bin, code: ok ? `(01)${digits}${b.expiry ? `(17)${b.expiry.slice(2).replace(/-/g, "")}` : ""}${b.lot ? `(10)${b.lot}` : ""}${b.serial ? `(21)${b.serial}` : ""}` : l.code };
  }
}
/** The station on the orders of the buying service (LynkStock's buying, ts/src/p2plive.ts): the receipt is that service's own, with its rules,
 *  and one item on two order lines fills the first one first. `more` tells what buying does not know: the code on the box, a piece's weight, cold. */
export function gdBuying(P: { orders: readonly { no: string; supplier: string; state: string; lines: readonly { kind: string; sku: string; text: string; qty: number; received: number; returned: number }[] }[]; receive: (po: string, lines: { line: number; qty: number; lot?: string; expiry?: string; serials?: string[]; bin?: string }[], by: string) => { ok: boolean; why?: string; id?: string } }, item: (sku: string) => { tracking: GdLine["tracking"]; expiry: boolean; name: string; unit: string } | null, more: (sku: string, order: string) => { code?: string; piece_g?: number; bin?: string; warmest?: number; due?: string }): GdDoor {
  const done: Record<string, string> = {}, live = (o: { state: string }): boolean => ["sent", "confirmed", "part_received", "received"].includes(o.state);
  return {
    orders: () => P.orders.filter(live).map((o) => { const L = new Map<string, GdLine>(); for (const l of o.lines) if (l.kind === "goods") { const left = l.qty - (l.received - l.returned), was = L.get(l.sku), m = more(l.sku, o.no), i = item(l.sku); if (was) was.left += left; else L.set(l.sku, { sku: l.sku, name: i?.name ?? l.text, code: m.code ?? l.sku, left, unit: i?.unit ?? "each", piece_g: m.piece_g ?? 0, tracking: i?.tracking ?? "none", expiry: i?.expiry ?? false, bin: m.bin ?? "", ...(m.warmest === undefined ? {} : { warmest: m.warmest }) }); } return { no: o.no, supplier: o.supplier, due: o.lines.map((l) => more(l.sku, o.no).due ?? "").find(Boolean) ?? "9999-12-31", lines: [...L.values()] }; }),
    take: (order, visit, lines, by) => {
      if (done[visit]) return { ok: true, id: done[visit]! }; const o = P.orders.find((x) => x.no === order); if (!o) return gdNo("gd_why_state"); const room = o.lines.map((l) => l.qty - (l.received - l.returned)), out: { line: number; qty: number; lot?: string; expiry?: string; serials?: string[]; bin?: string }[] = [];
      for (const x of lines) { let want = x.qty; const S = [...(x.serials ?? [])]; for (const [i, l] of o.lines.entries()) { const n = l.kind === "goods" && l.sku === x.sku ? Math.min(want, room[i]!) : 0; if (n <= 0) continue; room[i]! -= n; want -= n; out.push({ line: i, qty: n, ...(x.lot ? { lot: x.lot } : {}), ...(x.expiry ? { expiry: x.expiry } : {}), ...(S.length ? { serials: S.splice(0, n / 1000) } : {}), ...(x.bin ? { bin: x.bin } : {}) }); } if (want > 0) return gdNo("gd_why_more"); }
      const r = P.receive(order, out, by); if (r.ok) done[visit] = r.id ?? visit; return r;
    } };
}
/** The station on its own list, without any other service: what is expected is typed or sent in, and what came is kept here. */
export function gdOwnList(orders: GdOrder[]): GdDoor & { got: { id: string; order: string; visit: string; lines: { sku: string; qty: number; lot?: string }[] }[] } {
  const got: { id: string; order: string; visit: string; lines: { sku: string; qty: number; lot?: string }[] }[] = [];
  return { got, orders: () => orders, take: (order, visit, lines) => { const was = got.find((g) => g.visit === visit); if (was) return { ok: true, id: was.id }; const o = orders.find((x) => x.no === order); if (!o) return gdNo("gd_why_state"); for (const l of lines) { const x = o.lines.find((y) => y.sku === l.sku); if (!x || l.qty > x.left) return gdNo("gd_why_more"); } const id = `IN-${String(got.length + 1).padStart(5, "0")}`; for (const l of lines) o.lines.find((y) => y.sku === l.sku)!.left -= l.qty; got.push({ id, order, visit, lines }); return { ok: true, id }; } };
}
