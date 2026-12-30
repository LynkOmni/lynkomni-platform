/** Everyone inside, events, door devices and the report by person, day or place (LynkAttend, EVERY OPTION, piece 4): the twin of core/attend_inside.py on
 *  catalog/attend-rules.v1.json "inside", checked on contract/vectors/attend-rules.v1.json. */
import { ATTEND_RULES } from "./attendrules.generated.js";
import { vpPlainName } from "./visitorlive.js";

export const AIR = ATTEND_RULES.inside;
export type AinMark = "safe" | "missing";
export interface AinHead { id: string; with: number; point: string }
export interface AinRoll { n: number; safe: number; missing: number; unknown: number; points: Record<string, number> }
export interface AinDrill { seconds: number; n: number; safe: number; missing: number; all: boolean }
export interface AinEvent { name: string; from: number; to: number }
export interface AinSession { id: string; name: string; day: number; start: number; end: number }
export interface AinRec { person: string; place: string; day: number; minutes: number | null }
export type AinBy = (typeof ATTEND_RULES.inside.report_by)[number];
const ainWhole = (v: unknown, lo: number, hi: number): boolean => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi, ainText = (v: string, most: number): boolean => { const n = [...v.trim()].length; return n > 0 && n <= most; };

export function ainRoll(people: readonly AinHead[], marks: Readonly<Record<string, AinMark>>): AinRoll {
  const out: AinRoll = { n: 0, safe: 0, missing: 0, unknown: 0, points: {} };
  for (const p of people) { const k = marks[p.id] ?? "unknown", n = 1 + p.with; out.n += n; out[k] += n; if (k === "safe") out.points[p.point] = (out.points[p.point] ?? 0) + n; } return out;
}
export function ainDrill(began: number, allSafe: number | null, ended: number, s: { n: number; safe: number; missing: number }): AinDrill { const all = s.n > 0 && s.safe === s.n && allSafe !== null; return { seconds: Math.max(0, (all ? allSafe! : ended) - began), n: s.n, safe: s.safe, missing: s.missing, all }; }
export function ainNames(text: string): [string[], string[]] {
  const out: string[] = [], seen = new Set<string>(), bad = new Set<string>();
  for (const l of text.split(/\r\n|\r|\n/)) {
    const m = /^\s*"((?:[^"]|"")*)"/.exec(l), n = (m ? m[1]!.replace(/""/g, '"') : l.split(/[\t;,]/)[0]!).trim(), k = vpPlainName(n); if (!k || seen.has(k)) continue;
    if ([...n].length > AIR.attendee_name) { bad.add("name"); continue; } seen.add(k); out.push(n);
  }
  if (!out.length && !bad.size) bad.add("empty"); if (out.length > AIR.attendees) bad.add("many"); return [out, [...bad].sort()];
}
export const ainEventWrong = (e: AinEvent): string[] => [...(ainText(e.name, AIR.event_name) ? [] : ["name"]), ...(Number.isInteger(e.from) && Number.isInteger(e.to) && e.to - e.from >= 0 && e.to - e.from < AIR.event_days ? [] : ["days"])];
export const ainSessionWrong = (x: Omit<AinSession, "id">, e: { from: number; to: number }): string[] => [...(ainText(x.name, AIR.session_name) ? [] : ["name"]), ...(ainWhole(x.day, e.from, e.to) ? [] : ["day"]), ...(ainWhole(x.start, 0, 1439) && ainWhole(x.end, 1, 1440) && x.start < x.end ? [] : ["times"])];
export function ainEarned(sessions: readonly { id: string; day: number; end: number }[], here: readonly string[], need: number, day: number, minute: number): { here: number; of: number; yes: boolean } {
  const n = sessions.filter((s) => here.includes(s.id)).length, over = sessions.every((s) => s.day < day || (s.day === day && s.end <= minute)); return { here: n, of: sessions.length, yes: sessions.length > 0 && over && n * 100 >= need * sessions.length };
}
export const ainHeard = (last: number | null, now: number, locked: boolean): "locked" | "never" | "quiet" | "heard" => (locked ? "locked" : last === null ? "never" : now - last > AIR.quiet_minutes * 60 ? "quiet" : "heard");
export function ainReport(recs: readonly AinRec[], by: AinBy, first: number, last: number, place = ""): [string, number, number, number][] {
  const m = new Map<string, { min: number; n: number; who: Set<string> }>();
  for (const r of recs) { if (r.day < first || r.day > last || (place && r.place !== place)) continue; const k = String(r[by]), x = m.get(k) ?? { min: 0, n: 0, who: new Set<string>() }; x.min += r.minutes ?? 0; x.n += 1; x.who.add(r.person); m.set(k, x); }
  return [...m].map(([k, x]): [string, number, number, number] => [k, x.min, x.n, x.who.size]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}
export const ainLineOk = (text: string): boolean => [...text.trim()].length <= AIR.line;
