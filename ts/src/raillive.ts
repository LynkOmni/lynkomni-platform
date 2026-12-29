/** What trains need beyond a line with stops in LynkBooking (section 8; blueprint 64.12.12; catalog/lines.v1.json rail): a train that divides, three
 *  companies on one trip, connections, sleepers, passes, platforms, delay money, help at both ends, bicycles, a new timetable, replacement buses, groups,
 *  a supplier that answers late or wrong, and moving in. On ts/src/linelive.ts. Money is whole minor units; people are only references. */
import { bkDate, bkDay, bkMinute, bkShare } from "./booklive.js";
import type { LiveLine, LnPerson, LnRes, LnTicket } from "./linelive.js";
import { LINES } from "./lines.generated.js";

const RLX = LINES.rail, rlNo = (why: string): LnRes => ({ ok: false, why }), rlWhole = (n: number, least = 0): boolean => Number.isSafeInteger(n) && n >= least;

// ---- things that take a place on a part of the way: bicycles, cars, cabins
/** Places counted by the part of the way. A party gets all it asks for or a clear no. */
export class PlaceStock {
  private used: number[]; readonly held = new Map<string, { from: number; to: number; n: number }>();
  constructor(readonly places: number, parts: number) { this.used = new Array<number>(parts).fill(0); }
  free(from: number, to: number): number { return this.places - Math.max(0, ...this.used.slice(from, to)); }
  take(ref: string, from: number, to: number, n: number): LnRes { if (this.held.has(ref)) return { ok: true }; if (!rlWhole(n, 1) || !(to > from)) return rlNo("not_whole"); if (this.free(from, to) < n) return rlNo("full"); for (let i = from; i < to; i++) this.used[i]! += n; this.held.set(ref, { from, to, n }); return { ok: true }; }
  give(ref: string): void { const h = this.held.get(ref); if (!h) return; for (let i = h.from; i < h.to; i++) this.used[i]! -= h.n; this.held.delete(ref); }
}

// ---- one trip with several companies
export interface RlLeg { company: string; price: number; /** What its own rule keeps when the traveller cannot come any more. */ keeps_bp: number }
export interface RlRule { change: "free" | "fee" | "never"; fee_bp: number }
export interface RlOption { id: string; price: number; minutes: number; changes: number; grams: number | null; /** Where the figure for emissions comes from. */ source: string }
export interface RlSleeper { ref: string; n: number; kind: "family" | "women" | "any" }

export interface RlWhole { platforms: Record<string, { stop: number; platform: string; was: string | null; version: number }>; claims: Record<string, number>; helps: Record<string, { trip: string; from: string; to: string }>; staff?: Record<string, number>; ramps?: Record<string, boolean> }

export class LiveRail {
  trains = new Map<string, { number: string; parts: string[] }>(); platforms = new Map<string, { stop: number; platform: string; was: string | null; version: number }>(); claims = new Map<string, number>(); helped = new Set<string>();
  ramps = new Set<string>(); private staff = new Map<string, number>(); helps = new Map<string, { trip: string; from: string; to: string }>(); extras: { ticket: string; what: string; price: number; back: boolean }[] = [];
  constructor(public L: LiveLine) {}

  /** What the cloud knows of platforms, help and money for a delay (ts/src/linecloud.ts). */
  whole(x: RlWhole): void { this.platforms = new Map(Object.entries(x.platforms)); this.claims = new Map(Object.entries(x.claims)); this.helps = new Map(Object.entries(x.helps)); this.staff = new Map(Object.entries(x.staff ?? {})); this.ramps = new Set(Object.keys(x.ramps ?? {})); this.helped = new Set(Object.keys(x.helps).flatMap((k) => this.L.tickets.get(k)?.who ?? [])); }

