/** Exact in every language (CHAT improvements 27 to 30): after a translation, every number, amount, dose, date and address is read out of
 *  both texts and compared. What is not surely the same is asked, never guessed, and the original is always one tap away. Digits of
 *  every script, both ways of writing thousands and decimals, and the Ethiopian and Islamic calendars are understood. No words are
 *  translated here: services/translation.py does that on LynkOmni's own servers. */
import { CHAT_WORLD } from "./chatworld.generated.js";

const EX_UNITS = CHAT_WORLD.exact.unit_groups as readonly (readonly string[])[];
export interface ExactValue { kind: "number" | "date"; value: string; unit: string }
const exDigits = (s: string): string => s.replace(/\p{Nd}/gu, (c) => { const p = c.codePointAt(0)!, low = p & 15; return String(/\p{Nd}/u.test(String.fromCodePoint(p - low)) ? low : low - 6); }).replace(/٫/g, ".").replace(/٬/g, ",");
/** 1,250.50 and 1.250,50 and 1 250,50 are the same number; 1.250 alone could be two numbers, so it stays unsure (null). */
export function exNumber(raw: string): string | null {
  const s = raw.replace(/[\s\u00a0\u202f']/g, ""), d = s.lastIndexOf("."), c = s.lastIndexOf(",");
  const plain = (whole: string, part: string): string => { const w = whole.replace(/^0+(?=\d)/, "") || "0", p = part.replace(/0+$/, ""); return p ? `${w}.${p}` : w; };
  if (d >= 0 && c >= 0) { const dec = Math.max(d, c); return plain(s.slice(0, dec).replace(/[.,]/g, ""), s.slice(dec + 1)); }
  const at = Math.max(d, c); if (at < 0) return plain(s, "");
  const parts = s.split(/[.,]/); if (parts.length > 2) return parts.slice(1).every((p) => p.length === 3) ? plain(parts.join(""), "") : null;
  return parts[1]!.length === 3 && parts[0] !== "0" ? null : plain(parts[0]!, parts[1]!);
}
/** Month names of a language in the calendars its people use, longest first. */
const EX_MONTHS = new Map<string, { name: string; cal: string; month: number }[]>();
function exMonths(lang: string): { name: string; cal: string; month: number }[] {
  const had = EX_MONTHS.get(lang); if (had) return had; const out: { name: string; cal: string; month: number }[] = [];
  for (const cal of ["gregory", ...(lang.startsWith("am") ? ["ethiopic"] : []), ...(lang.startsWith("ar") ? ["islamic-umalqura"] : [])]) for (const style of ["long", "short"] as const) {
    const f = new Intl.DateTimeFormat(`${lang}-u-ca-${cal}-nu-latn`, { month: style, timeZone: "UTC" }), num = new Intl.DateTimeFormat(`en-u-ca-${cal}-nu-latn`, { month: "numeric", timeZone: "UTC" });
    for (let i = 0; i < 24; i++) { const t = Date.UTC(2026, 0, 3 + i * 15), name = f.format(t).toLowerCase().replace(/\.$/, "").trim(), month = Number(num.format(t)); if (name.length > 1 && !/^\d/.test(name) && !out.some((x) => x.name === name && x.cal === cal)) out.push({ name, cal, month }); }
  }
  if (lang.startsWith("ar")) ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"].forEach((name, i) => out.push({ name, cal: "gregory", month: i + 1 }));
  out.sort((a, b) => b.name.length - a.name.length); EX_MONTHS.set(lang, out); return out;
}
/** A day of another calendar as the everyday YYYY-MM-DD, found by looking, so no rule of the calendar is guessed. */
function exDay(cal: string, y: number, m: number, d: number): string | null {
  if (cal === "gregory") { const t = Date.UTC(y, m - 1, d), x = new Date(t); return x.getUTCDate() === d && x.getUTCMonth() === m - 1 ? x.toISOString().slice(0, 10) : null; }
  const f = new Intl.DateTimeFormat(`en-u-ca-${cal}-nu-latn`, { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" });
  const from = cal === "ethiopic" ? Date.UTC(y + 7, 8, 1) : Date.UTC(622 + Math.floor((y - 1) * 0.970229), 0, 1);
  for (let i = -40; i < 800; i++) { const t = from + i * 86_400_000, p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value])); if (Number(p["day"]) === d && Number(p["month"]) === m && Number((p["year"] ?? p["relatedYear"] ?? "0").replace(/\D/g, "")) === y) return new Date(t).toISOString().slice(0, 10); }
  return null;
}
/** Every date and number of a text, with its unit, in reading order; sure is false when one of them could mean two things. */
export function exactIn(text: string, lang: string): { values: ExactValue[]; sure: boolean } {
  let s = exDigits(text.replace(/(\p{Nd})[\u00a0\u202f](?=\p{Nd}{3}(?!\p{Nd}))/gu, "$1").normalize("NFKC")).toLowerCase();   // 1 250,50 with the joining space languages like French use is one number
  const values: ExactValue[] = []; let sure = true;
  const date = (v: string | null): string => { if (v) values.push({ kind: "date", value: v, unit: "" }); else sure = false; return " "; };
  s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_m, y: string, m: string, d: string) => date(exDay("gregory", Number(y), Number(m), Number(d))));
  for (const mo of exMonths(lang)) {
    const n = mo.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    s = s.replace(new RegExp(`(\\d{1,2})(?:er|º|\\.)?[\\s,]*(?:de\\s+|من\\s+)?${n}\\.?[\\s,]*(?:de\\s+|عام\\s+)?(\\d{4})(?:\\s*(?:هـ|م(?![\\p{L}])))?`, "gu"), (_m, d: string, y: string) => date(exDay(mo.cal, Number(y), mo.month, Number(d))));
    s = s.replace(new RegExp(`${n}\\.?\\s*(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*ቀን)?[\\s,፣]+(\\d{4})`, "gu"), (_m, d: string, y: string) => date(exDay(mo.cal, Number(y), mo.month, Number(d))));
  }
  s = s.replace(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g, (_m, a: string, b: string, y: string) => { const x = Number(a), z = Number(b); return x === z || x > 12 ? date(exDay("gregory", Number(y), z, x)) : z > 12 ? date(exDay("gregory", Number(y), x, z)) : date(null); });
  s.replace(/\d[\d.,\u00a0\u202f']*\d|\d/g, (raw, i: number) => {
    const v = exNumber(raw); if (v === null) sure = false; const after = s.slice(i + raw.length).trimStart();
    const unit = EX_UNITS.find((g) => g.some((u) => after.startsWith(u) && !/^[\p{L}\p{M}]/u.test(after.slice(u.length))))?.[0] ?? ""; values.push({ kind: "number", value: v ?? raw, unit }); return raw;
  });
  return { values, sure };
}
export type ExactAnswer = { ok: true } | { ok: false; ask: { value: string; unit: string; kind: "number" | "date" | "unsure" | "kept" }[] };
/** Is the translation exact? Every value of the original must be there once, with its unit, and nothing may be added; kept words (names,
 *  addresses, product names) must stand unchanged. Anything else becomes a question to the writer. */
