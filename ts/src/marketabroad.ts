/** Selling to buyers in other countries (LynkMarket options, piece 12): the same rules as core/market_abroad.py;
 *  contract/vectors/market.v1.json (abroad) proves both agree. One full amount before paying, import costs included; nothing at the door. */
import { MARKET } from "./market.generated.js";

export const MAB = MARKET.abroad;
export interface MabRow { to: string; fee: number | null; more: number | null; days: readonly number[] }
export interface MabFacts { what: string; origin: string; grams: number | null; code: string }
export interface MabCosts { duty: number; tax: number; clearance: number }
const mabWhole = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0, mabOne = (s: string): string => s.trim().split(/\s+/).join(" ");
/** One reason for each of the shop's rows, or null: country, fee, days. */
export function mabRows(rows: readonly MabRow[], home: string): ("country" | "fee" | "days" | null)[] {
  const seen = new Set<string>(); return rows.map((x) => {
    const [a, b] = x.days, why = !/^[A-Z]{2}$/.test(x.to) || x.to === home || seen.has(x.to) ? "country" : !mabWhole(x.fee) || !mabWhole(x.more) ? "fee" : x.days.length !== 2 || !mabWhole(a) || !mabWhole(b) || a < 1 || a > b || b > MAB.days_most ? "days" : null;
    if (!why) seen.add(x.to); return why;
  });
}
/** What is missing before an item may be offered abroad: kind, what, origin, grams, code. */
export function mabFacts(category: string, f: MabFacts): string[] {
  const out: string[] = [], what = [...mabOne(f.what)].length, code = f.code.replace(/[. ]/g, "");
  if (!(MAB.categories as readonly string[]).includes(category)) out.push("kind"); if (what < MAB.what_least || what > MAB.what_most) out.push("what");
  if (!/^[A-Z]{2}$/.test(f.origin)) out.push("origin"); if (!mabWhole(f.grams) || f.grams < 1 || f.grams > MAB.grams_most) out.push("grams");
  if (code && (!/^[0-9]+$/.test(code) || code.length < MAB.code_digits[0]! || code.length > MAB.code_digits[1]!)) out.push("code"); return out;
}
export const mabWeight = (lines: readonly { grams: number; qty_milli: number }[]): number => lines.reduce((n, x) => n + Math.ceil((x.grams * x.qty_milli) / 1000), 0);
export const mabFee = (row: { fee: number; more: number }, grams: number): number => row.fee + row.more * Math.max(0, Math.ceil(grams / 1000) - 1);
export function mabTotals(goods: number, fee: number, c: MabCosts): { goods: number; delivery: number; import: number; total: number } { const i = c.duty + c.tax + c.clearance; return { goods, delivery: fee, import: i, total: goods + fee + i }; }
