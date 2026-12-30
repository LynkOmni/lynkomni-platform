/** Our own small mail server: it takes email for customers whose domain stays with another provider, and it is what we move to if we
 * ever leave Cloudflare. It speaks plain SMTP (RFC 5321) and says "accepted" only after the email is safely kept. */
import { createServer, type Server, type Socket } from "node:net";
import { TLSSocket, createSecureContext } from "node:tls";
import { addTop, NO_PROOF, type Proof } from "../../src/parcel.js";
import { fromLatin, join, latin } from "../../src/bytes.js";
import { isAddress } from "../../src/address.js";
import { mailDate } from "../../src/build.js";
import type { PostRoom } from "../../src/post.js";

export interface Caller { ip: string; helo: string; tls: boolean; from: string }
export interface SmtpOptions {
  name: string; post: PostRoom; tls?: { key: string; cert: string }; proof?: (c: Caller, raw: Uint8Array) => Promise<Proof>; accepted?: (at: number) => Promise<void> | void; now?: () => number;
  maxPeople?: number; maxLines?: number; maxFaults?: number; maxCalls?: number; maxCallsEach?: number; idle?: number; perCall?: number;
}
const CR = 13, LF = 10, DOT = 46, LINE = new Uint8Array([13, 10]);
/** The end of an email is one exact line: CRLF, a dot, CRLF. A dot between other line ends is how two servers are tricked into reading
 * one email as two, so such an email is refused. */
export function endOf(b: Uint8Array, from: number): number { for (let i = b.indexOf(DOT, from); i >= 0; i = b.indexOf(DOT, i + 1)) if (b[i - 2] === CR && b[i - 1] === LF && b[i + 1] === CR && b[i + 2] === LF) return i; return -1; }
export function tricky(b: Uint8Array): boolean {
  for (let i = b.indexOf(DOT); i >= 0; i = b.indexOf(DOT, i + 1)) { const before = b[i - 1], after = b[i + 1]; if ((before === LF || before === CR) && (after === LF || after === CR) && !(b[i - 2] === CR && before === LF && after === CR && b[i + 2] === LF)) return true; }
  return false;
}
/** A line that begins with a dot was sent with two. */
export function undot(b: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = []; let from = 0;
  if (b[0] === DOT) from = 1;
  for (let i = b.indexOf(LF); i >= 0; i = b.indexOf(LF, i + 1)) if (b[i - 1] === CR && b[i + 1] === DOT) { parts.push(b.subarray(from, i + 1)); from = i + 2; }
  if (!parts.length) return b.subarray(from);
  parts.push(b.subarray(from)); return join(parts);
}

