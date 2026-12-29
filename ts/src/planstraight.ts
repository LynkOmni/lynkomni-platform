/** A photo of a paper drawing taken at an angle, made straight (LynkLayout 22; section 8; blueprint 64.12.12): the person puts four corners on the corners of the paper, and the
 *  picture is drawn anew as if seen from above. All on this device; the photo itself is never sent. */
export type PsPoint = readonly [number, number];
/** The eight numbers that take a point of the straight picture (0 to 1 both ways) to the photo; null when the corners do not make a four-sided shape. Corners go round from the top left. */
export function psMap(c: readonly PsPoint[]): number[] | null {
  if (c.length !== 4 || !psFair(c)) return null; const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = c as [PsPoint, PsPoint, PsPoint, PsPoint], dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1; if (Math.abs(d) < 1e-9) return null;
  const g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d; return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}
export const psAt = (m: readonly number[], u: number, v: number): [number, number] => { const w = m[6]! * u + m[7]! * v + 1; return [(m[0]! * u + m[1]! * v + m[2]!) / w, (m[3]! * u + m[4]! * v + m[5]!) / w]; };
/** Every corner turns the same way, and the shape is not a sliver. */
export function psFair(c: readonly PsPoint[]): boolean { const n = c.length; for (let i = 0; i < n; i++) { const [ax, ay] = c[i]!, [bx, by] = c[(i + 1) % n]!, [dx, dy] = c[(i + 2) % n]!; if ((bx - ax) * (dy - by) - (by - ay) * (dx - bx) < 0.002) return false; } return true; }
/** How wide and high the straight picture is, from the sides of the shape (corners as parts of a photo of w by h). */
export function psSize(c: readonly PsPoint[], w: number, h: number, most = 1400): [number, number] { const l = (a: number, b: number): number => Math.hypot((c[a]![0] - c[b]![0]) * w, (c[a]![1] - c[b]![1]) * h), W = (l(0, 1) + l(3, 2)) / 2, H = (l(0, 3) + l(1, 2)) / 2, k = Math.min(1, most / Math.max(W, H)); return [Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k))]; }
/** The straight picture, point by point, out of four-byte points. */
export function psDraw(src: Uint8ClampedArray, w: number, h: number, c: readonly PsPoint[], W: number, H: number): Uint8ClampedArray | null {
  const m = psMap(c); if (!m) return null; const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) { const [u, v] = psAt(m, (x + 0.5) / W, (y + 0.5) / H), X = Math.max(0, Math.min(w - 1.001, u * w - 0.5)), Y = Math.max(0, Math.min(h - 1.001, v * h - 0.5)), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, p = (j * w + i) * 4, q = p + (h > 1 ? w * 4 : 0), r = w > 1 ? 4 : 0; for (let k = 0; k < 3; k++) out[o + k] = (src[p + k]! * (1 - a) + src[p + r + k]! * a) * (1 - b) + (src[q + k]! * (1 - a) + src[q + r + k]! * a) * b; out[o + 3] = 255; }
  return out;
}
/** The photo made straight, as a picture; null when the corners do not fit. */
export function psPicture(im: CanvasImageSource & { width: number; height: number }, corners: readonly PsPoint[]): string | null {
  const k = Math.min(1, 2000 / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); if (!x || !w || !h) return null; x.drawImage(im, 0, 0, w, h);
  const [W, H] = psSize(corners, w, h), d = psDraw(x.getImageData(0, 0, w, h).data, w, h, corners, W, H); if (!d) return null; c.width = W; c.height = H; x.putImageData(new ImageData(d as unknown as ImageDataArray, W, H), 0, 0); return c.toDataURL("image/jpeg", 0.9);
}
