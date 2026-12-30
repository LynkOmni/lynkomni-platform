/** Carries email to other servers with plain SMTP (RFC 5321): finds the right machine, locks the line when the other side can, and brings
 * back an honest answer for every single person. */
import { connect as call, type Socket } from "node:net";
import { connect as lock } from "node:tls";
import { resolve4, resolve6, resolveCname, resolveMx, resolveNs, resolveTxt } from "node:dns/promises";
import { fromLatin, join, latin, utf8 } from "../../src/bytes.js";
import { NotNow, inside, type Dns } from "../../src/dns.js";
import type { Answer, Load } from "../../src/outbox.js";
import type { Carrier } from "../../src/office.js"; import { isPromised } from "../../src/sts.js";

const asked = async <T>(name: string, f: () => Promise<T[]>): Promise<T[]> => { try { return await f(); } catch (e) { if (["ENOTFOUND", "ENODATA", "NXDOMAIN"].includes((e as { code?: string }).code ?? "")) return []; throw new NotNow(name); } };
export const realDns: Dns = { ns: (n) => asked(n, () => resolveNs(n)), cname: (n) => asked(n, () => resolveCname(n)), txt: (n) => asked(n, async () => (await resolveTxt(n)).map((p) => p.join(""))), a: (n) => asked(n, () => resolve4(n)), aaaa: (n) => asked(n, () => resolve6(n)), mx: (n) => asked(n, async () => (await resolveMx(n)).map((m) => ({ host: m.exchange.toLowerCase(), order: m.priority }))) };

interface Said { code: number; words: string }
class Cut extends Error {}
/** One talk with one server. Every answer is waited for, and never for ever. */
class Talk {
  private buf = ""; private wait: ((s: Said | Error) => void) | null = null; private ready: Said[] = []; private over: Error | null = null; private lines: string[] = [];
  constructor(private s: Socket, private quiet: number) { this.hook(); }
  private hook(): void { this.s.setTimeout(this.quiet); this.s.on("data", (b) => { this.take(latin(b)); }); this.s.on("error", (e) => { this.stop(new Cut(e.message)); }); this.s.on("timeout", () => { this.stop(new Cut("too_quiet")); }); this.s.on("close", () => { this.stop(new Cut("line_cut")); }); }
  private stop(e: Error): void { this.over ??= e; const w = this.wait; this.wait = null; w?.(this.over); }
  private take(t: string): void {
    this.buf += t; if (this.buf.length > 200_000) { this.stop(new Cut("talks_too_much")); return; }
    for (let i = this.buf.indexOf("\n"); i >= 0; i = this.buf.indexOf("\n")) {
      const l = this.buf.slice(0, i).replace(/\r$/, ""); this.buf = this.buf.slice(i + 1); const m = /^(\d{3})([ -]?)(.*)$/.exec(l); if (!m) { this.stop(new Cut("strange_words")); return; }
      this.lines.push(m[3]!); if (m[2] === "-") continue; const said = { code: Number(m[1]), words: new TextDecoder().decode(fromLatin(this.lines.join(" "))) }; this.lines = []; const w = this.wait; this.wait = null; if (w) w(said); else this.ready.push(said);
    }
  }
  hear(): Promise<Said> { const r = this.ready.shift(); if (r) return Promise.resolve(r); if (this.over) return Promise.reject(this.over); return new Promise((ok, bad) => { this.wait = (x) => { if (x instanceof Error) bad(x); else ok(x); }; }); }
  async ask(line: string): Promise<Said> { if (!this.over) this.s.write(utf8(line + "\r\n")); return this.hear(); }
  async pour(b: Uint8Array): Promise<void> { for (let i = 0; i < b.length && !this.over; i += 65_536) if (!this.s.write(b.subarray(i, i + 65_536))) await new Promise<void>((r) => { const go = (): void => { r(); }; this.s.once("drain", go); this.s.once("close", go); }); }
  /** From here on nobody on the way can listen. Words sent before the lock are thrown away. */
  async lock(host: string, sure: boolean): Promise<void> {
    for (const e of ["data", "error", "timeout", "close"]) this.s.removeAllListeners(e); this.buf = ""; this.ready = []; this.lines = [];
    const t = lock({ socket: this.s, ...(/^[\d.:]+$/.test(host) ? {} : { servername: host }), rejectUnauthorized: sure }); await new Promise<void>((ok, bad) => { t.setTimeout(this.quiet); t.on("secure" + "Connect" as "connect", () => { ok(); }); t.on("error", (e) => { bad(new Cut(e.message)); }); t.on("timeout", () => { bad(new Cut("too_quiet")); }); t.on("close", () => { bad(new Cut("line_cut")); }); });
    t.removeAllListeners("error"); t.removeAllListeners("close"); t.removeAllListeners("timeout"); this.s = t; this.hook();
  }
  end(): void { this.over ??= new Cut("done"); this.s.on("error", () => undefined); this.s.end("QUIT\r\n"); const s = this.s; setTimeout(() => { s.destroy(); }, 2000).unref(); }
}
/** Every line that begins with a dot gets a second one, and every line ends the one right way. */
export function dotted(raw: Uint8Array): Uint8Array {
  const out: Uint8Array[] = []; let from = 0; const CRLF = new Uint8Array([13, 10]), DOT = new Uint8Array([46]);
  for (let i = 0; i <= raw.length; i++) {
    const c = raw[i]; if (i < raw.length && c !== 10 && !(c === 13 && raw[i + 1] !== 10)) continue; if (i === raw.length && from === i) break;
    if (raw[from] === 46) out.push(DOT); out.push(raw.subarray(from, c === 10 && raw[i - 1] === 13 && i > from ? i - 1 : i), CRLF); from = i + 1;
  }
  return join([...out, utf8(".\r\n")]);
}
export interface CarrierOptions { name: string; dns: Dns; port?: number; /** Only for tests on one machine: lets the carrier call an address that is not out in the world. */ home?: boolean; quiet?: number; mustLock?: (domain: string) => boolean; /** The machines a domain promised its email goes to, over a locked line only (sts.ts), or null. */ promised?: (domain: string) => Promise<string[] | null> }
const kind = (code: number): Answer["how"] => code >= 200 && code < 300 ? "there" : code >= 500 ? "never" : "later";

