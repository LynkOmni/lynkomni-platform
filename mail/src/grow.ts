/** Sending that grows, for the app that is sold. Other mail services trust a new sender slowly, and a stranger who opens a mailbox to send junk wants to send a lot at once. So a new customer starts with a small number of people outside for each day, and every day that goes well allows twice what was really sent on it. What is over it isn't refused and isn't lost: it waits and leaves by itself the next day.
 *  Emails to people in the same company never count, and neither does an email that comes in. */
import { one, shape, type Row, type Sql } from "./store.js";
const DAY = 86_400_000;
/** People outside on the first day: on the free plan and in a trial, and once somebody pays. */ export const GROW_FIRST = { free: 20, paid: 100 } as const;
/** A paying customer who comes this far, or this long without a bad day, has no such limit any more. */ export const GROW_ENOUGH = 5000, GROW_DAYS = 90;
/** What came back on one day. */ export interface DayWent { there: number; back: number; moans: number }
/** `most`: people outside today; null: as many as the plan allows. `held`: a person looks at this customer first. */
export interface GrowSays { most: number | null; sent: number; left: number | null; again: number; held: boolean }
/** One address in twenty that doesn't exist is ordinary; more is a list somebody bought. One or two alone say nothing. */
export const wentBadly = (w: DayWent): boolean => w.moans > 1 || w.back > 2 && w.back * 20 > w.there + w.back;
/** So bad that the rest of the day waits. */ const stopsNow = (w: DayWent): boolean => w.back >= 10 && w.back * 4 > w.there + w.back;
export class GrowBook {
  constructor(private s: Sql) { shape(s, "grow", [["CREATE TABLE grow (one INTEGER PRIMARY KEY CHECK (one = 1), born INTEGER NOT NULL, most INTEGER NOT NULL, day INTEGER NOT NULL, sent INTEGER NOT NULL DEFAULT 0, bad INTEGER NOT NULL, held INTEGER NOT NULL DEFAULT 0)", "CREATE TABLE grow_took (key TEXT PRIMARY KEY, day INTEGER NOT NULL) WITHOUT ROWID"]]); }
  born(now: number): void { const d = Math.floor(now / DAY); this.s.run("INSERT INTO grow (one, born, most, day, bad) VALUES (1, ?, 0, ?, ?) ON CONFLICT (one) DO NOTHING", d, d, d); }
  private row(): { born: number; most: number; day: number; sent: number; bad: number; held: number } | null { return (one<Row>(this.s, "SELECT * FROM grow WHERE one = 1") as never) ?? null; }
  /** Closes the last day something was sent on and opens today. */
  private today(now: number, paid: boolean, went: (day: number) => DayWent): { most: number | null; sent: number; held: boolean } | null {
    const r = this.row(); if (!r) return null; const d = Math.floor(now / DAY), first = paid ? GROW_FIRST.paid : GROW_FIRST.free; let { most, sent, bad } = r; most = Math.max(most, first);
    if (d > r.day) { if (sent) { if (wentBadly(went(r.day))) { most = Math.max(first, Math.floor(most / 2)); bad = r.day; } else most = Math.max(most, sent * 2); } sent = 0; this.s.run("DELETE FROM grow_took WHERE day < ?", d - 40); }
    if (d > r.day || most !== r.most) this.s.run("UPDATE grow SET most = ?, day = ?, sent = ?, bad = ? WHERE one = 1", most, Math.max(d, r.day), sent, bad);
    return { most: paid && (most >= GROW_ENOUGH || d - Math.max(r.born, bad) >= GROW_DAYS) ? null : most, sent, held: r.held === 1 };
  }
  /** Null for a company of our own: it has no such limit. */
  says(now: number, paid: boolean, went: (day: number) => DayWent): GrowSays | null {
    const t = this.today(now, paid, went); if (!t) return null; const again = (Math.floor(now / DAY) + 1) * DAY, stop = t.held || t.most !== null && stopsNow(went(Math.floor(now / DAY)));
    return { most: t.most, sent: t.sent, left: stop ? 0 : t.most === null ? null : Math.max(0, t.most - t.sent), again, held: t.held };
  }
  /** Asked when an email is about to leave, for as many people as it has outside. 0: it leaves, and it is counted once, however often it is tried. Otherwise the moment to ask again. One email to more people than a whole day allows leaves on a fresh day. */
  take(key: string, n: number, now: number, paid: boolean, went: (day: number) => DayWent): number {
    return this.s.tx(() => {
      const g = this.says(now, paid, went); if (!g || !n) return 0; if (one(this.s, "SELECT 1 FROM grow_took WHERE key = ?", key)) return 0; if (g.held) return now + 3_600_000;
      if (g.left !== null && n > g.left && (g.sent > 0 || g.left === 0)) return g.again + (n * 7919 + key.length * 104_729) % 600_000;       // not all at midnight
      this.s.run("INSERT INTO grow_took (key, day) VALUES (?, ?)", key, Math.floor(now / DAY)); this.s.run("UPDATE grow SET sent = sent + ? WHERE one = 1", n); return 0;
    });
  }
  young(now: number): boolean { const r = this.row(); return !!r && Math.floor(now / DAY) - r.born < 60; }
  hold(on: boolean): void { this.s.run("UPDATE grow SET held = ? WHERE one = 1", on ? 1 : 0); }
}
