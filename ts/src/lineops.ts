/** What happens around and after the trips of a line in LynkBooking (section 8; blueprint 64.12.12; catalog/lines.v1.json): luggage, a contract with a
 *  school, big groups, two trips joined, a bus that left early, the day's settlement, cash counted, companies that take each other's tickets, a death on
 *  the way and an office that asks. On ts/src/linelive.ts. Money is whole minor units. */
import { bkDate, bkShare, bkWeekday } from "./booklive.js";
import type { LiveLine, LnBagKind, LnOrder, LnRes, LnTicket } from "./linelive.js";
import { LINES } from "./lines.generated.js";

export interface LnBag { id: string; tag: string; ticket: string; kind: LnBagKind; kg: number; price: number; steps: { step: (typeof LINES.bags.steps)[number]; by: string; place: string; t: number }[]; claim: { value: number; pays: number; by: string; yes: string | null } | null }
export interface LnContract { id: string; company: string; routes: readonly string[]; weekdays: readonly number[]; off: readonly string[]; from: string; to: string; day_price: number; people: Set<string>; used: { who: string; trip: string; date: string }[] }
export interface LnCosts { fuel: number; tolls: number; driver: number; other: number }
export interface LnAsked { id: string; office: string; paper: string; ticket: string; by: string; yes: string | null; opened: { by: string; t: number }[] }
const lno = (why: string): LnRes => ({ ok: false, why }), lwhole = (n: number, least = 0): boolean => Number.isSafeInteger(n) && n >= least;

export class LineOps {
  bags = new Map<string, LnBag>(); contracts = new Map<string, LnContract>(); costs = new Map<string, LnCosts>(); asked = new Map<string, LnAsked>(); quiet = new Set<string>(); care: { ticket: string; by: string; t: number; luggage: string[] }[] = [];
  constructor(public L: LiveLine) { L.bags_of = (ids) => { this.follow(); return [...this.bags.values()].filter((b) => ids.has(b.ticket)).map((b) => ({ price: b.price, handed: b.steps.length > 0, kg: b.steps.at(-1)?.step === "given" ? 0 : b.kg })); }; L.load_of = (trip, from, to) => this.load(trip, from, to); }
  private rules(t: LnTicket) { return this.L.route(this.L.trips.get(t.trip)!).rules; }

