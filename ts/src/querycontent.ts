/** LynkQuery's content and next steps (improvements 57, 61 to 66, 70; tasks QRY-34 to QRY-36, QRY-38): what to do with old pages, page
 *  plans with sourced facts, copied text, worth in money, the three things to do this week, a drafted ad plan that can never pass its
 *  budget, and moving in from another tool with every row accounted for. */
import { QUERY_REG } from "./query.generated.js";
import { qyFault, qyJoin, qyNorm, qyRound } from "./querywords.js";
import type { QyFigure, QyJoined } from "./querywords.js";

export interface QyOldPage { address: string; word: string; clicks: number; shows: number; /** null: not known. What is not known is never a reason to remove or join a page. */ sales: number | null; linking: number | null; changed_days: number | null; law: boolean }
export type QyOldDo = "keep" | "improve" | "join" | "remove";
/** Old pages in four groups. A page that sells, or that the law asks for, is never removed or joined away. */
export function qyOldPages(pages: QyOldPage[]): { group: Record<QyOldDo, string[]>; into: Record<string, string> } {
  const R = QUERY_REG.old_pages, group: Record<QyOldDo, string[]> = { keep: [], improve: [], join: [], remove: [] }, into: Record<string, string> = {}, best = new Map<string, QyOldPage>(), worth = (p: QyOldPage): number => (p.sales ?? 0) * 1_000 + p.clicks * 10 + (p.linking ?? 0);
  for (const p of pages) { const w = qyNorm(p.word); if (!w) continue; const b = best.get(w); if (!b || worth(p) > worth(b) || (worth(p) === worth(b) && p.address < b.address)) best.set(w, p); }
  const nothing = (p: QyOldPage): boolean => p.clicks === 0 && p.linking === 0 && p.shows < R.min_shows && p.changed_days !== null && p.changed_days > R.quiet_days, safe = (p: QyOldPage): boolean => p.sales === null || p.sales > 0 || p.law, takes = new Set<QyOldPage>();
  const joins = (p: QyOldPage): QyOldPage | null => { const h = best.get(qyNorm(p.word)); return !safe(p) && !nothing(p) && h && h !== p ? h : null; };
  for (const p of pages) { const h = joins(p); if (h) takes.add(h); }
  for (const p of pages) {
    const h = joins(p);
    if (h) { group.join.push(p.address); into[p.address] = h.address; } else if (!safe(p) && nothing(p) && !takes.has(p)) group.remove.push(p.address);
    else if (!p.law && (takes.has(p) || (p.changed_days ?? 0) > R.quiet_days || (p.shows >= R.min_shows && p.clicks * 100 < p.shows))) group.improve.push(p.address); else group.keep.push(p.address);
  }
  return { group, into };
}

/** How much of a text is copied: its runs of eight words that also stand in the sources. */
export function qyCopied(text: string, sources: { address: string; text: string }[]): { pct: number; from: string[]; ok: boolean } {
  const n = QUERY_REG.copies.run, w = (s: string): string[] => qyNorm(s).match(/[\p{L}\p{N}\p{M}]+/gu) ?? [], runs = (l: string[]): string[] => Array.from({ length: Math.max(0, l.length - n + 1) }, (_, i) => l.slice(i, i + n).join(" ")), mine = w(text), hit = new Set<number>(), from: string[] = [];
  for (const s of sources) { const set = new Set(runs(w(s.text))); let any = false; runs(mine).forEach((r, i) => { if (set.has(r)) { any = true; for (let j = 0; j < n; j++) hit.add(i + j); } }); if (any) from.push(s.address); }
  const pct = mine.length ? qyRound(hit.size * 100, mine.length) : 0; return { pct, from, ok: pct <= QUERY_REG.copies.most_pct };
}
export interface QyPlanIn { word: string; lang: string; own_language: boolean; results: { address: string; lang: string; headings: string[]; words: number; pics?: number; paras?: number }[]; facts: { text: string; source: string | null }[]; also: string[] }
export type QyPagePlan = { state: "no_data"; lang: string; why: "only_translated" | "no_pages_read" } | { state: "draft"; lang: string; word: string; parts: { heading: string; on: number }[]; words_low: number; words_high: number; /** Lowest and highest usual number of headings, pictures and paragraphs; pages read before these were counted say nothing. */ sizes: [part: "heads" | "pics" | "paras", low: number, high: number][]; facts: { text: string; source: string }[]; left_out: string[]; also: string[] };
/** A page plan from pages really found in that language. A fact without a source is left out and said so; a translation is not research. */
export function qyPagePlan(x: QyPlanIn): QyPagePlan {
  if (!x.own_language) return { state: "no_data", lang: x.lang, why: "only_translated" }; const r = x.results.filter((p) => p.lang === x.lang); if (r.length < 3) return { state: "no_data", lang: x.lang, why: "no_pages_read" };
  const by = new Map<string, number>(); for (const p of r) for (const h of new Set(p.headings.map(qyNorm))) if (h) by.set(h, (by.get(h) ?? 0) + 1); const n = r.map((p) => p.words).sort((a, b) => a - b);
  const mid = (l: (number | undefined)[]): [number, number] | null => { const m = l.filter((y) => y !== undefined).sort((a, b) => a - b); return m.length < 3 ? null : [m[Math.floor(m.length / 4)]!, m[Math.floor((m.length * 3) / 4)]!]; }, sizes = ([["heads", r.map((p) => p.headings.length)], ["pics", r.map((p) => p.pics)], ["paras", r.map((p) => p.paras)]] as ["heads" | "pics" | "paras", (number | undefined)[]][]).flatMap(([k, l]) => { const y = mid(l); return y ? [[k, ...y] as ["heads" | "pics" | "paras", number, number]] : []; });
  return { state: "draft", sizes, lang: x.lang, word: qyNorm(x.word), parts: [...by].filter(([, c]) => c >= 2).map(([heading, on]) => ({ heading, on })).sort((a, b) => b.on - a.on || (a.heading < b.heading ? -1 : 1)), words_low: n[Math.floor(n.length / 4)]!, words_high: n[Math.floor((n.length * 3) / 4)]!, facts: x.facts.filter((f): f is { text: string; source: string } => !!f.source), left_out: x.facts.filter((f) => !f.source).map((f) => f.text), also: [...new Set(x.also.map(qyNorm))].filter((w) => !qyFault(w)) };
}
/** What a word or page brings in money: always an estimate, in whole minor units. Null when a part is not known. */
export const qyWorth = (clicks: number | null, sales_bp: number | null, order: number | null): number | null => (clicks === null || sales_bp === null || order === null ? null : qyRound(clicks * sales_bp * order, 10_000));

