/** Every advert type and format of LynkAds (build section 12): the TypeScript twin of core/ad_formats.py on catalog/ad-formats.v1.json,
 *  checked against contract/vectors/ad-formats.v1.json. */
import { AD_FORMATS } from "./adformats.generated.js";
import { cropBox } from "./branding.js";

export interface AdFormatRow { id: string; platform: string; family: string; shapes: string[]; words: Record<string, [number, number]>; buy: "self" | "booked"; opens: string[]; seconds?: [number, number]; cards?: [number, number]; tier?: string; shows_offline?: boolean; still?: boolean; post?: boolean; once?: boolean; goals?: string[]; exact?: number[][] }
export interface AdBrief { more?: Record<string, string[]>; files: { w: number; h: number; ms?: number; ai?: boolean; crop?: Record<string, [number, number, number]> }[]; words: Record<string, string[]>; products: string[]; /** a post that is there already goes with it */ post?: boolean }
export type AdFormatStatus = "open" | "booking" | "plan" | "law" | "coming" | "join";
const ADF = AD_FORMATS as unknown as { tiers: string[]; plans: Record<string, number[]>; ratios: Record<string, [number, number]>; min: Record<string, [number, number]>; families: { id: string; tier: string; needs: string[] }[]; platforms: { id: string; name: string; order: number }[]; goals: Record<string, string[]>; formats: AdFormatRow[] };
const ADF_FAM = new Map(ADF.families.map((x) => [x.id, x])), ADF_PL = new Map(ADF.platforms.map((x) => [x.id, x])), ADF_ROW = new Map(ADF.formats.map((x) => [x.id, x]));
const adfLen = (s: string): number => [...s].length;
export const adFormatRow = (f: string): AdFormatRow => ADF_ROW.get(f)!;
export const adFormatRows = (): readonly AdFormatRow[] => ADF.formats;
export const adPlatforms = (): readonly { id: string; name: string; order: number }[] => ADF.platforms;
export const adFamilies = (): readonly { id: string; tier: string; needs: string[] }[] => ADF.families;

export function adFormatTier(f: string): number { const x = adFormatRow(f); return ADF.tiers.indexOf(x.tier ?? ADF_FAM.get(x.family)!.tier); }
export const adPlanLimit = (plan: string, what: string): number => ADF.plans[what]![ADF.tiers.indexOf(plan)]!;

export function adFormatStatus(f: string, plan: string, live: readonly string[], chosen: readonly string[], refused: readonly string[] = [], booked: readonly string[] = [], ask: readonly string[] = []): AdFormatStatus {
  const x = adFormatRow(f);
  if (refused.includes(x.family)) return "law";
  if (adFormatTier(f) > ADF.tiers.indexOf(plan)) return "plan";
  if (x.platform !== "lynkomni") { if (!live.includes(x.platform) || (x.once && !live.includes(f))) return "coming"; if (!chosen.includes(x.platform)) return "join"; }
  return ask.includes(x.platform) || (x.buy === "booked" && !booked.includes(x.platform)) ? "booking" : "open";
}
export function adMayJoin(plan: string, chosen: readonly string[]): boolean { const n = adPlanLimit(plan, "platforms"); return n < 0 || chosen.length < n; }

export function adFormatCuts(f: string, w: number, h: number, crop: Record<string, [number, number, number]> = {}): Record<string, [number, number, number, number, boolean]> {
  const out: Record<string, [number, number, number, number, boolean]> = {};
  for (const s of adFormatRow(f).shapes) {
    const [x, y, zoom] = crop[s] ?? [50, 50, 100], b = cropBox("ad_photo", w, h, Math.min(zoom, 300), x, y, ADF.ratios[s]!), m = ADF.min[s]!;
    out[s] = [...b, b[2] >= m[0] && b[3] >= m[1]];
  }
  return out;
}

