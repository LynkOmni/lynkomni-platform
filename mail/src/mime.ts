/** Reads an email as it came over the wire. An email may be damaged, enormous or made to break its reader, so everything here has a
 * limit, nothing throws, and what was cut or wrong is named in `problems` (the original is always kept whole beside it). */
import { charsetText, guessText, latin, unbase64, unquote, fromLatin } from "./bytes.js";
import { readPeople, type Person } from "./address.js";

export const LIMITS = { header_bytes: 256 * 1024, headers: 1000, depth: 12, parts: 500, text: 2_000_000, refs: 50, value: 20_000 } as const;
export type Problem = "headers_cut" | "too_deep" | "too_many_parts" | "text_cut" | "no_end" | "date_missing" | "date_wrong" | "too_many_people" | "from_missing" | "from_many" | "header_repeated";
export interface FilePart { name: string; type: string; size: number; inline: boolean; cid: string; path: string; bytes: Uint8Array }
export interface Mail {
  headers: [string, string][]; mid: string; refs: string[]; subject: string; date: number | null;
  from: Person[]; sender: Person | null; replyTo: Person[]; to: Person[]; cc: Person[]; people: number;
  text: string; html: string; files: FilePart[]; problems: Problem[]; bodyAt: number;
}

/** Where the headers end: the first empty line. Lines may end in CRLF or, from old senders, in LF alone. */
function headerEnd(b: Uint8Array, from: number, to: number): { end: number; body: number } {
  if (b[from] === 10) return { end: from, body: from + 1 };
  if (b[from] === 13 && b[from + 1] === 10) return { end: from, body: from + 2 };
  for (let i = from; i < to; i++) {
    if (b[i] !== 10) continue;
    if (b[i + 1] === 10) return { end: i, body: i + 2 };
    if (b[i + 1] === 13 && b[i + 2] === 10) return { end: i, body: i + 3 };
  }
  return { end: to, body: to };
}
/** The headers alone, as a report about an email brings them. */
export const readHeadersOf = (b: Uint8Array): [string, string][] => readHeaders(b, 0, headerEnd(b, 0, b.length).end, new Set());
function readHeaders(b: Uint8Array, from: number, end: number, problems: Set<Problem>): [string, string][] {
  let to = end;
  if (to - from > LIMITS.header_bytes) { to = from + LIMITS.header_bytes; problems.add("headers_cut"); }
  const out: [string, string][] = [];
  for (const line of guessText(b.subarray(from, to)).split(/\r?\n/)) {
    if (/^[ \t]/.test(line) && out.length) { const last = out[out.length - 1]!; if (last[1].length < LIMITS.header_bytes) last[1] += " " + line.trim(); continue; }
    const c = line.indexOf(":");
    if (c < 1 || /\s/.test(line.slice(0, c).trimEnd())) continue;
    if (out.length >= LIMITS.headers) { problems.add("headers_cut"); break; }
    out.push([line.slice(0, c).trim(), line.slice(c + 1).trim()]);
  }
  return out;
}
export const headerOf = (h: [string, string][], name: string): string => { const n = name.toLowerCase(); return h.find(([k]) => k.toLowerCase() === n)?.[1] ?? ""; };
export const headersOf = (h: [string, string][], name: string): string[] => { const n = name.toLowerCase(); return h.filter(([k]) => k.toLowerCase() === n).map(([, v]) => v); };

/** Encoded words (=?utf-8?B?...?=). Two neighbours in one alphabet are joined before they are read, because senders cut letters in half. */
export function words(s: string): string {
  if (!s.includes("=?")) return s;
  const re = /=\?([^?\s]{1,60})\?([bqBQ])\?([^?]*)\?=/g;
  let out = "", at = 0, open: { cs: string; parts: Uint8Array[] } | null = null;
  const flush = (): void => { if (!open) return; const n = open.parts.reduce((x, p) => x + p.length, 0), all = new Uint8Array(n); let o = 0; for (const p of open.parts) { all.set(p, o); o += p.length; } out += charsetText(all, open.cs); open = null; };
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const between = s.slice(at, m.index);
    const cs = m[1]!.split("*")[0]!.toLowerCase(), data = m[2]!.toLowerCase() === "b" ? unbase64(fromLatin(m[3]!)) : unquote(fromLatin(m[3]!), true);
    if (open && /^\s*$/.test(between) && (open as { cs: string }).cs === cs) (open as { parts: Uint8Array[] }).parts.push(data);
    else { const glued = open !== null && /^\s*$/.test(between); flush(); if (!glued) out += between; open = { cs, parts: [data] }; }
    at = m.index + m[0].length;
  }
  flush();
  return out + s.slice(at);
}
const clean = (s: string, max: number = LIMITS.value): string => s.slice(0, max * 2).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

