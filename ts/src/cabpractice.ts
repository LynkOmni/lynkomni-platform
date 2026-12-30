/** Taxis and airport transfers on the live bookings, to try without a server (section 8): the practice cloud of ts/src/bookpractice.ts for one sample operator. It answers the calls of services/rides.py
 *  with the same engines (ts/src/cablive.ts, ts/src/xferlive.ts; contract/vectors/cabs-play.v1.json holds page and cloud to the same answers). A driver is sent only once the practice partner said that
 *  the ride is paid, or for cash; then the sample driver comes, starts and arrives within two minutes, so that every step can be seen. */
import type { BdAnswer } from "./bookcloud.js";
import { CabRide } from "./cabcloud.js";
import type { CgMoney, CgPlace, CgXAsk } from "./cabcloud.js";
import { LiveCabs, cbNo } from "./cablive.js";
import type { CbAsk, CbKind, CbRide } from "./cablive.js";
import { CabWays } from "./cabways.js";
import { CABS } from "./rides.generated.js";
import type { CqHost } from "./carpractice.js";
import { LiveTransfers, xfGroup } from "./xferlive.js";
import type { XfCarOf, XfTrip } from "./xferlive.js";

const KP_M = "neighbour-taxi", KP_AIR = "Kigo Airport", KP_PAY_S = 900;
const KP_WAYS: readonly (readonly [string, string, number, number])[] = [["Nova Market", "Sola Hotel", 5, 11], ["Nova Market", "Kigo Station", 5, 12], ["Sola Hotel", "Lumo Hospital", 3, 7], ["Kigo Station", "Mira School", 2, 5], ["Sola Hotel", KP_AIR, 13, 26]];
const KP_DRIVERS = [["Ama", "RAC 210 A", "taxi", "Kigo Station", 4], ["Jean", "RAC 214 C", "taxi", "Lumo Hospital", 4], ["Musa", "RAD 220 M", "moto", "Nova Market", 1], ["Lea", "RAC 230 W", "wheelchair", "Sola Hotel", 4]] as const;
export interface KqHost extends CqHost { zone: () => string; currency: () => string; unit: () => number; /** After how many milliseconds the sample driver takes the next step; 0 stands still. */ steps_ms: number }
interface KpAcct { way: "online" | "cash"; paid: { amount: number; ref: string }[]; back: number; fee: number; /** Of what went back: parts of a shared fare. */ apart?: number }

