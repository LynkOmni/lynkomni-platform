/** A person's own full copy: their emails exactly as they came, sorted in folders, with their contacts, labels, rules, ready answers and signatures, as ordinary zip
 * files every computer and phone opens. A large mailbox comes in several parts, so one that breaks off is only that part again. */
import { utf8 } from "./bytes.js";

export const PART_EMAILS = 4000, PART_BYTES = 400 * 1024 * 1024, COPY_FOR = 86_400_000;
export interface CopyPart { part: number; emails: number; bytes: number; from: number; to: number }
export interface Entry { name: string; at: number; bytes(): Promise<Uint8Array | null> }
const TABLE = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
export function crc32(b: Uint8Array): number { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]!) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** A file name that is allowed on every system, keeps its letters in every script, and can't point anywhere. */
export const safeName = (s: string, most = 80): string => { const t = [...s.normalize("NFC").replace(/[\x00-\x1f\x7f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\s+/g, " ").trim()].slice(0, most).join("").replace(/^[. ]+|[. ]+$/g, ""); return t && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(t) ? t : "_"; };
/** Cuts the emails, given in their order, into parts that a phone can still save. */
export function cutParts(l: { n: number; size: number; at: number }[]): (CopyPart & { first: number; last: number })[] {
  const out: (CopyPart & { first: number; last: number })[] = []; for (const m of l) { let p = out.at(-1); if (!p || p.emails >= PART_EMAILS || (p.emails && p.bytes + m.size > PART_BYTES)) { p = { part: out.length + 1, emails: 0, bytes: 0, from: m.at, to: m.at, first: m.n, last: m.n }; out.push(p); } p.emails++; p.bytes += m.size; p.from = Math.min(p.from, m.at); p.to = Math.max(p.to, m.at); p.last = m.n; } return out.length ? out : [{ part: 1, emails: 0, bytes: 0, from: 0, to: 0, first: 0, last: 0 }];
}
const dos = (at: number): [number, number] => { const d = new Date(Math.max(at, Date.UTC(1980, 0, 1))); return [(d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1), ((Math.min(d.getUTCFullYear(), 2107) - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate()]; };
/** A zip that is written while it is sent, so nothing larger than one email is ever held. A file that can't be read is named at the end, never left out silently. */
export async function* zip(entries: Iterable<Entry>, missing: (names: string[]) => Uint8Array): AsyncGenerator<Uint8Array> {
  const dir: Uint8Array[] = [], had = new Map<string, number>(), lost: string[] = []; let at = 0, count = 0, size = 0;
  const head = (sig: number, n: Uint8Array, crc: number, len: number, when: number, offset: number): Uint8Array => { const central = sig === 0x02014b50, b = new Uint8Array((central ? 46 : 30) + n.length), v = new DataView(b.buffer), k = central ? 2 : 0, [time, date] = dos(when); v.setUint32(0, sig, true); if (central) v.setUint16(4, 20, true); v.setUint16(4 + k, 20, true); v.setUint16(6 + k, 0x800, true); v.setUint16(10 + k, time, true); v.setUint16(12 + k, date, true); v.setUint32(14 + k, crc, true); v.setUint32(18 + k, len, true); v.setUint32(22 + k, len, true); v.setUint16(26 + k, n.length, true); if (central) v.setUint32(42, offset, true); b.set(n, central ? 46 : 30); return b; };
  const put = function* (name: string, when: number, b: Uint8Array): Generator<Uint8Array> { const low = name.toLowerCase(), k = had.get(low) ?? 0; had.set(low, k + 1); const n = utf8(k ? name.replace(/(\.[^./]+)?$/, ` (${k + 1})$1`) : name), crc = crc32(b), h = head(0x04034b50, n, crc, b.length, when, 0); dir.push(head(0x02014b50, n, crc, b.length, when, at)); at += h.length + b.length; count++; yield h; if (b.length) yield b; };
  for (const e of entries) { let b: Uint8Array | null = null; try { b = await e.bytes(); } catch { b = null; } if (b) yield* put(e.name, e.at, b); else lost.push(e.name); } if (lost.length) yield* put("Missing.txt", Date.now(), missing(lost));
  for (const d of dir) { size += d.length; yield d; } const end = new Uint8Array(22), v = new DataView(end.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, count, true); v.setUint16(10, count, true); v.setUint32(12, size, true); v.setUint32(16, at, true); yield end;
}
/** A table every spreadsheet opens. Nothing in it can run as a formula. */
export const csv = (rows: (string | number)[][]): string => "\ufeff" + rows.map((r) => r.map((x) => { const s = String(x), t = typeof x === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(",")).join("\r\n") + "\r\n";
