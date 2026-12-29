/** Local life on the way (MAP 45): school hours, prayer times, matches and paydays, as people who know a place tell them; never guessed.
 *  One person tells and another confirms; the business of a place tells about itself alone. The map says which busy times a way meets, and
 *  how much longer it then usually takes only when enough finished trips know it. Rules: catalog/map.v1.json busy. Words: web/map (mp_bu_). */
import { MAP_REG } from "./map.generated.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

const MJ_R = MAP_REG.busy;
export type MjKind = (typeof MJ_R.kinds)[number];
/** weekdays: 1 is Monday; date: one day (YYYY-MM-DD); month_day: a payday, the last day of a shorter month standing for a later one. from and
 *  to are minutes of the day by the clock of the place; a payday is the whole day. */
export interface MjBusy { id: string; kind: MjKind; at: LocPlace; name: string; weekdays: readonly number[]; date: string; month_day: number; from: number; to: number; by: string; sure: string | null }
/** The clock of a place at a moment: its day, the weekday and the minute. */
export interface MjClock { date: string; weekday: number; min: number }
export type MjWhy = "name" | "kind" | "days" | "times" | "twice" | "own" | "not_there";
const mjbNo = (why: MjWhy): { ok: false; why: MjWhy } => ({ ok: false, why });
const mjMiddle = (x: readonly number[]): number => { const s = [...x].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2]! : Math.round((s[n / 2 - 1]! + s[n / 2]!) / 2); };

export class LiveBusy {
  readonly list: MjBusy[] = []; private n = 0; private trips: { way: string; kinds: readonly MjKind[]; bp: number }[] = [];
  /** owns: this person speaks for the business of this place. */
  tell(x: { kind: MjKind; at: LocPlace; name: string; weekdays?: readonly number[]; date?: string; month_day?: number; from?: number; to?: number; by: string; owns?: boolean }): { ok: true; id: string; sure: boolean } | { ok: false; why: MjWhy } {
    const name = x.name.trim(), pay = x.kind === "payday", match = x.kind === "match", from = pay ? 0 : x.from ?? -1, to = pay ? 1440 : x.to ?? -1, weekdays = pay || match ? [] : [...new Set(x.weekdays ?? [])].sort((a, b) => a - b), date = match ? x.date ?? "" : "", month_day = pay ? x.month_day ?? 0 : 0;
    if (!(MJ_R.kinds as readonly string[]).includes(x.kind)) return mjbNo("kind"); if (!name || name.length > MJ_R.name_max || !x.by) return mjbNo("name");
    if (pay ? !Number.isInteger(month_day) || month_day < MJ_R.month_days[0]! || month_day > MJ_R.month_days[1]! : match ? !/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date)) : !weekdays.length || weekdays.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) return mjbNo("days");
    if (!pay && (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > 1440 || to <= from || to - from > MJ_R.most_min)) return mjbNo("times");
    if (this.list.some((b) => b.kind === x.kind && locDistanceM(b.at, x.at) < 60 && b.date === date && b.month_day === month_day && b.from < to && from < b.to && (!weekdays.length || b.weekdays.some((d) => weekdays.includes(d))))) return mjbNo("twice");
    const id = `b${++this.n}`; this.list.push({ id, kind: x.kind, at: x.at, name, weekdays, date, month_day, from, to, by: x.by, sure: x.owns ? x.by : null }); return { ok: true, id, sure: !!x.owns };
  }
  /** Never by the person who told it. */
  confirm(id: string, by: string): { ok: true } | { ok: false; why: MjWhy } { const b = this.list.find((x) => x.id === id); if (!b || !by) return mjbNo("not_there"); if (b.by === by && b.sure === null) return mjbNo("own"); b.sure ??= by; return { ok: true }; }
  drop(id: string): boolean { const i = this.list.findIndex((b) => b.id === id); if (i < 0) return false; this.list.splice(i, 1); return true; }
  /** Whether a busy time runs at a moment of the place's own clock. */
  static on(b: MjBusy, c: MjClock): boolean {
    if (c.min < b.from || c.min >= b.to) return false; if (b.kind === "match") return b.date === c.date; if (b.kind !== "payday") return b.weekdays.includes(c.weekday);
    const [y, m, d] = c.date.split("-").map(Number) as [number, number, number], last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return d === Math.min(b.month_day, last);
  }
  /** What a way meets: each busy time once, in the order it is met. line: the way; took_s: how long it takes; clock: the place's clock so many seconds after leaving. */
  met(line: readonly LocPlace[], took_s: number, clock: (s: number, p: LocPlace) => MjClock): MjBusy[] {
    const known = this.list.filter((b) => b.sure !== null), far = [0], out: MjBusy[] = []; if (!known.length || line.length < 2) return out; for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + locDistanceM(line[i - 1]!, line[i]!)); const all = far[far.length - 1]! || 1;
    for (const [i, p] of line.entries()) for (const b of known) if (!out.includes(b) && locDistanceM(b.at, p) <= MJ_R.near_m && LiveBusy.on(b, clock(Math.round((took_s * far[i]!) / all), p))) out.push(b);
    return out;
  }
  /** A finished trip, with the kinds of busy times it met and how long it took in parts of ten thousand of the plan. */
  finished(way: string, kinds: readonly MjKind[], bp: number): boolean { if (!(bp >= MAP_REG.times.least_bp && bp <= MAP_REG.times.most_bp)) return false; this.trips.push({ way, kinds: [...new Set(kinds)], bp }); if (this.trips.length > MAP_REG.times.keep) this.trips.shift(); return true; }
  /** How much longer this way usually takes when it meets a busy time of this kind, in seconds; null when too few trips know. Never below nothing. */
  extra(way: string, kind: MjKind, planned_s: number): { s: number; trips: number } | null {
    const mine = this.trips.filter((t) => t.way === way), busy = mine.filter((t) => t.kinds.includes(kind)), calm = mine.filter((t) => !t.kinds.length); if (busy.length < MJ_R.min_trips || calm.length < MJ_R.min_trips) return null;
    return { s: Math.max(0, Math.round((planned_s * (mjMiddle(busy.map((t) => t.bp)) - mjMiddle(calm.map((t) => t.bp)))) / 10_000)), trips: busy.length };
  }
  forget(): void { this.trips = []; }
}
