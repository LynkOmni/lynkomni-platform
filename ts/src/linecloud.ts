/** Buses, trains and boats on the live bookings (section 8; blueprint 64.12.12; services/lines.py).
 *  LineDesk: a company's desk, checker and board. It works by the page's own engine (ts/src/linelive.ts, ts/src/lineops.ts), also without internet; each act is kept in its order until the
 *  cloud has it, counts once, and then the cloud's own list takes the place of the copy. What it makes has names of this device's own block, so the cloud keeps the same ones.
 *  LineRide: a traveller's page. It keeps a copy of the lines and of which stretches are taken, never by whom. Holding, paying, cancelling and answering are only ever the cloud's answer. */
import type { WkPeople } from "./whodesk.js";
import type { BdAnswer } from "./bookcloud.js";
import type { BdPhoto } from "./bookphoto.js";
import { dkDigest } from "./deskcloud.js";
import type { DkCall, DkHost } from "./deskcloud.js";
import { LiveLine } from "./linelive.js";
import type { LnBagKind, LnCarKind, LnDoors, LnOrder, LnPerson, LnRes, LnTicket, LnTrip, LnWhole } from "./linelive.js";
import { LineOps } from "./lineops.js";
import type { LnBag, LnCosts } from "./lineops.js";
import type { MnCard } from "./moneycloud.js";
import type { LwLeg, LwWay } from "./lineways.js";
import { LiveRail } from "./raillive.js";
import type { RlWhole } from "./raillive.js";

export type LcTold = { kind: "left"; next: string | null; on_top: number } | { kind: "closed"; end: "from" | "to"; other: number | null } | { kind: "moved" } | { kind: "car" } | { kind: "less" };
export interface LcAct { key: string; t: number; by: string; op: string; a: unknown; n?: number; made?: string[]; digests?: string[] }
const LC_BLOCK = 1_000_000, LC_MOST = 200, lcKey = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
type LcTell = (op: string, by: string, a: unknown, n: number, made: string[], digests: string[]) => void;

