/** A small sum that a device works out before a password is looked at, while somebody guesses passwords from everywhere. A person never sees it: their phone needs a moment, once. Whoever tries millions of passwords has to pay that moment for every single one.
 * It asks nobody outside, shows no pictures to pick, and is written out here because the browser's own way is far too slow for many short texts. */
const K = new Uint32Array(64), H0 = new Uint32Array(8); { let n = 0; for (let p = 2; n < 64; p++) { let prime = true; for (let d = 2; d * d <= p; d++) if (p % d === 0) { prime = false; break; } if (!prime) continue; const f = (x: number): number => ((x - Math.floor(x)) * 4294967296) >>> 0; if (n < 8) H0[n] = f(Math.sqrt(p)); K[n++] = f(Math.cbrt(p)); } }
const W = new Uint32Array(64);
/** SHA-256 of a short text of plain signs, as eight numbers. */
export function digest(text: string): Uint32Array {
  const n = text.length, m = new Uint8Array((((n + 8) >> 6) + 1) << 6), h = H0.slice(); for (let i = 0; i < n; i++) m[i] = text.charCodeAt(i); m[n] = 128; new DataView(m.buffer).setUint32(m.length - 4, n * 8);
  const v = new DataView(m.buffer);
  for (let o = 0; o < m.length; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = v.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const a = W[i - 15]!, b = W[i - 2]!; W[i] = (W[i - 16]! + W[i - 7]! + (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + (((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10))) | 0; }
    let a = h[0]!, b = h[1]!, c = h[2]!, d = h[3]!, e = h[4]!, f = h[5]!, g = h[6]!, x = h[7]!;
    for (let i = 0; i < 64; i++) { const t = (x + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i]! + W[i]!) | 0, u = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0; x = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0; }
    h[0]! += a; h[1]! += b; h[2]! += c; h[3]! += d; h[4]! += e; h[5]! += f; h[6]! += g; h[7]! += x;
  }
  return h;
}
export const hexOf = (h: Uint32Array): string => [...h].map((x) => x.toString(16).padStart(8, "0")).join("");
const zeros = (h: Uint32Array): number => { let n = 0; for (const x of h) { if (!x) { n += 32; continue; } return n + Math.clz32(x); } return n; };
/** A password as it goes into the sum, so that one answer serves one password only. */
const signsOf = (password: string): string => hexOf(digest(unescape(encodeURIComponent(password.normalize("NFC")))));
export const solved = (seed: string, password: string, answer: string, bits: number): boolean => /^[0-9a-z]{1,12}$/.test(answer) && zeros(digest(`${seed}.${signsOf(password)}.${answer}`)) >= bits;
/** Works the sum out in small pieces, so the page stays alive. `rest` gives the page its turn. */
export async function solve(seed: string, password: string, bits: number, rest: () => Promise<void> = () => new Promise((r) => { setTimeout(r, 0); }), now: () => number = () => Date.now()): Promise<string> {
  const front = `${seed}.${signsOf(password)}.`; for (let i = 0, t = now(); ; i++) { const a = i.toString(36); if (zeros(digest(front + a)) >= bits) return a; if (i % 256 === 255 && now() - t > 24) { await rest(); t = now(); } }
}
