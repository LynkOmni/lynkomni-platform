/** The full page of buses, trains and ferries against the cloud (LynkBooking section 8; blueprint 64.12.12): the page's side of services/line_trips.py. The page finds and prices with the copy it
 *  keeps of every line (ts/src/linecloud.ts); holding, paying, another trip, luggage afterwards and cancelling are only ever the cloud's own answer, and a price is always seen before the
 *  yes. What needs a partner that is not signed, or that the cloud does not do yet, is not shown here. */
import { bkDate } from "./booklive.js";
import { lrStart } from "./bookride.js";
import type { LrState, LrSvc } from "./bookride.js";
import type { LineRide, LrGroup } from "./linecloud.js";
import type { LnOrder, LnTicket, LnTo } from "./linelive.js";
import { MoneyCloud, mnBack, mnLine, mnOwed, mnPaid } from "./moneycloud.js";
import type { OcPay, OcQuestion } from "./offercloud.js";
import type { LiveShopOrders, SoExtra, SoLine, SoOrder } from "./shoporder.js";

export type TcAdds = LrGroup["adds"];
export interface TcLeg { trip: string; from: number; to: number; people: object[]; car?: object; bed?: string }
export interface TcBook { legs: LrState[]; kind: "low" | "usual" | "free" }
const TC_ADD: Record<string, keyof TcAdds> = { big_bag: "big", bicycle: "bicycle", meal: "meal" };
/** The things of the page in the cloud's own words. */
export const tcAdds = (l: readonly { kind: string; n: number }[]): TcAdds => { const out: TcAdds = { big: 0, bicycle: 0, meal: 0 }; for (const e of l) if (TC_ADD[e.kind]) out[TC_ADD[e.kind]!] = e.n; return out; };

export class TripCloud {
  /** What waits for its payment, by journey. */ readonly waits = new Map<string, OcPay>(); private looks = new Map<string, { op: "trip_change" | "trip_add"; a: Record<string, unknown>; now: number }>(); private asks = new Map<string, OcQuestion[]>();
  constructor(readonly C: LineRide, private O: LiveShopOrders, private books: Map<string, TcBook>, private h: { me: string; key: () => string; /** The page's orders are drawn from here, never from the part of each way. */ own: (order: string) => void }) {}
  /** The cover, a lender and gifts beside a journey of one company; a gift is asked about at its business. */
  readonly money: MoneyCloud = new MoneyCloud({ tell: (id, op, a) => this.C.tell("", `trip_${op}`, op === "gift_worth" ? { ...a, business: id } : { ...a, trip: id }), go: (id, op, a) => this.step(id, `trip_${op}`, a), card: (id) => this.group(id), stale: (id) => this.waits.delete(id) });
  private group(id: string): LrGroup | undefined { return this.C.groups.find((g) => g.id === id); }
  private of(g: LrGroup): string[] { return [...new Set(g.legs.map((l) => l.business))]; }
  private orders(g: LrGroup): LnOrder[] { return g.legs.flatMap((l) => this.C.L.orders.get(l.order) ?? []); }
  private tickets(o: LnOrder): LnTicket[] { return o.tickets.map((k) => this.C.L.tickets.get(k)!).filter((t) => t && t.state !== "moved"); }

