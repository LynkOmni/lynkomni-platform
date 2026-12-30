/** An email that several people write at once, as the mailbox keeps it: the words, every change in its order, who was asked, and who is here now. */
import { one, ordered, type Sql } from "./store.js"; import { applied, lengthOf, moved, rowOf, tidy, type Change, type Writer } from "./together.js"; import { MailError } from "./wrong.js";
const need = (ok: unknown, code: string, detail = ""): void => { if (!ok) throw new MailError(code, detail); };

export const JOINT_STEP = [
  "CREATE TABLE joints (letter TEXT PRIMARY KEY, rev INTEGER NOT NULL, doc TEXT NOT NULL, began INTEGER NOT NULL, over TEXT NOT NULL DEFAULT '', by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL)",
  "CREATE TABLE joint_ops (letter TEXT NOT NULL, rev INTEGER NOT NULL, op TEXT NOT NULL, who TEXT NOT NULL, turn TEXT NOT NULL, PRIMARY KEY (letter, rev)) WITHOUT ROWID",
  "CREATE TABLE joint_people (letter TEXT NOT NULL, person TEXT NOT NULL, name TEXT NOT NULL, address TEXT NOT NULL, asked INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, pos INTEGER NOT NULL DEFAULT -1, PRIMARY KEY (letter, person)) WITHOUT ROWID",
];
export const HERE = 12_000, MOST_WRITERS = 20; const KEPT = 400, LONGEST = 400_000;
/** `ops` are the changes of the others that came before mine, `then` those behind it, both in their order; `rev` counts all of them. */
export interface Taken { rev: number; ops: Change[]; then: Change[]; doc: string }

export class Joints {
  constructor(private s: Sql) {}
  has(letter: string): boolean { return one(this.s, "SELECT 1 FROM joints WHERE letter = ? AND over = ''", letter) !== undefined; }
  /** Begins with the words as they are. Begun already, it goes on. */
  begin(letter: string, html: string, now: number): void { if (this.has(letter)) return; const doc = rowOf(html).join(""); need(doc.length <= LONGEST, "with_long"); this.drop(letter); this.s.run("INSERT INTO joints (letter, rev, doc, began, at) VALUES (?, 0, ?, ?, ?)", letter, doc, now, now); }
  doc(letter: string): { rev: number; doc: string } | null { return one(this.s, "SELECT rev, doc FROM joints WHERE letter = ?", letter) ?? null; }
  over(letter: string): { how: string; by: string } | null { const r = one<{ over: string; by: string }>(this.s, "SELECT over, by FROM joints WHERE letter = ?", letter); return r?.over ? { how: r.over, by: r.by } : null; }
  end(letter: string, how: "sent" | "dropped", by: string, now: number): void { this.s.run("UPDATE joints SET over = ?, by = ?, at = ? WHERE letter = ?", how, by, now, letter); this.s.run("DELETE FROM joint_ops WHERE letter = ?", letter); }
  /** Called back before it left: it goes on where it was. */
  again(letter: string): void { this.s.run("UPDATE joints SET over = '', by = '' WHERE letter = ? AND over = 'sent'", letter); }
  drop(letter: string): void { for (const t of ["joints", "joint_ops", "joint_people"]) this.s.run(`DELETE FROM ${t} WHERE letter = ?`, letter); }