/** A header with parts, such as Content-Type: its value and its parameters, also the ones cut into pieces (RFC 2231). */
export function withParams(line: string): { value: string; params: Record<string, string> } {
  const params: Record<string, string> = {}, cut: Record<string, { n: number; v: string; coded: boolean }[]> = {};
  let i = line.indexOf(";"); const value = (i < 0 ? line : line.slice(0, i)).replace(/\([^)]*\)/g, "").trim().toLowerCase();
  let count = 0;
  while (i >= 0 && i < line.length && count++ < 100) {
    i++; const eq = line.indexOf("=", i); if (eq < 0) break;
    const semi = line.indexOf(";", i); if (semi >= 0 && semi < eq) { i = semi; continue; }
    const key = line.slice(i, eq).trim().toLowerCase(); i = eq + 1; while (line[i] === " " || line[i] === "\t") i++;
    let v = "";
    if (line[i] === '"') { i++; while (i < line.length && line[i] !== '"') { if (line[i] === "\\" && i + 1 < line.length) i++; v += line[i++]; } i = line.indexOf(";", i); }
    else { const e = line.indexOf(";", i); v = line.slice(i, e < 0 ? undefined : e).trim(); i = e; }
    const m = /^([^*]+)\*(\d+)?(\*)?$/.exec(key);
    if (m) (cut[m[1]!] ??= []).push({ n: Number(m[2] ?? 0), v, coded: m[3] === "*" || m[2] === undefined });
    else if (key && !(key in params)) params[key] = v;
  }
  for (const [k, list] of Object.entries(cut)) {
    list.sort((a, b) => a.n - b.n);
    let cs = "utf-8"; const bytes: number[] = [];
    list.forEach((p, n) => {
      let v = p.v;
      if (p.coded && n === 0) { const q = v.split("'"); if (q.length >= 3) { cs = q[0] || "utf-8"; v = q.slice(2).join("'"); } }
      const raw = p.coded ? fromLatin(v.replace(/%([0-9a-fA-F]{2})/g, (_x, h: string) => String.fromCharCode(parseInt(h, 16)))) : new TextEncoder().encode(v);
      for (const x of raw) bytes.push(x);
    });
    params[k] = charsetText(new Uint8Array(bytes), cs);
  }
  return { value, params };
}
export const midsIn = (s: string): string[] => [...s.matchAll(/<([^<>\s]{1,500})>/g)].map((m) => m[1]!);

function readDate(s: string): number | null {
  const t = Date.parse(s.replace(/\([^)]*\)/g, "").trim());
  return Number.isFinite(t) && t > 0 && t < 4102444800000 ? t : null;
}
/** A file name that is safe to show and to save: no folders, no control characters, no marks that turn the letters around. */
export function safeName(name: string, type = ""): string {
  const n = name.replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f\u061c]/g, "").replace(/[\x00-\x1f\x7f]/g, "").split(/[\\/]/).pop()!.replace(/^\.+/, "").trim().slice(-180);
  if (n) return n;
  const ext: Record<string, string> = { "text/plain": "txt", "text/html": "html", "text/calendar": "ics", "message/rfc822": "eml", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "application/pdf": "pdf" };
  return "file" + (ext[type] ? "." + ext[type] : "");
}

