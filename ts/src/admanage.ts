/** Running many adverts (LynkAds; build section 12): the TypeScript twin of core/ad_manage.py, checked against
 *  contract/vectors/ad-manage.v1.json: why a campaign shows or does not, what a result may cost, and rows pasted from a spreadsheet. */
import { AD_FORMATS } from "./adformats.generated.js";
import { adOnNow } from "./adcampaign.js";
import type { AdHours } from "./adcampaign.js";
import { parseAmount, parseDate } from "./enterprise.js";

const ADM_ROWS = 200, ADM = AD_FORMATS.campaign;
export type AdStateNow = "stopped" | "ended" | "later" | "used" | "rests" | "refused" | "now" | "waits" | "hours" | "shows";
export function adStateNow(c: { start: number; end: number; total: number; spent: number; out?: number; stopping: boolean; why: readonly string[]; rows: readonly { state: string; hours: AdHours }[] }, today: number, minute: number): AdStateNow {
  const live = c.rows.filter((r) => r.state === "confirmed");
  if (c.stopping) return "stopped"; if (today > c.end) return "ended"; if (today < c.start) return "later"; if (c.spent >= c.total) return "used"; if (c.why.length) return "rests";
  if (c.rows.every((r) => r.state === "failed" || r.state === "stopped")) return "refused"; if (live.length && c.spent >= (c.out ?? c.total)) return "now"; if (!live.length) return "waits";
  return live.some((r) => adOnNow(r.hours, minute)) ? "shows" : "hours";
}
/** Is one result dearer than the business wants? Silent until at least the price of one is spent. */
export const adTooDear = (spent: number, results: number, most: number | null): boolean => most !== null && spent > most * Math.max(1, results);
export function adCells(line: string): string[] {
  if (line.includes("\t")) return line.split("\t").map((x) => x.trim());
  const sep = line.replace(/"[^"]*"/g, "").includes(";") ? ";" : ",", out: string[] = []; let cur = "", inside = false;
  for (let k = 0; k < line.length; k++) { const ch = line[k]!; if (ch === '"') { if (inside && line[k + 1] === '"') { cur += '"'; k++; } else inside = !inside; } else if (ch === sep && !inside) { out.push(cur.trim()); cur = ""; } else cur += ch; }
  return [...out, cur.trim()];
}
export interface AdRow { row: number; name: string; words: string; places: string[]; total: number; first: string; last: string; wrong: string[] }
export function adRows(text: string, known: Readonly<Record<string, string>>, today: number): AdRow[] {
  const out: AdRow[] = [], day = (d: string | null): number | null => (d ? Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000) : null);
  for (const [i, line] of text.replace(/\r/g, "").split("\n").entries()) {
    if (!line.trim()) continue;
    const x = [...adCells(line), "", "", "", "", "", ""].slice(0, 6) as [string, string, string, string, string, string], total = parseAmount(x[3], 2), first = parseDate(x[4]), last = parseDate(x[5]);
    if (!out.length && total === null && first === null && last === null && x[3] && x[4]) continue;
    const names = x[2].split(/[,;/+&|]/).map((p) => p.trim().toLowerCase()).filter(Boolean), places: string[] = [], wrong: string[] = [];
    for (const p of names) { if (Object.hasOwn(known, p)) { if (!places.includes(known[p]!)) places.push(known[p]!); } else if (!wrong.includes("known")) wrong.push("known"); }
    if (!x[0]) wrong.push("name"); if (!x[1]) wrong.push("words"); if (!names.length) wrong.push("platform");
    if (total === null || total < ADM.least * Math.max(1, places.length)) wrong.push("least");
    const a = day(first), b = day(last); if (a === null || b === null) wrong.push("date"); else if (a < today) wrong.push("past"); else if (b < a) wrong.push("order"); else if (b - a >= ADM.longest) wrong.push("longest");
    out.push({ row: i + 1, name: x[0], words: x[1], places, total: total ?? 0, first: first ?? "", last: last ?? "", wrong }); if (out.length >= ADM_ROWS) break;
  }
  return out;
}
