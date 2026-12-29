/** What LynkAds does beyond any single platform (ADS piece 12; core/ad_better.py is the reference, contract/vectors/ad-better.v1.json its cases): best areas from the
 *  shop's own orders, own ads after the same people, how often one person may have seen an ad, tired groups, what worked, a look for each platform, and last days
 *  to cancel. Nobody is followed and nothing is chosen by itself. */
import { AD_BETTER } from "./adbetter.generated.js";
import { adChoices } from "./adchoices.js";
import { adTogether } from "./adplan.js";
import type { AdHours } from "./adcampaign.js";

export interface AdStart { id: string; goal: string; km: number; interests: readonly string[]; hours: readonly unknown[]; families: readonly string[] }
interface AbtLook { shape: string; good?: readonly [number, number]; sound?: boolean; captions?: boolean; first?: number }
const ABT = AD_BETTER as unknown as { areas: { least: number; most: number }; tired: { days: number; pct: number; least: number }; worked: { least: number; most: number }; cancel: { tell: readonly number[] }; look: Readonly<Record<string, AbtLook>>; starts: readonly AdStart[] };
export const adStarts = (): readonly AdStart[] => ABT.starts;
type AbtWho = Readonly<Record<string, unknown>>;
const abtList = (w: AbtWho, f: string): unknown[] => { const v = w[f]; return Array.isArray(v) ? v : v ? [v] : []; };

