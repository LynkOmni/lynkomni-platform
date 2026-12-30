/** The full page of rented vehicles against the cloud (LynkBooking section 8; blueprint 64.12.12): the page's side of services/rentals.py. The page finds and prices with the copy it keeps of
 *  every company (ts/src/carcloud.ts, ts/src/wheelshop.ts); holding, paying, other days, another car, more things, checking in and cancelling are only ever the cloud's own answer, and a price
 *  is always seen before the yes. What needs a partner that is not signed, or that the cloud does not do yet, is not shown here. */
import { spSaidOf } from "./shoppart.js";
import { bpNames, bpOr } from "./bookphoto.js";
import { bkDate, bkMinute } from "./booklive.js";
import type { CarRide } from "./carcloud.js";
import { FollowCloud } from "./followcloud.js";
import type { CrAsk, CrRental } from "./carlive.js";
import { MoneyCloud, mnBack, mnLine, mnOwed, mnPaid } from "./moneycloud.js";
import type { MnCard } from "./moneycloud.js";
import type { OcPay, OcQuestion } from "./offercloud.js";
import type { SoLine, SoOrder } from "./shoporder.js";
import type { LiveWheels, WsAsk, WsCar, WsExtraKind, WsPlace, WsProtect, WsRow, WsShop } from "./wheelshop.js";

/** The drawn picture of a class until the company has its own photos. */
export const wcPic = (size: string, fuel: string | null): string => `car-${fuel === "electric" ? "electric" : size === "seven" ? "van" : size}`;
export interface WcHow { extras: readonly { kind: string; n: number }[]; protect: WsProtect; code?: string; flight?: string; spot?: string; club?: string }
export class WheelCloud {
  /** What waits for its payment, by order. */ readonly waits = new Map<string, OcPay>(); saved = new Set<string>(); private looks = new Map<string, { ask: Partial<CrAsk>; now: number }>(); private asks = new Map<string, OcQuestion[]>();
  constructor(private C: CarRide, private W: LiveWheels, private h: { me: string; key: () => string; metres: (at: readonly [number, number]) => number }) {}

  /** The cover, a lender and gifts beside the price. */
  readonly money: MoneyCloud = new MoneyCloud({ tell: (id, op, a) => this.C.tell(this.C.shop(id) || id, op, a), go: async (id, op, a) => { const r = await this.C.go(this.C.shop(id) || id, op, a); this.fill(); return r; }, card: (id) => this.at(id), stale: (id) => this.waits.delete(id) });
  private at(id: string): (CrRental & MnCard) | undefined { for (const s of this.W.shops) { const r = s.C.rentals.get(id); if (r) return r; } return undefined; }
  /** Prices the person follows. */
  follows(): FollowCloud { return new FollowCloud((op, a) => this.C.tell("", op, a), "car"); }

