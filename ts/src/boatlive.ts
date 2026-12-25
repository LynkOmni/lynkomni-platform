/** What ferries and boats need beyond a line with stops in LynkBooking (section 8; blueprint 64.12.12; catalog/lines.v1.json boat): every limit of a
 *  sailing at once, vehicles and goods, the list of people on board, residents, cabins, berths, storms, a truck company's contract, whole-boat hire, a boat
 *  on request, and a route that closes. Money is whole minor units, lengths whole centimetres, weights whole kilograms; people are only references. It
 *  never says that a crossing is safe: the operator's limits are kept, and the captain decides. */
import { bkDate, bkShare } from "./booklive.js";
import type { LnRes } from "./linelive.js";
import { LINES } from "./lines.generated.js";

const BOAT = LINES.boat, btNo = (why: string): LnRes => ({ ok: false, why }), btWhole = (n: number, least = 0): boolean => Number.isSafeInteger(n) && n >= least;
export type BtKind = (typeof BOAT.kinds)[number];
export interface BtShip { people: number; jackets: number; infant_jackets: number; deck_cm: number; weight_kg: number; lift: boolean; cabins: Readonly<Record<string, number>>; /** Places only the operator gives, for an emergency. */ kept: number }
export interface BtItem { ref: string; kind: BtKind; people: number; infants: number; cm: number; kg: number; resident?: boolean; chair?: boolean; buyer?: string }
export interface BtSailing { id: string; ship: BtShip; leaves: number; zone: string; resident_places: number; items: Map<string, BtItem>; state: "planned" | "cancelled" | "inspection" | "hired"; asks: Set<string>; aboard: Set<string>; closed_by: string | null }

