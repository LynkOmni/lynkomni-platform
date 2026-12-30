/** LynkRian Zap's search: the ready answer that surely fits a question, at most three close ones, or none rather than a wrong one. In every page
 *  with an Ask box. The port of core/rian_zap.py words, index, common and match; the rest of Zap is ts/src/rianzap.ts. */
import { RIAN_FIND } from "./rianfind.generated.js";

const RZ = RIAN_FIND, RZ_LETTER = /[\p{L}\p{M}\p{N}]/u;
export const RZ_NUMBER = /\p{N}/u;
const RZ_UNSPACED = [[0x0e00, 0x0eff], [0x1000, 0x109f], [0x1780, 0x17ff], [0x3040, 0x30ff], [0x3400, 0x9fff]] as const;
export interface RzEntry { id: string; qs: readonly string[]; a: string | null; source: string }
export interface RzIndex { entries: readonly RzEntry[]; rows: { n: number; marks: Map<string, number>; names: Set<string>; ready: string }[]; seen: Map<string, number>; size: number; /** The words of each answer, when they help to find the choices. */ told: Map<string, number>[] | null; known: Map<string, number> }
export interface RzMatch { kind: "sure" | "close" | "none"; ids: string[]; score: number }

// ---- finding the answer ----
/** The words of a text in any script, in small letters; a run written without spaces gives its pairs of letters. A name or a number glued to
 *  such a run is a word of its own. */