  /** Every journey as the cloud has it now. What a change would cost stays until it is done or put aside. */
  fill(): void {
    const O = this.O, had = new Map(O.orders.map((o) => [o.id, o])); O.orders = [];
    for (const g of this.C.groups) { const l = this.orders(g); if (l.length !== g.legs.length) continue; this.books.set(g.id, { legs: l.map((o) => this.leg(o)), kind: l[0]!.kind ?? "usual" }); O.orders.push(this.order(g, l, had.get(g.id))); for (const o of l) this.h.own(o.id); had.delete(g.id); }
    for (const o of had.values()) { this.waits.delete(o.id); O.orders.push({ ...o, state: o.state === "cancelled" ? "cancelled" : "ended", next: null }); }
  }
  private leg(o: LnOrder): LrState {
    const L = this.C.L, l = this.tickets(o), t = l[0]!, x = L.trips.get(t.trip)!, r = L.route(x), kids = l.filter((k) => k.age === "child" || k.age === "baby").length; return { ...lrStart((r.svc ?? "bus") as LrSvc), from: r.stops[t.from]!.name, to: r.stops[t.to]!.name, day: bkDate(L.at(t.trip, t.from), r.stops[t.from]!.zone), adults: l.length - kids, kids, trip: t.trip, at: "trip", seats: l.flatMap((k) => (k.seat ? [k.seat] : [])) };
  }
  private order(g: LrGroup, l: LnOrder[], old: SoOrder | undefined): SoOrder {
    const L = this.C.L, sum = (x: readonly number[]): number => x.reduce((n, y) => n + y, 0), all = l.map((o) => this.tickets(o)), bags = l.map((o) => { const ids = new Set(o.tickets); return [...this.C.O.bags.values()].filter((b) => ids.has(b.ticket)); }).flat();
    const base = l.map((o, i): SoLine => ({ what: "base", tag: `leg${i}`, n: all[i]!.length, amount: sum(all[i]!.map((t) => (t.state === "cancelled" ? t.fee : t.price + (t.car?.price ?? 0) + (t.bed?.price ?? 0)))) })), meals = all.flat().filter((t) => t.meal && t.state !== "cancelled"), extras: SoExtra[] = [...(["big_bag", "bicycle"] as const).flatMap((k): SoExtra[] => { const x = bags.filter((b) => b.kind === TC_ADD[k]); return x.length ? [{ kind: k, n: g.adds[TC_ADD[k]!], amount: sum(x.map((b) => b.price)) }] : []; }), ...(meals.length ? [{ kind: "meal", n: 1, amount: sum(meals.map((t) => t.meal!.price)) }] : [])];
    const rest = sum(l.map((o) => L.due(o))) - sum(base.map((x) => x.amount)) - sum(extras.map((x) => x.amount)); if (rest && base[0]) base[0].amount += rest;
    const paid = l.flatMap((o) => o.paid.map((p) => ({ amount: p.amount, ref: `${o.id}-${p.ref}`, how: p.ref.startsWith("gift:") ? "gift" as const : "card" as const, t: g.made }))), cover_in = mnPaid(g), state: SoOrder["state"] = g.state === "held" ? "held" : g.state === "off" ? "ended" : g.state === "cancelled" || all.flat().every((t) => t.state === "cancelled") ? "cancelled" : "booked", first = all[0]!.find((t) => t.state !== "cancelled") ?? all.flat().find((t) => t.state !== "cancelled") ?? all[0]![0]!, w = L.route(L.trips.get(first.trip)!);
    return { id: g.id, svc: w.svc ?? "bus", shop: g.legs[0]!.business, refs: l.map((o) => o.id), payer: this.h.me, at: L.at(first.trip, first.from, true), made: g.made, until: Math.min(...l.map((o) => o.until)), base, extras, cover: mnLine(g), off: null, how: g.pay_by ? "later" : "now", due: g.pay_by ?? null, state, codes: [], paid: cover_in ? [...paid, { amount: cover_in, ref: "cover", how: "card", t: g.made }] : paid, fee: state === "cancelled" ? sum(l.map((o) => L.due(o))) : 0, owed: sum(l.map((o) => o.owed_back)) + mnOwed(g), back: [...l.flatMap((o) => o.back.map((b) => ({ amount: b.amount, ref: b.ref.startsWith("gift:") ? `gift:${o.id}-${b.ref}` : `${o.id}-${b.ref}`, t: g.made }))), ...(mnBack(g) ? [{ amount: mnBack(g), ref: "cover", t: g.made }] : [])], parts: state === "held" ? g.parts.map((p) => ({ who: p.who, amount: p.amount, ref: p.paid ? "paid" : "" })) : [], lender: g.loan?.state === "asked" ? g.loan.name : "", next: state === "booked" ? old?.next ?? null : null, asked: "", log: [{ t: g.made, what: "made" }] };
  }