export class SmtpCarrier implements Carrier {
  readonly locks = true;
  constructor(private o: CarrierOptions) {}
  /** The machines that take mail for a domain, best first. */
  private async machines(domain: string): Promise<{ host: string; ip: string }[] | "nobody" | "unreachable"> {
    const mx = await this.o.dns.mx(domain); if (mx.length === 1 && (mx[0]!.host === "." || mx[0]!.host === "")) return "nobody";
    const hosts = mx.length ? [...mx].sort((a, b) => a.order - b.order).map((m) => m.host.replace(/\.$/, "")) : [domain], out: { host: string; ip: string }[] = []; let some = false;
    for (const host of hosts.slice(0, 10)) for (const ip of [...await this.o.dns.a(host), ...await this.o.dns.aaaa(host)]) { some = true; if (this.o.home || !inside(ip)) out.push({ host, ip }); }
    return out.length ? out.slice(0, 8) : some ? "unreachable" : mx.length ? "unreachable" : "nobody";
  }
  async carry(l: Load, raw: Uint8Array): Promise<Answer[]> {
    const all = (how: Answer["how"], code: number, words: string): Answer[] => l.to.map((address) => ({ address, how, code, words }));
    const vow = (await this.o.promised?.(l.domain)) ?? null; let m = await this.machines(l.domain); if (vow && Array.isArray(m)) { m = m.filter((x) => isPromised(x.host, vow)); if (!m.length) return all("later", 450, "not_the_promised_machine"); } if (m === "nobody") return all("never", 556, "This domain takes no email"); if (m === "unreachable") return all("later", 0, "no_way_there");
    let last = all("later", 0, "no_way_there"); const body = dotted(raw), done = new Map<string, Answer>();
    for (const x of m) {
      const left = l.to.filter((a) => !done.has(a)); if (!left.length) break;
      let r: { said: Answer[]; next: boolean }; try { r = await this.talk(x, l, left, raw, body, false, !!vow); } catch (e) { last = all("later", 0, e instanceof Error ? e.message : String(e)); continue; }
      last = r.said; for (const a of r.said) if (a.how !== "later" || !r.next) done.set(a.address, a); if (!r.next) break;
    }
    const other = new Map(last.map((a) => [a.address, a])); return l.to.map((a) => done.get(a) ?? other.get(a) ?? { address: a, how: "later", code: 0, words: "no_way_there" });
  }
  private async talk(x: { host: string; ip: string }, l: Load, to: string[], raw: Uint8Array, body: Uint8Array, plainly = false, vow = false): Promise<{ said: Answer[]; next: boolean }> {
    const all = (s: Said): Answer[] => to.map((address) => ({ address, how: kind(s.code) === "never" ? "never" : "later", code: s.code, words: s.words })), t = new Talk(call(this.o.port ?? 25, x.ip), this.o.quiet ?? 120_000);
    try {
      const hi = await t.hear(); if (hi.code !== 220) return { said: all({ ...hi, code: hi.code >= 500 ? 450 : hi.code }), next: true };      // this machine doesn't want us now: another may
      const hello = async (): Promise<string[] | null> => { const e = await t.ask(`EHLO ${this.o.name}`); if (e.code === 250) return e.words.toUpperCase().split(" "); return (await t.ask(`HELO ${this.o.name}`)).code === 250 ? [] : null; };
      let can = await hello(); if (!can) return { said: all({ code: 450, words: "hello_refused" }), next: true }; const must = l.must || vow || (this.o.mustLock?.(l.domain) ?? false); let on = false;
      if (can.includes("STARTTLS") && !plainly && (await t.ask("STARTTLS")).code === 220) {
        try { await t.lock(x.host, must); on = true; } catch (e) { t.end(); if (must) throw e; return this.talk(x, l, to, raw, body, true); }                  // a lock that jams is not a reason to lose an email, unless that domain asks for one
        can = await hello(); if (!can) return { said: all({ code: 450, words: "hello_refused" }), next: true };
      } else if (must) return { said: all({ code: l.must ? 550 : 450, words: "no_lock" }), next: true };
      const wide = [l.from, ...to].some((a) => /[^\x00-\x7f]/.test(a)); if (wide && !can.includes("SMTPUTF8")) return { said: all({ code: 553, words: "This server can't read addresses in other alphabets" }), next: false };
      const most = Number(can[can.indexOf("SIZE") + 1]); if (can.includes("SIZE") && most > 0 && raw.length > most) return { said: all({ code: 552, words: `Too large for this server, which takes ${most} bytes` }), next: false };
      const from = await t.ask(`MAIL FROM:<${l.from}>${can.includes("SIZE") ? ` SIZE=${raw.length}` : ""}${can.includes("8BITMIME") && raw.some((b) => b > 127) ? " BODY=8BITMIME" : ""}${wide ? " SMTPUTF8" : ""}`); if (from.code !== 250) return { said: all(from), next: from.code < 500 };
      const said: Answer[] = [], yes: string[] = []; for (const a of to) { const r = await t.ask(`RCPT TO:<${a}>`); if (r.code >= 200 && r.code < 300) yes.push(a); else said.push({ address: a, how: kind(r.code), code: r.code, words: r.words }); }
      if (!yes.length) return { said, next: false };
      const d = await t.ask("DATA"); if (d.code !== 354) return { said: [...said, ...all(d).filter((a) => yes.includes(a.address))], next: d.code < 500 };
      await t.pour(body); const end = await t.hear(); return { said: [...said, ...yes.map((address) => ({ address, how: kind(end.code), code: end.code, words: end.words, locked: on }))], next: false };
    } finally { t.end(); }
  }
}