const RZ_OTHER = "\\u0370-\\u0482\\u048a-\\u058f\\u05d0-\\u05ea\\u0620-\\u064a\\u0671-\\u06d3\\u0900-\\u1cff\\uac00-\\ud7af";
/** LynkPOS에서, በLynkPOS: a name with an ending or a small word of another script glued to it. */
const RZ_MIXED = new RegExp(`(?<=[A-Za-z0-9])(?=[${RZ_OTHER}])|(?<=[${RZ_OTHER}])(?=[A-Za-z])`, "g");
export const rzUnspaced = (c: string): boolean => RZ_UNSPACED.some(([a, b]) => a <= c.codePointAt(0)! && c.codePointAt(0)! <= b);
export function rzWords(text: string): string[] {
  const out: string[] = []; let held: string[] = [], glued = false;
  for (const c of [...Array.from(text.replace(RZ_MIXED, " ")), " "]) {
    const letter = RZ_LETTER.test(c), mark = /\p{M}/u.test(c), here = rzUnspaced(c);
    if (held.length && (!letter || !mark && here !== glued)) {
      if (!glued) out.push(held.join("")); else if (held.length === 1) out.push(held[0]!); else for (let i = 0; i + 1 < held.length; i++) out.push(held[i]! + held[i + 1]!);
      held = [];
    }
    if (letter) { glued = held.length && mark ? glued : here; held.push(...Array.from(c.toLowerCase())); }
  }
  return out;
}
/** A letter of Korean or Ethiopic (Amharic) writing holds a consonant and its vowel. */
const RZ_SYLLABLE = /[\uac00-\ud7a3\u1200-\u135f]/;
const RZ_DENSE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3\u1200-\u135f]/;
function rzMarks(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const w of rzWords(text)) {
    out.set("=" + w, RZ.word_counts); const edge = Array.from("^" + w + "$");
    for (let i = 0; i + 2 < edge.length; i++) { const k = edge.slice(i, i + 3).join(""); if (!out.has(k)) out.set(k, 1); }
    if (RZ_SYLLABLE.test(w)) {   // a letter that is a whole syllable: pieces of two, whatever its vowel in Amharic
      const bare = edge.map((c) => { const n = c.codePointAt(0)!; return n >= 0x1200 && n <= 0x135f ? String.fromCodePoint(n & ~7) : c; });
      for (let i = 0; i + 1 < bare.length; i++) { const k = "~" + bare[i]! + bare[i + 1]!; if (!out.has(k)) out.set(k, 1); }
    }
  }
  return out;
}
export const rzNames = (text: string): Set<string> => new Set(rzWords(text).filter((w) => w.startsWith("lynk") && Array.from(w).length > 4 && w !== "lynkomni"));
/** read: the words of the answers help to find the choices too (the signed help pack). */
export function rzIndex(entries: readonly RzEntry[], read = false): RzIndex {
  const rows: RzIndex["rows"] = [], seen = new Map<string, number>();
  entries.forEach((e, n) => { for (const q of e.qs) { const marks = rzMarks(q); rows.push({ n, marks, names: rzNames(q), ready: q }); for (const k of marks.keys()) seen.set(k, (seen.get(k) ?? 0) + 1); } });
  const told = read ? entries.map((e) => rzMarks(e.a ?? "")) : null, known = new Map<string, number>(); for (const m of told ?? []) for (const k of m.keys()) known.set(k, (known.get(k) ?? 0) + 1);
  return { entries, rows, seen, size: rows.length, told, known };
}
const rzBits = (n: number): number => (n < 1 ? 0 : 32 - Math.clz32(n));
/** The words so many ready questions share that they tell nothing apart (how, much, is). */
export const rzCommon = (ix: RzIndex): Set<string> => new Set([...ix.seen].filter(([k, n]) => k[0] === "=" && n >= RZ.common_rows && !k.startsWith("=lynk") && !RZ_NUMBER.test(k)).map(([k]) => k.slice(1)));
export function rzSame(x: string, y: string): boolean {
  if (x === y) return true; const [a, b] = [Array.from(x), Array.from(y)].sort((p, q) => p.length - q.length) as [string[], string[]];
  return !RZ_NUMBER.test(b.join("")) && a.length >= RZ.same_word_min && b.length - a.length <= RZ.same_word_ending && b.join("").startsWith(a.join(""));
}
/** Whether every telling word on either side stands on the other. plain: the common words, or null to compare numbers only. */
function rzTelling(question: string, ready: string, plain: ReadonlySet<string> | null): boolean {
  const a = rzWords(question), b = rzWords(ready), all = (one: string[], other: string[]): boolean => one.every((w) => !(RZ_NUMBER.test(w) || plain !== null && !plain.has(w)) || other.some((x) => rzSame(w, x)));
  return all(a, b) && all(b, a);
}
/** Whether a telling word of the question stands nowhere in the ready one. */
function rzMissing(question: string, ready: string, usual: ReadonlySet<string>): boolean { const has = rzWords(ready); return rzWords(question).some((w) => (Array.from(w).length > 1 || RZ_NUMBER.test(w)) && !usual.has(w) && !has.some((x) => rzSame(w, x))); }
/** plain: rzCommon() of the pack, for a business's own answers and records, where every telling word must match. */
export function rzMatch(ix: RzIndex, question: string, plain: ReadonlySet<string> | null = null): RzMatch {
  const asked = rzMarks(Array.from(question).slice(0, RZ.question_chars).join("")), none: RzMatch = { kind: "none", ids: [], score: 0 };
  if (!asked.size || !ix.size) return none;
  const weight = (k: string, c: number): number => c * rzBits(Math.floor(ix.size / (ix.seen.get(k) ?? 1)));
  let whole = 0; for (const [k, c] of asked) whole += weight(k, c);
  const names = rzNames(question), usual = rzCommon(ix), brand = !!ix.told && !rzWords(question).some((w) => w.startsWith("lynk")), best = new Map<number, number>();
  for (const r of ix.rows) {
    let both = 0, its = 0; for (const [k, c] of asked) if (r.marks.has(k)) both += weight(k, c); for (const [k, c] of r.marks) its += weight(k, c);
    let score = Math.floor((2 * Math.floor(10000 * both / whole) + Math.floor(10000 * both / its)) / 3);
    if (r.names.size !== names.size || [...r.names].some((x) => !names.has(x)) || score >= RZ.sure && !rzTelling(question, r.ready, plain) || score >= RZ.sure && score < RZ.sure_missing && rzMissing(question, r.ready, usual)) score = Math.min(score, RZ.sure - 1);
    if (brand && score < RZ.sure && rzWords(r.ready).includes("lynkomni") && new Set(rzWords(r.ready)).size <= RZ.brand_words && rzMissing(question, r.ready, usual)) continue;   // "Tell me a joke" is no "Tell me about LynkOmni"
    if (score > (best.get(r.n) ?? 0)) best.set(r.n, score);
  }
  let order = [...best.keys()].sort((a, b) => best.get(b)! - best.get(a)! || a - b); const said = ix.entries, first = order[0]; if (first === undefined) return none;
  const top = best.get(first)!, rival = order.slice(1).find((n) => said[n]!.a !== said[first]!.a), next = rival === undefined ? 0 : best.get(rival)!;
  if (top >= RZ.sure && (top - next >= RZ.lead || top === 10000 && next < 10000)) return { kind: "sure", ids: [said[first]!.id], score: top };
  let offer = best, least: number = RZ.close;
  if (ix.told) {   // which answers speak of what was asked
    let every = 0; const tells = [...asked].map(([k, c]) => { const v = c * rzBits(Math.floor(said.length / (ix.known.get(k) ?? 1))); every += v; return [k, v] as const; });
    offer = new Map([...best].map(([n, v]) => { let has = 0; for (const [k, t] of tells) if (ix.told![n]!.has(k)) has += t; return [n, v + Math.floor(Math.floor(10000 * has / every) * RZ.answer_share / 100)]; }));
    least = RZ_DENSE.test(question) ? RZ.close_read_syllables : RZ.close_read; order = [...offer.keys()].sort((a, b) => offer.get(b)! - offer.get(a)! || a - b);
  }
  if (offer.get(order[0]!)! < least) return none;
  const ids: string[] = [], answers: (string | null)[] = [];
  for (const n of order) if (offer.get(n)! >= least && !answers.includes(said[n]!.a) && ids.length < RZ.options_max) { ids.push(said[n]!.id); answers.push(said[n]!.a); }
  return { kind: "close", ids, score: best.get(order[0]!)! };
}
