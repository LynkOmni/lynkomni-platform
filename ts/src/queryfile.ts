/** A person's own file of search words and how often they are searched (Google Keyword Planner and other tools): CSV, tab-separated or
 *  Excel. Read on the device, never sent. Lines above the table are skipped, the two columns are found by themselves and can be changed,
 *  and every row is used, a repeat, or left out with its reason. Nothing is rounded or guessed. */
import { readXlsx, splitCsv } from "./statements.js";
import { qyFault, qyNorm } from "./querywords.js";
import type { QyFault } from "./querywords.js";

export interface QyTable { head: string[]; rows: { at: number; cells: string[] }[]; word: number; count: number; /** The column with what one click costs; -1 when there is none. */ price: number; /** The columns with the lowest price of a click and with how many advertise for the word; -1 when there is none. */ low?: number; comp?: number; /** The column with labels; -1 when there is none. */ tags?: number; /** The columns with a place in search and with the address of the page found; -1 when there is none. */ place?: number; page?: number }
/** What a file says beside the price: the lowest one in cents, and how many advertise: 1 few, 2 some, 3 many. */
export interface QyBid { low?: number; comp?: 1 | 2 | 3 }
export type QyFileWhy = QyFault | "number" | "two" | "repeat";
export interface QyFileRead { rows: number; good: Map<string, number>; /** Cents, only for rows that hold a price. */ prices: Map<string, number>; bids: Map<string, QyBid>; /** The labels of each word, as the file writes them. */ labels: Map<string, string[]>; /** The place and the page a list names for a word. */ found: Map<string, { place: number | null; page: string | null }>; out: { at: number; why: QyFileWhy }[] }
const QF_MOST = 5_000_000;   // bytes; a bigger file is not a word list
export const qfNumber = (s: string): number | null => { const x = s.trim().replace(/[\u00a0\u202f]/g, " "); if (!/^(\d+|\d{1,3}([ ,.'’]\d{3})+)$/.test(x)) return null; const n = Number(x.replace(/\D/g, "")); return Number.isSafeInteger(n) ? n : null; };

/** A price as whole cents, with a point or a comma and an optional currency sign; null when it is no price. */
export const qfPrice = (s: string): number | null => { const m = /^(?:[A-Z]{0,3}\p{Sc}|[A-Z]{3}\s)?\s?(\d{1,5})(?:[.,٫](\d{1,2}))?\s?(?:\p{Sc}|[A-Z]{3})?$/u.exec(s.trim().replace(/[\u00a0\u202f]/g, " ")); return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null; };

/** How many advertise, from the file's own word or its number from 0 to 100 (up to 33 few, up to 66 some). */
export const qfRivalry = (s: string): 1 | 2 | 3 | null => { const x = s.trim().toLowerCase(), n = /^\d{1,3}$/.test(x) ? Number(x) : NaN; return x === "low" || n <= 33 ? 1 : x === "medium" || (n > 33 && n <= 66) ? 2 : x === "high" || (n > 66 && n <= 100) ? 3 : null; };

/** The file as text or as an Excel sheet; null when it is neither. */
export async function qyOpenFile(b: Uint8Array): Promise<string | string[][] | null> {
  if (!b.length || b.length > QF_MOST) return null;
  if (b[0] === 0x50 && b[1] === 0x4b) { try { return await readXlsx(b); } catch { return null; } }
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  return b.includes(0) ? null : new TextDecoder("utf-8").decode(b);
}
/** The table's lines with their numbers; what stands above the table is skipped. Null when no lines hold columns. */
export function qyLines(from: string | string[][]): { at: number; cells: string[] }[] | null {
  if (typeof from !== "string") { const wide = Math.max(0, ...from.slice(0, 20).map((r) => r.filter((c) => c.trim()).length)), start = from.findIndex((r) => r.filter((c) => c.trim()).length === wide); return wide > 1 ? from.map((cells, i) => ({ at: i + 1, cells })).slice(start).filter((r) => r.cells.some((c) => c.trim())) : null; }
  const raw = from.replace(/\r\n?/g, "\n").split("\n").map((text, i) => ({ at: i + 1, text })).filter((l) => l.text.trim()), n = (s: string, c: string): number => s.replace(/"(?:[^"]|"")*"/g, "").split(c).length - 1;          // "1,200" in quotes is one cell
  const sep = ["\t", ";", ","].map((c) => ({ c, n: raw.filter((l) => n(l.text, c) > 0).length })).sort((a, b) => b.n - a.n)[0]; if (!sep?.n) return null;
  const all = raw.map((l) => n(l.text, sep.c)), top = Math.max(...all.slice(0, 20)), start = all.indexOf(top), kept = raw.slice(start), cells = splitCsv(kept.map((l) => l.text).join("\n"));
  return cells.length === kept.length ? kept.map((l, i) => ({ at: l.at, cells: cells[i]! })) : null;
}
/** Finds the table and its two columns; null when there is no table with words and whole numbers. */
export function qyFindTable(from: string | string[][]): QyTable | null {
  const lines = qyLines(from), first = lines?.[0]; if (!lines || !first || lines.length < 2) return null;
  const headed = !first.cells.some((c) => qfNumber(c) !== null), rows = headed ? lines.slice(1) : lines, wide = first.cells.length, look = rows.slice(0, 500), col = (i: number): string[] => look.map((r) => (r.cells[i] ?? "").trim());
  let word = -1, count = -1, price = -1, low = -1, comp = -1, most = 0; const named: number[] = [], numbers: number[] = [];
  for (let i = 0; i < wide; i++) { const c = col(i), full = c.filter(Boolean); if (/competition/i.test(first.cells[i] ?? "") && full.length && full.every((x) => qfRivalry(x) !== null || x === "--" || /^unknown$/i.test(x))) { if (comp < 0) comp = i; continue; } if (/low/i.test(first.cells[i] ?? "") && /bid|cpc|price|cost/i.test(first.cells[i] ?? "") && full.some((x) => qfPrice(x) !== null)) low = i; const nums = full.filter((x) => qfNumber(x) !== null).length, words = new Set(full.filter((x) => !/^\p{Sc}?\s?\d+(?:[.,]\d+)?\s?\p{Sc}?$/u.test(x) && qfNumber(x) === null && qyFault(x) === null)).size; if (/bid|cpc|price|cost/i.test(first.cells[i] ?? "") && full.some((x) => qfPrice(x) !== null)) { if (price < 0 || /high/i.test(first.cells[i] ?? "")) price = i; continue; } if (full.length && nums * 2 >= full.length) { numbers.push(i); if (/search|volume|demand/i.test(first.cells[i] ?? "")) named.push(i); } else if (words > most) { most = words; word = i; } }
  count = named[0] ?? numbers[0] ?? -1; if (word < 0 || count < 0) return null;
  return { head: first.cells.map((c, i) => (headed && c ? c : String(i + 1))), rows, word, count, price, low: low === price ? -1 : low, comp, tags: headed ? first.cells.findIndex((h, i) => i !== word && /^(tags?|labels?|keyword tags?|keyword group|topics?)$/i.test(h.trim()) && col(i).some(Boolean)) : -1, place: headed ? first.cells.findIndex((h, i) => /^(current )?(position|rank|place)\b/i.test(h.trim()) && col(i).some((x) => /^\d{1,4}([.,]\d+)?$/.test(x))) : -1, page: headed ? first.cells.findIndex((h, i) => /\b(url|page|address)\b/i.test(h) && col(i).some((x) => /^https?:\/\//.test(x))) : -1 };
}
export function qyReadTable(t: QyTable): QyFileRead {
  const good = new Map<string, number>(), prices = new Map<string, number>(), bids = new Map<string, QyBid>(), labels = new Map<string, string[]>(), found: QyFileRead["found"] = new Map(), out: QyFileRead["out"] = [];
  for (const r of t.rows) { const raw = r.cells[t.word] ?? "", f = qyFault(raw), n = qfNumber(r.cells[t.count] ?? ""); if (f) { out.push({ at: r.at, why: f }); continue; } if (n === null) { out.push({ at: r.at, why: "number" }); continue; } const k = qyNorm(raw), old = good.get(k); if (old === undefined) { good.set(k, n); const tags = (t.tags ?? -1) < 0 ? [] : (r.cells[t.tags!] ?? "").split(/[,;|]/).map((x) => x.trim()).filter(Boolean); if (tags.length) labels.set(k, tags); const at = (t.place ?? -1) < 0 ? NaN : Math.round(Number((r.cells[t.place!] ?? "").trim().replace(",", "."))), page = (t.page ?? -1) < 0 ? "" : (r.cells[t.page!] ?? "").trim(); if (at > 0 || page) found.set(k, { place: at > 0 && at <= 1000 ? at : null, page: /^https?:\/\//.test(page) ? page : null }); const c = t.price < 0 ? null : qfPrice(r.cells[t.price] ?? ""); if (c) prices.set(k, c); const l = (t.low ?? -1) < 0 ? null : qfPrice(r.cells[t.low!] ?? ""), m = (t.comp ?? -1) < 0 ? null : qfRivalry(r.cells[t.comp!] ?? ""); if ((l && c && l <= c) || m) bids.set(k, { ...(l && c && l <= c ? { low: l } : {}), ...(m ? { comp: m } : {}) }); } else out.push({ at: r.at, why: old === n ? "repeat" : "two" }); }
  return { rows: t.rows.length, good, prices, bids, labels, found, out };
}
/** Saves one ready file on the person's device. A page shown inside a host that saves files for it hands the file to the host, where the
 *  person still confirms; anywhere else it is the browser's own download. */
export function qySaveFile(name: string, type: string, text: string | Uint8Array): void {
  if (typeof document === "undefined") return; const blob = new Blob([text as BlobPart], { type });
  const plain = (): void => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000); };
  const host = (globalThis as { claude?: { use?: (n: string) => Promise<unknown> } }).claude; if (!host?.use) { plain(); return; }
  void host.use("downloads").then((d) => { const save = (d as { save?: (r: { filename: string; data: Blob }) => Promise<unknown> } | null)?.save; if (save) save({ filename: name, data: blob }).catch(() => undefined); else plain(); }, plain);
}
/** Titles and descriptions for many pages from one file: the column that holds addresses, then those named after a title and a description, else the next two. Every line is used or left out with its reason. */
export interface QyTitleRows { rows: { at: number; path: string; title: string; description: string }[]; out: { at: number; why: "address" | "empty" | "twice" }[] }
export function qyReadTitles(from: string | string[][], site: string): QyTitleRows | null {
  const lines = qyLines(from), first = lines?.[0]; if (!lines || !first) return null; const path = (x: string): string | null => { const s = x.trim(); try { const u = new URL(s, `https://${site}/`); return !/^(https?:\/\/|\/)/i.test(s) || u.host.replace(/^www\./, "") !== site.replace(/^www\./, "") ? null : u.pathname; } catch { return null; } };
  const look = lines.slice(0, 200), wide = Math.max(...look.map((l) => l.cells.length)), n = Array.from({ length: wide }, (_, i) => look.filter((l) => path(l.cells[i] ?? "") !== null).length), a = n.indexOf(Math.max(...n)); if (!n[a]) return null;
  const headed = path(first.cells[a] ?? "") === null, head = headed ? first.cells : [], left = Array.from({ length: wide }, (_, i) => i).filter((i) => i !== a), named = (r: RegExp): number => left.find((i) => r.test(head[i] ?? "")) ?? -1; let title = named(/^(?!.*(descr|length)).*title/i), desc = named(/descr/i); if (title < 0) title = left.filter((i) => i !== desc)[0] ?? -1; if (desc < 0 && !headed) desc = left.filter((i) => i !== title)[0] ?? -1; if (title < 0 && desc < 0) return null;
  const R: QyTitleRows = { rows: [], out: [] }, had = new Set<string>(), text = (r: { cells: string[] }, i: number): string => (i < 0 ? "" : (r.cells[i] ?? "").replace(/\s+/g, " ").trim());
  for (const r of headed ? lines.slice(1) : lines) { const p = path(r.cells[a] ?? ""), t = text(r, title), d = text(r, desc); if (p === null) R.out.push({ at: r.at, why: "address" }); else if (!t && !d) R.out.push({ at: r.at, why: "empty" }); else if (had.has(p)) R.out.push({ at: r.at, why: "twice" }); else { had.add(p); R.rows.push({ at: r.at, path: p, title: t, description: d }); } } return R;
}
