/** Word ideas from the titles and headings of pages that were really read: one page, one website, or all of them, in every language the pages are
 *  written in. Nothing is asked of a search engine and nothing is guessed; every idea names the pages it stands on. Rules: catalog "page_ideas". */
import { QUERY_REG } from "./query.generated.js";
import { qyKeptOut, qyNorm, qyPageLangs, qyTogether } from "./querywords.js";

export interface QyIdeaPage { address: string; title: string; heads: readonly string[]; lang?: string }
export interface QyPageIdea { word: string; pages: string[]; langs: string[]; points: number }
const QI_JOINED = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/;
const qiSmall = (langs: readonly string[]): Set<string> => new Set(langs.flatMap((l) => ((QUERY_REG.page_ideas.small as Record<string, string>)[l] ?? "").split(" ")).filter(Boolean));
/** The runs of words between signs. A short run may keep small words inside, a whole sentence is cut at them; none ever stands at an end. Writing without spaces is cut where the language cuts it. */
function qiRuns(text: string): { w: string[]; by: string }[] {
  return text.normalize("NFC").split(/[|–—:;·•,.!?()[\]{}"«»“”\/\n\u3001\u3002\uff0c\uff1a\uff01\uff1f\u060c\u061f]+| - /u).flatMap((part) => {
    const p = qyNorm(part); if (!p) return [];
    return QI_JOINED.test(p) && "Segmenter" in Intl ? [{ w: [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(p)].filter((x) => x.isWordLike).map((x) => x.segment), by: "" }] : [{ w: p.split(" ").filter((x) => /[\p{L}\p{N}]/u.test(x)), by: " " }];
  });
}
/** Ideas from these pages, the strongest first: a title says more than a heading, more pages more than one, and the piece of a longer idea from the very same pages is left out. */
export function qyPageIdeas(pages: readonly QyIdeaPage[], shown: number = QUERY_REG.page_ideas.shown): QyPageIdea[] {
  const R = QUERY_REG.page_ideas, by = new Map<string, { pages: Set<string>; langs: Set<string>; points: number }>(), ends = new Map<string, number>();
  // the website's name at the end of every title says nothing about a page
  for (const p of pages) { const runs = qiRuns(p.title); for (const r of new Set(runs.map((x) => x.w.join(" ")))) ends.set(r, (ends.get(r) ?? 0) + 1); }
  const always = (r: string): boolean => pages.length >= 3 && (ends.get(r) ?? 0) * 2 > pages.length;
  for (const p of pages) {
    const lang = qyPageLangs([p])[0]!, small = qiSmall([lang]), once = new Map<string, number>();
    for (const [text, points] of [[p.title, R.title_points], ...p.heads.map((h): [string, number] => [h, R.heading_points])] as [string, number][]) for (const { w, by: gap } of qiRuns(text)) {
      if (always(w.join(" "))) continue; const ok = (x: string): boolean => !small.has(x) && (gap === "" ? /[\u3400-\u9fff\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u30a0-\u30ff]/.test(x) : [...x].length > 2) && !/^\d+$/.test(x);
      for (let i = 0; i < w.length; i++) for (let n = 1; n <= R.words && i + n <= w.length; n++) { if (!ok(w[i]!) || !ok(w[i + n - 1]!)) continue; if (gap && w.length > R.words && w.slice(i, i + n).some((x) => small.has(x))) continue; const k = w.slice(i, i + n).join(gap); if ([...k].length < 2 || [...k].length > 80) continue; once.set(k, Math.max(once.get(k) ?? 0, points + (n > 1 ? 1 : 0))); }
    }
    for (const [k, n] of once) { const x = by.get(k) ?? by.set(k, { pages: new Set(), langs: new Set(), points: 0 }).get(k)!; x.pages.add(p.address); x.langs.add(lang); x.points += n; }
  }
  const all = [...by].map(([word, x]) => ({ word, pages: [...x.pages], langs: [...x.langs].sort(), points: x.points })), same = new Map<string, typeof all>(); for (const x of all) { const k = x.pages.join("\n"); (same.get(k) ?? same.set(k, []).get(k)!).push(x); }
  const inside = (a: string, b: string): boolean => a !== b && (QI_JOINED.test(a) ? b.includes(a) : ` ${b} `.includes(` ${a} `));
  return [...same.values()].flatMap((l) => l.filter((x) => !l.some((y) => inside(x.word, y.word)))).sort((a, b) => b.points - a.points || b.word.length - a.word.length || (a.word < b.word ? -1 : 1)).slice(0, shown);
}
/** Ideas around a word in another way than exactly: "all" its words in any order and up to three others between them, or "near", what stands on the same pages without holding it. Two different websites at least. */
export function qyIdeasBy(how: "all" | "near", seed: string, texts: readonly { site: string; text: string }[]): { word: string; sites: number }[] {
  const s = qyNorm(seed).split(" ").filter(Boolean), by = new Map<string, Set<string>>(); if (!s.length) return []; const add = (k: string, site: string): void => { (by.get(k) ?? by.set(k, new Set()).get(k)!).add(site); };
  for (const x of texts) {
    if (how === "near") { if (s.every((y) => qyKeptOut(x.text, [y]))) for (const i of qyPageIdeas([{ address: x.site, title: "", heads: x.text.split(" . ") }], 60)) if (!s.some((y) => qyKeptOut(i.word, [y]))) add(i.word, x.site); continue; }
    for (const { w, by: gap } of qiRuns(x.text)) for (let i = 0; i < w.length; i++) for (let j = i + s.length; j <= Math.min(w.length, i + s.length + 3); j++) { const p = w.slice(i, j); if (s.includes(p[0]!) && s.includes(p[p.length - 1]!) && s.every((y) => p.includes(y))) { const k = p.join(gap); if (k !== s.join(gap)) add(k, x.site); } }
  }
  return [...by].filter(([, l]) => l.size >= 2).map(([word, l]) => ({ word, sites: l.size })).sort((a, b) => b.sites - a.sites || a.word.length - b.word.length || (a.word < b.word ? -1 : 1));
}
export type QyNamed3 = "mine" | "rival" | "none";
/** Whether a search holds the business's own name, a rival's, or none: only names the business wrote down and the names in the web addresses. */
export function qyNameIn(word: string, mine: readonly string[], rivals: readonly string[]): QyNamed3 { const w = qyNorm(word), has = (l: readonly string[]): boolean => l.some((n) => { const x = qyNorm(n), one = x.replace(/[^\p{L}\p{N}]/gu, ""); return !!x && (qyKeptOut(w, [x]) || ([...one].length > 4 && w.replace(/[^\p{L}\p{N}]/gu, "").includes(one))); }); return has(mine) ? "mine" : has(rivals) ? "rival" : "none"; }
/** The name in a web address: "good-oven.example" is "good oven". */
export const qyHostName = (host: string): string => host.replace(/^www\./, "").split(".")[0]!.replace(/-/g, " ");
export interface QyBigGroup { term: string; words: string[]; low: number; high: number; known: number; inside: { term: string; words: string[] }[] }
/** Groups with their searches together and the smaller groups inside them. Only words with a figure are added up, and it says how many. */
export function qyGroupsBy(words: readonly { word: string; low: number | null; high: number | null }[], order: string): QyBigGroup[] {
  const at = new Map(words.map((x) => [x.word, x])), l = qyTogether(words.map((x) => x.word)).map((g) => { const f = g.words.map((w) => at.get(w)!).filter((x) => x.low !== null), t = new Set(g.term.split(" ")); return { term: g.term, words: g.words, known: f.length, low: f.reduce((a, x) => a + x.low!, 0), high: f.reduce((a, x) => a + x.high!, 0), inside: qyTogether(g.words, 2).filter((y) => y.words.length < g.words.length && !y.term.split(" ").every((x) => t.has(x))).slice(0, 5) }; });
  return order === "most" ? l.sort((a, b) => b.high - a.high || b.words.length - a.words.length || (a.term < b.term ? -1 : 1)) : order === "az" ? l.sort((a, b) => a.term.localeCompare(b.term)) : l;
}
/** What chosen words would bring a month at one place: their searches at the lowest and the highest share of clicks the own words near it really get. Two such words at least. */
export function qyAtPlace(topic: readonly { low: number; high: number }[], own: readonly { place_x10: number; click_bp: number }[], place: number): { low: number; high: number } | null {
  const A = QUERY_REG.across, r = own.filter((x) => x.place_x10 > 0 && Math.abs(x.place_x10 - place * 10) <= A.own_near_x10[place <= 3 ? 0 : 1]! && x.click_bp > 0).map((x) => x.click_bp); if (r.length < A.own_least || !topic.length) return null; const sum = (k: "low" | "high"): number => topic.reduce((a, x) => a + x[k], 0);
  return { low: Math.floor((sum("low") * Math.min(...r)) / 10_000), high: Math.ceil((sum("high") * Math.max(...r)) / 10_000) };
}
/** What a topic's words could bring a month on the first three places: their searches at the lowest and the highest share of clicks the business's own words really get there. Two such words at least. */
export function qyTopThree(topic: readonly { low: number; high: number }[], own: readonly { place_x10: number; click_bp: number }[]): { low: number; high: number } | null {
  const r = own.filter((x) => x.place_x10 >= 10 && x.place_x10 <= 30 && x.click_bp > 0).map((x) => x.click_bp); if (r.length < 2 || !topic.length) return null; const sum = (k: "low" | "high"): number => topic.reduce((a, x) => a + x[k], 0);
  return { low: Math.floor((sum("low") * Math.min(...r)) / 10_000), high: Math.ceil((sum("high") * Math.max(...r)) / 10_000) };
}
