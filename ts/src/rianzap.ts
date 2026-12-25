/** LynkRian Zap: the port of core/rian_zap.py. Ready answers on every device, offline and with no AI: sure (the answer), close (at most
 *  three to choose from) or none, never without a next step. Whole numbers only, so every device decides the same. Rules:
 *  catalog/rian-zap.v1.json; cases: contract/vectors/rian-zap.v1.json (python3 tools/rian_zap_vectors.py). */
import { RIAN_ZAP } from "./rianzap.generated.js";

const RZ = RIAN_ZAP.match, RZ_LETTER = /[\p{L}\p{M}\p{N}]/u, RZ_NUMBER = /\p{N}/u;
const RZ_UNSPACED = [[0x0e00, 0x0eff], [0x1000, 0x109f], [0x1780, 0x17ff], [0x3040, 0x30ff], [0x3400, 0x9fff]] as const;
export interface RzEntry { id: string; qs: readonly string[]; a: string | null; source: string }
export interface RzIndex { entries: readonly RzEntry[]; rows: { n: number; marks: Map<string, number>; names: Set<string>; ready: string }[]; seen: Map<string, number>; size: number }
export interface RzMatch { kind: "sure" | "close" | "none"; ids: string[]; score: number }
export interface RzNow { ai?: boolean; online?: boolean; tasks?: boolean }
export interface RzAnswer { kind: "sure" | "sign_in" | "close" | "none"; from: string | null; id: string | null; q: string | null; a: string | null; source: string | null; options: { id: string; q: string; from: string }[]; next: string[] }
export type RzRes = { ok: true; id?: string } | { ok: false; why: string };
export interface RzOwn { id: string; q: string; a: string; by: string; day: string; after: string | null; state: "waiting" | "live" | "refused" | "replaced"; decided_by: string | null }
export type RzStore = Map<string, { a: string; sources: Record<string, string> }>;
export interface RzTask { title: string; ask: string; by: string; shared: boolean }