  // ---- a train that divides
  /** Its parts are trips that share the way until they part. */
  train(id: string, number: string, parts: readonly string[]): LnRes { if (!parts.length || parts.some((p) => !this.L.trips.has(p))) return rlNo("no_trip"); this.trains.set(id, { number, parts: [...parts] }); return { ok: true, id }; }
  /** The parts that go from here to there, the emptiest first, so a party stays whole. */
  partsFor(id: string, from: string, to: string): { trip: string; from: number; to: number; free: number }[] {
    const out: { trip: string; from: number; to: number; free: number }[] = []; for (const p of this.trains.get(id)?.parts ?? []) { const s = this.L.route(this.L.trips.get(p)!).stops, a = s.findIndex((x) => x.name === from), b = s.findIndex((x) => x.name === to); if (a >= 0 && b > a) out.push({ trip: p, from: a, to: b, free: this.L.free(p, a, b).length }); } return out.sort((x, y) => y.free - x.free);
  }
  seat(id: string, from: string, to: string, people: readonly LnPerson[], customer: string, key: string): LnRes & { trip?: string; total?: number } { const l = this.partsFor(id, from, to); if (!l.length) return rlNo("stops"); let last: LnRes = rlNo("full"); for (const p of l) { const h = this.L.hold(p.trip, p.from, p.to, people, { customer, key, source: "own_link" }); if (h.ok) return { ...h, trip: p.trip }; last = h; } return last; }
  /** Every train with this number that was due on a day, by its own planned time: two of them are two trains. */
  byNumber(number: string, date: string): { id: string; planned: number }[] { return [...this.trains].filter(([, t]) => t.number === number).map(([id, t]) => ({ id, planned: this.L.trips.get(t.parts[0]!)!.start, late: this.L.trips.get(t.parts[0]!)!.late_s, zone: this.L.route(this.L.trips.get(t.parts[0]!)!).stops[0]!.zone })).filter((x) => bkDate(x.planned, x.zone) === date || bkDate(x.planned + x.late, x.zone) === date).map(({ id, planned }) => ({ id, planned })).sort((a, b) => a.planned - b.planned); }

  // ---- three companies, one trip
  /** Who owes what when one part fails: that part comes back whole from its company; each later part gives back what its own rule allows, and on one
   *  ticket the company that failed pays the rest. */
  static fails(legs: readonly RlLeg[], at: number, one_ticket: boolean): { company: string; leg: number; pays: number; why: "failed" | "own_rule" | "caused" }[] {
    const out: { company: string; leg: number; pays: number; why: "failed" | "own_rule" | "caused" }[] = [], bad = legs[at]!; legs.forEach((l, i) => { if (i < at) return; if (i === at) { out.push({ company: l.company, leg: i, pays: l.price, why: "failed" }); return; } const keeps = bkShare(l.price, l.keeps_bp); if (l.price - keeps) out.push({ company: l.company, leg: i, pays: l.price - keeps, why: "own_rule" }); if (keeps && one_ticket) out.push({ company: bad.company, leg: i, pays: keeps, why: "caused" }); }); return out;
  }
  /** Changing one part of a booking by that part's own rule: the fee, the difference, or a clear no. */
  static change(rule: RlRule, was: number, now: number): LnRes & { pays?: number; back?: number } { if (rule.change === "never") return rlNo("fixed"); const fee = rule.change === "free" ? 0 : bkShare(was, rule.fee_bp), d = now + fee - was; return { ok: true, pays: Math.max(0, d), back: Math.max(0, -d) }; }
  /** A reservation fee paid twice: the company that really held the seat keeps its own, the other gives it back. */
  static twice(paid: readonly { company: string; trip: string; seat: string; amount: number; ref: string }[], held_by: string): { company: string; amount: number; ref: string }[] { const seen = new Map<string, typeof paid[number][]>(); for (const p of paid) { const k = `${p.trip}|${p.seat}`, l = seen.get(k); if (l) { if (!l.some((x) => x.ref === p.ref)) l.push(p); } else seen.set(k, [p]); } return [...seen.values()].flatMap((l) => { if (l.length < 2) return []; const keep = l.find((x) => x.company === held_by) ?? l[0]!; return l.filter((x) => x !== keep).map(({ company, amount, ref }) => ({ company, amount, ref })); }); }

