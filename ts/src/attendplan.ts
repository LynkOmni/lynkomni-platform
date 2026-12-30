/** The plan of LynkAttend (EVERY OPTION, piece 2): the twin of core/attend_plan.py on catalog/attend-rules.v1.json "plan", checked on
 *  contract/vectors/attend-rules.v1.json. Days are whole day numbers since 1970; minutes count from midnight; a shift may end after 1440. */
import { ATTEND_RULES } from "./attendrules.generated.js";

export const ATPL = ATTEND_RULES.plan;
export interface AplShift { name: string; start: number; end: number }
export interface AplPattern { name: string; days: (string | null)[] }
export interface AplPlan { pattern: string; from: number; changed: Record<number, string | null> }
export type AplPart = (typeof ATTEND_RULES.plan.parts)[number];
export interface AplLeave { person: string; from: number; to: number; part: AplPart }
export interface AplNeed { from: number; to: number; people: number }
export interface AplHand { who: string; takes: string; from: number; to: number }
export type AplWhat = "leave" | "half" | "changed" | "closed" | "shift" | "off" | "none";
const aplnWhole = (v: unknown, lo: number, hi: number): boolean => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const aplnName = (v: unknown): boolean => typeof v === "string" && [...v.trim()].length >= 1 && [...v.trim()].length <= ATPL.name;
export const aplnMonday = (day: number): number => day - ((day + 3) % 7);

export const aplnShiftWrong = (s: AplShift): string[] => [...(aplnName(s.name) ? [] : ["name"]), ...(aplnWhole(s.start, 0, 1439) && Number.isInteger(s.end) && s.end > s.start && s.end - s.start <= ATPL.shift_minutes ? [] : ["times"])];
export function aplnPatternWrong(p: AplPattern, shifts: readonly string[]): string[] {
  const d = p.days, ok = d.length % 7 === 0 && aplnWhole(d.length / 7, ATPL.weeks[0], ATPL.weeks[1]) && d.every((x) => x === null || shifts.includes(x)) && d.some((x) => x !== null); return [...(aplnName(p.name) ? [] : ["name"]), ...(ok ? [] : ["days"])];
}
/** What a person's day is, and its shift. */
export function aplnDay(plan: AplPlan | null | undefined, patterns: Readonly<Record<string, { days: readonly (string | null)[] }>>, day: number, leaves: readonly AplLeave[] = [], closed: readonly number[] = []): [AplWhat, string | null] {
  const part = leaves.find((x) => x.from <= day && day <= x.to)?.part; if (part === "whole") return ["leave", null];
  let what: AplWhat, s: string | null = null; const c = plan?.changed[day];
  if (c !== undefined) { s = c; what = c === null ? "off" : "changed"; } else if (closed.includes(day)) what = "closed";
  else { const p = plan ? patterns[plan.pattern] : undefined; if (!plan || !p || day < aplnMonday(plan.from)) what = "none"; else { s = p.days[(day - aplnMonday(plan.from)) % p.days.length] ?? null; what = s === null ? "off" : "shift"; } }
  return part && s !== null ? ["half", s] : [what, s];
}
export function aplnRestShort(row: readonly (readonly [number, string | null])[], shifts: Readonly<Record<string, { start: number; end: number }>>): number[] {
  const out: number[] = []; let last: number | null = null; for (const [day, id] of row) { const s = id === null ? undefined : shifts[id]; if (!s) continue; const a = day * 1440 + s.start; if (last !== null && a - last < ATPL.rest_minutes) out.push(day); last = day * 1440 + s.end; } return out;
}
export const aplnNeedWrong = (n: AplNeed): string[] => (aplnWhole(n.from, 0, 1439) && aplnWhole(n.to, 1, 1440) && n.from < n.to && aplnWhole(n.people, ATPL.need[0], ATPL.need[1]) ? [] : ["need"]);
export function aplnCover(spans: readonly (readonly [number, number])[], needs: readonly AplNeed[]): [number, number, number][] {
  return Array.from({ length: 24 }, (_, h): [number, number, number] => { const a = h * 60, b = a + 60; return [h, spans.filter(([x, y]) => x <= a && y >= b).length, Math.max(0, ...needs.filter((n) => n.from < b && n.to > a).map((n) => n.people))]; }).filter(([, x, y]) => x || y);
}
export function aplnLeaveWrong(l: AplLeave, others: readonly AplLeave[]): "days" | "part" | "twice" | null {
  if (!Number.isInteger(l.from) || !Number.isInteger(l.to) || l.to < l.from || l.to - l.from >= ATPL.leave_days) return "days"; if (!(ATPL.parts as readonly string[]).includes(l.part) || (l.part !== "whole" && l.from !== l.to)) return "part";
  return others.some((x) => l.from <= x.to && x.from <= l.to && (l.part === "whole" || x.part === "whole" || l.part === x.part)) ? "twice" : null;
}
export const aplnAway = (leaves: readonly AplLeave[], day: number): string[] => [...new Set(leaves.filter((x) => x.from <= day && day <= x.to).map((x) => x.person))].sort();
export function aplnOver(leaves: readonly AplLeave[], most: number | null, first: number, last: number): [number, number][] {
  const out: [number, number][] = []; if (most !== null) for (let d = first; d <= last; d++) { const n = aplnAway(leaves, d).length; if (n > most) out.push([d, n]); } return out;
}
export const aplnHandWrong = (h: AplHand, today: number): boolean => !(h.who && h.takes && h.who !== h.takes && Number.isInteger(h.from) && Number.isInteger(h.to) && h.from <= h.to && h.to >= today && h.to - h.from < ATPL.hand_days);
export function aplnAfter(managers: Readonly<Record<string, readonly string[] | null>>, hands: readonly AplHand[], who: string, group: string | null, day: number): boolean {
  const own = (m: string): boolean => m in managers && (managers[m] === null || (group !== null && managers[m]!.includes(group))); return own(who) || hands.some((h) => h.takes === who && h.from <= day && day <= h.to && own(h.who));
}
