/** Reads an old mailbox at another mail service, with the service's own language for mail programs (IMAP, RFC 3501 and 9051). It only ever looks: every folder is opened for reading,
 * nothing there is marked, moved or deleted. The line is always locked, and what the other side says is never trusted further than its size. */
import { base64, fromLatin, join, latin, utf8 } from "./bytes.js";
import { BRING_MOST, folderMarks, labelMarks, type Marks } from "./bring.js";
import { domainOf } from "./address.js";
import type { Dns } from "./dns.js";

/** A locked line to a machine out in the world. */
export interface Line { write(b: Uint8Array): Promise<void>; /** The next bytes, or null when the other side hung up. */ read(): Promise<Uint8Array | null>; end(): void }
export type Dial = (host: string) => Promise<Line>;
/** What went wrong, by its short name: login, line, server, words, folder. */
export class OldError extends Error { constructor(readonly why: "login" | "line" | "server" | "words" | "folder", readonly said = "") { super(`old_${why}`); } }
export interface OldFolder { /** Its name as the server writes it. */ raw: string; /** Its way, readable. */ way: string[]; use: string; count: number }
export interface OldMail { uid: number; size: number; raw: Uint8Array | null; marks: Marks }

/** Folder names travel in an old alphabet of their own (modified UTF-7). */
export function folderName(s: string): string { return s.replace(/&([^-]*)-/g, (_a, x: string) => { if (!x) return "&"; try { const b = Uint8Array.from(atob(x.replace(/,/g, "/") + "=".repeat((4 - x.length % 4) % 4)), (c) => c.charCodeAt(0)); let out = ""; for (let i = 0; i + 1 < b.length; i += 2) out += String.fromCharCode(b[i]! << 8 | b[i + 1]!); return out; } catch { return "?"; } }); }
export const quoted = (s: string): string => `"${s.replace(/[\\"]/g, "\\$&").replace(/[\r\n\0]/g, "")}"`;