export class LiveBoat {
  sailings = new Map<string, BtSailing>(); residents = new Map<string, string>(); check = new Map<string, string[]>(); log: { t: number; what: string; id: string; by: string; why: string }[] = [];
  constructor(private people: { id: string; role: string }[], public now: () => number) {}
  may(who: string, what: keyof typeof LINES.roles): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && (LINES.roles[what] as readonly string[]).includes(r); }
  note(what: string, id: string, by: string, why = ""): void { this.log.push({ t: this.now(), what, id, by, why }); }
  sail(id: string, ship: BtShip, leaves: number, zone: string, resident_places = 0): BtSailing { const s: BtSailing = { id, ship, leaves, zone, resident_places, items: new Map(), state: "planned", asks: new Set(), aboard: new Set(), closed_by: null }; this.sailings.set(id, s); return s; }

  // ---- every limit at once
  used(s: BtSailing): { people: number; infants: number; cm: number; kg: number; residents: number } { const u = { people: 0, infants: 0, cm: 0, kg: 0, residents: 0 }; for (const i of s.items.values()) { u.people += i.people + i.infants; u.infants += i.infants; u.cm += i.cm; u.kg += i.kg; if (i.resident) u.residents += i.people + i.infants; } return u; }
  /** Why this cannot be sold, or null. `extra` opens the places the operator keeps. */
  why(s: BtSailing, x: BtItem, extra = false): string | null {
    if (s.state !== "planned") return s.state; if (![x.people, x.infants, x.cm, x.kg].every((n) => btWhole(n))) return "not_whole"; const u = this.used(s), h = s.ship, n = x.people + x.infants, open = this.now() >= s.leaves - BOAT.resident_hours * 3600, kept = open || x.resident ? 0 : Math.max(0, s.resident_places - u.residents), had = [...s.items.values()].map((i) => i.kind), all = [...had, x.kind];
    for (const [a, b] of BOAT.forbidden) if (all.includes(a) && all.includes(b) && (x.kind === a || x.kind === b)) return "mix"; if (all.includes("danger") && u.people + n > BOAT.danger_people_most) return "danger_people"; if (x.chair && !h.lift) return "no_lift";
    if (u.people + n + kept + (extra ? 0 : h.kept) > h.people) return kept && u.people + n + (extra ? 0 : h.kept) <= h.people ? "residents_first" : "people"; if (u.infants + x.infants > h.infant_jackets || u.people - u.infants + x.people > h.jackets) return "jackets"; if (u.cm + x.cm > h.deck_cm) return "deck"; return u.kg + x.kg > h.weight_kg ? "weight" : null;
  }
  add(sailing: string, x: BtItem): LnRes { const s = this.sailings.get(sailing); if (!s) return btNo("no_trip"); if (s.items.has(x.ref)) return { ok: true }; if (x.resident && !this.residents.has(x.ref)) return btNo("prove"); const w = this.why(s, x); if (w) return btNo(w); if (x.kind === "car" && x.buyer) { const l = [...this.sailings.values()].reduce((n, y) => n + [...y.items.values()].filter((i) => i.kind === "car" && i.buyer === x.buyer).length, 0); if (l >= BOAT.cars_per_buyer) { this.check.set(x.buyer, [...(this.check.get(x.buyer) ?? []), x.ref]); return btNo("please_check"); } } s.items.set(x.ref, { ...x }); return { ok: true }; }
  drop(sailing: string, ref: string): void { this.sailings.get(sailing)?.items.delete(ref); }
  /** Proved once, kept as a date and never the paper itself. */
  prove(who: string, until: string, by: string): LnRes { if (!this.may(by, "desk")) return btNo("not_allowed"); this.residents.set(who, until); return { ok: true }; }

  // ---- the gate
  /** The real length at the gate: the price of its own step, and its place here or on the next sailing with room. */
  measure(sailing: string, ref: string, cm: number, price: (cm: number) => number, by: string): LnRes & { pays?: number; back?: number; next?: string | null } { const s = this.sailings.get(sailing), x = s?.items.get(ref); if (!s || !x || !this.may(by, "crew") || !btWhole(cm, 1)) return btNo("state"); const step = (n: number): number => Math.ceil(n / BOAT.gate_step_cm) * BOAT.gate_step_cm, d = price(step(cm)) - price(step(x.cm)); if (this.used(s).cm - x.cm + cm > s.ship.deck_cm) { const n = [...this.sailings.values()].filter((y) => y.leaves > s.leaves && this.why(y, { ...x, cm }) === null).sort((a, b) => a.leaves - b.leaves)[0]; return { ok: false, why: "deck", next: n?.id ?? null, pays: Math.max(0, d), back: Math.max(0, -d) }; } x.cm = cm; return { ok: true, pays: Math.max(0, d), back: Math.max(0, -d) }; }
  /** The list beside who really came on board: who is missing, and who is on board and on no list. */
  compare(list: readonly string[], on_board: readonly string[]): { missing: string[]; more: string[]; agrees: boolean } { const l = new Set(list), b = new Set(on_board), missing = [...l].filter((x) => !b.has(x)), more = [...b].filter((x) => !l.has(x)); return { missing, more, agrees: !missing.length && !more.length && on_board.length === b.size }; }
  closeRamp(sailing: string, list: readonly string[], on_board: readonly string[], by: string, reason = ""): LnRes & { missing?: string[]; more?: string[] } { const s = this.sailings.get(sailing); if (!s || !this.may(by, "crew")) return btNo("not_allowed"); const c = this.compare(list, on_board); if (!c.agrees && !(reason.trim() && this.may(by, "decide"))) return { ok: false, why: "list", missing: c.missing, more: c.more }; s.closed_by = by; this.note("ramp", sailing, by, reason); return { ok: true, missing: c.missing, more: c.more }; }
  /** Someone on the list who is still ashore, with the ones they travel with: the crew, the hall and the family get the same line at once. */
  ashore(sailing: string, ref: string, with_whom: readonly string[], by: string): LnRes & { told?: string[] } { const s = this.sailings.get(sailing); if (!s || !this.may(by, "crew")) return btNo("not_allowed"); s.asks.add(ref); this.note("ashore", sailing, by); return { ok: true, told: ["crew", "hall", ...with_whom] }; }
  found(sailing: string, ref: string, by: string): boolean { const s = this.sailings.get(sailing); if (!s?.asks.delete(ref)) return false; this.note("found", sailing, by); return true; }

  // ---- another ship
  /** The spare ship: what does not fit any more is named with what suits it, those who need a lift first. */
  swap(sailing: string, ship: BtShip, by: string): LnRes & { out?: { ref: string; why: string; other: string | null }[] } { const s = this.sailings.get(sailing); if (!s || !this.may(by, "decide")) return btNo("not_allowed"); const all = [...s.items.values()]; s.ship = ship; s.items = new Map(); const out: { ref: string; why: string; other: string | null }[] = []; for (const x of [...all].sort((a, b) => Number(!!b.chair) - Number(!!a.chair))) { const w = this.why(s, x, true); if (!w) { s.items.set(x.ref, x); continue; } const o = [...this.sailings.values()].filter((y) => y !== s && y.leaves >= this.now() && this.why(y, x) === null).sort((a, b) => Math.abs(a.leaves - s.leaves) - Math.abs(b.leaves - s.leaves))[0]; out.push({ ref: x.ref, why: w, other: o?.id ?? null }); } return { ok: true, out }; }
  /** Everyone keeps the same kind of cabin or gets a better one; the best cabins left go to whoever would otherwise get less. `ranks` is from least to best. */
  static cabins(had: readonly { ref: string; kind: string }[], ranks: readonly string[], now: Readonly<Record<string, number>>): { given: Map<string, string>; without: string[] } { const left = new Map(ranks.map((r) => [r, now[r] ?? 0])), given = new Map<string, string>(), without: string[] = []; for (const x of [...had].sort((a, b) => ranks.indexOf(b.kind) - ranks.indexOf(a.kind))) { const r = ranks.slice(ranks.indexOf(x.kind)).find((k) => left.get(k)! > 0); if (!r) { without.push(x.ref); continue; } left.set(r, left.get(r)! - 1); given.set(x.ref, r); } return { given, without }; }

  // ---- storms, tides and turning back
  /** Nobody sails: medicine and food first, then who needs it, then whoever booked first, each on the first later sailing that keeps every limit. */
  storm(gone: readonly string[], first: (x: BtItem) => number, booked: (x: BtItem) => number, by: string, why = ""): LnRes & { plan?: Map<string, string>; without?: string[] } { if (!this.may(by, "decide")) return btNo("not_allowed"); const all: BtItem[] = []; let after = 0; for (const g of gone) { const s = this.sailings.get(g)!; s.state = "cancelled"; after = Math.max(after, s.leaves); all.push(...s.items.values()); } const later = [...this.sailings.values()].filter((s) => s.state === "planned" && s.leaves > after).sort((a, b) => a.leaves - b.leaves), use = later.map((s) => this.used(s)), plan = new Map<string, string>(), without: string[] = [];
    for (const x of all.sort((a, b) => first(a) - first(b) || booked(a) - booked(b))) { const i = later.findIndex((s, k) => { const u = use[k]!, h = s.ship; return u.people + x.people + x.infants + h.kept <= h.people && u.cm + x.cm <= h.deck_cm && u.kg + x.kg <= h.weight_kg && u.infants + x.infants <= h.infant_jackets && this.why(s, x) === null; }); if (i < 0) { without.push(x.ref); continue; } later[i]!.items.set(x.ref, x); const u = use[i]!; u.people += x.people + x.infants; u.infants += x.infants; u.cm += x.cm; u.kg += x.kg; plan.set(x.ref, later[i]!.id); } for (const g of gone) this.note("cancelled", g, by, why); return { ok: true, plan, without }; }
  /** A sailing leaves later. What hangs on it is asked and moved only after a yes. */
  static hangs(plan: readonly { ref: string; kind: string; starts: number; needs_min: number }[], arrives: number): { ref: string; kind: string; by_min: number }[] { return plan.filter((p) => p.starts < arrives + p.needs_min * 60).map((p) => ({ ref: p.ref, kind: p.kind, by_min: Math.ceil((arrives + p.needs_min * 60 - p.starts) / 60) })); }
  /** The ship comes back. Everyone reads the same words, and nobody reads who was ill. */
  turnBack(sailing: string, by: string, private_note: string): LnRes & { shown?: string } { const s = this.sailings.get(sailing); if (!s || !this.may(by, "decide")) return btNo("not_allowed"); s.state = "cancelled"; this.note("turned_back", sailing, by, private_note ? "care" : ""); return { ok: true, shown: "turned_back" }; }
  /** After a light knock both stop for a look. The records up to now get a seal that shows any later change, and nobody is blamed. */
  inspect(sailings: readonly string[], digest: (s: string) => string, by: string): LnRes & { seal?: string; shown?: string } { if (!this.may(by, "decide")) return btNo("not_allowed"); for (const k of sailings) this.sailings.get(k)!.state = "inspection"; this.note("inspection", sailings.join(), by); return { ok: true, seal: this.seal(digest, this.log.length), shown: "inspection" }; }
  seal(digest: (s: string) => string, upto: number): string { let h = ""; for (const l of this.log.slice(0, upto)) h = digest(`${h}|${l.t}|${l.what}|${l.id}|${l.by}|${l.why}`); return h; }
  /** An emergency on a full ship: only the place the operator keeps, only with its yes, and written down. The limits are never passed. */
  urgent(sailing: string, x: BtItem, by: string, reason: string): LnRes { const s = this.sailings.get(sailing); if (!s || !this.may(by, "decide")) return btNo("not_allowed"); if (!reason.trim()) return btNo("reason"); const w = this.why(s, x, true); if (w) return btNo(w); s.items.set(x.ref, x); this.note("urgent", sailing, by, reason); return { ok: true }; }

  // ---- hiring the whole boat
  /** Asked for on a day already sold in part: nothing is promised while one sold place is not solved. */
  hire(sailing: string, solved: ReadonlyMap<string, "moved" | "back">, by: string): LnRes & { open?: number } { const s = this.sailings.get(sailing); if (!s || !this.may(by, "decide")) return btNo("not_allowed"); const open = [...s.items.keys()].filter((k) => !solved.has(k)).length; if (open) return { ok: false, why: "sold", open }; s.items = new Map(); s.state = "hired"; this.note("hired", sailing, by); return { ok: true, open: 0 }; }

  // ---- money
  /** Every charge in the first price. Each names whom it is for. */
  static price(people: { adults: number; children: number; vehicles: number }, fare: { adult: number; child: number; vehicle: number }, charges: readonly { name: string; adult: number; child: number; vehicle: number }[]): { lines: { name: string; amount: number }[]; total: number } { const of = (c: { adult: number; child: number; vehicle: number }): number => people.adults * c.adult + people.children * c.child + people.vehicles * c.vehicle, lines = [{ name: "fare", amount: of(fare) }, ...charges.map((c) => ({ name: c.name, amount: of(c) })).filter((l) => l.amount)]; return { lines, total: lines.reduce((n, l) => n + l.amount, 0) }; }
  /** A truck company's week: what it used at its price, what it left empty beyond its free share at the smaller one. Another number plate is the same place. */
  static week(c: { places: number; price: number; free_bp: number; empty_bp: number }, came: readonly { place: number; plate: string }[]): { used: number; empty: number; free: number; amount: number } { const used = new Set(came.map((x) => x.place).filter((p) => p >= 1 && p <= c.places)).size, empty = c.places - used, free = Math.min(empty, Math.floor((c.places * c.free_bp) / 10000)); return { used, empty, free, amount: used * c.price + bkShare((empty - free) * c.price, c.empty_bp) }; }
  /** Every tenth crossing in a month costs less. One that is given back later leaves the count, and a lower price that was not earned after all is taken off what comes back. */
  static tenth(crossings: readonly { ref: string; price: number; back: boolean }[], every: number, off_bp: number): { price: Map<string, number>; back: number } { const count = (skip: boolean): Map<string, number> => { const m = new Map<string, number>(); let n = 0; for (const c of crossings) { if (skip && c.back) { m.set(c.ref, 0); continue; } n++; m.set(c.ref, n % every === 0 ? c.price - bkShare(c.price, off_bp) : c.price); } return m; }, sum = (m: Map<string, number>): number => [...m.values()].reduce((a, b) => a + b, 0), a = count(false), z = count(true); return { price: z, back: sum(a) - sum(z) }; }
  /** A route that closes for good: every coming ticket back from whoever holds its money, each with its own tracker. */
  static closeRoute(tickets: readonly { ref: string; amount: number; holder: string }[]): { by_holder: Map<string, { n: number; amount: number }>; trackers: Map<string, string> } { const by_holder = new Map<string, { n: number; amount: number }>(), trackers = new Map<string, string>(); for (const t of tickets) { if (trackers.has(t.ref)) continue; const h = by_holder.get(t.holder) ?? { n: 0, amount: 0 }; h.n++; h.amount += t.amount; by_holder.set(t.holder, h); trackers.set(t.ref, `back:${t.ref}`); } return { by_holder, trackers }; }
  /** The part of a river still deep enough, and a bus for the rest: each with its own price. */
  static lowWater(stops: readonly string[], upto: readonly number[], deep_to: number, from: string, to: string, bus: number | null): { boat: { from: string; to: string; price: number } | null; bus: { from: string; to: string; price: number } | null } | null { const a = stops.indexOf(from), b = stops.indexOf(to); if (a < 0 || b <= a) return null; const end = Math.min(b, deep_to), boat = end > a ? { from, to: stops[end]!, price: upto[end]! - upto[a]! } : null; if (end === b && boat) return { boat, bus: null }; return bus === null ? { boat, bus: null } : { boat, bus: { from: boat ? stops[end]! : from, to, price: bus } }; }
}

