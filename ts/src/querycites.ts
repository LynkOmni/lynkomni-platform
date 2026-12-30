/** How often own pages are a source in Microsoft's AI answers, from the owner's own file of Bing Webmaster Tools (AI Performance). Read on the device,
 *  kept for this business alone. Microsoft promises no fixed columns, so they are found by their headings and never by their place. */
import { QUERY_REG } from "./query.generated.js";
import { asciiDigits } from "./codefield.js";
import { qfNumber, qyLines } from "./queryfile.js";
import { qyFault, qyNorm } from "./querywords.js";

export type QyCiteKind = "search" | "page" | "day" | "gpage" | "gday" | "gland" | "gdev" | "chat";
/** [search, path or day, how often named, own part of all sources in basis points or null]; for Google (gpage, gday, gland, gdev): [path, day, country or device, how often shown, clicks or null]. */
export type QyCiteRow = [key: string, n: number, share: number | null];
/** What a person read off ChatGPT's own page about the business: "*" holds its mentions and clicks, every other row a topic with its number. null: something is no number, or a line has none. */
export function qyReadChat(named: string, clicks: string, topics: string): QyCiteRow[] | null {
  const whole = (x: string): number | null => { const n = asciiDigits(x).replace(/[\s.,\u066c\u202f'\u2019]/g, ""); return /^\d{1,9}$/.test(n) ? Number(n) : null; }, a = whole(named), b = whole(clicks); if (a === null || b === null) return null; const rows = new Map<string, QyCiteRow>([["*", ["*", a, b]]]);
  for (const l of topics.split("\n").map((x) => x.trim()).filter(Boolean)) { const m = /^(.*?)[\s;,:\u061b\u060c\u3001\uff0c\uff1a\uff1b-]+(\p{Nd}[\p{Nd}.,\u066c\u202f'\u2019]*)$/u.exec(l), k = m ? m[1]!.replace(/\s+/g, " ").trim() : "", n = m ? whole(m[2]!) : null; if (!k || k === "*" || k.length > 60 || n === null || /[\\/@]/.test(k)) return null; rows.set(k, [k, n, null]); }
  return rows.size > QUERY_REG.cites.topics + 1 ? null : [...rows.values()];
}
export const qyCiteDays = (k: string): boolean => k === "day" || k === "gday";
export interface QyCites { kind: QyCiteKind; day: string; rows: QyCiteRow[] }

const qcDay = (x: string): string | null => { const s = asciiDigits(x.trim()), iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s), us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s), d = iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : us ? `${us[3]}-${us[1]!.padStart(2, "0")}-${us[2]!.padStart(2, "0")}` : null; return d && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d ? d : null; };
const qcPart = (x: string): number | null => { const s = asciiDigits(x.trim()), m = /^(\d{1,3}(?:[.,]\d+)?)\s*%$/.exec(s); if (!m) return null; const v = Math.round(Number(m[1]!.replace(",", ".")) * 100); return v <= 10_000 ? v : null; };
/** Reads the file; null when it is not one. Rows of one key are added up: a file can name each search once for every page or day. */
export function qyReadCites(from: string | string[][], site: string): { kind: QyCiteKind; day: string | null; rows: QyCiteRow[]; out: number } | null {
  const lines = qyLines(from), at0 = lines?.slice(0, 10).findIndex((l) => l.cells.some((c) => /citation/i.test(c))) ?? -1; if (!lines || at0 < 0) return null; const H = lines[at0]!.cells.map((x) => x.trim().toLowerCase()), at = (r: RegExp): number => H.findIndex((h) => r.test(h));
  const n = H.findIndex((h) => /citation/.test(h) && !/share|%/.test(h)), share = at(/share/), word = at(/quer|phrase|keyword/), page = H.findIndex((h) => /^(page|url)s?\b/.test(h) || h === "cited page"), days = at(/^(date|day)$/), key = word >= 0 ? word : page >= 0 ? page : days; if (n < 0 || key < 0) return null;
  const kind: QyCiteKind = key === word ? "search" : key === page ? "page" : "day", rows = new Map<string, QyCiteRow>(); let day: string | null = null, out = 0;
  for (const l of lines.slice(at0 + 1)) {
    const raw = (l.cells[key] ?? "").trim(), v = qfNumber(asciiDigits((l.cells[n] ?? "").trim())), d = days < 0 ? null : qcDay(l.cells[days] ?? ""); let k: string | null = null;
    if (kind === "search") k = qyFault(raw) ? null : qyNorm(raw); else if (kind === "day") k = d; else try { const u = new URL(raw, `https://${site}/`); k = /^(https?:\/\/|\/)/i.test(raw) && u.host.replace(/^www\./, "") === site.replace(/^www\./, "") ? u.pathname : null; } catch { k = null; }
    if (!k || v === null || (days >= 0 && !d)) { out++; continue; } if (d && (!day || d > day)) day = d; const had = rows.get(k); if (had) { had[1] += v; had[2] = null; } else rows.set(k, [k, v, share < 0 ? null : qcPart(l.cells[share] ?? "")]);
  }
  const l = [...rows.values()].sort((a, b) => (kind === "day" ? (a[0] < b[0] ? 1 : -1) : b[1] - a[1] || (a[0] < b[0] ? -1 : 1))), most = kind === "day" ? QUERY_REG.cites.days : QUERY_REG.cites.rows; return { kind, day, rows: l.slice(0, most), out: out + Math.max(0, l.length - most) };
}
/** A country's code by its name in any of LynkOmni's languages; a name nobody knows stays as it is written. */
const qcNames: Map<string, string>[] = [];
function qcLand(name: string): string {
  const want = name.normalize("NFC").toLowerCase(), L = Object.keys(QUERY_REG.asked.start), A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"; L.sort((a, b) => Number(b === "en") - Number(a === "en"));
  for (const [i, l] of L.entries()) { let m = qcNames[i]; if (!m) { m = new Map(); try { const D = new Intl.DisplayNames([l], { type: "region", fallback: "none" }); for (const a of A) for (const b of A) { const n = D.of(a + b); if (n) m.set(n.normalize("NFC").toLowerCase(), a + b); } } catch { /* this device does not know the language */ } qcNames[i] = m; } const c = m.get(want); if (c) return c; }
  return name.trim();
}
/** Google's own file (Search Console, report Generative AI) by pages or by days. Its headings follow the reader's language, so the columns are known by what stands in them: an own address or a day, clicks, times shown and their rate in per cent. "usual": the report with places, which counts all of search. */
export function qyReadSeen(from: string | string[][], site: string): { kind: "gpage" | "gday" | "gland" | "gdev"; day: string | null; rows: QyCiteRow[]; out: number } | "usual" | null {
  const lines = qyLines(from); if (!lines) return null; const own = (x: string): string | null => { try { const u = new URL(x); return u.host.replace(/^www\./, "") === site.replace(/^www\./, "") ? u.pathname : null; } catch { return null; } }, num = (x: string | undefined): number | null => qfNumber(asciiDigits((x ?? "").trim()));
  let kind: "gpage" | "gday" | "gland" | null = null, day: string | null = null, out = 0; const rows = new Map<string, QyCiteRow>(), said = lines[0]!.cells.some((c) => /impression|\bshown\b/i.test(c)), wide = lines.slice(1, 11).some((l) => l.cells.filter((c) => c.trim()).length > 4); if (wide) return "usual";
  for (const [i, l] of lines.entries()) {
    const c = l.cells, raw = (c[0] ?? "").trim(), d = qcDay(raw), p = d ? null : own(raw), rate = qcPart(c[3] ?? ""), k: "gpage" | "gday" | "gland" | null = d ? "gday" : p ? "gpage" : i && rate !== null && raw && raw.length <= 60 && !/[/\\@]|\d/.test(raw) ? "gland" : null, three = num(c[1]) !== null && num(c[2]) !== null && rate !== null; if (!k) { if (i) out++; continue; }
    const shown = three ? num(c[2]) : said && c.length === 2 ? num(c[1]) : null, clicks = three ? num(c[1]) : null; if (shown === null || (clicks !== null && (clicks > shown || Math.abs(clicks * 10_000 - rate! * shown) > 10 * shown)) || (kind && k !== kind)) { out++; continue; }
    kind = k; const key = d ?? p ?? qcLand(raw), had = rows.get(key); if (had) { had[1] += shown; had[2] = had[2] === null || clicks === null ? null : had[2] + clicks; } else rows.set(key, [key, shown, clicks]); if (d && (!day || d > day)) day = d;
  }
  if (kind === "gland" && rows.size <= 3 && [...rows.keys()].every((x) => !/^[A-Z]{2}$/.test(x))) return { kind: "gdev", day, rows: [...rows.values()].map(([k, a, b]): QyCiteRow => [/tabl|タブ|平板|태블릿|планш/i.test(k) ? "tablet" : /mob|phone|handy|telef|téléph|モバ|手机|手機|行動|휴대|모바|моб|جوال|محمول|नोबा|मोबा/i.test(k) ? "phone" : /desk|comput|ordin|escrit|pc|パソ|デスク|桌面|桌機|电脑|電腦|데스크|комп|كمبيوتر|डेस्क/i.test(k) ? "computer" : k, a, b]).sort((a, b) => b[1] - a[1]), out };
  if (!kind) return null; const l = [...rows.values()].sort((a, b) => (kind === "gday" ? (a[0] < b[0] ? 1 : -1) : b[1] - a[1] || (a[0] < b[0] ? -1 : 1))), most = kind === "gday" ? QUERY_REG.cites.days : QUERY_REG.cites.rows; return { kind, day, rows: l.slice(0, most), out: out + Math.max(0, l.length - most) };
}
/** A newer file of days adds to the older ones; the newer number of one day stays. */
export function qyJoinDays(old: readonly QyCiteRow[], now: readonly QyCiteRow[]): QyCiteRow[] { const m = new Map(old.map((r) => [r[0], r])); for (const r of now) m.set(r[0], r); return [...m.values()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, QUERY_REG.cites.days); }
