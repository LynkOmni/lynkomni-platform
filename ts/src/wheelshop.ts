/** Finding and booking a vehicle at many companies (LynkBooking section 8; blueprint 64.12.12; catalog/cars.v1.json shop): each company keeps its own fleet and plan
 *  (ts/src/carlive.ts), here a customer sees them side by side with the whole price and what is really in it, and adds covers, seats and more before paying. The money of
 *  an order is ts/src/shoporder.ts. Nothing is promised that a company does not have, and nobody pays to come first. */
import { bkAt, bkDate, bkDay, bkShare } from "./booklive.js";
import { CarCare } from "./carcare.js";
import { LiveCars } from "./carlive.js";
import type { CrAsk, CrDriver, CrKind, CrQuote } from "./carlive.js";
import { CARS } from "./cars.generated.js";
import { LiveShopOrders } from "./shoporder.js";
import type { SoExtra, SoHow, SoLine, SoOrder, SoRes } from "./shoporder.js";

export type WsSize = (typeof CARS.shop.sizes)[number];
export type WsGear = (typeof CARS.shop.gears)[number];
export type WsFuel = (typeof CARS.shop.fuels)[number];
export type WsPlace = (typeof CARS.shop.places)[number];
export type WsProtect = keyof typeof CARS.shop.protect;
export type WsExtraKind = (typeof CARS.shop.extras)[number];
export type WsScore = (typeof CARS.shop.scores)[number];
export type WsSort = (typeof CARS.shop.sorts)[number];
export interface WsCar { cls: number; kind: CrKind; size: WsSize; model: string; seats: number; doors: number; bags: number; gear: WsGear | null; fuel: WsFuel | null; air: boolean; range_km: number | null; pic: string; /** The business's own photos. */ pics?: readonly string[] }
/** A price for the whole rental or for each day, with the most it can become. */
export interface WsExtra { kind: WsExtraKind; /** The business's own word for a thing that is not on LynkBooking's list. */ name?: string; price: number; per: "day" | "stay"; cap: number; most: number }
export interface WsSaid { t: number; score: number; good: string; bad: string; lang: string; reply: string; at?: string }
export interface WsShop {
  id: string; name: string; /** Its public name, when it has one. */ handle?: string; C: LiveCars; W: CarCare; cars: WsCar[]; where: Map<string, { town: string; place: WsPlace; /** Null, and below 0: not told. */ at: readonly [number, number] | null; metres: number }>; score: { n: number; tenths: number; parts: Readonly<Partial<Record<WsScore, number>>> } | null; said: WsSaid[]; extras: readonly WsExtra[]; /** The price of a day for each cover; null: the company does not sell it. */ protect: Record<WsProtect, number | null>;
  /** The deposit that is left with the full cover. */ low_deposit: number; there: boolean; later: boolean; asks: readonly { q: string; a: string }[]; /** The key without a desk, for who checked in before. */ quick: boolean;
}
export interface WsAsk { kind: CrKind; where: string; back: string; day: string; hour: number; until: string; end: number; age: number; more: number; /** Countries it is driven into beside this one. */ lands?: readonly string[] }
export interface WsFilter { sizes: readonly WsSize[]; gear: WsGear | ""; fuel: WsFuel | ""; seats: number; place: WsPlace | ""; shop: string; most: number; deposit: number; score: number; free: boolean; unlimited: boolean; there: boolean; air: boolean; /** A company, or a person with their own car. */ who?: "" | "company" | "person" }
export interface WsRow { shop: WsShop; car: WsCar; out: string; back: string; quote: CrQuote; day: number }
export interface WsRide { shop: string; car: WsCar; rental: string; ask: WsAsk; protect: WsProtect; out: string; back: string; ready: string; stated: boolean; /** The flight the driver comes with: a late one keeps the car. */ flight: string; /** Where it is brought to or fetched from. */ spot: string; /** The number in the company's own club. */ club: string }
const wsNo = (why: string): SoRes => ({ ok: false, why }), wsWhole = (n: number, least = 1): boolean => Number.isSafeInteger(n) && n >= least;