// ---- one harbour, two berths
/** Who lies where and when. A sailing is sold only while it has its berth; a delay names every sailing that cannot leave any more in time. */
export class Berths {
  slots: { sailing: string; berth: number; from: number; to: number }[] = [];
  constructor(readonly berths: number) {}
  take(sailing: string, from: number, to: number): LnRes & { berth?: number } { for (let b = 1; b <= this.berths; b++) if (this.slots.every((s) => s.berth !== b || s.to <= from || s.from >= to)) { this.slots.push({ sailing, berth: b, from, to }); return { ok: true, berth: b }; } return btNo("no_berth"); }
  /** One ship stays longer. The others are put on a free berth where there is one; whoever has none is named, and is not sold until they do. */
  longer(sailing: string, to: number): { moved: string[]; stop: string[] } { const me = this.slots.find((s) => s.sailing === sailing)!; me.to = to; const moved: string[] = [], stop: string[] = []; for (const s of this.slots.filter((x) => x !== me && x.berth === me.berth && x.from < to && x.to > me.from).sort((a, b) => a.from - b.from)) { this.slots.splice(this.slots.indexOf(s), 1); if (this.take(s.sailing, s.from, s.to).ok) moved.push(s.sailing); else stop.push(s.sailing); } return { moved, stop }; }
  sells(sailing: string): boolean { return this.slots.some((s) => s.sailing === sailing); }
}

