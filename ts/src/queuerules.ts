/** What the owner sets for a section and for the place in LynkQueue (EVERY OPTION, piece 1): the TypeScript twin of core/queue_rules.py, checked
 *  against contract/vectors/queue-rules.v1.json. {} is everything as it always was. */
import { minutesLeft } from "./queue.js";
import { QUEUE_RULES } from "./queuerules.generated.js";

export type QuDays = readonly (readonly [number, number] | null)[];
export type QuWay = "list" | "longest" | "goal";
export interface QuRule { days?: QuDays; stop?: boolean; most?: number; usual?: number; goal?: number; near?: number; note?: string; group?: string; kiosk?: boolean; /** Minutes for paperwork after each person. */ paperwork?: number; /** What a counter can say was done. */ done?: readonly string[]; /** How many people may come with one ticket. */ party?: number; /** Its name in other languages. */ names?: Readonly<Record<string, string>> }
export interface QuPlaceRule { order?: QuWay; hours?: readonly (readonly [number, number, QuWay])[] }
interface QurReg { order: readonly QuWay[]; order_hours: number; note: number; group: number; counter: number; most: readonly [number, number]; usual: readonly [number, number]; goal: readonly [number, number]; near: readonly [number, number]; paperwork: readonly [number, number]; done: number; done_name: number; visit: number; later: readonly [number, number]; send: readonly QuSend[]; off: readonly string[]; notice: readonly QuNoticeKind[]; notice_words: number; notice_minutes: readonly [number, number]; where: number; party: readonly [number, number]; name: number; last_called: readonly [number, number]; sizes: readonly QuSize[]; ask: readonly string[]; by: readonly QuBy[]; spans: readonly QuSpan[] }
export type QuNoticeKind = "late" | "slow" | "own"; export type QuSize = "normal" | "large"; export type QuBy = "section" | "counter" | "hour" | "day"; export type QuSpan = "today" | "yesterday" | "d7" | "d30" | "month";
export interface QuNotice { kind: QuNoticeKind; minutes?: number; text?: string; until: number; sections?: readonly string[] }
export interface QuScreen { sections?: readonly string[]; last?: number; minutes?: boolean; clock?: boolean; size?: QuSize }
export interface QuPast { section: string; counter: string | null; hour: number; day: number; state: string; wait: number | null }
export type QuLine7 = [string | number | null, number, number, number, number, number, number | null];
export type QuSend = "arrival" | "priority" | "last";
/** Where a waiting ticket stands apart from the rest: for these counters only, set aside until the person is back, or not before a minute. */
export interface QuHold { only?: readonly string[] | null; aside?: boolean; notBefore?: number | null }
export const QUR = QUEUE_RULES as unknown as QurReg;
const QUR_FIELDS = ["days", "stop", "most", "usual", "goal", "near", "note", "group", "kiosk", "paperwork", "done", "party", "names"];
const qurPair = (p: unknown): boolean => Array.isArray(p) && p.length === 2 && p.every((m) => Number.isInteger(m) && m >= 0 && m <= 1440);

