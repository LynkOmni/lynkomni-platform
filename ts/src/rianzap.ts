/** LynkRian Zap: the port of core/rian_zap.py. Ready answers on every device, offline and with no AI: sure (the answer), close (at most
 *  three to choose from) or none, never without a next step. Whole numbers only, so every device decides the same. Rules:
 *  catalog/rian-zap.v1.json; cases: contract/vectors/rian-zap.v1.json (python3 tools/rian_zap_vectors.py). */
import { RIAN_ZAP } from "./rianzap.generated.js";

import { rzWords, rzCommon, rzMatch, rzNames, RZ_NUMBER } from "./rianfind.js";
import type { RzEntry, RzIndex, RzMatch } from "./rianfind.js";

export interface RzNow { ai?: boolean; online?: boolean; tasks?: boolean }
export interface RzAnswer { kind: "sure" | "sign_in" | "close" | "none"; from: string | null; id: string | null; q: string | null; a: string | null; source: string | null; options: { id: string; q: string; from: string }[]; next: string[] }
export type RzRes = { ok: true; id?: string } | { ok: false; why: string };
export interface RzOwn { id: string; q: string; a: string; by: string; day: string; after: string | null; state: "waiting" | "live" | "refused" | "replaced"; decided_by: string | null }
export type RzStore = Map<string, { a: string; sources: Record<string, string> }>;
export interface RzTask { title: string; ask: string; by: string; shared: boolean }
/** [the ready question, which way of asking it, how near in hundredths of a percent], from the small free model on the shop's own computer. */
export type RzNear = readonly (readonly [string, number, number])[];
/** The ready questions nearest in meaning, for a question Zap itself found nothing for: only ever a choice to pick from, never an answer. */
export function rzMeant(ix: RzIndex, question: string, near: RzNear): string[] {
  const names = rzNames(question), best = new Map<number, number>(), at = new Map(ix.entries.map((e, n) => [e.id, n]));
  for (const [who, way, score] of near) {
    const n = at.get(who), q = n === undefined || !Number.isInteger(way) || way < 0 ? undefined : ix.entries[n]!.qs[way]; if (n === undefined || q === undefined || !Number.isInteger(score) || score < RIAN_ZAP.match.meaning) continue;
    const own = rzNames(q); if (own.size === names.size && [...own].every((x) => names.has(x))) best.set(n, Math.max(best.get(n) ?? 0, score));   // another product's name is never the same question
  }
  const ids: string[] = [], answers: (string | null)[] = [];
  for (const n of [...best.keys()].sort((a, b) => best.get(b)! - best.get(a)! || a - b)) { const e = ix.entries[n]!; if (!answers.includes(e.a) && ids.length < RIAN_ZAP.match.options_max) { ids.push(e.id); answers.push(e.a); } }
  return ids;
}
/** The whole of Zap for one question: the business's own answers, its records at this moment, then the signed pack. */
export function rzAsk(question: string, own: RzIndex, business: RzIndex, pack: RzIndex, now: RzNow, near: RzNear = []): RzAnswer {
  let found: { from: string; ix: RzIndex; m: RzMatch } | null = null; const plain = rzCommon(pack);
  for (const [from, ix] of [["own", own], ["business", business], ["pack", pack]] as const) {
    const m = rzMatch(ix, question, from === "pack" ? null : plain);
    if (m.kind === "sure") { const e = ix.entries.find((x) => x.id === m.ids[0])!; return { kind: e.a !== null ? "sure" : "sign_in", from, id: e.id, q: e.qs[0]!, a: e.a, source: e.source, options: [], next: rzNext(false, now) }; }
    if (m.kind === "close" && m.score >= RIAN_ZAP.match[now.ai ? "close_with_ai" : "close"] && (!found || m.score > found.m.score)) found = { from, ix, m };
  }
  const f = found ?? { from: "pack", ix: pack, m: { ids: rzMeant(pack, question, near) } };   // the meaning finder only fills the place Zap leaves empty
  const options = f.m.ids.flatMap((i) => f.ix.entries.filter((e) => e.id === i).map((e) => ({ id: e.id, q: e.qs[0]!, from: f.from })));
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
  if (kind === "number") return /^[0-9]+(?:\.[0-9]+)?$/.test(v) && new RegExp("(?<![0-9.,])" + v.split(".").join("[.]") + "(?![0-9]|[.,][0-9])").test(text);
  if (kind === "day") return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v) && text.includes(v);
  if (kind === "time") return /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(v) && text.includes(v);
  const have = rzWords(text), want = rzWords(v); return want.length > 0 && have.some((_, i) => want.every((w, j) => have[i + j] === w));
}
export type RzFormKind = keyof typeof RIAN_ZAP.forms.kinds;
/** A field counts only when it stands in what the person said, or comes from a record; an empty one is asked for, never guessed. */
export function rzForm(kind: RzFormKind, offered: Readonly<Record<string, unknown>>, said: string, record: Readonly<Record<string, string>>): { fields: Record<string, { value: string; from: "said" | "record" }>; missing: string[]; ask: string | null } {
  const fields: Record<string, { value: string; from: "said" | "record" }> = {}, missing: string[] = [];
  for (const [name, of] of Object.entries(RIAN_ZAP.forms.kinds[kind])) { const v = offered[name]; if (typeof v === "string" && rzStands(of, v, said)) fields[name] = { value: v.trim(), from: "said" }; else if (record[name]) fields[name] = { value: record[name]!, from: "record" }; else missing.push(name); }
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
