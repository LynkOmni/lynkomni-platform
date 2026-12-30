/** A photo of a paper on its way to the reader (LynkRian, 29 December 2026): made grey and no wider than the reader needs, on the person's own device. The picture goes only to the business's own
 *  computer (services/rian_host.py photo), which keeps neither it nor its words; without one nothing is read and nothing is guessed. */
import { RIAN_CHAT } from "./rianchat.generated.js";
import { rpRead } from "./rianphoto.js";
import type { RpWord } from "./rianphoto.js";
import type { RfLook, RfResult } from "./riandocs.js";

export const RX_WIDE = 1600, RX_MOST = 25_000_000;
/** The business's own computer: the grey picture in, the rows out. */
export type RxReader = (w: number, h: number, grey: Uint8Array) => Promise<ReturnType<typeof rpRead>>;
export const rxIs = (b: Uint8Array): boolean => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff || b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 || String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
/** The size a picture is read at: never wider than the reader needs, never larger than it was. */
export function rxSize(w: number, h: number): [number, number] { const f = Math.min(1, RX_WIDE / w); return [Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f))]; }
/** Colours as grey, in whole numbers; what is see-through is paper. */
export function rxGrey(rgba: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(rgba.length / 4); for (let i = 0; i < out.length; i++) { const a = rgba[4 * i + 3]!, g = (77 * rgba[4 * i]! + 150 * rgba[4 * i + 1]! + 29 * rgba[4 * i + 2]!) >> 8; out[i] = Math.floor((g * a + 255 * (255 - a)) / 255); } return out;
}
/** Reads a photo the person chose, or says why not. The small picture beside the questions stays on this device. */
export async function rxRead(bytes: Uint8Array, read: RxReader | null): Promise<RfResult> {
  if (!read) return { ok: false, why: "none" }; if (bytes.length > RX_MOST) return { ok: false, why: "too_big" };
  try {
    const pic = await createImageBitmap(new Blob([bytes as unknown as ArrayBuffer])), [w, h] = rxSize(pic.width, pic.height), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true })!; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(pic, 0, 0, w, h);
    const r = await read(w, h, rxGrey(x.getImageData(0, 0, w, h).data)); return r.ok ? { ok: true, text: "", pages: 1, left_out: 0, photo: r.rows, picture: { src: c.toDataURL("image/jpeg", 0.8), ratio: `${w} / ${h}` } } : { ok: false, why: "unclear" };
  } catch { return { ok: false, why: "broken" }; }
}

/** A made-up bill to try the check with: two readings of it as a reader gives them, one figure in doubt, one sum that proves itself. No reader runs here; the check of the readings is the real one. */
/** The finished picture with the line that says AI made it, drawn on the picture itself, so it goes with every copy. */
export async function rxMark(src: string, label: string): Promise<{ src: string; ratio: string }> {
  const pic = new Image(); pic.src = src; await pic.decode(); const w = pic.naturalWidth, h = pic.naturalHeight, c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d")!, px = Math.round(Math.min(w, h) / 28); x.drawImage(pic, 0, 0, w, h);
  x.font = `600 ${px}px sans-serif`; const wide = x.measureText(label).width + px * 1.4; x.fillStyle = "rgba(0,0,0,0.62)"; x.fillRect(w - wide, h - px * 2, wide, px * 2); x.fillStyle = "#fff"; x.fillText(label, w - wide + px * 0.7, h - px * 0.65); return { src: c.toDataURL("image/png"), ratio: `${w} / ${h}` };
}
/** The sandbox's one sample picture: a desk with a lamp and two books, in the asked shape. It is the same for every wish. */
export function rxSampleMade(w: number, h: number): string {
  const s = Math.min(w, h) / 768, scene = `<g transform="translate(${w / 2} ${h * 0.62}) scale(${s})"><rect x="-260" y="0" width="520" height="26" rx="8" fill="#2f5fa8"/><rect x="-236" y="26" width="24" height="170" fill="#24508f"/><rect x="212" y="26" width="24" height="170" fill="#24508f"/><path d="M-150 0v-14h70v14zM-119 -14v-130l60 -50" fill="none" stroke="#3b3b45" stroke-width="10" stroke-linejoin="round"/><path d="M-90 -214l62 -34 34 70z" fill="#f2b632"/><rect x="40" y="-34" width="150" height="34" rx="4" fill="#c8553d"/><rect x="54" y="-66" width="124" height="32" rx="4" fill="#4b9b7a"/></g>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#f4e9da"/><rect y="${h * 0.62 + 196 * s}" width="${w}" height="${h}" fill="#e2cfb4"/>${scene}</svg>`)}`;
}
/** Any picture for a question about it: at most side_max wide and high, drawn afresh, so the place and camera it was made with are gone. Null when it cannot be opened. */
export async function rxLook(bytes: Uint8Array): Promise<RfLook | null> {
  if (bytes.length > RX_MOST) return null; const P = RIAN_CHAT.picture;
  try {
    const pic = await createImageBitmap(new Blob([bytes as unknown as ArrayBuffer])), f = Math.min(1, P.side_max / Math.max(pic.width, pic.height)), w = Math.max(1, Math.round(pic.width * f)), h = Math.max(1, Math.round(pic.height * f)), c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(pic, 0, 0, w, h);
    for (const q of [0.88, 0.75, 0.6, 0.4]) { const src = c.toDataURL("image/jpeg", q); if (src.length * 3 / 4 <= P.bytes_max) return { src, ratio: `${w} / ${h}` }; } return null;
  } catch { return null; }
}
export function rxSample(): { name: string; file: RfResult } {
  const lines = [["Kivu", "Paper"], ["No", "1047"], ["Paper", "20", "650", "13,000"], ["Ink", "15", "420", "6,300"], ["Pens", "8", "95", "760"]], at = [40, 200, 330, 470];
  const words = (miss: Record<string, [string, number]>): RpWord[] => lines.flatMap((l, r) => l.map((text, i) => { const [says, sure] = miss[text] ?? [text, 96]; return { text: says, sure, x: at[i]!, y: 40 + 60 * r, w: 16 * text.length, h: 26, line: String(r) }; }));
  const r = rpRead(words({ 1047: ["1047", 61] }), words({ 1047: ["1041", 58] })), svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 620 340"><rect width="620" height="340" fill="#f4f1ea"/><g font-family="monospace" font-size="27" fill="#333" transform="rotate(-1 300 170)">${lines.flatMap((l, n) => l.map((x, i) => `<text x="${at[i]}" y="${62 + 60 * n}">${x}</text>`)).join("")}</g><path d="M246 104l20 26" stroke="#8a8478" stroke-width="7" opacity=".7"/></svg>`;
  return { name: "Sample.jpg", file: r.ok ? { ok: true, text: "", pages: 1, left_out: 0, photo: r.rows, picture: { src: `data:image/svg+xml,${encodeURIComponent(svg)}`, ratio: "620 / 340" } } : { ok: false, why: "unclear" } };
}
