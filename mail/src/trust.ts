/** A trusted person: somebody the owner of a mailbox chose, who may open it after a waiting time if the owner ever can't. They may ask at any time; from then on the owner is told again and again, and one press of the owner ends it. Only when the whole time passes without a word does it open, and then only to read. */
import { one, shape, type Sql } from "./store.js"; import { plain, type Person } from "./address.js"; import { randomName, sha256Hex, utf8 } from "./bytes.js"; import { MailError } from "./wrong.js"; import { buildMail } from "./build.js"; import { escapeText } from "./clean.js";
const DAY = 86_400_000, HOUR = 3_600_000, no = (code: string, x = ""): never => { throw new MailError(code, x); }, digest = (s: string): Promise<string> => sha256Hex(utf8(s));
/** How long somebody can be asked to wait, in days. */
export const TRUST_DAYS = [3, 7, 14, 30];
export type TrustState = "invited" | "ready" | "asked" | "open";
interface Row { id: string; code: string; mailbox: string; owner: string; address: string; name: string; days: number; state: TrustState; made: number; asked: number; opens: number; guest: string; digits: string; until: number; tries: number; sent: number; sent_at: number }
export interface Trusted { address: string; name: string; days: number; state: TrustState; asked: number; opens: number }
/** What the trusted person sees behind their link. */
export interface TrustPage { from: Person; to: string; name: string; days: number; state: TrustState; opens: number; /** The time is over and nobody said no. */ now: boolean }
export type TrustMail = "invite" | "code" | "asked" | "soon" | "no" | "over";

export class Trusts {
  constructor(private s: Sql) { shape(s, "trust", [["CREATE TABLE trusts (id TEXT PRIMARY KEY, code TEXT NOT NULL, mailbox TEXT NOT NULL UNIQUE, owner TEXT NOT NULL, address TEXT NOT NULL, name TEXT NOT NULL, days INTEGER NOT NULL, state TEXT NOT NULL, made INTEGER NOT NULL, asked INTEGER NOT NULL DEFAULT 0, opens INTEGER NOT NULL DEFAULT 0, guest TEXT NOT NULL DEFAULT '', digits TEXT NOT NULL DEFAULT '', until INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, sent_at INTEGER NOT NULL DEFAULT 0)"]]); }
  private row(mailbox: string): Row | undefined { return one<Row>(this.s, "SELECT * FROM trusts WHERE mailbox = ?", mailbox); }
  of(mailbox: string): Trusted | null { const r = this.row(mailbox); return r ? { address: r.address, name: r.name, days: r.days, state: r.state, asked: r.asked, opens: r.opens } : null; }
  id(mailbox: string): string { return this.row(mailbox)?.id ?? ""; }
  /** One person for one mailbox. Another address begins from the start; only another waiting time keeps what is there, and never shortens a wait that runs. */
  set(mailbox: string, owner: string, x: { address: string; name: string; days: number }, now: number): { id: string; fresh: boolean } {
    const a = plain(x.address), name = x.name.replace(/\s+/g, " ").trim().slice(0, 200); if (!a) no("address_wrong", x.address); if (!TRUST_DAYS.includes(x.days)) no("asked_wrong", "days"); const old = this.row(mailbox);
    if (old && old.address === a) { if (old.state === "asked" || old.state === "open") no("trust_runs"); this.s.run("UPDATE trusts SET name = ?, days = ?, owner = ? WHERE id = ?", name, x.days, owner, old.id); return { id: old.id, fresh: false }; } if (old) no("trust_there");
    const id = randomName(); this.s.run("INSERT INTO trusts (id, code, mailbox, owner, address, name, days, state, made) VALUES (?, ?, ?, ?, ?, ?, ?, 'invited', ?)", id, randomName(24), mailbox, owner, a, name, x.days, now); return { id, fresh: true };
  }
  /** Takes the person out. Gives back what has to be closed. */
  drop(mailbox: string): { guest: string; address: string; id: string; was: TrustState } | null { const r = this.row(mailbox); if (!r) return null; this.s.run("DELETE FROM trusts WHERE id = ?", r.id); return { guest: r.guest, address: r.address, id: r.id, was: r.state }; }
  private at(id: string, code: string): Row { const r = one<Row>(this.s, "SELECT * FROM trusts WHERE id = ?", id); if (!r || r.code.length !== code.length || r.code !== code) return no("link_unknown"); return r; }
  look(id: string, code: string, now: number): { mailbox: string; to: string; address: string; name: string; days: number; state: TrustState; opens: number; now: boolean } { const r = this.at(id, code); return { mailbox: r.mailbox, to: r.address.replace(/^(.{1,2}).*(?=@)/, "$1•••"), address: r.address, name: r.name, days: r.days, state: r.state, opens: r.opens, now: r.state === "asked" && r.opens <= now }; }
  yes(id: string, code: string): void { const r = this.at(id, code); this.s.run("UPDATE trusts SET state = 'ready' WHERE id = ? AND state = 'invited'", r.id); }
  /** Six digits for the address the owner wrote down: the link alone starts nothing. At most five in an hour. */
  async digits(id: string, now: number): Promise<{ digits: string; address: string } | null> {
    const r = one<Row>(this.s, "SELECT * FROM trusts WHERE id = ?", id); if (!r) return null; const again = r.sent_at > now - HOUR; if (again && r.sent >= 5) return null; let d = ""; while (d.length < 6) for (const b of crypto.getRandomValues(new Uint8Array(12))) if (b < 250 && d.length < 6) d += String(b % 10);
    this.s.run("UPDATE trusts SET digits = ?, until = ?, tries = 0, sent = ?, sent_at = ? WHERE id = ?", await digest(`${id}:${d}`), now + 10 * 60_000, again ? r.sent + 1 : 1, again ? r.sent_at : now, id); return { digits: d, address: r.address };
  }
  private async proven(id: string, code: string, digits: string, now: number): Promise<Row> { const r = this.at(id, code), typed = await digest(`${id}:${digits.normalize("NFKC").replace(/\D/g, "")}`), was = one<Row>(this.s, "SELECT * FROM trusts WHERE id = ?", id)!; if (!was.digits || was.until <= now || was.tries >= 5 || was.digits !== typed) { this.s.run("UPDATE trusts SET tries = tries + 1 WHERE id = ?", id); no("code_wrong"); } this.s.run("UPDATE trusts SET digits = '', until = 0, tries = 0 WHERE id = ?", id); return r; }
  /** The time begins to run. */
  async ask(id: string, code: string, digits: string, now: number): Promise<{ mailbox: string; asked: number; opens: number; days: number }> { const r = await this.proven(id, code, digits, now); if (r.state !== "ready" && r.state !== "invited") no("trust_runs"); const opens = now + r.days * DAY; this.s.run("UPDATE trusts SET state = 'asked', asked = ?, opens = ? WHERE id = ?", now, opens, id); return { mailbox: r.mailbox, asked: now, opens, days: r.days }; }
  /** The owner is here. */
  stop(mailbox: string): string { const r = this.row(mailbox); return r && this.s.run("UPDATE trusts SET state = 'ready', asked = 0, opens = 0, digits = '' WHERE id = ? AND state = 'asked'", r.id) ? r.id : ""; }
  /** Opens it, once the time is over. Asked again it says the same. */
  async enter(id: string, code: string, digits: string, now: number): Promise<{ mailbox: string; owner: string; address: string; name: string; guest: string }> { const r = await this.proven(id, code, digits, now); if (r.state !== "open" && (r.state !== "asked" || r.opens > now)) no("trust_waits", String(r.opens)); this.s.run("UPDATE trusts SET state = 'open' WHERE id = ?", id); return { mailbox: r.mailbox, owner: r.owner, address: r.address, name: r.name, guest: r.guest }; }
  guest(id: string, person: string): void { this.s.run("UPDATE trusts SET guest = ? WHERE id = ?", person, id); }
  /** What a message to the trusted person or the owner is made from. Null when there is nothing to say any more. */
  about(id: string, what: TrustMail, asked: number): { link: string; address: string; name: string; days: number; opens: number } | null { const r = one<Row>(this.s, "SELECT * FROM trusts WHERE id = ?", id); if (!r || what === "invite" && r.state !== "invited" || ["asked", "soon", "over"].includes(what) && (r.state !== "asked" || r.asked !== asked)) return null; return { link: `${r.id}.${r.code}`, address: r.address, name: r.name, days: r.days, opens: r.opens }; }
}

