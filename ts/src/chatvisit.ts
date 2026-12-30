/** What a visitor finds in a business's chat besides writing (catalog/chat-world.v1.json reach.site.visit; core/chat_visit.py is the reference): a
 *  notice for everybody until its day, the place in line with an honest estimate, the business's approved answers to search in, first words that wait
 *  in the box, and whether they came from one of the business's own websites. Nothing here keeps anything about a visitor. */
import { CHAT_WORLD } from "./chatworld.generated.js";
import { caTokens } from "./chatplain.js";

export const CVI = CHAT_WORLD.reach.site.visit;
export interface CvNotice { text: string; ends: string }
export interface CvCard { id: string; title: string; texts: Record<string, { ask: string[]; answer: string }> }
export interface CvFound { id: string; title: string; answer: string }

const cvDay = (d: string): number | null => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null; const n = Date.parse(`${d}T00:00:00Z`); return Number.isNaN(n) || new Date(n).toISOString().slice(0, 10) !== d ? null : n / 86_400_000; };
/** What is wrong with a notice, or "". An empty one takes it away. */
export function cvNoticeWhy(text: string, ends: string, today: string): "" | "notice" | "day" {
  if (!text.trim()) return ""; if ([...text.trim()].length > CVI.notice_chars) return "notice";
  const d = cvDay(ends), t = cvDay(today); return d !== null && t !== null && d - t >= 0 && d - t <= CVI.notice_days_max ? "" : "day";
}
/** The words every visitor reads today, or "". */
export const cvNotice = (n: CvNotice | null, today: string): string => { const d = n ? cvDay(n.ends) : null; return n && d !== null && d >= (cvDay(today) ?? Infinity) ? n.text : ""; };

