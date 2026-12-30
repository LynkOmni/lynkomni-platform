/** Rented vehicles on the live bookings (section 8; blueprint 64.12.12; services/rentals.py).
 *  CarDesk: a rental business's desks, on the page's own engine (ts/src/carlive.ts, ts/src/carcare.ts), also without internet (ts/src/actdesk.ts).
 *  CarRide: a customer's page. It keeps a copy of every business's branches, prices and taken days, never by whom. Holding, paying, cancelling and changing are only ever the cloud's answer. */
import type { WkPeople } from "./whodesk.js";
import type { BdPhoto } from "./bookphoto.js";
import { ActDesk, adKey } from "./actdesk.js";
import type { ActOnce, AdHost } from "./actdesk.js";
import type { BdAnswer, BdKeep } from "./bookcloud.js";
import { CarCare } from "./carcare.js";
import { LiveCars } from "./carlive.js";
import type { CrAsk, CrBranch, CrCar, CrDriver, CrMeter, CrRate, CrRental, CrRes, CrReview, CrRules, CrShop } from "./carlive.js";
import type { DkCall } from "./deskcloud.js";

/** No vehicle is left for them: the business did not keep its word. */
export interface CcTold { kind: "without" }
const CC_RULES: CrRules = { currency: "", tax_bp: 0, young_day: 0, seat_day: 0, seat_most: 0, seasons: [], fuel_litre: 0, charge_percent: 0, clean_most: 0, late_grace_min: 30, cancel_free_h: 24, late_fee_bp: 0 };
type CcCar = Omit<CrCar, "fitted"> & { fitted: Record<string, string> };

class DeskCars extends LiveCars {
  /** Who stands at this desk now. */ by = ""; /** Promised at this desk and not paid yet: told as one sale. */ private sales = new Map<string, { n: number; made: string[]; ask: CrAsk; customer: string }>();
  constructor(people: { id: string; role: string }[], now: () => number, readonly once: ActOnce) { super(people, now, { ...CC_RULES }); }
  override next(p: string): string { const i = super.next(p); this.once.made.push(i); return i; }
  override setBranch(...a: Parameters<LiveCars["setBranch"]>): CrRes { return this.once.run(this, "set_branch", a[2], a.slice(0, 2), () => super.setBranch(...a)); }
  override setRules(...a: Parameters<LiveCars["setRules"]>): CrRes { return this.once.run(this, "set_rules", a[2], a.slice(0, 2), () => super.setRules(...a)); }
  override setRate(...a: Parameters<LiveCars["setRate"]>): CrRes { return this.once.run(this, "set_rate", a[3], a.slice(0, 3), () => super.setRate(...a)); }
  override setShop(...a: Parameters<LiveCars["setShop"]>): CrRes { return this.once.run(this, "set_shop", a[1], a.slice(0, 1), () => super.setShop(...a)); }
  override addCar(x: Parameters<LiveCars["addCar"]>[0], by: string): CrRes { return this.once.run(this, "add_car", by, [{ ...x, ...(x.fitted ? { fitted: Object.fromEntries(x.fitted) } : {}) }], () => super.addCar(x, by)); }
  override fixed(by: string): CrRes { return this.once.run(this, "fixed", by, [], () => super.fixed(by)); }
  override seen(id: string, by: string): CrRes { return this.once.run(this, "seen", by, [id], () => super.seen(id, by)); }
  override noShow(id: string, by: string): ReturnType<LiveCars["noShow"]> { return this.once.run(this, "no_show", by, [id], () => super.noShow(id, by)); }
  override begged(id: string, yes: boolean, by: string): CrRes { return this.once.run(this, "begged", by, [id, yes], () => super.begged(id, yes, by)); }
  override cancel(id: string, who: string): ReturnType<LiveCars["cancel"]> { return this.once.run(this, "cancel", who, [id], () => super.cancel(id, who)); }
  override deposit(...a: Parameters<LiveCars["deposit"]>): ReturnType<LiveCars["deposit"]> { return this.once.run(this, "deposit", this.by, a, () => super.deposit(...a)); }
  override released(...a: Parameters<LiveCars["released"]>): CrRes { return this.once.run(this, "released", this.by, a, () => super.released(...a)); }
  override refunded(...a: Parameters<LiveCars["refunded"]>): CrRes { return this.once.run(this, "cash_back", this.by, a, () => super.refunded(...a)); }
  override out(id: string, m: CrMeter, by: string, x: { car?: string; at?: number } = {}): CrRes { return this.once.run(this, "out", by, [id, m, x.car ?? null], () => super.out(id, m, by, x)); }
  override back(id: string, m: CrMeter, by: string, at?: number): ReturnType<LiveCars["back"]> { return this.once.run(this, "back", by, [id, m], () => super.back(id, m, by, at)); }
  override book(a: CrAsk, x: Parameters<LiveCars["book"]>[1]): ReturnType<LiveCars["book"]> { const n = this.number; if (!this.once.deep) this.once.made = []; const r = super.book(a, x); if (r.ok && this.rentals.get(r.id!)!.state === "held") this.sales.set(r.id!, { n, made: [...this.once.made], ask: structuredClone(a), customer: x.customer }); return r; }
  override paid(id: string, amount: number, ref: string): CrRes { const s = this.sales.get(id); if (!s) return this.once.run(this, "cash", this.by, [id, amount, ref], () => super.paid(id, amount, ref)); this.once.deep++; let r: CrRes; try { r = super.paid(id, amount, ref); } finally { this.once.deep--; } if (r.ok) { this.sales.delete(id); this.once.tell("sell", this.by, { ask: s.ask, customer: s.customer, key: id, cash: amount }, s.n, s.made); } return r; }
}
class DeskCare extends CarCare {
  constructor(private D: DeskCars) { super(D); }
  private told<T extends { ok: boolean }>(op: string, a: unknown[], f: () => T, by = this.D.by): T { return this.D.once.run(this.D, op, by, a, f); }
  override late(id: string, until: number): ReturnType<CarCare["late"]> { return this.told("late", [id, until], () => super.late(id, until)); }
  override damage(...a: Parameters<CarCare["damage"]>): ReturnType<CarCare["damage"]> { return this.told("damage", a, () => super.damage(...a)); }
  override cleaning(...a: Parameters<CarCare["cleaning"]>): ReturnType<CarCare["cleaning"]> { return this.told("cleaning", a, () => super.cleaning(...a)); }
  override toll(l: Parameters<CarCare["toll"]>[0]): ReturnType<CarCare["toll"]> { return this.told("toll", [l], () => { const r = super.toll(l); return { ok: r.added > 0, ...r }; }); }
  override theft(car: string, ref: string, by: string): ReturnType<CarCare["theft"]> { return this.told("stolen", [car, ref], () => super.theft(car, ref, by), by); }
  override recall(...a: Parameters<CarCare["recall"]>): ReturnType<CarCare["recall"]> { return this.told("recall", [a[0]], () => ({ ok: true, ...super.recall(...a) }), a[3]); }
  override swap(id: string, car: string, by: string): CrRes { return this.told("swap", [id, car], () => super.swap(id, car, by), by); }
  override accident(...a: Parameters<CarCare["accident"]>): ReturnType<CarCare["accident"]> { return this.told("accident", a.slice(0, 2), () => super.accident(...a), a[2]); }
}

