/** One report as finished lines, for the cloud: the same program as the screens draws it, so a link shows what the business sees
 *  (services/query_show.py). No keys, no network, nothing kept. */
import { qyWorld } from "./queryload.js";
import type { QyScreen } from "./queryload.js";
import { QueryView } from "./queryview.js";
import type { QyShown } from "./querysample.js";

export interface QyReportJob { screen: QyScreen; sheet: { name: string; note: string; parts: string[] }; lang: string; words: Record<string, string>; now: number }
/** Numbers, days and money as the page's own language writes them. */
export function qyJob(j: QyReportJob): Omit<QyShown, "until" | "look" | "day"> {
  const loc = (() => { try { return new Intl.Locale(j.lang).toString(); } catch { return "en"; } })(), day = (s: string, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(loc, { ...o, calendar: "gregory", timeZone: "UTC" }).format(new Date(`${s}T00:00:00Z`)), names = (type: "language" | "region") => (x: string): string => { try { return new Intl.DisplayNames([loc], { type }).of(x) ?? x; } catch { return x; } };
  const v = new QueryView({
    t: (k, given) => Object.entries(given ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), j.words[k] ?? ""), num: (n) => new Intl.NumberFormat(loc).format(n), money: (c) => new Intl.NumberFormat(loc, { style: "currency", currency: "USD" }).format(c / 100),
    day: (d) => day(d, { day: "numeric", month: "short", year: "numeric" }), month: (m, y) => day(`${y ?? 2026}-${String(m).padStart(2, "0")}-01`, { month: "long", ...(y ? { year: "numeric" } : {}) }), weekday: (n) => day(`2026-12-${28 + n > 31 ? n + 21 : n + 28}`, { weekday: "long" }), tongue: names("language"), land: names("region"), chip: (s) => s,
  }, qyWorld(j.screen, () => j.now));
  return { ...v.shownOf(j.sheet), lang: j.lang };
}
