/** Who asked this business to stop its offers. One list for the whole business: whoever stopped here is stopped in its other services too, and the other way round. Receipts, orders and answers still reach them; only what goes to many asks this list. */
import { one, type Sql } from "./store.js";
import { plain } from "./address.js";
const pieces = <T>(l: T[], n = 100): T[][] => Array.from({ length: Math.ceil(l.length / n) }, (_x, i) => l.slice(i * n, i * n + n)), marks = (n: number): string => Array(n).fill("?").join(", ");
/** One change of the list: who, whether they are stopped now, and when they said so. */
export interface StopChange { address: string; on: boolean; at: number }
/** The list of the business outside its mail. It takes what changed here and says what changed there since the last time. Told twice, nothing happens twice. */
export interface StopHouse { trade(m: { company: string; since: string; changes: StopChange[] }): Promise<{ changes: StopChange[]; next: string; more: boolean }> }
export const STOP_ROUND = 500;
/** The rows added to the company's own list, so a change can be told and a later one wins over an earlier one. */
export const STOP_STEP = ["ALTER TABLE stops ADD COLUMN gone INTEGER NOT NULL DEFAULT 0", "ALTER TABLE stops ADD COLUMN told INTEGER NOT NULL DEFAULT 0", "CREATE INDEX stops_told ON stops (told) WHERE told = 0", "CREATE TABLE stop_mark (one INTEGER PRIMARY KEY CHECK (one = 1), since TEXT NOT NULL)"];

export class Stops {
  constructor(private s: Sql) {}
  /** The newest wish of a person counts. Of two in the same moment the one that stops counts. */
  private put(address: string, on: boolean, at: number, mailbox: string, told: boolean): void {
    const a = plain(address); if (!a) return; const old = one<{ at: number; gone: number }>(this.s, "SELECT at, gone FROM stops WHERE address = ?", a); if (old && (old.at > at || old.at === at && (!old.gone || !on)) || old && !old.gone && on || !old && !on) return;
    this.s.run("INSERT INTO stops (address, at, mailbox, gone, told) VALUES (?, ?, ?, ?, ?) ON CONFLICT (address) DO UPDATE SET at = excluded.at, mailbox = excluded.mailbox, gone = excluded.gone, told = excluded.told", a, at, mailbox, on ? 0 : 1, told ? 1 : 0);
  }
  stop(address: string, mailbox: string, now: number): void { this.put(address, true, now, mailbox, false); }
  unstop(address: string, now: number): void { const o = one<{ at: number }>(this.s, "SELECT at FROM stops WHERE address = ?", plain(address)); if (o) this.put(address, false, Math.max(now, o.at + 1), "", false); }
  which(addresses: string[]): string[] { return pieces(addresses.map(plain)).flatMap((g) => this.s.all<{ address: string }>(`SELECT address FROM stops WHERE gone = 0 AND address IN (${marks(g.length)})`, ...g).map((r) => r.address)); }
  all(): { address: string; at: number; /** They said it in another service of the business. */ elsewhere: boolean }[] { return this.s.all<{ address: string; at: number; mailbox: string }>("SELECT address, at, mailbox FROM stops WHERE gone = 0 ORDER BY at DESC, address LIMIT 5000").map((r) => ({ address: r.address, at: r.at, elsewhere: r.mailbox === "*" })); }
  /** What the other side doesn't know yet, and how far we have read theirs. */
  out(): { since: string; changes: StopChange[] } { return { since: one<{ since: string }>(this.s, "SELECT since FROM stop_mark")?.since ?? "", changes: this.s.all<{ address: string; at: number; gone: number }>("SELECT address, at, gone FROM stops WHERE told = 0 ORDER BY at LIMIT ?", STOP_ROUND).map((r) => ({ address: r.address, on: !r.gone, at: r.at })) }; }
  /** The other side answered. What changed here while it was asked stays to be told. */
  traded(sent: StopChange[], got: StopChange[], next: string): { more: boolean } {
    return this.s.tx(() => { for (const c of sent) this.s.run("UPDATE stops SET told = 1 WHERE address = ? AND at = ? AND gone = ?", c.address, c.at, c.on ? 0 : 1); for (const c of got) if (typeof c?.address === "string" && c.address.length <= 320 && c.address.includes("@") && typeof c.on === "boolean" && Number.isSafeInteger(c.at) && c.at > 0) this.put(c.address, c.on, c.at, "*", true);
      this.s.run("INSERT INTO stop_mark (one, since) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET since = excluded.since", next.slice(0, 200)); return { more: !!one(this.s, "SELECT 1 FROM stops WHERE told = 0 LIMIT 1") }; });
  }
}
/** Both lists are made the same, a round at a time. When the other side can't be reached this fails, and whoever asked waits: nobody gets an offer because a line was down. */
export async function tradeStops(house: StopHouse, co: { stopsOut(): Promise<{ since: string; changes: StopChange[] }>; stopsTraded(sent: StopChange[], got: StopChange[], next: string): Promise<{ more: boolean }> }, company: string): Promise<void> {
  for (let i = 0; i < 200; i++) { const o = await co.stopsOut(), a = await house.trade({ company, ...o }), r = await co.stopsTraded(o.changes, a.changes, a.next); if (!a.more && !r.more) return; }
  throw new Error("stops_more");                                                                       // a very long list goes on from here the next time
}
