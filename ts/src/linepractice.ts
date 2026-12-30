/** Buses, trains and boats on the live bookings, to try without a server (section 8): the practice cloud of ts/src/bookpractice.ts for the sample town's lines. It answers the calls of
 *  services/lines.py with the same engines (contract/vectors/lines-play.v1.json holds page and cloud to the same answers); a journey over several companies is paid to each of them. Only
 *  the practice partner's answer makes anything paid or paid back. */
import type { BdAnswer } from "./bookcloud.js";
import type { RidePart } from "./bookride.js";
import { LineRide } from "./linecloud.js";
import type { LcTold } from "./linecloud.js";
import { LiveLine } from "./linelive.js";
import type { LnBagKind, LnBed, LnCar, LnOrder, LnPerson, LnTicket } from "./linelive.js";
import { LINES } from "./lines.generated.js";
import { LineOps } from "./lineops.js";
import { PracticeFollows } from "./followcloud.js";
import { PracticeTrips } from "./trippractice.js";
import { LineWays } from "./lineways.js";
import type { LwLeg } from "./lineways.js";

const YP_M = "town", YP_CARDS = ["student", "resident"];
export interface YqHost { me: string; by: string; unit: number; now: () => number; online: () => boolean; fails: () => boolean; code: () => string; after: () => void; refused: (why: string) => void; ticket: (ticket: string, code: string) => void; heard: (op: string, ok: boolean) => void; /** How long an answer takes; the samples of the tests need none. */ wait?: number; /** An insurer and a lender are signed here. */ signed?: boolean; /** The friends have paid their parts. */ friend?: (trip: string) => void; /** A company answered a question. */ told?: () => void }
/** What the companies of the sample say of their vehicles, and the stars of who travelled with them, in tenths of five. */
const YP_FIRMS: Record<string, { facts: readonly (typeof LINES.offer.facts)[number][]; n: number; tenths: number; low: boolean }> = { "Green Hills Coach": { facts: ["wifi", "power", "air_con", "toilet", "step_free"], n: 640, tenths: 44, low: true }, "Border Coach": { facts: ["air_con", "toilet", "food"], n: 312, tenths: 42, low: true }, "City Rail": { facts: ["wifi", "power", "toilet", "air_con", "food", "quiet", "step_free", "bikes"], n: 2840, tenths: 46, low: true }, "Island Boat": { facts: ["toilet", "food", "deck", "bikes", "pets", "step_free"], n: 905, tenths: 45, low: false } };
interface YqPass { id: string; key: string; company: string; currency: string; svc: "bus" | "train" | "ferry"; from: string; to: string; trips: number; price: number; paid: number; pass: string; owed: number; back: number; gone: boolean }

