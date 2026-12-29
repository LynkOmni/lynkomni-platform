/** What a platform says about one ad beyond spent and results, and the target of an ad that bids for profit (ADS piece 7): the TypeScript twin of
 *  core/ad_detail.py, checked against contract/vectors/ad-detail.v1.json. Whole US cents; nothing is worked out in a platform's place. */
import { adAreas } from "./adareas.js";
import { adLeadPrivate } from "./adlead.js";
import { AD_CHOICES } from "./adchoices.generated.js";
import { AD_MONEY, AD_PEOPLE } from "./adchoices.js";
import type { AdMoneyOrder } from "./adinsight.js";
import { adEach } from "./adresults.js";

export type AdKind = "age" | "gender" | "device" | "hour" | "country" | "town" | "shown" | "search";
export interface AdReportRow { kinds: readonly AdKind[]; video?: boolean; judge?: { least?: number }; click: readonly number[]; view: readonly number[]; any?: boolean; start: readonly [number, number] }
/** What each platform gives, and for which days after a click or a view it can count a sale. */
export const AD_REPORT = (AD_CHOICES as unknown as { report: { genders: readonly string[]; judged: readonly string[]; alike: readonly [number, number]; letters: number; spots: readonly string[]; platforms: Readonly<Record<string, AdReportRow>> } }).report;
export const adReportOf = (platform: string): AdReportRow | null => (Object.hasOwn(AD_REPORT.platforms, platform) ? AD_REPORT.platforms[platform]! : null);
const ADD_FEW = 5;
const addKnown = (kind: AdKind, k: string): boolean => {
  if (kind === "country") return /^[A-Z]{2}$/.test(k); if (kind === "town" || kind === "search") return Boolean(k.trim()) && [...k].length <= AD_REPORT.letters && !(kind === "search" && adLeadPrivate(k));      // nobody's number or address is shown because somebody typed it in a search
  if (kind === "shown") { const [area = "", spot] = k.split("/"); return adAreas().some((a) => a.id === area) && (!spot || AD_REPORT.spots.includes(spot)); }
  return kind === "gender" ? AD_REPORT.genders.includes(k) : kind === "device" ? (AD_PEOPLE as unknown as { devices: readonly string[] }).devices.includes(k) : kind === "hour" ? /^(\d|1\d|2[0-3])$/.test(k) : /^\d{2}(-\d{2}|\+)$/.test(k);
};
/** [key, spent, results ("few" for 1 to 4 people, null when not said), cost of one, dear] */
export type AdPartRow = [string, number, number | "few" | null, number | null, boolean];
export interface AdParts { rows: AdPartRow[]; rest: [number, number | null] }
export function adParts(kind: AdKind, rows: Readonly<Record<string, readonly [number, number | null]>>, spent: number, results: number): AdParts {
  const out: AdPartRow[] = [], whole = adEach(spent, results); let s = 0, n = 0;
  for (const k of Object.keys(rows).filter((x) => addKnown(kind, x)).sort((x, y) => (kind === "hour" ? Number(x) - Number(y) : 0) || (x < y ? -1 : 1))) {
    const [a, b] = rows[k]!; s += a; n += b ?? 0; const few = (kind === "age" || kind === "gender") && b !== null && b > 0 && b < ADD_FEW, e = few || !b ? null : adEach(a, b);
    out.push([k, a, few ? "few" : b, e, Boolean(whole) && b !== null && !few && (e !== null ? e > 2 * whole! : a > 10 * whole!)]);
  }
  return { rows: out, rest: [Math.max(0, spent - s), out.some((r) => r[2] === "few" || r[2] === null) ? null : Math.max(0, results - n)] };
}
/** Of those who started: how many reached each part, in ten thousandths, and after which part most people left; null when it is not said or cannot be. */
export function adVideo(v: readonly number[] | null | undefined): { of: number[]; left: number | null } | null {
  if (!v || v.length !== 5 || v[0]! <= 0 || v.some((x, i) => i > 0 && x > v[i - 1]!)) return null;
  const lost = v.slice(1).map((x, i) => v[i]! - x), most = Math.max(...lost); return { of: v.map((x) => Math.floor((20_000 * x + v[0]!) / (2 * v[0]!))), left: most ? lost.indexOf(most) : null };
}
/** How a platform judges the ad, the worst part first: 1 below others, 2 like them, 3 above. */
export function adJudged(platform: string, says: Readonly<Record<string, number>> | null | undefined, seen: number | null): [string, number][] | "few" | null {
  const j = adReportOf(platform)?.judge; if (!j) return null; if (seen !== null && seen < (j.least ?? 0)) return "few";
  const r = AD_REPORT.judged.filter((k) => says && Object.hasOwn(says, k) && [1, 2, 3].includes(says[k]!)).map((k): [string, number] => [k, says![k]!]).sort((a, b) => a[1] - b[1]); return r.length ? r : null;
}
export function adDaysOk(platform: string, click: number, view: number): boolean {
  const e = adReportOf(platform); if (!e || !Number.isInteger(click) || !Number.isInteger(view)) return false;
  return e.any ? click >= e.click[0]! && click <= e.click[1]! && view >= e.view[0]! && view <= e.view[1]! : e.click.includes(click) && e.view.includes(view);
}
export type AdCounted = readonly [from: number, click: number, view: number];
/** The days a sale counted for between two days, each once, the newest last. */
export function adCounted(past: readonly AdCounted[], a: number, b: number): [number, number][] {
  const out: [number, number][] = [];
  past.forEach(([d, c, v], n) => { const first = n ? d : a, last = n + 1 < past.length ? past[n + 1]![0] - 1 : b, z = out[out.length - 1]; if (first <= last && first <= b && last >= a && !(z && z[0] === c && z[1] === v)) out.push([c, v]); });
  return out;
}

// ---- bid for profit
/** What the latest sales left before the ad was paid: [cents of them all, sales], the latest first; null with too few whose costs are known. */
export function adMargin(orders: readonly Omit<AdMoneyOrder, "by" | "first">[]): [number, number] | null {
  let s = 0, n = 0, seen = 0;
  for (const o of orders) {
    const kept = o.state === "confirmed", costs = kept ? [o.goods, o.delivery, o.fees, o.tax] : [o.delivery, o.fees]; if ((kept && o.value === null) || costs.some((x) => x === null)) continue;
    s += (kept ? o.value! : 0) - costs.reduce<number>((x, y) => x + y!, 0); n += Number(kept); if (++seen === AD_MONEY.profit.orders) break;
  }
  return n >= AD_MONEY.profit.least ? [s, n] : null;
}
/** The most one result may cost there: 0 when a sale leaves nothing, null when nobody knows yet. */
export function adAim(m: readonly [number, number] | null, share: number, counted: number, says: number): number | null {
  if (!m) return null; const [s, n] = m; if (s <= 0) return 0; const [a, b] = says >= AD_MONEY.profit.least && counted < says ? [counted, says] : [1, 1];
  return Math.max(1, Number((BigInt(s) * BigInt(share) * BigInt(a)) / (BigInt(n) * 100n * BigInt(b))));
}
export const adMoves = (old: number | null, now: number | null): boolean => now !== old && (old === null || now === null || Math.abs(now - old) * 100 > old * AD_MONEY.profit.move_pct);