  // ---- a connection
  /** Before the first train arrives: whoever would miss the second one is moved now, with a seat if one exists. */
  connect(first: string, second: string, by: string): LnRes & { code?: string; late_min?: number; kept?: boolean; full?: string } {
    const a = this.L.tickets.get(first), b = this.L.tickets.get(second); if (!a || !b || b.state !== "live") return rlNo("state"); const there = this.L.at(a.trip, a.to, true) + RLX.change_min * 60; if (there <= this.L.at(b.trip, b.from, true)) return { ok: true, kept: true }; const n = this.L.next(b, there)[0]; if (n) return { ...this.L.moveTo(second, n, by), kept: false };
    const later = [...this.L.trips.values()].filter((t) => t.route === this.L.trips.get(b.trip)!.route && t.state === "planned" && this.L.at(t.id, b.from) >= there).sort((x, y) => x.start - y.start)[0]; return { ok: false, why: "no_seat", ...(later ? { full: later.id } : {}) };
  }

  // ---- a sleeper
  /** Families have a cabin of their own, women who ask for it only women beside them, a party is never split, and the fewest cabins are used. */
  static cabins(parties: readonly RlSleeper[], cabins: number, beds: number = RLX.cabin_beds): { ok: boolean; cabins: { kind: RlSleeper["kind"]; who: string[]; n: number }[]; without: string[]; empty: number } {
    const out: { kind: RlSleeper["kind"]; who: string[]; n: number }[] = [], without: string[] = []; for (const kind of ["family", "women", "any"] as const) for (const p of parties.filter((x) => x.kind === kind).sort((a, b) => b.n - a.n)) { if (p.n > beds) { without.push(p.ref); continue; } const c = kind === "family" ? undefined : out.filter((x) => x.kind === kind && x.n + p.n <= beds).sort((a, b) => b.n - a.n)[0]; if (c) { c.who.push(p.ref); c.n += p.n; } else if (out.length < cabins) out.push({ kind, who: [p.ref], n: p.n }); else without.push(p.ref); } return { ok: !without.length, cabins: out, without, empty: out.reduce((n, c) => n + beds - c.n, 0) };
  }

  // ---- passes, cards and people who travel every day
  /** The days a pass has used. A night train that starts in the evening and arrives after the night hour uses only the day it starts. */
  static passDays(rides: readonly { start: number; end: number }[], zone: string): string[] { const days = new Set<string>(); for (const r of rides) { const d = bkDate(r.start, zone), e = bkDate(r.end, zone); days.add(d); if (e === d) continue; if (!(bkMinute(r.start, zone) >= RLX.night.from_hour * 60 && bkMinute(r.end, zone) >= RLX.night.to_hour * 60 && e === bkDay(d, 1))) days.add(e); } return [...days].sort(); }
  /** A card's share off counts only for a part that is travelled while the card is valid. */
  static withCard(parts: readonly { price: number; date: string }[], card: { bp: number; until: string }): { price: number; off: number }[] { return parts.map((p) => { const off = p.date <= card.until ? bkShare(p.price, card.bp) : 0; return { price: p.price - off, off }; }); }
  /** A month of tickets for a company's people, by the days each had one, and the part each side pays. */
  static month(month: string, price: number, employer_bp: number, people: readonly { who: string; from: string; to: string | null }[]): { people: number; total: number; employer: number; staff: number; each: Map<string, { days: number; price: number; employer: number }> } {
    const n = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate(), first = `${month}-01`, last = `${month}-${n}`, each = new Map<string, { days: number; price: number; employer: number }>(); let total = 0, employer = 0; for (const p of people) { const a = p.from > first ? p.from : first, z = p.to && p.to < last ? p.to : last; if (a > z) continue; const days = Number(z.slice(8)) - Number(a.slice(8)) + 1, own = Math.floor((price * days * 2 + n) / (2 * n)), e = bkShare(own, employer_bp); each.set(p.who, { days, price: own, employer: e }); total += own; employer += e; } return { people: each.size, total, employer, staff: total - employer, each };
  }

