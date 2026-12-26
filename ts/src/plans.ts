/**
 * What each plan gives (build section 5 step 2): every product's Free, Plus, Pro and Max read from services/billing.py FEATURES,
 * where each tier lists only what it adds or changes over the tier before it. Every feature is shown by its own words (web/plans:
 * pf_<feature> for the feature, pv_<value> for a word value, pl_ for the part's own words), so nothing on a plan card or in the
 * comparison is typed by hand. A product's details appear only once every one of its features has words (build_data plan_features).
 */
import { esc } from "./shell.js";
import { forFamily } from "./names.js";

type T = (k: string, vars?: Record<string, string | number>) => string;
export type PlanValue = boolean | number | string | null | readonly string[];
/** One tier's own additions and changes, in billing's order: [feature, value] pairs. */
export type TierFeatures = readonly (readonly [string, PlanValue])[];
type Resolved = Map<string, PlanValue>;

/** Features whose "on" is something a person would rather not have (ads shown): their line says the opposite ("No ads") and a
 *  plan gets the line when the feature is off. */
const INVERTED = new Set(["ads"]);
const label = (key: string, t: T): string => t(INVERTED.has(key) ? `pf_no_${key}` : `pf_${key}`);
/** A price with no amount (an extra that a plan cannot buy) is "not included", never "Unlimited". */
const isPlanMoney = (key: string): boolean => key.includes("_cents") || key.endsWith("_usd");
const shown = (key: string, v: PlanValue | undefined): PlanValue | undefined => (INVERTED.has(key) && typeof v === "boolean" ? !v : v === null && isPlanMoney(key) ? false : v);

export const planShown = shown;

/** Features whose plans name a kind of thing in words (an organization structure: branches, full): there a plan without a value
 *  has none of it ("Not included"), while for a count no value means no limit ("Unlimited"). */
function wordKeys(list: readonly TierFeatures[]): Set<string> {
  const out = new Set<string>();
  for (const d of list) for (const [k, v] of d) if (typeof v === "string" || Array.isArray(v)) out.add(k);
  return out;
}
/** Each tier with everything it has: the tiers before it, then its own additions and changes (billing.entitlement). */
export function resolveTiers(list: readonly TierFeatures[]): Resolved[] {
  const words = wordKeys(list);
  let acc: Resolved = new Map();
  return list.map((d) => (acc = new Map([...acc, ...d.map(([k, v]): [string, PlanValue] => [k, v === null && words.has(k) ? false : v])])));
}
/** Every feature of a product in the order billing first names it. */
export function featureKeys(list: readonly TierFeatures[]): string[] {
  const seen: string[] = [];
  for (const d of list) for (const [k] of d) if (!seen.includes(k)) seen.push(k);
  return seen;
}
const same = (a: PlanValue | undefined, b: PlanValue | undefined): boolean => JSON.stringify(a ?? false) === JSON.stringify(b ?? false);
const nothing = (v: PlanValue | undefined): boolean => v === undefined || v === false || v === 0 || (Array.isArray(v) && v.length === 0);
/** What a tier adds over the one before it, in billing's order (for Free: everything it has that is switched on or counted). */
export function addedAt(list: readonly TierFeatures[], i: number): string[] {
  const all = resolveTiers(list), now = all[i] ?? new Map(), before = i > 0 ? all[i - 1] ?? new Map() : new Map();
  return featureKeys(list).filter((k) => now.has(k) && !nothing(shown(k, now.get(k))) && (i === 0 || !same(shown(k, now.get(k)), shown(k, before.get(k)))));
}
/** One number formatter per language and style, kept (a comparison shows hundreds of values). */
const PLAN_FMT = new Map<string, Intl.NumberFormat>();
function planFmt(locale: string, o: Intl.NumberFormatOptions): Intl.NumberFormat {
  const k = `${locale}|${JSON.stringify(o)}`; let f = PLAN_FMT.get(k);
  if (!f) { f = new Intl.NumberFormat(locale, o); PLAN_FMT.set(k, f); }
  return f;
}
/** A value in words: a price for _cents, a share for _bps and _pct, Unlimited for no limit, a word for a word value, product names
 *  for product ids, a number in the reader's own digits otherwise. */
