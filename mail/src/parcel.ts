/** What the engine carries around once an email has been read: small, plain data that can travel between servers. The email itself
 * stays whole in the store, and `raw` says where (filled in by the post room). */
import { TURN, turnOf, type Turn } from "./turn.js";
import { backIn, type CameBack } from "./doctor.js"; import { POLL } from "./poll.js"; import { isMark, MARK_HEAD, type Secrecy } from "./secrecy.js"; import { asksSeen, calledIn, smallIn, type Small } from "./small.js"; import { cardsIn, type CardKind } from "./card.js";
import { base64, latin, sha256Hex, utf8, join } from "./bytes.js";
import { headerOf, headersOf, htmlWords, readMail, type Mail, type Problem } from "./mime.js";
import { domainOf, type Person } from "./address.js";
import { Packed } from "./see.js";
import { signsOf, type Sign } from "./spam.js";

import { keyInHead } from "./keyline.js";
export type Verdict = "pass" | "fail" | "softfail" | "none" | "error";
/** What the receiving server found out about the sender (Cloudflare tells it, and our own server works it out itself). `seals` are the
 * domains whose seal on the email is whole. */
export interface Proof { spf: Verdict; dkim: Verdict; dmarc: Verdict; policy: "none" | "quarantine" | "reject"; listed: boolean; ip: string; seals: string[]; /** Whether it came to us over a locked line; left out where we can't know. */ locked?: boolean }
export const NO_PROOF: Proof = { spf: "none", dkim: "none", dmarc: "none", policy: "none", listed: false, ip: "", seals: [] };
/** Why an email is from a machine: it never gets an automatic answer. "" is a person. */
export type Machine = "" | "bounce" | "auto" | "list" | "bulk";
export interface FileNote { name: string; type: string; size: number; inline: boolean; cid: string; path: string; risk: Risk }
export interface Parcel {
  family: string; raw: string; size: number; mid: string; refs: string[]; date: number; at: number;
  /** An alert of another service of the business, and what it is about. */ turn?: Turn; /** An order, a bill or a parcel stands in it, from a proven sender. */ buys?: boolean; /** A reaction, or the word that it was read. */ small?: Small; /** An email of ours came back after another service had taken it. */ back?: CameBack; /** A question of a colleague stands in it: the mailbox that asks, and its name there. */ poll?: string; /** The secrecy mark a colleague gave it. */ secrecy?: Secrecy; /** Who asks to be told when it is read. */ asks?: string; /** Fully locked: only the reader's own browser opens it. */ full?: "pgp" | "smime"; /** The writer's key, as their program hands it over: OpenPGP, or certificates. */ key?: string; paper?: string; /** The people called in by name. */ calls?: string[]; from: Person; replyTo: Person[]; to: Person[]; cc: Person[]; people: number;
  subject: string; preview: string; words: string; files: FileNote[];
  machine: Machine; list: string; unsubscribe: string; quiet: boolean; proof: Proof; problems: Problem[]; bounce: string; /** What looks wrong in how it is made. */ signs: Sign[]; /** People talk to each other on this list: whoever is on it may write to it. */ forum: boolean;
}
export const MAX_WORDS = 200_000, MAX_HOPS = 50;
/** Every email we forward to an outside address carries the names of the mailboxes it already passed. */
export const PASSED = "X-Mail-Passed";

/** Whether this email opens only in its reader's browser, and by which of the two standards. */
export function fullIn(m: Mail): "pgp" | "smime" | "" { const t = headerOf(m.headers, "content-type").toLowerCase(); return /^multipart\/encrypted/.test(t.trim()) || /^\s*-----BEGIN PGP MESSAGE-----/.test(m.text) ? "pgp" : /^\s*application\/(x-)?pkcs7-mime/.test(t) ? "smime" : ""; }
const paperIn = (m: Mail): { paper?: string } => { const f = m.files.find((x) => /^application\/(x-)?pkcs7-signature$/i.test(x.type) || /^smime\.p7s$/i.test(x.name)); return f && f.bytes.length <= 60_000 ? { paper: base64(f.bytes) } : {}; };
export function machineOf(m: Mail, returnPath: string): Machine {
  const h = m.headers, auto = headerOf(h, "auto-submitted").toLowerCase(), prec = headerOf(h, "precedence").toLowerCase(), who = (m.from[0]?.address ?? "").toLowerCase();
  if (returnPath === "" || returnPath === "<>" || /^multipart\/report/i.test(headerOf(h, "content-type"))) return "bounce";
  if (headerOf(h, "list-id") || headerOf(h, "list-post")) return "list";
  if (/^(bulk|junk|list)$/.test(prec) || headerOf(h, "list-unsubscribe") || headerOf(h, "feedback-id")) return "bulk";
  if ((auto && auto !== "no") || headerOf(h, "x-autoreply") || headerOf(h, "x-autorespond") || prec === "auto_reply" || headerOf(h, "x-auto-response-suppress")
    || /^(mailer-daemon|postmaster|no-?reply|do-?not-?reply|bounces?|notifications?|alerts?)([+@.-]|$)/.test(who)) return "auto";
  return "";
}
/** The one name of an email everywhere, and of its original in the store. A server that sends the same email again after a broken line
 * gets the same name, although the lines servers add to the top have changed; two different emails never share one, even when their
 * Message-ID does. */
