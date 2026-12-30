/** Buses, coaches, trains and boats that run a line with stops, in LynkBooking (section 8; blueprint 64.12.12; catalog/lines.v1.json): seats sold by the
 *  stretch, fares, holds, tickets, the door, passes, a changed vehicle, a closed stop and a missed connection. It works alone; what happens after the
 *  trip is in ts/src/lineops.ts. A traveller is only a reference here. Money is whole minor units. */
import { BOOKINGS } from "./bookings.generated.js";
import { bkAt, bkDate, bkShare, bkWeekday } from "./booklive.js";
import type { BkRule } from "./booklive.js";
import { LINES } from "./lines.generated.js";

export type LnRes = { ok: boolean; why?: string; id?: string };
export type LnAge = "baby" | "child" | "adult" | "senior";
export interface LnStop { name: string; /** Minutes after the start when it leaves here. */ min: number; zone: string; country?: string; km?: number }
/** What the operator promises and asks, shown before paying. */
export interface LnRules {
  cancel: BkRule; late_bp: number; /** What a traveller gets on top when the operator changes their trip. */ moved_bp: number; ages: Partial<Record<LnAge, number>>; /** A share off for booking this many days before. */ early: { days: number; bp: number } | null;
  seasons: readonly { from: string; to: string; bp: number }[]; weekdays: Partial<Record<number, number>>; codes: Readonly<Record<string, number>>; /** The price by how full the trip is, inside the operator's own least and most. */ full?: { steps: readonly { from_bp: number; bp: number }[]; least_bp: number; most_bp: number }; /** A car and a truck for each half metre, a motorbike once. */ cars?: Partial<Record<LnCarKind, number>> | null; /** Also sold together with other companies' lines. */ joined?: boolean; /** The kinds of ticket beside the usual one, as a share less or more; null: not sold. And what the vehicles have. */ later?: boolean; kinds?: Record<LnKind, number | null>; facts?: readonly string[]; /** Grams of carbon for one person on the whole line, as the company itself says. */ co2?: number | null; /** A bed and a dinner, for each person. */ bed?: number | null; meal?: number | null; /** So many trips for the price of fewer. */ pass?: { trips: number; pays: number } | null; women: "law" | "choice"; per_person: number | null; drive_max_min: number;
  bags: { free: number; free_kg: number; price: Partial<Record<LnBagKind, number>>; most_kg: Partial<Record<LnBagKind, number>>; lost_most: number };
}
export type LnKind = keyof typeof LINES.offer.kinds;
export interface LnTo { trip: string; from: number; to: number }
export type LnBagKind = (typeof LINES.bags.kinds)[number];
export interface LnRoute { id: string; /** Bus, train or ferry, as people look for it. */ svc?: "bus" | "train" | "ferry"; name: string; company: string; currency: string; stops: LnStop[]; rules: LnRules; /** The price up to each stop, from a moment on. A price already shown stays. */ fares: { from: number; upto: readonly number[] }[]; /** The papers each nationality needs, for a line over a border. */ papers: Readonly<Record<string, readonly string[]>> | null }
export interface LnSeat { no: string; kind: (typeof LINES.seat_kinds)[number]; add: number }
const LN_ADDS = ["car", "bed", "meal"] as const;                                  // what comes with a ticket, goes along with it and is paid back with it
/** What did not come along to another trip. */ export interface LnLost { car_off?: boolean; less?: boolean }
export interface LnDeck { cm: number; kg: number }
export type LnBed = "family" | "women" | "any";
export interface LnParty { ref: string; kind: LnBed; n: number }
export type LnCarKind = keyof typeof LINES.boat.deck;
export interface LnCar { kind: LnCarKind; cm: number; kg: number; price: number }
export interface LnVehicle { id: string; name: string; owner: string; seats: LnSeat[]; lift: boolean; hold_kg: number; /** Cabins for the night. */ cabins?: number; /** Room for vehicles on a ferry. */ deck?: LnDeck | null }
export interface LnTrip { id: string; route: string; vehicle: string; driver: string; start: number; state: "planned" | "cancelled" | "joined"; closed: Set<number>; /** How late it runs now, in seconds. */ late_s: number; left: Map<number, number>; /** Trips of a company with one number and one time are the parts of one train. */ number?: string }
export interface LnPerson { who: string; age: number; lap?: boolean; woman?: boolean; chair?: boolean; seat?: string; nation?: string; papers?: readonly string[] }
export interface LnTicket { /** A bed in a cabin, and a dinner. */ bed?: { kind: LnBed; price: number } | null; meal?: { price: number } | null; /** The vehicle this person brings on a ferry. */ car?: LnCar | null; /** Given to somebody else: their name. */ given?: string; /** What a trip on a pass is worth; its own price is 0. */ worth?: number;
  id: string; order: string; trip: string; from: number; to: number; seat: string | null; who: string; age: LnAge; woman: boolean; chair: boolean; nation: string; price: number; state: (typeof LINES.states.ticket)[number]; digest: string; seen: number | null; seen_by: string | null; pass: string | null; moved: string | null; fee: number; /** Without a seat since the vehicle changed: this person still chooses. */ off?: boolean;
}
export interface LnOrder { /** A part of a journey with several companies that is not paid in every part yet, and the journey. */ waits?: boolean; way?: string; /** The kind of ticket when it is not the usual one, its share, and the card it was bought with. */ kind?: LnKind; kind_bp?: number; code?: string; /** A dearer trip that waits for its money. */ want?: { to: LnTo; now: number }; /** The journey of the full page it belongs to (services/line_trips.py), and the stars of who travelled. */ trip_of?: string; review?: { stars: number; t: number; words: string; reply: string } | null; /** Booked with a pass for many trips: nothing to pay, and in time the trip goes back on the pass. */ pass?: boolean | string; id: string; key: string; company: string; customer: string; payer: string; source: "lynkbooking" | "own_link" | "front_desk" | "agent"; tickets: string[]; total: number; currency: string; rule: BkRule; free_until: number | null; late_bp: number; state: (typeof LINES.states.order)[number]; until: number; made: number; paid: { amount: number; ref: string }[]; back: { amount: number; ref: string }[]; owed_back: number; extra: number }
/** What the cloud hands a desk or a page. `taken`: stretches of seats somebody else has, never whose. */
export interface LnWhole { routes: LnRoute[]; vehicles: LnVehicle[]; trips: (Omit<LnTrip, "closed" | "left"> & { closed: number[]; left?: Record<string, number> })[]; tickets: LnTicket[]; orders: LnOrder[]; resume?: Record<string, number>; linked?: Record<string, string>; passes?: LnPass[]; /** Deck that vehicles of others take, never whose. */ decks?: Record<string, { from: number; to: number; cm: number; kg: number }[]>; beds?: Record<string, LnParty[]>; taken?: Record<string, Record<string, [number, number][]>> }
export interface LnPass { id: string; /** What the live bookings keep of a pass: where it is good and what it cost. */ company?: string; svc?: string; from?: string; to?: string; holder: string; left: number; trips: number; price: number; uses: { trip: string; who: string; t: number }[]; /** Uses made without a network after the last trip was gone. */ over: { trip: string; who: string; t: number }[] }
export interface LnDoors { code: () => string; digest: (code: string) => string }
/** One look at a ticket at the door, also from a phone without a network. */
export interface LnLook { digest: string; trip: string; stop: number; by: string; t: number }

const lnNo = <X extends object = object>(why: string, x?: X): LnRes & Partial<X> => ({ ok: false, why, ...(x ?? {}) }) as LnRes & Partial<X>, lnWhole = (n: number, least = 0): boolean => Number.isSafeInteger(n) && n >= least;
/** Shares of a price that meet, multiplied exactly and rounded once, half up: the same on every device. */
export function lnShares(amount: number, bps: readonly number[]): number { let n = BigInt(amount), d = 1n; for (const b of bps) { n *= BigInt(b); d *= 10000n; } return Number((n * 2n + d) / (2n * d)); }
export const lnAge = (age: number): LnAge => (age < LINES.ages.lap_under ? "baby" : age < LINES.ages.child_under ? "child" : age >= LINES.ages.senior_from ? "senior" : "adult");