  // ---- luggage
  /** A ticket cancelled with its luggage: a piece that was never handed in costs nothing. */
  cancel(ticket: string, by: "customer" | "operator", who: string): LnRes & { fee?: number; owed_back?: number } {
    this.follow(); const r = this.L.cancel(ticket, by, who); if (!r.ok) return r; const o = this.L.orders.get(this.L.tickets.get(ticket)!.order)!; for (const b of [...this.bags.values()]) if (b.ticket === ticket && !b.steps.length) { this.bags.delete(b.id); o.extra -= b.price; } return { ...r, owed_back: this.L.settle(o) };
  }
  /** Someone left out of a smaller bus wants the money back: also for luggage that was never handed in. */
  leftOut(ticket: string, by: string): LnRes & { fee?: number; owed_back?: number; on_top?: number } { const L = this.L, t = L.tickets.get(ticket); if (!t || L.onSeat(t.trip, t.seat ?? "").includes(t)) return lno("state"); const on_top = L.onTop(ticket); if (t.state === "boarded") t.state = "live"; return { ...this.cancel(ticket, "operator", by), on_top }; }
  /** The luggage of someone who was given another trip goes with them. */
  follow(): void { for (const b of this.bags.values()) for (let t = this.L.tickets.get(b.ticket)!; t.moved; t = this.L.tickets.get(t.moved)!) b.ticket = t.moved; }
  /** The heaviest load on any part of the way between two stops. */
  load(trip: string, from: number, to: number): number { this.follow(); let most = 0; for (let i = from; i < to; i++) { let kg = 0; for (const b of this.bags.values()) { const t = this.L.tickets.get(b.ticket)!; if (t.trip === trip && t.state !== "cancelled" && t.from <= i && t.to > i) kg += b.kg; } most = Math.max(most, kg); } return most; }
  addBag(ticket: string, kind: LnBagKind, kg: number, by: string): LnRes & { price?: number; tag?: string } {
    const t = this.L.tickets.get(ticket); if (!t || !["live", "boarded"].includes(t.state)) return lno("state"); if (!this.L.may(by, "crew") && by !== t.who) return lno("not_allowed"); const r = this.rules(t).bags, most = r.most_kg[kind]; if (!lwhole(kg, 1)) return lno("not_whole"); if (most !== undefined && kg > most) return lno("too_heavy");
    if (this.load(t.trip, t.from, t.to) + kg > this.L.vehicles.get(this.L.trips.get(t.trip)!.vehicle)!.hold_kg) return lno("no_room"); const had = [...this.bags.values()].filter((b) => b.ticket === ticket && b.kind === "bag" && !b.price).length, free = kind === "bag" && had < r.free && kg <= r.free_kg, price = free ? 0 : r.price[kind]; if (price === undefined) return lno("not_taken");
    const id = this.L.id("bg"), tag = id.slice(2).padStart(6, "0"); this.bags.set(id, { id, tag, ticket, kind, kg, price, steps: [], claim: null }); if (price) { const o = this.L.orders.get(t.order)!; o.extra += price; this.L.settle(o); } return { ok: true, id, price, tag };
  }
  /** Each hand the bag goes through. Steps only go forward; between two buses it may be loaded and moved again. */
  hand(bag: string, step: LnBag["steps"][number]["step"], by: string, place: string): LnRes { const b = this.bags.get(bag); if (!this.L.may(by, "crew")) return lno("not_allowed"); if (!b) return lno("no_bag"); const n = (s: string): number => (LINES.bags.steps as readonly string[]).indexOf(s), last = b.steps.at(-1); if (last?.step === "given" || (!last && step !== "taken") || (last && n(step) <= n(last.step) && !(last.step === "moved" && step === "loaded"))) return lno("step"); b.steps.push({ step, by, place, t: this.L.now() }); return { ok: true }; }
  /** Who had a missing bag last. */
  lastHand(bag: string): LnBag["steps"][number] | null { return this.bags.get(bag)?.steps.at(-1) ?? null; }
  /** A claim for a bag that never came: its value, at most what the rule says, and the price paid for it. A second person says yes. */
  claim(bag: string, value: number, by: string): LnRes & { pays?: number } { const b = this.bags.get(bag); if (!b || b.claim || b.steps.at(-1)?.step === "given" || !lwhole(value, 1)) return lno("state"); if (!this.L.may(by, "desk")) return lno("not_allowed"); const pays = Math.min(value, this.rules(this.L.tickets.get(b.ticket)!).bags.lost_most) + b.price; b.claim = { value, pays, by, yes: null }; return { ok: true, pays }; }
  claimYes(bag: string, by: string): LnRes { const c = this.bags.get(bag)?.claim; if (!c || c.yes) return lno("state"); if (by === c.by || !this.L.may(by, "decide")) return lno("not_allowed"); c.yes = by; return { ok: true }; }

  // ---- a contract: one bill, passes for its own routes and days only
  contract(c: Omit<LnContract, "id" | "used" | "people"> & { people: readonly string[] }, by: string): LnRes { if (!this.L.may(by, "set_up")) return lno("not_allowed"); const id = this.L.id("co"); this.contracts.set(id, { ...c, id, people: new Set(c.people), used: [] }); return { ok: true, id }; }
  ride(contract: string, who: string, trip: string): LnRes { const c = this.contracts.get(contract), t = this.L.trips.get(trip); if (!c || !t || !c.people.has(who)) return lno("not_valid"); if (!c.routes.includes(t.route)) return lno("other_route"); const date = bkDate(t.start, this.L.route(t).stops[0]!.zone); if (date < c.from || date > c.to || !c.weekdays.includes(bkWeekday(date)) || c.off.includes(date)) return lno("not_today"); if (!c.used.some((u) => u.who === who && u.trip === trip)) c.used.push({ who, trip, date }); return { ok: true }; }
  /** The bill of a month: every person on every day of the contract in it, whoever rode or not. */
  bill(contract: string, month: string): { days: number; people: number; amount: number } { const c = this.contracts.get(contract)!, last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate(); let days = 0; for (let d = 1; d <= last; d++) { const x = `${month}-${String(d).padStart(2, "0")}`; if (x >= c.from && x <= c.to && c.weekdays.includes(bkWeekday(x)) && !c.off.includes(x)) days++; } return { days, people: c.people.size, amount: days * c.people.size * c.day_price }; }

