/** Old figures from the tool a business used before: places in search, or how often a word is searched, day by day. Read on the device from
 *  one line for each figure, or from one column for each day. Every figure is joined, a repeat, empty, or left out with its reason. When
 *  the days can be read in two ways the person is asked; nothing is guessed. Two tools that disagree are both kept. */
import { asciiDigits } from "./codefield.js";
import { QUERY_REG } from "./query.generated.js";
import { qePath } from "./queryname.js";
import { qfNumber, qyLines } from "./queryfile.js";
import { qyFault, qyNorm, qyRound } from "./querywords.js";

export type QyHistKind = "place" | "searches" | "visits";
export type QyDayOrder = "dmy" | "mdy";
/** A place is kept in tenths: 12.4 is 124. */
export interface QyHistRow { word: string; country: string; day: string; value: number }
export interface QyHist { tool: string; kind: QyHistKind; rows: QyHistRow[]; /** The whole list in the cloud, when only its most used words are here. */ all?: QyHistAll }
export interface QyHistAll { rows: number; words: number; first: string; last: string }
/** A list as it travels and is kept: each word once with its first day, then days since and value in turn (services/query_start.py trail). */
export interface QyHistSmall { tool: string; kind: QyHistKind; rows: number; words: number; first: string; last: string; list: [word: string, country: string, day: string, points: number[]][] }
const qhDay = (d: string): number => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
export const qyHistAll = (h: QyHist): QyHistAll => { if (h.all) return h.all; let first = h.rows[0]!.day, last = first; const w = new Set<string>(); for (const r of h.rows) { if (r.day < first) first = r.day; if (r.day > last) last = r.day; w.add(r.word); } return { rows: h.rows.length, words: w.size, first, last }; };
export function qyOpenHist(h: QyHistSmall): QyHist {
  const rows: QyHistRow[] = []; let words = 0, was = ""; for (const [word, country, day, p] of h.list) { if (word !== was) { words++; was = word; } const d = qhDay(day); for (let i = 0; i < p.length; i += 2) rows.push({ word, country, day: new Date((d + p[i]!) * 86_400_000).toISOString().slice(0, 10), value: p[i + 1]! }); }
  return { tool: h.tool, kind: h.kind, rows, ...(words < h.words ? { all: { rows: h.rows, words: h.words, first: h.first, last: h.last } } : {}) };
}
export function qyPackHist(h: QyHist): QyHistSmall {
  const by = new Map<string, QyHistRow[]>(); for (const r of h.rows) { const k = `${r.word}\n${r.country}`; (by.get(k) ?? by.set(k, []).get(k)!).push(r); }
  return { tool: h.tool, kind: h.kind, ...qyHistAll(h), list: [...by.values()].map((l) => { l.sort((a, b) => (a.day < b.day ? -1 : 1)); const d = qhDay(l[0]!.day); return [l[0]!.word, l[0]!.country, l[0]!.day, l.flatMap((r) => [qhDay(r.day) - d, r.value])]; }) };
}
export interface QyHistRead { ask: boolean; rows: QyHistRow[]; repeats: number; empty: number; out: { at: number; why: string }[]; first: string | null; last: string | null }
const QH_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const qhReal = (y: number, m: number, d: number): string | null => { const t = new Date(Date.UTC(y, m - 1, d)); return y > 1990 && y < 2200 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
/** One day as year, month, day; a month alone is its first day. "ask" when 03/04/2025 could be two days. */
export function qyOldDay(typed: string, order: QyDayOrder | null): string | "ask" | null {
  const s = asciiDigits(typed).trim(); let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(s); if (m) return qhReal(+m[1]!, +m[2]!, +m[3]!);
  m = /^(\d{4})[-/.](\d{1,2})$/.exec(s); if (m) return qhReal(+m[1]!, +m[2]!, 1);
  m = /^([a-z]{3})[a-z]*\.? (?:(\d{1,2}),? )?(\d{4})$/i.exec(s); if (m) return qhReal(+m[3]!, QH_MONTHS.indexOf(m[1]!.toLowerCase()) + 1, +(m[2] ?? 1));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?: .*)?$/.exec(s); if (!m) return null; const a = +m[1]!, b = +m[2]!, y = +m[3]!;
  if (a === b || a > 12) return qhReal(y, b, a); if (b > 12) return qhReal(y, a, b); return order === null ? "ask" : order === "dmy" ? qhReal(y, b, a) : qhReal(y, a, b);
}
/** Whose figures a row holds: a word, or, for old visits, a page of the website without anything that could name a person. Null: a row that is about no page. */
const qhWhose = (s: string, kind: QyHistKind): string | null => { if (kind !== "visits") return qyNorm(s); const p = s.trim().replace(/^https?:\/\/[^/]+/i, "") || (/^https?:/i.test(s.trim()) ? "/" : ""); return p.startsWith("/") ? qePath(p, 200) : null; };
/** A column named after a day, also with the website's name before it. */
const qhHead = (h: string, o: QyDayOrder | null): string | "ask" | null => qyOldDay(h, o) ?? ((m) => (m ? qyOldDay(m[1]!, o) : null))(/[^\d](\d{4}[-/.]?\d{2}[-/.]?\d{2})$/.exec(asciiDigits(h).trim())) ?? (/: ?\p{L}/u.test(h) ? qyOldDay(h.slice(h.lastIndexOf(":") + 1).trim(), o) : null);
const qhEmpty = (s: string): boolean => /^(|0|-|–|—|n\/?a|null|> ?\d+|not in top.*)$/i.test(s);
const qhPlace = (s: string): number | null => { const m = /^(\d{1,3})(?:[.,](\d{1,6}))?$/.exec(s); if (!m) return null; const x = Number(m[1]) * 10 + (m[2] ? qyRound(Number(m[2].slice(0, 3).padEnd(3, "0")), 100) : 0); return x >= 10 && x <= QUERY_REG.history.place_max * 10 ? x : null; };

