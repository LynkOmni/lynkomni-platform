/** CALENDAR, the part every page carries from its first screen: how a date is written and read in each language and country, and where the
 *  calendar itself (ts/src/calendar.ts) hangs in once it is there. Rules: catalog/calendar.v1.json. */
import { CAL_RULES } from "./calendar.generated.js";

export type CalT = (key: string, vars?: Record<string, string | number>) => string;
export type CalKind = "day" | "when" | "month" | "days";
/** Where the page is: its language with its country, and its time zone (ts/src/emulator.ts Country hands them over). */
export const calPlace: { of?: () => { locale: string; tz: string } } = {};
/** The calendar hangs itself in here. A page whose later part has not arrived yet has none; a date box then asks for that part. */
export const calHook: { make?: (root: ParentNode, say: () => CalT | undefined) => void; back?: () => boolean; root?: ParentNode; say?: () => CalT | undefined } = {};
/** Every date box under root becomes the calendar: now, or as soon as the calendar is there. */
export function enhanceDates(root: ParentNode, say: () => CalT | undefined): void {
  if (calHook.make) { calHook.make(root, say); return; }
  calHook.root ??= root; calHook.say = say; if (root.querySelector('input[data-date]')) (globalThis as { __lynkLateGet?: () => void }).__lynkLateGet?.();
}
/** A buttons-only device's Back closes the calendar first (ts/src/devicemode.ts padPress). */
export const calBack = (): boolean => calHook.back?.() ?? false;
export const kal2 = (n: number): string => String(n).padStart(2, "0");
// ---- the day, without a page ----------------------------------------------------------------------------------------------------------
/** Digits of every script as 0 to 9; hidden marks of writing direction go. */
export function calDigits(s: string): string {
  return s.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, "").replace(/\p{Nd}/gu, (c) => {
    const at = c.codePointAt(0)!; if (at < 58) return c;
    let n = 0; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(at - n - 1))) n++;
    return String(n);
  });
}
export const calReal = (y: number, m: number, d: number): boolean => { const x = new Date(Date.UTC(2000, m - 1, d)); x.setUTCFullYear(y, m - 1, d); return y >= 1 && y <= 9999 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d; };
export const kalIso = (y: number, m: number, d: number): string => `${String(y).padStart(4, "0")}-${kal2(m)}-${kal2(d)}`;
export const kalAt = (iso: string): Date => new Date(`${iso.slice(0, 10)}T12:00:00Z`);
/** A day moved by whole days, months or years; the 31st becomes the last day of a shorter month. */
export function calMove(iso: string, by: { days?: number; months?: number }): string {
  if (by.days) { const x = kalAt(iso); x.setUTCDate(x.getUTCDate() + by.days); return x.toISOString().slice(0, 10); }
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number], at = y * 12 + (m - 1) + (by.months ?? 0), yy = Math.floor(at / 12), mm = at - yy * 12 + 1;
  return kalIso(yy, mm, Math.min(d, new Date(Date.UTC(yy, mm, 0)).getUTCDate()));
}
export const kalBase = (locale: string): string => { const own = Object.keys(CAL_RULES.order).find((l) => locale === l || locale.startsWith(`${l}-`)); return own ?? ""; };
const kalFmt = new Map<string, Intl.DateTimeFormat>();
export const kalIntl = (locale: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => { const k = `${locale}|${JSON.stringify(o)}`; let f = kalFmt.get(k); if (!f) { try { f = new Intl.DateTimeFormat(`${locale}-u-ca-gregory`, { ...o, timeZone: "UTC" }); } catch { f = new Intl.DateTimeFormat("en-GB-u-ca-gregory", { ...o, timeZone: "UTC" }); } kalFmt.set(k, f); } return f; };
/** The order a language and country write a date in: "dmy", "mdy" or "ymd". */
export function calOrder(locale: string): string {
  const own = (CAL_RULES.order as Record<string, string>)[kalBase(locale)]; if (own) return own.replace(/[^dmy]/g, "");
  return kalIntl(locale, { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(kalAt("2027-01-31")).filter((p) => ["day", "month", "year"].includes(p.type)).map((p) => p.type[0]).join("");
}
/** The first day of the week in the reader's country: 1 is Monday, 7 is Sunday. */
export function calFirstDay(locale: string): number {
  try { const x = new Intl.Locale(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }; return (x.getWeekInfo?.() ?? x.weekInfo)?.firstDay ?? 1; } catch { return 1; }
}
export const kalNumber = (locale: string, n: number, wide = 0): string => { if (kalBase(locale)) return String(n).padStart(wide, "0"); try { return new Intl.NumberFormat(locale, { useGrouping: false, minimumIntegerDigits: Math.max(1, wide) }).format(n); } catch { return String(n).padStart(wide, "0"); } };
/** A value the way the person reads and types it: 31/01/2027, 1/31/2027 or 31.01.2027, in their digits. */
export function calShow(value: string, kind: CalKind, locale: string): string {
  if (kind === "days") return value.split(/[,;\s]+/).filter(Boolean).map((d) => calShow(d, "day", locale)).join(", ");
  if (kind === "month") { const [y, m] = value.split("-").map(Number) as [number, number]; return calOrder(locale).startsWith("y") ? `${kalNumber(locale, y, 4)}-${kalNumber(locale, m, 2)}` : `${kalNumber(locale, m, 2)}/${kalNumber(locale, y, 4)}`; }
  const [y, m, d] = value.slice(0, 10).split("-").map(Number) as [number, number, number], own = (CAL_RULES.order as Record<string, string>)[kalBase(locale)];
  const day = own ? own.replace("d", kal2(d)).replace("m", kal2(m)).replace("y", String(y)) : kalIntl(locale, { year: "numeric", month: "2-digit", day: "2-digit" }).format(kalAt(value));
  return kind === "when" ? `${day} ${kalNumber(locale, Number(value.slice(11, 13)), 2)}:${kalNumber(locale, Number(value.slice(14, 16)), 2)}` : day;
}
/** What was typed, in the one form the services read; null while it is not a whole date. done completes a two-digit year, and a day and a month alone. */
export function calParse(typed: string, kind: CalKind, locale: string, today: string, done = false): string | null {
  if (kind === "days") {                                             // several days, with commas between them
    const each = typed.split(/[,;\u060c\u3001\uff0c]/).map((x) => x.trim()).filter(Boolean).map((x) => calParse(x, "day", locale, today, done)); return each.length && each.every((d) => d) ? [...new Set(each as string[])].sort().join(", ") : null;
  }
  const s = calDigits(typed).trim(), all = s.match(/[0-9]+/g) ?? [], order = calOrder(locale), nowY = Number(today.slice(0, 4));
  const year = (t: string): number => { const n = Number(t); if (t.length !== 2) return t.length === 4 ? n : NaN; if (!done) return NaN; const c = nowY - (nowY % 100) + n; return c > nowY + CAL_RULES.near_years ? c - 100 : c; };
  if (kind === "month") {
    if (all.length !== 2) return null;
    const first = all[0]!.length === 4, y = year(first ? all[0]! : all[1]!), m = Number(first ? all[1] : all[0]); return y && m >= 1 && m <= 12 ? `${String(y).padStart(4, "0")}-${kal2(m)}` : null;
  }
  let g: string[] = [...all], time = "";
  if (kind === "when") {
    const hm = /(?:^|[^0-9])([0-9]{1,2})[:.h]([0-9]{2})(?::[0-9]{2})?\s*([ap])?\.?\s*m?\.?\s*$/i.exec(s.replace("T", " "));
    if (hm && all.length >= (all[0]!.length === 8 ? 3 : 5)) { let h = Number(hm[1]); const half = hm[3]?.toLowerCase(); if (half === "p" && h < 12) h += 12; if (half === "a" && h === 12) h = 0; if (h > 23 || Number(hm[2]) > 59) return null; time = `T${kal2(h)}:${hm[2]}`; g = all.slice(0, all[0]!.length === 8 ? 1 : 3); } else return null;
  }
  const day = (y: number, m: number, d: number): string | null => (calReal(y, m, d) ? kalIso(y, m, d) : m > 12 && calReal(y, d, m) ? kalIso(y, d, m) : null);   // day and month the other way round, where only that can be meant
  let out: string | null = null;
  if (g.length === 1 && g[0]!.length === 8) {
    const n = g[0]!, ymd = (): string | null => (calReal(+n.slice(0, 4), +n.slice(4, 6), +n.slice(6)) && +n.slice(0, 4) >= CAL_RULES.years[0] ? kalIso(+n.slice(0, 4), +n.slice(4, 6), +n.slice(6)) : null), y = +n.slice(4), a = +n.slice(0, 2), b = +n.slice(2, 4), end = (): string | null => (y >= CAL_RULES.years[0] ? (order === "mdy" ? day(y, a, b) : day(y, b, a)) : null);
    out = order === "ymd" ? ymd() ?? end() : end() ?? ymd();
  } else if (g.length === 3) {
    if (g[0]!.length === 4) out = day(+g[0]!, +g[1]!, +g[2]!);
    else if (order === "ymd" && g[2]!.length !== 4) { const y = year(g[0]!); out = y ? day(y, +g[1]!, +g[2]!) : null; }
    else { const y = year(g[2]!); out = y ? (order === "mdy" ? day(y, +g[0]!, +g[1]!) : day(y, +g[1]!, +g[0]!)) : null; }
  } else if (done && g.length === 2 && g.every((x) => x.length <= 2)) out = order === "dmy" ? day(nowY, +g[1]!, +g[0]!) : day(nowY, +g[0]!, +g[1]!);
  return out && out + time;
}
/** A sentence that shows a date as an example ("like 2027-01-31") shows it the way the reader's language and country write it. */
export function calWords(text: string): string {
  const loc = calPlace.of?.().locale; if (!loc || !/[0-9]{4}-/.test(text)) return text;
  return text.replace(/(?<![\w-])((?:19|20)[0-9]{2}-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12][0-9]|3[01])(?:[T ](?:[01][0-9]|2[0-3]):[0-5][0-9])?)?)(?![\w-]|:[0-9])/g, (d) => calShow(d, d.length > 10 ? "when" : d.length > 7 ? "day" : "month", loc));
}
export interface CalLimits { min?: string; max?: string; off?: readonly string[] }
/** Why a day may not be chosen: before the first, after the last, closed; null when it may. */
export const calWhy = (iso: string, o: CalLimits): "from" | "until" | "closed" | null => (o.min && iso < o.min.slice(0, iso.length) ? "from" : o.max && iso > o.max.slice(0, iso.length) ? "until" : o.off?.includes(iso) ? "closed" : null);
export const calToday = (): string => { const tz = calPlace.of?.().tz, now = new Date(); try { return new Intl.DateTimeFormat("en-CA", { ...(tz ? { timeZone: tz } : {}), year: "numeric", month: "2-digit", day: "2-digit" }).format(now); } catch { return now.toISOString().slice(0, 10); } };
