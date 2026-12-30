/** Looking after a flight that is already booked (LynkBooking section 8; blueprint 64.12) on ts/src/flightlive.ts and catalog/travel.v1.json:
 *  the same flights for less, putting a trip of several cities right when one flight is gone, splitting one booking, a new date for some of the
 *  travellers, and help on every flight. The device works out what is shown; only the airline's own answer changes a ticket. */
import type { LiveFlights, TvLeg, TvOffer, TvOrder, TvRes, TvSlice } from "./flightlive.js";
import { tvPrice } from "./flightlive.js";
import { TRAVEL } from "./travel.generated.js";

const KEEP = { all: 2, fee: 1, taxes: 0 } as const, GAP = TRAVEL.care.gap_min * 60, careNo = (why: string): TvRes => ({ ok: false, why });
const careSame = (o: TvOffer): string => o.slices.flatMap((s) => s.legs.map((l) => `${l.airline}${l.number}@${l.dep}`)).join("|");

/** The very same flights cost less today: what changing would really save after everything the first booking keeps, or null. Never fewer bags
 *  and never a weaker right to cancel. */
export function tvCheaper(F: LiveFlights, o: TvOrder, now: TvOffer, fee: number): { pay: number; back: number; saves: number } | null {
  const c = F.cancelling(o.id); if (!c || o.flown.length || o.adds.length || o.covers.length || now.brand !== o.offer.brand || now.currency !== o.offer.currency || careSame(now) !== careSame(o.offer) || now.bags < o.offer.bags || KEEP[now.terms.cancel] < KEEP[o.offer.terms.cancel]) return null;
  const pay = tvPrice(now, o.ages, o.bags, fee).total, saves = c.back - pay; return saves > 0 ? { pay, back: c.back, saves } : null;
}

// ---- a trip of several cities, one flight gone
export interface TvOther { id: string; legs: readonly TvLeg[]; seats: number; /** What the airline asks for it, for everyone. */ extra: number }
export interface TvRepair { fits: TvOther[]; /** Why nothing fits: no seats for everyone, or the flight before or after is in the way. */ stuck: "" | "seats" | "before" | "after" | "none" }
/** The flights that are not as they were booked and that the traveller has not said yes to. */
export const tvOpen = (F: LiveFlights, o: TvOrder): ReturnType<LiveFlights["story"]> => F.story(o.id).filter((x) => !o.flown.includes(x.slice) && o.changes.some((c, i) => i >= o.accepted && c.slice === x.slice && c.leg === x.leg));
/** The other flights that keep the whole trip whole: the same cities, seats for everyone who travels together, and enough time after the flight
 *  before and before the flight after. The cheapest first, then the one that lands nearest to the first time. */
export function tvRepair(F: LiveFlights, o: TvOrder, slice: number, others: readonly TvOther[]): TvRepair {
  const S = o.offer.slices, cur = S[slice]!, need = o.ages.filter((a) => a[slice] !== "infant").length, first = cur.legs[0]!, last = cur.legs.at(-1)!;
  const before = slice ? F.times(o, slice - 1, S[slice - 1]!.legs.length - 1).arr : null, after = slice + 1 < S.length ? F.times(o, slice + 1, 0).dep : null;
  const right = others.filter((x) => x.legs.length && x.legs[0]!.from.code === first.from.code && x.legs.at(-1)!.to.code === last.to.code); if (!right.length) return { fits: [], stuck: "none" };
  const room = right.filter((x) => x.seats >= need); if (!room.length) return { fits: [], stuck: "seats" };
  const a = room.filter((x) => before === null || x.legs[0]!.dep >= before + GAP); if (!a.length) return { fits: [], stuck: "before" };
  const b = a.filter((x) => after === null || x.legs.at(-1)!.arr + GAP <= after); if (!b.length) return { fits: [], stuck: "after" };
  return { fits: b.sort((x, y) => x.extra - y.extra || Math.abs(x.legs.at(-1)!.arr - last.arr) - Math.abs(y.legs.at(-1)!.arr - last.arr) || (x.id < y.id ? -1 : 1)), stuck: "" };
}
/** The airline confirmed the other flight: the trip has it in place of the one that is gone. The rest of the trip does not move. */
export function tvRepaired(F: LiveFlights, o: TvOrder, slice: number, x: TvOther, at: number): TvRes {
  if (o.state !== "ticketed" || !tvRepair(F, o, slice, [x]).fits.length) return careNo("not_now");
  o.offer = { ...o.offer, slices: o.offer.slices.map((s, i): TvSlice => (i === slice ? { ...s, legs: x.legs } : s)) }; o.accepted = o.changes.slice(0, o.accepted).filter((c) => c.slice !== slice).length; o.changes = o.changes.filter((c) => c.slice !== slice);
  o.log.push({ t: at, what: "repaired" }); o.right = tvOpen(F, o).some((s) => s.now === null); return { ok: true, id: o.id };
}

