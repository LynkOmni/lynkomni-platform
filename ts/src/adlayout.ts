/** Ready layouts for an ad (LynkAds, ADS piece 13; improvements 10, 12, 68, 73, 75): where the photo, the words, the price, the logo and the code stand in any size, and how
 *  they are painted. Original LynkOmni designs. Words stand only on a panel, never on the photo, and are never cut: what does not fit is said. Rules: catalog/ad-layouts.v1.json. */
import { AD_LAYOUTS } from "./adlayouts.generated.js";
import type { ModePalette } from "./branding.js";

export type LayId = "event" | "new" | "opening" | "sale" | "season";
export type LayBox = [number, number, number, number];
export interface LayParts { head: string; text: string; price: string; until: string; tag: string; shop: string; button: string; qr: readonly (readonly boolean[])[] | null; rtl: boolean }
export interface LayPlan { photo: LayBox | null; panel: LayBox; words: LayBox; badge: [number, number, number] | null; button: LayBox | null; logo: LayBox | null; qr: LayBox | null }
/** What a canvas must be able to do; the tests hand in one that only writes down. */
export type LayPen = Pick<CanvasRenderingContext2D, "fillStyle" | "font" | "direction" | "textAlign" | "textBaseline" | "fillRect" | "beginPath" | "moveTo" | "lineTo" | "arc" | "arcTo" | "closePath" | "fill" | "save" | "restore" | "clip" | "fillText"> & { measureText(s: string): { width: number }; drawImage(img: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void };

export const adLayoutIds = (): readonly LayId[] => AD_LAYOUTS.layouts as unknown as readonly LayId[];
const ALY_FONT = (px: number, bold: boolean): string => `${bold ? 700 : 500} ${px}px ${bold ? "Montserrat" : "Inter"}, "Noto Sans Arabic", "Noto Sans Hebrew", "Noto Sans Devanagari", "Noto Sans Bengali", "Noto Sans Tamil", "Noto Sans Thai", "Noto Sans Ethiopic", sans-serif`;
const alyBox = (x: number, y: number, w: number, h: number): LayBox => [Math.round(x), Math.round(y), Math.round(w), Math.round(h)];
/** Where everything stands in w by h. photo: whether there is one. */
export function adLayoutPlan(id: LayId, w: number, h: number, has: { photo: boolean; price: boolean; button: boolean; logo: boolean; qr: boolean; rtl: boolean }): LayPlan {
  const r = w / h, pad = Math.max(4, Math.round(Math.min(w, h) * 0.06)); let photo: LayBox | null = null, panel: LayBox = [0, 0, w, h], button: LayBox | null = null, logo: LayBox | null = null, qr: LayBox | null = null;
  if (r >= 2.6) { if (has.photo) { const p = Math.round(Math.min(h * (h < 100 ? 1 : 1.35), w * 0.3)); photo = [0, 0, p, h]; panel = [p, 0, w - p, h]; } }
  else if (r > 1.2) { if (has.photo) { const p = Math.round(w * 0.46); photo = [0, 0, p, h]; panel = [p, 0, w - p, h]; } }
  else if (has.photo) { const p = Math.round(r < 0.45 ? Math.min(h * 0.4, w * 1.2) : h * (id === "event" ? 0.48 : 0.56)); photo = [0, 0, w, p]; panel = [0, p, w, h - p]; }
  let [x, y, pw, ph] = panel; x += pad; y += pad; pw -= 2 * pad; ph -= 2 * pad; const strip = r >= 2.6, small = Math.min(w, h) < 100;
  if (has.button) { if (strip) { const b = Math.round(Math.min(pw * 0.3, h * 2.2)), bh = Math.round(Math.min(ph, h * 0.5)); button = alyBox(x + pw - b, y + (ph - bh) / 2, b, bh); pw -= b + pad; } else { const bh = Math.max(16, Math.round(Math.min(ph * 0.17, w * 0.13))); button = alyBox(x, y + ph - bh, Math.min(pw, Math.max(bh * 3.4, pw * 0.5)), bh); ph -= bh + pad; } }
  if (has.qr && !strip) { const q = Math.round(Math.min(pw * 0.3, ph * 0.45)); qr = alyBox(x + pw - q, y + ph - q, q, q); }
  if (has.logo && !small && !strip) { const l = Math.round(Math.min(pw * 0.34, ph * 0.18, w * 0.2)); if (l >= 14) { logo = alyBox(x, y, pw, l); y += l + Math.round(pad / 2); ph -= l + Math.round(pad / 2); } }
  const words = alyBox(x, y, pw, ph); let badge: [number, number, number] | null = null;
  const q = photo ? Math.round(Math.min(photo[2], photo[3]) * (id === "sale" ? 0.24 : 0.18)) : 0; if (has.price && photo && q >= 26) { badge = [Math.round(photo[0] + photo[2] - q - pad / 2), Math.round(photo[1] + q + pad / 2), q]; }
  const flip = (b: LayBox | null): LayBox | null => (b && has.rtl ? [w - b[0] - b[2], b[1], b[2], b[3]] : b);
  return { photo: flip(photo), panel: flip(panel)!, words: flip(words)!, badge: badge && has.rtl ? [w - badge[0], badge[1], badge[2]] : badge, button: flip(button), logo: flip(logo), qr: flip(qr) };
}
/** The biggest letters with which this text fits a box, broken only between words (or letters, where a script has no spaces); null when even the smallest do not fit. */
export function adFitWords(measure: (s: string, px: number) => number, text: string, w: number, h: number, most: number, least: number, lang = "en"): { px: number; lines: string[] } | null {
  const said = text.trim().replace(/\s+/g, " "); if (!said) return { px: most, lines: [] };
  const seg = [...new Intl.Segmenter(lang, { granularity: "word" }).segment(said)].map((x) => x.segment).reduce<string[]>((o, s) => { if (o.length && (/^[\p{P}\p{M}]+$/u.test(s) || /[\p{Ps}\p{Pi}"'\u2018\u201c]$/u.test(o[o.length - 1]!))) o[o.length - 1] += s; else o.push(s); return o; }, []);
  for (let px = Math.floor(most); px >= least; px = Math.min(px - 1, Math.floor(px * 0.94))) {
    const lines: string[] = []; let now = "", ok = true;
    for (const s of seg) { if (measure((now + s).trim(), px) <= w) { now += s; continue; } if (now.trim()) lines.push(now.trim()); now = s.trim() ? s : ""; if (measure(now.trim(), px) > w) { ok = false; break; } }
    if (now.trim()) lines.push(now.trim()); if (ok && lines.length * px * 1.22 <= h) return { px, lines };
  }
  return null;
}
const alyRound = (g: LayPen, b: LayBox, r: number): void => { const [x, y, w, h] = b, q = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + q, y); g.arcTo(x + w, y, x + w, y + h, q); g.arcTo(x + w, y + h, x, y + h, q); g.arcTo(x, y + h, x, y, q); g.arcTo(x, y, x + w, y, q); g.closePath(); };
export interface LayPictures { photo: { img: CanvasImageSource; w: number; h: number } | null; logo: { img: CanvasImageSource; w: number; h: number } | null }
/** Paints it and says which words did not fit: "head", "text", "price", "button", "until". move: 0 to 1, how far the slow zoom of a video is. */
export function adPaint(g: LayPen, id: LayId, w: number, h: number, p: LayParts, pic: LayPictures, c: ModePalette, lang: string, move = 0): string[] {
  const brand = id === "sale" || id === "opening" || id === "event", bg = brand ? c.fill : c.subtle, fg = brand ? c.on_fill : c.on_subtle, bad: string[] = [], a = adLayoutPlan(id, w, h, { photo: pic.photo !== null, price: Boolean(p.price), button: Boolean(p.button), logo: Boolean(pic.logo || p.shop), qr: p.qr !== null, rtl: p.rtl });
  const put = (what: string, text: string, box: LayBox, most: number, bold: boolean, colour: string, center = false): number => {
    if (!text.trim()) return 0; const f = adFitWords((s, px) => { g.font = ALY_FONT(px, bold); return g.measureText(s).width; }, text, box[2], box[3], Math.max(9, most), 9, lang); if (!f) { bad.push(what); return 0; }
    g.font = ALY_FONT(f.px, bold); g.fillStyle = colour; g.direction = p.rtl ? "rtl" : "ltr"; g.textBaseline = "alphabetic"; g.textAlign = center ? "center" : p.rtl ? "right" : "left"; const step = f.px * 1.22, x = center ? box[0] + box[2] / 2 : p.rtl ? box[0] + box[2] : box[0], top = center ? box[1] + (box[3] - step * f.lines.length) / 2 : box[1]; f.lines.forEach((s, n) => g.fillText(s, x, top + step * n + f.px * 0.95)); return f.lines.length * step;
  };
  g.fillStyle = bg; g.fillRect(0, 0, w, h); const unit = Math.min(w, h);
  if (a.photo && pic.photo) {
    const [x, y, pw, ph] = a.photo, z = 1 + 0.08 * move, k = Math.min(pic.photo.w / pw, pic.photo.h / ph) / z, sw = pw * k, sh = ph * k; g.save(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + pw, y); g.lineTo(x + pw, y + ph); g.lineTo(x, y + ph); g.closePath(); g.clip(); g.drawImage(pic.photo.img, (pic.photo.w - sw) / 2, (pic.photo.h - sh) / 2, sw, sh, x, y, pw, ph); g.restore();
    if (id === "opening") { const down = a.photo[2] === w, s = Math.max(3, unit * 0.022); g.fillStyle = c.subtle; if (down) for (let i = 0; i * s * 2 < w; i++) g.fillRect(i * s * 2, y + ph - s, s, s * 2); else for (let i = 0; i * s * 2 < h; i++) g.fillRect((p.rtl ? x : x + pw) - s, i * s * 2, s * 2, s); }      // the ribbon that is cut
    if (id === "new") { const s = Math.max(2, unit * 0.012); g.fillStyle = c.fill; if (a.photo[2] === w) g.fillRect(0, y + ph - s, w, s * 2); else g.fillRect((p.rtl ? x : x + pw) - s, 0, s * 2, h); }
  }
  if (id === "season" && unit >= 200) { const [x, y, pw, ph] = a.panel, r = unit * 0.05; g.save(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + pw, y); g.lineTo(x + pw, y + ph); g.lineTo(x, y + ph); g.closePath(); g.clip(); g.fillStyle = c.fill; for (const [i, dx] of [0, 1.7, 3.4, 5.1].entries()) { g.beginPath(); g.arc(p.rtl ? x + dx * r : x + pw - dx * r, y + ph - (3 - i) * r * 0.3 + r * 0.4, r, 0, Math.PI * 2); g.fill(); } g.restore(); }
  if (a.badge) { const [x, y, r] = a.badge; g.fillStyle = c.fill; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.fillStyle = c.on_fill; g.beginPath(); g.arc(x, y, r * 0.94, 0, Math.PI * 2); g.fill(); g.font = ALY_FONT(100, true); const one = p.price.replace(/ /g, "\u00A0"), most = Math.floor((r * 1.44 * 100) / Math.max(1, g.measureText(one).width));      /* a price is never cut in two lines */ put("price", one, alyBox(x - r * 0.74, y - r * 0.4, r * 1.48, r * 0.8), Math.min(r * 0.62, most), true, c.fill, true); }
  if (a.logo) { const [x, y, lw, lh] = a.logo; if (pic.logo) { const k = Math.min(lw / pic.logo.w, lh / pic.logo.h), dw = pic.logo.w * k; g.drawImage(pic.logo.img, 0, 0, pic.logo.w, pic.logo.h, p.rtl ? x + lw - dw : x, y, dw, pic.logo.h * k); } else put("shop", p.shop, a.logo, lh * 0.72, true, fg); }
  let [x, y, pw, ph] = a.words; const q = a.qr, narrow = q ? pw - q[2] - Math.round(unit * 0.04) : pw, strip = w / h >= 2.6, price = p.price && !a.badge ? p.price : "";
  if (p.tag && unit >= 200) { const n = put("tag", p.tag, [x, y, pw, Math.round(ph * 0.14)], Math.min(ph * 0.13, unit * 0.055), true, fg); y += n; ph -= n; }
  const sub = [p.text, p.until].filter(Boolean).join(strip ? " · " : "\n"), head = put("head", [p.head, price].filter(Boolean).join(" · "), [x, y, pw, Math.round(ph * (p.text || p.until ? (strip ? 0.6 : q ? 0.5 : 0.58) : 1))], strip ? h * 0.42 : Math.min(ph * 0.5, unit * 0.13), true, fg);
  y += head + unit * 0.012; ph -= head + unit * 0.012; const tiny = strip && h < 80;
  if (sub && !tiny) { const lines = [p.text, p.until].filter(Boolean); let top = y; for (const [n, s] of lines.entries()) { const room = (a.words[1] + a.words[3] - top) / (lines.length - n), got = put(n === lines.length - 1 && p.until ? "until" : "text", s, [x, Math.round(top), narrow, Math.floor(room)], Math.min(room * 0.8, strip ? h * 0.17 : unit * 0.06), Boolean(p.until) && n === lines.length - 1, fg); top += got + unit * 0.01; } } else if (sub) bad.push(p.until ? "until" : "text");
  if (a.button) { const [bx, by, bw, bh] = a.button; g.fillStyle = brand ? c.on_fill : c.fill; alyRound(g, a.button, bh / 2); g.fill(); put("button", p.button, [bx + bh * 0.3, by + bh * 0.16, bw - bh * 0.6, bh * 0.68], bh * 0.5, true, brand ? c.fill : c.on_fill, true); }
  if (q && p.qr) { const n = p.qr.length + 8, s = q[2] / n; g.fillStyle = "#FFFFFF"; g.fillRect(q[0], q[1], q[2], q[3]); g.fillStyle = "#000000"; p.qr.forEach((row, j) => row.forEach((on, i) => { if (on) g.fillRect(q[0] + (i + 4) * s, q[1] + (j + 4) * s, s + 0.4, s + 0.4); })); }
  return bad;
}
/** A video recorded in a browser says no length in WebM; it is written into its own place, and nothing else changes. null when the file is not such a one. */
export function adFilmLength(b: Uint8Array, ms: number): Uint8Array | null {
  const at = (i: number, ...x: number[]): boolean => x.every((v, k) => b[i + k] === v); let i = 0; while (i < Math.min(b.length, 4096) && !at(i, 0x15, 0x49, 0xa9, 0x66)) i++; if (i >= Math.min(b.length, 4096)) return null;
  const first = b[i + 4]!, n = Math.clz32(first) - 23; if (n < 1 || n > 8) return null; let size = first & ((1 << (8 - n)) - 1); for (let k = 1; k < n; k++) size = size * 256 + b[i + 4 + k]!; const from = i + 4 + n, end = from + size; for (let k = from; k < end - 1; k++) if (at(k, 0x44, 0x89)) return b;
  const more = new Uint8Array(11); more.set([0x44, 0x89, 0x88]); new DataView(more.buffer).setFloat64(3, ms); const head = new Uint8Array(8); let v = size + 11; for (let k = 7; k > 0; k--) { head[k] = v % 256; v = Math.floor(v / 256); } head[0] = 1; const out = new Uint8Array(b.length + 11 + 8 - n); out.set(b.subarray(0, i + 4)); out.set(head, i + 4); out.set(more, i + 12); out.set(b.subarray(from), i + 23); return out;
}
