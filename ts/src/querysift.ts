/** LynkQuery's word table: filters, order, totals and the choice of several words. Pure rules; ts/src/queryview.ts draws them.
 *  Nothing is guessed: a word without a figure never passes a filter on that figure, and totals say only what is known. */
import { QUERY_REG } from "./query.generated.js";
import { asciiDigits } from "./codefield.js";
import { qyJoin, qyNorm, qyShows, type QyFigure } from "./querywords.js";

export interface QySiftRow { word: string; /** Searches a month; null where there is no figure. */ low: number | null; high: number | null; hard: { score: number; level: string } | null; want: string | null; /** Price of a click in cents; 0 where unknown. */ price: number; tags: string[]; /** How important the business says it is. */ matter?: string }
export interface QySiftAsk { find?: string; tag?: string; /** The word must also carry this one, and must not carry that one. */ and?: string; without?: string; low?: number | null; high?: number | null; level?: string; want?: string; from?: number | null; to?: number | null; has?: string[]; not?: string[]; size?: number }
export const QY_ORDERS = ["most", "worth", "least", "easy", "tough", "dear", "cheap", "az"] as const;

/** Words typed with a comma or a new line between them, in any script. */
export const qyCommas = (s: string): string[] => [...new Set(s.split(/[,،、，;؛\n]/).map(qyNorm).filter(Boolean))];
/** A whole number as people type it; null when the box is empty, undefined when it is no whole number. */
export function qyCount(s: string): number | null | undefined { const v = asciiDigits(s).replace(/[\s,.\u00a0\u202f\u066c]/g, ""); return !v ? null : /^\d{1,12}$/.test(v) ? Number(v) : undefined; }

export function qySift<T extends QySiftRow>(rows: T[], a: QySiftAsk): T[] {
  const find = qyNorm(a.find ?? ""), low = a.low ?? null, high = a.high ?? null, from = a.from ?? null, to = a.to ?? null;
  return rows.filter((r) => { const w = qyNorm(r.word); return (!find || w.includes(find)) && (!a.tag || (a.tag === "*" ? !r.tags.length : r.tags.includes(a.tag))) && (!a.and || r.tags.includes(a.and)) && (!a.without || !r.tags.includes(a.without))
    && (low === null || (r.high !== null && r.high >= low)) && (high === null || (r.low !== null && r.low <= high)) && (!a.level || r.hard?.level === a.level) && (!a.want || r.want === a.want)
    && (from === null || (r.price > 0 && r.price >= from)) && (to === null || (r.price > 0 && r.price <= to))
    && (!a.has?.length || a.has.some((x) => qyShows(w, x))) && !(a.not ?? []).some((x) => qyShows(w, x)) && (!a.size || w.split(" ").length >= a.size); });
}
/** What is not known stands last, whichever way the list is turned. */
/** How much a word is worth the work, from 1 to 100: many searches (each ten times more counts the same step) and easy to reach. Null when either is not known. */
/** The business's own word on it: more goes half of the way up to 100, less halves it (catalog "matter"). */
export const qyMatter = (n: number | null, level?: string): number | null => (n === null ? null : level === "more" ? Math.round((n + 100) / 2) : level === "less" ? Math.max(1, Math.round(n / 2)) : n);
export function qyWordWorth(r: { low: number | null; high: number | null; hard: { score: number } | null; matter?: string }): number | null {
  if (r.low === null || r.high === null || !r.hard) return null; const size = Math.min(1, Math.log10(1 + (r.low + r.high) / 2) / 5); return qyMatter(Math.max(1, Math.round(size * (100 - r.hard.score))), r.matter);
}
export function qyOrder<T extends QySiftRow>(rows: T[], by: string): T[] {
  const of = (r: T): number | null => (by === "easy" || by === "tough" ? r.hard?.score ?? null : by === "dear" || by === "cheap" ? r.price || null : by === "az" ? null : by === "worth" ? qyWordWorth(r) : r.high), up = by === "easy" || by === "cheap" || by === "least";
  return [...rows].sort((a, b) => { const x = of(a), y = of(b); return (x === null || y === null ? Number(x === null) - Number(y === null) : up ? x - y : y - x) || a.word.localeCompare(b.word); });
}
/** The whole list in figures: words, their searches together as a range, and how hard they are on average. */
export function qySums(rows: QySiftRow[]): { words: number; known: number; low: number; high: number; hard: number | null } {
  const k = rows.filter((r) => r.low !== null), h = rows.filter((r) => r.hard); return { words: rows.length, known: k.length, low: k.reduce((n, r) => n + r.low!, 0), high: k.reduce((n, r) => n + r.high!, 0), hard: h.length ? Math.round(h.reduce((n, r) => n + r.hard!.score, 0) / h.length) : null };
}
/** One word in all countries that have a figure of their own. Figures that name no country are left out, so nothing is counted twice. */
export function qyAllLands(figs: QyFigure[]): { low: number; high: number; lands: { country: string; low: number; high: number }[] } | null {
  const lands = [...new Set(figs.map((f) => f.country ?? ""))].filter(Boolean).flatMap((country) => { const j = qyJoin(figs.filter((f) => f.country === country)); return j.state === "no_data" ? [] : [{ country, low: j.low, high: j.high }]; }).sort((a, b) => b.high - a.high || a.country.localeCompare(b.country));
  return lands.length ? { low: lands.reduce((n, x) => n + x.low, 0), high: lands.reduce((n, x) => n + x.high, 0), lands } : null;
}

