/** Learning from adverts without fooling anybody (LynkAds; build section 12): the TypeScript twin of core/ad_learn.py, checked against
 *  contract/vectors/ad-learn.v1.json. A test of two adverts names a winner only when luck is a poor explanation; a guess of the results is
 *  compared with what happened. Whole numbers and exact fractions only. */
import { adPlatformOf } from "./adcampaign.js";
import { AD_FORMATS } from "./adformats.generated.js";
import { adtAt } from "./adresults.js";
import type { AdDays, AdRun } from "./adresults.js";

export const AD_TEST = AD_FORMATS.learn.test, AD_GUESS = AD_FORMATS.learn.guess;
export const AD_TEST_PARTS = ["words", "headline", "files", "link", "places", "hours", "who", "bid"] as const;
export type AdPair = [number, number, number, number];
export type AdVerdict = "running" | "few" | "same" | "a" | "b";
export type AdKnown = Record<string, readonly [number, number, number, number]>;
export interface AdGuess { low: number; likely: number; high: number; unknown: string[]; beyond: boolean }
type Frac = readonly [bigint, bigint];
const adlAdd = (x: Frac, y: Frac): Frac => { const n = x[0] * y[1] + y[0] * x[1], d = x[1] * y[1]; let a = n < 0n ? -n : n, b = d; while (b) [a, b] = [b, a % b]; return a ? [n / a, d / a] : [0n, 1n]; };
const adlUp = (n: bigint, d: bigint): bigint => (n + d - 1n) / d;

/** What is not the same in two adverts; a test needs exactly one difference. */
export function adDiffers(a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>): string[] { return AD_TEST_PARTS.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])); }
function adlDay(days: AdDays, k: string, d: number): [number, number] { const x = adtAt(days, k, d), y = adtAt(days, k, d - 1); return [x[0] - y[0], x[1] - y[1]]; }
const adlKeys = (days: AdDays): string[] => [...new Set(Object.values(days).flatMap((v) => Object.keys(v)))].sort();
/** By platform: spent and results of A, spent and results of B, over the days on which both spent there. */
export function adPairs(a: AdDays, b: AdDays, first: number, last: number): Record<string, AdPair> {
  const out: Record<string, AdPair> = {}, there = adlKeys(b);
  for (const k of adlKeys(a).filter((x) => there.includes(x))) {
    const r: AdPair = [0, 0, 0, 0];
    for (let d = first; d <= last; d++) { const [sa, na] = adlDay(a, k, d), [sb, nb] = adlDay(b, k, d); if (sa > 0 && sb > 0) { r[0] += sa; r[1] += Math.max(0, na); r[2] += sb; r[3] += Math.max(0, nb); } }
    if (r[0] && !(adPlatformOf(k) === "lynkomni" && Math.min(r[1], r[3]) < 5)) out[k] = r;
  }
  return out;
}
export function adVerdict(rows: Readonly<Record<string, AdPair>>, over: boolean): AdVerdict {
  if (!over) return "running";
  let x = 0, n = 0, e: Frac = [0n, 1n], v: Frac = [0n, 1n];
  for (const [sa, na, sb, nb] of Object.values(rows)) { const A = BigInt(sa), B = BigInt(sb), s = A + B, m = BigInt(na + nb); x += na; n += na + nb; e = adlAdd(e, [m * A, s]); v = adlAdd(v, [m * A * B, s * s]); }
  const least = BigInt(AD_TEST.least_each);
  if (n < AD_TEST.results || e[0] < least * e[1] || BigInt(n) * e[1] - e[0] < least * e[1]) return "few";
  const gap = BigInt(x) * e[1] - e[0], far = 2n * (gap < 0n ? -gap : gap) - e[1], under = 2n * e[1];                    // |x - e| - 1/2 is far / under
  if (far <= 0n || far * far * 10_000n * v[1] < BigInt(AD_TEST.sure) * v[0] * under * under) return "same";
  return gap > 0n ? "a" : "b";
}