  // ---- the companies on LynkBooking
  async reportPhoto(id: string, reason: string): Promise<boolean> { return !!(await this.C.tell("", "photo_report", { id, reason })); }
  fill(): void {
    for (const x of this.C.shops.values()) {
      const S = x.C.shop, on = [...x.C.cars.values()].filter((c) => c.state !== "stopped"); if (!S) continue;
      const cars = Object.entries(S.models).flatMap(([k, m]): WsCar[] => { const [kind = "", cls = ""] = k.split("|"), c = on.find((y) => y.kind === kind && y.cls === Number(cls)); return c && x.C.rates.has(k as never) ? [{ cls: c.cls, kind: c.kind, size: m.size as WsCar["size"], model: c.model, seats: m.seats, doors: m.doors, bags: m.bags, gear: m.gear as WsCar["gear"], fuel: m.fuel as WsCar["fuel"], air: m.air, range_km: m.range_km, pic: bpOr(x.photos?.[`class:${k}`], [wcPic(m.size, m.fuel)])[0]!, pics: bpNames(x.photos?.[`class:${k}`]) }] : []; });
      const s: WsShop = { id: x.business, name: x.name, handle: x.handle, C: x.C, W: x.W, cars, where: new Map([...x.C.branches.values()].map((b) => { const w = S.where[b.id], at = w?.at ?? null; return [b.id, { town: w?.town ?? b.name, place: (w?.place ?? "town") as WsPlace, at, metres: at ? this.h.metres(at) : -1 }]; })), score: x.stars.tenths === null ? null : { n: x.stars.n, tenths: x.stars.tenths * 2, parts: {} }, said: x.said.map((y) => spSaidOf(x.business, y)), extras: S.extras.map((e) => ({ kind: e.kind as WsExtraKind, name: e.name, price: e.price, per: e.per, cap: e.cap, most: e.most })), protect: { basic: 0, ...S.protect }, low_deposit: S.low_deposit, there: S.there, later: !!S.later, asks: this.questions(x.business).filter((q) => q.a && !q.mine).map((q) => ({ q: q.q, a: q.a! })), quick: S.quick }, i = this.W.shops.findIndex((y) => y.id === s.id);
      if (i < 0) this.W.add(s); else this.W.shops[i] = s;
    }
    this.mirror();
  }
  /** Every rental as the cloud has it now. What a change would cost stays until it is done or put aside. */
  mirror(): void {
    const O = this.W.O, had = new Map(O.orders.map((o) => [o.id, o])); O.orders = [];
    for (const s of this.W.shops) for (const r of s.C.rentals.values()) if (r.customer === this.h.me) { O.orders.push(this.begged(this.order(s, r, had.get(r.id)), r)); this.W.rides.set(r.id, this.ride(s, r)); had.delete(r.id); }
    for (const o of had.values()) { this.waits.delete(o.id); O.orders.push({ ...o, state: o.state === "cancelled" ? "cancelled" : "ended", next: null }); }
  }
  private ride(s: WsShop, r: CrRental): ReturnType<LiveWheels["rides"]["get"]> & object {
    const a = r.ask, z = s.C.branches.get(a.out)!.zone, y = s.C.branches.get(a.back)?.zone ?? z, kind = a.kind ?? "car", town = (b: string): string => s.where.get(b)?.town ?? "", model = [...s.C.cars.values()].find((c) => c.kind === kind && c.cls === a.cls)?.model ?? "", ask: WsAsk = { kind, where: town(a.out), back: a.back === a.out ? "" : town(a.back), day: bkDate(a.from, z), hour: Math.floor(bkMinute(a.from, z) / 60), until: bkDate(a.to, y), end: Math.floor(bkMinute(a.to, y) / 60), age: a.drivers[0]?.age ?? 30, more: Math.max(0, a.drivers.length - 1), ...((l) => (l.length ? { lands: l } : {}))((a.countries ?? []).filter((c) => ![a.out, a.back].some((b) => s.C.branches.get(b)?.country === c))) };
    return { shop: s.id, car: s.cars.find((c) => c.kind === kind && c.cls === a.cls) ?? { cls: a.cls, kind, size: "family", model, seats: 0, doors: 0, bags: 0, gear: null, fuel: null, air: false, range_km: null, pic: "car-family" }, rental: r.id, ask, protect: a.protect ?? "basic", out: a.out, back: a.back, ready: r.ready ?? "", stated: !!r.ready, flight: a.flight ?? "", spot: a.spot ?? "", club: a.club ?? "" };
  }
  private order(s: WsShop, r: CrRental, old: SoOrder | undefined): SoOrder {
    const base: SoLine[] = [], extras: SoOrder["extras"] = [], given = r.back.reduce((n, b) => n + b.amount, 0), in_ = r.paid.reduce((n, p) => n + p.amount, 0), off_ = r.state === "cancelled"; let off: SoOrder["off"] = null;
    for (const l of r.quote.lines) if (l.what === "add") extras.push({ kind: l.tag!, n: l.n, amount: l.amount }); else if (l.what === "protect") extras.push({ kind: `protect_${l.tag!}`, n: 1, amount: l.amount }); else if (l.what === "code") off = { ref: l.tag!, amount: -l.amount }; else base.push({ what: "base", tag: l.what, n: l.n, amount: l.amount }); if (r.quote.tax) base.push({ what: "tax", tag: "", n: 1, amount: r.quote.tax });
    const state: SoOrder["state"] = r.state === "held" ? "held" : off_ ? (in_ || old?.state === "booked" || old?.state === "cancelled" ? "cancelled" : "ended") : "booked";
    return { id: r.id, svc: "car", shop: s.id, refs: [r.id], payer: this.h.me, at: r.ask.from, made: r.made, until: r.until, base, extras, cover: mnLine(r as MnCard), off, how: r.state !== "held" && !in_ ? (r.pay_by ? "later" : "there") : "now", due: r.pay_by ?? null, state, codes: state === "booked" ? [{ name: "", code: r.id.toUpperCase() }] : [], paid: [...r.paid.map((p) => ({ amount: p.amount, ref: p.ref, how: p.ref.startsWith("gift:") ? "gift" as const : "card" as const, t: r.made })), ...(mnPaid(r as MnCard) ? [{ amount: mnPaid(r as MnCard), ref: "cover", how: "card" as const, t: r.made }] : [])], fee: off_ ? Math.max(0, in_ - given - r.owed_back) : 0, owed: r.owed_back + mnOwed(r as MnCard), back: [...r.back.map((b) => ({ ...b, t: r.made })), ...(mnBack(r as MnCard) ? [{ amount: mnBack(r as MnCard), ref: "cover", t: r.made }] : [])], parts: (this.C.parts.get(r.id) ?? []).map((p) => ({ who: p.who, amount: p.amount, ref: p.paid ? "paid" : "" })), lender: (r as MnCard).loan?.state === "asked" ? (r as MnCard).loan!.name : "", next: state === "booked" ? old?.next ?? null : null, asked: "", log: [{ t: r.made, what: "made" }] };
  }

