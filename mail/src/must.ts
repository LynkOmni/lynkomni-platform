/** A company message that everybody it goes to confirms they have read. Each person gets their own copy, their answer reaches only the sender, and the company sees exactly who still has to. */
import { mustBe as need } from "./deeds.js";
import { one, shape, type Row, type Sql } from "./store.js";

export interface MustAsk { subject: string; text: string; /** Everybody, or the ids of group addresses. */ to: string[]; /** In each person's own morning instead of at once. */ morning: boolean; /** Again after so many days for whoever hasn't read it; 0 is never. */ every: number }
export interface Must { id: string; mailbox: string; person: string; subject: string; text: string; at: number; morning: boolean; every: number; over: boolean; /** Everybody it is for who still works here. */ all: number; read: number; came: number }
export interface MustReader { person: string; name: string; mailbox: string; came: number | null; read: number | null }
/** Again at most so often; after that a person has to speak with them. */
export const MUST_AGAIN = 10;
const MOST = 5_000, HERE = "FROM readers r JOIN people p ON p.id = r.person AND p.state = 'on'";

export class Musts {
  constructor(private s: Sql) {
    shape(s, "musts", [["CREATE TABLE musts (id TEXT PRIMARY KEY, mailbox TEXT NOT NULL, person TEXT NOT NULL, subject TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, morning INTEGER NOT NULL, every INTEGER NOT NULL, over INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE readers (must TEXT NOT NULL, person TEXT NOT NULL, mailbox TEXT NOT NULL, handed INTEGER NOT NULL DEFAULT 0, family TEXT NOT NULL DEFAULT '', came INTEGER, read INTEGER, again INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (must, person))", "CREATE INDEX readers_open ON readers (must, read, handed)"]]);
  }
  start(id: string, mailbox: string, person: string, x: MustAsk, readers: { person: string; mailbox: string }[], now: number): number {
    const subject = x.subject.replace(/\s+/g, " ").trim(), text = x.text.trim(); need(subject, "subject_missing"); need(text && text.length <= 100_000, "words_missing"); need(Number.isInteger(x.every) && x.every >= 0 && x.every <= 30, "days_wrong"); need(readers.length, "nobody_to_read");
    this.s.run("INSERT INTO musts (id, mailbox, person, subject, text, at, morning, every) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, mailbox, person, subject.slice(0, 300), text, now, x.morning ? 1 : 0, x.every); for (const r of readers) this.s.run("INSERT OR IGNORE INTO readers (must, person, mailbox) VALUES (?, ?, ?)", id, r.person, r.mailbox); return readers.length;
  }
  private row = (r: Row): Must => { const id = r["id"] as string, c = one<{ a: number; r: number; c: number }>(this.s, `SELECT count(*) a, count(r.read) r, count(r.came) c ${HERE} WHERE r.must = ?`, id)!; return { id, mailbox: r["mailbox"] as string, person: r["person"] as string, subject: r["subject"] as string, text: r["text"] as string, at: r["at"] as number, morning: r["morning"] === 1, every: r["every"] as number, over: r["over"] === 1, all: c.a, read: c.r, came: c.c }; };
  all(): Must[] { return this.s.all("SELECT * FROM musts ORDER BY at DESC, id LIMIT 200").map(this.row); }
  get(id: string): Must | null { const r = one<Row>(this.s, "SELECT * FROM musts WHERE id = ?", id); return r ? this.row(r) : null; }
  /** Who still has to, or who has read it, by name. */
  readers(id: string, read: boolean, after = "", limit = 200): { rows: MustReader[]; next: string } {
    const at = after.indexOf("|"), l = this.s.all<{ person: string; name: string; mailbox: string; came: number | null; read: number | null }>(`SELECT r.person, p.name, r.mailbox, r.came, r.read ${HERE} WHERE r.must = ? AND r.read IS ${read ? "NOT NULL" : "NULL"} ${after ? "AND (p.name, r.person) > (?, ?)" : ""} ORDER BY p.name, r.person LIMIT ?`, id, ...(after ? [after.slice(at + 1), after.slice(0, at)] : []), limit + 1).map((r) => ({ ...r }));
    const rows = l.slice(0, limit), last = rows.at(-1); return { rows, next: l.length > limit && last ? `${last.person}|${last.name}` : "" };
  }
  /** The next ones who still have to get it. */
  next(id: string, limit: number): { person: string; mailbox: string }[] { return this.s.all<{ person: string; mailbox: string }>(`SELECT r.person, r.mailbox ${HERE} JOIN musts m ON m.id = r.must AND m.over = 0 WHERE r.must = ? AND r.handed = 0 ORDER BY r.person LIMIT ?`, id, limit).map((r) => ({ ...r })); }
  handed(id: string, people: string[]): void { for (const p of people) this.s.run("UPDATE readers SET handed = 1 WHERE must = ? AND person = ?", id, p); }
  /** What a mailbox puts into its inbox, or nothing when it has it already or it is over. */
  copy(id: string, mailbox: string): Must | null { return one(this.s, "SELECT 1 FROM readers r JOIN musts m ON m.id = r.must AND m.over = 0 WHERE r.must = ? AND r.mailbox = ? AND r.came IS NULL", id, mailbox) ? this.get(id) : null; }
  came(id: string, mailbox: string, family: string, now: number): void { this.s.run("UPDATE readers SET came = coalesce(came, ?), family = ? WHERE must = ? AND mailbox = ?", now, family, id, mailbox); }
  /** Only the person it is for can say so, and only the first time counts. */
  read(id: string, person: string, now: number): number { const r = one<{ read: number | null }>(this.s, "SELECT read FROM readers WHERE must = ? AND person = ?", id, person); need(r, "not_yours"); if (r!.read !== null) return r!.read; this.s.run("UPDATE readers SET read = ? WHERE must = ? AND person = ?", now, id, person); return now; }
  /** For the card above the email: when this person read it, and whether anybody still waits for that. */
  mine(id: string, person: string): { mine: boolean; read: number | null; over: boolean } | null { const m = one<{ over: number }>(this.s, "SELECT over FROM musts WHERE id = ?", id); if (!m) return null; const r = one<{ read: number | null }>(this.s, "SELECT read FROM readers WHERE must = ? AND person = ?", id, person); return { mine: !!r, read: r?.read ?? null, over: m.over === 1 }; }
  /** Whoever got it and hasn't said that they read it. Counted, so nobody is asked for ever. */
  late(id: string, by: number, limit = MOST): { person: string; mailbox: string; family: string }[] { return this.s.all<{ person: string; mailbox: string; family: string }>(`SELECT r.person, r.mailbox, r.family ${HERE} JOIN musts m ON m.id = r.must AND m.over = 0 WHERE r.must = ? AND r.read IS NULL AND r.came IS NOT NULL AND r.came <= ? AND r.again < ? ORDER BY r.person LIMIT ?`, id, by, MUST_AGAIN, limit).map((r) => ({ ...r })); }
  asked(id: string, people: string[]): void { for (const p of people) this.s.run("UPDATE readers SET again = again + 1 WHERE must = ? AND person = ?", id, p); }
  over(id: string): void { need(this.get(id), "message_unknown", id); this.s.run("UPDATE musts SET over = 1 WHERE id = ?", id); }
}