  // ---- many groups, many buses
  /** Groups of one town into as few buses as possible, each group whole; a group larger than a bus is named, never cut. */
  static groups(towns: readonly { town: string; groups: readonly { name: string; n: number }[] }[], seats: number): { buses: { town: string; groups: string[]; n: number }[]; too_large: string[] } {
    const buses: { town: string; groups: string[]; n: number }[] = [], too_large: string[] = []; for (const t of towns) { const own: typeof buses = []; for (const g of [...t.groups].sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1))) { if (g.n > seats) { too_large.push(g.name); continue; } const b = own.filter((x) => x.n + g.n <= seats).sort((x, y) => y.n - x.n)[0]; if (b) { b.groups.push(g.name); b.n += g.n; } else own.push({ town: t.town, groups: [g.name], n: g.n }); } buses.push(...own); } return { buses, too_large };
  }
  /** Two half-empty trips of one line made into one, or a clear reason why not. Nothing changes unless all of it holds. */
  joinTrips(keep: string, gone: string, most_wait_min: number, by: string): LnRes & { moved?: string[]; who?: string[] } {
    const L = this.L, a = L.trips.get(keep), b = L.trips.get(gone); if (!L.may(by, "desk")) return lno("not_allowed"); if (!a || !b || a === b || a.route !== b.route || a.state !== "planned" || b.state !== "planned") return lno("no_trip"); if (L.now() >= Math.min(a.start, b.start)) return lno("past"); if (Math.abs(a.start - b.start) > most_wait_min * 60) return lno("too_far"); const go = L.aboard(gone);
    if (go.some((t) => a.closed.has(t.from) || a.closed.has(t.to))) return lno("stop_closed"); const breaks = go.filter((t) => a.start > b.start && L.breaks(t.id, a.start - b.start)).map((t) => t.id); if (breaks.length) return { ok: false, why: "connection", who: breaks }; const free = new Map<string, LnTicket[]>(), fit: [string, string | undefined][] = [];
    for (const t of [...go].sort((x, y) => Number(y.chair) - Number(x.chair) || (y.to - y.from) - (x.to - x.from))) { if (!t.seat) continue; const s = L.free(keep, t.from, t.to, t).find((q) => (free.get(q.no) ?? []).every((z) => z.to <= t.from || z.from >= t.to)); if (!s) return { ok: false, why: "full", who: [t.id] }; free.set(s.no, [...(free.get(s.no) ?? []), t]); fit.push([t.id, s.no]); }
    const moved: string[] = []; for (const [id, seat] of [...fit, ...go.filter((t) => !t.seat).map((t): [string, undefined] => [t.id, undefined])]) { const t = L.tickets.get(id)!, r = L.moveTo(id, { trip: keep, from: t.from, to: t.to, ...(seat ? { seat } : {}) }, by); if (!r.ok) return r; moved.push(r.id!); } b.state = "joined"; L.note("joined", gone, by); return { ok: true, moved };
  }

  // ---- left too early
  /** The real time a bus left a stop. Those who still had a place there, and were in time, are named: the next trip is theirs, or all the money and the
   *  operator's own amount on top. */
  leftAt(trip: string, stop: number, t: number, by: string): LnRes & { early_min?: number; behind?: string[] } { const L = this.L, x = L.trips.get(trip); if (!x || !L.may(by, "crew")) return lno("no_trip"); x.left.set(stop, t); const early = L.at(trip, stop) - t; return { ok: true, early_min: Math.max(0, Math.floor(early / 60)), behind: early > 0 ? L.aboard(trip).filter((k) => k.from === stop && k.state === "live").map((k) => k.id) : [] }; }
  makeWhole(ticket: string, how: "next" | "back", by: string): LnRes & { code?: string; owed_back?: number; on_top?: number } { const L = this.L, t = L.tickets.get(ticket), left = t && L.trips.get(t.trip)!.left.get(t.from); if (!t || t.state !== "live" || left === undefined || left >= L.at(t.trip, t.from)) return lno("state"); const on_top = L.onTop(ticket); if (how === "back") return { ...L.cancel(ticket, "operator", by), on_top }; const n = L.next(t, L.now())[0]; return n ? { ...L.moveTo(ticket, n, by), on_top } : lno("full"); }

  // ---- the night's settlement
  setCosts(trip: string, c: LnCosts, by: string): LnRes { if (!this.L.may(by, "desk")) return lno("not_allowed"); if (!this.L.trips.has(trip) || !Object.values(c).every((n) => lwhole(n))) return lno("not_whole"); this.costs.set(trip, c); return { ok: true }; }
  private commission(o: LnOrder, amount: number): number { return o.source === "lynkbooking" ? bkShare(amount, LINES.commission.transport_bps) : 0; }
  /** What one ticket brought in: its price if it was used or not cancelled, else the fee kept. */
  brought(t: LnTicket): number { return t.moved ? 0 : t.state === "cancelled" ? t.fee : t.price; }
  /** Income, costs and what is left for each owner of a bus, for the trips that started on a day. Every line adds up. */
  night(date: string): { owner: string; trips: number; income: number; commission: number; costs: number; owner_gets: number }[] {
    const L = this.L, out = new Map<string, { owner: string; trips: number; income: number; commission: number; costs: number; owner_gets: number }>(), day = new Map<string, { income: number; commission: number }>(); for (const t of L.trips.values()) if (bkDate(t.start, L.route(t).stops[0]!.zone) === date) day.set(t.id, { income: 0, commission: 0 });
    for (const t of L.tickets.values()) { const x = day.get(t.trip), o = L.orders.get(t.order)!; if (!x || o.state !== "confirmed") continue; const n = this.brought(t); x.income += n; x.commission += this.commission(o, n); }
    for (const [id, x] of day) { const owner = L.vehicles.get(L.trips.get(id)!.vehicle)!.owner, c = this.costs.get(id), costs = c ? c.fuel + c.tolls + c.driver + c.other : 0, r = out.get(owner) ?? { owner, trips: 0, income: 0, commission: 0, costs: 0, owner_gets: 0 }; r.trips += 1; r.income += x.income; r.commission += x.commission; r.costs += costs; r.owner_gets = r.income - r.commission - r.costs; out.set(owner, r); } return [...out.values()].sort((a, b) => (a.owner < b.owner ? -1 : 1));
  }
  /** People counted on each part of the way, tickets seen at the door and cash handed in, side by side. A gap is only shown, never explained. */
  count(trip: string, counted: readonly number[], cash_in: number, cash_sold: number): { parts: { stop: number; counted: number; tickets: number; more: number }[]; most: number; cash_gap: number; please_check: boolean } { const all = this.L.aboard(trip).filter((t) => t.state === "boarded"), parts = counted.map((n, i) => { const tickets = all.filter((t) => t.from <= i && t.to > i).length; return { stop: i, counted: n, tickets, more: n - tickets }; }), most = Math.max(0, ...parts.map((p) => p.more)); return { parts, most, cash_gap: cash_sold - cash_in, please_check: most > 0 || cash_sold !== cash_in }; }

  // ---- companies that take each other's tickets
  /** Tickets one company sold and another carried: the carrier gets the price less the seller's share. Only what was really carried counts. */
  between(a: string, b: string, carried: readonly { sold_by: string; carried_by: string; price: number; travelled: boolean }[], share_bp: number): { a_owes: number; b_owes: number; net: { from: string; to: string; amount: number } | null } { let a_owes = 0, b_owes = 0; for (const x of carried) { if (!x.travelled || x.sold_by === x.carried_by) continue; const n = x.price - bkShare(x.price, share_bp); if (x.sold_by === a && x.carried_by === b) a_owes += n; else if (x.sold_by === b && x.carried_by === a) b_owes += n; } const d = a_owes - b_owes; return { a_owes, b_owes, net: d ? { from: d > 0 ? a : b, to: d > 0 ? b : a, amount: Math.abs(d) } : null }; }

  // ---- a death on the way
  /** Messages stop at once and for good, the part not travelled goes back to whoever paid, the seat is free from the next stop, and the luggage waits. */
  died(ticket: string, stop: number, by: string): LnRes & { owed_back?: number; luggage?: string[] } { const L = this.L, t = L.tickets.get(ticket); if (!t || !L.may(by, "decide")) return lno("not_allowed"); if (!["live", "boarded"].includes(t.state)) return lno("state"); this.quiet.add(t.who); const f = L.route(L.trips.get(t.trip)!).fares[0]!.upto, all = f[t.to]! - f[t.from]!, went = Math.min(t.to, Math.max(t.from, stop)), kept = all ? Math.floor((t.price * (f[went]! - f[t.from]!)) / all) : 0, o = L.orders.get(t.order)!; t.price = kept; if (went > t.from) t.to = went; const luggage = [...this.bags.values()].filter((b) => b.ticket === ticket).map((b) => b.tag); this.care.push({ ticket, by, t: L.now(), luggage }); L.note("care", ticket, by); return { ok: true, owed_back: L.settle(o), luggage }; }
  /** Asked before every message to a traveller. */
  mayWrite(who: string): boolean { return !this.quiet.has(who); }

  // ---- an office that asks
  ask(office: string, paper: string, ticket: string, by: string): LnRes { if (!this.L.may(by, "desk")) return lno("not_allowed"); if (!office.trim() || !paper.trim()) return lno("no_paper"); if (!this.L.tickets.has(ticket)) return lno("no_ticket"); const id = this.L.id("as"); this.asked.set(id, { id, office, paper, ticket, by, yes: null, opened: [] }); return { ok: true, id }; }
  askYes(id: string, by: string): LnRes { const a = this.asked.get(id); if (!a || a.yes) return lno("state"); if (by === a.by || !this.L.may(by, "decide")) return lno("not_allowed"); a.yes = by; return { ok: true }; }
  /** The one record asked for and nothing beside it. Every opening is written down. */
  open(id: string, by: string): { who: string; trip: string; from: string; to: string; seat: string | null; boarded: boolean } | null { const a = this.asked.get(id); if (!a?.yes || !this.L.may(by, "desk")) return null; const t = this.L.tickets.get(a.ticket)!, r = this.L.route(this.L.trips.get(t.trip)!); a.opened.push({ by, t: this.L.now() }); return { who: t.who, trip: t.trip, from: r.stops[t.from]!.name, to: r.stops[t.to]!.name, seat: t.seat, boarded: t.state === "boarded" }; }

  // ---- a border and the year
  /** The list for one side of a border: everyone on board there, with their nation, in seat order. */
  border(trip: string, stop: number): { who: string; nation: string; seat: string | null }[] { return this.L.aboard(trip).filter((t) => t.from <= stop && t.to > stop).map((t) => ({ who: t.who, nation: t.nation, seat: t.seat })).sort((a, b) => ((a.seat ?? "~") < (b.seat ?? "~") ? -1 : 1)); }
  /** All tickets put beside the partner's statement. Every difference is named by its order. */
  year(statement: ReadonlyMap<string, { paid: number; back: number }>): { tickets: number; income: number; commission: number; paid: number; back: number; differ: { order: string; ours: number; theirs: number }[] } { let tickets = 0, income = 0, commission = 0, paid = 0, back = 0; const differ: { order: string; ours: number; theirs: number }[] = [], L = this.L; for (const o of L.orders.values()) { if (o.state !== "confirmed") continue; for (const k of o.tickets) { const t = L.tickets.get(k)!; tickets++; const n = this.brought(t); income += n; commission += this.commission(o, n); } const p = L.paidIn(o), b = o.back.reduce((n, x) => n + x.amount, 0), s = statement.get(o.id); paid += p; back += b; if (!s || s.paid - s.back !== p - b) differ.push({ order: o.id, ours: p - b, theirs: s ? s.paid - s.back : 0 }); } for (const [id, s] of statement) if (!L.orders.has(id)) differ.push({ order: id, ours: 0, theirs: s.paid - s.back }); return { tickets, income, commission, paid, back, differ }; }
}
