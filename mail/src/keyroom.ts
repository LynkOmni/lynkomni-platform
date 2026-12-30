/** The keys that seal our customers' emails. A customer puts two pointers in the records of their domain, once: `mailkey1` and `mailkey2`, each to a name of ours. What stands behind those names is ours to change. So a key can be changed, on its day or in a hurry
 *  because it was stolen, and no customer does anything. One key serves one room, a small part of all domains, so a stolen one says nothing about the others; a domain's room follows from its name and never changes.
 *  Of the two keys of a room one seals and the other stands ready, known to the world, so the change itself takes no waiting. */
import { asciiDomain } from "./address.js"; import { utf8 } from "./bytes.js";
import { newSeal, openSeal, type Seal } from "./dkim.js"; import { NotNow, type Dns } from "./dns.js"; import { one, shape, type Sql } from "./store.js"; import type { Home } from "./domain.js";
import { lockText, openText, type Ring } from "./vault.js";

export interface KeyWorld { /** Puts one text at one of our own names, in place of what stood there. Asked twice it does no harm. */ put(name: string, text: string): Promise<void>; /** Asks the internet what stands there. */ dns: Pick<Dns, "txt">; ring: Promise<Ring>; /** The name above all rooms. We keep it for good: customers' records point into it. */ at: string; /** How long the internet remembers an old answer. */ remembers?: number; /** How many rooms there are. It can never change once a customer points into one. */ rooms?: number }
export type Why = "yearly" | "stolen";
const MIN = 60_000, DAY = 86_400_000, YEAR = 365 * DAY, SLOTS = [1, 2] as const, other = (s: 1 | 2): 1 | 2 => s === 1 ? 2 : 1, tight = (s: string): string => s.replace(/\s+/g, "");
/** After a calm change the old key stands a week longer, for emails that still wait somewhere; a stolen one goes after five minutes, enough for the emails that are on their way at that moment. */
const STAYS: Record<Why, number> = { yearly: 7 * DAY, stolen: 5 * MIN };
type Row = { room: number; slot: 1 | 2; secret: string; record: string; made: number; /** Since when the internet gives this key out; 0: not yet. */ seen: number; /** When it is replaced by a new one; 0: it stays. */ out: number };