export function qyReadHistory(from: string | string[][], kind: QyHistKind, order: QyDayOrder | null = null, undated: string | null = null): QyHistRead | null {
  const lines = qyLines(from), head = lines?.[0]; if (!lines || !head || lines.length < 2) return null; const rows = lines.slice(1), look = rows.slice(0, 500), col = (i: number): string[] => look.map((r) => (r.cells[i] ?? "").trim()).filter(Boolean), H = head.cells;
  // an order seen in one day of the file ("25/12/2025") holds for all of its days
  const all = [...H, ...rows.flatMap((r) => r.cells)].map((c) => /^\s*(\d{1,2})[-/.](\d{1,2})[-/.]\d{4}(?: .*)?$/.exec(asciiDigits(c))).filter((m) => m !== null), sure = order ?? (all.some((m) => +m[1]! > 12) ? "dmy" : all.some((m) => +m[2]! > 12) ? "mdy" : null);
  const days = H.map((h) => qhHead(h, sure)), wide = days.map((d, i) => ({ d, i })).filter((x) => x.d !== null), dayCol = H.findIndex((_, i) => { const c = col(i); return c.length > 0 && c.filter((x) => qyOldDay(x, sure) !== null).length * 2 > c.length; });
  let word = H.findIndex((h, i) => (kind === "visits" ? /page|path|url|address/i.test(h) && col(i).some((x) => qhWhose(x, kind) !== null) : /^(keyword|query|search term|word|phrase|top quer)/i.test(h.trim()))), most = 0;
  if (kind === "visits" && word < 0) word = H.findIndex((_, i) => col(i).some((x) => x.startsWith("/")));
  if (word < 0 && kind !== "visits") H.forEach((_, i) => { if (i === dayCol || days[i] !== null) return; const n = new Set(col(i).filter((x) => qfNumber(asciiDigits(x)) === null && qhPlace(asciiDigits(x)) === null && qyFault(x) === null)).size; if (n > most) { most = n; word = i; } });
  const land = H.findIndex((h, i) => i !== word && /country|region|location|database/i.test(h) && col(i).every((x) => /^[a-z]{2}$/i.test(x))); if (word < 0) return null;
  let value = -1; if (!wide.length) { if (dayCol < 0 && !undated) return null; const named = kind === "place" ? /position|rank|place/i : kind === "visits" ? /session|visit|entrance/i : /search|volume|demand/i, ok = (i: number): boolean => i !== word && i !== dayCol && i !== land && col(i).some((x) => (kind === "place" ? qhPlace(asciiDigits(x)) : qfNumber(asciiDigits(x))) !== null); value = H.findIndex((h, i) => named.test(h) && ok(i)); if (value < 0 && kind === "visits") value = H.findIndex((h, i) => /view/i.test(h) && ok(i)); if (value < 0 && dayCol >= 0) value = H.findIndex((_, i) => ok(i)); if (value < 0) return null; }
  const M = new Map<string, number>(), where = new Map<string, number>(), R: QyHistRead = { ask: false, rows: [], repeats: 0, empty: 0, out: [], first: null, last: null }; let room: number = QUERY_REG.history.rows_max;
  for (const r of rows) {
    const w = r.cells[word] ?? "", name = qhWhose(w, kind), f = kind === "visits" ? (name === null ? "word" : null) : qyFault(w), country = land < 0 ? "" : (r.cells[land] ?? "").trim().toUpperCase(); if (f) { R.out.push({ at: r.at, why: f }); continue; }
    for (const { d, v } of wide.length ? wide.map((x) => ({ d: x.d, v: r.cells[x.i] ?? "" })) : [{ d: dayCol < 0 ? undated : qyOldDay(r.cells[dayCol] ?? "", sure), v: r.cells[value] ?? "" }]) {
      const s = asciiDigits(v).trim(); if (kind === "place" ? qhEmpty(s) : s === "" || s === "-") { R.empty++; continue; } if (d === "ask") { R.ask = true; continue; } if (d === null) { R.out.push({ at: r.at, why: "day" }); continue; }
      const n = kind === "place" ? qhPlace(s) : qfNumber(s); if (n === null) { R.out.push({ at: r.at, why: "number" }); continue; } if (room <= 0) { R.out.push({ at: r.at, why: "no_room" }); continue; }
      const k = `${name}\n${country}\n${d}`, old = M.get(k); if (old !== undefined) { if (old === n && kind !== "visits") R.repeats++; else if (kind === "visits") { M.set(k, old + n); R.rows[where.get(k)!]!.value = old + n; } else R.out.push({ at: r.at, why: "two" }); continue; } M.set(k, n); where.set(k, R.rows.length); R.rows.push({ word: name!, country, day: d, value: n }); room--;
    }
  }
  if (R.ask) return { ...R, rows: [], repeats: 0, empty: 0, out: [] }; const l = R.rows.map((x) => x.day).sort(); R.first = l[0] ?? null; R.last = l[l.length - 1] ?? null; return R;
}
export interface QyTrail { tool: string; country: string; points: { day: string; value: number }[]; first: { day: string; value: number }; last: { day: string; value: number }; best: number }
/** One word's way through the years, each tool on its own line, with the number of days on which two tools disagree. */
export function qyTrails(l: readonly QyHist[], word: string, kind: QyHistKind): { trails: QyTrail[]; clashes: number } {
  const whole = kind === "visits" && !word, w = kind === "visits" ? word : qyNorm(word), by = new Map<string, { day: string; value: number }[]>(), at = new Map<string, Set<number>>();
  /* all pages together: the days are added up */
  if (whole) l = l.filter((h) => h.kind === kind).map((h) => { const m = new Map<string, number>(); for (const r of h.rows) m.set(`${r.day}\n${r.country}`, (m.get(`${r.day}\n${r.country}`) ?? 0) + r.value); return { ...h, rows: [...m].map(([k, value]) => ({ word: "", day: k.split("\n")[0]!, country: k.split("\n")[1]!, value })) }; });
  for (const h of l) if (h.kind === kind) for (const r of h.rows) if (r.word === w) { const k = `${h.tool}\n${r.country}`, d = `${r.country}\n${r.day}`; (by.get(k) ?? by.set(k, []).get(k)!).push({ day: r.day, value: r.value }); (at.get(d) ?? at.set(d, new Set()).get(d)!).add(r.value); }
  return { clashes: [...at.values()].filter((s) => s.size > 1).length, trails: [...by].map(([k, p]) => { const [tool, country] = k.split("\n") as [string, string], points = p.sort((a, b) => (a.day < b.day ? -1 : 1)), v = points.map((x) => x.value); return { tool, country, points, first: points[0]!, last: points[points.length - 1]!, best: kind === "place" ? Math.min(...v) : Math.max(...v) }; }).sort((a, b) => (a.tool + a.country < b.tool + b.country ? -1 : 1)) };
}
/** Searches added up month by month over words that have a number for every month of the stretch: the longest one for which at least half of the words count (catalog months_together). */
export interface QyMonthSum { tool: string; country: string; words: number; of: number; months: { month: string; n: number }[] }
function qhWordMonths(h: QyHist): Map<string, Map<string, Map<string, number>>> {      // country, word, month: the last number of the month
  const by = new Map<string, Map<string, Map<string, number>>>(), day = new Map<string, string>(); for (const r of h.rows) { const c = by.get(r.country) ?? by.set(r.country, new Map()).get(r.country)!, w = c.get(r.word) ?? c.set(r.word, new Map()).get(r.word)!, m = r.day.slice(0, 7), k = `${r.country}\n${r.word}\n${m}`; if ((day.get(k) ?? "") <= r.day) { day.set(k, r.day); w.set(m, r.value); } } return by; }
