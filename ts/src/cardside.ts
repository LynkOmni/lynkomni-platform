/** A cardholder's own rules on the device: the port of core/card_side.py (catalog/card-side.v1.json; SERVICES UPDATE 67.11). */
import { CARD_SIDE } from "./cardside.generated.js";

export type KdWay = (typeof CARD_SIDE.ways)[number];
export type KdRules = Record<KdWay, boolean> & { each: number | null; month: number | null };
export const KD_OPEN: KdRules = { online: true, shop: true, cash: true, abroad: true, each: null, month: null };
/** Whether anything is allowed that was not allowed before. */
export function kdLooser(old: KdRules, now: KdRules): boolean {
  const up = (a: number | null, b: number | null): boolean => a !== null && (b === null || b > a);
  return CARD_SIDE.ways.some((w) => now[w] && !old[w]) || up(old.each, now.each) || up(old.month, now.month);
}
/** Why the person's own rules refuse a payment, or null. Only what the issuer said of the payment is checked. */
export function kdRefused(r: KdRules, amount: number, spent: number, how: string | null, abroad: boolean): string | null {
  const w = CARD_SIDE.ways.find((x) => x === how); if (w && !r[w]) return w;
  if (abroad && !r.abroad) return "abroad"; if (r.each !== null && amount > r.each) return "each";
  return r.month !== null && spent + amount > r.month ? "month" : null;
}
const kdDay = (s: string): number | null => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; const n = Date.parse(`${s}T00:00:00Z`); return Number.isNaN(n) || new Date(n).toISOString().slice(0, 10) !== s ? null : n / 86400000; };
export function kdTripProblem(countries: readonly string[], start: string, end: string, today: string, known: readonly string[]): "countries" | "days" | "long" | null {
  const T = CARD_SIDE.trip; if (!countries.length || countries.length > T.most_countries || new Set(countries).size !== countries.length || countries.some((c) => !known.includes(c))) return "countries";
  const a = kdDay(start), b = kdDay(end), t = kdDay(today)!; if (a === null || b === null || b < a || b < t || a - t > T.ahead_days) return "days"; return b - a + 1 > T.most_days ? "long" : null;
}
export const kdMayDispute = (state: string, day: string, today: string): boolean => { const n = kdDay(today)! - (kdDay(day) ?? 1e9); return (state === "authorized" || state === "settled") && n >= 0 && n <= CARD_SIDE.dispute.within_days; };
