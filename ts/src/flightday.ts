/** The day of a flight and big groups (LynkBooking section 8; blueprint 64.12): check-in and boarding passes, how a flight is doing, and one price for ten people or more. The airline or the signed partner answers; a page
 *  only shows the answer. Rules: catalog/travel.v1.json checkin and groups. */
import type { LiveFlights, TvOrder } from "./flightlive.js";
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

export interface TdGroup { id: string; from: string; to: string; out: string; back: string; n: number; state: "asked" | "offered" | "kept" | "ended"; each: number; total: number; currency: string; until: number; names_by: number }
export class TdGroups {
  list: TdGroup[] = []; private n = 0;
  constructor(private now: () => number) {}
  ask(x: Pick<TdGroup, "from" | "to" | "out" | "back" | "n">): TdGroup | null { if (!Number.isSafeInteger(x.n) || x.n < TRAVEL.groups.from || x.n > TRAVEL.groups.most || !x.from || !x.to || x.from === x.to) return null; const g: TdGroup = { ...x, id: `g${++this.n}`, state: "asked", each: 0, total: 0, currency: "", until: 0, names_by: 0 }; this.list.push(g); return g; }
  /** The airline's own price for each person, how long it keeps the seats, and when it needs every name. */
  answer(id: string, a: { each: number; currency: string; until: number; names_by: number } | null): boolean { const g = this.list.find((x) => x.id === id); if (!g || g.state !== "asked") return false; if (!a) { g.state = "ended"; return true; } if (!Number.isSafeInteger(a.each) || a.each <= 0) return false; Object.assign(g, a, { total: a.each * g.n, state: "offered" }); return true; }
  /** The person's yes to exactly this total: the seats are kept, nothing is paid yet. */
  keep(id: string, total: number): boolean { const g = this.list.find((x) => x.id === id); if (!g || g.state !== "offered" || g.total !== total) return false; if (this.now() >= g.until) { g.state = "ended"; return false; } g.state = "kept"; return true; }
}
