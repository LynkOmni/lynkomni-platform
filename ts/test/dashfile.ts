/** The smallest real MP4 a camera could send: a header, its length and one picture track, with or without a sound track. */
const u32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const box = (name: string, ...parts: number[][]): number[] => { const b = parts.flat(); return [...u32(b.length + 8), ...[...name].map((c) => c.charCodeAt(0)), ...b]; };
const zero = (n: number): number[] => Array.from({ length: n }, () => 0);
export function mp4(ms: number, sound = false): Uint8Array {
  const mvhd = box("mvhd", zero(12), u32(1000), u32(ms), zero(80));
  const trak = (kind: string, codec: string): number[] => box("trak", box("tkhd", zero(40), u32(65536), zero(32), u32(1280 * 65536), u32(720 * 65536)),
    box("mdia", box("hdlr", zero(8), [...kind].map((c) => c.charCodeAt(0)), zero(13)), box("minf", box("stbl", box("stsd", zero(4), u32(1), u32(16), [...codec].map((c) => c.charCodeAt(0)), zero(8))))));
  return Uint8Array.from([...box("ftyp", [...("isom")].map((c) => c.charCodeAt(0)), u32(512), [...("isom")].map((c) => c.charCodeAt(0))), ...box("moov", mvhd, trak("vide", "avc1"), ...(sound ? [trak("soun", "mp4a")] : [])), ...box("mdat", zero(32))]);
}
