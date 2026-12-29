/** The differences of two documents in plain words (improvement 29), the port of core/rian_explain.py: the model says each change once as it was
 *  and once as it is now; a sentence is shown only when its figures are right for its own side. The exact change always stays above it. */
import { riDigits, riJson, riNumbersIn, riOrdersIn, riOwnDecimal, riSame, riSpaces, riStrange, riUnsure } from "./rian.js";
import type { RqRow } from "./riancompare.js";
import { rgOtherLanguage, rgStrangeDay } from "./riandigest.js";
import { RIAN_EXPLAIN } from "./rianexplain.generated.js";

const RXE = RIAN_EXPLAIN;
export interface RxeSaid { was: string; now: string }
export interface RxeJob { state: "asking" | "done" | "stopped"; lang: string; code: string; rows: { row: number; was: string; now: string }[]; was_dec: string; now_dec: string; at: number; tried: number; said: Record<string, RxeSaid> }
export const rxeMay = (lang: string): boolean => (RXE.open as readonly string[]).includes(lang);
export function rxeStart(rows: readonly RqRow[], langName: string, lang = "en"): RxeJob {
  const asked = rows.map((r, row) => ({ row, was: r.was ?? "", now: r.now ?? "", kind: r.kind })).filter((r) => r.kind !== "moved" && !riOrdersIn(r.was) && !riOrdersIn(r.now) && Array.from(r.was + r.now).length <= RXE.row_chars_max).slice(0, RXE.rows_max).map(({ row, was, now }) => ({ row, was, now }));
  return { state: asked.length ? "asking" : "done", lang: langName, code: lang, rows: asked, was_dec: riOwnDecimal(rows.map((r) => r.was ?? "")), now_dec: riOwnDecimal(rows.map((r) => r.now ?? "")), at: 0, tried: 0, said: {} };
}
export function rxeAsk(job: RxeJob): { system: string; user: string } | null {
  if (job.state !== "asking") return null; const side = (x: string): string => (x ? JSON.stringify(x) : "(nothing)");
  const fill: Record<string, string> = { changes: job.rows.slice(job.at, job.at + RXE.at_once).map((r, n) => `${n + 1}. first version: ${side(r.was)}\n   second version: ${side(r.now)}`).join("\n"), lang: job.lang };
  return { system: RXE.prompt.system, user: RXE.prompt.part.replace(/\{\{(\w+)\}\}/g, (_, k: string) => fill[k]!) };
}
/** One side's sentence when it is right, "" when that side holds nothing, null when it must not be shown. */
function rxeSide(job: RxeJob, said: unknown, own: string, other: string, dec: string, otherDec: string): string | null {
  if (!own) return ""; const s = typeof said === "string" ? riSpaces(said) : ""; if (!s || Array.from(s).length > RXE.side_chars || rgOtherLanguage(s, job.code) || riOrdersIn(s)) return null;
  const there = riNumbersIn(own, dec), told = riNumbersIn(s, dec), across = riNumbersIn(other, otherDec), has = (l: typeof there, v: (typeof there)[number]): boolean => l.some((x) => riSame(x, v));
  return told.some((v) => !has(there, v)) || there.some((v) => !has(across, v) && !has(told, v)) || riStrange(s, own, dec) || riUnsure(own, dec).some((x) => !riDigits(`${s}\n${other}`).includes(x)) || rgStrangeDay(own, s) ? null : s;
}
export function rxeTake(job: RxeJob, reply: string): RxeJob {
  if (job.state !== "asking") return job; const got = riJson(reply).changes; job.tried++; if (!Array.isArray(got) && job.tried < RXE.tries) return job;
  job.rows.slice(job.at, job.at + RXE.at_once).forEach((row, n) => {
    const x = Array.isArray(got) ? (got as unknown[]).find((y): y is { n: number; was?: unknown; now?: unknown } => !!y && typeof y === "object" && (y as { n?: unknown }).n === n + 1) : undefined; if (!x) return;
    const was = rxeSide(job, x.was, row.was, row.now, job.was_dec, job.now_dec), now = rxeSide(job, x.now, row.now, row.was, job.now_dec, job.was_dec); if (was !== null && now !== null && was !== now) job.said[String(row.row)] = { was, now };
  });
  job.at += RXE.at_once; job.tried = 0; if (job.at >= job.rows.length) job.state = "done"; return job;
}
export function rxeStop(job: RxeJob): RxeJob { if (job.state === "asking") job.state = "stopped"; return job; }