type Word = string | Uint8Array | null | Word[];
/** Takes one answer apart: words, "words in quotes", (lists) and pieces of bytes that were announced by their length. */
export function wordsOf(parts: (string | Uint8Array)[]): Word[] {
  const root: Word[] = [], up: Word[][] = [root]; let p = 0, i = 0, n = 0; const here = (): Word[] => up[up.length - 1]!;
  while (p < parts.length) {
    const s = parts[p]!; if (typeof s !== "string") { here().push(s); p++; i = 0; continue; } if (i >= s.length) { p++; i = 0; continue; } if (++n > 2_000_000) throw new OldError("words"); const c = s[i]!;
    if (c === " ") i++; else if (c === "(") { if (up.length > 40) throw new OldError("words"); const l: Word[] = []; here().push(l); up.push(l); i++; } else if (c === ")") { if (up.length > 1) up.pop(); i++; }
    else if (c === '"') { let w = ""; i++; while (i < s.length && s[i] !== '"') { if (s[i] === "\\") i++; w += s[i++] ?? ""; } i++; here().push(w); }
    else { const from = i; let deep = 0; while (i < s.length && (deep > 0 || !/[ ()"]/.test(s[i]!))) { if (s[i] === "[") deep++; if (s[i] === "]") deep--; i++; } if (i === from) i++; const w = s.slice(from, i); here().push(/^nil$/i.test(w) ? null : w); }
  }
  return root;
}
const text = (w: Word | undefined): string => typeof w === "string" ? w : w instanceof Uint8Array ? new TextDecoder().decode(w) : "";

export class OldBox {
  private buf: Uint8Array = new Uint8Array(0); private at = 0; private n = 0; private can = new Set<string>(); private slash = "/"; private constructor(private line: Line) {}
  get gmail(): boolean { return this.can.has("X-GM-EXT-1"); }
  /** Opens the line and signs in. The password is said once, over the locked line, and kept nowhere here. */
  static async open(dial: Dial, host: string, user: string, password: string, /** Not a password but a word that lasts an hour (XOAUTH2). */ word = false): Promise<OldBox> {
    let line: Line; try { line = await dial(host); } catch (e) { throw e instanceof OldError ? e : new OldError("line", e instanceof Error ? e.message : ""); } const b = new OldBox(line);
    try { const hi = wordsOf(await b.answer()); if (!/^(ok|preauth)$/i.test(text(hi[1]))) throw new OldError("server", hi.slice(2).map(text).join(" ")); await b.abilities();
      if (/^ok$/i.test(text(hi[1]))) { const plain = /^[\x20-\x7e]*$/.test(user + password), r = word ? await b.said("XOAUTH2", `user=${user}\x01auth=Bearer ${password}\x01\x01`) : b.can.has("AUTH=PLAIN") && (!plain || b.can.has("LOGINDISABLED") || b.can.has("SASL-IR")) ? await b.plainly(user, password) : await b.ask(`LOGIN ${quoted(user)} ${quoted(password)}`, true); if (r.how !== "OK") throw new OldError("login", r.said); await b.abilities(); }
      return b; } catch (e) { b.end(); throw e; }
  }
  end(): void { void this.line.write(utf8("z LOGOUT\r\n")).catch(() => undefined).finally(() => { this.line.end(); }); }
  private plainly(user: string, password: string): Promise<{ how: string; said: string }> { return this.said("PLAIN", `\0${user}\0${password}`); }
  private async said(way: string, what: string): Promise<{ how: string; said: string }> { const key = latin(utf8(base64(utf8(what)))).replace(/\s/g, ""), tag = `a${++this.n}`; if (this.can.has("SASL-IR")) return this.wait(tag, `${tag} AUTHENTICATE ${way} ${key}`); await this.line.write(utf8(`${tag} AUTHENTICATE ${way}\r\n`)); const first = await this.answer(); if (!String(first[0]).startsWith("+")) { const w = wordsOf(first); return { how: text(w[1]).toUpperCase(), said: w.slice(2).map(text).join(" ") }; } return this.wait(tag, key); }
  private async abilities(): Promise<void> { const l: string[] = []; await this.ask("CAPABILITY", false, (w) => { if (/^capability$/i.test(text(w[1]))) l.push(...w.slice(2).map(text)); }); if (l.length) this.can = new Set(l.map((x) => x.toUpperCase())); }

  private async more(): Promise<void> { let b: Uint8Array | null; try { b = await this.line.read(); } catch (e) { throw new OldError("line", e instanceof Error ? e.message : ""); } if (!b) throw new OldError("line", "hung_up"); this.buf = this.at < this.buf.length ? join([this.buf.subarray(this.at), b]) : b; this.at = 0; }
  private async row(): Promise<string> { for (let from = this.at;;) { const i = this.buf.indexOf(10, from); if (i >= 0) { const s = latin(this.buf, this.at, i > this.at && this.buf[i - 1] === 13 ? i - 1 : i); this.at = i + 1; return s; } if (this.buf.length - this.at > 4_000_000) throw new OldError("words", "too_long"); const had = this.buf.length - this.at; await this.more(); from = had; } }
  private async bytes(n: number, keep: boolean): Promise<Uint8Array> { const parts: Uint8Array[] = []; let left = n; while (left > 0) { if (this.at >= this.buf.length) await this.more(); const b = this.buf.subarray(this.at, this.at + left); this.at += b.length; left -= b.length; if (keep) parts.push(b); } return keep ? parts.length === 1 ? parts[0]!.slice() : join(parts) : new Uint8Array(0); }
  /** One whole answer: its lines, and the pieces of bytes between them. A piece larger than an email can be is read past, never held. */
  private async answer(): Promise<(string | Uint8Array)[]> { const out: (string | Uint8Array)[] = []; let all = 0; for (;;) { const s = await this.row(), m = /\{(\d{1,12})\+?\}$/.exec(s); if (!m) { out.push(s); return out; } const n = Number(m[1]); all += n; if (n > 4 * BRING_MOST) throw new OldError("words", "too_large"); out.push(s.slice(0, m.index), await this.bytes(n, all <= BRING_MOST + 1_000_000)); } }
  private async wait(tag: string, line: string, on?: (w: Word[]) => void | Promise<void>): Promise<{ how: string; said: string }> {
    try { await this.line.write(utf8(line + "\r\n")); } catch (e) { throw new OldError("line", e instanceof Error ? e.message : ""); }
    for (;;) { const a = await this.answer(), first = String(a[0]); if (first.startsWith("+")) { if (line.startsWith(tag)) await this.line.write(utf8("\r\n")); continue; } if (first.startsWith(`${tag} `)) { const w = wordsOf(a.map((x) => x)); return { how: text(w[1]).toUpperCase(), said: w.slice(2).map(text).join(" ").slice(0, 300) }; } if (/^\* bye\b/i.test(first)) throw new OldError("line", first.slice(6, 200)); if (on) await on(wordsOf(a)); }
  }
  private async ask(what: string, quiet = false, on?: (w: Word[]) => void | Promise<void>): Promise<{ how: string; said: string }> { const tag = `a${++this.n}`, r = await this.wait(tag, `${tag} ${what}`, on); if (r.how !== "OK" && !quiet) throw new OldError("server", r.said); return r; }

  /** The folders with how many emails lie in each. At Gmail every email lies in "All Mail" once, with its labels, so the label folders are left out. */
  async folders(): Promise<OldFolder[]> {
    const l: OldFolder[] = []; await this.ask(`LIST "" "*"`, false, (w) => { if (!/^list$/i.test(text(w[1])) || l.length >= 2000) return; const marks = (Array.isArray(w[2]) ? w[2] : []).map(text), low = marks.map((x) => x.toLowerCase()), raw = text(w[4]); if (!raw || low.includes("\\noselect") || low.includes("\\nonexistent")) return; const s = text(w[3]); if (s) this.slash = s; l.push({ raw, way: (s ? raw.split(s) : [raw]).map(folderName), use: marks.find((x) => /^\\(all|archive|drafts|flagged|junk|sent|trash|important)$/i.test(x)) ?? "", count: 0 }); });
    const whole = this.gmail && l.some((f) => /^\\all$/i.test(f.use)), keep = whole ? l.filter((f) => /^\\(all|junk|trash)$/i.test(f.use)) : l.filter((f) => !/^\\(all|flagged|important)$/i.test(f.use));
    for (const f of keep) await this.ask(`STATUS ${quoted(f.raw)} (MESSAGES)`, true, (w) => { if (/^status$/i.test(text(w[1])) && Array.isArray(w[3])) { const i = w[3].map((x) => text(x).toUpperCase()).indexOf("MESSAGES"); if (i >= 0) f.count = Number(text(w[3][i + 1])) || 0; } }); return keep;
  }
  /** The emails of one folder after a number, oldest first. `on` gets one at a time; an email larger than an email can be comes without its bytes. Says how far it came and whether that was all. */
  async read(folder: { raw: string; way: string[]; use: string }, from: number, same: number, on: (m: OldMail, valid: number) => Promise<boolean>): Promise<{ last: number; valid: number; over: boolean }> {
    let valid = 0; const r = await this.ask(`EXAMINE ${quoted(folder.raw)}`, true, (w) => { const s = w.map(text).join(" "), m = /\[UIDVALIDITY (\d+)\]/i.exec(s); if (m) valid = Number(m[1]); }); if (r.how !== "OK") throw new OldError("folder", r.said); let last = same && valid !== same ? 0 : from;
    const uids: number[] = []; await this.ask(`UID SEARCH UID ${last + 1}:*`, false, (w) => { if (/^search$/i.test(text(w[1]))) for (const x of w.slice(2)) { const n = Number(text(x)); if (n > last) uids.push(n); } }); uids.sort((a, b) => a - b); const base = folderMarks(folder.way, folder.use);
    for (let i = 0; i < uids.length;) {
      const some = uids.slice(i, i + 50), info = new Map<number, { size: number; flags: string[]; labels: string[] }>(); await this.ask(`UID FETCH ${some.join(",")} (UID FLAGS RFC822.SIZE${this.gmail ? " X-GM-LABELS" : ""})`, false, (w) => { const f = fields(w); if (f) info.set(f.uid, { size: f.size, flags: f.flags, labels: f.labels }); });
      for (const uid of some) {
        const x = info.get(uid); if (x) { const read = x.flags.some((f) => /^\\seen$/i.test(f)), star = x.flags.some((f) => /^\\flagged$/i.test(f)), gone = x.flags.some((f) => /^\\deleted$/i.test(f)), g = this.gmail && /^\\all$/i.test(folder.use) ? labelMarks(x.labels, read) : base, marks = { ...g, labels: [...g.labels], read, star: star || g.star }; let raw: Uint8Array | null = null;
          if (!gone) { if (x.size <= BRING_MOST) await this.ask(`UID FETCH ${uid} (UID BODY.PEEK[])`, false, (w) => { const f = fields(w); if (f?.uid === uid && f.body) raw = f.body; }); if (!await on({ uid, size: x.size, raw, marks }, valid)) return { last: uid, valid, over: false }; } }
        last = uid;
      } i += some.length;
    } return { last, valid, over: true };
  }
}
function fields(w: Word[]): { uid: number; size: number; flags: string[]; labels: string[]; body: Uint8Array | null } | null {
  if (!/^fetch$/i.test(text(w[2])) || !Array.isArray(w[3])) return null; const l = w[3], out = { uid: 0, size: 0, flags: [] as string[], labels: [] as string[], body: null as Uint8Array | null };
  for (let i = 0; i + 1 < l.length; i += 2) { const k = text(l[i]).toUpperCase(), v = l[i + 1]; if (k === "UID") out.uid = Number(text(v)); else if (k === "RFC822.SIZE") out.size = Number(text(v)); else if (k === "FLAGS" && Array.isArray(v)) out.flags = v.map(text); else if (k === "X-GM-LABELS" && Array.isArray(v)) out.labels = v.map((x) => folderName(text(x))); else if (k.startsWith("BODY[")) out.body = v instanceof Uint8Array ? v : typeof v === "string" ? fromLatin(v) : null; } return out;
}

/** The machines of the services most people come from, by the domain of the address or by where its mail arrives. */
const KNOWN: [RegExp, string][] = [[/^(gmail|googlemail)\.com$/, "imap.gmail.com"], [/^(yahoo|ymail|rocketmail)\./, "imap.mail.yahoo.com"], [/^aol\.com$/, "imap.aol.com"], [/^(icloud|me|mac)\.com$/, "imap.mail.me.com"], [/^zoho(mail)?\.(com|eu|in)$/, "imap.zoho.com"], [/^fastmail\.(com|fm)$/, "imap.fastmail.com"], [/^gmx\.(net|de|at|ch)$/, "imap.gmx.net"], [/^gmx\.com$/, "imap.gmx.com"], [/^web\.de$/, "imap.web.de"], [/^yandex\./, "imap.yandex.com"], [/^orange\.fr$/, "imap.orange.fr"]];
const LEADS: [RegExp, string][] = [[/(^|\.)(google|googlemail)\.com$/, "imap.gmail.com"], [/\.yahoodns\.net$/, "imap.mail.yahoo.com"], [/\.icloud\.com$/, "imap.mail.me.com"], [/\.zoho\.(com|eu|in)$/, "imap.zoho.com"], [/\.messagingengine\.com$/, "imap.fastmail.com"], [/\.secureserver\.net$/, "imap.secureserver.net"], [/\.(kundenserver\.de|ionos\.\w+)$/, "imap.ionos.com"], [/\.ovh\.net$/, "ssl0.ovh.net"], [/\.titan\.email$/, "imap.titan.email"], [/\.privateemail\.com$/, "mail.privateemail.com"]];
const MICROSOFT = /^(outlook|hotmail|live|msn)\.|(^|\.)(outlook\.com|office365\.com)$/;
/** Where the old mailbox can be read: the places to try, best first. "microsoft": that service lets nobody in with a password. */
export async function oldHosts(address: string, dns: Pick<Dns, "mx">): Promise<string[] | "microsoft"> {
  const d = domainOf(address); if (MICROSOFT.test(d)) return "microsoft"; const k = KNOWN.find(([r]) => r.test(d)); if (k) return [k[1]]; let mx: string[] = []; try { mx = (await dns.mx(d)).sort((a, b) => a.order - b.order).map((m) => m.host.toLowerCase().replace(/\.$/, "")); } catch { /* the usual names are tried */ }
  for (const m of mx) { if (/\.(protection\.outlook|outlook)\.com$/.test(m)) return "microsoft"; const l = LEADS.find(([r]) => r.test(m)); if (l) return [l[1]]; } return [...new Set([`imap.${d}`, `mail.${d}`, ...mx.filter((m) => m.endsWith(`.${d}`)).slice(0, 1)])];
}
