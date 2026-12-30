/** Paying a LynkMarket order with the shop's own cards, and a bill on a company's name: the same rules as core/market_pay.py;
 *  contract/vectors/market.v1.json (paying) proves both agree. Splitting over cards is LynkCart's (ts/src/cart.ts caSplit). */
import { MARKET } from "./market.generated.js";

const MPAY = MARKET.paying;
/** Why a company cannot stand on the bill, or null. The number may be left out: not every business has one. */
export function mpCompanyProblem(name: string, number: string): "name" | "number" | null {
  const n = [...name.trim().split(/\s+/u).join(" ")].length, x = number.trim(), C = MPAY.company; if (n < C.shortest_name || n > C.longest_name) return "name";
  return x && ([...x].length > C.longest_number || !/^[\p{L}\p{N}]+(?:[ ./-]?[\p{L}\p{N}]+)*$/u.test(x)) ? "number" : null;
}
/** What a reward takes off, shared over the lines by what each costs; the units left over go to the first lines with room. */
export function mpSpread(off: number, values: readonly number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0), all = Math.min(off, total), out = values.map((v) => (total ? Number((BigInt(all) * BigInt(v)) / BigInt(total)) : 0)); let left = all - out.reduce((a, b) => a + b, 0);
  return out.map((n, i) => { const k = Math.min(left, values[i]! - n); left -= k; return n + k; });
}
/** What goes back goes first to where money came from; the rest is store credit of the shop. */
export function mpBack(amount: number, moneyLeft: number): { money: number; credit: number } { const n = Math.min(amount, Math.max(0, moneyLeft)); return { money: n, credit: amount - n }; }