/** The place (times ten) of each followed word on each of these days; 0 where it had none (services/query_keep.py path). */
export interface QyPath { days: string[]; rows: Record<string, number[]> }
export interface QyPlaceRow { word: string; now: number; before: number }
export const QY_PLACE_ORDERS = ["best", "rise", "fall", "az"] as const;
/** The words of the list day by day: their average place, in how many words it was measured, and how many stand in the first 3, 10 and 20. */
export function qyWeeks(p: QyPath, words: string[], firsts: readonly number[]): { day: string; average: number | null; seen: number; firsts: number[] }[] {
  return p.days.map((day, i) => { const l = words.map((w) => p.rows[w]?.[i] ?? 0).filter((x) => x > 0); return { day, average: l.length ? Math.round(l.reduce((a, x) => a + x, 0) / l.length) : null, seen: l.length, firsts: firsts.map((n) => l.filter((x) => Math.floor((x + 5) / 10) <= n).length) }; });
}
/** Up, down or the same between two days; a word without a place on one of them has no way. A word that came or left stands beside the largest moves. */
export const qyWay = (r: { now: number; before: number }): "rose" | "fell" | "same" | null => (!r.now && !r.before ? null : r.now && (!r.before || r.now < r.before) ? "rose" : r.before && (!r.now || r.now > r.before) ? "fell" : "same");
/** Which step of a search result a place stands on, from the steps' last places; the last one is "no place". */
export const qyStepOf = (x10: number, to: readonly number[]): number => { if (!x10) return to.length + 1; const n = Math.floor((x10 + 5) / 10), i = to.findIndex((x) => n <= x); return i < 0 ? to.length : i; };
export function qyPlaceList<T extends QyPlaceRow>(rows: T[], by: string): T[] {
  const gain = (r: T): number => (r.before || 1_010) - (r.now || 1_010), last = (r: T): number => r.now || 100_000;
  return [...rows].sort((a, b) => (by === "az" ? 0 : by === "rise" ? gain(b) - gain(a) : by === "fall" ? gain(a) - gain(b) : last(a) - last(b)) || a.word.localeCompare(b.word));
}
/** Websites that stand on the pages listed for several of the business's words, without its own and the rivals it already named. */
export function qyBeside(lists: { word: string; sites: string[] }[], known: Set<string>, least: number): { site: string; words: string[] }[] {
  const at = new Map<string, Set<string>>(); for (const l of lists) for (const s of l.sites) if (!known.has(s)) (at.get(s) ?? at.set(s, new Set()).get(s)!).add(l.word);
  return [...at].map(([site, w]) => ({ site, words: [...w].sort() })).filter((x) => x.words.length >= least).sort((a, b) => b.words.length - a.words.length || a.site.localeCompare(b.site));
}