  // ---- an order
  private to(r: WsRow, a: WsAsk, x: WcHow): CrAsk { return { ...this.W.ask(r.shop, r.car, r.out, r.back, a), ...(x.extras.length ? { adds: x.extras.map((e) => ({ kind: e.kind, n: e.n })) } : {}), ...(x.protect === "basic" ? {} : { protect: x.protect }), ...(x.code ? { code: x.code } : {}), ...(x.flight ? { flight: x.flight } : {}), ...(x.spot ? { spot: x.spot } : {}), ...(x.club ? { club: x.club } : {}) }; }
  /** Held for the person while they pay. The same try sent again after a bad connection is one vehicle. */
  async start(r: WsRow, a: WsAsk, x: WcHow): Promise<string | null> { const h = await this.C.hold(r.shop.id, this.to(r, a, x)); this.fill(); return h?.order ?? null; }
  /** What a code takes off, as the company's own cloud says; 0: it is not one. */
  async code(r: WsRow, a: WsAsk, x: WcHow, code: string): Promise<number> { const { drivers, ...ask } = this.to(r, a, { ...x, code }), q = (await this.C.tell(r.shop.id, "price", { ask, drivers: drivers.map((d) => ({ age: d.age, licence: d.licence })) }))?.["quote"] as CrRental["quote"] | undefined; return q ? -q.lines.filter((l) => l.what === "code").reduce((n, l) => n + l.amount, 0) : 0; }
  private async step(id: string, op: string, a: Record<string, unknown> = {}): Promise<Awaited<ReturnType<CarRide["go"]>>> { const r = await this.C.go(this.C.shop(id), op, { order: id, ...a }); this.fill(); return r; }
  private link(id: string, r: Awaited<ReturnType<CarRide["go"]>>): OcPay | null { if (!r?.["pay"]) return null; const w = { order: id, amount: r["amount"] as number, code: r["pay"] as string, until: Number(r["until"] ?? 0) }; this.waits.set(id, w); return w; }
  /** What is open, alone or in parts, on LynkCart's own page. */
  async pay(id: string, people = 1): Promise<OcPay | null> { return this.link(id, await this.step(id, people > 1 ? "share" : "pay", people > 1 ? { n: people } : {})); }
  /** Paid at the desk: booked at once. */
  async book(id: string, later = false): Promise<boolean> { return !!(await this.step(id, "book", later ? { later } : {})); }
  /** Other days, another car, another place, or something more: the cloud says what it costs, and nothing changes yet. */
  async look(id: string, tag: "days" | "car" | "extras", ask: Partial<CrAsk>): Promise<boolean> {
    const r = await this.C.tell(this.C.shop(id), "change", { order: id, ask }), o = this.W.O.get(id); if (!r || !o) return false; this.looks.set(id, { ask, now: r["now"] as number }); o.asked = ""; o.next = this.next(o, tag, ask, { was: r["was"] as number, now: r["now"] as number, ask: r["ask"] as number }, r["house"] !== true); return true;
  }
  private next(o: SoOrder, tag: string, ask: Partial<CrAsk>, m: { was: number; now: number; ask: number }, free: boolean): NonNullable<SoOrder["next"]> { const extras = [...(ask.adds ?? o.extras.filter((e) => !e.kind.startsWith("protect_"))).map((e) => ({ kind: e.kind, n: e.n, amount: 0 })), ...(ask.protect && ask.protect !== "basic" ? [{ kind: `protect_${ask.protect}`, n: 1, amount: 0 }] : o.extras.filter((e) => e.kind.startsWith("protect_")))]; return { tag, base: o.base, extras, at: ask.from ?? o.at, ...m, free, paying: false, apply: () => null }; }
  /** What was asked of the company after free cancelling has ended, and its answer, on any phone. */
  private begged(o: SoOrder, r: CrRental): SoOrder { const g = r.beg; if (!g || o.state !== "booked" || o.next?.paying) return o; if (g.ok === false) return { ...o, asked: "no", next: null }; const had = r.paid.reduce((n, p) => n + p.amount, 0) - r.back.reduce((n, b) => n + b.amount, 0) - r.owed_back; this.looks.set(o.id, { ask: g.ask, now: g.now }); return { ...o, asked: g.ok ? "" : "sent", next: this.next(o, g.ask.from !== undefined || g.ask.to !== undefined || g.ask.back !== undefined ? "days" : "car", g.ask, { was: r.quote.total, now: g.now, ask: had ? Math.max(0, g.now - had) : 0 }, !!g.ok) }; }
  /** Yes to exactly the price that was seen: done at once, or when it is paid. */
  async yes(id: string): Promise<OcPay | "done" | null> { const l = this.looks.get(id); if (!l) return null; const r = await this.step(id, "change", { ask: l.ask, now: l.now }), p = this.link(id, r); if (r?.["wait"]) return "done"; if (!p) { this.forget(id); return r ? "done" : null; } const n = this.W.O.get(id)?.next; if (n) n.paying = true; return p; }
  private forget(id: string): void { const o = this.W.O.get(id); if (o) o.next = null; this.looks.delete(id); this.waits.delete(id); }
  async drop(id: string): Promise<void> { const paying = this.W.O.get(id)?.next?.paying || this.C.shops.get(this.C.shop(id))?.C.rentals.get(id)?.beg; this.forget(id); if (paying) await this.step(id, "drop"); }
  /** What cancelling costs now, by the rules that were shown at booking. The cloud says the same or does nothing. */
  cost(id: string): { fee: number; back: number } | null { const x = this.W.rides.get(id), C = x && this.W.shop(x.shop)?.C, r = C?.rentals.get(id); if (!C || !r || r.state !== "confirmed") return null; const fee = C.fee(r), had = C.paidIn(r) - r.back.reduce((n, b) => n + b.amount, 0) - r.owed_back; return { fee: Math.min(fee, Math.max(0, had)), back: Math.max(0, had - fee) }; }
  async cancel(id: string, back: number): Promise<boolean> { return !!(await this.step(id, "cancel", { back })); }
  async ready(id: string): Promise<boolean> { return !!(await this.step(id, "ready", { stated: true })); }
  async review(id: string, stars: number, words: string, open = false): Promise<boolean> { return !!(await this.step(id, "review", { stars, words, ...(open ? { open } : {}) })); }
  async reportWords(at: string): Promise<boolean> { const [m = "", key = ""] = at.split("~"); return !!(await this.C.tell(m, "said_bad", { key })); }
  /** After the partner's page: only what the cloud says then is booked. */
  async paid(id: string): Promise<SoOrder | undefined> { await this.C.open(this.C.shop(id)); if (this.W.O.get(id)?.next?.paying) this.forget(id); this.fill(); if (this.W.O.get(id)?.state === "booked") this.waits.delete(id); return this.W.O.get(id); }

  // ---- questions before booking, and what was saved
  questions(shop: string): OcQuestion[] { return this.asks.get(shop) ?? []; }
  async read(shop: string): Promise<void> { const r = await this.C.tell(shop, "answers_first", {}); if (r) { this.asks.set(shop, r["asks"] as OcQuestion[]); this.fill(); } }
  async ask(shop: string, words: string, lang: string): Promise<boolean> { const r = await this.C.tell(shop, "ask_first", { words, key: this.h.key(), lang }); if (r) await this.read(shop); return !!r; }
  async kept(): Promise<void> { const r = await this.C.tell("", "saved", {}); if (r) this.saved = new Set((r["saved"] as { id: string; kind: string }[]).filter((x) => x.kind === "car").map((x) => x.id)); }
  async save(id: string, on: boolean): Promise<void> { const r = await this.C.tell("", "save", { kind: "car", id, on }); if (r) { if (on) this.saved.add(id); else this.saved.delete(id); } }
}
