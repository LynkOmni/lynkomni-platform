/** A hotel, guest house or hostel on LynkBooking's one engine (section 8; blueprint 64.12.9; catalog/hotel.v1.json): taxes in the first price,
 *  the guest's bill, leaving early, a guest with no room, groups, agents' rooms, weekly payments, cleaning, closed rooms, the night closing,
 *  price suggestions, moving in from another system, two houses made one, damage and a guest's own data. It brings in no other service. */
import { bkAt, bkDate, bkDay, bkShare } from "./booklive.js";
import type { Bk, BkAsk, BkQuote, BkRes, BkSource, LiveBooking } from "./booklive.js";
import { HOTEL } from "./hotel.generated.js";

export type HtHow = (typeof HOTEL.taxes.how)[number];
export type HtKind = (typeof HOTEL.bill.kinds)[number];
export type HtWay = (typeof HOTEL.bill.ways)[number];
/** One tax or set fee for the nights from `from` to `to`. share: basis points of the night's price; the others: an amount. */
export interface HtTax { id: string; name: string; how: HtHow; amount: number; from: string; to: string | null; /** Guests younger than this pay nothing. */ free_under: number; /** Only the first so many nights of a stay. */ most_nights: number | null; /** Which day decides: each night's own, or the day of arrival. */ counts: "night" | "arrival" }
export interface HtItem { key: string; booking: string; kind: HtKind; name: string; n: number; each: number; amount: number; t: number; by: string; /** Who pays which part: always the whole amount. */ to: { who: string; amount: number }[] }
export interface HtPaid { key: string; booking: string; who: string; way: HtWay; amount: number; t: number; by: string; /** Null until the provider confirmed it. Cash counts at once. */ ref: string | null }
export interface HtBill { items: HtItem[]; paid: HtPaid[]; owes: { who: string; total: number; paid: number; left: number }[]; total: number; left: number; currency: string }
export interface HtGroup { id: string; name: string; company: string; bookings: string[]; names: Map<string, string>; route: Partial<Record<HtKind, "company" | "guest">>; changes: number }
export interface HtHold { id: string; agent: string; service: string; rooms: number; from: string; to: string; release_days: number }
export interface HtPlan { booking: string; parts: { due: number; amount: number; ref: string | null; t: number | null }[]; grace_days: number; late_fee: number; fees: number[] }
export interface HtClaim { id: string; booking: string; amount: number; before: { print: string; t: number }; after: { print: string; t: number }; by: string; t: number; state: "asked" | "accepted" | "disputed" | "taken" | "dropped"; settled: string | null; taken: number }
export interface HtRoom { unit: string; state: (typeof HOTEL.rooms.states)[number]; by: string; t: number }
export interface HtJob { room: string; /** From when it can be cleaned. */ from: number; /** When it is promised. */ by: number; min: number }
export interface HtDone { room: string; who: string; start: number; end: number; late_min: number }

const htNo = (why: string): BkRes => ({ ok: false, why }), htWhole = (n: number, least = 0): boolean => Number.isSafeInteger(n) && n >= least, sumOf = (l: readonly { amount: number }[]): number => l.reduce((n, x) => n + x.amount, 0);
/** Whole parts that add up exactly; the first ones carry what is over. */
export const htParts = (amount: number, n: number): number[] => { const e = Math.floor(amount / n), odd = amount - e * n; return Array.from({ length: n }, (_, i) => e + (i < odd ? 1 : 0)); };