interface Walk { b: Uint8Array; texts: string[]; htmls: string[]; files: FilePart[]; problems: Set<Problem>; parts: number; textSize: number }
function walk(w: Walk, from: number, to: number, depth: number, path: string, alt: boolean, dflt: string): void {
  if (++w.parts > LIMITS.parts) { w.problems.add("too_many_parts"); return; }
  const e = headerEnd(w.b, from, to), h = depth === 0 ? [] : readHeaders(w.b, from, e.end, w.problems);
  body(w, h, depth === 0 ? from : e.body, to, depth, path, alt, dflt);
}
function body(w: Walk, h: [string, string][], from: number, to: number, depth: number, path: string, alt: boolean, dflt: string): void {
  const ct = withParams(headerOf(h, "content-type") || dflt), cd = withParams(headerOf(h, "content-disposition")), type = /^[\w.+-]+\/[\w.+-]+$/.test(ct.value) ? ct.value : ct.value.startsWith("text") ? "text/plain" : "application/octet-stream";
  if (type.startsWith("multipart/") && ct.params["boundary"]) {
    if (depth >= LIMITS.depth) { w.problems.add("too_deep"); keep(w, h, type, "", from, to, path, false, ""); return; }
    const cuts = boundaries(w.b, from, to, ct.params["boundary"]);
    if (!cuts.closed) w.problems.add("no_end");
    cuts.parts.forEach(([a, z], n) => { if (w.parts <= LIMITS.parts) walk(w, a, z, depth + 1, path ? `${path}.${n + 1}` : `${n + 1}`, type === "multipart/alternative" || alt, type === "multipart/digest" ? "message/rfc822" : "text/plain"); });
    return;
  }
  const name = words(cd.params["filename"] ?? ct.params["name"] ?? ""), cid = headerOf(h, "content-id").replace(/^<|>$/g, "").trim();
  if ((type === "text/plain" || type === "text/html") && cd.value !== "attachment" && !name) {
    const bytes = decoded(w.b.subarray(from, to), headerOf(h, "content-transfer-encoding"));
    let cs = ct.params["charset"] ?? "";
    if (!cs && type === "text/html") cs = /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]{2,40})/i.exec(latin(bytes, 0, Math.min(bytes.length, 2048)))?.[1] ?? "";
    const room = LIMITS.text - w.textSize;
    if (room <= 0) { w.problems.add("text_cut"); return; }
    let t = charsetText(bytes, cs); if (t.length > room) { t = t.slice(0, room); w.problems.add("text_cut"); }
    w.textSize += t.length;
    (type === "text/html" ? w.htmls : w.texts).push(t);
    return;
  }
  keep(w, h, type, name, from, to, path, cd.value === "inline" || (cid !== "" && cd.value !== "attachment"), cid);
}
function keep(w: Walk, h: [string, string][], type: string, name: string, from: number, to: number, path: string, inline: boolean, cid: string): void {
  const subject = type === "message/rfc822" && !name ? clean(words(headerOf(readHeaders(w.b, from, headerEnd(w.b, from, to).end, new Set()), "subject")), 80) : "";
  const bytes = type.startsWith("multipart/") ? w.b.subarray(from, to) : decoded(w.b.subarray(from, to), headerOf(h, "content-transfer-encoding"));
  w.files.push({ name: safeName(name || (subject ? subject + ".eml" : ""), type), type, size: bytes.length, inline, cid, path: path || "1", bytes });
}
function decoded(b: Uint8Array, how: string): Uint8Array {
  const e = how.trim().toLowerCase();
  return e === "base64" ? unbase64(b) : e === "quoted-printable" ? unquote(b) : b;
}
function boundaries(b: Uint8Array, from: number, to: number, boundary: string): { parts: [number, number][]; closed: boolean } {
  const mark = fromLatin("--" + boundary.slice(0, 200)), parts: [number, number][] = [];
  let open = -1, closed = false;
  for (let i = from; i < to;) {
    if (b[i] === 45 && b[i + 1] === 45 && same(b, i, mark)) {
      let j = i + mark.length; const end = b[j] === 45 && b[j + 1] === 45; if (end) j += 2;
      let k = j; while (b[k] === 32 || b[k] === 9) k++;
      if (k >= to || b[k] === 10 || (b[k] === 13 && b[k + 1] === 10)) {
        if (open >= 0) { let z = i; if (b[z - 1] === 10) z--; if (b[z - 1] === 13) z--; parts.push([open, Math.max(open, z)]); }
        if (end) { closed = true; open = -1; break; }
        open = Math.min(to, b[k] === 10 ? k + 1 : k + 2);
        if (parts.length > LIMITS.parts) break;
        i = open; continue;
      }
    }
    const n = b.indexOf(10, i); if (n < 0 || n >= to) break; i = n + 1;
  }
  if (open >= 0 && open < to) parts.push([open, to]);
  return { parts, closed };
}
function same(b: Uint8Array, at: number, m: Uint8Array): boolean { for (let i = 0; i < m.length; i++) if (b[at + i] !== m[i]) return false; return true; }

