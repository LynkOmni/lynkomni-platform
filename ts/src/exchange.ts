/** LynkExchange's price and book-value rules (EXCHANGE UPDATE, master blueprint 65; section 4 step E4b): the TypeScript port of
 *  core/exchange.py, checked against contract/vectors/exchange.v1.json. The locked levels and tier parts travel in
 *  ts/src/exchange.generated.ts (python3 tools/exchange_vectors.py). Whole numbers only: a rate is a fraction, never a decimal. */

export type Levels = readonly (readonly [number, number])[];
const xbig = (n: number): bigint => BigInt(n);
/** a times b over d, rounded once, half up (the rule of ts/src/books.ts roundDiv; the shared vectors check it). Its own line, so a wall
 *  screen or a basic phone that only shows rates never has to carry the accounting rules. */
const xcDiv = (a: number, b: number, d: number): number => Number((2n * xbig(a) * xbig(b) + xbig(d)) / (2n * xbig(d)));
const xcWhole = (...v: unknown[]): boolean => v.every((x) => typeof x === "number" && Number.isInteger(x));

export function levelBps(levels: Levels, volume: number): number {
  if (volume < 0) throw new Error("a volume is never negative");
  let bps = levels[0]![1];
  for (const [start, part] of levels) if (volume >= start) bps = part;
  return bps;
}
export const partBps = (tierBps: number, levels: Levels, volume: number): number => Math.min(tierBps, levelBps(levels, volume));

export function quote(amount: number, rateNum: number, rateDen: number, part: number): { part: number; to_amount: number } {
  if (!xcWhole(amount, rateNum, rateDen, part)) throw new Error("whole numbers only");
  if (amount <= 0 || rateNum <= 0 || rateDen <= 0 || !(part >= 0 && part < 10000)) throw new Error("an amount and a rate are more than nothing, and a part is below 100%");
  const fee = xcDiv(amount, part, 10000);
  return { part: fee, to_amount: Number((xbig(amount - fee) * xbig(rateNum)) / xbig(rateDen)) };
}

export function aboveMidBps(amount: number, toAmount: number, midNum: number, midDen: number): number {
  const atMid = Number((xbig(amount) * xbig(midNum)) / xbig(midDen));
  if (atMid <= 0) throw new Error("the mid-market rate gives nothing for this amount");
  return Math.max(0, xcDiv(atMid - toAmount, 10000, atMid));
}

export function costOut(held: number, heldCost: number, spent: number): number {
  if (!(spent > 0 && spent <= held)) throw new Error("spend more than nothing and at most what is held");
  return spent === held ? heldCost : xcDiv(heldCost, spent, held);
}

export type XcRate = readonly [num: number, den: number];

