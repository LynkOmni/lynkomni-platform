/** A QR code for an address a person opens on their own phone (EXTERNAL LINKS, point 4: a device with no browser shows the address
 *  and its QR, never opens it). Byte mode, and the denser mode for capitals and digits (printed addresses), error correction level M, versions 1 to 10 (up to 213 bytes), the mask chosen by the
 *  standard's penalty rules (ISO/IEC 18004). contract/vectors/qr.v1.json, made by tools/qr_vectors.py from an independent encoder,
 *  proves the matrices are the standard's. Drawn as one SVG path in currentColor on the theme's surface, never a web image. */

// Per version 1 to 10 at level M: error correction codewords per block, then [blocks, data codewords] for each group.
const QR_BLOCKS: readonly (readonly [number, readonly (readonly [number, number])[]])[] = [
  [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]],
  [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]],
];
const QR_ALIGN: readonly (readonly number[])[] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const QR_REMAINDER = [0, 7, 7, 7, 7, 7, 0, 0, 0, 0];
export const QR_MAX_BYTES = 213;

const qrCapacity = (v: number): number => QR_BLOCKS[v - 1]![1].reduce((s, [n, d]) => s + n * d, 0);

// ---- Reed-Solomon over GF(256), polynomial 0x11D --------------------------------------------------------------------------------
const QR_EXP: number[] = [], QR_LOG: number[] = new Array<number>(256).fill(0);
for (let i = 0, x = 1; i < 255; i++) { QR_EXP[i] = x; QR_LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
const qrMul = (a: number, b: number): number => (a === 0 || b === 0 ? 0 : QR_EXP[(QR_LOG[a]! + QR_LOG[b]!) % 255]!);
function qrDivisor(degree: number): number[] {
  const r = new Array<number>(degree).fill(0); r[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) { r[j] = qrMul(r[j]!, root); if (j + 1 < degree) r[j] = r[j]! ^ r[j + 1]!; }
    root = qrMul(root, 2);
  }
  return r;
}
function qrRemainder(data: readonly number[], div: readonly number[]): number[] {
  const r = new Array<number>(div.length).fill(0);
  for (const b of data) {
    const f = b ^ r.shift()!; r.push(0);
    for (let i = 0; i < div.length; i++) r[i] = r[i]! ^ qrMul(div[i]!, f);
  }
  return r;
}

/** The UTF-8 bytes of the text, without depending on TextEncoder (some device runtimes lack it). */
function qrUtf8(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

/** Capitals, digits and the few signs a QR code writes in half the space: printed addresses use them (blueprint 110.6 and 110.9). */
const QR_ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
/** The codewords for the text at the smallest version that holds it, data and error correction interleaved. */
function qrCodewords(text: string): { version: number; words: number[] } | null {
  const small = text !== "" && [...text].every((c) => QR_ALNUM.includes(c)), bytes = small ? [] : qrUtf8(text), size = small ? Math.floor(text.length / 2) * 11 + (text.length % 2) * 6 : bytes.length * 8, count = (v: number): number => (small ? (v < 10 ? 9 : 11) : v < 10 ? 8 : 16);
  let version = 0;
  for (let v = 1; v <= 10; v++) { if (4 + count(v) + size <= qrCapacity(v) * 8) { version = v; break; } }
  if (!version) return null;
  const cap = qrCapacity(version) * 8, bits: number[] = [];
  const put = (val: number, n: number): void => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(small ? 2 : 4, 4); put(small ? text.length : bytes.length, count(version));
  for (const b of bytes) put(b, 8);
  if (small) for (let i = 0; i < text.length; i += 2) { const a = QR_ALNUM.indexOf(text[i]!); if (i + 1 < text.length) put(a * 45 + QR_ALNUM.indexOf(text[i + 1]!), 11); else put(a, 6); }
  put(0, Math.min(4, cap - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  const [ec, groups] = QR_BLOCKS[version - 1]!, div = qrDivisor(ec), blocks: number[][] = [], ecs: number[][] = [];
  let at = 0;
  for (const [n, d] of groups) for (let i = 0; i < n; i++) { const blk = data.slice(at, at + d); at += d; blocks.push(blk); ecs.push(qrRemainder(blk, div)); }
  const words: number[] = [], longest = Math.max(...blocks.map((b) => b.length));
  for (let i = 0; i < longest; i++) for (const b of blocks) if (i < b.length) words.push(b[i]!);
  for (let i = 0; i < ec; i++) for (const e of ecs) words.push(e[i]!);
  return { version, words };
}

// ---- The matrix -----------------------------------------------------------------------------------------------------------------
class QrGrid {
  readonly size: number; readonly dark: boolean[][]; readonly fixed: boolean[][];
  constructor(readonly version: number) {
    this.size = version * 4 + 17;
    this.dark = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
    this.fixed = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
  }
  set(x: number, y: number, on: boolean): void { this.dark[y]![x] = on; this.fixed[y]![x] = true; }
}

function qrFunctionPatterns(g: QrGrid): void {
  const n = g.size;
  for (let i = 0; i < n; i++) { g.set(6, i, i % 2 === 0); g.set(i, 6, i % 2 === 0); }
  const finder = (cx: number, cy: number): void => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < n && y >= 0 && y < n) g.set(x, y, d !== 2 && d !== 4);
    }
  };
  finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
  const al = QR_ALIGN[g.version - 1]!, last = al.length - 1;
  for (let i = 0; i <= last; i++) for (let j = 0; j <= last; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) g.set(al[i]! + dx, al[j]! + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  qrFormatBits(g, 0);
  if (g.version >= 7) {
    let rem = g.version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (g.version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const on = ((bits >>> i) & 1) === 1, a = n - 11 + (i % 3), b = Math.floor(i / 3);
      g.set(a, b, on); g.set(b, a, on);
    }
  }
}

function qrFormatBits(g: QrGrid, mask: number): void {
  const data = (0 << 3) | mask;              // level M is 00
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412, n = g.size, bit = (i: number): boolean => ((bits >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) g.set(8, i, bit(i));
  g.set(8, 7, bit(6)); g.set(8, 8, bit(7)); g.set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) g.set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) g.set(n - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) g.set(8, n - 15 + i, bit(i));
  g.set(8, n - 8, true);
}

