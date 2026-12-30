/** Mailboxes that were closed. Closing deletes nothing: a mailbox closed by mistake opens again as it was. What comes for it meanwhile is never taken and thrown away. On the first day the sender's server is asked to try again later, which every mail server does by itself for days, so after a quick repair everything still arrives. After that day the sender is told that there is no such address. Either way it is written down who wrote and when, never what about, so whoever runs the mail can name every one that didn't come. */
import { one, shape, type Row, type Sql } from "./store.js";
const DAY = 86_400_000; /** For so long the sender is asked to try again. */ export const SHUT_SOFT = DAY; /** For so long after the closing it is written down who wrote. */ export const SHUT_NAMES = 30 * DAY; const MOST = 20_000;
export interface ShutBox { id: string; address: string; name: string; at: number; /** Emails that came for it and haven't arrived. */ missed: number }
export interface Missed { from: string; at: number; /** It arrived after all, when the mailbox was open again. */ came: number }
export class Shut {
  constructor(private s: Sql) { shape(s, "shut", [["ALTER TABLE mailboxes ADD COLUMN shut INTEGER NOT NULL DEFAULT 0", "CREATE TABLE missed (n INTEGER PRIMARY KEY, mailbox TEXT NOT NULL, family TEXT NOT NULL, sender TEXT NOT NULL, at INTEGER NOT NULL, came INTEGER NOT NULL DEFAULT 0, UNIQUE (mailbox, family))"]]); }
  put(id: string, now: number): void { this.s.run("UPDATE mailboxes SET shut = ? WHERE id = ?", now, id); }
  /** Which of these somebody closed only just now. */
  soft(ids: string[], now: number): boolean { return ids.some((id) => { const at = this.at(id); return at > 0 && now - at < SHUT_SOFT; }); }
  private at(id: string): number { return one<{ shut: number }>(this.s, "SELECT shut FROM mailboxes WHERE id = ? AND state = 'closed'", id)?.shut ?? 0; }
  miss(ids: string[], family: string, sender: string, now: number): void {
    for (const id of ids) { const at = this.at(id); if (!at || now - at > SHUT_NAMES || one<{ n: number }>(this.s, "SELECT count(*) n FROM missed WHERE mailbox = ?", id)!.n >= MOST) continue; this.s.run("INSERT OR IGNORE INTO missed (mailbox, family, sender, at) VALUES (?, ?, ?, ?)", id, family, sender.slice(0, 320), now); }
  }
  /** Whether something is still awaited here, so that only then anybody asks what came. */
  awaits(id: string): boolean { return one(this.s, "SELECT 1 FROM missed WHERE mailbox = ? AND came = 0 LIMIT 1", id) !== undefined; }
  came(id: string, family: string, now: number): void { this.s.run("UPDATE missed SET came = ? WHERE mailbox = ? AND family = ? AND came = 0", now, id, family); }
  boxes(): ShutBox[] { return this.s.all<Row>("SELECT id, address, name, shut, (SELECT count(*) FROM missed x WHERE x.mailbox = m.id AND x.came = 0) missed FROM mailboxes m WHERE state = 'closed' ORDER BY shut DESC, address").map((r) => ({ id: r["id"] as string, address: r["address"] as string, name: r["name"] as string, at: r["shut"] as number, missed: r["missed"] as number })); }
  /** Mailboxes that are open again, with what came for them meanwhile. */
  again(): { id: string; address: string; name: string; missed: number; came: number }[] { return this.s.all<Row>("SELECT m.id, m.address, m.name, sum(x.came = 0) missed, sum(x.came > 0) came FROM missed x JOIN mailboxes m ON m.id = x.mailbox AND m.state != 'closed' GROUP BY m.id ORDER BY m.address").map((r) => ({ id: r["id"] as string, address: r["address"] as string, name: r["name"] as string, missed: r["missed"] as number, came: r["came"] as number })); }
  /** Whether there is anything to show. */
  any(): boolean { return one(this.s, "SELECT 1 FROM mailboxes WHERE state = 'closed' UNION ALL SELECT 1 FROM missed LIMIT 1") !== undefined; }
  names(id: string, after = 0, limit = 200): { rows: Missed[]; next: number; missed: number; came: number } {
    const l = this.s.all<Row>("SELECT n, sender, at, came FROM missed WHERE mailbox = ? AND n > ? ORDER BY n LIMIT ?", id, after, limit), n = one<{ m: number; c: number }>(this.s, "SELECT coalesce(sum(came = 0), 0) m, coalesce(sum(came > 0), 0) c FROM missed WHERE mailbox = ?", id)!;
    return { rows: l.map((r) => ({ from: r["sender"] as string, at: r["at"] as number, came: r["came"] as number })), next: l.length === limit ? l.at(-1)!["n"] as number : 0, missed: n.m, came: n.c };
  }
  /** The names of who wrote are kept for 90 days. */
  tidy(now: number): void { this.s.run("DELETE FROM missed WHERE at < ?", now - 90 * DAY); }
}