/** What arrives when the way it is sent costs a fee too (from currency): 0 when nothing is left to change. */
export function xcArrives(amount: number, fee: number, rateNum: number, rateDen: number, part: number): number {
  if (!xcWhole(amount, fee, rateNum, rateDen, part)) throw new Error("whole numbers only");
  if (amount <= 0 || fee < 0 || rateNum <= 0 || rateDen <= 0 || !(part >= 0 && part <= 1000)) throw new Error("an amount and a rate are more than nothing, a fee is never negative and a part is at most 10%");
  return Number((xbig(Math.max(0, amount - xcDiv(amount, part, 10000) - fee)) * xbig(rateNum)) / xbig(rateDen));
}
/** The least a person pays so that at least `want` arrives, the way's fee and LynkOmni's part included. */
export function xcNeed(want: number, fee: number, rateNum: number, rateDen: number, part: number): number {
  if (!xcWhole(want)) throw new Error("whole numbers only"); if (want <= 0) throw new Error("more than nothing is wanted"); xcArrives(1, fee, rateNum, rateDen, part);
  const got = (a: number): number => xcArrives(a, fee, rateNum, rateDen, part), net = Number((xbig(want) * xbig(rateDen) + xbig(rateNum) - 1n) / xbig(rateNum)) + fee;
  let a = Math.max(1, Number((xbig(net) * 10000n) / xbig(10000 - part)) - 2); while (got(a) < want) a++; while (a > 1 && got(a - 1) >= want) a--; return a;
}
/** What the full price is made of, in the to currency: at_mid = arrives + part + way + partner, exactly. */
export function xcWhy(amount: number, fee: number, rate: XcRate, mid: XcRate, part: number): { at_mid: number; arrives: number; part: number; way: number; partner: number } {
  const arrives = xcArrives(amount, fee, rate[0], rate[1], part), at = (n: number): number => Number((xbig(n) * xbig(mid[0])) / xbig(mid[1])), at_mid = at(amount), ours = at(xcDiv(amount, part, 10000)), way = at(fee);
  return { at_mid, arrives, part: ours, way, partner: at_mid - arrives - ours - way };
}
/** A rate worked out through a common currency, as the shortest fraction. */
export function xcCross(a: XcRate, b: XcRate): [number, number] {
  if (!xcWhole(...a, ...b)) throw new Error("whole numbers only"); if (Math.min(...a, ...b) <= 0) throw new Error("a rate is more than nothing");
  const n = xbig(a[0]) * xbig(b[0]), d = xbig(a[1]) * xbig(b[1]); let x = n, y = d; while (y) [x, y] = [y, x % y];
  if (n / x > xbig(Number.MAX_SAFE_INTEGER) || d / x > xbig(Number.MAX_SAFE_INTEGER)) throw new Error("too long for a rate"); return [Number(n / x), Number(d / x)];
}
export const xcReached = (rate: XcRate, target: XcRate): boolean => xbig(rate[0]) * xbig(target[1]) >= xbig(target[0]) * xbig(rate[1]);
/** An amount shared by weights: it adds up exactly, and nobody is a whole unit away from their exact share. */
export function xcShares(total: number, weights: readonly number[]): number[] {
  if (!xcWhole(total, ...weights)) throw new Error("whole numbers only"); if (total < 0 || !weights.length || Math.min(...weights) <= 0) throw new Error("an amount and every share are more than nothing");
  const w = xbig(weights.reduce((a, b) => a + b, 0)), out = weights.map((x) => Number((xbig(total) * xbig(x)) / w)), rest = weights.map((x) => (xbig(total) * xbig(x)) % w), order = weights.map((_, i) => i).sort((a, b) => (rest[a]! > rest[b]! ? -1 : rest[a]! < rest[b]! ? 1 : a - b));
  for (const i of order.slice(0, total - out.reduce((a, b) => a + b, 0))) out[i]!++; return out;
}

/** An amount as people type it (any digits, spaces between thousands, a point or a comma before the decimals) in whole minor units,
 *  or null: never rounded and never guessed. */
export function xcTyped(text: string, decimals: number): number | null {
  const one = [...text.trim()].map((ch) => { const z = "٠۰०০๐௦".split("").find((q) => ch >= q && ch.charCodeAt(0) <= q.charCodeAt(0) + 9); return z ? String(ch.charCodeAt(0) - z.charCodeAt(0)) : ch; }).join("").replace(/[\s\u00a0\u202f٬']/g, "").replace(/٫/g, "."), m = /^(\d+)(?:[.,](\d+))?$/.exec(one);
  if (!m || (m[2] ?? "").length > decimals) return null; const n = Number(m[1]! + (m[2] ?? "").padEnd(decimals, "0")); return Number.isSafeInteger(n) && n > 0 ? n : null;
}
/** What one whole unit is worth, from a rate between minor units: worked in whole numbers, cut to four digits after the point. */
export function xcUnit(rate: XcRate, fromDecimals: number, toDecimals: number): string { const n = (xbig(rate[0]) * 10n ** xbig(fromDecimals) * 10_000n) / (xbig(rate[1]) * 10n ** xbig(toDecimals)), s = n.toString().padStart(5, "0"), tail = s.slice(-4).replace(/0+$/, ""); return tail ? `${s.slice(0, -4)}.${tail}` : s.slice(0, -4); }