/** One act, with the names and the ticket codes it made; nothing of the smaller acts inside it. */
class LcOnce {
  deep = 0; made: string[] = []; digests: string[] = []; constructor(public tell: LcTell) {}
  run<T extends LnRes>(L: LiveLine, op: string, by: string, a: unknown, f: () => T): T { if (this.deep) return f(); this.deep++; this.made = []; this.digests = []; const n = L.number; let r: T; try { r = f(); } finally { this.deep--; } if (r.ok) this.tell(op, by, a, n, this.made, this.digests); return r; }
}
class DeskLine extends LiveLine {
  /** Places held at this desk and not sold yet: they are told as one sale. */ private sales = new Map<string, { n: number; made: string[]; a: Record<string, unknown> }>();
  constructor(people: { id: string; role: string }[], now: () => number, d: LnDoors, readonly once: LcOnce) { super(people, now, { code: d.code, digest: (c) => { const x = d.digest(c); if (once.deep) once.digests.push(x); return x; } }); }
  override id(p: string): string { const i = super.id(p); this.once.made.push(i); return i; }
  override addRoute(r: Parameters<LiveLine["addRoute"]>[0], by: string): LnRes { return this.once.run(this, "add_route", by, [r], () => super.addRoute(r, by)); }
  override setFares(route: string, from: number, upto: readonly number[], by: string): LnRes { return this.once.run(this, "set_fares", by, [route, from, upto], () => super.setFares(route, from, upto, by)); }
  override setJoined(...a: Parameters<LiveLine["setJoined"]>): LnRes { return this.once.run(this, "set_joined", a[2], a.slice(0, 2), () => super.setJoined(...a)); }
  override setOffer(...a: Parameters<LiveLine["setOffer"]>): LnRes { return this.once.run(this, "set_offer", a[2], a.slice(0, 2), () => super.setOffer(...a)); }
  override setPass(...a: Parameters<LiveLine["setPass"]>): LnRes { return this.once.run(this, "set_pass", a[3], a.slice(0, 3), () => super.setPass(...a)); }
  override setDeck(...a: Parameters<LiveLine["setDeck"]>): ReturnType<LiveLine["setDeck"]> { return this.once.run(this, "set_deck", a[3], a.slice(0, 3), () => super.setDeck(...a)); }
  override setCars(...a: Parameters<LiveLine["setCars"]>): LnRes { return this.once.run(this, "set_cars", a[2], a.slice(0, 2), () => super.setCars(...a)); }
  override putCar(...a: Parameters<LiveLine["putCar"]>): ReturnType<LiveLine["putCar"]> { return this.once.run(this, "put_car", a[3], a.slice(0, 3), () => super.putCar(...a)); }
  override setCabins(...a: Parameters<LiveLine["setCabins"]>): ReturnType<LiveLine["setCabins"]> { return this.once.run(this, "set_cabins", a[2], a.slice(0, 2), () => super.setCabins(...a)); }
  override setNight(...a: Parameters<LiveLine["setNight"]>): LnRes { return this.once.run(this, "set_night", a[3], a.slice(0, 3), () => super.setNight(...a)); }
  override putBed(...a: Parameters<LiveLine["putBed"]>): ReturnType<LiveLine["putBed"]> { return this.once.run(this, "put_bed", a[2], a.slice(0, 2), () => super.putBed(...a)); }
  override putMeal(...a: Parameters<LiveLine["putMeal"]>): ReturnType<LiveLine["putMeal"]> { return this.once.run(this, "put_meal", a[1], a.slice(0, 1), () => super.putMeal(...a)); }
  override noMeal(...a: Parameters<LiveLine["noMeal"]>): ReturnType<LiveLine["noMeal"]> { return this.once.run(this, "no_meal", a[1], a.slice(0, 1), () => super.noMeal(...a)); }
  override measure(...a: Parameters<LiveLine["measure"]>): ReturnType<LiveLine["measure"]> { return this.once.run(this, "measure", a[2], a.slice(0, 2), () => super.measure(...a)); }
  override addVehicle(v: Parameters<LiveLine["addVehicle"]>[0], by: string): LnRes { return this.once.run(this, "add_vehicle", by, [v], () => super.addVehicle(v, by)); }
  override refit(...a: Parameters<LiveLine["refit"]>): ReturnType<LiveLine["refit"]> { return this.once.run(this, "refit", a[4], a.slice(0, 4), () => super.refit(...a)); }
  override addTrip(x: Parameters<LiveLine["addTrip"]>[0], by: string): LnRes { return this.once.run(this, "add_trip", by, [x], () => super.addTrip(x, by)); }
  override late(trip: string, seconds: number, by: string): LnRes { return this.once.run(this, "late", by, [trip, seconds], () => super.late(trip, seconds, by)); }
  override reseat(ticket: string, seat: string | null, by: string): LnRes { return this.once.run(this, "reseat", by, [ticket, seat], () => super.reseat(ticket, seat, by)); }
  override hold(...a: Parameters<LiveLine["hold"]>): ReturnType<LiveLine["hold"]> { const n = this.number; if (!this.once.deep) this.once.made = []; const r = super.hold(...a); if (r.ok && !this.once.deep && this.orders.get(r.id!)!.state === "held" && !this.sales.has(r.id!)) this.sales.set(r.id!, { n, made: [...this.once.made], a: { trip: a[0], from: a[1], to: a[2], people: a[3].map((p) => ({ ...p })) } }); return r; }
  private sold<T extends LnRes & { codes?: Record<string, string> }>(order: string, by: string, cash: number, f: () => T): T { const s = this.sales.get(order); this.once.deep++; this.once.digests = []; let r: T; try { r = f(); } finally { this.once.deep--; } if (r.ok && r.codes && s) { this.sales.delete(order); this.once.tell("sell", by, { ...s.a, key: order, cash }, s.n, s.made, this.once.digests); } return r; }
  /** Who stands at this desk now. */ by = "";
  override paid(order: string, amount: number, ref: string): ReturnType<LiveLine["paid"]> { return this.sold(order, this.by, amount, () => super.paid(order, amount, ref)); }
  override agree(order: string, by: string): ReturnType<LiveLine["agree"]> { return this.sold(order, by, 0, () => super.agree(order, by)); }
  override swap(trip: string, vehicle: string, by: string, from = 0): ReturnType<LiveLine["swap"]> { return this.once.run(this, "swap", by, [trip, vehicle, from], () => super.swap(trip, vehicle, by, from)); }
  override leftOut(ticket: string, how: "next" | "back", by: string): ReturnType<LiveLine["leftOut"]> { return this.once.run(this, "left_out", by, [ticket, how], () => super.leftOut(ticket, how, by)); }
  override closeStop(...a: Parameters<LiveLine["closeStop"]>): ReturnType<LiveLine["closeStop"]> { return this.once.run(this, "close_stop", a[4], a.slice(0, 4), () => super.closeStop(...a)); }
  override otherStop(ticket: string, other: number | null, by: string): ReturnType<LiveLine["otherStop"]> { return this.once.run(this, "other_stop", by, [ticket, other], () => super.otherStop(ticket, other, by)); }
  override cancelTrip(trip: string, by: string): ReturnType<LiveLine["cancelTrip"]> { return this.once.run(this, "cancel_trip", by, [trip], () => super.cancelTrip(trip, by)); }
  override rescue(tickets: readonly string[], must: ReadonlySet<string>, until: number, by: string): ReturnType<LiveLine["rescue"]> { return this.once.run(this, "rescue", by, [tickets, [...must], until], () => ({ ok: true, ...super.rescue(tickets, must, until, by) })); }
  override look(x: Parameters<LiveLine["look"]>[0]): ReturnType<LiveLine["look"]> { const r = super.look(x); if (r === "ok" && !this.once.deep) this.once.tell("look", x.by, { digest: x.digest, trip: x.trip, stop: x.stop }, this.number, [], []); return r; }
}
class DeskLineOps extends LineOps {
  constructor(private D: DeskLine) { super(D); }
  override cancel(ticket: string, by: "customer" | "operator", who: string): ReturnType<LineOps["cancel"]> { return this.D.once.run(this.D, "cancel", who, [ticket], () => super.cancel(ticket, by, who)); }
  override leftOut(ticket: string, by: string): ReturnType<LineOps["leftOut"]> { return this.D.once.run(this.D, "left_out", by, [ticket, "back"], () => super.leftOut(ticket, by)); }
  override addBag(ticket: string, kind: LnBagKind, kg: number, by: string): ReturnType<LineOps["addBag"]> { return this.D.once.run(this.D, "add_bag", by, [ticket, kind, kg], () => super.addBag(ticket, kind, kg, by)); }
  override hand(bag: string, step: LnBag["steps"][number]["step"], by: string, place: string): LnRes { return this.D.once.run(this.D, "hand", by, [bag, step, place], () => super.hand(bag, step, by, place)); }
  override claim(bag: string, value: number, by: string): ReturnType<LineOps["claim"]> { return this.D.once.run(this.D, "claim", by, [bag, value], () => super.claim(bag, value, by)); }
  override claimYes(bag: string, by: string): LnRes { return this.D.once.run(this.D, "claim_yes", by, [bag], () => super.claimYes(bag, by)); }
  override setCosts(trip: string, c: LnCosts, by: string): LnRes { return this.D.once.run(this.D, "set_costs", by, [trip, c], () => super.setCosts(trip, c, by)); }
}

