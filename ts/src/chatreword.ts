// Making an answer shorter or friendlier (catalog/service.v1.json contact_centre.reword; core/reword.py is the same): a suggestion counts only when
// every number, amount, name, address and blank of the person's own words stands in it, and none is new.
import { SERVICE } from "./service.generated.js";

export type RwHow = "shorter" | "friendlier";
export const CC_REWORD = SERVICE.contact_centre.reword;
const RW_LINK = /\S+@\S+|\S+:\/\/\S+|www\.\S+/giu, RW_NUM = /[A-Za-z]*\d[A-Za-z\d]*(?:[.,:/-][A-Za-z\d]+)*/gu, RW_AFTER = /(?<![A-Za-z\d.,:/-])(\d+(?:[.,:/-]\d+)*)[ \u00a0\u202f](\p{L}+)/gu;
const RW_BLANK = /\{[^{}]*\}|\[[^[\]]*\]/gu, RW_WORD = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu, RW_START = /(?:^|[.!?…:;\n"“”«»(¿¡。！？।؟]|(?:^|\n)\s*[-*•–—])\s*$/u;
const rwDigits = (t: string): string => t.replace(/\p{Nd}/gu, (c) => { let p = c.codePointAt(0)!, n = 0; if (p < 128) return c; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(p - 1))) { p--; n++; } return String(n); });
const rwAll = (r: RegExp, t: string): string[] => [...t.matchAll(r)].map((m) => m[0]), rwLow = (t: string): string => t.toLowerCase(), rwLen = (t: string): number => [...t].length;
const rwSame = (a: readonly string[], b: readonly string[]): boolean => { const x = new Set(a), y = new Set(b); return x.size === y.size && [...x].every((v) => y.has(v)); };
const rwWithin = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => [...a].every((v) => b.has(v));
function rwCapitals(t: string): Set<string> {
  const out = new Set<string>();
  for (const m of t.matchAll(RW_WORD)) {
    const [first, ...rest] = [...m[0]], more = rest.join(""), w = rwLow(m[0]);
    if (!rest.length || /^I['’]/u.test(m[0]) || (CC_REWORD.polite_capitals as readonly string[]).includes(w)) continue;
    if (more !== rwLow(more) || (first !== rwLow(first!) && !RW_START.test(t.slice(0, m.index)))) out.add(w);
  }
  return out;
}
/** The word behind a number stays with it: 2 days never becomes 2 weeks, nor 3 working days 3 days. A-1042 is a name and counts nothing. */
function rwUnits(a: string, b: string): boolean {
  const had = new Map<string, Set<string>>(), words = new Set(rwAll(RW_WORD, a).map(rwLow)); for (const m of a.matchAll(RW_AFTER)) had.set(m[1]!, (had.get(m[1]!) ?? new Set()).add(rwLow(m[2]!)));
  return [...b.matchAll(RW_AFTER)].every((m) => { const w = rwLow(m[2]!), h = had.get(m[1]!); return h ? h.has(w) || (words.has(w) && [...h].every((x) => rwLen(x) < 4)) : words.has(w); });
}
/** Why the new words may not stand for the old ones, or "" when everything that counts is still there and nothing was added. */
export function rwKept(was: string, now: string, how: RwHow, lang = "en", names: readonly string[] = []): string {
  const o = rwDigits(was).trim(), n = rwDigits(now).trim(); if (!n) return "empty"; if (n === o) return "same";
  if ((how === "shorter" ? rwLen(n) >= rwLen(o) : rwLen(n) > rwLen(o) * CC_REWORD.friendlier_times + CC_REWORD.friendlier_more) || rwLen(n) > CC_REWORD.most_chars) return "long";
  const links = (t: string): string[] => rwAll(RW_LINK, t).map((x) => x.replace(/[.,;:!?)»”"']+$/u, "")), money = (t: string): string[] => rwAll(/[\p{Sc}%٪]/gu, t);
  if (!rwSame(links(o), links(n))) return "links"; if (!rwSame(rwAll(RW_BLANK, o), rwAll(RW_BLANK, n))) return "blanks";
  const a = o.replace(RW_LINK, " "), b = n.replace(RW_LINK, " "), words = new Set(rwAll(RW_WORD, b).map(rwLow));
  if (!rwSame(rwAll(RW_NUM, a), rwAll(RW_NUM, b)) || !rwSame(money(a), money(b)) || !rwUnits(a, b)) return "numbers";
  if (names.some((x) => x && rwLow(a).includes(rwLow(x)) !== rwLow(b).includes(rwLow(x)))) return "names";
  if (!(CC_REWORD.noun_capitals as readonly string[]).includes(lang.split("-")[0]!) && (!rwWithin(rwCapitals(a), words) || !rwWithin(rwCapitals(b), new Set(rwAll(RW_WORD, a).map(rwLow))))) return "names";
  return "";
}
/** Whether these words can be made shorter or friendlier at all. */
export const rwFits = (text: string): boolean => { const n = rwLen(text.trim()); return n >= CC_REWORD.least_chars && n <= CC_REWORD.most_chars; };
