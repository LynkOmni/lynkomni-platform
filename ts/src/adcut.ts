/** One photo or video made to fit every place (LynkAds Studio; build section 12): the TypeScript twin of core/ad_cut.py, on contract/vectors/ad-cut.v1.json. What
 *  must stay is marked first; a place whose shape would cut a mark gets the whole picture on a calm ground instead. Whole numbers only. */
import { AD_FORMATS } from "./adformats.generated.js";

export type AdMark = [x: number, y: number, w: number, h: number];
export interface AdPlaced { how: "cut" | "whole"; box: AdMark; on?: [number, number]; fine: boolean }
/** Parts of 100 at the top and bottom of tall places where the platform draws its own buttons. */
export const AD_CLEAR: Readonly<Record<string, readonly [number, number]>> = { v: [14, 35] };
const adctF = AD_FORMATS as unknown as Record<"ratios" | "best" | "min", Record<string, [number, number]>>, adctUp = (a: number, b: number): number => Math.ceil(a / b), adctDn = (a: number, b: number): number => Math.floor(a / b);

export function adPlace(shape: string, w: number, h: number, keep: readonly AdMark[] = [], outside = true): AdPlaced {
  const [a, b] = adctF.ratios[shape]!, [top, low] = keep.length && outside ? AD_CLEAR[shape] ?? [0, 0] : [0, 0], cw = Math.min(w, adctDn(h * a, b)), ch = Math.min(h, adctDn(cw * b, a)), least = adctF.min[shape]!;
  const x0 = keep.length ? Math.min(...keep.map((k) => k[0])) : adctDn(w, 2), y0 = keep.length ? Math.min(...keep.map((k) => k[1])) : adctDn(h, 2), x1 = keep.length ? Math.max(...keep.map((k) => k[0] + k[2])) : adctDn(w, 2), y1 = keep.length ? Math.max(...keep.map((k) => k[1] + k[3])) : adctDn(h, 2);
  const xs = [Math.max(0, x1 - cw), Math.min(w - cw, x0)] as const, ys = [Math.max(0, y1 - adctDn(ch * (100 - low), 100)), Math.min(h - ch, y0 - adctUp(ch * top, 100))] as const, mid = ([lo, hi]: readonly [number, number], want: number): number => Math.min(hi, Math.max(lo, want));
  if (xs[0] <= xs[1] && ys[0] <= ys[1]) return { how: "cut", box: [mid(xs, adctDn(x0 + x1 - cw, 2)), mid(ys, adctDn(y0 + y1 - ch, 2)), cw, ch], fine: cw >= least[0] && ch >= least[1] };
  const [W, H] = adctF.best[shape]!, y = adctUp(H * top, 100), free = adctDn(H * (100 - low), 100) - y, pw = Math.min(W, adctDn(free * w, h)), ph = Math.min(free, adctDn(pw * h, w));
  return { how: "whole", on: [W, H], box: [adctDn(W - pw, 2), y + adctDn(free - ph, 2), pw, ph], fine: pw <= w && ph <= h };
}
/** Whether a mark is wholly inside what this place shows. */
export const adMarkSeen = (p: { how: string; box: readonly number[] }, k: AdMark): boolean => p.how === "whole" || (p.box[0]! <= k[0] && p.box[1]! <= k[1] && k[0] + k[2] <= p.box[0]! + p.box[2]! && k[1] + k[3] <= p.box[1]! + p.box[3]!);
type AdSaid = [from: number, to: number, words: string];
/** The piece of a video for a place that takes from least to most milliseconds, its captions moved along; it never begins or ends inside a caption. */
export function adShorter(ms: number, least: number, most: number, lines: readonly AdSaid[], must: readonly [number, number] | null = null): { piece: [number, number]; lines: AdSaid[] } | null {
  if (ms < least) return null; if (ms <= most) return { piece: [0, ms], lines: lines.map((x) => [...x]) };
  const [m0, m1] = must ?? [0, 0], inside = (t: number): boolean => lines.some(([a, z]) => a < t && t < z), starts = [...new Set([0, ...lines.flatMap(([a, z]) => [a, z]), m0])].sort((a, b) => a - b); let best: [number, number] | null = null;
  for (const a of starts) {
    if (a > m0 || inside(a)) continue; const ends = [a + most, ms, ...lines.flatMap(([x, z]) => [x, z])].filter((t) => least <= t - a && t - a <= most && t >= m1 && t <= ms && !inside(t));
    if (ends.length && (!best || Math.max(...ends) - a > best[1] - best[0])) best = [a, Math.max(...ends)];
  }
  return best && { piece: best, lines: lines.filter(([a, z]) => a >= best![0] && z <= best![1]).map(([a, z, t]): AdSaid => [a - best![0], z - best![0], t]) };
}
