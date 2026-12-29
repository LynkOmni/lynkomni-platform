/** Signing in to a mailbox, by LynkOmni's rules (catalog/ways-in.v1.json): a password alone never opens it, wrong tries wait and never lock for good, every new device is told
 * about, everything can be signed out at once, and the ways back in take their time and warn every device. Codes, passwords and sessions are kept only scrambled. */
import { one, shape, type Row, type Sql } from "./store.js";
import { MailError } from "./company.js";
import { plain } from "./address.js";
import { randomName, sha256Hex, utf8 } from "./bytes.js";
import { keepPassword, passwordFits } from "./argon2.js";
import { fits, newKey, type Fresh, type KeptKey, type Proof } from "./passkey.js";
import { same } from "./share.js";

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const IDLE = 30 * DAY, LONGEST = 180 * DAY, TICKET = 10 * MIN, STEP_UP = 5 * MIN, RECOVERY_WAIT = 24 * HOUR, COMPANY_WAIT = 72 * HOUR, CAREFUL = 24 * HOUR;
export type Second = { totp: string } | { backup: string } | { passkey: Proof };
export type Notice = "new_device" | "password_changed" | "way_added" | "way_removed" | "recovery_asked" | "recovery_stopped" | "recovery_done" | "signed_out_everywhere" | "key_copied" | "backup_used" | "backup_low";
/** Something a person must hear about. It waits here until every one of their mailboxes has it, so a fault never swallows a warning. */
export interface Told { n: number; login: string; company: string; person: string; what: Notice; device: string; at: number }
export interface Where { /** The country the question comes from, in two letters, where the server can tell. */ country?: string; /** The name people see: "Chrome on Android". */ device: string; /** What this device was given at an earlier sign-in, or "". */ known: string; /** The network, only ever kept as a digest. */ net: string; /** The way in: "" or the path the app was opened at. What was opened at one way in opens nothing at another. */ place?: string; /** The web address of a company's own, when it was opened there: only that company's people come in, and a passkey made there works there alone. */ own?: { host: string; company: string } }
export interface Open { token: string; device: string; login: string; fresh: boolean; setup: boolean }
export interface Session { id: string; login: string; company: string; person: string; device: string; made: number; seen: number; careful: boolean; setup: boolean }
export type StepAction = "password_change" | "way_remove" | "way_add" | "backup_codes" | "export" | "recovery_address" | "sign_out_all" | "case" | "full_key";
/** The password rule comes from LynkOmni's own shared part; what it says is wrong stops the password. */
export type PasswordRule = (password: string, personal: string[], withSecond: boolean) => string[];
const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
const SHAPE = [[
  "CREATE TABLE logins (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, company TEXT NOT NULL, person TEXT NOT NULL, pass TEXT NOT NULL DEFAULT '', totp TEXT NOT NULL DEFAULT '', totp_new TEXT NOT NULL DEFAULT '', totp_step INTEGER NOT NULL DEFAULT 0, back TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'on', careful INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL)",
  "CREATE TABLE keys (id TEXT PRIMARY KEY, login TEXT NOT NULL, name TEXT NOT NULL, alg INTEGER NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL, made INTEGER NOT NULL, used INTEGER)", "CREATE INDEX keys_login ON keys (login)",
  "CREATE TABLE backups (login TEXT NOT NULL, code TEXT NOT NULL, PRIMARY KEY (login, code)) WITHOUT ROWID",
  "CREATE TABLE sessions (id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, login TEXT NOT NULL, device TEXT NOT NULL, made INTEGER NOT NULL, seen INTEGER NOT NULL, setup INTEGER NOT NULL DEFAULT 0, sure INTEGER NOT NULL DEFAULT 0, sure_for TEXT NOT NULL DEFAULT '')", "CREATE INDEX sessions_login ON sessions (login)",
  "CREATE TABLE devices (login TEXT NOT NULL, code TEXT NOT NULL, name TEXT NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY (login, code)) WITHOUT ROWID",
  "CREATE TABLE tickets (id TEXT PRIMARY KEY, kind TEXT NOT NULL, login TEXT NOT NULL, data TEXT NOT NULL, ends INTEGER NOT NULL, wrong INTEGER NOT NULL DEFAULT 0)", "CREATE INDEX tickets_ends ON tickets (ends)",
  "CREATE TABLE tries (key TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID",
  "CREATE TABLE recoveries (id TEXT PRIMARY KEY, login TEXT NOT NULL, way TEXT NOT NULL, code TEXT NOT NULL, opens INTEGER NOT NULL, ends INTEGER NOT NULL, state TEXT NOT NULL)", "CREATE INDEX recoveries_login ON recoveries (login, state)",
  "CREATE TABLE acts (n INTEGER PRIMARY KEY AUTOINCREMENT, login TEXT NOT NULL, what TEXT NOT NULL, device TEXT NOT NULL, at INTEGER NOT NULL, tell INTEGER NOT NULL)", "CREATE INDEX acts_login ON acts (login, n)", "CREATE INDEX acts_tell ON acts (n) WHERE tell = 1",
], ["CREATE TABLE emptied (token TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID"], ["ALTER TABLE sessions ADD COLUMN place TEXT NOT NULL DEFAULT ''"], ["ALTER TABLE keys ADD COLUMN rp TEXT NOT NULL DEFAULT ''"]];
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", ABC = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const base32 = (b: Uint8Array): string => { let bits = "", o = ""; for (const x of b) bits += x.toString(2).padStart(8, "0"); for (let i = 0; i + 5 <= bits.length; i += 5) o += B32[parseInt(bits.slice(i, i + 5), 2)]; return o; }, unbase32 = (s: string): Uint8Array => { let bits = ""; for (const c of s) bits += B32.indexOf(c).toString(2).padStart(5, "0"); return Uint8Array.from({ length: Math.floor(bits.length / 8) }, (_x, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2)); };
/** The six digits an authenticator app shows for a step of 30 seconds (RFC 6238). */
export async function totp(secret: string, step: number): Promise<string> { const m = new Uint8Array(8); new DataView(m.buffer).setBigUint64(0, BigInt(step)); const k = await crypto.subtle.importKey("raw", unbase32(secret) as Uint8Array<ArrayBuffer>, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]), h = new Uint8Array(await crypto.subtle.sign("HMAC", k, m)), o = h[19]! & 15; return String((((h[o]! & 127) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!) % 1_000_000).padStart(6, "0"); }
/** A code people can read out: no letters that look alike, chosen evenly. */
function readable(n: number): string { let o = ""; while (o.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n * 2))) if (x < ABC.length * 8 && o.length < n) o += ABC[x % ABC.length]; return o; }
const digest = (s: string): Promise<string> => sha256Hex(utf8(s));
let nobody = "";                                                     // a password nobody has, so an unknown name takes as long as a known one

