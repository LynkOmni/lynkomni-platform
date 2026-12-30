/** Sample flights for LynkBooking's preview (section 8): invented airlines, times and prices between real airports, made for the day asked.
 *  A real page gets its offers from the signed supplier. No page shows them as real. */
import { bkAt } from "./booklive.js";
import type { TvOther } from "./flightcare.js";
import type { TdStatus } from "./flightday.js";
import type { FvCode, FvLoan, FvWish } from "./flightview.js";
import type { TvAirport, TvCabin, TvLeg, TvOffer, TvOrder, TvSeats, TvSlice, TvTerms } from "./flightlive.js";
import { locDistanceM } from "./location.js";

export interface FsAirport extends TvAirport { city: string; at: readonly [number, number] }
const fsPort = (code: string, city: string, zone: string, country: string, lat: number, lon: number): FsAirport => ({ code, city, zone, country, at: [Math.round(lat * 1e6), Math.round(lon * 1e6)] });
export const FS_AIRPORTS: readonly FsAirport[] = [fsPort("ACC", "Accra", "Africa/Accra", "GH", 5.6, -0.17), fsPort("ADD", "Addis Ababa", "Africa/Addis_Ababa", "ET", 8.98, 38.8), fsPort("BKK", "Bangkok", "Asia/Bangkok", "TH", 13.69, 100.75), fsPort("DLA", "Douala", "Africa/Douala", "CM", 4.01, 9.72), fsPort("DXB", "Dubai", "Asia/Dubai", "AE", 25.25, 55.36), fsPort("JNB", "Johannesburg", "Africa/Johannesburg", "ZA", -26.13, 28.24), fsPort("KGL", "Kigali", "Africa/Kigali", "RW", -1.97, 30.14), fsPort("LHR", "London", "Europe/London", "GB", 51.47, -0.45), fsPort("LOS", "Lagos", "Africa/Lagos", "NG", 6.58, 3.32), fsPort("NBO", "Nairobi", "Africa/Nairobi", "KE", -1.32, 36.93), fsPort("JFK", "New York", "America/New_York", "US", 40.64, -73.78), fsPort("CDG", "Paris", "Europe/Paris", "FR", 49.01, 2.55), fsPort("GRU", "São Paulo", "America/Sao_Paulo", "BR", -23.43, -46.47), fsPort("NRT", "Tokyo", "Asia/Tokyo", "JP", 35.77, 140.39)];
export const fsPlace = (code: string): FsAirport => FS_AIRPORTS.find((a) => a.code === code)!;
const km = (a: FsAirport, b: FsAirport): number => locDistanceM(a.at, b.at) / 1000, flyS = (a: FsAirport, b: FsAirport): number => Math.round((km(a, b) / 820 + 0.6) * 12) * 300;