  // ---- one truth about a platform
  /** The platform of a trip at a stop. Phones, boards and the voice all read this one record; a late change asks staff to help whoever cannot see it. */
  platform(trip: string, stop: number, platform: string, by: string): LnRes & { help?: string[] } { if (!this.L.may(by, "crew")) return rlNo("not_allowed"); const k = `${trip}|${stop}`, x = this.platforms.get(k); if (x?.platform === platform) return { ok: true, help: [] }; this.platforms.set(k, { stop, platform, was: x?.platform ?? null, version: (x?.version ?? 0) + 1 }); const soon = this.L.at(trip, stop, true) - this.L.now() <= RLX.platform_help_min * 60; return { ok: true, help: x && soon ? this.L.aboard(trip).filter((t) => t.from === stop && t.state === "live" && this.helped.has(t.who)).map((t) => t.id) : [] }; }
  say(trip: string, stop: number, way: "phone" | "board" | "voice"): { way: string; platform: string; was: string | null; leaves: number; version: number } | null { const x = this.platforms.get(`${trip}|${stop}`); return x ? { way, platform: x.platform, was: x.was, leaves: this.L.at(trip, stop, true), version: x.version } : null; }

  // ---- money for a delay
  /** Every ticket on a late trip gets its share by itself, once; a longer delay later adds only the rest. */
  delay(trip: string, late_min: number, by: string): LnRes & { made?: { ticket: string; amount: number }[] } { if (!this.L.may(by, "desk")) return rlNo("not_allowed"); const bp = RLX.delay.filter((d) => late_min >= d.from_min).at(-1)?.bp ?? 0, made: { ticket: string; amount: number }[] = []; if (bp) for (const t of this.L.aboard(trip)) { const all = bkShare(t.price, bp), had = this.claims.get(t.id) ?? 0; if (all <= had) continue; this.claims.set(t.id, all); const o = this.L.orders.get(t.order)!; o.extra -= all - had; this.L.settle(o); made.push({ ticket: t.id, amount: all - had }); } return { ok: true, made }; }

  // ---- help at both ends
  setHelp(stop: string, date: string, people: number, ramp: boolean): void { this.staff.set(`${stop}|${date}`, people); if (ramp) this.ramps.add(stop); else this.ramps.delete(stop); }
  /** The place, the ramp and the people at both ends, all or nothing. What is missing is named. */
  withHelp(trip: string, from: number, to: number, who: string, key: string): LnRes & { missing?: string[]; total?: number } {
    const r = this.L.route(this.L.trips.get(trip)!), ends = [from, to].map((i) => ({ name: r.stops[i]!.name, day: bkDate(this.L.at(trip, i), r.stops[i]!.zone) })), missing: string[] = []; if (!this.L.free(trip, from, to, { chair: true }).some((s) => s.kind === "wheelchair")) missing.push("place"); for (const e of ends) { if (!this.ramps.has(e.name)) missing.push(`ramp:${e.name}`); if (!((this.staff.get(`${e.name}|${e.day}`) ?? 0) > 0)) missing.push(`help:${e.name}`); } if (missing.length) return { ok: false, why: "help", missing };
    const h = this.L.hold(trip, from, to, [{ who, age: 30, chair: true }], { customer: who, key, source: "own_link" }); if (!h.ok) return h; for (const e of ends) { const k = `${e.name}|${e.day}`; this.staff.set(k, this.staff.get(k)! - 1); } this.helps.set(h.id!, { trip, from: ends[0]!.name, to: ends[1]!.name }); return h;
  }

  /** The same for someone who has a ticket already: a ramp and a person at both ends, or nothing. */
  helpFor(ticket: string): LnRes { const t = this.L.tickets.get(ticket); if (!t || t.state !== "live") return rlNo("state"); if (this.helps.has(ticket)) return { ok: true }; const r = this.L.route(this.L.trips.get(t.trip)!), ends = [t.from, t.to].map((i) => ({ name: r.stops[i]!.name, k: `${r.stops[i]!.name}|${bkDate(this.L.at(t.trip, i), r.stops[i]!.zone)}` })); if (ends.some((e) => !this.ramps.has(e.name) || !((this.staff.get(e.k) ?? 0) > 0))) return rlNo("help"); for (const e of ends) this.staff.set(e.k, this.staff.get(e.k)! - 1); this.helps.set(ticket, { trip: t.trip, from: ends[0]!.name, to: ends[1]!.name }); this.helped.add(t.who); return { ok: true }; }

