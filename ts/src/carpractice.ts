/** Rented vehicles on the live bookings, to try without a server (section 8): the practice cloud of ts/src/bookpractice.ts for one sample rental business. It answers the calls of services/rentals.py
 *  with the same engine (ts/src/carlive.ts; contract/vectors/cars-play.v1.json holds page and cloud to the same answers). Only the practice partner's answer makes anything paid or set aside. */
import type { BdAnswer, BdKeep } from "./bookcloud.js";
import type { CarCare } from "./carcare.js";
import { CarRide } from "./carcloud.js";
import type { CrAsk, CrDriver, CrRental, LiveCars } from "./carlive.js";

const CP_M = "city-cars", CP_LIVE = ["held", "confirmed", "out"];
export interface CqHost { me: string; now: () => number; online: () => boolean; fails: () => boolean; code: () => string; after: () => void; refused: (why: string) => void; heard: (op: string, ok: boolean) => void }

export class PracticeCars {
  readonly C: CarRide; private cards = new Map<string, NonNullable<BdKeep["now"]>>(); private holds = new Map<string, string>();
  constructor(private E: LiveCars, private W: CarCare, private h: CqHost) {
    this.C = new CarRide(async (_m, op, a) => { await new Promise((r) => setTimeout(r, op === "look" || op === "mine" ? 150 : 450)); if (!h.online()) throw new Error("offline"); const r = this.answer(op, a); if (!["look", "mine", "shelf", "longer"].includes(op)) h.heard(op, r.ok); return structuredClone(r); }, { me: h.me, now: h.now, after: h.after, refused: h.refused });
  }
  private mine(id: unknown): CrRental { const r = this.E.rentals.get(String(id)); if (!r || r.customer !== this.h.me) throw new Error("offline"); return r; }
  private who = (n: number): string => (n ? `${this.h.me}#${n + 1}` : this.h.me);
  private card(r: CrRental): object {
    const c = r.car ? this.E.cars.get(r.car) : undefined, bare = (m: CrRental["out"]): object | null => m && { km: m.km, fuel: m.fuel, at: m.at }, dep = r.quote.rate.deposit;
    return { ...r, customer: undefined, payer: undefined, key: undefined, drive: undefined, car: c ? { id: c.id, name: c.name, plate: c.plate } : null, out: bare(r.out), in: bare(r.in), ask: { ...r.ask, drivers: r.ask.drivers.map((d, i) => ({ n: i ? String(i + 1) : "", age: d.age, licence: d.licence, checked: d.checked })) }, deposits: r.deposits.map(({ amount, state, free_on }) => ({ amount, state, free_on })), ...(dep ? { card: { ready: true, now: this.cards.get(r.id) ?? null } } : {}) };
  }
  private answer(op: string, a: Record<string, unknown>): BdAnswer {
    const E = this.E, me = this.h.me, one = <T>(m: ReadonlyMap<string, T>): Record<string, T> => Object.fromEntries(m);
    if (op === "shelf") return { ok: true, rows: [{ business: CP_M, name: "City Cars", handle: "city.cars" }] };
    if (op === "look") return { ok: true, now: this.h.now(), branches: [...E.branches.values()], rates: one(E.rates), rules: E.rules, ages: one(E.ages as ReadonlyMap<string, number>), cars: [...E.cars.values()].filter((c) => c.state !== "sold").map((c) => ({ id: c.id, kind: c.kind, cls: c.cls, branch: c.branch, model: c.model, colour: c.colour, fitted: one(c.fitted), countries: c.countries, state: c.state })),
      taken: [...E.rentals.values()].filter((r) => CP_LIVE.includes(r.state) && r.customer !== me).map((r) => { const { drivers: _d, ...ask } = r.ask; return { ...ask, state: r.state, until: r.until, due: r.due, home: r.home, at: r.out ? r.out.at : null, car: r.state === "out" ? r.car : null }; }) };
    if (op === "mine") return { ok: true, orders: [...E.rentals.values()].filter((r) => r.customer === me && !(r.state === "cancelled" && !r.owed_back && !r.paid.length)).map((r) => this.card(r)) };
    if (op === "hold") { const ask = a["ask"] as CrAsk, r = E.book({ ...ask, drivers: (a["drivers"] as { age: number; licence: never }[]).map((d, i) => ({ who: this.who(i), age: d.age, licence: d.licence, checked: null })) }, { customer: me, key: String(a["key"]), source: "lynkbooking" }), x = r.ok ? E.rentals.get(r.id!)! : null; return x ? { ok: true, order: x.id, total: x.quote.total, until: x.until } : { ok: false, why: r.why ?? "full" }; }
    const r = this.mine(a["order"]);
    if (op === "pay") { const due = E.bill(r.id).open; if (r.state === "cancelled") return { ok: false, why: "hold_over" }; return due > 0 ? { ok: true, pay: this.h.code(), amount: due } : { ok: false, why: "nothing_due" }; }
    if (op === "cancel") { const x = E.cancel(r.id, me); if (x.owed_back) setTimeout(() => void this.back(r.id), 6000); return { ...x }; } if (op === "flight") return { ...this.W.flight(r.id, a["lands"] as number) }; if (op === "extend") return { ...this.W.extend(r.id, a["to"] as number, a["car"] ? { car: String(a["car"]) } : {}) };
    if (op === "driver") return { ...this.W.addDriver(r.id, { ...(a["driver"] as CrDriver), who: this.who(r.ask.drivers.length), checked: null }) }; if (op === "accident") return { ...this.W.accident(r.id, a["step"] as "help", me) };
    if (op === "longer") { const x = this.W.longer(r.id, a["to"] as number); return x.ok ? { ok: true, pays: x.pays, same: x.same, others: (x.other_for_me ?? []).map((i) => { const c = E.cars.get(i)!; return { id: i, name: c.name, kind: c.kind, cls: c.cls }; }) } : { ok: false, why: x.why ?? "state" }; }
    if (op === "deposit_ask") { const dep = r.quote.rate.deposit; if (r.state !== "confirmed" || !dep) return { ok: false, why: "state" }; const code = this.h.code(); this.holds.set(code, r.id); this.cards.set(r.id, { amount: dep, state: "asked", taken: 0 }); return { ok: true, hold: code, amount: dep }; }
    return { ok: false, why: "none" };
  }
  // ---- the practice partner's own answers
  async paid(order: string, amount: number, reference: string): Promise<void> { if (!this.h.fails()) this.E.paid(order, amount, reference); await this.C.open(CP_M); }
  async kept(code: string): Promise<void> { const i = this.holds.get(code), k = i && this.cards.get(i); if (!i || !k) return; const no = this.h.fails(); this.cards.set(i, { ...k, state: no ? "refused" : "held" }); if (!no) this.E.deposit(i, k.amount, `card-${code}`); await this.C.open(CP_M); }
  async back(order: string): Promise<void> { const r = this.E.rentals.get(order); if (r?.owed_back && !this.h.fails()) { this.E.refunded(order, r.owed_back, `back-${order}-${r.back.length}`); await this.C.open(CP_M); } }
}
/** Opened once the later part has arrived. */
export const cqOpen = (E: LiveCars, W: CarCare, h: CqHost): PracticeCars => new PracticeCars(E, W, h);