/** Some days of the week cost less, as with real airlines. */
const fsDay = (d: string): number => [1.12, 0.96, 0.9, 0.92, 1, 1.14, 1.06][new Date(`${d}T00:00:00Z`).getUTCDay()]!;
const FS_CABIN: Record<TvCabin, number> = { economy: 1, premium: 1.6, business: 3.2, first: 5 };
const FS_ADDS = [["bag", 35], ["sports", 60], ["music", 45], ["pet", 50], ["priority", 9], ["lounge", 32], ["meal", 12], ["wifi", 8]] as const;
const fsFare = (s: TvSlice, pc: number, unit: number): TvSlice => { const m = (x: { base: number; tax: number }): { base: number; tax: number } => ({ base: Math.round((x.base * pc) / 100 / unit) * unit, tax: x.tax }); return { ...s, fare: { adult: m(s.fare.adult), child: m(s.fare.child), infant: m(s.fare.infant) } }; };
/** The sample airline's own seats on one flight: some are gone already, and always the same ones for the same flight. */
export function fsSeats(o: TvOffer, slice: number, leg: number, unit: number): TvSeats | null {
  const l = o.slices[slice]?.legs[leg]; if (!l) return null; const c = o.cabin ?? "economy", few = c === "business" || c === "first", across = few ? 4 : 6, rows = c === "economy" ? 28 : c === "premium" ? 8 : c === "business" ? 7 : 3, free = o.brand === "flex" || few, p = (n: number): number => (free ? 0 : n * unit), taken: string[] = [];
  let h = Math.floor(l.dep / 60) + Number(l.number.replace(/\D/g, "")) * 7919; for (let r = 1; r <= rows; r++) for (let s = 0; s < across; s++) { h = (h * 1103515245 + 12345) % 2147483648; if (h / 2147483648 < 0.34) taken.push(`${r}${String.fromCharCode(65 + s)}`); }
  const kinds: TvSeats["rows"] = rows < 9 ? [{ from: 1, to: rows, price: p(o.brand === "light" ? 14 : 0), kind: "usual" }] : [{ from: 1, to: 4, price: p(22), kind: "front" }, { from: 5, to: 13, price: p(8), kind: "usual" }, { from: 14, to: 15, price: p(28), kind: "room" }, { from: 16, to: rows, price: p(o.brand === "light" ? 8 : 0), kind: "usual" }];
  return { across, walks: [across / 2], rows: kinds, taken };
}
/** What the sample suppliers offer for one trip. unit: one whole of the currency in its smallest unit. */
export function fsOffers(from: string, to: string, out: string, back: string, currency: string, unit: number, now: number, card: boolean, wish: FvWish = { cabin: "economy", special: "" }): TvOffer[] {
  const cabin = wish.cabin, few = wish.special ? 0.9 : 1;
  const A = fsPlace(from), B = fsPlace(to), hub = [fsPlace("ADD"), fsPlace("DXB"), fsPlace("CDG")].filter((h) => h.code !== from && h.code !== to).sort((x, y) => km(A, x) + km(x, B) - km(A, y) - km(y, B)), H = hub[0]!, dirs: [FsAirport, FsAirport, string][] = [[A, B, out], ...(back ? [[B, A, back] as [FsAirport, FsAirport, string]] : [])];
  const leg = (airline: string, n: number, a: FsAirport, b: FsAirport, dep: number): TvLeg => ({ airline, number: String(n), from: a, to: b, dep, arr: dep + flyS(a, b) }), base = (a: FsAirport, b: FsAirport, share: number): TvSlice["fare"] => { const x = Math.round((40 + km(a, b) * 0.07) * share * FS_CABIN[cabin] * few), m = (f: number, t: number): { base: number; tax: number } => ({ base: Math.round(x * f) * unit, tax: Math.round((12 + x * t) * unit) }); return { adult: m(1, 0.14), child: m(0.75, 0.14), infant: { base: Math.round(x * 0.1) * unit, tax: 0 } }; };
  const terms = (cancel: TvTerms["cancel"], fee = 0): TvTerms => ({ cancel, cancel_fee: fee * unit, change: "fee", change_fee: 40 * unit, free_s: 86_400, moved_min: 180, refund_days: 7, back_order: "card_first" });
  const one = (id: string, supplier: string, slices: readonly TvSlice[], x: Partial<TvOffer> = {}): TvOffer => ({ id: `${id}/${from}${to}/${out}/${back}`, supplier, slices, currency, terms: terms("fee", 50), bags: 1, bag_price: 30 * unit, hold: null, ends: now + 1800, card, alone_age: null, brand: "standard", cabin, earn: Math.round(slices.reduce((n, s) => n + s.fare.adult.base, 0) / unit / 10), hand: { kg: 7, cm: [55, 40, 20] }, bag_kg: 23, ...(wish.special ? { special: wish.special } : {}), adds: FS_ADDS.map(([kind, p]) => ({ kind, price: p * unit })), covers: [{ kind: "bags", price: 9 * unit, most: 1200 * unit, insurer: "Sample Cover" }, { kind: "cancel", price: 24 * unit, most: 2500 * unit, insurer: "Sample Cover" }, { kind: "medical", price: 18 * unit, most: 100_000 * unit, insurer: "Sample Cover" }, ...(slices.some((s) => s.legs.length > 1 || s.separate) ? [{ kind: "miss" as const, price: 12 * unit, most: 600 * unit, insurer: "Sample Cover" }] : [])], ...x });
  const plain = (o: TvOffer): TvOffer[] => [o, { ...o, id: o.id.replace("/", "l/"), brand: "light", bags: 0, hand: { kg: 0, cm: [40, 30, 20] }, hold: null, terms: { ...o.terms, cancel: "taxes", cancel_fee: 0, change: "no", change_fee: 0 }, slices: o.slices.map((s) => fsFare(s, 88, unit)) }, { ...o, id: o.id.replace("/", "f/"), brand: "flex", bags: Math.max(2, o.bags), terms: { ...o.terms, cancel: "all", cancel_fee: 0, change: "free", change_fee: 0 }, slices: o.slices.map((s) => fsFare(s, 134, unit)) }];
  const straight = (airline: string, n: number, min: number, share: number): TvSlice[] => dirs.map(([a, b, d], i) => ({ legs: [leg(airline, n + i, a, b, bkAt(d, min + i * 200, a.zone))], fare: base(a, b, share * fsDay(d)) }));
  const via = (airline: string, n: number, min: number, wait_min: number, share: number): TvSlice[] => dirs.map(([a, b, d], i) => { const l = leg(airline, n + i * 2, a, H, bkAt(d, min, a.zone)); return { legs: [l, { ...leg(airline, n + 1 + i * 2, H, b, l.arr + wait_min * 60), ...(airline === "Sample Night" ? { by: "Sample Wings" } : {}) }], fare: base(a, b, share * fsDay(d)) }; });
  const list = [...plain(one("s1", "Sample Tickets", straight("Sample Air", 204, 550, 1), { hold: { until: now + 7200, price_kept: false }, ends: now + 9000, alone_age: 8 })), one("s2", "Sample Fares", straight("Sample Air", 204, 550, 0.97), { bags: 0 }), one("s3", "Sample Tickets", straight("Sample Crane", 71, 1140, 1.2), { terms: terms("all"), bags: 2 }), ...plain(one("s4", "Sample Tickets", via("Sample Wings", 510, 420, 95, 0.78))), one("s5", "Sample Fares", via("Sample Night", 33, 1080, 260, 0.62), { terms: terms("taxes"), bags: 0 })];
  if (!back) { const l = leg("Sample Air", 640, A, H, bkAt(out, 480, A.zone)); list.push(one("s6", "Sample Fares", [{ legs: [l], fare: base(A, H, 0.5), separate: true }, { legs: [leg("Sample Crane", 88, H, B, l.arr + 110 * 60)], fare: base(H, B, 0.5), separate: true }], { terms: terms("taxes") })); }
  return list.filter((o) => o.slices[0]!.legs[0]!.dep > now + 3600);
}
/** The sample airline's other flights for one direction: one with too few seats, two that fit and one that costs more. */
export function fsOthers(o: TvOrder, slice: number): TvOther[] {
  const L = o.offer.slices[slice]!.legs, a = L[0]!, z = L.at(-1)!, at = (id: string, hours: number, seats: number, extra = 0): TvOther => ({ id, seats, extra, legs: [{ airline: a.airline, number: id, from: a.from, to: z.to, dep: a.dep + hours * 3600, arr: a.dep + hours * 3600 + (z.arr - a.dep) }] });
  return [at("210", 4, 2), at("212", 9, 9), at("214", 24, 6), at("216", 2, 9, 100)];
}
/** The same airline and fare on every flight of a trip to many cities: one ticket. */
export function fsMany(parts: readonly { from: string; to: string; out: string }[], currency: string, unit: number, now: number, wish: FvWish): TvOffer[] {
  const l = parts.map((p) => fsOffers(p.from, p.to, p.out, "", currency, unit, now, true, wish).filter((o) => !o.slices.some((s) => s.separate))), key = (o: TvOffer): string => o.id.split("/")[0]!;
  return l[0]!.flatMap((o) => { const all = l.map((x) => x.find((y) => key(y) === key(o))); return all.every((x): x is TvOffer => !!x) ? [{ ...o, id: `${key(o)}/${parts.map((p) => p.from + p.to + p.out).join("/")}`, slices: all.flatMap((x) => x.slices) }] : []; });
}
/** Airports close enough to reach by road or a short trip. */
export const fsNear = (code: string): { code: string; km: number }[] => { const a = fsPlace(code); return FS_AIRPORTS.filter((b) => b.code !== code).map((b) => ({ code: b.code, km: Math.round(km(a, b)) })).filter((x) => x.km <= 450).sort((x, y) => x.km - y.km).slice(0, 2); };
/** How a sample flight is doing: mostly on time, sometimes late, always the same for the same flight. */
export function fsStatus(l: TvLeg, now: number): TdStatus { const h = Number(l.number.replace(/\D/g, "")) + Math.floor(l.dep / 86_400), late = h % 4 === 1 ? 35 * 60 : 0, dep = l.dep + late, arr = l.arr + late; return { state: now > arr ? "landed" : late ? "late" : "on_time", dep, arr, terminal: String((h % 3) + 1), gate: `${"ABC"[h % 3]}${(h % 18) + 1}`, belt: now > arr ? String((h % 9) + 1) : "" }; }
/** Two sample codes: one takes 20 off the fares, the other is a gift card with 50 on it. Every other code is unknown. */
export function fsCode(text: string, unit: number, now: number): FvCode | null { const c = text.trim().toUpperCase(); return c === "SAMPLE20" ? { ref: "sample-off", off: 20 * unit } : c === "SAMPLEGIFT" ? { card: "sample-card", left: 50 * unit, until: now + 90 * 86_400 } : null; }
/** What sample points are worth: always the same for the same number. */
export const fsPoints = (number: string, unit: number, now: number): { left: number; until: number } | null => { const n = Number(number.replace(/\D/g, "")); return number.length < 5 || !n ? null : { left: ((n % 60) + 15) * unit, until: now + 365 * 86_400 }; };
/** A sample lender: three payments cost nothing more, six and twelve do. */
export function fsLoans(total: number, unit: number): FvLoan[] { if (total < 150 * unit) return []; return ([[3, 100], [6, 104], [12, 109]] as const).map(([n, pc]) => { const all = Math.ceil((total * pc) / 100), each = Math.ceil(all / n); return { id: `loan${n}`, lender: "Sample Lender", n, each, total: pc === 100 ? total : each * n }; }); }
/** Sample prices of the sixty days before today. */
export function fsPast(o: TvOffer, low: number, unit: number): number[] { let h = [...o.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483648, 7); return Array.from({ length: 60 }, () => { h = (h * 1103515245 + 12345) % 2147483648; return Math.round((low * (0.95 + (h / 2147483648) * 0.32)) / unit) * unit; }); }
