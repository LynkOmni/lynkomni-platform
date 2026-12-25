/** One advert paid by several (LynkAds; build section 12): the TypeScript twin of core/ad_share.py, checked against contract/vectors/ad-share.v1.json. */
import { AD_FORMATS } from "./adformats.generated.js";
import { adSplit } from "./adreach.js";

type AdCents = Readonly<Record<string, number>>;
export function adShareWrong(payer: string, parts: AdCents, most: AdCents): string[] {
  const n = Object.keys(parts).length, whole = (x: number): boolean => Number.isInteger(x) && x >= 1;
  return [...(Object.hasOwn(parts, payer) ? [] : ["payer"]), ...(n < 2 ? ["alone"] : []), ...(n > AD_FORMATS.share.parts ? ["many"] : []), ...(Object.values(parts).every(whole) ? [] : ["part"]), ...(Object.hasOwn(most, payer) || !Object.entries(most).every(([k, x]) => Object.hasOwn(parts, k) && whole(x)) ? ["most"] : [])];
}
/** What each one owes so far; what goes over somebody's own most falls to the payer. */
export function adOwed(cuts: readonly (readonly [number, Readonly<Record<string, number>>])[], payer: string, most: AdCents): Record<string, number> {
  const out: Record<string, number> = {}, same = new Map<string, [number, Readonly<Record<string, number>>]>();
  for (const [cents, parts] of cuts) { const k = JSON.stringify(Object.entries(parts).sort(([a], [b]) => (a < b ? -1 : 1))), x = same.get(k); if (x) x[0] += cents; else same.set(k, [cents, parts]); }      // the same members and parts are split as one sum
  for (const [cents, parts] of same.values()) for (const [k, n] of Object.entries(adSplit(cents, { ...parts }))) out[k] = (out[k] ?? 0) + n;
  let over = 0; for (const [k, n] of Object.entries(most)) if ((out[k] ?? 0) > n) { over += out[k]! - n; out[k] = n; }
  if (over) out[payer] = (out[payer] ?? 0) + over; return out;
}
/** What to send now; a figure that fell waits for the next bill, and goes back only at the end. */
export function adShareBills(due: AdCents, billed: AdCents, payer: string, last: boolean): Record<string, number> {
  const out: Record<string, number> = {}; for (const k of [...new Set([...Object.keys(due), ...Object.keys(billed)])].sort()) { const n = (due[k] ?? 0) - (billed[k] ?? 0); if (k !== payer && (n > 0 || (n < 0 && last))) out[k] = n; } return out;
}
