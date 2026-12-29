/** Tables at the till (LynkPOS in a restaurant, a bar or a canteen; rules in catalog/till.v1.json table): guests at a table, dishes by seat
 *  and course, sending to each kitchen station once, an allergy that travels with the dish, joining and moving tables, splitting the bill
 *  four ways to the last coin, a service charge, and tips shared among the team. Tips belong to the team; LynkOmni takes nothing of them. */
import { TILL_RULES } from "./till.generated.js";
import { tpHalf, tpShare, type TpItem } from "./tillprice.js";
import { tlChoices, type TlRes } from "./tilllive.js";

export interface TbDish { id: string; sku: string; name: string; seat: number; qty: number; price: number; course: number; station: string; note: string; state: "waiting" | "sent" | "ready" | "served" | "off"; sent_at?: number; ready_at?: number; warn: string[]; extra?: number; choices?: Record<string, readonly string[]>; /** Who took this dish's order: tips stay with who served. */ by?: string; /** On the house: why, and who said yes. */ free?: { by: string; yes: string; why: string }; /** Paid before the table was opened again. */ paid?: boolean; /** Only these guests share it. */ share?: number[]; /** This dish goes home while the table eats here. */ away?: boolean }
/** What guests sent from their table's own code: nothing goes to the kitchen before a person takes it. */
export interface TbAsk { id: string; table: string; at: number; dishes: readonly { sku: string; qty: number; seat: number; note?: string }[] }
/** An amount the guest's bank keeps for the bill, asked for and answered at the licensed partner. LynkOmni holds nothing. */
export interface TbHold { amount: number; state: "sent" | "held" | "failed" | "free" }
export interface TbTable { id: string; names: string[]; guests: number; by: string; opened: number; allergies: Record<number, string[]>; dishes: TbDish[]; bills: TbBill[]; closed?: number; /** What the shop's offers took off this table's dishes. */ off?: number; handed?: { from: string; to: string; at: number }[]; again?: { by: string; yes: string; why: string; at: number }[]; past?: TbBill[]; hold?: TbHold; /** A bill under a name, at the bar. */ bar?: boolean; /** The service charge this bill has, when it is not the house's own. */ service_bp?: number; /** A discount on the whole bill: why, and who said yes. */ cut?: { bp: number; by: string; why: string; yes?: string }; code?: string; tips?: Record<string, number> }
export interface TbBill { id: string; how: string; amount: number; service: number; tip: number; paid: boolean }
const TB_OK: TlRes = { ok: true }, tbNo = (why: string): TlRes => ({ ok: false, why });
const tbWhole = (n: unknown, least = 1): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= least;

/** What a dish adds to the bill now. */
const tbWorth = (d: TbDish): number => (d.free || d.paid ? 0 : d.qty * d.price);

