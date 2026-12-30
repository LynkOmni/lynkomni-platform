/** The time machine: what every email was before it was changed, so a mailbox can be put back as it was on an earlier day.
 * The mailbox writes nothing itself. Its tables do: whatever changes an email, by whatever way, leaves its old state here first. */
import { notHeld, type Span } from "./cases.js"; import { one, type Row, type Sql, type Value } from "./store.js";

const CHANGED = ["place", "read", "star", "pin", "wake", "gone_at"], ON = "(SELECT days FROM moment) > 0", AT = "(SELECT at FROM moment)";
/** `hush` in lost: taken back by its sender, so the time machine never brings it back; only a case may still look at it.
 * One row says the time, because the tables have no clock of their own. A row is written once for each email and quarter of an hour: what it was before the first change in it. */
export const PAST_STEP = [
  "CREATE TABLE moment (at INTEGER NOT NULL, days INTEGER NOT NULL)", "INSERT INTO moment (at, days) VALUES (0, 365)",
  "CREATE TABLE past (n INTEGER NOT NULL, at INTEGER NOT NULL, place TEXT, read INTEGER, star INTEGER, pin INTEGER, wake INTEGER, gone_at INTEGER, PRIMARY KEY (n, at)) WITHOUT ROWID", "CREATE INDEX past_at ON past (at, n)",
  "CREATE TABLE past_labels (message INTEGER NOT NULL, label INTEGER NOT NULL, at INTEGER NOT NULL, had INTEGER NOT NULL, PRIMARY KEY (message, label, at)) WITHOUT ROWID", "CREATE INDEX past_labels_at ON past_labels (at, message)",
  "CREATE TABLE past_names (id INTEGER NOT NULL, at INTEGER NOT NULL, name TEXT NOT NULL, parent INTEGER, colour TEXT NOT NULL, PRIMARY KEY (id, at)) WITHOUT ROWID",
  "CREATE TABLE lost (id TEXT PRIMARY KEY, n INTEGER NOT NULL, lost_at INTEGER NOT NULL, raw TEXT NOT NULL, mine INTEGER NOT NULL, star INTEGER NOT NULL, from_address TEXT NOT NULL, info TEXT NOT NULL, row TEXT NOT NULL, words TEXT NOT NULL, hush INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID", "CREATE INDEX lost_n ON lost (n)", "CREATE INDEX lost_at ON lost (lost_at)",
  "CREATE TABLE backs (id TEXT PRIMARY KEY, day INTEGER NOT NULL, at INTEGER NOT NULL, began INTEGER NOT NULL, who TEXT NOT NULL, state TEXT NOT NULL, done INTEGER NOT NULL DEFAULT -1, moved INTEGER NOT NULL DEFAULT 0, again INTEGER NOT NULL DEFAULT 0, undoes TEXT NOT NULL DEFAULT '')",
  `CREATE TRIGGER past_change AFTER UPDATE OF ${CHANGED.join(", ")} ON messages WHEN ${ON} AND (${CHANGED.map((c) => `old.${c} IS NOT new.${c}`).join(" OR ")}) BEGIN INSERT INTO past (n, at, ${CHANGED.join(", ")}) SELECT old.n, ${AT}, ${CHANGED.map((c) => `old.${c}`).join(", ")} WHERE NOT EXISTS (SELECT 1 FROM past WHERE n = old.n AND at = ${AT}); END`,
  // an email brought in from an older mail service carries its old number, so the day it came has to be written down
  `CREATE TRIGGER past_born AFTER INSERT ON messages WHEN ${ON} AND new.n < ${AT} - 86400000 BEGIN INSERT INTO past (n, at) SELECT new.n, ${AT} WHERE NOT EXISTS (SELECT 1 FROM past WHERE n = new.n AND at = ${AT}); END`,
  `CREATE TRIGGER past_label AFTER INSERT ON message_labels WHEN ${ON} BEGIN INSERT INTO past_labels (message, label, at, had) SELECT new.message, new.label, ${AT}, 0 WHERE NOT EXISTS (SELECT 1 FROM past_labels WHERE message = new.message AND label = new.label AND at = ${AT}); END`,
  `CREATE TRIGGER past_unlabel AFTER DELETE ON message_labels WHEN ${ON} BEGIN INSERT INTO past_labels (message, label, at, had) SELECT old.message, old.label, ${AT}, 1 WHERE NOT EXISTS (SELECT 1 FROM past_labels WHERE message = old.message AND label = old.label AND at = ${AT}); END`,
  `CREATE TRIGGER past_name AFTER DELETE ON labels WHEN ${ON} BEGIN INSERT INTO past_names (id, at, name, parent, colour) SELECT old.id, ${AT}, old.name, old.parent, old.colour WHERE NOT EXISTS (SELECT 1 FROM past_names WHERE id = old.id AND at = ${AT}); END`,
];
export const QUARTER = 900_000, DAY = 86_400_000;
/** What an email was: its place and its marks. */
export interface Was { place: string; read: number; star: number; pin: number; wake: number | null; gone_at: number | null }
export interface Lost { id: string; n: number; raw: string; info: string; row: Row; words: Row }
/** What would come back, or what came back. */
export interface Change { /** Emails that go back to where they lay. */ moved: number; /** Out of the trash or spam among them. */ out: number; /** Into the trash or spam among them. */ into: number; /** Only read, starred or pinned again. */ marks: number; /** Only their labels. */ tags: number; /** Deleted for good since, and back. */ again: number; /** Labels that were deleted since. */ names: string[]; /** Came after that time and stay as they are. */ later: number }
/** One time the mailbox was put back. `undoes` names the one it takes back. */
export interface Back { id: string; day: number; began: number; who: string; state: "going" | "done"; moved: number; again: number; undoes: string; undone: boolean }
/** Places an email is in for a while only, and which belong to something else that is still going on. */
const PASSING = ["held", "door", "drafts", "scheduled"];

