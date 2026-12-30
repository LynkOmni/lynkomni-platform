/** A company message that everybody it goes to confirms they have read. Each person gets their own copy, their answer reaches only the sender, and the company sees exactly who still has to. */
import { mustBe as need } from "./deeds.js";
import { one, shape, type Row, type Sql } from "./store.js";

export interface MustAsk { subject: string; text: string; /** Everybody, or the ids of group addresses. */ to: string[]; /** In each person's own morning instead of at once. */ morning: boolean; /** Again after so many days for whoever hasn't read it; 0 is never. */ every: number }
export interface Must { id: string; mailbox: string; person: string; subject: string; text: string; at: number; morning: boolean; every: number; over: boolean; /** Everybody it is for who still works here. */ all: number; read: number; came: number }
export interface MustReader { person: string; name: string; mailbox: string; came: number | null; read: number | null }
/** Again at most so often; after that a person has to speak with them. */
export const MUST_AGAIN = 10;
const HERE = "FROM readers r JOIN people p ON p.id = r.person AND p.state = 'on'";

export class Musts {
  constructor(private s: Sql) {
    shape(s, "musts", [["CREATE TABLE musts (id TEXT PRIMARY KEY, mailbox TEXT NOT NULL, person TEXT NOT NULL, subject TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, morning INTEGER NOT NULL, every INTEGER NOT NULL, over INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE readers (must TEXT NOT NULL, person TEXT NOT NULL, mailbox TEXT NOT NULL, handed INTEGER NOT NULL DEFAULT 0, family TEXT NOT NULL DEFAULT '', came INTEGER, read INTEGER, again INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (must, person))", "CREATE INDEX readers_open ON readers (must, read, handed)"],
      // how many it is for, got it and read it is kept as it changes: nobody counts half a million people for each of them
      ["ALTER TABLE musts ADD COLUMN n INTEGER NOT NULL DEFAULT 0", "ALTER TABLE musts ADD COLUMN n_came INTEGER NOT NULL DEFAULT 0", "ALTER TABLE musts ADD COLUMN n_read INTEGER NOT NULL DEFAULT 0", "CREATE INDEX readers_box ON readers (must, mailbox)", "CREATE INDEX readers_who ON readers (person)", `UPDATE musts SET (n, n_came, n_read) = (SELECT count(*), count(r.came), count(r.read) ${HERE} WHERE r.must = musts.id)`]]);
  }
  start(id: string, mailbox: string, person: string, x: MustAsk, readers: Set<string> | null, now: number): number {
    const subject = x.subject.replace(/\s+/g, " ").trim(), text = x.text.trim(); need(subject, "subject_missing"); need(text && text.length <= 100_000, "words_missing"); need(Number.isInteger(x.every) && x.every >= 0 && x.every <= 30, "days_wrong");
    // the database picks everybody itself: a list of half a million people would not fit into the memory of one company's place
    const FROM = "FROM owners o JOIN people p ON p.id = o.person AND p.state = 'on' JOIN mailboxes m ON m.id = o.mailbox AND m.state != 'closed' WHERE o.person != ?";
    if (!readers) this.s.run(`INSERT INTO readers (must, person, mailbox) SELECT ?, o.person, min(o.mailbox) ${FROM} GROUP BY o.person`, id, person);
    else for (const who of readers) this.s.run(`INSERT OR IGNORE INTO readers (must, person, mailbox) SELECT ?, o.person, min(o.mailbox) ${FROM} AND o.person = ? GROUP BY o.person`, id, person, who);
    const n = one<{ n: number }>(this.s, "SELECT count(*) n FROM readers WHERE must = ?", id)!.n; need(n, "nobody_to_read");
    this.s.run("INSERT INTO musts (id, mailbox, person, subject, text, at, morning, every, n) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", id, mailbox, person, subject.slice(0, 300), text, now, x.morning ? 1 : 0, x.every, n); return n;
  }
  private row = (r: Row): Must => { return { id: r["id"] as string, mailbox: r["mailbox"] as string, person: r["person"] as string, subject: r["subject"] as string, text: r["text"] as string, at: r["at"] as number, morning: r["morning"] === 1, every: r["every"] as number, over: r["over"] === 1, all: r["n"] as number, read: r["n_read"] as number, came: r["n_came"] as number }; };
  /** Somebody left, or came back: they count no longer, or again. */
  moved(person: string, on: boolean): void { const k = on ? 1 : -1; for (const r of this.s.all<{ must: string; came: number | null; read: number | null }>("SELECT must, came, read FROM readers WHERE person = ?", person)) this.s.run("UPDATE musts SET n = n + ?, n_came = n_came + ?, n_read = n_read + ? WHERE id = ?", k, r.came === null ? 0 : k, r.read === null ? 0 : k, r.must); }
  private here(person: string): boolean { return !!one(this.s, "SELECT 1 FROM people WHERE id = ? AND state = 'on'", person); }
  all(): Must[] { return this.s.all("SELECT * FROM musts ORDER BY at DESC, id LIMIT 200").map(this.row); }
  get(id: string): Must | null { const r = one<Row>(this.s, "SELECT * FROM musts WHERE id = ?", id); return r ? this.row(r) : null; }
  /** Who still has to, or who has read it, by name. */
  readers(id: string, read: boolean, after = "", limit = 200): { rows: MustReader[]; next: string } {
    const at = after.indexOf("|"), l = this.s.all<{ person: string; name: string; mailbox: string; came: number | null; read: number | null }>(`SELECT r.person, p.name, r.mailbox, r.came, r.read ${HERE} WHERE r.must = ? AND r.read IS ${read ? "NOT NULL" : "NULL"} ${after ? "AND (p.name, r.person) > (?, ?)" : ""} ORDER BY p.name, r.person LIMIT ?`, id, ...(after ? [after.slice(at + 1), after.slice(0, at)] : []), limit + 1).map((r) => ({ ...r }));
    const rows = l.slice(0, limit), last = rows.at(-1); return { rows, next: l.length > limit && last ? `${last.person}|${last.name}` : "" };
  }
  /** Everybody it is for, in a fixed order, for the list as a file. */
  everyone(id: string, after: string, limit: number): MustReader[] { return this.s.all<Row>(`SELECT r.person, p.name, r.mailbox, r.came, r.read ${HERE} WHERE r.must = ? AND r.person > ? ORDER BY r.person LIMIT ?`, id, after, limit).map((r) => ({ ...r }) as unknown as MustReader); }
  /** The next ones who still have to get it, after this person. */
  next(id: string, after: string, limit: number): { person: string; mailbox: string }[] { return this.s.all<{ person: string; mailbox: string }>(`SELECT r.person, r.mailbox ${HERE} JOIN musts m ON m.id = r.must AND m.over = 0 WHERE r.must = ? AND r.person > ? AND +r.handed = 0 ORDER BY r.person LIMIT ?`, id, after, limit).map((r) => ({ ...r })); }
  handed(id: string, people: string[]): void { for (const p of people) this.s.run("UPDATE readers SET handed = 1 WHERE must = ? AND person = ?", id, p); }
  /** What a mailbox puts into its inbox, or nothing when it has it already or it is over. */
  copy(id: string, mailbox: string): Must | null { return one(this.s, "SELECT 1 FROM readers r JOIN musts m ON m.id = r.must AND m.over = 0 WHERE r.must = ? AND r.mailbox = ? AND r.came IS NULL", id, mailbox) ? this.get(id) : null; }
  came(id: string, mailbox: string, family: string, now: number): void { this.s.run("UPDATE readers SET family = ? WHERE must = ? AND mailbox = ?", family, id, mailbox); for (const r of this.s.all<{ person: string }>("SELECT person FROM readers WHERE must = ? AND mailbox = ? AND came IS NULL", id, mailbox)) { this.s.run("UPDATE readers SET came = ? WHERE must = ? AND person = ?", now, id, r.person); if (this.here(r.person)) this.s.run("UPDATE musts SET n_came = n_came + 1 WHERE id = ?", id); } }
  /** Only the person it is for can say so, and only the first time counts. */
  read(id: string, person: string, now: number): number { const r = one<{ read: number | null }>(this.s, "SELECT read FROM readers WHERE must = ? AND person = ?", id, person); need(r, "not_yours"); if (r!.read !== null) return r!.read; this.s.run("UPDATE readers SET read = ? WHERE must = ? AND person = ?", now, id, person); if (this.here(person)) this.s.run("UPDATE musts SET n_read = n_read + 1 WHERE id = ?", id); return now; }
  /** For the card above the email: when this person read it, and whether anybody still waits for that. */
  mine(id: string, person: string): { mine: boolean; read: number | null; over: boolean } | null { const m = one<{ over: number }>(this.s, "SELECT over FROM musts WHERE id = ?", id); if (!m) return null; const r = one<{ read: number | null }>(this.s, "SELECT read FROM readers WHERE must = ? AND person = ?", id, person); return { mine: !!r, read: r?.read ?? null, over: m.over === 1 }; }
  /** Whoever got it and hasn't said that they read it. Counted, so nobody is asked for ever. */
  late(id: string, by: number, after: string, limit: number): { person: string; mailbox: string; family: string }[] { return this.s.all<{ person: string; mailbox: string; family: string }>(`SELECT r.person, r.mailbox, r.family ${HERE} JOIN musts m ON m.id = r.must AND m.over = 0 WHERE r.must = ? AND r.person > ? AND +r.read IS NULL AND r.came IS NOT NULL AND r.came <= ? AND r.again < ? ORDER BY r.person LIMIT ?`, id, after, by, MUST_AGAIN, limit).map((r) => ({ ...r })); }
  lateCount(id: string, by: number): number { return one<{ c: number }>(this.s, `SELECT count(*) c ${HERE} WHERE r.must = ? AND r.read IS NULL AND r.came IS NOT NULL AND r.came <= ? AND r.again < ?`, id, by, MUST_AGAIN)!.c; }
  asked(id: string, people: string[]): void { for (const p of people) this.s.run("UPDATE readers SET again = again + 1 WHERE must = ? AND person = ?", id, p); }
  over(id: string): void { need(this.get(id), "message_unknown", id); this.s.run("UPDATE musts SET over = 1 WHERE id = ?", id); }
}