export class SignIn {
  constructor(private s: Sql, private o: { site: string; app: string; rule: PasswordRule }) { shape(s, "signin", SHAPE); }
  private row = (id: string): Row => { const r = one(this.s, "SELECT * FROM logins WHERE id = ?", id); need(r, "login_unknown", id); return r!; };
  private did(login: string, what: Notice, device: string, at: number, tell = true): void { this.s.run("INSERT INTO acts (login, what, device, at, tell) VALUES (?, ?, ?, ?, ?)", login, what, device, at, tell ? 1 : 0); }
  toTell(most = 50): Told[] { return this.s.all("SELECT a.n, a.login, l.company, l.person, a.what, a.device, a.at FROM acts a JOIN logins l ON l.id = a.login WHERE a.tell = 1 ORDER BY a.n LIMIT ?", most); }
  told(n: number): void { this.s.run("UPDATE acts SET tell = 0 WHERE n = ?", n); }
  history(login: string, limit = 100): { what: string; device: string; at: number }[] { return this.s.all("SELECT what, device, at FROM acts WHERE login = ? ORDER BY n DESC LIMIT ?", login, limit); }

  // ---- logins: one for a person, or one for a single mailbox
  /** Makes a login and gives back the code that opens it for the first time. The code works once, for seven days. */
  async add(id: string, name: string, of: { company: string; person: string }, now: number): Promise<string> { const n = plain(name); need(n, "address_wrong", name); need(!one(this.s, "SELECT 1 FROM logins WHERE name = ? OR id = ?", n, id), "login_taken", n); this.s.run("INSERT INTO logins (id, name, company, person, made) VALUES (?, ?, ?, ?, ?)", id, n, of.company, of.person, now); return this.ticket("invite", id, "", now, 7 * DAY); }
  who(login: string): { name: string; company: string; person: string; state: string } { const r = this.row(login); return { name: r["name"] as string, company: r["company"] as string, person: r["person"] as string, state: r["state"] as string }; }
  setState(login: string, state: "on" | "off"): void { this.row(login); this.s.tx(() => { this.s.run("UPDATE logins SET state = ? WHERE id = ?", state, login); if (state === "off") for (const t of ["sessions", "devices", "tickets", "recoveries"]) this.s.run(`DELETE FROM ${t} WHERE login = ?`, login); }); }
  ways(login: string): { password: boolean; totp: boolean; backups: number; keys: { id: string; name: string; made: number; used: number | null; rp: string }[]; back: string } { const r = this.row(login); return { password: r["pass"] !== "", totp: r["totp"] !== "", backups: one<{ n: number }>(this.s, "SELECT count(*) n FROM backups WHERE login = ?", login)!.n, keys: this.s.all("SELECT id, name, made, used, rp FROM keys WHERE login = ? ORDER BY made", login), back: r["back"] as string }; }
  private hasSecond(login: string): boolean { const w = this.ways(login); return w.totp || w.keys.length > 0; }

