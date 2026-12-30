/** LynkSchool's supervision rota (build section 9B; blueprint 80.9; rules in catalog/school.v1.json rota), on LiveSchool: duties with
 *  their days and times, a proposal that shares the minutes fairly, approval by a second person, and swaps two people agreed on. The
 *  same duties always give the same proposal. When somebody teaches is a door handed in. */
import { SCHOOL } from "./school.generated.js";
import { scDayOk } from "./schoollive.js";
import type { LiveSchool, ScRes } from "./schoollive.js";

const SRO = SCHOOL.rota;
/** `days`: 0 is Monday. `from` and `to`: minutes after midnight. */
export interface SroDuty { id: string; name: string; days: number[]; from: number; to: number; people: number; ended: boolean }
export interface SroTurn { id: string; duty: string; day: string; who: string | null; swap: { to: string; yes: boolean } | null }
export interface SroRota { id: string; from: string; to: string; by: string; approved: string | null; turns: SroTurn[] }
const sroNo = (why: string): ScRes => ({ ok: false, why });
const sroAdd = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const sroWeekday = (d: string): number => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;

export class LiveRota {
  duties: SroDuty[] = []; rotas: SroRota[] = []; private away = new Set<string>(); private n = 0;
  constructor(public school: LiveSchool, private busy: (who: string, day: string, from: number, to: number) => boolean = () => false) {}
  private can(who: string, list: readonly string[]): boolean { return this.school.can(who, list); }
  duty(id: string): SroDuty | undefined { return this.duties.find((d) => d.id === id); }
  addDuty(by: string, d: { name: string; days: readonly number[]; from: number; to: number; people: number }): ScRes {
    if (!this.can(by, SRO.make)) return sroNo("not_allowed"); if (!d.name.trim() || this.duties.some((x) => !x.ended && x.name.toLowerCase() === d.name.trim().toLowerCase())) return sroNo("name");
    if (!d.days.length || d.days.some((x) => !Number.isInteger(x) || x < 0 || x > 6)) return sroNo("days"); const long = d.to - d.from;
    if (![d.from, d.to].every((x) => Number.isInteger(x) && x >= 0 && x <= 1440) || long < SRO.minutes[0] || long > SRO.minutes[1]) return sroNo("time"); if (!Number.isInteger(d.people) || d.people < SRO.people[0] || d.people > SRO.people[1]) return sroNo("figure");
    const id = `d${++this.n}`; this.duties.push({ id, name: d.name.trim(), days: [...new Set(d.days)].sort(), from: d.from, to: d.to, people: d.people, ended: false }); return { ok: true, id };
  }
  endDuty(by: string, id: string): ScRes { const d = this.duty(id); if (!this.can(by, SRO.make)) return sroNo("not_allowed"); if (!d || d.ended) return sroNo("state"); d.ended = true; return { ok: true }; }
  /** Somebody cannot come that day: their turns from now on stand open until somebody takes them. */
  cannot(by: string, who: string, day: string): ScRes {
    if (by !== who && !this.can(by, SRO.make)) return sroNo("not_allowed"); if (!scDayOk(day)) return sroNo("days"); this.away.add(`${who}:${day}`);
    for (const r of this.rotas) for (const t of r.turns) if (t.day === day && t.who === who) { t.who = null; t.swap = null; } return { ok: true };
  }
  private at(who: string, day: string, d: SroDuty, turns: readonly SroTurn[], but = ""): boolean { return turns.some((t) => { const o = this.duty(t.duty)!; return t.id !== but && t.who === who && t.day === day && o.from < d.to && d.from < o.to; }); }
  /** Who could take this turn: may do duties, comes that day, teaches nothing then and stands nowhere else. */
  free(duty: string, day: string, turns: readonly SroTurn[], but = ""): string[] { const d = this.duty(duty); return !d ? [] : this.school.staff.filter((s) => (SRO.roles as readonly string[]).includes(s.role) && !this.away.has(`${s.id}:${day}`) && !this.busy(s.id, day, d.from, d.to) && !this.at(s.id, day, d, turns, but)).map((s) => s.id); }
  minutes(turns: readonly SroTurn[]): Record<string, number> { const out: Record<string, number> = {}; for (const t of turns) if (t.who) { const d = this.duty(t.duty)!; out[t.who] = (out[t.who] ?? 0) + d.to - d.from; } return out; }
  /** Day by day, the turns with the fewest people free first, each to whoever has the fewest minutes so far, counting approved rotas too. */
  propose(by: string, from: string, to: string): ScRes & { open?: number } {
    if (!this.can(by, SRO.make)) return sroNo("not_allowed"); if (!scDayOk(from) || !scDayOk(to) || to < from || sroAdd(from, SRO.weeks_max * 7 - 1) < to) return sroNo("days");
    if (this.rotas.some((r) => r.approved && r.from <= to && from <= r.to)) return sroNo("days_taken"); if (!this.duties.some((d) => !d.ended)) return sroNo("no_duty");
    const turns: SroTurn[] = [], sum = this.minutes(this.rotas.filter((r) => r.approved).flatMap((r) => r.turns)); let k = 0; const id = `r${++this.n}`;
    for (let day = from; day <= to; day = sroAdd(day, 1)) {
      if (!this.school.isSchoolDay(day)) continue; const today = this.duties.filter((d) => !d.ended && d.days.includes(sroWeekday(day))).sort((a, b) => this.free(a.id, day, turns).length - a.people - (this.free(b.id, day, turns).length - b.people) || a.from - b.from || (a.id < b.id ? -1 : 1));
      for (const d of today) for (let i = 0; i < d.people; i++) { const who = this.free(d.id, day, turns).sort((a, b) => (sum[a] ?? 0) - (sum[b] ?? 0) || (a < b ? -1 : 1))[0] ?? null; if (who) sum[who] = (sum[who] ?? 0) + d.to - d.from; turns.push({ id: `${id}.${++k}`, duty: d.id, day, who, swap: null }); }
    }
    if (!turns.length) return sroNo("no_school"); this.rotas = this.rotas.filter((r) => r.approved); this.rotas.push({ id, from, to, by, approved: null, turns }); return { ok: true, id, open: turns.filter((t) => !t.who).length };
  }
  private turn(id: string): { r: SroRota; t: SroTurn } | null { for (const r of this.rotas) { const t = r.turns.find((x) => x.id === id); if (t) return { r, t }; } return null; }
  /** Puts somebody on a turn, or on one that stands open. */
  put(by: string, id: string, who: string): ScRes { const x = this.turn(id); if (!this.can(by, SRO.make)) return sroNo("not_allowed"); if (!x) return sroNo("state"); if (!this.free(x.t.duty, x.t.day, x.r.turns, id).includes(who)) return sroNo("not_free"); x.t.who = who; x.t.swap = null; return { ok: true }; }
  approve(by: string, id: string): ScRes { const r = this.rotas.find((x) => x.id === id); if (!this.can(by, SRO.approve)) return sroNo("not_allowed"); if (!r || r.approved) return sroNo("state"); if (r.by === by) return sroNo("own_work"); r.approved = by; return { ok: true }; }
  askSwap(by: string, id: string, to: string): ScRes { const x = this.turn(id); if (!x?.r.approved || x.t.day < this.school.today()) return sroNo("state"); if (x.t.who !== by) return sroNo("not_allowed"); if (to === by || !this.free(x.t.duty, x.t.day, x.r.turns, id).includes(to)) return sroNo("not_free"); x.t.swap = { to, yes: false }; return { ok: true }; }
  saySwap(by: string, id: string, yes: boolean): ScRes { const x = this.turn(id); if (!x?.t.swap) return sroNo("state"); if (x.t.swap.to !== by) return sroNo("not_allowed"); if (yes) x.t.swap.yes = true; else x.t.swap = null; return { ok: true }; }
  confirmSwap(by: string, id: string): ScRes { const x = this.turn(id), w = x?.t.swap; if (!this.can(by, SRO.approve)) return sroNo("not_allowed"); if (!x || !w?.yes) return sroNo("state"); if (!this.free(x.t.duty, x.t.day, x.r.turns, id).includes(w.to)) return sroNo("not_free"); x.t.who = w.to; x.t.swap = null; return { ok: true }; }
  /** The turns of an approved rota on a day, by time; a turn nobody has stays in the list. */
  onDay(day: string): (SroTurn & { name: string; from: number; to: number })[] { return this.rotas.filter((r) => r.approved).flatMap((r) => r.turns).filter((t) => t.day === day).map((t) => { const d = this.duty(t.duty)!; return { ...t, name: d.name, from: d.from, to: d.to }; }).sort((a, b) => a.from - b.from || (a.id < b.id ? -1 : 1)); }
}
