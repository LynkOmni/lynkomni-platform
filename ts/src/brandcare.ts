/** Brand protection on LynkMarket: the port of core/brand_care.py on catalog/brand-care.v1.json, proven by contract/vectors/brand-care.v1.json.
 *  Nothing here says an item is fake: the check only finds a name, and people decide. */
import { BRAND_CARE } from "./brandcare.generated.js";
import { mkJoined, mkWords } from "./market.js";
import { skeleton } from "./usernames.js";

export type BcKind = (typeof BRAND_CARE.kinds)[number];
export type BcReason = keyof typeof BRAND_CARE.reasons;
export type BcStep = keyof typeof BRAND_CARE.steps;
export type BcFound = "named" | "look_alike" | "near";
export type BcDo = "keep_proof" | "ask" | "wait";
export interface BcRecord { name: string; kind: BcKind; number: string; office: string; countries: readonly string[]; /** days since 1970 */ until: number | null; document: string | null }
const BRC_DAY = 86400, BRC_HOUR = 3600;

/** The first thing a brand's record still needs, or null. */
export function bcProblem(x: BcRecord, today: number): "name" | "kind" | "number" | "countries" | "until" | "document" | null {
  if (!mkWords(x.name).length) return "name";
  if (!(BRAND_CARE.kinds as readonly string[]).includes(x.kind)) return "kind";
  if (x.kind !== "copyright" && !(x.number.trim() && x.office.trim())) return "number";
  if (!x.countries.length) return "countries";
  if (x.kind !== "copyright" && !(x.until !== null && x.until >= today)) return "until";
  return x.document ? null : "document";
}
function bcOneApart(x: string, y: string): boolean {
  const a = [...x], b = [...y], rest = (l: string[], i: number): string => l.slice(i).join(""); if (x === y || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < Math.min(a.length, b.length) && a[i] === b[i]) i += 1;
  if (a.length === b.length) return rest(a, i + 1) === rest(b, i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, i + 2) === rest(b, i + 2));
  return a.length > b.length ? rest(a, i + 1) === rest(b, i) : rest(a, i) === rest(b, i + 1);
}
/** named: the brand's own name stands there; look_alike: written with other signs that look the same; near: one letter apart, which may well be an ordinary word. */
export function bcFinds(text: string, brand: string): BcFound | null {
  const want = mkWords(brand), have = mkWords(text); if (!want.length || !have.length) return null;
  const one = want.join(""), size = [...one].length; if (mkJoined(one)) return have.join("").includes(one) ? "named" : null;
  const runs: string[] = []; for (let k = 1; k <= want.length; k++) for (let i = 0; i + k <= have.length; i++) runs.push(have.slice(i, i + k).join(""));
  if (runs.includes(one)) return "named"; if (size < BRAND_CARE.check.shortest) return null;
  if (runs.some((r) => [...r].length >= BRAND_CARE.check.shortest && skeleton(r) === skeleton(one))) return "look_alike";
  return size >= BRAND_CARE.check.near_from && runs.some((r) => bcOneApart(r, one)) ? "near" : null;
}
export const bcNext = (f: BcFound | null): BcDo | null => (f ? BRAND_CARE.check.on[f] as BcDo : null);
export const bcMay = (step: BcStep, to: string): boolean => (BRAND_CARE.steps[step] as readonly string[]).includes(to);
/** Until when the shop can answer, and until when it can ask once more. */
export const bcAnswerBy = (askedAt: number): number => askedAt + BRAND_CARE.answer_hours * BRC_HOUR;
export const bcAgainBy = (decidedAt: number): number => decidedAt + BRAND_CARE.again_days * BRC_DAY;
export const bcReasonsFor = (kind: BcKind): BcReason[] => (Object.keys(BRAND_CARE.reasons) as BcReason[]).filter((r) => BRAND_CARE.reasons[r] === kind);
/** Until when a holder whose reports were often refused waits; null when it may report. */
export function bcPausedUntil(refused: readonly number[], now: number): number | null {
  const xs = refused.filter((t) => t > now - BRAND_CARE.holder.days * BRC_DAY).sort((a, b) => a - b); if (xs.length < BRAND_CARE.holder.refused) return null;
  const until = xs[xs.length - 1]! + BRAND_CARE.holder.pause_days * BRC_DAY; return until > now ? until : null;
}