/** Only the lines at the top. */
export const readHead = (raw: Uint8Array): [string, string][] => readHeaders(raw, 0, headerEnd(raw, 0, raw.length).end, new Set());
export function readMail(raw: Uint8Array): Mail {
  const problems = new Set<Problem>(), e = headerEnd(raw, 0, raw.length), headers = readHeaders(raw, 0, e.end, problems);
  const w: Walk = { b: raw, texts: [], htmls: [], files: [], problems, parts: 0, textSize: 0 };
  w.parts++; body(w, headers, e.body, raw.length, 0, "", false, "text/plain");
  let people = 0;
  const list = (name: string): Person[] => {
    const r = readPeople(headersOf(headers, name).join(", ")); people += r.total;
    if (r.total > r.people.length) problems.add("too_many_people");
    return r.people.map((p) => ({ name: clean(words(p.name), 200), address: p.address }));
  };
  const from = list("from"), to = list("to"), cc = list("cc"), replyTo = list("reply-to"), sender = list("sender")[0] ?? null;
  if (!from.some((p) => p.address.includes("@"))) problems.add("from_missing");
  if (from.length > 1 || headersOf(headers, "from").length > 1) problems.add("from_many");
  for (const n of ["subject", "date", "message-id", "to"]) if (headersOf(headers, n).length > 1) problems.add("header_repeated");
  const ds = headerOf(headers, "date"), date = ds ? readDate(ds) : null; if (date === null) problems.add(ds ? "date_wrong" : "date_missing");
  const mid = midsIn(headerOf(headers, "message-id"))[0] ?? clean(headerOf(headers, "message-id"), 500);
  const refs = [...new Set([...midsIn(headerOf(headers, "references")), ...midsIn(headerOf(headers, "in-reply-to"))])].filter((x) => x !== mid).slice(-LIMITS.refs);
  return { headers, mid, refs, subject: clean(words(headerOf(headers, "subject")), 1000), date, from, sender, replyTo, to, cc, people,
    text: w.texts.join("\n"), html: w.htmls.join("\n<hr>\n"), files: w.files, problems: [...problems], bodyAt: e.body };
}
/** One file of an email, found again in the original by its place in it. */
export const fileOf = (raw: Uint8Array, path: string): FilePart | null => readMail(raw).files.find((f) => f.path === path) ?? null;

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", trade: "™", euro: "€", pound: "£", yen: "¥", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·", laquo: "«", raquo: "»", zwnj: "", zwj: "", shy: "" };
export const unescapeHtml = (s: string): string => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});?/gi, (all, k: string) => {
  if (k[0] !== "#") return ENT[k.toLowerCase()] ?? all;
  const n = k[1] === "x" || k[1] === "X" ? parseInt(k.slice(2), 16) : Number(k.slice(1));
  return n > 0 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : "";
});
/** The words of a web-style email, for search and for the first line in the list. Walks once over the text; hidden parts are left out. */
export function htmlWords(html: string): string {
  let out = "", i = 0; const low = html.toLowerCase();
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) { out += html.slice(i); break; }
    out += html.slice(i, lt);
    if (low.startsWith("<!--", lt)) { const e = html.indexOf("-->", lt + 4); if (e < 0) break; i = e + 3; continue; }
    const m = /^<\/?([a-z][a-z0-9]*)/.exec(low.slice(lt, lt + 24));
    if (!m) { out += "<"; i = lt + 1; continue; }
    const gt = html.indexOf(">", lt); if (gt < 0) break;
    const tag = m[1]!;
    if ((tag === "script" || tag === "style" || tag === "head" || tag === "title") && low[lt + 1] !== "/") { const e = low.indexOf("</" + tag, gt); if (e < 0) { if (tag === "head") { i = gt + 1; continue; } break; } i = html.indexOf(">", e); if (i < 0) break; i++; continue; }
    if (/^(p|div|br|tr|li|h[1-6]|table|ul|ol|hr|blockquote|section|article|pre)$/.test(tag)) out += "\n"; else if (tag === "td" || tag === "th") out += " ";
    i = gt + 1;
  }
  return unescapeHtml(out).replace(/[ \t\u00a0\u200b-\u200d\u2060\ufeff\u034f]+/g, " ").replace(/ ?\n[ \n]*/g, "\n").trim();
}