export class LiveWheels {
  shops: WsShop[] = []; rides = new Map<string, WsRide>(); O: LiveShopOrders; private n = 0;
  constructor(private now: () => number, private code: () => string) {
    this.O = new LiveShopOrders(now, {
      book: (o, paid) => { const { s, r } = this.of(o); if (!r) return "state"; const x = paid ? s.C.paid(r.id, r.quote.total, `order-${o.id}`) : s.C.promise(r.id); if (!x.ok) return "full"; this.fit(o); return [{ name: "", code: this.code() }]; },
      let: (o) => { const { s, r } = this.of(o); if (!r) return; s.C.cancel(r.id, r.customer); if (r.owed_back) s.C.refunded(r.id, r.owed_back, `order-${o.id}`); for (const d of r.deposits) if (d.state === "held") s.C.released(r.id, d.ref, bkDay(bkDate(this.now(), s.C.branches.get(r.ask.out)!.zone), 3)); },
      fee: (o) => { const { r } = this.of(o); return !r || this.now() <= r.ask.from - r.quote.rules.cancel_free_h * 3600 ? 0 : bkShare(r.quote.total, r.quote.rules.late_fee_bp); },
    }, "wo");
  }
  private of(o: SoOrder): { s: WsShop; r: ReturnType<LiveCars["rentals"]["get"]> } { const s = this.shop(o.shop)!; return { s, r: s.C.rentals.get(o.refs[0]!) }; }
  shop(id: string): WsShop | undefined { return this.shops.find((s) => s.id === id); }
  /** What was bought with the rental counts at the desk and at the return: no limit of kilometres, and nothing to pay for damage. */
  private fit(o: SoOrder): void { const { r, s } = this.of(o), x = this.rides.get(o.id)!; if (!r) return; if (o.extras.some((e) => e.kind === "unlimited_km")) r.quote.km = null; if ((CARS.shop.protect[x.protect] as readonly string[]).includes("excess")) { r.quote.rate.excess = 0; r.quote.rate.deposit = Math.min(r.quote.rate.deposit, s.low_deposit); } }
  add(s: WsShop): void { this.shops.push(s); }
  towns(): string[] { return [...new Set(this.shops.flatMap((s) => [...s.where.values()].map((w) => w.town)))]; }

