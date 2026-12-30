/** How people find you (SEO UPDATE, blueprint 97; build table 97.6): the port of core/found.py, proved by contract/vectors/found.v1.json.
 *  A row is a total for one day and never holds a person or a device. */
import { FOUND } from "./found.generated.js";

export interface FoRow { day: number; what: string; way: string; page: string; country: string; lang: string; n: number }
export interface FoGroups { shown: [string, number][]; rest: number; hidden: boolean }
export interface FoTip { tip: string; lang?: string; n?: number }
export interface FoFacts { languages?: readonly string[]; search_on?: boolean; no_picture?: number }
export type FoTier = keyof typeof FOUND.tiers;
export type FoPeriod = keyof typeof FOUND.periods;
export interface FoReport { from: number; to: number; total: number | null; ways?: FoGroups; pages?: FoGroups; countries?: FoGroups; languages?: FoGroups; acts?: FoGroups; days?: [number, number | null][]; change_bp?: number | null; tips?: FoTip[] }
const LEAST = FOUND.hide_below;

export function foWay(tag: string | null, referrer = ""): string {
  if (tag && (FOUND.ways as readonly string[]).includes(tag)) return tag;
  const host = referrer.split("//").pop()!.split("/")[0]!.split(":")[0]!.toLowerCase(), parts = host.split("."); if (!host) return "typed";
  if (parts.length > 1 && parts.slice(0, -1).some((p) => (FOUND.search_hosts as readonly string[]).includes(p))) return "search";
  return host === "shop.lynkomni.com" ? "market" : "link";
}
/** The groups that may be shown, most first; one that could be worked out from the others is left out too. */
export function foGroups(counts: ReadonlyMap<string, number>): FoGroups {
  const rows = [...counts].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)), shown = rows.filter((r) => r[1] >= LEAST), few = rows.filter((r) => r[1] < LEAST), sum = (): number => few.reduce((n, r) => n + r[1], 0);
  while (few.length && shown.length && (few.length === 1 || sum() < LEAST)) few.unshift(shown.pop()!);
  return { shown: shown.map(([k, n]) => [k, n]), rest: sum() >= LEAST ? sum() : 0, hidden: !!few.length };
}
export function foChange(now: number, before: number): number | null {
  if (now < LEAST || before < LEAST) return null;
  const d = (now - before) * 10000, q = Math.floor((2 * Math.abs(d) + before) / (2 * before)); return d >= 0 ? q : -q;
}
export function foReport(rows: readonly FoRow[], tier: FoTier, period: FoPeriod, today: number, facts: FoFacts = {}): FoReport {
  const T = FOUND.tiers[tier], parts = T.parts as readonly string[]; if (!(T.periods as readonly string[]).includes(period)) throw new Error("period");
  const days = FOUND.periods[period], first = today - days, now = rows.filter((r) => first <= r.day && r.day < today), opens = now.filter((r) => r.what === "open"), total = opens.reduce((n, r) => n + r.n, 0);
  const out: FoReport = { from: first, to: today - 1, total: total >= LEAST || total === 0 ? total : null }; if (!total || out.total === null) return out;
  const by = (key: "way" | "page" | "country" | "lang" | "what" | "day", src: readonly FoRow[] = opens): Map<string, number> => { const m = new Map<string, number>(); for (const r of src) m.set(String(r[key]), (m.get(String(r[key])) ?? 0) + r.n); return m; };
  for (const [part, key] of [["ways", "way"], ["pages", "page"], ["countries", "country"], ["languages", "lang"]] as const) if (parts.includes(part)) out[part] = foGroups(by(key));
  if (parts.includes("acts")) out.acts = foGroups(by("what", now.filter((r) => r.what !== "open")));
  if (parts.includes("days") && days > 1) {
    const c = new Map([...by("day")]), kept = new Set(foDays(c)); out.days = Array.from({ length: days }, (_, i) => first + i).map((d) => [d, kept.has(d) ? c.get(String(d))! : c.get(String(d)) ? null : 0]);
  }
  if (parts.includes("compare")) out.change_bp = foChange(total, rows.filter((r) => first - days <= r.day && r.day < first && r.what === "open").reduce((n, r) => n + r.n, 0));
  if (parts.includes("tips")) out.tips = foTips(out, by("way"), total, facts);
  return out;
}
/** Days are numbers, so equal counts are ordered by the number and not by its writing. */
function foDays(c: ReadonlyMap<string, number>): number[] {
  const rows = [...c].map(([k, n]) => [Number(k), n] as const).sort((a, b) => b[1] - a[1] || a[0] - b[0]), shown = rows.filter((r) => r[1] >= LEAST), few = rows.filter((r) => r[1] < LEAST);
  while (few.length && shown.length && (few.length === 1 || few.reduce((n, r) => n + r[1], 0) < LEAST)) few.unshift(shown.pop()!); return shown.map((r) => r[0]);
}
/** At most three things to do next, each from the business's own figures and settings. */
function foTips(out: FoReport, ways: ReadonlyMap<string, number>, total: number, f: FoFacts): FoTip[] {
  const found: FoTip[] = [], own = f.languages ?? [], miss = own.length ? out.languages?.shown.find(([l, n]) => !own.includes(l) && n * 10000 >= total * FOUND.tips.language_share_bp) : undefined;
  if (miss) found.push({ tip: "language", lang: miss[0], n: miss[1] });
  if (f.search_on === false) found.push({ tip: "search" });
  if (f.no_picture) found.push({ tip: "pictures", n: f.no_picture });
  if (!ways.get("code")) found.push({ tip: "code" });
  if (!ways.get("map")) found.push({ tip: "map" });
  return found.slice(0, FOUND.tips.at_most);
}