// ---- finding the answer ----
/** The words of a text in any script, in small letters; a run written without spaces gives its pairs of letters. */
export function rzWords(text: string): string[] {
  const out: string[] = []; let held: string[] = [];
  for (const c of [...Array.from(text), " "]) {
    if (RZ_LETTER.test(c)) { held.push(...Array.from(c.toLowerCase())); continue; }
    if (held.length) {
      if (held.some((x) => RZ_UNSPACED.some(([a, b]) => a <= x.codePointAt(0)! && x.codePointAt(0)! <= b))) { if (held.length === 1) out.push(held[0]!); for (let i = 0; i + 1 < held.length; i++) out.push(held[i]! + held[i + 1]!); }
      else out.push(held.join(""));
    }
    held = [];
  }
  return out;
}
function rzMarks(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const w of rzWords(text)) {
    out.set("=" + w, RZ.word_counts); const edge = Array.from("^" + w + "$");
    for (let i = 0; i + 2 < edge.length; i++) { const k = edge.slice(i, i + 3).join(""); if (!out.has(k)) out.set(k, 1); }
  }
  return out;
}
const rzNames = (text: string): Set<string> => new Set(rzWords(text).filter((w) => w.startsWith("lynk") && Array.from(w).length > 4 && w !== "lynkomni"));
export function rzIndex(entries: readonly RzEntry[]): RzIndex {
  const rows: RzIndex["rows"] = [], seen = new Map<string, number>();
  entries.forEach((e, n) => { for (const q of e.qs) { const marks = rzMarks(q); rows.push({ n, marks, names: rzNames(q), ready: q }); for (const k of marks.keys()) seen.set(k, (seen.get(k) ?? 0) + 1); } });
  return { entries, rows, seen, size: rows.length };
}
const rzBits = (n: number): number => (n < 1 ? 0 : 32 - Math.clz32(n));
/** The words so many ready questions share that they tell nothing apart (how, much, is). */
export const rzCommon = (ix: RzIndex): Set<string> => new Set([...ix.seen].filter(([k, n]) => k[0] === "=" && n >= RZ.common_rows && !k.startsWith("=lynk") && !RZ_NUMBER.test(k)).map(([k]) => k.slice(1)));
function rzSame(x: string, y: string): boolean {
  if (x === y) return true; const [a, b] = [Array.from(x), Array.from(y)].sort((p, q) => p.length - q.length) as [string[], string[]];
  return !RZ_NUMBER.test(b.join("")) && a.length >= RZ.same_word_min && b.length - a.length <= RZ.same_word_ending && b.join("").startsWith(a.join(""));
}
/** Whether every telling word on either side stands on the other. plain: the common words, or null to compare numbers only. */
function rzTelling(question: string, ready: string, plain: ReadonlySet<string> | null): boolean {
  const a = rzWords(question), b = rzWords(ready), all = (one: string[], other: string[]): boolean => one.every((w) => !(RZ_NUMBER.test(w) || plain !== null && !plain.has(w)) || other.some((x) => rzSame(w, x)));
  return all(a, b) && all(b, a);
}
/** plain: rzCommon() of the pack, for a business's own answers and records, where every telling word must match. */
export function rzMatch(ix: RzIndex, question: string, plain: ReadonlySet<string> | null = null): RzMatch {
  const asked = rzMarks(Array.from(question).slice(0, RZ.question_chars).join("")), none: RzMatch = { kind: "none", ids: [], score: 0 };
  if (!asked.size || !ix.size) return none;
  const weight = (k: string, c: number): number => c * rzBits(Math.floor(ix.size / (ix.seen.get(k) ?? 1)));
  let whole = 0; for (const [k, c] of asked) whole += weight(k, c);
  const names = rzNames(question), best = new Map<number, number>();
  for (const r of ix.rows) {
    let both = 0, its = 0; for (const [k, c] of asked) if (r.marks.has(k)) both += weight(k, c); for (const [k, c] of r.marks) its += weight(k, c);
    let score = Math.floor((2 * Math.floor(10000 * both / whole) + Math.floor(10000 * both / its)) / 3);
    if (r.names.size !== names.size || [...r.names].some((x) => !names.has(x)) || score >= RZ.sure && !rzTelling(question, r.ready, plain)) score = Math.min(score, RZ.sure - 1);
    if (score > (best.get(r.n) ?? 0)) best.set(r.n, score);
  }
  const order = [...best.keys()].sort((a, b) => best.get(b)! - best.get(a)! || a - b), first = order[0];
  if (first === undefined || best.get(first)! < RZ.close) return none;
  const top = best.get(first)!, said = ix.entries, rival = order.slice(1).find((n) => said[n]!.a !== said[first]!.a);
  if (top >= RZ.sure && top - (rival === undefined ? 0 : best.get(rival)!) >= RZ.lead) return { kind: "sure", ids: [said[first]!.id], score: top };
  const ids: string[] = [], answers: (string | null)[] = [];
  for (const n of order) if (best.get(n)! >= RZ.close && !answers.includes(said[n]!.a) && ids.length < RZ.options_max) { ids.push(said[n]!.id); answers.push(said[n]!.a); }
  return { kind: "close", ids, score: top };
}
/** The whole of Zap for one question: the business's own answers, its records at this moment, then the signed pack. */
export function rzAsk(question: string, own: RzIndex, business: RzIndex, pack: RzIndex, now: RzNow): RzAnswer {
  let found: { from: string; ix: RzIndex; m: RzMatch } | null = null; const plain = rzCommon(pack);
  for (const [from, ix] of [["own", own], ["business", business], ["pack", pack]] as const) {
    const m = rzMatch(ix, question, from === "pack" ? null : plain);
    if (m.kind === "sure") { const e = ix.entries.find((x) => x.id === m.ids[0])!; return { kind: e.a !== null ? "sure" : "sign_in", from, id: e.id, q: e.qs[0]!, a: e.a, source: e.source, options: [], next: rzNext(false, now) }; }
    if (m.kind === "close" && (!found || m.score > found.m.score)) found = { from, ix, m };
  }
  const f = found, options = f ? f.m.ids.flatMap((i) => f.ix.entries.filter((e) => e.id === i).map((e) => ({ id: e.id, q: e.qs[0]!, from: f.from }))) : [];
  return { kind: options.length ? "close" : "none", from: null, id: null, q: null, a: null, source: null, options, next: rzNext(!!options.length, now) };
}
/** What the person can do next. Keeping the question for later always works, so there is never a dead end. */
export function rzNext(options: boolean, now: RzNow): string[] { const can: Record<string, boolean> = { options, ai: !!now.ai, tasks: !!now.tasks, keep: true, person: !!now.online }; return RIAN_ZAP.next.steps.filter((s) => can[s]); }

