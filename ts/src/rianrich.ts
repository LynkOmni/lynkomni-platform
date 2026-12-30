// An answer drawn as the person expects it: headings, lists, tables, quotes, bold words and code with its own copy button (owner, 29 December 2026: every option on screen).
// The words are escaped first; a web address stays plain text (a page of LynkOmni opens outside links only through ts/src/outlink.ts), and no picture is ever loaded.
import type { DocSection, OutDoc } from "./outputs.js";
type RwEsc = (s: string) => string;
export type RwPart = { kind: "h"; text: string } | { kind: "p"; text: string } | { kind: "quote"; text: string } | { kind: "ul"; items: string[]; start: number } | { kind: "ol"; items: string[]; start: number } | { kind: "table"; head: string[]; rows: string[][] } | { kind: "code"; text: string };
const RW_ITEM = /^\s{0,6}[-*\u2022]\s+(.*)$/, RW_STEP = /^\s{0,6}([0-9]{1,3})[.)]\s+(.*)$/, RW_HEAD = /^#{1,6}\s+(.*?)\s*#*$/, RW_RULE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const rwCells = (l: string): string[] => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
/** The parts of an answer, in their order. */
export function rwParts(text: string): RwPart[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n"), out: RwPart[] = []; let open: string[] = [];
  const flush = (): void => { if (open.length) out.push({ kind: "p", text: open.join("\n") }); open = []; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!, item = RW_ITEM.exec(l), head = RW_HEAD.exec(l), last = out[out.length - 1], one = RW_STEP.exec(l), next = RW_STEP.exec(lines[i + 1] ?? "");
    const step = one && (one[1] === "1" || !open.length && last?.kind === "ol" || Number(next?.[1]) === Number(one[1]) + 1) ? one : null;   // "29. Dezember" is a day, no step
    if (/^\s*```/.test(l)) { flush(); const code: string[] = []; for (i++; i < lines.length && !/^\s*```/.test(lines[i]!); i++) code.push(lines[i]!); out.push({ kind: "code", text: code.join("\n") }); continue; }
    if (!l.trim()) { flush(); continue; }
    if (head) { flush(); out.push({ kind: "h", text: head[1]! }); continue; }
    if (l.includes("|") && RW_RULE.test(lines[i + 1] ?? "") && lines[i + 1]!.includes("-")) { flush(); const cols = rwCells(l), rows: string[][] = []; for (i += 2; i < lines.length && lines[i]!.includes("|"); i++) { const c = rwCells(lines[i]!); rows.push(cols.map((_, k) => c[k] ?? "")); } i--; out.push({ kind: "table", head: cols, rows }); continue; }
    if (item || step) { const kind = item ? "ul" : "ol", said = item ? item[1]! : step![2]!, goes = !open.length && last?.kind === kind; flush(); if (goes && last?.kind === kind) last.items.push(said); else out.push({ kind, items: [said], start: step ? Number(step[1]) : 1 }); continue; }
    if (/^\s*>\s?/.test(l)) { flush(); const said = l.replace(/^\s*>\s?/, ""); if (last?.kind === "quote" && /^\s*>/.test(lines[i - 1] ?? "")) last.text += `\n${said}`; else out.push({ kind: "quote", text: said }); continue; }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { flush(); continue; }
    open.push(l);
  }
  flush(); return out;
}
const rwAddress = (s: string): string => s.replace(/!?\[([^\]\n]*)\]\(([^)\s]+)\)/g, (_, name: string, to: string) => (name && name !== to ? `${name} (${to})` : to));
/** Bold, slanted words and code inside a line; "3 * 4 * 5" and a_name_here stay as they are. */
const rwInline = (text: string, safe: RwEsc): string => rwAddress(text).split(/(`[^`\n]+`)/).map((x) => (/^`[^`\n]+`$/.test(x) ? `<code>${safe(x.slice(1, -1))}</code>`
  : safe(x).replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, "<strong>$1</strong>").replace(/(?<![\p{L}\p{N}_])__(?=\S)([^_\n]*?\S)__(?![\p{L}\p{N}_])/gu, "<strong>$1</strong>").replace(/(?<![\p{L}\p{N}*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\p{L}\p{N}*])/gu, "<em>$1</em>"))).join("").replace(/\n/g, "<br>");