class Call {
  private buf: Uint8Array = new Uint8Array(0); private kept: Uint8Array[] = []; private coming: Uint8Array[] = []; private got = 0; private tail: Uint8Array = LINE; private busy = false; private over = false; private reading = false;
  /** When it began, when it last said something, and whether anybody here was wanted. */ readonly since = Date.now(); heard = Date.now(); useful = false; private helo = ""; private from: string | null = null; private to: string[] = []; private faults = 0; private mails = 0; private tls = false;
  constructor(private s: Socket, private o: SmtpOptions & { /** An email from there was taken. */ known?: (ip: string) => void }, private ip: string, private closing: () => boolean) { this.hook(s); this.say(220, `${o.name} ready`); }
  private hook(s: Socket): void { s.setTimeout(this.o.idle ?? 300_000); s.on("data", (b) => { this.take(b); }); s.on("error", () => { this.end(); }); s.on("timeout", () => { this.say(421, "4.4.2 You were quiet for too long"); this.end(); }); s.on("close", () => { this.over = true; }); }
  /** Makes room for somebody else. */ away(): void { this.say(421, "4.3.2 Too busy, please come back in a few minutes"); this.end(); }
  private say(code: number, text: string | string[]): void { if (this.over || this.s.destroyed) return; const l = [text].flat(); this.s.write(l.map((t, i) => `${code}${i < l.length - 1 ? "-" : " "}${t}\r\n`).join("")); }
  /** Says goodbye and lets go. Whoever doesn't hang up loses the line two seconds later: a line that nobody reads from any more would stay open for ever. */ end(): void { if (!this.over) { this.over = true; const s = this.s; s.resume(); s.end(); setTimeout(() => { s.destroy(); }, 2000); } }
  private take(b: Uint8Array): void {
    if (this.over) return; this.heard = Date.now();
    if (this.reading) this.coming.push(b);
    else { this.buf = this.buf.length ? join([this.buf, b]) : b; if (this.buf.length > 1_000_000) { this.say(421, "4.5.2 Too much at once"); this.end(); return; } }
    void this.pump();
  }
  private async pump(): Promise<void> {
    if (this.busy) return; this.busy = true; this.s.pause();
    try {
      while (!this.over) {
        if (this.reading) { if (!(await this.body())) break; continue; }
        const e = this.buf.indexOf(LF); if (e < 0) { if (this.buf.length > 4096) { this.say(500, "5.5.2 Line too long"); this.end(); } break; }
        const line = latin(this.buf, 0, e).replace(/\r$/, ""); this.buf = this.buf.subarray(e + 1); if (line.length > 4096) { this.fault(500, "5.5.2 Line too long"); continue; } await this.line(line);
      }
    } catch { this.say(451, "4.3.0 Please try again in a few minutes"); this.end(); }
    this.busy = false; if (!this.over) this.s.resume();
  }
  private fault(code: number, text: string): void { this.say(code, text); if (++this.faults >= (this.o.maxFaults ?? 10)) { this.say(421, "4.7.0 Too many mistakes"); this.end(); } }
  private fresh(): void { this.from = null; this.to = []; }
  private async line(l: string): Promise<void> {
    const [, verb = "", rest = ""] = /^([A-Za-z]{4,8})(?:\s+(.*))?$/s.exec(l.trimEnd()) ?? [], v = verb.toUpperCase();
    if (this.closing() && v !== "QUIT") { this.say(421, "4.3.2 Closing for a moment, please come back"); this.end(); return; }
    switch (v) {
      case "EHLO": case "HELO": {
        if (!/^[\x21-\x7e]{1,255}$/.test(rest.trim())) { this.fault(501, "5.5.4 Your name is missing"); return; } this.helo = rest.trim(); this.fresh();
        if (v === "HELO") this.say(250, this.o.name); else this.say(250, [this.o.name, "PIPELINING", `SIZE ${this.o.post.largest}`, "8BITMIME", "SMTPUTF8", "ENHANCEDSTATUSCODES", ...(this.o.tls && !this.tls ? ["STARTTLS"] : [])]); return;
      }
      case "STARTTLS": {
        if (!this.o.tls || this.tls) { this.fault(503, "5.5.1 Not now"); return; } this.say(220, "2.0.0 Ready"); this.buf = new Uint8Array(0);            // what was sent before the lock is thrown away
        this.s.removeAllListeners("data"); this.s.removeAllListeners("error"); this.s.removeAllListeners("timeout"); this.s.removeAllListeners("close");
        const t = new TLSSocket(this.s, { isServer: true, secureContext: createSecureContext(this.o.tls) }) as unknown as Socket; this.s.on("error", () => { this.end(); }); this.s = t; this.tls = true; this.helo = ""; this.fresh(); this.hook(t); return;
      }
      case "MAIL": {
        if (!this.helo) { this.fault(503, "5.5.1 Say hello first"); return; } if (this.from !== null) { this.fault(503, "5.5.1 One email at a time"); return; }
        const m = /^FROM:\s*<([^<>]*)>(.*)$/i.exec(rest), size = Number(/\sSIZE=(\d+)/i.exec(m?.[2] ?? "")?.[1] ?? 0); if (!m || (m[1] && !isAddress(wide(m[1])))) { this.fault(501, "5.1.7 That address is not written correctly"); return; }
        if (size > this.o.post.largest) { this.say(552, "5.3.4 This email is too large. Please send the files as a link"); return; } if (this.mails >= (this.o.perCall ?? 200)) { this.say(421, "4.7.0 Please call again"); this.end(); return; }
        this.from = wide(m[1]!); this.say(250, "2.1.0 OK"); return;
      }
      case "RCPT": {
        if (this.from === null) { this.fault(503, "5.5.1 Say who it is from first"); return; } const m = /^TO:\s*<(?:@[^:<>]*:)?([^<>]+)>/i.exec(rest), a = m ? wide(m[1]!) : "";
        if (!a || !isAddress(a)) { this.fault(501, "5.1.3 That address is not written correctly"); return; } if (this.to.length >= (this.o.maxPeople ?? 100)) { this.say(452, "4.5.3 Too many people, send the rest again"); return; }
        if (!(await this.o.post.knows(a))) { this.fault(550, "5.1.1 There is no such address here"); return; } this.useful = true; this.to.push(a); this.say(250, "2.1.5 OK"); return;
      }
      case "DATA": if (!this.to.length) { this.fault(503, "5.5.1 Say who it is for first"); return; } this.say(354, "Go ahead, end with a line that holds only a dot"); this.reading = true; this.kept = []; this.got = 0; this.tail = LINE; this.coming = [this.buf]; this.buf = new Uint8Array(0); return;
      case "RSET": this.fresh(); this.say(250, "2.0.0 OK"); return;
      case "NOOP": this.say(250, "2.0.0 OK"); return;
      case "VRFY": this.say(252, "2.1.5 Send it and see"); return;
      case "QUIT": this.say(221, "2.0.0 Goodbye"); this.end(); return;
      default: this.fault(v === "AUTH" || v === "EXPN" || v === "BDAT" || v === "HELP" ? 502 : 500, "5.5.1 I don't know that word");
    }
  }
  /** Reads on until the end line. True when a whole email was read (or refused) and the talk goes on. */
  private async body(): Promise<boolean> {
    let all: Uint8Array | null = null; const most = this.o.post.largest;
    while (!all && this.coming.length) {
      const b = this.coming.shift()!, probe = join([this.tail, b]), e = endOf(probe, 0), used = e < 0 ? b.length : e + 3 - this.tail.length;
      this.got += used; if (this.got > most + 3) this.kept = []; else this.kept.push(b.subarray(0, used));      // too large: the rest is heard but not kept
      if (e < 0) this.tail = probe.slice(-4); else { all = join(this.kept); this.buf = join([b.subarray(used), ...this.coming]); this.coming = []; }
    }
    if (!all) return false;
    this.kept = []; this.reading = false; const from = this.from!, to = this.to; this.fresh(); this.mails++;
    if (this.got > most + 3) { this.say(552, "5.3.4 This email is too large. Please send the files as a link"); return true; }
    const data = all.subarray(0, all.length - 3); if (tricky(join([LINE, all]))) { this.fault(550, "5.6.0 This email ends its lines in a way we can't trust"); return true; }
    const at = (this.o.now ?? Date.now)(), body = undot(data), c: Caller = { ip: this.ip, helo: this.helo, tls: this.tls, from }, proof: Proof = { ...(this.o.proof ? await this.o.proof(c, body) : { ...NO_PROOF, ip: this.ip }), locked: this.tls };
    const raw = addTop(body, [`Received: from ${this.helo} ([${this.ip}]) by ${this.o.name} with ESMTP${this.tls ? "S" : ""}; ${mailDate(at)}`]), r = await this.o.post.receive({ from, to, raw, proof, at });
    if (r.ok) { this.o.known?.(this.ip); this.say(250, `2.0.0 Kept as ${r.family}`); await this.o.accepted?.(at); } else this.say(r.code, `${r.code < 500 ? "4.3.0" : r.code === 552 ? "5.3.4" : r.code === 550 ? "5.1.1" : "5.4.6"} ${r.text}`);
    return true;
  }
}
/** Addresses in other alphabets travel as UTF-8 bytes. */
const wide = (s: string): string => /[\x80-\xff]/.test(s) ? new TextDecoder().decode(fromLatin(s)) : s;

