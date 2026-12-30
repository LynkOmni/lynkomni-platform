/** Argon2id (RFC 9106): the slow, memory-heavy scrambling LynkOmni keeps every password with. Written out here because neither home of the mail engine has it built in.
 * It is held to the published example and to Node's own version in the tests. */
import { utf8 } from "./bytes.js";
const IV = new Uint32Array([0xf3bcc908, 0x6a09e667, 0x84caa73b, 0xbb67ae85, 0xfe94f82b, 0x3c6ef372, 0x5f1d36f1, 0xa54ff53a, 0xade682d1, 0x510e527f, 0x2b3e6c1f, 0x9b05688c, 0xfb41bd6b, 0x1f83d9ab, 0x137e2179, 0x5be0cd19]);
const SIGMA = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3], [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4], [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8], [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13], [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9], [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11], [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10], [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5], [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0]];
const MIX = [[0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [0, 5, 10, 15], [1, 6, 11, 12], [2, 7, 8, 13], [3, 4, 9, 14]] as const;
export function blake2b(input: Uint8Array, size: number): Uint8Array {
  const h = IV.slice(), v = new Uint32Array(32), m = new Uint32Array(32); h[0]! ^= 0x01010000 ^ size; const blocks = Math.max(1, Math.ceil(input.length / 128));
  const add = (a: number, lo: number, hi: number): void => { const l = v[a]! + lo; v[a + 1] = v[a + 1]! + hi + (l > 0xffffffff ? 1 : 0); v[a] = l; };
  const turn = (d: number, a: number, r: number): void => { const lo = v[d]! ^ v[a]!, hi = v[d + 1]! ^ v[a + 1]!; if (r === 32) { v[d] = hi; v[d + 1] = lo; } else if (r === 63) { v[d] = (lo << 1) | (hi >>> 31); v[d + 1] = (hi << 1) | (lo >>> 31); } else { v[d] = (lo >>> r) | (hi << (32 - r)); v[d + 1] = (hi >>> r) | (lo << (32 - r)); } };
  for (let b = 0; b < blocks; b++) {
    const end = Math.min(input.length, (b + 1) * 128), part = new Uint8Array(128); part.set(input.subarray(b * 128, end)); const dv = new DataView(part.buffer); for (let i = 0; i < 32; i++) m[i] = dv.getUint32(i * 4, true);
    v.set(h); v.set(IV, 16); v[24]! ^= end >>> 0; v[25]! ^= Math.floor(end / 2 ** 32); if (b === blocks - 1) { v[28] = ~v[28]!; v[29] = ~v[29]!; }
    for (let r = 0; r < 12; r++) { const s = SIGMA[r % 10]!; for (let i = 0; i < 8; i++) { const [a, bb, c, d] = MIX[i]!.map((x) => x * 2) as [number, number, number, number], x = s[2 * i]! * 2, y = s[2 * i + 1]! * 2; add(a, v[bb]!, v[bb + 1]!); add(a, m[x]!, m[x + 1]!); turn(d, a, 32); add(c, v[d]!, v[d + 1]!); turn(bb, c, 24); add(a, v[bb]!, v[bb + 1]!); add(a, m[y]!, m[y + 1]!); turn(d, a, 16); add(c, v[d]!, v[d + 1]!); turn(bb, c, 63); } }
    for (let i = 0; i < 16; i++) h[i]! ^= v[i]! ^ v[i + 16]!;
  }
  return new Uint8Array(h.buffer).slice(0, size);
}
const u32 = (n: number): Uint8Array => new Uint8Array(new Uint32Array([n]).buffer), glue = (...p: Uint8Array[]): Uint8Array => { const o = new Uint8Array(p.reduce((a, x) => a + x.length, 0)); let at = 0; for (const x of p) { o.set(x, at); at += x.length; } return o; };
function long(input: Uint8Array, size: number): Uint8Array { const a = glue(u32(size), input); if (size <= 64) return blake2b(a, size); const out = new Uint8Array(size), r = Math.ceil(size / 32) - 2; let v = blake2b(a, 64); out.set(v.subarray(0, 32)); for (let i = 1; i < r; i++) { v = blake2b(v, 64); out.set(v.subarray(0, 32), i * 32); } out.set(blake2b(v, size - 32 * r), 32 * r); return out; }

/** One round over 16 words of 64 bits, each kept as two of 32. */
function round(q: Uint32Array, w: readonly number[]): void {
  for (let k = 0; k < 8; k++) {
    const s = MIX[k]!, a = w[s[0]]!, b = w[s[1]]!, c = w[s[2]]!, d = w[s[3]]!; let al = q[a]!, ah = q[a + 1]!, bl = q[b]!, bh = q[b + 1]!, cl = q[c]!, ch = q[c + 1]!, dl = q[d]!, dh = q[d + 1]!, x = 0, y = 0, t = 0, lo = 0, hi = 0;
    for (let n = 0; n < 2; n++) {
      x = al & 0xffff; y = al >>> 16; t = bl & 0xffff; let u = bl >>> 16, p = x * t, m1 = y * t + (p >>> 16), m2 = x * u + (m1 & 0xffff); lo = ((m2 << 16) | (p & 0xffff)) >>> 0; hi = y * u + (m1 >>> 16) + (m1 > 0xffffffff ? 65536 : 0) + (m2 >>> 16) + (m2 > 0xffffffff ? 65536 : 0); hi = ((hi * 2) + (lo >>> 31)) >>> 0; lo = (lo << 1) >>> 0; t = al + bl; ah = (ah + bh + (t > 0xffffffff ? 1 : 0)) >>> 0; t = (t >>> 0) + lo; ah = (ah + hi + (t > 0xffffffff ? 1 : 0)) >>> 0; al = t >>> 0;
      x = dl ^ al; y = dh ^ ah; if (n === 0) { dl = y >>> 0; dh = x >>> 0; } else { dl = ((x >>> 16) | (y << 16)) >>> 0; dh = ((y >>> 16) | (x << 16)) >>> 0; }
      x = cl & 0xffff; y = cl >>> 16; t = dl & 0xffff; u = dl >>> 16; p = x * t; m1 = y * t + (p >>> 16); m2 = x * u + (m1 & 0xffff); lo = ((m2 << 16) | (p & 0xffff)) >>> 0; hi = y * u + (m1 >>> 16) + (m1 > 0xffffffff ? 65536 : 0) + (m2 >>> 16) + (m2 > 0xffffffff ? 65536 : 0); hi = ((hi * 2) + (lo >>> 31)) >>> 0; lo = (lo << 1) >>> 0; t = cl + dl; ch = (ch + dh + (t > 0xffffffff ? 1 : 0)) >>> 0; t = (t >>> 0) + lo; ch = (ch + hi + (t > 0xffffffff ? 1 : 0)) >>> 0; cl = t >>> 0;
      x = bl ^ cl; y = bh ^ ch; if (n === 0) { bl = ((x >>> 24) | (y << 8)) >>> 0; bh = ((y >>> 24) | (x << 8)) >>> 0; } else { bl = ((x << 1) | (y >>> 31)) >>> 0; bh = ((y << 1) | (x >>> 31)) >>> 0; }
    }
    q[a] = al; q[a + 1] = ah; q[b] = bl; q[b + 1] = bh; q[c] = cl; q[c + 1] = ch; q[d] = dl; q[d + 1] = dh;
  }
}
const ROWS = Array.from({ length: 8 }, (_x, i) => Array.from({ length: 16 }, (_y, j) => (i * 16 + j) * 2)), COLS = Array.from({ length: 8 }, (_x, i) => Array.from({ length: 16 }, (_y, j) => ((j >> 1) * 16 + i * 2 + (j & 1)) * 2));
export interface Cost { memory: number; times: number; lanes: number }
export const COST: Cost = { memory: 19456, times: 2, lanes: 1 };
export function argon2id(password: Uint8Array, salt: Uint8Array, size: number, c: Cost, secret = new Uint8Array(), extra = new Uint8Array()): Uint8Array {
  const p = c.lanes, lane = 4 * Math.floor(c.memory / (4 * p)), seg = lane / 4, mem = new Uint32Array(lane * p * 256), at = (l: number, j: number): Uint32Array => mem.subarray((l * lane + j) * 256, (l * lane + j + 1) * 256), r = new Uint32Array(256), z = new Uint32Array(256);
  const h0 = blake2b(glue(u32(p), u32(size), u32(c.memory), u32(c.times), u32(0x13), u32(2), u32(password.length), password, u32(salt.length), salt, u32(secret.length), secret, u32(extra.length), extra), 64);
  const squeeze = (x: Uint32Array, y: Uint32Array, out: Uint32Array, add: boolean): void => { for (let i = 0; i < 256; i++) z[i] = r[i] = x[i]! ^ y[i]!; for (const w of ROWS) round(z, w); for (const w of COLS) round(z, w); if (add) for (let i = 0; i < 256; i++) out[i]! ^= r[i]! ^ z[i]!; else for (let i = 0; i < 256; i++) out[i] = r[i]! ^ z[i]!; };
  for (let l = 0; l < p; l++) for (let j = 0; j < 2; j++) { const b = long(glue(h0, u32(j), u32(l)), 1024); at(l, j).set(new Uint32Array(b.buffer)); }
  const zero = new Uint32Array(256), input = new Uint32Array(256), addresses = new Uint32Array(256);
  for (let pass = 0; pass < c.times; pass++) for (let slice = 0; slice < 4; slice++) for (let l = 0; l < p; l++) {
    const free = pass === 0 && slice < 2; if (free) { input.fill(0); input[0] = pass; input[2] = l; input[4] = slice; input[6] = lane * p; input[8] = c.times; input[10] = 2; }
    const next = (): void => { input[12]!++; squeeze(zero, input, addresses, false); squeeze(zero, addresses, addresses, false); }; let start = 0; if (pass === 0 && slice === 0) { start = 2; if (free) next(); }
    for (let i = start; i < seg; i++) {
      const j = slice * seg + i, before = at(l, j ? j - 1 : lane - 1); if (free && i % 128 === 0) next(); const j1 = free ? addresses[(i % 128) * 2]! : before[0]!, j2 = free ? addresses[(i % 128) * 2 + 1]! : before[1]!, from = pass === 0 && slice === 0 ? l : j2 % p, same = from === l;
      const area = pass === 0 ? (slice === 0 ? i - 1 : same ? slice * seg + i - 1 : slice * seg - (i === 0 ? 1 : 0)) : same ? lane - seg + i - 1 : lane - seg - (i === 0 ? 1 : 0), x = Number((BigInt(j1) * BigInt(j1)) >> 32n), rel = area - 1 - Number((BigInt(area) * BigInt(x)) >> 32n), begin = pass === 0 || slice === 3 ? 0 : (slice + 1) * seg;
      squeeze(before, at(from, (begin + rel) % lane), at(l, j), pass > 0);
    }
  }
  const last = at(0, lane - 1).slice(); for (let l = 1; l < p; l++) { const x = at(l, lane - 1); for (let i = 0; i < 256; i++) last[i]! ^= x[i]!; } return long(new Uint8Array(last.buffer), size);
}
const b64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replace(/=+$/, ""), un64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** The same written form as LynkOmni's other services keep, so either can check it. */
export function keepPassword(password: string, c: Cost = COST, salt = crypto.getRandomValues(new Uint8Array(16))): string { return `$argon2id$v=19$m=${c.memory},t=${c.times},p=${c.lanes}$${b64(salt)}$${b64(argon2id(utf8(password.normalize("NFC")), salt, 32, c))}`; }
/** Looks like a kept password and takes as long to try, but no password opens it. */
export const nobodys = (c: Cost = COST): string => `$argon2id$v=19$m=${c.memory},t=${c.times},p=${c.lanes}$${b64(crypto.getRandomValues(new Uint8Array(16)))}$${b64(crypto.getRandomValues(new Uint8Array(32)))}`;
export function passwordFits(password: string, kept: string): boolean {
  const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([\w+/]+)\$([\w+/]+)$/.exec(kept); if (!m) return false; const want = un64(m[5]!), c = { memory: Number(m[1]), times: Number(m[2]), lanes: Number(m[3]) }; if (c.memory > 262144 || c.times > 10 || c.lanes > 8) return false;
  const got = argon2id(utf8(password.normalize("NFC")), un64(m[4]!), want.length, c); let d = 0; for (let i = 0; i < want.length; i++) d |= want[i]! ^ got[i]!; return d === 0;
}
