/** Rented vehicles on the live bookings, to try without a server (section 8): the practice cloud of ts/src/bookpractice.ts for the sample rental businesses. It answers the calls of services/rentals.py
 *  with the same engine (ts/src/carlive.ts; contract/vectors/cars-play.v1.json holds page and cloud to the same answers). Only the practice partner's answer makes anything paid or set aside. */
import { PracticeMoney } from "./moneypractice.js";
import type { BdAnswer, BdKeep } from "./bookcloud.js";
import type { CarCare } from "./carcare.js";
import { CarRide } from "./carcloud.js";
import type { CrAsk, CrDriver, CrRental, CrShop, LiveCars } from "./carlive.js";
import type { MpHost } from "./bookmore.js";
import type { OcQuestion } from "./offercloud.js";
import { PracticeFollows } from "./followcloud.js";
import { WheelCloud } from "./wheelcloud.js";
import { whSamples } from "./wheelsample.js";
import { LiveWheels } from "./wheelshop.js";
import type { WsShop } from "./wheelshop.js";
import { WheelPart } from "./wheelview.js";
import type { WvHost } from "./wheelview.js";

const CP_LIVE = ["held", "confirmed", "out"];
export interface CqHost { me: string; now: () => number; online: () => boolean; fails: () => boolean; code: () => string; after: () => void; refused: (why: string) => void; heard: (op: string, ok: boolean) => void; /** The friends have paid their parts. */ friend?: (order: string) => void; /** A company answered a question. */ told?: (business: string) => void; /** One unit of the money of the page; without it no insurer and no lender is signed here. */ money_unit?: number; /** How long an answer takes; the samples of the tests need none. */ wait?: number }
export interface CqShop { m: string; name: string; handle: string; E: LiveCars; W: CarCare; asks?: readonly { q: string; a: string }[]; stars?: { n: number; tenths: number | null } }
interface CqWant { amount: number; parts: number[]; in: number }

