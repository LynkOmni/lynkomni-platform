/** Emails somebody looks at before they leave. A rule of the company says which; whoever wrote it never lets their own go, and one no is enough to stop it. */
import { mustBe as need } from "./deeds.js"; import { one, shape, type Row, type Sql } from "./store.js";
import type { Person } from "./address.js"; import { buildMail } from "./build.js"; import { escapeText } from "./clean.js";

const DAY = 86_400_000; export const CHECK_AGAIN = 5, CHECKERS = 20;
/** open: somebody still has to look; gone: the writer took it back. */
export type CheckState = "open" | "yes" | "no" | "gone";
export interface CheckAsk { id: string; mailbox: string; /** The letter, or the first one's name when it goes to many. */ letter: string; many: boolean; writer: string; subject: string; /** One of each group has to say yes. */ groups: string[][] }
export interface Checker { person: string; mailbox: string; /** The email that asks them, once it is in their mailbox. */ family: string; yes: boolean }
export interface Check extends CheckAsk { state: CheckState; people: Checker[]; at: number; by: string; words: string; done: number }

export class Checks {
  constructor(private s: Sql) { shape(s, "checks", [["CREATE TABLE checks (id TEXT PRIMARY KEY, state TEXT NOT NULL, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL DEFAULT '', words TEXT NOT NULL DEFAULT '', data TEXT NOT NULL)", "CREATE INDEX checks_done ON checks (done) WHERE done > 0"]]); }
  private as = (r: Row): Check => ({ ...JSON.parse(r["data"] as string) as CheckAsk & { people: Checker[] }, state: r["state"] as CheckState, at: r["at"] as number, done: r["done"] as number, by: r["by"] as string, words: r["words"] as string });
  get(id: string): Check | null { const r = one<Row>(this.s, "SELECT * FROM checks WHERE id = ?", id); return r ? this.as(r) : null; }
  /** Asked for the same letter again, it is the same check. */
  ask(x: CheckAsk, people: Checker[], now: number): Check { this.s.run("DELETE FROM checks WHERE done > 0 AND done < ?", now - 400 * DAY); this.s.run("INSERT OR IGNORE INTO checks (id, state, at, data) VALUES (?, 'open', ?, ?)", x.id, now, JSON.stringify({ ...x, people })); return this.get(x.id)!; }
  private put(c: Check): void { const { state, at: _at, done, by, words, ...data } = c; this.s.run("UPDATE checks SET state = ?, done = ?, by = ?, words = ?, data = ? WHERE id = ?", state, done, by, words, JSON.stringify(data), c.id); }
  mailed(id: string, person: string, family: string): void { const c = this.get(id); if (!c) return; for (const p of c.people) if (p.person === person) p.family = family; this.put(c); }
  /** `over`: this person may decide for everybody. Said twice, nothing changes; said after somebody else decided, it is refused. */
  say(id: string, person: string, yes: boolean, words: string, over: boolean, now: number): Check {
    const c = this.get(id); need(c, "check_unknown"); const x = c!, me = x.people.find((p) => p.person === person); need(person !== x.writer && (me || over), "check_not_yours"); if (x.state !== "open") { need(x.by === person && (x.state === "yes") === yes && x.state !== "gone", x.state === "gone" ? "check_gone" : "check_over"); return x; }
    const said = words.replace(/[\x00-\x08\x0b-\x1f\x7f]+/g, " ").trim().slice(0, 1000); if (!yes) { need(said, "check_words"); this.put({ ...x, state: "no", by: person, words: said, done: now }); return this.get(id)!; }
    if (me) me.yes = true; const all = over && !me || x.groups.every((g) => x.people.some((p) => p.yes && g.includes(p.person))); this.put({ ...x, ...(all ? { state: "yes" as const, by: person, done: now } : {}) }); return this.get(id)!;
  }
  gone(id: string, now: number): void { this.s.run("UPDATE checks SET state = 'gone', done = ? WHERE id = ? AND state = 'open'", now, id); }
}
/** The email that asks somebody to look, and the one that brings an email back to who wrote it. Both show the rest inside the mail app. */
const plainMail = (from: Person, to: Person, subject: string, lines: string[], mid: string, now: number): Uint8Array => buildMail({ from, to: [to], subject, text: lines.join("\n\n"), html: lines.map((l) => `<p>${escapeText(l).replace(/\n/g, "<br>")}</p>`).join(""), date: now, mid });
export const checkMail = (x: { from: Person; to: Person; subject: string }, mid: string, now: number): Uint8Array => plainMail(x.from, x.to, `Please check: ${x.subject}`, [`${x.from.name || x.from.address} has written an email that somebody looks at before it leaves.`, "Read it above, then let it go or send it back with a few words."], mid, now);
export const checkBackMail = (x: { from: Person; to: Person; subject: string; words: string }, mid: string, now: number): Uint8Array => plainMail(x.from, x.to, `Please change: ${x.subject}`, [`Your email “${x.subject}” hasn't left. ${x.from.name || x.from.address} says:`, x.words], mid, now);
