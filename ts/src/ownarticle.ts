/** The words of a help article on screen (SUPPORT; claude/lynkomni-options-lynksupport.md, rows B): plain text with a few signs anybody can type,
 *  "## " a heading, "- " and "1. " a list, "| a | b |" a row of a table whose first row says what stands below, "- [ ] " a step to tick, "( ) " an answer to choose, "**bold**", "[words](https://…)" a link and "[[1]]" a picture of the article. Everything else is
 *  shown as it was written, so nothing typed ever becomes code. An outside link goes through the one leaving notice (ts/src/outlink.ts). */
import { outLinkHtml } from "./outlink.js";
import { pictureHtml } from "./placeholder.js";

interface OatLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string }
export interface OatPicture { n: number; src: string; shows: string }
/** The signs of one line: bold and links; an address that is not a web address stays text. */
function oatLine(L: OatLook, s: string): string {
  const out: string[] = []; let at = 0;
  for (const m of s.matchAll(/\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g)) { out.push(L.esc(s.slice(at, m.index))); out.push(m[1] !== undefined ? `<strong>${L.esc(m[1])}</strong>` : outLinkHtml({ href: m[3]!, label: m[2]! })); at = m.index + m[0].length; }
  out.push(L.esc(s.slice(at))); return out.join("");
}
/** The answers a customer can choose with one press: the lines that begin with "( ) ", at most eight. */
export const oatChoices = (text: string): string[] => { const all = [...text.matchAll(/^\( ?\) +(.+)$/gm)].map((m) => m[1]!.trim()); return all.length > 1 ? [...new Set(all)].slice(0, 8) : []; };
/** The boxes of a row "| a | b |", or null when the line is none; at most eight, so a table stays readable. */
const oatRow = (s: string): string[] | null => (/^\|.*\|$/.test(s.trim()) && s.trim().length > 2 ? s.trim().slice(1, -1).split("|").map((x) => x.trim()).slice(0, 8) : null);
/** A table; where there is little room each row becomes a card with the name of every box beside it. */
function oatTable(L: OatLook, rows: readonly string[][]): string {
  const [head = [], ...rest] = rows.filter((r) => !r.every((c) => /^:?-+:?$/.test(c))), body = rest.length ? rest : [head], top = rest.length ? head : [];
  return `<div class="oat-tab"><table>${top.length ? `<thead><tr>${top.map((c) => `<th scope="col" dir="auto">${oatLine(L, c)}</th>`).join("")}</tr></thead>` : ""}<tbody>${body.map((r) => `<tr>${Array.from({ length: Math.max(top.length, r.length) }, (_, i) => `<td dir="auto">${top[i] ? `<span class="oat-th">${oatLine(L, top[i])}</span>` : ""}<span>${oatLine(L, r[i] ?? "")}</span></td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
/** `head`: the level of the article's own headings on this page. */
export function oatHtml(L: OatLook, text: string, pics: readonly OatPicture[] = [], head = 4, /** The steps this reader ticked, by their number in the text; absent: they are only shown. */ ticked: readonly number[] | null = null): string {
  const out: string[] = []; let list = "", step = 0, at = 0, para: string[] = [], rows: string[][] = [];
  const stop = (): void => { if (para.length) { out.push(`<p dir="auto">${para.join("<br>")}</p>`); para = []; } if (list) { out.push(`</${list === "steps" ? "ul" : list}>`); list = ""; } if (rows.length) { out.push(oatTable(L, rows)); rows = []; } };
  for (const raw of text.split("\n")) {
    const s = raw.trimEnd(), h = /^#{1,3} +(.+)$/.exec(s), li = /^(?:([-•]|\( ?\))|[0-9]{1,3}[.)]) +(.+)$/.exec(s), p = /^\[\[([0-9]{1,3})\]\]$/.exec(s.trim());
    const row = oatRow(s); if (row) { if (!rows.length) stop(); rows.push(row); continue; } if (rows.length) stop();
    if (!s.trim()) { stop(); continue; } if (h) { stop(); out.push(`<h${head}${head === 3 ? ` id="oatH${at++}" tabindex="-1"` : ""} dir="auto">${oatLine(L, h[1]!)}</h${head}>`); continue; }
    if (p) { const x = pics.find((y) => y.n === Number(p[1])); stop(); if (x) out.push(`<figure class="oat-pic">${pictureHtml(x.src, x.shows, "4 / 3")}<figcaption dir="auto">${L.esc(x.shows)}</figcaption></figure>`); continue; }
    const tick = /^[-•] +\[ ?\] +(.+)$/.exec(s);
    if (tick) { if (list !== "steps") { stop(); list = "steps"; out.push('<ul class="oat-steps" dir="auto" data-order="fixed" data-why="steps">'); } const n = step++; out.push(`<li><label class="oat-step"><input type="checkbox"${ticked ? `${ticked.includes(n) ? " checked" : ""} data-in="owp:step:${n}"` : ' disabled data-why="shown"'}><span>${oatLine(L, tick[1]!)}</span></label></li>`); continue; }
    if (li) { const kind = li[1] ? "ul" : "ol"; if (list !== kind) { stop(); list = kind; out.push(kind === "ol" ? `<ol dir="auto" data-order="fixed" data-why="steps">` : `<ul dir="auto" data-order="fixed" data-why="steps">`); } out.push(`<li>${oatLine(L, li[2]!)}</li>`); continue; }
    if (list) stop(); para.push(oatLine(L, s));
  }
  stop(); return `<div class="oat">${out.join("")}</div>`;
}
/** Words with signs in them as they are shown; without any, nothing, and they stay as they were written. */
export const oatSays = (L: OatLook, text: string): string | undefined => (/\*\*[^*\n]+\*\*|\]\(https?:\/\/|^(#{1,3}|[-•]|\( ?\)|[0-9]{1,3}[.)]) +\S/m.test(text) ? oatHtml(L, text, [], 4) : undefined);
/** The signs that are put in at the end of the text for somebody who does not know them. */
export function oatAdd(text: string, what: "heading" | "list" | "steps" | "table" | "choices" | "bold" | "link" | "picture", words: string, n = 0): string {
  const add = what === "heading" ? `## ${words}` : what === "list" ? `- ${words}\n- ${words}` : what === "steps" ? `- [ ] ${words}\n- [ ] ${words}` : what === "choices" ? `( ) ${words}` : what === "table" ? `| ${words} | ${words} |\n| ${words} | ${words} |` : what === "bold" ? `**${words}**` : what === "link" ? `[${words}](https://example.com)` : `[[${n}]]`; return `${text.trimEnd()}${text.trim() ? "\n" : ""}${add}`;
}