/** A website's address as typed, only its name kept: "https://www.Shop.com/page" is "shop.com". "" when it is no website. */
export function cvHost(typed: string): string {
  let h = typed.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, "").replace(/[/?#].*$/s, "").replace(/:\d+$/, ""); if (h.startsWith("www.")) h = h.slice(4);
  return h.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(h) ? h : "";
}
/** The beginning of a page's path, such as /contact; "" when it is none. */
export const cvPage = (typed: string): string => { const p = typed.trim(); return p.length <= CVI.page_chars && /^\/[A-Za-z0-9._~%/-]*$/.test(p) ? p : ""; };
/** Did the visitor come from one of the business's own websites? Yes too when it named none, or when the browser does not say. */
export const cvOurs = (hosts: readonly string[], cameFrom: string): boolean => { const h = cameFrom ? cvHost(cameFrom) : ""; return !hosts.length || !h || hosts.some((x) => h === x || h.endsWith(`.${x}`)); };

/** The one message a business shows first, on pages that begin so, after some seconds (reach.site.visit.greet). */
export interface CvGreet { text: string; page: string; after: number }
/** What is wrong with it, or "". One without words takes it away. */
export function cvGreetWhy(g: CvGreet): "" | "greet" | "greet_page" | "choice" {
  const R = CVI.greet; if (!g.text.trim()) return ""; if ([...g.text.trim()].length > R.chars) return "greet"; return !cvPage(g.page) ? "greet_page" : (R.after as readonly number[]).includes(g.after) ? "" : "choice";
}
/** The words that show on this page now, or "": the same for everybody. */
export const cvGreets = (g: CvGreet | null, atPage: string, seconds: number, open: boolean): string => (g && open && seconds >= g.after && atPage.startsWith(g.page) ? g.text : "");
/** The lines for the business's own website that show it. They ask nobody and keep nothing. */
export function cvGreetCode(g: CvGreet | null, side: string, shut: string, all: string): string {
  if (!g) return ""; const js = (x: string): string => JSON.stringify(x).replace(/</g, "\\u003C").replace(/[\u2028\u2029]/g, " "), tag = "script", v: Record<string, string> = { s: `<${tag}>`, e: `</${tag}>`, page: js(g.page), text: js(g.text), wait: String(g.after), side, shut: js(shut), all: js(all) };
  return CVI.greet.code.replace(/\{(s|e|page|text|wait|side|shut|all)\}/g, (_m, k: string) => v[k]!);
}

/** The place in line and about how many minutes. waits: how long the last chats waited; had: the place shown before, never gone back behind. */
export function cvLine(ahead: number, waits: readonly number[], waited: number, had: number | null): { place: number; minutes: number | null } {
  const last = waits.slice(-CVI.line_last).sort((a, b) => a - b), left = last.length >= CVI.line_min ? last[Math.floor((last.length - 1) / 2)]! - waited : 0;
  return { place: had === null ? ahead + 1 : Math.min(ahead + 1, had), minutes: left <= 0 ? null : left <= 10 ? left : Math.ceil(left / 5) * 5 };
}

const cvMatch = (phrase: string, asked: Set<string>, lang: string): number => { const p = caTokens(phrase, lang); let n = 0; for (const x of p) if (asked.has(x)) n++; return p.size ? Math.floor(n * 10_000 / p.size) : 0; };
/** The approved answers that fit what a visitor looks for, best first; nothing when nothing fits well enough. */
export function cvFind(cards: readonly CvCard[], text: string, lang: string): CvFound[] {
  const asked = caTokens(text, lang); if (!asked.size) return [];
  const fit = (c: CvCard): number => Math.max(...[c.title, ...c.texts[lang]!.ask].map((a) => Math.max(cvMatch(a, asked, lang), cvMatch(text, caTokens(a, lang), lang))));
  return cards.filter((c) => c.texts[lang]).map((c) => ({ c, s: fit(c) })).filter((x) => x.s >= CVI.found_bp).sort((a, b) => b.s - a.s || (a.c.id < b.c.id ? -1 : 1)).slice(0, CVI.found_max).map(({ c }) => ({ id: c.id, title: c.title, answer: c.texts[lang]!.answer }));
}

/** The opening hours in words, in the reader's own way: days that follow each other as from and to. allDay: the words for a day that never closes. */
export function cvDays(cal: { days: readonly number[]; open: number; close: number }, lang: string, allDay = ""): string[] {
  const time = new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }), day = new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" }), of = (d: number): number => Date.UTC(2026, 0, 4 + d), runs: [number, number][] = [];
  for (const d of [...new Set(cal.days)].sort((a, b) => a - b)) { const l = runs.at(-1); if (l && l[1] === d - 1) l[1] = d; else runs.push([d, d]); }
  if (!runs.length) return []; const days = new Intl.ListFormat(lang, { type: "conjunction" }).format(runs.map(([a, b]) => (a === b ? day.format(of(a)) : day.formatRange(of(a), of(b)))));
  return [`${days}: ${allDay && cal.open <= 0 && cal.close >= 1440 ? allDay : time.formatRange(cal.open * 60_000, Math.min(cal.close, 1439) * 60_000)}`];
}

/** The small script beside the button, when it is left out on some pages or while closed. It asks nobody and keeps nothing. */
export function cvWhen(o: { pages: readonly string[]; hours: { days: readonly number[]; open: number; close: number } | null; zone: string }): string {
  const h = o.hours && (o.hours.open > 0 || o.hours.close < 1440 || new Set(o.hours.days).size < 7) ? o.hours : null; if (!o.pages.length && !h) return "";   // open day and night: never left out for the hour
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], tag = "script";
  const v: Record<string, string> = { s: `<${tag}>`, e: `</${tag}>`, pages: JSON.stringify(o.pages), days: JSON.stringify(h ? h.days.map((d) => names[d - 1]) : []), zone: o.zone, open: String(h?.open ?? 0), close: String(h?.close ?? 1440) };
  return CVI.code_when.replace(/\{(s|e|pages|days|zone|open|close)\}/g, (_m, k: string) => v[k]!);
}