  // ---- a new timetable
  /** Every ticket sold against the new times. Only a change the traveller would feel is told, once for each person and trip. */
  static retimed(tickets: readonly { id: string; who: string; trip: string; from: string; to: string }[], was: ReadonlyMap<string, ReadonlyMap<string, number>>, now: ReadonlyMap<string, ReadonlyMap<string, number>>, feel_min = 5): { same: number; told: Map<string, { trip: string; what: "earlier" | "later" | "gone"; min: number }[]> } {
    let same = 0; const told = new Map<string, { trip: string; what: "earlier" | "later" | "gone"; min: number }[]>(); for (const t of tickets) { const a = was.get(t.trip)!, b = now.get(t.trip), x = b?.get(t.from), y = b?.get(t.to); let c: { trip: string; what: "earlier" | "later" | "gone"; min: number } | null = null; if (x === undefined || y === undefined) c = { trip: t.trip, what: "gone", min: 0 }; else { const d = x - a.get(t.from)!, e = y - a.get(t.to)!; if (d < 0) c = { trip: t.trip, what: "earlier", min: -d }; else if (Math.max(d, e) >= feel_min) c = { trip: t.trip, what: "later", min: Math.max(d, e) }; } if (!c) { same++; continue; } const l = told.get(t.who) ?? []; if (!l.some((z) => z.trip === t.trip)) l.push(c); told.set(t.who, l); } return { same, told };
  }

  // ---- two tickets for one train
  /** Two tickets that cost less than one, only on a train that really stops there, and always with what is lost: a missed second part is nobody's fault. */
  static split(stops: readonly string[], from: string, to: string, fare: (a: string, b: string) => number | null): { at: string; price: number; saves_bp: number; risk: "two_contracts" } | null { const a = stops.indexOf(from), b = stops.indexOf(to), one = fare(from, to); if (a < 0 || b <= a || one === null) return null; let best: { at: string; price: number } | null = null; for (let i = a + 1; i < b; i++) { const x = fare(from, stops[i]!), y = fare(stops[i]!, to); if (x === null || y === null) continue; if (x + y < (best?.price ?? one)) best = { at: stops[i]!, price: x + y }; } return best && { ...best, saves_bp: Math.floor(((one - best.price) * 10000) / one), risk: "two_contracts" }; }
  /** The best of each kind. Without a source for the emissions nothing is called the greenest. */
  static best(l: readonly RlOption[]): { cheapest: string; fastest: string; fewest: string; greenest: { id: string; source: string } | null } { const by = (f: (o: RlOption) => number, list = l): RlOption => [...list].sort((a, b) => f(a) - f(b) || a.price - b.price || a.minutes - b.minutes || (a.id < b.id ? -1 : 1))[0]!, known = l.filter((o) => o.grams !== null && o.source), g = known.length ? by((o) => o.grams!, known) : null; return { cheapest: by((o) => o.price).id, fastest: by((o) => o.minutes).id, fewest: by((o) => o.changes).id, greenest: g && { id: g.id, source: g.source } }; }

  // ---- someone who gets on later than booked
  /** The train left a stop: seats of people who still did not come are free only after the stops the rule keeps them for. */
  left(trip: string, stop: number, by: string): string[] { const out: string[] = []; for (const t of this.L.aboard(trip)) if (t.state === "live" && t.seat && t.seen === null && stop >= t.from + RLX.keep_seat_stops && stop < t.to && this.L.reseat(t.id, null, by).ok) out.push(t.id); return out; }
  /** Someone with a ticket gets on at a later stop of their own way. */
  boardLate(ticket: string, stop: number, by: string): LnRes & { seat?: string | null } { const t = this.L.tickets.get(ticket); if (!t || t.state !== "live" || stop < t.from || stop >= t.to) return rlNo("wrong_stop"); t.seen = this.L.now(); t.seen_by = by; t.state = "boarded"; if (!t.seat) { const s = this.L.free(t.trip, stop, t.to, t)[0]; if (s) { const was = t.from; t.from = stop; this.L.reseat(t.id, s.no, by); t.from = was; } } return { ok: true, seat: t.seat }; }