  ask(letter: string, who: { person: string; name: string; address: string }): boolean { const had = one(this.s, "SELECT 1 FROM joint_people WHERE letter = ? AND person = ? AND asked = 1", letter, who.person); if (had) return false; need(one<{ c: number }>(this.s, "SELECT count(*) c FROM joint_people WHERE letter = ?", letter)!.c < MOST_WRITERS, "with_many", String(MOST_WRITERS)); this.s.run("INSERT INTO joint_people (letter, person, name, address, asked) VALUES (?, ?, ?, ?, 1) ON CONFLICT (letter, person) DO UPDATE SET asked = 1", letter, who.person, who.name, who.address); return true; }
  asked(letter: string, person: string): boolean { return one(this.s, "SELECT 1 FROM joint_people WHERE letter = ? AND person = ? AND asked = 1", letter, person) !== undefined; }
  out(letter: string, person: string): void { this.s.run("DELETE FROM joint_people WHERE letter = ? AND person = ?", letter, person); }
  here(letter: string, who: { person: string; name: string; address: string }, pos: number, now: number): void { this.s.run("INSERT INTO joint_people (letter, person, name, address, asked, seen, pos) VALUES (?, ?, ?, ?, 0, ?, ?) ON CONFLICT (letter, person) DO UPDATE SET seen = excluded.seen, pos = excluded.pos, name = excluded.name", letter, who.person, who.name, who.address, now, pos); }
  gone(letter: string, person: string): void { this.s.run("UPDATE joint_people SET seen = 0, pos = -1 WHERE letter = ? AND person = ?", letter, person); }
  people(letter: string, now: number): Writer[] { return this.s.all<{ person: string; name: string; address: string; asked: number; seen: number; pos: number }>("SELECT * FROM joint_people WHERE letter = ? ORDER BY person", letter).sort(ordered("name")).map((p) => ({ person: p.person, name: p.name, address: p.address, asked: p.asked === 1, here: now - p.seen < HERE, pos: now - p.seen < HERE ? p.pos : -1 })).filter((p) => p.asked || p.here); }

  /** Takes a change made to version `rev` and gives back what the others changed since. The same `turn` twice, after a line that broke, counts once. */
  take(letter: string, person: string, turn: string, rev: number, op: Change | null, now: number): Taken {
    const j = one<{ rev: number; doc: string }>(this.s, "SELECT rev, doc FROM joints WHERE letter = ?", letter)!; need(Number.isInteger(rev) && rev >= 0 && rev <= j.rev, "with_lost");
    const l = this.s.all<{ rev: number; op: string; who: string; turn: string }>("SELECT rev, op, who, turn FROM joint_ops WHERE letter = ? AND rev > ? ORDER BY rev", letter, rev); need(l.length === j.rev - rev, "with_lost");
    const had = op !== null && !!turn && l.some((x) => x.who === person && x.turn === turn), before = had ? l.slice(0, l.findIndex((x) => x.who === person && x.turn === turn)) : l, after = had ? l.slice(before.length + 1) : [], ops = before.map((x) => JSON.parse(x.op) as Change);
    if (had) return { rev: j.rev, ops, then: after.map((x) => JSON.parse(x.op) as Change), doc: j.doc };
    if (op === null) return { rev: j.rev, ops, then: [], doc: j.doc }; const row = rowOf(j.doc); let c = op; const n = lengthOf(c); if (n === null || !tidy(c)) throw new MailError("with_wrong", ""); for (const o of ops) c = moved(c, o, false); need((lengthOf(c) ?? 0) <= row.length, "with_wrong");
    const doc = applied(row, c).join(""); need(doc.length <= LONGEST, "with_long"); this.s.run("INSERT INTO joint_ops (letter, rev, op, who, turn) VALUES (?, ?, ?, ?, ?)", letter, j.rev + 1, JSON.stringify(c), person, turn); this.s.run("UPDATE joints SET rev = rev + 1, doc = ?, at = ? WHERE letter = ?", doc, now, letter); this.s.run("DELETE FROM joint_ops WHERE letter = ? AND rev <= ?", letter, j.rev + 1 - KEPT); return { rev: j.rev + 1, ops, then: [], doc };
  }
  tidy(now: number): void { for (const r of this.s.all<{ letter: string }>("SELECT letter FROM joints WHERE at < ? AND (over != '' OR NOT EXISTS (SELECT 1 FROM letters l WHERE l.id = joints.letter))", now - 7 * 86_400_000)) this.drop(r.letter); }
}