const NAMED = ["message-id", "date", "from", "sender", "reply-to", "to", "cc", "subject", "content-type", "content-transfer-encoding", "content-disposition"];
export async function familyOf(m: Mail, raw: Uint8Array): Promise<string> {
  const body = await sha256Hex(raw.subarray(m.bodyAt));
  return (await sha256Hex(utf8(["1", ...NAMED.flatMap((n) => [n, ...headersOf(m.headers, n)]), body].join("\u0000")))).slice(0, 32);
}
const BOUGHT: CardKind[] = ["order", "bill", "parcel"];
export async function toParcel(raw: Uint8Array, returnPath: string, proof: Proof, at: number): Promise<{ parcel: Parcel; mail: Mail; hops: number; passed: string[] }> {
  const mail = readMail(raw), h = mail.headers, small = smallIn(mail), back = backIn(mail), calls = calledIn(mail.html);
  const from = mail.from.find((p) => p.address.includes("@")) ?? mail.sender ?? { name: mail.from[0]?.name ?? "", address: returnPath.replace(/^<|>$/g, "") };
  const body = (mail.text.trim() ? mail.text : htmlWords(mail.html)).replace(/\r\n?/g, "\n"), family = await familyOf(mail, raw);
  const date = mail.date !== null && mail.date < at + 86_400_000 ? mail.date : at;                 // a date from the future is a trick to stay on top
  const list = headerOf(h, "list-id").replace(/^.*<([^>]*)>.*$/, "$1").slice(0, 200);
  return { mail, hops: headersOf(h, "received").length, passed: headersOf(h, PASSED).flatMap((x) => x.split(/[\s,]+/)).filter(Boolean).slice(0, 200), parcel: {
    family, raw: "", size: raw.length, mid: mail.mid || family + "@none", refs: mail.refs, date, at, from, replyTo: mail.replyTo, to: mail.to, cc: mail.cc, people: mail.people,
    subject: mail.subject, preview: previewOf(body), words: body.slice(0, MAX_WORDS), files: mail.files.map(({ bytes, ...f }) => ({ ...f, risk: riskOf(f, bytes) })),
    machine: machineOf(mail, returnPath), list, unsubscribe: headerOf(h, "list-unsubscribe").slice(0, 2000), quiet: /oneclick/i.test(headerOf(h, "list-unsubscribe-post").replace(/[-\s]/g, "")),
    proof, problems: mail.problems, bounce: returnPath.replace(/^<|>$/g, "").slice(0, 320), forum: !!headerOf(h, "list-id") && /mailto:/i.test(headerOf(h, "list-post")), ...(proof.dmarc === "pass" && cardsIn(mail.html).some((c) => BOUGHT.includes(c.kind)) ? { buys: true } : {}), ...(turnOf(headerOf(h, TURN)) ? { turn: turnOf(headerOf(h, TURN)) as Turn } : {}), ...(small ? { small } : {}), ...(proof.locked && proof.dmarc === "pass" && /^[\w-]{1,80}\.[0-9a-f]{32}$/.test(headerOf(h, POLL)) ? { poll: headerOf(h, POLL) } : {}), ...(back && machineOf(mail, returnPath) === "bounce" && proof.dmarc !== "fail" ? { back } : {}), ...(asksSeen(mail, from) ? { asks: asksSeen(mail, from) } : {}), ...(calls.length ? { calls } : {}), ...(proof.dmarc === "pass" && isMark(headerOf(h, MARK_HEAD)) ? { secrecy: headerOf(h, MARK_HEAD) as Secrecy } : {}), ...(fullIn(mail) ? { full: fullIn(mail) as "pgp" | "smime" } : {}), ...(keyInHead(headerOf(h, "autocrypt"), from.address) ? { key: keyInHead(headerOf(h, "autocrypt"), from.address) } : {}), ...paperIn(mail), signs: signsOf({ html: mail.html, words: body, subject: mail.subject, from, replyTo: mail.replyTo }) } };
}
/** The first words of an email for the list: what the person wrote, without the quoted older email under it. */
export function previewOf(text: string): string {
  const own: string[] = []; let n = 0;
  for (const line of text.split("\n", 200)) {
    const t = line.trim();
    if (t.startsWith(">")) { if (own.length > 1 && /[:：]$/.test(own[own.length - 1]!)) own.pop(); if (own.length) break; continue; }      // and without "On Monday Ama wrote:"
    if (!t || /^[-_=*~\s]{3,}$/.test(t)) continue;
    if (own.length && (/^-- ?$/.test(line) || /^-{2,}\s*(original|forwarded)/i.test(t))) break;
    own.push(t); n += t.length + 1; if (n > 200) break;
  }
  return own.join(" ").replace(/\s+/g, " ").slice(0, 200);
}
/** Programs: the whole email waits in the holding area until a person decides. */
const PROGRAM = /\.(ade|adp|apk|appx?|bat|chm|cmd|com|cpl|deb|dll|dmg|exe|gadget|hta|inf|ins|isp|jar|jnlp|jse?|lib|lnk|mde|msc|msi|msix|msp|mst|nsh|ps1|psm1|reg|rpm|scf|scr|sct|sh|sys|vb|vbe|vbs|vxd|wsc|wsf|wsh|xll)$/i;
/** Files that can hide a program or a false sign-in page: the email arrives, and the file opens only after a warning. */
const CAREFUL = /\.(cab|img|iso|vhdx?|docm|dotm|xlsm|xlam|xltm|pptm|potm|ppam|sldm|one|onepkg|svgz?|html?|xhtml|shtml|mht|mhtml)$/i;
export type Risk = "" | "careful" | "program" | "hidden_name";
export function riskOf(f: { name: string; type: string }, bytes?: Uint8Array): Risk {
  const name = f.name.trim().replace(/[.\s]+$/, "");
  if (/\.[a-z0-9]{2,4}\s{3,}\.?[a-z0-9]{2,4}$/i.test(name) || (PROGRAM.test(name) && /\.(pdf|docx?|xlsx?|jpe?g|png|txt|zip)\.[a-z0-9]+$/i.test(name))) return "hidden_name";   // invoice.pdf.exe
  if (PROGRAM.test(name) || /^(application\/(x-msdownload|x-dosexec|x-sh|java-archive|vnd\.android\.package-archive|x-msi)|text\/(javascript|vbscript))$/.test(f.type)) return "program";
  if (bytes && bytes.length >= 4 && ((bytes[0] === 0x4d && bytes[1] === 0x5a) || (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) || (bytes[0] === 0x23 && bytes[1] === 0x21))) return "program";
  return CAREFUL.test(name) || (bytes && hides(bytes)) === "careful" ? "careful" : (bytes && hides(bytes)) || "";
}
/** Looks at what is packed inside: a program in a zip waits like a program, and a locked zip, a document with a small program of its own (a macro) or a PDF that wants to start something opens only after a warning, whatever its name says. */
function hides(b: Uint8Array): Risk {
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4) { try { const z = new Packed(b), n = z.names(); return n.some((x) => PROGRAM.test(x.trim().replace(/[.\s]+$/, ""))) ? "program" : z.locked || n.some((x) => /(^|\/)vbaproject\.bin$|\/activex\/|(^|\/)xl\/macrosheets\//i.test(x)) ? "careful" : ""; } catch { return ""; } }
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return latin(b, 0, Math.min(b.length, 4_000_000)).includes("_\0V\0B\0A\0_\0P\0R\0O\0J\0E\0C\0T") ? "careful" : "";
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return /\/(JavaScript|Launch|EmbeddedFile)\b/.test(latin(b, 0, Math.min(b.length, 4_000_000))) ? "careful" : ""; return "";
}
export const senderDomain = (p: Parcel): string => domainOf(p.from.address);
/** One line put in front of an email, as every server on its way does. */
export const addTop = (raw: Uint8Array, lines: string[]): Uint8Array => join([utf8(lines.map((l) => l.replace(/[\r\n]+/g, " ") + "\r\n").join("")), raw]);
