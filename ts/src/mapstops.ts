/** Stops on a way, what stands along it, reports from behind the wheel, and where the car was left (MAP; the leader's options, 29 December
 *  2026). Pure rules: the best order of up to nine stops worked out on the device, how much longer each place along the way takes, which
 *  reported danger was just passed and may be asked about, and how long a parked car is remembered. Rules: catalog/map.v1.json journey. */
import { MAP_REG } from "./map.generated.js";
import { locDistanceM, locOffLineMm } from "./location.js";
import type { LocPlace } from "./location.js";
import type { MpReport } from "./mapnet.js";

const MSJ = MAP_REG.journey;
export interface MstParked { at: LocPlace; note: string; t: number; /** When the paid time runs out. */ ends?: number }

/** The quickest order of the stops between a fixed start and a fixed end. s[i][j]: seconds from i to j, null when there is no way; 0 is the
 *  start and the last one the end. Gives the stops (1 to n) in their new order and the seconds of the whole, or null when no order works. */
export function mstOrder(s: readonly (readonly (number | null)[])[]): { order: number[]; s: number } | null {
  const n = s.length - 2, end = n + 1; if (n < 1) return null; const best = new Map<number, { s: number; by: number[] }>();
  for (let i = 1; i <= n; i++) { const x = s[0]![i]; if (x !== null && x !== undefined) best.set((1 << i) * 16 + i, { s: x, by: [i] }); }
  let step = [...best.entries()];
  for (let k = 1; k < n; k++) {
    const next = new Map<number, { s: number; by: number[] }>();
    for (const [key, v] of step) { const last = key % 16, seen = (key - last) / 16; for (let j = 1; j <= n; j++) { if (seen & (1 << j)) continue; const x = s[last]![j]; if (x === null || x === undefined) continue; const id = (seen | (1 << j)) * 16 + j, all = v.s + x, had = next.get(id); if (!had || all < had.s) next.set(id, { s: all, by: [...v.by, j] }); } }
    step = [...next.entries()];
  }
  let win: { order: number[]; s: number } | null = null;
  for (const [, v] of step) { const x = s[v.by.at(-1)!]![end]; if (x !== null && x !== undefined && (!win || v.s + x < win.s)) win = { order: v.by, s: v.s + x }; }
  return win;
}

/** What stands close to a line, nearest to the line first. */
export function mstBeside<T extends { at: LocPlace }>(line: readonly LocPlace[], list: readonly T[], most: number = MSJ.along_most): (T & { off_m: number })[] {
  if (line.length < 2) return [];
  return list.map((x) => ({ ...x, off_m: Math.round(locOffLineMm(x.at, [...line]) / 1000) })).filter((x) => x.off_m <= MSJ.along_m).sort((a, b) => a.off_m - b.off_m).slice(0, most);
}
/** Places to look around so that nothing beside a long way is missed. */
export function mstPoints(line: readonly LocPlace[], every_m: number): LocPlace[] {
  const out: LocPlace[] = []; let go = Infinity; for (const [i, p] of line.entries()) { if (i) go += locDistanceM(line[i - 1]!, p); if (go >= every_m) { out.push(p); go = 0; } } return out;
}

/** The road the traveller is on, and the reported danger that was just passed and not asked about yet. */
export class MstDrive {
  private readonly asked = new Set<string>();
  static road(legs: readonly { road: string; m: number }[], m: number): string | null { let u = 0; for (const l of legs) { u += l.m; if (m < u) return l.road; } return legs.at(-1)?.road ?? null; }
  passed(legs: readonly { road: string; m: number }[], m: number, news: readonly MpReport[]): MpReport | null {
    let u = 0; for (const l of legs) { u += l.m; if (u > m) break; if (m - u > MSJ.ask_within_m) continue; for (const n of news) { const k = `${n.road}/${n.kind}`; if (n.road === l.road && !this.asked.has(k)) { this.asked.add(k); return n; } } }
    return null;
  }
  /** The person's own report is not asked back. */
  mine(road: string, kind: string): void { this.asked.add(`${road}/${kind}`); }
}

/** A parked car is remembered for two days, on this device only. */
export const mstParked = (p: MstParked | null, now: number): MstParked | null => (p && now - p.t < MSJ.parked_s && p.t <= now ? p : null);