export interface QySiftPage { path: string; title: string; state: "fine" | "moved" | "broken" | "hidden"; visits: number; fix: number; taps: number | null; links: number; weight?: number }
export interface QyPageAsk { find?: string; state?: string; fix?: boolean; order?: string }
export const QY_PAGE_ORDERS = ["visits", "fix", "taps", "links", "weight", "az"] as const;
/** How important each page is, 0 to 100 (catalog "weigh"): its visits and the own pages that link to it, by the share of the other pages it is ahead of, and how near it stands to the start page. */
export function qyPageWeights(rows: readonly { path: string; visits: number; links: number; taps: number | null }[]): Map<string, number> {
  const W = QUERY_REG.weigh, n = rows.length - 1, ahead = (l: number[]): ((x: number) => number) => { const s = [...l].sort((a, b) => a - b); return (x) => { let a = 0, b = s.length; while (a < b) { const m = (a + b) >> 1; if (s[m]! < x) a = m + 1; else b = m; } return a; }; }, v = ahead(rows.map((r) => r.visits)), k = ahead(rows.map((r) => r.links));
  return new Map(rows.map((r) => [r.path, n < 1 ? 100 : Math.floor((W.visits * v(r.visits) + W.links * k(r.links)) / n) + Math.floor((W.near * Math.max(0, W.taps - (r.taps ?? W.taps))) / W.taps)]));
}
/** All own pages as asked: by address or title, by how they answer, and only those with something to fix. A page no other links to stands last by taps, for nothing leads there. */
export function qySiftPages(rows: QySiftPage[], a: QyPageAsk): QySiftPage[] {
  const find = qyNorm(a.find ?? ""), by = a.order || "visits", v = (r: QySiftPage): number => (by === "fix" ? r.fix : by === "links" ? r.links : by === "weight" ? r.weight ?? 0 : by === "taps" ? r.taps ?? 1_000 : r.visits);
  return rows.filter((r) => (!find || qyNorm(r.path).includes(find) || qyNorm(r.title).includes(find)) && (!a.state || r.state === a.state) && (!a.fix || r.fix > 0)).sort((x, y) => (by === "az" ? 0 : v(y) - v(x)) || (x.path < y.path ? -1 : x.path > y.path ? 1 : 0));
}
/** What differs between two checks: how often each fault was found then and now, the largest change first. */
export function qyCheckDiff(before: Record<string, number>, now: Record<string, number>): { id: string; before: number; now: number }[] {
  return [...new Set([...Object.keys(before), ...Object.keys(now)])].map((id) => ({ id, before: before[id] ?? 0, now: now[id] ?? 0 })).filter((x) => x.before !== x.now).sort((a, b) => Math.abs(b.now - b.before) - Math.abs(a.now - a.before) || a.id.localeCompare(b.id));
}
/** What a word's visits come to for each website whose place is known: its searches at the lowest and highest share of clicks that the business's own words
 *  really get on such places. Nothing for a stretch of places on which fewer than two own words stand. */
export function qyWordShares(places: readonly { who: string; place: number }[], searches: { low: number; high: number } | null, own: readonly { place_x10: number; click_bp: number }[], steps: readonly number[]): { who: string; place: number; low: number | null; high: number | null; share_bp: number | null }[] {
  const clicked = own.filter((x) => x.click_bp > 0 && x.place_x10 >= 10), of = (p: number): number[] => { const same = clicked.filter((x) => Math.round(x.place_x10 / 10) === p).map((x) => x.click_bp); if (same.length > 1) return same; const i = steps.findIndex((s) => p <= s); return i < 0 ? [] : clicked.filter((x) => x.place_x10 <= steps[i]! * 10 && x.place_x10 > (steps[i - 1] ?? 0) * 10).map((x) => x.click_bp); };
  const l = [...places].sort((a, b) => a.place - b.place || (a.who < b.who ? -1 : 1)).map((x) => { const r = of(x.place), ok = r.length > 1 && searches !== null; return { ...x, low: ok ? Math.floor((searches.low * Math.min(...r)) / 10_000) : null, high: ok ? Math.ceil((searches.high * Math.max(...r)) / 10_000) : null }; }), all = l.reduce((a, x) => a + (x.low === null ? 0 : x.low + x.high!), 0);
  // no share where two different places could not be told apart: an even split would say something nobody knows
  const blur = l.some((x, i) => i > 0 && x.place !== l[i - 1]!.place && x.low === l[i - 1]!.low && x.high === l[i - 1]!.high);
  return l.map((x) => ({ ...x, share_bp: x.low === null || !all || blur || l.some((y) => y.low === null) ? null : Math.round(((x.low + x.high!) * 10_000) / all) }));
}
/** The pages of a rival that a brought-in list names, the ones with most searches first. */
export function qyBestPages(words: readonly (readonly [string, number, (number | null)?, string?])[]): { page: string; words: number; searches: number; best: string }[] {
  const by = new Map<string, [string, number][]>(); for (const [w, n, , p] of words) if (p) (by.get(p) ?? by.set(p, []).get(p)!).push([w, n]); return [...by].map(([page, l]) => ({ page, words: l.length, searches: l.reduce((a, x) => a + x[1], 0), best: l.reduce((a, x) => (x[1] > a[1] ? x : a))[0] })).sort((a, b) => b.searches - a.searches || b.words - a.words || (a.page < b.page ? -1 : 1));
}
