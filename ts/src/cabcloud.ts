/** Taxis and airport transfers on the live bookings (section 8; blueprint 64.12.12; services/rides.py).
 *  CabDesk: an operator's desk and its drivers, on the page's own engine (ts/src/cablive.ts, ts/src/xferlive.ts, ts/src/cabways.ts), also without internet (ts/src/actdesk.ts).
 *  CabRide: a rider's page. It knows every operator's places and prices, never where a driver is; how long it takes, booking, paying and changing are only ever the cloud's answer. */
import type { WkPeople } from "./whodesk.js";
import { ActDesk, adKey } from "./actdesk.js";
import type { ActOnce, AdHost } from "./actdesk.js";
import type { BdAnswer } from "./bookcloud.js";
import { cbNo, LiveCabs } from "./cablive.js";
import type { CbAsk, CbDriver, CbKind, CbPrice, CbRes, CbRide, CbRules, CbShuttle } from "./cablive.js";
import { CabWays } from "./cabways.js";
import type { DkCall } from "./deskcloud.js";
import { LiveTransfers } from "./xferlive.js";
import type { XfCarOf, XfCar, XfSeat, XfTrip } from "./xferlive.js";

/** The money of one ride or transfer as the cloud knows it. */
export interface CgMoney { id: string; way: "online" | "cash"; paid: number; fee: number; owed: number; due: number }
const CG_RULES: CbRules = { currency: "", fares: [], law_most_bp: null, own_most_bp: 0, detour_most_bp: 0, free_cancel_s: 120, cancel_fee: 0 };
type CgWays = Record<string, { m: number; s: number }>;

class DeskCabs extends LiveCabs {
  /** Who stands at this desk now. */ by = "";
  constructor(people: { id: string; role: string }[], now: () => number, readonly once: ActOnce, readonly M: CabWays) { super(people, now, { ...CG_RULES }, (a, b) => M.way(a, b)); }
  private told<T extends { ok: boolean }>(op: string, a: unknown[], f: () => T, by = this.by): T { return this.once.run(this, op, by, a, f); }
  override next(p: string): string { const i = super.next(p); this.once.made.push(i); return i; }
  override setRules(x: CbRules, by: string): CbRes { return this.told("set_rules", [x], () => super.setRules(x, by), by); }
  override addDriver(x: Parameters<LiveCabs["addDriver"]>[0]): string { let id = ""; this.told("add_driver", [{ name: x.name, plate: x.plate, at: x.at, kind: x.kind ?? "taxi", seats: x.seats ?? 4, helmets: x.helmets ?? 0, needs: x.needs ?? [] }], () => { id = super.addDriver(x); return { ok: true }; }); return id; }
  override looked(id: string, by: string, good: boolean): CbRes { return this.told("looked", [id, good], () => super.looked(id, by, good), by); }
  override face(id: string, same: boolean, zone: string): CbRes { return this.told("face", [id, same], () => super.face(id, same, zone)); }
  override backOn(id: string, by: string): CbRes { return this.told("back_on", [id], () => super.backOn(id, by), by); }
  override move(id: string, at: string, by: string): CbRes { return this.told("move", [id, at], () => super.move(id, at, by), by); }
  override ask(a: CbAsk, x: Parameters<LiveCabs["ask"]>[1]): ReturnType<LiveCabs["ask"]> { return this.told("ask", [a, { customer: x.customer, key: x.key }], () => super.ask(a, x)); }
  override match(): ReturnType<LiveCabs["match"]> { let l: ReturnType<LiveCabs["match"]> = []; this.told("match", [], () => { l = super.match(); return { ok: l.length > 0 }; }); return l; }
  override driverDrops(id: string, d: string): ReturnType<LiveCabs["driverDrops"]> { return this.told("drop", [id, d], () => super.driverDrops(id, d)); }
  override atDoor(id: string, d: string): CbRes { return this.told("at_door", [id, d], () => super.atDoor(id, d)); }
  override start(id: string, d: string): CbRes { return this.told("start", [id, d], () => super.start(id, d)); }
  override end(id: string, d: string): ReturnType<LiveCabs["end"]> { return this.told("end", [id, d], () => super.end(id, d)); }
  override cash(id: string, given: number, back: number): ReturnType<LiveCabs["cash"]> { return this.told("cash", [id, given, back], () => super.cash(id, given, back)); }
  override lostSeen(id: string, found: boolean, by: string): CbRes { return this.told("lost_seen", [id, found], () => super.lostSeen(id, found, by), by); }
  override answered(id: string, less: number, by: string): CbRes { return this.told("answered", [id, less], () => super.answered(id, less, by), by); }
  override cancel(id: string, who: string): ReturnType<LiveCabs["cancel"]> { return this.told("cancel", [id], () => super.cancel(id, who)); }
}
class DeskTransfers extends LiveTransfers {
  constructor(private D: DeskCabs, code: () => string) { super(D.now, (a, b) => D.way(a, b), code); this.next = () => D.next("x"); }
  private told<T extends { ok: boolean }>(op: string, a: unknown[], f: () => T): T { return this.D.once.run(this.D, op, this.D.by, a, f); }
  override addCar(x: Parameters<LiveTransfers["addCar"]>[0]): void { this.told("add_xcar", [{ id: x.id, driver: x.driver ?? "", at: x.at, seats: x.seats ?? 4, bags: x.bags ?? 4, has: x.has ?? [], ...(x.own ? { own: true } : {}) }], () => { super.addCar(x); return { ok: true }; }); }
  override book(x: Parameters<LiveTransfers["book"]>[0]): ReturnType<LiveTransfers["book"]> { const key = x.key ?? adKey(); return this.told("x_book", [{ ...x, key }], () => super.book({ ...x, key })); }
  override rideAlong(x: Parameters<LiveTransfers["rideAlong"]>[0], lines: readonly CbShuttle[], zone: string): CbRes { return this.told("ride_along", [x], () => super.rideAlong(x, lines, zone)); }
  override flight(id: string, lands: number, airport: string, more: (a: string, b: string) => number): ReturnType<LiveTransfers["flight"]> { return this.told("x_flight", [id, lands, airport], () => super.flight(id, lands, airport, more)); }
  override agree(id: string, who: string, yes: boolean): CbRes { return this.told("x_agree", [id, yes], () => super.agree(id, who, yes)); }
  override cancel(id: string, who: string): ReturnType<LiveTransfers["cancel"]> { return this.told("x_cancel", [id], () => super.cancel(id, who)); }
  override go(id: string, what: "waiting" | "on_way" | "done"): CbRes { return this.told("x_go", [id, what], () => super.go(id, what)); }
  override snow(opens: number, wait: number): ReturnType<LiveTransfers["snow"]> { let l: ReturnType<LiveTransfers["snow"]> = []; this.told("snow", [opens, wait], () => { l = super.snow(opens, wait); return { ok: l.length > 0 }; }); return l; }
}
class DeskWays extends CabWays { deskC: DeskCabs | null = null; override set(a: string, b: string, m: number, s: number): void { const D = this.deskC; if (!D) super.set(a, b, m, s); else D.once.run(D, "set_way", D.by, [a, b, m, s], () => { super.set(a, b, m, s); return { ok: true }; }); } }

