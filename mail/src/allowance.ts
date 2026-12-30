/** What a whole app may send to people outside on one day. The provider allows our house a number of emails a day, and a part of it is kept for our own mail; the app that is sold is told only what is left for it, and never where that number comes from. When the day is full, nothing is refused and nothing is lost: what is left waits and leaves by itself the next day. Those who don't pay may use half of it, so a wave of new free mailboxes never makes the email of a paying customer late. The last twentieth is for what answers somebody by itself: a forward, an answer, a code. */
import { one, shape, type Sql } from "./store.js";
const DAY = 86_400_000;
export interface DayUsed { sent: number; free: number; /** Emails that were told to wait. */ waited: number }
export class Allowance {
  constructor(private s: Sql) { shape(s, "allowance", [["CREATE TABLE allowance (day INTEGER PRIMARY KEY, sent INTEGER NOT NULL DEFAULT 0, free INTEGER NOT NULL DEFAULT 0, waited INTEGER NOT NULL DEFAULT 0)"]]); }
  used(now: number): DayUsed { return { ...(one<{ sent: number; free: number; waited: number }>(this.s, "SELECT sent, free, waited FROM allowance WHERE day = ?", Math.floor(now / DAY)) ?? { sent: 0, free: 0, waited: 0 }) }; }
  /** For `n` people, of `most` a day. 0: it leaves and is counted. Otherwise the moment to ask again. `go`: it answers somebody, so it may use the last of the day too. */
  take(n: number, now: number, most: number, pays: boolean, go: boolean): number {
    return this.s.tx(() => {
      const d = Math.floor(now / DAY), u = this.used(now), full = u.sent > 0 && u.sent + n > (go ? most : most * 19 / 20) || !go && !pays && u.free > 0 && u.free + n > most / 2; if (!u.sent) this.s.run("DELETE FROM allowance WHERE day < ?", d - 40);
      if (full) { this.s.run("INSERT INTO allowance (day, waited) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET waited = waited + 1", d); return (d + 1) * DAY + (n * 7919 + u.waited * 104_729) % 900_000; }       // not all at midnight
      this.s.run("INSERT INTO allowance (day, sent, free) VALUES (?, ?, ?) ON CONFLICT (day) DO UPDATE SET sent = sent + excluded.sent, free = free + excluded.free", d, n, pays ? 0 : n); return 0;
    });
  }
}