export class SmtpServer {
  private server: Server; private calls = new Map<Call, string>(); private stopping = false;
  constructor(private o: SmtpOptions) {
    this.server = createServer({ pauseOnConnect: false }, (s) => {
      const ip = (s.remoteAddress ?? "").replace(/^::ffff:/, ""), same = this.from.get(ip) ?? 0, most = o.maxCalls ?? 1000, friend = this.friends.has(ip), each = friend || this.calls.size < most / 2 ? o.maxCallsEach ?? 50 : Math.min(5, o.maxCallsEach ?? 50);
      if (this.stopping || same >= each || this.calls.size >= most && !this.room(friend)) { s.on("error", () => undefined); s.resume(); s.end("421 4.7.0 Too busy, please try again in a few minutes\r\n"); setTimeout(() => { s.destroy(); }, 2000); return; }
      s.setNoDelay(true); const c = new Call(s, { ...o, known: (x) => { this.friends.delete(x); this.friends.add(x); if (this.friends.size > 100_000) this.friends.delete(this.friends.values().next().value!); } }, ip, () => this.stopping); this.calls.set(c, ip); this.from.set(ip, same + 1); s.on("close", () => { this.drop(c, ip); });
    });
  }
  /** Those who brought an email that was wanted. In a crowd they come first. */ private friends = new Set<string>(); private from = new Map<string, number>();
  private drop(c: Call, ip: string): void { if (!this.calls.delete(c)) return; const n = (this.from.get(ip) ?? 1) - 1; if (n) this.from.set(ip, n); else this.from.delete(ip); }
  /** All lines are taken. Whoever only holds one, without having named anybody who lives here, gives it back: the one that has done nothing for the longest. A stranger waits until somebody had three seconds; a friend doesn't. */
  private room(friend: boolean): boolean {
    let worst: Call | null = null, ip = ""; const now = Date.now(); for (const [c, x] of this.calls) { if (c.useful && now - c.heard < 60_000 || this.friends.has(x) && now - c.heard < 60_000) continue; if (!friend && now - c.since < 3000) continue; if (!worst || c.since < worst.since) { worst = c; ip = x; } }
    if (!worst) return false; this.drop(worst, ip); worst.away(); return true;
  }
  listen(port = 0, host = "127.0.0.1"): Promise<number> { return new Promise((ok, bad) => { this.server.on("error", bad).listen(port, host, 4096, () => { ok(this.server.address().port); }); }); }
  /** Stops taking new calls and lets the open ones finish the email they are in. */
  async stop(wait = 5000): Promise<void> { this.stopping = true; const closed = new Promise<void>((r) => { this.server.close(() => { r(); }); }), end = Date.now() + wait; while (this.calls.size && Date.now() < end) await new Promise((r) => { setTimeout(r, 20); }); for (const c of this.calls.keys()) c.end(); await Promise.race([closed, new Promise((r) => { setTimeout(r, 500); })]); }
}
