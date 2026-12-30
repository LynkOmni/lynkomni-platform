/** The map on another day (MAP 43): roads that will be closed, and market days, so a way for next week is right for next week. One person
 *  plans a closure and another confirms it; until then it is shown as waiting and no way goes round it. A market day comes every so many
 *  days counted from one that is known, because in many places the week has not seven days. Nothing is guessed: a day nobody told about says so.
 *  Rules: catalog/map.v1.json days. Words: web/map (mp_dy_). */
import { MAP_REG } from "./map.generated.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

/** from and to are moments; the road opens again at to. */
export interface MdClosure { id: string; road: string; from: number; to: number; by: string; sure: string | null }
export interface MdMarket { id: string; at: LocPlace; name: string; every: number; since: string }
export type MdWhy = "road" | "days" | "twice" | "own" | "not_there" | "every" | "name";
const mdNo = (why: MdWhy): { ok: false; why: MdWhy } => ({ ok: false, why }), MD_R = MAP_REG.days, MD_DAY = 86_400;
const mdDayN = (d: string): number => (/^\d{4}-\d\d-\d\d$/.test(d) ? Date.parse(`${d}T00:00:00Z`) / 1000 / MD_DAY : NaN);

export class LiveDays {
  readonly closures: MdClosure[] = []; readonly markets: MdMarket[] = []; private n = 0;
  plan(x: { road: string; from: number; to: number; by: string }, now: number): { ok: true; id: string } | { ok: false; why: MdWhy } {
    if (!x.road || !x.by) return mdNo("road"); if (!Number.isSafeInteger(x.from) || !Number.isSafeInteger(x.to) || x.to <= x.from || x.to <= now || x.to - x.from > MD_R.most_days * MD_DAY || x.from - now > MD_R.most_days * MD_DAY) return mdNo("days");
    if (this.closures.some((c) => c.road === x.road && c.from < x.to && x.from < c.to)) return mdNo("twice");
    const id = `c${++this.n}`; this.closures.push({ id, road: x.road, from: x.from, to: x.to, by: x.by, sure: null }); return { ok: true, id };
  }
  /** Never by the person who planned it. */
  confirm(id: string, by: string): { ok: true } | { ok: false; why: MdWhy } { const c = this.closures.find((x) => x.id === id); if (!c || !by) return mdNo("not_there"); if (c.by === by) return mdNo("own"); c.sure ??= by; return { ok: true }; }
  /** For the route: is this road closed when it is reached? */
  shut = (road: string, t: number): boolean => this.closures.some((c) => c.sure !== null && c.road === road && c.from <= t && t < c.to);
  /** What is planned for a stretch of time, the first first. */
  between(from: number, to: number): MdClosure[] { return this.closures.filter((c) => c.from < to && from < c.to).sort((a, b) => a.from - b.from); }

  market(x: { at: LocPlace; name: string; every: number; since: string }): { ok: true; id: string } | { ok: false; why: MdWhy } {
    if (!x.name.trim()) return mdNo("name"); if (!Number.isInteger(x.every) || x.every < MD_R.market_every[0] || x.every > MD_R.market_every[1]) return mdNo("every"); if (Number.isNaN(mdDayN(x.since))) return mdNo("days");
    const near = this.markets.findIndex((m) => locDistanceM(m.at, x.at) < 60); if (near >= 0) this.markets.splice(near, 1); const id = `m${++this.n}`; this.markets.push({ id, ...x, name: x.name.trim() }); return { ok: true, id };
  }
  /** The markets held on a day near a place, the nearest first. */
  held(day: string, p: LocPlace): MdMarket[] { const n = mdDayN(day); return this.markets.filter((m) => { const k = n - mdDayN(m.since); return k >= 0 && k % m.every === 0 && locDistanceM(m.at, p) <= MD_R.near_m; }).sort((a, b) => locDistanceM(a.at, p) - locDistanceM(b.at, p)); }
}