export class Past {
  constructor(private s: Sql) {}
  /** Says what time it is before anything changes. It never runs backwards. */
  now(now: number): void { this.s.run("UPDATE moment SET at = ? WHERE at < ?", Math.floor(now / QUARTER) * QUARTER, Math.floor(now / QUARTER) * QUARTER); }
  /** A moment of its own, so everything after it can be told from everything before it. */
  mark(now: number): number { const at = Math.max(now, one<{ at: number }>(this.s, "SELECT at FROM moment")!.at + 1); this.s.run("UPDATE moment SET at = ?", at); return at; }
  get days(): number { return one<{ days: number }>(this.s, "SELECT days FROM moment")!.days; }
  /** How many days are kept. None: nothing more is written down, and what was is forgotten the same night. */
  keep(days: number): void { this.s.run("UPDATE moment SET days = ? WHERE days != ?", days, days); }

  /** Everything that goes is written down first, whatever the plan keeps: tonight it is known whether a case holds it. Its words stay in the index for the same time. */
  lose(n: number, hush = false): boolean {
    const r = one<Row>(this.s, "SELECT * FROM messages WHERE n = ?", n), w = one<Row>(this.s, "SELECT subject, sender, people, body, files FROM words WHERE rowid = ?", n); if (!r) return false; const { info, raw, id, ...row } = r;
    this.s.run(`INSERT OR REPLACE INTO lost (id, n, lost_at, raw, mine, star, from_address, info, row, words, hush) VALUES (?, ?, ${AT}, ?, ?, ?, ?, ?, ?, ?, ?)`, id as Value, n, raw as Value, r["mine"]!, r["star"]!, r["from_address"]!, info as Value, JSON.stringify(row), JSON.stringify(w ?? {}), hush ? 1 : 0); return true;
  }
  /** It is here again, or it must never come back. */
  found(id: string): void { for (const { n } of this.s.all<{ n: number }>("SELECT n FROM lost WHERE id = ?", id)) this.unindex(n); this.s.run("DELETE FROM lost WHERE id = ?", id); }
  private unindex(n: number): void { if (one(this.s, "SELECT 1 FROM messages WHERE n = ?", n)) return; this.s.run("DELETE FROM words WHERE rowid = ?", n); this.s.run("DELETE FROM inside WHERE rowid >= ? AND rowid < ?", n * 20, n * 20 + 20); this.s.run("DELETE FROM inside_text WHERE row >= ? AND row < ?", n * 20, n * 20 + 20); }
  has(id: string): boolean { return one(this.s, "SELECT 1 FROM lost WHERE id = ?", id) !== undefined; }
  holds(raw: string): boolean { return one(this.s, "SELECT 1 FROM lost WHERE raw = ? LIMIT 1", raw) !== undefined; }
  lostAt(n: number): Lost | null { const r = one<{ id: string; n: number; raw: string; info: string; row: string; words: string }>(this.s, "SELECT id, n, raw, info, row, words FROM lost WHERE n = ? AND hush = 0 ORDER BY lost_at DESC LIMIT 1", n); return r ? { ...r, row: JSON.parse(r.row) as Row, words: JSON.parse(r.words) as Row } : null; }

