/** Finding and booking a place to sleep (LynkBooking section 8; blueprint 64.12.12; catalog/stays.v1.json): houses with their rooms and
 *  every way each room is sold (meals, cancelling, when it is paid), several rooms and children in one booking, extras, wishes, and
 *  changes afterwards. It runs on LynkBooking's one engine (ts/src/booklive.ts): ways to sell one room share its units, so no room is sold
 *  twice, and a payment counts only on the provider's answer. Money is whole minor units. */
import { bkAt, bkDate, bkDay, LiveBooking } from "./booklive.js";
import type { Bk, BkAsk, BkQuote } from "./booklive.js";
import { LiveHotel } from "./hotellive.js";
import type { HtTax } from "./hotellive.js";
import { STAYS } from "./stays.generated.js";

const SY = STAYS;
export type StKind = (typeof SY.kinds)[number]; export type StHas = (typeof SY.has)[number]; export type StRoomHas = (typeof SY.room_has)[number]; export type StBed = (typeof SY.beds)[number];
export type StBoard = (typeof SY.boards)[number]; export type StCancel = (typeof SY.cancel)[number]; export type StPay = (typeof SY.pay)[number]; export type StExtraKind = (typeof SY.extras.kinds)[number];
export type StWant = (typeof SY.wants)[number]; export type StPart = (typeof SY.scores)[number]; export type StSort = (typeof SY.sorts)[number]; export type StAs = (typeof SY.said_as)[number];
export interface StRoom { id: string; name: string; beds: readonly { kind: StBed; n: number }[]; m2: number; fits: number; /** Beds or cots that can be put in for children. */ young: number; view: (typeof SY.views)[number] | ""; has: readonly StRoomHas[]; units: string[]; /** Its own photos. */ pics?: readonly string[]; /** Of a flat or a house: how many bedrooms and bathrooms. */ bedrooms?: number; baths?: number }
/** One way a room is sold: its own price and rules on the engine, on the same units as the others. */
export interface StRate { id: string; room: string; service: string; board: StBoard; /** What the meals cost for one grown-up and one night. */ meal: number; cancel: StCancel; there: boolean; later: boolean }
export interface StExtra { kind: StExtraKind; /** The house's own name for it. */ name?: string; price: number; per: (typeof SY.extras.per)[number]; most: number }
export interface StSaid { /** With whom, when the guest said it. */ as: StAs | ""; t: number; score: number; good: string; bad: string; lang: string; reply: string; at?: string }
export interface StHouse {
  id: string; place: string; name: string; handle?: string; kind: StKind; stars: number; city: string; area: string; at: readonly [number, number]; middle_m: number; about: string; has: readonly StHas[]; checked: boolean; /** The hotel group it belongs to, and its certificate for looking after the earth, as the house itself says; the languages its people speak and the youngest age to check in. */ chain?: string; green?: string; speaks?: readonly string[]; age?: number;
  rules: { enter: number; leave: number; children: boolean; pets: boolean; smoking: boolean; parties: boolean; quiet: readonly [number, number] | null; deposit: number; cards: boolean };
  score: { n: number; tenths: number; parts: Readonly<Partial<Record<StPart, number>>> } | null; said: readonly StSaid[]; near: readonly { name: string; m: number }[]; rooms: StRoom[]; rates: StRate[]; extras: readonly StExtra[]; asks: readonly { q: string; a: string }[]; pics: readonly string[]; /** On a real page: what the cloud takes off for this guest, who slept there before; it is in the price already. */ again_bp?: number; /** What the house takes off for a guest who slept there before, in hundredths of a percent. */ regular_bp?: number;
}
export interface StAsk { date: string; nights: number; rooms: number; adults: number; /** Ages of the children. */ young: readonly number[]; pets: boolean }
export interface StGroup { guests: number; young: number[] }
export interface StPick { rate: string; n: number }
export interface StWhole { rooms: { rate: string; group: StGroup; quote: BkQuote }[]; total: number; night: number; currency: string }
export interface StRow { house: StHouse; best: StWhole; /** The day it is free on, when that is not the day asked for. */ date: string; other_day: boolean; left: number }
export interface StFilter { most: number; stars: readonly number[]; kinds: readonly StKind[]; score: number; has: readonly StHas[]; room: readonly StRoomHas[]; board: boolean; free: boolean; there: boolean; area: string; near_m: number; /** Only these parts of town, these hotel groups; what guests score highly; at least so many bedrooms and bathrooms; no children; with a certificate. */ areas: readonly string[]; chains: readonly string[]; parts: readonly StPart[]; bedrooms: number; baths: number; grown: boolean; green: boolean; speaks: readonly string[] }
export type StState = "held" | "paying" | "booked" | "ended" | "cancelled";
export interface StLine { what: "rooms" | "tax" | "meal" | "extra" | "cover" | "code"; tag: string; n: number; amount: number }
export interface StOrder {
  id: string; house: string; ask: StAsk; rooms: { booking: string; rate: string; group: StGroup; who: string; code: string }[]; extras: { kind: StExtraKind; n: number; amount: number }[]; cover: { amount: number; insurer: string } | null; off: { ref: string; amount: number } | null; how: StPay; due: number | null;
  payer: string; state: StState; arrive: string; wants: { kind: StWant; answer: "asked" | "yes" | "no" }[]; note: string; work: { company: string; tax: string } | null; until: number; made: number; paid: { amount: number; ref: string; how: "card" | "gift"; t: number }[]; owed: number; back: { amount: number; ref: string; t: number }[];
  parts: { who: string; amount: number; ref: string }[]; lender: string; next: StNext | null; asked: "" | "sent" | "no"; log: { t: number; what: string }[];
}
/** A change the guest looks at before saying yes: what it costs, and what comes back. */
export interface StNext { kind: "nights" | "room" | "more" | "extras"; date: string; nights: number; index: number; rate: string; group: StGroup | null; extras: { kind: StExtraKind; n: number; amount: number }[]; was: number; now: number; ask: number; free: boolean; paying: boolean }
export interface StRes { ok: boolean; why?: string; id?: string }
const stNo = (why: string): StRes => ({ ok: false, why }), stWhole = (n: number): boolean => Number.isSafeInteger(n) && n >= 0, sum = (l: readonly number[]): number => l.reduce((n, x) => n + x, 0);

