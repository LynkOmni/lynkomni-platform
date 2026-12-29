/** What every live desk of LynkBooking shares on a device (section 8; blueprint 64.12.12; services/live_desk.py): it works by the page's own engine, also without internet; each act is kept in
 *  its order until the cloud has it, counts once, and then the cloud's own list takes the place of the copy. What it makes has names of this device's own block, so the cloud keeps the same
 *  ones. ts/src/carcloud.ts stands on it; ts/src/linecloud.ts came first and does the same for buses, trains and boats. */
import type { DkCall, DkHost } from "./deskcloud.js";

export interface AdAct { key: string; t: number; by: string; op: string; a: unknown; n?: number; made?: string[] }
export type AdHost = DkHost & { device?: () => string };
/** The engine counts its names here. */
export interface AdCount { number: number }
export const AD_BLOCK = 1_000_000, adKey = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
const AD_MOST = 200;

/** One act with the names it made; nothing of the smaller acts inside it. */
export class ActOnce {
  deep = 0; made: string[] = []; tell: (op: string, by: string, a: unknown, n: number, made: string[]) => void = () => undefined;
  run<T extends { ok: boolean }>(E: AdCount, op: string, by: string, a: unknown, f: () => T): T { if (this.deep) return f(); this.deep++; this.made = []; const n = E.number; let r: T; try { r = f(); } finally { this.deep--; } if (r.ok) this.tell(op, by, a, n, this.made); return r; }
}

export abstract class ActDesk<Told> {
  /** The page's own word when something could not stand. */ heard: ((op: string, why: string) => void) | null = null; jobs: AdAct[] = []; loaded = false; /** Who still has to choose, by record. */ told: Record<string, Told> = {}; protected once = new ActOnce(); private busy = false; private desk = 0; private ends = 0; private E!: AdCount; private h: AdHost;
  constructor(private call: DkCall, h: AdHost) { this.h = { ...h, refused: (op, why) => { this.heard?.(op, why); h.refused(op, why); } }; }
  /** Called once by the desk itself, when its engine is there. */
  protected begin(E: AdCount): void {
    this.E = E; this.once.tell = (op, by, a, n, made) => { this.ends = E.number; this.jobs.push(JSON.parse(JSON.stringify({ key: (this.h.key ?? adKey)(), t: this.h.now(), by, op, a, ...(made.length ? { n, made } : {}) })) as AdAct); this.store(); queueMicrotask(() => void this.flush()); };
    try { const k = JSON.parse(this.h.kept?.() ?? "{}") as { jobs?: AdAct[]; desk?: number; ends?: number }; if (Array.isArray(k.jobs)) this.jobs = k.jobs; this.desk = k.desk ?? 0; this.ends = k.ends ?? 0; } catch { /* unreadable: nothing waits */ }
    this.count(); if (!this.desk) E.number = AD_BLOCK * (1_000_000 + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) * 7e9));                       // before the cloud gave this device its number: a block nobody else has
  }
  /** The cloud's own list takes the place of the copy. */
  protected abstract take(x: Record<string, unknown>): void;
  get waits(): number { return this.jobs.length; }
  private count(): void { const E = this.E; if (this.desk) E.number = Math.max(this.desk * AD_BLOCK, this.ends, E.number >= this.desk * AD_BLOCK && E.number < (this.desk + 1) * AD_BLOCK ? E.number : 0); }
  private store(): void { this.h.keep?.(this.jobs.length || this.desk ? JSON.stringify({ jobs: this.jobs, desk: this.desk, ends: this.ends }) : null); }
  async flush(): Promise<boolean> {
    if (this.busy) return false; this.busy = true;
    try {
      if (!this.desk) { const r = await this.call("number", { device: this.h.device?.() ?? adKey() }); if (!r.ok) { this.h.refused("", r.why ?? ""); return false; } this.desk = Number(r["desk"]); this.count(); this.store(); }
      while (this.jobs.length) {
        const l = this.jobs.slice(0, AD_MOST), r = await this.call("acts", { list: l }); if (!r.ok) { this.h.refused("", r.why ?? ""); return false; } const done = new Map((r["done"] as { key: string; ok: boolean; why?: string | null; left: boolean }[]).map((x) => [x.key, x])); this.jobs = this.jobs.filter((j) => !done.has(j.key)); this.store();
        for (const j of l) { const x = done.get(j.key); if (x && !x.ok) this.h.refused(j.op, x.why ?? ""); else if (x?.left) this.h.refused(j.op, "left"); }
      }
      const x = await this.call("desk", {}); if (!x.ok) { this.h.refused("", x.why ?? ""); return false; } if (!this.jobs.length) { this.take(x); this.told = x["told"] as Record<string, Told>; this.count(); this.loaded = true; } return true;
    } catch { return false; } finally { this.busy = false; this.h.after(); }
  }
}