/** A whole number typed in the digits of any script; NaN when it is not one. */
export const quTyped = (s: string): number => { const t = [...s.trim()].map((c) => { if (!/\p{Nd}/u.test(c)) return c; let z = c.codePointAt(0)!; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && c.codePointAt(0)! - z < 9) z--; return String(c.codePointAt(0)! - z); }).join(""); return /^\d{1,6}$/.test(t) ? Number(t) : NaN; };
export function quRuleWrong(r: QuRule): string[] {
  const v = r as Record<string, unknown>, has = (k: string): boolean => v[k] !== undefined && v[k] !== null, d = v["days"], out = Object.keys(v).filter((k) => !QUR_FIELDS.includes(k));
  if (has("days") && !(Array.isArray(d) && d.length === 7 && d.every((p) => p === null || qurPair(p)) && d.some(Boolean))) out.push("days");
  for (const k of ["most", "usual", "goal", "near", "paperwork", "party"] as const) if (has(k) && !(Number.isInteger(v[k]) && (v[k] as number) >= QUR[k][0] && (v[k] as number) <= QUR[k][1])) out.push(k);
  for (const k of ["note", "group"] as const) if (has(k) && !(typeof v[k] === "string" && [...(v[k] as string).trim()].length <= QUR[k])) out.push(k);
  if (has("done") && quNamesWrong(v["done"])) out.push("done");
  const n = v["names"]; if (has("names") && !(typeof n === "object" && !Array.isArray(n) && Object.keys(n as object).length >= 1 && Object.keys(n as object).length <= 60 && Object.entries(n as object).every(([k, x]) => /^[a-z]{2,3}(-[A-Z][A-Za-z]{1,3})?$/.test(k) && typeof x === "string" && x.trim().length >= 1 && [...x.trim()].length <= QUR.name))) out.push("names");
  return [...out, ...["stop", "kiosk"].filter((k) => has(k) && typeof v[k] !== "boolean")];
}
export const quPartyOk = (r: QuRule, n: number): boolean => Number.isInteger(n) && n >= 1 && n <= (r.party ?? 1);
export function quNamesWrong(v: unknown): boolean {
  return !(Array.isArray(v) && v.length >= 1 && v.length <= QUR.done && v.every((x) => typeof x === "string" && x.trim().length >= 1 && [...x.trim()].length <= QUR.done_name) && new Set(v.map((x: string) => x.trim().toLowerCase())).size === v.length);
}
export const quVisitWrong = (sections: readonly string[], known: readonly string[]): boolean => !(sections.length >= 1 && sections.length <= QUR.visit && new Set(sections).size === sections.length && sections.every((x) => known.includes(x)));
export const quInLine = (t: QuHold, now: number): boolean => !t.aside && (t.notBefore ?? 0) <= now;
export const quAtCounter = (t: QuHold, counter: string, own: boolean, now: number): boolean => quInLine(t, now) && (t.only?.length ? t.only.includes(counter) : !own);
/** Seconds a counter still has for the paperwork of the last person; 0 when the next one can be called. */
export const quPaperwork = (minutes: number | undefined, doneS: number | null, nowS: number): number => (minutes && doneS !== null ? Math.max(0, minutes * 60 - (nowS - doneS)) : 0);
export function quNoticeWrong(n: { kind?: string; minutes?: number; text?: string; for?: number }): string[] {
  const span = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= QUR.notice_minutes[0] && (v as number) <= QUR.notice_minutes[1], out = (QUR.notice as readonly unknown[]).includes(n.kind) ? [] : ["kind"];
  if (n.kind === "late" && !span(n.minutes)) out.push("minutes"); if (n.kind === "own" && !(typeof n.text === "string" && n.text.trim().length >= 1 && [...n.text.trim()].length <= QUR.notice_words)) out.push("text");
  return span(n.for) ? out : [...out, "for"];
}
export const quNoticeOn = (n: QuNotice | null | undefined, section: string, now: number): boolean => !!n && now < n.until && (!n.sections?.length || n.sections.includes(section));
export function quScreenWrong(c: QuScreen, known: readonly string[]): string[] {
  const out = Object.keys(c).filter((k) => !["sections", "last", "minutes", "clock", "size"].includes(k)); if ((c.sections ?? []).some((x) => !known.includes(x))) out.push("sections");
  if (c.last !== undefined && !(Number.isInteger(c.last) && c.last >= QUR.last_called[0] && c.last <= QUR.last_called[1])) out.push("last"); return QUR.sizes.includes(c.size ?? "normal") ? out : [...out, "size"];
}
/** One line for each section, counter, hour or day: tickets, served, missed, left, not served, the usual wait in whole minutes. Never by person. */
export function quReport(rows: readonly QuPast[], by: QuBy): { rows: QuLine7[]; busiest_hour: number | null } {
  const g = new Map<string | number | null, number[]>(), hours = new Map<number, number>();
  for (const r of rows) {
    const x = g.get(r[by]) ?? [0, 0, 0, 0, 0, 0, 0]; g.set(r[by], x); x[0]!++; hours.set(r.hour, (hours.get(r.hour) ?? 0) + 1); const i = ["served", "missed", "left", "not_served_today"].indexOf(r.state); if (i >= 0) x[i + 1]!++;
    if (r.wait !== null) { x[5]! += r.wait; x[6]!++; }
  }
  const keys = [...g.keys()].sort((a, b) => (a === null ? -1 : b === null ? 1 : a < b ? -1 : a > b ? 1 : 0)), busy = [...hours].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  return { rows: keys.map((k) => { const x = g.get(k)!; return [k, x[0]!, x[1]!, x[2]!, x[3]!, x[4]!, x[6] ? Math.floor((x[5]! / x[6]! + 30) / 60) : null]; }), busiest_hour: busy ? busy[0] : null };
}
export function quPlaceWrong(p: QuPlaceRule): string[] {
  const h = (p.hours ?? []) as unknown as unknown[][], out = QUR.order.includes(p.order ?? "list") ? [] : ["order"];
  if (h.length > QUR.order_hours || h.some((x) => !(Array.isArray(x) && x.length === 3 && qurPair(x.slice(0, 2)) && x[0] !== x[1] && (QUR.order as readonly unknown[]).includes(x[2])))) out.push("hours"); return out;
}
/** Minutes until it closes, or null when it is closed now; last night's late hours still count after midnight. weekday: 0 is Monday. */
export function quMinutesLeft(opens: number, closes: number, days: QuDays | undefined, weekday: number, minute: number): number | null {
  if (!days) return minutesLeft(opens, closes, minute);
  const y = days[(weekday + 6) % 7], d = days[weekday], n = days[(weekday + 1) % 7], late = y ? y[1] % 1440 : 0;
  if (y && late < y[0] && minute < late) return late - minute; if (!d) return null; const [o, c] = d;
  if (o % 1440 === c % 1440) return n && n[0] % 1440 === n[1] % 1440 ? 1440 : 1440 - minute;
  if (o < c) return o <= minute && minute < c ? c - minute : null; return minute >= o ? 1440 - minute + c : null;
}
export function quOpensIn(opens: number, days: QuDays | undefined, weekday: number, minute: number): number {
  if (!days) return 1440 - ((minute - opens + 1440) % 1440);
  for (let k = 0; k < 8; k++) { const d = days[(weekday + k) % 7]; if (d && k * 1440 + d[0] > minute) return k * 1440 + d[0] - minute; } return 7 * 1440;
}
export function quRuleWhy(lastBefore: number, r: QuRule, left: number | null, given: number): string {
  return left === null ? "section_closed" : r.stop ? "no_new_tickets" : r.most && given >= r.most ? "day_full" : left < 1440 && lastBefore > 0 && left <= lastBefore ? "after_last_ticket_time" : "";
}
export function quWay(p: QuPlaceRule, minute: number): QuWay {
  for (const [a, b, w] of p.hours ?? []) if (a < b ? a <= minute && minute < b : minute >= a || minute < b) return w; return p.order ?? "list";
}
export interface QuLane { ids: readonly string[]; at: Readonly<Record<string, number>>; goal: number | null }
/** The line of a counter that serves several sections; each section keeps its own fair order inside. */
export function quCounterOrder(lines: readonly QuLane[], how: QuWay): string[] {
  if (how === "list" || lines.length < 2) return lines.flatMap((x) => [...x.ids]); const at = lines.map(() => 0), out: string[] = [];
  for (;;) {
    let best = -1, key: [number, number] = [2, 0];
    lines.forEach((x, n) => { const id = x.ids[at[n]!]; if (id === undefined) return; const t = x.at[id]!, k: [number, number] = how === "longest" ? [0, t] : x.goal ? [0, t + x.goal] : [1, t]; if (best < 0 || k[0] < key[0] || (k[0] === key[0] && k[1] < key[1])) { best = n; key = k; } });
    if (best < 0) return out; out.push(lines[best]!.ids[at[best]!]!); at[best]!++;
  }
}
