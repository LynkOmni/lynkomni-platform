/** LynkRian: LynkOmni's own check of what a person writes in open chat, the port of core/rian_safe.py. Phrases: catalog/rian-safe.v1.json;
 *  cases: contract/vectors/rian-safe.v1.json (python3 tools/rian_safe_vectors.py). On the device, offline; nothing found is written down. */
import { RIAN_SAFE } from "./riansafe.generated.js";

export type RsKind = keyof typeof RIAN_SAFE.acts;
const RS_UNSPACED = /[\u1100-\u11ff\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/, RS_KINDS = Object.keys(RIAN_SAFE.acts) as RsKind[];
const RS_LETTER: Readonly<Record<string, string>> = { "\u0131": "i", "\u0142": "l", "\u0111": "d", "\u00f8": "o", "\u064a": "\u06cc", "\u0649": "\u06cc", "\u0643": "\u06a9" };
/** Small letters without accents or vowel marks, one space between words and at both ends; letters of one shape in Arabic script count as one. */
export function rsFlat(text: string): string {
  const t = text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u05b0-\u05c7\u0610-\u061a\u0640\u064b-\u065f\u0670\u200b-\u200f\u2060\ufeff\u0027\u2019\u02bc\u02bb\u0060]/g, "").replace(/[\u0131\u0142\u0111\u00f8\u064a\u0649\u0643]/g, (c) => RS_LETTER[c]!);
  return " " + t.replace(/[\s\u0021-\u002f\u003a-\u0040\u005b-\u0060\u007b-\u007e\u00a1-\u00bf\u060c\u061b\u061f\u06d4\u0964\u0965\u1361-\u1368\u2010-\u2027\u2030-\u205e\u3000-\u303f\uff01-\uff0f\uff1a-\uff20]+/g, " ").trim() + " ";
}
let rsLook: ReadonlyMap<RsKind, readonly string[]> | null = null;
/** Every phrase as it is looked for: whole words, or anywhere in a script written without spaces. Made at the first message. */
const rsPhrases = (): ReadonlyMap<RsKind, readonly string[]> => (rsLook ??= new Map(RS_KINDS.map((k) => [k, [...new Set(Object.values(RIAN_SAFE.phrases).flatMap((w) => (w[k] as readonly string[]).map((p) => { const f = rsFlat(p); return RS_UNSPACED.test(f) ? f.replace(/ /g, "") : f; })))]])));
/** The kinds found in what a person wrote. */
export function rsFound(text: string): RsKind[] { const t = rsFlat(text), close = t.replace(/ /g, ""), look = rsPhrases(); return RS_KINDS.filter((k) => look.get(k)!.some((p) => (p.startsWith(" ") ? t : close).includes(p))); }
/** What happens to a message: help (never refused), refuse or null. */
export function rsAct(text: string): "help" | "refuse" | null { const a = rsFound(text).map((k) => RIAN_SAFE.acts[k]); return a.includes("help") ? "help" : a.length ? "refuse" : null; }
/** "tax" when a question is about tax, in the chat's language or in English; otherwise null. */
export function rsTopic(text: string, lang: string): "tax" | null {
  const t = rsFlat(text), close = t.replace(/ /g, ""), of = RIAN_SAFE.topics.tax as Readonly<Record<string, readonly string[]>>;
  return [...(of[lang] ?? []), ...of.en!].some((w) => { const f = rsFlat(w.replace(/\*$/, "")); return RS_UNSPACED.test(f) ? close.includes(f.replace(/ /g, "")) : t.includes(w.endsWith("*") ? f.slice(0, -1) : f); }) ? "tax" : null;
}