export class CabDesk extends ActDesk<never> {
  /** Who each booking is for, as the customer wrote it. */ whos = new Map<string, WkPeople>(); readonly C: LiveCabs; readonly T: LiveTransfers; readonly M: CabWays; readonly money = new Map<string, CgMoney>(); private D: DeskCabs;
  /** Whether the vehicle register can be asked in this country, and what its partner charges. */ register: { open: boolean; price?: { amount: number; currency: string } } = { open: false };
  constructor(people: { id: string; role: string }[], code: () => string, private door: DkCall, private host: AdHost) { super(door, host); const M = new DeskWays(); this.D = new DeskCabs(people, host.now, this.once, M); M.deskC = this.D; this.M = M; this.C = this.D; this.T = new DeskTransfers(this.D, code); this.D.ownCar = (i) => this.T.cars.get(i)?.own === true; this.begin(this.D); }
  /** The business's own places on LynkMap, for the ways between them. */ spots: { name: string; at: [number, number] }[] = [];
  who(by: string): void { this.D.by = by; }
  /** Asked with the price the person saw, only with internet; the answer comes later, from the register's partner alone. */
  async askRegister(driver: string): Promise<CbRes> { const price = this.register.price; if (!price) return cbNo("soon"); try { const r = await this.door("register", { driver, price }); if (r.ok) { const d = this.C.drivers.get(driver); if (d) d.register = "waiting"; } this.host.after(); return r.ok ? { ok: true } : cbNo(r.why ?? "none"); } catch { return cbNo("offline"); } }
  /** A guest paid the desk or the driver for a transfer. */
  paidCash(id: string): CbRes { const x = this.money.get(id), t = this.T.trips.get(id), due = x?.due ?? t?.price ?? 0; if (!t || due <= 0) return cbNo("state"); return this.once.run(this.D, "x_cash", this.D.by, [id], () => { this.money.set(id, { id, way: "cash", paid: t.price, fee: 0, owed: 0, due: 0 }); return { ok: true }; }); }
  /** What stayed in the car is with the rider again, and what bringing it cost was paid to the driver in cash when nothing was paid before. */
  lostBack(id: string): CbRes { const x = this.money.get(id); return this.once.run(this.D, "lost_back", this.D.by, [id], () => { const r = this.C.lostBack(id, this.D.by); if (r.ok && x && x.due > 0) this.money.set(id, { ...x, paid: x.paid + x.due, due: 0 }); return r; }); }
  /** Cash that was too much is given back at the desk. */
  cashBack(id: string): CbRes { const x = this.money.get(id); if (!x || x.way !== "cash" || x.owed <= 0) return cbNo("state"); const key = this.D.next("b"); return this.once.run(this.D, "cash_back", this.D.by, [id, x.owed, key], () => { this.money.set(id, { ...x, paid: x.paid - x.owed, owed: 0 }); return { ok: true }; }); }
  protected take(x: Record<string, unknown>): void {
    this.spots = (x["spots"] as CabDesk["spots"] | undefined) ?? []; this.whos = new Map(Object.entries((x["whos"] ?? {}) as Record<string, WkPeople>)); if (x["register"]) this.register = x["register"] as CabDesk["register"]; const C = this.C, T = this.T; C.rules = x["rules"] as CbRules; this.M.direct = new Map(Object.entries(x["ways"] as CgWays)); C.drivers = new Map((x["drivers"] as (Omit<CbDriver, "papers"> & { papers: Record<string, "ok"> })[]).map((d) => [d.id, { ...d, papers: new Map(Object.entries(d.papers)) as CbDriver["papers"] }])); this.money.clear();
    C.rides = new Map((x["rides"] as (CbRide & { acct: CgMoney })[]).map(({ acct, ...r }) => { this.money.set(r.id, acct); return [r.id, r]; })); T.cars = new Map((x["xcars"] as XfCar[]).map((c) => [c.id, c])); T.trips = new Map((x["trips"] as (XfTrip & { acct: CgMoney })[]).map(({ acct, ...t }) => { this.money.set(t.id, acct); return [t.id, t]; })); C.drops = x["drops"] as LiveCabs["drops"]; C.help = (x["help"] as { ride: string; t: number }[]).map((h) => ({ ...h, told: [] }));
  }
}