  // ---- a journey
  private legs(l: readonly TcLeg[]): object[] { return l.map((x) => { const [business, trip] = this.C.own(x.trip); return { ...x, business, trip }; }); }
  private key = { of: "", is: "" };
  /** Every seat of both ways, or none. The same try sent again after a bad connection is one journey. */
  async start(l: readonly TcLeg[], x: { kind: string; code: string; adds: TcAdds }): Promise<string | null> {
    const a = { legs: this.legs(l), kind: x.kind === "usual" ? "" : x.kind, code: x.code, adds: x.adds }, k = JSON.stringify(a); if (this.key.of !== k) this.key = { of: k, is: this.h.key() }; const r = await this.C.go("trip_order", { ...a, key: this.key.is }, l.map((y) => this.C.own(y.trip)[0])); if (r) this.key = { of: "", is: "" }; this.fill(); return r ? (r["trip"] as string) : null;
  }
  /** What a code takes off, as the companies' own cloud says; 0: it is not one. */
  async reportPhoto(id: string, reason: string): Promise<boolean> { return !!(await this.C.tell("", "photo_report", { id, reason })); }
  async code(l: readonly TcLeg[], kind: string, card: string, code: string): Promise<number> { const ask = async (c: string): Promise<number | null> => { const r = await this.C.tell("", "trip_price", { legs: this.legs(l), kind: kind === "usual" ? "" : kind, code: c }); return r ? (r["total"] as number) : null; }, now = await ask(code); if (now === null) return 0; const was = await ask(card); return was === null ? 0 : Math.max(0, was - now); }
  private async step(id: string, op: string, a: Record<string, unknown> = {}): Promise<Awaited<ReturnType<LineRide["go"]>>> { const g = this.group(id), r = g ? await this.C.go(op, { trip: id, ...a }, this.of(g)) : null; this.fill(); return r; }
  private link(id: string, r: Awaited<ReturnType<LineRide["go"]>>): OcPay | null { if (!r?.["pay"]) return null; const w = { order: id, amount: r["amount"] as number, code: r["pay"] as string, until: Number(r["until"] ?? 0) }; this.waits.set(id, w); return w; }
  /** What is open for the next company, alone or in parts, on LynkCart's own page. */
  async pay(id: string, people = 1): Promise<OcPay | null> { return this.link(id, await this.step(id, "trip_pay", people > 1 ? { n: people } : {})); }
  /** Nothing today: booked, and due on its day. */
  async later(id: string): Promise<boolean> { const r = await this.step(id, "trip_later"); if (r) await this.news(id); return !!r; }
  /** Another trip, or more luggage: the cloud says what it costs, and nothing changes yet. */
  async look(id: string, x: { leg: number; to: LnTo } | { adds: TcAdds; extras: SoExtra[] }): Promise<boolean> {
    const op = "to" in x ? "trip_change" : "trip_add", a = "to" in x ? { leg: x.leg, to: { ...x.to, trip: this.C.own(x.to.trip)[1] } } : { adds: x.adds }, r = await this.C.tell("", op, { trip: id, ...a }), o = this.O.get(id); if (!r || !o) return false; const now = r["now"] as number; this.looks.set(id, { op, a, now });
    o.asked = ""; o.next = { tag: "to" in x ? "time" : "extras", base: o.base, extras: "to" in x ? o.extras : x.extras, at: "to" in x && !x.leg ? this.C.L.at(x.to.trip, x.to.from, true) : o.at, was: r["was"] as number, now, ask: r["ask"] as number, free: true, paying: false, apply: () => null }; return true;
  }
  /** Yes to exactly the price that was seen: done at once, or when it is paid. */
  async yes(id: string): Promise<OcPay | "done" | null> { const l = this.looks.get(id); if (!l) return null; const r = await this.step(id, l.op, { ...l.a, now: l.now }), p = this.link(id, r); if (!p) { this.forget(id); if (r) await this.news(id); return r ? "done" : null; } const n = this.O.get(id)?.next; if (n) n.paying = true; return p; }
  private forget(id: string): void { const o = this.O.get(id); if (o) o.next = null; this.looks.delete(id); this.waits.delete(id); }
  async drop(id: string): Promise<void> { const paying = this.O.get(id)?.next?.paying; this.forget(id); if (paying) await this.step(id, "trip_drop"); }
  /** What cancelling costs now, by the rules that were shown. The cloud says the same or does nothing. */
  cost(id: string): { fee: number; back: number } | null { const g = this.group(id), l = g && g.state === "confirmed" ? g.legs.map((x) => this.C.L.costs(x.order)).filter((c) => c.ok) : []; return l.length ? { fee: l.reduce((n, c) => n + c.fee!, 0), back: l.reduce((n, c) => n + c.back!, 0) } : null; }
  async cancel(id: string, back: number): Promise<boolean> { return !!(await this.step(id, "trip_cancel", { back })); }
  /** The ways somebody has travelled and not yet said anything about. */
  ended(id: string): { order: string; company: string; from: string; to: string } | null { const g = this.group(id), L = this.C.L; for (const o of g?.state === "confirmed" ? this.orders(g) : []) { const l = this.tickets(o).filter((t) => t.state !== "cancelled"), t = l[0]; if (t && !o.review && L.now() >= Math.max(...l.map((k) => L.at(k.trip, k.to, true)))) { const r = L.route(L.trips.get(t.trip)!); return { order: o.id, company: r.company, from: r.stops[t.from]!.name, to: r.stops[t.to]!.name }; } } return null; }
  said(id: string): { company: string; stars: number; words: string; reply: string }[] { const g = this.group(id); return g ? this.orders(g).flatMap((o) => (o.review ? [{ company: o.company, stars: o.review.stars, words: o.review.words, reply: o.review.reply }] : [])) : []; }
  async reportWords(at: string): Promise<boolean> { const [m = "", key = ""] = at.split("~"); return !!(await this.C.tell(m, "said_bad", { key })); }
  async review(id: string, order: string, stars: number, words: string, open = false): Promise<boolean> { const g = this.group(id), m = g?.legs.find((l) => l.order === order)?.business; if (!g || !m) return false; const r = await this.C.go("review", { order, stars, words, ...(open ? { open } : {}) }, [m], m); this.fill(); return !!r; }
  /** New tickets have new codes, and the ones before stop. */
  async news(id: string): Promise<void> { const g = this.group(id); if (g?.state === "confirmed") await this.C.tickets(g.legs); }
  /** After the partner's page: only what the cloud says then is booked. */
  async paid(id: string): Promise<SoOrder | undefined> { const g = this.group(id); if (!g) return undefined; await this.C.go("trips", {}, this.of(g)); if (this.O.get(id)?.next?.paying) this.forget(id); this.fill(); if (this.O.get(id)?.state === "booked") { this.waits.delete(id); await this.news(id); } return this.O.get(id); }