class DeskRail extends LiveRail {
  constructor(private D: DeskLine) { super(D); }
  override platform(trip: string, stop: number, platform: string, by: string): ReturnType<LiveRail["platform"]> { return this.D.once.run(this.D, "platform", by, [trip, stop, platform], () => super.platform(trip, stop, platform, by)); }
  override setHelp(stop: string, date: string, people: number, ramp: boolean): void { this.D.once.run(this.D, "set_help", this.D.by, [stop, date, people, ramp], () => { super.setHelp(stop, date, people, ramp); return { ok: true }; }); }
  override helpFor(ticket: string): LnRes { return this.helps.has(ticket) ? { ok: true } : this.D.once.run(this.D, "help_for", this.D.by, [ticket], () => super.helpFor(ticket)); }
  override delay(trip: string, late_min: number, by: string): ReturnType<LiveRail["delay"]> { return this.D.once.run(this.D, "delay", by, [trip, late_min], () => super.delay(trip, late_min, by)); }
}

export class LineDesk {
  /** Who each booking is for, as the customer wrote it. */ whos = new Map<string, WkPeople>(); /** The page's own word when something could not stand. */ heard: ((op: string, why: string) => void) | null = null; jobs: LcAct[] = []; loaded = false; readonly L: LiveLine; readonly O: LineOps; readonly R: LiveRail; /** Who still has to choose, by ticket. */ told: Record<string, LcTold> = {}; private D: DeskLine; private busy = false; private desk = 0; private ends = 0;
  constructor(business: string, people: { id: string; role: string }[], code: () => string, private call: DkCall, private h: DkHost & { device?: () => string }) {
    this.D = new DeskLine(people, h.now, { code, digest: dkDigest(business) }, new LcOnce((op, by, a, n, made, digests) => { this.ends = this.D.number; this.jobs.push(JSON.parse(JSON.stringify({ key: (h.key ?? lcKey)(), t: h.now(), by, op, a, ...(made.length ? { n, made } : {}), ...(digests.length ? { digests } : {}) })) as LcAct); this.store(); queueMicrotask(() => void this.flush()); })); this.L = this.D; this.O = new DeskLineOps(this.D); this.R = new DeskRail(this.D);
    const say = h.refused; this.h = { ...h, refused: (op, why) => { this.heard?.(op, why); say(op, why); } };
    try { const k = JSON.parse(h.kept?.() ?? "{}") as { jobs?: LcAct[]; desk?: number; ends?: number }; if (Array.isArray(k.jobs)) this.jobs = k.jobs; this.desk = k.desk ?? 0; this.ends = k.ends ?? 0; } catch { /* unreadable: nothing waits */ } this.count(); if (!this.desk) this.D.number = LC_BLOCK * (1_000_000 + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) * 7e9));                       // before the cloud gave this device its number: a block nobody else has
  }
  get waits(): number { return this.jobs.length; }
  who(by: string): void { this.D.by = by; }
  private count(): void { if (this.desk) this.D.number = Math.max(this.desk * LC_BLOCK, this.ends, this.D.number >= this.desk * LC_BLOCK && this.D.number < (this.desk + 1) * LC_BLOCK ? this.D.number : 0); }
  /** The answer to what somebody said after their journey: theirs to read, and once. */
  async reply(order: string, words: string): Promise<boolean> { try { const r = await this.call("review_reply", { order, words }); if (r.ok) { const y = this.L.orders.get(order)?.review; if (y) y.reply = words; } else this.h.refused("review_reply", r.why ?? ""); this.h.after(); return r.ok; } catch { this.h.refused("review_reply", "offline"); return false; } }
  private store(): void { this.h.keep?.(this.jobs.length || this.desk ? JSON.stringify({ jobs: this.jobs, desk: this.desk, ends: this.ends }) : null); }
  async flush(): Promise<boolean> {
    if (this.busy) return false; this.busy = true;
    try {
      if (!this.desk) { const r = await this.call("number", { device: this.h.device?.() ?? lcKey() }); if (!r.ok) { this.h.refused("", r.why ?? ""); return false; } this.desk = Number(r["desk"]); this.count(); this.store(); }
      while (this.jobs.length) {
        const l = this.jobs.slice(0, LC_MOST), r = await this.call("acts", { list: l }); if (!r.ok) { this.h.refused("", r.why ?? ""); return false; } const done = new Map((r["done"] as { key: string; ok: boolean; why?: string | null; left: boolean }[]).map((x) => [x.key, x])); this.jobs = this.jobs.filter((j) => !done.has(j.key)); this.store();
        for (const j of l) { const x = done.get(j.key); if (x && !x.ok) this.h.refused(j.op, x.why ?? ""); else if (x?.left) this.h.refused(j.op, "left"); }
      }
      const x = await this.call("desk", {}); if (!x.ok) { this.h.refused("", x.why ?? ""); return false; }
      if (!this.jobs.length) { this.L.whole(x as unknown as LnWhole); this.R.whole(x as unknown as RlWhole); this.O.bags = new Map((x["bags"] as LnBag[]).map((b) => [b.id, b])); this.O.costs = new Map((x["costs"] as (LnCosts & { id: string })[]).map(({ id, ...c }) => [id, c])); this.whos = new Map(Object.entries((x["whos"] ?? {}) as Record<string, WkPeople>)); this.told = x["told"] as Record<string, LcTold>; this.count(); this.loaded = true; } return true;
    } catch { return false; } finally { this.busy = false; this.h.after(); }
  }
}

