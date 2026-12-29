/** LynkRian reads the terms of a contract for LynkFiles, the port of core/rian_contract.py: the model points at words, LynkOmni finds them in the
 *  document and reads the day, the amount or the number in them itself. RtmReader hands a finished reading to LynkAssist's own door (readlive.ts). */
import { RI_MONTH, RI_MONTHS, riDigits, riFrac, riJson, riMarks, riNamed, riNumber, riNumbersIn, riOneNumber, riOrdersIn, riOwnDecimal, riPassages, riSame, riSpaces, riWordAt } from "./rian.js";
import type { RiPassage } from "./rian.js";
import { RIAN } from "./rian.generated.js";
import { RIAN_CONTRACT } from "./riancontract.generated.js";

const RTM = RIAN_CONTRACT, RTM_UNSPACED = /[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/, RTM_END = "(?![\\p{L}\\p{N}_])";
const RTM_CODES = Object.keys(RTM.decimals).sort().join("|"), rtmDecimals = RTM.decimals as Record<string, number>;
const rtmLong = (a: string, b: string): number => Array.from(b).length - Array.from(a).length || (a < b ? -1 : 1);
const RTM_UNIT = Object.fromEntries(Object.entries(RTM.units).map(([u, ws]) => [u, [...ws].sort(rtmLong).map((w) => riWordAt(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) + (RTM_UNSPACED.test(w) ? "" : (Array.from(w).length > 2 ? "[\\p{L}\\p{N}_]{0,2}" : "") + RTM_END)).join("|")])) as Record<"day" | "month" | "year", string>;
export type RtmTerm = "start" | "end" | "value" | "currency" | "notice_days" | "term_months" | "renewal";
export interface RtmFound { reading: number; term: string; value: string | number | [number, string]; quote: string; sentence: string }
export interface RtmJob { ok: true; state: "reading" | "seeking" | "checking" | "done"; text: string; title: string; us: string; decimal: string; passages: RiPassage[]; reading: number; at: number; found: RtmFound[]; party: string[]; asked: { term: string; words: string }[]; checked: number; doubt: string[]; /** What both readings left out and is asked for once more, alone. */ seek: string[] }
export interface RtmRead { text: string; title: string; party: string; fields: Partial<Record<RtmTerm, { value: string | number; sure: number; quote: string }>>; /** Sentences that speak of a term nobody could read. */ near?: Partial<Record<RtmTerm, string>> }

/** The words people use for a term, in every finished language. */
const rtmWords = (ws: readonly string[]): RegExp => new RegExp(ws.map((w) => riWordAt(riMarks(w.toLowerCase()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("|"), "u");
const RTM_NEAR = Object.entries(RTM.seek.words).map(([t, ws]) => [t, rtmWords(ws)] as const), RTM_PAYS = rtmWords(RTM.pays.words);
/** Whether a sentence speaks of paying: "within 14 days" is then no notice. */
export const rtmPays = (sentence: string): boolean => RTM_PAYS.test(riMarks(sentence.toLowerCase()));
const rtmSentences = (text: string): string[] => text.split(/(?<=[.!?\u061f\u0964])\s+|(?<=[\u3002\uff01\uff1f])|\n/).map((s) => s.trim()).filter((s) => s);
/** The sentences of a text that hold a word people use for this term. */
export function rtmNear(term: string, text: string): string[] {
  const re = RTM_NEAR.find(([t]) => t === term)?.[1]; if (!re) return [];
  return rtmSentences(text).filter((s) => re.test(riMarks(s.toLowerCase())));
}
const rtmDay = (y: string, m: number, d: string): string | null => { const s = `${y}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`, t = Date.parse(`${s}T00:00:00Z`); return y !== "0000" && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s ? s : null; };
const rtmGap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
/** A day written without its year is the one nearest to today. */
function rtmNearest(month: number, day: string, today: string): string | null {
  const y = Number(today.slice(0, 4)), days = [1, 0, -1].map((k) => rtmDay(String(y + k), month, day)).filter((d): d is string => !!d);
  return days.sort((a, b) => Math.abs(rtmGap(today, a)) - Math.abs(rtmGap(today, b)))[0] ?? null;
}
/** Whether a text speaks of days ("how many days"), in any finished language. */
export function rtmSaysDays(text: string): boolean { return new RegExp(RTM_UNIT.day!, "u").test(riDigits(text).toLowerCase()); }
/** Every calendar day written in a text. 03/04/2027 can be two days, so it is none. With today, also days without a year: the one nearest to today. */
export function rtmDays(text: string, today?: string): string[] {
  const t = riDigits(text), low = Array.from(t).map((c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join(""), out: (string | null)[] = [];
  for (const m of t.matchAll(/(?<![0-9])([0-9]{4})\s*[-/.\u5e74\ub144]\s*([0-9]{1,2})\s*[-/.\u6708\uc6d4]\s*([0-9]{1,2})(?![0-9])/g)) out.push(rtmDay(m[1]!, Number(m[2]), m[3]!));
  for (const m of t.matchAll(/(?<![0-9.,/-])([0-9]{1,2})\s*([-/.])\s*([0-9]{1,2})\s*\2\s*([0-9]{4})(?![0-9])/g)) {
    const a = Number(m[1]), b = Number(m[3]); out.push(a > 12 || a === b || m[2] === "." ? rtmDay(m[4]!, b, m[1]!) : b > 12 ? rtmDay(m[4]!, a, m[3]!) : null);
  }
  for (const m of low.matchAll(RI_MONTH)) {
    if (/^[0-9]/.test(m[0])) continue;
    const month = RI_MONTHS.get(m[0])! + 1, end = m.index + m[0].length, after = low.slice(end, end + 24);
    const before = /(?<![0-9])([0-9]{1,2})(?:er|re|st|nd|rd|th|\u00ba|\u00aa|\u06cc)?[.\s,-]*(?:\p{L}{1,3}\s+)?$/u.exec(low.slice(Math.max(0, m.index - 12), m.index)), y = /^[\p{L}\p{N}_]{0,6}[.,\s]*(?:[\p{L}\p{N}_]{1,3}\s+)?([0-9]{4})(?![0-9])/u.exec(after);
    const first = /(?<![0-9])([0-9]{4})\s+$/.exec(low.slice(Math.max(0, m.index - 12), m.index)), last = /^\s+([0-9]{1,2})(?![0-9]|[.,][0-9])/.exec(after); if (first && last) { out.push(rtmDay(first[1]!, month, last[1]!)); continue; }   // "2026 Ukuboza 28", as Kinyarwanda, Pashto and Sindhi write it
    if (before && y) { out.push(rtmDay(y[1]!, month, before[1]!)); continue; }
    const x = /^[\p{L}\p{N}_]{0,6}[.\s]*([0-9]{1,2})(?:st|nd|rd|th)?[.,\s]+([0-9]{4})(?![0-9])/u.exec(after); if (x) { out.push(rtmDay(x[2]!, month, x[1]!)); continue; }
    const alone = today ? before ?? /^[\p{L}\p{N}_]{0,6}[.\s]*([0-9]{1,2})(?:st|nd|rd|th)?\s*(?=$|[.,;:!?)])/u.exec(after) : null; if (alone) out.push(rtmNearest(month, alone[1]!, today!));
  }
  if (today) for (const m of t.matchAll(/(?<![0-9\u5e74\ub144])(?<![\u5e74\ub144]\s)([0-9]{1,2})\s*[\u6708\uc6d4]\s*([0-9]{1,2})\s*[\u65e5\uc77c]/g)) out.push(rtmNearest(Number(m[1]), m[2]!, today));
  return [...new Set(out.filter((d): d is string => !!d))];
}
/** The whole numbers of a text that stand beside a unit, in either order ("90 days", "siku 90"). */
export function rtmWithUnit(text: string, unit: "day" | "month" | "year", decimal: string): number[] {
  const t = riDigits(text).toLowerCase(), out: number[] = [];
  for (const m of t.matchAll(/[0-9](?:[0-9.,\u0027’\u00a0\u202f ]*[0-9])?/g)) {
    const v = riNumber(m[0].replace(/[.,'\u2019]+$/, ""), decimal); if (!v || v.d !== 1n) continue;
    if (new RegExp(`^(?:${RTM_UNIT[unit]})`, "u").test(t.slice(m.index + m[0].length).replace(/^[ \u00a0\u202f)-]+/, "")) || new RegExp(`(?:${RTM_UNIT[unit]})\\s*$`, "u").test(t.slice(0, m.index))) out.push(Number(v.n));
  }
  return [...new Set(out)];
}
/** What LynkOmni itself reads in the words the model pointed at, or null. said only chooses when the words hold several. */
export function rtmValue(term: string, quote: string, said: unknown, decimal: string): string | number | [number, string] | null {
  if (term === "start" || term === "end") { const f = rtmDays(quote); return f.length === 1 ? f[0]! : f.includes(String(said)) ? String(said) : null; }
  if (term === "renewal" && said === "manual" && !rtmNear(term, quote).length && (rtmWithUnit(quote, "day", decimal).length || rtmWithUnit(quote, "month", decimal).length)) return null;   // days or months with no word of renewal speak of notice, or of looking again
  if (term === "renewal") return said === "auto" || said === "manual" ? said : null;
  const n = riOneNumber(String(said), decimal);
  if (term === "value") {
    const codes = new Set([...quote.matchAll(new RegExp(`(?<![A-Z])(${RTM_CODES})(?![A-Z])`, "g"))].map((m) => m[1]!)); if (quote.includes("\u20ac")) codes.add("EUR");
    if (codes.size !== 1 || !n || n.n <= 0n || !riNumbersIn(quote, decimal).some((x) => riSame(x, n))) return null;
    const code = [...codes][0]!, minor = riFrac(n.n * 10n ** BigInt(rtmDecimals[code]!), n.d); return minor.d === 1n && minor.n < 2n ** 53n ? [Number(minor.n), code] : null;
  }
  const f = term === "notice_days" ? rtmWithUnit(quote, "day", decimal) : term === "term_months" ? [...rtmWithUnit(quote, "month", decimal), ...rtmWithUnit(quote, "year", decimal).map((y) => 12 * y)] : null; if (!f) return null;
  return f.length === 1 ? f[0]! : n && n.d === 1n && f.includes(Number(n.n)) ? Number(n.n) : null;
}
/** us: the business's own name, so the other side is the party. Passages that try to give orders are never shown to the model. */
export function rtmStart(text: string, title: string, us: string): RtmJob | { ok: false; why: string } {
  const ps = riPassages([{ name: "", text }]); if (!ps.length) return { ok: false, why: "empty" }; if (ps.length > RIAN.crux.passages_max) return { ok: false, why: "too_long" };
  const shown = ps.filter((p) => !riOrdersIn(p.text));
  return { ok: true, state: shown.length ? "reading" : "done", text, title: Array.from(title.trim()).slice(0, RTM.title_chars_max).join(""), us, decimal: riOwnDecimal(ps.map((p) => p.text)), passages: shown, reading: 0, at: 0, found: [], party: [], asked: [], checked: 0, doubt: [], seek: [] };
}
const rtmPart = (job: RtmJob): RiPassage[] => job.passages.slice(job.at, job.at + RTM.part_passages);
/** The whole sentence of a passage that holds the quote: what stands beside a number says what it is. */
function rtmSentence(text: string, quote: string): string {
  const whole = text.replace(/\s+/g, " "), at = whole.indexOf(quote), stops = [...whole.matchAll(/(?<!\s[0-9])(?<!\s[0-9]{2})(?<!^[0-9])(?<!^[0-9]{2})[.!?\u061f\u0964](?= )|[\u3002\uff01\uff1f]/g)].map((m) => m.index), last = stops.filter((i) => i < at).pop();
  return whole.slice(last === undefined ? 0 : last + 1, (stops.find((i) => i >= Math.max(at, at + quote.length - 1)) ?? whole.length) + 1).trim();
}
const rtmAgreed = (found: readonly RtmFound[]): boolean => new Set(found.map((f) => JSON.stringify(f.value))).size === 1 && new Set(found.map((f) => f.reading)).size === RTM.readings;
export function rtmAsk(job: RtmJob): { system: string; user: string } | null {
  if (job.state === "checking") return { system: RTM.prompt.system, user: RTM.check.prompt.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (k === "words" ? JSON.stringify(job.asked[job.checked]!.words) : (RTM.check.asks as Record<string, string>)[job.asked[job.checked]!.term]!)) };
  if (job.state === "seeking") { const term = job.seek[0]!, fill: Record<string, string> = { passages: rtmPart(job).map((p) => `[${p.n}] ${rtmNear(term, p.text).join(" ") || p.text}`).join("\n"), ask: (RTM.seek.asks as Record<string, string>)[term]!, term }; return { system: RTM.prompt.system, user: RTM.seek.prompt.replace(/\{\{(\w+)\}\}/g, (_, k: string) => fill[k]!) }; }
  if (job.state !== "reading") return null; const ps = job.reading ? rtmPart(job).reverse() : rtmPart(job), fill: Record<string, string> = { passages: ps.map((p) => `[${p.n}] ${p.text}`).join("\n"), us: job.us };
  return { system: RTM.prompt.system, user: RTM.prompt.part.replace(/\{\{(\w+)\}\}/g, (_, k: string) => fill[k]!) };
}
export function rtmTake(job: RtmJob, reply: string): RtmJob {
  if (job.state === "checking") {
    const r = riJson(reply), x = job.asked[job.checked]!, said = typeof r.from === "string" ? riMarks(r.from.replace(/\s+/g, " ")).replace(/^[ .,;:"']+|[ .,;:"']+$/g, "") : "";
    if (r.answer !== "yes" || !said || !riMarks(x.words).includes(said)) job.doubt.push(x.term);   // a yes counts only with words that stand there
    if (++job.checked >= job.asked.length) job.state = "done"; return job;
  }
  if (job.state !== "reading" && job.state !== "seeking") return job; const got = riJson(reply).terms;
  for (const x of Array.isArray(got) ? (got as unknown[]) : []) {
    if (!x || typeof x !== "object" || Array.isArray(x)) continue; const { term, value, passage, quote } = x as Record<string, unknown>; if (typeof quote !== "string" || typeof term !== "string" || job.state === "seeking" && term !== job.seek[0]) continue;
    let q = quote.replace(/\s+/g, " ").replace(/^[ "'\u201c\u201d]+|[ "'\u201c\u201d]+$/g, ""); if (!q || Array.from(q).length > RTM.quote_chars_max) continue;
    const p = riNamed(rtmPart(job), passage, (y) => riMarks(y.text.replace(/\s+/g, " ")).includes(riMarks(q))); if (!p) continue;
    const whole = p.text.replace(/\s+/g, " "), at = riMarks(whole).indexOf(riMarks(q)); q = whole.slice(at, at + q.length);
    if (term === "party") { const name = typeof value === "string" ? riSpaces(value) : ""; if (name && Array.from(name).length <= RTM.party_chars_max && q.includes(name) && name.toLowerCase() !== job.us.toLowerCase()) job.party.push(name); }
    else if ((RTM.fields as readonly string[]).includes(term)) { const v = rtmValue(term, q, value, job.decimal), sentence = rtmSentence(p.text, q); if (v !== null && !(term === "notice_days" && rtmPays(sentence))) job.found.push({ reading: job.reading, term, value: v, quote: q, sentence }); }
  }
  job.at += RTM.part_passages; if (job.at >= job.passages.length) { job.at = 0; if (job.state === "seeking") job.seek.shift(); else job.reading++; }
  if (job.reading >= RTM.readings && job.state === "reading") { job.seek = Object.keys(RTM.seek.asks).filter((t) => !job.found.some((f) => f.term === t)); job.state = "seeking"; }
  if (job.state === "seeking" && !job.seek.length) {
    job.asked = Object.keys(RTM.check.asks).flatMap((term) => { const f = job.found.filter((x) => x.term === term); return rtmAgreed(f) ? [{ term, words: [...new Set(f.map((x) => x.sentence))].join(" / ") }] : []; });
    job.state = job.asked.length ? "checking" : "done";
  } return job;
}
const rtmMost = (l: readonly string[]): string => [...new Set(l)].reduce((b, x) => (l.filter((y) => y === x).length > l.filter((y) => y === b).length ? x : b), l[0] ?? "");
/** A term two readings found once and the same is sure; every other one waits for a person. */
export function rtmResult(job: RtmJob): RtmRead {
  const fields: RtmRead["fields"] = {};
  for (const term of RTM.fields) {
    const found = job.found.filter((f) => f.term === term); if (!found.length) continue;
    const values = found.map((f) => JSON.stringify(f.value)), one = found.find((f) => JSON.stringify(f.value) === rtmMost(values))!;
    const bp = rtmAgreed(found) && !job.doubt.includes(term) && !(RTM.always_a_person as readonly string[]).includes(term) ? RTM.sure_bp : RTM.unsure_bp;
    if (Array.isArray(one.value)) { fields.value = { value: one.value[0], sure: bp, quote: one.quote }; fields.currency = { value: one.value[1], sure: bp, quote: one.quote }; } else fields[term] = { value: one.value, sure: bp, quote: one.quote };
  }
  if (fields.start && fields.end && fields.end.value <= fields.start.value) { if (fields.end.value === fields.start.value || fields.start.sure >= RTM.sure_bp && fields.end.sure < RTM.sure_bp) delete fields.end; else fields.start.sure = fields.end.sure = RTM.unsure_bp; }   // one day read as both is the first; or the first day is checked: a day before it is the day of signing; else one of the two is another day
  const cut = (x: string): string => Array.from(x).slice(0, RTM.quote_chars_max).join("");
  if (!fields.start && !fields.end) {   // neither day was read: a sentence with two days in it probably names both, and the person says so
    const two = job.passages.flatMap((p) => rtmSentences(p.text)).find((x) => rtmDays(x).length === 2), [first, last] = two ? rtmDays(two).sort() : [];
    if (two && first && last) { fields.start = { value: first, sure: RTM.unsure_bp, quote: cut(two) }; fields.end = { value: last, sure: RTM.unsure_bp, quote: cut(two) }; }
  }
  const near = Object.fromEntries(RTM_NEAR.flatMap(([t]) => { const x = fields[t as keyof typeof fields] ? undefined : job.passages.flatMap((p) => rtmNear(t, p.text))[0]; return x ? [[t, cut(x)]] : []; }));   // nobody read it, but a sentence speaks of it: the person sees it
  return { text: job.text, title: job.title, party: rtmMost(job.party), fields, ...(Object.keys(near).length ? { near } : {}) };
}
/** LynkFiles' reader on LynkRian: a document's words are read first (on the business's own computer or LynkOmni's server), then handed over once. */
export class RtmReader {
  private done = new Map<string, RtmRead>();
  /** ask(system, user) gives the model's reply; false when nothing could be read. */
  async read(bytes: Uint8Array, text: string, title: string, us: string, ask: (p: { system: string; user: string }) => Promise<string>): Promise<boolean> {
    const job = rtmStart(text, title, us); if (!job.ok) return false;
    for (let p = rtmAsk(job); p; p = rtmAsk(job)) rtmTake(job, await ask(p));
    this.done.set(bytes.join(), rtmResult(job)); return true;
  }
  readContract(bytes: Uint8Array): RtmRead | null { const k = bytes.join(), r = this.done.get(k) ?? null; this.done.delete(k); return r; }
}