export class PracticeLines {
  readonly C: LineRide; readonly J: PracticeTrips; private F = new PracticeFollows((x) => this.priceOf(x.ask as unknown as { trip: string; from: number; to: number; people: LnPerson[]; first?: boolean; code?: string })); private W: LineWays; private packs = new Map<string, YqPass>(); private keys = new Map<string, string>();
  constructor(readonly T: RidePart, private h: YqHost) {
    const L = new LiveLine([], h.now, { code: () => "", digest: (x) => x }); this.W = new LineWays(T.L, h.me, h.by); this.sells();
    this.J = new PracticeTrips(T, { me: h.me, by: h.by, now: h.now, code: h.code, m: YP_M, hold: (a) => this.hold(a), told: () => h.told?.(), unit: h.unit, signed: !!h.signed, answers: h.wait === undefined, after: (id, booked) => { void this.C.open(YP_M).then(() => { if (booked) h.friend?.(id); else h.after(); }); }, ...(h.wait === undefined ? {} : { wait: 3 }) });
    this.C = new LineRide(async (_m, op, a) => { const quiet = ["shelf", "look", "mine", "ways", "codes", "trips", "trip_price", "answers_first", "saved", "follows"].includes(op); await new Promise((r) => setTimeout(r, h.wait ?? (quiet ? 120 : 450))); if (!h.online()) throw new Error("offline"); const r = this.answer(op, a); if (!quiet) h.heard(op, r.ok); return structuredClone(r); }, { me: h.me, after: h.after, refused: h.refused, code: h.ticket }, L, new LineOps(L));
  }
  /** What the companies of the sample town sell beside seats: a pass, a deck for vehicles, beds and dinner. */
  private sells(): void {
    const L = this.T.L, { by, unit: u } = this.h; for (const [i, r] of L.routes) {
      L.setPass(i, 10, 8, by); const f = YP_FIRMS[r.company]; if (f) L.setOffer(i, { kinds: { low: f.low ? -1_000 : null, free: 1_500 }, facts: f.facts, later: f.low }, by); r.rules = { ...r.rules, codes: { ...r.rules.codes, WELCOME: 1_000 } }; const v = [...new Set([...L.trips.values()].filter((t) => t.route === i).map((t) => t.vehicle))]; if (r.svc === "ferry") { L.setCars(i, { car: 2 * u, truck: 4 * u, motorbike: 6 * u }, by); for (const x of v) L.setDeck(x, 6000, 60000, by); }
      const night = this.T.beds.get(i); if (r.svc === "train") L.setNight(i, night?.price ?? 0, 12 * u, by); if (night) for (const x of v) L.setCabins(x, night.cabins, by);
    }
  }
  private mine(id: unknown): LnOrder { const o = this.T.L.orders.get(String(id)); if (!o || o.customer !== this.h.me) throw new Error("offline"); return o; }
  private live(o: LnOrder): LnTicket[] { return o.tickets.map((k) => this.T.L.tickets.get(k)!).filter((t) => t.state === "live" || t.state === "boarded"); }
  private due(o: LnOrder): number { return this.T.L.due(o) - this.T.L.paidIn(o) + o.back.reduce((n, b) => n + b.amount, 0); }
  private card(o: LnOrder): object {
    const { L, O, R, told } = this.T, l = o.tickets.map((k) => L.tickets.get(k)!), has = <V>(m: ReadonlyMap<string, V>): Record<string, V> => Object.fromEntries(l.filter((t) => m.has(t.id)).map((t) => [t.id, m.get(t.id)!])), money = (x: readonly { amount: number; ref: string }[]): object[] => x.map((p, n) => ({ amount: p.amount, ref: p.ref.startsWith("gift:") ? `gift:${n}` : String(n) })), { key: _k, customer: _c, payer: _p, ...own } = o;
    return { ...own, pass: !!o.pass, paid: money(o.paid), back: money(o.back), tickets: l.map(({ digest: _d, seen_by: _s, order: _o, who, ...t }) => ({ ...t, who: who === this.h.me ? "" : who })), bags: [...O.bags.values()].filter((b) => o.tickets.includes(b.ticket)).map(({ claim: _x, ...b }) => b), way: o.way ?? "", waits: !!o.waits, told: has<LcTold>(told), claims: has(R.claims), helps: has(R.helps) };
  }
  /** What this party pays for a trip today; null: there is no room for all of them. */
  private priceOf(x: { trip: string; from: number; to: number; people: LnPerson[]; first?: boolean; code?: string }): number | null { const L = this.T.L, taken = new Set<string>(); if (L.trips.get(x.trip)?.state !== "planned") return null; let n = 0; for (const p of x.people) { const seat = L.free(x.trip, x.from, x.to, p, taken).find((s) => s.add > 0 === !!x.first); if (!seat) return null; taken.add(seat.no); n += L.price(x.trip, x.from, x.to, p, seat.add, x.code ?? "").total; } return n; }
  private left(p: YqPass): number { return this.T.L.passes.get(p.pass)?.left ?? p.trips; }
  private packCard(p: YqPass): object { const L = this.T.L, { key: _k, pass: _p, ...own } = p; return { ...own, left: p.gone ? 0 : this.left(p), uses: (L.passes.get(p.pass)?.uses ?? []).map((u) => ({ trip: u.trip, start: L.trips.get(u.trip)!.start, zone: L.route(L.trips.get(u.trip)!).stops[0]!.zone })) }; }
  private look(): BdAnswer {
    const { L, R } = this.T, h = this.h; L.sweep(); this.W.look(); const own = [...L.orders.values()].filter((o) => o.customer === h.me), been = new Set(own.flatMap((o) => o.tickets.map((k) => L.tickets.get(k)!.trip))), trips = [...L.trips.values()].filter((t) => been.has(t.id) || (t.state === "planned" && h.now() < L.end(t) + t.late_s)), theirs = [...L.tickets.values()].filter((t) => ["live", "boarded"].includes(t.state) && L.orders.get(t.order)!.customer !== h.me && L.orders.get(t.order)!.state !== "released"), taken: Record<string, Record<string, [number, number][]>> = {}, decks: Record<string, object[]> = {};
    for (const t of theirs) { if (t.seat && !t.off) ((taken[t.trip] ??= {})[t.seat] ??= []).push([t.from, t.to]); if (t.car) (decks[t.trip] ??= []).push({ from: t.from, to: t.to, cm: t.car.cm, kg: t.car.kg }); }
    return { ok: true, now: h.now(), stars: Object.fromEntries(Object.entries(YP_FIRMS).map(([c, x]) => [c, { n: x.n, tenths: x.tenths }])), said: this.J.said, platforms: Object.fromEntries(R.platforms), routes: [...L.routes.values()].map((r) => ({ ...r, rules: { ...r.rules, codes: Object.fromEntries(Object.entries(r.rules.codes).filter(([k]) => YP_CARDS.includes(k))) } })), vehicles: [...L.vehicles.values()].map(({ owner: _o, ...v }) => v), trips: trips.map((t) => ({ id: t.id, route: t.route, vehicle: t.vehicle, start: t.start, state: t.state, closed: [...t.closed], late_s: t.late_s, ...(t.number ? { number: t.number } : {}) })), taken, decks, beds: {} };
  }
  private hold(a: Record<string, unknown>): BdAnswer {
    const L = this.T.L, { me, by } = this.h, key = `${me}|${String(a["key"])}`, had = this.keys.get(key), trip = String(a["trip"]), from = a["from"] as number, to = a["to"] as number, car = a["car"] as Pick<LnCar, "kind" | "cm"> | undefined, bed = a["bed"] as LnBed | undefined, no = (why = "full"): BdAnswer => ({ ok: false, why }), people = (a["people"] as LnPerson[]).map((p, i) => ({ ...p, who: i ? `${me}#${i + 1}` : me }));
    if (had) { const o = L.orders.get(had)!; return { ok: true, order: o.id, total: o.total, until: o.until }; } L.sweep(); const why = (car && L.carWhy(trip, from, to, car.kind, car.cm)) || (bed && L.bedWhy(trip, bed, people.filter((p) => !p.lap).length)); if (why) return no(why);
    const r = L.hold(trip, from, to, people, { customer: me, key, source: "lynkbooking", code: String(a["code"] ?? ""), kind: (a["kind"] ?? "") as "" }); if (!r.ok) return no(r.why); const o = L.orders.get(r.id!)!, more = [car && L.putCar(o.tickets.find((k) => L.tickets.get(k)!.seat)!, car.kind, car.cm, by), bed && L.putBed(o.id, bed, by)].find((x) => x && !x.ok); if (more) { L.letGo(o.id); return no(more.why); }
    this.keys.set(key, o.id); return { ok: true, order: o.id, total: o.total, until: o.until };
  }
  private passUse(a: Record<string, unknown>): BdAnswer {
    const L = this.T.L, { me, by } = this.h, p = this.packs.get(String(a["pass"])), t = L.trips.get(String(a["trip"])), no = (why: string): BdAnswer => ({ ok: false, why }), key = `${me}|${String(a["key"])}`, had = this.keys.get(key); if (had) return { ok: true, order: had }; if (!p?.paid || p.gone || !t) return no("not_valid");
    const r = L.route(t), x = a["from"] as number, z = a["to"] as number, e = L.passes.get(p.pass)!; if (r.company !== p.company || ![p.from, p.to].includes(r.stops[x]!.name) || ![p.from, p.to].includes(r.stops[z]!.name)) return no("not_valid"); if (e.uses.some((u) => u.trip === t.id)) return no("already"); if (!e.left) return no("empty");
    const free = L.free(t.id, x, z).filter((s) => !s.add), seat = a["seat"] ? free.find((s) => s.no === a["seat"]) : free[0]; if (!seat) return no(a["seat"] ? "taken" : "full"); const h = L.hold(t.id, x, z, [{ who: me, age: 30, seat: seat.no }], { customer: me, key, source: "lynkbooking" }); if (!h.ok) return no(h.why ?? "full");
    const o = L.orders.get(h.id!)!, k = L.tickets.get(o.tickets[0]!)!; k.worth = Math.floor(p.price / p.trips); k.price = o.total = 0; o.pass = p.id; L.usePass(p.pass, t.id, me); L.agree(o.id, by); this.keys.set(key, o.id); return { ok: true, order: o.id };
  }
  private answer(op: string, a: Record<string, unknown>): BdAnswer {
    const { L, O, R, told } = this.T, { me, by } = this.h, res = (r: { ok: boolean; why?: string }): BdAnswer => (r.ok ? { ...r, ok: true } : { ok: false, why: r.why ?? "state" }), no = (why: string): BdAnswer => ({ ok: false, why });
    if (op === "shelf") return { ok: true, rows: [...L.routes.values()].filter((r) => !a["svc"] || r.svc === a["svc"] || r.rules.joined).map((r) => ({ business: YP_M, name: r.company, handle: "", route: r.id, line: r.name, svc: r.svc ?? "bus", stops: r.stops.map((s) => s.name) })) };
    if (op === "look") return this.look(); if (op === "ways") { this.W.look(); return { ok: true, ways: [...this.W.ways.values()].map((w) => ({ ...w, legs: w.legs.map((x) => ({ business: YP_M, order: x.order })) })) }; }
    if (op === "mine") { O.follow(); return { ok: true, orders: [...L.orders.values()].filter((o) => o.customer === me && (o.state !== "released" || o.owed_back)).map((o) => this.card(o)), passes: [...this.packs.values()].map((p) => this.packCard(p)) }; }
    if (op === "hold") return this.hold(a); if (op === "pass_use") return this.passUse(a);
    if (op === "pass_buy") {
      const had = this.packs.get(this.keys.get(`${me}|${String(a["key"])}`) ?? ""); if (had) return { ok: true, pass: had.id, price: had.price }; const t = L.trips.get(String(a["trip"])), r = t && L.route(t), x = a["from"] as number, z = a["to"] as number, rule = r?.rules.pass; if (!t || !r || !rule || L.at(t.id, x, true) <= this.h.now()) return no("no_trip");
      const id = L.id("pack"), price = L.price(t.id, x, z, { age: 30 }, 0).total * rule.pays; this.packs.set(id, { id, key: String(a["key"]), company: r.company, currency: r.currency, svc: r.svc ?? "bus", from: r.stops[x]!.name, to: r.stops[z]!.name, trips: rule.trips, price, paid: 0, pass: "", owed: 0, back: 0, gone: false }); this.keys.set(`${me}|${String(a["key"])}`, id); return { ok: true, pass: id, price };
    }
    if (op === "pass_pay" || op === "pass_off") {
      const p = this.packs.get(String(a["pass"])); if (!p) return no("state"); if (op === "pass_pay") return p.paid || p.gone ? no("nothing_due") : { ok: true, pass: p.id, pay: this.h.code(), amount: p.price }; const left = this.left(p); if (!p.paid || p.gone || !left) return no("state"); p.owed = Math.floor((p.price * left) / p.trips); p.gone = true; L.passes.get(p.pass)!.left = 0; this.later(p.id); return { ok: true, owed_back: p.owed };
    }
    if (op === "way_hold") { const k = `${me}|${String(a["key"])}`, had = this.keys.get(k); if (had) return { ok: true, way: had }; const r = this.W.hold((a["legs"] as (LwLeg & { business: string })[]).map(({ business: _b, ...l }) => l), (a["people"] as LnPerson[]).map((p, i) => ({ ...p, who: i ? `${me}#${i + 1}` : me }))); if ("why" in r) return no(r.why); this.keys.set(k, r.id); return { ok: true, way: r.id }; }
    if (op === "way_next") return this.W.next(String(a["way"])) ? { ok: true } : no("full"); if (op === "way_drop" || op === "way_cancel") { const l = op === "way_drop" ? this.W.drop(String(a["way"])) : this.W.cancel(String(a["way"])); for (const o of l) this.later(o); return l.length ? { ok: true } : no("state"); }
    const followed = this.F.answer(op, a); if (followed) return followed; const trip = this.J.answer(op, a); if (trip) return trip; const o = this.mine(a["order"]);
    if (op === "pay") { L.sweep(); const n = this.due(o); return o.state === "released" ? no("hold_over") : n <= 0 ? no("nothing_due") : { ok: true, order: o.id, pay: this.h.code(), amount: n }; }
    if (op === "codes") return o.state !== "confirmed" ? no("state") : { ok: true, codes: Object.fromEntries(this.live(o).filter((t) => t.state === "live" && !t.given).map((t) => [t.id, L.newCode(t)])) };
    if (op === "cancel") { const p = this.packs.get(String(o.pass ?? "")), l = this.live(o).filter((t) => t.state === "live"), in_time = o.free_until !== null && this.h.now() <= o.free_until; let r: BdAnswer = no("state"); for (const t of l) { r = res(L.cancel(t.id, "customer", me)); told.delete(t.id); if (r.ok && p && in_time) L.passBack(p.pass, t.trip, me); } this.later(o.id); return r; }
    if (op === "say") {
      let done = false; for (const t of this.live(o)) { const d = told.get(t.id); if (!d || (d.kind !== "left" && d.kind !== "closed")) continue; const r = d.kind === "left" ? L.leftOut(t.id, a["yes"] ? "next" : "back", by) : L.otherStop(t.id, a["yes"] ? d.other : null, by); if (!r.ok) continue; done = true; told.delete(t.id); const lost = r as { car_off?: boolean; less?: boolean }; if (r.id && (lost.car_off || lost.less)) told.set(r.id, { kind: lost.car_off ? "car" : "less" }); } this.later(o.id); return done ? { ok: true } : no("full");
    }
    if (op === "give") return res(L.give(String(a["ticket"]), String(a["name"] ?? ""), me)); if (op === "bag") return res(O.addBag(String(a["ticket"]), a["kind"] as LnBagKind, a["kg"] as number, by)); if (op === "meal") return res(L.putMeal(o.id, by)); if (op === "help") { const t = this.live(o).find((x) => x.chair); return t ? res(R.helpFor(t.id)) : no("state"); }
    return no("none");
  }
  private later(id: string): void { setTimeout(() => void this.back(id), 6000); }
  // ---- the practice partner's own answers
  async paid(order: string, amount: number, reference: string): Promise<boolean> {
    if (this.h.fails()) return false; const L = this.T.L, p = this.packs.get(order); let ok = false; if (p) { if (!p.paid && amount === p.price) { p.pass = L.sellPass(this.h.me, p.trips, p.price, this.h.by).id!; p.paid = amount; ok = true; } } else { ok = L.paid(order, amount, reference).ok; const w = L.orders.get(order)?.way; if (w) this.W.paid(w); } await this.C.codes(order); return ok;
  }
  /** The person's own payment for a journey. The friends pay their parts a little after it. */
  pays(trip: string, ref: string): boolean { if (this.h.fails() || !this.J.paid(trip, ref)) return false; if (this.J.shares(trip) && this.h.friend) setTimeout(() => { for (let i = 0; this.J.shares(trip); i++) this.J.paid(trip, `${ref}-${i}`); this.h.friend!(trip); }, this.h.wait === undefined ? 6000 : 3); return true; }
  async tripBack(trip: string): Promise<void> { if (this.h.fails()) return; this.J.back(trip); await this.C.open(YP_M); this.h.after(); }
  async back(id: string): Promise<void> { if (this.h.fails()) return; const p = this.packs.get(id), o = this.T.L.orders.get(id), n = p?.owed ?? o?.owed_back ?? 0; if (!n) return; if (p) { p.owed = 0; p.back += n; } else this.T.L.refunded(id, n, `back-${id}-${o!.back.length}`); await this.C.open(YP_M); this.h.after(); }
}
/** Opened once the later part has arrived. */
export const yqOpen = (T: RidePart, h: YqHost): PracticeLines => new PracticeLines(T, h);
