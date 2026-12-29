/** Turns said with what a person sees there: "Turn left, by the City Bakery" (MAP; the leader's options, 30 December 2026). Only places everybody
 *  can see, only when no other place of the same name stands close by, and never for money. Rule: catalog/map.v1.json turn_mark. */
import { MAP_REG } from "./map.generated.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

export interface MmPlace { name: string; at: LocPlace }
/** The name to say at a turn, or null when nothing there helps. */
export function mmBy(turn: LocPlace, seen: readonly MmPlace[]): string | null {
  const F = MAP_REG.turn_mark, near = seen.map((p) => ({ p, m: locDistanceM(p.at, turn) })).filter((x) => x.m <= F.same_m && x.p.name.trim());
  const best = near.filter((x) => x.m <= F.near_m && near.filter((y) => y.p.name === x.p.name && locDistanceM(y.p.at, x.p.at) > 5).length === 0).sort((a, b) => a.m - b.m || (a.p.name < b.p.name ? -1 : 1))[0];
  return best?.p.name ?? null;
}