/** People over the rooms asked for: grown-ups first and as evenly as possible, children to the rooms with the fewest people, never a room with only children. */
export function stGroups(a: Pick<StAsk, "rooms" | "adults" | "young">): StGroup[] | null {
  if (!stWhole(a.rooms) || a.rooms < 1 || a.rooms > SY.party.rooms_max || a.adults < a.rooms || a.adults > SY.party.adults_max || a.young.length > SY.party.young_max || a.young.some((y) => !stWhole(y) || y >= SY.party.child_under)) return null;
  const l = Array.from({ length: a.rooms }, (_, i): StGroup => ({ guests: Math.floor(a.adults / a.rooms) + (i < a.adults % a.rooms ? 1 : 0), young: [] })), size = (g: StGroup): number => g.guests + g.young.length;
  for (const y of [...a.young].sort((x, z) => z - x)) [...l].sort((x, z) => size(x) - size(z) || l.indexOf(x) - l.indexOf(z))[0]!.young.push(y); return l;
}
/** Whether a group has a bed for everyone. Babies sleep in a cot; the others in the beds, or in a bed that is put in for a child. */
export function stFits(r: StRoom, g: StGroup): boolean { const small = g.young.filter((y) => y < SY.party.bed_from).length, big = g.young.length - small, over = g.guests + big - r.fits; return g.guests <= r.fits && over <= Math.min(big, r.young) && small <= Math.max(1, r.young); }

export class LiveStays {
  houses: StHouse[] = []; orders: StOrder[] = []; H: LiveHotel; private n = 0; private seen = new Set<string>(); private rateAt = new Map<string, { h: StHouse; r: StRate; room: StRoom }>();
  /** `by` is the house's own desk: the cloud acts for it by the rules the guest saw. */
  constructor(public B: LiveBooking, private by: string) {
    this.H = new LiveHotel(B);
    B.taxesOn.push((s, a, _t, net) => { const x = this.byService(s.id); if (!x || !x.r.meal || !net.length) return []; const l = this.meals(a, net.length); return l ? [{ tag: `meal:${x.r.board}`, n: net.length, each: Math.round((x.r.meal * l) / 2), amount: Math.round((x.r.meal * l) / 2) * net.length }] : []; });
  }
  /** Meals in half portions for one night: children under twelve pay half, the smallest nothing. */
  private meals(a: BkAsk, nights: number): number { if (!nights) return 0; const y = a.young ?? []; return (a.guests - y.length) * 2 + y.reduce((n, x) => n + (x >= 12 ? 2 : x >= SY.party.bed_from ? 1 : 0), 0); }
  private byService(id: string): { h: StHouse; r: StRate; room: StRoom } | undefined { return this.rateAt.get(`s:${id}`); }
  house(id: string): StHouse | undefined { return this.houses.find((h) => h.id === id); }
  rate(id: string): { h: StHouse; r: StRate; room: StRoom } | undefined { return this.rateAt.get(id); }
  /** A house of this shop. Each way to sell a room becomes a service of the engine on the room's own units. */
  add(x: Omit<StHouse, "place" | "rooms" | "rates"> & { zone: string; currency: string; taxes: readonly Omit<HtTax, "id">[]; rooms: readonly (Omit<StRoom, "units"> & { n: number; price: number })[]; rates: readonly { room: string; board: StBoard; meal: number; cancel: StCancel; there: boolean; bp: number }[]; seasons?: readonly { from: string; to: string; days: readonly number[] | null; minutes: null; bp: number }[] }): StHouse {
    const { zone, currency, taxes, rooms, rates, seasons, ...rest } = x, place = this.B.addPlace(x.name, zone, this.by).id!, h: StHouse = { ...rest, place, rooms: rooms.map(({ n, price: _p, ...r }) => ({ ...r, units: Array.from({ length: n }, (_, i) => this.B.addUnit({ place, name: `${r.name} ${i + 1}`, kind: "room", fits: r.fits + r.young + 1, by: this.by }).id!) })), rates: [] };
    this.H.setTaxes(place, taxes, this.by);
    rates.forEach((r, i) => { const from = rooms.find((q) => q.id === r.room)!, room = h.rooms.find((q) => q.id === r.room)!, s = this.B.addService({ place, name: x.name, way: "nights", kind: "stay", price: Math.round((from.price * r.bp) / 10_000), currency, needs: [room.units], rule: r.cancel === "free" ? "flexible" : r.cancel === "part" ? "standard" : "fixed", late_bp: 5000, no_show_bp: 10_000, enter: x.rules.enter, leave: x.rules.leave, cash: r.there, seasons: seasons ?? [], long_hold_s: 7200, by: this.by });
      if (!s.ok) throw new Error(s.why); const rate: StRate = { id: `${x.id}-${i + 1}`, room: r.room, service: s.id!, board: r.board, meal: r.meal, cancel: r.cancel, there: r.there, later: r.cancel === "free" }, e = { h, r: rate, room }; h.rates.push(rate); this.rateAt.set(rate.id, e); this.rateAt.set(`s:${s.id!}`, e); });
    this.houses.push(h); return h;
  }

  /** A house as its own cloud keeps it: its rooms and prices are services of the engine already. */
  put(h: StHouse): void { this.houses = [...this.houses.filter((x) => x.id !== h.id), h]; for (const r of h.rates) { const e = { h, r, room: h.rooms.find((q) => q.id === r.room)! }; this.rateAt.set(r.id, e); this.rateAt.set(`s:${r.service}`, e); } }
  rateOf(service: string): StRate | undefined { return this.byService(service)?.r; }