export class PracticeCars {
  readonly C: CarRide; private F = new PracticeFollows((x) => { const E = this.S.find((y) => y.m === x.business)?.E, a = x.ask as { ask: CrAsk; drivers: { age: number; licence: never }[] }, q = E?.quote({ ...a.ask, drivers: a.drivers.map((d, i) => ({ who: this.who(i), age: d.age, licence: d.licence, checked: null })) }); return !q || typeof q === "string" ? null : q.total; }); private cards = new Map<string, NonNullable<BdKeep["now"]>>(); private holds = new Map<string, string>(); private wants = new Map<string, CqWant>(); private asked: { m: string; id: string; q: string; a: string | null }[] = []; private saved = new Set<string>(); private n = 0;
  /** The cover, the lender and gifts beside a rental. */ private mon: PracticeMoney; private lent = new Set<string>();
  private gifted(r: CrRental): number { const n = (l: readonly { amount: number; ref: string }[]): number => l.filter((p) => p.ref.startsWith("gift:")).reduce((k, p) => k + p.amount, 0); return Math.max(0, Math.min(r.owed_back, n(r.paid) - n(r.back))); }
  constructor(private S: readonly CqShop[], private h: CqHost) {
    this.mon = new PracticeMoney({ now: h.now, at: (o) => { const { x, r } = this.at(o); return { total: r.quote.total, open: r.quote.total - x.E.paidIn(r) + r.back.reduce((n, b) => n + b.amount, 0), from: r.ask.from, free: r.ask.from - (r.quote.rules.late_fee_bp ? r.quote.rules.cancel_free_h * 3600 : 0), held: r.state === "held" && r.until > h.now() }; }, keep: (o) => { const { r } = this.at(o); r.until = Math.max(r.until, Math.min(h.now() + 7200, r.ask.from)); }, pay: (o, n, ref) => { const { x, r } = this.at(o); if (ref.startsWith("loan-")) this.lent.add(o); x.E.paid(r.id, n, ref); },
      back: (o) => { const { x, r } = this.at(o), n = this.gifted(r); if (n) x.E.refunded(r.id, n, `gift:back-${r.back.length}`); return n; }, after: (o) => { void this.C.open(this.at(o).x.m).then(() => { if (this.lent.delete(o)) h.friend?.(o); else h.after(); }); }, code: () => h.code(), unit: h.money_unit ?? 100, signed: h.money_unit !== undefined, answers: h.wait === undefined });
    this.C = new CarRide(async (m, op, a) => { await new Promise((r) => setTimeout(r, h.wait ?? (op === "look" || op === "mine" ? 60 : 400))); if (!h.online()) throw new Error("offline"); const r = this.answer(m, op, a); if (!["look", "mine", "shelf", "longer", "answers_first", "saved", "follows"].includes(op)) h.heard(op, r.ok); return structuredClone(r); }, { me: h.me, now: h.now, after: h.after, refused: h.refused });
  }
  /** Every engine counts its rentals from 1, so an order carries the name of its business. */
  private at(order: unknown): { x: CqShop; r: CrRental } { for (const x of this.S) if (String(order).startsWith(`${x.m}-`)) { const r = x.E.rentals.get(String(order).slice(x.m.length + 1)); if (r && r.customer === this.h.me) return { x, r }; } throw new Error("offline"); }
  private who = (n: number): string => (n ? `${this.h.me}#${n + 1}` : this.h.me);
  private card(x: CqShop, r: CrRental): object {
    const id = `${x.m}-${r.id}`, w = this.wants.get(id), c = r.car ? x.E.cars.get(r.car) : undefined, bare = (m: CrRental["out"]): object | null => m && { km: m.km, fuel: m.fuel, at: m.at }, dep = r.quote.rate.deposit;
    return { ...r, ...this.mon.card(id), id, customer: undefined, payer: undefined, key: undefined, drive: undefined, car: c ? { id: c.id, name: c.name, plate: c.plate } : null, out: bare(r.out), in: bare(r.in), ask: { ...r.ask, drivers: r.ask.drivers.map((d, i) => ({ n: i ? String(i + 1) : "", age: d.age, licence: d.licence, checked: d.checked })) }, deposits: r.deposits.map(({ amount, state, free_on }) => ({ amount, state, free_on })), ready: r.ready ?? null, want: undefined, review: r.review ?? null, parts: r.state === "held" && w && w.parts.length > 1 ? w.parts.map((amount, i) => ({ who: String(i + 1), amount, paid: i < w.in })) : [], ...(dep ? { card: { ready: true, now: this.cards.get(id) ?? null } } : {}) };
  }
  private ask(order: string, amount: number, parts: number[] = []): BdAnswer { this.wants.set(order, { amount, parts, in: 0 }); return { ok: true, order, pay: this.h.code(), amount, until: this.h.now() + 900 }; }
  private answer(m: string, op: string, a: Record<string, unknown>): BdAnswer {
    const x0 = this.S.find((y) => y.m === m), no = (why: string, x: object = {}): BdAnswer => ({ ok: false, why, ...x }), me = this.h.me, one = <T>(m: ReadonlyMap<string, T>): Record<string, T> => Object.fromEntries(m);
    if (op === "shelf") return { ok: true, rows: this.S.map((x) => ({ business: x.m, name: x.name, handle: x.handle })) };
    const followed = this.F.answer(op, a); if (followed) return followed; if (op === "saved") return { ok: true, saved: [...this.saved].map((id) => ({ id, kind: "car" })) }; if (op === "save") { if (a["on"] === false) this.saved.delete(String(a["id"])); else this.saved.add(String(a["id"])); return { ok: true }; } if (!x0) return no("none"); const mn = this.mon.answer(op, a); if (mn) return mn; const E = x0.E, W = x0.W, drivers = (): CrDriver[] => (a["drivers"] as { age: number; licence: never }[]).map((d, i) => ({ who: this.who(i), age: d.age, licence: d.licence, checked: null }));
    if (op === "answers_first") return { ok: true, asks: [...(x0.asks ?? []).map((q, i): OcQuestion => ({ id: `s${i}`, ...q })), ...this.asked.filter((q) => q.m === m).map((q): OcQuestion => ({ id: q.id, q: q.q, a: q.a, mine: true }))] };
    if (op === "ask_first") { const q = { m, id: `q${++this.n}`, q: String(a["words"]), a: null as string | null }; this.asked.push(q); setTimeout(() => { q.a = "Yes. We are happy to help."; this.h.told?.(m); }, this.h.wait === undefined ? 5000 : 3); return { ok: true, id: q.id }; }
    if (op === "price") { const q = E.quote({ ...(a["ask"] as CrAsk), drivers: drivers() }); return typeof q === "string" ? no(q) : { ok: true, quote: q }; }
    if (op === "look") return { ok: true, now: this.h.now(), branches: [...E.branches.values()], rates: one(E.rates), rules: E.rules, ages: one(E.ages as ReadonlyMap<string, number>), shop: E.shop && { ...E.shop, codes: {} }, stars: x0.stars ?? { n: 0, tenths: null }, cars: [...E.cars.values()].filter((c) => c.state !== "sold").map((c) => ({ id: c.id, kind: c.kind, cls: c.cls, branch: c.branch, model: c.model, colour: c.colour, fitted: one(c.fitted), countries: c.countries, state: c.state })),
      taken: [...E.rentals.values()].filter((r) => CP_LIVE.includes(r.state) && r.customer !== me).map((r) => { const { drivers: _d, ...ask } = r.ask; return { ...ask, state: r.state, until: r.until, due: r.due, home: r.home, at: r.out ? r.out.at : null, car: r.state === "out" ? r.car : null }; }) };
    if (op === "mine") return { ok: true, orders: [...E.rentals.values()].filter((r) => r.customer === me && !(r.state === "cancelled" && !r.owed_back && !r.paid.length)).map((r) => this.card(x0, r)) };
    if (op === "hold") { const ask = a["ask"] as CrAsk, l = drivers(), more = E.shop?.extras.find((y) => y.kind === "more_driver"); if (more?.price && l.length - 1 > (ask.adds?.find((y) => y.kind === "more_driver")?.n ?? 0)) return no("adds"); if (this.brought(ask) && !ask.spot) return no("spot"); if (ask.club && !/^[A-Z0-9]{4,24}$/.test(ask.club)) return no("club"); const r = E.book({ ...ask, drivers: l }, { customer: me, key: String(a["key"]), source: "lynkbooking" }), x = r.ok ? E.rentals.get(r.id!)! : null; return x ? { ok: true, order: `${m}-${x.id}`, total: x.quote.total, until: x.until } : no(r.why ?? "full"); }
    const id = String(a["order"]), { r } = this.at(id), had = E.paidIn(r) - r.back.reduce((n, b) => n + b.amount, 0) - r.owed_back;
    if (op === "pay") { const due = E.bill(r.id).open; if (r.state === "cancelled") return no("hold_over"); if (r.want) E.wants(r.id, null, 0); return due > 0 ? this.ask(id, due + this.mon.due(id)) : no("nothing_due"); }
    if (op === "share") { const n = a["n"] as number, all = r.quote.total + this.mon.due(id), each = Math.floor(all / n); if (r.state !== "held" || r.paid.length) return no("state"); r.until = Math.max(r.until, Math.min(this.h.now() + 7200, r.ask.from)); return this.ask(id, all, Array.from({ length: n }, (_, i) => (i ? each : all - each * (n - 1)))); }
    if (op === "review") { if (r.state !== "back" || r.review) return no("state"); r.review = { stars: a["stars"] as number, t: this.h.now(), words: String(a["words"] ?? ""), reply: "" }; return { ok: true }; }
    if (op === "book") return E.shop?.there ? { ...E.promise(r.id) } : no("pay_first"); if (op === "ready") return { ...E.ready(r.id, a["stated"] === true) }; if (op === "drop") { this.wants.delete(id); return { ...E.wants(r.id, null, 0) }; }
    if (op === "cost") return r.state !== "confirmed" ? no("state") : { ok: true, fee: E.fee(r), ...(this.mon.helps(id, E.fee(r)) ? { helps: this.mon.helps(id, E.fee(r)) } : {}), back: Math.max(0, had - E.fee(r)) };
    if (op === "change") {
      const ask = a["ask"] as Partial<CrAsk>, order = ["basic", "glass", "full"]; if ((r.ask.adds ?? []).some((y) => (({ ...r.ask, ...ask }).adds?.find((z) => z.kind === y.kind)?.n ?? 0) < y.n) || order.indexOf(ask.protect ?? r.ask.protect ?? "basic") < order.indexOf(r.ask.protect ?? "basic")) return no("too_late"); if (this.brought({ ...r.ask, ...ask }) && !r.ask.spot && !ask.spot) return no("spot");
      if (this.h.now() > r.ask.from - r.quote.rules.cancel_free_h * 3600 && Object.keys(ask).some((k) => !["adds", "protect", "spot"].includes(k))) return no("too_late"); const t = E.change(r.id, ask, true), told = { was: t.was, now: t.now, ask: t.ask }; if (!t.ok) return no(t.why!); if (a["now"] === undefined) return { ok: true, ...told }; if (a["now"] !== t.now) return no("changed", told);
      if (!t.ask) return E.change(r.id, ask).ok ? { ok: true, ...told, done: true } : no("full"); E.wants(r.id, ask, t.now!); return { ...this.ask(id, t.ask), ...told };
    }
    if (op === "cancel" && a["back"] !== undefined && a["back"] !== Math.max(0, had - (r.state === "confirmed" ? E.fee(r) : 0))) return no("changed");
    if (op === "cancel") { this.mon.cancelled(id, r.state === "confirmed" ? E.fee(r) : 0); const x = E.cancel(r.id, me); if (x.owed_back && a["back"] === undefined) setTimeout(() => void this.back(id), 6000); return { ...x }; } if (op === "flight") return { ...W.flight(r.id, a["lands"] as number) }; if (op === "extend") return { ...W.extend(r.id, a["to"] as number, a["car"] ? { car: String(a["car"]) } : {}) };
    if (op === "driver") return { ...W.addDriver(r.id, { ...(a["driver"] as CrDriver), who: this.who(r.ask.drivers.length), checked: null }) }; if (op === "accident") return { ...W.accident(r.id, a["step"] as "help", me) };
    if (op === "longer") { const x = W.longer(r.id, a["to"] as number); return x.ok ? { ok: true, pays: x.pays, same: x.same, others: (x.other_for_me ?? []).map((i) => { const c = E.cars.get(i)!; return { id: i, name: c.name, kind: c.kind, cls: c.cls }; }) } : { ok: false, why: x.why ?? "state" }; }
    if (op === "deposit_ask") { const dep = r.quote.rate.deposit; if (r.state !== "confirmed" || !dep) return { ok: false, why: "state" }; const code = this.h.code(); this.holds.set(code, id); this.cards.set(id, { amount: dep, state: "asked", taken: 0 }); return { ok: true, hold: code, amount: dep }; }
    return { ok: false, why: "none" };
  }
  private brought(a: Partial<CrAsk>): boolean { return (a.adds ?? []).some((y) => y.kind === "deliver" || y.kind === "collect"); }
  // ---- the practice partner's own answers
  /** One payment, or one part of it; the vehicle is booked with the last. */
  private settle(order: string, ref: string): boolean { const w = this.wants.get(order), { x, r } = this.at(order); if (w && ++w.in < w.parts.length) return true; this.wants.delete(order); const due = w ? w.amount - this.mon.due(order) : x.E.bill(r.id).open, ok = due > 0 && x.E.paid(r.id, due, ref).ok; if (ok) this.mon.paid(order); return ok; }
  /** The person's own payment. The friends pay their parts a little after it. */
  pays(order: string, ref: string): boolean {
    if (this.h.fails() || !this.settle(order, ref)) return false; const w = this.wants.get(order); if (w && w.in === 1 && this.h.friend) setTimeout(() => { while (this.wants.get(order) === w) this.settle(order, `other-${++this.n}`); this.h.friend!(order); }, this.h.wait === undefined ? 6000 : 3); return true;
  }
  async paid(order: string, _amount: number, reference: string): Promise<void> { this.pays(order, reference); await this.C.open(this.at(order).x.m); }
  async kept(code: string): Promise<void> { const i = this.holds.get(code), k = i && this.cards.get(i); if (!i || !k) return; const no = this.h.fails(), { x, r } = this.at(i); this.cards.set(i, { ...k, state: no ? "refused" : "held" }); if (!no) x.E.deposit(r.id, k.amount, `card-${code}`); await this.C.open(x.m); }
  async back(order: string): Promise<void> { const { x, r } = this.at(order), n = r.owed_back - this.gifted(r); if (this.h.fails()) return; this.mon.refunded(order); if (n > 0) x.E.refunded(r.id, n, `back-${order}-${r.back.length}`); { await this.C.open(x.m); } }
}
/** The sample's companies as the practice cloud keeps them, each with its own page. */
export function cqShops(l: readonly WsShop[], by: string): CqShop[] {
  return l.map((s) => { const shop: CrShop = { there: s.there, quick: s.quick, low_deposit: s.low_deposit, protect: { glass: s.protect.glass, full: s.protect.full }, extras: s.extras.map((e) => ({ kind: e.kind, name: e.name ?? e.kind, price: e.price, per: e.per, cap: e.cap, most: e.most })), codes: { WELCOME: 1_000 }, abroad: s.C.shop?.abroad ?? null, person: !!s.C.shop?.person, club: s.C.shop?.club ?? null, models: Object.fromEntries(s.cars.map((c) => [`${c.kind}|${c.cls}`, { size: c.size, seats: c.seats, doors: c.doors, bags: c.bags, gear: c.gear, fuel: c.fuel, air: c.air, range_km: c.range_km }])), where: Object.fromEntries([...s.where].map(([b, w]) => [b, { town: w.town, place: w.place, at: w.at }])) }, r = s.C.setShop(shop, by); if (!r.ok) throw new Error(`${s.id}: ${r.why}`); return { m: s.id, name: s.name, handle: s.id, E: s.C, W: s.W, asks: s.asks, stars: { n: s.score?.n ?? 0, tenths: s.score ? Math.round(s.score.tenths / 2) : null } }; });
}
export interface CqOpen { Q: PracticeCars; part: WheelPart; V: { paid(order: string, ref: string): boolean; back(order: string): Promise<void> }; /** The rentals changed: the full page reads them again. */ fill: () => void }
/** Opened once the later part has arrived: the full page of rented vehicles, asking its practice cloud. */
export function cqOpen(h: Omit<CqHost, "after" | "refused" | "friend" | "told"> & { after: () => void; also: (why: string) => void }, page: WvHost & MpHost): CqOpen {
  const S = new LiveWheels(h.now, h.code); whSamples(S, { by: page.by, now: h.now, unit: page.unit(), zone: page.zone(), currency: page.currency(), ...(page.near ? { near: page.near() } : {}) }); const metres = new Map(S.shops.flatMap((s) => [...s.where.values()].map((w): [string, number] => [String(w.at), w.metres]))); let O: WheelCloud | null = null, k = 0; const x = {} as CqOpen, fill = (): void => O?.fill();
  x.Q = new PracticeCars(cqShops(S.shops, page.by), { ...h, after: () => { fill(); h.after(); }, refused: (w) => { x.part.refusedBy(w); h.also(w); h.after(); }, friend: (o) => void x.part.answered(o).then(h.after), told: (m) => void O?.read(m).then(() => { x.part.heard(m); h.after(); }) });
  x.part = new WheelPart({ ...page, wheels: (W) => (O = new WheelCloud(x.Q.C, W, { me: h.me, key: () => `k${++k}`, metres: (at) => metres.get(String(at)) ?? -1 })) }); x.part.waits = []; x.part.ready(); x.fill = fill; x.V = { paid: (o, ref) => x.Q.pays(o, ref), back: async (o) => { await x.Q.back(o); await x.part.answered(o); h.after(); } }; return x;
}
