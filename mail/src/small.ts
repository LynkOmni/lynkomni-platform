/** Small answers that are no emails of their own for a person: a reaction to an email, and the word that it was read. Both travel as ordinary emails that every mail service understands: a reaction with a plain line for those who can't show it,
 * and the word that it was read in the standard way (RFC 8098), sent only when the reader agrees. */
import { isAddress, plain, type Person } from "./address.js";
import { headerOf, type Mail } from "./mime.js";

export const REACTION = "text/vnd.google.email-reaction+json", SEEN = "message/disposition-notification", REACT_MOST = 20, REACT_WAIT = 5000;
export type Small = { kind: "reaction"; mid: string; emoji: string } | { kind: "seen"; mid: string; who: string };
/** Exactly one small picture, never a word or a line of them. */
export function oneEmoji(s: string): boolean { return s.length > 0 && s.length <= 32 && /^[\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0f]+$/u.test(s) && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(s) && [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s)].length === 1; }
const midIn = (s: string): string => /<\s*([^<>\s]{1,900})\s*>/.exec(s)?.[1] ?? "";

export function smallIn(m: Mail): Small | null {
  for (const f of m.files) {
    if (f.type !== REACTION && f.type !== SEEN || f.bytes.length > 20_000) continue; const text = new TextDecoder().decode(f.bytes);
    if (f.type === REACTION) { const mid = midIn(headerOf(m.headers, "in-reply-to")) || m.refs.at(-1) || ""; try { const x = JSON.parse(text) as { emoji?: unknown }; if (mid && typeof x.emoji === "string" && oneEmoji(x.emoji)) return { kind: "reaction", mid, emoji: x.emoji }; } catch { /* not one we can read: it stays an ordinary email */ } continue; }
    const line = (n: string): string => new RegExp(`^${n}:[ \\t]*(.+?)[ \\t]*$`, "im").exec(text)?.[1] ?? "", mid = midIn(line("Original-Message-ID")), who = plain((line("Final-Recipient") || line("Original-Recipient")).replace(/^[^;]*;/, "").trim());
    if (mid && isAddress(who) && /;\s*displayed\b/i.test(line("Disposition"))) return { kind: "seen", mid, who };
  }
  return null;
}
/** Who asks to be told, only when that is the sender's own address: nobody else can collect who reads what. */
export function asksSeen(m: Mail, from: Person): string { const a = plain(/([^\s<>",;]+@[^\s<>",;]+)/.exec(headerOf(m.headers, "disposition-notification-to"))?.[1] ?? ""); return a && a === plain(from.address) ? a : ""; }
/** The part for a mail server that tells who read which email. */
export const seenPart = (who: string, mid: string): string => `Reporting-UA: mail\r\nFinal-Recipient: rfc822;${who}\r\nOriginal-Message-ID: <${mid.replace(/[<>\s]/g, "")}>\r\nDisposition: manual-action/MDN-sent-manually; displayed\r\n`;
/** The people called in by name inside an email: a link with their address whose words begin with @. */
export function calledIn(html: string): string[] { const out = new Set<string>(); for (const m of html.matchAll(/<a\b[^>]{0,400}?href\s*=\s*["']?mailto:([^"'?>\s]{3,320})[^>]{0,400}>\s*(?:<[^>]{0,200}>\s*){0,3}@/gi)) { let a = m[1]!; try { a = decodeURIComponent(a); } catch { /* as it stands */ } if (isAddress(plain(a))) out.add(plain(a)); if (out.size >= 100) break; } return [...out]; }
/** Who sees a reaction: whoever wrote the email and everybody it was written to, never the one who reacts. */
export function whoGets(m: { from: Person; info: { to: Person[]; cc: Person[]; replyTo: Person[] } }, mine: string[]): Person[] { const out = new Map<string, Person>(); for (const p of [m.info.replyTo[0]?.address ? m.info.replyTo[0] : m.from, ...m.info.to, ...m.info.cc]) { const a = plain(p.address); if (a && !mine.includes(a) && !out.has(a)) out.set(a, p); } return [...out.values()]; }