export function valueText(key: string, v: PlanValue, t: T, locale: string): string {
  const num = (n: number, o: Intl.NumberFormatOptions = {}): string => { try { return planFmt(locale, o).format(n); } catch { return String(n); } };
  if (v === null) return t("pl_unlimited");
  if (v === true) return t("pl_included");
  if (v === false) return t("pl_not_included");
  if (typeof v === "number") {
    if (key.includes("_cents")) return num(v / 100, { style: "currency", currency: "USD", minimumFractionDigits: v % 100 ? 2 : 0 });
    if (key.endsWith("_usd")) return num(v, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
    if (key.endsWith("_bps")) return `${num(v / 100, { maximumFractionDigits: 2 })}%`;
    if (key.endsWith("_pct")) return `${num(v, { maximumFractionDigits: 2 })}%`;
    return num(v);
  }
  const word = (w: string): string => forFamily(w) ?? t(`pv_${w}`);
  if (typeof v === "string") return word(v);
  return v.length ? v.map(word).join(", ") : t("pl_not_included");
}
/** A value as it shows in a table cell: a tick or a dash with its word for screen readers, otherwise the value. */
export function valueHtml(key: string, v: PlanValue | undefined, t: T, locale: string, icon: (id: string) => string): string {
  const s = shown(key, v);
  if (s === true) return `<span class="pl-yes" title="${esc(t("pl_included"))}">${icon("ui-check")}<span class="sr">${esc(t("pl_included"))}</span></span>`;
  if (s === undefined || s === false || (Array.isArray(s) && s.length === 0)) return `<span class="pl-no" title="${esc(t("pl_not_included"))}">${icon("ui-minus")}<span class="sr">${esc(t("pl_not_included"))}</span></span>`;
  return `<span class="pl-val">${esc(valueText(key, s, t, locale))}</span>`;
}
/** One line of "What you get": the feature, with its value where it has one. */
function planLineHtml(key: string, v: PlanValue, t: T, locale: string, icon: (id: string) => string): string {
  const r = shown(key, v), s = r === undefined ? false : r, name = esc(label(key, t));
  return `<li>${icon("ui-check")}<span>${typeof s === "boolean" ? name : `${name}: <strong>${esc(valueText(key, s, t, locale))}</strong>`}</span></li>`;
}
/** "What you get" on a plan card: Free lists what it includes; every other plan says "Everything in (the plan before), plus" and
 *  lists what it adds. The first lines show at once; the rest are in Compare every feature. */
export function whatYouGetHtml(list: readonly TierFeatures[], tiers: readonly string[], i: number, t: T, locale: string, icon: (id: string) => string, show = 6): string {
  const now = resolveTiers(list)[i] ?? new Map(), keys = addedAt(list, i);
  const head = i === 0 ? t("pl_includes") : t("pl_everything_in", { tier: t(`ws_tier_${tiers[i - 1]}`) });
  const more = keys.length - show;
  return `<div class="pl-get"><p class="pl-head">${esc(head)}</p><ul>${keys.slice(0, show).map((k) => planLineHtml(k, now.get(k) ?? null, t, locale, icon)).join("")}</ul>${more > 0 ? `<p class="pl-more">${esc(t("pl_and_more", { n: more }))}</p>` : ""}</div>`;
}
/** Every feature of a product, plan by plan: a table on a wide screen that turns into one card per feature on a narrow one. */
export function planCompareHtml(list: readonly TierFeatures[], tiers: readonly string[], t: T, locale: string, icon: (id: string) => string, recommended: string, to?: (key: string) => string): string {
  const all = resolveTiers(list), keys = featureKeys(list);
  const head = `<tr><th scope="col">${esc(t("pl_feature"))}</th>${tiers.map((tr) => `<th scope="col"${tr === recommended ? ' class="best"' : ""}>${esc(t(`ws_tier_${tr}`))}</th>`).join("")}</tr>`;
  const rows = keys.map((k) => `<tr><th scope="row">${to ? `<a href="${esc(to(k))}" data-go="${esc(to(k))}">${esc(label(k, t))}</a>` : esc(label(k, t))}</th>${all.map((d, i) => `<td data-tier="${esc(t(`ws_tier_${tiers[i]}`))}">${valueHtml(k, d.has(k) ? d.get(k) : undefined, t, locale, icon)}</td>`).join("")}</tr>`).join("");
  return `<details class="pl-compare"><summary>${esc(t("pl_compare", { n: keys.length }))}</summary><div class="pl-scroll"><table class="pl-table"><thead>${head}</thead><tbody>${rows}</tbody></table></div></details>`;
}
/** A feature's own words, the first plan that has it (-1 when none has), and its one row plan by plan (the page of one feature). */
export const featureLabel = (key: string, t: T): string => label(key, t);
export function firstTier(list: readonly TierFeatures[], key: string): number { return resolveTiers(list).findIndex((d) => d.has(key) && !nothing(shown(key, d.get(key)))); }
export function featureRowHtml(list: readonly TierFeatures[], tiers: readonly string[], key: string, t: T, locale: string, icon: (id: string) => string): string {
  return `<dl class="pl-one">${resolveTiers(list).map((d, i) => `<div><dt>${esc(t(`ws_tier_${tiers[i]}`))}</dt><dd>${valueHtml(key, d.has(key) ? d.get(key) : undefined, t, locale, icon)}</dd></div>`).join("")}</dl>`;
}
