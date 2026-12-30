/** LynkRian Zap on LynkOmni's own plans: "Does LynkPOS Free include tips?", "What do I get with LynkCRM Pro?", "Plus or Pro for LynkInv?" answered on
 *  the device, offline and with no AI, from the price list and the tested words of the plan pages. The port of core/rian_plans.py. */
import type { Entry } from "./assist.js";
import { FAMILIES } from "./parts.generated.js";
import { addedAt, featureKeys, featureLabel, planShown, resolveTiers, valueText } from "./plans.js";
import type { PlanValue, TierFeatures } from "./plans.js";
import { RIAN_FIND } from "./rianfind.generated.js";
import { RZ_NUMBER, rzCommon, rzIndex, rzSame, rzUnspaced, rzWords } from "./rianfind.js";
import { RIAN_PLANS } from "./rianplans.generated.js";
import type { T } from "./shell.js";

export interface RpFound { family: string; kind: "has" | "gives" | "compare"; tiers: number[]; keys: string[] }
const RP_LISTS = RIAN_PLANS.features as unknown as Readonly<Record<string, readonly TierFeatures[]>>, rpSize = (x: string): number => Array.from(x).length;
const rpFamily = (id: string): [string, string, string[], number[]] => FAMILIES.find((f) => f[0] === id)!;
/** The same word with another ending; in Korean, whose small words are glued to short ones, from two signs on. */
export function rpLike(x: string, y: string): boolean {
  if (rzSame(x, y)) return true; const [a, b] = [x, y].sort((p, q) => rpSize(p) - rpSize(q)) as [string, string];
  return rpSize(a) >= 2 && /^[\uac00-\ud7af]/.test(a) && rpSize(b) - rpSize(a) <= RIAN_FIND.same_word_ending && b.startsWith(a);
}
/** In writing without spaces a word is cut into pairs of signs: a pair that only laps over a known one says nothing of its own. */
export function rpBeside(said: readonly string[], known: ReadonlySet<string>): Set<string> {
  return new Set(said.filter((x, i) => { const [a, b] = Array.from(x), one = said[i - 1], two = said[i + 1]; return rpSize(x) === 2 && rzUnspaced(a!) && (one !== undefined && known.has(one) && Array.from(one)[1] === a || two !== undefined && known.has(two) && Array.from(two)[0] === b); }));
}
export function rpDiffers(list: readonly TierFeatures[], a: number, b: number): string[] {
  const all = resolveTiers(list), of = (i: number, k: string): string => JSON.stringify(all[i]!.has(k) ? planShown(k, all[i]!.get(k)) ?? null : false);
  return featureKeys(list).filter((k) => of(a, k) !== of(b, k));
}
/** What stands for a feature: its own words, everyday words for it, and the words of each value a plan has of it ("Stock at the till: Barcodes, variants and alerts"). */
function rpSaid(k: string, list: readonly TierFeatures[], t: T): string[][] {
  const values = new Set(list.flatMap((d) => d.filter(([q]) => q === k).flatMap(([, v]) => (Array.isArray(v) ? v : [v]) as PlanValue[]).filter((v): v is string => typeof v === "string" && !FAMILIES.some((f) => f[0] === v))));
  return [featureLabel(k, t), ...[...values].map((v) => t(`pv_${v}`)), ...Object.entries(RIAN_PLANS.same).filter(([, ks]) => (ks as readonly string[]).includes(k)).flatMap(([s]) => t(`rn_ps_${s}`).split(", "))].map((x) => [...new Set(rzWords(x))]);
}
/** usual: rzCommon() of the ready answers. Null when it is no question about one product's plans. */
export function rpWhich(question: string, t: T, usual: ReadonlySet<string>): RpFound | null {
  const said = rzWords(Array.from(question).slice(0, RIAN_FIND.question_chars).join("")), there = new Set(said), named = FAMILIES.filter((f) => RP_LISTS[f[0]] && rzWords(f[1]).every((x) => there.has(x)));
  if (named.length !== 1 || [...there].filter((x) => x.startsWith("lynk") && x !== "lynkomni").length !== 1) return null;
  const [family, name, tierNames] = named[0]!, tiers = tierNames.flatMap((x, i) => (there.has(x) ? [i] : [])), own = new Set([...rzWords(name), ...tierNames, "lynkomni"]);
  const asking = new Set([t("rn_plan_gives", { plan: " " }), t("rn_plan_has", { plan: " ", feature: " " }), t("rn_plan_which", { feature: " " }), t("rn_plan_many", { plan: " ", feature: " " })].flatMap(rzWords)), list = RP_LISTS[family]!, keys = featureKeys(list);
  const rest = [...there].filter((x) => !own.has(x) && !asking.has(x) && rpSize(x) > 1 && !RZ_NUMBER.test(x)), labels = new Map(keys.map((k) => [k, rpSaid(k, list, t)]));
  const hits = new Map(rest.map((x) => [x, keys.filter((k) => labels.get(k)!.some((one) => one.some((y) => rpLike(x, y))))])), telling = rest.filter((x) => hits.get(x)!.length && !usual.has(x)), known = telling.length ? telling : rest.filter((x) => hits.get(x)!.length && hits.get(x)!.length <= RIAN_PLANS.usual_hits), beside = rpBeside(said, new Set(known));
  const verbs = new Set(rzWords(t("rn_plan_verbs"))), stray = rest.filter((x) => !known.includes(x) && !usual.has(x) && !beside.has(x)), odd = stray.filter((x) => !verbs.has(x));   // use, add, allow: beside a known feature they only ask
  if (known.length) {
    if (odd.length >= known.length || odd.length && !tiers.length) return null;                                        // one word that says something else needs at least two known ones beside it
    const near = (y: string): boolean => known.some((x) => rpLike(x, y));
    const points = keys.map((k) => { return Math.max(...labels.get(k)!.map((one) => { const tell = one.filter((y) => !(asking.has(y) || usual.has(y)) || near(y)), got = tell.filter(near).length; return got ? Math.floor(known.reduce((s, x) => s + (one.some((y) => rpLike(x, y)) ? Math.floor(1000 / hits.get(x)!.length) : 0), 0) * 100 * got / tell.length) : 0; })); });
    const top = Math.max(...points), best = keys.filter((_, i) => points[i]! && points[i]! * 10 >= top * 7);
    return best.length <= RIAN_PLANS.keys_max ? { family, kind: "has", tiers, keys: best } : null;
  }
  if (stray.length || !tiers.length || rest.some((x) => hits.get(x)!.length > RIAN_PLANS.usual_hits)) return null;   // a common word that also stands in many features: perhaps one of them is meant
  if (tiers.length > 1) { const a = tiers[0]!, b = tiers[tiers.length - 1]!; return { family, kind: "compare", tiers: [a, b], keys: rpDiffers(list, a, b) }; }
  return { family, kind: "gives", tiers, keys: addedAt(list, tiers[0]!) };
}
const rpTier = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
/** The answer in the reader's own language: what was understood, and one line for each feature. more: where the rest stands, when not every line is shown. */
export function rpTell(f: RpFound, t: T, locale: string, more: string): { q: string; a: string } {
  const [, name, tiers, prices] = rpFamily(f.family), list = RP_LISTS[f.family]!, all = resolveTiers(list), plan = (i: number): string => rpTier(tiers[i]!);
  const value = (k: string, i: number): PlanValue => { const v = all[i]!.has(k) ? planShown(k, all[i]!.get(k)) : false; return v === undefined ? false : v; }, text = (k: string, i: number): string => valueText(k, value(k, i), t, locale);
  const row = (k: string, of: readonly number[]): string => `${featureLabel(k, t)}: ${of.map((i) => `${plan(i)} ${text(k, i)}`).join(" · ")}`;
  if (f.kind === "has") return { q: `${name}: ${f.keys.map((k) => featureLabel(k, t)).join(", ")}`, a: f.keys.length === 1 ? tiers.map((_, i) => `${plan(i)}: ${text(f.keys[0]!, i)}`).join("\n") : f.keys.map((k) => row(k, tiers.map((_, i) => i))).join("\n") };
  const lines = f.keys.slice(0, RIAN_PLANS.lines_max).map((k) => { if (f.kind === "compare") return row(k, f.tiers); const v = value(k, f.tiers[0]!); return `• ${featureLabel(k, t)}${typeof v === "boolean" ? "" : `: ${text(k, f.tiers[0]!)}`}`; });
  const at = f.tiers[0]!, head = f.kind === "compare" ? [] : [at ? t("pl_everything_in", { tier: plan(at - 1) }) : t("pl_includes")];
  return { q: f.tiers.map((i) => `${name} ${plan(i)}`).join(" · "), a: [t("kp_price_a", { name, plans: f.tiers.map((i) => `${plan(i)} $${prices[i]}`).join(", ") }), ...head, ...lines, ...(f.keys.length > lines.length && more ? [more] : [])].join("\n") };
}
let rpUsual: { pack: readonly Entry[]; words: Set<string> } | null = null;
/** The same answer for an Ask box, or none. pack: the saved ready answers of this device. */
export function rpEntry(question: string, pack: readonly Entry[], t: T, locale: string): Entry[] {
  if (rpUsual?.pack !== pack) rpUsual = { pack, words: rzCommon(rzIndex(pack.map((e) => ({ id: e.id, qs: [e.q, ...(e.also ?? [])], a: e.a, source: e.source })))) };
  const f = rpWhich(question, t, rpUsual.words); if (!f) return []; const said = rpTell(f, t, locale, pack.find((e) => e.id === `where-${f.family}`)?.a ?? "");
  return [{ id: `plan-${f.family}`, topic: "price", q: said.q, a: said.a, source: "services/billing.py" }];
}