// ---- one booking becomes two
/** Why these travellers cannot leave the booking on their own, or "". */
export function tvMaySplit(o: TvOrder, who: readonly string[]): "" | "not_now" | "people" | "infants" | "alone_no" {
  const go = o.people.map((p, i) => (who.includes(p) ? i : -1)).filter((i) => i >= 0), stay = o.people.map((_, i) => i).filter((i) => !go.includes(i)), each = (l: readonly number[], s: number, k: string): number => l.filter((i) => o.ages[i]![s] === k).length;
  if (o.state !== "ticketed" || o.paid.length !== 1 || o.covers.length || o.offer.off || o.lender || (o.later && !["done", "back"].includes(o.later.state))) return "not_now"; if (!go.length || !stay.length || go.length !== who.length) return "people";
  for (let s = 0; s < o.offer.slices.length; s++) for (const l of [go, stay]) { if (each(l, s, "infant") > each(l, s, "adult")) return "infants"; if (each(l, s, "child") && !each(l, s, "adult")) return "alone_no"; }
  return "";
}
/** Some travellers leave a shared booking. Everyone keeps their own fare, seat, ticket and bags; the extra bags are named by who has them.
 *  Every cent stays: the two prices and the two payments add up to the first ones. LynkOmni's fee stays where it was. */
export function tvSplit(F: LiveFlights, id: string, who: readonly string[], bags: number, at: number): TvRes {
  const o = F.get(id), no = o ? tvMaySplit(o, who) : "not_now"; if (!o || no) return careNo(no); const go = o.people.map((_, i) => i).filter((i) => who.includes(o.people[i]!)), stay = o.people.map((_, i) => i).filter((i) => !go.includes(i));
  const own = (l: readonly number[]): number => o.offer.bags * l.filter((i) => o.ages[i]![0] !== "infant").length, more = Math.max(0, o.bags - own([...go, ...stay])); if (!Number.isSafeInteger(bags) || bags < 0 || bags > more) return careNo("bags");
  const pick = <T,>(l: readonly number[], x: readonly T[]): T[] => l.map((i) => x[i]!), b1 = own(go) + bags, b2 = own(stay) + more - bags, own_adds = (l: readonly number[]): typeof o.adds => o.adds.filter((x) => l.includes(x.who)), p1 = tvPrice(o.offer, pick(go, o.ages), b1, 0, own_adds(go)), p2 = tvPrice(o.offer, pick(stay, o.ages), b2, o.price.fee, own_adds(stay), o.covers);
  if (p1.total + p2.total !== o.price.total) return careNo("not_whole");
  const paid = o.paid[0]!, nid = `${o.id}-${F.orders.filter((x) => x.id.startsWith(`${o.id}-`)).length + 1}`;
  const mine = (l: readonly number[]): typeof o.adds => o.adds.filter((x) => l.includes(x.who)).map((x) => ({ ...x, who: l.indexOf(x.who) })), a1 = mine(go), a2 = mine(stay);
  F.orders.push({ ...o, adds: a1, covers: [], id: nid, people: pick(go, o.people), ages: pick(go, o.ages), bags: b1, price: p1, paid: [{ ...paid, amount: p1.total }], tickets: o.tickets.filter((t) => who.includes(t.who)), parts: [], back: [], owed: null, changes: [...o.changes], flown: [...o.flown], log: [...o.log, { t: at, what: `split_from:${o.id}` }] });
  Object.assign(o, { adds: a2, people: pick(stay, o.people), ages: pick(stay, o.ages), bags: b2, price: p2, paid: [{ ...paid, amount: p2.total }], tickets: o.tickets.filter((t) => !who.includes(t.who)) }); o.log.push({ t: at, what: "split" }); return { ok: true, id: nid };
}
/** Other dates for a whole booking: the difference in fare when it is dearer, and the airline's change fee for each person. A cheaper fare gives
 *  nothing back unless the airline says so. */
export function tvNewDate(o: TvOrder, now: TvOffer): { fare: number; fee: number; ask: number } | null {
  const T = o.offer.terms; if (o.state !== "ticketed" || o.flown.length || T.change === "no" || now.currency !== o.offer.currency) return null;
  const fare = Math.max(0, tvPrice(now, o.ages, o.bags, 0).fare - o.price.fare), fee = T.change === "fee" ? T.change_fee * o.people.length : 0; return { fare, fee, ask: fare + fee };
}

// ---- help on the way
export type TvHelpKind = (typeof TRAVEL.help.kinds)[number];
export interface TvHelp { who: string; kind: TvHelpKind; slice: number; leg: number; state: (typeof TRAVEL.help.states)[number]; airline: string }
/** Asks each airline of the trip, flight by flight. */
export const tvAskHelp = (o: TvOrder, who: string, kind: TvHelpKind): TvHelp[] => o.offer.slices.flatMap((s, slice) => s.legs.map((l, leg): TvHelp => ({ who, kind, slice, leg, state: "sent", airline: l.airline })));
/** One airline's own answer for one flight. The first answer stays until that airline sends another one. */
export function tvHelpAnswer(h: TvHelp[], slice: number, leg: number, ok: boolean): TvHelp[] { return h.map((x) => (x.slice === slice && x.leg === leg ? { ...x, state: ok ? "confirmed" : "failed" } : x)); }
/** Confirmed only when every flight is; a refusal is never hidden behind the others. `person`: someone at LynkSupport takes it up, because an
 *  airline said no or two days before leaving a flight has no answer. */
export function tvHelpState(F: LiveFlights, o: TvOrder, h: readonly TvHelp[], now: number): { state: "sent" | "confirmed" | "failed"; open: TvHelp[]; person: boolean } {
  const open = h.filter((x) => x.state !== "confirmed" && !o.flown.includes(x.slice)), no = open.some((x) => x.state === "failed");
  return { state: no ? "failed" : open.length ? "sent" : "confirmed", open, person: open.some((x) => x.state === "failed" || (F.times(o, x.slice, x.leg).dep ?? 0) - now <= TRAVEL.help.person_from_s) };
}
