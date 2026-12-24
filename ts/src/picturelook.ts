/** What a picture looks like, for LynkMarket's search with a picture: the port of core/picture_look.py, worked out on the person's own
 *  device, so the picture never leaves it. A look describes a thing on sale, never a person. Cases: contract/vectors/market.v1.json. */
import { MARKET } from "./market.generated.js";
import type { MkListing } from "./market.js";

const PL = MARKET.picture, PL_CELLS = 8;
export interface PlLook { colours: number[]; shape: string; light: string; wide: number }
export interface PlPicture { data: ArrayLike<number>; width: number; height: number }   // RGBA, four numbers a pixel
const plFloor = (a: number, b: number): number => Math.floor(a / b), plMod = (a: number, b: number): number => ((a % b) + b) % b;
function plBin(r: number, g: number, b: number): number {
  const top = Math.max(r, g, b), low = Math.min(r, g, b), d = top - low;
  if (d * 100 < PL.grey_pct * Math.max(top, 1) || top < PL.dark) return top < PL.dark ? 0 : top < PL.light ? 1 : 2;
  const h = top === r ? plMod(plFloor(60 * (g - b), d), 360) : top === g ? 120 + plFloor(60 * (b - r), d) : 240 + plFloor(60 * (r - g), d);
  return 3 + plFloor((h + 15) % 360, 30);
}
const plHex = (bits: readonly boolean[]): string => { let s = ""; for (let i = 0; i < 64; i += 4) s += ((bits[i] ? 8 : 0) + (bits[i + 1] ? 4 : 0) + (bits[i + 2] ? 2 : 0) + (bits[i + 3] ? 1 : 0)).toString(16); return s; };
/** A big picture is made small by averaging whole blocks. */
function plSmall(p: PlPicture): PlPicture {
  const k = Math.ceil(Math.max(p.width, p.height) / PL.side), W = plFloor(p.width, k), H = plFloor(p.height, k); if (k < 2 || Math.min(W, H) < PL_CELLS) return p;
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let n = 0; for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) n += p.data[((y * k + v) * p.width + x * k + u) * 4 + c]!; data[(y * W + x) * 4 + c] = plFloor(n, k * k); }
  return { data, width: W, height: H };
}
export function plLook(big: PlPicture): PlLook | null {
  if (big.width < PL_CELLS || big.height < PL_CELLS || big.data.length < big.width * big.height * 4) return null;
  const p = plSmall(big), w = p.width, h = p.height, d = p.data;
  const at = (x: number, y: number, c: number): number => d[(y * w + x) * 4 + c]!, sum = [0, 0, 0]; let n = 0;
  for (let c = 0; c < 3; c++) { for (let x = 0; x < w; x++) sum[c]! += at(x, 0, c) + at(x, h - 1, c); for (let y = 1; y < h - 1; y++) sum[c]! += at(0, y, c) + at(w - 1, y, c); }
  const back = sum.map((v) => plFloor(v, 2 * w + 2 * (h - 2))), thing = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.max(...[0, 1, 2].map((c) => Math.abs(at(x, y, c) - back[c]!))) > PL.apart) { thing[y * w + x] = 1; n++; }
  if (n * 100 < PL.least_pct * w * h || n * 100 > PL.most_pct * w * h) thing.fill(1);
  const inRow = new Array<number>(h).fill(0), inCol = new Array<number>(w).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (thing[y * w + x]) { inRow[y]!++; inCol[x]!++; }
  let rows = inRow.flatMap((k, y) => (k * 100 >= PL.speck_pct * w ? [y] : [])), cols = inCol.flatMap((k, x) => (k * 100 >= PL.speck_pct * h ? [x] : []));
  if (!rows.length || !cols.length || rows.at(-1)! - rows[0]! + 1 < PL_CELLS || cols.at(-1)! - cols[0]! + 1 < PL_CELLS) { rows = [0, h - 1]; cols = [0, w - 1]; thing.fill(1); }
  const first = (n: number, on: (i: number) => boolean): [number, number] => { let a = n, b = -1; for (let i = 0; i < n; i++) if (on(i)) { if (b < 0) a = i; b = i; } return [a, b]; };
  const across = inRow.map((_, y) => first(w, (x) => thing[y * w + x] === 1)), down = inCol.map((_, x) => first(h, (y) => thing[y * w + x] === 1));                    // what lies inside the outline is the thing too: a pale screen, a label
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) thing[y * w + x] = across[y]![0] <= x && x <= across[y]![1] && down[x]![0] <= y && y <= down[x]![1] ? 1 : 0;
  const x0 = cols[0]!, y0 = rows[0]!, W = cols.at(-1)! - x0 + 1, H = rows.at(-1)! - y0 + 1, counts = new Array<number>(15).fill(0), shape: boolean[] = [], light: boolean[] = []; let total = 0;
  const cell = (i: number, j: number, across: number, each: (x: number, y: number) => void): void => {
    for (let y = y0 + plFloor(j * H, PL_CELLS); y < y0 + Math.max(plFloor(j * H, PL_CELLS) + 1, plFloor((j + 1) * H, PL_CELLS)); y++)
      for (let x = x0 + plFloor(i * W, across); x < x0 + Math.max(plFloor(i * W, across) + 1, plFloor((i + 1) * W, across)); x++) each(x, y);
  };
  for (let j = 0; j < PL_CELLS; j++) {
    const grey: number[] = [];
    for (let i = 0; i <= PL_CELLS; i++) { let lum = 0, area = 0; cell(i, j, PL_CELLS + 1, (x, y) => { lum += plFloor(at(x, y, 0) * 299 + at(x, y, 1) * 587 + at(x, y, 2) * 114, 1000); area++; }); grey.push(plFloor(lum, area)); }
    for (let i = 0; i < PL_CELLS; i++) light.push(grey[i]! > grey[i + 1]! + PL.flat);
    for (let i = 0; i < PL_CELLS; i++) { let got = 0, area = 0; cell(i, j, PL_CELLS, (x, y) => { area++; if (thing[y * w + x]) { got++; total++; counts[plBin(at(x, y, 0), at(x, y, 1), at(x, y, 2))]!++; } }); shape.push(got * 2 >= area); }
  }
  return { colours: counts.map((c) => plFloor(c * 1000, Math.max(total, 1))), shape: plHex(shape), light: plHex(light), wide: plFloor(W * 100, H) };
}
const plBits = (a: string, b: string): number => { let n = 0; for (let i = 0; i < 16; i++) { let v = parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16); while (v) { n += v & 1; v >>= 1; } } return plFloor(n * 1000, 64); };
/** How different two looks are, 0 (the same) to 1000. */
export function plApart(a: PlLook, b: PlLook): number {
  const colour = Math.min(1000, plFloor(a.colours.reduce((n, x, i) => n + Math.abs(x - b.colours[i]!), 0), 2)), wide = 1000 - plFloor(1000 * Math.min(a.wide, b.wide), Math.max(a.wide, b.wide, 1)), s = PL.shares_pct;
  return plFloor(colour * s.colours + plBits(a.shape, b.shape) * s.shape + plBits(a.light, b.light) * s.light + wide * s.wide, 100);
}
/** The items on sale that look most like the picture, the closest first; none when nothing is close enough. */
export function plAlike(mine: PlLook | null, listings: readonly MkListing[], shown: (x: MkListing) => boolean): string[] {
  return mine ? listings.filter((x) => shown(x) && x.looks?.length).map((x) => ({ id: x.id, d: Math.min(...x.looks!.map((k) => plApart(mine, k))) })).filter((x) => x.d <= PL.most_apart).sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1)).slice(0, PL.show).map((x) => x.id) : [];
}
