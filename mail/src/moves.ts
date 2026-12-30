/** What was brought from another mail service: how far it is, what came, and how to take it all out again. */
import { one, shape, type Row, type Sql } from "./store.js";
import { MailError } from "./company.js";
import { randomName, utf8 } from "./bytes.js";

const DAY = 86_400_000;
/** So long an old sign-in is kept while the emails come over. It is forgotten the moment they are here, or when the person stops. */
export const OLD_KEPT = 14 * DAY, /** So long the old mailbox is looked at again for what still arrives there, and how often. */ FOLLOW = 14 * DAY, FOLLOW_EACH = 15 * 60_000, LOOKS_HOUR = 10, LOOKS_DAY = 30;
export type MoveState = "ready" | "going" | "stopped" | "failed" | "done" | "undone" | "follows";
export interface OldPart { raw: string; way: string[]; use: string; count: number; last: number; valid: number; over: boolean; /** The page on which reading goes on, at a service that gives pages. */ next?: string }
export interface OldHome { /** Opened with the key of the whole company, not with a password of this person. */ firm?: boolean; /** Contacts and calendars are here, or can't be had. */ books?: "in" | "shut";  host: string; user: string; /** The old password, locked with a key that lies in another database. */ box: string; parts: OldPart[]; /** Also what still arrives there, for two weeks. */ follow?: boolean; until?: number }
export interface Move { id: string; kind: "sign-in" | "file" | "firm"; name: string; state: MoveState; at: number; ended: number | null; all: number; got: number; same: number; bad: number; /** Why it stopped by itself. */ why: string; /** How many emails of a file are up, so it goes on behind them. */ round: number }
const COLS = "id, kind, name, state, at, ended, total \"all\", got, same, bad, why, round";
export class Moves {
  constructor(private s: Sql) { shape(s, "moves", [["CREATE TABLE moves (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL, ended INTEGER, total INTEGER NOT NULL DEFAULT 0, got INTEGER NOT NULL DEFAULT 0, same INTEGER NOT NULL DEFAULT 0, bad INTEGER NOT NULL DEFAULT 0, why TEXT NOT NULL DEFAULT '', round INTEGER NOT NULL DEFAULT 0, old TEXT NOT NULL DEFAULT '')", "CREATE TABLE moved (move TEXT NOT NULL, message INTEGER NOT NULL, PRIMARY KEY (move, message)) WITHOUT ROWID", "CREATE TABLE looks (at INTEGER NOT NULL)"]]); }
  /** How often a password may be tried at another service from here: nobody guesses passwords through us. */
  look(now: number): void { this.s.run("DELETE FROM looks WHERE at < ?", now - DAY); const n = (t: number): number => one<{ n: number }>(this.s, "SELECT count(*) n FROM looks WHERE at > ?", now - t)!.n; if (n(3_600_000) >= LOOKS_HOUR || n(DAY) >= LOOKS_DAY) throw new MailError("too_often", ""); this.s.run("INSERT INTO looks (at) VALUES (?)", now); }
  start(kind: Move["kind"], name: string, now: number, all = 0, old: OldHome | null = null): string {
    if (this.s.all("SELECT 1 FROM moves WHERE state = 'going' AND kind = ?", kind).length >= 3) throw new MailError("moves_full", ""); this.s.run("DELETE FROM moves WHERE state = 'ready'"); const id = `move${randomName(8)}`;
    this.s.run("INSERT INTO moves (id, kind, name, state, at, total, old) VALUES (?, ?, ?, ?, ?, ?, ?)", id, kind, name.slice(0, 200), kind === "sign-in" ? "ready" : "going", now, all, old ? JSON.stringify(old) : ""); return id;
  }
  /** The last one with the company's key from this old mailbox. */
/** The newest one that the admin started for this old address. Compared here and not by the database: under our own lock a name looks different every time. */
  firm(name: string): Move | null { return this.s.all<Row>(`SELECT ${COLS} FROM moves WHERE kind = 'firm' ORDER BY at DESC, id DESC`).map((r) => ({ ...r }) as unknown as Move).find((m) => m.name === name) ?? null; }
  list(): Move[] { return this.s.all<Row>(`SELECT ${COLS} FROM moves WHERE state != 'ready' ORDER BY at DESC, id LIMIT 50`).map((r) => ({ ...r }) as unknown as Move); }
  one(id: string): Move { const r = one<Row>(this.s, `SELECT ${COLS} FROM moves WHERE id = ?`, id); if (!r) throw new MailError("move_unknown", id); return { ...r } as unknown as Move; }
  old(id: string): OldHome | null { const o = one<{ old: string }>(this.s, "SELECT old FROM moves WHERE id = ?", id)?.old; return o ? JSON.parse(o) as OldHome : null; }
  setOld(id: string, o: OldHome): void { this.s.run("UPDATE moves SET old = ? WHERE id = ?", JSON.stringify(o), id); }
  round(id: string): number { this.s.run("UPDATE moves SET round = round + 1 WHERE id = ?", id); return one<{ round: number }>(this.s, "SELECT round FROM moves WHERE id = ?", id)!.round; }
  up(id: string, n: number): void { this.s.run("UPDATE moves SET round = max(round, ?) WHERE id = ? AND kind = 'file'", n, id); }
  count(id: string, how: "got" | "same" | "bad", n = 1): void { this.s.run(`UPDATE moves SET ${how} = ${how} + ? WHERE id = ?`, n, id); }
  all(id: string, n: number): void { this.s.run("UPDATE moves SET total = ? WHERE id = ?", n, id); }
  note(id: string, why: string): void { this.s.run("UPDATE moves SET why = ? WHERE id = ?", why.slice(0, 60), id); }
  /** Whatever ends it, the old sign-in is forgotten; one that only stopped keeps it, so it can go on. */
  set(id: string, state: MoveState, now: number, why = ""): void { this.s.run("UPDATE moves SET state = ?, why = ?, ended = ?, old = CASE WHEN ? IN ('done', 'undone', 'failed') THEN '' ELSE old END WHERE id = ?", state, why.slice(0, 60), state === "going" || state === "follows" ? null : now, state, id); }
  mark(id: string, message: number): void { this.s.run("INSERT OR IGNORE INTO moved (move, message) VALUES (?, ?)", id, message); }
  brought(id: string, most = 1000): number[] { return this.s.all<{ message: number }>("SELECT message FROM moved WHERE move = ? ORDER BY message LIMIT ?", id, most).map((r) => r.message); }
  unmark(id: string, l: number[]): void { for (const n of l) this.s.run("DELETE FROM moved WHERE move = ? AND message = ?", id, n); }
  /** Old sign-ins that waited too long, and moves nobody can undo any more. */
  tidy(now: number): string[] { const l = this.s.all<{ id: string }>("SELECT id FROM moves WHERE old != '' AND state != 'follows' AND at < ?", now - OLD_KEPT).map((r) => r.id); for (const id of l) this.set(id, "failed", now, "too_long"); for (const x of this.s.all<{ id: string; old: string }>("SELECT id, old FROM moves WHERE state = 'follows'")) if (!x.old || now > ((JSON.parse(x.old) as OldHome).until ?? 0) + DAY) this.set(x.id, "done", now); this.s.run("DELETE FROM moves WHERE state = 'ready' AND at < ?", now - 3_600_000); this.s.run("DELETE FROM moved WHERE move IN (SELECT id FROM moves WHERE ended IS NOT NULL AND ended < ?)", now - 90 * DAY); return l; }
}
/** Locks a few words with a key that is kept elsewhere: whoever holds one database alone reads nothing. */
export async function lockWords(words: string): Promise<{ box: string; key: string }> { const k = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12)), c = await crypto.subtle.importKey("raw", k, "AES-GCM", false, ["encrypt"]), b = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, c, utf8(words) as Uint8Array<ArrayBuffer>)); return { box: b64([...iv, ...b]), key: b64([...k]) }; }
export async function openWords(box: string, key: string): Promise<string> { const b = un64(box), c = await crypto.subtle.importKey("raw", un64(key) as Uint8Array<ArrayBuffer>, "AES-GCM", false, ["decrypt"]); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, c, b.slice(12))); }
const b64 = (l: number[]): string => btoa(String.fromCharCode(...l)), un64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
