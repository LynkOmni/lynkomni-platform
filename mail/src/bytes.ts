/** Bytes and text for the mail engine. Email is old and often damaged, so every reader here takes what it is given and never throws. */
const enc = new TextEncoder();
export const utf8 = (s: string): Uint8Array => enc.encode(s);
const strict = new TextDecoder("utf-8", { fatal: true }), western = new TextDecoder("windows-1252");

/** Text of unknown origin: UTF-8 when it is valid, otherwise the old western alphabet, so no byte is ever lost. */
export function guessText(b: Uint8Array): string {
  try { return strict.decode(b); } catch { return western.decode(b); }
}
const ALIASES: Record<string, string> = { "cp1252": "windows-1252", "cp1251": "windows-1251", "cp932": "shift_jis", "cp936": "gbk", "cp949": "euc-kr", "cp950": "big5", "utf8": "utf-8", "ansi_x3.4-1968": "windows-1252", "cp-850": "windows-1252", "ks_c_5601-1987": "euc-kr", "iso-8859-8-i": "iso-8859-8-i" };
export function charsetText(b: Uint8Array, charset: string): string {
  const name = charset.trim().toLowerCase().replace(/^["']|["']$/g, "");
  if (!name || name === "us-ascii" || name === "ascii" || name === "utf-8" || name === "utf8") return guessText(b);
  try { return new TextDecoder(ALIASES[name] ?? name).decode(b); } catch { return guessText(b); }
}
/** One character for each byte, for parts of an email that are plain ASCII by rule. */
export function latin(b: Uint8Array, from = 0, to = b.length): string {
  let s = "";
  for (let i = from; i < to; i += 8192) s += String.fromCharCode(...b.subarray(i, Math.min(to, i + 8192)));
  return s;
}
export function fromLatin(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}
export function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const UNB64 = new Int8Array(256).fill(-1);
for (let i = 0; i < 64; i++) UNB64[B64.charCodeAt(i)] = i;
UNB64[45] = 62; UNB64[95] = 63;                                  // the web's spelling, - and _
/** Reads base64 and passes over anything that is not base64, as every mail reader must. */
export function unbase64(b: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.ceil(b.length * 3 / 4));
  let n = 0, bits = 0, have = 0;
  for (let i = 0; i < b.length; i++) {
    const c = b[i]!, v = UNB64[c]!;
    if (c === 61) { bits = 0; have = 0; continue; }               // = ends a group; some senders join several groups
    if (v < 0) continue;
    bits = ((bits << 6) | v) & 0xffffff; have += 6;
    if (have >= 8) { have -= 8; out[n++] = (bits >> have) & 0xff; }
  }
  return out.subarray(0, n);
}
/** Base64 in lines of 76, or in one line. */
export function base64(b: Uint8Array, lines = false): string {
  const parts: string[] = [];
  let line = "";
  for (let i = 0; i < b.length; i += 3) {
    const x = b[i]!, y = b[i + 1], z = b[i + 2];
    line += B64[x >> 2]! + B64[((x & 3) << 4) | ((y ?? 0) >> 4)]! + (y === undefined ? "=" : B64[((y & 15) << 2) | ((z ?? 0) >> 6)]!) + (z === undefined ? "=" : B64[z & 63]!);
    if (line.length >= 76 && lines) { parts.push(line, "\r\n"); line = ""; }
    else if (line.length > 8192) { parts.push(line); line = ""; }
  }
  parts.push(line);
  return parts.join("");
}
const hexv = (c: number): number => c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1;
/** Quoted-printable. In a header (RFC 2047) an underscore is a space. */
export function unquote(b: Uint8Array, header = false): Uint8Array {
  const out = new Uint8Array(b.length);
  let n = 0;
  for (let i = 0; i < b.length; i++) {
    const c = b[i]!;
    if (c === 61) {
      const h = hexv(b[i + 1] ?? 0), l = hexv(b[i + 2] ?? 0);
      if (h >= 0 && l >= 0) { out[n++] = h * 16 + l; i += 2; continue; }
      let j = i + 1; while (b[j] === 32 || b[j] === 9) j++;
      if (b[j] === 13 && b[j + 1] === 10) { i = j + 1; continue; }
      if (b[j] === 10) { i = j; continue; }
      if (j >= b.length) break;
      out[n++] = c;                                                // a lone = is kept as it was written
    } else out[n++] = header && c === 95 ? 32 : c;
  }
  return out.subarray(0, n);
}
export function quotePrintable(s: string): string {
  const out: string[] = [];
  for (const raw of s.replace(/\r\n?/g, "\n").split("\n")) {
    const b = utf8(raw); let line = "";
    for (let i = 0; i < b.length; i++) {
      const c = b[i]!, last = i === b.length - 1;
      const t = (c >= 33 && c <= 126 && c !== 61) || ((c === 32 || c === 9) && !last) ? String.fromCharCode(c) : "=" + c.toString(16).toUpperCase().padStart(2, "0");
      if (line.length + t.length > 73) { out.push(line + "="); line = ""; }
      line += t;
    }
    out.push(line.startsWith(".") ? "=2E" + line.slice(1) : line);
  }
  return out.join("\r\n");
}
export const hex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export async function sha256Hex(b: Uint8Array): Promise<string> { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", b as Uint8Array<ArrayBuffer>))); }
/** A random name nobody can guess: 128 bits, letters and digits only. */
export function randomName(bytes = 16): string { return hex(crypto.getRandomValues(new Uint8Array(bytes))); }
/** A chance number below `n`, every one as likely as the others. */
export const below = (n: number): number => { const top = 2 ** 32 - 2 ** 32 % n; for (;;) { const x = crypto.getRandomValues(new Uint32Array(1))[0]!; if (x < top) return x % n; } };
/** A text without everything between two marks. A piece that is opened and never closed takes the rest with it, so no half mark stays. */
export function without(s: string, from: string, to: string): string { let out = "", i = 0; for (;;) { const a = s.indexOf(from, i); if (a < 0) return out + s.slice(i); out += s.slice(i, a); const b = s.indexOf(to, a + from.length); if (b < 0) return out; i = b + to.length; } }
/** The same text in small letters with every letter in its own place. A capital İ becomes two signs in small letters, and from there on every place would be one off. */
export function lower(s: string): string { const l = s.toLowerCase(); return l.length === s.length ? l : s.replace(/[^İ]+/g, (x) => x.toLowerCase()).replace(/İ/g, "i"); }
