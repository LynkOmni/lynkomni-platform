/** LynkQuery on the customer's own website (improvements 39, 42, 44, 53 and 69): how fast pages feel to real visitors, old addresses watched
 *  after a move, listings that disagree with the business's own facts, and the free check an agency offers. The cloud side is
 *  services/query_site.py; both read the same rules (catalog/query.v1.json speed, moved, listings, front_door). */
import { qyCheck, qyFacts, qyFirst, qyHealth } from "./querycheck.js";
import type { QyRead } from "./querycheck.js";
import { QUERY_REG } from "./query.generated.js";

export type QySpeedKind = keyof typeof QUERY_REG.speed.kinds;
export type QySpeedLevel = "good" | "middle" | "slow";
export interface QySpeedAt { within: number; level: QySpeedLevel }
/** One page, or the whole website when the page is empty. Null: too few visits to say. */
/** One month or one kind of device: its name, visits, and the three figures (services/query_site.py pace). */
export type QyPaceRow = [name: string, visits: number, shown: QySpeedAt | null, answered: QySpeedAt | null, jumped: QySpeedAt | null];
export interface QyPace { /** The newest first; this month is still going. */ months: QyPaceRow[]; devices: QyPaceRow[] }
/** The month in which pages began to feel slower than the month before: a worse level, never only another step. Null: they did not, or one of the two is not known. */
export function qySlower(p: QyPace, today: string): QySpeedLevel | null {
  const L: readonly QySpeedLevel[] = ["good", "middle", "slow"], [a, b] = p.months; if (!a || !b || a[0] !== today.slice(0, 7) || new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7) !== b[0]) return null;
  const worse = [2, 3].flatMap((i) => { const x = a[i] as QySpeedAt | null, y = b[i] as QySpeedAt | null; return x && y && L.indexOf(x.level) > L.indexOf(y.level) ? [x.level] : []; }); return worse.includes("slow") ? "slow" : worse[0] ?? null;
}
export type QySpeedRow = { page: string; visits: number } & Record<QySpeedKind, QySpeedAt | null>;
export const QY_MOVE_STATES = ["right", "long_way", "for_now", "elsewhere", "still_there", "broken", "closed"] as const;
export interface QyMoveRow { old: string; new: string; state: typeof QY_MOVE_STATES[number] | null; day: string | null; until: string }
export interface QyListing { address: string; state: "read" | "not_read" | null; missing: string[]; day: string | null }

export function qySpeedLevel(kind: QySpeedKind, value: number): QySpeedLevel { const x = QUERY_REG.speed.kinds[kind]; return value <= x.good ? "good" : value > x.slow ? "slow" : "middle"; }
/** The step that three of four visits stay within; null below the smallest number of visits. */
export function qyWithin(kind: QySpeedKind, steps: Readonly<Record<number, number>>): number | null {
  const S = QUERY_REG.speed, n = Object.values(steps).reduce((a, b) => a + b, 0); if (n < S.least) return null; let seen = 0;
  for (const e of S.kinds[kind].steps) { seen += steps[e] ?? 0; if (seen * 100 >= n * S.share_pct) return e; } return null;
}
/** One page of a website that is looked at once: its health, which checks it does not pass, and the own pages it leads to. */
export function qyOnce(r: QyRead): { health: number | null; asked: number; ids: string[]; own: string[] } {
  const p = qyFacts(r), c = qyCheck(p.facts, p.address, p.data); return { health: qyHealth([c]), asked: c.asked, ids: [...new Set(qyFirst(c.findings, () => 0).map((x) => x.id))], own: [...new Set(p.own)] };
}
/** One page for a visitor who does not know the words of this trade: its health and the few things worth most. */
export function qyFrontCheck(r: QyRead, most: number): { health: number | null; asked: number; found: number; first: string[] } {
  const p = qyFacts(r), c = qyCheck(p.facts, p.address, p.data), l = qyFirst(c.findings, () => 0); return { health: qyHealth([c]), asked: c.asked, found: l.length, first: [...new Set(l.map((x) => x.id))].slice(0, most) };
}