/** A rider's copy of one operator: what it costs and how long it takes is asked, never worked out here. */
class FarCabs extends LiveCabs { ask_it: (a: CbAsk) => CbRes & { price?: CbPrice; wait_min?: number } = () => cbNo("asking"); override offer(a: CbAsk): ReturnType<LiveCabs["offer"]> { return this.ask_it(a); } }
export interface CgPlace { id: string; kind: "home" | "work" | "other"; place: string }
export interface CgShop { business: string; name: string; handle: string; local: boolean; transfer: boolean; zone: string; credit: number; /** Drivers this rider gave good stars, each named by a ride they drove. */ liked: { ride: string; name: string }[]; /** The house's own shuttle, only for its guests. */ runs: XfSeat[]; C: LiveCabs; T: LiveTransfers; M: CabWays }
export interface CgXAsk { way: "out" | "in"; airport: string; place: string; at: number; people: number; bags: number; needs: string[] }
export type CgXOffer = { why: string } | { from: string; to: string; at: number; price: number; car: string; seats: number; bags: number; step: number; parts: { what: string; min: number }[]; /** Several cars for one group. */ cars?: XfCarOf[] };
interface CgLook { zone: string; places: string[]; ways: CgWays; rules: CbRules; kinds: Partial<Record<CbKind, number>>; credit: number; runs: XfSeat[] }
type CgRide = CgMoney & Pick<CbRide, "ask" | "price" | "asked" | "arrives" | "state" | "started" | "ended" | "next" | "credit" | "hold" | "lost" | "extra" | "less" | "said" | "followed" | "there" | "stars" | "thanks" | "split"> & { steps: { t: number; what: string }[]; driver: { name: string; plate: string } | null };
type CgTrip = CgMoney & Omit<XfTrip, "id" | "guest" | "car" | "paid"> & { booked: boolean; no: string; car: { id: string; driver: string; seats: number; bags: number } | null };
/** What a family sees of a ride. */
export interface CgSeen { from: string; to: string; state: CbRide["state"]; there: number | null; driver: { name: string; plate: string } | null; business: string; zone: string }
type CgCall = (business: string, op: string, a: Record<string, unknown>) => Promise<BdAnswer>;
const CG_FRESH_S = 45;
export class CabRide {
  busy = false; state: "" | "asking" | "here" | "lost" = ""; readonly shops = new Map<string, CgShop>(); readonly money = new Map<string, CgMoney & { until: number }>(); private at = new Map<string, string>(); private keys = new Map<string, string>(); private got = new Map<string, { t: number; r: BdAnswer | null }>();
  constructor(private call: CgCall, private h: { me: string; now: () => number; after: () => void; refused: (why: string) => void; key?: () => string }) {}
  private async ask(m: string, op: string, a: Record<string, unknown> = {}, quiet = false): Promise<BdAnswer | null> { try { const r = await this.call(m, op, a); if (r.ok) return r; if (!quiet) this.h.refused(r.why ?? ""); return null; } catch { if (!quiet) this.h.refused("offline"); return null; } }
  /** Every operator with its places. What was found before stays while nobody answers. */
  async seek(): Promise<void> {
    if (this.state === "asking") return; const had = this.state === "here"; this.state = "asking"; this.h.after(); const r = await this.ask("", "shelf", {}, true); if (r) { void this.spot("places"); const l = r["rows"] as Pick<CgShop, "business" | "name" | "handle" | "local" | "transfer">[]; for (let i = 0; i < l.length; i += 6) await Promise.all(l.slice(i, i + 6).map((x) => this.read(x))); }
    this.state = r || had ? "here" : "lost"; if (!r && had) this.h.refused("offline"); this.h.after();
  }
  /** Home, work and other places for the next ride; they lie with the person, and no business sees the list. */
  places: CgPlace[] = [];
  async spot(op: "places" | "place_save" | "place_drop", a: Record<string, unknown> = {}): Promise<boolean> { const r = await this.ask("", op, a, op === "places"); if (r) this.places = r["places"] as CgPlace[]; this.h.after(); return !!r; }
  private async read(x: { business: string } & Partial<CgShop>): Promise<boolean> {
    const m = x.business, [a, b] = await Promise.all([this.ask(m, "look", {}, true), this.ask(m, "mine", {}, true)]); if (!a || !b) return false; const k = a as unknown as CgLook, had = this.shops.get(m), me = this.h.me, M = had?.M ?? new CabWays(), C = (had?.C as FarCabs | undefined) ?? new FarCabs([], this.h.now, k.rules, (p, q) => M.way(p, q)), T = had?.T ?? new LiveTransfers(this.h.now, (p, q) => M.way(p, q), () => "");
    M.direct = new Map(Object.entries(k.ways)); C.rules = k.rules; C.ask_it = (w) => this.offer(m, w); C.drivers = new Map(Object.entries(k.kinds).map(([kind, seats]) => [`kind:${kind}`, { id: `kind:${kind}`, name: "", plate: "", kind: kind as CbKind, seats: seats!, helmets: seats!, needs: [], at: "", free_at: 0, idle_since: 0, papers: new Map(), seen_by: null, face: null, work: [], stopped: "" }])); C.credits = new Map([[me, b["credit"] as number]]); C.rides = new Map(); T.trips = new Map(); T.cars = new Map();
    for (const { way, paid, fee, owed, due, steps, driver, ...r } of b["rides"] as CgRide[]) { const d = `of:${r.id}`; if (driver) C.drivers.set(d, { id: d, name: driver.name, plate: driver.plate, kind: r.ask.kind ?? "taxi", seats: 0, helmets: 0, needs: [], at: "", free_at: 0, idle_since: 0, papers: new Map(), seen_by: null, face: null, work: [], stopped: "" }); this.at.set(r.id, m); this.money.set(r.id, { id: r.id, way, paid, fee, owed, due, until: r.hold ?? 0 }); C.rides.set(r.id, { ...r, key: r.id, customer: me, driver: driver ? d : null, steps: steps.map((s) => ({ ...s, by: "" })), watch: [], source: "lynkbooking" }); }
    for (const { way, paid, fee, owed, due, booked, car, ...t } of b["trips"] as CgTrip[]) { this.at.set(t.id, m); this.money.set(t.id, { id: t.id, way, paid, fee, owed, due, until: t.until }); if (car) T.cars.set(car.id, { ...car, at: "", free_at: 0, has: [], papers: { driver: [], car: [] } }); T.trips.set(t.id, { ...t, guest: me, car: car?.id ?? null, paid: booked }); }
    this.shops.set(m, { business: m, name: x.name ?? had?.name ?? "", handle: x.handle ?? had?.handle ?? "", local: x.local ?? had?.local ?? false, transfer: x.transfer ?? had?.transfer ?? false, zone: k.zone, credit: b["credit"] as number, liked: (b["liked"] ?? []) as CgShop["liked"], runs: k.runs, C, T, M }); return true;
  }
  /** What a family sees with its link; nobody has to be signed in for it. */
  watched(code: string): BdAnswer | null { return this.know("", "followed", { code }) ?? null; }
  shop(order: string): string { return this.at.get(order) ?? ""; }
  async open(m: string): Promise<boolean> { const ok = await this.read({ business: m }); this.h.after(); return ok; }
  /** The cloud's answer to a question, asked once and again when it is old. Undefined while nobody has answered. */
  private know(m: string, op: string, a: Record<string, unknown>): BdAnswer | null | undefined {
    const k = JSON.stringify([m, op, a]), had = this.got.get(k); if (had && this.h.now() - had.t < CG_FRESH_S) return had.r; this.got.set(k, { t: this.h.now(), r: had?.r ?? null });
    void this.call(m, op, a).then((r) => { this.got.set(k, { t: this.h.now(), r }); }, () => { this.got.set(k, { t: this.h.now() - CG_FRESH_S + 10, r: had?.r ?? null }); this.h.refused("offline"); }).then(() => this.h.after()); return had?.r ?? null;
  }
  private offer(m: string, a: CbAsk): ReturnType<LiveCabs["offer"]> { const r = this.know(m, "offers", { from: a.from, to: a.to, people: a.people ?? 1, needs: a.needs ?? [], ...(a.shared ? { shared: true } : {}), ...this.like(m, a) }); if (!r) return cbNo("asking"); if (!r.ok) return cbNo(r.why ?? "nobody"); const x = (r["offers"] as { kind: string; why: string | null; price?: CbPrice; wait_min?: number }[]).find((y) => y.kind === (a.kind ?? "taxi")); return !x ? cbNo("nobody") : x.why ? cbNo(x.why) : { ok: true, price: x.price!, wait_min: x.wait_min! }; }
  xOffer(m: string, a: CgXAsk): CgXOffer { const r = this.know(m, "x_offer", { ...a }); return !r ? { why: "asking" } : r.ok ? (r as unknown as Exclude<CgXOffer, { why: string }>) : { why: r.why ?? "full" }; }
  private async step(m: string, op: string, a: Record<string, unknown>): Promise<BdAnswer | null> { if (this.busy || !m) return null; this.busy = true; this.h.after(); const r = await this.ask(m, op, a); await this.read({ business: m }); this.busy = false; this.got.clear(); this.h.after(); return r; }
  private async once(m: string, op: string, a: Record<string, unknown>): Promise<{ order: string; amount: number } | null> { const k = JSON.stringify([m, op, a]), key = this.keys.get(k) ?? (this.h.key ?? adKey)(); this.keys.set(k, key); const r = await this.step(m, op, { ...a, key }); if (r) this.keys.delete(k); return r ? { order: r["order"] as string, amount: r["amount"] as number } : null; }
  /** A ride now. Paid online, a driver is sent only after the provider's answer; the same press sent twice sends one. */
  async ride(m: string, a: CbAsk, way: "online" | "cash"): Promise<{ order: string; amount: number } | null> { return this.once(m, "ask", { from: a.from, to: a.to, kind: a.kind ?? "taxi", people: a.people ?? 1, needs: a.needs ?? [], ...(a.shared ? { shared: true } : {}), ...this.like(m, a), way }); }
  /** A driver liked before is named by the ride they drove, and only at their own operator. */
  private like(m: string, a: CbAsk): { again?: string } { return a.again && this.shops.get(m)?.liked.some((x) => x.ride === a.again) ? { again: a.again } : {}; }
  /** A free seat in the house's own shuttle. */
  async seat(m: string, r: XfSeat, people: number): Promise<{ order: string; amount: number } | null> { return this.once(m, "shuttle", { car: r.car, from: r.from, at: r.at, people }); }
  async transfer(m: string, a: CgXAsk, flight: string): Promise<{ order: string; amount: number } | null> { return this.once(m, "x_book", { ...a, flight }); }
  async pay(order: string): Promise<{ code: string | null; amount: number } | null> { const r = await this.step(this.shop(order), "pay", { order }); return r ? { code: (r["pay"] as string | undefined) ?? null, amount: Number(r["amount"] ?? 0) } : null; }
  async act(order: string, op: "cancel" | "change" | "agree" | "quiet" | "flight" | "lose" | "bring" | "say" | "follow" | "unfollow" | "rate" | "thanks" | "split", a: Record<string, unknown> = {}): Promise<BdAnswer | null> { return this.step(this.shop(order), op, { order, ...a }); }
}