  // ---- the price
  private to(a: Pick<StAsk, "date" | "nights">, g: StGroup): BkAsk { return { date: a.date, nights: a.nights, guests: g.guests + g.young.length, young: g.young }; }
  /** The whole price of one room sold one way, or why it cannot be booked. */
  quote(rate: string, a: Pick<StAsk, "date" | "nights">, g: StGroup): BkQuote | string {
    const x = this.rate(rate); if (!x) return "no_room"; if (!stFits(x.room, g)) return "too_small"; if (g.young.length && !x.h.rules.children) return "no_children"; if (!stWhole(a.nights) || a.nights < 1 || a.nights > SY.nights_max) return "nights"; const ask = this.to(a, g); return this.B.can(x.r.service, ask) ?? this.B.quote(x.r.service, ask);
  }
  /** The house's own price for a guest who slept there before; it stands beside no other code. */
  regular(h: StHouse, payer: string, total: number): { ref: string; amount: number } | null { const bp = h.regular_bp ?? 0; return bp && (this.regulars.get(h.id)?.has(payer) || this.orders.some((o) => o.house === h.id && o.payer === payer && o.state === "booked" && this.bookings(o).every((b) => b.state === "checked_in" && b.to <= this.B.now()))) ? { ref: "regular", amount: Math.floor((total * bp) / 10_000) } : null; }
  regulars = new Map<string, Set<string>>();
  /** How many rooms of a kind are free for all of the nights: the true number. */
  left(h: StHouse, room: string, a: Pick<StAsk, "date" | "nights">): number { const r = h.rooms.find((x) => x.id === room), s = this.B.place(h.place); if (!r || !s) return 0; const from = bkAt(a.date, h.rules.enter, s.zone), to = bkAt(bkDay(a.date, a.nights), h.rules.leave, s.zone); return r.units.filter((u) => this.B.unitFree(this.B.unit(u)!, from, to)).length; }
  /** The cheapest rooms of one house for this party, each group in one room, or null. */
  cheapest(h: StHouse, a: StAsk, ok: (r: StRate, room: StRoom) => boolean = () => true): StWhole | null {
    const g = stGroups(a); if (!g || (a.pets && !h.rules.pets) || (a.young.length && !h.rules.children)) return null; const used = new Map<string, number>(), rooms: StWhole["rooms"] = [];
    for (const group of [...g].sort((x, y) => y.guests + y.young.length - x.guests - x.young.length)) {
      const l = h.rates.flatMap((r) => { const room = h.rooms.find((q) => q.id === r.room)!; if (!ok(r, room) || this.left(h, r.room, a) <= (used.get(r.room) ?? 0)) return []; const q = this.quote(r.id, a, group); return typeof q === "string" ? [] : [{ rate: r.id, group, quote: q, room: r.room }]; }).sort((x, y) => x.quote.total - y.quote.total); if (!l.length) return null;
      used.set(l[0]!.room, (used.get(l[0]!.room) ?? 0) + 1); rooms.push({ rate: l[0]!.rate, group, quote: l[0]!.quote });
    }
    return this.whole(rooms, a.nights);
  }
  private whole(rooms: StWhole["rooms"], nights: number): StWhole { const total = sum(rooms.map((r) => r.quote.total)); return { rooms, total, night: Math.round(total / nights), currency: rooms[0]!.quote.currency }; }
  /** The rooms the guest chose, each group in the smallest that is large enough; or why it does not work. */
  chosen(h: StHouse, a: StAsk, picks: readonly StPick[]): StWhole | string {
    const n = sum(picks.map((p) => p.n)), g = stGroups({ ...a, rooms: n }); if (!n) return "none"; if (!g) return a.adults < n ? "too_many_rooms" : "party"; const beds = picks.flatMap((p) => Array.from({ length: p.n }, () => this.rate(p.rate)!)).sort((x, y) => y.room.fits + y.room.young - x.room.fits - x.room.young), groups = this.over(beds.map((b) => b.room), a); if (!groups) return "too_small";
    const by = new Map<string, number>(); for (const b of beds) by.set(b.room.id, (by.get(b.room.id) ?? 0) + 1); for (const [room, k] of by) if (this.left(h, room, a) < k) return "full"; const out: StWhole["rooms"] = [];
    for (let i = 0; i < beds.length; i++) { const q = this.quote(beds[i]!.r.id, a, groups[i]!); if (typeof q === "string") return q; out.push({ rate: beds[i]!.r.id, group: groups[i]!, quote: q }); } return this.whole(out, a.nights);
  }
  /** People over rooms of different sizes: everyone needs a bed, and each room a grown-up. */
  private over(rooms: readonly StRoom[], a: Pick<StAsk, "adults" | "young">): StGroup[] | null {
    const g = rooms.map((): StGroup => ({ guests: 1, young: [] })); let left = a.adults - rooms.length; if (left < 0) return null; const place = (put: (x: StGroup) => StGroup): boolean => { const i = rooms.map((r, k) => ({ k, free: r.fits - g[k]!.guests - g[k]!.young.length, ok: stFits(r, put(g[k]!)) })).filter((x) => x.ok).sort((x, y) => y.free - x.free || g[x.k]!.guests + g[x.k]!.young.length - g[y.k]!.guests - g[y.k]!.young.length)[0]; if (!i) return false; g[i.k] = put(g[i.k]!); return true; };
    for (; left > 0; left--) if (!place((x) => ({ ...x, guests: x.guests + 1 }))) return null; for (const y of [...a.young].sort((p, q) => q - p)) if (!place((x) => ({ ...x, young: [...x.young, y] }))) return null; return g;
  }

