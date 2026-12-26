/** What a business may choose for its ads, for each platform, goal and country (ADS piece 1; core/ad_choices.py): exact, only a hint, or not possible.
 *  A choice missing from the register cannot show; no page holds such a list itself. */
import { AD_CHOICES } from "./adchoices.generated.js";

export type AdWay = "exact" | "hint" | "no";
export type AdWhyNot = "" | "unknown" | "platform" | "goal" | "country" | "most" | "km";
export interface AdChoiceEntry { how: AdWay; source?: string; day?: string; km?: readonly [number, number]; most?: number; only?: readonly string[]; some?: boolean; goals_no?: readonly string[]; asks?: boolean; other?: boolean; unsure?: boolean; in_only?: boolean; base?: boolean }
export interface AdChoice { id: string; kind: string; field: string; person?: boolean }
/** Who sees an ad, by the fields of the register; every value is a list, a distance, or yes. */
export type AdWho = Readonly<Record<string, unknown>>;
const ACH = AD_CHOICES as unknown as { base: readonly string[]; choices: readonly AdChoice[]; platforms: Readonly<Record<string, Readonly<Record<string, AdChoiceEntry>>>> };
export const adChoices = (): readonly AdChoice[] => ACH.choices;
export function adChoiceEntry(platform: string, choice: string): AdChoiceEntry | null {
  const p = Object.hasOwn(ACH.platforms, platform) ? ACH.platforms[platform]! : null;
  return p ? (Object.hasOwn(p, choice) ? p[choice]! : null) : ACH.base.includes(choice) ? { how: "exact", base: true } : null;
}
export function adWay(platform: string, choice: string, goal = "", countries: readonly string[] = []): [AdWay, AdWhyNot] {
  const e = adChoiceEntry(platform, choice); if (!e) return ["no", "unknown"]; if (e.how === "no") return ["no", "platform"];
  if (goal && e.goals_no?.includes(goal)) return ["no", "goal"]; if (e.only && (!countries.length || countries.some((c) => !e.only!.includes(c)))) return ["no", "country"];
  return [e.how, ""];
}
/** The choices that may show, with each platform's way; only those at least one of these platforms can use. */
export function adOffered(platforms: readonly string[], goal = "", countries: readonly string[] = [], kind = ""): Record<string, Record<string, [AdWay, AdWhyNot]>> {
  const out: Record<string, Record<string, [AdWay, AdWhyNot]>> = {};
  for (const c of ACH.choices) { if (kind && c.kind !== kind) continue; const ways = Object.fromEntries(platforms.map((p) => [p, adWay(p, c.id, goal, countries)])); if (Object.values(ways).some((w) => w[0] !== "no")) out[c.id] = ways; }
  return out;
}
const achOn = (v: unknown): boolean => (Array.isArray(v) ? v.length > 0 : v !== null && typeof v === "object" ? Object.keys(v).length > 0 : Boolean(v));
export const adChoicesUsed = (who: AdWho): string[] => [...ACH.choices.filter((c) => c.field !== "lists" && achOn(who[c.field])).map((c) => c.id), ...(achOn(who["lists"]) ? ["lists"] : [])];
const achLands = (who: AdWho): readonly string[] => (who["countries"] as readonly string[] | undefined) ?? [];
/** What this platform cannot keep to. A platform with a miss never gets the ad: nothing widens in silence. */
export function adMisses(platform: string, who: AdWho, goal = ""): [string, AdWhyNot][] {
  const out: [string, AdWhyNot][] = [];
  for (const c of adChoicesUsed(who)) {
    const [w, why] = adWay(platform, c, goal, achLands(who)); if (w === "no") { out.push([c, why]); continue; }
    const e = adChoiceEntry(platform, c)!, v = who[ACH.choices.find((x) => x.id === c)!.field];
    if (Array.isArray(v) && e.most !== undefined && v.length > e.most) out.push([c, "most"]);
    if (c === "places_out") { const x = [...new Set((v as { kind: string }[]).map((q) => q.kind))].map((k) => [adWay(platform, k, goal, achLands(who)), adChoiceEntry(platform, k)?.in_only] as const).find(([y, only]) => y[0] === "no" || only); if (x) out.push([c, x[0][1] || "platform"]); }
    if (c === "pin" && e.km && !((Array.isArray(v) ? v : [v]) as { km?: number }[]).every((x) => (x.km ?? 0) >= e.km![0] && (x.km ?? 0) <= e.km![1])) out.push([c, "km"]);
  }
  return out;
}
export const adHints = (platform: string, who: AdWho, goal = ""): string[] => adChoicesUsed(who).filter((c) => adWay(platform, c, goal, achLands(who))[0] === "hint");
