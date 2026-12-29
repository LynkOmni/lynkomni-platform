/** A locked email. What travels is a short notice with a link; the email itself stays here and opens with a code sent to the reader's own address, or with a password the writer tells them another way. It ends by itself, and the writer can end it at once. */
import { one, shape, type Sql } from "./store.js";
import { MailError } from "./company.js";
import { randomName, sha256Hex, utf8 } from "./bytes.js";
import { same, slow } from "./share.js";
import { plain, type Person } from "./address.js";
import { buildMail } from "./build.js";
import { escapeText } from "./clean.js";

const DAY = 86_400_000, HOUR = 3_600_000;
/** The longest an email can stay behind its link; how long a code works; how many wrong tries it stands; how many codes one address gets in an hour and in a day. */
export const LOCK_DAYS = 365, CODE_LIVES = 10 * 60_000, CODE_TRIES = 5, CODES_AN_HOUR = 5, CODES_A_DAY = 15, ANSWERS_A_DAY = 20;
export type LockHow = "code" | "password";
/** What the writer chose, as it stands in the draft. `pass` is the password already made unreadable; the password itself is kept nowhere. */
export interface LockWish { how: LockHow; days: number; hint?: string; pass?: string; /** The words of the notice, in the writer's language. */ say?: Partial<LockSay> }
export interface LockSay { line: string; open: string; code: string; password: string; hint: string; ends: string; /** The email with the code: its subject and its words. */ digits: string; digits_say: string }
export const LOCK_SAY: LockSay = { line: "{x} sent you a locked email.", open: "Open the email", code: "You get a code at this address to open it.", password: "It opens with a password. {x} tells you the password another way.", hint: "A hint: {h}", ends: "It opens for {n} days, then it is gone.", digits: "{c} is your code", digits_say: "Your code for the locked email from {x} is {c}. It works for 10 minutes.\n\nDid you not ask for it? Then you can delete this email. Nobody can open anything without the code." };
export interface LockState { how: LockHow; hint: string; at: number; ends: number; over: boolean; /** Ended by the writer, not by the clock. */ called: boolean; used: number; last: number | null; people: { address: string; first: number | null; last: number | null }[] }
/** Behind the right code: what the email is made from, and a pass for the pictures and files in it. */
export interface Unlocked { key: string; pass: string; ends: number; at: number; address: string }
interface Row { id: string; code: string; family: string; notice: string; how: LockHow; pass: string; hint: string; say: string; sender: string; key: string; at: number; ends: number; over: number; wrong: number; wait: number; used: number; last: number | null }
const no = (code: string, x = ""): never => { throw new MailError(code, x); }, digest = (s: string): Promise<string> => sha256Hex(utf8(s)), DIGITS = 6;
/** Fills the holes of a line; what a person typed can't open new ones. */
export const fill = (s: string, x: Record<string, string>): string => s.replace(/\{(\w)\}/g, (all, k: string) => x[k] ?? all);
export const sayOf = (w: Partial<LockSay> | undefined): LockSay => ({ ...LOCK_SAY, ...Object.fromEntries(Object.entries(w ?? {}).filter(([k, v]) => k in LOCK_SAY && typeof v === "string" && v.trim())) });

/** Reads the wish of a draft. A new password is made unreadable here, and one that is already set stays without being sent again. */
export async function lockWish(v: unknown, old: LockWish | undefined): Promise<LockWish | undefined> {
  if (v === null || v === undefined) return undefined; const x = v as Record<string, unknown>; if (typeof x !== "object" || x["how"] !== "code" && x["how"] !== "password") no("asked_wrong", "lock"); const how = x["how"] as LockHow, days = x["days"]; if (!Number.isSafeInteger(days) || (days as number) < 1 || (days as number) > LOCK_DAYS) no("days_too_many", String(LOCK_DAYS));
  const hint = typeof x["hint"] === "string" ? x["hint"].replace(/\s+/g, " ").trim().slice(0, 200) : "", say = x["say"]; if (say !== undefined && (typeof say !== "object" || !say || Object.values(say).some((s) => typeof s !== "string" || s.length > 1000))) no("asked_wrong", "lock"); const typed = typeof x["password"] === "string" ? x["password"] : ""; let pass = "";
  if (how === "password") { if (typed && [...typed.trim()].length < 6) no("lock_password_short", "6"); if (typed.length > 200) no("asked_wrong", "password"); if (typed && hint.toLowerCase().includes(typed.trim().toLowerCase())) no("lock_hint_tells"); pass = typed ? await slow(typed, randomName()) : old?.pass ?? ""; }
  return { how, days: days as number, ...(how === "password" && hint ? { hint } : {}), ...(pass ? { pass } : {}), ...(say ?? old?.say ? { say: (say ?? old?.say) as Partial<LockSay> } : {}) };
}
/** What a screen may know of it: that a password is set, never what it was made into. */
export const lockShown = (w: LockWish | undefined): { how: LockHow; days: number; hint: string; set: boolean } | undefined => w && { how: w.how, days: w.days, hint: w.hint ?? "", set: w.how === "code" || !!w.pass };