const page = (l: string[], link = ""): string => l.map((x) => `<p>${x === link ? `<a href="${escapeText(x)}">${escapeText(x)}</a>` : escapeText(x)}</p>`).join("");
const NOTE: [string, string][] = [["Auto-Submitted", "auto-generated"], ["X-Auto-Response-Suppress", "All"]];
/** The messages to the trusted person. */
export function trustMail(what: "invite" | "code" | "asked" | "no" | "over", x: { from: Person; to: Person; app: string; link: string; days: number; opens: number; digits?: string }, mid: string, now: number): Uint8Array {
  const who = x.from.name || x.from.address, day = new Date(x.opens).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), W: Record<typeof what, [string, string[]]> = {
    invite: [`${who} trusts you with their mailbox`, [`${who} (${x.from.address}) chose you as their trusted person. If they ever can't open their mailbox, you can ask to read it. They then have ${x.days} days to say no.`, "Open this link to say yes. There is nothing to pay and nothing else to do.", x.link, "Please keep this email. You need the link if the day ever comes."]],
    code: [`${x.digits} is your code`, [`Your code is ${x.digits}. It works for 10 minutes.`, `Did you not ask for it? Then do nothing.`]],
    asked: [`Your request to read the mailbox of ${who}`, [`${who} is being told now. If they don't say no, you can open their mailbox from ${day} on, with this link:`, x.link]],
    no: [`${who} said no`, [`${who} is here and ended your request to read their mailbox. There is nothing to do. You stay their trusted person.`]],
    over: [`You can now read the mailbox of ${who}`, [`${x.days} days have passed, and ${who} did not say no. Open this link to read their mailbox. You can read, and nothing you do there changes or sends anything.`, x.link]],
  }, [subject, l] = W[what]; return buildMail({ from: x.from, to: [x.to], subject, text: l.join("\n\n"), html: page(l, x.link), date: now, mid, more: NOTE });
}
/** What the owner is told, again and again, while the time runs. */
export function ownerWords(x: { name: string; address: string; opens: number; left: number }): { subject: string; text: string } { const who = x.name || x.address, day = new Date(x.opens).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); return { subject: `${who} asked to read your mailbox`, text: `${who} (${x.address}), your trusted person, asked to read your mailbox. If you do nothing, it opens to them on ${day}, in ${x.left === 1 ? "1 day" : `${x.left} days`}. If you are here, open your security settings and press Stop it. Nobody can write or change anything in your name, also not afterwards.` }; }
