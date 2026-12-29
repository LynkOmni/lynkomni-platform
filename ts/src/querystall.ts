/** A seller's own figures from Amazon (EVERY-OPTION, 29 December 2026): the file "Search Query Performance" of Brand Analytics, for the whole
 *  brand or for one product. Read on the device, kept for this business alone, never joined with figures of other sources. */
import { QUERY_REG } from "./query.generated.js";
import { asciiDigits } from "./codefield.js";
import { qfNumber, qyLines } from "./queryfile.js";
import { qyFault, qyNorm } from "./querywords.js";

/** One search: [word, searches, own goods shown, clicked, bought, all bought]. */
export type QyStallRow = [word: string, searches: number, shown: number, clicked: number, bought: number, all: number];
export interface QyStall { day: string; rows: QyStallRow[] }

/** Reads the file. Null when it is not this file; the day comes from the file, else null, and the person says it. The most searched words come first. */
export function qyReadStall(from: string | string[][]): { day: string | null; rows: QyStallRow[]; out: number } | null {
  const lines = qyLines(from), H = lines?.[0]?.cells.map((x) => x.trim().toLowerCase()) ?? [], at = (r: RegExp): number => H.findIndex((h) => r.test(h)), word = at(/^search query$/), many = at(/^search query volume$/);
  const own = (k: string): number => at(new RegExp(`^${k}s?: (brand|asin) count$`)), shown = own("impression"), clicked = own("click"), bought = own("purchase"), all = at(/^purchases?: total count$/), days = at(/^reporting date$/);
  if (!lines || [word, many, shown, clicked, bought, all].some((i) => i < 0)) return null; const rows = new Map<string, QyStallRow>(); let day: string | null = null, out = 0;
  for (const l of lines.slice(1)) {
    const w = l.cells[word] ?? "", n = [many, shown, clicked, bought, all].map((i) => qfNumber(asciiDigits((l.cells[i] ?? "").trim())) ?? -1), d = days < 0 ? null : /^\d{4}-\d{2}-\d{2}/.exec(asciiDigits((l.cells[days] ?? "").trim()))?.[0] ?? null, k = qyNorm(w);
    if (qyFault(w) || !k || n.some((x) => x < 0) || n[3]! > n[4]! || rows.has(k) || (d && day && d !== day)) { out++; continue; } day ??= d; rows.set(k, [k, ...n] as unknown as QyStallRow);
  }
  const l = [...rows.values()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); return { day, rows: l.slice(0, QUERY_REG.stall.rows), out: out + Math.max(0, l.length - QUERY_REG.stall.rows) };
}