function qrPlace(g: QrGrid, words: readonly number[]): void {
  const n = g.size, total = words.length * 8 + QR_REMAINDER[g.version - 1]!;
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - k : k;
      if (!g.fixed[y]![x] && i < total) { g.dark[y]![x] = i < words.length * 8 && ((words[i >>> 3]! >>> (7 - (i & 7))) & 1) === 1; i++; }
    }
  }
}

const QR_MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];
function qrApplyMask(g: QrGrid, m: number): void {
  for (let y = 0; y < g.size; y++) for (let x = 0; x < g.size; x++) if (!g.fixed[y]![x] && QR_MASKS[m]!(x, y)) g.dark[y]![x] = !g.dark[y]![x];
}

/** The standard's penalty for a finished matrix (rules N1 to N4), counting finder-like patterns by runs with the light border
 *  outside the symbol, as the reference encoder does. */
function qrPenalty(g: QrGrid): number {
  const n = g.size, d = g.dark;
  let score = 0;
  const addRun = (len: number, h: number[]): void => { if (h[0] === 0) len += n; h.pop(); h.unshift(len); };
  const patterns = (h: readonly number[]): number => {
    const k = h[1]!, core = k > 0 && h[2] === k && h[3] === k * 3 && h[4] === k && h[5] === k;
    return (core && h[0]! >= k * 4 && h[6]! >= k ? 1 : 0) + (core && h[6]! >= k * 4 && h[0]! >= k ? 1 : 0);
  };
  const line = (at: (i: number) => boolean): void => {
    let color = false, run = 0;
    const h = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      if (at(i) === color) { run++; if (run === 5) score += 3; else if (run > 5) score++; }
      else { addRun(run, h); if (!color) score += patterns(h) * 40; color = at(i); run = 1; }
    }
    if (color) { addRun(run, h); run = 0; }
    run += n; addRun(run, h); score += patterns(h) * 40;
  };
  for (let y = 0; y < n; y++) line((x) => d[y]![x]!);
  for (let x = 0; x < n; x++) line((y) => d[y]![x]!);
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const c = d[y]![x]; if (c === d[y]![x + 1] && c === d[y + 1]![x] && c === d[y + 1]![x + 1]) score += 3;
  }
  let darkCount = 0;
  for (const row of d) for (const c of row) if (c) darkCount++;
  const total = n * n;
  return score + (Math.floor((Math.abs(darkCount * 20 - total * 10) + total - 1) / total) - 1) * 10;
}

/** The QR matrix for a text (true is dark), with its version and mask; null when the text is longer than QR_MAX_BYTES. */
export function qrMatrix(text: string, forceMask?: number): { version: number; mask: number; rows: boolean[][] } | null {
  const cw = qrCodewords(text);
  if (!cw) return null;
  let best: { mask: number; rows: boolean[][] } | null = null, bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    if (forceMask !== undefined && m !== forceMask) continue;
    const g = new QrGrid(cw.version);
    qrFunctionPatterns(g); qrPlace(g, cw.words); qrApplyMask(g, m); qrFormatBits(g, m);
    const s = qrPenalty(g);
    if (s < bestScore) { bestScore = s; best = { mask: m, rows: g.dark.map((r) => r.slice()) }; }
  }
  return { version: cw.version, mask: best!.mask, rows: best!.rows };
}

/** The QR as an SVG (one path, currentColor, a quiet zone of four modules) with its accessible name; "" when the text is too long. */
export function qrSvg(text: string, label: string, esc: (s: string) => string): string {
  const q = qrMatrix(text);
  if (!q) return "";
  const n = q.rows.length, size = n + 8;
  let path = "";
  q.rows.forEach((row, y) => row.forEach((on, x) => { if (on) path += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  return `<svg class="qr-code" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" class="qr-bg"/><path d="${path}" fill="currentColor"/></svg>`;
}
