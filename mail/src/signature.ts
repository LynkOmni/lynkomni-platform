/** Signatures: a design made of rows that a person can move, size and colour, or HTML of their own. The same design can belong to the
 * whole company; then each person's own details fill it, and an empty detail hides its line. Written the old way, with tables and styles
 * on every piece, because that is what every mail program shows right. */
import { MailError } from "./company.js";
import { clean, cleanStyle, escapeAttr, escapeText, safeLink } from "./clean.js";
import { htmlWords } from "./mime.js";

/** Words in {braces} are details: {name} {role} {phone} {email} {company} {photo}, and any other the company adds. */
export type Piece =
  | { kind: "text"; text: string; size?: number; colour?: string; bold?: boolean; italic?: boolean; link?: string }
  | { kind: "picture"; key: string; width: number; height?: number; alt: string; link?: string; round?: boolean }      // key "{photo}" is the person's own photo
  | { kind: "button"; text: string; link: string; colour?: string; back?: string }
  | { kind: "links"; items: { name: string; link: string; key?: string }[]; size?: number }
  | { kind: "html"; html: string };
export interface Line { style: "solid" | "dashed" | "dotted" | "double"; colour: string; thick: number; length: number; space: number }
/** Columns stand beside each other, and the pieces in a column under each other. `scale` changes everything together, in percent. */
export interface Design { columns: Piece[][]; line: Line | null; scale: number; font: string; size: number; colour: string; gap: number; /** Details only the company may change. */ locked?: string[] }
export interface Signature { id: string; name: string; design: Design }
export interface Details { [detail: string]: string }
export interface Made { html: string; text: string; pictures: { key: string; cid: string }[] }
export const NO_DESIGN: Design = { columns: [[]], line: { style: "solid", colour: "#cccccc", thick: 1, length: 100, space: 8 }, scale: 100, font: "Arial, Helvetica, sans-serif", size: 14, colour: "#333333", gap: 12 };
const between = (n: number, a: number, b: number): number => Math.min(b, Math.max(a, Math.round(Number.isFinite(n) ? n : a))), COLOUR = /^#[0-9a-f]{6}$/i;

