/** Opens a file saved from another mail service on the person's own device: a mailbox (mbox), single emails, contacts, a calendar, or a zip that holds all of these. However large
 * the file is, only a small part of it is ever held, and the emails go up a few at a time. A line that breaks is waited for; the same emails again change nothing. */
import { BRING_MOST, letters, marksIn, packed, type Marks } from "../src/bring.js";
import { latin } from "../src/bytes.js";
import type { Answer } from "./door.js";

export type OldKind = "mbox" | "eml" | "emlx" | "contacts" | "calendar" | "zip" | "outlook" | "";
/** One file, wherever it lies: on the device itself or inside a zip. */
export interface Inside { path: string; size: number; open(): AsyncIterable<Uint8Array> }
async function* stream(b: Blob, how = ""): AsyncGenerator<Uint8Array> { const s = b.stream() as ReadableStream<Uint8Array>, r = (how ? s.pipeThrough(new DecompressionStream(how as "deflate-raw") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>) : s).getReader(); try { for (;;) { const x = await r.read(); if (x.done) return; yield x.value; } } finally { await r.cancel().catch(() => undefined); } }
const part = async (f: Blob, from: number, to: number): Promise<DataView> => new DataView(await f.slice(from, to).arrayBuffer());
const big = (d: DataView, at: number): number => d.getUint32(at, true) + d.getUint32(at + 4, true) * 2 ** 32;
/** What lies in a zip, also in one of many gigabytes. Null: it is not a whole zip. What is locked with a password or packed in a rare way is left out and counted. */
export async function zipIn(f: Blob): Promise<{ files: Inside[]; shut: number } | null> {
  const from = Math.max(0, f.size - 66_000), end = await part(f, from, f.size); let at = end.byteLength - 22; while (at >= 0 && end.getUint32(at, true) !== 0x06054b50) at--; if (at < 0) return null; let n = end.getUint16(at + 10, true), size = end.getUint32(at + 12, true), start = end.getUint32(at + 16, true);
  if ((n === 0xffff || size === 0xffffffff || start === 0xffffffff) && at >= 20 && end.getUint32(at - 20, true) === 0x07064b50) { const o = big(end, at - 12), e = await part(f, o, o + 56); if (e.byteLength < 56 || e.getUint32(0, true) !== 0x06064b50) return null; n = big(e, 32); size = big(e, 40); start = big(e, 48); }
  if (start + size > f.size || size > 200_000_000) return null; const d = await part(f, start, start + size), files: Inside[] = []; let p = 0, shut = 0;
  for (let i = 0; i < n && p + 46 <= d.byteLength && d.getUint32(p, true) === 0x02014b50; i++) {
    const flags = d.getUint16(p + 8, true), how = d.getUint16(p + 10, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), raw = new Uint8Array(d.buffer, d.byteOffset + p + 46, nl); let packedSize = d.getUint32(p + 20, true), whole = d.getUint32(p + 24, true), off = d.getUint32(p + 42, true), path: string; try { path = new TextDecoder("utf-8", { fatal: true }).decode(raw); } catch { path = latin(raw); }
    for (let x = p + 46 + nl, to = x + xl; x + 4 <= to; x += 4 + d.getUint16(x + 2, true)) if (d.getUint16(x, true) === 1) { let y = x + 4; if (whole === 0xffffffff) { whole = big(d, y); y += 8; } if (packedSize === 0xffffffff) { packedSize = big(d, y); y += 8; } if (off === 0xffffffff) off = big(d, y); }
    p += 46 + nl + xl + cl; if (path.endsWith("/")) continue; if (flags & 1 || (how !== 0 && how !== 8)) { shut++; continue; }
    files.push({ path, size: whole, open: async function* () { const h = await part(f, off, off + 30); if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw new Error("zip_broken"); const a = off + 30 + h.getUint16(26, true) + h.getUint16(28, true); yield* stream(f.slice(a, a + packedSize), how ? "deflate-raw" : ""); } });
  }
  return { files, shut };
}
const first = async (f: Inside, n: number): Promise<string> => { let s = ""; for await (const b of f.open()) { s += latin(b.subarray(0, n)); if (s.length >= n) break; } return s.slice(0, n); };
export async function kindOfFile(f: Inside): Promise<OldKind> {
  const name = f.path.split("/").at(-1)!.toLowerCase(), end = /\.([a-z0-9]{2,5})$/.exec(name)?.[1] ?? ""; if (name.startsWith("._") || name === ".ds_store" || !f.size) return "";
  if (end === "mbox" || end === "mbx" || end === "eml" || end === "emlx" || end === "zip") return end === "mbx" ? "mbox" : end; if (end === "vcf") return "contacts"; if (end === "ics") return "calendar"; if (end === "pst" || end === "ost" || end === "msg" || end === "olm") return "outlook";
  if (end === "csv") return /e-?mail/i.test(await first(f, 4000)) ? "contacts" : ""; if (["msf", "json", "html", "dat", "plist", "png", "jpg", "jpeg", "pdf", "js", "sqlite"].includes(end)) return ""; return /^(\s*)From \S+/.test(await first(f, 200)) ? "mbox" : "";                    // Thunderbird's folders have no ending
}
/** The folder an old program kept it in: `Mail/Clients.sbd/Orders` is Clients/Orders, `Clients.mbox/mbox` is Clients. */
export function folderOf(path: string, kind: OldKind): string[] {
  const l = path.split("/").filter(Boolean); if (kind === "mbox") l.push(l.pop()!.replace(/\.(mbox|mbx)$/i, "")); else l.pop(); if (/^takeout$/i.test(l[0] ?? "")) l.shift(); while (l.length > (kind === "mbox" ? 1 : 0) && /^(mail|imapmail|local folders|messages)$/i.test(l[0]!)) l.shift(); if (l.at(-1)?.toLowerCase() === "mbox" && l.length > 1) l.pop(); return l.filter((x) => !/^messages$/i.test(x)).map((x) => x.replace(/\.(sbd|mbox)$/i, ""));
}
const whole = async (f: Inside, most: number): Promise<Uint8Array | null> => { const l: Uint8Array[] = []; let n = 0; for await (const b of f.open()) { n += b.length; if (n > most) return null; l.push(b); } const out = new Uint8Array(n); n = 0; for (const b of l) { out.set(b, n); n += b.length; } return out; };
/** Apple Mail writes the length first, then the email, then notes of its own. */
const apple = (b: Uint8Array): Uint8Array => { const i = b.indexOf(10), n = Number(latin(b.subarray(0, Math.max(0, Math.min(i, 20)))).trim()); return i > 0 && n > 0 && i + 1 + n <= b.length ? b.subarray(i + 1, i + 1 + n) : b; };
export const readText = (b: Uint8Array): string => { try { return new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : "utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); } };

export interface Found { mail: { f: Inside; kind: OldKind }[]; contacts: Inside[]; calendar: Inside[]; outlook: number; shut: number; size: number }
/** Everything in the chosen files that can be brought over. */
export async function findOld(l: { name: string; blob: Blob }[]): Promise<Found> {
  const out: Found = { mail: [], contacts: [], calendar: [], outlook: 0, shut: 0, size: 0 }, take = async (f: Inside, zip?: Blob): Promise<void> => { const k = await kindOfFile(f); if (k === "zip" && zip) { const z = await zipIn(zip); if (!z) out.shut++; else { out.shut += z.shut; for (const x of z.files) await take(x); } } else if (k === "mbox" || k === "eml" || k === "emlx") { out.mail.push({ f, kind: k }); out.size += f.size; } else if (k === "contacts") out.contacts.push(f); else if (k === "calendar") out.calendar.push(f); else if (k === "outlook") out.outlook++; };
  for (const { name, blob } of l) await take({ path: name, size: blob.size, open: () => stream(blob) }, blob); return out;
}

export interface Pouring { name: string; id: string; done: number; size: number; got: number; same: number; bad: number; state: "going" | "waits" | "stopped" | "failed" | "done"; error?: Answer }
export interface PourHost { /** Sends some emails; `n` is how many of the file are up with these. */ pour(id: string, b: Uint8Array, n: number): Promise<Answer>; end(id: string, bad: number): Promise<Answer>; tell(p: Pouring): void; wait?(ms: number): Promise<void> }
export const PART = { emails: 100, bytes: 8 * 1024 * 1024 };
/** Sends the emails of the found files up, a few at a time. It lives beside the screens, so closing the panel doesn't end it. */
export class Pour {
  readonly at: Pouring; private halt = false; private bad = 0; private k = 0; private held: Promise<void> | null = null; private free: (() => void) | null = null;
  constructor(private found: Found, private host: PourHost, id: string, name: string, /** So many emails of this very file are up already. */ private skip = 0) { this.at = { name, id, done: 0, size: Math.max(1, found.size), got: 0, same: 0, bad: 0, state: "going" }; }
  /** Leaves it for good. */
  stop(): void { this.halt = true; this.goOn(); }
  /** Holds it where it is, and goes on from there. */
  hold(): void { if (this.held || this.at.state === "done") return; this.held = new Promise((r) => { this.free = r; }); this.say({ state: "stopped" }); }
  goOn(): void { this.free?.(); this.free = null; this.held = null; if (this.at.state === "stopped" && !this.halt) this.say({ state: "going" }); }
  private say(x: Partial<Pouring>): void { Object.assign(this.at, x); this.host.tell({ ...this.at }); }
  private async up(l: { raw: Uint8Array; marks: Marks }[]): Promise<boolean> {
    const b = packed(l), n = this.k; for (let i = 0; !this.halt; i++) { if (this.held) { await this.held; if (this.halt) return false; } const a = await this.host.pour(this.at.id, b, n).catch((): Answer => ({ error: "offline" })); if (!a.error) { const m = a.v as { got: number; same: number; bad: number }; this.say({ got: m.got, same: m.same, bad: m.bad + this.bad, state: this.held ? "stopped" : "going" }); return true; } if (!["offline", "our_side", "please_wait"].includes(a.error) || i > 200) { this.say({ state: "failed", error: a }); return false; } this.say({ state: "waits" }); const ms = Math.min(30_000, 1000 * 2 ** Math.min(i, 5)); await (this.host.wait ? this.host.wait(ms) : new Promise<void>((r) => { setTimeout(r, ms); })); } return false;
  }
  async run(): Promise<Pouring> {
    let l: { raw: Uint8Array; marks: Marks }[] = [], n = 0; const flush = async (): Promise<boolean> => { if (!l.length) return !this.halt; const x = l; l = []; n = 0; return this.up(x); }, add = async (raw: Uint8Array | null, folder: string[]): Promise<boolean> => { const marks = raw && marksIn(raw, folder); if (!raw) { this.bad++; return !this.halt; } if (!marks || ++this.k <= this.skip) return !this.halt; l.push({ raw, marks }); n += raw.length; return l.length >= PART.emails || n >= PART.bytes ? flush() : !this.halt; };
    for (const { f, kind } of this.found.mail) {
      const folder = folderOf(f.path, kind), before = this.at.done; let ok = true; const seen = (async function* (this: Pour): AsyncGenerator<Uint8Array> { for await (const b of f.open()) { this.at.done += b.length; yield b; } }).call(this);
      try { if (kind === "mbox") { for await (const raw of letters(seen)) { ok = await add(raw, folder); if (!ok) break; } } else { const b = f.size > BRING_MOST ? null : await whole({ ...f, open: () => seen }, BRING_MOST); ok = await add(b && kind === "emlx" ? apple(b) : b, folder); } } catch { this.bad++; }
      if (!ok) break; this.at.done = before + f.size;
    }
    if (!this.halt && this.at.state !== "failed") await flush(); if (this.halt) { this.say({ state: "stopped" }); return this.at; } if (this.at.state === "failed") return this.at;
    const e = await this.host.end(this.at.id, this.bad); this.say(e.error ? { state: "failed", error: e } : { state: "done", done: this.at.size, bad: (e.v as { bad: number }).bad }); return this.at;
  }
}