  // ---- buses instead of a train
  /** Everyone is asked what they need; nobody's need is guessed from what is known about them. Places go to answered needs, then to whoever booked first. */
  static buses(people: readonly { ref: string; n: number; booked: number; answer?: "none" | "baby" | "ill" | "flight" }[], places: number, over: boolean): { ask: string[]; first: string[]; next: string[] } { const ask = people.filter((p) => p.answer === undefined).map((p) => p.ref); if (ask.length && !over) return { ask, first: [], next: [] }; const first: string[] = [], next: string[] = []; let left = places; for (const p of [...people].sort((a, b) => Number(!b.answer || b.answer === "none" ? 0 : 1) - Number(!a.answer || a.answer === "none" ? 0 : 1) || a.booked - b.booked)) if (p.n <= left) { left -= p.n; first.push(p.ref); } else next.push(p.ref); return { ask: over ? [] : ask, first, next }; }

  // ---- what is sold with the ticket
  extra(ticket: string, what: string, price: number): LnRes { const t = this.L.tickets.get(ticket); if (!t || !rlWhole(price, 1)) return rlNo("not_whole"); const o = this.L.orders.get(t.order)!; o.extra += price; this.L.settle(o); this.extras.push({ ticket, what, price, back: false }); return { ok: true }; }
  /** An extra that is not given after all comes back whole. */
  noExtra(trip: string, what: string, by: string): { ticket: string; back: number }[] { if (!this.L.may(by, "desk")) return []; const out: { ticket: string; back: number }[] = []; for (const e of this.extras) { const t = this.L.tickets.get(e.ticket)!; if (e.back || e.what !== what || t.trip !== trip) continue; e.back = true; const o = this.L.orders.get(t.order)!; o.extra -= e.price; this.L.settle(o); out.push({ ticket: e.ticket, back: e.price }); } return out; }
  /** First class withdrawn: another seat, and exactly what the better seat had cost on that ticket. */
  noFirst(trip: string, age: (t: LnTicket) => number, by: string): { ticket: string; back: number; seat: string | null }[] { const v = this.L.vehicles.get(this.L.trips.get(trip)!.vehicle)!, out: { ticket: string; back: number; seat: string | null }[] = []; for (const t of this.L.aboard(trip)) { const s = v.seats.find((x) => x.no === t.seat); if (!s?.add) continue; const o = this.L.orders.get(t.order)!, had = this.L.price(trip, t.from, t.to, { age: age(t) }, s.add, "", o.made).total, now = this.L.price(trip, t.from, t.to, { age: age(t) }, 0, "", o.made).total, free = this.L.free(trip, t.from, t.to, t).find((x) => !x.add) ?? null; this.L.reseat(t.id, free?.no ?? null, by); t.price -= had - now; this.L.settle(o); out.push({ ticket: t.id, back: had - now, seat: t.seat }); } return out; }

  // ---- a big group
  /** How many leaders travel free with so many who pay. */
  static freeLeaders(paying: number, leaders: number, per: number = RLX.free_leader_per): number { return Math.min(leaders, Math.floor(paying / per)); }
  /** Applies it to a group still to be paid: as many grown-ups as the rule allows travel free, the rest pay. */
  leadersFree(order: string, by: string): LnRes & { free?: number; total?: number } { const o = this.L.orders.get(order); if (!o || o.state !== "held" || !this.L.may(by, "desk")) return rlNo("state"); const l = o.tickets.map((k) => this.L.tickets.get(k)!), up = l.filter((t) => t.age === "adult" || t.age === "senior"), free = LiveRail.freeLeaders(l.length - up.length, up.length); for (const t of up.slice(0, free)) { o.total -= t.price; t.price = 0; } return { ok: true, free, total: o.total }; }
  /** A name comes late or changes; the seat and the price stay. */
  name(ticket: string, who: string, by: string): LnRes { const t = this.L.tickets.get(ticket); if (!t || t.state !== "live" || !who.trim()) return rlNo("state"); if (by !== this.L.orders.get(t.order)!.customer && !this.L.may(by, "desk")) return rlNo("not_allowed"); if (this.L.now() >= this.L.at(t.trip, t.from)) return rlNo("past"); t.who = who; return { ok: true }; }