export function checkDesign(d: Design): Design {
  const no = (code: string, x = ""): never => { throw new MailError(code, x); }; const colour = (c?: string): void => { if (c !== undefined && !COLOUR.test(c)) no("colour_wrong", c); };
  if (!d.columns.length || d.columns.length > 4 || d.columns.reduce((n, c) => n + c.length, 0) > 40) no("signature_too_long"); if (JSON.stringify(d).length > 200_000) no("signature_too_long"); colour(d.colour); if (d.line) { colour(d.line.colour); if (!["solid", "dashed", "dotted", "double"].includes(d.line.style)) no("line_wrong"); }
  for (const p of d.columns.flat()) {
    if (p.kind === "text" || p.kind === "button") colour(p.colour); if (p.kind === "button") colour(p.back); const links = p.kind === "links" ? p.items.map((x) => x.link) : p.kind === "html" ? [] : [p.link ?? ""];
    for (const l of links) if (l && !/\{\w+\}/.test(l) && !safeLink(l)) no("link_wrong", l); if (p.kind === "picture" && !p.alt.trim()) no("words_for_picture_missing");
  }
  return d;
}
/** Puts the details in. Null when a detail this piece needs is empty: then the whole piece is left out. */
function fill(s: string, who: Details): string | null { let empty = false; const t = s.replace(/\{(\w{1,40})\}/g, (_x, k: string) => { const v = (who[k] ?? "").trim(); if (!v) empty = true; return v; }); return empty ? null : t; }
const lines = (s: string): string => escapeText(s).replace(/\r?\n/g, "<br>");
export function makeSignature(d: Design, who: Details, tag = "sig"): Made {
  const pictures: Made["pictures"] = [], z = between(d.scale, 25, 300) / 100, px = (n: number): number => Math.max(1, Math.round(n * z)), base = `font-family:${d.font.replace(/[^A-Za-z0-9 ,'-]/g, "")};color:${d.colour}`, words: string[] = [], out: string[] = [];
  const cidOf = (key: string): string => { let p = pictures.find((x) => x.key === key); if (!p) { p = { key, cid: `${tag}${pictures.length + 1}@sig` }; pictures.push(p); } return p.cid; }, a = (link: string | null | undefined, inner: string, style = "color:inherit"): string => { const l = link ? safeLink(link) : ""; return l ? `<a href="${escapeAttr(l)}" style="${style}">${inner}</a>` : inner; };
  for (const col of d.columns) {
    const cell: string[] = [];
    for (const p of col) switch (p.kind) {
      case "text": { const t = fill(p.text, who); if (t === null || !t.trim()) break; const l = p.link ? fill(p.link, who) : ""; cell.push(`<div style="${base};font-size:${px(p.size ?? d.size)}px;line-height:1.4${p.colour ? `;color:${p.colour}` : ""}${p.bold ? ";font-weight:bold" : ""}${p.italic ? ";font-style:italic" : ""}">${a(l, lines(t))}</div>`); words.push(t + (l && !t.includes(l.replace(/^(https?:\/\/|mailto:|tel:)/, "")) ? ` ${l}` : "")); break; }
      case "picture": { const key = fill(p.key, who); if (!key) break; const w = px(between(p.width, 1, 800)), h = p.height ? px(between(p.height, 1, 800)) : 0, alt = fill(p.alt, who) ?? ""; cell.push(`<div style="padding:${px(2)}px 0">${a(p.link ? fill(p.link, who) : "", `<img src="cid:${cidOf(key)}" width="${w}"${h ? ` height="${h}"` : ""} alt="${escapeAttr(alt)}" style="display:block;border:0;width:${w}px;${h ? `height:${h}px` : "height:auto"}${p.round ? ";border-radius:50%" : ""}">`)}</div>`); break; }
      case "button": { const t = fill(p.text, who), l = fill(p.link, who); if (!t || !l || !safeLink(l)) break; cell.push(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:${px(4)}px 0"><tr><td style="background:${p.back ?? "#333333"};padding:${px(8)}px ${px(16)}px;border-radius:${px(6)}px">${a(l, escapeText(t), `${base};color:${p.colour ?? "#ffffff"};font-size:${px(d.size)}px;text-decoration:none;font-weight:bold`)}</td></tr></table>`); words.push(`${t}: ${l}`); break; }
      case "links": { const got = p.items.map((x) => ({ ...x, l: fill(x.link, who) })).filter((x) => x.l && safeLink(x.l)); if (!got.length) break; const s = px(p.size ?? 20); cell.push(`<div style="${base};font-size:${px(d.size)}px;padding:${px(4)}px 0">${got.map((x) => a(x.l, x.key ? `<img src="cid:${cidOf(x.key)}" width="${s}" height="${s}" alt="${escapeAttr(x.name)}" style="border:0;vertical-align:middle">` : escapeText(x.name))).join("&nbsp;&nbsp;")}</div>`); for (const x of got) words.push(`${x.name}: ${x.l}`); break; }
      case "html": { const t = p.html.replace(/\{(\w{1,40})\}/g, (_x, k: string) => escapeText((who[k] ?? "").trim())); const c = clean(t, { keepCid: true }).html.replace(/src="cid:([^"]+)"/g, (_x, k: string) => `src="cid:${cidOf(k)}"`); if (c.trim()) { cell.push(c); words.push(htmlWords(c).trim()); } break; }
    }
    if (cell.length) out.push(`<td valign="top" style="vertical-align:top${out.length ? `;padding-inline-start:${px(d.gap)}px;padding-left:${px(d.gap)}px` : ""}">${cell.join("")}</td>`);
  }
  if (!out.length) return { html: "", text: "", pictures: [] };
  const l = d.line, line = l ? `<div style="${cleanStyle(`border-top:${between(l.thick, 1, 20)}px ${l.style} ${l.colour};width:${between(l.length, 5, 100)}%;margin:${between(l.space, 0, 60)}px 0`)};font-size:0;line-height:0">&nbsp;</div>` : "";
  return { html: `<div class="mail-signature">${line}<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${out.join("")}</tr></table></div>`, text: `-- \n${words.join("\n")}`, pictures };
}
