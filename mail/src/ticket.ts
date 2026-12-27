/** Ticket numbers, and answers that find their place. A help mailbox (support@) hands each email from a person to the help desk of its business, and the help desk gives the number: this mail system never makes one up. While the help desk
 * can't be reached the email is already safely here, and is handed over again later under the same key, so it arrives once. A number that somebody writes is only a hint: the help desk itself decides whether the sender may join that ticket. */
import type { Person } from "./address.js";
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
