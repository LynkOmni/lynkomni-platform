/** Who gets the credit for a sale that several ads led to (LynkAds; build section 12): the TypeScript twin of core/ad_credit.py, on
 *  contract/vectors/ad-credit.v1.json. Shared to the last cent, never more. */
import { adSplit } from "./adreach.js";

export const AD_CREDIT = ["last", "first", "even", "ends", "near"] as const;
export type AdCredit = (typeof AD_CREDIT)[number];
const ADK_DAYS = 400;

export function adCredit(touches: readonly (readonly [string, number])[], rule: AdCredit, cents: number, sold: number): Record<string, number> {
  const t = touches.filter(([, d]) => sold - ADK_DAYS <= d && d <= sold).slice().sort((a, b) => a[1] - b[1]), n = t.length; if (!n) return {};
  const far = Math.max(...t.map(([, d]) => Math.floor((sold - d) / 30)));
  const w = t.map(([, d], i) => (rule === "last" ? Number(i === n - 1) : rule === "first" ? Number(!i) : rule === "even" ? 1 : rule === "ends" ? (n < 3 ? 1 : i === 0 || i === n - 1 ? 2 * (n - 2) : 1) : 2 ** (far - Math.floor((sold - d) / 30))));
  const out: Record<string, number> = {}, parts = adSplit(cents, Object.fromEntries(w.map((x, i) => [i, x])));
  w.forEach((x, i) => { if (x) out[t[i]![0]] = (out[t[i]![0]] ?? 0) + parts[i]!; }); return out;
}