export class CarDesk extends ActDesk<CcTold> {
  readonly C: LiveCars; readonly W: CarCare; private D: DeskCars;
  constructor(people: { id: string; role: string }[], private door: DkCall, private host: AdHost) { super(door, host); this.D = new DeskCars(people, host.now, this.once); this.C = this.D; this.W = new DeskCare(this.D); this.begin(this.D); }
  who(by: string): void { this.D.by = by; }
  /** Who each rental is for, as the customer wrote it. */ whos = new Map<string, WkPeople>();
  /** Rentals that are back and whose deposit is on the customer's card. */ onCard = new Set<string>();
  /** What is open on the bill comes out of the deposit; it counts once the partner said so. */
  async takeDeposit(rental: string): Promise<boolean> { try { const r = await this.door("deposit_take", { rental }); if (r.ok) this.onCard.delete(rental); else this.host.refused("deposit_take", r.why ?? ""); this.host.after(); return r.ok; } catch { this.host.refused("deposit_take", "offline"); return false; } }
  /** The business answers what somebody wrote with their stars. */
  async reply(rental: string, words: string): Promise<boolean> { try { const r = await this.door("review_reply", { rental, words }); if (r.ok) { const y = this.C.rentals.get(rental)?.review; if (y) y.reply = words; } else this.host.refused("review_reply", r.why ?? ""); this.host.after(); return r.ok; } catch { this.host.refused("review_reply", "offline"); return false; } }
  protected take(x: Record<string, unknown>): void {
    this.onCard = new Set(x["on_card"] as string[] | undefined); this.whos = new Map(Object.entries((x["whos"] ?? {}) as Record<string, WkPeople>)); const C = this.C, by = <T extends { id: string }>(l: unknown): Map<string, T> => new Map((l as T[]).map((y) => [y.id, y])); C.branches = by<CrBranch>(x["branches"]); C.rates = new Map(Object.entries(x["rates"] as Record<string, CrRate>)); C.rules = x["rules"] as CrRules; C.shop = (x["shop"] as CrShop | undefined) ?? null; C.ages = new Map(Object.entries(x["ages"] as object)) as LiveCars["ages"];
    C.cars = new Map((x["cars"] as CcCar[]).map((c) => [c.id, { ...c, fitted: new Map(Object.entries(c.fitted)) }])); C.rentals = by<CrRental>(x["rentals"]); C.plan = new Map(Object.entries(x["plan"] as Record<string, string>)); this.W.known(x["tolls"] as string[]);
  }
}