  // ---- finding
  /** Every house that can really take this party. A house that is full on the day is shown on the nearest day it is free, when the guest can move. */
  find(where: string, a: StAsk, f: Partial<StFilter> = {}, sort: StSort = "best", flex = 0): StRow[] {
    const rows: StRow[] = [], ok = (r: StRate, room: StRoom): boolean => (!f.board || r.board !== "none") && (!f.free || r.cancel === "free") && (!f.there || r.there) && (f.room ?? []).every((k) => room.has.includes(k)) && (room.bedrooms ?? 0) >= (f.bedrooms ?? 0) && (room.baths ?? 0) >= (f.baths ?? 0);
    for (const h of this.houses) {
      if (where && ![h.city, h.area, h.name, h.id].includes(where) && !h.near.some((x) => x.name === where)) continue; if (f.kinds?.length && !f.kinds.includes(h.kind)) continue; if (f.stars?.length && !f.stars.includes(h.stars)) continue; if (f.score && (h.score?.tenths ?? 0) < f.score) continue; if (f.area && h.area !== f.area) continue; if (f.near_m && h.middle_m > f.near_m) continue; if (!(f.has ?? []).every((k) => h.has.includes(k))) continue;
      if ((f.areas?.length && !f.areas.includes(h.area)) || (f.chains?.length && !f.chains.includes(h.chain ?? "")) || (f.grown && h.rules.children) || (f.green && !h.green) || !(f.speaks ?? []).every((k) => h.speaks?.includes(k)) || !(f.parts ?? []).every((k) => (h.score?.parts[k] ?? 0) >= SY.score_high)) continue;
      for (const d of Array.from({ length: flex * 2 + 1 }, (_, i) => (i % 2 ? (i + 1) / 2 : -i / 2))) { const date = bkDay(a.date, d), best = this.cheapest(h, { ...a, date }, ok); if (!best) continue; if (f.most && best.night > f.most) break; rows.push({ house: h, best, date, other_day: d !== 0, left: Math.min(...best.rooms.map((r) => this.left(h, this.rate(r.rate)!.r.room, { ...a, date }))) }); break; }
    }
    const low = Math.min(...rows.map((r) => r.best.total), Number.MAX_SAFE_INTEGER), worth = (r: StRow): number => r.best.total / Math.max(1, low) - (r.house.score?.tenths ?? 60) / 40 + r.house.middle_m / 20_000 + (r.other_day ? 0.3 : 0);      // price, score and distance; nobody pays to come first
    const by: Record<StSort, (r: StRow) => number> = { best: worth, price: (r) => r.best.total, score: (r) => -(r.house.score?.tenths ?? 0), stars: (r) => -r.house.stars, near: (r) => r.house.middle_m }; return rows.sort((x, y) => by[sort](x) - by[sort](y) || x.best.total - y.best.total || (x.house.id < y.house.id ? -1 : 1));
  }
  /** The lowest price of one house, or of a whole town, from each first night on. */
  low(where: string, a: StAsk): { total: number; currency: string } | null { const r = this.find(where, a, {}, "price")[0]; return r ? { total: r.best.total, currency: r.best.currency } : null; }

  // ---- extras
  /** What an extra costs for this stay. n: how many cots, cars or animals; people for a meal. */
  extra(h: StHouse, kind: StExtraKind, n: number, nights: number): number | null { const x = h.extras.find((e) => e.kind === kind); return !x || !stWhole(n) || n < 1 || n > x.most ? null : x.price * n * (x.per === "stay" ? 1 : nights); }

