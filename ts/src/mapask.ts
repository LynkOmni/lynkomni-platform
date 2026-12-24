/** A typed question about the map (MAP; catalog/assist.v1.json map_ask and map_area_draft): what a person's own words name. It reads
 *  only places, ways of travelling, a clock time, lengths and amounts, in the words and units of the person's language, and never
 *  guesses the rest: what it did not find stays empty, and the answer names the places it used. The question is never kept. */
import { mpFold } from "./maplive.js";

export interface MqHow { locale: string; modes: readonly (readonly [string, string])[]; name: (text: string) => string | null }
export interface MqRead { places: string[]; mode: string | null; clock_min: number | null; m: number | null; s: number | null; numbers: number[] }
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
/** Digits of any writing as 0 to 9. */
export const mqDigits = (s: string): string => s.replace(/\p{Nd}/gu, (d) => { const c = d.codePointAt(0)!; let z = c; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && c - z < 9) z--; return c < 128 ? d : String((c - z) % 10); });

/** How a unit is written in a language: the short, the long and the narrow way, without its number. */
function mqUnit(locale: string, unit: string): string[] {
  const out = new Set<string>();
  for (const unitDisplay of ["short", "long", "narrow"] as const) for (const n of [1, 2, 5]) for (const p of new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay }).formatToParts(n)) if (p.type === "unit") out.add(mqClean(p.value));
  return [...out].filter(Boolean);
}
const mqClean = (s: string): string => s.normalize("NFKC").toLowerCase().replace(/[\s.\u200e\u200f\u061c]+/g, "");
const mqMarks = (locale: string): string[][] => [9, 15].map((h) => new Intl.DateTimeFormat(locale, { hour: "numeric", hour12: true, timeZone: "UTC" }).formatToParts(new Date(Date.UTC(2026, 0, 1, h))).filter((p) => p.type === "dayPeriod").map((p) => mqClean(p.value)));

export function mqRead(text: string, how: MqHow): MqRead {
  const out: MqRead = { places: [], mode: null, clock_min: null, m: null, s: null, numbers: [] }, t = mqDigits(text.normalize("NFKC")).slice(0, 300);
  // numbers first: a clock time, a length, a time, and what is left is a plain number
  const clock = /(?<![\d.,])([01]?\d|2[0-3]):([0-5]\d)(?!\d)/.exec(t), marks = mqMarks(how.locale); let rest = t;
  if (clock) {
    let h = Number(clock[1]); const near = mqClean(t.slice(Math.max(0, clock.index - 8), clock.index) + t.slice(clock.index + clock[0].length, clock.index + clock[0].length + 8)); if (h < 12 && h > 0 && [...marks[1]!, "pm"].some((x) => x && near.includes(x))) h += 12; else if (h === 12 && [...marks[0]!, "am"].some((x) => x && near.includes(x))) h = 0;
    out.clock_min = h * 60 + Number(clock[2]); rest = t.replace(clock[0], " ");
  }
  const units: readonly (readonly [string, number, "m" | "s"])[] = [["kilometer", 1000, "m"], ["meter", 1, "m"], ["mile", 1609, "m"], ["minute", 60, "s"], ["hour", 3600, "s"]], signs = units.flatMap(([u, by, to]) => [...new Set([...mqUnit(how.locale, u), ...mqUnit("en", u)])].map((w) => ({ w, by, to }))).sort((a, b) => b.w.length - a.w.length);
  for (const m of rest.matchAll(/(?<![\d.,])(\d{1,7})(?:[.,](\d{1,2}))?(?![\d])/g)) {
    const n = Number(`${m[1]}.${m[2] ?? 0}`), after = mqClean(rest.slice(m.index + m[0].length, m.index + m[0].length + 16)), before = mqClean(rest.slice(Math.max(0, m.index - 12), m.index)), whole = after.match(/^[\p{L}\p{M}]+/u)?.[0] ?? "";
    const got = signs.find((x) => (NO_SPACES.test(x.w) || x.w.length > 3 ? after.startsWith(x.w) : whole === x.w || rest.slice(m.index + m[0].length).normalize("NFKC").trimStart().toLowerCase().split(/[\s,;?!]+/)[0]!.replace(/\.$/, "") === x.w)) ?? signs.find((x) => x.w.length > 3 && before.endsWith(x.w));
    if (!got) { if (Number.isInteger(n)) out.numbers.push(n); } else if (got.to === "m" && out.m === null) out.m = Math.round(n * got.by); else if (got.to === "s") out.s = (out.s ?? 0) + Math.round(n * got.by);
  }
  // places, the longest name first, each once, in the order the person wrote them
  const words = [...t.matchAll(/[\p{L}\p{M}\p{N}'’ʻ-]+/gu)].map((m) => ({ w: m[0], at: m.index, end: m.index + m[0].length })), used: [number, number][] = [], hits: { name: string; at: number }[] = [], free = (a: number, b: number): boolean => !used.some(([x, y]) => a < y && b > x), put = (name: string, a: number, b: number): void => { used.push([a, b]); if (!hits.some((h) => h.name === name)) hits.push({ name, at: a }); };
  for (let n = 4; n > 0; n--) for (let i = 0; i + n <= words.length; i++) {
    const a = words[i]!.at, b = words[i + n - 1]!.end, raw = t.slice(a, b); if (!free(a, b) || !/\p{L}/u.test(raw)) continue;
    if (/^\p{Ll}/u.test(raw) && mpFold(raw).length < 5) continue;                       // "to" and "nice" are words before they are towns
    if (i === 0 && n === 1 && words.length > 2 && raw.length < 4 && !NO_SPACES.test(raw)) continue;
    const hit = how.name(raw); if (hit) put(hit, a, b);
  }
  for (const w of words) if (NO_SPACES.test(w.w)) for (let n = Math.min(12, w.w.length); n > 1; n--) for (let i = 0; i + n <= w.w.length; i++) if (free(w.at + i, w.at + i + n)) { const hit = how.name(w.w.slice(i, i + n)); if (hit) put(hit, w.at + i, w.at + i + n); }
  out.places = hits.sort((a, b) => a.at - b.at).map((h) => h.name);
  const f = ` ${mpFold(t)} `; out.mode = how.modes.find(([, w]) => { const k = mpFold(w); return k && (NO_SPACES.test(w) ? f.includes(k) : f.includes(` ${k.length > 5 ? k.slice(0, -1) : k}`)); })?.[0] ?? null;
  return out;
}