/** What travels in place of the email: who wrote, the link, how it opens and for how long. The subject stays to be read, and the screen says so before it is sent. */
export function lockMail(w: LockWish, x: { from: Person; to: Person[]; cc: Person[]; replyTo: Person[]; subject: string; refs: string[]; mid: string; date: number; link: string }): Uint8Array {
  const s = sayOf(w.say), h = { x: x.from.name || x.from.address, n: String(w.days), h: w.hint ?? "" }, line = fill(s.line, h), how = fill(w.how === "code" ? s.code : s.password, h), hint = w.how === "password" && w.hint ? fill(s.hint, h) : "", ends = fill(s.ends, h), e = (t: string): string => escapeText(t);
  return buildMail({ from: x.from, to: x.to, cc: x.cc, replyTo: x.replyTo, subject: x.subject, date: x.date, mid: x.mid, refs: x.refs, text: [line, `${s.open}: ${x.link}`, [how, hint, ends].filter(Boolean).join("\n")].join("\n\n"),
    html: `<p>${e(line)}</p><p><a href="${e(x.link)}" style="display:inline-block;padding:12px 20px;border-radius:8px;border:2px solid currentColor;font-weight:600;text-decoration:none">${e(s.open)}</a></p><p>${[how, hint, ends].filter(Boolean).map(e).join("<br>")}</p><p style="font-size:12px;word-break:break-all">${e(x.link)}</p>` });
}
/** The email with the code. */
export function codeMail(l: { digits: string; say: LockSay; from: Person }, to: string, mid: string, now: number): Uint8Array { const h = { x: l.from.name || l.from.address, c: l.digits }, text = fill(l.say.digits_say, h); return buildMail({ from: l.from, to: [{ name: "", address: to }], subject: fill(l.say.digits, h), text, date: now, mid, more: [["Auto-Submitted", "auto-generated"], ["X-Auto-Response-Suppress", "All"]] }); }

