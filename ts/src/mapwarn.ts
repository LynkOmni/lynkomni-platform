/** Warnings while travelling (MAP 60): too fast for the limit written on the map, a danger ahead from road news with its age, and a speed
 *  camera only in a country whose law was confirmed to allow it. Each is said once, in good time for the speed; nothing is guessed: a road
 *  without a limit gives no speed warning. Rules: catalog/map.v1.json warnings. Words: web/map (mp_wr_). */
import { MAP_REG } from "./map.generated.js";
import type { MpReportKind } from "./mapnet.js";

const MWN = MAP_REG.warnings;
export interface MwnDanger { road: string; kind: MpReportKind; t: number }
export interface MwnSaid { what: MpReportKind | "camera"; m: number; age_s: number | null }

export class LiveWarnings {
  private over: number | null = null; private told: number | null = null; private readonly said = new Set<string>();
  constructor(private cameras: readonly string[] = MWN.cameras) {}
  /** True at the moment it should be said: above the limit by more than the margin, for long enough, and not said a moment ago. */
  fast(limit_kmh: number | null, mms: number, t: number): boolean {
    if (!limit_kmh || mms * 36 * 10_000 <= limit_kmh * 10_000 * (10_000 + MWN.over_bp)) { this.over = null; return false; }
    this.over ??= t; if (t - this.over < MWN.over_s || (this.told !== null && t - this.told < MWN.again_s)) return false; this.told = t; return true;
  }
  /** How far ahead a warning still leaves time at this speed. */
  static ahead(mms: number): number { return Math.min(MWN.ahead_m[1]!, Math.max(MWN.ahead_m[0]!, Math.round((mms * MWN.ahead_s) / 1000))); }
  /** The dangers that begin ahead on the way, nearest first, each said once. legs: the roads of the way in order; m: how far along it. */
  dangers(legs: readonly { road: string; m: number }[], m: number, mms: number, news: readonly MwnDanger[], t: number, cameras: { country: string; roads: readonly string[] } | null = null): MwnSaid[] {
    const far = LiveWarnings.ahead(mms), out: MwnSaid[] = []; let at = 0;
    for (const l of legs) { const d = Math.round(at - m); at += l.m; if (d <= 0) continue; if (d > far) break;
      for (const n of news) { const k = `${n.road}/${n.kind}/${n.t}`; if (n.road === l.road && n.t <= t && !this.said.has(k)) { this.said.add(k); out.push({ what: n.kind, m: d, age_s: t - n.t }); } }
      if (cameras && this.cameras.includes(cameras.country) && cameras.roads.includes(l.road) && !this.said.has(`${l.road}/camera`)) { this.said.add(`${l.road}/camera`); out.push({ what: "camera", m: d, age_s: null }); } }
    return out;
  }
}
