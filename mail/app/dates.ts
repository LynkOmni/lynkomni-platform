/** How the calendar says days, times and what comes back, in the reader's own language and clock. */
import type { Word } from "./words.js";
import { DAY, momentOf, readRepeat, wallOf } from "../src/when.js";

export type Say = (w: Word, x?: Record<string, string | number>) => string;
export const myZone = (): string => { try { return new Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
/** The day of a moment here, as the number a clock without a zone would give at midnight. */
export const dayOf = (ms: number): number => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
/** Midnight of that day here. */
export const dawn = (day: number): number => { const d = new Date(day); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime(); };
const F = new Map<string, Intl.DateTimeFormat>(), f = (o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => { const k = JSON.stringify(o); let x = F.get(k); if (!x) F.set(k, x = new Intl.DateTimeFormat([], o)); return x; };
export const dayText = (day: number, o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }): string => f({ ...o, timeZone: "UTC" }).format(day);
export const timeText = (ms: number, zone = ""): string => f({ hour: "numeric", minute: "2-digit", ...(zone ? { timeZone: zone } : {}) }).format(ms);
export const longDay = (day: number): string => dayText(day, { weekday: "long", day: "numeric", month: "long", ...(new Date(day).getUTCFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
/** Which day starts the week here. */
export function weekStart(): number { try { const l = new Intl.Locale(navigator.language) as unknown as { getWeekInfo?(): { firstDay: number }; weekInfo?: { firstDay: number } }; return ((l.getWeekInfo?.() ?? l.weekInfo)?.firstDay ?? 1) % 7; } catch { return 1; } }
export const dayNames = (long: "long" | "short" | "narrow" = "short"): string[] => Array.from({ length: 7 }, (_x, i) => dayText(Date.UTC(2023, 0, 1 + i), { weekday: long }));
/** When something is, in one line: "Monday 4 January, 09:00 to 10:00". `zone` is added when it is not the reader's own and the clock differs. */
export function whenText(e: { day: boolean; start: number; end: number; zone?: string }, t: Say): string {
  if (e.day) { const last = e.end - DAY; return last > e.start ? t("ca_from_to", { a: longDay(e.start), b: longDay(last) }) : longDay(e.start); } const a = dayOf(e.start), b = dayOf(e.end), here = a === b || e.end === dawn(a + DAY) ? `${longDay(a)}, ${e.end > e.start ? t("ca_from_to", { a: timeText(e.start), b: timeText(e.end) }) : timeText(e.start)}` : t("ca_from_to", { a: `${longDay(a)}, ${timeText(e.start)}`, b: `${longDay(b)}, ${timeText(e.end)}` });
  const z = e.zone; return z && z !== "UTC" && wallOf(e.start, z) !== wallOf(e.start, myZone()) ? `${here} (${t("ca_there", { t: timeText(e.start, /^[+-]/.test(z) ? "UTC" : z), z: z.split("/").pop()!.replace(/_/g, " ") })})` : here;
}
const nth = (n: number, t: Say): string => t(n === -1 ? "rp_last" : (`rp_${Math.min(4, Math.max(1, Math.abs(n)))}` as Word));
/** What a rule means, in words. */
export function repeatText(rule: string, t: Say): string {
  const r = rule ? readRepeat(rule, "UTC") : null; if (!r) return ""; const names = dayNames("long"), days = r.days.filter((d) => !d.nth).map((d) => d.day), work = r.often === "week" && days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d)); let s = work && r.each === 1 ? t("rp_work") : t(`rp_${r.often}${r.each > 1 ? "_n" : ""}` as Word, { n: r.each });
  if (!work && r.often === "week" && days.length) s = t("rp_on", { x: s, d: [...days].sort((a, b) => (a + 6) % 7 - (b + 6) % 7).map((d) => names[d]).join(", ") }); if (r.often === "month" && r.days.length) s = t("rp_on", { x: s, d: r.days.map((d) => d.nth ? t("rp_nth", { n: nth(d.nth, t), d: names[d.day]! }) : names[d.day]).join(", ") }); if (r.often === "month" && r.monthDays.length) s = t("rp_on", { x: s, d: r.monthDays.map((d) => d < 0 ? t("rp_last_day") : t("rp_mday", { n: d })).join(", ") });
  return r.count !== null ? t("rp_times", { x: s, n: r.count }) : r.until !== null ? t("rp_till", { x: s, d: dayText(r.until - (r.until % DAY + DAY) % DAY, { day: "numeric", month: "short", year: "numeric" }) }) : s;
}
export const beforeText = (m: number, day: boolean, t: Say): string => m < 0 || day ? m <= 0 ? t("rm_same", { t: timeText(new Date(2026, 0, 1, 0, -m).getTime()) }) : t("rm_days", { n: Math.max(1, Math.ceil(m / 1440)) }) : m === 0 ? t("rm_now") : m % 1440 === 0 ? t(m === 1440 ? "rm_day" : "rm_days", { n: m / 1440 }) : m % 60 === 0 ? t(m === 60 ? "rm_hour" : "rm_hours", { n: m / 60 }) : t("rm_min", { n: m });
const two = (n: number): string => String(n).padStart(2, "0");
/** The forms the date and time boxes of a browser use, and back. A wall time in, a wall time out. */
export const dateBox = (wall: number): string => new Date(wall).toISOString().slice(0, 10), timeBox = (wall: number): string => { const d = new Date(wall); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
export const fromBoxes = (date: string, time = "00:00"): number | null => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date), h = /^(\d\d):(\d\d)/.exec(time); if (!m || !h) return null; const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(h[1]), Number(h[2])); return Number.isFinite(t) ? t : null; };
export { DAY, momentOf, wallOf };