  // ---- booking
  get(id: string): StOrder | undefined { return this.orders.find((o) => o.id === id); }
  bookings(o: StOrder): Bk[] { return o.rooms.map((r) => this.B.get(r.booking)!); }
  lines(o: Pick<StOrder, "extras" | "cover" | "off">, quotes: readonly BkQuote[]): StLine[] {
    const by = new Map<string, StLine>(), put = (what: StLine["what"], tag: string, n: number, amount: number): void => { const x = by.get(`${what}|${tag}`); if (x) { x.n += n; x.amount += amount; } else by.set(`${what}|${tag}`, { what, tag, n, amount }); };
    for (const q of quotes) for (const l of q.lines) if (l.what === "add") continue; else if (l.what === "code") put("code", "", 1, l.amount); else if (l.what === "offer" && l.tag === "again") put("code", "regular", 1, l.amount); else if (l.what === "tax") put(l.tag.startsWith("meal:") ? "meal" : "tax", l.tag.replace("meal:", ""), l.n, l.amount); else put("rooms", "", l.what === "night" ? 1 : 0, l.amount); for (const e of o.extras) put("extra", e.kind, e.n, e.amount); if (o.cover) put("cover", o.cover.insurer, 1, o.cover.amount); if (o.off) put("code", o.off.ref === "regular" ? "regular" : "", 1, -o.off.amount); return [...by.values()];
  }
  total(o: StOrder): number { return sum(this.lines(o, this.bookings(o).filter((b) => !["cancelled", "released"].includes(b.state)).map((b) => b.quote)).map((l) => l.amount)); }
  paidIn(o: StOrder): number { return sum(o.paid.map((p) => p.amount)); }
  /** All of the rooms or none: they are held while the guest pays. */
  start(house: string, a: StAsk, picks: readonly StPick[], payer: string, x: { how: StPay; extras?: readonly { kind: StExtraKind; n: number }[]; cover?: StOrder["cover"]; off?: StOrder["off"]; wants?: readonly StWant[]; note?: string; arrive?: string; work?: StOrder["work"]; names?: readonly string[]; /** The very rooms wanted, for each way to buy. */ prefer?: Readonly<Record<string, readonly string[]>> }): StRes {
    const h = this.house(house), w = h ? this.chosen(h, a, picks) : "no_house"; if (typeof w === "string" || !h) return stNo(String(w)); if (!payer.trim()) return stNo("customer"); const rates = w.rooms.map((r) => this.rate(r.rate)!.r); if ((x.how === "there" && rates.some((r) => !r.there)) || (x.how === "later" && rates.some((r) => !r.later))) return stNo("pay_first");
    const due = x.how === "later" ? this.dueBy(w) : null; if (x.how === "later" && due === null) return stNo("too_near"); const extras = (x.extras ?? []).map((e) => ({ kind: e.kind, n: e.n, amount: this.extra(h, e.kind, e.n, a.nights) })); if (extras.some((e) => e.amount === null)) return stNo("extras"); if ((x.wants ?? []).includes("one_bed") && (x.wants ?? []).includes("two_beds")) return stNo("wants");
    const rooms: StOrder["rooms"] = [], same = new Map(Object.entries(x.prefer ?? {}).map(([k, l]) => [k, [...l]])); for (const [i, r] of w.rooms.entries()) { const own = same.get(r.rate)?.shift(), b = this.B.hold(this.rate(r.rate)!.r.service, { ...this.to(a, r.group), ...(own ? { prefer: own } : {}) }, { customer: payer, source: "lynkbooking" }); if (!b.ok) { for (const q of rooms) this.B.cancel(q.booking, "customer", payer); return stNo("full"); } rooms.push({ booking: b.id!, rate: r.rate, group: r.group, who: x.names?.[i] ?? "", code: "" }); }
    const t = this.B.now(), id = `so${++this.n}`; this.orders.push({ id, house, ask: { ...a, rooms: rooms.length }, rooms, extras: extras as StOrder["extras"], cover: x.cover ?? null, off: x.off ?? null, how: x.how, due, payer, state: "held", arrive: x.arrive ?? "", wants: (x.wants ?? []).map((kind) => ({ kind, answer: "asked" })), note: (x.note ?? "").trim(), work: x.work ?? null, until: Math.min(...rooms.map((r) => this.B.get(r.booking)!.until!)), made: t, paid: [], owed: 0, back: [], parts: [], lender: "", next: null, asked: "", log: [{ t, what: "made" }] }); return { ok: true, id };
  }
  /** When the money of a "pay later" is due: two days before free cancelling ends, or null when that is already near. */
  dueBy(w: Pick<StWhole, "rooms">): number | null { const l = w.rooms.map((r) => r.quote.free_until); if (l.some((x) => x === null)) return null; const due = Math.min(...(l as number[])) - SY.later.before_s; return due > this.B.now() ? due : null; }
  private say(o: StOrder, what: string): void { o.log.push({ t: this.B.now(), what }); }
  /** Booked without paying now: at the house, or later. Extras and cover are then paid with it. */
  book(id: string): StRes { const o = this.get(id); if (!o || o.state !== "held" || o.how === "now") return stNo("not_now"); if (this.B.now() >= o.until) { o.state = "ended"; return stNo("over"); } for (const r of o.rooms) { const s = this.B.service(this.B.get(r.booking)!.service)!, was = s.cash; s.cash = true; const b = this.B.book(r.booking); s.cash = was; if (!b.ok) return stNo(b.why!); r.code = b.code ?? ""; } o.state = "booked"; this.say(o, "booked"); return { ok: true, id }; }
  share(id: string, who: readonly string[]): StRes { const o = this.get(id), n = who.length; if (!o || o.state !== "held" || o.paid.length || o.parts.length || n < 2 || n > 9 || new Set(who).size !== n) return stNo("not_now"); const all = this.total(o), each = Math.floor(all / n); o.parts = who.map((w, i) => ({ who: w, amount: each + (i < all - each * n ? 1 : 0), ref: "" })); for (const r of o.rooms) o.until = this.B.keep(r.booking, o.payer).until ?? o.until; return { ok: true, id }; }
  /** Asks the provider. A gift card pays first; one request waits at a time. */
  pay(id: string): StRes & { ask?: number } {
    const o = this.get(id); if (!o) return stNo("no_order"); if (o.next?.paying) return { ok: true, id, ask: o.next.ask }; if (o.state === "booked" && o.how !== "now") { const ask = this.total(o) - this.paidIn(o); return ask > 0 ? { ok: true, id, ask } : stNo("not_now"); }
    if (o.state !== "held") return stNo(o.state === "paying" ? "waits" : "not_now"); if (this.B.now() >= o.until) { this.end(o); return stNo("over"); } o.state = "paying"; return { ok: true, id, ask: this.total(o) - this.paidIn(o) };
  }
  private end(o: StOrder): void { o.state = "ended"; o.owed = this.paidIn(o) - sum(o.back.map((b) => b.amount)); for (const r of o.rooms) this.B.cancel(r.booking, "customer", o.payer); this.say(o, "ended"); }
  notPaid(id: string): StRes { const o = this.get(id); if (!o) return stNo("no_order"); if (o.next?.paying) { o.next.paying = false; return { ok: true, id }; } if (o.state === "booked") return { ok: true, id }; if (o.state !== "paying") return stNo("not_now"); o.state = "held"; o.lender = ""; return { ok: true, id }; }
  /** The provider's answer, once for each reference. The rooms are booked when all of it is in; money that comes too late is owed back in full. */
  paid(id: string, amount: number, ref: string, x: { how?: "card" | "gift"; who?: string } = {}): StRes {
    const o = this.get(id); if (!o) return stNo("no_order"); if (!ref || !stWhole(amount) || !amount) return stNo("not_whole"); if (this.seen.has(ref)) return { ok: true, id }; const t = this.B.now();
    if (o.next?.paying) { if (amount !== o.next.ask) return stNo("part"); this.seen.add(ref); o.paid.push({ amount, ref, how: "card", t }); return this.done(o); }
    if (o.parts.length) { const p = o.parts.find((q) => q.who === x.who); if (!p || p.ref || p.amount !== amount) return stNo("part"); p.ref = ref; } this.seen.add(ref); o.paid.push({ amount, ref, how: x.how ?? "card", t });
    if (o.state === "booked") { this.level(o); return { ok: true, id }; } if (["ended", "cancelled"].includes(o.state)) { o.owed += amount; return stNo("over"); } if (this.paidIn(o) < this.total(o)) return { ok: true, id };
    for (const r of o.rooms) { const b = this.B.get(r.booking)!, p = this.B.paid(r.booking, b.quote.total, `${ref}:${r.booking}`); if (!p.ok) { this.end(o); return stNo("full"); } r.code = p.code ?? r.code; } o.state = "booked"; this.say(o, "booked"); this.level(o); return { ok: true, id };
  }
  /** More was paid than the stay costs now: the difference is owed back. */
  private level(o: StOrder): void { o.owed = Math.max(0, this.paidIn(o) - sum(o.back.map((b) => b.amount)) - this.total(o) - this.fees(o)); }
  private fees(o: StOrder): number { return sum(this.bookings(o).map((b) => b.fee)); }
  lend(id: string, lender: string): StRes { const o = this.get(id); if (!o || !lender.trim() || o.paid.length) return stNo("not_now"); const r = this.pay(id); if (r.ok) o.lender = lender; return r; }
  lent(id: string, ok: boolean, ref: string): StRes { const o = this.get(id); if (!o?.lender || o.state !== "paying") return stNo("not_now"); if (ok) return this.paid(id, this.total(o), ref); o.lender = ""; return this.notPaid(id); }
  /** Holds that ran out end; a stay to be paid later that was not paid in time ends and costs nothing. */
  tick(): string[] { const t = this.B.now(), out: string[] = []; for (const o of this.orders) { if (["held"].includes(o.state) && t >= o.until) { this.end(o); out.push(o.id); } if (o.state === "booked" && o.how === "later" && o.due !== null && t >= o.due && this.paidIn(o) < this.total(o)) { for (const r of o.rooms) this.B.cancel(r.booking, "customer", o.payer); o.state = "cancelled"; o.owed = this.paidIn(o); this.say(o, "not_paid"); out.push(o.id); } } return out; }

