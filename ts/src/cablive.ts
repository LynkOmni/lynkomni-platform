/** Local rides in LynkBooking (section 8; blueprint 64.12.12; catalog/rides.v1.json): one price before the yes, waiting times that are true, fair matching, a
 *  shared ride inside everyone's own limit, changes only with a new yes, a driver's hours and papers, a quiet call for help, and a rank keeper when the network is
 *  gone. Ways come from LynkMap through `way`; a position is used and never kept. Money is whole minor units; people are only references. */
import { bkDate, bkShare } from "./booklive.js";
import { CABS } from "./rides.generated.js";

export type CbKind = keyof typeof CABS.kinds;
export interface CbRes { ok: boolean; why?: string; id?: string }
/** Metres and seconds from one place to another, or null when no safe way is open. */
export type CbWay = (a: string, b: string) => { m: number; s: number } | null;
/** One fare table. A ride keeps the table it started with. */
export interface CbFare { from: number; base: number; km: number; minute: number; least: number }
/** The house's own shuttle: a car of its own, from one place to another, at these minutes of each day. */
export interface CbShuttle { car: string; from: string; to: string; times: number[] }
export interface CbRules { shuttle?: CbShuttle[]; currency: string; fares: CbFare[]; /** Highest part on top when demand is high: the law's and the operator's own. */ law_most_bp: number | null; own_most_bp: number; /** Of a longer way because of a closed road, what the rider may be asked at most. Shown before the yes. */ detour_most_bp: number; free_cancel_s: number; cancel_fee: number; /** A kind that costs a part of the fare, or more than it. */ kind_bp?: Partial<Record<CbKind, number>>; /** Taken off when a rider lets others ride along. */ share_bp?: number; /** Places that are airports, and what a transfer costs: from a small and from a big car, by the km, and each step of waiting after the free time. */ airports?: string[]; xfer?: { base: number; big: number; km: number; step: number } | null }
export interface CbDriver { id: string; name: string; plate: string; kind: CbKind; seats: number; helmets: number; needs: string[]; at: string; free_at: number; idle_since: number; papers: Map<string, "ok" | "no" | "seen">; seen_by: string | null; face: { day: string; same: boolean } | null; work: { from: number; to: number; app: string }[]; stopped: string; /** What the official vehicle register said, on a desk of the live bookings. */ register?: "passed" | "please_check" | "waiting" }
export interface CbAsk { from: string; to: string; stops?: string[]; kind?: CbKind; people?: number; needs?: string[]; /** Someone else rides. */ rider?: { who: string; tell: "voice" | "text" | "app"; door?: string }; lang?: string; area?: string; /** Others may ride along, up to this arrival. */ shared?: boolean }
export interface CbPrice { total: number; m: number; s: number; surge_bp: number; fare: CbFare }
export interface CbRide { id: string; key: string; customer: string; ask: CbAsk; price: CbPrice; asked: number; driver: string | null; arrives: number | null; state: (typeof CABS.states)[number]; started: number | null; ended: number | null; next: { ask: CbAsk; price: CbPrice; pays: number } | null; steps: { t: number; what: string; by: string }[]; credit: number; watch: string[]; source: "lynkbooking" | "own_link" | "rank"; /** Until when somebody has to pay first; no driver is sent before. */ hold: number | null; /** Something left in the car. */ lost?: { what: string; t: number; state: "asked" | "found" | "gone" | "coming" | "back"; pays: number }; /** What bringing things back cost, and what the business gave back. */ extra?: number; less?: number; /** What the rider said was not right. */ said?: { what: string; t: number; state: "open" | "answered"; less: number; late_min: number | null }; /** How many links to follow it are out. */ followed?: number; /** Somebody else in the same car, and when this rider is there then. */ mate?: string; there?: number }

interface CbAlong { q: CbRide; pick: number; tq: number; tr: number; end: number; at: string }

export const cbNo = (why: string): CbRes => ({ ok: false, why });
const cbSum = (l: readonly number[]): number => l.reduce((n, x) => n + x, 0);

