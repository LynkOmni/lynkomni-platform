/** Is a word worth writing for? How hard it is to be found for it, what people who type it want, and whether a text is ready. All of it is
 *  LynkQuery's own view from pages it has read, with a range where something is not known, and never a search engine's figure. */
import { QUERY_REG } from "./query.generated.js";
import { qyNorm, qyRound } from "./querywords.js";

/** One page read for a word. A step of null: not in the popularity list. Undefined: not looked up yet. */
export interface QyFoundPage { address: string; headings: readonly string[]; kinds?: readonly string[]; band?: number | null }
export const qhPlain = (s: string): string => ` ${qyNorm(s).replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")} `;
const qhThick = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/;
/** How many of the words stand in a text. Scripts that write no spaces are looked for inside it. */
const qhHas = (words: readonly string[], text: string): number => words.filter((w) => text.includes(qhThick.test(w) ? w : ` ${w} `)).length;
const qhWords = (s: string): string[] => [...new Set(qhPlain(s).trim().split(" ").filter(Boolean))];
const qhPop = (band: number | null): number => { const l = QUERY_REG.visits.bands as readonly number[], i = band === null ? -1 : l.indexOf(band); return i < 0 ? 0 : qyRound((l.length - i) * 60, l.length); };

export interface QyHard { score: number; low: number; high: number; read: number; /** Pages your own best page would pass, or null when nothing is known of your website. */ pass: number | null; level: "easy" | "middle" | "hard" }
/** 0 easy, 100 hard: how popular the websites are (60 points) and how squarely their headings speak of the word (40). At least three pages. */
export function qyHard(word: string, pages: readonly QyFoundPage[], mine: { band: number | null; headings: readonly string[] } | null = null): QyHard | null {
  const w = qhWords(word); if (!w.length || pages.length < 3) return null;
  const fit = (h: readonly string[]): number => qyRound(qhHas(w, qhPlain(h.join(" . "))) * 40, w.length), low = pages.map((p) => fit(p.headings) + (p.band === undefined ? 0 : qhPop(p.band))), high = pages.map((p) => fit(p.headings) + (p.band === undefined ? 60 : qhPop(p.band)));
  const mean = (l: number[]): number => qyRound(l.reduce((a, b) => a + b, 0), l.length), a = mean(low), b = mean(high), score = qyRound(a + b, 2), own = mine ? fit(mine.headings) + qhPop(mine.band) : null, H = QUERY_REG.hard;
  return { score, low: a, high: b, read: pages.length, pass: own === null ? null : high.filter((x) => own > x).length, level: score < H.easy ? "easy" : score < H.hard ? "middle" : "hard" };
}

export type QyWant = "buy" | "learn" | "near" | "compare";
const QH_KINDS: Record<QyWant, readonly string[]> = {
  buy: ["Product", "Offer", "Service", "SoftwareApplication", "Vehicle", "Trip", "Course", "Event", "JobPosting"], learn: ["Article", "NewsArticle", "BlogPosting", "HowTo", "Recipe", "FAQPage", "QAPage", "VideoObject", "Book"],
  near: ["LocalBusiness", "Restaurant", "Hotel", "Accommodation", "MedicalClinic", "Place"], compare: ["AggregateRating", "Review", "ItemList", "Dataset"] };
/** What people who type a word want, read from the page data of the pages found for it, so it works in every language. A page counts once,
 *  for the kind it names most. "Not sure" when fewer than three pages say anything or no kind has more than half. */
export function qyWants(pages: readonly QyFoundPage[]): { want: QyWant | null; sure: number; read: number } {
  const n = new Map<QyWant, number>(); let read = 0;
  for (const p of pages) { const by = (Object.keys(QH_KINDS) as QyWant[]).map((k) => ({ k, n: (p.kinds ?? []).filter((x) => QH_KINDS[k].includes(x)).length })).sort((a, b) => b.n - a.n); if (!by[0]!.n) continue; read++; n.set(by[0]!.k, (n.get(by[0]!.k) ?? 0) + 1); }
  const top = [...n].sort((a, b) => b[1] - a[1])[0]; return read >= 3 && top && top[1] * 2 > read ? { want: top[0], sure: top[1], read } : { want: null, sure: top?.[1] ?? 0, read };
}

export interface QyDraftPlan { word: string; parts: readonly string[]; words_low: number; words_high: number; facts: readonly { name: string; value: string }[]; also: readonly string[] }
export type QyDraftNeed = { need: "start" | "length" | "too_often"; ok: boolean; n?: number } | { need: "part" | "fact" | "also"; ok: boolean; about: string };
/** A person's own text against the page plan: what is in it and what is missing. It never writes, and it never asks for more repeats. */
export function qyDraftCheck(text: string, plan: QyDraftPlan): { words: number; done: number; all: number; needs: QyDraftNeed[] } {
  const t = qhPlain(text), l = t.trim() ? t.trim().split(" ") : [], thick = qhThick.test(t), count = thick ? qyRound([...t.replace(/ /g, "")].length, 2) : l.length, w = qhWords(plan.word), start = thick ? [...t].slice(0, 200).join("") : ` ${l.slice(0, 100).join(" ")} `, whole = qhPlain(plan.word).trim();
  const times = whole ? t.split(thick ? whole : ` ${whole} `).length - 1 : 0, digits = (s: string): string => s.replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase(), all = digits(text.normalize("NFKC"));
  const needs: QyDraftNeed[] = [{ need: "start", ok: w.length > 0 && qhHas(w, start) === w.length }, { need: "length", ok: count >= plan.words_low, n: count }, { need: "too_often", ok: times * 100 <= Math.max(300, count * QUERY_REG.hard.most_pct), n: times },
    ...plan.parts.map((about) => { const p = qhWords(about); return { need: "part" as const, ok: p.length > 0 && qhHas(p, t) * 10 >= p.length * 6, about }; }), ...plan.facts.map((f) => ({ need: "fact" as const, ok: digits(f.value) !== "" && all.includes(digits(f.value)), about: `${f.name}: ${f.value}` })), ...plan.also.map((about) => ({ need: "also" as const, ok: qhHas(qhWords(about), t) === qhWords(about).length, about }))];
  return { words: count, done: needs.filter((n) => n.ok).length, all: needs.length, needs };
}
