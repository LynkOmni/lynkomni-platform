/** Ticket numbers, and answers that find their place. A help mailbox (support@) hands each email from a person to the help desk of its business, and the help desk gives the number: this mail system never makes one up. While the help desk
 * can't be reached the email is already safely here, and is handed over again later under the same key, so it arrives once. A number that somebody writes is only a hint: the help desk itself decides whether the sender may join that ticket. */
import type { Person } from "./address.js";
import { hex, utf8 } from "./bytes.js";
import { mayAsk } from "./outside.js";
export interface TicketMail {
  /** The same email always has the same key. */ key: string; company: string; mailbox: string; at: number; from: Person; to: Person[]; /** The address it was sent to, with a part after a plus. */ wroteTo: string; subject: string; text: string; files: { name: string; size: number }[];
  /** The number this conversation has already, given by the help desk itself. */ number: string; /** Numbers written in the subject or the address, unproven. */ says: string[]; /** The sender's address is proven. */ proven: boolean; /** Our own answer, by this person. */ mine: string;
}
export interface HelpDesk { /** Takes one email and says which ticket it is on. Asked twice for one key, it gives the same number and keeps one copy. */ take(m: TicketMail): Promise<{ number: string }> }
/** The check digit of LynkOmni's identifier standard. Written here again because this engine must stand without the rest; the test compares both. */
export const addsUp = (digits: string): boolean => [...digits].reverse().reduce((s, ch, i) => { const d = Number(ch) * (i % 2 ? 2 : 1); return s + (d > 9 ? d - 9 : d); }, 0) % 10 === 0;
const SHAPE = /(?<![A-Za-z0-9-])[A-Z][A-Z0-9]{1,9}(?:-[A-Z0-9]{2,8}){1,4}(?![A-Za-z0-9-])/g;
/** A number as a help desk writes it: capitals, digits and hyphens, with at least three digits; LynkOmni's own must also add up. */
export function isTicket(s: string): boolean { if (s.length > 40 || s.match(SHAPE)?.[0] !== s || (s.match(/\d/g)?.length ?? 0) < 3) return false; const own = /^LO[A-Z]+-(\d{4})-(\d{4})-(\d{4})$/.exec(s); return !s.startsWith("LO") || (own ? addsUp(own[1]! + own[2]! + own[3]!) : !/^LO[A-Z]+-\d/.test(s)); }
export function ticketsIn(...words: string[]): string[] { return [...new Set(words.flatMap((w) => w.slice(0, 2000).toUpperCase().replace(/[‐-―]/g, "-").match(SHAPE) ?? []))].filter(isTicket).slice(0, 5); }
/** An answer carries the number, so it finds its ticket again from any other mail program. */
export const withTicket = (subject: string, number: string): string => !number || subject.toUpperCase().includes(number) ? subject : `${subject.trim()} [${number}]`.trim();

/** Sends one question and gives back the answer, or fails. */
export type Poster = (url: string, head: Record<string, string>, body: string) => Promise<{ status: number; text: string }>;
const seal = async (key: string, words: string): Promise<string> => hex(new Uint8Array(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", utf8(key) as Uint8Array<ArrayBuffer>, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), utf8(words) as Uint8Array<ArrayBuffer>)));
/** What stands above a sealed question: its time, and the seal over both. */
export const sealedHead = async (key: string, body: string, now: number): Promise<Record<string, string>> => { const at = String(Math.floor(now / 1000)); return { "x-mail-time": at, "x-mail-seal": await seal(key, `${at}.${body}`) }; };
/** A help desk somewhere else, reached by one address. Each question is sealed with a key only the two know and carries its time, so nobody else can open a ticket and an old question can't be sent again. */
export class DeskLine implements HelpDesk {
  constructor(private o: { url: string; key: string; post: Poster; now: () => number }) { if (!/^https:/.test(o.url) || !mayAsk(o.url) || o.key.length < 32) throw new Error("desk_wrong"); }
  async take(m: TicketMail): Promise<{ number: string }> {
    const body = JSON.stringify(m), r = await this.o.post(this.o.url, { "content-type": "application/json", "idempotency-key": m.key, ...await sealedHead(this.o.key, body, this.o.now()) }, body).catch(() => null);
    if (!r || r.status !== 200) throw new Error("desk_away"); let n: unknown; try { n = (JSON.parse(r.text) as { number?: unknown }).number; } catch { throw new Error("desk_away"); } if (typeof n !== "string") throw new Error("desk_away"); return { number: n };
  }
}
/** The other end: whether a question really comes from the mail system, and not more than five minutes ago. */
export async function sealed(key: string, body: string, head: { time: string; seal: string }, now: number): Promise<boolean> { const t = Number(head.time) * 1000; if (!Number.isFinite(t) || Math.abs(now - t) > 300_000) return false; const a = await seal(key, `${head.time}.${body}`), b = head.seal; let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0); return d === 0; }