export class Locks {
  constructor(private s: Sql) {
    shape(s, "locks", [["CREATE TABLE locks (id TEXT PRIMARY KEY, letter TEXT NOT NULL UNIQUE, code TEXT NOT NULL, open TEXT NOT NULL, family TEXT NOT NULL DEFAULT '', notice TEXT NOT NULL DEFAULT '', how TEXT NOT NULL, pass TEXT NOT NULL, hint TEXT NOT NULL, say TEXT NOT NULL, sender TEXT NOT NULL, key TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, ends INTEGER NOT NULL, over INTEGER NOT NULL DEFAULT 0, wrong INTEGER NOT NULL DEFAULT 0, wait INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0, last INTEGER)", "CREATE INDEX locks_family ON locks (family)", "CREATE INDEX locks_ends ON locks (ends) WHERE key != ''",
      "CREATE TABLE lock_people (lock TEXT NOT NULL, address TEXT NOT NULL, digits TEXT NOT NULL DEFAULT '', until INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, first INTEGER, last INTEGER, PRIMARY KEY (lock, address)) WITHOUT ROWID", "CREATE TABLE lock_codes (lock TEXT NOT NULL, address TEXT NOT NULL, at INTEGER NOT NULL)", "CREATE INDEX lock_codes_who ON lock_codes (lock, address, at)", "CREATE TABLE lock_passes (pass TEXT PRIMARY KEY, lock TEXT NOT NULL, address TEXT NOT NULL, ends INTEGER NOT NULL)"], ["CREATE TABLE lock_answers (lock TEXT NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (lock, key)) WITHOUT ROWID"]]);
  }
  /** Makes the lock for an email that leaves. Asked again after a stop, it gives the same link, so nobody gets two; the readable code is forgotten once the email is on its way. */
  async make(letter: string, w: LockWish, sender: Person, people: string[], now: number): Promise<{ id: string; code: string; ends: number; key: string }> {
    if (w.how === "password" && !w.pass) no("lock_password_missing"); const old = one<{ id: string; open: string; ends: number; key: string }>(this.s, "SELECT id, open, ends, key FROM locks WHERE letter = ?", letter); if (old) return { id: old.id, code: old.open, ends: old.ends, key: old.key };
    const id = randomName(), code = randomName(24), d = await digest(code), ends = now + w.days * DAY;
    this.s.tx(() => { this.s.run("INSERT INTO locks (id, letter, code, open, how, pass, hint, say, sender, at, ends) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", id, letter, d, code, w.how, w.pass ?? "", w.hint ?? "", JSON.stringify(w.say ?? {}), JSON.stringify(sender), now, ends); for (const p of new Set(people.map(plain))) this.s.run("INSERT INTO lock_people (lock, address) VALUES (?, ?)", id, p); }); return { id, code, ends, key: "" };
  }
  /** Where the email itself lies. */
  holds(id: string, key: string): void { this.s.run("UPDATE locks SET key = ? WHERE id = ? AND over = 0", key, id); }
  /** It is on its way: the names under which the email and its notice are known. */
  sent(letter: string, family: string, notice: string): void { this.s.run("UPDATE locks SET family = ?, notice = ?, open = '' WHERE letter = ?", family, notice, letter); }
  private row(id: string): Row | undefined { return one<Row>(this.s, "SELECT * FROM locks WHERE id = ?", id); }
  /** A wrong code and a link that never was sound the same. */
  private async at(id: string, code: string, now: number): Promise<Row> { const d = await digest(code), r = this.row(id); if (!r || !same(r.code, d)) return no("link_unknown"); if (r.over || r.ends <= now || !r.key) return no("link_over"); return r; }
  async look(id: string, code: string, now: number): Promise<{ how: LockHow; hint: string; ends: number; from: Person }> { const r = await this.at(id, code, now); return { how: r.how, hint: r.hint, ends: r.ends, from: JSON.parse(r.sender) as Person }; }
  /** Somebody asks for a code. True when one shall go out: only to an address the email was written to, and not too often. Whoever asks is told the same either way. */
  async wants(id: string, code: string, to: string, now: number): Promise<boolean> {
    const r = await this.at(id, code, now), a = plain(to); if (r.how !== "code") no("asked_wrong", "how"); if (!one(this.s, "SELECT 1 FROM lock_people WHERE lock = ? AND address = ?", id, a)) return false;
    const n = (since: number): number => one<{ n: number }>(this.s, "SELECT count(*) n FROM lock_codes WHERE lock = ? AND address = ? AND at > ?", id, a, since)!.n; if (n(now - HOUR) >= CODES_AN_HOUR || n(now - DAY) >= CODES_A_DAY) return false; this.s.run("INSERT INTO lock_codes (lock, address, at) VALUES (?, ?, ?)", id, a, now); return true;
  }
  /** The digits, made in the moment they are sent; only their print is kept. An older code stops working. */
  async digits(id: string, to: string, now: number): Promise<{ digits: string; say: LockSay; from: Person } | null> {
    const r = this.row(id), a = plain(to); if (!r || r.over || r.ends <= now) return null; let digits = ""; while (digits.length < DIGITS) for (const b of crypto.getRandomValues(new Uint8Array(12))) if (b < 250 && digits.length < DIGITS) digits += String(b % 10);
    const d = await digest(`${id}:${a}:${digits}`); return this.s.run("UPDATE lock_people SET digits = ?, until = ?, tries = 0 WHERE lock = ? AND address = ?", d, now + CODE_LIVES, id, a) ? { digits, say: sayOf(JSON.parse(r.say) as Partial<LockSay>), from: JSON.parse(r.sender) as Person } : null;
  }
  async open(id: string, code: string, by: { to?: string; digits?: string; password?: string }, now: number): Promise<Unlocked> {
    const r = await this.at(id, code, now); let who = "";
    if (r.how === "code") {
      who = plain(by.to ?? ""); const typed = (by.digits ?? "").normalize("NFKC").replace(/\D/g, ""), d = await digest(`${id}:${who}:${typed}`), p = one<{ digits: string; until: number; tries: number }>(this.s, "SELECT digits, until, tries FROM lock_people WHERE lock = ? AND address = ?", id, who);
      if (!p?.digits || p.until <= now || p.tries >= CODE_TRIES || !same(p.digits, d)) { if (p) this.s.run("UPDATE lock_people SET tries = tries + 1 WHERE lock = ? AND address = ?", id, who); no("code_wrong"); } this.s.run("UPDATE lock_people SET digits = '', until = 0, tries = 0 WHERE lock = ? AND address = ?", id, who);
    } else {
      if (r.wait > now) no("please_wait", String(r.wait)); if (!by.password) no("password_needed");
      if (!same(await slow(by.password!, r.pass.split(":")[0]!), r.pass)) { const w = r.wrong + 1; this.s.run("UPDATE locks SET wrong = wrong + 1, wait = ? WHERE id = ?", w % CODE_TRIES ? 0 : now + Math.min(DAY, 60_000 * 2 ** (w / CODE_TRIES - 1)), id); no("password_wrong"); }
    }
    const pass = randomName(24), kept = await digest(pass), ends = Math.min(r.ends, now + HOUR); this.s.tx(() => { this.s.run("UPDATE locks SET used = used + 1, last = ?, wrong = 0, wait = 0 WHERE id = ?", now, id); if (who) this.s.run("UPDATE lock_people SET first = coalesce(first, ?), last = ? WHERE lock = ? AND address = ?", now, now, id, who); this.s.run("DELETE FROM lock_passes WHERE ends <= ?", now); this.s.run("INSERT INTO lock_passes (pass, lock, address, ends) VALUES (?, ?, ?, ?)", kept, id, who, ends); });
    return { key: r.key, pass, ends: r.ends, at: r.at, address: who };
  }
  /** For a picture or a file in it. A lock that ended ends its passes with it. */
  async passed(id: string, pass: string, now: number): Promise<string> { const r = one<{ key: string }>(this.s, "SELECT l.key FROM lock_passes p JOIN locks l ON l.id = p.lock WHERE p.pass = ? AND p.lock = ? AND p.ends > ? AND l.over = 0 AND l.ends > ? AND l.key != ''", await digest(pass), id, now, now); return r?.key ?? no("link_over"); }
  /** Somebody who opened the email writes back from its page. Who opened it with a code is known by their address; who opened it with a password says which of the readers they are, and that is then no proof. The same answer sent twice counts once. */
  async answers(id: string, pass: string, x: { key: string; as: string }, now: number): Promise<{ key: string; from: string; proven: boolean; to: Person; fresh: boolean }> {
    const r = one<{ key: string; sender: string; address: string }>(this.s, "SELECT l.key, l.sender, p.address FROM lock_passes p JOIN locks l ON l.id = p.lock WHERE p.pass = ? AND p.lock = ? AND p.ends > ? AND l.over = 0 AND l.ends > ? AND l.key != ''", await digest(pass), id, now, now); if (!r) return no("link_over"); const all = this.s.all<{ address: string }>("SELECT address FROM lock_people WHERE lock = ? ORDER BY address", id).map((p) => p.address), as = plain(x.as), from = r.address || (all.length === 1 ? all[0]! : all.includes(as) ? as : no("lock_answer_who"));
    const fresh = !one(this.s, "SELECT 1 FROM lock_answers WHERE lock = ? AND key = ?", id, x.key); if (fresh) { if (one<{ n: number }>(this.s, "SELECT count(*) n FROM lock_answers WHERE lock = ? AND at > ?", id, now - DAY)!.n >= ANSWERS_A_DAY) no("lock_answers_many", String(ANSWERS_A_DAY)); this.s.run("INSERT INTO lock_answers (lock, key, at) VALUES (?, ?, ?)", id, x.key, now); }
    return { key: r.key, from, proven: !!r.address, to: JSON.parse(r.sender) as Person, fresh };
  }
  /** What the writer sees under their own email. */
  of(family: string, now: number): (LockState & { id: string; notice: string }) | null {
    const r = one<Row>(this.s, "SELECT * FROM locks WHERE family = ?", family); if (!r) return null;
    return { id: r.id, notice: r.notice, how: r.how, hint: r.hint, at: r.at, ends: r.ends, over: r.over > 0 || r.ends <= now, called: r.over === 2, used: r.used, last: r.last, people: this.s.all("SELECT address, first, last FROM lock_people WHERE lock = ? ORDER BY address", r.id) };
  }
  /** Ends it now. Gives back what has to be deleted. */
  end(id: string, called: boolean): string { const r = this.row(id); if (!r || r.over) return ""; this.s.tx(() => { this.s.run("UPDATE locks SET over = ?, key = '', pass = '', open = '' WHERE id = ?", called ? 2 : 1, id); this.s.run("DELETE FROM lock_passes WHERE lock = ?", id); this.s.run("DELETE FROM lock_codes WHERE lock = ?", id); this.s.run("UPDATE lock_people SET digits = '', until = 0 WHERE lock = ?", id); }); return r.key; }
  /** What the clock does: those whose time is over end, and a year later their traces go. */
  tidy(now: number): string[] { const keys = this.s.all<{ id: string }>("SELECT id FROM locks WHERE over = 0 AND ends <= ? LIMIT 500", now).map((r) => this.end(r.id, false)).filter(Boolean); this.s.run("DELETE FROM lock_answers WHERE lock IN (SELECT id FROM locks WHERE over > 0 AND ends < ?)", now - 365 * DAY); this.s.run("DELETE FROM lock_people WHERE lock IN (SELECT id FROM locks WHERE over > 0 AND ends < ?)", now - 365 * DAY); this.s.run("DELETE FROM locks WHERE over > 0 AND ends < ?", now - 365 * DAY); this.s.run("DELETE FROM lock_codes WHERE at < ?", now - DAY); return keys; }
}