// ---- questions without an answer, and answers used again ----
/** What may leave the device about a question Zap could not answer: only words the public pack already holds, never the rest. */
export const rzMissed = (ix: RzIndex, question: string): string => rzWords(question).filter((w) => ix.seen.has("=" + w) && !RZ_NUMBER.test(w)).slice(0, RIAN_ZAP.missed.words_max).join(" ");
export function rzMissedList(notes: readonly (readonly [string, string, string])[]): { lang: string; words: string; people: number }[] {
  const people = new Map<string, { lang: string; words: string; who: Set<string> }>();
  for (const [lang, words, who] of notes) if (words) { const k = lang + "|" + words, r = people.get(k) ?? { lang, words, who: new Set<string>() }; r.who.add(who); people.set(k, r); }
  const less = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return [...people.values()].filter((r) => r.who.size >= RIAN_ZAP.missed.people_min).map((r) => ({ lang: r.lang, words: r.words, people: r.who.size })).sort((a, b) => b.people - a.people || less(a.lang, b.lang) || less(a.words, b.words));
}
export function rzReuseKey(lang: string, question: string): string | null { const w = rzWords(question); return !w.length || RZ_NUMBER.test(question) || question.includes("@") ? null : lang + "|" + w.join(" "); }
/** Keeps an answer for everyone. isPublic: it stands on open sources only. */
export function rzReusePut(store: RzStore, lang: string, question: string, answer: string, sources: Readonly<Record<string, string>>, isPublic: boolean): boolean {
  const k = rzReuseKey(lang, question); if (k === null || isPublic !== true || !Object.keys(sources).length) return false;
  store.delete(k); store.set(k, { a: answer, sources: { ...sources } });
  while (store.size > RIAN_ZAP.reuse.keep_max) store.delete(store.keys().next().value!);
  return true;
}
export function rzReuseGet(store: RzStore, lang: string, question: string, versions: Readonly<Record<string, string>>): string | null {
  const k = rzReuseKey(lang, question), held = k === null ? undefined : store.get(k); if (!held) return null;
  if (Object.entries(held.sources).some(([n, v]) => versions[n] !== v)) { store.delete(k!); return null; }
  return held.a;
}
// ---- a business's own answers ----
/** after: the id of the answer that was wrong. Nothing changes until someone who may approve says yes. */
export function rzOwnPropose(book: RzOwn[], who: string, question: string, answer: string, day: string, after: string | null = null): RzRes {
  const q = question.trim(), a = answer.trim(), r = RIAN_ZAP.own; if (!rzWords(q).length || !a) return { ok: false, why: "empty" };
  if (Array.from(q).length > r.question_chars || Array.from(a).length > r.answer_chars) return { ok: false, why: "too_long" };
  const id = `own-${book.length + 1}`; book.push({ id, q, a, by: who, day, after, state: "waiting", decided_by: null }); return { ok: true, id };
}
export function rzOwnDecide(book: RzOwn[], who: string, role: string, id: string, yes: boolean): RzRes {
  const row = book.find((r) => r.id === id); if (!(RIAN_ZAP.own.approve as readonly string[]).includes(role)) return { ok: false, why: "role" };
  if (!row || row.state !== "waiting") return { ok: false, why: "not_waiting" };
  row.state = yes ? "live" : "refused"; row.decided_by = who; const same = rzWords(row.q).join(" ");
  if (yes) for (const r of book) if (r !== row && r.state === "live" && rzWords(r.q).join(" ") === same) r.state = "replaced";
  return { ok: true, id };
}
export const rzOwnEntries = (book: readonly RzOwn[]): RzEntry[] => book.filter((r) => r.state === "live").map((r) => ({ id: r.id, qs: [r.q], a: r.a, source: "own" }));