export interface LrRow { business: string; name: string; handle: string; route: string; line: string; svc: "bus" | "train" | "ferry"; stops: string[] }
/** A pass for many trips as a traveller has it: `pass` is its name in the engine, empty until it is paid. */
export interface LrPass { id: string; svc: "bus" | "train" | "ferry"; company: string; from: string; to: string; trips: number; price: number; paid: number; pass: string; owed: number; back: number; gone: boolean; /** On a real page: whose lines it is good for, and its money. */ business?: string; currency?: string }
/** A journey of the full page: a way there and perhaps one back, paid, changed and cancelled as one. */
export interface LrGroup extends MnCard { id: string; /** When the money of a journey paid later is due. */ pay_by?: number; state: "held" | "confirmed" | "off" | "cancelled"; made: number; legs: { business: string; order: string }[]; adds: Record<"big" | "bicycle" | "meal", number>; parts: { who: string; amount: number; paid: boolean }[] }
/** Waiting for room on a full trip: `free` once there is a seat for everybody. */
export interface LrWait { business: string; trip: string; from: number; to: number; adults: number; kids: number; free: boolean }
type LrPassRow = Omit<LrPass, "pass" | "business"> & { left: number; currency: string; uses: { trip: string; start: number; zone: string }[] };
type LrCall = (business: string, op: string, a: Record<string, unknown>) => Promise<BdAnswer>;
type LrMine = Omit<LnOrder, "customer" | "payer" | "key" | "tickets"> & { tickets: (Omit<LnTicket, "digest" | "seen_by" | "order">)[]; bags: Omit<LnBag, "claim">[]; told: Record<string, LcTold>; claims: Record<string, number>; helps: Record<string, { trip: string; from: string; to: string }> };
export class LineRide {
  readonly R: LiveRail;
  /** The companies' own photos of their lines, by the line. */ readonly photos = new Map<string, BdPhoto[]>(); busy = false; rows: LrRow[] = []; state: "" | "asking" | "here" | "lost" = ""; told = new Map<string, LcTold>(); private parts = new Map<string, { look: Record<string, unknown>; mine: LrMine[]; passes: LrPassRow[] }>(); readonly packs = new Map<string, LrPass>(); readonly ways = new Map<string, LwWay>(); groups: LrGroup[] = []; /** Full trips the person waits for. */ waiting: LrWait[] = []; /** Of five stars, in tenths, for each company of a business. */ readonly stars = new Map<string, { n: number; tenths: number | null }>(); /** What travellers gave everybody to read, by business and company. */ readonly said = new Map<string, { key: string; stars: number; words: string; reply: string; t: number }[]>(); private far: (Omit<LwWay, "legs"> & { legs: { business: string; order: string }[] })[] = []; private at = new Map<string, string>(); private keys = new Map<string, string>();
  constructor(private call: LrCall, private h: { me: string; after: () => void; refused: (why: string) => void; /** The code of a ticket, new each time it is asked for. */ code: (ticket: string, code: string) => void; key?: () => string }, readonly L: LiveLine, readonly O: LineOps) { this.R = new LiveRail(L); }
  private async ask(m: string, op: string, a: Record<string, unknown> = {}, quiet = false): Promise<BdAnswer | null> { try { const r = await this.call(m, op, a); if (r.ok) return r; if (!quiet) this.h.refused(r.why ?? ""); return null; } catch { if (!quiet) this.h.refused("offline"); return null; } }
  /** Every company with lines, and what each has: lines, coming trips and taken stretches. What was found before stays while nobody answers. */
  async seek(svc = ""): Promise<void> {
    if (this.state === "asking") return; const had = this.state === "here"; this.state = "asking"; this.h.after(); const r = await this.ask("", "shelf", svc ? { svc } : {}, true);
    if (r) { const l = r["rows"] as LrRow[]; this.rows = svc ? [...this.rows.filter((x) => x.svc !== svc && !l.some((y) => y.business === x.business && y.route === x.route)), ...l] : l; const all = [...new Set(l.map((x) => x.business))]; for (let i = 0; i < all.length; i += 6) await Promise.all(all.slice(i, i + 6).map((m) => this.read(m))); await this.readWays(); this.join(); }
    this.state = r || had ? "here" : "lost"; if (!r && had) this.h.refused("offline"); this.h.after();
  }
  private async read(m: string): Promise<boolean> { const [x, y] = await Promise.all([this.ask(m, "look", {}, true), this.ask(m, "mine", {}, true)]); if (!x || !y) return false; this.parts.set(m, { look: x, mine: y["orders"] as LrMine[], passes: (y["passes"] ?? []) as LrPassRow[] }); return true; }
  private async readWays(): Promise<void> { const [r, g] = await Promise.all([this.ask("", "ways", {}, true), this.ask("", "trips", {}, true)]); if (r) this.far = r["ways"] as typeof this.far; if (g) { this.groups = g["trips"] as LrGroup[]; this.waiting = (g["waits"] ?? []) as LrWait[]; } }
  /** Asked without a new look at the lines. */
  async tell(m: string, op: string, a: Record<string, unknown> = {}): Promise<BdAnswer | null> { return this.ask(m, op, a); }
  /** A step of a journey, and then every company it is about as the cloud has it now. */
  async go(op: string, a: Record<string, unknown>, of: readonly string[], m = ""): Promise<BdAnswer | null> { if (this.busy) return null; this.busy = true; this.h.after(); const r = await this.ask(m, op, a); await Promise.all([...new Set(of)].map((x) => this.read(x))); await this.readWays(); this.join(); this.busy = false; this.h.after(); return r; }
  /** The codes of the tickets of these orders, new ones for the phone that is held now. */
  async tickets(l: readonly { business: string; order: string }[]): Promise<void> { for (const x of l) { const r = await this.ask(x.business, "codes", { order: x.order }, true); for (const [t, c] of Object.entries((r?.["codes"] ?? {}) as Record<string, string>)) this.h.code(`${x.business}.${t}`, c); } }
  async open(m: string): Promise<boolean> { const ok = await this.read(m); if (ok) await this.readWays(); if (ok) this.join(); return ok; }
  /** All companies in one engine, each with its own name in front, so that a way with several companies is found too. */
  private join(): void {
    const w = { routes: [], vehicles: [], trips: [], tickets: [], orders: [], taken: {}, resume: {}, decks: {}, beds: {} } as Required<Pick<LnWhole, "taken" | "resume" | "decks" | "beds">> & LnWhole, rail: RlWhole = { platforms: {}, claims: {}, helps: {} }; this.told.clear(); this.at.clear(); this.packs.clear(); this.O.bags = new Map();
    for (const [m, x] of this.parts) {
      const p = (i: string): string => `${m}.${i}`, k = x.look as unknown as LnWhole; w.routes.push(...k.routes.map((r) => ({ ...r, id: p(r.id) }))); w.vehicles.push(...k.vehicles.map((v) => ({ ...v, id: p(v.id), owner: "" }))); w.trips.push(...k.trips.map((t) => ({ ...t, id: p(t.id), route: p(t.route), vehicle: p(t.vehicle), driver: "" }))); for (const [t, s] of Object.entries(k.taken ?? {})) w.taken[p(t)] = s; for (const [t, l] of Object.entries(k.decks ?? {})) w.decks[p(t)] = l; for (const [t, l] of Object.entries(k.beds ?? {})) w.beds[p(t)] = l; for (const [c, y] of Object.entries((x.look["stars"] ?? {}) as Record<string, { n: number; tenths: number | null }>)) this.stars.set(`${m}|${c}`, y); for (const [c, l] of Object.entries((x.look["said"] ?? {}) as Record<string, { key: string; stars: number; words: string; reply: string; t: number }[]>)) this.said.set(`${m}|${c}`, l); for (const [k, l] of Object.entries((x.look["photos"] ?? {}) as Record<string, BdPhoto[]>)) if (k.startsWith("line:")) this.photos.set(p(k.slice(5)), l); for (const [i, y] of Object.entries((x.look["platforms"] ?? {}) as RlWhole["platforms"])) rail.platforms[p(i)] = y;
      for (const y of x.passes) { const pass = y.paid ? p(y.id) : ""; this.at.set(y.id, m); this.packs.set(y.id, { id: y.id, svc: y.svc, company: y.company, from: y.from, to: y.to, trips: y.trips, price: y.price, paid: y.paid, pass, owed: y.owed, back: y.back, gone: y.gone, business: m, currency: y.currency }); if (pass) (w.passes ??= []).push({ id: pass, holder: this.h.me, trips: y.trips, left: y.left, price: y.price, uses: y.uses.map((u) => ({ trip: p(u.trip), who: this.h.me, t: u.start })), over: [] }); }
      for (const { bags, told, tickets, claims, helps, ...o } of x.mine) {
        if (tickets.some((t) => !w.trips.some((y) => y.id === p(t.trip)))) continue; this.at.set(o.id, m); w.orders.push({ ...o, key: o.id, customer: this.h.me, payer: this.h.me, tickets: tickets.map((t) => p(t.id)) }); w.tickets.push(...tickets.map((t) => ({ ...t, id: p(t.id), order: o.id, trip: p(t.trip), moved: t.moved ? p(t.moved) : null, who: t.who || this.h.me, digest: "·", seen_by: null })));
        for (const [i, n] of Object.entries(claims)) rail.claims[p(i)] = n; for (const [i, y] of Object.entries(helps)) rail.helps[p(i)] = y;
        for (const b of bags) this.O.bags.set(p(b.id), { ...b, id: p(b.id), ticket: p(b.ticket), claim: null }); for (const [t, d] of Object.entries(told)) this.told.set(p(t), d.kind === "left" && d.next ? { ...d, next: p(d.next) } : d);
      }
    } this.L.whole(w); this.R.whole(rail); this.ways.clear();
    for (const y of this.far) { const i = y.wrong && y.legs[Math.min(y.wrong.leg + 1, y.legs.length - 1)]!; this.ways.set(y.id, { id: y.id, state: y.state, legs: y.legs.map((x) => ({ order: x.order })), wrong: y.wrong && { ...y.wrong, next: y.wrong.next && i ? `${i.business}.${y.wrong.next}` : null } }); }
  }
  private async step(m: string, op: string, a: Record<string, unknown>): Promise<BdAnswer | null> { if (this.busy) return null; this.busy = true; this.h.after(); const r = await this.ask(m, op, a); await this.open(m); this.busy = false; this.h.after(); return r; }
  /** A trip on this page as its business and the name it has there. */
  own(i: string): [string, string] { const n = i.indexOf("."); return [i.slice(0, n), i.slice(n + 1)]; }
  /** Held while the person pays. The same try sent again after a bad connection is one place, never two. */
  async hold(trip: string, from: number, to: number, people: readonly LnPerson[], code = "", car: { kind: LnCarKind; cm: number } | null = null, bed = ""): Promise<{ order: string; total: number } | null> { const [m, t] = this.own(trip), k = JSON.stringify([trip, from, to, people, code, car, bed]), key = this.keys.get(k) ?? (this.h.key ?? lcKey)(); this.keys.set(k, key); const r = await this.step(m, "hold", { trip: t, from, to, people: people.map(({ who: _w, ...p }) => p), key, code, ...(car ? { car } : {}), ...(bed ? { bed } : {}) }); if (r) this.keys.delete(k); return r ? { order: r["order"] as string, total: r["total"] as number } : null; }
  /** One key for one press, so that the same press sent again after a bad connection makes one pass or one trip. */
  private async once(k: string, m: string, op: string, a: Record<string, unknown>): Promise<BdAnswer | null> { const key = this.keys.get(k) ?? (this.h.key ?? lcKey)(); this.keys.set(k, key); const r = await this.step(m, op, { ...a, key }); if (r) this.keys.delete(k); return r; }
  /** A pass for many trips between two stops of a line; the cloud works out its price. It counts once it is paid. */
  async passBuy(trip: string, from: number, to: number): Promise<string | null> { const [m, t] = this.own(trip), r = await this.once(JSON.stringify(["buy", trip, from, to]), m, "pass_buy", { trip: t, from, to }); return r ? (r["pass"] as string) : null; }
  /** One trip off the pass: booked at once, nothing to pay. */
  async passUse(pass: string, trip: string, from: number, to: number, seat?: string): Promise<string | null> { const [m, t] = this.own(trip), r = await this.once(JSON.stringify(["use", pass, trip, from, to, seat ?? ""]), m, "pass_use", { pass, trip: t, from, to, ...(seat ? { seat } : {}) }); return r ? (r["order"] as string) : null; }
  /** No more trips: the money for the unused ones is owed back. */
  async passOff(pass: string): Promise<boolean> { const m = this.at.get(pass); return !!m && !!(await this.step(m, "pass_off", { pass })); }
  /** Seats on every part of a journey, or on none. */
  async wayHold(legs: readonly LwLeg[], people: readonly LnPerson[]): Promise<string | null> {
    if (this.busy) return null; this.busy = true; this.h.after(); const l = legs.map((x) => { const [business, trip] = this.own(x.trip); return { business, trip, from: x.from, to: x.to }; }), k = JSON.stringify(["way", l, people]), key = this.keys.get(k) ?? (this.h.key ?? lcKey)(); this.keys.set(k, key);
    const r = await this.ask("", "way_hold", { legs: l, people: people.map(({ who: _w, ...p }) => p), key }); if (r) this.keys.delete(k); for (const m of new Set(l.map((x) => x.business))) await this.open(m); this.busy = false; this.h.after(); return r ? (r["way"] as string) : null;
  }
  /** The next trip free, the money for the rest, or everything cancelled. New tickets have new codes. */
  async wayStep(id: string, op: "way_next" | "way_drop" | "way_cancel"): Promise<boolean> { const w = this.far.find((x) => x.id === id); if (!w || this.busy) return false; this.busy = true; this.h.after(); const r = await this.ask("", op, { way: id }); for (const m of new Set(w.legs.map((x) => x.business))) await this.open(m); this.busy = false; if (r && op === "way_next") for (const x of w.legs) await this.codes(x.order); this.h.after(); return !!r; }
  /** LynkCart's page for what is due now. `code` is null when nothing was due and it is booked. */
  async pay(order: string): Promise<{ code: string | null; amount: number } | null> { const m = this.at.get(order), r = m ? await this.step(m, this.packs.has(order) ? "pass_pay" : "pay", this.packs.has(order) ? { pass: order } : { order }) : null; return r ? { code: (r["pay"] as string | undefined) ?? null, amount: Number(r["amount"] ?? 0) } : null; }
  /** After the payment partner's page, or on another phone: is it booked, and its codes. */
  async codes(order: string): Promise<boolean> { const m = this.at.get(order); if (!m || !(await this.open(m))) return false; if (this.packs.has(order)) { this.h.after(); return !!this.packs.get(order)!.paid; } if (this.L.orders.get(order)?.state !== "confirmed") return false; const r = await this.ask(m, "codes", { order }, true); for (const [t, c] of Object.entries((r?.["codes"] ?? {}) as Record<string, string>)) this.h.code(`${m}.${t}`, c); this.h.after(); return !!r; }
  /** A ticket for somebody else, with a new code; an empty name takes it back. */
  async give(ticket: string, name: string): Promise<boolean> { const [m, t] = this.own(ticket), o = this.L.tickets.get(ticket)?.order, r = o ? await this.step(m, "give", { order: o, ticket: t, name }) : null; if (r) this.h.code(ticket, r["code"] as string); this.h.after(); return !!r; }
  async cancel(order: string): Promise<boolean> { const m = this.at.get(order); return !!m && !!(await this.step(m, "cancel", { order })); }
  /** The answer to a change of the company: what it offered, or the money back. New tickets have new codes. */
  async say(order: string, yes: boolean): Promise<boolean> { const m = this.at.get(order), r = m ? await this.step(m, "say", { order, yes }) : null; if (r && yes) await this.codes(order); return !!r; }
  async bag(ticket: string, kind: LnBagKind, kg: number): Promise<BdAnswer | null> { const [m, t] = this.own(ticket), o = this.L.tickets.get(ticket)?.order; return o ? this.step(m, "bag", { order: o, ticket: t, kind, kg }) : null; }
  /** Dinner for everybody of the booking; its price is due with the ticket. */
  async meal(order: string): Promise<boolean> { const m = this.at.get(order); return !!m && !!(await this.step(m, "meal", { order })); }
  /** A ramp and a person at both ends for a wheelchair place, or a clear no. */
  async help(order: string): Promise<boolean> { const m = this.at.get(order); return !!m && !!(await this.step(m, "help", { order })); }
  svcOf(t: LnTrip): string { return this.L.route(t).svc ?? "bus"; }
}
