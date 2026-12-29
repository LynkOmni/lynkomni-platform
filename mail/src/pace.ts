/** How fast one caller may ask. A program that asks without end is slowed down here, before anything is read or looked up for it, so nobody beside it waits; a person never gets near it.
 * Kept in memory only: each running copy of the program counts for itself, and a restart forgets it. */
export interface Rate { /** So many at once. */ burst: number; /** So many a second after that. */ second: number }
/** A device or a program with somebody's sign-in; the company's own list of people; another service of the business. */
export const PACES = { session: { burst: 900, second: 20 }, list: { burst: 1500, second: 60 }, side: { burst: 900, second: 30 } } satisfies Record<string, Rate>;
export type Paced = keyof typeof PACES; const MOST = 200_000;
interface Cup { left: number; at: number; no: number; from: number }
export class Pace {
  private cups = new Map<string, Cup>(); constructor(private rates: Record<Paced, Rate> = PACES) {}
  /** 0: go on. Otherwise in how many milliseconds to come back; `first` is true once in an hour, so that somebody is told. */
  take(kind: Paced, key: string, now: number): { wait: number; first: boolean } {
    const r = this.rates[kind], k = `${kind} ${key}`; let c = this.cups.get(k); if (!c) { if (this.cups.size >= MOST) this.tidy(now); c = { left: r.burst, at: now, no: 0, from: -Infinity }; this.cups.set(k, c); }
    if (now > c.at) c.left = Math.min(r.burst, c.left + (now - c.at) / 1000 * r.second); c.at = now; if (c.left >= 1) { c.left--; return { wait: 0, first: false }; }
    c.no++; const first = now - c.from > 3_600_000; if (first) c.from = now; return { wait: Math.max(1, Math.ceil((1 - c.left) / r.second * 1000)), first };
  }
  /** Whoever has a full cup again has nothing to be remembered for. When all are busy, the oldest go. */
  private tidy(now: number): void { for (const [k, c] of this.cups) { const r = this.rates[k.slice(0, k.indexOf(" ")) as Paced]; if (c.left + (now - c.at) / 1000 * r.second >= r.burst && now - c.from > 3_600_000) this.cups.delete(k); } let over = this.cups.size - MOST * 0.9; if (over > 0) for (const k of this.cups.keys()) { if (over-- <= 0) break; this.cups.delete(k); } }
  get size(): number { return this.cups.size; }
}