export class LiveLine {
  routes = new Map<string, LnRoute>(); vehicles = new Map<string, LnVehicle>(); trips = new Map<string, LnTrip>(); tickets = new Map<string, LnTicket>(); orders = new Map<string, LnOrder>(); passes = new Map<string, LnPass>();
  log: { t: number; what: string; id: string; by: string }[] = []; private on = new Map<string, Map<string, LnTicket[]>>(); private keys = new Map<string, string>(); private codes = new Map<string, string>(); private linked = new Map<string, string>(); private held = new Set<string>(); private by_trip = new Map<string, LnTicket[]>(); private by_customer = new Map<string, LnOrder[]>(); /** Where someone waits who was already on the way. */ private resume = new Map<string, number>(); private n = 0;
  constructor(public people: { id: string; role: string }[], public now: () => number, private d: LnDoors) {}
  id(p: string): string { return `${p}${++this.n}`; }
  /** The next number. A desk has its own block of them. */
  get number(): number { return this.n; } set number(n: number) { this.n = n; }
  may(who: string, what: keyof typeof LINES.roles): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && (LINES.roles[what] as readonly string[]).includes(r); }
  note(what: string, id: string, by: string): void { this.log.push({ t: this.now(), what, id, by }); }

  // ---- what the operator sets up
  addRoute(r: Omit<LnRoute, "id">, by: string): LnRes {
    if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (r.stops.length < 2 || r.stops.some((s, i) => i > 0 && s.min <= r.stops[i - 1]!.min)) return lnNo("stops"); if (!r.fares.length || r.fares.some((f) => !this.fareOk(r.stops.length, f.upto))) return lnNo("fare");
    const id = this.id("rt"); this.routes.set(id, { ...r, id, fares: [...r.fares].sort((a, b) => a.from - b.from) }); return { ok: true, id };
  }
  private fareOk(n: number, upto: readonly number[]): boolean { return upto.length === n && upto[0] === 0 && upto.every((x, i) => lnWhole(x) && (!i || x >= upto[i - 1]!)); }
  /** New fares from a moment on. Tickets sold and holds still running keep the price they were shown. */
  setFares(route: string, from: number, upto: readonly number[], by: string): LnRes { const r = this.routes.get(route); if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!r || !this.fareOk(r.stops.length, upto) || from < this.now()) return lnNo("fare"); r.fares = [...r.fares.filter((f) => f.from !== from), { from, upto: [...upto] }].sort((a, b) => a.from - b.from); return { ok: true }; }
  /** This line is also sold together with other companies' lines, as one journey. Who comes too late because of the first company gets a free seat on this line's next trip. */
  /** The kinds of ticket this line sells beside the usual one, and what its vehicles have. */
  setOffer(route: string, x: { kinds: Record<LnKind, number | null>; facts: readonly string[]; /** Codes of the company, in capitals: how much less. Left out: they stay. */ codes?: Readonly<Record<string, number>>; co2?: number | null; /** Nothing today: paid two days before free cancelling ends. Left out: it stays. */ later?: boolean }, by: string): LnRes { const r = this.routes.get(route), K = LINES.offer.kinds; if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!r) return lnNo("no_route"); if ((Object.keys(K) as LnKind[]).some((k) => { const n = x.kinds[k]; return n === undefined || (n !== null && !(Number.isSafeInteger(n) && n >= K[k][0]! && n <= K[k][1]!)); })) return lnNo("not_whole"); if (new Set(x.facts).size !== x.facts.length || x.facts.some((f) => !(LINES.offer.facts as readonly string[]).includes(f))) return lnNo("facts"); if (x.codes && Object.entries(x.codes).some(([c, n]) => !/^[A-Z0-9]{3,20}$/.test(c) || !Number.isSafeInteger(n) || n < 1 || n > 10_000)) return lnNo("code"); if (x.co2 != null && !(Number.isSafeInteger(x.co2) && x.co2 >= 1 && x.co2 <= 1_000_000)) return lnNo("not_whole"); if (x.later !== undefined) r.rules = { ...r.rules, later: x.later }; if (x.co2 !== undefined) r.rules = { ...r.rules, co2: x.co2 }; if (x.codes) r.rules = { ...r.rules, codes: { ...Object.fromEntries(Object.entries(r.rules.codes).filter(([c]) => c !== c.toUpperCase())), ...x.codes } }; r.rules = { ...r.rules, kinds: { ...x.kinds }, facts: [...x.facts] }; return { ok: true }; }
  setJoined(route: string, on: boolean, by: string): LnRes { const r = this.routes.get(route); if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!r) return lnNo("no_route"); r.rules = { ...r.rules, joined: on }; return { ok: true }; }
  /** Every part of a journey with several companies is paid now: this part is booked too. */
  /** A part of a journey that is paid later: booked now, without money. */
  promise(order: string): LnRes { this.sweep(); const o = this.orders.get(order); if (!o || o.state !== "held" || o.paid.length) return lnNo("state"); o.waits = false; this.confirm(o); return { ok: true }; }
  goes(order: string): LnRes & { codes?: Record<string, string> } { const o = this.orders.get(order); if (!o?.waits) return lnNo("state"); o.waits = false; return o.state === "held" && this.paidIn(o) >= o.total ? { ok: true, codes: this.confirm(o) } : lnNo("hold_over"); }
  /** A pass for many trips on this line: so many trips for the price of fewer; 0 trips: no pass any more. Passes sold before stay good. */
  setPass(route: string, trips: number, pays: number, by: string): LnRes { const r = this.routes.get(route); if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!r) return lnNo("no_route"); if (trips !== 0 && (!lnWhole(trips, 2) || trips > 100 || !lnWhole(pays, 1) || pays >= trips)) return lnNo("not_whole"); r.rules = { ...r.rules, pass: trips ? { trips, pays } : null }; return { ok: true }; }
  addVehicle(v: Omit<LnVehicle, "id">, by: string): LnRes { if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!v.seats.length || new Set(v.seats.map((s) => s.no)).size !== v.seats.length) return lnNo("seats"); if (!v.lift && v.seats.some((s) => s.kind === "wheelchair")) return lnNo("no_lift"); const id = this.id("ve"); this.vehicles.set(id, { ...v, id }); return { ok: true, id }; }
  /** Other seats in the same vehicle: only after a real change to it, with what was changed, and never while somebody on a coming trip would lose their seat. */
  refit(id: string, seats: LnSeat[], lift: boolean, why: string, by: string): LnRes & { who?: string } {
    const v = this.vehicles.get(id); if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!v) return lnNo("no_route"); if (!why.trim()) return lnNo("reason"); if (!seats.length || new Set(seats.map((s) => s.no)).size !== seats.length) return lnNo("seats"); if (!lift && seats.some((s) => s.kind === "wheelchair")) return lnNo("no_lift");
    const by_no = new Map(seats.map((s) => [s.no, s])), who = [...this.trips.values()].filter((t) => t.vehicle === id && t.state === "planned" && this.end(t) > this.now()).flatMap((t) => (this.by_trip.get(t.id) ?? []).filter((x) => x.seat && x.state !== "cancelled" && x.state !== "moved" && this.orders.get(x.order)!.state !== "released").filter((x) => { const s = by_no.get(x.seat!); return !s || this.seatNo(t, s, x) !== null; }).map((x) => x.id)); if (who.length) return lnNo("lose", { who: who.join(",") });
    v.seats = [...seats]; v.lift = lift; this.note("refit", id, by); return { ok: true, id };
  }
  addTrip(x: { route: string; vehicle: string; driver: string; date: string; minute: number; number?: string }, by: string): LnRes {
    const r = this.routes.get(x.route); if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!r || !this.vehicles.has(x.vehicle)) return lnNo("no_route"); const start = bkAt(x.date, x.minute, r.stops[0]!.zone), id = this.id("tr"), t: LnTrip = { id, route: r.id, vehicle: x.vehicle, driver: x.driver, start, state: "planned", closed: new Set(), late_s: 0, left: new Map(), ...(x.number?.trim() ? { number: x.number.trim().slice(0, 8) } : {}) };
    const end = start + r.stops.at(-1)!.min * 60; for (const o of this.trips.values()) if (o.vehicle === x.vehicle && o.state === "planned" && o.start < end && this.end(o) > start) return lnNo("vehicle_busy"); if (this.wheel(x.driver, x.date, t) > r.rules.drive_max_min) return lnNo("driver_hours");
    this.trips.set(id, t); this.on.set(id, new Map()); return { ok: true, id };
  }
  /** The other parts of a train that divides, with the last stop they share. */
  parts(trip: string): { trip: string; stop: number }[] { const t = this.trips.get(trip)!, mine = this.route(t), out: { trip: string; stop: number }[] = []; if (t.number) for (const o of this.trips.values()) { const r = this.route(o); if (o.id === trip || o.number !== t.number || o.start !== t.start || o.state !== "planned" || r.company !== mine.company) continue; let n = 0; while (r.stops[n] && r.stops[n]!.name === mine.stops[n]?.name) n++; if (n) out.push({ trip: o.id, stop: n - 1 }); } return out; }
  route(trip: LnTrip): LnRoute { return this.routes.get(trip.route)!; }
  end(t: LnTrip): number { return t.start + this.route(t).stops.at(-1)!.min * 60; }
  /** When it leaves a stop, as planned; `true` with how late it runs now. */
  at(trip: string, stop: number, real = false): number { const t = this.trips.get(trip)!; return t.start + this.route(t).stops[stop]!.min * 60 + (real ? t.late_s : 0); }
  /** Minutes at the wheel for a driver on one day, with one more trip. */
  wheel(driver: string, date: string, more?: LnTrip, but = ""): number { const seen = new Map<string, number>(); /* the parts of one train are driven once */ for (const t of [...this.trips.values(), ...(more ? [more] : [])]) if (t.driver === driver && t.id !== but && t.state === "planned" && bkDate(t.start, this.route(t).stops[0]!.zone) === date) { const k = t.number ? `${t.number}|${t.start}` : t.id; seen.set(k, Math.max(seen.get(k) ?? 0, this.route(t).stops.at(-1)!.min)); } return [...seen.values()].reduce((n, x) => n + x, 0); }

  // ---- seats by the stretch
  private live(t: LnTicket): boolean { return t.state === "live" || t.state === "boarded"; }
  onSeat(trip: string, seat: string): LnTicket[] { return this.on.get(trip)?.get(seat) ?? []; }
  seatFree(trip: string, seat: string, from: number, to: number, but: ReadonlySet<string> = new Set()): boolean { return this.onSeat(trip, seat).every((x) => but.has(x.id) || x.to <= from || x.from >= to); }
  /** The empty stops around a stretch on a seat: the fewer, the better it fits. */
  private around(trip: string, seat: string, from: number, to: number, last: number): number { let a = 0, z = last; for (const x of this.onSeat(trip, seat)) { if (x.to <= from) a = Math.max(a, x.to); if (x.from >= to) z = Math.min(z, x.from); } return from - a + (z - to); }
  /** Why this person may not have this seat, or null. */
  seatNo(trip: LnTrip, s: LnSeat, p: { woman?: boolean; chair?: boolean }): string | null {
    if (s.kind === "wheelchair") return p.chair ? null : "wheelchair"; if (p.chair) return "needs_place";
    if (s.kind === "women" && !p.woman) return this.route(trip).rules.women === "choice" && this.now() >= trip.start - LINES.women.release_min * 60 ? null : "women"; return null;
  }
  free(trip: string, from: number, to: number, p: { woman?: boolean; chair?: boolean } = {}, taken: ReadonlySet<string> = new Set()): LnSeat[] {
    const t = this.trips.get(trip)!, last = this.route(t).stops.length - 1; return this.vehicles.get(t.vehicle)!.seats.filter((s) => !taken.has(s.no) && this.seatNo(t, s, p) === null && this.seatFree(trip, s.no, from, to)).map((s) => ({ s, w: this.around(trip, s.no, from, to, last), k: s.kind === "normal" ? 1 : 0 })).sort((a, b) => a.k - b.k || a.s.add - b.s.add || a.w - b.w).map((x) => x.s);
  }
  private sit(t: LnTicket): void { if (!t.seat) return; const m = this.on.get(t.trip)!, l = m.get(t.seat); if (l) l.push(t); else m.set(t.seat, [t]); }
  private rise(t: LnTicket): void { if (!t.seat) return; const m = this.on.get(t.trip)!; m.set(t.seat, (m.get(t.seat) ?? []).filter((x) => x !== t)); }
  /** Everyone with a place on a trip, first the ones who booked first. */
  private add(t: LnTicket): void { this.tickets.set(t.id, t); const l = this.by_trip.get(t.trip); if (l) l.push(t); else this.by_trip.set(t.trip, [t]); this.sit(t); }
  aboard(trip: string): LnTicket[] { return (this.by_trip.get(trip) ?? []).filter((t) => this.live(t) && this.orders.get(t.order)!.state === "confirmed").sort((a, b) => this.orders.get(a.order)!.made - this.orders.get(b.order)!.made || Number(a.id.slice(2)) - Number(b.id.slice(2))); }

  // ---- the price
  price(trip: string, from: number, to: number, p: { age: number; lap?: boolean }, add: number, code = "", t = this.now()): { base: number; shares: { what: string; bp: number }[]; total: number } {
    const x = this.trips.get(trip)!, r = this.route(x), f = r.fares.filter((y) => y.from <= t).at(-1) ?? r.fares[0]!, date = bkDate(this.at(trip, from), r.stops[from]!.zone), base = f.upto[to]! - f.upto[from]! + (p.lap ? 0 : add), shares: { what: string; bp: number }[] = [];
    const share = (what: string, bp: number | undefined): void => { if (bp !== undefined && bp !== 10000) shares.push({ what, bp }); };
    share("season", r.rules.seasons.find((s) => s.from <= date && date <= s.to)?.bp); share("day", r.rules.weekdays[bkWeekday(date)]); share("age", r.rules.ages[lnAge(p.age)]);
    if (r.rules.early && this.at(trip, from) - t >= r.rules.early.days * 86_400) share("early", 10000 - r.rules.early.bp); const c = r.rules.codes[code]; if (c !== undefined) share("code", 10000 - c); if (r.rules.full) share("full", this.fullShare(trip, r.rules.full, t)); return { base, shares, total: lnShares(base, shares.map((s) => s.bp)) };
  }
  /** How full a trip is on its fullest part, in hundredths of a percent. */
  fullness(trip: string): number { const t = this.trips.get(trip)!, n = this.route(t).stops.length - 1, all = this.vehicles.get(t.vehicle)!.seats.length, part = new Array<number>(n).fill(0); for (const l of this.on.get(trip)!.values()) for (const k of l) for (let i = k.from; i < k.to; i++) part[i]! += 1; return Math.floor((Math.max(0, ...part) * 10000) / all); }
  private seen_full = new Map<string, { t: number; bp: number }>();
  /** What was true at the start of a second holds for that whole second. */
  private fullShare(trip: string, f: NonNullable<LnRules["full"]>, t: number): number { let x = this.seen_full.get(trip); if (!x || x.t < t) { x = { t, bp: this.fullness(trip) }; this.seen_full.set(trip, x); } const bp = f.steps.filter((s) => s.from_bp <= x.bp).at(-1)?.bp ?? 10000; return Math.min(f.most_bp, Math.max(f.least_bp, bp)); }
  /** Another seat on the same trip, or none any more. */
  reseat(ticket: string, seat: string | null, by: string): LnRes { const t = this.tickets.get(ticket); if (!t || !this.may(by, "crew") || !this.live(t)) return lnNo("state"); if (seat && !this.seatFree(t.trip, seat, t.from, t.to, new Set([t.id]))) return lnNo("taken"); this.rise(t); t.seat = seat; this.sit(t); this.note("reseat", ticket, by); return { ok: true }; }
  /** The papers someone still lacks for a line over a border: named before anyone pays. */
  papersMissing(trip: string, from: number, to: number, p: LnPerson): string[] { const r = this.route(this.trips.get(trip)!); if (!r.papers || r.stops.slice(from, to + 1).every((s) => s.country === r.stops[from]!.country)) return []; if (!p.nation) return ["nation"]; const need = r.papers[p.nation] ?? r.papers["*"] ?? []; return need.filter((n) => !(p.papers ?? []).includes(n)); }

  // ---- holding, paying, being booked
  /** Everyone of a booking gets a seat, or nobody. The same key again gives the same booking: a lost network never makes two. */
  hold(trip: string, from: number, to: number, people: readonly LnPerson[], x: { customer: string; payer?: string; key: string; source: LnOrder["source"]; code?: string; t?: number; kind?: LnKind | "" }): LnRes & { total?: number; who?: string; missing?: string[] } {
    const again = this.keys.get(x.key); if (again) return { ok: true, id: again, total: this.orders.get(again)!.total }; this.sweep(); const t = this.trips.get(trip), r = t && this.route(t); if (!t || !r || t.state !== "planned") return lnNo("no_trip"); if (!(from >= 0 && to > from && to < r.stops.length)) return lnNo("stops"); if (t.closed.has(from) || t.closed.has(to)) return lnNo("stop_closed"); if (this.now() > this.at(trip, from, true)) return lnNo("past"); if (!people.length) return lnNo("people"); const bp = x.kind ? r.rules.kinds?.[x.kind] ?? null : 0; if (bp === null) return lnNo("kind");
    if (r.rules.per_person !== null) { let had = 0; for (const o of this.by_customer.get(x.customer) ?? []) if (o.state !== "released") had += o.tickets.filter((k) => { const y = this.tickets.get(k)!; return y.trip === trip && this.live(y) && y.seat; }).length; if (had + people.filter((p) => !p.lap).length > r.rules.per_person) return lnNo("too_many"); }
    if (people.filter((p) => p.lap).length > people.filter((p) => lnAge(p.age) === "adult" || lnAge(p.age) === "senior").length || people.some((p) => p.lap && p.age >= LINES.ages.lap_under)) return lnNo("lap");
    for (const p of people) { const missing = this.papersMissing(trip, from, to, p); if (missing.length) return lnNo("papers", { who: p.who, missing }); }
    const taken = new Set<string>(), got: { p: LnPerson; seat: LnSeat | null }[] = []; for (const p of [...people].sort((a, b) => Number(!!b.seat) - Number(!!a.seat) || Number(!!b.chair) - Number(!!a.chair))) {
      if (p.lap) { got.push({ p, seat: null }); continue; } let seat: LnSeat | undefined; if (p.seat) { seat = this.vehicles.get(t.vehicle)!.seats.find((s) => s.no === p.seat); if (!seat || taken.has(p.seat) || !this.seatFree(trip, p.seat, from, to)) return lnNo("taken", { who: p.who }); const why = this.seatNo(t, seat, p); if (why) return lnNo(why, { who: p.who }); } else seat = this.free(trip, from, to, p, taken)[0];
      if (!seat) return lnNo(p.chair ? "needs_place" : "full", { who: p.who }); taken.add(seat.no); got.push({ p, seat });
    }
    const id = this.id("or"), made = x.t ?? this.now(), tickets: string[] = []; let total = 0; for (const g of got) { const k = this.id("tk"), full = this.price(trip, from, to, g.p, g.seat?.add ?? 0, x.code, made).total, price = bp ? bkShare(full, 10_000 + bp) : full, tk: LnTicket = { id: k, order: id, trip, from, to, seat: g.seat?.no ?? null, who: g.p.who, age: lnAge(g.p.age), woman: !!g.p.woman, chair: !!g.p.chair, nation: g.p.nation ?? "", price, state: "live", digest: "", seen: null, seen_by: null, pass: null, moved: null, fee: 0 }; this.add(tk); tickets.push(k); total += price; }
    const until = BOOKINGS.cancel[r.rules.cancel].free_until_s, o: LnOrder = { id, key: x.key, company: r.company, customer: x.customer, payer: x.payer ?? x.customer, source: x.source, tickets, total, currency: r.currency, rule: r.rules.cancel, free_until: until === null ? null : this.at(trip, from) - until, late_bp: r.rules.cancel === "fixed" ? 10000 : r.rules.late_bp, state: "held", until: this.now() + BOOKINGS.hold.pay_s, made, paid: [], back: [], owed_back: 0, extra: 0, ...(x.kind ? { kind: x.kind, kind_bp: bp, free_until: x.kind === "low" ? null : this.at(trip, from), late_bp: 10000 } : {}), ...(x.code && Object.hasOwn(r.rules.codes, x.code) ? { code: x.code } : {}) }; this.orders.set(id, o); const own = this.by_customer.get(o.customer); if (own) own.push(o); else this.by_customer.set(o.customer, [o]); this.held.add(id); this.keys.set(x.key, id); return { ok: true, id, total };
  }
  paidIn(o: LnOrder): number { return o.paid.reduce((n, p) => n + p.amount, 0); }
  private givenBack(o: LnOrder): number { return o.back.reduce((n, p) => n + p.amount, 0); }
  /** What the order should cost now: the tickets still used, the fees kept, and extras such as luggage. */
  due(o: LnOrder): number { return o.tickets.reduce((n, k) => { const t = this.tickets.get(k)!; return n + (t.state === "cancelled" ? t.fee : t.moved ? 0 : t.price); }, 0) + o.extra; }
  settle(o: LnOrder): number { return (o.owed_back = Math.max(0, this.paidIn(o) - this.givenBack(o) - (o.state === "released" ? 0 : this.due(o)))); }
  private confirm(o: LnOrder): Record<string, string> { o.state = "confirmed"; this.held.delete(o.id); const out: Record<string, string> = {}; for (const k of o.tickets) out[k] = this.newCode(this.tickets.get(k)!); return out; }
  newCode(t: LnTicket): string { if (t.digest) this.codes.delete(t.digest); const c = this.d.code(); t.digest = this.d.digest(c); this.codes.set(t.digest, t.id); return c; }
  /** Only the provider's answer, written by the cloud, or cash taken by the desk or an agent. The same answer twice changes nothing. */
  paid(order: string, amount: number, ref: string): LnRes & { codes?: Record<string, string>; owed_back?: number } {
    const o = this.orders.get(order); if (!o || !ref) return lnNo("no_order"); if (o.paid.some((p) => p.ref === ref)) return { ok: true, id: order }; if (!lnWhole(amount, 1)) return lnNo("not_whole"); this.sweep(); o.paid.push({ amount, ref });
    if (o.state === "released") { this.settle(o); return lnNo("hold_over", { owed_back: o.owed_back }); } if (o.state === "held" && !o.waits && this.paidIn(o) >= o.total) { const codes = this.confirm(o); this.settle(o); return { ok: true, id: order, codes }; } if (o.want) { const w = o.want; delete o.want; const y = this.change(order, w.to, true); if (y.ok && y.now === w.now) this.change(order, w.to); } this.settle(o); return { ok: true, id: order };
  }
  /** Paid by a contract, a pass or later at the desk: the operator agreed, so it is booked. */
  agree(order: string, by: string): LnRes & { codes?: Record<string, string> } { const o = this.orders.get(order); if (!this.may(by, "desk")) return lnNo("not_allowed"); this.sweep(); if (!o || o.state !== "held") return lnNo("hold_over"); return { ok: true, id: order, codes: this.confirm(o) }; }
  refunded(order: string, amount: number, ref: string): LnRes { const o = this.orders.get(order); if (!o || !lnWhole(amount, 1)) return lnNo("not_whole"); if (o.back.some((b) => b.ref === ref)) return { ok: true }; if (amount > o.owed_back) return lnNo("too_much"); o.back.push({ amount, ref }); this.settle(o); return { ok: true }; }
  /** Holds that ended free their seats. */
  sweep(): string[] { const out: string[] = []; for (const id of this.held) { const o = this.orders.get(id)!; if (o.until > this.now()) continue; o.state = "released"; this.held.delete(id); for (const k of o.tickets) this.rise(this.tickets.get(k)!); this.settle(o); out.push(id); } return out; }
  letGo(order: string): void { const o = this.orders.get(order); if (o?.state === "held") { o.until = this.now(); this.sweep(); } }

  // ---- cancelling and moving
  /** By the traveller the rule shown is kept; by the operator everything comes back. */
  cancel(ticket: string, by: "customer" | "operator", who: string): LnRes & { fee?: number; owed_back?: number } {
    const t = this.tickets.get(ticket), o = t && this.orders.get(t.order); if (!t || !o || t.state !== "live" || o.state !== "confirmed") return lnNo("state"); if (by === "operator" ? !this.may(who, "desk") : who !== o.customer && who !== t.who) return lnNo("not_allowed"); if (by === "customer" && this.now() >= this.at(t.trip, t.from, true)) return lnNo("past");
    t.fee = by === "operator" || (o.free_until !== null && this.now() <= o.free_until) ? 0 : bkShare(t.price, o.late_bp) + LN_ADDS.reduce((n, k) => n + (t[k] ? bkShare(t[k]!.price, o.late_bp) : 0), 0); for (const k of LN_ADDS) this.addOff(t, k); this.rise(t); t.state = "cancelled"; this.stop(t); this.note(`cancelled_${by}`, ticket, who); return { ok: true, fee: t.fee, owed_back: this.settle(o) };
  }
  /** Bags of the tickets of an order, as ts/src/lineops.ts keeps them; without it there are none. */
  bags_of: (tickets: ReadonlySet<string>) => { price: number; handed: boolean; kg: number }[] = () => []; load_of: (trip: string, from: number, to: number) => number = () => 0;
  /** What the traveller pays for giving all of it back now, and what comes back. */
  costs(order: string): LnRes & { fee?: number; back?: number } {
    const o = this.orders.get(order), l = (o?.tickets ?? []).map((k) => this.tickets.get(k)!).filter((t) => t.state === "live"); if (!o || !l.length || o.state !== "confirmed" || l.some((t) => this.now() >= this.at(t.trip, t.from, true))) return lnNo("state"); const free = o.free_until !== null && this.now() <= o.free_until, adds = l.flatMap((t) => LN_ADDS.flatMap((k) => (t[k] ? [t[k]!.price] : []))), bags = this.bags_of(new Set(l.map((t) => t.id))).reduce((n, b) => n + (b.handed ? 0 : b.price), 0), sum = (x: readonly number[]): number => x.reduce((n, y) => n + y, 0), fee = free ? 0 : sum(l.map((t) => bkShare(t.price, o.late_bp))) + sum(adds.map((n) => bkShare(n, o.late_bp))), had = this.paidIn(o) - this.givenBack(o) - o.owed_back, after = this.due(o) - sum(l.map((t) => t.price)) - sum(adds) - bags + fee, back = Math.max(0, had - after); return { ok: true, fee: Math.max(0, had - back), back };
  }
  /** The traveller takes another trip for all who still travel: as long as giving it back is free. A new whole price; `look` only tells it. All of them get a seat, or nothing changes. */
  change(order: string, to: LnTo, look = false): LnRes & { was?: number; now?: number; ask?: number } {
    const o = this.orders.get(order), l = (o?.tickets ?? []).map((k) => this.tickets.get(k)!).filter((t) => this.live(t)); if (!o || !l.length || o.state !== "confirmed" || o.pass || l.some((t) => t.state !== "live") || new Set(l.map((t) => `${t.trip}|${t.from}|${t.to}`)).size !== 1) return lnNo("state"); if (o.free_until === null || this.now() > o.free_until) return lnNo("too_late"); if (l.some((t) => t.car || t.bed)) return lnNo("with_car");
    const { trip, from, to: end } = to, x = this.trips.get(trip), r = x && this.route(x); if (!x || !r || x.state !== "planned" || r.currency !== o.currency || r.company !== o.company) return lnNo("no_trip"); if (!(from >= 0 && end > from && end < r.stops.length)) return lnNo("stops"); if (x.closed.has(from) || x.closed.has(end)) return lnNo("stop_closed"); if (this.now() > this.at(trip, from, true)) return lnNo("past"); const same = trip === l[0]!.trip; const stay = same && from === l[0]!.from && end === l[0]!.to;                                 // the same trip: only for the lower price it has today
    const bags = this.bags_of(new Set(l.map((t) => t.id))), kg = bags.reduce((n, b) => n + b.kg, 0), taken = new Set<string>(), got: { t: LnTicket; seat: LnSeat | null }[] = [], find = (): string | null => {
      if (!stay && kg && this.load_of(trip, from, end) + (same ? 0 : kg) > this.vehicles.get(x.vehicle)!.hold_kg) return "no_room"; for (const t of [...l].sort((p, q) => Number(q.chair) - Number(p.chair) || Number(p.id.replace(/^\D+/, "")) - Number(q.id.replace(/^\D+/, "")))) { if (!t.seat) { got.push({ t, seat: null }); continue; } const open = stay ? this.vehicles.get(x.vehicle)!.seats : this.free(trip, from, end, t, taken), seat = open.find((s) => s.no === t.seat) ?? (stay ? undefined : open[0]); if (!seat) return "full"; taken.add(seat.no); got.push({ t, seat }); } return null;
    }; if (same) for (const t of l) this.rise(t); const why = find(); if (same) for (const t of l) this.sit(t); if (why) return lnNo(why);
    const A = LINES.ages, ages: Record<LnAge, number> = { baby: 0, child: A.lap_under, adult: A.child_under, senior: A.senior_from }, bp = 10_000 + (o.kind_bp ?? 0), meal = r.rules.meal ?? null, price = got.map(({ t, seat }) => bkShare(this.price(trip, from, end, { age: ages[t.age], lap: !t.seat }, seat?.add ?? 0, o.code ?? "").total, bp)), dinner = stay ? 0 : l.reduce((n, t) => n + (t.meal ? (meal ?? 0) - t.meal.price : 0), 0);
    const was = this.due(o), now = was - l.reduce((n, t) => n + t.price, 0) + price.reduce((n, p) => n + p, 0) + dinner, had = this.paidIn(o) - this.givenBack(o) - o.owed_back, tell = { ok: true, id: order, was, now, ask: had ? Math.max(0, now - had) : 0 }; if (stay && now >= was) return lnNo("same"); if (look) return tell; if (stay) { got.forEach(({ t }, i) => { t.price = price[i]!; }); o.total = now; this.settle(o); return tell; }
    got.forEach(({ t, seat }, i) => { this.rise(t); t.state = "moved"; this.stop(t); const id = this.id("tk"), n: LnTicket = { ...t, id, trip, from, to: end, seat: seat?.no ?? null, price: price[i]!, state: "live", digest: "", moved: null, ...(t.meal ? { meal: meal ? { price: meal } : null } : {}) }; t.moved = id; this.add(n); o.tickets.push(id); });
    const until = BOOKINGS.cancel[r.rules.cancel].free_until_s; o.free_until = o.kind ? this.at(trip, from) : until === null ? null : this.at(trip, from) - until; o.extra += dinner; o.total = now; this.settle(o); return tell;
  }
  /** The traveller gives a ticket to somebody else, or takes it back with an empty name. The old code stops at once and a new one is made. Over a border the papers belong to one person. */
  give(ticket: string, name: string, who: string): LnRes & { code?: string } { const t = this.tickets.get(ticket), o = t && this.orders.get(t.order), w = name.trim(); if (!t || !o || o.customer !== who || o.state !== "confirmed" || o.pass || t.state !== "live" || this.now() >= this.at(t.trip, t.from, true)) return lnNo("state"); if (this.route(this.trips.get(t.trip)!).papers) return lnNo("papers"); if (w.length > 80) return lnNo("name"); delete t.given; if (w) t.given = w; return { ok: true, id: ticket, code: this.newCode(t) }; }
  /** A dearer trip waits for its money; null: it was put aside. */
  wants(order: string, to: LnTo | null, now: number): LnRes { const o = this.orders.get(order); if (!o || o.state !== "confirmed") return lnNo("state"); delete o.want; if (to) o.want = { to: { ...to }, now }; return { ok: true }; }
  private stop(t: LnTicket): void { if (t.digest) this.codes.delete(t.digest); t.digest = ""; }
  /** Someone who was booked for later is never sent on an earlier trip. */
  due_at(t: LnTicket): number { return Math.max(this.now(), this.at(t.trip, this.resume.get(t.id) ?? t.from)); }
  /** Trips from the same stop to the same stop, with a seat, after a moment: the soonest first. Another company's only when asked. */
  next(ticket: LnTicket, after: number, any = false, need = 1): { trip: string; from: number; to: number; at: number }[] {
    const t = this.trips.get(ticket.trip)!, r = this.route(t), a = r.stops[this.resume.get(ticket.id) ?? ticket.from]!.name, z = r.stops[ticket.to]!.name, out: { trip: string; from: number; to: number; at: number }[] = [];
    for (const x of this.trips.values()) { if (x.id === t.id || x.state !== "planned") continue; const q = this.route(x); if (!any && q.company !== r.company) continue; const i = q.stops.findIndex((s) => s.name === a), j = q.stops.findIndex((s) => s.name === z); if (i < 0 || j <= i || x.closed.has(i) || x.closed.has(j)) continue; const at = this.at(x.id, i); if (at >= after && this.free(x.id, i, j, ticket).length >= need) out.push({ trip: x.id, from: i, to: j, at }); } return out.sort((p, q) => p.at - q.at);
  }
  /** Another trip at no cost, when the operator changed the first one. The old code stops and a new one is made. */
  moveTo(ticket: string, to: { trip: string; from: number; to: number; seat?: string }, by: string): LnRes & { code?: string } & LnLost {
    const t = this.tickets.get(ticket); if (!t || !this.may(by, "desk") || !["live", "boarded"].includes(t.state)) return lnNo("state"); const open = t.seat ? this.free(to.trip, to.from, to.to, t) : [], seat = t.seat ? open.find((s) => s.no === to.seat) ?? open[0] : null; if (seat === undefined) return lnNo("full");
    this.rise(t); t.state = "moved"; this.stop(t); const id = this.id("tk"), n: LnTicket = { ...t, id, trip: to.trip, from: to.from, to: to.to, seat: seat?.no ?? null, state: "live", digest: "", seen: null, seen_by: null, moved: null }; t.moved = id; this.add(n); this.orders.get(t.order)!.tickets.push(id); this.note("moved", ticket, by); const off = this.noRoom(n); return { ok: true, id, code: this.newCode(n), ...off };
  }
  /** What the operator's rule pays on top when it changes someone's trip. */
  onTop(ticket: string): number { const t = this.tickets.get(ticket)!; return bkShare(t.worth || t.price, this.route(this.trips.get(t.trip)!).rules.moved_bp); }

  // ---- another vehicle
  /** Another bus on a trip. Someone who needs a lift never loses it: then the change is refused before it is made. With fewer seats, places go in the
   *  order of the register, a booking stays together, and everyone left is named with their next trips. */
  swap(trip: string, vehicle: string, by: string, from = 0): LnRes & { cars?: string[]; less?: string[]; kept?: string[]; left?: { ticket: string; next: string | null; on_top: number }[]; who?: string[] } {
    const t = this.trips.get(trip), v = this.vehicles.get(vehicle); if (!this.may(by, "desk")) return lnNo("not_allowed"); if (!t || !v || t.state !== "planned") return lnNo("no_trip"); const all = this.aboard(trip).filter((x) => x.to > from), seated = all.filter((x) => x.seat), chairs = seated.filter((x) => x.chair), spots = v.seats.filter((s) => s.kind === "wheelchair").length;
    let most = 0; for (let i = from; i < this.route(t).stops.length; i++) most = Math.max(most, chairs.filter((x) => x.from <= i && x.to > i).length); if (most > spots || (most && !v.lift)) return lnNo("no_lift", { who: chairs.map((x) => x.id) });
    for (const [s, l] of this.on.get(trip)!) this.on.get(trip)!.set(s, l.filter((x) => x.to <= from)); t.vehicle = vehicle; const parties = new Map<string, LnTicket[]>(); for (const x of seated) parties.set(x.order, [...(parties.get(x.order) ?? []), x]);
    const rank = (l: LnTicket[]): number => (l.some((x) => x.chair) ? 0 : l.some((x) => x.age === "child") || all.some((x) => !x.seat && x.order === l[0]!.order) ? 1 : l.some((x) => x.state === "boarded") ? 2 : 3), kept: string[] = [], out: LnTicket[] = [];
    for (const l of [...parties.values()].map((x) => ({ x, r: rank(x), m: this.orders.get(x[0]!.order)!.made })).sort((a, b) => a.r - b.r || a.m - b.m).map((y) => y.x)) {
      const put: LnTicket[] = [], was = l.map((x) => x.seat); for (const x of l) { const a = Math.max(from, x.from), same = v.seats.find((s) => s.no === x.seat && this.seatNo(t, s, x) === null && this.seatFree(trip, s.no, a, x.to)), seat = same ?? this.free(trip, a, x.to, x)[0]; if (!seat) break; x.seat = seat.no; this.sit(x); put.push(x); }
      if (put.length === l.length) kept.push(...l.map((x) => x.id)); else { for (const x of put) this.rise(x); l.forEach((x, i) => { x.seat = was[i]!; if (from > x.from) this.resume.set(x.id, from); }); out.push(...l); }
    }
    // who booked first keeps the place on the other ship's deck; the price of a vehicle left behind is owed back
    const cars = all.filter((x) => x.car && kept.includes(x.id)), had = new Map(cars.map((x) => [x.id, x.car!])), off: string[] = []; for (const x of cars) x.car = null; for (const x of cars) { x.car = had.get(x.id)!; if (this.carWhy(trip, x.from, x.to, x.car.kind, x.car.cm, x.id) !== null) { this.addOff(x, "car"); off.push(x.id); } }
    // a party keeps its cabin together, or everybody gets the price back
    const slept = new Map<string, LnTicket[]>(), less: string[] = []; for (const x of all) if (x.bed && kept.includes(x.id)) slept.set(x.order, [...(slept.get(x.order) ?? []), x]); const bed = new Map([...slept].map(([i, l]) => [i, l[0]!.bed!])); for (const l of slept.values()) for (const x of l) x.bed = null;
    for (const [i, l] of [...slept].sort((a, b) => this.orders.get(a[0])!.made - this.orders.get(b[0])!.made || Number(a[0].slice(2)) - Number(b[0].slice(2)))) { for (const x of l) x.bed = { ...bed.get(i)! }; if (!this.bedsFit(trip)) for (const x of l) { this.addOff(x, "bed"); less.push(x.id); } }
    // who is paying just now keeps a place too, or the hold ends and nothing is paid for a seat that is gone
    const waits = new Map<string, LnTicket[]>(); for (const x of this.by_trip.get(trip) ?? []) if (x.to > from && this.orders.get(x.order)!.state === "held") waits.set(x.order, [...(waits.get(x.order) ?? []), x]);
    for (const [id, l] of waits) { let fits = true; for (const x of l) { if (!x.seat) continue; const a = Math.max(from, x.from), same = v.seats.find((s) => s.no === x.seat && this.seatNo(t, s, x) === null && this.seatFree(trip, s.no, a, x.to)), seat = same ?? this.free(trip, a, x.to, x)[0]; if (!seat) { fits = false; break; } x.seat = seat.no; this.sit(x); } if (!fits || l.some((x) => x.car && this.carWhy(trip, x.from, x.to, x.car.kind, x.car.cm, x.id)) || (l.some((x) => x.bed) && !this.bedsFit(trip))) this.letGo(id); }
    // people left out have no seat here any more; each is offered the next trip
    this.note("vehicle", trip, by); return { ok: true, ...(off.length ? { cars: off } : {}), ...(less.length ? { less } : {}), kept, left: out.map((x) => ({ ticket: x.id, next: this.next(x, this.due_at(x), true, out.filter((y) => y.order === x.order).length)[0]?.trip ?? null, on_top: this.onTop(x.id) })) };
  }
  /** Someone left out of a smaller bus chose: the next trip, or all the money back. */
  leftOut(ticket: string, how: "next" | "back", by: string): LnRes & { code?: string; owed_back?: number; on_top?: number } {
    const t = this.tickets.get(ticket); if (!t || this.onSeat(t.trip, t.seat ?? "").includes(t)) return lnNo("state"); const on_top = this.onTop(ticket); if (how === "back") { if (t.state === "boarded") t.state = "live"; return { ...this.cancel(ticket, "operator", by), on_top }; } const n = this.next(t, this.due_at(t), true)[0]; return n ? { ...this.moveTo(ticket, n, by), on_top } : lnNo("full");
  }

  /** How late a trip runs now. */
  late(trip: string, seconds: number, by: string): LnRes { const t = this.trips.get(trip); if (!this.may(by, "crew")) return lnNo("not_allowed"); if (!t || t.state !== "planned" || !lnWhole(seconds)) return lnNo("no_trip"); for (const p of this.parts(trip)) if (this.now() < this.at(trip, p.stop)) this.trips.get(p.trip)!.late_s = seconds; t.late_s = seconds; this.note("late", trip, by); return { ok: true }; }
  /** A whole copy from the cloud (ts/src/linecloud.ts) takes the place of what is here. */
  whole(x: LnWhole): void {
    const map = <T extends { id: string }>(l: readonly T[]): Map<string, T> => new Map(l.map((y) => [y.id, y])); this.routes = map(x.routes); this.vehicles = map(x.vehicles); this.trips = map(x.trips.map((t) => ({ ...t, closed: new Set(t.closed), left: new Map(Object.entries(t.left ?? {}).map(([k, v]) => [Number(k), v])) }))); this.tickets.clear(); this.orders = map(x.orders); this.passes = map(x.passes ?? []); this.decks = new Map(Object.entries(x.decks ?? {})); this.sleep = new Map(Object.entries(x.beds ?? {}));
    for (const m of [this.on, this.keys, this.codes, this.by_trip, this.by_customer, this.seen_full]) m.clear(); this.held.clear(); this.linked = new Map(Object.entries(x.linked ?? {})); this.resume = new Map(Object.entries(x.resume ?? {})); for (const t of x.trips) this.on.set(t.id, new Map());
    for (const o of x.orders) { this.keys.set(o.key, o.id); const l = this.by_customer.get(o.customer); if (l) l.push(o); else this.by_customer.set(o.customer, [o]); if (o.state === "held") this.held.add(o.id); }
    for (const t of x.tickets) { this.tickets.set(t.id, t); const l = this.by_trip.get(t.trip); if (l) l.push(t); else this.by_trip.set(t.trip, [t]); if (t.digest) this.codes.set(t.digest, t.id); if (this.live(t) && !t.off && this.orders.get(t.order)?.state !== "released") this.sit(t); }
    for (const [trip, seats] of Object.entries(x.taken ?? {})) for (const [seat, l] of Object.entries(seats)) for (const [from, to] of l) { const m = this.on.get(trip); m?.set(seat, [...(m.get(seat) ?? []), { from, to, id: "", state: "live" } as unknown as LnTicket]); }
  }

  // ---- a stop that is closed, a trip that does not run
  /** Nobody new books the stop; everyone who had it is named with the nearest stop that is open. */
  closeStop(route: string, stop: number, from: number, to: number, by: string): LnRes & { told?: { ticket: string; end: "from" | "to"; other: number | null }[] } {
    const r = this.routes.get(route); if (!this.may(by, "desk")) return lnNo("not_allowed"); if (!r || !r.stops[stop]) return lnNo("stops"); const told: { ticket: string; end: "from" | "to"; other: number | null }[] = [];
    for (const t of this.trips.values()) { if (t.route !== route || t.state !== "planned" || this.at(t.id, stop) < from || this.at(t.id, stop) > to) continue; t.closed.add(stop); for (const x of this.aboard(t.id)) { if (x.from !== stop && x.to !== stop) continue; const end = x.from === stop ? "from" : "to", near = [stop + 1, stop - 1].filter((i) => r.stops[i] && !t.closed.has(i) && (end === "from" ? i < x.to : i > x.from)); told.push({ ticket: x.id, end, other: near[0] ?? null }); } } this.note("stop_closed", route, by); return { ok: true, told };
  }
  /** The answer of someone whose stop is closed: the other stop, never at a higher price, or the money back. */
  otherStop(ticket: string, other: number | null, by: string): LnRes & { owed_back?: number } & LnLost {
    const t = this.tickets.get(ticket); if (!t || t.state !== "live") return lnNo("state"); if (other === null) return this.cancel(ticket, "operator", by); const x = this.trips.get(t.trip)!, from = x.closed.has(t.from) ? other : t.from, to = x.closed.has(t.to) ? other : t.to, o = this.orders.get(t.order)!; if (to <= from) return lnNo("stops");
    const f = this.route(x).fares.filter((y) => y.from <= o.made).at(-1) ?? this.route(x).fares[0]!, was = f.upto[t.to]! - f.upto[t.from]!, now = f.upto[to]! - f.upto[from]!; this.rise(t); const seat = !t.seat ? null : this.seatFree(t.trip, t.seat, from, to) ? t.seat : this.free(t.trip, from, to, t)[0]?.no; if (seat === undefined) { this.sit(t); return lnNo("full"); }
    t.seat = seat; t.from = from; t.to = to; if (now < was && was) t.price = Math.floor((t.price * now) / was); this.sit(t); const off = this.noRoom(t); return { ok: true, id: ticket, owed_back: this.settle(o), ...off };
  }
  cancelTrip(trip: string, by: string): LnRes & { people?: string[] } { const t = this.trips.get(trip); if (!this.may(by, "decide")) return lnNo("not_allowed"); if (!t || t.state !== "planned") return lnNo("no_trip"); const people = this.aboard(trip).map((x) => x.id); t.state = "cancelled"; this.note("trip_cancelled", trip, by); return { ok: true, people }; }
  /** Seats of any company for people whose trips do not run: those who must travel today first, then who booked first. A booking travels together. */
  rescue(tickets: readonly string[], must: ReadonlySet<string>, until: number, by: string): { placed: ({ ticket: string; to: string; code: string } & LnLost)[]; waiting: string[] } {
    const by_order = new Map<string, LnTicket[]>(); for (const k of tickets) { const t = this.tickets.get(k)!; by_order.set(t.order, [...(by_order.get(t.order) ?? []), t]); } const placed: ({ ticket: string; to: string; code: string } & LnLost)[] = [], waiting: string[] = [];
    for (const l of [...by_order.values()].map((x) => ({ x, r: x.some((y) => must.has(y.id)) ? 0 : 1, m: this.orders.get(x[0]!.order)!.made })).sort((a, b) => a.r - b.r || a.m - b.m).map((x) => x.x)) { const n = this.next(l[0]!, this.due_at(l[0]!), true, l.filter((x) => x.seat).length).find((x) => x.at <= until); if (!n) { waiting.push(...l.map((x) => x.id)); continue; } for (const x of l) { const r = this.moveTo(x.id, n, by); placed.push({ ticket: x.id, to: n.trip, code: r.code!, ...(r.car_off ? { car_off: true } : {}), ...(r.less ? { less: true } : {}) }); } } return { placed, waiting };
  }

  // ---- connections
  /** Two trips sold as one: if the first is late, the next seat on the second is free. */
  oneTicket(first: string, second: string): LnRes { const a = this.tickets.get(first), b = this.tickets.get(second); if (!a || !b || this.at(a.trip, a.to) > this.at(b.trip, b.from)) return lnNo("order"); this.linked.set(second, first); return { ok: true }; }
  /** Whether coming this much later would lose the next trip of the same ticket. */
  breaks(ticket: string, later_s: number): boolean { const a = this.tickets.get(ticket)!; for (const [second, first] of this.linked) { if (first !== ticket) continue; const b = this.tickets.get(second)!; if (b.state === "live" && this.at(a.trip, a.to) + later_s > this.at(b.trip, b.from)) return true; } return false; }
  missed(ticket: string, by: string): LnRes & { code?: string; own?: boolean } {
    const t = this.tickets.get(ticket); if (!t || t.state !== "live") return lnNo("state"); const f = this.tickets.get(this.linked.get(ticket) ?? ""); if (this.now() < this.at(t.trip, t.from, true)) return lnNo("not_gone"); if (!f || this.at(f.trip, f.to, true) <= this.at(t.trip, t.from, true)) return lnNo("not_ours", { own: true }); const n = this.next(t, Math.max(this.now(), this.at(f.trip, f.to, true)))[0]; return n ? this.moveTo(ticket, n, by) : lnNo("full");
  }

  // ---- the door
  /** What a phone at the door needs to work without a network: only digests, never a name. */
  pocket(trip: string): { digest: string; from: number; to: number; seat: string | null }[] { return this.aboard(trip).filter((t) => t.digest).map((t) => ({ digest: t.digest, from: t.from, to: t.to, seat: t.seat })); }
  look(x: LnLook): (typeof LINES.door.answers)[number] {
    const t = this.tickets.get(this.codes.get(x.digest) ?? ""); if (!t) return "not_valid"; if (t.trip !== x.trip) return "other_trip"; if (this.trips.get(t.trip)!.state !== "planned") return "stopped"; if (t.seen !== null) return t.seen === x.t && t.seen_by === x.by ? "ok" : "used"; if (x.stop < t.from || x.stop >= t.to) return "wrong_stop"; t.seen = x.t; t.seen_by = x.by; t.state = "boarded"; return "ok";
  }
  /** Looks made without a network, put in the order they happened. The first stands; a copy is named. */
  join(looks: readonly LnLook[]): { ok: number; copies: LnLook[]; other: LnLook[] } { const copies: LnLook[] = [], other: LnLook[] = []; let ok = 0; for (const x of [...looks].sort((a, b) => a.t - b.t || (a.by < b.by ? -1 : 1))) { const r = this.look(x); if (r === "ok") ok++; else if (r === "used") copies.push(x); else other.push(x); } return { ok, copies, other }; }
  /** Sales another desk made without a network, in the order they were made. The seat, else another seat, else the next trip is named. */
  joinSales(list: readonly { key: string; trip: string; from: number; to: number; people: readonly LnPerson[]; customer: string; t: number; amount: number }[]): { stand: string[]; other_seat: string[]; told: { key: string; next: string | null }[] } {
    const out = { stand: [] as string[], other_seat: [] as string[], told: [] as { key: string; next: string | null }[] };
    for (const x of [...list].sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : 1))) { const say = { customer: x.customer, key: x.key, source: "agent" as const, t: x.t }; let h = this.hold(x.trip, x.from, x.to, x.people, say), other = false; if (!h.ok && h.why === "taken") { h = this.hold(x.trip, x.from, x.to, x.people.map(({ seat: _s, ...p }) => p), say); other = true; }
      if (h.ok) { this.paid(h.id!, x.amount, `cash:${x.key}`); (other ? out.other_seat : out.stand).push(x.key); } else { const t = this.trips.get(x.trip)!, p = x.people[0]!, n = [...this.trips.values()].filter((y) => y.route === t.route && y.start > t.start && y.state === "planned" && this.free(y.id, x.from, x.to, p).length >= x.people.length).sort((a, b) => a.start - b.start)[0]; out.told.push({ key: x.key, next: n?.id ?? null }); } } return out;
  }

  // ---- vehicles on the deck of a ferry: one belongs to a ticket and goes where the ticket goes
  decks = new Map<string, { from: number; to: number; cm: number; kg: number }[]>();
  /** How much deck and weight a ship has for vehicles; 0 for none. Never less than what is sold on a coming trip. */
  setDeck(vehicle: string, cm: number, kg: number, by: string): LnRes & { who?: string } { const v = this.vehicles.get(vehicle); if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!v) return lnNo("no_route"); if (!lnWhole(cm) || !lnWhole(kg)) return lnNo("not_whole"); for (const t of this.trips.values()) if (t.vehicle === vehicle && t.state === "planned" && this.end(t) > this.now()) { const u = this.deck(t.id, 0, this.route(t).stops.length - 1); if (u.cm > cm || u.kg > kg) return lnNo("lose", { who: t.id }); } v.deck = cm ? { cm, kg } : null; return { ok: true }; }
  /** What a vehicle costs on this line: a car and a truck for each half metre, a motorbike once. A kind without a price is not taken. */
  setCars(route: string, prices: Partial<Record<LnCarKind, number>>, by: string): LnRes { const r = this.routes.get(route); if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!r) return lnNo("no_route"); if (Object.keys(prices).some((k) => !(k in LINES.boat.deck)) || !Object.values(prices).every((n) => lnWhole(n, 1))) return lnNo("not_whole"); r.rules = { ...r.rules, cars: Object.keys(prices).length ? { ...prices } : null }; return { ok: true }; }
  private here(t: LnTicket): boolean { return !t.seat || this.onSeat(t.trip, t.seat).includes(t); }
  private onDeck(t: LnTicket): boolean { return !!t.car && this.live(t) && this.here(t); }
  /** The most deck and weight that vehicles take on any part of the way between two stops. */
  deck(trip: string, from: number, to: number, but = ""): LnDeck { const l = [...(this.by_trip.get(trip) ?? []).filter((t) => t.id !== but && this.onDeck(t) && this.orders.get(t.order)!.state !== "released").map((t) => ({ from: t.from, to: t.to, cm: t.car!.cm, kg: t.car!.kg })), ...(this.decks.get(trip) ?? [])], u: LnDeck = { cm: 0, kg: 0 }; for (let i = from; i < to; i++) for (const k of ["cm", "kg"] as const) u[k] = Math.max(u[k], l.reduce((n, x) => n + (x.from <= i && x.to > i ? x[k] : 0), 0)); return u; }
  carPrice(route: string, kind: LnCarKind, cm: number): number | null { const n = this.routes.get(route)!.rules.cars?.[kind]; return n === undefined ? null : kind === "motorbike" ? n : n * Math.ceil(cm / 50); }
  /** Why this vehicle cannot come, or null. */
  carWhy(trip: string, from: number, to: number, kind: LnCarKind, cm: number, but = ""): string | null { const k = LINES.boat.deck[kind] as { kg: number; least_cm: number; most_cm: number } | undefined, x = this.trips.get(trip)!; if (!k || this.carPrice(x.route, kind, 100) === null) return "not_taken"; if (!lnWhole(cm, 1)) return "not_whole"; if (cm < k.least_cm || cm > k.most_cm) return "length"; const d = this.vehicles.get(x.vehicle)!.deck ?? { cm: 0, kg: 0 }, u = this.deck(trip, from, to, but); return u.cm + cm > d.cm || u.kg + k.kg > d.kg ? "deck" : null; }
  putCar(ticket: string, kind: LnCarKind, cm: number, by: string): LnRes & { price?: number } { const t = this.tickets.get(ticket), o = t && this.orders.get(t.order); if (!t || !o || !this.live(t) || !t.seat || t.car || o.state === "released") return lnNo("state"); if (!this.may(by, "crew") && by !== t.who) return lnNo("not_allowed"); const why = this.carWhy(t.trip, t.from, t.to, kind, cm); if (why) return lnNo(why); const price = this.carPrice(this.trips.get(t.trip)!.route, kind, cm)!; t.car = { kind, cm, kg: LINES.boat.deck[kind].kg, price }; o.extra += price; if (o.state === "held") o.total += price; this.settle(o); return { ok: true, price }; }
  /** The real length at the gate: the price of its own step, and only while there is room. */
  measure(ticket: string, cm: number, by: string): LnRes & { price?: number; more?: number } { const t = this.tickets.get(ticket); if (!this.may(by, "crew")) return lnNo("not_allowed"); if (!t?.car || !this.live(t)) return lnNo("state"); const why = this.carWhy(t.trip, t.from, t.to, t.car.kind, cm, ticket); if (why) return lnNo(why); const o = this.orders.get(t.order)!, price = this.carPrice(this.trips.get(t.trip)!.route, t.car.kind, cm)!, more = price - t.car.price; o.extra += more; t.car = { ...t.car, cm, price }; this.settle(o); return { ok: true, price, more }; }
  /** What came with the ticket and is not there any more costs nothing. */
  private addOff(t: LnTicket, k: (typeof LN_ADDS)[number]): void { const x = t[k]; if (!x) return; const o = this.orders.get(t.order)!; o.extra -= x.price; t[k] = null; this.settle(o); }
  /** The ticket has another place now: a vehicle, a bed or a dinner that is not there stays behind and its price is owed back. */
  private noRoom(t: LnTicket): LnLost { const out: LnLost = {}, R = this.route(this.trips.get(t.trip)!).rules; if (t.car && this.carWhy(t.trip, t.from, t.to, t.car.kind, t.car.cm, t.id) !== null) { this.addOff(t, "car"); out.car_off = true; } if (t.bed && (!R.bed || !this.bedsFit(t.trip))) { this.addOff(t, "bed"); out.less = true; } if (t.meal && !R.meal) { this.addOff(t, "meal"); out.less = true; } return out; }

  // ---- a night on a train: beds in cabins, and dinner
  /** Who sleeps on a train beside the bookings this page knows: only how many and how. */ sleep = new Map<string, LnParty[]>();
  /** Families have a cabin of their own, women who ask for it only women beside them, a party is never split, and the fewest cabins are used. */
  static cabins(parties: readonly LnParty[], cabins: number, beds: number = LINES.rail.cabin_beds): { ok: boolean; cabins: { kind: LnBed; who: string[]; n: number }[]; without: string[]; empty: number } {
    const out: { kind: LnBed; who: string[]; n: number }[] = [], without: string[] = []; for (const kind of ["family", "women", "any"] as const) for (const p of parties.filter((x) => x.kind === kind).sort((a, b) => b.n - a.n)) { if (p.n > beds) { without.push(p.ref); continue; } const c = kind === "family" ? undefined : out.filter((x) => x.kind === kind && x.n + p.n <= beds).sort((a, b) => b.n - a.n)[0]; if (c) { c.who.push(p.ref); c.n += p.n; } else if (out.length < cabins) out.push({ kind, who: [p.ref], n: p.n }); else without.push(p.ref); } return { ok: !without.length, cabins: out, without, empty: out.reduce((n, c) => n + beds - c.n, 0) };
  }
  /** Who sleeps on this train, by booking. */
  parties(trip: string): LnParty[] { const m = new Map<string, LnParty>(); for (const t of this.by_trip.get(trip) ?? []) if (t.bed && this.live(t) && this.here(t) && this.orders.get(t.order)!.state !== "released") { const p = m.get(t.order); if (p) p.n++; else m.set(t.order, { ref: t.order, kind: t.bed.kind, n: 1 }); } return [...m.values(), ...(this.sleep.get(trip) ?? [])]; }
  bedsFit(trip: string, more: readonly LnParty[] = []): boolean { return LiveLine.cabins([...this.parties(trip), ...more], this.vehicles.get(this.trips.get(trip)!.vehicle)!.cabins ?? 0).ok; }
  /** How many cabins a train has; never fewer than what is sold on a coming trip needs. */
  setCabins(vehicle: string, n: number, by: string): LnRes & { who?: string } { const v = this.vehicles.get(vehicle); if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!v) return lnNo("no_route"); if (!lnWhole(n) || n > 200) return lnNo("not_whole"); for (const t of this.trips.values()) if (t.vehicle === vehicle && t.state === "planned" && this.end(t) > this.now() && !LiveLine.cabins(this.parties(t.id), n).ok) return lnNo("lose", { who: t.id }); v.cabins = n; return { ok: true }; }
  /** What a bed and a dinner cost for each person on this line; 0: there is none. */
  setNight(route: string, bed: number, meal: number, by: string): LnRes { const r = this.routes.get(route); if (!this.may(by, "set_up")) return lnNo("not_allowed"); if (!r) return lnNo("no_route"); if (!lnWhole(bed) || !lnWhole(meal)) return lnNo("not_whole"); r.rules = { ...r.rules, bed: bed || null, meal: meal || null }; return { ok: true }; }
  /** Why this party has no cabin here, or null. */
  bedWhy(trip: string, kind: string, n: number): string | null { if (!["family", "women", "any"].includes(kind) || !this.route(this.trips.get(trip)!).rules.bed) return "not_taken"; return this.bedsFit(trip, [{ ref: "", kind: kind as LnBed, n }]) ? null : "beds"; }
  /** A bed for everybody of a booking who has a seat; a baby on a lap sleeps beside them. */
  putBed(order: string, kind: LnBed, by: string): LnRes & { price?: number } { const o = this.orders.get(order), l = (o?.tickets ?? []).map((k) => this.tickets.get(k)!).filter((t) => this.live(t) && t.seat); if (!o || !l.length || o.state === "released" || l.some((t) => t.bed)) return lnNo("state"); if (!this.may(by, "crew") && by !== o.customer) return lnNo("not_allowed"); const why = this.bedWhy(l[0]!.trip, kind, l.length); if (why) return lnNo(why); const price = this.route(this.trips.get(l[0]!.trip)!).rules.bed!; for (const t of l) t.bed = { kind, price }; return this.addOn(o, price * l.length); }
  /** Dinner for everybody of a booking who has none yet, until the train leaves. */
  putMeal(order: string, by: string): LnRes & { price?: number } { const o = this.orders.get(order), l = (o?.tickets ?? []).map((k) => this.tickets.get(k)!).filter((t) => t.state === "live" && t.seat && !t.meal); if (!o || !l.length || o.state === "released" || this.now() >= this.at(l[0]!.trip, l[0]!.from, true)) return lnNo("state"); if (!this.may(by, "crew") && by !== o.customer) return lnNo("not_allowed"); const price = this.route(this.trips.get(l[0]!.trip)!).rules.meal; if (!price) return lnNo("not_taken"); for (const t of l) t.meal = { price }; return this.addOn(o, price * l.length); }
  private addOn(o: LnOrder, n: number): LnRes & { price: number } { o.extra += n; if (o.state === "held") o.total += n; this.settle(o); return { ok: true, price: n }; }
  /** There is no dinner on this train after all: everybody gets its price back. */
  noMeal(trip: string, by: string): LnRes & { back?: string[] } { if (!this.may(by, "desk")) return lnNo("not_allowed"); const l = (this.by_trip.get(trip) ?? []).filter((t) => t.meal && this.live(t)); for (const t of l) this.addOff(t, "meal"); return { ok: true, back: l.map((t) => t.id) }; }

  // ---- passes for many trips
  sellPass(holder: string, trips: number, price: number, by: string): LnRes { if (!this.may(by, "desk")) return lnNo("not_allowed"); if (!lnWhole(trips, 1) || !lnWhole(price)) return lnNo("not_whole"); const id = this.id("pa"); this.passes.set(id, { id, holder, trips, left: trips, price, uses: [], over: [] }); return { ok: true, id }; }
  /** A ticket on a pass was given back in time: the trip is there again, once. */
  passBack(pass: string, trip: string, who: string): LnRes & { left?: number } { const p = this.passes.get(pass), i = p?.uses.findIndex((u) => u.trip === trip && u.who === who) ?? -1; if (!p || i < 0) return lnNo("not_valid"); p.uses.splice(i, 1); p.left += 1; return { ok: true, left: p.left }; }
  /** One trip for one person. The same person on the same trip counts once; a pass never goes below nothing, a use too many is kept for a person to look at. */
  usePass(pass: string, trip: string, who: string, t = this.now()): LnRes & { left?: number } { const p = this.passes.get(pass); if (!p || !this.trips.has(trip)) return lnNo("not_valid"); if ([...p.uses, ...p.over].some((u) => u.trip === trip && u.who === who)) return { ok: true, left: p.left }; if (!p.left) { p.over.push({ trip, who, t }); return lnNo("empty", { left: 0 }); } p.left -= 1; p.uses.push({ trip, who, t }); return { ok: true, left: p.left }; }
}