/** What this brief still misses for this format, all at once, as [part, code, number]. */
export function adFormatMisses(f: string, brief: AdBrief): [string, string, number][] {
  const x = adFormatRow(f), out: [string, string, number][] = [], files = brief.files, need = ADF_FAM.get(x.family)!.needs;
  if (x.post) return brief.post ? [] : [["post", "none", 1]];
  if (x.shapes.length && !need.includes("products")) {
    if (!files.length) out.push(["files", "none", 1]);
    else if (x.cards && x.family !== "photo") { if (files.length < x.cards[0]) out.push(["files", "few", x.cards[0]]); if (files.length > x.cards[1]) out.push(["files", "many", x.cards[1]]); }
    files.forEach((a, i) => { if (!Object.values(adFormatCuts(f, a.w, a.h, a.crop)).some((b) => b[4])) out.push([`file${i}`, "small", ADF.min[x.shapes[0]!]![0]]); });
  }
  if (need.includes("products") && !brief.products.length) out.push(["products", "none", 1]);
  if (x.seconds) {
    const v = files.find((a) => a.ms)?.ms;
    if (!v) { if (!x.still) out.push(["files", "video", x.seconds[0]]); }
    else if (v < x.seconds[0] * 1000) out.push(["files", "short", x.seconds[0]]); else if (v > x.seconds[1] * 1000) out.push(["files", "long", x.seconds[1]]);
  }
  Object.entries(x.words).forEach(([part, [most, size]], n) => {
    const t = (brief.words[part] ?? []).filter((w) => w.trim());
    if (!t.length && !n) out.push([part, "none", size]);
    if (t.length > most) out.push([part, "many", most]);
    if (t.some((w) => adfLen(w) > size)) out.push([part, "long", size]);
  });
  return out;
}
/** The words this format is given: its own first, then the other headlines and texts that fit it, up to as many as it takes; none is ever cut. */
export function adFormatWords(f: string, brief: Pick<AdBrief, "words" | "more">): Record<string, string[]> {
  return Object.fromEntries(Object.entries(adFormatRow(f).words).map(([part, [most, size]]) => { const t = (brief.words[part] ?? []).filter((w) => w.trim()), more = [...new Set(brief.more?.[part] ?? [])].filter((w) => w.trim() && !t.includes(w) && adfLen(w) <= size); return [part, [...t, ...more].slice(0, Math.max(most, t.length))]; }));
}
export function adSpread(brief: AdBrief, plan: string, live: readonly string[], chosen: readonly string[], refused: readonly string[] = []): Record<string, [string, string, number][]> {
  return Object.fromEntries(ADF.formats.filter((x) => adFormatStatus(x.id, plan, live, chosen, refused) === "open").map((x) => [x.id, adFormatMisses(x.id, brief)]));
}

/** The formats that suit this goal with what the business has, the best first. */
export function adFormatFind(goal: string, have: readonly string[], plan: string, live: readonly string[], chosen: readonly string[], refused: readonly string[] = []): string[] {
  const fam = ADF.goals[goal]!, hard = ["photo", "video", "products", "sound"];
  return ADF.formats.map((x, n) => ({ x, n })).filter(({ x }) => {
    if (!fam.includes(x.family) || adFormatStatus(x.id, plan, live, chosen, refused) !== "open" || (x.post && !have.includes("post")) || !(x.goals ?? [goal]).includes(goal)) return false;
    const need = [...ADF_FAM.get(x.family)!.needs, ...(x.seconds && x.family !== "sound" && !x.still ? ["video"] : [])];
    return !need.some((k) => hard.includes(k) && !have.includes(k));
  }).sort((a, b) => (a.x.goals ? -1 : fam.indexOf(a.x.family)) - (b.x.goals ? -1 : fam.indexOf(b.x.family)) || ADF_PL.get(a.x.platform)!.order - ADF_PL.get(b.x.platform)!.order || a.n - b.n).map(({ x }) => x.id);
}
