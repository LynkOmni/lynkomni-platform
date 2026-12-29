/** A shared mailbox that keeps its word: when it is open, who is on duty, and how long people wait for their answer. The time only runs while the mailbox is open, on the clock of its own place. */
import { one, shape, type Row, type Sql } from "./store.js";
import { MailError } from "./company.js";
import { DAY, momentOf, wallOf } from "./when.js";

const MIN = 60_000, NIGHT = 1440, FAR = 400;
export interface Span { from: number; to: number }
export interface Shift { person: string; /** 0 is Sunday. */ days: number[]; /** Minutes of the day; a shift that ends before it begins goes on into the next day. */ from: number; to: number }
export interface Clock {
  on: boolean; /** The open minutes in which everybody gets an answer. */ within: number;
  /** When the mailbox is open on each day, Sunday first; null is closed. */ week: (Span | null)[]; /** Days it is closed all day, as the start of that day on the wall. */ shut: number[];
  shifts: Shift[]; /** Each new conversation is given to the person on duty who has the fewest. */ turns: boolean;
}
export const NO_CLOCK: Clock = { on: false, within: 240, week: [null, ...Array.from({ length: 5 }, () => ({ from: 480, to: 1020 })), null], shut: [], shifts: [], turns: false };
export interface Waiter { thread: number; family: string; since: number; due: number; /** How many open minutes they have waited. */ waited: number; /** How many open minutes are left; below nothing when it is late. */ left: number }
export interface Kept { answered: number; late: number; /** The usual open minutes until an answer. */ usual: number }

const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
const minute = (n: unknown, most = NIGHT): boolean => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= most, day0 = (wall: number): number => Math.floor(wall / DAY) * DAY, weekday = (wall: number): number => new Date(wall).getUTCDay();
/** What a person typed, or why it can't work. */
export function clockOf(x: Clock): Clock {
  need(x && Array.isArray(x.week) && x.week.length === 7 && Array.isArray(x.shut) && Array.isArray(x.shifts), "time_wrong"); need(minute(x.within, 60 * 24 * 30) && x.within >= 5, "time_wrong");
  const span = (s: Span | null): Span | null => { if (s === null) return null; need(minute(s.from) && minute(s.to) && s.from < s.to, "time_wrong"); return { from: s.from, to: s.to }; };
  need(x.shifts.length <= 500 && x.shut.length <= 400, "too_many"); const week = x.week.map(span); need(!x.on || week.some(Boolean), "never_open");
  return { on: !!x.on, within: x.within, week, shut: [...new Set(x.shut.filter(Number.isSafeInteger).map(day0))].sort((a, b) => a - b), turns: !!x.turns, shifts: x.shifts.map((s) => { need(typeof s.person === "string" && s.person, "person_unknown"); need(minute(s.from, NIGHT - 1) && minute(s.to) && s.from !== s.to, "time_wrong"); const days = [...new Set(s.days)].filter((d) => Number.isInteger(d) && d >= 0 && d < 7).sort(); need(days.length, "day_missing"); return { person: s.person.slice(0, 60), days, from: s.from, to: s.to }; }) };
}
/** The open time of one day, as moments. */
const openOn = (c: Clock, day: number, zone: string): [number, number] | null => { const s = c.week[weekday(day)]; if (!s || c.shut.includes(day)) return null; return [momentOf(day + s.from * MIN, zone), momentOf(day + s.to * MIN, zone)]; };
/** The moment after so many open minutes. */
export function dueAfter(c: Clock, since: number, minutes: number, zone: string): number {
  let left = minutes * MIN, d = day0(wallOf(since, zone)); for (let k = 0; k < FAR; k++, d += DAY) { const o = openOn(c, d, zone); if (!o) continue; const a = Math.max(o[0], since), room = o[1] - a; if (room <= 0) continue; if (room >= left) return a + left; left -= room; } return since + FAR * DAY;
}
/** How many open minutes lie between two moments. */
export function openBetween(c: Clock, from: number, to: number, zone: string): number { let n = 0; for (let d = day0(wallOf(from, zone)), k = 0; k < FAR && momentOf(d, zone) < to; k++, d += DAY) { const o = openOn(c, d, zone); if (o) n += Math.max(0, Math.min(o[1], to) - Math.max(o[0], from)); } return Math.floor(n / MIN); }
/** Whether this person is away on the day a moment falls on. */
export const isOff = (off: readonly { person: string; first: number; last: number }[], person: string, wall: number): boolean => off.some((o) => o.person === person && day0(wall) >= o.first && day0(wall) <= o.last);
const covers = (s: Shift, wall: number): boolean => { const d = weekday(wall), m = Math.floor((wall - day0(wall)) / MIN); return s.from < s.to ? s.days.includes(d) && m >= s.from && m < s.to : s.days.includes(d) && m >= s.from || s.days.includes((d + 6) % 7) && m < s.to; };
/** Who works at this moment. */
export const onDuty = (c: Clock, now: number, zone: string, off: readonly { person: string; first: number; last: number }[] = []): string[] => { const wall = wallOf(now, zone); return [...new Set(c.shifts.filter((s) => covers(s, wall) && !isOff(off, s.person, wall)).map((s) => s.person))]; };
/** When the next person comes on duty, or null when nobody ever does. */
export function nextDuty(c: Clock, now: number, zone: string, off: readonly { person: string; first: number; last: number }[] = []): number | null { let best: number | null = null; const today = day0(wallOf(now, zone)); for (const s of c.shifts) for (let k = 0; k < (off.length ? 60 : 8); k++) { const d = today + k * DAY; if (!s.days.includes(weekday(d)) || isOff(off, s.person, d)) continue; const t = momentOf(d + s.from * MIN, zone); if (t > now) { if (best === null || t < best) best = t; break; } } return best; }

