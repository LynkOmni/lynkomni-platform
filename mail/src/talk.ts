/** Working on a conversation together, without anybody outside ever seeing it: notes beside an email, giving it to someone, and who is writing an answer now.
 * All of it lives in the mailbox the people share. It is never part of an email, a copy for someone outside, or a forward. */
import { notHeld, type Span } from "./cases.js"; import { one, shape, type Row, type Sql } from "./store.js";
import { MailError } from "./company.js";
import { randomName } from "./bytes.js";

export interface Note { id: string; at: number; who: string; text: string; /** Only the one who wrote it sees it. */ mine: boolean; /** Colleagues called into it. */ called: string[]; changed: boolean }
export type TaskState = "open" | "waiting" | "done";
export interface Given { person: string; by: string; at: number; state: TaskState }
export interface Side { notes: Note[]; given: Given | null; /** Who has an answer open right now. */ writing: string[] }
const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
export const WRITING = 90_000;
const SHAPE = [[
  "CREATE TABLE notes (id TEXT PRIMARY KEY, thread INTEGER NOT NULL, at INTEGER NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL, own INTEGER NOT NULL, called TEXT NOT NULL DEFAULT '[]', changed INTEGER NOT NULL DEFAULT 0)", "CREATE INDEX notes_thread ON notes (thread, at)",
  "CREATE TABLE given (thread INTEGER PRIMARY KEY, person TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, state TEXT NOT NULL)", "CREATE INDEX given_person ON given (person, state, at)",
  "CREATE TABLE writing (thread INTEGER NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (thread, who)) WITHOUT ROWID",
], [   // a comment that is deleted or changed is written down as it was, until that night or as long as a case holds it
  "CREATE TABLE notes_gone (id TEXT NOT NULL, thread INTEGER NOT NULL, at INTEGER NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL, own INTEGER NOT NULL)", "CREATE INDEX notes_gone_thread ON notes_gone (thread, at)",
  "CREATE TRIGGER note_gone AFTER DELETE ON notes BEGIN INSERT INTO notes_gone (id, thread, at, who, text, own) VALUES (old.id, old.thread, old.at, old.who, old.text, old.own); END",
  "CREATE TRIGGER note_changed AFTER UPDATE OF text ON notes WHEN old.text != new.text BEGIN INSERT INTO notes_gone (id, thread, at, who, text, own) VALUES (old.id, old.thread, old.at, old.who, old.text, old.own); END",
]];
export class Talk {
  constructor(private s: Sql) { shape(s, "talk", SHAPE); }
  private note = (r: Row): Note => ({ id: r["id"] as string, at: r["at"] as number, who: r["who"] as string, text: r["text"] as string, mine: r["own"] === 1, called: JSON.parse(r["called"] as string) as string[], changed: r["changed"] === 1 });
  private known(thread: number): void { need(one(this.s, "SELECT 1 FROM threads WHERE n = ?", thread), "message_unknown", String(thread)); }
  /** Everything beside a conversation, as this person may see it. */
  side(thread: number, who: string, now: number): Side { return { notes: this.s.all("SELECT * FROM notes WHERE thread = ? AND (own = 0 OR who = ?) ORDER BY at, rowid", thread, who).map(this.note), given: this.given(thread), writing: this.s.all<{ who: string }>("SELECT who FROM writing WHERE thread = ? AND who != ? AND at > ? ORDER BY who", thread, who, now - WRITING).map((r) => r.who) }; }
  given(thread: number): Given | null { const r = one<Given & Row>(this.s, "SELECT person, by, at, state FROM given WHERE thread = ?", thread); return r ? { person: r.person, by: r.by, at: r.at, state: r.state } : null; }
  add(thread: number, who: string, text: string, own: boolean, called: string[], now: number): string { const t = text.trim(); need(t, "words_missing"); need(t.length <= 10_000, "letter_too_long"); this.known(thread); const id = randomName(8); this.s.run("INSERT INTO notes (id, thread, at, who, text, own, called) VALUES (?, ?, ?, ?, ?, ?, ?)", id, thread, now, who, t, own ? 1 : 0, JSON.stringify(own ? [] : [...new Set(called)].slice(0, 50))); return id; }
  /** Only the one who wrote a note changes or removes it. */
  private own(id: string, who: string): void { const r = one<{ who: string }>(this.s, "SELECT who FROM notes WHERE id = ?", id); need(r, "note_unknown", id); need(r!.who === who, "not_yours"); }
  change(id: string, who: string, text: string): void { const t = text.trim(); need(t && t.length <= 10_000, "words_missing"); this.own(id, who); this.s.run("UPDATE notes SET text = ?, changed = 1 WHERE id = ?", t, id); }
  /** What was said beside a conversation, for a case: also what was deleted or changed since. */
  forCase(thread: number): { at: number; who: string; text: string; gone: boolean }[] { return this.s.all<{ at: number; who: string; text: string; gone: number }>("SELECT at, who, text, 0 gone FROM notes WHERE thread = ? UNION ALL SELECT at, who, text, 1 FROM notes_gone WHERE thread = ? ORDER BY 1, 4 DESC LIMIT 500", thread, thread).map((r) => ({ at: r.at, who: r.who, text: r.text, gone: r.gone === 1 })); }
  tidy(held: Span[]): void { const f = notHeld(held, "at"); this.s.run(`DELETE FROM notes_gone WHERE 1 = 1${f.sql}`, ...f.v); }
  drop(id: string, who: string): void { this.own(id, who); this.s.run("DELETE FROM notes WHERE id = ?", id); }
  give(thread: number, person: string, by: string, now: number): void { this.known(thread); if (!person) { this.s.run("DELETE FROM given WHERE thread = ?", thread); return; } this.s.run("INSERT INTO given (thread, person, by, at, state) VALUES (?, ?, ?, ?, 'open') ON CONFLICT (thread) DO UPDATE SET person = excluded.person, by = excluded.by, at = excluded.at, state = 'open'", thread, person, by, now); }
  state(thread: number, state: TaskState, now: number): void { need(this.s.run("UPDATE given SET state = ?, at = ? WHERE thread = ?", state, now, thread), "given_nobody"); }
  /** A new email in a conversation that waited, or was done, opens it again. */
  came(thread: number, now: number): void { this.s.run("UPDATE given SET state = 'open', at = ? WHERE thread = ? AND state != 'open'", now, thread); }
  /** The conversations given to someone, the ones still open first. */
  of(person: string, states: TaskState[] = ["open", "waiting"]): { thread: number; state: TaskState; at: number }[] { return this.s.all<{ thread: number; state: TaskState; at: number }>(`SELECT thread, state, at FROM given WHERE person = ? AND state IN (${states.map(() => "?").join(",")}) ORDER BY state = 'open' DESC, at DESC LIMIT 1000`, person, ...states).map((r) => ({ ...r })); }
  onThreads(threads: number[]): Map<number, Given> { const m = new Map<number, Given>(); for (let i = 0; i < threads.length; i += 90) { const p = threads.slice(i, i + 90); for (const r of this.s.all<Given & { thread: number } & Row>(`SELECT * FROM given WHERE thread IN (${p.map(() => "?").join(",")})`, ...p)) m.set(r.thread, { person: r.person, by: r.by, at: r.at, state: r.state }); } return m; }
  writes(thread: number, who: string, now: number | null): void { if (now === null) this.s.run("DELETE FROM writing WHERE thread = ? AND who = ?", thread, who); else this.s.run("INSERT INTO writing (thread, who, at) VALUES (?, ?, ?) ON CONFLICT (thread, who) DO UPDATE SET at = excluded.at", thread, who, now); }
  /** Two conversations turned out to be one, or a conversation is gone for good. */
  join(keep: number, t: number): void { this.s.run("UPDATE notes SET thread = ? WHERE thread = ?", keep, t); this.s.run("UPDATE OR IGNORE given SET thread = ? WHERE thread = ?", keep, t); this.gone(t); }
  gone(t: number): void { for (const x of ["notes", "given", "writing"]) this.s.run(`DELETE FROM ${x} WHERE thread = ?`, t); }
  /** How many notes lie beside these conversations, as this person may see them. */
  counts(threads: number[], who: string): Map<number, number> { const m = new Map<number, number>(); for (let i = 0; i < threads.length; i += 90) { const p = threads.slice(i, i + 90); for (const r of this.s.all<{ thread: number; n: number }>(`SELECT thread, count(*) n FROM notes WHERE thread IN (${p.map(() => "?").join(",")}) AND (own = 0 OR who = ?) GROUP BY thread`, ...p, who)) m.set(r.thread, r.n); } return m; }
  /** Someone left: what they had goes back to everybody, and their own notes go with them. */
  left(person: string): void { this.s.run("DELETE FROM given WHERE person = ? AND state != 'done'", person); this.s.run("DELETE FROM notes WHERE who = ? AND own = 1", person); this.s.run("DELETE FROM writing WHERE who = ?", person); }
}