/** Where more money a day brought little more, by platform (core/ad_learn.py knees): own cheap days against own dear ones, beyond luck. */
export function adKnees(runs: readonly AdRun[], today: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of [...new Set(runs.flatMap((r) => adlKeys(r.days)).map(adPlatformOf))].sort()) {
    const rows: [number, number][] = [];
    for (let d = today - AD_GUESS.back; d < today; d++) { let s = 0, n = 0; for (const r of runs) for (const k of adlKeys(r.days)) if (adPlatformOf(k) === p) { const [a, b] = adlDay(r.days, k, d); s += a; n += b; } if (s > 0) rows.push([s, Math.max(0, n)]); }
    rows.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const h = Math.floor(rows.length / 2), low = rows.slice(0, h), top = rows.slice(rows.length - h); if (rows.length < 2 * AD_GUESS.days) continue;
    const sum = (x: [number, number][], i: 0 | 1): bigint => x.reduce((t, r) => t + BigInt(r[i]), 0n), s1 = sum(low, 0), n1 = sum(low, 1), s2 = sum(top, 0), n2 = sum(top, 1);
    if (n1 < BigInt(AD_GUESS.results) || 2n * s2 < 3n * s1 || 2n * (n2 - n1) * s1 > n1 * (s2 - s1)) continue;
    const gap = n1 * s2 - n2 * s1; if (gap > 0n && gap * gap >= 4n * (n1 * s2 * s2 + n1 * s2 * s1)) out[p] = low[h - 1]![0];
  }
  return out;
}
/** What the business's own last days say, by platform; one with too few days or results is not in it. */
export function adKnown(runs: readonly AdRun[], today: number): AdKnown {
  const out: AdKnown = {};
  for (const p of [...new Set(runs.flatMap((r) => adlKeys(r.days)).map(adPlatformOf))].sort()) {
    const rows: [number, number][] = [];
    for (let d = today - AD_GUESS.back; d < today; d++) { let s = 0, n = 0; for (const r of runs) for (const k of adlKeys(r.days)) if (adPlatformOf(k) === p) { const [a, b] = adlDay(r.days, k, d); s += a; n += b; } if (s > 0) rows.push([s, Math.max(0, n)]); }
    const S = rows.reduce((t, r) => t + r[0], 0), N = rows.reduce((t, r) => t + r[1], 0); if (rows.length < AD_GUESS.days || N < AD_GUESS.results) continue;
    let f: Frac = [0n, 1n]; for (const [s, n] of rows) { const g = BigInt(n) * BigInt(S) - BigInt(s) * BigInt(N); f = adlAdd(f, [g * g, BigInt(s) * BigInt(N) * BigInt(S)]); }
    const phi = Number(adlUp(f[0] * 1000n, f[1] * BigInt(rows.length - 1))); out[p] = [S, N, Math.max(1000, phi), Math.max(...rows.map((r) => r[0]))];
  }
  return out;
}
/** money: by place, in cents. null when nothing is known: no guess is better than a made-up one. */
export function adGuess(known: AdKnown, money: Readonly<Record<string, number>>, days = 0): AdGuess | null {
  const by: Record<string, number> = {}; for (const [k, c] of Object.entries(money)) by[adPlatformOf(k)] = (by[adPlatformOf(k)] ?? 0) + c;
  const all = Object.keys(by).sort(), some = all.filter((p) => known[p]); if (!some.length) return null;
  let m: Frac = [0n, 1n], v: Frac = [0n, 1n], beyond = false;
  for (const p of some) {
    const [S, N, phi, top] = known[p]!, c = by[p]!, s = BigInt(S), x = BigInt(c) * BigInt(N); m = adlAdd(m, [x, s]); v = adlAdd(v, [BigInt(phi) * x * (s + BigInt(c)), 1000n * s * s]);
    if (days && c > AD_GUESS.beyond * top * days) beyond = true;
  }
  const likely = Number((2n * m[0] + m[1]) / (2n * m[1])), q = Number(adlUp(v[0] * BigInt(AD_GUESS.wide), v[1] * 10_000n)); let w = Math.floor(Math.sqrt(q)); while (w * w < q) w++; while (w > 0 && (w - 1) * (w - 1) >= q) w--;
  return { low: Math.max(0, likely - w), likely, high: likely + w, unknown: all.filter((p) => !known[p]), beyond };
}
/** The guess for the money that was really spent, beside what really came. */
export function adGuessCheck(known: AdKnown, spent: Readonly<Record<string, number>>, got: Readonly<Record<string, number>>): { low: number; likely: number; high: number; got: number; inside: boolean; off: number } | null {
  const real = Object.fromEntries(Object.entries(spent).filter(([k, c]) => c > 0 && known[adPlatformOf(k)])), g = adGuess(known, real); if (!g || !g.likely) return null;
  const n = Object.entries(got).reduce((s, [k, v]) => s + (k in real ? v : 0), 0); return { low: g.low, likely: g.likely, high: g.high, got: n, inside: g.low <= n && n <= g.high, off: Math.floor((Math.abs(n - g.likely) * 100) / g.likely) };
}