const qhSpan = (last: string, n: number): string[] => Array.from({ length: n }, (_, i) => new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5)) - n + i, 1)).toISOString().slice(0, 7));
/** The file and country that hold most of the wanted words, and the months they share. */
function qhShared(l: readonly QyHist[], pick: (word: string) => boolean): { tool: string; country: string; span: string[]; of: number; full: [string, Map<string, number>][] } | null {
  let best: { tool: string; country: string; ws: [string, Map<string, number>][] } | null = null; for (const h of l) if (h.kind === "searches") for (const [country, ws] of qhWordMonths(h)) { const mine = [...ws].filter(([w]) => pick(w)); if (mine.length > (best?.ws.length ?? 0)) best = { tool: h.tool, country, ws: mine }; } if (!best) return null;
  const last = best.ws.flatMap(([, m]) => [...m.keys()]).reduce((a, b) => (a > b ? a : b)); for (const n of QUERY_REG.months_together.spans) { const span = qhSpan(last, n), full = best.ws.filter(([, m]) => span.every((x) => m.has(x))); if (full.length * 2 >= best.ws.length) return { tool: best.tool, country: best.country, span, of: best.ws.length, full }; } return null; }
export function qyMonthSum(l: readonly QyHist[], pick: (word: string) => boolean): QyMonthSum | null { const s = qhShared(l, pick); return s && { tool: s.tool, country: s.country, words: s.full.length, of: s.of, months: s.span.map((month) => ({ month, n: s.full.reduce((a, [, m]) => a + m.get(month)!, 0) })) }; }
/** The same for each name, all from one file and the same months; whose is the name a word holds, or null. Names nobody searched for are left out. */
export function qyNameMonths(l: readonly QyHist[], whose: (word: string) => string | null): { tool: string; country: string; months: string[]; names: { name: string; n: number[] }[] } | null {
  const s = qhShared(l, (w) => whose(w) !== null); if (!s) return null; const by = new Map<string, number[]>(); for (const [w, m] of s.full) { const k = whose(w)!, x = by.get(k) ?? by.set(k, s.span.map(() => 0)).get(k)!; s.span.forEach((d, i) => { x[i]! += m.get(d)!; }); } return { tool: s.tool, country: s.country, months: s.span, names: [...by].map(([name, n]) => ({ name, n })) }; }
/** What LynkQuery found in a free public copy of the web (services/query_start.py). */
export interface QyOpenWeb { day: string; wait: boolean; sites: { site: string; links: number; more: boolean }[]; lost: string[]; rivals: { rival: string; sites: number | null }[]; least: number; gap: { site: string; rivals: string[] }[]; titles: { site: string; text: string }[]; /** Pages whose title names the business without a link from their website. */ mentions: { site: string; title: string; address: string }[] }
