/** Changing ads that run, one or many at once, and the figures a business wants to see (LynkAds, EVERY OPTION piece 2): the TypeScript twin of
 *  core/ad_change.py, checked against contract/vectors/ad-change.v1.json. Whole US cents; what a platform does not say stays unsaid. */
import { AD_CHANGE } from "./adchange.generated.js";
import { AD_LEAST, adPlatformOf } from "./adcampaign.js";
import { AD_FORMATS } from "./adformats.generated.js";
import { adEach } from "./adresults.js";

export type AdWay = (typeof AD_CHANGE.many.ways)[number];
export type AdFigure = (typeof AD_CHANGE.figures)[number];
type AdWordsOf = Readonly<Record<string, readonly string[]>>;
/** One word or phrase for another in every line of an ad; a line that becomes empty goes, and two that become the same are one. */
export function adSwap(words: AdWordsOf, a: string, b: string): Record<string, string[]> {
  const one = (x: string): string => (a && x.includes(a) ? x.split(a).join(b).replace(/ {2,}/g, " ").trim() : x);
  return Object.fromEntries(Object.entries(words).map(([k, v]) => [k, [...new Set(v.map(one).filter(Boolean))]]));
}
export const adAmount = (way: string, n: number, now: number): number => (way === "set" ? n : way === "add" ? now + n : way === "less" ? now - n : now + (way === "up" ? 1 : -1) * Math.floor((2 * now * n + 100) / 200));
export const adAmountWrong = (way: string, n: number): boolean => !(AD_CHANGE.many.ways as readonly string[]).includes(way) || !Number.isInteger(n) || n < 1 || (way === "up" && n > AD_CHANGE.many.up_most) || (way === "down" && n > AD_CHANGE.many.down_most);
export type AdManyWhy = "" | "least" | "spent" | "same";
/** What many budgets become, and why one cannot. rows: {ad: [now, spent]}. */
export function adMany(rows: Readonly<Record<string, readonly [number, number]>>, way: string, n: number): Record<string, [number, AdManyWhy]> {
  return Object.fromEntries(Object.entries(rows).map(([i, [now, spent]]) => { const x = adAmount(way, n, now); return [i, [x, x < AD_LEAST ? "least" : x < spent ? "spent" : x === now ? "same" : ""]]; }));
}
export type AdLastWhy = "" | "same" | "held" | "past" | "longest";
export const adLastWrong = (start: number, old: number, now: number, today: number, held = false): AdLastWhy => (now === old ? "same" : held ? "held" : now < Math.max(today, start) ? "past" : now - start >= AD_FORMATS.campaign.longest ? "longest" : "");
export const adBusyCut = (busy: readonly (readonly [number, number, number])[], last: number): [number, number, number][] => busy.filter(([a]) => a <= last).map(([a, b, x]) => [a, Math.min(b, last), x]);

// ---- figures
export const adRate = (clicks: number | null, seen: number | null): number | null => (clicks === null || !seen ? null : Math.floor((20_000 * clicks + seen) / (2 * seen)));
export const adThousand = (spent: number, seen: number | null): number | null => (seen ? Math.floor((2_000 * spent + seen) / (2 * seen)) : null);
export function adFigure(k: AdFigure, spent: number, results: number, seen: number | null, clicks: number | null): number | null {
  return { spent, results, each: adEach(spent, results), seen, clicks, rate: adRate(clicks, seen), thousand: adThousand(spent, seen) }[k];
}
export function adFigures(wanted: readonly string[]): AdFigure[] { const out = [...new Set(wanted)].filter((k): k is AdFigure => (AD_CHANGE.figures as readonly string[]).includes(k)); return out.length ? out : [...AD_CHANGE.start]; }
export type AdLookDays = Readonly<Record<string, Readonly<Record<string, readonly [number | null, number | null]>>>>;
export type AdLook = [number | null, number | null];
function acAt(days: AdLookDays, k: string, day: number): readonly [number | null, number | null] { let d = -1; for (const [x, v] of Object.entries(days)) if (Number(x) <= day && Number(x) > d && k in v) d = Number(x); return d < 0 ? [0, 0] : days[String(d)]![k]!; }
/** Seen and pressed between two days, null where the platform does not say. */
export function adLookBetween(days: AdLookDays, k: string, a: number, b: number): AdLook {
  const x = acAt(days, k, b), y = acAt(days, k, a - 1);
  return [0, 1].map((n) => { const p = x[n]!, q = y[n]!, v = p === null || q === null ? null : Math.max(0, p - q); return v !== null && v > 0 && v < 5 && adPlatformOf(k) === "lynkomni" ? null : v; }) as AdLook;
}
/** By platform or by ad; one part that does not say makes the sum unsaid, so nothing looks smaller than it is. */
export function adLookTable(runs: readonly { id: string; days: AdLookDays }[], by: "platform" | "campaign", a: number, b: number): Record<string, AdLook> {
  const out: Record<string, AdLook> = {};
  for (const c of runs) for (const k of [...new Set(Object.values(c.days).flatMap((v) => Object.keys(v)))].sort()) { const r = (out[by === "platform" ? adPlatformOf(k) : c.id] ??= [0, 0]); adLookBetween(c.days, k, a, b).forEach((v, n) => { r[n as 0 | 1] = r[n as 0 | 1] === null || v === null ? null : r[n as 0 | 1]! + v; }); }
  return out;
}
export function adMailWrong(every: string, people: readonly string[], team: readonly string[]): string[] {
  return [...((AD_CHANGE.mail.every as readonly string[]).includes(every) ? [] : ["every"]), ...(people.length ? [] : ["nobody"]), ...(people.length > AD_CHANGE.mail.people ? ["many"] : []), ...(people.some((p) => !team.includes(p)) ? ["team"] : [])];
}