  // ---- what a company asks for these days
  private driver(who: string, age: number): CrDriver { return { who, age, licence: { kinds: ["A", "B", "C"], ends: "9999-12-31", abroad: true }, checked: null }; }
  ask(s: WsShop, car: WsCar, out: string, back: string, a: WsAsk): CrAsk { const z = s.C.branches.get(out)!.zone, y = s.C.branches.get(back)!.zone; return { cls: car.cls, kind: car.kind, out, back, from: bkAt(a.day, a.hour * 60, z), to: bkAt(a.until, a.end * 60, y), ...(a.lands?.length ? { countries: [...a.lands] } : {}), drivers: [this.driver("me", a.age), ...Array.from({ length: a.more }, (_, i) => this.driver(`me-${i + 2}`, 30))] }; }
  /** The branch where it is given back: the same one, or the company's nearest in the other town. */
  private home(s: WsShop, out: string, back: string): string | null { if (!back) return out; const l = [...s.where].filter(([, w]) => w.town === back).sort((a, b) => a[1].metres - b[1].metres); return l.some(([b]) => b === out) ? out : l[0]?.[0] ?? null; }
  private open(s: WsShop, out: string, back: string, a: WsAsk): boolean { const o = s.C.branches.get(out)!, b = s.C.branches.get(back)!; return a.hour * 60 >= o.open && a.hour * 60 < o.close && (b.keybox || (a.end * 60 >= b.open && a.end * 60 <= b.close)); }
  /** One car of one company for these days, or why it cannot be had. */
  row(s: WsShop, car: WsCar, out: string, a: WsAsk): WsRow | string { const back = this.home(s, out, a.back); if (!back) return "way_home"; const q = this.ask(s, car, out, back, a), x = s.C.quote(q); if (typeof x === "string") return x; if (q.from <= this.now()) return "past"; if (!this.open(s, out, back, a)) return "closed"; const bad = s.C.problems(q)[0]; if (bad) return bad; if (s.C.wayFee(q) === null) return "way_home"; return s.C.free(q) ? { shop: s, car, out, back, quote: x, day: Math.round(x.total / Math.max(1, x.days + (x.hours ? 1 : 0))) } : "full"; }
  /** While a page counts what each filter leaves, the price of a car is worked out once. */
  kept: Map<string, WsRow | string> | null = null;
  private rowed(s: WsShop, car: WsCar, b: string, a: WsAsk): WsRow | string { if (!this.kept) return this.row(s, car, b, a); const k = `${s.id}|${car.model}|${b}|${JSON.stringify(a)}`, had = this.kept.get(k); if (had !== undefined) return had; const r = this.row(s, car, b, a); this.kept.set(k, r); return r; }
  find(a: WsAsk, f: Partial<WsFilter> = {}, sort: WsSort = "best"): WsRow[] {
    const out: WsRow[] = []; for (const s of this.shops) for (const car of s.cars) {
      if (car.kind !== a.kind || (f.sizes?.length && !f.sizes.includes(car.size)) || (f.gear && car.gear !== f.gear) || (f.fuel && car.fuel !== f.fuel) || (f.seats && car.seats < f.seats) || (f.shop && s.id !== f.shop) || (f.air && !car.air) || (f.there && !s.there) || (f.who && (f.who === "person") !== !!s.C.shop?.person) || (f.score && (s.score?.tenths ?? 0) < f.score)) continue;
      const l = [...s.where].filter(([, w]) => (!a.where || w.town === a.where) && (!f.place || w.place === f.place)).flatMap(([b]) => { const r = this.rowed(s, car, b, a); return typeof r === "string" ? [] : [r]; }).sort((x, y) => x.quote.total - y.quote.total || s.where.get(x.out)!.metres - s.where.get(y.out)!.metres), r = l[0]; if (!r) continue;
      if ((f.most && r.day > f.most) || (f.deposit && r.quote.rate.deposit > f.deposit) || (f.unlimited && r.quote.km !== null) || (f.free && this.now() > this.ask(s, car, r.out, r.back, a).from - r.quote.rules.cancel_free_h * 3600)) continue; out.push(r);
    }
    const low = Math.min(...out.map((r) => r.quote.total), Number.MAX_SAFE_INTEGER), by: Record<WsSort, (r: WsRow) => number> = { best: (r) => r.quote.total / Math.max(1, low) - (r.shop.score?.tenths ?? 60) / 40 + r.shop.where.get(r.out)!.metres / 40_000 - (r.quote.km === null ? 0.1 : 0), price: (r) => r.quote.total, score: (r) => -(r.shop.score?.tenths ?? 0), size: (r) => -r.car.seats * 100 - r.car.bags, near: (r) => r.shop.where.get(r.out)!.metres }; return out.sort((x, y) => by[sort](x) - by[sort](y) || x.quote.total - y.quote.total || (x.shop.id + x.car.model < y.shop.id + y.car.model ? -1 : 1));
  }
  days(q: CrQuote): number { return q.days + (q.hours ? 1 : 0); }
  /** What something added costs for this rental, never above its most. */
  extra(s: WsShop, kind: WsExtraKind, n: number, days: number): number | null { const x = s.extras.find((e) => e.kind === kind); return !x || !wsWhole(n) || n > x.most ? null : n * (x.per === "stay" ? x.price : Math.min(x.cap, x.price * days)); }
  cover(s: WsShop, p: WsProtect, days: number): number | null { const n = s.protect[p]; return n === null ? null : n * days; }
  private base(q: CrQuote): SoLine[] { return [...q.lines.map((l): SoLine => ({ what: "base", tag: l.what, n: l.n, amount: l.amount })), ...(q.tax ? [{ what: "tax" as const, tag: "", n: 1, amount: q.tax }] : [])]; }
  private list(s: WsShop, days: number, extras: readonly { kind: WsExtraKind; n: number }[], p: WsProtect): SoExtra[] | null { const l = extras.map((e) => ({ kind: e.kind as string, n: e.n, amount: this.extra(s, e.kind, e.n, days) ?? -1 })), c = this.cover(s, p, days); return l.some((e) => e.amount < 0) || c === null ? null : [...l, ...(p === "basic" ? [] : [{ kind: `protect_${p}`, n: 1, amount: c }])]; }
  /** The price of an offer with everything that is chosen, before anybody is asked to pay. */
  price(r: WsRow, x: { extras: readonly { kind: WsExtraKind; n: number }[]; protect: WsProtect; cover?: SoOrder["cover"]; off?: SoOrder["off"] }): { base: SoLine[]; extras: SoExtra[]; lines: SoLine[]; total: number } | null { const extras = this.list(r.shop, this.days(r.quote), x.extras, x.protect); if (!extras) return null; const o = { base: this.base(r.quote), extras, cover: x.cover ?? null, off: x.off ?? null }; return { base: o.base, extras, lines: this.O.lines(o), total: this.O.total(o) }; }
  /** "Later" is due two days before cancelling stops being free, or is not offered when that is already near. */
  due(r: WsRow, a: WsAsk): number | null { const t = this.ask(r.shop, r.car, r.out, r.back, a).from - r.quote.rules.cancel_free_h * 3600 - CARS.shop.later_before_s; return r.shop.later && t > this.now() ? t : null; }

