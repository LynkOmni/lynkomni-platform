/** The full page of places to sleep on live bookings, to try without a server (LynkBooking section 8): a practice cloud inside the page that answers the calls of services/booking_houses.py and
 *  services/booking_orders.py with the same engine (ts/src/booklive.ts), on the sample town's houses. Nothing here is real and nothing leaves the device. */
import type { BdAnswer, BdGroup, BdHouse, BdKeep, BdRoom, BdWrong, BookCloud } from "./bookcloud.js";
import { LiveFind } from "./bookfind.js";
import type { Bk, BkAsk, BkQuote } from "./booklive.js";
import type { MpHost } from "./bookmore.js";
import { OrderPractice } from "./offerpractice.js";
import type { OpHost } from "./offerpractice.js";
import { StayCloud } from "./staycloud.js";
import { stSamples } from "./staysample.js";
import { LiveStayMore } from "./staymore.js";
import type { SmGroup, SmGroupKind, SmWrong } from "./staymore.js";
import { STAYS } from "./stays.generated.js";
import { LiveStays } from "./stayshop.js";
import { SleepPart } from "./stayshopview.js";

const YP_LONG = { week_nights: 7, month_nights: 28 };
export class StayPractice extends OrderPractice {
  readonly C: BookCloud; readonly O: StayCloud; /** What My bookings and a ticket need of these houses. */ readonly F: LiveFind; private H: LiveStays; private M: LiveStayMore; private regular = "oldtown"; private at_group = new Map<string, string[]>(); private doors = new Map<string, NonNullable<BdRoom["key"]>>(); private keeps = new Map<string, NonNullable<BdKeep["now"]>>(); private holds = new Map<string, string>();
  constructor(h: OpHost, L: LiveStays, private x: { unit: number; zone: string; currency: string; /** The way to a room, in words. */ way?: () => string }) {
    super(h); const H = (this.H = new LiveStays(this.E, "owner")); stSamples(H, { ...x, now: h.now() });
    for (const w of H.houses) for (const r of w.rates) { const adds = w.extras.map((e) => ({ kind: e.kind, name: e.kind, price: e.price, per: e.per === "stay" ? "order" as const : "night" as const, most: e.most })), a = this.E.setAdds(r.service, adds, "owner"), s = this.E.service(r.service)!; if (!a.ok) throw new Error(`${w.id}: ${a.why}`); s.codes = { WELCOME: 1_000 }; this.rows.push({ m: w.id, service: r.service, name: w.name, handle: w.id, svc: w.kind === "flat" || w.kind === "house" ? "accommodation" : "hotel", at: w.at, stars: { n: w.score?.n ?? 0, tenths: w.score ? Math.round(w.score.tenths / 2) : null }, asks: w.asks, said: r === w.rates[0] ? w.said : [] }); }
    this.M = new LiveStayMore(H); for (const [id, r, n] of [["lakeview", "double", 38], ["central", "double", 22], ["hostel", "bunk", 9], ["garden", "whole", 34]] as const) this.M.addDay(id, r, n * x.unit, x.currency, "owner");
    this.E.offersOn.push((s, a) => (s.way === "nights" && !a.code && s.place === H.house(this.regular)?.place ? { tag: "again", bp: 500 } : null));
    this.F = new LiveFind(L.B); this.C = this.cloud(L.B); this.O = new StayCloud(this.C, L, { me: h.me, code: h.codeOf, key: () => `k${h.from ?? 0}-${++this.n}`, metres: (at) => H.houses.find((y) => at && y.at[0] === at[0] && y.at[1] === at[1])?.middle_m ?? 1000, pics: (y) => H.house(y.id.slice(0, y.id.indexOf(".")))?.pics ?? [] });
  }
  async seek(): Promise<boolean> { const r = await this.C.shelf(); if (r) { this.F.others = r.listings; this.O.fill(r.listings); } return !!r; }
  /** What a house keeps free on the card is only ever the partner's own answer. */
  async kept(code: string): Promise<void> { const b = this.holds.get(code), k = b && this.keeps.get(b); if (b && k) { this.keeps.set(b, { ...k, state: this.h.fails() ? "refused" : "held" }); await this.C.paid(b); this.h.after(); } }
  private due(b: Bk): number { const r = this.rows.find((x) => x.service === b.service); return r ? this.H.house(r.m)!.rules.deposit : 0; }
  protected override about(b: Bk): object { const n = this.due(b); return { ...(n ? { deposit: { amount: n, ready: true, now: this.keeps.get(b.id) ?? null } } : {}), rooms: b.state === "checked_in" ? b.units.map((id): BdRoom => ({ id, name: this.E.unit(id)!.name, way: this.x.way?.() ?? "", key: this.doors.get(`${b.id}|${id}`) ?? "ready" })) : [] }; }
  protected fresh(order: string): Promise<unknown> { return this.O.paid(order); }
  protected async reread(): Promise<void> { for (const h of this.H.houses) { const w = [...this.C.houses.keys()].find((k) => k.startsWith(`${h.id}.`)), x = w ? this.O.house(w) : undefined; if (x && this.O.questions(x).length) await this.O.read(x); } }
  protected override more(m: string): object {
    const w = this.H.house(m)!, { enter: _e, leave: _l, deposit, ...rules } = w.rules, house: BdHouse = { kind: w.kind, stars: w.stars, city: w.city, area: w.area, about: w.about, ...(w.chain ? { chain: w.chain } : {}), ...(w.green ? { green: w.green } : {}), ...(w.speaks ? { speaks: [...w.speaks] } : {}), ...(w.age ? { age: w.age } : {}), has: [...w.has], rules: { ...rules, quiet: rules.quiet ? [...rules.quiet] : null }, near: w.near.map((x) => ({ ...x })), rooms: w.rooms.map(({ units: _u, ...r }) => ({ ...r, beds: r.beds.map((b) => ({ ...b })), has: [...r.has] })), rates: w.rates.map((r) => ({ room: r.room, service: r.service, board: r.board, meal: r.meal })), later: true, days: this.M.days.filter((d) => d.house === m).map((d) => ({ room: d.room, service: d.service })), ...(m === this.regular ? { regular_bp: 500 } : {}) };
    return { again: m === this.regular ? [w.place] : [], houses: { [w.place]: house }, taxes: { [w.place]: this.H.H.taxes.get(w.place) ?? [] }, long: {}, nights: YP_LONG, deposits: Object.fromEntries(w.rates.map((r) => [r.service, deposit])) };
  }
  protected override ticketFor(id: string): boolean { return this.M.groups.some((g) => id.startsWith(`${g.id}-`)); }
  protected override also(m: string): string[] { return this.M.days.filter((d) => d.house === m).map((d) => d.service); }
  protected override dueFor(l: readonly Bk[]): number | null { const t = l.map((b) => b.quote.free_until), due = t.some((x) => x === null) ? 0 : Math.min(...(t as number[])) - STAYS.later.before_s; return due > this.E.now() ? due : null; }
  protected override clock(): void { for (const b of this.E.bookings) if (typeof b.later === "number" && b.state === "confirmed" && this.open_(b) && this.E.now() >= b.later) this.E.cancel(b.id, "customer", b.customer); for (const g of this.M.groups) if (g.state === "offered" && this.E.now() >= g.until) g.state = "ended"; }
  // ---- ten rooms or more, and something that is wrong
  /** How many sleep in each room of the group. */
  private parties(g: SmGroup): number[] { return Array.from({ length: g.rooms }, (_, i) => Math.floor(g.people / g.rooms) + (i < g.people % g.rooms ? 1 : 0)); }
  private shownGroup(g: SmGroup): BdGroup { let from = 0; const who = this.at_group.get(g.id) ?? [], on = ["offered", "first", "paid"].includes(g.state), back = this.M.groupBack(g); return { id: g.id, place: this.H.house(g.house)!.place, date: g.date, nights: g.nights, rooms: g.rooms, people: g.people, kind: g.kind, meals: g.meals, hall: g.hall, each: g.each, until: g.until, due: g.due, t: 0, state: g.state, total: g.total, paid: g.paid, back: g.back, owed: g.owed, ask: this.M.groupAsk(g), currency: this.x.currency, cost: ["first", "paid"].includes(g.state) ? { fee: g.paid - back, back } : null, list: on ? this.parties(g).map((n, i) => { const l = who.slice(from, from + n); from += n; return { id: `${g.id}-${i + 1}`, service: "", guests: n, state: g.state === "offered" ? "held" : "confirmed", who: l.join(", "), room: "" }; }) : [] }; }
  protected override mineMore(m: string): object { const of = new Set([...this.orders].filter(([, o]) => o.m === m).map(([i]) => i)); return { groups: this.M.groups.filter((g) => g.house === m).map((g) => this.shownGroup(g)), wrongs: this.M.issues.filter((i) => of.has(i.order)).map((i): BdWrong => ({ order: i.order, kind: i.kind, t: i.t, state: i.state, word: i.word, go: this.M.mayGo(i.order) })) }; }
  /** The house names its price for every group that asked: a little under its lowest one. */
  async offers(each?: number): Promise<void> { for (const g of this.M.groups) if (g.state === "asked") { const low = Math.min(...this.H.house(g.house)!.rates.map((r) => this.E.service(r.service)!.price)); this.M.offer(g.id, each ?? Math.round((low * 85) / 100 / this.x.unit) * this.x.unit); await this.O.groupPaid(g.id); } this.h.after(); }
  /** The house answers what is wrong. */
  async helps(word: string): Promise<void> { for (const i of this.M.issues) if (i.state === "sent") { this.M.answer(i.order, word); await this.O.paid(i.order); } this.h.after(); }
  protected override moneyIn(id: string, amount: number, ref: string): void { this.M.groupPaid(id, amount, ref, "x"); }
  override async back(order: string): Promise<void> { const g = this.M.group(order); if (!g) return super.back(order); if (!this.h.fails()) this.M.groupRefunded(order, `back-${order}`); await this.O.groupPaid(order); this.h.after(); }
  private inHouse(id: string): string { const l = this.own(id); if (l.every((b) => b.state === "checked_in" && b.to > this.E.now())) { if (!this.H.get(id)) this.H.orders.push({ id, house: this.rows.find((r) => r.service === l[0]!.service)!.m, rooms: l.map((b) => ({ booking: b.id })) } as never); return ""; } return "state"; }
  protected override own_step(m: string, op: string, a: Record<string, unknown>): BdAnswer | null {
    const E = this.E, me = this.h.me, no = (why: string, x: object = {}): BdAnswer => ({ ok: false, why, ...x }), id = String(a["order"] ?? ""); 
    if (op === "deposit_ask" || op === "open_room") {
      const b = E.get(String(a["booking"])); if (!b || b.customer !== me) return no("none"); if (op === "deposit_ask") { const hold = this.h.code(), amount = this.due(b); this.holds.set(hold, b.id); this.keeps.set(b.id, { amount, state: "asked", taken: 0 }); return { ok: true, hold, amount }; }
      const u = String(a["unit"]), k = `${b.id}|${u}`; if (b.state !== "checked_in" || !b.units.includes(u)) return no("state"); this.doors.set(k, "asked"); setTimeout(() => this.doors.set(k, this.h.fails() ? "no" : "open"), 1200); return { ok: true };
    }
    if (op.startsWith("group_")) {
      if (op === "group_ask") { const r = this.M.askGroup({ house: m, date: String(a["date"]), nights: a["nights"] as number, rooms: a["rooms"] as number, people: a["people"] as number, kind: a["kind"] as SmGroupKind, meals: a["meals"] === true, hall: a["hall"] === true }); if (r.ok && this.h.friend) setTimeout(() => void this.offers(), 5000); return r.ok ? { ok: true, group: r.id! } : no(r.why!); }
      const g = this.M.group(String(a["group"])); if (!g) return no("none"); if (op === "group_pay") { const n = this.M.groupAsk(g); return n ? this.want({ kind: "group", m, order: g.id, amount: n, asks: [], parts: [], in: 0 }) : no("nothing_due"); }
      const r = this.M.groupCancel(g.id, a["back"] as number); return r.ok ? { ok: true } : no(r.why!);
    }
    if (op === "room_names") { const l = a["names"] as string[], g = this.M.group(String(a["group"] ?? "")); if (g) { this.at_group.set(g.id, l); return { ok: true }; } let from = 0; for (const b of this.own(id)) { b.who = l.slice(from, from + b.guests).join(", "); from += b.guests; } return { ok: true }; }
    if (op === "wrong" || op === "wrong_fixed") { const bad = this.inHouse(id); if (bad) return no(bad); const r = op === "wrong" ? this.M.wrong(id, a["kind"] as SmWrong) : this.M.fixed(id, a["yes"] === true); if (r.ok && op === "wrong" && this.h.friend) setTimeout(() => void this.helps("We are sorry. Somebody is on the way to your room."), 5000); return r.ok ? { ok: true } : no(r.why!); }
    if (op !== "order_more" && op !== "leave_early") return null; const l = this.own(id), was = l.reduce((n, b) => n + b.quote.total, 0);
    if (op === "order_more") {
      const x = a["one"] as { service: string; ask: BkAsk }, q = E.can(x.service, x.ask) ?? E.quote(x.service, x.ask); if (typeof q === "string") return no(q); if (l.some((b) => b.state !== "confirmed")) return no("state"); const told = { was, now: was + q.total, ask: q.total }; if (a["now"] === undefined) return { ok: true, ...told }; if (a["now"] !== told.now) return no("changed", told);
      const r = E.hold(x.service, x.ask, { customer: me, source: "lynkbooking" }); if (!r.ok) return no(r.why!); this.orders.get(id)!.refs.push(r.id!); void m; return { ok: true, ...told, held: true };
    }
    const date = String(a["date"]), t = E.now(), cut = (b: Bk, none: boolean): BkQuote => this.H.cut(b, this.H.rateOf(b.service)!.id, date, none); if (l.some((b) => b.state !== "checked_in" || b.to <= t)) return no("state");
    const go = this.M.mayGo(id), full = l.map((b) => cut(b, go)), sum = (q: BkQuote[]): number => q.reduce((n, x) => n + x.total, 0), slept = sum(l.map((b) => cut(b, true))), back = l.reduce((n, b, i) => n + Math.max(0, b.quote.total - this.open_(b) - b.owed_back - full[i]!.total), 0), told = { slept, keeps: sum(full) - slept, back }; if (a["back"] === undefined) return { ok: true, ...told }; if (a["back"] !== back) return no("changed", told);
    for (const [i, b] of l.entries()) E.endsAt(b.id, this.H.endOf(b, date), full[i]!, "owner"); return { ok: true, ...told, done: true };
  }
}
export interface YpOpen { part: SleepPart; V: StayPractice }
/** Opened once the later part has arrived. Friends pay and a house answers a little later. */
export function ypOpen(h: Omit<OpHost, "refused" | "keep" | "codeOf" | "friend">, page: MpHost, codeOf: (booking: string) => string | undefined, way?: () => string): YpOpen {
  const x = {} as YpOpen, { find: _f, ...rest } = page;
  x.part = new SleepPart({ ...rest, apart: true, stays: (L) => (x.V = new StayPractice({ ...h, keep: (b, c) => page.keep?.(b, c), codeOf, refused: (w) => { x.part.refusedBy(w); h.after(); }, friend: (o) => void x.part.answered(o).then(h.after) }, L, { unit: page.unit(), zone: page.zone(), currency: page.currency(), ...(way ? { way } : {}) })).O }); x.part.waits = []; x.part.ready(); return x;
}
