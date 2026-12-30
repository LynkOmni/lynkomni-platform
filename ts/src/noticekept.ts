/** NOTICE offline (owner 2026-12-25, points 74 and 76): what is coming (a shift, a booking, a payment day, a medicine time, a reminder) is
 *  kept on the device beforehand and rings there without internet. Only the kind, the record's own reference and the times are kept:
 *  no name, no word of a message, no place. The cloud's newer list always wins; what was done or cancelled elsewhere is gone with it.
 *  A browser cannot wake a closed page by itself: what came due meanwhile rings when LynkOmni opens, if it is still worth it. */
import { stillUseful } from "./notice.js";
import { keepValue, keptValue } from "./storage.js";

export interface Coming { id: string; kind: string; record: string; at: number; until?: number }
export interface Due { ring: Coming[]; bell: Coming[] }
const NK_KEY = "lynkomni.coming.v1", NK_MOST = 200, NK_AHEAD = 14 * 86400;
const nkClean = (x: unknown): x is Coming => { const c = x as Coming; return !!c && typeof c.id === "string" && typeof c.kind === "string" && typeof c.record === "string" && Number.isInteger(c.at); };
export class ComingList {
  private list: Coming[] = []; private done = new Set<string>(); private timer: ReturnType<typeof setTimeout> | null = null;
  constructor(private o: { due: (d: Due) => void; now?: () => number }) { try { const k = JSON.parse(keptValue(NK_KEY) ?? "[]") as unknown[]; this.list = Array.isArray(k) ? k.filter(nkClean) : []; } catch { this.list = []; } }
  private now(): number { return this.o.now?.() ?? Math.floor(Date.now() / 1000); }
  private keep(): void { keepValue(NK_KEY, JSON.stringify(this.list)); }
  get coming(): readonly Coming[] { return this.list; }
  /** The cloud's own list for the next two weeks, soonest first; it replaces the old one, so nothing cancelled elsewhere rings. */
  fromCloud(all: readonly Coming[]): void {
    const now = this.now();
    this.list = all.filter((c) => nkClean(c) && !this.done.has(c.id) && c.at <= now + NK_AHEAD).map(({ id, kind, record, at, until }) => ({ id, kind, record, at, ...(until ? { until } : {}) })).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).slice(0, NK_MOST);
    this.keep(); this.look();
  }
  /** One made on the device itself, offline or not. */
  add(c: Coming): void { this.fromCloud([...this.list.filter((x) => x.id !== c.id), c]); }
  remove(id: string): void { this.done.add(id); this.list = this.list.filter((c) => c.id !== id); this.keep(); }
  /** What came due: once each. Rings when it is still worth it, else it only waits in the bell. Then sleeps until the next one. */
  look(): void {
    const now = this.now(), due = this.list.filter((c) => c.at <= now);
    if (due.length) {
      for (const c of due) this.done.add(c.id);
      this.list = this.list.filter((c) => c.at > now); this.keep();
      this.o.due({ ring: due.filter((c) => stillUseful(c.kind, c.at, now, c.until ?? null)), bell: due.filter((c) => !stillUseful(c.kind, c.at, now, c.until ?? null)) });
    }
    if (this.timer) clearTimeout(this.timer);
    const next = this.list[0]; this.timer = next && typeof document !== "undefined" ? setTimeout(() => this.look(), Math.min(Math.max(next.at - this.now(), 1) * 1000, 3_600_000)) : null;   // looks at least every hour: a phone that slept or changed its clock
  }
}
