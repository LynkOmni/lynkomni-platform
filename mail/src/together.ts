/** Several people write one email at once. The words are one row of pieces (a tag, or one letter), and a change says how many to keep, to leave out and what to put in.
 * The mailbox puts the changes into one order; whoever was a moment later has their change moved over the ones before it, so both stay, on every screen the same. The server and the app use this one file. */
import { without } from "./bytes.js";
export type Change = (number | string)[];
export interface Writer { person: string; name: string; address: string; /** Asked by the one whose email it is, and not one of the mailbox itself. */ asked: boolean; /** Writing or reading right now. */ here: boolean; /** Where their cursor stands, -1 when it is somewhere else. */ pos: number }
export const TAGS = new Set(["a", "b", "strong", "i", "em", "u", "s", "strike", "sub", "sup", "p", "div", "span", "br", "ul", "ol", "li", "h1", "h2", "h3", "h4", "blockquote", "pre", "code", "hr", "img", "font", "table", "thead", "tbody", "tr", "td", "th"]);
const EMPTY = new Set(["br", "hr", "img"]), PIECE = /<(?:[^<>"']|"[^"]*"|'[^']*')*>|&(?:#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,30});|[^]/giu;
const ATTRS: Record<string, RegExp> = { href: /^(https?:|mailto:|tel:)/i, src: /^cid:[\w.@-]{1,80}$/, "data-cid": /^[\w.-]{1,80}$/, alt: /^[^<>]*$/, width: /^\d{1,4}$/, height: /^\d{1,4}$/, color: /^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i, face: /^[\w ,'-]{1,100}$/, size: /^[1-7]$/, dir: /^(ltr|rtl|auto)$/, colspan: /^\d{1,2}$/, rowspan: /^\d{1,2}$/, style: /^(?:\s*(?:color|background-color|font-weight|font-style|font-size|font-family|text-align|text-decoration(?:-line)?|line-height|margin(?:-[a-z]+)?|padding(?:-[a-z]+)?|width|height|max-width|border(?:-[a-z]+)*)\s*:\s*(?:[\w #.,%+'-]|rgba?\([\d ,.%/]+\)|&quot;)+;?)+\s*$/i };
/** One tag as it may stand in an email that several people write, or nothing when it may not. A program, a form or a picture from somewhere else never gets in. */
export function tame(tag: string): string {
  const m = /^<(\/?)([a-z][a-z0-9]*)((?:[^"']|"[^"]*"|'[^']*')*?)\s*\/?>$/i.exec(tag); if (!m) return ""; const name = m[2]!.toLowerCase(); if (!TAGS.has(name)) return ""; if (m[1]) return EMPTY.has(name) ? "" : `</${name}>`;
  let out = ""; for (const a of m[3]!.matchAll(/([a-z][a-z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) { const k = a[1]!.toLowerCase(), v = (a[2] ?? a[3] ?? a[4] ?? "").replace(/"/g, "&quot;"), ok = ATTRS[k]; if (ok && v.length <= 2000 && ok.test(v)) out += ` ${k}="${v}"`; } return `<${name}${out}>`;
}
/** Without what a page says to a machine. Taken out again and again until nothing changes, so two halves never make a whole; what doesn't come to rest is not words. */
function plainOf(html: string): string { let s = html; for (let i = 0; i < 40; i++) { const was = s; s = without(s, "<!--", "-->"); for (const t of SHUT) s = unpaged(s, t); if (s === was) return s; } return ""; }
const SHUT = ["script", "style", "title", "textarea", "template", "noscript", "iframe", "svg", "math"];
/** Without a part and all that stands in it, from its beginning to its end; one that never ends takes the rest with it. */
function unpaged(s: string, tag: string): string { const low = s.replace(/[A-Z]+/g, (x) => x.toLowerCase()), begin = `<${tag}`, end = `</${tag}`; let out = "", i = 0; for (let a = low.indexOf(begin); a >= 0; a = low.indexOf(begin, i)) { if (/[a-z0-9-]/.test(low[a + begin.length] ?? "")) { out += s.slice(i, a + begin.length); i = a + begin.length; continue; } out += s.slice(i, a); const b = low.indexOf(end, a), c = b < 0 ? -1 : low.indexOf(">", b); if (c < 0) return out; i = c + 1; } return out + s.slice(i); }
/** The row of pieces of one email, with nothing in it that may not stand there. */
export function rowOf(html: string): string[] { const out: string[] = []; for (const p of plainOf(html).match(PIECE) ?? []) if (p.length > 1 && p[0] === "<") { const t = tame(p); if (t) out.push(t); } else out.push(p === "<" ? "&lt;" : p === ">" ? "&gt;" : p === "&" ? "&amp;" : p); return out; }
const keep = (c: Change, n: number): void => { if (n <= 0) return; const l = c[c.length - 1]; if (typeof l === "number" && l > 0) c[c.length - 1] = l + n; else c.push(n); }, drop = (c: Change, n: number): void => { if (n <= 0) return; const l = c[c.length - 1]; if (typeof l === "number" && l < 0) c[c.length - 1] = l - n; else c.push(-n); }, put = (c: Change, s: string): void => { if (!s) return; const l = c[c.length - 1]; if (typeof l === "string") c[c.length - 1] = l + s; else if (typeof l === "number" && l < 0) { const k = c[c.length - 2]; if (typeof k === "string") c[c.length - 2] = k + s; else c.splice(c.length - 1, 0, s); } else c.push(s); };
const cut = (s: string): string[] => s.match(PIECE) ?? [];
/** Nothing is changed by it. */
export const idle = (c: Change): boolean => c.every((x) => typeof x === "number" && x >= 0);
/** How long a row this change belongs to is, or null when it is no change at all. */
export function lengthOf(c: unknown): number | null { if (!Array.isArray(c) || c.length > 20_000) return null; let n = 0; for (const x of c) if (typeof x === "string") { if (!x) return null; } else if (Number.isSafeInteger(x) && x !== 0) n += Math.abs(x as number); else return null; return Number.isSafeInteger(n) ? n : null; }
/** Only pieces that may stand in an email. */
export const tidy = (c: Change): boolean => c.every((x) => typeof x === "number" || rowOf(x).join("") === x);

export function applied(row: string[], c: Change): string[] { const out: string[] = []; let i = 0; for (const x of c) if (typeof x === "string") out.push(...cut(x)); else if (x > 0) { for (let k = 0; k < x; k++) out.push(row[i++]!); } else i -= x; while (i < row.length) out.push(row[i++]!); return out; }

/** What changed from one row to the other, as few pieces as can be found quickly: two people in two places are two small changes, never one large one. */
export function changed(a: string[], b: string[]): Change {
  let s = 0, e = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const x = a.slice(s, a.length - e), y = b.slice(s, b.length - e), c: Change = []; keep(c, s); const mid = x.length && y.length ? walk(x, y) : null; if (mid) for (const [k, t] of mid) if (k === 0) keep(c, 1); else if (k < 0) drop(c, 1); else put(c, t); if (!mid) { drop(c, x.length); put(c, y.join("")); } return c;
}
/** Myers' shortest way from one row to the other; null when they are too different to be worth it. */
function walk(a: string[], b: string[], most = 400): [number, string][] | null {
  const n = a.length, m = b.length, off = most + 1, v = new Int32Array(2 * off + 1), past: Int32Array[] = [];
  for (let d = 0; d <= Math.min(most, n + m); d++) {
    past.push(v.slice()); for (let k = -d; k <= d; k += 2) {
      let x = k === -d || k !== d && v[off + k - 1]! < v[off + k + 1]! ? v[off + k + 1]! : v[off + k - 1]! + 1, y = x - k; while (x < n && y < m && a[x] === b[y]) { x++; y++; } v[off + k] = x;
      if (x >= n && y >= m) {
        const out: [number, string][] = []; for (let D = d, X = n, Y = m; D >= 0; D--) { const p = past[D]!, K = X - Y, up = K === -D || K !== D && p[off + K - 1]! < p[off + K + 1]!, px = D ? up ? p[off + K + 1]! : p[off + K - 1]! : 0, pk = up ? K + 1 : K - 1, py = D ? px - pk : 0; while (X > px && Y > py) { out.push([0, ""]); X--; Y--; } if (D) { if (up) out.push([1, b[Y - 1]!]); else out.push([-1, ""]); X = px; Y = py; } } return out.reverse();
      }
    }
  }
  return null;
}
/** Moves a change over another one that came to the same row. Where both put something at the same place, the one that was `first` stays in front. */
export function moved(c: Change, over: Change, first: boolean): Change {
  const out: Change = [], l = [...c], o = [...over]; let x = l.shift(), y = o.shift();
  while (x !== undefined || y !== undefined) {
    if (typeof x === "string" && (first || typeof y !== "string")) { put(out, x); x = l.shift(); continue; }
    if (typeof y === "string") { keep(out, cut(y).length); y = o.shift(); continue; } if (typeof x === "string") { put(out, x); x = l.shift(); continue; }
    if (x === undefined) break; if (y === undefined) { if (x > 0) keep(out, x); else drop(out, -x); x = l.shift(); continue; }
    const n = Math.min(Math.abs(x), Math.abs(y)); if (y > 0) { if (x > 0) keep(out, n); else drop(out, n); } x = Math.abs(x) === n ? l.shift() : x > 0 ? x - n : x + n; y = Math.abs(y) === n ? o.shift() : y > 0 ? y - n : y + n;
  }
  return out;
}
/** Where a cursor stands afterwards. What another person puts in at this very place goes behind it. */
export function placed(at: number, c: Change): number { let i = 0, d = 0; for (const x of c) if (typeof x === "string") { if (i < at) d += cut(x).length; } else if (x > 0) { i += x; if (i > at) break; } else { const gone = Math.min(-x, Math.max(0, at - i)); d -= gone; i -= x; if (i > at) break; } return at + d; }
/** One writer's side: what the mailbox had when they last spoke, and what they sent and haven't heard about. It never asks anybody to stop typing. */
export class Side {
  private out: { row: string[]; op: Change; turn: string } | null = null;
  constructor(public rev: number, private base: string[], private name: () => string) {}
  /** What goes to the mailbox now. Until an answer comes, the same change goes again under the same name. */
  send(now: string[]): { rev: number; op: Change | null; turn: string } { if (!this.out) { const op = changed(this.base, now); if (!idle(op)) this.out = { row: now, op, turn: this.name() }; } return { rev: this.rev, op: this.out?.op ?? null, turn: this.out?.turn ?? "" }; }
  /** The answer: the row as it has to stand on this screen now, with what was typed meanwhile still in it. Null when nothing came from the others. */
  got(r: { rev: number; ops: Change[]; then: Change[] }, now: string[]): { row: string[]; over: Change[] } | null {
    let mine: Change = this.out?.op ?? []; const over: Change[] = []; let base = this.base, late = changed(this.out?.row ?? this.base, now); const theirs = (o: Change): void => { const p = moved(o, late, true); late = moved(late, o, false); over.push(p); };
    for (const o of r.ops) { base = applied(base, o); const o2 = moved(o, mine, true); mine = moved(mine, o, false); theirs(o2); } base = applied(base, mine); for (const o of r.then) { base = applied(base, o); theirs(o); }
    this.base = base; this.rev = r.rev; this.out = null; const real = over.filter((o) => !idle(o)); if (!real.length) return null; let row = now; for (const o of over) row = applied(row, o); return { row, over };
  }
  /** The mailbox forgot the changes in between: its words are taken as one change of the others. */
  lost(rev: number, doc: string, now: string[]): { row: string[]; over: Change[] } | null { this.out = null; const to = rowOf(doc), o = changed(this.base, to), late = changed(this.base, now), p = moved(o, late, true); this.base = to; this.rev = rev; return idle(p) ? null : { row: applied(now, p), over: [p] }; }
}