export class LiveCabs {
  drivers = new Map<string, CbDriver>(); rides = new Map<string, CbRide>(); /** Change that a driver could not give, for the rider's next ride. */ credits = new Map<string, number>(); drops: { driver: string; t: number; area: string; saw: boolean }[] = []; help: { ride: string; t: number; told: string[] }[] = []; private n = 0; private keys = new Map<string, string>();
  constructor(public people: readonly { id: string; role: string }[], public now: () => number, public rules: CbRules, public way: CbWay) {}
  may(who: string, what: keyof typeof CABS.roles): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && (CABS.roles[what] as readonly string[]).includes(r); }
  /** The count behind every name. A desk that works without internet has its own block (ts/src/cabcloud.ts). */
  get number(): number { return this.n; }
  set number(n: number) { this.n = n; }
  next(p: string): string { for (;;) { const i = `${p}${++this.n}`; if (!this.drivers.has(i) && !this.rides.has(i)) return i; } }
  /** Whether this is a car of the house's own shuttle. */ ownCar: (id: string) => boolean = () => false;
  setRules(x: CbRules, by: string): CbRes {
    if (!this.may(by, "set_up")) return cbNo("not_allowed"); const w = (n: unknown, least = 0): boolean => Number.isSafeInteger(n) && (n as number) >= least, f = x.xfer; if ((!x.fares.length && !x.shuttle?.length) || x.fares.some((y) => ![y.from, y.base, y.km, y.minute, y.least].every((n) => w(n))) || ![x.own_most_bp, x.detour_most_bp, x.free_cancel_s, x.cancel_fee, x.share_bp ?? 0].every((n) => w(n)) || (x.law_most_bp !== null && !w(x.law_most_bp)) || x.detour_most_bp > 10000 || (x.share_bp ?? 0) > 10000) return cbNo("not_whole");
    if (Object.values(x.kind_bp ?? {}).some((n) => !w(n, 1)) || (f && ![f.base, f.big, f.km, f.step].every((n) => w(n)))) return cbNo("not_whole"); const L = x.shuttle ?? [];
    if (L.length > CABS.shuttle.lines_most || L.some((y) => !this.ownCar(y.car) || !this.way(y.from, y.to) || y.from === y.to || !y.times.length || new Set(y.times).size !== y.times.length || y.times.length > CABS.shuttle.times_most || y.times.some((t) => !w(t) || t > 1439))) return cbNo("shuttle"); this.rules = structuredClone(x); return { ok: true };
  }
  /** Somebody of the business looked again: the driver may go on. */
  backOn(id: string, by: string): CbRes { const d = this.drivers.get(id); if (!d || !this.may(by, "desk")) return cbNo("not_allowed"); d.stopped = ""; return { ok: true }; }
  /** Where a driver waits now. */
  move(id: string, at: string, by: string): CbRes { const d = this.drivers.get(id); if (!d || !this.may(by, "see")) return cbNo("not_allowed"); if (!this.way(at, d.at) && !this.way(at, at)) return cbNo("no_way"); d.at = at; return { ok: true }; }
  private step(r: CbRide, what: string, by: string): void { r.steps.push({ t: this.now(), what, by }); }

  // ---- drivers: papers, face, hours
  addDriver(x: Partial<CbDriver> & { name: string; plate: string; at: string }): string { const id = x.id ?? this.next("d"); this.drivers.set(id, { kind: "taxi", seats: 4, helmets: 0, needs: [], free_at: this.now(), idle_since: this.now(), papers: new Map(), seen_by: null, face: null, work: [], stopped: "", ...x, id }); return id; }
  /** The official register answers for each paper, and a person looks at them too. Good-looking paper alone opens nothing. */
  paper(id: string, what: (typeof CABS.papers)[number], register: "ok" | "no"): CbRes { const d = this.drivers.get(id); if (!d) return cbNo("no_driver"); d.papers.set(what, register); return { ok: true }; }
  looked(id: string, by: string, good: boolean): CbRes { const d = this.drivers.get(id); if (!d || !this.may(by, "desk")) return cbNo("not_allowed"); d.seen_by = good ? by : null; if (!good) d.stopped = "papers"; else for (const p of CABS.papers) if (!d.papers.has(p)) d.papers.set(p, "seen"); return { ok: true }; }
  /** The face check at the start of a day, answered by the licensed partner. Another face stops the account until a person has looked. */
  face(id: string, same: boolean, zone: string): CbRes { const d = this.drivers.get(id); if (!d) return cbNo("no_driver"); d.face = { day: bkDate(this.now(), zone), same }; if (!same) d.stopped = "face"; return same ? { ok: true } : cbNo("other_person"); }
  /** Minutes at the wheel in the last 24 hours, in this app and in the ones the driver told us about. */
  worked(id: string): number { const d = this.drivers.get(id)!, from = this.now() - 86400; return Math.floor(cbSum(d.work.map((w) => Math.max(0, Math.min(w.to, this.now()) - Math.max(w.from, from)))) / 60); }
  can(id: string, minutes = 0): CbRes & { rest_soon?: boolean } { const d = this.drivers.get(id); if (!d) return cbNo("no_driver"); if (d.stopped) return cbNo(d.stopped); if (CABS.papers.some((p) => !["ok", "seen"].includes(d.papers.get(p) ?? "")) || !d.seen_by) return cbNo("papers"); if (!d.face?.same) return cbNo("face"); const w = this.worked(id) + minutes; if (w > CABS.hours.most_min) return cbNo("rest"); return { ok: true, rest_soon: w >= CABS.hours.ask_from_min }; }

  // ---- the price
  fareAt(t: number): CbFare { return this.rules.fares.filter((f) => f.from <= t).sort((a, b) => a.from - b.from).at(-1) ?? this.rules.fares[0]!; }
  /** The whole way over every stop. The language, the phone and the country of the rider are not in it. */
  price(a: CbAsk, surge_bp = 0, fare: CbFare | undefined = this.fareAt(this.now())): CbPrice | null { if (!fare) return null; /* a house with only its shuttle */ const l = [a.from, ...(a.stops ?? []), a.to]; let m = 0, s = 0; for (let i = 1; i < l.length; i++) { const w = this.way(l[i - 1]!, l[i]!); if (!w) return null; m += w.m; s += w.s; } const top = Math.min(surge_bp, this.rules.own_most_bp, this.rules.law_most_bp ?? Infinity), raw = bkShare(fare.base + Math.round((fare.km * m) / 1000) + Math.round((fare.minute * s) / 60), this.rules.kind_bp?.[a.kind ?? "taxi"] ?? 10000), alone = Math.max(fare.least, raw), plain = a.shared ? bkShare(alone, 10000 - (this.rules.share_bp ?? 0)) : alone; return { total: plain + bkShare(plain, top), m, s, surge_bp: top, fare }; }

  // ---- who comes, and when
  private fits(d: CbDriver, a: CbAsk): boolean { const n = a.people ?? 1; return d.kind === (a.kind ?? "taxi") && n <= Math.min(d.seats, CABS.kinds[d.kind].seats_most) && (!CABS.kinds[d.kind].helmet || d.helmets >= n) && (a.needs ?? []).every((x) => d.needs.includes(x)); }
  /** The first who can really be there: when they are free, and the way from there. */
  best(a: CbAsk, t = this.now(), but: ReadonlySet<string> = new Set()): { driver: string; arrives: number } | null { let out: { driver: string; arrives: number; idle: number } | null = null; for (const d of this.drivers.values()) { if (but.has(d.id) || !this.fits(d, a) || !this.can(d.id).ok) continue; const w = this.way(d.at, a.from); if (!w) continue; const arrives = Math.max(t, d.free_at) + w.s; if (!out || arrives < out.arrives || (arrives === out.arrives && d.idle_since < out.idle)) out = { driver: d.id, arrives, idle: d.idle_since }; } return out && { driver: out.driver, arrives: out.arrives }; }
  /** What the rider reads before the yes. */
  offer(a: CbAsk, surge_bp = 0): CbRes & { price?: CbPrice; wait_min?: number } { const n = a.people ?? 1; if (n > CABS.kinds[a.kind ?? "taxi"].seats_most) return cbNo("too_many"); const p = this.price(a, surge_bp); if (!p) return cbNo("no_way"); const b = this.best(a); if (!b) return cbNo("nobody"); return { ok: true, price: p, wait_min: Math.ceil((b.arrives - this.now()) / 60) }; }
  ask(a: CbAsk, x: { customer: string; key: string; surge_bp?: number; source?: CbRide["source"]; pay_by?: number }): CbRes & { wait_min?: number } { const had = this.keys.get(x.key); if (had) return { ok: true, id: had }; const o = this.offer(a, x.surge_bp ?? 0); if (!o.ok) return o; const id = this.next("r"); this.rides.set(id, { id, key: x.key, customer: x.customer, ask: a, price: o.price!, asked: this.now(), driver: null, arrives: null, state: "asked", started: null, ended: null, next: null, steps: [], credit: 0, watch: [], source: x.source ?? "lynkbooking", hold: x.pay_by ?? null }); this.keys.set(x.key, id); return { ok: true, id, wait_min: o.wait_min! }; }
  /** Everybody who waits, in the order they asked: each gets the driver who is there first, and hears that time. Among equals the driver who waited longest goes. */
  /** Whoever did not pay in time asks again; no driver was sent. */
  sweep(): void { for (const r of this.rides.values()) if (r.state === "asked" && r.hold !== null && r.hold <= this.now()) { r.state = "cancelled"; r.hold = null; this.giveCredit(r); this.step(r, "not_paid", "cloud"); } }
  private giveCredit(r: CbRide): void { if (r.credit) this.credits.set(r.customer, (this.credits.get(r.customer) ?? 0) + r.credit); r.credit = 0; }
  match(): { ride: string; driver: string; wait_s: number }[] { const out: { ride: string; driver: string; wait_s: number }[] = []; this.sweep(); for (const r of [...this.rides.values()].filter((x) => x.state === "asked" && x.hold === null).sort((a, b) => a.asked - b.asked || (a.id.length - b.id.length || (a.id < b.id ? -1 : 1)))) { const but = new Set(r.steps.filter((x) => x.what === "dropped").map((x) => x.by)), b = this.best(r.ask, this.now(), but), j = this.along(r, b, but); if (j) { this.join(r, j); out.push({ ride: r.id, driver: r.driver!, wait_s: r.arrives! - r.asked }); continue; } if (!b) continue; this.give(r, b.driver, b.arrives); out.push({ ride: r.id, driver: b.driver, wait_s: b.arrives - r.asked }); } return out; }
  // ---- one car, two riders who both said yes to sharing
  /** An accepted ride this one can go along with: that rider is picked up at the time they were told, and nobody comes later than one and a half times their own way. */
  private along(r: CbRide, alone: { arrives: number } | null, but: ReadonlySet<string>): CbAlong | null {
    if (!r.ask.shared || r.next || r.ask.stops?.length) return null; let out: CbAlong | null = null; const late = (x: CbRide): number => Math.round((3 * x.price.s) / 2);
    for (const q of this.rides.values()) {
      if (q.state !== "accepted" || !q.ask.shared || q.mate || q.next || q.ask.stops?.length || q.customer === r.customer || but.has(q.driver!) || q.steps.some((x) => x.what === "at_door") || q.arrives! < this.now()) continue;
      const d = this.drivers.get(q.driver!)!, n = (q.ask.people ?? 1) + (r.ask.people ?? 1); if (this.tail(d.id) !== q.id || !this.fits(d, { ...r.ask, people: n }) || !this.can(d.id).ok) continue; const to = this.way(q.ask.from, r.ask.from), a = q.ask.to, b = r.ask.to, w = this.way(a, b); if (!to || !w) continue;
      const pick = q.arrives! + to.s, by_r = Math.max(alone ? alone.arrives : pick, this.now()) + late(r), by_q = q.arrives! + late(q);
      for (const [mine, one, two] of [[false, a, b], [true, b, a]] as const) { const x = this.way(r.ask.from, one); if (!x) continue; const t1 = pick + x.s, end = t1 + w.s, tq = mine ? end : t1, tr = mine ? t1 : end; if (tq <= by_q && tr <= by_r && (!out || end < out.end)) out = { q, pick, tq, tr, end, at: two }; }
    }
    return out;
  }
  /** The last thing a driver has promised: only onto that somebody else can come. */
  private tail(driver: string): string | null { let out: CbRide | null = null; for (const r of this.rides.values()) if (r.driver === driver && (r.state === "accepted" || r.state === "on_way") && (!out || r.arrives! > out.arrives! || (r.arrives === out.arrives && Number(r.id.slice(1)) > Number(out.id.slice(1))))) out = r; return out?.id ?? null; }
  private join(r: CbRide, j: CbAlong): void { const q = j.q, d = this.drivers.get(q.driver!)!; Object.assign(r, { driver: d.id, arrives: j.pick, state: "accepted", mate: q.id, there: j.tr }); q.mate = r.id; q.there = j.tq; d.free_at = d.idle_since = j.end; d.at = j.at; this.step(r, "accepted", d.id); this.step(q, "along", d.id); }
  /** One of two does not come: the other goes on as if alone, at the time they were told. True when somebody is left. */
  private alone(r: CbRide): boolean { const q = r.mate ? this.rides.get(r.mate) : undefined; for (const x of [r, q]) if (x) { delete x.mate; delete x.there; } if (!q || (q.state !== "accepted" && q.state !== "on_way")) return false; const d = this.drivers.get(q.driver!)!; d.free_at = d.idle_since = (q.started ?? q.arrives!) + q.price.s; d.at = q.ask.to; return true; }
  /** When two ride together the hours at the wheel count once. */
  private wheelFrom(r: CbRide): number { const q = r.mate ? this.rides.get(r.mate) : undefined; return !q || q.started === null ? r.started! : q.state === "done" ? Math.max(r.started!, q.ended!) : Math.min(r.started!, q.started); }
  private give(r: CbRide, driver: string, arrives: number): void { const d = this.drivers.get(driver)!; r.driver = driver; r.arrives = arrives; r.state = "accepted"; d.free_at = arrives + r.price.s; d.idle_since = d.free_at; d.at = r.ask.to; this.step(r, "accepted", driver); }
  /** What a driver sees before a yes: the area, the way and the price. The address comes after it. */
  driverSees(id: string): { area: string; km: number; pays: number; from?: string; to?: string; door?: string } { const r = this.rides.get(id)!, open = r.driver !== null; return { area: r.ask.area ?? "", km: Math.round(r.price.m / 100) / 10, pays: r.price.total, ...(open ? { from: r.ask.from, to: r.ask.to, ...(r.ask.rider?.door ? { door: r.ask.rider.door } : {}) } : {}) }; }
  /** A driver gives a ride back. The rider gets the next one at once, and the pattern is written down. */
  driverDrops(id: string, driver: string): CbRes & { again?: { driver: string; wait_min: number } } { const r = this.rides.get(id); if (!r || r.driver !== driver || r.state !== "accepted") return cbNo("state"); this.drops.push({ driver, t: this.now(), area: r.ask.area ?? "", saw: true }); const d = this.drivers.get(driver)!; if (!(r.mate && this.alone(r))) d.free_at = this.now(); r.driver = null; r.arrives = null; r.state = "asked"; this.step(r, "dropped", driver); const b = this.best(r.ask, this.now(), new Set(r.steps.filter((x) => x.what === "dropped").map((x) => x.by))); if (!b) return { ok: true }; this.give(r, b.driver, b.arrives); return { ok: true, again: { driver: b.driver, wait_min: Math.ceil((b.arrives - this.now()) / 60) } }; }
  /** Drivers who give back rides to the same area again and again after they saw the address. A person looks; nothing happens by itself. */
  patterns(): { driver: string; area: string; times: number }[] { const from = this.now() - CABS.cancel_pattern.days * 86400, out: { driver: string; area: string; times: number }[] = []; for (const d of this.drivers.keys()) { const l = this.drops.filter((x) => x.driver === d && x.saw && x.t >= from); for (const area of new Set(l.map((x) => x.area))) { const times = l.filter((x) => x.area === area).length; if (area && times >= CABS.cancel_pattern.times && times * 10000 >= l.length * CABS.cancel_pattern.share_bp) out.push({ driver: d, area, times }); } } return out; }

  /** Free before a driver said yes, for a short time after it, and whenever the driver is later than told. Then the fee that was shown. */
  cancelFee(id: string): number { const r = this.rides.get(id)!, yes = r.steps.filter((x) => x.what === "accepted").at(-1)?.t; return r.state !== "accepted" || yes === undefined || this.now() - yes <= this.rules.free_cancel_s || this.now() > r.arrives! + CABS.late_s ? 0 : Math.min(this.rules.cancel_fee, r.price.total); }
  cancel(id: string, who: string): CbRes & { fee?: number } { const r = this.rides.get(id); if (!r || who !== r.customer || !["asked", "accepted"].includes(r.state)) return cbNo("state"); const fee = this.cancelFee(id), d = r.driver ? this.drivers.get(r.driver) : null; if (d && !(r.mate && this.alone(r))) { d.free_at = this.now(); d.idle_since = this.now(); } r.state = "cancelled"; r.next = null; r.hold = null; this.giveCredit(r); this.step(r, "cancelled", who); return { ok: true, fee }; }

  // ---- the ride itself
  atDoor(id: string, driver: string): CbRes { const r = this.rides.get(id); if (!r || r.driver !== driver || r.state !== "accepted" || r.steps.some((x) => x.what === "at_door")) return cbNo("state"); this.step(r, "at_door", driver); return { ok: true }; }
  start(id: string, driver: string): CbRes { const r = this.rides.get(id); if (!r || r.driver !== driver || r.state !== "accepted") return cbNo("state"); const c = this.can(driver, Math.ceil(r.price.s / 60)); if (!c.ok) return c; r.state = "on_way"; r.started = this.now(); this.step(r, "started", driver); return { ok: true }; }
  end(id: string, driver: string): CbRes & { total?: number } { const r = this.rides.get(id); if (!r || r.driver !== driver || r.state !== "on_way") return cbNo("state"); r.state = "done"; r.ended = this.now(); r.next = null; this.drivers.get(driver)!.work.push({ from: this.wheelFrom(r), to: r.ended, app: "lynkbooking" }); this.step(r, "ended", driver); return { ok: true, total: r.price.total }; }
  /** A longer way because the road is closed. Only the rule that was shown may move the price. */
  closedRoad(id: string, extra_m: number, extra_s: number): CbRes & { more?: number; total?: number } { const r = this.rides.get(id); if (!r || r.state !== "on_way") return cbNo("state"); const f = r.price.fare, cost = Math.round((f.km * extra_m) / 1000) + Math.round((f.minute * extra_s) / 60), more = Math.min(cost, bkShare(r.price.total, this.rules.detour_most_bp)); r.price = { ...r.price, total: r.price.total + more, m: r.price.m + extra_m, s: r.price.s + extra_s }; this.step(r, "closed_road", "cloud"); return { ok: true, more, total: r.price.total }; }
  /** The rider wants to go elsewhere, or to stop on the way. The new price waits for their yes; without it nothing changes. */
  change(id: string, x: { to?: string; stops?: string[] }): CbRes & { total?: number; more?: number } { const r = this.rides.get(id); if (!r || r.mate || !["asked", "accepted", "on_way"].includes(r.state)) return cbNo("state"); const ask: CbAsk = { ...r.ask, ...x }, p = this.price(ask, r.price.surge_bp, r.price.fare); if (!p) return cbNo("no_way"); r.next = { ask, price: p, pays: p.total - r.price.total }; return { ok: true, total: p.total, more: p.total - r.price.total }; }
  agree(id: string, who: string, yes: boolean): CbRes { const r = this.rides.get(id); if (!r?.next || who !== r.customer) return cbNo("state"); if (yes) { r.ask = r.next.ask; r.price = r.next.price; if (r.driver && r.state === "accepted") { const d = this.drivers.get(r.driver)!; d.free_at = r.arrives! + r.price.s; d.at = r.ask.to; } this.step(r, "changed", who); } r.next = null; return { ok: true }; }
  /** Metres really driven. A jump no car can make is a mistake of the signal: there the road between the good points counts. */
