/** Writes an email the way every mail program in the world reads it: short lines, letters of every language, a plain copy beside the
 * styled one. Nothing a person typed can add a line of its own to the top of the email. */
import { base64, join, quotePrintable, utf8 } from "./bytes.js";
import type { Person } from "./address.js";

export interface Draft {
  from: Person; to: Person[]; cc?: Person[]; replyTo?: Person[]; sender?: Person; subject: string; text: string; html?: string; date: number; mid: string; refs?: string[];
  /** For the calendar of whoever gets it. */ calendar?: { method: string; text: string }; files?: { name: string; type: string; bytes: Uint8Array; cid?: string }[]; /** The same said once more for mail programs, beside the words. */ also?: { type: string; text: string }; /** For the mail server of whoever gets it: it was read. */ report?: string; /** Fully locked: this instead of everything else. */ shut?: { kind: "pgp" | "smime"; bytes: Uint8Array }; more?: [string, string][];
}
const flat = (s: string): string => s.replace(/[\x00-\x1f\x7f\u2028\u2029]+/g, " ").trim();
/** Words with letters outside ASCII, cut between letters so that no piece is longer than the standard allows. */
export function encodeWords(s: string): string {
  const t = flat(s); if (/^[\x20-\x7e]*$/.test(t) && !t.includes("=?")) return t;
  const out: string[] = []; let part = "", size = 0;
  for (const ch of t) { const n = utf8(ch).length; if (size + n > 42) { out.push(part); part = ""; size = 0; } part += ch; size += n; }
  out.push(part); return out.map((p) => `=?utf-8?B?${base64(utf8(p))}?=`).join(" ");
}
export function writePerson(p: Person): string {
  const n = flat(p.name), a = p.address.replace(/[\s<>\x00-\x1f]/g, ""); if (!n) return a;
  return `${/^[A-Za-z0-9 !#$%&'*+/=?^_`{|}~-]*$/.test(n) && !n.includes("=?") ? n : /^[\x20-\x7e]*$/.test(n) && !n.includes("=?") ? `"${n.replace(/(["\\])/g, "\\$1")}"` : encodeWords(n)} <${a}>`;
}
/** One header line, folded at spaces so that no line is longer than 78 where that is possible, and never longer than 998. */
export function headerLine(name: string, value: string): string {
  let line = name + ":", out = "";
  for (const w of value.split(" ")) { if (line.length + 1 + w.length > 76 && line.trim() !== name + ":" && line.trim()) { out += line + "\r\n"; line = " " + w; } else line += " " + w; }
  return out + line + "\r\n";
}
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function mailDate(t: number): string { const d = new Date(t), p = (n: number): string => String(n).padStart(2, "0"); return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} +0000`; }
function fileParam(key: string, name: string): string {
  const n = flat(name).replace(/["\\]/g, "'"); if (/^[\x20-\x7e]*$/.test(n)) return `${key}="${n}"`;
  return `${key}*=utf-8''${Array.from(utf8(n), (c) => /[A-Za-z0-9._-]/.test(String.fromCharCode(c)) ? String.fromCharCode(c) : "%" + c.toString(16).toUpperCase().padStart(2, "0")).join("")}`;
}
interface Part { head: string; body: Uint8Array }
const wrap = (kind: string, parts: Part[], mark: string): Part => ({ head: `Content-Type: multipart/${kind}; boundary="${mark}"\r\n`, body: join([...parts.flatMap((p) => [utf8(`--${mark}\r\n${p.head}\r\n`), p.body, utf8("\r\n")]), utf8(`--${mark}--\r\n`)]) });
const textPart = (type: string, s: string): Part => ({ head: `Content-Type: text/${type}; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n`, body: utf8(quotePrintable(s)) });

export function buildMail(d: Draft): Uint8Array {
  const seed = d.mid.replace(/[^A-Za-z0-9]/g, "").slice(0, 40) || "part", files = d.files ?? [], inline = d.html ? files.filter((f) => f.cid) : [], apart = files.filter((f) => !inline.includes(f));
  const file = (f: NonNullable<Draft["files"]>[number], how: string): Part => { const type = /^[\w.+-]+\/[\w.+-]+$/.test(f.type) ? f.type : "application/octet-stream"; return { head: `Content-Type: ${type}; ${fileParam("name", f.name)}\r\nContent-Disposition: ${how}; ${fileParam("filename", f.name)}\r\nContent-Transfer-Encoding: base64\r\n${f.cid ? `Content-ID: <${f.cid.replace(/[<>\s]/g, "")}>\r\n` : ""}`, body: utf8(base64(f.bytes, true)) }; };
  let part = textPart("plain", d.text); const also = d.also ? [textPart(d.also.type.replace(/^text\//, ""), d.also.text)] : [], dates = d.calendar ? [{ head: `Content-Type: text/calendar; charset=utf-8; method=${d.calendar.method.replace(/[^A-Z]/g, "")}\r\nContent-Transfer-Encoding: base64\r\n`, body: utf8(base64(utf8(d.calendar.text), true)) }] : [];
  if (d.html === undefined && (dates.length || also.length)) part = wrap("alternative", [part, ...also, ...dates], `a_${seed}`); else if (d.html !== undefined) {
    let web = textPart("html", d.html); if (inline.length) web = wrap("related", [web, ...inline.map((f) => file(f, "inline"))], `r_${seed}`);
    part = wrap("alternative", [part, ...also, web, ...dates], `a_${seed}`);
  }
  if (apart.length) part = wrap("mixed", [part, ...apart.map((f) => file(f, "attachment"))], `m_${seed}`);
  if (d.report) { const r = wrap("report", [part, { head: "Content-Type: message/disposition-notification\r\n", body: utf8(d.report) }], `p_${seed}`); part = { ...r, head: r.head.replace("multipart/report;", "multipart/report; report-type=disposition-notification;") }; }
  if (d.shut?.kind === "pgp") { const x = wrap("encrypted", [{ head: "Content-Type: application/pgp-encrypted\r\nContent-Description: PGP/MIME version identification\r\n", body: utf8("Version: 1\r\n") }, { head: "Content-Type: application/octet-stream; name=\"encrypted.asc\"\r\nContent-Description: OpenPGP encrypted message\r\nContent-Disposition: inline; filename=\"encrypted.asc\"\r\n", body: d.shut.bytes }], `x_${seed}`); part = { ...x, head: x.head.replace("multipart/encrypted;", "multipart/encrypted; protocol=\"application/pgp-encrypted\";") }; }
  if (d.shut?.kind === "smime") part = { head: "Content-Type: application/pkcs7-mime; smime-type=enveloped-data; name=\"smime.p7m\"\r\nContent-Disposition: attachment; filename=\"smime.p7m\"\r\nContent-Transfer-Encoding: base64\r\n", body: utf8(base64(d.shut.bytes, true)) };
  const people = (l?: Person[]): string => (l ?? []).map(writePerson).join(", "), ids = (l: string[]): string => l.map((x) => `<${x.replace(/[<>\s]/g, "")}>`).join(" "), refs = d.refs ?? [];
  let top = headerLine("Date", mailDate(d.date)) + headerLine("From", writePerson(d.from)) + (d.sender ? headerLine("Sender", writePerson(d.sender)) : "") + (d.replyTo?.length ? headerLine("Reply-To", people(d.replyTo)) : "")
    + (d.to.length ? headerLine("To", people(d.to)) : headerLine("To", "undisclosed-recipients:;")) + (d.cc?.length ? headerLine("Cc", people(d.cc)) : "") + headerLine("Subject", encodeWords(d.subject)) + headerLine("Message-ID", ids([d.mid]));
  if (refs.length) top += headerLine("In-Reply-To", ids(refs.slice(-1))) + headerLine("References", ids(refs.slice(-20)));
  for (const [k, v] of d.more ?? []) if (/^[A-Za-z0-9-]{1,60}$/.test(k)) top += headerLine(k, encodeWords(v));
  return join([utf8(top + "MIME-Version: 1.0\r\n" + part.head + "\r\n"), part.body]);
}