export class LiveTables {
  tables: TbTable[] = []; out: Record<string, boolean> = {}; private n = 0;
  constructor(readonly menu: readonly TpItem[], private readonly priceOf: (sku: string) => number | null, private readonly now: () => number, readonly service: { bp: number; from_guests: number } = { bp: 0, from_guests: 1 }) {}
  private id(p: string): string { return `${p}${++this.n}`; }
  open(name: string, guests: number, by: string): TlRes { if (!tbWhole(guests)) return tbNo("tl_why_amount"); if (this.tables.some((t) => !t.closed && t.names.includes(name))) return tbNo("tl_why_table"); const t: TbTable = { id: this.id("t"), names: [name], guests, by, opened: this.now(), allergies: {}, dishes: [], bills: [] }; this.tables.push(t); return { ok: true, id: t.id }; }
  /** A bill under a guest's own name, without a table. */
  bar(name: string, by: string): TlRes { const n = name.replace(/\s+/g, " ").trim().slice(0, 40); if (!n) return tbNo("tl_why_name"); const r = this.open(n, 1, by); if (r.ok) this.get(r.id!)!.bar = true; return r; }
  /** More guests, or fewer: nobody who already has a dish or an allergy is taken away. */
  seats(id: string, guests: number): TlRes { const t = this.get(id); if (!t || t.bills.length) return tbNo("tl_why_state"); if (!tbWhole(guests) || guests > 99) return tbNo("tl_why_amount"); const most = Math.max(0, ...t.dishes.filter((d) => d.state !== "off").flatMap((d) => [d.seat, ...(d.share ?? [])]), ...Object.entries(t.allergies).filter(([, l]) => l.length).map(([k]) => Number(k))); if (guests < most) return tbNo("tl_why_guests"); t.guests = guests; t.off = 0; return TB_OK; }
  /** A dish some of the guests share; fewer than two makes it one guest's, or the whole table's. */
  shared(id: string, dish: string, seats: readonly number[]): TlRes { const t = this.get(id), d = t?.dishes.find((x) => x.id === dish), s = [...new Set(seats)].filter((n) => tbWhole(n) && t && n <= t.guests).sort((a, b) => a - b); if (!t || !d || d.state === "off" || d.paid || t.bills.length) return tbNo("tl_why_state"); if (s.length > 1 && s.length < t.guests) { d.share = s; d.seat = 0; } else { delete d.share; d.seat = s.length === 1 ? s[0]! : 0; } d.warn = d.share ? [...new Set(d.share.flatMap((n) => this.warn(t, d.sku, n)))] : this.warn(t, d.sku, d.seat); return TB_OK; }
  away(id: string, dish: string, on: boolean): TlRes { const t = this.get(id), d = t?.dishes.find((x) => x.id === dish); if (!t || !d || d.state === "off" || d.paid || t.bills.length) return tbNo("tl_why_state"); if (on) d.away = true; else delete d.away; return TB_OK; }
  /** This bill's own service charge, or the house's again (null). */
  serviceIs(id: string, bp: number | null): TlRes { const t = this.get(id); if (!t || t.bills.some((b) => b.paid)) return tbNo("tl_why_state"); if (bp === null) delete t.service_bp; else if (!tbWhole(bp, 0) || bp > 3000) return tbNo("tl_why_amount"); else t.service_bp = bp; return TB_OK; }
  serviceBp(t: TbTable): number { return t.service_bp ?? (!t.bar && t.guests >= this.service.from_guests ? this.service.bp : 0); }
  asks: TbAsk[] = [];
  /** Guests ordered from the table's own code; the same order never joins twice. */
  asked(a: TbAsk): boolean { if (this.asks.some((x) => x.id === a.id) || !a.dishes.length) return false; this.asks.push(a); return true; }
  /** A person takes it: the dishes join the open table, or open it. */
  take(ask: string, by: string): TlRes & { opened?: boolean } {
    const a = this.asks.find((x) => x.id === ask); if (!a) return tbNo("tl_why_state"); let t = this.tables.find((x) => !x.closed && x.names.includes(a.table)), opened = false; if (t?.bills.length) return tbNo("tl_why_paying"); const seats = Math.max(1, ...a.dishes.map((d) => d.seat));
    if (!t) { const r = this.open(a.table, seats, by); if (!r.ok) return r; t = this.get(r.id!)!; opened = true; } else if (t.guests < seats) t.guests = seats; this.asks = this.asks.filter((x) => x !== a); let bad = "";
    for (const d of a.dishes) { const r = this.order(t.id, d.sku, d.seat, { qty: d.qty, by, ...(d.note ? { note: d.note.slice(0, 140) } : {}) }); if (!r.ok) bad = r.why!; } return bad ? { ok: true, id: t.id, opened, why: bad } : { ok: true, id: t.id, opened };
  }
  refuse(ask: string): boolean { const n = this.asks.length; this.asks = this.asks.filter((x) => x.id !== ask); return this.asks.length < n; }
  get(id: string): TbTable | null { return this.tables.find((t) => t.id === id && !t.closed) ?? null; }
  /** What a guest must not have. Dishes already ordered are looked at again. */
  allergy(id: string, seat: number, list: readonly string[]): TlRes { const t = this.get(id); if (!t || !tbWhole(seat) || seat > t.guests) return tbNo("tl_why_state"); t.allergies[seat] = [...list]; for (const d of t.dishes) if (d.seat === seat || d.seat === 0) d.warn = this.warn(t, d.sku, d.seat); return TB_OK; }
  private warn(t: TbTable, sku: string, seat: number): string[] { const has = this.menu.find((m) => m.sku === sku)?.allergens, asked = seat ? (t.allergies[seat] ?? []) : [...new Set(Object.values(t.allergies).flat())]; if (!asked.length) return []; return has ? asked.filter((a) => has.includes(a)) : ["ask_kitchen"]; }
  /** seat 0 is for the whole table. A warning never stops the order: the waiter asks the guest and the kitchen. */
  order(id: string, sku: string, seat: number, o: { qty?: number; course?: number; choices?: Record<string, readonly string[]>; note?: string; by?: string } = {}): TlRes & { warn?: string[] } {
    const t = this.get(id), m = this.menu.find((x) => x.sku === sku); if (!t || t.bills.length) return tbNo("tl_why_state"); if (!m) return tbNo("tl_why_item"); if (this.out[sku]) return tbNo("tl_why_out"); if (!tbWhole(seat, 0) || seat > t.guests || !tbWhole(o.qty ?? 1)) return tbNo("tl_why_amount");
    const p = this.priceOf(sku), x = tlChoices(m, o.choices ?? {}); if (p === null) return tbNo("tl_why_price"); if (x === null) return tbNo("tl_why_choice"); const d: TbDish = { id: this.id("d"), sku, name: m.name, seat, qty: o.qty ?? 1, price: p + x, course: o.course ?? m.course ?? 1, station: m.station ?? "", note: o.note ?? "", by: o.by ?? t.by, state: "waiting", warn: this.warn(t, sku, seat), ...(o.choices ? { choices: o.choices, extra: x } : {}) }; t.off = 0; t.dishes.push(d); return { ok: true, id: d.id, warn: d.warn };
  }
  /** What the guest asks of the kitchen, until the dish is sent: "no onions". */
  noted(id: string, dish: string, text: string): TlRes { const d = this.get(id)?.dishes.find((x) => x.id === dish); if (!d || d.state !== "waiting") return tbNo("tl_why_state"); d.note = text.replace(/\s+/g, " ").trim().slice(0, 140); return { ok: true }; }
  /** One course goes to its stations, each dish once; the tickets say seat, note and allergy. */
  send(id: string, course: number): Record<string, TbDish[]> { const t = this.get(id), out: Record<string, TbDish[]> = {}; for (const d of t?.dishes ?? []) if (d.state === "waiting" && d.course === course) { d.state = "sent"; d.sent_at = this.now(); (out[d.station] ??= []).push(d); } return out; }
  ready(dish: string): TlRes { const d = this.dish(dish); if (d?.state !== "sent") return tbNo("tl_why_state"); d.state = "ready"; d.ready_at = this.now(); return TB_OK; }
  serve(dish: string): TlRes { const d = this.dish(dish); if (d?.state !== "ready") return tbNo("tl_why_state"); d.state = "served"; return TB_OK; }
  private dish(id: string): TbDish | undefined { return this.tables.flatMap((t) => t.dishes).find((d) => d.id === id); }
  /** What is not sent yet comes off freely; what the kitchen has needs a manager who is not the one who asks. */
  off(id: string, dish: string, by: string, yes: { id: string; manager: boolean } | null = null): TlRes { const t = this.get(id), d = t?.dishes.find((x) => x.id === dish); if (!t || !d || d.state === "off" || t.bills.length) return tbNo("tl_why_state"); if (d.state !== "waiting") { if (!yes?.manager) return tbNo("tl_why_manager"); if (yes.id === by) return tbNo("tl_why_own"); } d.state = "off"; t.off = 0; return TB_OK; }
  /** A dish on the house: it stays on the bill at nothing. A manager or the owner allows it. */
  house(id: string, dish: string, by: string, why: string, yes: { id: string; manager: boolean } | null = null): TlRes { const t = this.get(id), d = t?.dishes.find((x) => x.id === dish); if (!t || !d || d.state === "off" || d.paid || t.bills.length) return tbNo("tl_why_state"); if (!why.trim()) return tbNo("tl_why_reason"); if (!yes?.manager) return tbNo("tl_why_manager"); d.free = { by, yes: yes.id, why }; t.off = 0; return TB_OK; }
  /** The table goes to another waiter; each dish still says who served it. */
  handTo(id: string, to: string): TlRes { const t = this.get(id); if (!t || !to || t.by === to) return tbNo("tl_why_state"); (t.handed ??= []).push({ from: t.by, to, at: this.now() }); t.by = to; return TB_OK; }
  /** A paid table is opened again for more: what was paid stays paid and is never charged twice; new dishes make a new bill. */
  again(id: string, by: string, why: string, yes: { id: string; manager: boolean } | null = null): TlRes {
    const t = this.tables.find((x) => x.id === id); if (!t?.closed || !t.bills.length || !t.bills.every((b) => b.paid)) return tbNo("tl_why_state"); if (!why.trim()) return tbNo("tl_why_reason"); if (this.tables.some((x) => !x.closed && x.names.some((n) => t.names.includes(n)))) return tbNo("tl_why_table"); if (!yes?.manager) return tbNo("tl_why_manager");
    (t.again ??= []).push({ by, yes: yes.id, why, at: this.now() }); (t.past ??= []).push(...t.bills); t.bills = []; for (const d of t.dishes) if (d.state !== "off") d.paid = true; t.off = 0; delete t.closed; delete t.hold; return TB_OK;
  }
  /** Tables whose bills are all paid, the newest first. */
  done(): TbTable[] { return this.tables.filter((t) => t.closed && t.bills.length).sort((a, b) => b.closed! - a.closed!); }
  /** Only the partner's answer makes it held; it ends when the bill is paid, or when nobody needs it. */
  hold(id: string, amount: number): TlRes { const t = this.get(id); if (!t || t.hold?.state === "sent" || t.hold?.state === "held") return tbNo("tl_why_state"); if (!tbWhole(amount)) return tbNo("tl_why_amount"); t.hold = { amount, state: "sent" }; return TB_OK; }
  heldSay(id: string, ok: boolean): TlRes { const t = this.tables.find((x) => x.id === id); if (t?.hold?.state !== "sent") return tbNo("tl_why_state"); t.hold.state = !ok ? "failed" : t.closed ? "free" : "held"; return TB_OK; }
  unhold(id: string): TlRes { const t = this.tables.find((x) => x.id === id); if (t?.hold?.state !== "held") return tbNo("tl_why_state"); t.hold.state = "free"; return TB_OK; }
  /** A tip on this table, shared among those who took its orders, by what each of them served. */
  tipFor(id: string, amount: number): TlRes { const t = this.tables.find((x) => x.id === id); if (!t || !tbWhole(amount)) return tbNo("tl_why_amount"); const w: Record<string, number> = {}; for (const d of t.dishes) if (d.state !== "off") w[d.by ?? t.by] = (w[d.by ?? t.by] ?? 0) + d.qty * d.price; const k = Object.keys(w), s = tpShare(amount, k.map((x) => w[x]!)); t.tips ??= {}; k.forEach((x, i) => { t.tips![x] = (t.tips![x] ?? 0) + s[i]!; }); return TB_OK; }
  /** The next course may go once everything sent of this one is on the table. */
  next(id: string): number | null { const t = this.get(id); if (!t || t.dishes.some((d) => d.state === "sent" || d.state === "ready")) return null; const w = t.dishes.filter((d) => d.state === "waiting").map((d) => d.course); return w.length ? Math.min(...w) : null; }
  /** A station's list, oldest first, with the minutes it waits. */
  station(name: string): { table: string; dish: TbDish; minutes: number }[] { return this.tables.filter((t) => !t.closed).flatMap((t) => t.dishes.filter((d) => d.station === name && d.state === "sent").map((d) => ({ table: t.names.join("+"), dish: d, minutes: Math.floor((this.now() - d.sent_at!) / 60) }))).sort((a, b) => a.dish.sent_at! - b.dish.sent_at! || (a.dish.id < b.dish.id ? -1 : 1)); }
  move(id: string, to: string): TlRes { const t = this.get(id); if (!t) return tbNo("tl_why_state"); if (this.tables.some((x) => x !== t && !x.closed && x.names.includes(to))) return tbNo("tl_why_table"); t.names = [to]; return TB_OK; }
  /** Two parties become one: seats of the second follow after those of the first, with their allergies. */
  join(id: string, other: string): TlRes { const a = this.get(id), b = this.get(other); if (!a || !b || a === b || a.bills.length || b.bills.length) return tbNo("tl_why_state"); for (const d of b.dishes) a.dishes.push({ ...d, seat: d.seat ? d.seat + a.guests : 0, ...(d.share ? { share: d.share.map((n) => n + a.guests) } : {}) }); for (const [s, l] of Object.entries(b.allergies)) a.allergies[Number(s) + a.guests] = l; a.guests += b.guests; a.off = 0; a.names.push(...b.names); b.dishes = []; b.closed = this.now(); return TB_OK; }

