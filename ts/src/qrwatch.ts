/** Reading a code with the open camera, for the one Scan (ts/src/personframe.ts) and LynkCheck's scanner (ts/src/scancam.ts). */
import type { BarPicture } from "./barread.js";
import { readQr } from "./qrread.js";

/** Looks at the open camera four times a second until it reads a code: with the browser's own reader where there is one, otherwise with
 *  LynkOmni's (ts/src/qrread.ts), so Scan works in every browser. Returns how to stop. Nothing the camera sees is kept or sent.
 *  With `bars` (ts/src/barread.ts readBar) the barcode on a product is read too, for shopping. */
export function watchCode(video: () => HTMLVideoElement | null, found: (text: string) => void, bars?: (p: BarPicture) => string | null): () => void {
  type Reader = { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> };
  const R = (globalThis as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Reader }).BarcodeDetector;
  let on = true, reader: Reader | null = null;
  try { reader = R ? new R({ formats: ["qr_code", ...(bars ? ["ean_13", "ean_8", "upc_a"] : [])] }) : null; } catch { reader = null; }
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d", { willReadFrequently: true });
  const own = (v: HTMLVideoElement): string | null => {
    const side = Math.min(v.videoWidth, v.videoHeight), px = Math.min(480, side);
    if (!side || !pen) return null;
    canvas.width = canvas.height = px;
    pen.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, px, px);
    const p = pen.getImageData(0, 0, px, px); return readQr(p) ?? bars?.(p) ?? null;
  };
  const look = async (): Promise<void> => {
    if (!on) return;
    const v = video();
    let hit: string | null | undefined = null;
    if (v) { try { hit = reader ? (await reader.detect(v))[0]?.rawValue : own(v); } catch { reader = null; } }   // the browser's reader failed: LynkOmni's takes over
    if (hit && on) { on = false; found(hit); return; }
    if (on) window.setTimeout(() => void look(), 250);
  };
  void look();
  return () => { on = false; };
}