  private async ticket(kind: string, login: string, data: string, now: number, life: number, code = randomName(24)): Promise<string> { this.s.run("INSERT INTO tickets (id, kind, login, data, ends) VALUES (?, ?, ?, ?, ?)", await digest(`${kind}:${code}`), kind, login, data, now + life); return code; }
  private async peek(kind: string, code: string, now: number): Promise<{ id: string; login: string; data: string } | undefined> { return one(this.s, "SELECT id, login, data FROM tickets WHERE id = ? AND kind = ? AND ends > ?", await digest(`${kind}:${code}`), kind, now); }
  private async use(kind: string, code: string, now: number): Promise<{ login: string; data: string }> { const t = await this.peek(kind, code, now); need(t && this.s.run("DELETE FROM tickets WHERE id = ?", t.id), "code_over"); return t!; }

  // ---- waiting after wrong tries
  private keysOf(name: string, net: string, known: boolean): string[] { return [`net:${net}`, `at:${name}:${net}`, ...(known ? [] : [`all:${name}`])]; }   // somebody else's guesses never make a known device wait
  private mayTry(keys: string[], now: number): void { const w = Math.max(0, ...keys.map((k) => one<{ until: number }>(this.s, "SELECT until FROM tries WHERE key = ?", k)?.until ?? 0)); need(w <= now, "please_wait", String(w)); }
  private wrong(keys: string[], now: number): void { this.s.tx(() => { for (const k of keys) { const r = one<{ n: number; at: number }>(this.s, "SELECT n, at FROM tries WHERE key = ?", k), n = r && r.at > now - DAY ? r.n + 1 : 1, scale = k.startsWith("net:") ? 4 : 1, wait = n >= 10 * scale ? HOUR : n >= 5 * scale ? 5 * MIN : 0; this.s.run("INSERT INTO tries (key, n, until, at) VALUES (?, ?, ?, ?) ON CONFLICT (key) DO UPDATE SET n = excluded.n, until = excluded.until, at = excluded.at", k, n, wait ? now + wait : 0, now); } }); }
  private right(keys: string[]): void { for (const k of keys) if (!k.startsWith("net:")) this.s.run("DELETE FROM tries WHERE key = ?", k); }
  private async isKnown(login: string, w: Where): Promise<boolean> { return !!w.known && !!one(this.s, "SELECT 1 FROM devices WHERE login = ? AND code = ?", login, await digest(w.known)); }