/** [[place, orders]] with enough orders and not chosen yet, the most first; and how many places have too few to be named. */
export function adBestAreas(rows: Readonly<Record<string, number>>, chosen: readonly string[] = []): [[string, number][], number] {
  const good = Object.entries(rows).filter(([p, n]) => n >= ABT.areas.least && !chosen.includes(p)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); return [good.slice(0, ABT.areas.most), Object.values(rows).filter((n) => n > 0 && n < ABT.areas.least).length];
}
function abtMeet(a: AbtWho, b: AbtWho): boolean {
  if (!abtList(a, "countries").some((c) => abtList(b, "countries").includes(c))) return false; const x = a["age"] as [number, number | null] | undefined, y = b["age"] as [number, number | null] | undefined; if (x && y && (x[0] > (y[1] ?? 999) || y[0] > (x[1] ?? 999))) return false;
  for (const f of ["gender", "languages", "devices"]) { const p = abtList(a, f), q = abtList(b, f); if (p.length && q.length && !p.some((v) => q.includes(v))) return false; }
  const places = (w: AbtWho): string[] => ["regions", "cities", "postcodes", "near"].flatMap((f) => abtList(w, f).map((r) => `${f} ${String((r as { name?: string }).name ?? (r as { place?: string }).place ?? "").trim().toLowerCase()}`)), p = places(a), q = places(b); return !p.length || !q.length || p.some((v) => q.includes(v));
}
export interface AdSameAd { id: string; start: number; end: number; of?: string; groups: { who: AbtWho; hours: AdHours; platforms: readonly string[] }[] }
/** Pairs of own ads that can reach the same people on the same days, on whichever platforms: [older, newer, platforms, the choices they share]. */
export function adSamePeople(ads: readonly AdSameAd[]): [string, string, string[], string[]][] {
  const out: [string, string, string[], string[]][] = [], on = (v: unknown): boolean => (Array.isArray(v) ? v.length > 0 : v !== null && typeof v === "object" ? Object.keys(v).length > 0 : Boolean(v));
  ads.forEach((a, i) => { for (const b of ads.slice(i + 1)) {
    if (a.start > b.end || b.start > a.end || (a.of && a.of === b.of)) continue; const hit = a.groups.flatMap((g) => b.groups.filter((h) => abtMeet(g.who, h.who) && adTogether(g.hours, h.hours)).map((h) => [g, h] as const)); if (!hit.length) continue;
    const alike = adChoices().filter((c) => c.person && !c.asks && hit.some(([g, h]) => on(g.who[c.field]) && JSON.stringify(g.who[c.field]) === JSON.stringify(h.who[c.field]))).map((c) => c.id); out.push([a.id, b.id, [...new Set(hit.flatMap(([g, h]) => [...g.platforms, ...h.platforms]))].sort(), alike.sort()]);
  } }); return out;
}
/** Two sets of hours that never meet and are equally long. */
export const adApart = (): [AdHours, AdHours] => [[[[0, 2, 4], 0, 1440], [[6], 0, 720]], [[[1, 3, 5], 0, 1440], [[6], 720, 1440]]];
/** How often one person may have seen it over all platforms, [low, high] in hundredths or null, and the platforms that say no number of people. */
export function adTimesSeen(rows: Readonly<Record<string, readonly [number, number | null]>>): [[number, number] | null, string[]] {
  const all = Object.entries(rows), known = all.filter(([, v]) => v[1]).map(([, v]) => v as readonly [number, number]), no = all.filter(([, v]) => !v[1] && v[0]).map(([p]) => p).sort(); if (!known.length) return [null, no];
  const seen = known.reduce((s, v) => s + v[0], 0); return [[Math.floor((100 * seen) / known.reduce((s, v) => s + v[1], 0)), Math.ceil((100 * seen) / Math.max(...known.map((v) => v[1])))], no];
}
type AbtRow = readonly [number, number | null];
/** Which group of people has seen the ad enough: from what one result cost before and now. */
export function adTired(was: Readonly<Record<string, AbtRow>>, now: Readonly<Record<string, AbtRow>>): Record<string, "tired" | "fresh" | "few"> {
  const T = ABT.tired; return Object.fromEntries([...new Set([...Object.keys(was), ...Object.keys(now)])].sort().map((k) => { const [a, m_] = was[k] ?? [0, 0], [b, n_] = now[k] ?? [0, 0], m = m_ ?? 0, n = n_ ?? 0; return [k, m < T.least || n < T.least ? "few" : b * m * 100 >= a * n * T.pct ? "tired" : "fresh"]; }));
}
const abtKey = (v: unknown): string => (Array.isArray(v) ? `[${v.map(abtKey).join()}]` : v !== null && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${abtKey((v as Record<string, unknown>)[k])}`).join()}}` : JSON.stringify(v));
/** The audiences with the cheapest results for this goal in ads that are over: [who, spent, results]. */
export function adWorked(runs: readonly { goal: string; who: AbtWho; spent: number; results: number }[], goal: string): [AbtWho, number, number][] {
  const by = new Map<string, [AbtWho, number, number]>(); for (const x of runs) if (x.goal === goal && Object.keys(x.who).length) { const k = abtKey(x.who), r = by.get(k) ?? [x.who, 0, 0]; by.set(k, [r[0], r[1] + x.spent, r[2] + x.results]); }
  return [...by.values()].filter((r) => r[2] >= ABT.worked.least).sort((a, b) => a[1] * b[2] - b[1] * a[2] || b[2] - a[2]).slice(0, ABT.worked.most);
}
export interface AdLookFacts { shapes: readonly string[]; ms?: number | null; sound?: boolean | null; captions?: boolean | null; first?: boolean | null }
/** What a platform itself advises and the video does not have. Advice only. */
export function adFeels(platform: string, f: AdLookFacts): [string, number][] {
  const L = Object.hasOwn(ABT.look, platform) ? ABT.look[platform]! : null, out: [string, number][] = []; if (!L || !f.ms) return out;
  if (!f.shapes.includes(L.shape)) out.push(["shape", 0]); if (L.good && f.ms < L.good[0] * 1000) out.push(["short", L.good[0]]); if (L.good && f.ms > L.good[1] * 1000) out.push(["long", L.good[1]]);
  if (L.sound && f.sound === false) out.push(["sound", 0]); if (L.captions && f.captions === false) out.push(["captions", 0]); if (L.first !== undefined && !f.first) out.push(["first", L.first]); return out;
}
/** The booked places whose last day to cancel is told today, with the days left; each step once. */
export function adToTell(rows: readonly { id: string; cancel_by: number; told: readonly number[] }[], today: number): [string, number][] {
  return rows.flatMap((x): [string, number][] => { const left = x.cancel_by - today, step = [...ABT.cancel.tell].sort((a, b) => a - b).find((s) => left <= s); return left >= 0 && step !== undefined && !x.told.some((d) => x.cancel_by - d <= step) ? [[x.id, left]] : []; });
}
