/** A person's own mailbox or calendar joined to the deals they work on in LynkCRM, or their mailbox to LynkAssist. The other side asks, only the person says yes here, and it ends the moment they say so.
 * What goes over: of an email its number, subject, time and who outside took part; of a meeting the same and how long it is. Never a word, a file or a colleague's name, and nothing that is marked or secret. */
import { one, shape, type Row, type Sql } from "./store.js"; import { MailError } from "./wrong.js"; import { randomName } from "./bytes.js";
export const SCOPES = ["email", "calendar", "assist", "bell"] as const; export type Scoped = (typeof SCOPES)[number];
export interface Door { ref: string; /** The number it has on the other side. */ request: string; person: string; scope: Scoped; state: "asked" | "live"; /** When it was asked, and since the yes: from when things go over. */ at: number }
/** One email or meeting for the deal room. seq rises when it changes; people are only those outside the company. */
export interface Lent { uid: string; seq: number; subject: string; at: number; minutes: number; people: string[]; cancelled: boolean }
/** Something the deal room puts into the person's calendar: a task (a whole day, no minutes) or a meeting they planned there. It invites nobody. */
export interface Put { uid: string; title: string; at: number; minutes: number; cancelled: boolean }
export const LENT_MOST = 500, ASK_DAYS = 30 * 86_400_000;
const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); }, row = (r: Row): Door => ({ ref: r["ref"] as string, request: r["request"] as string, person: r["person"] as string, scope: r["scope"] as Scoped, state: r["state"] as "asked", at: r["at"] as number });

export class Doors {
  constructor(private s: Sql) { shape(s, "doors", [["CREATE TABLE doors (ref TEXT PRIMARY KEY, request TEXT NOT NULL, person TEXT NOT NULL, scope TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL)"]]); }
  of(ref: string): Door | null { const r = one(this.s, "SELECT * FROM doors WHERE ref = ?", ref); return r ? row(r) : null; }
  /** What one person was asked or said yes to. A question nobody answered goes after a month. */
  all(person: string, now: number): Door[] { this.s.run("DELETE FROM doors WHERE state = 'asked' AND at < ?", now - ASK_DAYS); return this.s.all("SELECT * FROM doors WHERE person = ? ORDER BY scope, at", person).map(row); }
  /** One open question for one person and one thing: asking again is the same question. fresh: the person has not heard of it yet. */
  ask(request: string, person: string, scope: Scoped, now: number): { ref: string; fresh: boolean } {
    return this.s.tx(() => { const had = this.all(person, now).find((d) => d.scope === scope); need(had?.state !== "live", "door_live"); if (had) { this.s.run("UPDATE doors SET request = ? WHERE ref = ?", request, had.ref); return { ref: had.ref, fresh: false }; } const ref = randomName(24); this.s.run("INSERT INTO doors (ref, request, person, scope, state, at) VALUES (?, ?, ?, ?, 'asked', ?)", ref, request, person, scope, now); return { ref, fresh: true }; });
  }
  /** Whose new mail also rings on the other side. */
  bells(): Door[] { return this.s.all("SELECT * FROM doors WHERE scope = 'bell' AND state = 'live' ORDER BY person LIMIT 10000").map(row); }
  yes(ref: string, now: number): void { need(this.s.run("UPDATE doors SET state = 'live', at = ? WHERE ref = ? AND state = 'asked'", now, ref), "door_gone"); }
  end(ref: string): void { this.s.run("DELETE FROM doors WHERE ref = ?", ref); }
  /** Whoever leaves takes every yes with them. */
  left(person: string): void { this.s.run("DELETE FROM doors WHERE person = ?", person); }
}
/** What the deal room wants to put into a calendar, looked through. */
export function putLooked(x: unknown): Put | null {
  const e = (x ?? {}) as Record<string, unknown>, title = typeof e["title"] === "string" ? e["title"].replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, 300) : "", at = e["at"], minutes = e["minutes"];
  return typeof e["uid"] === "string" && /^[\x21-\x7e]{1,200}$/.test(e["uid"]) && title && Number.isSafeInteger(at) && Math.abs(at as number) < 8e12 && Number.isInteger(minutes) && (minutes as number) >= 0 && (minutes as number) <= 1440 && typeof e["cancelled"] === "boolean" ? { uid: e["uid"], title, at: at as number, minutes: minutes as number, cancelled: e["cancelled"] } : null;
}
