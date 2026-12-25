/** Sample flights for LynkBooking's preview (section 8): invented airlines, times and prices between real airports, made for the day asked.
 *  A real page gets its offers from the signed supplier. No page shows them as real. */
import { bkAt } from "./booklive.js";
import type { TvOther } from "./flightcare.js";
import type { TvAirport, TvLeg, TvOffer, TvOrder, TvSlice, TvTerms } from "./flightlive.js";
import { locDistanceM } from "./location.js";

export interface FsAirport extends TvAirport { city: string; at: readonly [number, number] }
const fsPort = (code: string, city: string, zone: string, country: string, lat: number, lon: number): FsAirport => ({ code, city, zone, country, at: [Math.round(lat * 1e6), Math.round(lon * 1e6)] });
export const FS_AIRPORTS: readonly FsAirport[] = [fsPort("ACC", "Accra", "Africa/Accra", "GH", 5.6, -0.17), fsPort("ADD", "Addis Ababa", "Africa/Addis_Ababa", "ET", 8.98, 38.8), fsPort("BKK", "Bangkok", "Asia/Bangkok", "TH", 13.69, 100.75), fsPort("DLA", "Douala", "Africa/Douala", "CM", 4.01, 9.72), fsPort("DXB", "Dubai", "Asia/Dubai", "AE", 25.25, 55.36), fsPort("JNB", "Johannesburg", "Africa/Johannesburg", "ZA", -26.13, 28.24), fsPort("KGL", "Kigali", "Africa/Kigali", "RW", -1.97, 30.14), fsPort("LHR", "London", "Europe/London", "GB", 51.47, -0.45), fsPort("LOS", "Lagos", "Africa/Lagos", "NG", 6.58, 3.32), fsPort("NBO", "Nairobi", "Africa/Nairobi", "KE", -1.32, 36.93), fsPort("JFK", "New York", "America/New_York", "US", 40.64, -73.78), fsPort("CDG", "Paris", "Europe/Paris", "FR", 49.01, 2.55), fsPort("GRU", "São Paulo", "America/Sao_Paulo", "BR", -23.43, -46.47), fsPort("NRT", "Tokyo", "Asia/Tokyo", "JP", 35.77, 140.39)];
export const fsPlace = (code: string): FsAirport => FS_AIRPORTS.find((a) => a.code === code)!;
const km = (a: FsAirport, b: FsAirport): number => locDistanceM(a.at, b.at) / 1000, flyS = (a: FsAirport, b: FsAirport): number => Math.round((km(a, b) / 820 + 0.6) * 12) * 300;

/** What the sample suppliers offer for one trip. unit: one whole of the currency in its smallest unit. */
export function fsOffers(from: string, to: string, out: string, back: string, currency: string, unit: number, now: number, card: boolean): TvOffer[] {
  const A = fsPlace(from), B = fsPlace(to), hub = [fsPlace("ADD"), fsPlace("DXB"), fsPlace("CDG")].filter((h) => h.code !== from && h.code !== to).sort((x, y) => km(A, x) + km(x, B) - km(A, y) - km(y, B)), H = hub[0]!, dirs: [FsAirport, FsAirport, string][] = [[A, B, out], ...(back ? [[B, A, back] as [FsAirport, FsAirport, string]] : [])];
  const leg = (airline: string, n: number, a: FsAirport, b: FsAirport, dep: number): TvLeg => ({ airline, number: String(n), from: a, to: b, dep, arr: dep + flyS(a, b) }), base = (a: FsAirport, b: FsAirport, share: number): TvSlice["fare"] => { const x = Math.round((40 + km(a, b) * 0.07) * share), m = (f: number, t: number): { base: number; tax: number } => ({ base: Math.round(x * f) * unit, tax: Math.round((12 + x * t) * unit) }); return { adult: m(1, 0.14), child: m(0.75, 0.14), infant: { base: Math.round(x * 0.1) * unit, tax: 0 } }; };
  const terms = (cancel: TvTerms["cancel"], fee = 0): TvTerms => ({ cancel, cancel_fee: fee * unit, change: "fee", change_fee: 40 * unit, free_s: 86_400, moved_min: 180, refund_days: 7, back_order: "card_first" });
  const one = (id: string, supplier: string, slices: readonly TvSlice[], x: Partial<TvOffer> = {}): TvOffer => ({ id: `${id}/${from}${to}/${out}/${back}`, supplier, slices, currency, terms: terms("fee", 50), bags: 1, bag_price: 30 * unit, hold: null, ends: now + 1800, card, alone_age: null, ...x });
  const straight = (airline: string, n: number, min: number, share: number): TvSlice[] => dirs.map(([a, b, d], i) => ({ legs: [leg(airline, n + i, a, b, bkAt(d, min + i * 200, a.zone))], fare: base(a, b, share) }));
  const via = (airline: string, n: number, min: number, wait_min: number, share: number): TvSlice[] => dirs.map(([a, b, d], i) => { const l = leg(airline, n + i * 2, a, H, bkAt(d, min, a.zone)); return { legs: [l, leg(airline, n + 1 + i * 2, H, b, l.arr + wait_min * 60)], fare: base(a, b, share) }; });
  const list = [one("s1", "Sample Tickets", straight("Sample Air", 204, 550, 1), { hold: { until: now + 7200, price_kept: false }, ends: now + 9000, alone_age: 8 }), one("s2", "Sample Fares", straight("Sample Air", 204, 550, 0.97), { bags: 0 }), one("s3", "Sample Tickets", straight("Sample Crane", 71, 1140, 1.2), { terms: terms("all"), bags: 2 }), one("s4", "Sample Tickets", via("Sample Wings", 510, 420, 95, 0.78), { needs_passport: true }), one("s5", "Sample Fares", via("Sample Night", 33, 1080, 260, 0.62), { terms: terms("taxes"), bags: 0 })];
  if (!back) { const l = leg("Sample Air", 640, A, H, bkAt(out, 480, A.zone)); list.push(one("s6", "Sample Fares", [{ legs: [l], fare: base(A, H, 0.5), separate: true }, { legs: [leg("Sample Crane", 88, H, B, l.arr + 110 * 60)], fare: base(H, B, 0.5), separate: true }], { terms: terms("taxes") })); }
  return list.filter((o) => o.slices[0]!.legs[0]!.dep > now + 3600);
}
/** The sample airline's other flights for one direction: one with too few seats, two that fit and one that costs more. */
export function fsOthers(o: TvOrder, slice: number): TvOther[] {
  const L = o.offer.slices[slice]!.legs, a = L[0]!, z = L.at(-1)!, at = (id: string, hours: number, seats: number, extra = 0): TvOther => ({ id, seats, extra, legs: [{ airline: a.airline, number: id, from: a.from, to: z.to, dep: a.dep + hours * 3600, arr: a.dep + hours * 3600 + (z.arr - a.dep) }] });
  return [at("210", 4, 2), at("212", 9, 9), at("214", 24, 6), at("216", 2, 9, 100)];
}