// ---- fixed forms ----
function rzStands(kind: string, value: string, text: string): boolean {
  const v = value.trim(); if (!v) return false;
  if (kind === "number") text += [...text.matchAll(/(?<![0-9.,])[1-9][0-9]{0,2}([,.'\u2019\u00a0\u202f])[0-9]{3}(?:\1[0-9]{3})*(?![0-9]|[.,][0-9])/g)].map((m) => ` ${m[0].replace(/[^0-9]/g, "")} `).join("");   // "28,000", "28.000" and "28 000" all say 28000
  if (kind === "number") return /^[0-9]+(?:\.[0-9]+)?$/.test(v) && new RegExp("(?<![0-9.,])" + v.replace(".", "\\.") + "(?![0-9]|[.,][0-9])").test(text);
  if (kind === "day") return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v) && text.includes(v);
  if (kind === "time") return /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(v) && text.includes(v);
  const have = rzWords(text), want = rzWords(v); return want.length > 0 && have.some((_, i) => want.every((w, j) => have[i + j] === w));
}
export type RzFormKind = keyof typeof RIAN_ZAP.forms.kinds;
/** A field counts only when it stands in what the person said, or comes from a record; an empty one is asked for, never guessed. */
export function rzForm(kind: RzFormKind, offered: Readonly<Record<string, unknown>>, said: string, record: Readonly<Record<string, string>>): { fields: Record<string, { value: string; from: "said" | "record" }>; missing: string[]; ask: string | null } {
  const fields: Record<string, { value: string; from: "said" | "record" }> = {}, missing: string[] = [];
  for (const [name, of] of RIAN_ZAP.forms.kinds[kind]) { const v = offered[name]; if (typeof v === "string" && rzStands(of, v, said)) fields[name] = { value: v.trim(), from: "said" }; else if (record[name]) fields[name] = { value: record[name]!, from: "record" }; else missing.push(name); }
  return { fields, missing, ask: missing[0] ?? null };
}
// ---- ready-made tasks ----
export const rzTasksFor = (trade: string, role: string, canRead: readonly string[]): string[] => RIAN_ZAP.tasks.ready.filter((t) => ((t.trades as readonly string[]).includes("all") || (t.trades as readonly string[]).includes(trade)) && (t.roles as readonly string[]).includes(role) && t.reads.every((r) => canRead.includes(r))).map((t) => t.id);
export function rzTaskSave(saved: RzTask[], plan: keyof typeof RIAN_ZAP.tasks.saved, who: string, title: string, ask: string, shared: boolean): RzRes {
  const most: number | null = RIAN_ZAP.tasks.saved[plan]; if (!title.trim() || !ask.trim()) return { ok: false, why: "empty" };
  if (most !== null && saved.length >= most) return { ok: false, why: "plan_full" };
  if (saved.some((t) => t.by === who && rzWords(t.title).join(" ") === rzWords(title).join(" "))) return { ok: false, why: "same_title" };
  saved.push({ title: title.trim(), ask: ask.trim(), by: who, shared: shared === true }); return { ok: true };
}
export const rzTasksSeen = (saved: readonly RzTask[], who: string): string[] => saved.filter((t) => t.shared || t.by === who).map((t) => t.title);
