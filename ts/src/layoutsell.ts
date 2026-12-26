/** More sellers around a layout (LL piece 9: E4 stalls, E5 places still free, E6 templates by designers, E15 workers for the day, E17 Try Our Hall; owner locked 26 December
 *  2026; section 8; blueprint 64.12.12): the port of core/layout_sell.py, held against contract/vectors/layout-sell.v1.json (`python3 tools/layout_sell_vectors.py` after a
 *  change). Whole minor units and quarters of an hour; a price is rounded once. */
import { roundDiv } from "./books.js";
import { LAYOUT_MONEY } from "./layoutmoney.generated.js";
import { LmBad } from "./layoutmoney.js";

const LS_RULES = LAYOUT_MONEY.sell, lsWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
export type LsRole = "setup" | "waiter" | "security";
/** The price of workers for the day: rates are for one person and one hour, quarters is how long in quarters of an hour. */
export function lsWorkers(rates: Readonly<Record<string, number>>, ask: Readonly<Record<string, number>>, quarters: number): number {
  if (!lsWhole(quarters) || quarters < LS_RULES.least_quarters || quarters > LS_RULES.most_quarters) throw new LmBad("hours"); const l = Object.entries(ask);
  if (!l.length || l.some(([r, n]) => !(LS_RULES.roles as readonly string[]).includes(r) || !Object.hasOwn(rates, r) || !lsWhole(n) || n < 1) || l.reduce((a, [, n]) => a + n, 0) > LS_RULES.most_people) throw new LmBad("people");
  return roundDiv(l.reduce((a, [r, n]) => a + rates[r]! * n, 0) * quarters, LS_RULES.quarters);
}
/** Which places are offered to people who look for something that day: never those kept back, and never a wheelchair place, which stays for who needs it. */
export function lsOffered(places: readonly (readonly [string, boolean])[], keep: number, taken: readonly string[] = []): string[] { if (!lsWhole(keep)) throw new LmBad("number"); const free = places.filter(([n, access]) => !access && !taken.includes(n)).map(([n]) => n); return free.slice(0, Math.max(0, free.length - keep)); }
interface LsBook { parts?: readonly object[] }
const LS_NOT: readonly string[] = ["id", "name", "x", "y", "price", "colour", "section", "lock"], lsSorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(lsSorted) : v && typeof v === "object" ? Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, lsSorted(x)]) : v);
const lsShape = (b: LsBook): string => JSON.stringify((b.parts ?? []).map((p) => JSON.stringify(Object.entries(p).filter(([k]) => !LS_NOT.includes(k)).sort(([a], [z]) => (a < z ? -1 : 1)).map(([k, v]) => [k, lsSorted(v)]))).sort());
/** A copy of a ready free template is not somebody's own work, whatever it is called and wherever it was moved. */
export const lsOwnWork = (b: LsBook, ready: readonly LsBook[]): boolean => { if (!b.parts?.length) return false; const s = lsShape(b); return ready.every((r) => lsShape(r) !== s); };
export interface LsFigures { one: number; share: number; gets: number; all: number; all_share: number; all_gets: number }
/** What a business sees before it switches on: for one place, and if all of them are taken. */
export function lsFigures(places: number, price: number, share: number): LsFigures { if (![places, price, share].every(lsWhole)) throw new LmBad("number"); const gets = Math.max(0, price - share); return { one: price, share, gets, all: places * price, all_share: places * share, all_gets: places * gets }; }