  // ---- the way ahead is closed
  /** The train ends at a safe stop: one message for all, the part not travelled comes back, and the way home is named. */
  endAt(trip: string, stop: number, by: string): LnRes & { people?: { ticket: string; back: number; home: string | null }[]; version?: number } {
    const L = this.L, x = L.trips.get(trip); if (!x || !L.may(by, "decide")) return rlNo("not_allowed"); const r = L.route(x), f = r.fares[0]!.upto, arrive = L.at(trip, stop, true), people: { ticket: string; back: number; home: string | null }[] = []; for (const t of L.aboard(trip)) { if (t.to <= stop) continue; const all = f[t.to]! - f[t.from]!, went = Math.max(t.from, stop), kept = all ? Math.floor((t.price * (f[went]! - f[t.from]!)) / all) : 0, back = t.price - kept, a = r.stops[stop]!.name, b = r.stops[t.from]!.name;
      const home = t.from >= stop ? null : [...L.trips.values()].filter((y) => { if (y.state !== "planned" || y.id === trip) return false; const s = L.route(y).stops, i = s.findIndex((q) => q.name === a), j = s.findIndex((q) => q.name === b); return i >= 0 && j > i && L.at(y.id, i) >= arrive && L.free(y.id, i, j, t).length > 0; }).sort((p, q) => p.start - q.start)[0]?.id ?? null; t.price = kept; t.to = went > t.from ? went : t.to; L.settle(L.orders.get(t.order)!); people.push({ ticket: t.id, back, home }); } for (let i = stop + 1; i < r.stops.length; i++) x.closed.add(i); L.note("ends", trip, by); return { ok: true, people, version: 1 };
  }

  // ---- many trains dropped at once
  /** A new plan for everyone: who has the fewest ways left chooses first, then whoever booked first; places are counted on every part of the way. */
  static replan(parties: readonly { ref: string; n: number; from: number; to: number; after: number; booked: number }[], trains: readonly { id: string; leaves: readonly (number | null)[]; seats: number }[]): { plan: Map<string, string>; without: string[] } {
    const left = trains.map((t) => new Array<number>(t.leaves.length - 1).fill(t.seats)), order = trains.map((_, i) => i), ways = new Map<string, number[]>(), at = (p: { from: number; to: number; after: number }): number[] => { const k = `${p.from}|${p.to}|${p.after}`; let w = ways.get(k); if (!w) { w = order.filter((i) => { const l = trains[i]!.leaves, a = l[p.from]; return a !== null && a !== undefined && l[p.to] !== null && l[p.to] !== undefined && a >= p.after; }).sort((x, y) => trains[x]!.leaves[p.from]! - trains[y]!.leaves[p.from]!); ways.set(k, w); } return w; };
    const plan = new Map<string, string>(), without: string[] = []; for (const { p, w } of parties.map((p) => ({ p, w: at(p) })).sort((a, b) => a.w.length - b.w.length || a.p.booked - b.p.booked)) { const i = w.find((k) => { const l = left[k]!; for (let s = p.from; s < p.to; s++) if (l[s]! < p.n) return false; return true; }); if (i === undefined) { without.push(p.ref); continue; } for (let s = p.from; s < p.to; s++) left[i]![s]! -= p.n; plan.set(p.ref, trains[i]!.id); } return { plan, without };
  }
}

