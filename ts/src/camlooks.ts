/** How much two things look the same (LynkCCTV, improvement 12): the TypeScript side of core/looks.py alike_bp, on the looks the site's own
 *  computer made. Colours of the upper, middle and lower part; never a face. */
import { CCTV_RULES } from "./cctv.generated.js";

/** 10,000 the same colours, 0 nothing in common; null when one of the two has no look (at night a camera sees no colours). */
export function clAlike(a: readonly number[] | null | undefined, b: readonly number[] | null | undefined): number | null {
  if (!a?.length || !b?.length || a.length !== b.length) return null; let same = 0; for (let i = 0; i < a.length; i += 1) same += Math.min(a[i]!, b[i]!); return Math.floor((same * 10_000) / (1000 * CCTV_RULES.alike.parts));
}
/** A look counts only as whole thousandths that add up in every part. */
export function clOk(x: unknown): x is number[] {
  const n = CCTV_RULES.alike.parts; if (!Array.isArray(x) || !x.length || x.length % n || x.some((v) => !Number.isInteger(v) || v < 0 || v > 1000)) return false; const k = x.length / n;
  return Array.from({ length: n }, (_, i) => x.slice(i * k, (i + 1) * k).reduce((p: number, q: number) => p + q, 0)).every((s) => s === 1000);
}
