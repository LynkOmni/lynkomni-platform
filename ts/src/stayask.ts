/** What guests of a hotel or a home ask the house for beside a booking (LynkBooking section 8; blueprint 64.12.12; catalog/stays.v1.json): the desk's side of services/booking_stay.py.
 *  Something is wrong in a room, and ten rooms or more at one price. The desk works out the same whole price as the cloud, and the cloud holds the rooms only when both are equal. */
import { bkAt, bkDate, bkDay } from "./booklive.js";
import type { BkAsk, LiveBooking } from "./booklive.js";
import type { BdGroup, BdHouse, BdWrong } from "./bookcloud.js";
import { STAYS } from "./stays.generated.js";

export type SkGroup = BdGroup & { customer: string; free: { service: string; n: number }[] };
export type SkWrong = BdWrong & { rooms: string[] };
export interface SkPick { service: string; n: number }
export interface SkPrice { total: number; first: number; due: string }

/** How many sleep in each room: one in every room first, then the roomiest are filled up. Null: they do not fit. */
export function skSpread(people: number, sizes: readonly number[]): number[] | null {
  const out = sizes.map(() => 1); for (let k = 0; k < people - sizes.length; k++) { let j = 0; for (let i = 1; i < sizes.length; i++) if (sizes[i]! - out[i]! > sizes[j]! - out[j]!) j = i; if (sizes[j]! <= out[j]!) return null; out[j]!++; } return out;
}
/** The whole price of the house's offer with its taxes and meals, the first part and the day the rest is due; or why it does not work. */
export function skPrice(B: LiveBooking, house: BdHouse | undefined, g: Pick<BdGroup, "date" | "nights" | "rooms" | "people">, each: number, pick: readonly SkPick[]): SkPrice | string {
  const G = STAYS.groups, rooms = pick.flatMap((x) => { const s = B.service(x.service); return s && house?.rates.some((r) => r.service === x.service) ? Array.from({ length: x.n }, () => s) : []; }); if (!Number.isSafeInteger(each) || each < 1) return "number"; if (!rooms.length || rooms.length !== g.rooms || pick.reduce((n, x) => n + x.n, 0) !== g.rooms) return "group_rooms";
  const z = B.place(rooms[0]!.place)!.zone, rest = bkDay(g.date, -G.rest_days), due = rest <= bkDate(B.now(), z) ? "" : rest, many = skSpread(g.people, rooms.map((s) => Math.max(...s.needs[0]!.map((u) => B.unit(u)!.fits)))); if (!many) return "group_people"; let total = 0, first = 0;
  for (const [i, s] of rooms.entries()) { const a: BkAsk = { date: g.date, nights: g.nights, guests: many[i]! }, net = Array.from({ length: g.nights }, (_, k) => ({ date: bkDay(g.date, k), amount: each })), t = each * g.nights + B.taxesOn.reduce((n, f) => n + f(s, a, bkAt(g.date, s.enter, z), net).reduce((k, x) => k + x.amount, 0), 0); total += t; first += due ? Math.ceil((t * G.first_bp) / 10_000) : t; }
  return Number.isSafeInteger(total) ? { total, first, due } : "number";
}
/** How many rooms of each way to sell them are free on those nights. */
export function skFree(B: LiveBooking, house: BdHouse | undefined, g: Pick<BdGroup, "date" | "nights">): SkPick[] { return (house?.rates ?? []).map((r) => { const s = B.service(r.service); if (!s) return { service: r.service, n: 0 }; const z = B.place(s.place)!.zone, from = bkAt(g.date, s.enter, z), to = bkAt(bkDay(g.date, g.nights), s.leave, z); return { service: r.service, n: s.needs[0]!.filter((u) => B.unitFree(B.unit(u)!, from, to)).length }; }); }
