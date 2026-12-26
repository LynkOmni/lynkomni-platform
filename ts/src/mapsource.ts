/** The map is never down (MAP 66): a piece of the map comes from the first source; when that is out, slow or sends something broken, from the second;
 *  and with neither, from what the device already keeps, with its day. A piece counts only when its fingerprint is the one in the signed list, so a
 *  second source can never bring another map. A source that failed rests, longer each time, and is tried again by itself.
 *  Rules: catalog/map.v1.json sources. */
import { MAP_REG } from "./map.generated.js";

export interface MsList { day: string; pieces: Readonly<Record<string, string>> }                    // fingerprint of every piece, from the signed list
export interface MsDoor { id: string; get(piece: string): Promise<string | null> }                   // null: this source does not have it
export interface MsKept { text: string; day: string }
export type MsGot = { text: string; from: string; day: string; old: boolean } | null;
export type MsState = "well" | "second" | "saved" | "out";
const R = MAP_REG.sources;

export class MapSources {
  private readonly rest = new Map<string, { until: number; times: number }>(); private last: MsState = "well"; private readonly fails: { source: string; t: number; why: "out" | "slow" | "broken" }[] = [];
  /** wait: a clock that ends a call that takes too long; the page gives setTimeout, a test its own. */
  constructor(private doors: readonly MsDoor[], private list: MsList, private print: (text: string) => string, private kept: (piece: string) => MsKept | null, private now: () => number, private wait: (ms: number) => Promise<void>) {}
  /** A newer signed list replaces the old one; an older one never does. */
  newer(l: MsList): boolean { if (l.day <= this.list.day) return false; this.list = l; return true; }
  async piece(id: string): Promise<MsGot> {
    const want = this.list.pieces[id], have = this.kept(id); if (want && have && this.print(have.text) === want) return { text: have.text, from: "device", day: this.list.day, old: false };      // the same piece is never fetched twice
    if (want) for (const [i, d] of this.doors.entries()) {
      const r = this.rest.get(d.id); if (r && this.now() < r.until) continue; let text: string | null = null, why: "out" | "slow" | "broken" | "" = "";
      try { const g = await Promise.race([d.get(id), this.wait(R.wait_ms).then(() => undefined)]); if (g === undefined) why = "slow"; else if (g !== null && this.print(g) !== want) why = "broken"; else text = g; } catch { why = "out"; }
      if (why) { const times = (r?.times ?? 0) + 1; this.rest.set(d.id, { times, until: this.now() + Math.min(R.rest_most_s, R.rest_s * 2 ** (times - 1)) }); this.fails.push({ source: d.id, t: this.now(), why }); if (this.fails.length > R.keep) this.fails.shift(); continue; }
      if (text === null) continue; this.rest.delete(d.id); this.last = i ? "second" : "well"; return { text, from: d.id, day: this.list.day, old: false };
    }
    this.last = have ? "saved" : "out"; return have ? { text: have.text, from: "device", day: have.day, old: true } : null;
  }
  /** One honest line for LynkStatus: how the map comes now, and what failed since a moment. No person and no place is in it. */
  status(since: number): { state: MsState; fails: Record<string, number> } { const n: Record<string, number> = {}; for (const f of this.fails) if (f.t >= since) n[f.source] = (n[f.source] ?? 0) + 1; return { state: this.last, fails: n }; }
}