  // ---- waiting for room on a full trip
  async wait(x: { trip: string; from: number; to: number }, adults: number, kids: number, on: boolean): Promise<boolean> { const [business, trip] = this.C.own(x.trip), r = await this.C.go("trip_wait", { business, trip, from: x.from, to: x.to, adults, kids, on }, []); return !!r; }

  // ---- ways that were saved, on the person's own account
  saved = new Set<string>();
  async kept(): Promise<void> { const r = await this.C.tell("", "saved", {}); if (r) this.saved = new Set((r["saved"] as { id: string; kind: string }[]).filter((x) => x.kind === "line").map((x) => x.id)); }
  async save(id: string, on: boolean): Promise<void> { const r = await this.C.tell("", "save", { kind: "line", id, on }); if (r) { if (on) this.saved.add(id); else this.saved.delete(id); } }

  // ---- questions before booking
  questions(shop: string): OcQuestion[] { return this.asks.get(shop) ?? []; }
  async read(shop: string): Promise<void> { const r = await this.C.tell(shop, "answers_first", {}); if (r) this.asks.set(shop, r["asks"] as OcQuestion[]); }
  async ask(shop: string, words: string, lang: string): Promise<boolean> { const r = await this.C.tell(shop, "ask_first", { words, key: this.h.key(), lang }); if (r) await this.read(shop); return !!r; }
}