  // ---- in
  /** The first opening of a login: the code from the invitation and a password. Mail stays closed until a second step is set up. */
  async first(code: string, password: string, w: Where, now: number): Promise<Open> { const t = await this.peek("invite", code, now); need(t, "code_over"); const l = this.row(t!.login); this.checkPassword(password, l); const kept = keepPassword(password); await this.use("invite", code, now); this.s.run("UPDATE logins SET pass = ? WHERE id = ?", kept, t!.login); return this.start(t!.login, w, now, true); }
  /** Step one. What comes back never says whether the name or the password was wrong. */
  async password(name: string, password: string, w: Where, now: number): Promise<{ next: "second"; ticket: string; ways: ("passkey" | "totp" | "backup")[] } | { next: "in"; open: Open }> {
    const n = plain(name), l = one(this.s, "SELECT * FROM logins WHERE name = ?", n), net = await digest(`net:${w.net}`), keys = this.keysOf(n, net, !!l && await this.isKnown(l["id"] as string, w)); this.mayTry(keys, now);
    nobody ||= keepPassword(randomName()); const ok = passwordFits(password, l && l["pass"] ? l["pass"] as string : nobody) && !!l && l["state"] === "on" && !!l["pass"]; if (!ok) { this.wrong(keys, now); throw new MailError("name_or_password_wrong"); }
    const id = l!["id"] as string; this.right(keys); if (!this.hasSecond(id)) return { next: "in", open: await this.start(id, w, now, true) }; const x = this.ways(id); return { next: "second", ticket: await this.ticket("second", id, "", now, TICKET), ways: [...(x.keys.some((k) => k.rp === (w.own?.host ?? "")) ? ["passkey" as const] : []), ...(x.totp ? ["totp" as const] : []), ...(x.backups ? ["backup" as const] : [])] };
  }
  /** Step two. A ticket stands five wrong answers, then step one begins again. */
  async second(ticket: string, how: Second, w: Where, now: number): Promise<Open> {
    const t = await this.peek("second", ticket, now); need(t, "code_over"); const net = await digest(`net:${w.net}`), keys = [`two:${t!.login}:${net}`]; this.mayTry(keys, now);
    if (!await this.proves(t!.login, how, w, now)) { this.wrong(keys, now); this.s.run("UPDATE tickets SET wrong = wrong + 1 WHERE id = ?", t!.id); this.s.run("DELETE FROM tickets WHERE id = ? AND wrong >= 5", t!.id); throw new MailError("code_wrong"); } this.right(keys); await this.use("second", ticket, now); return this.start(t!.login, w, now, false);
  }
  private async proves(login: string, how: Second, w: Where, now: number): Promise<boolean> {
    if ("totp" in how) { const r = this.row(login), given = how.totp.replace(/\s/g, ""), step = Math.floor(now / 30_000); if (!r["totp"] || !/^\d{6}$/.test(given)) return false; for (const d of [0, -1, 1]) if (step + d > (r["totp_step"] as number) && same(await totp(r["totp"] as string, step + d), given)) return this.s.run("UPDATE logins SET totp_step = ? WHERE id = ? AND totp_step < ?", step + d, login, step + d) > 0; return false; }
    if ("backup" in how) { const c = how.backup.toUpperCase().replace(/[^0-9A-Z]/g, ""); if (c.length !== 10 || !this.s.run("DELETE FROM backups WHERE login = ? AND code = ?", login, await digest(`${login}:${c}`))) return false; this.did(login, "backup_used", w.device, now); if (one<{ n: number }>(this.s, "SELECT count(*) n FROM backups WHERE login = ?", login)!.n <= 2) this.did(login, "backup_low", w.device, now); return true; }
    return (await this.byKey(how.passkey, now, login)) !== null;
  }
  /** A question for a device to sign. It can be answered once, within ten minutes. */
  async question(now: number, login = "", kind: "get" | "create" = "get", host = ""): Promise<{ challenge: string; rp: string; keys: string[] }> { const c = await this.ticket(`key_${kind}`, login, "", now, TICKET); return { challenge: btoa(c).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), rp: host || new URL(this.o.site).hostname, keys: login ? this.ways(login).keys.filter((k) => k.rp === host).map((k) => k.id) : [] }; }
  /** A question asked before anybody said a name lies in another place than the login. That place gives it up here, once. */
  async spend(challenge: string, now: number): Promise<boolean> { try { const t = await this.use("key_get", atob(challenge.replace(/-/g, "+").replace(/_/g, "/")), now); return t.login === ""; } catch { return false; } }
  private async byKey(p: Proof, now: number, login = "", spent = ""): Promise<{ login: string; sure: boolean } | null> {
    const k = one<KeptKey & { login: string; rp: string }>(this.s, "SELECT id, login, alg, key, count, rp FROM keys WHERE id = ?", p.id); if (!k || (login && k.login !== login)) return null; try { const c = (JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p.clientData.replace(/-/g, "+").replace(/_/g, "/")), (x) => x.charCodeAt(0)))) as { challenge: string }).challenge, code = atob(c.replace(/-/g, "+").replace(/_/g, "/")), t = spent ? { login: spent === c ? "" : "nobody" } : await this.use("key_get", code, now); if (t.login && t.login !== k.login) return null; const r = await fits(p, k, c, this.at(k.rp)); if (r.copied) { this.did(k.login, "key_copied", k.id, now); return null; } this.s.run("UPDATE keys SET count = ?, used = ? WHERE id = ?", r.count, now, k.id); return { login: k.login, sure: r.sure }; } catch { return null; }
  }
  /** One touch: a passkey that also checked the person is both steps at once. */
  async passkey(p: Proof, w: Where, now: number, spent = ""): Promise<Open> { const net = [`net:${await digest(`net:${w.net}`)}`]; this.mayTry(net, now); const r = await this.byKey(p, now, "", spent); if (!r?.sure || this.row(r.login)["state"] !== "on") { this.wrong(net, now); throw new MailError("key_wrong"); } return this.start(r.login, w, now, false); }

  // ---- sessions
  private async start(login: string, w: Where, now: number, setup: boolean): Promise<Open> {
    const token = randomName(32), known = await this.isKnown(login, w), first = !one(this.s, "SELECT 1 FROM devices WHERE login = ?", login), device = known ? w.known : randomName(24), name = w.device.slice(0, 80), d = await digest(device), kept = await digest(token); this.s.tx(() => { this.s.run("INSERT INTO sessions (id, token, login, device, made, seen, setup, place) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", randomName(), kept, login, name, now, now, setup ? 1 : 0, w.place ?? ""); this.s.run("INSERT INTO devices (login, code, name, seen) VALUES (?, ?, ?, ?) ON CONFLICT (login, code) DO UPDATE SET seen = excluded.seen, name = excluded.name", login, d, name, now); });
    if (!known) this.did(login, "new_device", name, now, !first); return { token, device, login, fresh: !known, setup };
  }
  /** Who this is, or nothing. A session that rests thirty days ends, and every session ends after half a year. */
  async session(token: string, now: number, place = ""): Promise<Session | null> { const r = one(this.s, "SELECT s.*, l.careful, l.state, l.company, l.person FROM sessions s JOIN logins l ON l.id = s.login WHERE s.token = ?", await digest(token)); if (!r || r["state"] !== "on" || r["place"] !== place || (r["seen"] as number) < now - IDLE || (r["made"] as number) < now - LONGEST) return null; if ((r["seen"] as number) < now - 5 * MIN) this.s.run("UPDATE sessions SET seen = ? WHERE id = ?", now, r["id"]!); return { id: r["id"] as string, login: r["login"] as string, company: r["company"] as string, person: r["person"] as string, device: r["device"] as string, made: r["made"] as number, seen: r["seen"] as number, careful: (r["careful"] as number) > now, setup: r["setup"] === 1 }; }
  /** The devices this person has signed in on since then, by the digest of what each was given. */
  knownDevices(login: string, since: number): { code: string; name: string }[] { return this.s.all("SELECT code, name FROM devices WHERE login = ? AND seen >= ? ORDER BY seen DESC LIMIT 50", login, since); }
  sessions(login: string): { id: string; device: string; made: number; seen: number }[] { return this.s.all("SELECT id, device, made, seen FROM sessions WHERE login = ? ORDER BY seen DESC, id", login); }
  /** Signs one device out. With `empty` it also forgets the mail it kept for use without internet, the next time it reaches us. */
  end(login: string, id: string, empty = 0): void { if (empty) this.empties("login = ? AND id = ?", [login, id], empty); this.s.run("DELETE FROM sessions WHERE login = ? AND id = ?", login, id); }
  private empties(where: string, args: string[], now: number): void { this.s.run(`INSERT OR IGNORE INTO emptied (token, at) SELECT token, ? FROM sessions WHERE ${where}`, now, ...args); this.s.run("DELETE FROM emptied WHERE at < ?", now - LONGEST - 30 * 86_400_000); }
  /** Whether a device that is signed out was signed out by somebody on purpose. Only then it empties what it kept; a session that ran out keeps it until the same person is back. */
  async emptied(token: string): Promise<boolean> { return !!one(this.s, "SELECT 1 FROM emptied WHERE token = ?", await digest(token)); }
  /** Everywhere, at once. With `keep` this device stays in. The devices are forgotten too, so each must prove itself again. */
  endAll(login: string, now: number, keep = "", device = ""): number { this.empties("login = ? AND id != ?", [login, keep], now); const n = this.s.run("DELETE FROM sessions WHERE login = ? AND id != ?", login, keep); this.s.run("DELETE FROM devices WHERE login = ?", login); this.did(login, "signed_out_everywhere", device, now); return n; }

  // ---- once more, before something that matters
  async stepUp(s: Session, action: StepAction, how: Second | { password: string }, w: Where, now: number): Promise<void> { const l = this.row(s.login), keys = [`up:${s.id}`]; this.mayTry(keys, now); if (!("password" in how ? l["pass"] !== "" && passwordFits(how.password, l["pass"] as string) : await this.proves(s.login, how, w, now))) { this.wrong(keys, now); throw new MailError("code_wrong"); } this.right(keys); this.s.run("UPDATE sessions SET sure = ?, sure_for = ? WHERE id = ?", now + STEP_UP, action, s.id); }
  /** Each pass is for one action, once. While a login is being set up, or for a while after a recovery, its own rules hold. */
  private pass(s: Session, action: StepAction, now: number): void { if (s.setup && action === "way_add") return; need(!s.careful || !["export", "recovery_address", "way_remove", "case"].includes(action), "wait_after_recovery"); need(this.s.run("UPDATE sessions SET sure = 0, sure_for = '' WHERE id = ? AND sure > ? AND sure_for = ?", s.id, now, action), "prove_it_is_you", action); }
  /** For a big step outside the login itself, such as taking a full copy. */
  usePass(s: Session, action: StepAction, now: number): void { this.pass(s, action, now); }
  private checkPassword(p: string, l: Row): void { const w = this.o.rule(p, [l["name"] as string, l["person"] as string, this.o.app], this.hasSecond(l["id"] as string)); need(!w.length, "password_refused", w.join(",")); }
  setPassword(s: Session, password: string, now: number): void { this.checkPassword(password, this.row(s.login)); this.pass(s, "password_change", now); this.s.run("UPDATE logins SET pass = ? WHERE id = ?", keepPassword(password), s.login); this.s.run("DELETE FROM sessions WHERE login = ? AND id != ?", s.login, s.id); this.did(s.login, "password_changed", s.device, now); }
  /** A new authenticator app counts only once it has shown a right code. */
  startTotp(s: Session, now: number): { secret: string; link: string } { this.pass(s, "way_add", now); const secret = base32(crypto.getRandomValues(new Uint8Array(20))), l = this.row(s.login); this.s.run("UPDATE logins SET totp_new = ? WHERE id = ?", secret, s.login); return { secret, link: `otpauth://totp/${encodeURIComponent(this.o.app)}:${encodeURIComponent(l["name"] as string)}?secret=${secret}&issuer=${encodeURIComponent(this.o.app)}` }; }
  async finishTotp(s: Session, code: string, now: number): Promise<string[]> { const n = this.row(s.login)["totp_new"] as string, step = Math.floor(now / 30_000); need(n, "code_over"); let ok = false; for (const d of [0, -1, 1]) ok ||= same(await totp(n, step + d), code.replace(/\s/g, "")); need(ok, "code_wrong"); this.s.run("UPDATE logins SET totp = totp_new, totp_new = '', totp_step = ? WHERE id = ?", step, s.login); return this.added(s, now); }
  /** A passkey belongs to the web name it was made on, and is checked against that one alone. */ private at(host: string): string { return host ? `https://${host}` : this.o.site; }
  async startKey(s: Session, now: number, host = ""): Promise<{ challenge: string; rp: string; keys: string[]; user: string }> { this.pass(s, "way_add", now); return { ...await this.question(now, s.login, "create", host), user: s.login }; }
  async finishKey(s: Session, f: Fresh, name: string, now: number, host = ""): Promise<string[]> { let k: KeptKey; try { const c = (JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.clientData.replace(/-/g, "+").replace(/_/g, "/")), (x) => x.charCodeAt(0)))) as { challenge: string }).challenge, t = await this.use("key_create", atob(c.replace(/-/g, "+").replace(/_/g, "/")), now); need(t.login === s.login, "key_wrong"); k = await newKey(f, c, this.at(host)); } catch { throw new MailError("key_wrong"); } need(!one(this.s, "SELECT 1 FROM keys WHERE id = ?", k.id), "key_wrong"); need(this.ways(s.login).keys.length < 20, "too_many_ways"); this.s.run("INSERT INTO keys (id, login, name, alg, key, count, made, rp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", k.id, s.login, name.slice(0, 60) || s.device, k.alg, k.key, k.count, now, host); return this.added(s, now); }
  /** The first second step opens the mailbox and brings the backup codes, shown once. */
  private async added(s: Session, now: number): Promise<string[]> { this.s.run("UPDATE sessions SET setup = 0 WHERE login = ?", s.login); s.setup = false; this.did(s.login, "way_added", s.device, now); return this.ways(s.login).backups ? [] : this.freshCodes(s.login); }
  private async freshCodes(login: string): Promise<string[]> { const l = Array.from({ length: 10 }, () => readable(10)), d = await Promise.all(l.map((c) => digest(`${login}:${c}`))); this.s.tx(() => { this.s.run("DELETE FROM backups WHERE login = ?", login); for (const x of d) this.s.run("INSERT INTO backups (login, code) VALUES (?, ?)", login, x); }); return l.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`); }
  async newCodes(s: Session, now: number): Promise<string[]> { this.pass(s, "backup_codes", now); return this.freshCodes(s.login); }
  removeWay(s: Session, way: "totp" | { key: string }, now: number): void { const w = this.ways(s.login); need((w.totp ? 1 : 0) + w.keys.length > 1, "last_way"); this.pass(s, "way_remove", now); if (way === "totp") this.s.run("UPDATE logins SET totp = '' WHERE id = ?", s.login); else this.s.run("DELETE FROM keys WHERE login = ? AND id = ?", s.login, way.key); this.did(s.login, "way_removed", s.device, now); }
  setBack(s: Session, address: string, now: number): void { const a = plain(address); need(a && a !== this.row(s.login)["name"], "address_wrong", address); this.pass(s, "recovery_address", now); this.s.run("UPDATE logins SET back = ? WHERE id = ?", a, s.login); }

  // ---- getting back in
  /** Asks for a way back. A backup code opens it now; the address outside waits a day and still asks for the second step, because an email alone never opens a mailbox.
   * Every device is told and can stop it. The answer is the same whether the name exists or not. */
  async lost(name: string, how: { backup: string } | "address", w: Where, now: number): Promise<{ code: string; send: { to: string; code: string } | null; opens: number }> {
    const n = plain(name), l = one(this.s, "SELECT id, back FROM logins WHERE name = ? AND state = 'on'", n), net = await digest(`net:${w.net}`), keys = [`lost:${n}`, `lost:${n}:${net}`], by = how !== "address", id = l?.["id"] as string | undefined; this.mayTry(keys, now); this.wrong(keys, now);
    const ok = !!id && (by ? await this.proves(id, how, w, now) : !!l!["back"] && this.hasSecond(id)); if (by) need(ok, "code_wrong"); const opens = by ? now : now + RECOVERY_WAIT, code = ok ? await this.open(id!, by ? "backup" : "address", opens, w.device, now) : ""; return { code: by ? code : "", send: ok && !by ? { to: l!["back"] as string, code } : null, opens };
  }
  /** For somebody who lost every way: the company opens the login anew. One administrator waits three days, two different ones a day; nobody does it for themselves. */
  async reopen(login: string, by: string[], now: number): Promise<{ code: string; opens: number }> { const l = this.row(login), who = [...new Set(by)]; need(who.length && !who.includes(login) && !who.includes(l["person"] as string), "not_yourself"); const opens = now + (who.length > 1 ? RECOVERY_WAIT : COMPANY_WAIT); return { code: await this.open(login, "company", opens, who.join(", "), now), opens }; }
  private async open(login: string, way: string, opens: number, device: string, now: number): Promise<string> { const code = randomName(24), d = await digest(`back:${code}`); this.s.tx(() => { this.s.run("UPDATE recoveries SET state = 'over' WHERE login = ? AND state = 'open'", login); this.s.run("INSERT INTO recoveries (id, login, way, code, opens, ends, state) VALUES (?, ?, ?, ?, ?, ?, 'open')", randomName(), login, way, d, opens, opens + 3 * DAY); }); this.did(login, "recovery_asked", device, now); return code; }
  recovery(login: string): { way: string; opens: number } | null { return one(this.s, "SELECT way, opens FROM recoveries WHERE login = ? AND state = 'open'", login) ?? null; }
  /** Anyone signed in can stop it with one press. */
  stop(s: Session, now: number): boolean { const n = this.s.run("UPDATE recoveries SET state = 'stopped' WHERE login = ? AND state = 'open'", s.login); if (n) this.did(s.login, "recovery_stopped", s.device, now); return n > 0; }
  /** Finishes it with a new password. Every device is signed out, and for a day nothing big can be changed. The second step stays, except when the company opened the login anew. */
  async back(code: string, password: string, w: Where, now: number): Promise<{ next: "second"; ticket: string } | { next: "in"; open: Open }> {
    const d = await digest(`back:${code}`), r = one<{ id: string; login: string; way: string; opens: number }>(this.s, "SELECT id, login, way, opens FROM recoveries WHERE code = ? AND state = 'open' AND ends > ?", d, now); need(r, "code_over"); need(r!.opens <= now, "please_wait", String(r!.opens)); this.checkPassword(password, this.row(r!.login)); const kept = keepPassword(password);
    this.s.tx(() => { need(this.s.run("UPDATE recoveries SET state = 'done' WHERE id = ? AND state = 'open'", r!.id), "code_over"); this.s.run("UPDATE logins SET pass = ?, careful = ? WHERE id = ?", kept, now + CAREFUL, r!.login); this.s.run("DELETE FROM sessions WHERE login = ?", r!.login); this.s.run("DELETE FROM devices WHERE login = ?", r!.login); }); this.did(r!.login, "recovery_done", w.device, now);
    if (r!.way === "address") return { next: "second", ticket: await this.ticket("second", r!.login, "", now, TICKET) }; if (r!.way === "company") this.s.tx(() => { this.s.run("UPDATE logins SET totp = '', back = '' WHERE id = ?", r!.login); this.s.run("DELETE FROM keys WHERE login = ?", r!.login); this.s.run("DELETE FROM backups WHERE login = ?", r!.login); }); return { next: "in", open: await this.start(r!.login, w, now, !this.hasSecond(r!.login)) };
  }
  tidy(now: number): void { this.s.run("DELETE FROM tickets WHERE ends <= ?", now); this.s.run("DELETE FROM sessions WHERE seen < ? OR made < ?", now - IDLE, now - LONGEST); this.s.run("DELETE FROM tries WHERE at < ?", now - 2 * DAY); this.s.run("DELETE FROM recoveries WHERE ends < ?", now - 90 * DAY); this.s.run("DELETE FROM devices WHERE seen < ?", now - 400 * DAY); }
}