export class KeyRoom {
  private open = new Map<string, Seal>(); readonly rooms: number; private remembers: number;
  constructor(private s: Sql, private w: KeyWorld) {
    this.rooms = w.rooms ?? 512; this.remembers = w.remembers ?? 5 * MIN;
    shape(s, "keyroom", [["CREATE TABLE room (room INTEGER PRIMARY KEY, now INTEGER NOT NULL, leave TEXT NOT NULL DEFAULT '', next INTEGER NOT NULL DEFAULT 0)", "CREATE TABLE roomkey (room INTEGER NOT NULL, slot INTEGER NOT NULL, secret TEXT NOT NULL, record TEXT NOT NULL, made INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, out INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (room, slot)) WITHOUT ROWID", "CREATE INDEX room_next ON room (next)", "CREATE TABLE changed (n INTEGER PRIMARY KEY, at INTEGER NOT NULL, why TEXT NOT NULL, rooms INTEGER NOT NULL, who TEXT NOT NULL)"]]);
  }
  /** A domain's room follows from its name alone, so nothing has to be kept about it. */
  async roomOf(domain: string): Promise<number> { const h = new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(asciiDomain(domain)) as Uint8Array<ArrayBuffer>)); return ((h[0]! << 16) | (h[1]! << 8) | h[2]!) % this.rooms; }
  private nameOf(room: number, slot: 1 | 2): string { return `k${slot}.r${room}.${this.w.at}`; }
  private rows(room: number): Row[] { return this.s.all<Row>("SELECT * FROM roomkey WHERE room = ? ORDER BY slot", room); }
  /** The two records a customer puts in once. */
  async pointers(domain: string): Promise<Home["keys"]> { const r = await this.roomOf(domain), rows = this.rows(r); return SLOTS.map((s) => ({ selector: `mailkey${s}`, record: rows.find((x) => x.slot === s)?.record ?? "", at: this.nameOf(r, s) })); }
  /** What seals an email of this domain just now. Nothing leaves unsealed: while a room has no key that the internet knows, the email waits. */
  async seals(domain: string): Promise<Seal[]> {
    const d = asciiDomain(domain), room = await this.roomOf(d), r = one<{ now: 1 | 2 }>(this.s, "SELECT now FROM room WHERE room = ?", room), k = r && this.rows(room).find((x) => x.slot === r.now); if (!k || !k.seen) throw new NotNow(`key of ${d}`);
    const at = `${room}/${k.slot}/${k.made}`; let s = this.open.get(at); if (!s) { s = await openSeal(d, `mailkey${k.slot}`, "rsa-sha256", await openText(await this.w.ring, k.secret, this.nameOf(room, k.slot))); this.open.set(at, s); if (this.open.size > 1000) this.open.delete(this.open.keys().next().value!); }
    return [{ ...s, domain: d }];
  }
  /** Asks for new keys: of these rooms or of all, on their day or because somebody else has them. `both`: also the one that stands ready is known to a stranger. Every change is written down. */
  change(why: Why, who: string, now: number, o: { rooms?: number[]; both?: boolean } = {}): number {
    const l = (o.rooms ?? this.s.all<{ room: number }>("SELECT room FROM room").map((x) => x.room)).filter((r) => Number.isInteger(r) && r >= 0 && r < this.rooms); if (!l.length) return 0;
    this.s.tx(() => { for (const r of l) { const at = one<{ now: 1 | 2; leave: string }>(this.s, "SELECT now, leave FROM room WHERE room = ?", r); if (!at) continue; this.s.run("UPDATE room SET leave = ?, next = 0 WHERE room = ?", at.leave === "stolen" ? "stolen" : why, r); if (why === "stolen") this.s.run(`UPDATE roomkey SET out = ? WHERE room = ? AND slot = ? AND ${o.both ? "1" : "out > 0"}`, now, r, other(at.now)); } this.s.run("INSERT INTO changed (at, why, rooms, who) VALUES (?, ?, ?, ?)", now, why, l.length, who); });
    return l.length;
  }
  changes(): { at: number; why: Why; rooms: number; who: string }[] { return this.s.all("SELECT at, why, rooms, who FROM changed ORDER BY n DESC LIMIT 200"); }
  /** When there is something to do again; null when nothing is planned. */
  next(): number | null { if (one<{ n: number }>(this.s, "SELECT count(*) AS n FROM room")!.n < this.rooms) return 0; return one<{ t: number | null }>(this.s, "SELECT min(next) AS t FROM room WHERE next < 9e15")!.t; }
  state(): { rooms: number; busy: number; ready: number } { const n = (q: string): number => one<{ n: number }>(this.s, q)!.n; return { rooms: this.rooms, busy: n("SELECT count(*) AS n FROM room WHERE leave <> '' OR EXISTS (SELECT 1 FROM roomkey k WHERE k.room = room.room AND (k.seen = 0 OR k.out > 0))"), ready: n("SELECT count(*) AS n FROM room r JOIN roomkey k ON k.room = r.room AND k.slot = r.now WHERE k.seen > 0") }; }
  /** Does what is due in up to `most` rooms, a few at a time. Whatever stops it half way, the next call goes on from there. Returns how many were looked at. */
  async tick(now: number, most = 64): Promise<number> {
    const had = one<{ n: number }>(this.s, "SELECT count(*) AS n FROM room")!.n; if (had < this.rooms) this.s.tx(() => { const have = new Set(this.s.all<{ room: number }>("SELECT room FROM room").map((x) => x.room)); let n = 0; for (let r = 0; r < this.rooms && n < most; r++) if (!have.has(r)) { this.s.run("INSERT INTO room (room, now) VALUES (?, 1)", r); n++; } });
    const l = this.s.all<{ room: number }>("SELECT room FROM room WHERE next <= ? ORDER BY next, room LIMIT ?", now, most).map((x) => x.room), work = [...l]; await Promise.all(Array.from({ length: 8 }, async () => { for (let r = work.shift(); r !== undefined; r = work.shift()) await this.one(r, now); })); return l.length;
  }
  private async one(room: number, now: number): Promise<void> {
    const mine = now + MIN; this.s.run("UPDATE room SET next = ? WHERE room = ?", mine, room);      // whoever asks for a new key meanwhile sets it back to 0, and then it stays 0
    let next = 9e15; const again = (t: number): void => { next = Math.min(next, t); };
    for (const slot of SLOTS) {
      let k = this.rows(room).find((x) => x.slot === slot); const seals = one<{ now: number }>(this.s, "SELECT now FROM room WHERE room = ?", room)!.now === slot;
      if (!k || (k.out && k.out <= now && !seals)) { const name = this.nameOf(room, slot), n = await newSeal("room.invalid", `mailkey${slot}`), secret = await lockText(await this.w.ring, n.secret, name); this.s.run("INSERT INTO roomkey (room, slot, secret, record, made) VALUES (?, ?, ?, ?, ?) ON CONFLICT (room, slot) DO UPDATE SET secret = excluded.secret, record = excluded.record, made = excluded.made, seen = 0, out = 0", room, slot, secret, n.record, now); k = this.rows(room).find((x) => x.slot === slot)!; }
      else if (k.out && !seals) again(k.out);
      if (!k.seen) { const name = this.nameOf(room, slot); try { await this.w.put(name, k.record); if ((await this.w.dns.txt(name)).some((x) => tight(x) === tight(k!.record))) this.s.run("UPDATE roomkey SET seen = ? WHERE room = ? AND slot = ? AND made = ?", now, room, slot, k.made); else again(now + MIN); } catch { again(now + MIN); } }
    }
    const r = one<{ now: 1 | 2; leave: Why | "" }>(this.s, "SELECT now, leave FROM room WHERE room = ?", room)!, on = this.rows(room).find((x) => x.slot === r.now)!, to = this.rows(room).find((x) => x.slot === other(r.now));
    if (!r.leave && on.made + YEAR <= now) { r.leave = "yearly"; this.s.run("UPDATE room SET leave = 'yearly' WHERE room = ?", room); } else if (!r.leave) again(on.made + YEAR);
    if (r.leave && to) {      // the other one takes over once everybody in the world who asks gets it
      if (to.seen && !to.out && to.seen + this.remembers <= now) this.s.tx(() => { this.s.run("UPDATE room SET now = ?, leave = '' WHERE room = ?", other(r.now), room); this.s.run("UPDATE roomkey SET out = ? WHERE room = ? AND slot = ?", now + STAYS[r.leave as Why], room, r.now); again(now + STAYS[r.leave as Why]); });
      else again(to.seen && !to.out ? to.seen + this.remembers : now + MIN);
    }
    this.s.run("UPDATE room SET next = ? WHERE room = ? AND next = ?", next, room, mine);
  }
}
