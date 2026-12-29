/** Lines between the buyer and whoever brings the order: the same rules as core/market_carry.py; contract/vectors/market.v1.json (carry)
 *  proves both agree. */
import { CARRY } from "./marketcarry.generated.js";

export type McaSide = "buyer" | "carrier";
export interface McaLine { by: McaSide; line: string }
/** Why this line cannot be said now, or null. */
export function mcaProblem(by: string, line: string, step: string, said: readonly McaLine[]): "unknown" | "not_now" | "full" | "twice" | null {
  const mine: readonly string[] | undefined = by === "buyer" || by === "carrier" ? CARRY[by] : undefined, last = said[said.length - 1];
  if (!mine?.includes(line)) return "unknown"; if (step !== CARRY.at) return "not_now";
  if (said.filter((x) => x.by === by).length >= CARRY.most_each) return "full"; return last && last.by === by && last.line === line ? "twice" : null;
}
