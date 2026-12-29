/** LynkSaver for one area of a business (SAVER everywhere, part 4), as a door an engine is handed: what several things cost together under
 *  the seller's own rule for that area only, today or by a rule kept with an earlier sale. An engine never works out the discount itself. */
import type { LiveSaver, StLine, StRule } from "./savertool.js";

/** `cost`: what the seller paid for it, where it is known, so the rule never sells below it. */
export interface SdThing { id: string; price: number; cost?: number }
export interface SdToday { pay: number; saved: number; count: number; percent: number; lines: readonly number[]; rule: unknown }
export interface SaverDoor { today(day: string, things: readonly SdThing[], branch?: string): SdToday | null; under(rule: unknown, things: readonly SdThing[]): number; /** Where the cloud hears what was really paid or came back (services/saver_tool.py told): it alone works out LynkOmni's share. */ tell?: ((f: SdFact) => void) | undefined }
/** `rest`: the paid ones this belongs with. `things`: what it holds at its list prices; after a return, what stays of it. `pays`: what was paid, or went back. `saver`: LynkSaver lowered it. */
export interface SdFact { what: "paid" | "back"; ref: string; rest: string[]; things: SdThing[]; pays: number; saver: boolean; day: string; cash: boolean }
export interface SdAdded { price: number; off: number; count: number; rule: unknown }

/** What one more thing costs beside what the buyer already has: the price of all together less the price of what they have. Null when nothing is taken off. */
export function sdAdded(door: SaverDoor | null, day: string, had: readonly SdThing[], price: number, branch = ""): SdAdded | null {
  const q = door && price > 0 ? door.today(day, [...had, { id: "new", price }], branch) : null; if (!q) return null;
  const now = q.pay - door!.under(q.rule, had); return now < price ? { price: now, off: price - now, count: q.count, rule: q.rule } : null;
}
/** The door onto a business's own rules (ts/src/savertool.ts), for one area. */
export function saverDoor(S: () => LiveSaver, area: string, tell?: (f: SdFact) => void): SaverDoor {
  return { tell, today: (day, things, branch = "") => { const q = S().quote(day, branch, things as readonly StLine[], area); return q.rule ? { ...q, rule: q.rule } : null; }, under: (rule, things) => S().under(rule as StRule, things as readonly StLine[]) };
}
