/** The days and times a shop offers, the days it is away, and changing an order (catalog/market.v1.json wishes). The Python reference is
 *  core/market_times.py; contract/vectors/market.v1.json (times) proves both agree. Days are whole days since 1970, minutes are minutes of
 *  the day, both in the shop's own clock. */
import { MARKET } from "./market.generated.js";

const WISH = MARKET.wishes;
export interface MiTimes { hours: Record<string, readonly (readonly [number, number] | readonly number[])[]>; slot: number; ahead: number; lead: number; most?: number }
export interface MiAway { from: number; to: number }
export type MiSlot = [number, number, number];
const miWhole = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
/** 1 Monday to 7 Sunday. */
export const miWeekday = (day: number): number => ((day + 3) % 7) + 1;
export function miTimesProblem(x: Partial<MiTimes>): "hours" | "slot" | "ahead" | "lead" | "most" | null {
  if (!x.hours || !Object.values(x.hours).some((s) => s.length)) return "hours";
  for (const [d, spans] of Object.entries(x.hours)) { if (!/^[1-7]$/.test(d) || spans.length > WISH.hours_most) return "hours"; let end = -1; for (const [a, b] of spans) { if (!miWhole(a) || !miWhole(b) || a <= end || a >= b || b > 1440) return "hours"; end = b; } }
  if (!(WISH.slot_minutes as readonly number[]).includes(x.slot!)) return "slot"; if (!(WISH.days_ahead as readonly number[]).includes(x.ahead!)) return "ahead";
  if (!miWhole(x.lead) || x.lead > 2880) return "lead"; return x.most !== undefined && (!miWhole(x.most) || x.most < 1 || x.most > WISH.per_slot_most) ? "most" : null;
}
export const miAwayProblem = (a: Partial<MiAway>, today: number): "days" | null => (miWhole(a.from) && miWhole(a.to) && today <= a.to && a.from <= a.to && a.to - a.from < WISH.away_longest_days && a.from <= today + WISH.away_ahead_days ? null : "days");
/** The day the shop is there again, or null when it is not away on this day. */
export const miBackOn = (away: MiAway | null | undefined, day: number): number | null => (away && away.from <= day && day <= away.to ? away.to + 1 : null);
/** Every time a buyer may choose now, in order: never a full one, one too soon, or one while the shop is away. */
export function miSlots(x: MiTimes | null | undefined, away: MiAway | null | undefined, day: number, minute: number, taken: Readonly<Record<string, number>> = {}): MiSlot[] {
  const out: MiSlot[] = []; if (!x) return out;
  for (let d = day; d <= day + x.ahead; d++) { if (miBackOn(away, d) !== null) continue; for (const [a, b] of x.hours[String(miWeekday(d))] ?? []) for (let s = a!; s + x.slot <= b!; s += x.slot) { if ((d - day) * 1440 + s < minute + x.lead || (x.most !== undefined && (taken[`${d}:${s}`] ?? 0) >= x.most)) continue; out.push([d, s, s + x.slot]); } }
  return out;
}
export const miWordsProblem = (note: string, gift: string): "note" | "gift" | null => ([...note.trim()].length > WISH.note_longest ? "note" : [...gift.trim()].length > WISH.gift_longest ? "gift" : null);
/** What changing an order to this total means: why not, or how much goes back at once. */
export const miChange = (step: string, pay: "online" | "cash", paid: number, total: number): { why: "not_now" | "dearer" } | { back: number } => (!(WISH.change_steps as readonly string[]).includes(step) ? { why: "not_now" } : pay === "online" && total > paid ? { why: "dearer" } : { back: pay === "online" ? paid - total : 0 });
