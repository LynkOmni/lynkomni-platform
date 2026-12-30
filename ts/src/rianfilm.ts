/** Moments of a film for a question about it (catalog/rian-chat.v1.json picture.film). The film stays on the device: only the parts of the file that
 *  hold a few whole pictures are read, the device's own decoder opens them, and they are put on one sheet in order, each with its time. The sound is
 *  never read. MP4 and MOV, the kinds phones make. */
import { RIAN_CHAT } from "./rianchat.generated.js";
import type { RfResult } from "./riandocs.js";

export interface RyFilm { codec: string; config: Uint8Array | null; w: number; h: number; turn: number; seconds: number; /** The whole pictures in it: where each stands in the file and when it shows. */ at: { from: number; size: number; s: number }[] }
const ryU32 = (b: Uint8Array, i: number): number => ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0, ryU64 = (b: Uint8Array, i: number): number => ryU32(b, i) * 2 ** 32 + ryU32(b, i + 4), ryName = (b: Uint8Array, i: number): string => String.fromCharCode(...b.subarray(i, i + 4)), ryHex = (n: number): string => n.toString(16).padStart(2, "0");
export const ryIs = (b: Uint8Array): boolean => b.length >= 12 && ryName(b, 4) === "ftyp";
interface RyBox { name: string; from: number; to: number }
function ryBoxes(b: Uint8Array, from: number, to: number): RyBox[] {
  const out: RyBox[] = []; let i = from;
  while (i + 8 <= to) { let n = ryU32(b, i), head = 8; if (n === 1 && i + 16 <= to) { n = ryU64(b, i + 8); head = 16; } if (n === 0) n = to - i; if (n < head || i + n > to) break; out.push({ name: ryName(b, i + 4), from: i + head, to: i + n }); i += n; }
  return out;
}
/** What the film's table of contents says, or null for one this device's rules do not know. */
export function ryRead(b: Uint8Array): RyFilm | null {
  const inside = (x: RyBox, ...path: string[]): RyBox | undefined => path.reduce<RyBox | undefined>((at, name) => at && ryBoxes(b, at.from, at.to).find((y) => y.name === name), x);
  for (const trak of ryBoxes(b, 0, b.length).filter((x) => x.name === "trak")) {
    const mdia = inside(trak, "mdia"), kind = mdia && inside(mdia, "hdlr"), mdhd = mdia && inside(mdia, "mdhd"), stbl = mdia && inside(mdia, "minf", "stbl"), tkhd = inside(trak, "tkhd"); if (!kind || ryName(b, kind.from + 8) !== "vide" || !mdhd || !stbl || !tkhd) continue;
    const long = b[mdhd.from] === 1, scale = ryU32(b, mdhd.from + (long ? 20 : 12)), length = long ? ryU64(b, mdhd.from + 24) : ryU32(b, mdhd.from + 16), M = tkhd.from + (b[tkhd.from] === 1 ? 52 : 40), a = ryU32(b, M) | 0, m = ryU32(b, M + 4) | 0, turn = a > 0 ? 0 : a < 0 ? 180 : m > 0 ? 90 : 270;
    const box = (name: string): RyBox | undefined => inside(stbl, name), stsd = box("stsd"), stts = box("stts"), stsc = box("stsc"), stsz = box("stsz"), stco = box("stco"), co64 = box("co64"), stss = box("stss"); if (!stsd || !stts || !stsc || !stsz || !(stco || co64) || !scale) continue;
    const entry = ryBoxes(b, stsd.from + 8, stsd.to)[0]; if (!entry) continue; const w = (b[entry.from + 24]! << 8) | b[entry.from + 25]!, h = (b[entry.from + 26]! << 8) | b[entry.from + 27]!, own = ryBoxes(b, entry.from + 78, entry.to), part = (name: string): Uint8Array | null => { const x = own.find((y) => y.name === name); return x ? b.slice(x.from, x.to) : null; };
    const avc = part("avcC"), hevc = part("hvcC"), vp = part("vpcC"), av1 = part("av1C"); let codec = "", config: Uint8Array | null = null;
    if (/^avc/.test(entry.name) && avc) { codec = `${entry.name}.${ryHex(avc[1]!)}${ryHex(avc[2]!)}${ryHex(avc[3]!)}`; config = avc; }
    else if (/^(hvc1|hev1)$/.test(entry.name) && hevc) { let f = ryU32(hevc, 2), back = 0; for (let i = 0; i < 32; i++) { back = back * 2 + (f & 1); f >>>= 1; } const more = [...hevc.subarray(6, 12)]; while (more.length && !more[more.length - 1]) more.pop(); codec = [entry.name, `${["", "A", "B", "C"][hevc[1]! >> 6]}${hevc[1]! & 31}`, back.toString(16), `${hevc[1]! & 32 ? "H" : "L"}${hevc[12]!}`, ...more.map((x) => x.toString(16))].join("."); config = hevc; }
    else if (entry.name === "vp09" && vp) codec = `vp09.${String(vp[4]).padStart(2, "0")}.${String(vp[5]).padStart(2, "0")}.${String(vp[6]! >> 4).padStart(2, "0")}`;
    else if (entry.name === "av01" && av1) codec = `av01.${av1[1]! >> 5}.${String(av1[1]! & 31).padStart(2, "0")}${av1[2]! & 128 ? "H" : "M"}.${av1[2]! & 64 ? (av1[2]! & 32 ? "12" : "10") : "08"}`;
    if (!codec) continue;
    const one = ryU32(b, stsz.from + 4), count = ryU32(b, stsz.from + 8), size = (i: number): number => one || ryU32(b, stsz.from + 12 + 4 * i), chunks = ryU32(b, (stco ?? co64)!.from + 4), start = (i: number): number => (stco ? ryU32(b, stco.from + 8 + 4 * i) : ryU64(b, co64!.from + 8 + 8 * i)), runs = ryU32(b, stsc.from + 4); if (count > 5_000_000 || chunks > count) return null;
    const whole = stss ? new Set(Array.from({ length: ryU32(b, stss.from + 4) }, (_, i) => ryU32(b, stss.from + 8 + 4 * i) - 1)) : null, when = (() => { let k = 0, left = ryU32(b, stts.from + 8), step = ryU32(b, stts.from + 12), t = 0; const n = ryU32(b, stts.from + 4); return (): number => { const now = t; t += step; if (--left <= 0 && ++k < n) { left = ryU32(b, stts.from + 8 + 8 * k); step = ryU32(b, stts.from + 12 + 8 * k); } return now; }; })();
    const at: RyFilm["at"] = []; let i = 0;
    for (let r = 0; r < runs; r++) { const first = ryU32(b, stsc.from + 8 + 12 * r) - 1, each = ryU32(b, stsc.from + 12 + 12 * r), next = r + 1 < runs ? ryU32(b, stsc.from + 20 + 12 * r) - 1 : chunks; for (let c = first; c < next && i < count; c++) { let from = start(c); for (let k = 0; k < each && i < count; k++, i++) { const t = when(), n = size(i); if (!whole || whole.has(i)) at.push({ from, size: n, s: t / scale }); from += n; } } }
    return at.length ? { codec, config, w, h, turn, seconds: length / scale, at } : null;
  }
  return null;
}
/** Which of the whole pictures are looked at: spread over the film, the first one with them. */
export function ryPick(at: RyFilm["at"], most: number): RyFilm["at"] { if (at.length <= most) return [...at]; return Array.from({ length: most }, (_, i) => at[Math.round((i * (at.length - 1)) / (most - 1))]!).filter((x, i, l) => i === 0 || x !== l[i - 1]); }
export const ryClock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, "0")}`;
/** The table of contents alone, wherever in the file it stands. */
async function ryContents(film: Blob): Promise<Uint8Array | null> {
  for (let i = 0; i + 16 <= film.size;) { const h = new Uint8Array(await film.slice(i, i + 16).arrayBuffer()); let n = ryU32(h, 0); const head = n === 1 ? 16 : 8; if (n === 1) n = ryU64(h, 8); if (n === 0) n = film.size - i; if (n < head) return null; if (ryName(h, 4) === "moov") return n > 60_000_000 ? null : new Uint8Array(await film.slice(i + head, i + n).arrayBuffer()); i += n; }
  return null;
}
/** The sheet of moments, ready to be asked about. */
export async function ryFilm(film: Blob): Promise<RfResult> {
  const no: RfResult = { ok: false, why: "kind" }, P = RIAN_CHAT.picture;
  try {
    const toc = await ryContents(film), f = toc && ryRead(toc); if (!f || typeof VideoDecoder === "undefined") return no;
    const setup: VideoDecoderConfig = { codec: f.codec, codedWidth: f.w, codedHeight: f.h, ...(f.config ? { description: f.config } : {}) }; if (!(await VideoDecoder.isConfigSupported(setup)).supported) return no;
    const picks = ryPick(f.at, P.film.moments), side = f.turn % 180 !== 0, vw = side ? f.h : f.w, vh = side ? f.w : f.h, cols = Math.ceil(Math.sqrt(picks.length * vh / vw)) || 1, rows = Math.ceil(picks.length / cols), k = Math.min(P.side_max / (cols * vw), P.side_max / (rows * vh), 1), cw = Math.floor(vw * k), ch = Math.floor(vh * k);
    const c = document.createElement("canvas"); c.width = cols * cw; c.height = rows * ch; const x = c.getContext("2d")!; x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height); let n = 0, wrong = false;
    const d = new VideoDecoder({ error: () => { wrong = true; }, output: (frame) => {
      const X = (n % cols) * cw, Y = Math.floor(n / cols) * ch, label = ryClock(picks[n]!.s); x.save(); x.translate(X + cw / 2, Y + ch / 2); x.rotate((f.turn * Math.PI) / 180); x.drawImage(frame, side ? -ch / 2 : -cw / 2, side ? -cw / 2 : -ch / 2, side ? ch : cw, side ? cw : ch); x.restore(); frame.close();
      const px = Math.max(14, Math.round(ch / 14)); x.font = `${px}px sans-serif`; x.fillStyle = "#000"; x.fillRect(X, Y, x.measureText(label).width + px, px * 1.5); x.fillStyle = "#fff"; x.fillText(label, X + px / 2, Y + px * 1.1); n++;
    } });
    d.configure(setup); for (const [i, p] of picks.entries()) { d.decode(new EncodedVideoChunk({ type: "key", timestamp: i * 1_000_000, data: await film.slice(p.from, p.from + p.size).arrayBuffer() })); await d.flush(); if (wrong) return { ok: false, why: "broken" }; } d.close(); if (!n) return { ok: false, why: "broken" };
    for (const q of [0.85, 0.7, 0.5]) { const src = c.toDataURL("image/jpeg", q); if (src.length * 3 / 4 <= P.bytes_max) return { ok: true, text: "", pages: 1, left_out: 0, look: { src, ratio: `${c.width} / ${c.height}`, film: n } }; } return { ok: false, why: "too_big" };
  } catch { return { ok: false, why: "broken" }; }
}
