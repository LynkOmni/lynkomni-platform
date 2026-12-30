/** Makes the styling of a stranger's email harmless before anybody sees it, and of anything pasted into a signature. It reads the page
 * itself and writes a new one from the short list of things that are allowed, so what it does not know can never come through. Pictures
 * from outside wait until the reader asks: opening one tells the sender when and where the email was read. */
import { asciiDomain } from "./address.js"; import { lower } from "./bytes.js";
const TAGS = new Set("a abbr address article aside b bdi bdo big blockquote br caption center cite code col colgroup dd del details dfn div dl dt em figcaption figure font footer h1 h2 h3 h4 h5 h6 header hr i img ins kbd li main mark nav ol p pre q rp rt ruby s samp section small span strike strong sub summary sup table tbody td tfoot th thead time tr tt u ul var wbr".split(" "));
const EMPTY = new Set(["br", "hr", "img", "col", "wbr"]);
/** Everything inside these goes with them. */
const GONE = new Set("script style title textarea select option iframe frame frameset noframes object embed applet audio video canvas svg math template noscript xmp plaintext listing".split(" "));
const ATTR = new Set("align alt bgcolor border cellpadding cellspacing color cols colspan dir face headers height hspace lang nowrap rowspan rows scope size span start summary title type valign value vspace width".split(" "));
const STYLE = /^(background(-color)?|border(-(top|right|bottom|left|inline|block|collapse|spacing|radius|color|style|width))*|border-(top|bottom)-(left|right)-radius|box-sizing|clear|color|direction|display|float|font(-(family|size|style|variant|weight|stretch))?|gap|height|letter-spacing|line-height|list-style(-type|-position)?|margin(-(top|right|bottom|left|inline|block)(-(start|end))?)?|max-(height|width)|min-(height|width)|opacity|overflow-wrap|padding(-(top|right|bottom|left|inline|block)(-(start|end))?)?|table-layout|text-(align|decoration(-(color|line|style|thickness))?|indent|overflow|transform)|unicode-bidi|vertical-align|white-space|width|word-(break|spacing|wrap)|writing-mode)$/;
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", colon: ":", tab: "\t", newline: "\n", sol: "/", bsol: "\\", lpar: "(", rpar: ")", semi: ";", num: "#", period: ".", commat: "@" };
/** Only the names that could hide something are read here; any other, like &eacute;, stays as it was written. */
export const plainText = (s: string): string => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));?/gi, (x, d?: string, h?: string, n?: string) => { if (n) return NAMED[n.toLowerCase()] ?? x; const c = d ? Number(d) : parseInt(h!, 16); return c > 0 && c <= 0x10ffff && !(c >= 0xd800 && c < 0xe000) ? String.fromCodePoint(c) : ""; });
export const escapeText = (s: string): string => s.replace(/&(?!(?:[a-z][a-z0-9]{1,30}|#\d{1,7}|#x[0-9a-f]{1,6});)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const escapeAttr = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export interface CleanOptions {
  /** ask: pictures from outside are left out and counted. show: they come through `via`, never straight from the sender's machine. */
  pictures?: "ask" | "show"; via?: (url: string) => string; /** Pictures that travelled inside the email: their name, and where the app shows them. */
  inside?: (cid: string) => string | null; /** Words first: pictures that travelled inside the email are left out too, and named, so the app can say how large they are. */ light?: boolean; /** For a signature: pictures are kept as cid: and nothing from outside is left. */ keepCid?: boolean;
}
export interface Clean { html: string; pictures: string[]; trackers: number; /** Links that say one place and lead to another. */ false_links: { shown: string; real: string }[]; cut: boolean; /** The pictures inside the email that wait, by their name; one written into the text itself counts by its size. */ waits: { cid: string; bytes: number }[] }

export function cleanStyle(s: string): string {
  const out: string[] = [];
  for (const d of s.replace(/\/\*[^]*?(\*\/|$)/g, "").slice(0, 5000).split(";")) {
    const c = d.indexOf(":"); if (c < 1) continue; const k = d.slice(0, c).trim().toLowerCase(), v = d.slice(c + 1).replace(/!\s*important/i, "").trim();
    if (!STYLE.test(k) || !v || v.length > 300 || /[\\<>{}@]|url|expression|image|attr|var\s*\(|env\s*\(|javascript|&/i.test(v) || !/^[\p{L}\p{N}\s#%.,()'"+*/_-]+$/u.test(v)) continue;
    if (k === "display" && !/^(block|inline|inline-block|table(-\w+)*|none|list-item)$/i.test(v)) continue; if (/^(margin|text-indent)/.test(k) && /-\s*\d/.test(v)) continue;                       // nothing slides over the app or hides beside it
    out.push(`${k}:${v}`);
  }
  return out.join(";");
}
/** An address a link may lead to, or "" . */
export function safeLink(url: string): string {
  const u = plainText(url).replace(/[\x00-\x20\x7f-\xa0\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/g, (x) => /^ +$/.test(x) ? " " : "").trim(); if (/^(mailto|tel|sms):/i.test(u)) return u.length < 4000 ? u.replace(/ /g, "%20") : "";
  if (!/^(https?:)?\/\//i.test(u) || u.length > 8000) return ""; try { const x = new URL(u.startsWith("//") ? "https:" + u : u); if (x.username || x.password) { x.username = ""; x.password = ""; } return x.protocol === "http:" || x.protocol === "https:" ? x.href : ""; } catch { return ""; }
}
const PLACE = /^\s*(?:https?:\/\/)?((?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,24})(?:[/:?#][^\s]*)?\s*$/iu;
/** The last two parts of a name are close enough to say "the same house" here: this only decides on a warning. */
const house = (h: string): string => { const p = h.split("."); return p.slice(p.length > 2 && p[p.length - 1]!.length === 2 && p[p.length - 2]!.length <= 3 ? -3 : -2).join("."); };

export function clean(html: string, opt: CleanOptions = {}): Clean {
  const MOST = 5_000_000, waits: Clean["waits"] = [], out: string[] = [], open: string[] = [], pictures: string[] = [], falseLinks: Clean["false_links"] = []; let trackers = 0, i = 0, cut = html.length > MOST, depth = 0, link: { real: string; words: string } | null = null; const s = html.slice(0, MOST), low = lower(s);
  const shut = (): void => { const t = open.pop()!; if (t === "\u0000") return; out.push(`</${t}>`); if (t === "a" && link) { const m = PLACE.exec(plainText(link.words)); if (m) { const a = asciiDomain(m[1]!), b = asciiDomain(new URL(link.real).hostname); if (a && b && house(a) !== house(b) && falseLinks.length < 50) falseLinks.push({ shown: a, real: b }); } link = null; } };
  const words = (t: string): void => { if (!t) return; out.push(escapeText(t.replace(/\u0000/g, ""))); if (link && link.words.length < 500) link.words += t; };
  while (i < s.length) {
    const lt = s.indexOf("<", i); if (lt < 0) { words(s.slice(i)); break; } words(s.slice(i, lt)); i = lt;
    if (low.startsWith("<!--", i)) { const e = s.indexOf("-->", i + 4); i = e < 0 ? s.length : e + 3; continue; }
    const m = /^<(\/?)([a-z][a-z0-9:_-]*)/i.exec(s.slice(i, i + 60)); if (!m) { if (s[i + 1] === "!" || s[i + 1] === "?") { const e = s.indexOf(">", i); i = e < 0 ? s.length : e + 1; } else { words("<"); i++; } continue; }
    const name = m[2]!.toLowerCase(); let j = i + m[0].length; const at = new Map<string, string>();
    for (;;) {                                                       // the attributes, as a browser reads them
      while (j < s.length && /[\s/]/.test(s[j]!)) j++; if (j >= s.length || s[j] === ">") break; const a = j; while (j < s.length && !/[\s/>=]/.test(s[j]!)) j++; if (j === a) { j++; continue; } const k = s.slice(a, j).toLowerCase(); while (j < s.length && /\s/.test(s[j]!)) j++; let v = "";
      if (s[j] === "=") { j++; while (j < s.length && /\s/.test(s[j]!)) j++; const q = s[j]; if (q === '"' || q === "'") { const e = s.indexOf(q, j + 1), end = e < 0 ? s.length : e; v = s.slice(j + 1, end); j = end + 1; } else { const b = j; while (j < s.length && !/[\s>]/.test(s[j]!)) j++; v = s.slice(b, j); } }
      if (at.size < 60 && !at.has(k)) at.set(k, v);
    }
    if (j >= s.length) break;                                         // a tag that never ends is no tag, as in a browser
    i = j + 1;
    if (m[1]) { const n = open.lastIndexOf(name); if (n >= 0 && TAGS.has(name)) while (open.length > n) shut(); continue; }
    if (GONE.has(name)) { if (name === "plaintext") break; const e = low.indexOf(`</${name}`, i); if (e >= 0) { const g = s.indexOf(">", e); i = g < 0 ? s.length : g + 1; } else if (!/^(embed|frame|option)$/.test(name)) i = s.length; continue; }
    if (!TAGS.has(name)) continue; if (depth++ > 200_000 || open.length > 400) { cut = true; if (depth > 200_000) break; continue; }
    if (name === "a" && open.includes("a")) while (open.includes("a")) shut();
    let extra = ""; const style = cleanStyle(plainText(at.get("style") ?? ""));
    for (const [k, v] of at) if (ATTR.has(k) && !(name !== "ol" && k === "type")) { const t = plainText(v).slice(0, 1000); if (k !== "bgcolor" && k !== "color" || /^#?[a-z0-9]{1,30}$/i.test(t)) extra += ` ${k}="${escapeAttr(t)}"`; }
    if (name === "a") { const to = safeLink(at.get("href") ?? ""); if (to) { extra += ` href="${escapeAttr(to)}" target="_blank" rel="noopener noreferrer nofollow"`; if (/^http/.test(to)) link = { real: to, words: "" }; } }
    if (name === "img") {
      const src = plainText(at.get("src") ?? "").trim(), cid = /^cid:(.{1,300})$/i.exec(src)?.[1], tiny = /^0*[0-3](px)?$/i.test((at.get("width") ?? "").trim()) || /^0*[0-3](px)?$/i.test((at.get("height") ?? "").trim()) || /(^|;)\s*(width|height|max-width|max-height)\s*:\s*[0-3](px)?\s*(;|$)|display\s*:\s*none|visibility\s*:\s*hidden/i.test(at.get("style") ?? "");
      if (cid) { const url = opt.keepCid ? src : opt.inside?.(cid) ?? ""; if (!url) continue; if (opt.light) { if (!waits.some((w) => w.cid === cid)) waits.push({ cid, bytes: 0 }); extra += ' data-outside="in"'; } else extra += ` src="${escapeAttr(url)}"`; }
      else if (/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(src) && !opt.keepCid) { if (opt.light) { waits.push({ cid: "", bytes: Math.floor(src.length * 0.75) }); extra += ' data-outside="in"'; } else extra += ` src="${escapeAttr(src.replace(/\s+/g, ""))}"`; }
      else { const url = safeLink(src); if (!/^http/.test(url)) continue; if (tiny) { trackers++; continue; } if (opt.keepCid && !opt.via) continue; if (!pictures.includes(url) && pictures.length < 500) pictures.push(url); if (opt.pictures === "show" && opt.via) extra += ` src="${escapeAttr(opt.via(url))}"`; else extra += ` data-outside="${pictures.indexOf(url)}"`; }
      if (!at.has("alt")) extra += ' alt=""';
    }
    out.push(`<${name}${extra}${style ? ` style="${escapeAttr(style)}"` : ""}>`); if (link && name === "img") link.words += " \u0001"; if (!EMPTY.has(name)) open.push(name);
  }
  while (open.length) shut();
  return { html: out.join(""), pictures, trackers, false_links: falseLinks, cut, waits };
}
