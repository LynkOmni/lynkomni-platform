/** Pictures a person adds: a photo, a logo, a picture in a signature. What a file is comes from its bytes, never from its name, and what a
 * camera hides in it (where it was taken, by whom, with what) is taken out before it is kept. */
import { join } from "./bytes.js";
import { MailError } from "./company.js";
export interface Picture { type: "image/png" | "image/jpeg" | "image/gif" | "image/webp"; width: number; height: number; moving: boolean; bytes: Uint8Array }
export const PHOTO_MOST = 5 * 1024 * 1024, SIGN_MOST = 1024 * 1024;
const word = (b: Uint8Array, i: number, n = 4): string => String.fromCharCode(...b.subarray(i, i + n)), u32 = (b: Uint8Array, i: number): number => ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0, u32l = (b: Uint8Array, i: number): number => ((b[i + 3]! << 24) | (b[i + 2]! << 16) | (b[i + 1]! << 8) | b[i]!) >>> 0;
const bad = (code: string): never => { throw new MailError(code); };

function png(b: Uint8Array): Picture {
  const keep: Uint8Array[] = [b.subarray(0, 8)]; let i = 8, w = 0, h = 0, moving = false, end = false;
  while (i + 12 <= b.length && !end) { const n = u32(b, i), k = word(b, i + 4), all = b.subarray(i, i + 12 + n); if (i + 12 + n > b.length) bad("picture_damaged"); if (k === "IHDR") { w = u32(b, i + 8); h = u32(b, i + 12); } if (k === "acTL") moving = true; if (/^(IHDR|PLTE|IDAT|IEND|tRNS|gAMA|cHRM|sRGB|iCCP|sBIT|bKGD|pHYs|acTL|fcTL|fdAT)$/.test(k)) keep.push(all); end = k === "IEND"; i += 12 + n; }
  if (!end) bad("picture_damaged"); return { type: "image/png", width: w, height: h, moving, bytes: join(keep) };
}
/** A photo that was held sideways says so in the part we take out, so that one number is written back alone. */
function turned(b: Uint8Array): number { if (word(b, 0, 6) !== "Exif\0\0") return 1; const t = b.subarray(6), le = t[0] === 0x49, g = (i: number, n: number): number => { let x = 0; for (let k = 0; k < n; k++) x = x * 256 + (t[le ? i + n - 1 - k : i + k] ?? 0); return x; }, at = g(4, 4), n = g(at, 2); for (let k = 0; k < Math.min(n, 100); k++) if (g(at + 2 + k * 12, 2) === 0x112) { const o = g(at + 10 + k * 12, 2); return o >= 1 && o <= 8 ? o : 1; } return 1; }
function jpeg(b: Uint8Array): Picture {
  const keep: Uint8Array[] = []; let i = 2, w = 0, h = 0, way = 1;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) bad("picture_damaged"); while (b[i + 1] === 0xff) i++; const k = b[i + 1]!; if (k === 0xd9) break; if (k === 0x01 || (k >= 0xd0 && k <= 0xd7)) { keep.push(b.subarray(i, i + 2)); i += 2; continue; }
    const n = (b[i + 2]! << 8) | b[i + 3]!; if (n < 2 || i + 2 + n > b.length) bad("picture_damaged");
    if (k >= 0xc0 && k <= 0xcf && k !== 0xc4 && k !== 0xc8 && k !== 0xcc) { h = (b[i + 5]! << 8) | b[i + 6]!; w = (b[i + 7]! << 8) | b[i + 8]!; }
    if (k === 0xe1) way = Math.max(way, turned(b.subarray(i + 4, i + 2 + n)));
    if (k === 0xda) { let e = b.length; for (let x = b.length - 2; x > i; x--) if (b[x] === 0xff && b[x + 1] === 0xd9) { e = x + 2; break; } keep.push(b.subarray(i, e)); break; }      // the picture itself, and nothing hidden behind it
    if (k === 0xe0 || (k === 0xe2 && word(b, i + 4, 11) === "ICC_PROFILE") || k === 0xee || k === 0xdb || k === 0xc4 || k === 0xdd || (k >= 0xc0 && k <= 0xcf)) keep.push(b.subarray(i, i + 2 + n)); i += 2 + n;
  }
  if (!w || !keep.length) bad("picture_damaged"); const exif = way > 1 ? new Uint8Array([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, way, 0, 0, 0, 0, 0, 0]) : new Uint8Array(0);
  return { type: "image/jpeg", width: way > 4 ? h : w, height: way > 4 ? w : h, moving: false, bytes: join([b.subarray(0, 2), exif, ...keep]) };
}
function gif(b: Uint8Array): Picture {
  const table = (f: number): number => f & 0x80 ? 3 * 2 ** ((f & 7) + 1) : 0, keep: Uint8Array[] = []; let i = 13 + table(b[10]!), frames = 0; keep.push(b.subarray(0, i)); const run = (x: number): number => { while (x < b.length && b[x]) x += b[x]! + 1; return x + 1; };
  while (i < b.length && b[i] !== 0x3b) { const from = i; if (b[i] === 0x21) { const k = b[i + 1]!, app = k === 0xff ? word(b, i + 3, 11) : ""; i = run(i + 2); if (k === 0xf9 || app === "NETSCAPE2.0" || app === "ANIMEXTS1.0") keep.push(b.subarray(from, i)); } else if (b[i] === 0x2c) { frames++; i = run(i + 11 + table(b[i + 9]!)); keep.push(b.subarray(from, i)); } else bad("picture_damaged"); if (i > b.length) bad("picture_damaged"); }
  if (!frames) bad("picture_damaged"); return { type: "image/gif", width: b[6]! | (b[7]! << 8), height: b[8]! | (b[9]! << 8), moving: frames > 1, bytes: join([...keep, new Uint8Array([0x3b])]) };
}
function webp(b: Uint8Array): Picture {
  const keep: Uint8Array[] = []; let i = 12, w = 0, h = 0, moving = false;
  while (i + 8 <= b.length) { const k = word(b, i), n = u32l(b, i + 4), size = 8 + n + (n & 1); if (i + 8 + n > b.length) bad("picture_damaged"); const p = b.slice(i, Math.min(b.length, i + size));
    if (k === "VP8X") { w = 1 + (p[12]! | (p[13]! << 8) | (p[14]! << 16)); h = 1 + (p[15]! | (p[16]! << 8) | (p[17]! << 16)); moving = (p[8]! & 2) > 0; p[8] = p[8]! & ~0x0c; } if (k === "VP8 " && !w) { w = (p[14]! | (p[15]! << 8)) & 0x3fff; h = (p[16]! | (p[17]! << 8)) & 0x3fff; } if (k === "VP8L" && !w) { const v = u32l(p, 9); w = (v & 0x3fff) + 1; h = ((v >>> 14) & 0x3fff) + 1; }
    if (/^(VP8X|VP8 |VP8L|ALPH|ANIM|ANMF|ICCP)$/.test(k)) keep.push(p); i += size; }
  if (!w) bad("picture_damaged"); const body = join(keep), n = body.length + 4, head = new Uint8Array([82, 73, 70, 70, n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255, 87, 69, 66, 80]); return { type: "image/webp", width: w, height: h, moving, bytes: join([head, body]) };
}
export function readPicture(b: Uint8Array, most = SIGN_MOST): Picture {
  if (b.length > most) bad("picture_too_large"); let p: Picture;
  if (word(b, 0, 8) === "\x89PNG\r\n\x1a\n") p = png(b); else if (b[0] === 0xff && b[1] === 0xd8) p = jpeg(b); else if (/^GIF8[79]a$/.test(word(b, 0, 6))) p = gif(b); else if (word(b, 0) === "RIFF" && word(b, 8) === "WEBP") p = webp(b); else return bad("picture_kind");
  if (!p.width || !p.height || p.width * p.height > 50_000_000) bad("picture_size"); return p;
}
