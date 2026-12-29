/** A time that suits everybody: who is busy when, and the hours each of them works. Of somebody else only the times that are taken are ever used, never what for.
 * It runs on the server and in the app alike. */
import { DAY, MINUTE, momentOf, wallOf } from "./when.js";

/** Taken from, until, and whether it may still change (not answered yet, or "maybe"). */
export type Taken = [start: number, end: number, soft?: 1];
/** Minutes of the day, on the days of the week that somebody works. 0 is Sunday. */
export interface Hours { days: number[]; from: number; to: number }
export const HOURS: Hours = { days: [1, 2, 3, 4, 5], from: 9 * 60, to: 18 * 60 };
/** Sorted, and those that touch made into one. */
export function joined(l: Taken[]): Taken[] { const out: Taken[] = []; for (const kind of [undefined, 1] as const) { let last: Taken | null = null; for (const t of l.filter((x) => x[2] === kind).sort((a, b) => a[0] - b[0])) if (last && t[0] <= last[1]) last[1] = Math.max(last[1], t[1]); else out.push(last = kind ? [t[0], t[1], 1] : [t[0], t[1]]); } return out.sort((a, b) => a[0] - b[0]); }

export interface Side { address: string; /** May stay away. */ may: boolean; zone: string; hours: Hours; taken: Taken[] }
export interface Place { id: string; seats: number; taken: Taken[] }
/** One time to meet. Empty lists mean that it suits everybody we can see. */
export interface Slot { start: number; end: number; /** Everybody who has to come is free, in the hours they work. */ good: boolean; busy: string[]; out: string[]; soft: string[]; /** Free rooms, the smallest that is big enough first. */ rooms: string[] }
const hits = (l: Taken[], a: number, b: number, soft: boolean): boolean => l.some((t) => (t[2] === 1) === soft && t[0] < b && t[1] > a);
/** The best times between two moments: first those that suit everybody, then, when there are few, the next best with who can't. */
export function slots(x: { from: number; to: number; minutes: number; zone: string; now: number; sides: Side[]; rooms: Place[]; room: boolean; seats: number; most?: number }): Slot[] {
  const step = (x.minutes < 30 ? 15 : 30) * MINUTE, long = x.minutes * MINUTE, most = x.most ?? 8, all: (Slot & { cost: number })[] = [], fits = x.rooms.filter((r) => !r.seats || r.seats >= x.seats).sort((a, b) => (a.seats || 1e9) - (b.seats || 1e9)); const first = Math.max(x.from, x.now + 5 * MINUTE);
  for (let w = Math.ceil(wallOf(first, x.zone) / step) * step, n = 0; n < 5000; w += step, n++) {
    const start = momentOf(w, x.zone), end = start + long; if (end > x.to) break; if (start < first) continue; const s: Slot & { cost: number } = { start, end, good: true, busy: [], out: [], soft: [], rooms: [], cost: 0 };
    for (const p of x.sides) {
      const a = wallOf(start, p.zone), b = wallOf(end, p.zone), day = Math.floor(a / DAY) * DAY; if (hits(p.taken, start, end, false)) { s.busy.push(p.address); s.cost += p.may ? 10 : 100; if (!p.may) s.good = false; } else if (hits(p.taken, start, end, true)) { s.soft.push(p.address); s.cost += p.may ? 1 : 3; }
      if (!p.hours.days.includes(new Date(a).getUTCDay()) || a - day < p.hours.from * MINUTE || b - day > p.hours.to * MINUTE) { s.out.push(p.address); s.cost += (p.may ? 5 : 40) + (a - day < 7 * 60 * MINUTE || b - day > 22 * 60 * MINUTE ? 200 : 0); if (!p.may) s.good = false; }
    }
    if (x.room) { s.rooms = fits.filter((r) => !hits(r.taken, start, end, false)).slice(0, 5).map((r) => r.id); if (!s.rooms.length) { s.good = false; s.cost += 30; } } all.push(s);
  }
  const taken: Slot[] = [], pick = (l: typeof all, upTo: number, perDay: number): void => { const days = new Map<number, number>(); for (const s of l) { if (taken.length >= upTo) return; const d = Math.floor(wallOf(s.start, x.zone) / DAY); if ((days.get(d) ?? 0) >= perDay || taken.some((t) => t.start < s.end && t.end > s.start)) continue; days.set(d, (days.get(d) ?? 0) + 1); const { cost: _c, ...one } = s; taken.push(one); } };
  pick(all.filter((s) => s.good).sort((a, b) => a.cost - b.cost || a.start - b.start), most, 3); const good = taken.length; if (good < 3) pick(all.filter((s) => !s.good && s.cost < 200 + 40 * x.sides.length).sort((a, b) => a.cost - b.cost || a.start - b.start), good + 4, 2);
  return [...taken.slice(0, good).sort((a, b) => a.start - b.start), ...taken.slice(good)];
}

// ---- a page where somebody outside chooses a time ------------------------------------------------------------------------------------------
/** When a booking page is open, by the clock of its owner. `week` starts on Sunday; each day has the minutes from and to, or nothing. */
export interface Open { week: [number, number][][]; zone: string; minutes: number; /** Free minutes before and after. */ gap: number; /** Minutes ahead at least, days ahead at most. */ notice: number; ahead: number; /** Bookings a day; 0 is no limit. */ most: number }
/** Every start that is still free between two moments. A time that may still change counts as taken: a stranger never gets half a promise. `days` counts the bookings there are, by the day on the owner's wall. */
export function openTimes(p: Open, x: { from: number; to: number; now: number; taken: Taken[]; sides: Omit<Side, "address" | "may">[]; days: Map<number, number> }): number[] {
  const long = p.minutes * MINUTE, gap = p.gap * MINUTE, step = Math.min(30, p.minutes), first = Math.max(x.from, x.now + p.notice * MINUTE), last = Math.min(x.to, x.now + p.ahead * DAY), out: number[] = [], all = [...x.taken, ...x.sides.flatMap((s) => s.taken)].sort((a, b) => a[0] - b[0]);
  for (let day = Math.floor(wallOf(first, p.zone) / DAY) * DAY, n = 0; n < 400 && momentOf(day, p.zone) < last; day += DAY, n++) {
    if (p.most && (x.days.get(day) ?? 0) >= p.most) continue; const a = momentOf(day, p.zone) - DAY, near = all.filter((t) => t[0] < a + 3 * DAY && t[1] > a);
    for (const [from, to] of p.week[new Date(day).getUTCDay()] ?? []) for (let m = from; m + p.minutes <= to; m += step) {
      const w = day + m * MINUTE, start = momentOf(w, p.zone), end = start + long; if (start < first || start >= last || wallOf(start, p.zone) !== w || near.some((t) => t[0] < end + gap && t[1] > start - gap)) continue;
      if (x.sides.every((s) => { const b = wallOf(start, s.zone), d = Math.floor(b / DAY) * DAY; return s.hours.days.includes(new Date(d).getUTCDay()) && b - d >= s.hours.from * MINUTE && wallOf(end, s.zone) - d <= s.hours.to * MINUTE; })) out.push(start);
    }
  }
  return [...new Set(out)].sort((a, b) => a - b);
}
