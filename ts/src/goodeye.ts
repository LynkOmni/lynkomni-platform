/** The camera above the scale (LynkPOS; rules in catalog/till.v1.json self.eye): what lies on the plate is compared with looks the shop's own
 *  staff took of its own goods, on the device itself. It only suggests and the shopper decides. A picture is turned into a few numbers about
 *  colour, surface and shape at once and is never kept or sent; those numbers cannot be turned back into a picture. How often it is right is
 *  measured on the shop's own looks and shown, never promised. */
import { TILL_RULES } from "./till.generated.js";

export interface GePic { w: number; h: number; data: ArrayLike<number> }
export interface GeKnown { sku: string; looks: number[][] }
export interface GeGuess { sku: string; away: number }
const GE = TILL_RULES.self.eye, GE_HUES = 12;

/** Colour, surface and shape of what lies on the plate, as whole numbers; null when nothing lies there. The plate at the edge tells the colour of the light. */
export function geLook(p: GePic): number[] | null {
  const { w, h, data: D } = p, at = (x: number, y: number, c: number): number => D[(y * w + x) * 4 + c]!, edge: number[][] = [[], [], []]; if (w < 16 || h < 16) return null;
  for (let c = 0; c < 3; c++) { for (let x = 0; x < w; x++) edge[c]!.push(at(x, 0, c), at(x, h - 1, c)); for (let y = 1; y < h - 1; y++) edge[c]!.push(at(0, y, c), at(w - 1, y, c)); edge[c]!.sort((a, b) => a - b); }
  const plate = edge.map((e) => Math.max(1, e[e.length >> 1]!)), light = (plate[0]! + plate[1]! + plate[2]!) / 3, gain = plate.map((v) => Math.min(2, Math.max(0.5, light / v)) * Math.min(3, 200 / light));
  const px = new Float64Array(w * h * 3), on = new Uint8Array(w * h); let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let off = 0; for (let c = 0; c < 3; c++) { const v = Math.min(255, at(x, y, c) * gain[c]!); px[i * 3 + c] = v; off += Math.abs(v - Math.min(255, plate[c]! * gain[c]!)); } if (off > 75) { on[i] = 1; n++; sx += x; sy += y; } }
  if (n < w * h * 0.02) return null;
  const hue = new Array<number>(GE_HUES).fill(0), grey = [0, 0, 0]; let sat = 0, lit = 0, lit2 = 0, xx = 0, yy = 0, xy = 0, near = 0, wide = 0, k = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!on[i]) continue; const r = px[i * 3]!, g = px[i * 3 + 1]!, b = px[i * 3 + 2]!, hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, s = hi ? d / hi : 0, L = (r + g + b) / 3; sat += s; lit += L; lit2 += L * L; const u = x - sx / n, v = y - sy / n; xx += u * u; yy += v * v; xy += u * v;
    if (s < 0.18 || hi < 24) grey[L < 70 ? 0 : L < 150 ? 1 : 2]!++; else { const a = ((((hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360) / 360) * GE_HUES - 0.5, q = Math.floor(a), f = a - q; hue[(q + GE_HUES) % GE_HUES]! += 1 - f; hue[(q + 1) % GE_HUES]! += f; }
    if (x + 2 < w && y + 2 < h && on[i + 2] && on[i + 2 * w]) { const lum = (j: number): number => (px[j * 3]! + px[j * 3 + 1]! + px[j * 3 + 2]!) / 3; near += Math.abs(lum(i + 1) - L) + Math.abs(lum(i + w) - L); wide += Math.abs(lum(i + 2) - L) + Math.abs(lum(i + 2 * w) - L); k++; }
  }
  const mean = lit / n, spread = Math.sqrt(Math.max(0, lit2 / n - mean * mean)), half = (xx - yy) / 2, arm = Math.sqrt(half * half + xy * xy), mid = (xx + yy) / 2, long = mid + arm > 0 ? Math.sqrt(Math.max(0, mid - arm) / (mid + arm)) : 1, R = Math.round;
  return [...hue.map((v) => R((v / n) * 1000)), ...grey.map((v) => R((v / n) * 1000)), R((sat / n) * 1000), R(mean * 3.9), R(spread * 6), R(Math.min(1000, (near / Math.max(1, k)) * 14)), R(Math.min(1000, (wide / Math.max(1, k)) * 9)), R(long * 1000)];
}
/** How far apart two looks are: 0 for the same, around 1,000 for nothing alike. A colour one step along the wheel is near, not foreign. */
export function geAway(a: readonly number[], b: readonly number[]): number {
  let colour = 0; for (let i = 0; i < GE_HUES; i++) { const s = (x: readonly number[]): number => x[(i + GE_HUES - 1) % GE_HUES]! * 0.25 + x[i]! * 0.5 + x[(i + 1) % GE_HUES]! * 0.25; colour += Math.abs(s(a) - s(b)); } for (let i = GE_HUES; i < GE_HUES + 3; i++) colour += Math.abs(a[i]! - b[i]!) * 0.7;
  const d = (i: number): number => Math.abs(a[GE_HUES + 3 + i]! - b[GE_HUES + 3 + i]!); return Math.round(colour / 2 * 0.8 + d(0) * 0.25 + d(1) * 0.12 + d(2) * 0.15 + d(3) * 0.2 + d(4) * 0.2 + d(5) * 0.35);
}

