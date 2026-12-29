/** LynkQuery's search words (improvements 13 to 22; tasks QRY-01 to QRY-08): cleaning, joining into pages, meanings, figures from
 *  several sources, demand, seasons, early trends and forecasts. A figure keeps its source and its day; sources that disagree are shown
 *  as a range and never averaged in silence; missing data is "no data", never zero; an estimate is called one. */
import { QUERY_REG } from "./query.generated.js";

const QY_WORDS = QUERY_REG.keywords;
export type QySource = keyof typeof QUERY_REG.sources;
export type QyFault = "empty" | "broken" | "too_long" | "too_many_words" | "no_letters" | "an_address" | "private";
export const qyRound = (a: number, b: number): number => Math.floor((2 * a + b) / (2 * b));

/** One form of a search word: the same letters in any alphabet, small letters, single spaces, no marks around it. */
export function qyNorm(raw: string): string {
  return raw.normalize("NFKC").toLowerCase().replace(/[\p{Z}\s]+/gu, " ").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}+#%]+$/gu, "").trim();
}
export function qyFault(raw: string): QyFault | null {
  if (!raw.trim()) return "empty";
  if (/[\u0000-\u0008\u000b-\u001f\ufffd]/.test(raw)) return "broken";
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(raw) || /^\+?[\d\s().-]{9,}$/.test(raw.trim())) return "private";
  if (/^(https?:\/\/|www\.)/i.test(raw.trim())) return "an_address";
  const w = qyNorm(raw);
  if (!/[\p{L}\p{N}]/u.test(w)) return "no_letters";
  if ([...w].length > QY_WORDS.max_letters) return "too_long";
  if (w.split(" ").length > QY_WORDS.max_words) return "too_many_words";
  return null;
}
export interface QyRemoved { file: string; row: number; reason: QyFault | "repeat"; first?: { file: string; row: number } }
export class QyClean {
  readonly kept = new Map<string, { file: string; row: number }>(); readonly removed: QyRemoved[] = []; rows = 0;
  add(file: string, row: number, raw: string): "kept" | QyRemoved["reason"] {
    this.rows++; const f = qyFault(raw); if (f) { this.removed.push({ file, row, reason: f }); return f; }
    const w = qyNorm(raw), first = this.kept.get(w); if (first) { this.removed.push({ file, row, reason: "repeat", first }); return "repeat"; }
    this.kept.set(w, { file, row }); return "kept";
  }
  /** Every row is either kept or removed with its reason; anything else is a fault of ours. */
  get adds_up(): boolean { return this.kept.size + this.removed.length === this.rows; }
}

export interface QyResults { word: string; demand: number; results: string[] }
export interface QyGroup { head: string; words: string[]; shared: Record<string, number> }
/** Words become one page only when enough of their result pages are the same as the group's main word's. */
export function qyGroups(rows: QyResults[]): QyGroup[] {
  const sorted = [...rows].sort((a, b) => b.demand - a.demand || (a.word < b.word ? -1 : 1)), at = new Map<string, number[]>(), out: QyGroup[] = [];
  for (const r of sorted) {
    const n = new Map<number, number>(), pages = new Set(r.results.slice(0, QY_WORDS.results_read));
    for (const p of pages) for (const g of at.get(p) ?? []) n.set(g, (n.get(g) ?? 0) + 1);
    const need = Math.max(2, Math.ceil((QY_WORDS.group_share * pages.size) / QY_WORDS.results_read));   // fewer pages listed: the same share of them
    let best = -1, top: number = need - 1; for (const [g, c] of n) if (c > top || (c === top && best >= 0 && g < best)) { best = g; top = c; }
    if (best >= 0) { out[best]!.words.push(r.word); out[best]!.shared[r.word] = top; continue; }
    out.push({ head: r.word, words: [r.word], shared: {} }); for (const p of pages) { const l = at.get(p); if (l) l.push(out.length - 1); else at.set(p, [out.length - 1]); }
  }
  return out;
}