const SHAPE = [[
  "CREATE TABLE clocks (thread INTEGER PRIMARY KEY, family TEXT NOT NULL, since INTEGER NOT NULL, due INTEGER NOT NULL, call INTEGER NOT NULL, told INTEGER NOT NULL DEFAULT 0)", "CREATE INDEX clocks_call ON clocks (told, call)",
  "CREATE TABLE kept (day INTEGER NOT NULL, took INTEGER NOT NULL, late INTEGER NOT NULL)", "CREATE INDEX kept_day ON kept (day)",
], ["CREATE TABLE off (person TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL)"]];
export class Rota {
  private c: Clock | null = null; private away: { person: string; first: number; last: number }[] | null = null;
  constructor(private s: Sql, private zone: () => string, private read: () => Clock | null, private write: (c: Clock) => void) { shape(s, "rota", SHAPE); }
  get clock(): Clock { return this.c ??= this.read() ?? NO_CLOCK; }
  /** Help is called when a quarter of the time is left. */
  private times(since: number): { due: number; call: number } { const c = this.clock, z = this.zone(); return { due: dueAfter(c, since, c.within, z), call: dueAfter(c, since, Math.floor(c.within * 0.75), z) }; }
  /** New times for the mailbox. Whoever waits already is counted again with them. */
  set(c: Clock, waiting: { thread: number; family: string; since: number }[]): void { this.c = clockOf(c); this.write(this.c); const told = new Map(this.s.all<{ thread: number; since: number }>("SELECT thread, since FROM clocks").map((r) => [r.thread, r.since])); this.s.run("DELETE FROM clocks"); if (this.c.on) for (const w of waiting) this.came(w.thread, w.family, told.get(w.thread) ?? w.since); }
  /** Somebody outside wrote. The time runs from their first email that nobody has answered. */
  came(thread: number, family: string, now: number): void { if (!this.clock.on) return; const t = this.times(now); this.s.run("INSERT INTO clocks (thread, family, since, due, call) VALUES (?, ?, ?, ?, ?) ON CONFLICT (thread) DO UPDATE SET family = excluded.family", thread, family, now, t.due, t.call); }
  /** An answer went out. */
  answered(thread: number, now: number): void { const r = one<{ since: number; due: number }>(this.s, "SELECT since, due FROM clocks WHERE thread = ?", thread); if (!r) return; this.s.run("INSERT INTO kept (day, took, late) VALUES (?, ?, ?)", Math.floor(now / DAY), openBetween(this.clock, r.since, now, this.zone()), now > r.due ? 1 : 0); this.over(thread); }
  /** Nobody waits here any more: it was put away, closed or thrown out. */
  over(thread: number): void { this.s.run("DELETE FROM clocks WHERE thread = ?", thread); }
  join(keep: number, t: number): void { this.s.run("UPDATE OR IGNORE clocks SET thread = ? WHERE thread = ?", keep, t); this.over(t); }
  runs(thread: number): boolean { return !!one(this.s, "SELECT 1 FROM clocks WHERE thread = ?", thread); }
  private waiter = (r: Row, now: number): Waiter => { const waited = openBetween(this.clock, r["since"] as number, now, this.zone()); return { thread: r["thread"] as number, family: r["family"] as string, since: r["since"] as number, due: r["due"] as number, waited, left: this.clock.within - waited }; };
  /** Who waits, the one with the least time left first. */
  waiting(now: number, limit = 50): { count: number; late: number; rows: Waiter[] } { const n = one<{ c: number; l: number }>(this.s, "SELECT count(*) c, coalesce(sum(due <= ?), 0) l FROM clocks", now)!; return { count: n.c, late: n.l, rows: this.s.all("SELECT * FROM clocks ORDER BY due LIMIT ?", limit).map((r) => this.waiter(r, now)) }; }
  of(thread: number, now: number): Waiter | null { const r = one<Row>(this.s, "SELECT * FROM clocks WHERE thread = ?", thread); return r ? this.waiter(r, now) : null; }
  /** Whose time runs out now: once when a quarter is left, once when it is over. */
  calls(now: number): { thread: number; family: string; late: boolean }[] { const out: { thread: number; family: string; late: boolean }[] = []; for (const r of this.s.all<{ thread: number; family: string; due: number; told: number }>("SELECT thread, family, due, told FROM clocks WHERE told = 0 AND call <= ? OR told = 1 AND due <= ? LIMIT 1000", now, now)) { const late = r.due <= now; this.s.run("UPDATE clocks SET told = ? WHERE thread = ?", late ? 2 : 1, r.thread); out.push({ thread: r.thread, family: r.family, late }); } return out; }
  nextCall(): number | null { return one<{ t: number | null }>(this.s, "SELECT min(CASE told WHEN 0 THEN call ELSE due END) t FROM clocks WHERE told < 2")!.t; }
  /** Who of this mailbox is away, as the staff service says. They are not on duty then, and come back by themselves. */
  get off(): { person: string; first: number; last: number }[] { return this.away ??= this.s.all<{ person: string; first: number; last: number }>("SELECT person, first, last FROM off ORDER BY first, person").map((r) => ({ ...r })); }
  setOff(l: { person: string; first: number; last: number }[]): boolean { const mine = l.filter((o) => this.clock.shifts.some((s) => s.person === o.person)).map((o) => ({ person: o.person, first: o.first, last: o.last })); if (JSON.stringify(mine) === JSON.stringify(this.off)) return false; this.s.run("DELETE FROM off"); for (const o of mine) this.s.run("INSERT INTO off (person, first, last) VALUES (?, ?, ?)", o.person, o.first, o.last); this.away = null; return true; }
  onDuty(now: number): string[] { return onDuty(this.clock, now, this.zone(), this.off); }
  nextDuty(now: number): number | null { return nextDuty(this.clock, now, this.zone(), this.off); }
  /** How well the word was kept in the last days. */
  report(days: number, now: number): Kept { const from = Math.floor(now / DAY) - days, n = one<{ a: number; l: number }>(this.s, "SELECT count(*) a, coalesce(sum(late), 0) l FROM kept WHERE day > ?", from)!; return { answered: n.a, late: n.l, usual: n.a ? one<{ took: number }>(this.s, "SELECT took FROM kept WHERE day > ? ORDER BY took LIMIT 1 OFFSET ?", from, Math.floor((n.a - 1) / 2))!.took : 0 }; }
  tidy(now: number): void { this.s.run("DELETE FROM kept WHERE day < ?", Math.floor(now / DAY) - 800); }
  /** Someone left the mailbox: their shifts go with them. */
  left(person: string): void { const c = this.clock; if (c.shifts.some((s) => s.person === person)) { this.c = { ...c, shifts: c.shifts.filter((s) => s.person !== person) }; this.write(this.c); } }
}