metres(points: readonly { t: number; at: string }[], gap: (a: string, b: string) => number): { m: number; jumps: number } {
    let m = 0, jumps = 0, good = points[0]; if (!good) return { m, jumps }; for (const p of points.slice(1)) { const s = Math.max(1, p.t - good.t), d = gap(good.at, p.at); if (d / s > CABS.gps.fastest_mps) { jumps++; continue; } m += s <= CABS.gps.missing_s ? d : this.way(good.at, p.at)?.m ?? d; good = p; } return { m, jumps };
  }

  // ---- people around the ride
  /** Family sees the arrival from the cloud, also when the rider's phone is dead. */
  watch(id: string, who: string, by: string): CbRes { const r = this.rides.get(id); if (!r || by !== r.customer) return cbNo("not_allowed"); r.watch.push(who); return { ok: true }; }
  sees(id: string, who: string): { state: CbRide["state"]; arrives: number | null; share: number } | null { const r = this.rides.get(id); if (!r || !(r.watch.includes(who) || who === r.customer)) return null; const s = r.started === null ? 0 : r.ended !== null ? 100 : Math.min(95, Math.floor(((this.now() - r.started) * 20) / Math.max(1, r.price.s)) * 5); return { state: r.state, arrives: r.started === null ? (r.arrives ?? 0) + r.price.s || null : r.ended ?? r.started + r.price.s, share: s }; }
  /** A quiet call for help. The right people see the place now; the driver's screen stays as it is. */
  quietHelp(id: string, who: string, place: () => string): CbRes & { told?: { to: string; place: string }[]; driver_shows: null } { const r = this.rides.get(id); if (!r || who !== r.customer || r.state !== "on_way") return { ...cbNo("state"), driver_shows: null }; const at = place(), to = ["safety_desk", ...r.watch]; this.help.push({ ride: id, t: this.now(), told: to }); return { ok: true, told: to.map((x) => ({ to: x, place: at })), driver_shows: null }; }
  /** Booked for somebody else: they hear or read who comes, and the driver gets the right door. */
  tell(id: string): { to: string; by: "voice" | "text" | "app"; name: string; plate: string; min: number }[] { const r = this.rides.get(id), d = r?.driver ? this.drivers.get(r.driver) : null; if (!r || !d) return []; const min = Math.max(0, Math.ceil((r.arrives! - this.now()) / 60)), me = { to: r.customer, by: "app" as const, name: d.name, plate: d.plate, min }; return r.ask.rider ? [{ ...me, to: r.ask.rider.who, by: r.ask.rider.tell }, me] : [me]; }

  // ---- cash without change
  /** The note was too big. What was not given back is the rider's, and comes off the next ride. */
  cash(id: string, given: number, back: number): CbRes & { kept?: number } { const r = this.rides.get(id); if (!r || r.state !== "done" || r.steps.some((x) => x.what === "cash")) return cbNo("state"); const due = r.price.total - r.credit, kept = given - due - back; if (given < due || back < 0 || kept < 0) return cbNo("not_whole"); if (kept) this.credits.set(r.customer, (this.credits.get(r.customer) ?? 0) + kept); this.step(r, "cash", r.driver!); return { ok: true, kept }; }
  // ---- after the ride: something left in the car, and something that was not right
  private over(id: string, who: string): CbRide | null { const r = this.rides.get(id); return r && who === r.customer && r.state === "done" && this.now() - r.ended! <= CABS.after.days * 86400 ? r : null; }
  /** What bringing it back costs and how long the way is. */
  wayBack(r: CbRide, what: string): { pays: number; s: number } { const w = this.way(r.ask.to, r.ask.from) ?? r.price, f = r.price.fare; return { pays: what === "medicine" ? 0 : Math.max(f.least, f.base + Math.round((f.km * w.m) / 1000) + Math.round((f.minute * w.s) / 60)), s: w.s }; }
  /** Something stayed in the car. Bringing it back costs the way back at this ride's own prices; medicine costs nothing. */
  lose(id: string, what: string, who: string): CbRes & { pays?: number } {
    const r = this.over(id, who); if (!(CABS.left_behind as readonly string[]).includes(what)) return cbNo("none"); if (!r || (r.lost && ["asked", "found", "coming"].includes(r.lost.state))) return cbNo("state");
    const { pays } = this.wayBack(r, what); r.lost = { what, t: this.now(), state: "asked", pays }; return { ok: true, pays };
  }
  lostSeen(id: string, found: boolean, by: string): CbRes { const r = this.rides.get(id); if (r?.lost?.state !== "asked") return cbNo("state"); r.lost.state = found ? "found" : "gone"; this.step(r, found ? "lost_found" : "lost_gone", by); return { ok: true }; }
  /** The rider says yes to the price of bringing it back. Only then does anybody drive. */
  bring(id: string, who: string): CbRes & { pays?: number } { const r = this.rides.get(id); if (!r || who !== r.customer || r.lost?.state !== "found") return cbNo("state"); r.lost.state = "coming"; r.extra = (r.extra ?? 0) + r.lost.pays; return { ok: true, pays: r.lost.pays }; }
  lostBack(id: string, by: string): CbRes { const r = this.rides.get(id); if (r?.lost?.state !== "coming") return cbNo("state"); r.lost.state = "back"; this.step(r, "lost_back", by); return { ok: true }; }
  /** What was not right. What the ride itself can answer is answered at once; the rest is for a person at the business. */
  say(id: string, what: string, who: string): CbRes & { open?: boolean; late_min?: number | null } {
    const r = this.over(id, who); if (!(CABS.after.says as readonly string[]).includes(what)) return cbNo("none"); if (!r || r.said?.state === "open") return cbNo("state"); const here = r.steps.find((s) => s.what === "at_door")?.t, n = what === "came_late" && here !== undefined && r.arrives !== null ? Math.max(0, here - r.arrives) : null;
    if (n !== null && n <= CABS.after.late_over_s) return { ok: true, open: false, late_min: Math.round(n / 60) }; r.said = { what, t: this.now(), state: "open", less: 0, late_min: n === null ? null : Math.round(n / 60) }; return { ok: true, open: true, late_min: r.said.late_min };
  }
  /** A manager's answer, with money back when it was the business's fault: never more than the ride cost. */
  answered(id: string, less: number, by: string): CbRes { const r = this.rides.get(id); if (!this.may(by, "set_up")) return cbNo("not_allowed"); if (r?.said?.state !== "open") return cbNo("state"); if (!Number.isSafeInteger(less) || less < 0 || less > r.price.total - r.credit - (r.less ?? 0)) return cbNo("not_whole"); r.said.state = "answered"; r.said.less = less; r.less = (r.less ?? 0) + less; this.step(r, "answered", by); return { ok: true }; }
  useCredit(id: string): number { const r = this.rides.get(id)!, have = this.credits.get(r.customer) ?? 0, use = Math.min(have, r.price.total); r.credit = use; this.credits.set(r.customer, have - use); return r.price.total - use; }

  // ---- no network: basic phones and the keeper of a rank
  /** Drivers in the order they came to the rank, riders in the order they called. Everything joins later, each once. */
  rank(list: readonly { key: string; t: number; what: "driver" | "rider"; who: string; ask?: CbAsk }[]): { pairs: { rider: string; driver: string }[]; waiting: string[]; again: number } { const free: string[] = [], wait: { who: string; ask: CbAsk; key: string }[] = [], pairs: { rider: string; driver: string }[] = []; let again = 0; for (const e of [...list].sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : 1))) { if (this.keys.has(`rank:${e.key}`)) { again++; continue; } this.keys.set(`rank:${e.key}`, "1"); if (e.what === "driver") { if (this.can(e.who).ok) free.push(e.who); } else wait.push({ who: e.who, ask: e.ask!, key: e.key }); for (const w of [...wait]) { const i = free.findIndex((d) => this.fits(this.drivers.get(d)!, w.ask)); if (i < 0) continue; const d = free.splice(i, 1)[0]!; wait.splice(wait.indexOf(w), 1); pairs.push({ rider: w.who, driver: d }); const p = this.price(w.ask); if (p) { const id = this.next("r"); this.rides.set(id, { id, key: w.key, customer: w.who, ask: w.ask, price: p, asked: e.t, driver: d, arrives: e.t, state: "accepted", started: null, ended: null, next: null, steps: [{ t: e.t, what: "rank", by: d }], credit: 0, watch: [], source: "rank", hold: null }); } } } return { pairs, waiting: wait.map((w) => w.who), again }; }
}