/** A fair waiting room for a day when everyone wants a seat. */
export class LineRush {
  private early: { who: string; device: string }[] = []; private line: string[] = []; private seen = new Set<string>(); private devices = new Map<string, number>(); look: { who: string; why: "device" | "too_fast" }[] = []; private at = 0;
  constructor(private opens: number, private seed: string, private digest: (s: string) => string) {}
  /** `ms` is how long the person took for the small question at the door. */
  come(who: string, device: string, t: number, ms: number): "in_line" | "please_check" | "already" { if (this.seen.has(who)) return "already"; this.seen.add(who); const n = (this.devices.get(device) ?? 0) + 1; this.devices.set(device, n); if (ms < LINES.rush.human_ms) { this.look.push({ who, why: "too_fast" }); return "please_check"; } if (n > LINES.rush.accounts_per_device) { this.look.push({ who, why: "device" }); return "please_check"; } if (t < this.opens) this.early.push({ who, device }); else this.line.push(who); return "in_line"; }
  /** The order drawn by lot: anyone with the published word can work it out again. */
  draw(): string[] { const many = new Set([...this.devices].filter(([, n]) => n > LINES.rush.accounts_per_device).map(([d]) => d)); for (const x of this.early) if (many.has(x.device)) this.look.push({ who: x.who, why: "device" }); this.line = [...this.early.filter((x) => !many.has(x.device)).map((x) => ({ w: x.who, k: this.digest(`${this.seed}|${x.who}`) })).sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.w < b.w ? -1 : 1)).map((x) => x.w), ...this.line]; this.early = []; return this.line; }
  turn(n: number): string[] { const out = this.line.slice(this.at, this.at + n); this.at += out.length; return out; }
  before(who: string): number | null { const i = this.line.indexOf(who); return i < 0 ? null : Math.max(0, i - this.at); }
  /** A person looked and it was a real traveller: they go to the end of the line, no further back. */
  real(who: string): void { this.look = this.look.filter((x) => x.who !== who); this.line.push(who); }
}