export function checkMeaning(original: string, from: string, translated: string, to: string, kept: readonly string[] = []): ExactAnswer {
  let a0 = original, b0 = translated; const ask: { value: string; unit: string; kind: "number" | "date" | "unsure" | "kept" }[] = [];
  for (const k of [...kept].sort((x, y) => y.length - x.length)) if (a0.includes(k)) { if (!b0.includes(k)) ask.push({ value: k, unit: "", kind: "kept" }); a0 = a0.split(k).join(" "); b0 = b0.split(k).join(" "); }
  const a = exactIn(a0, from), b = exactIn(b0, to), key = (v: ExactValue): string => `${v.kind}|${v.value}|${v.unit}`, left = b.values.map(key);
  if (!a.sure || !b.sure) ask.push({ value: "", unit: "", kind: "unsure" });
  for (const v of a.values) { const i = left.indexOf(key(v)); if (i < 0) ask.push({ value: v.value, unit: v.unit, kind: v.kind }); else left.splice(i, 1); }
  for (const x of left) { const [kind, value, unit] = x.split("|") as ["number" | "date", string, string]; ask.push({ value, unit, kind }); }
  return ask.length ? { ok: false, ask } : { ok: true };
}
/** The business's own words: each is left as it is, or always translated the way the business wrote it, never the engine's guess. */
export function keepWords(text: string, words: readonly { word: string; to: Record<string, string> }[], lang: string): { word: string; shown: string }[] { return words.filter((w) => text.includes(w.word)).map((w) => ({ word: w.word, shown: w.to[lang] ?? w.word })); }
/** An amount in the reader's own way of writing, with the original beside it; another currency only with its rate, a fraction of whole numbers. */
export function moneyFor(minor: number, currency: string, lang: string, other: { currency: string; num: number; den: number } | null = null): { original: string; about: string | null } {
  const show = (m: number, c: string): string => { const f = new Intl.NumberFormat(lang, { style: "currency", currency: c }), d = f.resolvedOptions().maximumFractionDigits ?? 2; return f.format(`${m}e-${d}` as unknown as number); };
  return { original: show(minor, currency), about: other && other.currency !== currency ? show(Math.round((minor * other.num) / other.den), other.currency) : null };
}
