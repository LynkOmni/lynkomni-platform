/** LynkMarket's categories with their own rules (MARKETPLACE UPDATE, blueprint 104.6 section 9; catalog/market.v1.json rules): the port of
 *  core/market_rules.py, proven by contract/vectors/market.v1.json ruled. A country's age, hours and what it allows come only from its
 *  lawyer's answer, and the cloud (services/market_rules.py) decides in real use. */
import { MARKET } from "./market.generated.js";

export const MKR = MARKET.rules;
export interface MrLaw { allowed: boolean; age: number | null; delivery: boolean; hours: readonly [number, number] | null; day: number }
export interface MrFacts { allergens?: readonly string[] | "ask"; hot_minutes?: number; by_weight?: boolean; most_each_milli?: number }
const mrWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const mrCat = (c: string): { kind: string; rules?: string } | undefined => (MARKET.categories as Record<string, { kind: string; rules?: string }>)[c];
/** age_checked, pharmacy or null. */
export const mrKind = (category: string): string | null => mrCat(category)?.rules ?? null;
/** Whether it may be sold at this minute of the day; hours may pass midnight. */
export const mrInHours = (h: readonly [number, number] | null, minute: number): boolean => !h || (h[0] < h[1] ? h[0] <= minute && minute < h[1] : minute >= h[0] || minute < h[1]);
export type MrNo = "coming_soon" | "no_licence" | "pickup_only" | "not_now";
export function mrMaySell(category: string, law: MrLaw | null, day: number, minute: number, licenceUntil: number | null, way: string): MrNo | null {
  const k = mrKind(category); if (!k) return null;
  if (!law?.allowed || day >= law.day + MKR.law.good_days || (k === "age_checked" && law.age === null)) return "coming_soon";
  if (licenceUntil === null || day > licenceUntil) return "no_licence"; if (way === "delivery" && !law.delivery) return "pickup_only";
  return mrInHours(law.hours, minute) ? null : "not_now";
}
/** What a dish still has to say before it is offered, or null. */
export function mrFoodProblem(category: string, f: MrFacts): "allergens" | "hot_minutes" | null {
  if (mrCat(category)?.kind !== "food" || mrKind(category)) return null; const a = f.allergens;
  if (a !== "ask" && !(Array.isArray(a) && a.every((x) => (MKR.food.allergens as readonly string[]).includes(x)) && new Set(a).size === a.length)) return "allergens";
  return f.hot_minutes === undefined || f.hot_minutes === null || (mrWhole(f.hot_minutes) && f.hot_minutes >= MKR.hot.least && f.hot_minutes <= MKR.hot.most) ? null : "hot_minutes";
}
export function mrHot(readyAt: number, minutes: number, now: number): "fine" | "hurry" | "make_again" { const left = readyAt + minutes * 60 - now; return left <= 0 ? "make_again" : left <= MKR.hot.hurry_minutes * 60 ? "hurry" : "fine"; }
const mrValue = (price: number, q: number): number => Number((2n * BigInt(price) * BigInt(q) + 1000n) / 2000n);
/** What the scale changes: the buyer never pays more than for the weight asked; below nine tenths it is not sent. */
export function mrWeighed(line: { price: number; qty_milli: number }, real: number): { pay: number; back: number } | { why: "too_light" } {
  if (!mrWhole(real) || BigInt(real) * 10_000n < BigInt(line.qty_milli) * BigInt(MKR.weighed.least_part_bps)) return { why: "too_light" };
  const pay = mrValue(line.price, Math.min(real, line.qty_milli)); return { pay, back: mrValue(line.price, line.qty_milli) - pay };
}
export const mrMostEach = (f: MrFacts): number => (f.most_each_milli === undefined ? MKR.pharmacy.most_each_milli : Math.min(f.most_each_milli, MKR.pharmacy.most_each_top_milli));