  // ---- after booking
  begins(o: StOrder): number { return Math.min(...this.bookings(o).map((b) => b.from)); }
  /** The house's answer to a wish. */
  wish(id: string, kind: StWant, yes: boolean): StRes { const w = this.get(id)?.wants.find((x) => x.kind === kind); if (!w || w.answer !== "asked") return stNo("not_now"); w.answer = yes ? "yes" : "no"; return { ok: true, id }; }
  addWish(id: string, kind: StWant): StRes { const o = this.get(id); if (!o || o.state !== "booked" || o.wants.some((w) => w.kind === kind) || this.begins(o) <= this.B.now()) return stNo("not_now"); o.wants.push({ kind, answer: "asked" }); return { ok: true, id }; }
  private free(o: StOrder): boolean { return this.bookings(o).every((b) => this.B.feeNow(b) === 0); }
  /** Other nights for the whole booking: the price of each room now, beside what was booked. Nothing changes yet. */
  otherNights(id: string, date: string, nights: number): StRes { return this.look(id, { kind: "nights", date, nights, index: -1, rate: "", group: null, extras: [] }); }
  /** The same nights at today's price. */
  sameAgain(id: string): StRes { const o = this.get(id); return o ? this.look(id, { kind: "nights", date: o.ask.date, nights: o.ask.nights, index: -1, rate: "", group: null, extras: [] }, true) : stNo("no_order"); }
  otherRoom(id: string, index: number, rate: string): StRes { const o = this.get(id); return o ? this.look(id, { kind: "room", date: o.ask.date, nights: o.ask.nights, index, rate, group: null, extras: [] }) : stNo("no_order"); }
  oneMore(id: string, rate: string, group: StGroup): StRes { const o = this.get(id); return o ? this.look(id, { kind: "more", date: o.ask.date, nights: o.ask.nights, index: -1, rate, group, extras: [] }) : stNo("no_order"); }
  moreExtras(id: string, l: readonly { kind: StExtraKind; n: number }[]): StRes { const o = this.get(id), h = o && this.house(o.house); if (!o || !h) return stNo("no_order"); const extras = l.map((e) => ({ kind: e.kind, n: e.n, amount: this.extra(h, e.kind, e.n, o.ask.nights) ?? -1 })); return !extras.length || extras.some((e) => e.amount < 0) ? stNo("extras") : this.look(id, { kind: "extras", date: o.ask.date, nights: o.ask.nights, index: -1, rate: "", group: null, extras }); }
  private look(id: string, x: Pick<StNext, "kind" | "date" | "nights" | "index" | "rate" | "group" | "extras">, again = false): StRes {
    const o = this.get(id); if (!o || o.state !== "booked" || o.next?.paying || this.begins(o) <= this.B.now()) return stNo("not_now"); const h = this.house(o.house)!, was = this.total(o), a = { date: x.date, nights: x.nights }; let now = was;
    if (x.kind === "nights") { if (!again && x.date === o.ask.date && x.nights === o.ask.nights) return stNo("same"); let n = 0; for (const r of o.rooms) { const q = this.B.canMove(r.booking, this.to(a, r.group)); if (typeof q === "string") return stNo(q); n += q.total; } const ex = o.extras.map((e) => ({ ...e, amount: this.extra(h, e.kind, e.n, x.nights)! })); now = n + sum(ex.map((e) => e.amount)) + (o.cover?.amount ?? 0) - (o.off?.amount ?? 0); }
    else if (x.kind === "room") { const r = o.rooms[x.index]; if (!r || r.rate === x.rate) return stNo("same"); const q = this.quote(x.rate, a, r.group); if (typeof q === "string") return stNo(q); now = was - this.B.get(r.booking)!.quote.total + q.total; }
    else if (x.kind === "more") { const q = this.quote(x.rate, a, x.group!); if (typeof q === "string") return stNo(q); now = was + q.total; }
    else { const had = (k: StExtraKind): number => o.extras.find((e) => e.kind === k)?.amount ?? 0; now = was + sum(x.extras.map((e) => Math.max(0, e.amount - had(e.kind)))); }
    const owes = o.how === "now" || this.paidIn(o) > 0; o.next = { ...x, was, now, ask: owes ? Math.max(0, now - was) : 0, free: x.kind === "more" || x.kind === "extras" || this.free(o), paying: false }; return { ok: true, id };
  }
  drop(id: string): StRes { const o = this.get(id); if (!o?.next || o.next.paying) return stNo("not_now"); o.next = null; return { ok: true, id }; }
  /** The guest's yes to exactly this price. With nothing to pay it is done at once; a change after free cancelling waits for the house. */
  yes(id: string, now: number): StRes & { ask?: number; house?: boolean } { const o = this.get(id), x = o?.next; if (!o || !x || x.paying) return stNo("not_now"); if (x.now !== now) return stNo("changed"); if (!x.free) { o.asked = "sent"; return { ok: true, id, house: true }; } if (x.ask) { x.paying = true; return { ok: true, id, ask: x.ask }; } return this.done(o); }
  /** The house's answer to a change that was not free any more. */
  houseSays(id: string, ok: boolean): StRes & { ask?: number } { const o = this.get(id); if (!o || o.asked !== "sent") return stNo("not_now"); o.asked = ok ? "" : "no"; if (!ok) { o.next = null; return { ok: true, id }; } o.next!.free = true; return this.yes(id, o.next!.now); }
  private done(o: StOrder): StRes {
    const x = o.next!, a = { date: x.date, nights: x.nights }, by = this.by; o.next = null; const settle = (b: string): void => { const k = this.B.get(b)!, more = k.quote.total - this.B.paidIn(k) + sum(k.back.map((p) => p.amount)); if (o.how === "now" && more > 0) this.B.paid(b, more, `move:${b}:${this.B.now()}:${k.paid.length}`); };
    if (x.kind === "nights") { for (const r of o.rooms) { const c = this.B.change(r.booking, this.to(a, r.group), by); if (!c.ok) { o.asked = "no"; return stNo(c.why!); } r.code = c.code ?? r.code; settle(r.booking); } const h = this.house(o.house)!; o.extras = o.extras.map((e) => ({ ...e, amount: this.extra(h, e.kind, e.n, x.nights)! })); o.ask = { ...o.ask, ...a }; if (o.due !== null) o.due = this.dueBy({ rooms: o.rooms.map((r) => ({ rate: r.rate, group: r.group, quote: this.B.get(r.booking)!.quote })) }) ?? this.B.now() + 86_400; }
    else if (x.kind === "room" || x.kind === "more") {
      const r = x.kind === "room" ? o.rooms[x.index]! : null, group = r?.group ?? x.group!, s = this.rate(x.rate)!.r.service, b = this.B.hold(s, this.to(a, group), { customer: o.payer, source: "lynkbooking" }); if (!b.ok) { o.asked = "no"; this.level(o); return stNo("full"); } let code = "";
      if (o.how === "now") code = this.B.paid(b.id!, this.B.get(b.id!)!.quote.total, `move:${b.id}`).code ?? ""; else { const sv = this.B.service(s)!, was = sv.cash; sv.cash = true; code = this.B.book(b.id!).code ?? ""; sv.cash = was; } const row = { booking: b.id!, rate: x.rate, group, who: r?.who ?? "", code }; if (r) { this.B.cancel(r.booking, "business", by); o.rooms[x.index] = row; } else { o.rooms.push(row); o.ask = { ...o.ask, rooms: o.rooms.length, adults: o.ask.adults + group.guests, young: [...o.ask.young, ...group.young] }; }
    } else for (const e of x.extras) { const i = o.extras.findIndex((q) => q.kind === e.kind); if (i < 0) o.extras.push(e); else if (e.amount > o.extras[i]!.amount) o.extras[i] = e; }
    this.say(o, x.kind); this.level(o); return { ok: true, id: o.id };
  }
  /** What cancelling costs now, for the whole booking or one room, line by line. */
  cancelling(id: string, index = -1): { fee: number; extras: number; cover: number; back: number; until: number | null } | null {
    const o = this.get(id); if (!o || o.state !== "booked" || this.begins(o) <= this.B.now()) return null; const l = this.bookings(o), some = index < 0 || o.rooms.length < 2 ? l : [l[index]!], all = some.length === l.length, t = this.B.now(), fee = sum(some.map((b) => Math.min(this.B.feeNow(b), b.quote.total))), extras = all && t <= this.begins(o) - SY.extras.back_s ? sum(o.extras.map((e) => e.amount)) : 0, cover = all && o.cover && t < o.made + 14 * 86_400 ? o.cover.amount : 0, u = some.map((b) => b.quote.free_until);
    const paid = this.paidIn(o) - sum(o.back.map((b) => b.amount)), kept = all ? fee + sum(o.extras.map((e) => e.amount)) - extras + (o.cover?.amount ?? 0) - cover : this.total(o) - sum(some.map((b) => b.quote.total)) + fee; return { fee, extras, cover, back: Math.max(0, paid - Math.max(0, kept - (all && fee ? o.off?.amount ?? 0 : 0))), until: u.some((x) => x === null) ? null : Math.min(...(u as number[])) };
  }
  cancel(id: string, back: number, index = -1): StRes {
    const o = this.get(id), c = this.cancelling(id, index); if (!o || !c) return stNo("not_now"); if (c.back !== back) return stNo("changed"); const one = index >= 0 && o.rooms.length > 1; for (const r of one ? [o.rooms[index]!] : o.rooms) this.B.cancel(r.booking, "customer", o.payer); o.owed += back; if (!one) { o.state = "cancelled"; this.say(o, "cancelled"); } else { const r = o.rooms[index]!; o.ask = { ...o.ask, rooms: o.rooms.length - 1, adults: o.ask.adults - r.group.guests, young: o.rooms.filter((q) => q !== r).flatMap((q) => q.group.young) }; o.rooms.splice(index, 1); this.say(o, "one_less"); } return { ok: true, id };
  }
  /** The provider confirmed that money went back. Never more than is owed. */
  refunded(id: string, amount: number, ref: string): StRes { const o = this.get(id); if (!o || !ref || !stWhole(amount) || !amount) return stNo("not_whole"); if (o.back.some((b) => b.ref === ref)) return { ok: true, id }; if (amount > o.owed) return stNo("more_than_owed"); o.back.push({ amount, ref, t: this.B.now() }); o.owed -= amount; if (!o.owed) for (const b of this.B.bookings) if (b.customer === o.payer && b.owed_back && this.byService(b.service)) this.B.refunded(b.id, b.owed_back, `${ref}:${b.id}`); return { ok: true, id }; }
  // ---- while the guest is there
  private here(o: StOrder | undefined): o is StOrder { return !!o && o.state === "booked" && this.bookings(o).every((b) => b.state === "checked_in" && b.to > this.B.now()); }
  /** More nights in the same rooms, from the day the stay ends: the price, and whether the guest may stay where they are. */
  longerPrice(id: string, nights: number): (StWhole & { same: boolean }) | string {
    const o = this.get(id); if (!this.here(o)) return "not_now"; if (!stWhole(nights) || nights < 1 || nights > SY.nights_max) return "nights"; const a = { date: this.days(o).to, nights }, rooms: StWhole["rooms"] = []; let same = true; const taken = new Map<string, number>();
    for (const r of o.rooms) { const x = this.rate(r.rate)!, n = taken.get(x.room.id) ?? 0; if (this.left(x.h, x.room.id, a) <= n) return "full"; taken.set(x.room.id, n + 1); const q = this.quote(r.rate, a, r.group); if (typeof q === "string") return q; if (this.B.can(x.r.service, { ...this.to(a, r.group), prefer: this.B.get(r.booking)!.units[0]! }) !== null) same = false; rooms.push({ rate: r.rate, group: r.group, quote: q }); }
    return { ...this.whole(rooms, nights), same };
  }
  /** The further nights are a booking of their own right after this one, so a change of one never touches the other. */
  longer(id: string, nights: number, total: number): StRes {
    const o = this.get(id), w = this.longerPrice(id, nights); if (!o || typeof w === "string") return stNo(typeof w === "string" ? w : "no_order"); if (w.total !== total) return stNo("changed"); const count = new Map<string, number>(), prefer: Record<string, string[]> = {}; for (const r of o.rooms) { count.set(r.rate, (count.get(r.rate) ?? 0) + 1); if (w.same) (prefer[r.rate] ??= []).push(this.B.get(r.booking)!.units[0]!); }
    return this.start(o.house, { ...o.ask, date: this.days(o).to, nights }, [...count].map(([rate, n]) => ({ rate, n })), o.payer, { how: o.how === "there" ? "there" : "now", prefer });
  }
  /** The days a guest may still leave on, before the last one; today too when the house did not put right what was wrong. */
  lastDays(id: string, none = false): string[] { const o = this.get(id); if (!this.here(o)) return []; const h = this.house(o.house)!, z = this.B.place(h.place)!.zone, { from, to } = this.days(o), out: string[] = []; for (let d = none ? from : bkDay(from, 1); d < to; d = bkDay(d, 1)) if (bkAt(d, h.rules.leave, z) > this.B.now() || (none && d === bkDate(this.B.now(), z))) out.push(d); return out; }
  /** The price of a stay that ends on this day; `none`: the house keeps nothing of the rest. */
  cut(b: Bk, rate: string, date: string, none: boolean): BkQuote {
    const keep = none ? 0 : SY.leave_early.keeps[this.rate(rate)!.r.cancel], night = b.quote.lines.filter((l) => l.what === "night"), rest = night.filter((l) => l.tag >= date), kept = rest.slice(0, keep < 0 ? rest.length : keep), slept = night.filter((l) => l.tag < date), q = this.B.quote(b.service, { ...b.ask, nights: slept.length });
    const part = [...slept, ...kept].reduce((n, l) => n + l.amount, 0), all = night.reduce((n, l) => n + l.amount, 0), less = b.quote.lines.filter((l) => !["night", "tax"].includes(l.what)).map((l) => (l.amount < 0 ? { ...l, amount: -Math.floor((-l.amount * part * 2 + all) / (2 * all)) } : l));      // what was taken off counts for the nights that are paid
    const tax = b.quote.lines.filter((l) => l.what === "tax").flatMap((l) => { const w = typeof q === "string" ? undefined : q.lines.find((x) => x.what === "tax" && x.tag === l.tag); return w ? [{ ...w, amount: Math.min(w.amount, l.amount) }] : []; }), lines = [...slept, ...kept, ...tax, ...less]; return { ...b.quote, lines, total: sum(lines.map((l) => l.amount)) };
  }
  /** Leaving before the last night, to the smallest unit of money: what the nights slept cost, what the house keeps and what goes back. */
  leaving(id: string, date: string, none = false): { slept: number; keeps: number; back: number } | null {
    const o = this.get(id); if (!this.here(o) || !this.lastDays(id, none).includes(date)) return null; const l = this.bookings(o), full = l.map((b, i) => this.cut(b, o.rooms[i]!.rate, date, none)), bare = l.map((b, i) => this.cut(b, o.rooms[i]!.rate, date, true)), at = (q: BkQuote[]): number => sum(q.map((x) => x.total)), rest = this.total(o) - at(l.map((b) => b.quote)), now = at(full) + rest;
    return { slept: at(bare), keeps: at(full) - at(bare), back: Math.max(0, this.paidIn(o) - sum(o.back.map((b) => b.amount)) - o.owed - now) };
  }
  endOf(b: Bk, date: string): number { const s = this.B.service(b.service)!, z = this.B.place(s.place)!.zone; return Math.max(b.from + 60, this.B.now(), bkAt(date, s.leave, z)); }
  leave(id: string, date: string, back: number, none = false): StRes {
    const o = this.get(id), x = this.leaving(id, date, none); if (!o || !x) return stNo("not_now"); if (x.back !== back) return stNo("changed"); const h = this.house(o.house)!, z = this.B.place(h.place)!.zone, l = this.bookings(o).map((b, i) => ({ b, q: this.cut(b, o.rooms[i]!.rate, date, none) }));
    for (const { b, q } of l) this.B.endsAt(b.id, Math.max(b.from + 60, this.B.now(), bkAt(date, h.rules.leave, z)), q, this.by); o.ask = { ...o.ask, nights: Math.round((Date.parse(date) - Date.parse(o.ask.date)) / 86_400_000) }; this.say(o, "leaves_early"); this.level(o); return { ok: true, id };
  }
  /** The days a stay covers, first and last. */
  days(o: StOrder): { from: string; to: string } { const z = this.B.place(this.house(o.house)!.place)!.zone, b = this.bookings(o)[0]!; return { from: bkDate(b.from, z), to: bkDate(b.to, z) }; }
}