// ---- a supplier that answers late, or wrong
/** The true state of an order at a railway: paid is not yet a ticket. */
export class RailOrders {
  orders = new Map<string, { id: string; amount: number; paid: string | null; ticket: string | null; state: "held" | "paying" | "making" | "booked" | "failed"; since: number; owed_back: number }>();
  constructor(private now: () => number) {}
  place(id: string, amount: number): void { if (!this.orders.has(id)) this.orders.set(id, { id, amount, paid: null, ticket: null, state: "held", since: this.now(), owed_back: 0 }); }
  send(id: string): void { const o = this.orders.get(id); if (o?.state === "held") o.state = "paying"; }
  paid(id: string, ref: string): void { const o = this.orders.get(id); if (!o || o.paid) return; o.paid = ref; o.since = this.now(); if (o.state === "failed") o.owed_back = o.amount; else o.state = "making"; }
  ticket(id: string, number: string): void { const o = this.orders.get(id); if (!o || !number || o.state !== "making") return; o.ticket = number; o.state = "booked"; }
  failed(id: string): void { const o = this.orders.get(id); if (!o || o.state === "booked" || o.state === "failed") return; o.state = "failed"; if (o.paid) o.owed_back = o.amount; }
  /** What the traveller sees: never booked before the ticket's own number is here. */
  shown(id: string): { state: string; waits_min: number } { const o = this.orders.get(id)!; return { state: o.state, waits_min: o.state === "making" ? Math.floor((this.now() - o.since) / 60) : 0 }; }
}
/** Prices that a supplier sends. An answer older than the rule allows, or one from another day, stops the sale; whoever paid a price they were shown keeps it. */
export class PriceGuard {
  open = true; sold: { ref: string; shown: number; right: number | null }[] = []; private last = "";
  constructor(private now: () => number, private zone: string) {}
  answer(price: number, made_at: number): LnRes & { price?: number } { const fresh = this.now() - made_at <= RLX.stale_s && bkDate(made_at, this.zone) === bkDate(this.now(), this.zone); if (!fresh) { this.open = false; this.last = "stale"; return rlNo("stale"); } this.open = true; this.last = ""; return { ok: true, price }; }
  sell(ref: string, shown: number): LnRes { if (!this.open) return rlNo(this.last); this.sold.push({ ref, shown, right: null }); return { ok: true }; }
  /** The right price became known later: the buyer pays nothing more, gets back what was too much, and the supplier is asked for the rest. */
  right(ref: string, price: number): { back: number; supplier_owes: number } { const s = this.sold.find((x) => x.ref === ref)!; s.right = price; return { back: Math.max(0, s.shown - price), supplier_owes: Math.max(0, price - s.shown) }; }
}

// ---- a railway that moves in
/** Many journeys joined at once: seats are checked on every part of the way, and every total is put beside the old system's own. */
export class RailMoveIn {
  private seat: Int32Array; private words: number; rows = 0; money = 0; by_route = new Map<number, { n: number; money: number }>(); clash: number[] = []; bad: number[] = [];
  constructor(private stops: number, private trips: number, private seats: number) { this.words = Math.ceil((stops - 1) / 31); this.seat = new Int32Array(trips * seats * this.words); }
  /** One journey. A seat taken twice or a row that cannot be true is named and not counted. */
  row(i: number, route: number, trip: number, seat: number, from: number, to: number, price: number): void {
    if (!(from >= 0 && to > from && to < this.stops && trip >= 0 && trip < this.trips && seat >= 0 && seat < this.seats && rlWhole(price))) { this.bad.push(i); return; } const at = (trip * this.seats + seat) * this.words; for (let s = from; s < to; s++) if (this.seat[at + Math.floor(s / 31)]! & (1 << (s % 31))) { this.clash.push(i); return; } for (let s = from; s < to; s++) this.seat[at + Math.floor(s / 31)]! |= 1 << (s % 31);
    this.rows++; this.money += price; const r = this.by_route.get(route); if (r) { r.n++; r.money += price; } else this.by_route.set(route, { n: 1, money: price });
  }
  /** The routes whose count or money differ from the old system. */
  differ(old: ReadonlyMap<number, { n: number; money: number }>): number[] { return [...new Set([...old.keys(), ...this.by_route.keys()])].filter((r) => old.get(r)?.n !== this.by_route.get(r)?.n || old.get(r)?.money !== this.by_route.get(r)?.money).sort((a, b) => a - b); }
}