/** The name of one thing put on a bill or paid, that no other device gives too. */
export const htKey = (what: string): string => `${what}-${[...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
/** What a person types as an amount, in whole minor units: digits, and one point or comma with no more decimals than the currency has. Null for anything else, never a guess. */
export const htMinor = (typed: string, decimals: number): number | null => { const m = /^(\d{1,9})(?:[.,](\d{1,3}))?$/.exec(typed.trim()), part = m?.[2] ?? ""; return m && part.length <= decimals ? Number(m[1]) * 10 ** decimals + Number(part.padEnd(decimals, "0") || 0) : null; };
/** The kinds a person adds by hand: the room and its taxes come from the booking. And the word of each kind and way to pay. */
export const HT_ADD = HOTEL.bill.kinds.filter((k) => k !== "room" && k !== "tax");
export const HT_KIND: Record<HtKind, string> = { room: "bo_u_room", tax: "of_tax", food: "ho_k_food", bar: "ho_k_bar", shop: "of_dept_shop", laundry: "ho_k_laundry", spa: "ho_k_spa", transport: "bo_k_transfer", damage: "ho_k_damage", other: "ex_cat_other" };

export class LiveHotel {
  taxes = new Map<string, HtTax[]>(); items: HtItem[] = []; paid: HtPaid[] = []; groups: HtGroup[] = []; holds: HtHold[] = []; plans = new Map<string, HtPlan>(); claims: HtClaim[] = []; rooms = new Map<string, HtRoom>();
  /** The house's own shares of unused nights that are kept, each from its day on: a booking follows the one that stood when it was made. */
  early = new Map<string, { t: number; bp: number }[]>(); closed: { place: string; date: string; difference: number; look: string[] }[] = []; private n = 0; private limits = new Map<string, { low: number; high: number }>();
  constructor(public book: LiveBooking) {
    book.taxesOn.push((s, a, _start, net) => (s.way === "nights" ? this.taxLines(s.place, a, net) : []));
    book.guards.push((s, a, from, to) => this.agentRooms(s.id, a, from, to));
  }
  private may(who: string, what: keyof typeof HOTEL.roles): boolean { const r = this.book.people.find((p) => p.id === who)?.role; return !!r && (HOTEL.roles[what] as readonly string[]).includes(r); }
  private id(p: string): string { return `${p}${++this.n}`; }
  private zone(b: Bk): string { return this.book.zone(this.book.service(b.service)!); }
  private nights(b: Bk): string[] { const z = this.zone(b), out: string[] = []; for (let d = bkDate(b.from, z), end = bkDate(b.to, z); d < end; d = bkDay(d, 1)) out.push(d); return out; }

  // ---- taxes, in the first price shown
  /** The whole list of a place. A change is a new line with its first day; the old one gets its last. */
  setTaxes(place: string, list: readonly Omit<HtTax, "id">[], by: string): BkRes {
    if (!this.may(by, "set_up") || !this.book.place(place)) return htNo("not_allowed");
    if (list.some((t) => !t.name.trim() || !htWhole(t.amount, 1) || (t.how === "share" && t.amount > 10000) || (t.to !== null && t.to < t.from) || (t.most_nights !== null && !htWhole(t.most_nights, 1)) || !htWhole(t.free_under))) return htNo("tax");
    this.taxes.set(place, list.map((t, i) => ({ ...t, id: `tx${i + 1}` }))); return { ok: true };
  }
  taxLines(place: string, a: BkAsk, net: readonly { date: string; amount: number }[]): { tag: string; n: number; each: number; amount: number }[] {
    const out: { tag: string; n: number; each: number; amount: number }[] = [], first = net[0]?.date; if (!first) return out;
    for (const t of this.taxes.get(place) ?? []) {
      const on = net.filter((x, i) => { const d = t.counts === "arrival" ? first : x.date; return d >= t.from && (t.to === null || d <= t.to) && (t.most_nights === null || i < t.most_nights); }); if (!on.length) continue;
      const pay = a.guests - (a.young ?? []).filter((y) => y < t.free_under).length, n = t.how === "share" ? 1 : t.how === "stay" ? 1 : t.how === "night" ? on.length : on.length * pay;
      if (t.how === "stay" && !on.some((x) => x.date === first)) continue; const each = t.how === "share" ? bkShare(sumOf(on), t.amount) : t.amount; if (n && each) out.push({ tag: t.name, n, each, amount: n * each });
    }
    return out;
  }

  // ---- the guest's bill
  /** The room and its taxes go on the bill as they were shown at booking, night by night, once. */
  open(booking: string, by: string): BkRes {
    const b = this.book.get(booking); if (!this.may(by, "desk")) return htNo("not_allowed"); if (!b || !["confirmed", "checked_in"].includes(b.state)) return htNo("state"); if (this.items.some((i) => i.booking === booking && i.key.startsWith(`${booking}|q`))) return { ok: true, id: booking };
    b.quote.lines.forEach((l, i) => this.put({ key: `${booking}|q${i}`, booking, kind: l.what === "tax" ? "tax" : "room", name: l.tag, n: l.n, each: l.each, amount: l.amount, by }));
    for (const p of b.paid) this.paid.push({ key: `${booking}|p${p.ref}`, booking, who: "guest", way: "card", amount: p.amount, t: p.t, by: "provider", ref: p.ref }); return { ok: true, id: booking };
  }
  private payer(booking: string, kind: HtKind): string { const g = this.groups.find((x) => x.bookings.includes(booking)); return g && (g.route[kind] ?? "guest") === "company" ? g.company : "guest"; }
  private put(x: Omit<HtItem, "t" | "to"> & { t?: number }): void { this.items.push({ ...x, t: x.t ?? this.book.now(), to: [{ who: this.payer(x.booking, x.kind), amount: x.amount }] }); }
  /** Food, drinks, laundry and the rest on the room. `key` is the device's own: the same item sent twice is one. */
  add(x: { key: string; booking: string; kind: HtKind; name: string; n: number; each: number; by: string; t?: number }): BkRes {
    const b = this.book.get(x.booking); if (!this.may(x.by, "desk")) return htNo("not_allowed"); if (!b || b.state !== "checked_in") return htNo("state"); if (this.items.some((i) => i.key === x.key)) return { ok: true, id: x.key };
    if (!htWhole(x.n, 1) || !Number.isSafeInteger(x.each) || !Number.isSafeInteger(x.n * x.each) || !x.name.trim()) return htNo("not_whole"); this.put({ ...x, amount: x.n * x.each }); return { ok: true, id: x.key };
  }
  /** Who pays which part of one item: the parts are the whole. */
  split(key: string, parts: readonly { who: string; amount: number }[], by: string): BkRes {
    const i = this.items.find((x) => x.key === key); if (!this.may(by, "desk") || !i) return htNo("not_allowed");
    if (!parts.length || new Set(parts.map((p) => p.who)).size !== parts.length || parts.some((p) => !p.who.trim() || !Number.isSafeInteger(p.amount) || p.amount * Math.sign(i.amount) < 0) || sumOf(parts) !== i.amount) return htNo("parts"); i.to = parts.map((p) => ({ ...p })); return { ok: true, id: key };
  }
  /** Cash is money in the till at once. Every other way waits for the provider's own reference; "company" is what goes on its invoice. */
  pay(x: { key: string; booking: string; who: string; way: HtWay; amount: number; by: string; ref?: string; t?: number }): BkRes {
    if (!this.may(x.by, "desk")) return htNo("not_allowed"); const had = this.paid.find((p) => p.key === x.key); if (had) { if (!had.ref && x.ref) had.ref = x.ref; return { ok: true, id: x.key }; } if (!this.book.get(x.booking) || !Number.isSafeInteger(x.amount) || !x.amount) return htNo("not_whole");
    this.paid.push({ key: x.key, booking: x.booking, who: x.who, way: x.way, amount: x.amount, t: x.t ?? this.book.now(), by: x.by, ref: x.way === "cash" || x.way === "company" ? x.key : x.ref ?? null }); return { ok: true, id: x.key };
  }
  bill(booking: string | readonly string[]): HtBill {
    const ids = typeof booking === "string" ? [booking] : booking, items = this.items.filter((i) => ids.includes(i.booking)), paid = this.paid.filter((p) => ids.includes(p.booking)), who = [...new Set([...items.flatMap((i) => i.to.map((t) => t.who)), ...paid.map((p) => p.who)])];
    const owes = who.map((w) => { const total = sumOf(items.flatMap((i) => i.to.filter((t) => t.who === w))), had = sumOf(paid.filter((p) => p.who === w && p.ref)); return { who: w, total, paid: had, left: total - had }; });
    return { items, paid, owes, total: sumOf(items), left: owes.reduce((n, o) => n + o.left, 0), currency: this.book.get(ids[0]!)!.quote.currency };
  }

  // ---- leaving early, and a guest with no room
  setEarly(place: string, bp: number, by: string): BkRes { if (!this.may(by, "set_up") || !htWhole(bp) || bp > 10000) return htNo("not_allowed"); this.early.set(place, [...(this.early.get(place) ?? []), { t: this.book.now(), bp }]); return { ok: true }; }
  /** What a stay costs when the guest leaves on that day: the nights slept, their taxes, and the share of the others the house keeps. */
  earlyPrice(booking: string, date: string): { quote: BkQuote; slept: number; unused: number; keeps: number; back: number } | null {
    const b = this.book.get(booking), s = b && this.book.service(b.service); if (!b || !s || b.state !== "checked_in") return null; const all = this.nights(b), slept = all.filter((d) => d < date).length; if (!slept || slept === all.length) return null;
    const bp = (this.early.get(s.place) ?? []).filter((e) => e.t <= b.made).at(-1)?.bp ?? 0, rest = b.quote.lines.filter((l) => l.what === "night" && l.tag >= date), offs = b.quote.lines.filter((l) => l.what === "offer" || l.what === "code"), room = sumOf(b.quote.lines.filter((l) => l.what === "night")), gone = sumOf(rest);
    const cut = offs.map((l) => ({ ...l, amount: -Math.floor((-l.amount * (room - gone)) / Math.max(1, room)) })), unused = gone + sumOf(offs) - sumOf(cut), keeps = bkShare(unused, bp), kept = b.quote.lines.filter((l) => l.what === "night" && l.tag < date); let left = sumOf(kept) + sumOf(cut); const base = sumOf(kept);
    const net = kept.map((l, i) => { const amount = i === kept.length - 1 ? left : Math.floor((l.amount * (base + sumOf(cut))) / Math.max(1, base)); left -= amount; return { date: l.tag, amount }; }), tax = this.taxAsBooked(b, net);
    const lines: BkQuote["lines"] = [...kept, ...cut, ...(keeps ? [{ what: "price" as const, n: 1, each: keeps, amount: keeps, tag: "leaves_early" }] : []), ...tax]; const total = sumOf(lines); return { quote: { ...b.quote, lines, total }, slept, unused, keeps, back: b.quote.total - total };
  }
  /** The taxes of a shorter stay, from the lines as they were at booking: a change of the tax since then never makes it dearer. */
  private taxAsBooked(b: Bk, net: readonly { date: string; amount: number }[]): BkQuote["lines"] {
    const was = b.quote.lines.filter((l) => l.what === "tax"); return this.taxLines(this.book.service(b.service)!.place, b.ask, net).flatMap((x) => { const w = was.find((l) => l.tag === x.tag); return w ? [{ what: "tax" as const, ...x, amount: Math.min(x.amount, w.amount) }] : []; });
  }
  leaveEarly(booking: string, date: string, back: number, by: string): BkRes & { owed_back?: number } {
    const p = this.earlyPrice(booking, date), b = this.book.get(booking); if (!p || !b || p.back !== back) return htNo("changed"); const s = this.book.service(b.service)!, r = this.book.endsAt(booking, bkAt(date, s.leave, this.zone(b)), p.quote, by); if (!r.ok) return r;
    if (this.items.some((i) => i.booking === booking && i.key.startsWith(`${booking}|q`))) { this.items = this.items.filter((i) => !(i.booking === booking && i.key.startsWith(`${booking}|q`))); p.quote.lines.forEach((l, i) => this.put({ key: `${booking}|q${i}`, booking, kind: l.what === "tax" ? "tax" : "room", name: l.tag, n: l.n, each: l.each, amount: l.amount, by })); } return r;
  }
  /** No room when the guest is at the desk: an equal or better one elsewhere. The guest pays what was booked or less; this house pays the rest and
   *  the way there, and owes back what was paid here. */
  noRoom(booking: string, other: { name: string; price: number; ride: number; currency: string }, by: string): BkRes & { guest_pays?: number; house_pays?: number; owed_back?: number } {
    const b = this.book.get(booking); if (!this.may(by, "desk")) return htNo("not_allowed"); if (!b || b.state !== "confirmed" || other.currency !== b.quote.currency || !htWhole(other.price) || !htWhole(other.ride)) return htNo("state");
    const booked = b.quote.total, r = this.book.cancel(booking, "business", by); if (!r.ok) return r; return { ok: true, id: booking, guest_pays: Math.min(booked, other.price), house_pays: Math.max(0, other.price - booked) + other.ride, owed_back: r.owed_back ?? 0 };
  }

  // ---- groups, and rooms an agent holds
  /** Every room for the group or none. What the company pays and what each guest pays is set by the kind of cost. */
  group(x: { name: string; company: string; rooms: readonly { service: string; ask: BkAsk; count: number }[]; route: HtGroup["route"]; source: BkSource; by: string }): BkRes & { at?: number } {
    if (!this.may(x.by, "desk")) return htNo("not_allowed"); const made: string[] = [];
    for (const r of x.rooms) for (let i = 0; i < r.count; i++) { const h = this.book.hold(r.service, r.ask, { customer: x.company, source: x.source }); if (!h.ok) { for (const m of made) this.book.cancel(m, "business", x.by); return { ...h, at: made.length }; } made.push(h.id!); }
    for (const m of made) { const b = this.book.book(m); if (!b.ok) { for (const k of made) this.book.cancel(k, "business", x.by); return htNo(b.why!); } }
    const id = this.id("gr"); this.groups.push({ id, name: x.name, company: x.company, bookings: made, names: new Map(), route: x.route, changes: 0 }); return { ok: true, id };
  }
  /** The room list: one person for each booking, by their reference; a person is in one room only. Null takes the name off. */
  name(group: string, booking: string, who: string | null, by: string): BkRes {
    const g = this.groups.find((x) => x.id === group); if (!g || !this.may(by, "desk") || !g.bookings.includes(booking)) return htNo("not_allowed"); if (who !== null && [...g.names].some(([b, w]) => w === who && b !== booking)) return htNo("already");
    if ((g.names.get(booking) ?? null) === who) return { ok: true }; if (g.names.has(booking)) g.changes++; if (who === null) g.names.delete(booking); else g.names.set(booking, who); return { ok: true };
  }
  unnamed(group: string): string[] { const g = this.groups.find((x) => x.id === group); return g ? g.bookings.filter((b) => !g.names.has(b)) : []; }
  /** An agent keeps rooms for its own guests. Those it did not use go back on sale so many days before, at the start of that day here. */
  agent(x: Omit<HtHold, "id"> & { by: string }): BkRes {
    const s = this.book.service(x.service); if (!this.may(x.by, "set_up")) return htNo("not_allowed"); if (!s || s.way !== "nights" || !htWhole(x.rooms, 1) || x.rooms > s.needs[0]!.length || x.to < x.from || !htWhole(x.release_days) || x.release_days > HOTEL.agent.release_days_max) return htNo("agent");
    const id = this.id("ag"); this.holds.push({ id, agent: x.agent, service: x.service, rooms: x.rooms, from: x.from, to: x.to, release_days: x.release_days }); return { ok: true, id };
  }
  /** The minute a night an agent holds goes back on sale. */
  releases(h: HtHold, night: string): number { return bkAt(bkDay(night, -h.release_days), 0, this.book.zone(this.book.service(h.service)!)); }
  /** Rooms of a night the agent still holds and has not used. */
  kept(h: HtHold, night: string): number { if (night < h.from || night > h.to || this.book.now() >= this.releases(h, night)) return 0; return Math.max(0, h.rooms - this.on(h.service, night).filter((b) => b.ask.agent === h.agent).length); }
  private on(service: string, night: string): Bk[] { const z = this.book.zone(this.book.service(service)!), t = bkAt(night, 1439, z); return this.book.bookings.filter((b) => b.service === service && b.from <= t && b.to > t && ["confirmed", "checked_in", "asked"].includes(b.state) || b.service === service && b.state === "held" && b.until! > this.book.now() && b.from <= t && b.to > t); }
  /** Rooms free on a night, whoever they are for. */
  freeOn(service: string, night: string): number { const s = this.book.service(service)!, z = this.book.zone(s), a = bkAt(night, s.enter, z), e = bkAt(bkDay(night, 1), s.leave, z); return s.needs[0]!.filter((u) => this.book.unitFree(this.book.unit(u)!, a, e)).length; }
  private agentRooms(service: string, a: BkAsk, _from: number, _to: number): string | null {
    const list = this.holds.filter((h) => h.service === service); if (!list.length || !a.date) return null;
    for (let i = 0; i < (a.nights ?? 0); i++) { const d = bkDay(a.date, i), others = list.filter((h) => h.agent !== a.agent).reduce((n, h) => n + this.kept(h, d), 0); if (others && this.freeOn(service, d) - others < 1) return "full"; } return null;
  }

  // ---- a long stay paid in parts
  plan(booking: string, every: number, grace_days: number, late_fee: number, by: string): BkRes & { parts?: { due: number; amount: number }[] } {
    const b = this.book.get(booking); if (!this.may(by, "desk")) return htNo("not_allowed"); if (!b || !["confirmed", "checked_in"].includes(b.state) || this.plans.has(booking) || this.book.paidIn(b)) return htNo("state");
    if (!(HOTEL.plan.every_days as readonly number[]).includes(every) || !htWhole(grace_days) || grace_days > HOTEL.plan.grace_days_max || !htWhole(late_fee)) return htNo("plan"); const n = this.nights(b), z = this.zone(b), s = this.book.service(b.service)!, parts: HtPlan["parts"] = []; let left = b.quote.total;
    for (let i = 0; i < n.length; i += every) { const last = i + every >= n.length, amount = last ? left : Math.floor((b.quote.total * every) / n.length); left -= amount; parts.push({ due: bkAt(n[i]!, s.enter, z), amount, ref: null, t: null }); } this.plans.set(booking, { booking, parts, grace_days, late_fee, fees: [] }); return { ok: true, id: booking, parts: parts.map(({ due, amount }) => ({ due, amount })) };
  }
  /** Where a plan stands: what is due, what is late, and the fee shown at the start, once for each late part. */
  planNow(booking: string): { due: number; late: { part: number; days: number }[]; fee: number; person: boolean } | null {
    const p = this.plans.get(booking); if (!p) return null; const t = this.book.now(), late: { part: number; days: number }[] = []; let due = 0;
    p.parts.forEach((x, i) => { if (x.ref || x.due > t) return; due += x.amount; const days = Math.floor((t - x.due) / 86400); if (days > p.grace_days) { late.push({ part: i, days }); if (!p.fees.includes(i)) p.fees.push(i); } }); const fee = p.fees.length * p.late_fee; return { due, late, fee, person: late.some((x) => x.days > 2 * p.grace_days) };       // a person decides what happens then, never the clock
  }
  planPaid(booking: string, part: number, amount: number, ref: string): BkRes { const p = this.plans.get(booking), x = p?.parts[part]; if (!x) return htNo("no_booking"); if (x.ref) return x.ref === ref ? { ok: true } : htNo("paid_already"); if (amount !== x.amount) return htNo("amount"); this.planNow(booking); x.ref = ref; x.t = this.book.now(); return { ok: true }; }

  // ---- cleaning
  room(unit: string, state: HtRoom["state"], by: string, t = this.book.now()): BkRes { if (!this.may(by, "clean") || !this.book.unit(unit)) return htNo("not_allowed"); const had = this.rooms.get(unit); if (state === "checked" && (had?.state !== "clean" || had.by === by)) return htNo(had?.state === "clean" ? "someone_else" : "state"); if (!had || t >= had.t) this.rooms.set(unit, { unit, state, by, t }); return { ok: true }; }
  /** Who cleans which room and when: the promise that comes first goes first, as long as it can still be kept. Those that cannot be kept are
   *  named, and never push another promise aside. */
  cleaning(jobs: readonly HtJob[], staff: readonly { who: string; from: number; to: number }[]): { plan: HtDone[]; late: HtDone[]; none: string[] } {
    const left = [...jobs].sort((a, b) => a.by - b.by || a.from - b.from || (a.room < b.room ? -1 : 1)), free = staff.map((s) => ({ ...s, at: s.from })), plan: HtDone[] = [];
    while (left.length && free.length) {
      free.sort((a, b) => a.at - b.at || (a.who < b.who ? -1 : 1)); const w = free[0]!, open = left.filter((j) => j.from <= w.at && w.at + j.min * 60 <= w.to), next = Math.min(...left.map((j) => j.from).filter((f) => f > w.at));
      const j = open.find((x) => w.at + x.min * 60 <= x.by) ?? open[0]; if (!j) { if (Number.isFinite(next) && next < w.to) w.at = next; else free.shift(); continue; }
      const end = w.at + j.min * 60; plan.push({ room: j.room, who: w.who, start: w.at, end, late_min: Math.max(0, Math.ceil((end - j.by) / 60)) }); w.at = end; left.splice(left.indexOf(j), 1);
    }
    return { plan, late: plan.filter((p) => p.late_min), none: left.map((j) => j.room) };
  }

  // ---- rooms that close: a burst pipe, a storm
  /** Closes rooms for some days. Every booking there moves to a free room of its own kind, or one that fits as many; what cannot be moved is named,
   *  those in the house first, then by arrival. The list is the file for the insurer: every booking, from where to where. */
  shut(units: readonly string[], from: number, to: number, why: string, by: string): BkRes & { moved?: { booking: string; from: string; to: string }[]; stuck?: string[]; nights?: number; lost?: number } {
    if (!this.may(by, "decide")) return htNo("not_allowed"); for (const unit of units) { const r = this.book.block({ unit, from, to, why, by }); if (!r.ok) return r; this.rooms.set(unit, { unit, state: "closed", by, t: this.book.now() }); }
    const hit = this.book.bookings.filter((b) => ["confirmed", "checked_in", "asked"].includes(b.state) && b.from < to && b.to > from && b.units.some((u) => units.includes(u))).sort((a, b) => Number(b.state === "checked_in") - Number(a.state === "checked_in") || a.from - b.from || a.made - b.made), moved: { booking: string; from: string; to: string }[] = [], stuck: string[] = [];
    let nights = 0, lost = 0; for (const b of hit) { const s = this.book.service(b.service)!, was = b.units[0]!, need = this.book.unit(was)!, all = [...s.needs[0]!, ...this.book.units.filter((u) => u.kind === "room" && u.place === s.place && !s.needs[0]!.includes(u.id) && u.fits >= need.fits).sort((x, y) => x.fits - y.fits).map((u) => u.id)], to1 = all.find((u) => !units.includes(u) && this.book.toUnits(b.id, [u, ...b.units.slice(1)], by).ok);
      if (to1) moved.push({ booking: b.id, from: was, to: to1 }); else { stuck.push(b.id); const n = b.quote.lines.filter((l) => l.what === "night" && bkAt(l.tag, 1439, this.zone(b)) > from && bkAt(l.tag, 1439, this.zone(b)) < to); nights += n.length; lost += sumOf(n); } } return { ok: true, moved, stuck, nights, lost };
  }

  // ---- the night closing
  /** What was earned and taken on one day, and what the till really holds. A difference is never put right by itself: it is named, with the bills it
   *  could come from. */
  close(place: string, date: string, till: { start: number; counted: number }, by: string): BkRes & { earned?: { kind: HtKind; amount: number }[]; taken?: { way: HtWay; amount: number }[]; difference?: number; look?: { booking: string; amount: number; why: "unpaid" | "same_amount" }[]; waits?: string[] } {
    const p = this.book.place(place); if (!this.may(by, "desk") || !p) return htNo("not_allowed"); if (this.closed.some((c) => c.place === place && c.date === date)) return htNo("already"); if (!htWhole(till.start) || !htWhole(till.counted)) return htNo("not_whole");
    const a = bkAt(date, 0, p.zone), z = bkAt(bkDay(date, 1), 0, p.zone), here = (id: string): boolean => this.book.service(this.book.get(id)?.service ?? "")?.place === place, slept = this.items.filter((i) => here(i.booking) && (/^\d{4}-/.test(i.name) && i.kind === "room" ? i.name === date : i.t >= a && i.t < z && !(i.kind === "room" && /^\d{4}-/.test(i.name)))), got = this.paid.filter((x) => here(x.booking) && x.t >= a && x.t < z), group = <K extends string>(l: readonly { k: K; amount: number }[]): Map<K, number> => { const m = new Map<K, number>(); for (const x of l) m.set(x.k, (m.get(x.k) ?? 0) + x.amount); return m; };
    const cash = sumOf(got.filter((x) => x.way === "cash")), difference = till.counted - till.start - cash, look: { booking: string; amount: number; why: "unpaid" | "same_amount" }[] = [];
    if (difference) { for (const x of got) if (x.way === "cash" && x.amount === -difference) look.push({ booking: x.booking, amount: x.amount, why: "same_amount" }); for (const b of this.book.bookings) if (here(b.id) && b.to >= a && b.to < z && b.state === "checked_in") for (const o of this.bill(b.id).owes) if (o.left && (difference > 0 ? o.left === difference : true) && o.left > 0) look.push({ booking: b.id, amount: o.left, why: "unpaid" }); }
    this.closed.push({ place, date, difference, look: look.map((l) => l.booking) }); return { ok: true, earned: [...group(slept.map((i) => ({ k: i.kind, amount: i.amount })))].map(([kind, amount]) => ({ kind, amount })), taken: [...group(got.filter((x) => x.ref).map((x) => ({ k: x.way, amount: x.amount })))].map(([way, amount]) => ({ way, amount })), difference, look, waits: got.filter((x) => !x.ref).map((x) => x.key) };
  }

  // ---- prices the house may choose from
  setLimits(service: string, low: number, high: number, by: string): BkRes { if (!this.may(by, "set_up") || !this.book.service(service) || !htWhole(low, 1) || !htWhole(high, low)) return htNo("not_allowed"); this.limits.set(service, { low, high }); return { ok: true }; }
  /** One night's price, suggested from how full the house is and how near the night is, with its reason. It never leaves the owner's limits and
   *  changes nothing: a person sets the price. */
  suggest(service: string, night: string): { price: number; why: (typeof HOTEL.price.reasons)[number]; full_bp: number } | null {
    const s = this.book.service(service), l = this.limits.get(service); if (!s || !l || s.way !== "nights") return null; const P = HOTEL.price, all = s.needs[0]!.length, full_bp = Math.floor(((all - this.freeOn(service, night)) * 10000) / all), away = Math.round((Date.parse(night) - Date.parse(bkDate(this.book.now(), this.book.zone(s)))) / 86_400_000), near = away <= P.near_days;
    const [step, why] = full_bp >= 9500 ? [2, "very_busy" as const] : full_bp >= P.busy_bp ? [1, "busy" as const] : full_bp <= P.quiet_bp && near ? [-2, "quiet_near" as const] : full_bp <= P.quiet_bp && away > 3 * P.near_days ? [0, "quiet_far" as const] : full_bp <= P.quiet_bp ? [-1, "quiet_near" as const] : [0, "as_usual" as const], want = bkShare(s.price, 10000 + step * P.step_bp);
    return want > l.high ? { price: l.high, why: "top", full_bp } : want < l.low ? { price: l.low, why: "bottom", full_bp } : { price: want, why, full_bp };
  }

  // ---- moving in, and two houses made one
  /** Coming bookings from another system. The list is checked first and nothing joins while a line is wrong; a line twice is one booking; each
   *  keeps its own price and what was paid; two for the last room are both kept, and the later one is named for a person. */
  moveIn(rows: readonly { ref: string; service: string; date: string; nights: number; guests: number; customer: string; total: number; paid: number; made: number }[], by: string): BkRes & { added?: number; again?: number; clash?: string[]; wrong?: { ref: string; why: string }[] } {
    if (!this.may(by, "set_up")) return htNo("not_allowed"); const wrong: { ref: string; why: string }[] = [], seen = new Map<string, string>(); for (const r of rows) { const s = this.book.service(r.service), sig = JSON.stringify([r.service, r.date, r.nights, r.guests, r.total]); if (!r.ref.trim() || !r.customer.trim()) wrong.push({ ref: r.ref, why: "missing" }); else if (!s || s.way !== "nights") wrong.push({ ref: r.ref, why: "room_kind" }); else if (!htWhole(r.total) || !htWhole(r.paid) || r.paid > r.total) wrong.push({ ref: r.ref, why: "money" }); else if (typeof this.book.quote(r.service, { date: r.date, nights: r.nights, guests: r.guests }) === "string") wrong.push({ ref: r.ref, why: "dates" }); else if (seen.has(r.ref) && seen.get(r.ref) !== sig) wrong.push({ ref: r.ref, why: "two_different" }); seen.set(r.ref, sig); }
    if (wrong.length) return { ok: false, why: "wrong", wrong }; const clash: string[] = []; let added = 0, again = 0; const before = this.book.bookings.length, j = this.book.join(rows.map((r) => ({ key: `in:${r.ref}`, service: r.service, ask: { date: r.date, nights: r.nights, guests: r.guests }, customer: r.customer, source: "front_desk" as const, t: r.made, digest: `in:${r.ref}` }))); again = j.again; added = j.added.length + j.clashes.length; clash.push(...j.clashes);
    const at = new Map(rows.map((r) => [`offline:in:${r.ref}`, r])); for (const b of this.book.bookings.slice(before)) { const r = at.get(b.log[0]!.what)!, n = r.nights, each = htParts(r.total, n); this.book.priceKept(b.id, { ...b.quote, total: r.total, lines: each.map((amount, i) => ({ what: "night" as const, n: 1, each: amount, amount, tag: bkDay(r.date, i) })) }, by); if (r.paid) this.book.paid(b.id, r.paid, `in:${r.ref}`); } return { ok: true, added, again, clash };
  }
  /** One house takes over another: its rooms, its kinds of room and every booking, each at its own price. Rooms with the same name get the other
   *  house's name beside them. Nothing is dropped. */
  merge(from: string, into: string, kinds: Readonly<Record<string, string>>, by: string): BkRes & { rooms?: number; bookings?: number; renamed?: string[] } {
    const A = this.book.place(into), Z = this.book.place(from); if (!this.may(by, "decide") || !A || !Z || A === Z) return htNo("not_allowed"); if (A.zone !== Z.zone) return htNo("zone"); const old = this.book.services.filter((s) => s.place === from);
    if (old.some((s) => { const t = this.book.service(kinds[s.id] ?? ""); return !t || t.place !== into || t.currency !== s.currency || t.way !== s.way || t.enter !== s.enter || t.leave !== s.leave; })) return htNo("kinds"); const names = new Set(this.book.units.filter((u) => u.place === into).map((u) => u.name)), renamed: string[] = []; let rooms = 0, bookings = 0;
    for (const u of this.book.units) if (u.place === from) { u.place = into; rooms++; if (names.has(u.name)) { u.name = `${u.name} (${Z.name})`; renamed.push(u.name); } } for (const s of old) { const t = this.book.service(kinds[s.id]!)!; t.needs = t.needs.map((n, i) => [...n, ...(s.needs[i] ?? [])]); for (const b of this.book.bookings) if (b.service === s.id) { b.service = t.id; bookings++; } }
    for (const h of this.holds) h.service = kinds[h.service] ?? h.service; this.book.services = this.book.services.filter((s) => s.place !== from); this.book.places = this.book.places.filter((p) => p.id !== from); return { ok: true, rooms, bookings, renamed };
  }

  // ---- damage
  /** `print` is the picture's fingerprint. Without a picture from before and one from after, there is no claim. */
  claim(x: { booking: string; amount: number; before: HtClaim["before"] | null; after: HtClaim["after"] | null; by: string }): BkRes {
    const b = this.book.get(x.booking), D = HOTEL.damage, t = this.book.now(); if (!this.may(x.by, "desk")) return htNo("not_allowed"); if (!b || b.state !== "checked_in" || !htWhole(x.amount, 1)) return htNo("state"); if (!x.before || !x.after) return htNo("no_proof");
    if (x.before.t > b.from || x.before.t < b.from - D.before_s) return htNo("before_too_old"); if (x.after.t < b.to || x.after.t > b.to + D.after_s || x.after.t > t) return htNo("after_not_then"); if (x.before.print === x.after.print || this.claims.some((c) => [c.before.print, c.after.print].includes(x.after!.print))) return htNo("same_picture");
    const id = this.id("dm"); this.claims.push({ id, booking: b.id, amount: x.amount, before: x.before, after: x.after, by: x.by, t, state: "asked", settled: null, taken: 0 }); return { ok: true, id };
  }
  claimAnswer(id: string, who: string, yes: boolean): BkRes { const c = this.claims.find((x) => x.id === id); if (!c || c.state !== "asked" || this.book.get(c.booking)!.customer !== who) return htNo("not_allowed"); c.state = yes ? "accepted" : "disputed"; if (yes) c.taken = c.amount; return { ok: true }; }
  /** A person who did not make the claim decides what is taken, never more than was asked. */
  claimSettle(id: string, amount: number, by: string): BkRes { const c = this.claims.find((x) => x.id === id); if (!c || !this.may(by, "decide")) return htNo("not_allowed"); if (c.by === by) return htNo("someone_else"); if (c.state !== "disputed" && !(c.state === "asked" && this.book.now() > c.t + HOTEL.damage.answer_s)) return htNo("state"); if (!htWhole(amount) || amount > c.amount) return htNo("too_much"); c.state = amount ? "taken" : "dropped"; c.taken = amount; c.settled = by; return { ok: true }; }
  /** What the deposit covers and what is left for the insurer or the guest. */
  static cover(taken: number, deposit: number, insurer: { most: number; own_part: number } | null): { deposit: number; insurer: number; guest: number } { const d = Math.min(taken, deposit), rest = taken - d, i = insurer ? Math.min(insurer.most, Math.max(0, rest - insurer.own_part)) : 0; return { deposit: d, insurer: i, guest: rest - i }; }

  // ---- a guest's own data
  /** Everything here about one guest, and why each part must stay or may go. */
  about(customer: string): { booking: string; keep: "open" | "dispute" | "books" | null }[] {
    const t = this.book.now(); return this.book.bookings.filter((b) => b.customer === customer).map((b) => ({ booking: b.id, keep: ["held", "asked", "confirmed"].includes(b.state) || (b.state === "checked_in" && b.to > t) ? "open" : (b.dispute && !b.dispute.settled) || this.claims.some((c) => c.booking === b.id && ["asked", "disputed"].includes(c.state)) ? "dispute" : (b.paid.length || this.items.some((i) => i.booking === b.id)) && b.to > t - HOTEL.keeping.money_days * 86400 ? "books" : null }));
  }
  /** Takes the person off everything that need not stay. A booking the books need stays without the person; one that is open or disputed stays whole
   *  and is named, to be asked again later. */
  forget(customer: string, gone: string): BkRes & { left?: { booking: string; keep: "open" | "dispute" }[]; cleared?: number } {
    const all = this.about(customer); if (!all.length || !gone.trim()) return htNo("no_booking"); const left: { booking: string; keep: "open" | "dispute" }[] = []; let cleared = 0;
    for (const x of all) { if (x.keep === "open" || x.keep === "dispute") { left.push({ booking: x.booking, keep: x.keep }); continue; } const b = this.book.get(x.booking)!; b.customer = gone; b.digest = null; b.ask = { ...b.ask, prefer: undefined, young: undefined } as BkAsk; b.log = b.log.map((l) => (l.by === customer ? { ...l, by: gone } : l)); for (const g of this.groups) for (const [k, w] of g.names) if (w === customer) g.names.set(k, gone); cleared++; } return { ok: true, left, cleared };
  }
}

/** Groups that travel together, placed for the night. Each stays in one house, those with children first, then the largest; whoever does not fit in
 *  the first house goes to the next one. Rooms are the number of guests each fits. */
export function htPlaceAll(groups: readonly { id: string; size: number; children?: number }[], houses: readonly { id: string; rooms: readonly number[] }[]): { placed: { id: string; house: string; rooms: number }[]; left: string[] } {
  const H = houses.map((h) => ({ id: h.id, rooms: [...h.rooms].sort((a, b) => a - b) })), placed: { id: string; house: string; rooms: number }[] = [], left: string[] = [];
  const take = (rooms: number[], size: number): number[] | null => { const one = rooms.findIndex((r) => r >= size); if (one >= 0) return [one]; const got: number[] = []; let need = size; for (let i = rooms.length - 1; i >= 0 && need > 0; i--) { got.push(i); need -= rooms[i]!; } return need > 0 ? null : got; };
  for (const g of [...groups].sort((a, b) => Number(!!b.children) - Number(!!a.children) || b.size - a.size || (a.id < b.id ? -1 : 1))) { let ok = false; for (const h of H) { const t = take(h.rooms, g.size); if (!t) continue; for (const i of [...t].sort((a, b) => b - a)) h.rooms.splice(i, 1); placed.push({ id: g.id, house: h.id, rooms: t.length }); ok = true; break; } if (!ok) left.push(g.id); } return { placed, left };
}
