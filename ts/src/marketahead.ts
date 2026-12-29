/** Ordering an item before it is on sale: the same rules as core/market_ahead.py; contract/vectors/market.v1.json (ahead) proves both agree. */
import { MARKET } from "./market.generated.js";

const MAH = MARKET.ahead;
/** An item with this first day of sale can only be ordered ahead. */
export const maNotYet = (day: number | null | undefined, today: number): boolean => typeof day === "number" && day > today;
export const maDayProblem = (day: number, today: number, moved = false): "day" | null => (Number.isInteger(day) && day >= (moved ? today : today + 1) && day <= today + MAH.latest_days ? null : "day");
/** The price they saw, or today's when it is lower. */
export const maPrice = (asked: number, now: number): number => Math.min(asked, now);
/** Whose item is here, in the order they asked; whoever asked first waits first. */
export function maServe(waiting: readonly { id: string; at: number; qty_milli: number }[], free: number | null): string[] {
  const out: string[] = []; for (const w of [...waiting].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))) { if (free !== null) { if (w.qty_milli > free) break; free -= w.qty_milli; } out.push(w.id); } return out;
}
