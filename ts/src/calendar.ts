/** CALENDAR (the owner, 29 December 2026: "dates should be build to be selected from calendar across all areas and not drop down. You should
 *  be able to directly select any year or month as well as you can use the month forward or backward option"): the one calendar, on every
 *  page. A screen writes an ordinary box; this part turns every date box into the calendar by itself (ts/src/names.ts watchNames runs it
 *  beside the drop-downs): one marked data-date (day, when for a day with a time, month), one whose example is a date, and any browser date
 *  box. The box keeps its id, data-in, focus and events, and its value stays in the one form the services read (2027-01-31,
 *  2027-01-31T14:30, 2027-01), while the person sees and types it the way their language and country write a date. min and max say what may
 *  be chosen, data-off lists closed days; a day that may not be chosen is grey and says why. Two boxes of one period (ids ending in from and
 *  until, to, end or last, or data-date-to naming the second) are chosen one after the other on the same calendar.
 *  data-year lets a year alone stand (a birth date nobody knows exactly). Rules: catalog/calendar.v1.json. Words: web/fields (prefix fd_cal). Styles: web/shell/calendar.css. */
import { CAL_NAMES, CAL_RULES } from "./calendar.generated.js";

type CalT = (key: string, vars?: Record<string, string | number>) => string;
export type CalKind = "day" | "when" | "month" | "days";
/** Where the page is: its language with its country, and its time zone (ts/src/emulator.ts Country hands them over). */
export const calPlace: { of?: () => { locale: string; tz: string } } = {};
const kalEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const kal2 = (n: number): string => String(n).padStart(2, "0");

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
const kalIso = (y: number, m: number, d: number): string => `${String(y).padStart(4, "0")}-${kal2(m)}-${kal2(d)}`;
const kalAt = (iso: string): Date => new Date(`${iso.slice(0, 10)}T12:00:00Z`);
/** A day moved by whole days, months or years; the 31st becomes the last day of a shorter month. */
export function calMove(iso: string, by: { days?: number; months?: number }): string {
  if (by.days) { const x = kalAt(iso); x.setUTCDate(x.getUTCDate() + by.days); return x.toISOString().slice(0, 10); }
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number], at = y * 12 + (m - 1) + (by.months ?? 0), yy = Math.floor(at / 12), mm = at - yy * 12 + 1;
  return kalIso(yy, mm, Math.min(d, new Date(Date.UTC(yy, mm, 0)).getUTCDate()));
}
const kalBase = (locale: string): string => { const own = Object.keys(CAL_NAMES).find((l) => locale === l || locale.startsWith(`${l}-`)); return own ?? ""; };
const kalFmt = new Map<string, Intl.DateTimeFormat>();
const kalIntl = (locale: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => { const k = `${locale}|${JSON.stringify(o)}`; let f = kalFmt.get(k); if (!f) { try { f = new Intl.DateTimeFormat(`${locale}-u-ca-gregory`, { ...o, timeZone: "UTC" }); } catch { f = new Intl.DateTimeFormat("en-GB-u-ca-gregory", { ...o, timeZone: "UTC" }); } kalFmt.set(k, f); } return f; };
/** The order a language and country write a date in: "dmy", "mdy" or "ymd". */
export function calOrder(locale: string): string {
  const own = (CAL_RULES.order as Record<string, string>)[kalBase(locale)]; if (own) return own.replace(/[^dmy]/g, "");
  return kalIntl(locale, { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(kalAt("2027-01-31")).filter((p) => ["day", "month", "year"].includes(p.type)).map((p) => p.type[0]).join("");
}
export const calMonths = (locale: string): string[] => { const own = CAL_NAMES[kalBase(locale)]; return own ? [...own[0]] : Array.from({ length: 12 }, (_, m) => kalIntl(locale, { month: "long" }).format(kalAt(`2027-${kal2(m + 1)}-03`))); };
export const calDays = (locale: string, short = false): string[] => { const own = CAL_NAMES[kalBase(locale)]; return own ? [...own[short ? 2 : 1]] : Array.from({ length: 7 }, (_, d) => kalIntl(locale, { weekday: short ? "short" : "long" }).format(kalAt(`2027-01-${kal2(4 + d)}`))); };
/** The first day of the week in the reader's country: 1 is Monday, 7 is Sunday. */
export function calFirstDay(locale: string): number {
  try { const x = new Intl.Locale(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }; return (x.getWeekInfo?.() ?? x.weekInfo)?.firstDay ?? 1; } catch { return 1; }
}
const kalNumber = (locale: string, n: number, wide = 0): string => { if (kalBase(locale)) return String(n).padStart(wide, "0"); try { return new Intl.NumberFormat(locale, { useGrouping: false, minimumIntegerDigits: Math.max(1, wide) }).format(n); } catch { return String(n).padStart(wide, "0"); } };
/** A value the way the person reads and types it: 31/01/2027, 1/31/2027 or 31.01.2027, in their digits. */
export function calShow(value: string, kind: CalKind, locale: string): string {
  if (kind === "days") return value.split(/[,;\s]+/).filter(Boolean).map((d) => calShow(d, "day", locale)).join(", ");
  if (kind === "month") { const [y, m] = value.split("-").map(Number) as [number, number]; return calOrder(locale).startsWith("y") ? `${kalNumber(locale, y, 4)}-${kalNumber(locale, m, 2)}` : `${kalNumber(locale, m, 2)}/${kalNumber(locale, y, 4)}`; }
  const [y, m, d] = value.slice(0, 10).split("-").map(Number) as [number, number, number], own = (CAL_RULES.order as Record<string, string>)[kalBase(locale)];
  const day = own ? own.replace("d", kal2(d)).replace("m", kal2(m)).replace("y", String(y)) : kalIntl(locale, { year: "numeric", month: "2-digit", day: "2-digit" }).format(kalAt(value));
  return kind === "when" ? `${day} ${kalNumber(locale, Number(value.slice(11, 13)), 2)}:${kalNumber(locale, Number(value.slice(14, 16)), 2)}` : day;
}
/** A day in words, for people who listen: Sunday, 31 January 2027. */
export function calSay(iso: string, locale: string): string {
  const own = CAL_NAMES[kalBase(locale)]; if (!own) return kalIntl(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(kalAt(iso));
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number]; return `${own[1][(kalAt(iso).getUTCDay() + 6) % 7]}, ${d} ${own[0][m - 1]} ${y}`;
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
/** The weeks of a month, each of seven days from the reader's first day; days of the months beside it are left empty. */
export function calWeeks(y: number, m: number, first: number): (string | null)[][] {
  const lead = ((kalAt(kalIso(y, m, 1)).getUTCDay() + 6) % 7 - (first - 1) + 7) % 7, n = new Date(Date.UTC(y, m, 0)).getUTCDate(), cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: n }, (_, i) => kalIso(y, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

// ---- on the page ----------------------------------------------------------------------------------------------------------------------
const KAL_DAYS = /(?<![0-9-])[0-9]{4}-[0-9]{2}-[0-9]{2}(?:[T ][0-9]{2}:[0-9]{2})?(?![0-9-])/g, KAL_MONTH = /^[0-9]{4}-(?:0[1-9]|1[0-2])$/;
type ClInput = HTMLInputElement & { calKind?: CalKind };
/** The calendar that is open. It is kept beside the page, so a screen that draws itself anew keeps it open where it was. */
let kalOpen: { key: string; view: "days" | "months" | "years"; at: string; pick: string | null; many: string[]; time: string; keys: boolean } | null = null;
let kalSeq = 0;
const kalNative = typeof HTMLInputElement === "undefined" ? undefined : Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
const kalRaw = (el: HTMLInputElement): string => kalNative!.get!.call(el) as string, kalPut = (el: HTMLInputElement, v: string): void => { if (kalRaw(el) !== v) kalNative!.set!.call(el, v); };
const kalKey = (el: HTMLInputElement): string => el.id || el.dataset["in"] || el.name;
function kalLocale(el: Element): string {
  const lang = el.closest("[lang]")?.getAttribute("lang") || document.documentElement.lang || "en", p = calPlace.of?.(); if (!p) return lang;
  const region = /-([A-Z]{2}|[0-9]{3})$/.exec(p.locale)?.[1]; return p.locale === lang || p.locale.startsWith(`${lang}-`) ? p.locale : region ? `${lang}-${region}` : lang;
}
export const calToday = (): string => { const tz = calPlace.of?.().tz, now = new Date(); try { return new Intl.DateTimeFormat("en-CA", { ...(tz ? { timeZone: tz } : {}), year: "numeric", month: "2-digit", day: "2-digit" }).format(now); } catch { return now.toISOString().slice(0, 10); } };
const kalLimits = (el: HTMLInputElement): CalLimits => ({ min: el.getAttribute("min") ?? "", max: el.getAttribute("max") ?? "", off: (el.dataset["off"] ?? "").split(/[\s,]+/).filter(Boolean) });
const kalLabel = (el: HTMLInputElement): string => { const own = el.getAttribute("aria-label"); if (own) return own; const by = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null, w = (by ?? el.closest("label"))?.cloneNode(true) as HTMLElement | undefined; w?.querySelectorAll(".cd-box, input, .cd-why").forEach((x) => x.remove()); return (w?.textContent ?? "").replace(/\s+/g, " ").trim(); };
const kalTell = (el: HTMLInputElement, name: "input" | "change"): void => { el.dispatchEvent(new Event(name, { bubbles: true })); };
/** A finger opens the calendar without the keyboard; a mouse or keys may also type at once. */
const kalTouch = (el: Element): boolean => { const v = el.closest("[data-interface]")?.getAttribute("data-interface"); return v ? /\.touch$/.test(v) : typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches; };
const kalPic = (): string => `<svg class="cd-pic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.2 5.4H17.8A2.8 2.8 0 0 1 20.6 8.2V17.8A2.8 2.8 0 0 1 17.8 20.6H6.2A2.8 2.8 0 0 1 3.4 17.8V8.2A2.8 2.8 0 0 1 6.2 5.4Z"/><path d="M8.2 3.2V7M15.8 3.2V7"/><path class="cd-line" d="M7.4 11H16.6"/><circle class="cd-dot" cx="15.4" cy="15.6" r="1.7"/></svg>`;

function kalKindOf(el: HTMLInputElement): CalKind | null {
  const d = el.dataset["date"]; if (d === "off") return null; if (d === "day" || d === "when" || d === "month" || d === "days") return d; if (d !== undefined) return "day";
  if (el.type === "date") return "day"; if (el.type === "datetime-local") return "when"; if (el.type === "month") return "month";
  if (el.type !== "text") return null;
  const hint = calDigits(el.placeholder), days = hint.match(KAL_DAYS) ?? [];
  if (days.length > 1) return hint.replace(KAL_DAYS, "").replace(/[,;\s]/g, "").length < 14 ? "days" : null;
  if (days.length) return hint.replace(days[0]!, "").length < 24 ? (days[0]!.length > 10 ? "when" : "day") : null;
  if (KAL_MONTH.test(/(?:^|\s)([0-9]{4}-[0-9]{2})$/.exec(hint)?.[1] ?? "")) return "month";
  // the other rows of a typing table carry no example: they are what the first row's box of that column is
  const cell = hint ? null : el.closest<HTMLTableCellElement>("td"), top = cell?.closest("tbody")?.querySelector<HTMLTableRowElement>("tr")?.cells[cell.cellIndex]?.querySelector<ClInput>("input"); return top && top !== el ? top.calKind ?? null : null;
}
/** Every date box under root becomes the calendar, once each. */
export function enhanceDates(root: ParentNode, say: () => CalT | undefined): void {
  for (const el of root.querySelectorAll<ClInput>("input:not(.cd-src)")) {
    const kind = kalKindOf(el); if (!kind || el.readOnly || !say()) continue;
    kalMake(el, kind, say);
  }
}
function kalMake(el: ClInput, kind: CalKind, say: () => CalT | undefined): void {
  const was = el.value, had = document.activeElement === el, loc = (): string => kalLocale(el), eg = calDigits(el.placeholder); KAL_DAYS.lastIndex = 0;
  el.calKind = kind; if (el.type !== "text") el.type = "text";
  el.classList.add("cd-src"); el.autocomplete = "off"; if (!el.dataset["kbMode"]) el.inputMode = kind === "when" ? "text" : "numeric"; el.spellcheck = false; el.setAttribute("aria-haspopup", "dialog"); el.setAttribute("aria-expanded", "false");
  const canon = (v: string): string => v.replace(/^([0-9]{4}-[0-9]{2}-[0-9]{2}) ([0-9]{2}:[0-9]{2})/, "$1T$2"), shown = (v: string): string => { const c = canon(v.trim()), ok = kind === "days" ? !!calParse(c, "days", loc(), calToday()) : kind === "day" ? /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(c) : kind === "month" ? KAL_MONTH.test(c) : /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}/.test(c); return ok ? calShow(c, kind, loc()) : v; };
  const model = kind === "month" ? calToday().slice(0, 7) : kind === "when" ? `${calToday()}T09:00` : calToday(), part: CalKind = kind === "days" ? "day" : kind;
  el.placeholder = KAL_DAYS.test(eg) || kind === "month" && /[0-9]{4}-[0-9]{2}$/.test(eg) ? eg.replace(kind === "month" ? /[0-9]{4}-[0-9]{2}$/ : KAL_DAYS, (d) => calShow(canon(d), part, loc())) : el.placeholder && el.dataset["date"] ? el.placeholder : el.closest("td") ? "" : calShow(model, part, loc()); KAL_DAYS.lastIndex = 0;
  if (kalNative) Object.defineProperty(el, "value", { configurable: true, get: () => { const raw = kalRaw(el); return raw === "" ? "" : calParse(raw, kind, loc(), calToday()) ?? raw; }, set: (v: string) => { kalPut(el, shown(String(v))); } });
  kalPut(el, shown(was));
  const wrap = document.createElement("span"); wrap.className = "cd-box"; el.parentElement!.insertBefore(wrap, el); wrap.append(el);
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "cd-open"; btn.innerHTML = kalPic(); btn.disabled = el.disabled;
  btn.setAttribute("aria-label", `${say()!("fd_cal_open")}: ${kalLabel(el)}`); btn.title = say()!("fd_cal_open"); wrap.append(btn);
  if (had) el.focus({ preventScroll: true });
  // finishing a typed date: before any screen hears of the change, the box holds the whole date
  const finish = (): void => {
    const raw = kalRaw(el).trim(), year = el.dataset["year"] !== undefined && /^(?:19|20)[0-9]{2}$/.test(calDigits(raw)), done = raw && !year ? calParse(raw, kind, loc(), calToday(), true) : null, before = el.value;
    if (done) { kalPut(el, calShow(done, kind, loc())); if (before !== done) kalTell(el, "input"); }
    kalSayWhy(el, say, raw && !done && !year ? "bad" : null);
  };
  el.addEventListener("change", (e) => { if (e.isTrusted) finish(); });
  el.addEventListener("blur", () => { if (kalRaw(el).trim() && !wrap.contains(document.activeElement)) finish(); });
  el.addEventListener("input", () => { if (kalOpen?.key !== kalKey(el) || !wrap.querySelector(".cd-pop")) return; const v = calParse(kalRaw(el), kind, loc(), calToday()); if (v) { kalOpen.at = `${v.slice(0, 7)}-${v.slice(8, 10) || "01"}`; if (kind === "days") kalOpen.many = v.split(", "); else kalOpen.pick = v.slice(0, 10); kalDraw(el, say); } });
  let quiet = false;
  el.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" || kalTouch(el)) { if (!quiet) e.preventDefault(); } });
  el.addEventListener("mousedown", (e) => { if (kalTouch(el) && !quiet) e.preventDefault(); });
  el.addEventListener("click", () => { if (quiet) return; if (kalOpen?.key !== kalKey(el)) kalShow(el, say, !!el.closest('[data-touch="no"]')); });
  el.addEventListener("keydown", (e) => {
    if (el.closest('[data-touch="no"]')) return;                     // the pad's OK is a press
    if (e.key === "ArrowDown") { e.preventDefault(); kalShow(el, say, true); } else if (e.key === "Escape" && kalOpen) { e.preventDefault(); e.stopPropagation(); kalShut(); } else if (e.key === "Enter" || e.key === "Tab") { finish(); if (kalOpen) kalShut(); }
  });
  btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (kalOpen?.key === kalKey(el) && wrap.querySelector(".cd-pop")) kalShut(); else kalShow(el, say, true); });
  (el as ClInput & { calType?: () => void }).calType = () => { quiet = true; kalShut(); el.focus(); el.select(); window.setTimeout(() => { quiet = false; }, 400); };
  if (kalOpen && kalOpen.key === kalKey(el) && !document.querySelector(".cd-pop")) kalDraw(el, say, kalOpen.keys);
}
/** Why a typed date does not count, or may not be chosen, right under the box, with what to do. */
function kalSayWhy(el: ClInput, say: () => CalT | undefined, bad: "bad" | null): void {
  const wrap = el.closest(".cd-box"), t = say(); if (!wrap || !t) return;
  const v = el.value, why = bad ?? (v && el.calKind !== "days" ? calWhy(v.slice(0, el.calKind === "month" ? 7 : 10), kalLimits(el)) : null); let p = wrap.querySelector<HTMLElement>(":scope > .cd-why");
  if (!why) { if (p) { p.remove(); el.removeAttribute("aria-invalid"); } return; }
  if (!p) { p = document.createElement("span"); p.className = "cd-why"; p.id = `cdw-${++kalSeq}`; p.setAttribute("role", "status"); wrap.append(p); }
  p.textContent = kalWords(el, t, why); el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", p.id);
}
function kalWords(el: ClInput, t: CalT, why: "bad" | "from" | "until" | "closed"): string {
  const l = kalLimits(el), k = el.calKind ?? "day", loc = kalLocale(el), short = (v: string): string => calShow(v.slice(0, k === "month" ? 7 : 10), k === "when" ? "day" : k, loc);
  return why === "bad" ? t("fd_cal_bad", { x: calShow(k === "month" ? calToday().slice(0, 7) : k === "when" ? `${calToday()}T14:30` : calToday(), k, loc) }) : why === "from" ? t("fd_cal_from", { date: short(l.min!) }) : why === "until" ? t("fd_cal_until", { date: short(l.max!) }) : t("fd_cal_closed");
}
function kalBoxOf(key: string): ClInput | null { return (document.getElementById(key) ?? [...document.querySelectorAll<ClInput>("input.cd-src")].find((x) => kalKey(x) === key) ?? null) as ClInput | null; }
/** The other box of a period: where it ends for the first one, where it starts for the second. */
function kalMate(el: ClInput): { end?: ClInput; start?: ClInput } {
  const to = el.dataset["dateTo"]; if (to) { const end = document.getElementById(to) as ClInput | null; return end?.classList.contains("cd-src") ? { end } : {}; }
  const by = el.id ? document.querySelector<ClInput>(`input.cd-src[data-date-to="${CSS.escape(el.id)}"]`) : null; if (by) return { start: by };
  const kin = (from: RegExp, tos: string[]): ClInput | undefined => { const m = from.exec(el.id); if (!m) return undefined; const cap = /^[A-Z]/.test(m[0]!); for (const w of tos) { const x = document.getElementById(el.id.slice(0, m.index) + (cap ? w[0]!.toUpperCase() + w.slice(1) : w)) as ClInput | null; if (x?.classList.contains("cd-src")) return x; } return undefined; };
  const end = kin(/(from|start|first)$/i, ["until", "to", "end", "last"]); if (end) return { end };
  const start = kin(/(until|to|end|last)$/i, ["from", "start", "first"]); return start ? { start } : {};
}
function kalShut(focus = true): void {
  const o = kalOpen; kalOpen = null; for (const p of document.querySelectorAll(".cd-pop")) { const w = p.closest(".cd-box"), el = w?.querySelector<HTMLInputElement>("input.cd-src"), inside = p.contains(document.activeElement); p.remove(); w?.classList.remove("on"); el?.setAttribute("aria-expanded", "false"); if (focus && inside && el && o) (kalTouch(el) ? w!.querySelector<HTMLElement>(".cd-open")! : el).focus({ preventScroll: true }); }
}
function kalShow(el: ClInput, say: () => CalT | undefined, keys: boolean): void {
  if (el.disabled) return; kalShut(false);
  const v = el.value, k = el.calKind!, l = kalLimits(el), mate = kalMate(el), today = calToday(), has = /^[0-9]{4}-[0-9]{2}/.test(v), base = has ? v : mate.start?.value || mate.end?.value || today, day = `${base.slice(0, 7)}-${base.slice(8, 10) || "01"}`;
  const at = l.min && day < l.min.slice(0, 10) ? `${l.min}-01`.slice(0, 10) : l.max && day > l.max.slice(0, 10) ? `${l.max}-01`.slice(0, 10) : day;
  kalOpen = { key: kalKey(el), view: k === "month" ? "months" : "days", at, pick: has && k !== "days" ? v.slice(0, 10) : null, many: k === "days" && has ? v.split(", ") : [], time: k === "when" && has ? v.slice(11, 16) : "09:00", keys }; kalDraw(el, say, keys);
}
function kalSet(el: ClInput, value: string): void {
  const key = kalKey(el), end = kalMate(el).end, next = end && (!end.value || end.value < value) ? kalKey(end) : ""; kalShut(!next);
  if (el.value !== value) { el.value = value; kalTell(el, "input"); kalTell(kalBoxOf(key) ?? el, "change"); }
  if (next && value) window.setTimeout(() => { const b = kalBoxOf(next); if (b?.isConnected && !kalOpen) b.closest(".cd-box")?.querySelector<HTMLElement>(".cd-open")?.click(); }, 0);
}
/** Draws the open calendar beside its box. */
function kalDraw(el: ClInput, say: () => CalT | undefined, focus = false): void {
  const wrap = el.closest<HTMLElement>(".cd-box"), o = kalOpen, t = say(); if (!wrap || !o || !t) return;
  const loc = kalLocale(el), kind = el.calKind!, lim = kalLimits(el), y = Number(o.at.slice(0, 4)), m = Number(o.at.slice(5, 7)), months = calMonths(loc), first = calFirstDay(loc), today = calToday(), mate = kalMate(el), pads = !!el.closest('[data-touch="no"]'), cap = (s: string): string => kalEsc(s);
  const from = mate.start ? mate.start.value : o.pick ?? "", till = mate.end ? mate.end.value : mate.start ? o.pick ?? "" : "", within = (d: string): boolean => !!from && !!till && d >= from.slice(0, 10) && d <= till.slice(0, 10);
  const b = (act: string, inner: string, name: string, more = ""): string => `<button type="button" data-cd="${act}"${name ? ` aria-label="${cap(name)}"` : ""}${more}>${inner}</button>`, arrow = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
  const step = (n: number): boolean => { const to = calMove(`${o.at.slice(0, 7)}-01`, { months: n }), last = calMove(to, { months: 1 }); return !(lim.min && calMove(last, { days: -1 }) < lim.min.slice(0, 10)) && !(lim.max && to > lim.max.slice(0, 10)) && Number(to.slice(0, 4)) >= CAL_RULES.years[0] && Number(to.slice(0, 4)) <= CAL_RULES.years[1]; };
  const head = `<div class="cd-head">${kind === "month" ? "" : b("prev", arrow("M14.5 6L8.5 12L14.5 18"), t("fd_cal_prev"), `${step(-1) ? "" : " disabled"} class="cd-step"`)}<span class="cd-names">${kind === "month" ? "" : b("months", cap(months[m - 1]!), `${t("fd_cal_month")}: ${months[m - 1]!}`, ` class="cd-pick" aria-expanded="${o.view === "months"}"`)}${b("years", kalNumber(loc, y), `${t("fd_cal_year")}: ${kalNumber(loc, y)}`, ` class="cd-pick" aria-expanded="${o.view === "years"}"`)}</span>${kind === "month" ? "" : b("next", arrow("M9.5 6L15.5 12L9.5 18"), t("fd_cal_next"), `${step(1) ? "" : " disabled"} class="cd-step"`)}</div>`;
  let body = "";
  if (o.view === "days") {
    const short = calDays(loc, true), long = calDays(loc), turn = <T>(l: T[]): T[] => [...l.slice(first - 1), ...l.slice(0, first - 1)], weeks = calWeeks(y, m, first), all = weeks.flat().filter((d): d is string => !!d), stop = all.includes(o.at) ? o.at : all[0]!;
    body = `<table class="cd-grid" role="grid" aria-label="${cap(`${months[m - 1]!} ${kalNumber(loc, y)}`)}"><thead><tr>${turn(short).map((d, i) => `<th scope="col" abbr="${cap(turn(long)[i]!)}">${cap(d)}</th>`).join("")}</tr></thead><tbody>${weeks.map((w) => `<tr>${w.map((d) => { if (!d) return "<td></td>"; const why = calWhy(d, lim), on = d === o.pick || o.many.includes(d); return `<td${within(d) ? ` class="in${d === from.slice(0, 10) ? " a" : ""}${d === till.slice(0, 10) ? " z" : ""}"` : ""}><button type="button" data-cd="day:${d}" tabindex="${pads ? (why ? -1 : 0) : d === stop ? 0 : -1}"${why ? ` aria-disabled="true"` : ""}${on ? ' aria-pressed="true"' : ""}${d === today ? ' aria-current="date"' : ""} aria-label="${cap(calSay(d, loc))}">${kalNumber(loc, Number(d.slice(8)))}</button></td>`; }).join("")}</tr>`).join("")}</tbody></table>`;
  } else if (o.view === "months") body = `<div class="cd-list" role="group" aria-label="${cap(t("fd_cal_month"))}">${months.map((n, i) => { const v = `${o.at.slice(0, 4)}-${kal2(i + 1)}`, no = !!((lim.min && v < lim.min.slice(0, 7)) || (lim.max && v > lim.max.slice(0, 7))); return b(`m:${i + 1}`, cap(n), "", `${no ? " disabled" : ""}${(kind === "month" ? (o.pick ?? "").slice(0, 7) === v : i + 1 === m) ? ' aria-pressed="true"' : ""}`); }).join("")}</div>`;
  else { const a = Math.max(CAL_RULES.years[0], lim.min ? Number(lim.min.slice(0, 4)) : 0), z = Math.min(CAL_RULES.years[1], lim.max ? Number(lim.max.slice(0, 4)) : 9999); body = `<div class="cd-list cd-years" role="group" aria-label="${cap(t("fd_cal_year"))}" tabindex="-1">${Array.from({ length: Math.max(0, z - a + 1) }, (_, i) => b(`y:${a + i}`, kalNumber(loc, a + i), "", a + i === y ? ' aria-pressed="true"' : "")).join("")}</div>`; }
  const time = kind === "when" ? `<label class="cd-time"><span>${cap(t("fd_cal_time"))}</span><input type="text" inputmode="numeric" data-cd="time" data-date="off" maxlength="5" data-count="off" dir="ltr" placeholder="14:30" value="${o.time}"></label>` : "", nowOk = !calWhy(kind === "month" ? today.slice(0, 7) : today, lim);
  const foot = `<p class="cd-note" role="status"></p>${time}<div class="cd-foot">${kind === "month" ? "" : b("today", cap(t("fd_cal_today")), "", nowOk ? "" : " disabled")}${el.required || el.dataset["must"] !== undefined || !el.value ? "" : b("clear", cap(t("fd_cal_clear")), "")}${pads ? "" : b("type", cap(t("fd_cal_type")), "")}${kind === "when" || kind === "days" ? b("done", cap(t("fd_cal_done")), "", `${o.pick || o.many.length ? "" : " disabled"} class="cd-main"`) : ""}</div>`;
  let pop = wrap.querySelector<HTMLElement>(".cd-pop"); const was = (document.activeElement as HTMLElement | null)?.dataset?.["cd"], held = !!pop?.contains(document.activeElement);
  if (!pop) {
    pop = document.createElement("div"); pop.className = "cd-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", `${t("fd_cal_open")}: ${kalLabel(el)}`); pop.dataset["names"] = "off"; wrap.append(pop); wrap.classList.add("on"); el.setAttribute("aria-expanded", "true");
    pop.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); const x = (e.target as Element).closest<HTMLElement>("[data-cd]"); if (x && x.tagName === "BUTTON") kalAct(el, say, x.dataset["cd"]!); });
    pop.addEventListener("input", (e) => { e.stopPropagation(); const x = e.target as HTMLInputElement; if (x.dataset["cd"] === "time" && kalOpen) kalOpen.time = calDigits(x.value).trim(); });
    pop.addEventListener("change", (e) => e.stopPropagation());
    pop.addEventListener("keydown", (e) => kalKeys(e, el, say));
  }
  pop.innerHTML = head + body + foot;
  kalPlace(pop, wrap);
  if (o.view === "years") { const on = pop.querySelector<HTMLElement>(".cd-years [aria-pressed]"), box = pop.querySelector<HTMLElement>(".cd-years")!; if (on) box.scrollTop = on.offsetTop - box.clientHeight / 2 + on.clientHeight / 2; }
  if (focus || held) (pop.querySelector<HTMLElement>(held && was && !was.startsWith("day:") ? `[data-cd="${CSS.escape(was)}"]:not([disabled])` : "[data-none]") ?? pop.querySelector<HTMLElement>(o.view === "days" ? '.cd-grid button[tabindex="0"]' : '.cd-list [aria-pressed], .cd-list button:not([disabled])') ?? pop.querySelector<HTMLElement>("button:not([disabled])"))?.focus({ preventScroll: true });
}
/** Inside the screen, whichever side has room. */
function kalPlace(pop: HTMLElement, wrap: HTMLElement): void {
  pop.style.insetInlineStart = "0px"; pop.classList.remove("cd-up");
  const rtl = getComputedStyle(wrap).direction === "rtl", w = wrap.getBoundingClientRect(), scale = wrap.offsetWidth ? w.width / wrap.offsetWidth : 1; let scr: HTMLElement | null = wrap.parentElement;
  while (scr && scr !== document.body && !/(auto|scroll|hidden|clip)/.test(getComputedStyle(scr).overflowX + getComputedStyle(scr).overflowY)) scr = scr.parentElement;
  const s = (scr ?? document.documentElement).getBoundingClientRect(), left = Math.max(0, s.left), right = Math.min(innerWidth, s.right), p = pop.getBoundingClientRect(), gap = 4 * scale;
  const off = rtl ? (p.left < left + gap ? left + gap - p.left : 0) : (p.right > right - gap ? p.right - right + gap : 0); if (off) pop.style.insetInlineStart = `${-off / scale}px`;
  const below = Math.min(innerHeight, s.bottom) - w.bottom, above = w.top - Math.max(0, s.top); if (below < p.height && above > p.height) pop.classList.add("cd-up");
  pop.scrollIntoView({ block: "nearest" });
}
function kalAct(el: ClInput, say: () => CalT | undefined, a: string): void {
  const o = kalOpen; if (!o) return; const kind = el.calKind!, first = (d: string): string => `${d.slice(0, 7)}-01`, whole = (): string => { const g = /^([0-9]{1,2}):?([0-9]{2})$/.exec(o.time); return g && Number(g[1]) < 24 && Number(g[2]) < 60 ? `${o.pick}T${kal2(Number(g[1]))}:${g[2]}` : ""; };
  if (a === "prev" || a === "next") { o.at = calMove(first(o.at), { months: a === "prev" ? -1 : 1 }); o.view = "days"; }
  else if (a === "months") o.view = o.view === "months" ? "days" : "months";
  else if (a === "years") o.view = o.view === "years" ? (kind === "month" ? "months" : "days") : "years";
  else if (a.startsWith("m:")) { const v = `${o.at.slice(0, 4)}-${kal2(Number(a.slice(2)))}`; if (kind === "month") { kalSet(el, v); return; } o.at = calMove(o.at, { months: Number(a.slice(2)) - Number(o.at.slice(5, 7)) }); o.view = "days"; kalDraw(el, say, true); return; }
  else if (a.startsWith("y:")) { o.at = calMove(o.at, { months: (Number(a.slice(2)) - Number(o.at.slice(0, 4))) * 12 }); o.view = kind === "month" ? "months" : "days"; kalDraw(el, say, true); return; }
  else if (a === "clear") { kalSet(el, ""); return; }
  else if (a === "type") { (el as ClInput & { calType?: () => void }).calType?.(); return; }
  else if (a === "done" && kind === "days") { kalSet(el, o.many.join(", ")); return; }
  else if (a === "done") { const v = whole(), n = el.closest(".cd-box")?.querySelector<HTMLElement>(".cd-note"); if (!o.pick) return; if (!v) { if (n) n.textContent = say()?.("fd_cal_time_bad") ?? ""; return; } kalSet(el, v); return; }
  else if (a === "today" || a.startsWith("day:")) {
    const d = a === "today" ? calToday() : a.slice(4), why = calWhy(d, kalLimits(el));
    if (why) { const n = el.closest(".cd-box")?.querySelector<HTMLElement>(".cd-note"); if (n) n.textContent = kalWords(el, say()!, why); return; }
    if (kind === "day") { kalSet(el, d); return; } if (kind === "days") { o.many = o.many.includes(d) ? o.many.filter((x) => x !== d) : [...o.many, d].sort(); } else o.pick = d; o.at = d; o.view = "days";
  }
  kalDraw(el, say, true);
}
function kalKeys(e: KeyboardEvent, el: ClInput, say: () => CalT | undefined): void {
  const o = kalOpen; if (!o) return; if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); kalShut(); return; }
  const x = e.target as HTMLElement; if (x.dataset["cd"] === "time") { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); kalAct(el, say, "done"); } return; }
  if (e.key === "Tab") { const all = [...x.closest(".cd-pop")!.querySelectorAll<HTMLElement>("button:not([disabled]):not([tabindex='-1']), input")], i = all.indexOf(x), to = e.shiftKey ? i - 1 : i + 1; e.preventDefault(); all[(to + all.length) % all.length]?.focus(); return; }
  if (el.closest('[data-touch="no"]')) return;                       // the pad moves between the days as between all controls
  const rtl = getComputedStyle(x).direction === "rtl", side = rtl ? -1 : 1;
  if (o.view === "days" && x.dataset["cd"]?.startsWith("day:")) {
    const first = calFirstDay(kalLocale(el)), wd = (((kalAt(o.at).getUTCDay() + 6) % 7) - (first - 1) + 7) % 7, by: Record<string, { days?: number; months?: number }> = { ArrowLeft: { days: -side }, ArrowRight: { days: side }, ArrowUp: { days: -7 }, ArrowDown: { days: 7 }, Home: { days: -wd }, End: { days: 6 - wd }, PageUp: { months: e.shiftKey ? -12 : -1 }, PageDown: { months: e.shiftKey ? 12 : 1 } };
    const go = by[e.key]; if (!go) return; e.preventDefault(); e.stopPropagation(); if (go.days === 0) return; const to = calMove(o.at, go), yy = Number(to.slice(0, 4)); if (yy < CAL_RULES.years[0] || yy > CAL_RULES.years[1]) return; o.at = to; kalDraw(el, say, true); return;
  }
  const list = x.closest(".cd-list"); if (!list) return; const all = [...list.querySelectorAll<HTMLElement>("button:not([disabled])")], i = all.indexOf(x), cols = 3, d = e.key === "ArrowLeft" ? -side : e.key === "ArrowRight" ? side : e.key === "ArrowUp" ? -cols : e.key === "ArrowDown" ? cols : e.key === "Home" ? -i : e.key === "End" ? all.length - 1 - i : 0;
  if (d) { e.preventDefault(); e.stopPropagation(); all[Math.max(0, Math.min(all.length - 1, i + d))]?.focus(); }
}
if (typeof document !== "undefined") document.addEventListener("pointerdown", (e) => {
  if (!kalOpen) return; const x = e.target as Element | null; if (x?.closest?.(".padkey, .cd-pop") || x?.closest?.(".cd-box.on")) return; kalShut(false);
}, true);
/** A buttons-only device's Back closes the calendar first (ts/src/devicemode.ts padPress). */
export const calBack = (): boolean => { if (!kalOpen || !document.querySelector(".cd-pop")) return false; kalShut(); return true; };
