/** An email becomes work: an order, a bill, a booking, a ticket or a task in another service of the business. The email is read here with plain rules, a person looks at every field and says yes, and the same email makes the same kind of work only once, whoever presses and however often. */
import { MailError } from "./company.js"; import { isAddress, plain, type Person } from "./address.js"; import { decimals } from "./sums.js"; import { WORKS, type Work, type WorkDraft } from "./workread.js";
import type { FiledKind, REFUSED } from "./filed.js"; import type { Known, LinkedDays, StaffSaid } from "./linked.js";
export * from "./workread.js";
export interface FileAsk { /** The same file of one company is kept once, whichever email brought it. */ key: string; company: string; mailbox: string; by: Person; at: number; name: string; type: string; kind: FiledKind; /** Whom the email is with, so it lies beside that customer. */ person: string; bytes: Uint8Array }
export type FileSaid = { number: string; link: string } | { refused: (typeof REFUSED)[number] };
export interface WorkMade { kind: Work; number: string; link: string; at: number; who: string }
/** The other service. It makes one record for one key, however often it is asked. */
/** One record of a customer in another service: an order, a bill, a booking, a ticket. The amount in whole smallest units. */
export const RECORD_STATES = ["open", "waiting", "done", "due", "paid", "late", "cancelled"] as const;
export interface WorkRecord { kind: Work; number: string; link: string; at: number; state: (typeof RECORD_STATES)[number]; amount: number | null; currency: string }
export interface WorkHouse { /** Puts a file into the storage of the business. */ file?(m: FileAsk): Promise<FileSaid>; /** What the business has with this person. */ about?(company: string, addresses: string[]): Promise<WorkRecord[]>; /** What has a day in the other services, from the first to the last day (YYYY-MM-DD). */ days?(company: string, from: string, to: string): Promise<LinkedDays>; /** Who works here. */ people?(company: string): Promise<StaffSaid>; /** Customers and contacts whose name or address begins with these words. */ known?(company: string, words: string): Promise<Known[]>; kinds(company: string): Promise<{ kinds: Work[]; /** What the business counts in. */ currency: string }>; make(m: { key: string; company: string; mailbox: string; by: Person; at: number; draft: WorkDraft }): Promise<{ number: string; link: string }> }
const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };

/** What a person confirmed, checked once more before it leaves. */
export function checked(d: Partial<WorkDraft>): WorkDraft {
  const text = (x: unknown, most: number): string => typeof x === "string" ? x.replace(/\r\n?/g, "\n").replace(/[\x00-\x09\x0b-\x1f\x7f]/g, " ").trim().slice(0, most) : "", whole = (x: unknown, most: number): number | null => { if (x === null || x === undefined) return null; need(Number.isSafeInteger(x) && (x as number) >= 0 && (x as number) <= most, "asked_wrong", "draft"); return x as number; };
  const o: WorkDraft = { kind: d.kind as Work, name: text(d.name, 200).replace(/\n/g, " "), address: plain(text(d.address, 320)), title: text(d.title, 200).replace(/\n/g, " "), note: text(d.note, 5000), day: whole(d.day, 4e12), time: whole(d.time, 1439), amount: whole(d.amount, Number.MAX_SAFE_INTEGER), currency: text(d.currency, 3).toUpperCase() };
  need(WORKS.includes(o.kind), "asked_wrong", "kind"); need(o.title, "work_title_missing"); need(!text(d.address, 320) || isAddress(o.address), "address_wrong", text(d.address, 320)); need(o.kind !== "invoice" || o.amount, "work_amount_missing"); need(o.kind !== "booking" || o.day !== null, "work_day_missing"); if (o.amount) need(decimals(o.currency) >= 0, "work_currency_missing"); else { o.amount = null; o.currency = ""; } if (o.day === null) o.time = null; return o;
}