export class LiveGoodEye {
  known: GeKnown[] = [];
  /** A member of staff shows a good, from several sides. The oldest look makes room for a new one. */
  teach(sku: string, p: GePic): { ok: boolean; why?: string; looks: number } { const l = geLook(p), k = this.known.find((x) => x.sku === sku) ?? { sku, looks: [] }; if (!l) return { ok: false, why: "nothing", looks: k.looks.length }; if (!this.known.includes(k)) this.known.push(k); k.looks.push(l); if (k.looks.length > GE.looks_most) k.looks.shift(); return { ok: true, looks: k.looks.length }; }
  forget(sku: string): void { this.known = this.known.filter((k) => k.sku !== sku); }
  /** Goods with enough looks, nearest first. */
  private near(l: readonly number[], K: readonly GeKnown[]): GeGuess[] { return K.filter((k) => k.looks.length >= GE.looks_least).map((k) => { const d = k.looks.map((x) => geAway(l, x)).sort((a, b) => a - b); return { sku: k.sku, away: Math.round((d[0]! * 2 + d[1]!) / 3) }; }).sort((a, b) => a.away - b.away || (a.sku < b.sku ? -1 : 1)); }
  /** What it may be: at most three, nothing that is too far, and one alone only when nothing else comes near. Null when the plate is empty. */
  guess(p: GePic): GeGuess[] | null { const l = geLook(p); if (!l) return null; const g = this.near(l, this.known).filter((x) => x.away <= GE.far).slice(0, GE.show); return g.length > 1 && g[0]!.away <= GE.sure && g[1]!.away - g[0]!.away >= GE.apart * 2 ? g.slice(0, 1) : g; }
  /** Each look is tried against all the others: how many were right at once, and among those shown. Null while there are too few to say. */
  measured(): { of: number; first: number; shown: number } | null { let of = 0, first = 0, shown = 0; for (const k of this.known) if (k.looks.length > GE.looks_least) for (const l of k.looks) { const g = this.near(l, this.known.map((x) => (x === k ? { sku: x.sku, looks: x.looks.filter((y) => y !== l) } : x))).filter((x) => x.away <= GE.far).slice(0, GE.show); of++; if (g[0]?.sku === k.sku) first++; if (g.some((x) => x.sku === k.sku)) shown++; } return of >= GE.measure_from && this.known.length > 1 ? { of, first, shown } : null; }
}
/** One picture out of the open camera, the middle square, small; the browser forgets it with the function. */
export function geGrab(v: HTMLVideoElement): GePic | null { const s = Math.min(v.videoWidth, v.videoHeight), n = GE.side; if (!s) return null; const c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d", { willReadFrequently: true }); if (!x) return null; x.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, n, n); return { w: n, h: n, data: x.getImageData(0, 0, n, n).data }; }

/** Drawn goods for the practice screens and the tests: never a photo, and always labelled Sample. `turn` moves them, turns them and changes the light. */
export type GeDrawn = "apples" | "bananas" | "tomatoes" | "limes" | "aubergines" | "nothing";
export function geDrawn(what: GeDrawn, turn: number): GePic {
  const n = GE.side, data = new Uint8ClampedArray(n * n * 4); let s = (turn * 7919 + 17) % 2_147_483_647; const rnd = (): number => (s = (s * 48_271) % 2_147_483_647) / 2_147_483_647; for (let i = 0; i < 9; i++) rnd();
  const warm = 0.9 + rnd() * 0.2, lamp = 0.75 + rnd() * 0.3, tilt = rnd() * Math.PI, dx = (rnd() - 0.5) * 8, dy = (rnd() - 0.5) * 8, size = 0.9 + rnd() * 0.25, LONG: Record<GeDrawn, [number, number]> = { apples: [11, 10], bananas: [23, 6], tomatoes: [11, 10], limes: [9, 7], aubergines: [21, 9], nothing: [0, 0] }, [a, b] = LONG[what], many = what === "apples" || what === "tomatoes" || what === "limes" ? 3 : 1;
  const spots = Array.from({ length: many }, (_, i) => ({ x: n / 2 + dx + (many > 1 ? Math.cos(tilt + i * 2.1) * 12 : 0), y: n / 2 + dy + (many > 1 ? Math.sin(tilt + i * 2.1) * 12 : 0), t: tilt + i * 1.3 }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let c = [205, 205, 205]; for (const q of spots) { const u = (x - q.x) * Math.cos(q.t) + (y - q.y) * Math.sin(q.t), v0 = -(x - q.x) * Math.sin(q.t) + (y - q.y) * Math.cos(q.t), v = what === "bananas" ? v0 - (u * u) / 60 + 2 : v0, r = (u * u) / (a * a * size * size) + (v * v) / (b * b * size * size); if (r >= 1 || !a) continue; const shade = 0.55 + 0.45 * Math.sqrt(1 - r), g = Math.sin(u * 1.4 + q.t * 5) > 0.35;
      c = what === "apples" ? (g ? [214, 150, 60] : [178, 34, 40]) : what === "tomatoes" ? [222, 48, 26] : what === "bananas" ? (Math.abs(u) > a * size * 0.86 ? [92, 70, 34] : [238, 204, 52]) : what === "limes" ? [96, 158, 44] : Math.abs(u) > a * size * 0.8 && u > 0 ? [70, 120, 50] : [62, 28, 74]; c = c.map((z) => z * shade); if (r < 0.12 && what !== "apples") c = c.map((z) => z * 0.7 + 72); }
    const i = (y * n + x) * 4, z = (rnd() - 0.5) * 10; data[i] = c[0]! * lamp * warm + z; data[i + 1] = c[1]! * lamp + z; data[i + 2] = (c[2]! * lamp) / warm + z; data[i + 3] = 255;
  } return { w: n, h: n, data };
}
