/** A mailbox several people share, answered beside the chats: each email of a customer also stands in the one inbox of LynkChat (services/contact_centre.py), and whoever answers first, here or there, gives the one answer. Only for a mailbox
 * whose company said yes, only from then on, and never an email that is marked, locked, automatic, held back or from the company itself. The mailbox stays the home of every email: the other side keeps words, never the email. */
import { isAddress, plain, type Person } from "./address.js"; import { one, shape, type Sql } from "./store.js";
export interface ChatMail { /** The same email always has the same key, also when two mailboxes have a copy. */ key: string; company: string; mailbox: string; at: number; from: Person; subject: string; text: string; lang: string; files: string[]; /** The number the other side gave this conversation. */ conv: string; /** Our own answer, by this person. */ mine: Person | null }
export interface ChatAnswer { key: string; mailbox: string; conv: string; text: string; person: string; again: boolean }
/** What the other side may ask, or null. */
export function answerLooked(q: Record<string, unknown>): ChatAnswer | null {
  const t = (k: string, most: number): string => typeof q[k] === "string" && (q[k] as string).length <= most ? (q[k] as string).trim() : "", a = { key: t("key", 80), mailbox: t("mailbox", 60), conv: t("conv", 80), text: t("text", 50_000), person: t("person", 320), again: q["again"] === true };
  return a.key && /^[\w-]+$/.test(a.key) && a.mailbox && a.conv && a.text && a.person ? a : null;
}
/** One email that came, for the automations of the business: never its subject or its words. */
export interface CameMail { key: string; company: string; mailbox: string; at: number; from: Person; /** Nobody here had an email from them or wrote to them before. */ first: boolean; files: number; lang: string }
/** An email an automation prepared: it waits among the drafts, and a person sends it. */
export interface Prepared { key: string; to: Person; subject: string; text: string }
export const FROM_FLOW = "flow.", /** One that LynkAssist wrote because its person asked for it. */ FROM_ASSIST = "assist.", PREPARED_MOST = 50;
export function preparedLooked(q: Record<string, unknown>): { mailbox: string; run: string; letters: Prepared[] } | null {
  const run = typeof q["run"] === "string" && /^[\w-]{1,60}$/.test(q["run"]) ? q["run"] : "", mailbox = typeof q["mailbox"] === "string" ? plain(q["mailbox"].slice(0, 320)) : "", l = q["letters"]; if (!run || !Array.isArray(l) || !l.length || l.length > PREPARED_MOST) return null;
  const letters = l.flatMap((x: Partial<Prepared>) => typeof x?.key === "string" && /^[\w-]{1,60}$/.test(x.key) && typeof x.to?.address === "string" && isAddress(x.to.address) && typeof x.to.name === "string" && typeof x.subject === "string" && typeof x.text === "string" && x.text.length <= 20_000 ? [{ key: x.key, to: { name: x.to.name.replace(/[\x00-\x1f<>]/g, " ").trim().slice(0, 200), address: plain(x.to.address) }, subject: x.subject.replace(/\s+/g, " ").trim().slice(0, 300), text: x.text }] : []); return letters.length === l.length ? { mailbox, run, letters } : null;
}
export const isConv = (x: unknown): x is string => typeof x === "string" && /^[\w-]{1,80}$/.test(x);
/** An answer that was written over there and leaves here: its draft has a name of its own, so it is sent once and not told back. */
export const FROM_CHAT = "chat.";
export class Chats {
  constructor(private s: Sql) { shape(s, "chats", [["CREATE TABLE chats (thread INTEGER PRIMARY KEY, conv TEXT NOT NULL, at INTEGER NOT NULL)", "CREATE INDEX chats_conv ON chats (conv)"]]); }
  of(thread: number): string { return one<{ conv: string }>(this.s, "SELECT conv FROM chats WHERE thread = ?", thread)?.conv ?? ""; }
  /** A conversation that was closed over there goes on under a new number: the newest one counts. */
  set(thread: number, conv: string, now: number): void { this.s.run("INSERT INTO chats (thread, conv, at) VALUES (?, ?, ?) ON CONFLICT (thread) DO UPDATE SET conv = excluded.conv, at = excluded.at", thread, conv, now); }
  /** Two halves of one talk came together. */
  join(keep: number, t: number): void { this.s.run("UPDATE OR IGNORE chats SET thread = ? WHERE thread = ?", keep, t); this.s.run("DELETE FROM chats WHERE thread = ?", t); }
  thread(conv: string): number | null { return one<{ thread: number }>(this.s, "SELECT thread FROM chats WHERE conv = ? ORDER BY at DESC LIMIT 1", conv)?.thread ?? null; }
}