  /** Guests who leave without ordering: the table is free again. */
  close(id: string): TlRes { const t = this.get(id); if (!t || t.dishes.some((d) => d.state !== "off" && !d.free && !d.paid)) return tbNo("tl_why_state"); t.closed = this.now(); if (t.past && !t.bills.length) { t.bills = t.past; delete t.past; } return TB_OK; }
  /** The till worked out the shop's offers for these dishes: they come off the bill, shared by what each part costs. */
  offers(id: string, off: number): TlRes { const t = this.get(id); if (!t || t.bills.length) return tbNo("tl_why_state"); const full = this.sum(t); if (!tbWhole(off, 0) || off > full) return tbNo("tl_why_amount"); t.off = off; return TB_OK; }
  private sum(t: TbTable): number { return t.dishes.filter((d) => d.state !== "off").reduce((a, d) => a + tbWorth(d), 0); }
  owed(id: string): { goods: number; service: number; total: number } { const t = this.tables.find((x) => x.id === id)!, goods = this.sum(t) - (t.off ?? 0), service = tpHalf(goods, this.serviceBp(t), 10_000); return { goods, service, total: goods + service }; }
  /** even: n parts. seats: each pays their own, dishes for the table shared by all. lines: chosen dishes, every dish in exactly one bill. amounts: as told, adding up. */
  split(id: string, how: (typeof TILL_RULES.table.split)[number], o: { parts?: number; lines?: readonly (readonly string[])[]; amounts?: readonly number[] } = {}): TlRes & { bills?: TbBill[] } {
    const t = this.get(id); if (!t || t.bills.some((b) => b.paid)) return tbNo("tl_why_state"); if (t.dishes.some((d) => d.state === "waiting")) return tbNo("tl_why_waiting"); const w = this.owed(id); if (!w.total) return tbNo("tl_why_state"); const live = t.dishes.filter((d) => d.state !== "off" && !d.paid); let goods: number[];
    if (how === "even") { if (!tbWhole(o.parts) || o.parts > 99) return tbNo("tl_why_amount"); goods = tpShare(w.goods, Array(o.parts).fill(1) as number[]); }
    else if (how === "seats") { goods = Array(t.guests).fill(0) as number[]; for (const d of live) if (d.seat) goods[d.seat - 1]! += tbWorth(d); else if (d.share) tpShare(tbWorth(d), d.share.map(() => 1)).forEach((x, i) => { goods[d.share![i]! - 1]! += x; }); tpShare(live.filter((d) => !d.seat && !d.share).reduce((a, d) => a + tbWorth(d), 0), goods.map(() => 1)).forEach((x, i) => { goods[i]! += x; }); }
    else if (how === "lines") { const all = (o.lines ?? []).flat(); if (all.length !== live.length || new Set(all).size !== all.length || !live.every((d) => all.includes(d.id))) return tbNo("tl_why_split"); goods = o.lines!.map((g) => g.reduce((a, x) => { const d = live.find((y) => y.id === x)!; return a + tbWorth(d); }, 0)); }
    else { const A = o.amounts ?? []; if (!A.length || !A.every((x) => tbWhole(x)) || A.reduce((a, b) => a + b, 0) !== w.total) return tbNo("tl_why_split"); t.bills = A.map((amount) => ({ id: this.id("b"), how, amount, service: 0, tip: 0, paid: false })); tpShare(w.service, A).forEach((x, i) => { t.bills[i]!.service = x; }); return { ok: true, bills: t.bills }; }
    if (t.off) goods = tpShare(w.goods, goods); const sv = tpShare(w.service, goods); t.bills = goods.map((g, i) => ({ id: this.id("b"), how, amount: g + sv[i]!, service: sv[i]!, tip: 0, paid: false })).filter((b) => b.amount > 0); return { ok: true, bills: t.bills };
  }
  unsplit(id: string): TlRes { const t = this.get(id); if (!t || t.bills.some((b) => b.paid)) return tbNo("tl_why_state"); t.bills = []; return TB_OK; }
  /** Paid means the till says so: cash taken, or the provider confirmed. The table closes with its last bill. */
  paid(id: string, bill: string, tip = 0): TlRes { const t = this.get(id), b = t?.bills.find((x) => x.id === bill); if (!t || !b || b.paid) return tbNo("tl_why_state"); if (!tbWhole(tip, 0)) return tbNo("tl_why_amount"); b.paid = true; b.tip = tip; if (t.bills.every((x) => x.paid)) { t.closed = this.now(); if (t.past) { t.bills = [...t.past, ...t.bills]; delete t.past; } if (t.hold?.state === "held") t.hold.state = "free"; } return TB_OK; }
  tips(from: number, to: number): number { return this.tables.filter((t) => t.closed && t.closed >= from && t.closed < to).flatMap((t) => t.bills).reduce((a, b) => a + b.tip, 0); }
  /** Best times to sit: minutes from opening to closing, the middle one. */
  turn(): number | null { const m = this.tables.filter((t) => t.closed && t.bills.length).map((t) => Math.floor((t.closed! - t.opened) / 60)).sort((a, b) => a - b); return m.length ? m[Math.floor((m.length - 1) / 2)]! : null; }
}
/** Tips among the team, to the last coin: the same for each, or by minutes worked and the weight of the job. The house takes no part. */
export function tbTips(amount: number, team: readonly { person: string; minutes: number; weight?: number }[], how: (typeof TILL_RULES.table.tips)[number]): Record<string, number> | null {
  const in_ = team.filter((p) => p.minutes > 0); if (!tbWhole(amount, 0) || !in_.length || new Set(in_.map((p) => p.person)).size !== in_.length) return null; const s = tpShare(amount, in_.map((p) => (how === "even" ? 1 : p.minutes * (p.weight ?? 1)))); return Object.fromEntries(in_.map((p, i) => [p.person, s[i]!]));
}