/** copy: the button for the code with this number, or "" for none. */
export function rwHtml(text: string, safe: RwEsc, copy: (n: number) => string = () => ""): string {
  let n = 0; const say = (s: string): string => rwInline(s, safe);
  return `<div class="rn-rich" dir="auto">${rwParts(text).map((p) => p.kind === "h" ? `<h4 dir="auto">${say(p.text)}</h4>` : p.kind === "quote" ? `<blockquote dir="auto">${say(p.text)}</blockquote>`
    : p.kind === "code" ? `<div class="rn-code"><pre dir="ltr" tabindex="0"><code>${safe(p.text)}</code></pre>${copy(n++)}</div>`
    : p.kind === "table" ? `<div class="rn-table" tabindex="0"><table><thead><tr>${p.head.map((c) => `<th scope="col" dir="auto">${say(c)}</th>`).join("")}</tr></thead><tbody>${p.rows.map((r) => `<tr>${r.map((c) => `<td dir="auto">${say(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : p.kind === "p" ? `<p dir="auto">${say(p.text)}</p>` : `<${p.kind}${p.kind === "ol" && p.start !== 1 ? ` start="${p.start}"` : ""} data-order="fixed" data-why="steps">${p.items.map((x) => `<li dir="auto">${say(x)}</li>`).join("")}</${p.kind}>`).join("")}</div>`;
}
/** The code with this number, for its copy button. */
export const rwCode = (text: string, n: number): string => { const c = rwParts(text).filter((p) => p.kind === "code")[n]; return c?.kind === "code" ? c.text : ""; };
/** The same words without the marks, for reading aloud and easier reading. */
export const rwPlain = (text: string): string => rwParts(text).map((p) => (p.kind === "ul" || p.kind === "ol" ? p.items.map((x, i) => (p.kind === "ol" ? `${p.start + i}. ${x}` : x)).join("\n") : p.kind === "table" ? [p.head, ...p.rows].map((r) => r.join(" \u00b7 ")).join("\n") : p.text)).map((x) => rwAddress(x).replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, "$1").replace(/`([^`\n]+)`/g, "$1").replace(/(?<![\p{L}\p{N}*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\p{L}\p{N}*])/gu, "$1")).join("\n");
export type RwChartKind = "bars" | "line" | "shares";
export interface RwChart { title: string; bars: { label: string; says: string; size: number }[]; /** The columns that can be drawn, and which one is. */ cols: string[]; col: number; /** How it can be drawn. */ kinds: RwChartKind[]; /** Whole hundredths of the total, for "shares": they always add up to 100. */ shares: number[]; /** The row that only adds the others up, or -1: it is never drawn, only written. */ total: number }
/** What stands beside the figure in a cell: "1,200 RWF" is "RWF". Two different ones in a column (francs and dollars) are never drawn on one scale. */
const rwUnit = (cell: string): string => cell.replace(/[\p{N}\p{M}\s.,'\u2019\u066b\u066c()+-]/gu, "").toLowerCase();
/** The first table of an answer as a drawing: the names from its first column that holds no figure, the sizes from the chosen column that is all figures in one unit. Every bar keeps the figure
 *  exactly as the table writes it, so a chart can never show a figure the answer does not hold; only the share of the total is worked out, here and not by the AI. null where there is nothing to draw. */
export function rwChart(text: string, value: (cell: string) => number | null, col = 0): RwChart | null {
  for (const p of rwParts(text)) {
    if (p.kind !== "table" || p.rows.length < 2 || p.rows.length > 24) continue; const plain = (x: string): string => x.replace(/\*\*|\x60/g, "").trim(), cols = p.head.map((_, k) => p.rows.map((r) => value(plain(r[k]!))));
    const fit = cols.map((c, k) => (k > 0 && c.every((v) => v !== null && v >= 0) && c.some((v) => v! > 0) && new Set(p.rows.map((r) => rwUnit(plain(r[k]!))).filter((u) => u)).size < 2 ? k : -1)).filter((k) => k >= 0); if (!fit.length) continue;
    const at = Math.min(Math.max(col, 0), fit.length - 1), is = fit[at]!, sizes = cols[is]!.map((v) => v!), named = cols.findIndex((c, k) => k !== is && c.every((v) => v === null)), by = named < 0 ? 0 : named;
    const end = sizes.length - 1, before = sizes.slice(0, end).reduce((x, v) => x + v, 0), total = sizes.length > 2 && Math.abs(before - sizes[end]!) <= before * 1e-9 ? end : -1, parts = total < 0 ? sizes : sizes.slice(0, end), sum = parts.reduce((x, v) => x + v, 0), most = Math.max(...parts);
    const down = parts.map((v) => Math.floor(100 * v / sum)), left = 100 - down.reduce((x, v) => x + v, 0); parts.map((v, n) => ({ n, rest: 100 * v / sum - down[n]! })).sort((x, y) => y.rest - x.rest || x.n - y.n).slice(0, left).forEach((x) => { down[x.n]!++; });
    const percent = p.rows.some((r) => /[%\u066a]/.test(r[is]!)), kinds: RwChartKind[] = ["bars", ...(parts.length > 2 ? ["line" as const] : []), ...(parts.length <= 8 && !percent ? ["shares" as const] : [])];
    return { title: plain(p.head[is]!), bars: p.rows.map((r, n) => ({ label: plain(r[by]!), says: plain(r[is]!), size: n === total ? 0 : Math.round(1000 * sizes[n]! / most) / 10 })), cols: fit.map((k) => plain(p.head[k]!)), col: at, kinds, shares: down, total };
  }
  return null;
}
/** An answer as a document to print or keep (Word, PDF, Excel, CSV): its headings are the parts, its tables stay tables. */
export function rwDoc(text: string, title: string, day: string, lang: string, dir: "ltr" | "rtl"): OutDoc {
  const sections: DocSection[] = []; let heading = ""; const add = (x: Omit<DocSection, "heading">): void => { const last = sections[sections.length - 1]; if (last && last.heading === heading && !last.table && !x.table) sections[sections.length - 1] = { heading, lines: [...last.lines ?? [], ...x.lines ?? []] }; else sections.push({ heading: last?.heading === heading ? "" : heading, ...x }); };
  for (const p of rwParts(text)) {
    if (p.kind === "h") { heading = rwPlain(p.text); continue; }
    if (p.kind === "table") add({ table: { head: p.head.map(rwPlain), rows: p.rows.map((r) => r.map(rwPlain)) } });
    else add({ lines: p.kind === "ul" || p.kind === "ol" ? p.items.map((x, i) => `${p.kind === "ol" ? `${p.start + i}.` : "\u2022"} ${rwPlain(x)}`) : (p.kind === "code" ? p.text : rwPlain(p.text)).split("\n") });
  }
  return { title, about: [day], sections, lang, dir, file: title };
}
