/** The day of a flight and big groups (LynkBooking section 8; blueprint 64.12): check-in and boarding passes, how a flight is doing, and one price for ten people or more. The airline or the signed partner answers; a page
 *  only shows the answer. Rules: catalog/travel.v1.json checkin and groups. */
import type { LiveFlights, TvOffer, TvOrder } from "./flightlive.js";
import { TRAVEL } from "./travel.generated.js";

/** What the airline or the flight-data partner says of one flight now. */
export interface TdStatus { state: "on_time" | "late" | "off" | "landed"; dep: number; arr: number; terminal: string; gate: string; belt: string }
const TD = TRAVEL.checkin;
/** The next way that was not flown, and whether its check-in is open. */
export function tdCheckIn(F: LiveFlights, o: TvOrder, now: number): { slice: number; opens: number; closes: number; state: "early" | "open" | "closed" } | null {
  const slice = o.offer.slices.findIndex((_, i) => !o.flown.includes(i)); if (o.state !== "ticketed" || slice < 0) return null; const dep = F.times(o, slice, 0).dep; if (dep === null) return null;
  const opens = dep - TD.opens_s, closes = dep - TD.closes_s; return { slice, opens, closes, state: now < opens ? "early" : now < closes ? "open" : "closed" };
}
/** A flight's status is asked only when it is near. */
export const tdNear = (dep: number, now: number): boolean => dep - now <= TD.status_s && now - dep < 86_400;

export interface TdGroup { id: string; from: string; to: string; out: string; back: string; n: number; state: "asked" | "offered" | "kept" | "named" | "ended"; /** The airline's flights at the group's price, and the order once every name is in. */ offer: TvOffer | null; order: string; each: number; total: number; currency: string; until: number; names_by: number }
export class TdGroups {
  list: TdGroup[] = []; private n = 0;
  constructor(private now: () => number) {}
  ask(x: Pick<TdGroup, "from" | "to" | "out" | "back" | "n">): TdGroup | null { if (!Number.isSafeInteger(x.n) || x.n < TRAVEL.groups.from || x.n > TRAVEL.groups.most || !x.from || !x.to || x.from === x.to) return null; const g: TdGroup = { ...x, id: `g${++this.n}`, state: "asked", offer: null, order: "", each: 0, total: 0, currency: "", until: 0, names_by: 0 }; this.list.push(g); return g; }
  /** The airline's own price for each person, how long it keeps the seats, and when it needs every name. */
  answer(id: string, a: { each: number; currency: string; until: number; names_by: number; offer: TvOffer } | null): boolean { const g = this.list.find((x) => x.id === id); if (!g || g.state !== "asked") return false; if (!a) { g.state = "ended"; return true; } if (!Number.isSafeInteger(a.each) || a.each <= 0) return false; Object.assign(g, a, { offer: tdGroupOffer(a.offer, a.each), total: a.each * g.n, state: "offered" }); return true; }
  /** The person's yes to exactly this total: the seats are kept, nothing is paid yet. */
  keep(id: string, total: number): boolean { const g = this.list.find((x) => x.id === id); if (!g || g.state !== "offered" || g.total !== total) return false; if (this.now() >= g.until) { g.state = "ended"; return false; } g.state = "kept"; return true; }
  /** Every name in time: one order at the agreed price. The airline still has to make the tickets. */
  named(id: string, F: LiveFlights, payer: string): { ok: boolean; why?: string; id?: string } {
    const g = this.list.find((x) => x.id === id); if (!g || g.state !== "kept" || !g.offer) return { ok: false, why: "not_now" }; if (this.now() >= g.names_by) { g.state = "ended"; return { ok: false, why: "over" }; }
    const r = F.groupOrder(g.offer, Array.from({ length: g.n }, (_, i) => `${id}p${i + 1}`), payer, g.names_by); if (r.ok) { g.state = "named"; g.order = r.id!; } return r;
  }
}
/** The airline's one price for each person, laid over the ways so that it adds up exactly. */
export function tdGroupOffer(o: TvOffer, each: number): TvOffer {
  const n = o.slices.length, part = Math.floor(each / n), fare = (i: number): { base: number; tax: number } => ({ base: part + (i < each - part * n ? 1 : 0), tax: 0 }); return { ...o, id: `${o.id}#group`, bags: Math.max(o.bags, 1), slices: o.slices.map((s, i) => ({ ...s, fare: { adult: fare(i), child: fare(i), infant: fare(i) } })) };
}
/** Names typed or pasted, one on a line: how many are ready, and the first line that is not a whole name. */
export function tdNames(text: string): { names: string[]; bad: number } { const l = text.split(/\r?\n/).map((x) => x.replace(/\t|,/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean); return { names: l, bad: l.findIndex((x) => x.split(" ").length < 2 || /\d/.test(x)) + 1 }; }

/** What this trip cost before: the span most prices were in, and whether today's price is low, usual or high beside it. Nothing is said before
 *  enough days are known, and nothing is ever said about the days to come. */
export function tdPriceWord(past: readonly number[], now: number): { word: "low" | "usual" | "high"; from: number; to: number; days: number } | null {
  if (past.length < TRAVEL.prices.days_from) return null; const s = past.slice(-TRAVEL.prices.days_most).sort((a, b) => a - b), at = (k: number): number => s[Math.floor(((s.length - 1) * k) / 4)]!, from = at(1), to = at(3); return { word: now < from ? "low" : now > to ? "high" : "usual", from, to, days: s.length };
}
