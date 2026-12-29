// A long document summed up, each point tied to its page (task AST-25): the port of core/rian_digest.py on catalog/rian-digest.v1.json. The model
// names the passage and its exact words; LynkOmni looks both up, and a point that does not stand there is left out and counted.
import { RIAN } from "./rian.generated.js";
import { rhSentences } from "./rianchat.js";
import { RIAN_DIGEST } from "./riandigest.generated.js";
import { RI_MONTH, RI_MONTHS, riJson, riMarks, riNamed, riNumbersIn, riOrdersIn, riOwnDecimal, riPassages, riSame, riSpaces, riStrange, riUnsure, riWordAt } from "./rian.js";

export interface RgPassage { n: number; page: number; text: string }
export interface RgPoint { point: string; page: number; quote: string; passage: number }
export interface RgJob { ok: true; state: "reading" | "done" | "stopped"; lang: string; /** Whether summaries in this language passed their test. */ own: boolean; code: string; decimal: string; passages: RgPassage[]; at: number; tried: number; points: RgPoint[]; dropped: number; left_out: number }
const RGD = RIAN_DIGEST, RG_CHUNK = RGD.part_passages;
/** pages: the text of each page, or of each part where a file has no pages. Passages that try to give orders are left out. */
export function rgStart(pages: readonly string[], langName: string, lang = "en"): RgJob | { ok: false; why: "empty" | "too_long" } {
  const ps: RgPassage[] = [], texts: string[] = []; let held = 0;
  pages.forEach((text, i) => { for (const p of riPassages([{ name: "", text }])) { texts.push(p.text); if (riOrdersIn(p.text)) held++; else ps.push({ n: ps.length + 1, page: i + 1, text: p.text }); } });
  if (ps.length > RIAN.crux.passages_max) return { ok: false, why: "too_long" }; if (!ps.length) return { ok: false, why: "empty" };
  return { ok: true, state: "reading", lang: langName, own: (RGD.own_words_langs as readonly string[]).includes(lang), code: lang, decimal: riOwnDecimal(texts), passages: ps, at: 0, tried: 0, points: [], dropped: 0, left_out: held };
}
const rgPart = (job: RgJob): RgPassage[] => job.passages.slice(job.at, job.at + RG_CHUNK);
/** The next prompt, or null when the document is read or stopped. */
export function rgAskModel(job: RgJob): { system: string; user: string } | null {
  if (job.state !== "reading") return null; const fill: Record<string, string> = { passages: rgPart(job).map((p) => `[${p.n}] ${p.text}`).join("\n"), lang: job.lang, most: String(RGD.points_per_part) };
  return { system: RGD.prompt.system, user: RGD.prompt.part.replace(/\{\{(\w+)\}\}/g, (_, k: string) => fill[k]!) };
}
/** The points of one part, after looking each up. A reply that is no list at all is asked for once more. */
export function rgTake(job: RgJob, reply: string): RgJob {
  if (job.state !== "reading") return job; const r = riJson(reply); job.tried++; if (!Array.isArray(r.points) && job.tried < RGD.tries) return job; const part = rgPart(job);
  for (const x of (Array.isArray(r.points) ? r.points as unknown[] : []).slice(0, RGD.points_per_part)) {
    const p = x && typeof x === "object" && !Array.isArray(x) ? rgChecked(job, part, x as Record<string, unknown>) : null;
    if (!p) job.dropped++; else if (job.points.length < RGD.points_max && job.points.every((q) => q.quote !== p.quote)) job.points.push(p);
  }
  job.at += RG_CHUNK; job.tried = 0; if (job.at >= job.passages.length) job.state = "done"; return job;
}
const RGD_DAYS = new Map(RGD.day_words.flatMap((words, i) => words.map((w) => [w, i] as [string, number])));
const RGD_DAY = new RegExp([...RGD_DAYS.keys()].sort((a, b) => Array.from(b).length - Array.from(a).length || (a < b ? -1 : 1)).map((w) => riWordAt(w) + (/[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w) ? "" : "(?![\\p{L}\\p{N}_])")).join("|"), "gu");
/** The days of the week (0 to 6) and the months (7 to 18) a text names, in any finished language. */
export function rgNamed(text: string): [number[], number[]] {
  const low = Array.from(text).map((c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join(""), months = [...low.matchAll(RI_MONTH)].filter((m) => !((RIAN.crux.month_capital as readonly string[]).includes(m[0]) && text[m.index] !== text[m.index]!.toUpperCase()));
  const set = (l: number[]): number[] => [...new Set(l)].sort((a, b) => a - b); return [set([...low.matchAll(RGD_DAY)].map((m) => RGD_DAYS.get(m[0])!)), set(months.map((m) => 7 + RI_MONTHS.get(m[0])!))];
}
/** Whether what is said names a day or a month its own text does not: Monday is never Sunday. */
export const rgStrangeDay = (own: string, said: string): boolean => { const b = rgNamed(said); return rgNamed(own).some((a, i) => a.length > 0 && b[i]!.some((d) => !a.includes(d))); };
/** Whether a sentence holds clearly more small words (the, and, of) of another language than of its own. A language without a list is never judged. */
export function rgOtherLanguage(text: string, lang: string): boolean {
  const small = RGD.small_words as Readonly<Record<string, readonly string[]>>, said = riMarks(text).toLowerCase().match(/\p{L}+/gu) ?? [], count = (k: string): number => said.filter((w) => small[k]!.includes(w)).length;
  return lang in small && Object.keys(small).some((k) => count(k) > count(lang) + 1);
}
function rgChecked(job: RgJob, part: readonly RgPassage[], x: Record<string, unknown>): RgPoint | null {
  if (typeof x.point !== "string" || typeof x.quote !== "string") return null; const point = riSpaces(x.point), q = riSpaces(x.quote).replace(/^[ .,;:\u2026"'\u201c\u201d\u2018\u2019]+|[ .,;:\u2026"'\u201c\u201d\u2018\u2019]+$/g, ""), long = (s: string): number => Array.from(s).length;
  const short = /[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff]/.test(q) ? long(q) < 6 : q.split(" ").length < RGD.quote_words_min; if (!point || short || long(point) > RGD.point_chars || long(q) > RGD.quote_chars_max) return null;
  const p = riNamed(part, x.passage, (p) => riMarks(riSpaces(p.text)).includes(riMarks(q))); if (!p) return null; const stands = riNumbersIn(p.text, job.decimal); if (riNumbersIn(point, job.decimal).some((v) => !stands.some((s) => riSame(s, v))) || riStrange(point, p.text, job.decimal)) return null;
  const whole = riSpaces(p.text), at = riMarks(whole).indexOf(riMarks(q)), said = riNumbersIn(point, job.decimal), keeps = job.own && !rgOtherLanguage(point, job.code) && !rgStrangeDay(p.text, point) && !riStrange(q, point, job.decimal) && riNumbersIn(q, job.decimal).every((v) => said.some((s) => riSame(s, v)));   // 12 months said as "two years" only misses a figure: then the document speaks for itself
  return { point: keeps ? point : "", page: p.page, quote: whole.slice(at, at + q.length), passage: p.n };
}
export function rgStop(job: RgJob): RgJob { if (job.state === "reading") job.state = "stopped"; return job; }
/** The sentences of a passage that hold a figure and that no quote taken from it covers. */
function rgUnsaid(job: RgJob, p: RgPassage, quotes: readonly string[]): { page: number; text: string }[] {
  return p.text.split("\n").flatMap((line) => rhSentences(line, true)[0].map(riSpaces).filter((s) => riNumbersIn(s, job.decimal).length + riUnsure(s, job.decimal).length > 0 && (/[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff]/.test(s) || s.split(" ").length >= RGD.unsaid_words_min) && !quotes.some((q) => s.includes(q) || q.includes(s.replace(/^[ .,;:!?\u3002\u061f\u0964]+|[ .,;:!?\u3002\u061f\u0964]+$/g, "")))).map((text) => ({ page: p.page, text })));
}
/** The points in the document's order, and what a reader must know about the summary itself: unsaid are the sentences read that hold a figure and that no point quotes. */
export function rgResult(job: RgJob): { state: string; points: RgPoint[]; dropped: number; left_out: number; unsaid: { page: number; text: string }[]; read: number; of: number } {
  const read = job.passages.filter((p) => p.n <= job.at);
  return { state: job.state, points: [...job.points].sort((a, b) => a.passage - b.passage), dropped: job.dropped, left_out: job.left_out, unsaid: read.flatMap((p) => rgUnsaid(job, p, job.points.filter((q) => q.passage === p.n).map((q) => q.quote))), read: read.length, of: job.passages.length };
}