  /** The next emails that changed since this time, in the order of their numbers. */
  touched(at: number, after: number, limit: number): number[] { return this.s.all<{ n: number }>("SELECT n FROM (SELECT n FROM past WHERE at >= ? AND n > ? UNION SELECT message FROM past_labels WHERE at >= ? AND message > ? UNION SELECT n FROM lost WHERE lost_at >= ? AND n > ?) ORDER BY n LIMIT ?", at, after, at, after, at, after, limit).map((r) => r.n); }
  /** What this email was at that time: null when it wasn't here yet, undefined when nothing about its place changed since. */
  was(n: number, at: number): Was | null | undefined {
    if (n >= at) return null; const r = one<Was & { place: string | null }>(this.s, "SELECT place, read, star, pin, wake, gone_at FROM past WHERE n = ? AND at >= ? ORDER BY at LIMIT 1", n, at); return r ? r.place === null ? null : r : undefined;
  }
  /** Its labels that differ from now: true when it had this one then. */
  tags(n: number, at: number): Map<number, boolean> { const m = new Map<number, boolean>(); for (const r of this.s.all<{ label: number; had: number }>("SELECT label, had FROM past_labels WHERE message = ? AND at >= ? ORDER BY at", n, at)) if (!m.has(r.label)) m.set(r.label, r.had === 1); return m; }
  /** Labels that were there at that time and are gone now. */
  names(at: number): { id: number; name: string; parent: number | null; colour: string }[] { return this.s.all("SELECT id, name, parent, colour FROM past_names p WHERE at >= ? AND NOT EXISTS (SELECT 1 FROM labels l WHERE l.id = p.id) AND at = (SELECT min(at) FROM past_names q WHERE q.id = p.id AND q.at >= ?) ORDER BY id", at, at); }
  /** The highest number a label ever had, so a new one never gets the number of one that may come back. */
  topName(): number { return Math.max(one<{ n: number | null }>(this.s, "SELECT max(id) n FROM labels")!.n ?? 0, one<{ n: number | null }>(this.s, "SELECT max(id) n FROM past_names")!.n ?? 0); }
  passing(place: string): boolean { return PASSING.includes(place); }

  /** How much changed on each day, newest first, so the day of a mistake is easy to find. `ends` are the starts of the days where the reader lives, newest first. */
  week(starts: number[]): { start: number; changed: number; lost: number }[] {
    return starts.map((a, i) => { const b = i ? starts[i - 1]! : Number.MAX_SAFE_INTEGER; return { start: a, changed: one<{ c: number }>(this.s, "SELECT count(DISTINCT n) c FROM past WHERE at >= ? AND at < ? AND place IS NOT NULL", a, b)!.c, lost: one<{ c: number }>(this.s, "SELECT count(*) c FROM lost WHERE hush = 0 AND lost_at >= ? AND lost_at < ?", a, b)!.c }; });
  }

  begin(id: string, day: number, who: string, now: number, undoes = ""): number { const at = this.mark(now); this.s.run("INSERT INTO backs (id, day, at, began, who, state, undoes) VALUES (?, ?, ?, ?, ?, 'going', ?)", id, day, at, now, who, undoes); return at; }
  going(): { id: string; day: number; done: number; at: number; undoes: string } | null { return one(this.s, "SELECT id, day, done, at, undoes FROM backs WHERE state = 'going' ORDER BY began LIMIT 1") ?? null; }
  step(id: string, done: number, moved: number, again: number, over: boolean): void { this.s.run("UPDATE backs SET done = ?, moved = moved + ?, again = again + ?, state = CASE WHEN ? THEN 'done' ELSE state END WHERE id = ?", done, moved, again, over ? 1 : 0, id); }
  backs(): Back[] { const l = this.s.all<Omit<Back, "undone">>("SELECT id, day, began, who, state, moved, again, undoes FROM backs ORDER BY at DESC LIMIT 20"); return l.map((b) => ({ ...b, undone: l.some((x) => x.undoes === b.id) })); }
  markOf(id: string): number | null { return one<{ at: number }>(this.s, "SELECT at FROM backs WHERE id = ?", id)?.at ?? null; }

  /** Forgets what is older than the days that are kept and in no case, and gives back the stored emails nobody can bring back any more. */
  tidy(now: number, over: { sql: string; v: Value[] }[] = [], held: Span[] = []): string[] {
    const cut = this.days ? now - this.days * DAY : Number.MAX_SAFE_INTEGER, raws: string[] = [], free = notHeld(held);
    for (const f of [{ sql: "(lost_at < ? OR hush = 1)", v: [cut] as Value[] }, ...over]) for (const r of this.s.all<{ id: string; n: number; raw: string }>(`SELECT id, n, raw FROM lost WHERE ${f.sql}${free.sql} LIMIT 5000`, ...f.v, ...free.v)) { raws.push(r.raw); this.unindex(r.n); this.s.run("DELETE FROM lost WHERE id = ?", r.id); }
    for (const t of ["past", "past_labels", "past_names", "backs"]) this.s.run(`DELETE FROM ${t} WHERE at < ?`, cut); return [...new Set(raws)].filter((r) => !this.holds(r));
  }
}
