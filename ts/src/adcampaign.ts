/** Campaign, group, advert and LynkAds Spot (build section 12): the TypeScript twin of core/ad_campaign.py, checked against
 *  contract/vectors/ad-campaign.v1.json. Who sees an advert is never about a person. Money is whole US cents. */
import { adMoneyWrong, adPeopleWrong } from "./adchoices.js";
import type { AdBid, AdOften } from "./adchoices.js";
import type { AdWhereRow } from "./adwhere.js";
import { adFormatFind, adFormatRow } from "./adformats.js";
import { AD_FORMATS } from "./adformats.generated.js";
import { adSplit } from "./adreach.js";

export type AdHours = [number[], number, number][];
export interface AdWho { countries: string[]; near?: { place: string; km: number } | AdWhereRow[] | null; regions?: AdWhereRow[]; cities?: AdWhereRow[]; postcodes?: AdWhereRow[]; places_out?: AdWhereRow[]; age?: [number, number | null]; gender?: string[]; interests?: string[]; jobs?: string[]; ready?: string[]; words?: string[]; knows?: { how: string[]; days: number }; similar?: string[]; devices?: string[]; systems?: string[]; channels?: { in?: string[]; out?: string[] }; topics?: string[]; languages?: string[]; adults?: boolean; lists?: string[] }
export interface AdGroup { name?: string; formats: string[]; weight: number; hours: AdHours; who: AdWho }
export interface AdCampaign { name: string; goal: string; about?: string | null; looks?: string; bid?: AdBid | null; often?: AdOften | null; total: number; start: number; end: number; groups: AdGroup[] }
const ADC = AD_FORMATS.campaign as unknown as { who: string[]; km: [number, number]; least: number; spot_each: number; longest: number; groups: number; own_first: string[]; own: Record<string, string> };
export const AD_OWN: readonly string[] = Object.keys(ADC.own);
export const AD_LEAST = ADC.least, AD_KM = ADC.km, AD_GOALS: readonly string[] = Object.keys(AD_FORMATS.goals);

export const adKey = (platform: string, n: number): string => (n ? `${platform}.${n + 1}` : platform);
export const adPlatformOf = (k: string): string => k.split(".")[0]!;

/** hours: [days from Monday 0, from, to] in minutes of the day, past midnight when to <= from; [] is always. minute: of the week. */
export function adOnNow(hours: AdHours, minute: number): boolean {
  const W = 7 * 1440; if (!hours.length) return true;
  return hours.some(([days, a, b]) => { const n = b > a ? b - a : b - a + 1440; return days.some((d) => (((minute - (d * 1440 + a)) % W) + W) % W < n); });
}
export const adHoursWrong = (h: AdHours): boolean => h.some(([d, a, b]) => !d.length || d.some((x) => x < 0 || x > 6) || !(a >= 0 && a < 1440 && b >= 0 && b <= 1440) || a === b);
export function adWhoWrong(who: AdWho): [string, string][] {
  const out: [string, string][] = Object.keys(who).some((k) => !ADC.who.includes(k)) ? [["who", "personal"]] : [], n = who.near, lands = who.countries ?? [], some: Partial<AdWhereRow>[] = Array.isArray(n) ? n : n ? [n] : [], no = who.places_out ?? [], away = (x: Partial<AdWhereRow>): boolean => Boolean(x.cc) && !lands.includes(x.cc!);
  if (!who.countries?.length) out.push(["who", "countries"]);
  if ([...some, ...no.filter((x) => x.kind === "pin")].some((x) => !(x.place ?? "").trim() || !((x.km ?? 0) >= ADC.km[0] && (x.km ?? 0) <= ADC.km[1]))) out.push(["who", "near"]);
  if (some.some((x) => !x.cc && lands.length !== 1)) out.push(["who", "near_one"]);
  if ([...(who.regions ?? []), ...(who.cities ?? []), ...(who.postcodes ?? []), ...some].some(away) || no.some((x) => !lands.includes(x.cc))) out.push(["who", "elsewhere"]);
  return [...out, ...adPeopleWrong(who as unknown as Record<string, unknown>).map((c): [string, string] => ["who", c])];
}

/** Each platform's share, first by group, then evenly; where the money is too little the last places are left out. */
export function adShares(total: number, groups: readonly AdGroup[]): Record<string, number> {
  const keep = groups.map((g) => [...new Set(g.formats.map((f) => adFormatRow(f).platform))]), size = (): number => keep.reduce((s, x) => s + x.length, 0);
  while (size() > Math.max(1, Math.floor(total / ADC.least))) { let n = 0; keep.forEach((x, i) => { if (x.length >= keep[n]!.length) n = i; }); keep[n]!.pop(); }
  let out: Record<string, number> = {};
  for (const [n, cents] of Object.entries(adSplit(total, Object.fromEntries(keep.flatMap((x, i) => (x.length ? [[String(i), groups[i]!.weight]] : [])))))) Object.assign(out, adSplit(cents, Object.fromEntries(keep[Number(n)]!.map((k) => [adKey(k, Number(n)), 1]))));
  if (Object.keys(out).length && Math.min(...Object.values(out)) < ADC.least && ADC.least <= total) out = adSplit(total, Object.fromEntries(Object.keys(out).map((k) => [k, 1])));
  return out;
}

export function adCampaignProblems(c: AdCampaign, today: number): [number, string, string][] {
  const out: [number, string, string][] = [];
  if (!c.name.trim()) out.push([-1, "name", "name"]);
  if (!AD_GOALS.includes(c.goal)) out.push([-1, "goal", "goal"]);
  if (c.total < ADC.least) out.push([-1, "total", "least"]);
  for (const x of adMoneyWrong(c, c.total)) out.push([-1, x, x]);
  if (c.start < today) out.push([-1, "start", "past"]);
  if (c.end < c.start) out.push([-1, "end", "order"]); else if (c.end - c.start >= ADC.longest) out.push([-1, "end", "longest"]);
  if (!c.groups.length) out.push([-1, "groups", "none"]);
  if (c.groups.length > ADC.groups) out.push([-1, "groups", "many"]);
  c.groups.forEach((g, n) => {
    if (!g.formats.length) out.push([n, "formats", "none"]);
    if (g.weight < 1) out.push([n, "weight", "weight"]);
    if (adHoursWrong(g.hours)) out.push([n, "hours", "hours"]);
    for (const [f, k] of adWhoWrong(g.who)) out.push([n, f, k]);
  });
  return out;
}

/** LynkAds Spot: the places for one advert made on one screen. own: LynkOmni's formats that take adverts for it now. */
export function adSpot(goal: string, have: readonly string[], plan: string, live: readonly string[], mine: readonly string[], total: number, own: readonly string[] = []): string[] {
  const best: Record<string, string> = {}, need: Readonly<Record<string, string>> = { photo: "photo", cards: "photo", video: "video" };
  for (const f of adFormatFind(goal, have, plan, live, mine)) { const p = adFormatRow(f).platform; if (p !== "lynkomni" || own.includes(f)) best[p] ??= f; }
  if (!best["lynkomni"]) { const f = ADC.own_first.find((x) => own.includes(x) && (!need[adFormatRow(x).family] || have.includes(need[adFormatRow(x).family]!))); if (f) best["lynkomni"] = f; }
  return [...Object.keys(best).filter((p) => p === "lynkomni"), ...Object.keys(best).filter((p) => p !== "lynkomni")].slice(0, Math.max(1, Math.floor(total / ADC.spot_each))).map((p) => best[p]!);
}