  // ---- an order
  start(r: WsRow, a: WsAsk, payer: string, x: { how: SoHow; protect: WsProtect; extras?: readonly { kind: WsExtraKind; n: number }[]; cover?: SoOrder["cover"]; off?: SoOrder["off"]; flight?: string; spot?: string; club?: string }): SoRes {
    const s = r.shop, p = this.price(r, { extras: x.extras ?? [], protect: x.protect, cover: x.cover ?? null, off: x.off ?? null }), due = x.how === "later" ? this.due(r, a) : null; if (!p) return wsNo("extras"); if (x.how === "there" && !s.there) return wsNo("pay_first"); if (x.how === "later" && !due) return wsNo("too_near"); if (a.more > (x.extras?.find((e) => e.kind === "more_driver")?.n ?? 0)) return wsNo("extras");
    const q = this.ask(s, r.car, r.out, r.back, a), h = s.C.book(q, { customer: payer, key: `w-${payer}-${this.now()}-${++this.n}` }); if (!h.ok) return wsNo(h.why!); const k = s.C.rentals.get(h.id!)!, o = this.O.start({ svc: "car", shop: s.id, refs: [k.id], payer, at: q.from, until: k.until, base: p.base, extras: p.extras, cover: x.cover ?? null, off: x.off ?? null, how: x.how, due }); if (!o.ok) { s.C.cancel(k.id, payer); return o; }
    this.rides.set(o.id!, { shop: s.id, car: r.car, rental: k.id, ask: { ...a }, protect: x.protect, out: r.out, back: r.back, ready: "", stated: false, flight: x.flight ?? "", spot: x.spot ?? "", club: x.club ?? "" }); if (x.flight) k.keep = "flight"; return o;
  }
  /** Everything is paid: so is the company's own bill of the rental itself. */
  settle(id: string): void { const o = this.O.get(id); if (!o || o.state !== "booked" || this.O.open(o)) return; const { s, r } = this.of(o), n = r ? r.quote.total - s.C.paidIn(r) : 0; if (r && n > 0) s.C.paid(r.id, n, `order-${id}-${r.paid.length}`); }
  private bought(o: SoOrder): { kind: WsExtraKind; n: number }[] { return o.extras.filter((e) => !e.kind.startsWith("protect_")).map((e) => ({ kind: e.kind as WsExtraKind, n: e.n })); }
  private free(o: SoOrder): boolean { const { r } = this.of(o); return !!r && this.now() <= r.ask.from - r.quote.rules.cancel_free_h * 3600; }
  /** Other days or hours, another vehicle of the company, or another place to give it back: the new whole price beside the old one. */
  other(id: string, a: Partial<WsAsk>, car?: WsCar, /** The same again, at today's price. */ again = false): SoRes {
    const o = this.O.get(id), x = this.rides.get(id); if (!o || !x || o.state !== "booked") return wsNo("not_now"); const s = this.shop(x.shop)!, ask = { ...x.ask, ...a }, c = car ?? x.car, back = this.home(s, x.out, ask.back); if (!back) return wsNo("way_home"); if (!again && JSON.stringify([ask, c.model]) === JSON.stringify([x.ask, x.car.model])) return wsNo("same"); if (!this.open(s, x.out, back, ask)) return wsNo("closed"); const q = this.ask(s, c, x.out, back, ask), t = s.C.move(x.rental, q, true); if (!t.ok) return wsNo(t.why!); const extras = this.list(s, this.days(t.quote!), this.bought(o), x.protect); if (!extras) return wsNo("extras");
    return this.O.look(id, { tag: car ? "car" : "days", base: this.base(t.quote!), extras, at: q.from, free: this.free(o), apply: () => { const m = s.C.move(x.rental, q); if (!m.ok) return m.why!; Object.assign(x, { ask, car: c, back, ready: "" }); this.fit(o); return null; } });
  }
  /** More things, or a better cover, after booking. What was bought is never made smaller here. */
  more(id: string, l: readonly { kind: WsExtraKind; n: number }[], protect?: WsProtect): SoRes {
    const o = this.O.get(id), x = this.rides.get(id); if (!o || !x || o.state !== "booked") return wsNo("not_now"); const s = this.shop(x.shop)!, { r } = this.of(o), had = this.bought(o), order = Object.keys(CARS.shop.protect), p = protect && order.indexOf(protect) > order.indexOf(x.protect) ? protect : x.protect, all = [...had.filter((h) => !l.some((e) => e.kind === h.kind && e.n > h.n)), ...l.filter((e) => e.n > (had.find((h) => h.kind === e.kind)?.n ?? 0))]; if (JSON.stringify(all) === JSON.stringify(had) && p === x.protect) return wsNo("same"); const extras = this.list(s, this.days(r!.quote), all, p); if (!extras) return wsNo("extras");
    return this.O.look(id, { tag: "extras", extras, free: true, apply: () => { x.protect = p; o.extras = extras; this.fit(o); return null; } });
  }
  /** Checking in from home in the last three days: the licence is on file and the terms are read. Where a company has it, the key waits without a desk. */
  ready(id: string, stated: boolean): SoRes { const o = this.O.get(id), x = this.rides.get(id); if (!o || !x || o.state !== "booked" || this.now() < o.at - 3 * 86_400 || this.now() > o.at + 3600) return wsNo("not_now"); if (!stated) return wsNo("not_read"); if (x.ready) return { ok: true, id }; x.stated = true; x.ready = this.shop(x.shop)!.quick ? "key_box" : "desk"; return { ok: true, id }; }
}
