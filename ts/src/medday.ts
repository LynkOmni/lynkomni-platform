/** The calendar of a health place (MED, section 121; catalog/health.v1.json chart.day): who comes when, with whom and in which room. A time
 *  that is taken is said at once and never blocks the desk. Moving keeps the old line with the new one. The record holds the time and the
 *  people, never what the visit is about. Works with no internet; the cloud turns each one into the reminder the person chose. */
import { HEALTH_REG } from "./health.generated.js";
import type { LiveMed, MedOp, MedR } from "./medcare.js";

const DY = HEALTH_REG.chart.day;
export type MedApptOff = "person" | "place" | "missed" | "moved";
export interface MedAppt { id: string; p: string; at: number; minutes: number; who: string; room: string; by: string; off: MedApptOff | null; came: boolean }
export interface MedBusy { what: "who" | "room" | "person"; at: number; minutes: number }
const dyNo = (why: string): { ok: false; why: string } => ({ ok: false, why });
const dyS = (o: MedOp, k: string): string => String(o.d[k] ?? "");

/** The offset of a place's own clock at a moment, in minutes. */
function dyOffset(minute: number, tz: string): number {
  const x = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(minute * 60_000).map((p) => [p.type, Number(p.value)])) as Record<string, number>;
  return Date.UTC(x["year"]!, x["month"]! - 1, x["day"]!, x["hour"]!, x["minute"]!) / 60_000 - minute;
}
/** "2026-12-31" and "09:30" on the place's own clock, as a minute; null for a day or an hour that does not exist there. */
export function medMinuteOf(day: string, time: string, tz: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim()), h = /^(\d{1,2})[:.](\d{2})$/.exec(time.trim()); if (!d || !h || Number(h[1]) > 23 || Number(h[2]) > 59) return null;
  const wall = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(h[1]), Number(h[2])) / 60_000; if (new Date(wall * 60_000).toISOString().slice(0, 10) !== day.trim()) return null;
  for (const o of new Set([dyOffset(wall - dyOffset(wall, tz), tz), dyOffset(wall, tz)])) if (dyOffset(wall - o, tz) === o) return wall - o;
  return null;                                                 // the hour that the clock jumps over in spring
}
/** The day of a minute on the place's own clock. */
export const medDayOf = (minute: number, tz: string): string => new Date((minute + dyOffset(minute, tz)) * 60_000).toISOString().slice(0, 10);
export const medDayAdd = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** The seven days of the week that holds this day; `first` is the first day of the week there, 1 for Monday to 7 for Sunday. */
export function medWeekOf(day: string, first = 1): string[] { const w = new Date(`${day}T00:00:00Z`).getUTCDay() || 7, a = medDayAdd(day, -((w - first + 7) % 7)); return Array.from({ length: 7 }, (_, i) => medDayAdd(a, i)); }

export function medAppts(M: LiveMed, from = -Infinity, until = Infinity): MedAppt[] {
  const m = new Map<string, MedAppt>(), ops = M.all(), gone = new Map<string, MedApptOff>();
  for (const o of ops) if (o.kind === "appt_off") gone.set(dyS(o, "appt"), gone.get(dyS(o, "appt")) ?? (dyS(o, "why") as MedApptOff)); else if (o.kind === "appt" && o.d["moves"]) gone.set(dyS(o, "moves"), "moved");
  for (const o of ops) if (o.kind === "appt") { const at = Number(o.d["at"]); if (at >= from && at < until) m.set(o.id, { id: o.id, p: M.id(o.p), at, minutes: Number(o.d["minutes"]), who: dyS(o, "who"), room: dyS(o, "room"), by: o.by, off: gone.get(o.id) ?? null, came: false }); }
  const here = new Map<string, MedOp[]>(); for (const a of m.values()) { if (a.off) continue; let l = here.get(a.p); if (!l) here.set(a.p, (l = M.of(a.p, "arrived"))); a.came = l.some((o) => o.at >= a.at - DY.early_minutes && o.at < a.at + DY.late_minutes); }
  return [...m.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
}
/** What is already there at that time: the same doctor, the same room, or the same person elsewhere. */
export function medBusy(M: LiveMed, x: { p: string; at: number; minutes: number; who: string; room: string }, but = ""): MedBusy[] {
  return medAppts(M, x.at - DY.longest, x.at + x.minutes).filter((a) => a.id !== but && !a.off && a.at + a.minutes > x.at).flatMap((a) => ([["who", !!x.who && a.who === x.who], ["room", !!x.room && a.room === x.room], ["person", a.p === M.id(x.p)]] as const).filter(([, y]) => y).map(([what]) => ({ what, at: a.at, minutes: a.minutes })));
}
/** `sure`: the desk saw that the time is taken and goes on. */
export function medAppt(M: LiveMed, by: string, x: { p: string; at: number; minutes: number; who: string; room: string; moves?: string; sure?: boolean }): MedR<{ id: string }> | { ok: false; why: "busy"; busy: MedBusy[] } {
  if (!M.can(by, "arrivals")) return dyNo("role"); if (!M.patients().includes(M.id(x.p))) return dyNo("unknown"); if (!Number.isSafeInteger(x.at) || x.at <= M.clock()) return dyNo("past"); if (x.at > M.clock() + DY.most_days_ahead * 1440) return dyNo("far");
  if (!Number.isSafeInteger(x.minutes) || x.minutes < DY.shortest || x.minutes > DY.longest) return dyNo("minutes"); if (x.who && !M.roleOf(x.who)) return dyNo("unknown"); if (x.moves && !medAppts(M).some((a) => a.id === x.moves && !a.off)) return dyNo("unknown");
  const busy = medBusy(M, x, x.moves); if (busy.length && !x.sure) return { ok: false, why: "busy", busy };
  return { ok: true, id: M.put(by, x.p, "appt", { at: x.at, minutes: x.minutes, who: x.who, room: x.room, ...(x.moves ? { moves: x.moves } : {}) }).id };
}
export function medApptOff(M: LiveMed, by: string, id: string, why: Exclude<MedApptOff, "moved">): MedR { if (!M.can(by, "arrivals")) return dyNo("role"); const a = medAppts(M).find((x) => x.id === id && !x.off); if (!a || a.came) return dyNo("unknown"); if (why === "missed" && a.at > M.clock()) return dyNo("early"); M.put(by, a.p, "appt_off", { appt: id, why }); return { ok: true }; }
