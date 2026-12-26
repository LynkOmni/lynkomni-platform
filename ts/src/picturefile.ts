/** A picture a person chooses on their device (blueprint 106): read, checked by every picture rule and LynkOmni's own scan before
 *  anything is sent (ts/src/brandview.ts checkPicture), and redrawn by Crop to fit, Make it smaller or Trim the edges. A small copy is
 *  all a screen keeps; the cloud checks the picture again and only its answer counts (services/images.py). */
import { BRANDING } from "./branding.generated.js";
import { cropBox } from "./branding.js";
import { checkPicture, fitBox, smallerSize, trimBox } from "./brandview.js";
import type { PicKind, PicProblem } from "./brandview.js";

export interface PfRead { problems: PicProblem[]; src: string; name: string; img: HTMLImageElement | null; print: string }
const pfDraw = (img: HTMLImageElement, box: readonly [number, number, number, number], w: number, h: number): HTMLCanvasElement => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d")?.drawImage(img, box[0], box[1], box[2], box[3], 0, 0, w, h); return c; };
const pfFull = (img: HTMLImageElement): [number, number, number, number] => [0, 0, img.naturalWidth, img.naturalHeight];
/** The picture no longer than `most` on its longest side, never made bigger. */
function pfSmall(img: HTMLImageElement, most: number): HTMLCanvasElement {
  const f = Math.max(1, Math.ceil(Math.max(img.naturalWidth, img.naturalHeight) / most));
  return pfDraw(img, pfFull(img), Math.max(1, Math.floor(img.naturalWidth / f)), Math.max(1, Math.floor(img.naturalHeight / f)));
}
/** Reads and checks one file; `src` is the small copy to show. A file that is no picture comes back with its reason and no picture. */
export function pfRead(kind: PicKind, file: Blob, name: string, prints: readonly string[], done: (r: PfRead) => void): void {
  void file.arrayBuffer().then((buf) => {
    const bytes = new Uint8Array(buf), r = new FileReader(), bad = (): void => { const p = checkPicture(kind, bytes, 0, 0, null).filter((x) => x.reason !== "too_small"); done({ problems: p.length ? p : [{ reason: "damaged" }], src: "", name, img: null, print: "" }); };
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = pfSmall(img, BRANDING.pictures.scan.size), g = c.getContext("2d");
        const have: { prints: readonly string[]; print?: string } = { prints };
        const problems = checkPicture(kind, bytes, img.naturalWidth, img.naturalHeight, g ? { w: c.width, h: c.height, rgba: g.getImageData(0, 0, c.width, c.height).data } : null, have);
        done({ problems, print: have.print ?? "", src: pfSmall(img, 768).toDataURL("image/webp", 0.85), name, img });
      };
      img.onerror = bad; img.src = String(r.result);                                  // a page only draws pictures from data addresses
    };
    r.onerror = bad; r.readAsDataURL(new Blob([buf], { type: file.type || "image/png" }));
  });
}
/** Crop to fit, Make it smaller or Trim the edges, then every check again from the start. */
export function pfFix(kind: PicKind, how: string, last: PfRead, prints: readonly string[], done: (r: PfRead) => void): void {
  if (!last.img) return;
  const W = last.img.naturalWidth, H = last.img.naturalHeight, box = how === "fit" ? fitBox(kind, W, H) : how === "trim" ? trimBox(last.problems, W, H) ?? pfFull(last.img) : pfFull(last.img);
  const [w, h] = how === "trim" ? [box[2], box[3]] : smallerSize(kind, box[2], box[3]);
  pfDraw(last.img, box, w, h).toBlob((b) => { if (b) pfRead(kind, b, last.name, prints, done); }, "image/webp", 0.9);
}
/** The part of the picture inside a crop the person chose (zoom and place in percent), small, to show while they move it. */
export function pfPreview(kind: PicKind, img: HTMLImageElement, zoom: number, x: number, y: number, side = 192): string {
  const b = cropBox(kind, img.naturalWidth, img.naturalHeight, zoom, x, y); return pfDraw(img, b, side, Math.round(side * b[3] / b[2])).toDataURL("image/webp", 0.85);
}
/** Keeps that part, then every check again from the start. */
export function pfCrop(kind: PicKind, last: PfRead, zoom: number, x: number, y: number, done: (r: PfRead) => void): void {
  if (!last.img) return;
  const b = cropBox(kind, last.img.naturalWidth, last.img.naturalHeight, zoom, x, y), [w, h] = smallerSize(kind, b[2], b[3]);
  pfDraw(last.img, b, w, h).toBlob((o) => { if (o) pfRead(kind, o, last.name, [], done); }, "image/webp", 0.9);
}