export interface CdShop { business: string; name: string; handle: string; C: LiveCars; W: CarCare; /** Of five, from the people who had a vehicle; null: too few to say. */ said: CdSaid[]; stars: { n: number; tenths: number | null }; /** Own photos, by class. */ photos?: Record<string, BdPhoto[]> }
export interface CdLonger { pays: number; same: boolean; others: { id: string; name: string; kind: CrCar["kind"]; cls: number }[]; why?: string }
interface CdLook { photos?: Record<string, BdPhoto[]>; branches: CrBranch[]; rates: Record<string, CrRate>; rules: CrRules; ages: Record<string, number>; shop: CrShop | null; stars?: { n: number; tenths: number | null }; said?: CdSaid[]; cars: CcCar[]; taken: (Pick<CrAsk, "cls" | "kind" | "out" | "back" | "from" | "to" | "needs" | "colour" | "countries"> & { state: CrRental["state"]; until: number; due: number; home: number | null; at: number | null; car: string | null })[] }
/** The deposit on the customer's own card, by rental. */
interface CdMine extends Pick<CrRental, "id" | "quote" | "state" | "until" | "made" | "due" | "accident" | "home" | "owed_back" | "keep" | "why" | "paid" | "back"> { card?: { ready: boolean; now: BdKeep["now"] }; ask: Omit<CrAsk, "drivers"> & { drivers: { n: string; age: number; licence: CrDriver["licence"]; checked: number | null }[] }; car: { id: string; name: string; plate: string } | null; out: { km: number; fuel: number; at: number } | null; in: { km: number; fuel: number; at: number } | null; used: CrRental["used"]; deposits: Omit<CrRental["deposits"][number], "ref">[]; told: CcTold | null; ready?: CrRental["ready"] | null; parts?: CdPart[]; review?: CrReview | null }
/** What somebody gave everybody to read, never by whom. */
export interface CdSaid { key: string; stars: number; words: string; reply: string; t: number }
export interface CdPart { who: string; amount: number; paid: boolean }
type CdCall = (business: string, op: string, a: Record<string, unknown>) => Promise<BdAnswer>;
export class CarRide {
  busy = false; state: "" | "asking" | "here" | "lost" = ""; readonly shops = new Map<string, CdShop>(); readonly told = new Map<string, CcTold>(); readonly longer = new Map<string, CdLonger | null>(); readonly cards = new Map<string, { ready: boolean; now: BdKeep["now"] }>(); readonly parts = new Map<string, CdPart[]>(); private at = new Map<string, string>(); private keys = new Map<string, string>();
  constructor(private call: CdCall, private h: { me: string; now: () => number; after: () => void; refused: (why: string) => void; key?: () => string }) {}
  private async ask(m: string, op: string, a: Record<string, unknown> = {}, quiet = false): Promise<BdAnswer | null> { try { const r = await this.call(m, op, a); if (r.ok) return r; if (!quiet) this.h.refused(r.why ?? ""); return null; } catch { if (!quiet) this.h.refused("offline"); return null; } }
  /** Every business with vehicles, and what each has. What was found before stays while nobody answers. */
  async seek(): Promise<void> {
    if (this.state === "asking") return; const had = this.state === "here"; this.state = "asking"; this.h.after(); const r = await this.ask("", "shelf", {}, true);
    if (r) { const l = r["rows"] as { business: string; name: string; handle: string }[]; for (let i = 0; i < l.length; i += 6) await Promise.all(l.slice(i, i + 6).map((x) => this.read(x))); }
    this.state = r || had ? "here" : "lost"; if (!r && had) this.h.refused("offline"); this.h.after();
  }
  private async read(x: { business: string; name?: string; handle?: string }): Promise<boolean> {
    const [a, b] = await Promise.all([this.ask(x.business, "look", {}, true), this.ask(x.business, "mine", {}, true)]); if (!a || !b) return false; const k = a as unknown as CdLook, had = this.shops.get(x.business), C = had?.C ?? new LiveCars([], this.h.now, k.rules), W = had?.W ?? new CarCare(C), me = this.h.me;
    C.rules = k.rules; C.shop = k.shop; C.branches = new Map(k.branches.map((y) => [y.id, y])); C.rates = new Map(Object.entries(k.rates)); C.ages = new Map(Object.entries(k.ages)) as LiveCars["ages"]; C.cars = new Map(k.cars.map((c) => [c.id, { ...c, name: c.model, plate: "", km: 0, litres: 0, electric: null, charge: 0, owner: null, busy: [], fitted: new Map(Object.entries(c.fitted)) }])); C.rentals = new Map(); C.plan = new Map();
    const none = { payer: "", source: "lynkbooking" as const, made: 0, used: [], deposits: [], paid: [], drive: [], accident: null, why: "", keep: null, group: null, owed_back: 0, back: [], in: null };
    k.taken.forEach(({ state, until, due, home, at, car, ...ask }, i) => { const id = `x${i + 1}`; C.rentals.set(id, { ...none, id, key: id, customer: "", ask: { ...ask, drivers: [] }, quote: null as never, state, until, due, home, car, out: at === null ? null : { at, km: 0, fuel: 0, photos: [] } }); });
    for (const { told, car, ask, out, in: back, deposits, parts, ready, review, ...r } of b["orders"] as CdMine[]) {
      this.at.set(r.id, x.business); this.parts.set(r.id, parts ?? []); if (r.card) this.cards.set(r.id, r.card); if (told) this.told.set(r.id, told); else this.told.delete(r.id); if (car && C.cars.has(car.id)) Object.assign(C.cars.get(car.id)!, { name: car.name, plate: car.plate });
      C.rentals.set(r.id, { ...none, ...r, key: r.id, customer: me, payer: me, ask: { ...ask, drivers: ask.drivers.map(({ n, ...d }) => ({ ...d, who: n ? `${me}-${n}` : me })) }, car: car?.id ?? null, out: out && { ...out, photos: [] }, in: back && { ...back, photos: [] }, deposits: deposits.map((d, i) => ({ ...d, ref: String(i) })), ...(ready ? { ready } : {}), ...(review ? { review } : {}) });
    }
    this.shops.set(x.business, { business: x.business, name: x.name ?? had?.name ?? "", handle: x.handle ?? had?.handle ?? "", C, W, photos: k.photos ?? {}, stars: k.stars ?? { n: 0, tenths: null }, said: k.said ?? [] }); return true;
  }
  /** Whose rental this is. */
  shop(order: string): string { return this.at.get(order) ?? ""; }
  async open(m: string): Promise<boolean> { const ok = await this.read({ business: m }); this.h.after(); return ok; }
  private async step(m: string, op: string, a: Record<string, unknown>): Promise<BdAnswer | null> { if (this.busy || !m) return null; this.busy = true; this.h.after(); const r = await this.ask(m, op, a); await this.read({ business: m }); this.busy = false; this.longer.clear(); this.h.after(); return r; }
  /** A question to the cloud that changes nothing, and a step that does: every page of a rental uses these two. */
  tell(m: string, op: string, a: Record<string, unknown>): Promise<BdAnswer | null> { return this.ask(m, op, a); }
  go(m: string, op: string, a: Record<string, unknown>): Promise<BdAnswer | null> { return this.step(m, op, a); }
  /** Held while the person pays. The same press sent again after a bad connection is one vehicle, never two. */
  async hold(m: string, { drivers, ...ask }: CrAsk): Promise<{ order: string; total: number } | null> { const k = JSON.stringify([m, ask, drivers]), key = this.keys.get(k) ?? (this.h.key ?? adKey)(); this.keys.set(k, key); const r = await this.step(m, "hold", { ask, drivers: drivers.map((d) => ({ age: d.age, licence: d.licence })), key }); if (r) this.keys.delete(k); return r ? { order: r["order"] as string, total: r["total"] as number } : null; }
  /** LynkCart's page for what is due now. */
  async pay(order: string): Promise<{ code: string | null; amount: number } | null> { const r = await this.step(this.shop(order), "pay", { order }); return r ? { code: (r["pay"] as string | undefined) ?? null, amount: Number(r["amount"] ?? 0) } : null; }
  async deposit(order: string): Promise<{ code: string; amount: number } | null> { const r = await this.step(this.shop(order), "deposit_ask", { order }); return r ? { code: r["hold"] as string, amount: r["amount"] as number } : null; }
  async act(order: string, op: "cancel" | "say" | "flight" | "driver" | "accident" | "extend", a: Record<string, unknown> = {}): Promise<BdAnswer | null> { return this.step(this.shop(order), op, { order, ...a }); }
  /** What keeping it until then costs, asked once for each day; null while nobody has answered. */
  more(order: string, to: number): CdLonger | null {
    const k = `${order}|${to}`, had = this.longer.get(k); if (had !== undefined) return had; this.longer.set(k, null); const m = this.shop(order);
    void this.call(m, "longer", { order, to }).then((r) => { this.longer.set(k, r.ok ? { pays: r["pays"] as number, same: r["same"] as boolean, others: r["others"] as CdLonger["others"] } : { pays: 0, same: false, others: [], why: r.why ?? "full" }); }, () => { this.longer.delete(k); this.h.refused("offline"); }).then(() => this.h.after()); return null;
  }
}