export class PracticeCabs {
  readonly C: CabRide; readonly E: LiveCabs; readonly T: LiveTransfers; private M = new CabWays(); private accts = new Map<string, KpAcct>(); private links = new Map<string, string>(); private seen = new Set<string>(); private spots: CgPlace[] = [];
  constructor(private h: KqHost) {
    const u = h.unit(), way = (a: string, b: string): { m: number; s: number } | null => this.M.way(a, b); for (const [a, b, km, min] of KP_WAYS) this.M.set(a, b, km * 1000, min * 60);
    this.E = new LiveCabs([{ id: "o", role: "owner" }], h.now, { currency: h.currency(), fares: [{ from: 0, base: u, km: Math.round(0.6 * u), minute: Math.round(0.1 * u), least: 2 * u }], law_most_bp: null, own_most_bp: 0, detour_most_bp: 2000, free_cancel_s: 120, cancel_fee: u, kind_bp: { moto: 6000 }, share_bp: 3000, airports: [KP_AIR], xfer: { base: 4 * u, big: 6 * u, km: u, step: 2 * u } }, way);
    for (const [name, plate, kind, at, seats] of KP_DRIVERS) { const id = this.E.addDriver({ id: name.toLowerCase(), name, plate, kind, at, seats, needs: kind === "wheelchair" ? ["ramp"] : [], helmets: kind === "moto" ? 1 : 0 }); for (const p of CABS.papers) this.E.paper(id, p, "ok"); this.E.looked(id, "o", true); this.E.face(id, true, h.zone()); }
    this.T = new LiveTransfers(h.now, way, () => h.code().slice(0, 4)); this.T.addCar({ id: "RAC 301 T", driver: "Grace", at: KP_AIR, seats: 4, bags: 4 }); this.T.addCar({ id: "RAC 302 T", driver: "Paul", at: KP_AIR, seats: 7, bags: 8 });
    this.C = new CabRide(async (_m, op, a) => { const quiet = ["shelf", "look", "mine", "offers", "x_offer", "followed"].includes(op); await new Promise((r) => setTimeout(r, quiet ? 150 : 450)); if (!h.online()) throw new Error("offline"); const r = this.answer(op, a); if (!quiet) h.heard(op, r.ok); return structuredClone(r); }, { me: h.me, now: h.now, after: h.after, refused: h.refused });
  }
  private acct(id: string): KpAcct { let a = this.accts.get(id); if (!a) this.accts.set(id, (a = { way: "online", paid: [], back: 0, fee: 0 })); return a; }
  private got(id: string): number { return this.acct(id).paid.reduce((n, p) => n + p.amount, 0); }
  private total(x: CbRide | XfTrip): number { return "ask" in x ? x.price.total - x.credit + (x.extra ?? 0) - (x.less ?? 0) : x.price; }
  private money(x: CbRide | XfTrip): CgMoney { const a = this.acct(x.id), parts = "ask" in x && x.split ? x.split.each * x.split.in.length : 0, got = this.got(x.id), over = x.state === "cancelled" || x.state === "off", all = this.total(x), back = a.back - (a.apart ?? 0), owed = parts - (a.apart ?? 0) + Math.max(0, got - (over ? a.fee : x.state === "done" ? all : Math.max(all, got)) - back); return { id: x.id, way: a.way, paid: got - back, fee: a.fee, owed, due: over ? 0 : Math.max(0, all - got + back) }; }
  private one(id: unknown): CbRide | XfTrip { const x = this.E.rides.get(String(id)) ?? this.T.trips.get(String(id)); if (!x || ("ask" in x ? x.customer : x.guest) !== this.h.me) throw new Error("offline"); return x; }
  /** One car if one is enough, and otherwise as few as it takes (core/cabs.py x_group). */
  private xOffer(a: CgXAsk): BdAnswer {
    const o = this.xOne(a); if (o.ok || !["seats", "bags", "full"].includes(o.why ?? "")) return o; const got: BdAnswer[] = [], l = xfGroup(a, [...this.T.cars.values()].filter((c) => !c.own), (w, but) => { const r = this.xOne({ ...a, ...w }, but); if (!r.ok) return null; got.push(r); return { car: String(r["car"]), price: Number(r["price"]) }; }); if (!l) return o;
    const of = l.map((c) => got.filter((g) => g["car"] === c.car).at(-1)!), sum = (k: string): number => of.reduce((n, g) => n + Number(g[k]), 0); return { ...of.reduce((x, y) => (Number(y["at"]) < Number(x["at"]) ? y : x)), price: sum("price"), seats: sum("seats"), bags: sum("bags"), cars: l };
  }
  private xOne(a: CgXAsk, but: ReadonlySet<string> = new Set()): BdAnswer {
    const X = this.E.rules.xfer!, out = a.way === "out", from = out ? a.airport : a.place, to = out ? a.place : a.airport, w = this.M.way(from, to); if (!w || from === to) return { ok: false, why: "no_way" }; const leave = out ? null : this.T.leave(from, to, a.at, a.bags > 0)!, at = leave ? leave.at : a.at; if (at < this.h.now()) return { ok: false, why: "past" };
    const t = { people: a.people, bags: a.bags, needs: a.needs }, l = [...this.T.cars.values()].filter((c) => !c.own && !but.has(c.id)).sort((p, q) => p.seats - q.seats), fit = l.filter((c) => this.T.fitsCar(c.id, t) === null); if (!fit.length) return { ok: false, why: (l.length ? this.T.fitsCar(l.at(-1)!.id, t) : null) ?? "full" };
    const c = fit.find((y) => ![...this.T.trips.values()].some((o) => o.car === y.id && !["off", "done"].includes(o.state) && Math.abs(o.at - at) < 2 * w.s)); return c ? { ok: true, from, to, at, price: (c.seats > 4 ? X.big : X.base) + Math.round((X.km * w.m) / 1000), car: c.id, seats: c.seats, bags: c.bags, step: X.step, parts: leave?.parts ?? [] } : { ok: false, why: "full" };
  }
  private answer(op: string, a: Record<string, unknown>): BdAnswer {
    const like = (): { again?: string } => { const d = this.E.rides.get(String(a["again"] ?? ""))?.driver; return d ? { again: d } : { again: undefined as unknown as string }; }, E = this.E, T = this.T, me = this.h.me, ride = (x: CbRide | XfTrip): x is CbRide => "ask" in x;
    if (op === "shelf") return { ok: true, rows: [{ business: KP_M, name: "Neighbour Taxi", handle: "neighbour.taxi", local: true, transfer: true }] };
    if (op === "places") return { ok: true, places: this.spots }; if (op === "place_drop") { this.spots = this.spots.filter((x) => x.id !== a["id"]); return { ok: true, places: this.spots }; }
    if (op === "place_save") { const kind = a["kind"] as CgPlace["kind"], place = String(a["place"]); this.spots = [...this.spots.filter((x) => x.place !== place && (kind === "other" || x.kind !== kind)), { id: this.h.code(), kind, place }]; return { ok: true, places: this.spots }; }
    if (op === "look") { const kinds: Partial<Record<CbKind, number>> = {}; for (const d of E.drivers.values()) if (E.can(d.id).ok) kinds[d.kind] = Math.max(kinds[d.kind] ?? 0, d.seats); return { ok: true, now: this.h.now(), zone: this.h.zone(), places: this.M.places(), ways: Object.fromEntries(this.M.direct), rules: E.rules, kinds, vehicles: T.cars.size, credit: E.credits.get(me) ?? 0, runs: [] }; }
    if (op === "followed") { const r = E.rides.get(this.links.get(String(a["code"])) ?? ""); if (!r || r.state === "cancelled") return { ok: false, why: "over" }; const d = r.driver ? E.drivers.get(r.driver) : null, go = r.started ?? r.arrives; return { ok: true, from: r.ask.from, to: r.ask.to, state: r.state, there: r.ended ?? r.there ?? (go ? go + r.price.s : null), driver: d ? { name: d.name, plate: d.plate } : null, business: "Neighbour Taxi", zone: this.h.zone() }; }
    if (op === "mine") {
      E.sweep(); const rides = [...E.rides.values()].filter((r) => r.customer === me && !(r.state === "cancelled" && !this.got(r.id) && !r.driver)), trips = [...T.trips.values()].filter((t) => t.guest === me && !(t.state === "off" && !this.got(t.id)));
      return { ok: true, credit: E.credits.get(me) ?? 0, liked: E.liked(me).slice(0, 5).map((d) => ({ ride: [...E.rides.values()].filter((r) => r.customer === me && r.driver === d && r.stars).at(-1)!.id, name: E.drivers.get(d)!.name })), rides: rides.map((r) => { const d = r.driver ? E.drivers.get(r.driver) : null, { customer: _c, watch: _w, source: _s, ...x } = r; return { ...x, ...this.money(r), key: undefined, steps: r.steps.map(({ t, what }) => ({ t, what })), driver: d ? { name: d.name, plate: d.plate } : null, followed: [...this.links.values()].filter((i) => i === r.id).length }; }),
        trips: trips.map((t) => { const c = t.car ? T.cars.get(t.car) : null, { guest: _g, ...x } = t; return { ...x, ...this.money(t), booked: t.paid, no: t.id.slice(1), car: c ? { id: c.id, driver: c.driver, seats: c.seats, bags: c.bags } : null }; }) };
    }
    if (op === "offers") return { ok: true, offers: (Object.keys(CABS.kinds) as CbKind[]).filter((k) => [...E.drivers.values()].some((d) => d.kind === k)).map((kind) => { const o = E.offer({ ...(a as unknown as CbAsk), ...like(), area: String(a["from"]), kind }); return o.ok ? { kind, why: null, price: o.price, wait_min: o.wait_min } : { kind, why: o.why }; }) };
    if (op === "x_offer") return this.xOffer(a as unknown as CgXAsk);
    if (op === "ask") {
      const cash = a["way"] === "cash", r = E.ask({ from: String(a["from"]), to: String(a["to"]), kind: a["kind"] as CbKind, people: a["people"] as number, area: String(a["from"]), needs: a["needs"] as string[], ...(a["again"] ? like() : {}), ...(a["shared"] ? { shared: true } : {}) }, { customer: me, key: String(a["key"]), source: "lynkbooking", ...(cash ? {} : { pay_by: this.h.now() + KP_PAY_S }) }); if (!r.ok) return { ok: false, why: r.why ?? "nobody" };
      const x = E.rides.get(r.id!)!; if (!this.accts.has(x.id)) { this.acct(x.id).way = cash ? "cash" : "online"; E.useCredit(x.id); if (this.money(x).due <= 0) x.hold = null; } E.match(); this.drive(x.id); return { ok: true, order: x.id, amount: cash ? 0 : this.money(x).due };
    }
    if (op === "x_book") { const o = this.xOffer(a as unknown as CgXAsk); if (!o.ok) return o; const w = a as unknown as CgXAsk, all = (o["cars"] as XfCarOf[] | undefined) ?? [{ car: String(o["car"]), price: o["price"] as number, people: w.people, bags: w.bags }], made: string[] = []; for (const [j, c] of all.entries()) { const r = T.book({ key: `${String(a["key"])}#${j}`, guest: me, from: String(o["from"]), to: String(o["to"]), at: o["at"] as number, price: c.price, people: c.people, bags: c.bags, needs: j ? [] : w.needs, car: c.car, flight: w.way === "out" && a["flight"] ? String(a["flight"]) : null, step_price: o["step"] as number, paid: false }); if (!r.ok) { for (const i of made) T.cancel(i, me); return { ok: false, why: r.why ?? "full" }; } made.push(r.id!); } if (made.length > 1) for (const i of made) T.trips.get(i)!.group = made[0]!; return { ok: true, order: made[0]!, amount: made.reduce((n, i) => n + this.money(T.trips.get(i)!).due, 0) }; }
    const x = this.one(a["order"]);
    if (op === "pay") { const due = ride(x) ? this.money(x).due : this.together(x).reduce((n, t) => n + this.money(t).due, 0); return due > 0 ? { ok: true, pay: this.h.code(), amount: due } : { ok: false, why: "nothing_due" }; }
    if (op === "cancel") { const got = this.got(x.id), r = ride(x) ? E.cancel(x.id, me) : T.cancel(x.id, me); if (!r.ok) return { ...r }; this.acct(x.id).fee = Math.min(r.fee ?? 0, got); if (this.money(x).owed) setTimeout(() => void this.back(x.id), 6000); return { ok: true, fee: this.acct(x.id).fee, owed_back: this.money(x).owed }; }
    if (op === "agree") return { ...(ride(x) ? E.agree(x.id, me, a["yes"] === true) : T.agree(x.id, me, a["yes"] === true)) };
    if (!ride(x)) return op === "flight" && x.flight ? { ...T.flight(x.id, a["lands"] as number, x.from, () => 0) } : { ok: false, why: "state" };
    if (op === "change") return { ...E.change(x.id, { ...(a["to"] ? { to: String(a["to"]) } : {}), ...(a["stops"] ? { stops: a["stops"] as string[] } : {}) }) };
    if (op === "rate") return { ...E.rate(x.id, me, a["stars"] as number) }; if (op === "thanks") { const r = E.thanks(x.id, me, a["amount"] as number); return { ...r, amount: this.money(x).due }; }
    if (op === "split") { const n = a["n"] as number, r = this.acct(x.id).way === "online" && !this.money(x).due ? E.split(x.id, me, n) : { ...cbNo("state"), each: 0 }; if (!r.ok) return { ...r }; if (this.h.steps_ms) setTimeout(() => void this.part(x.id, 2), 6000); return { ok: true, each: r.each, codes: Array.from({ length: n - 1 }, () => this.h.code() + this.h.code()) }; }
    if (op === "quiet") return { ok: E.quietHelp(x.id, me, () => "").ok };
    if (op === "lose") return { ...E.lose(x.id, String(a["what"]), me) }; if (op === "bring") { const r = E.bring(x.id, me); return { ...r, amount: this.money(x).due }; } if (op === "say") return { ...E.say(x.id, String(a["what"]), me) };
    if (op === "follow") { if (!["asked", "accepted", "on_way"].includes(x.state)) return { ok: false, why: "state" }; const code = this.h.code() + this.h.code(); this.links.set(code, x.id); return { ok: true, follow: code }; }
    if (op === "unfollow") { for (const [k, i] of [...this.links]) if (i === x.id) this.links.delete(k); return { ok: true }; }
    return { ok: false, why: "none" };
  }
  /** The sample driver: at the door, on the way, there. Each step is one of the driver's own, as on the driver's phone. */
  private drive(id: string): void {
    const r = this.E.rides.get(id); if (!this.h.steps_ms || !r?.driver || this.seen.has(id)) return; this.seen.add(id); const go = (f: (d: string) => unknown, n: number): void => { setTimeout(() => { const d = this.E.rides.get(id)?.driver; if (d) f(d); void this.C.open(KP_M); }, this.h.steps_ms * n); };
    go((d) => this.E.atDoor(id, d), 1); go((d) => this.E.start(id, d), 2); go((d) => { this.E.end(id, d); const x = this.E.rides.get(id)!, a = this.acct(id), due = this.money(x).due; if (a.way === "cash" && due > 0) a.paid.push({ amount: due, ref: "cash" }); }, 4);
  }
  // ---- the practice partner's own answers
  /** The cars of one group that nobody has paid yet go together. */
  private together(t: XfTrip): XfTrip[] { return t.group && !t.paid ? [...this.T.trips.values()].filter((x) => x.group === t.group && !x.paid && x.state === "planned") : [t]; }
  async paid(order: string, amount: number, reference: string): Promise<void> {
    const g = this.T.trips.get(order), l = g ? this.together(g) : []; if (l.length > 1) { if (!this.h.fails()) for (const x of l) { this.acct(x.id).paid.push({ amount: this.money(x).due, ref: reference }); this.T.paid(x.id); } await this.C.open(KP_M); return; }
    const a = this.acct(order), x = this.E.rides.get(order), t = this.T.trips.get(order); if (!this.h.fails() && !a.paid.some((p) => p.ref === reference)) { a.paid.push({ amount, ref: reference }); if (x && this.money(x).due <= 0 && x.state === "asked") { x.hold = null; this.E.match(); } if (t) this.T.paid(order); } this.drive(order); await this.C.open(KP_M);
  }
  /** One of the others paid their part of the fare: it goes back to the rider. */
  async part(order: string, j: number): Promise<void> { const x = this.E.rides.get(order); if (!x?.split || this.h.fails() || !this.E.splitIn(order, j).ok) return; await this.C.open(KP_M); setTimeout(() => { const a = this.acct(order); a.apart = (a.apart ?? 0) + x.split!.each; a.back += x.split!.each; void this.C.open(KP_M); }, this.h.steps_ms ? 6000 : 0); }
  async back(order: string): Promise<void> { const x = this.E.rides.get(order) ?? this.T.trips.get(order); if (x && !this.h.fails()) { this.acct(order).back += this.money(x).owed; await this.C.open(KP_M); } }
}
/** Opened once the later part has arrived. */
export const kqOpen = (h: KqHost): PracticeCabs => new PracticeCabs(h);
