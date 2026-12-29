/** How the sold app does, for the people who run it at LynkOmni: sums only. Each company hands in its own few numbers once a night; what leaves here never names one, and a group of fewer than five is not shown, nor what would give it away. */
import { shape, type Sql } from "./store.js";
/** One company's day: no name, no address, no domain. */
export interface Figure { tier: 0 | 1 | 2 | 3; trial: boolean; boxes: number; domains: number; there: number; back: number; moans: number; /** Its emails to outside wait until a person has looked. */ held: boolean }
export interface Sum { businesses: number; trials: number; boxes: number; domains: number; there: number; back: number; moans: number; held: number }
/** `null`: too few to show. */ export interface Figures { day: number; all: Sum | null; tiers: (Sum | null)[] }
/** The smallest group that is shown. */ export const FEW = 5; const DAY = 86_400_000;
const ZERO: Sum = { businesses: 0, trials: 0, boxes: 0, domains: 0, there: 0, back: 0, moans: 0, held: 0 };
export class FigureBook {
  constructor(private s: Sql) { shape(s, "figures", [["CREATE TABLE figures (company TEXT PRIMARY KEY, day INTEGER NOT NULL, tier INTEGER NOT NULL, trial INTEGER NOT NULL, boxes INTEGER NOT NULL, domains INTEGER NOT NULL, there INTEGER NOT NULL, back INTEGER NOT NULL, moans INTEGER NOT NULL, held INTEGER NOT NULL) WITHOUT ROWID"]]); }
  put(company: string, f: Figure, now: number): void { this.s.run("INSERT INTO figures (company, day, tier, trial, boxes, domains, there, back, moans, held) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (company) DO UPDATE SET day = excluded.day, tier = excluded.tier, trial = excluded.trial, boxes = excluded.boxes, domains = excluded.domains, there = excluded.there, back = excluded.back, moans = excluded.moans, held = excluded.held", company, Math.floor(now / DAY), f.tier, f.trial ? 1 : 0, f.boxes, f.domains, f.there, f.back, f.moans, f.held ? 1 : 0); }
  /** The last night of every company. One that has said nothing for three days isn't counted: it is gone, or it is broken and shows elsewhere. */
  sums(now: number): Figures {
    const day = Math.floor(now / DAY), tiers: Sum[] = [0, 1, 2, 3].map(() => ({ ...ZERO })), all = { ...ZERO };
    for (const r of this.s.all<{ tier: number } & Sum>("SELECT tier, count(*) businesses, sum(trial) trials, sum(boxes) boxes, sum(domains) domains, sum(there) there, sum(back) back, sum(moans) moans, sum(held) held FROM figures WHERE day > ? GROUP BY tier", day - 3)) { const { tier, ...x } = r; tiers[tier] = { ...x }; for (const k of Object.keys(ZERO) as (keyof Sum)[]) all[k] += x[k]; }
    const few = (x: Sum): boolean => x.businesses > 0 && x.businesses < FEW, hide = new Set(tiers.flatMap((x, i) => few(x) ? [i] : []));
    // one hidden group could be worked out from the sum of all: then the next smallest is hidden with it, and with nothing left to hide, the sum is
    if (hide.size === 1) { const next = tiers.map((x, i) => [x.businesses, i] as const).filter(([n, i]) => n > 0 && !hide.has(i)).sort((a, b) => a[0] - b[0])[0]; if (next) hide.add(next[1]); }
    return { day, all: few(all) ? null : all, tiers: tiers.map((x, i) => hide.has(i) ? null : x) };
  }
}
