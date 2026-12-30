/** Timecards of LynkAttend (EVERY OPTION, piece 1): the twin of core/attend_rules.py on catalog/attend-rules.v1.json, checked on
 *  contract/vectors/attend-rules.v1.json. Days are whole day numbers since 1970; minutes count from midnight of the record's own day. */
import { ATTEND_RULES } from "./attendrules.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export const ATCR = ATTEND_RULES;
export interface AtcRec { id: string; day: number; in: number; out: number | null; gone?: boolean }
export interface AtcRule { step?: number; meal?: { after: number; minutes: number } }
export interface AtcDay { day: number; exact: number; step: number; meal: number; open: number }
export interface AtcCard { days: AtcDay[]; exact: number; rounded: number; counted: number; open: number }
export type AtcState = "waiting" | "person" | "manager" | "both" | "changed";
export type AtcSpan = (typeof ATTEND_RULES.spans)[number];
export type AtcWhy = (typeof ATTEND_RULES.why)[number];
const atcWhole = (v: unknown, [lo, hi]: readonly [number, number]): boolean => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

export function atcRuleWrong(r: AtcRule): string[] {
  const out = Object.keys(r).filter((k) => k !== "step" && k !== "meal"), m = r.meal as Record<string, unknown> | undefined;
  if (r.step !== undefined && !(ATCR.steps as readonly number[]).includes(r.step)) out.push("step");
  if (m !== undefined && !(Object.keys(m).sort().join() === "after,minutes" && atcWhole(m["after"], ATCR.meal_after) && atcWhole(m["minutes"], ATCR.meal_minutes))) out.push("meal");
  return out;
}
export const atcRounded = (minute: number, step: number): number => Math.floor((minute + Math.floor(step / 2)) / step) * step;
/** The days of a card with their minutes, and its totals. When rounding would take time from the person, the exact minutes count. */
export function atcCard(records: readonly AtcRec[], rule: AtcRule, whole: readonly number[] = []): AtcCard {
  const days = new Map<number, AtcDay>(), step = rule.step || 1; let open = 0;
  for (const r of records.filter((x) => !x.gone)) {
    let d = days.get(r.day); if (!d) days.set(r.day, (d = { day: r.day, exact: 0, step: 0, meal: 0, open: 0 }));
    if (r.out === null) { d.open++; open++; continue; } d.exact += r.out - r.in; d.step += atcRounded(r.out, step) - atcRounded(r.in, step);
  }
  const rows = [...days.values()].sort((a, b) => a.day - b.day), m = rule.meal; if (m) for (const d of rows) if (!whole.includes(d.day) && d.exact > m.after) d.meal = Math.min(m.minutes, d.exact - m.after);
  const exact = rows.reduce((n, d) => n + d.exact - d.meal, 0), rounded = rows.reduce((n, d) => n + Math.max(0, d.step - d.meal), 0);
  return { days: rows, exact, rounded, counted: Math.max(exact, rounded), open };
}
/** The fingerprint of what a card says: an answer counts only for the card as it was. */
export function atcMark(records: readonly AtcRec[], rule: AtcRule, whole: readonly number[] = []): string {
  const key = (r: AtcRec): string => r.id, rows = [...records].sort((a, b) => (key(a) < key(b) ? -1 : 1)).map((r) => [r.id, r.day, r.in, r.out, r.gone === true]), m = rule.meal;
  return shaHex(sha256(shaUtf8(JSON.stringify([rows, rule.step || 1, m ? [m.after, m.minutes] : null, [...whole].sort((a, b) => a - b)]))));
}
export function atcState(mark: string, person: { mark: string } | null, manager: { mark: string } | null): AtcState {
  const p = person?.mark === mark, m = manager?.mark === mark; if ((person && !p) || (manager && !m)) return "changed";
  return p && m ? "both" : p ? "person" : m ? "manager" : "waiting";
}
export function atcAnswerNo(by: string, person: string, asManager: boolean, open: number, lastDay: number, today: number): "own" | "not_yours" | "not_over" | "open" | null {
  if (asManager && by === person) return "own"; if (!asManager && by !== person) return "not_yours"; return lastDay >= today ? "not_over" : open ? "open" : null;
}
export function atcFixNo(start: number, end: number | null, others: readonly (readonly [number, number | null])[], now: number, why: string): "why" | "order" | "ahead" | "long" | "twice" | null {
  if (!(ATCR.why as readonly string[]).includes(why)) return "why"; if (end !== null && end <= start) return "order"; if (start > now || (end !== null && end > now)) return "ahead";
  if (end !== null && end - start > ATCR.longest_minutes) return "long"; return others.some(([a, b]) => start < (b ?? now + 1) && a < (end ?? now + 1)) ? "twice" : null;
}
export function atcSpan(name: AtcSpan, today: number): [number, number] {
  const monday = today - (today + 3) % 7, D = 86_400_000, t = new Date(today * D), y = t.getUTCFullYear(), m = t.getUTCMonth(), day = (a: number, b: number, c: number): number => Date.UTC(a, b, c) / D;
  return name === "week" ? [monday, monday + 6] : name === "last_week" ? [monday - 7, monday - 1] : name === "two_weeks" ? [monday - 14, monday - 1] : name === "month" ? [day(y, m, 1), day(y, m + 1, 0)] : [day(y, m - 1, 1), day(y, m, 0)];
}
