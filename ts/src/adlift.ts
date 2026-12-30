/** Did the adverts really help? (LynkAds; build section 12): the TypeScript twin of core/ad_lift.py, checked against contract/vectors/ad-lift.v1.json.
 *  The pairs are drawn in the cloud only; here a result is worked out again, exactly. */
import { AD_FORMATS } from "./adformats.generated.js";

const ADL = AD_FORMATS.lift;
export type AdLiftRow = readonly [number, number, number, number];
const adlSum = (d: readonly number[]): number => d.reduce((a, b) => a + b, 0);
function adlWays(ranks: readonly number[]): bigint[] { const total = adlSum(ranks), c: bigint[] = [1n, ...Array.from({ length: total }, () => 0n)]; for (const r of ranks) for (let s = total; s >= r; s--) c[s]! += c[s - r]!; return c; }
/** How often chance alone gives a difference at least this clear, both ways: [ways, of]. d holds no 0. */
export function adLuck(d: readonly number[]): [bigint, bigint] {
  const size = d.map(Math.abs), rank = size.map((x) => size.filter((y) => y < x).length * 2 + size.filter((y) => y === x).length + 1), total = adlSum(rank), c = adlWays(rank), w = adlSum(rank.filter((_, i) => d[i]! > 0)), low = Math.min(w, total - w), all = 2n ** BigInt(d.length);
  let run = 0n; for (let s = 0; s <= low; s++) run += c[s]!; return [2n * run < all ? 2n * run : all, all];
}
/** The middle of all averages of two and the range around it, each times 4. */
export function adSpread4(d: readonly number[], sure: number): [number | null, number, number | null] {
  const w: number[] = []; d.forEach((x, i) => { for (const y of d.slice(i)) w.push(x + y); }); w.sort((a, b) => a - b); const m = w.length, c = adlWays(d.map((_, i) => i + 1)), all = 2n ** BigInt(d.length); let run = 0n, k = 0;
  while (k < c.length && 2n * (run + c[k]!) * 10_000n <= BigInt(sure) * all) { run += c[k]!; k++; }
  const mid = w[Math.floor((m - 1) / 2)]! + w[Math.floor(m / 2)]!; return k ? [2 * w[k - 1]!, mid, 2 * w[m - k]!] : [null, mid, null];
}
export interface AdLifted { verdict: "few" | "unsure" | "helped" | "hurt"; luck: [bigint, bigint] | null; extra: [number | null, number, number | null] | null; each: number | null }
/** rows: [with: orders before, during, without: before, during] for each pair. */
export function adLifted(rows: readonly AdLiftRow[], before: number, days: number, spent: number): AdLifted {
  const full = rows.map(([a, b, x, y]) => before * (b - y) - days * (a - x)), d = full.filter((x) => x !== 0);
  if (d.length < ADL.pairs[0] || adlSum(rows.map((r) => r[1] + r[3])) < ADL.orders) return { verdict: "few", luck: null, extra: null, each: null };
  const p = adLuck(d), [lo, mid, hi] = adSpread4(full, ADL.sure), n = full.length, q = 4 * before, extra: [number | null, number, number | null] = [lo === null ? null : Math.floor((lo * n) / q), Math.floor((2 * mid * n + q) / (2 * q)), hi === null ? null : Math.ceil((hi * n) / q)], sure = p[0] * 10_000n <= BigInt(ADL.sure) * p[1], verdict = !sure ? "unsure" : mid > 0 ? "helped" : "hurt";
  return { verdict, luck: p, extra: extra.map((x) => (x === 0 ? 0 : x)) as [number | null, number, number | null], each: verdict === "helped" && extra[1] > 0 ? Math.floor(spent / extra[1]) : null };
}