// ---- lists kept without a network
export interface BtSeen { device: string; seq: number; what: "ticket" | "weight" | "aboard"; ref: string; n: number; t: number }
/** Every record joins once, in the order it happened. Two weights that differ for one vehicle are named, and the heavier one counts until someone looks. */
export function btJoin(records: readonly BtSeen[]): { tickets: number; aboard: Set<string>; weights: Map<string, number>; differ: string[]; twice: number } { const seen = new Set<string>(), aboard = new Set<string>(), weights = new Map<string, number>(), differ = new Set<string>(), tickets = new Set<string>(); let twice = 0; for (const r of [...records].sort((a, b) => a.t - b.t || a.seq - b.seq)) { const k = `${r.device}|${r.seq}`; if (seen.has(k)) { twice++; continue; } seen.add(k); if (r.what === "ticket") tickets.add(r.ref); else if (r.what === "aboard") aboard.add(r.ref); else { const w = weights.get(r.ref); if (w !== undefined && w !== r.n) differ.add(r.ref); weights.set(r.ref, Math.max(w ?? 0, r.n)); } } return { tickets: tickets.size, aboard, weights, differ: [...differ], twice }; }

// ---- a boat on request
export interface BtRide { ref: string; from: number; to: number; ready: number; by: number }
/** The order of stops that keeps every promised time for everyone on board, or none: then nobody new is promised a place. The soonest finish wins. */
export function btOrder(rides: readonly BtRide[], start: number, now: number, places: number, min: (a: number, b: number) => number): { stops: { stop: number; t: number; on: string[]; off: string[] }[]; ends: number } | null {
  let best: { path: { r: number; off: boolean; t: number }[]; ends: number } | null = null; const state = new Array<0 | 1 | 2>(rides.length).fill(0), path: { r: number; off: boolean; t: number }[] = [], seen = new Map<string, number>();
  const go = (at: number, t: number, aboard: number, done: number): void => {
    if (best && t >= best.ends) return; for (let i = 0; i < rides.length; i++) if (state[i] === 1 && t + min(at, rides[i]!.to) > rides[i]!.by) return; else if (state[i] === 0 && Math.max(t + min(at, rides[i]!.from), rides[i]!.ready) + min(rides[i]!.from, rides[i]!.to) > rides[i]!.by) return;
    if (done === rides.length) { best = { path: path.map((x) => ({ ...x })), ends: t }; return; } const k = `${at}|${state.join("")}`, was = seen.get(k); if (was !== undefined && was <= t) return; seen.set(k, t);
    const next = rides.map((r, i) => ({ i, off: state[i] === 1, to: state[i] === 1 ? r.to : r.from, r })).filter((x) => state[x.i] !== 2 && (x.off || aboard < places)).map((x) => ({ ...x, t: x.off ? t + min(at, x.to) : Math.max(t + min(at, x.to), x.r.ready) })).sort((a, b) => a.t - b.t || a.r.by - b.r.by);
    for (const x of next) { state[x.i] = x.off ? 2 : 1; path.push({ r: x.i, off: x.off, t: x.t }); go(x.to, x.t, aboard + (x.off ? -1 : 1), done + (x.off ? 1 : 0)); path.pop(); state[x.i] = x.off ? 1 : 0; }
  };
  go(start, now, 0, 0); const b = best as { path: { r: number; off: boolean; t: number }[]; ends: number } | null; if (!b) return null; const stops: { stop: number; t: number; on: string[]; off: string[] }[] = []; for (const p of b.path) { const r = rides[p.r]!, stop = p.off ? r.to : r.from, l = stops.at(-1), s = l && l.stop === stop ? l : (stops.push({ stop, t: p.t, on: [], off: [] }), stops.at(-1)!); s.t = Math.max(s.t, p.t); (p.off ? s.off : s.on).push(r.ref); } return { stops, ends: b.ends };
}
/** The day a sailing leaves and the day it arrives, each in its own harbour's time. */
export const btDays = (leaves: number, arrives: number, a: string, b: string): { leaves: string; arrives: string } => ({ leaves: bkDate(leaves, a), arrives: bkDate(arrives, b) });
