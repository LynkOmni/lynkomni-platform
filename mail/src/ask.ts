/** Follow my request: whoever writes to a shared mailbox gets a link that shows received, being handled, answered. Behind the link is no login, no name of a colleague and no word of the emails, only how far it is. */
import { one, shape, type Sql } from "./store.js";
import { MailError } from "./company.js";
import { hex, randomName, sha256Hex, utf8 } from "./bytes.js";
import { same } from "./share.js";

const DAY = 86_400_000;
/** So long the link lives after the last email, and so many of them one address gets in a day: a machine that answers a machine soon stops. */
export const ASK_LIVES = 180 * DAY, ASK_A_DAY = 5;
export interface Track { on: boolean; /** What stands above the link in the email that goes back. */ text: string }
export interface Standing { /** What they wrote about, in their own words. */ subject: string; /** Their first email, and their newest one. */ first: number; came: number; /** Since the newest one: when somebody took it up, and when they were answered. */ handled: number | null; answered: number | null; closed: boolean; ticket: string }
const digest = (code: string): Promise<string> => sha256Hex(utf8(code));
export class Asks {
  constructor(private s: Sql) { shape(s, "asks", [["CREATE TABLE asks (id TEXT PRIMARY KEY, code TEXT NOT NULL, thread INTEGER NOT NULL UNIQUE, who TEXT NOT NULL, at INTEGER NOT NULL, ends INTEGER NOT NULL)", "CREATE INDEX asks_who ON asks (who, at)"]]); }
  /** True when this conversation gets a link: it has none yet, and its writer didn't get too many today. */
  may(thread: number, who: string, now: number): boolean { return !one(this.s, "SELECT 1 FROM asks WHERE thread = ?", thread) && one<{ n: number }>(this.s, "SELECT count(*) n FROM asks WHERE who = ? AND at > ?", who, now - DAY)!.n < ASK_A_DAY; }
  /** The place is taken in the same moment as the email comes in, so two at once make one link. */
  hold(thread: number, who: string, now: number): void { this.s.run("INSERT OR IGNORE INTO asks (id, code, thread, who, at, ends) VALUES (?, '', ?, ?, ?, ?)", randomName(), thread, who, now, now + ASK_LIVES); }
  /** Makes the code. It is told once, here, and goes behind the # of the address, so no server on the way writes it down. */
  async link(thread: number, now: number): Promise<{ id: string; code: string; ends: number } | null> {
    const code = randomName(24), d = await digest(code), r = one<{ id: string }>(this.s, "SELECT id FROM asks WHERE thread = ?", thread); if (!r) return null;
    this.s.run("UPDATE asks SET code = ?, ends = ? WHERE id = ?", d, now + ASK_LIVES, r.id); return { id: r.id, code, ends: now + ASK_LIVES };
  }
  /** Which conversation the link belongs to. A wrong code and a link that never was sound the same. */
  async open(id: string, code: string, now: number): Promise<number> {
    const d = await digest(code), r = one<{ thread: number; code: string; ends: number }>(this.s, "SELECT thread, code, ends FROM asks WHERE id = ?", id); if (!r || !r.code || !same(r.code, d)) throw new MailError("link_unknown", ""); if (r.ends <= now) throw new MailError("link_over", ""); return r.thread;
  }
  /** They wrote again: the link lives on from here. */
  alive(thread: number, now: number): void { this.s.run("UPDATE asks SET ends = ? WHERE thread = ?", now + ASK_LIVES, thread); }
  join(keep: number, thread: number): void { this.s.run("UPDATE OR IGNORE asks SET thread = ? WHERE thread = ?", keep, thread); this.s.run("DELETE FROM asks WHERE thread = ?", thread); }
  tidy(now: number): void { this.s.run("DELETE FROM asks WHERE ends < ?", now - 30 * DAY); }
}