/** Whether a search is a question, by the question words of the given languages (catalog "asked") or its question mark. */
export function qyAsked(typed: string, langs: readonly string[]): boolean {
  if (/[?\u061f\u037e\uff1f\u1367]\s*$/.test(typed)) return true; const w = qyNorm(typed).replace(/\u2019/g, "'"), A = QUERY_REG.asked, t = w.split(" "), of = (m: object, l: string): readonly string[] => (m as Record<string, readonly string[]>)[l] ?? [];
  return langs.some((l) => { const inside = of(A.anywhere, l); return (t.length > 1 && of(A.start, l).includes(t[0]!)) || of(A.phrases, l).some((p) => (inside.length ? ` ${w} `.includes(` ${p} `) : w.startsWith(`${p} `))) || inside.some((x) => (QW_JOINED.test(x) ? w.length > x.length && w.includes(x) : t.length > 1 && t.includes(x))); });
}
/** The languages of the business's own pages, as the register names them; nothing said on a page counts as English. */
export function qyPageLangs(pages: readonly { lang?: string }[]): string[] { const as: Record<string, string> = { no: "nb", nn: "nb", tl: "fil", iw: "he", ku: "ckb" }, l = [...new Set(pages.map((p) => (p.lang ?? "").toLowerCase().split(/[-_]/)[0]!).filter(Boolean).map((x) => as[x] ?? x))]; return l.length ? l : ["en"]; }
export interface QyShare { term: string; words: string[] }
/** The words of one text; writing without spaces is cut where the language's own rules cut it. */
const QW_JOINED = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/;
const qwTerms = (w: string): string[] => {
  const cut = (x: string): string[] => (QW_JOINED.test(x) && "Segmenter" in Intl ? [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(x)].map((y) => y.segment).flatMap((y) => (/^[\u3400-\u9fff]{3,}$/.test(y) ? [y, ...Array.from({ length: y.length - 1 }, (_, i) => y.slice(i, i + 2))] : [y])) : [x]);
  return [...new Set(w.split(/[^\p{L}\p{N}\p{M}+#]+/u).flatMap(cut))].filter((x) => /[\u3400-\u9fff]/.test(x) || [...x].length > 2); };
/** Words that belong together by the terms they share (catalog "together"), the largest group first. The words keep the order they came in. */
export function qyTogether(list: readonly string[]): QyShare[] {
  const R = QUERY_REG.together, words = [...new Set(list)], by = new Map<string, Set<number>>(); words.forEach((w, i) => { for (const x of qwTerms(w)) (by.get(x) ?? by.set(x, new Set()).get(x)!).add(i); });
  const terms = [...by.keys()].sort(); for (let i = terms.length - 1; i > 0; i--) { const long = terms[i]!; for (let j = i - 1; j >= 0 && long.startsWith(terms[j]!.slice(0, 4)) && [...terms[j]!].length > 3; j--) { const short = terms[j]!; if (long.startsWith(short) && long.length - short.length <= 2) { for (const n of by.get(long)!) by.get(short)!.add(n); by.delete(long); break; } } }          // cake and cakes
  const same = new Map<string, string[]>(); for (const [x, s] of by) { if (s.size < R.least || (words.length >= R.common_from && s.size * 2 > words.length)) continue; const k = [...s].sort((a, b) => a - b).join(","); (same.get(k) ?? same.set(k, []).get(k)!).push(x); }
  return [...same].map(([k, l]) => { const at = k.split(",").map(Number), first = words[at[0]!]!; const own = l.filter((x) => !l.some((y) => y !== x && y.includes(x))).sort((a, b) => first.indexOf(a) - first.indexOf(b)); return { term: QW_JOINED.test(own[0]!) ? own[0]! : own.join(" "), words: at.map((n) => words[n]!) }; }).sort((a, b) => b.words.length - a.words.length || (a.term < b.term ? -1 : 1)).slice(0, R.shown);
}
/** Whether a heading shows a sign word: the whole word, or the start of a longer one when the sign has four letters or more ("bake" in "bakery", never "car" in "scarf" or "care"). Scripts written without spaces are looked through as they are. */
export function qyShows(heading: string, sign: string): boolean { if (/[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/.test(sign)) return heading.includes(sign); const words = ` ${heading.replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")} `, s = sign.replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim(); return !!s && words.includes([...s].length > 3 ? ` ${s}` : ` ${s} `); }
/** What a word means in one country, from the pages that answer it there. Two meanings close together: not sure. */
export function qyMeaning(results: { address: string; words: string[] }[], meanings: { id: string; signs: string[] }[]): { main: string | null; sure: boolean; parts: { id: string; pages: string[] }[] } {
  const parts = meanings.map((m) => ({ id: m.id, pages: [] as string[], score: 0 })), signs = meanings.map((m) => new Set(m.signs.map(qyNorm)));
  results.slice(0, QY_WORDS.results_read).forEach((r, i) => {
    const w = r.words.map(qyNorm), hits = signs.map((s) => w.filter((x) => s.has(x)).length), top = Math.max(0, ...hits);
    if (!top || hits.filter((x) => x === top).length > 1) return;
    const p = parts[hits.indexOf(top)]!; p.pages.push(r.address); p.score += QY_WORDS.results_read - i;
  });
  parts.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  const a = parts[0]?.score ?? 0, b = parts[1]?.score ?? 0;
  return { main: a ? parts[0]!.id : null, sure: a > 0 && a * 10 >= b * 12, parts: parts.map(({ id, pages }) => ({ id, pages })) };
}

export interface QyFigure { source: QySource; value: number; day: string; country?: string; /** What one click cost by the same file, in cents. */ price?: number }
export type QyJoined = { state: "no_data" } | { state: "one" | "agree" | "range"; low: number; high: number; parts: QyFigure[]; oldest: string };
export function qyJoin(figs: QyFigure[]): QyJoined {
  const ok = figs.filter((f) => Number.isSafeInteger(f.value) && f.value >= 0); if (!ok.length) return { state: "no_data" };
  const parts = [...ok].sort((a, b) => QUERY_REG.sources[b.source].trust - QUERY_REG.sources[a.source].trust || (a.day < b.day ? 1 : -1)), v = parts.map((f) => f.value), low = Math.min(...v), high = Math.max(...v);
  return { state: parts.length === 1 ? "one" : low === high ? "agree" : "range", low, high, parts, oldest: parts.map((f) => f.day).sort()[0]! };
}
/** Words for many countries: each from sources of that country. A word that is only a translation is never shown as research. */
export function qyCountries(countries: string[], figs: (QyFigure & { word: string })[], translated: Set<string>): Record<string, "no_data" | { word: string; figure: QyJoined }[]> {
  const by = new Map<string, Map<string, QyFigure[]>>(), out: ReturnType<typeof qyCountries> = {};
  for (const f of figs) { if (!f.country) continue; const c = by.get(f.country) ?? new Map<string, QyFigure[]>(), w = qyNorm(f.word); c.set(w, [...(c.get(w) ?? []), f]); by.set(f.country, c); }
  for (const c of countries) { const rows = [...(by.get(c) ?? [])].map(([word, l]) => ({ word, figure: qyJoin(l) })).filter((x) => x.figure.state !== "no_data" && !(translated.has(`${c}:${x.word}`) && x.figure.high === 0)); out[c] = rows.length ? rows.sort((a, b) => (b.figure as { high: number }).high - (a.figure as { high: number }).high) : "no_data"; }
  return out;
}

export interface QyDemand { score: number; low: number; high: number; sources: number }
/** LynkQuery's own demand score, 0 to 100: where a word stands among the words of the same list, source by source. Never a number of searches. */
export function qyDemand(rows: { word: string; figs: QyFigure[] }[]): Map<string, QyDemand | null> {
  const by = new Map<QySource, number[]>(), W = QUERY_REG.demand.weights as Partial<Record<QySource, number>>, out = new Map<string, QyDemand | null>();
  for (const r of rows) for (const f of r.figs) if (W[f.source]) { const l = by.get(f.source); if (l) l.push(f.value); else by.set(f.source, [f.value]); }
  for (const l of by.values()) l.sort((a, b) => a - b);
  const place = (l: number[], v: number): number => { let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; if (l[m]! <= v) a = m + 1; else b = m; } return qyRound(a * 100, l.length); };
  for (const r of rows) {
    const p = r.figs.filter((f) => W[f.source]).map((f) => ({ w: W[f.source]!, s: place(by.get(f.source)!, f.value) })); if (!p.length) { out.set(r.word, null); continue; }
    out.set(r.word, { score: qyRound(p.reduce((s, x) => s + x.w * x.s, 0), p.reduce((s, x) => s + x.w, 0)), low: Math.min(...p.map((x) => x.s)), high: Math.max(...p.map((x) => x.s)), sources: new Set(r.figs.map((f) => f.source)).size });
  }
  return out;
}
/** How far estimates were from the real figures, in hundredths of a percent: the middle one. Published on the accuracy page. */
export function qyError(pairs: { said: number; real: number }[]): { middle_bp: number; n: number } | null {
  const e = pairs.filter((p) => p.real > 0).map((p) => qyRound(Math.abs(p.said - p.real) * 10_000, p.real)).sort((a, b) => a - b); if (!e.length) return null;
  const m = e.length >> 1; return { middle_bp: e.length % 2 ? e[m]! : qyRound(e[m - 1]! + e[m]!, 2), n: e.length };
}

/** The months a word is at its highest, from at least two years. */
export function qySeason(months: { month: string; n: number }[]): { state: "no_data" | "steady" | "season"; peaks: number[]; prepare: number[]; index: number[] } {
  if (months.length < QY_WORDS.season_months) return { state: "no_data", peaks: [], prepare: [], index: [] };
  const sum = new Array<number>(12).fill(0), cnt = new Array<number>(12).fill(0); let all = 0; for (const m of months) { const i = Number(m.month.slice(5, 7)) - 1; sum[i]! += m.n; cnt[i]!++; all += m.n; }
  if (!all || cnt.some((c) => !c)) return { state: "no_data", peaks: [], prepare: [], index: [] };
  const index = sum.map((s, i) => qyRound(s * months.length * 100, cnt[i]! * all)), top = Math.max(...index), peaks = top >= QY_WORDS.season_peak_pct ? index.flatMap((x, i) => (x === top ? [i + 1] : [])) : [];
  return { state: peaks.length ? "season" : "steady", peaks, prepare: peaks.map((p) => ((p + 9) % 12) + 1), index };
}
/** Rising before the monthly figures know: the last weeks against the weeks before, in two sources at least. Always marked early. */
export function qyRising(weeks: Partial<Record<QySource, number[]>>): { state: "no_data" | "no" | "early"; sources: { source: QySource; ratio_pct: number }[] } {
  const n = QY_WORDS.rise_weeks, up: { source: QySource; ratio_pct: number }[] = []; let read = 0;
  for (const [s, w] of Object.entries(weeks) as [QySource, number[]][]) {
    if (w.length < n + 4) continue; read++;
    const late = w.slice(-n), old = w.slice(0, -n), a = late.reduce((x, y) => x + y, 0), b = old.reduce((x, y) => x + y, 0), usual = Math.max(1, b), ratio = qyRound(a * old.length * 100, n * usual);
    if (ratio >= QY_WORDS.rise_ratio_pct && late.every((x) => x * old.length > b)) up.push({ source: s, ratio_pct: ratio });
  }
  return { state: read < QY_WORDS.rise_sources ? "no_data" : up.length >= QY_WORDS.rise_sources ? "early" : "no", sources: up };
}

export interface QyPlanWord { word: string; searches: number; click_bp: number; price: number }
export interface QyForecast { clicks: number; cost: number; orders: number; per_order: number | null; low_clicks: number; high_clicks: number; estimate: true; rows: { word: string; clicks: number; cost: number }[] }
/** What ads on these words would bring. Money is whole minor units. With a budget, the cheapest clicks are bought first. */
export function qyForecast(words: QyPlanWord[], sales_bp: number, budget?: number): QyForecast {
  let left = budget ?? Infinity;
  const rows = [...words].sort((a, b) => a.price - b.price || (a.word < b.word ? -1 : 1)).map((w) => { const most = Math.floor((w.searches * w.click_bp) / 10_000), clicks = w.price > 0 && left !== Infinity ? Math.min(most, Math.floor(left / w.price)) : most, cost = clicks * w.price; left -= cost; return { word: w.word, clicks, cost }; });
  const clicks = rows.reduce((s, r) => s + r.clicks, 0), cost = rows.reduce((s, r) => s + r.cost, 0), orders = Math.floor((clicks * sales_bp) / 10_000), sp = QUERY_REG.forecast.spread_pct;
  return { clicks, cost, orders, per_order: orders ? qyRound(cost, orders) : null, low_clicks: Math.floor((clicks * (100 - sp)) / 100), high_clicks: Math.ceil((clicks * (100 + sp)) / 100), estimate: true, rows };
}
/** Ideas: phrases around a word that at least two different websites really use. */
export function qyIdeas(seed: string, texts: { site: string; text: string }[]): { word: string; sites: number }[] {
  const s = qyNorm(seed), n = s.split(" ").length, by = new Map<string, Set<string>>();
  for (const t of texts) { const w = qyNorm(t.text).match(/[\p{L}\p{N}\p{M}]+/gu) ?? []; for (let i = 0; i + n <= w.length; i++) { if (w.slice(i, i + n).join(" ") !== s) continue; for (let a = Math.max(0, i - 2); a <= i; a++) for (let b = i + n; b <= Math.min(w.length, i + n + 2); b++) { const p = w.slice(a, b).join(" "); if (p === s) continue; (by.get(p) ?? by.set(p, new Set()).get(p)!).add(t.site); } } }
  return [...by].filter(([, x]) => x.size >= 2).map(([word, x]) => ({ word, sites: x.size })).sort((a, b) => b.sites - a.sites || a.word.length - b.word.length || (a.word < b.word ? -1 : 1));
}
