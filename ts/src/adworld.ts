/** Many countries by wave, and what the head office locks (LynkAds; build section 12): the TypeScript twin of core/ad_world.py, checked against
 *  contract/vectors/ad-world.v1.json. */
import { AD_LEAST } from "./adcampaign.js";
import { AD_FORMATS } from "./adformats.generated.js";
import { adTooDear } from "./admanage.js";
import { adSplit } from "./adreach.js";

const ADW = AD_FORMATS.world;
export interface AdWave { countries: string[]; after: number; weight: number }
export const AD_WAVES = ADW.waves;
export const adWaveMoney = (total: number, waves: readonly AdWave[]): number[] => { const s = adSplit(total, Object.fromEntries(waves.map((w, n) => [n, w.weight]))); return waves.map((_, n) => s[n]!); };
export function adWavesWrong(waves: readonly AdWave[], total: number, days: number): [number, string][] {
  const out: [number, string][] = [], seen = new Set<string>(); if (!(waves.length >= 1 && waves.length <= ADW.waves)) out.push([-1, "many"]);
  waves.forEach((w, n) => {
    if (!w.countries.length) out.push([n, "countries"]); if (w.countries.some((c) => seen.has(c)) || new Set(w.countries).size < w.countries.length) out.push([n, "twice"]); for (const c of w.countries) seen.add(c);
    if ((n === 0 && w.after !== 0) || (n > 0 && w.after <= waves[n - 1]!.after)) out.push([n, "order"]); if (w.after >= days) out.push([n, "late"]); if (w.weight < 1) out.push([n, "weight"]);
  });
  if (waves.length && waves.every((w) => w.weight > 0) && Math.min(...adWaveMoney(total, waves)) < AD_LEAST) out.push([-1, "least"]); return out;
}
export type AdWent = "" | "stopped" | "refused" | "silent" | "dear";
/** How a wave that started went; "" is well. */
export function adWent(x: { spent: number; results: number; states: readonly string[]; stopped: boolean }, most: number | null): AdWent {
  if (x.stopped) return "stopped"; if (x.states.length && x.states.every((s) => s === "failed")) return "refused"; if (!x.spent && !x.results) return "silent"; return adTooDear(x.spent, x.results, most) ? "dear" : "";
}
/** What happens to the next wave; it never starts by itself after one that went wrong. */
export function adStep(waves: readonly AdWave[], started: number, start: number, today: number, last: AdWent, anyway: boolean): ["done" | "wait" | "held" | "open", AdWent] {
  if (started >= waves.length) return ["done", ""]; if (last && !anyway) return ["held", last]; return anyway || today >= start + waves[started]!.after ? ["open", ""] : ["wait", ""];
}
export function adHost(link: string): string { return /^https:\/\/([a-z0-9.-]+)(:[0-9]+)?([/?#]|$)/.exec(link.trim().toLowerCase())?.[1] ?? ""; }
export interface AdBrand { must: string[]; never: string[]; sites: string[]; most: Record<string, number> }
export function adBrandWrong(brand: AdBrand, texts: readonly string[], link: string, countries: readonly string[], total: number, running: Readonly<Record<string, number>>): [string, string][] {
  const say = texts.join(" ").toLowerCase(), h = link ? adHost(link) : "";
  return [...brand.must.filter((w) => !say.includes(w.toLowerCase())).map((w): [string, string] => ["must", w]), ...brand.never.filter((w) => say.includes(w.toLowerCase())).map((w): [string, string] => ["never", w]),
    ...(link && brand.sites.length && !brand.sites.some((s) => h === s || h.endsWith(`.${s}`)) ? [["site", h] as [string, string]] : []), ...countries.filter((c) => Object.hasOwn(brand.most, c) && (running[c] ?? 0) + total > brand.most[c]!).map((c): [string, string] => ["most", c])];
}
export const adBrandWords = (lines: string): string[] => [...new Set(lines.split("\n").map((x) => x.trim()).filter(Boolean))].slice(0, ADW.words);
