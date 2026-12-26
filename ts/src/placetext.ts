/** A place typed as two numbers, for every page that lets a person put something on the map (MAP). It brings in nothing else. */
import type { LocPlace } from "./location.js";

/** "-1.9441, 30.0619" as any map app gives it, in any script's digits, as whole micro-degrees; null when it is not two numbers on the earth. */
export function tmPlace(text: string): LocPlace | null {
  const s = text.normalize("NFKC").replace(/[\u2212\u2012\u2013]/g, "-").replace(/[\u200e\u200f\u061c]/g, "").replace(/\p{Nd}/gu, (d) => { let c = d.codePointAt(0)!; const at = c; while (/\p{Nd}/u.test(String.fromCodePoint(c - 1)) && at - c < 9) c--; return String(at - c); });
  const m = /^\s*\(?\s*([+-]?)(\d{1,2})(?:\.(\d{1,15}))?\s*[,;\s]\s*([+-]?)(\d{1,3})(?:\.(\d{1,15}))?\s*\)?\s*$/.exec(s);
  if (!m) return null;
  const micro = (sign: string, whole: string, part = ""): number => { const v = Number(whole) * 1_000_000 + Number(part.slice(0, 6).padEnd(6, "0")) + (Number(part[6] ?? "0") >= 5 ? 1 : 0); return sign === "-" && v ? -v : v; };
  const lat = micro(m[1]!, m[2]!, m[3]), lon = micro(m[4]!, m[5]!, m[6]);
  return Math.abs(lat) <= 90_000_000 && Math.abs(lon) <= 180_000_000 ? [lat, lon] : null;
}