export interface QyThing { id: string; kind: "fix" | "write" | "link" | "answer" | "advert"; worth: number; minutes: number; what: string }
/** Three things to do this week: worth most for the time they take, one of each kind first. */
export function qyThree(l: QyThing[]): QyThing[] { const s = [...l].filter((x) => x.worth > 0).sort((a, b) => b.worth * Math.max(1, a.minutes) - a.worth * Math.max(1, b.minutes) || (a.id < b.id ? -1 : 1)), out: QyThing[] = []; for (const x of s) if (out.length < 3 && !out.some((o) => o.kind === x.kind)) out.push(x); for (const x of s) if (out.length < 3 && !out.includes(x)) out.push(x); return out; }

export interface QyAdDraft { state: "draft"; currency: string; budget: number; days: number; per_day: number[]; words: { word: string; price: number }[]; /** The same words in ad groups; a group without a name holds the rest. */ groups?: { name: string; words: string[] }[]; /** Words this ad must not show for. */ not?: string[] }
/** A gap becomes an ad plan: the budget split into days that add up to it exactly. Nothing runs before a person approves it in LynkAds. */
export function qyAdDraft(words: { word: string; price: number }[], budget: number, days: number, currency: string): QyAdDraft | null {
  if (!Number.isSafeInteger(budget) || budget <= 0 || !Number.isSafeInteger(days) || days < 1 || budget < days) return null; const each = Math.floor(budget / days), left = budget - each * days;
  return { state: "draft", currency, budget, days, per_day: Array.from({ length: days }, (_, i) => each + (i < left ? 1 : 0)), words: words.filter((w) => w.price > 0 && w.price <= each).map(({ word, price }) => ({ word, price })) };
}
/** Holds the money of a click before it is bought, so the spend can never pass the budget, not by one cent. */
export class QyPurse { spent = 0; held = 0; refused = 0; constructor(readonly budget: number) {} hold(n: number): boolean { if (!Number.isSafeInteger(n) || n <= 0 || this.spent + this.held + n > this.budget) { this.refused++; return false; } this.held += n; return true; } settle(held: number, real: number): void { const h = Math.min(held, this.held); this.held -= h; this.spent += Math.min(Math.max(0, real), h); } }

export interface QyInRow { file: string; row: number; tool: string; day: string; word: string; country: string; value: string }
export interface QyInReport { rows: number; joined: number; repeats: number; faulty: { file: string; row: number; why: string }[]; clashes: { word: string; country: string; day: string; figures: { tool: string; value: number }[] }[]; first: string | null; last: string | null }
/** Moving in: every row is joined, a repeat, or faulty with its reason. Two tools that disagree are both kept and listed. */
export class QyMoveIn {
  private by = new Map<string, Map<string, number>>(); private rep: QyInReport = { rows: 0, joined: 0, repeats: 0, faulty: [], clashes: [], first: null, last: null };
  add(r: QyInRow): void {
    const R = this.rep; R.rows++; const f = qyFault(r.word), d = /^\d{4}-\d{2}-\d{2}$/.test(r.day) && !Number.isNaN(Date.parse(r.day)) && new Date(r.day).toISOString().slice(0, 10) === r.day, v = /^\d{1,3}([ ,\u00a0]\d{3})+$|^\d+$/.test(r.value.trim()) ? Number(r.value.replace(/[ ,\u00a0]/g, "")) : NaN, why = f ?? (!d ? "day" : !Number.isSafeInteger(v) ? "number" : null);
    if (why) { R.faulty.push({ file: r.file, row: r.row, why }); return; }
    const k = `${qyNorm(r.word)}\n${r.country}\n${r.day}`, m = this.by.get(k) ?? this.by.set(k, new Map()).get(k)!, old = m.get(r.tool);
    if (old === v) { R.repeats++; return; } if (old !== undefined) { R.faulty.push({ file: r.file, row: r.row, why: "same_tool_says_two" }); return; } m.set(r.tool, v); R.joined++; if (!R.first || r.day < R.first) R.first = r.day; if (!R.last || r.day > R.last) R.last = r.day;
  }
  report(): QyInReport { const clashes: QyInReport["clashes"] = []; for (const [k, m] of this.by) if (new Set(m.values()).size > 1) { const [word, country, day] = k.split("\n") as [string, string, string]; clashes.push({ word, country, day, figures: [...m].map(([tool, value]) => ({ tool, value })) }); } return { ...this.rep, faulty: [...this.rep.faulty], clashes }; }
  get adds_up(): boolean { return this.rep.joined + this.rep.repeats + this.rep.faulty.length === this.rep.rows; }
  read(word: string, country: string, day: string): QyJoined { const m = this.by.get(`${qyNorm(word)}\n${country}\n${day}`), f: QyFigure[] = [...(m ?? [])].map(([, value]) => ({ source: "by_hand", value, day })); return qyJoin(f); }
}
