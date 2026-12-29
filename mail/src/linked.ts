/** The other services of the business beside the mail: their days in the calendar. Asked each time and never copied; which of them are shared at all, the business says over there. */
import { one, shape, type Sql } from "./store.js"; import { MailError } from "./wrong.js"; import { isAddress, plain } from "./address.js";

/** The kinds of days, the same as in the one shared calendar of the other services (catalog/shared.v1.json). */
export const DAY_KINDS = ["bill_due", "booking", "fee_due", "invoice_due", "leave", "lock_date", "promise_to_pay", "rent_due", "shift", "task"] as const;
export type DayKind = (typeof DAY_KINDS)[number];
/** Days that tell about money. Only people who run the mail see them, until the company says everybody may. */
export const MONEY_KINDS: readonly DayKind[] = ["bill_due", "fee_due", "invoice_due", "lock_date", "promise_to_pay", "rent_due"];
/** One day in another service. day and until: midnight UTC of the first and the last day. at and end: the moments, for what has a time. */
export interface LinkedDay { kind: DayKind; number: string; title: string; day: number; until: number; at: number | null; end: number | null; link: string }
export interface LinkedDays { /** What the business shares, also when nothing stands in these days. */ on: DayKind[]; days: LinkedDay[] }
/** One person who works here, as LynkHR knows them. start and left: YYYY-MM-DD. */
export interface StaffRow { number: string; /** Empty when the name may not leave that service. */ name: string; start: string; left: string | null; /** When they are away from now on, first and last day. */ off: { first: string; last: string }[] }
export interface StaffSaid { /** The business said yes to it. */ on: boolean; rows: StaffRow[] }
/** From the first to the last day somebody is away, as the days on the wall. */
export interface Off { person: string; first: number; last: number }
export type MoneyFor = "run" | "all";
const DAY = 86_400_000, MOST = 2000, SPAN = 800, need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };

export class Linked {
  constructor(private s: Sql) { shape(s, "linked", [["CREATE TABLE linked (k TEXT PRIMARY KEY, v TEXT NOT NULL)"], ["CREATE TABLE staffed (number TEXT PRIMARY KEY, person TEXT NOT NULL)", "CREATE TABLE offs (person TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL)"], ["CREATE TABLE pages (mailbox TEXT PRIMARY KEY, since INTEGER NOT NULL)"], ["CREATE TABLE beside (mailbox TEXT PRIMARY KEY)"], ["CREATE TABLE flowing (mailbox TEXT PRIMARY KEY)"]]); }
  get money(): MoneyFor { return one<{ v: string }>(this.s, "SELECT v FROM linked WHERE k = 'money'")?.v === "all" ? "all" : "run"; }
  setMoney(v: MoneyFor): void { this.s.run("INSERT INTO linked (k, v) VALUES ('money', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", v); }
  /** The mailboxes whose emails may stand on a customer's page in LynkCRM, and from when: nothing from before the yes ever does. */
  pages(): { mailbox: string; since: number }[] { return this.s.all<{ mailbox: string; since: number }>("SELECT mailbox, since FROM pages ORDER BY mailbox").map((r) => ({ mailbox: r.mailbox, since: r.since })); }
  /** The shared mailboxes whose emails stand in the inbox of LynkChat too. */
  beside(): string[] { return this.s.all<{ mailbox: string }>("SELECT mailbox FROM beside ORDER BY mailbox").map((r) => r.mailbox); }
  /** The shared mailboxes whose emails may start an automation of LynkFlow, and in which one may leave a draft. */
  flowing(): string[] { return this.s.all<{ mailbox: string }>("SELECT mailbox FROM flowing ORDER BY mailbox").map((r) => r.mailbox); }
  setFlowing(mailbox: string, on: boolean): void { if (on) this.s.run("INSERT OR IGNORE INTO flowing (mailbox) VALUES (?)", mailbox); else this.s.run("DELETE FROM flowing WHERE mailbox = ?", mailbox); }
  setBeside(mailbox: string, on: boolean): void { if (on) this.s.run("INSERT OR IGNORE INTO beside (mailbox) VALUES (?)", mailbox); else this.s.run("DELETE FROM beside WHERE mailbox = ?", mailbox); }
  setPage(mailbox: string, on: boolean, now: number): void { if (on) this.s.run("INSERT OR IGNORE INTO pages (mailbox, since) VALUES (?, ?)", mailbox, now); else this.s.run("DELETE FROM pages WHERE mailbox = ?", mailbox); }
  /** Which staff record belongs to which person here. */
  staff(): Map<string, string> { return new Map(this.s.all<{ number: string; person: string }>("SELECT number, person FROM staffed ORDER BY number").map((r) => [r.number, r.person])); }
  /** One record belongs to one person and one person to one record; an empty person takes the tie away. */
  tie(number: string, person: string): void { need(number && number.length <= 80, "asked_wrong", "number"); this.s.tx(() => { this.s.run("DELETE FROM staffed WHERE number = ? OR person = ?", number, person); if (person) this.s.run("INSERT INTO staffed (number, person) VALUES (?, ?)", number, person); }); }
  /** Takes in when people are away. Only those with a mailbox here, only their days, and only until the next time it is asked. */
  offsAre(rows: StaffRow[]): Off[] {
    const who = this.staff(), out: Off[] = []; for (const r of rows) { const person = who.get(r.number); if (person && !r.left) for (const o of r.off) out.push({ person, first: dayAt(o.first), last: dayAt(o.last) }); }
    const l = out.filter((o) => Number.isFinite(o.first) && o.last >= o.first); this.s.tx(() => { this.s.run("DELETE FROM offs"); for (const o of l) this.s.run("INSERT INTO offs (person, first, last) VALUES (?, ?, ?)", o.person, o.first, o.last); }); return l;
  }
  offs(): Off[] { return this.s.all<Off & Record<string, number | string>>("SELECT person, first, last FROM offs ORDER BY first, person").map((r) => ({ person: r.person, first: r.first, last: r.last })); }
}
export const dayAt = (d: string): number => /^\d{4}-\d\d-\d\d$/.test(d) ? Date.parse(`${d}T00:00:00Z`) : NaN;
/** What the other service said about the staff, looked through. */
export function staffLooked(x: StaffSaid): StaffSaid {
  const text = (s: unknown, most: number): string => typeof s === "string" ? s.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, most) : "", ok = (d: unknown): d is string => typeof d === "string" && Number.isFinite(dayAt(d));
  return { on: x.on === true, rows: x.on === true && Array.isArray(x.rows) ? x.rows.filter((r) => r && text(r.number, 80)).slice(0, 20_000).map((r) => ({ number: text(r.number, 80), name: text(r.name, 200), start: ok(r.start) ? r.start : "", left: ok(r.left) ? r.left : null, off: (Array.isArray(r.off) ? r.off : []).filter((o) => o && ok(o.first) && ok(o.last) && o.last >= o.first).slice(0, 50).map((o) => ({ first: o.first, last: o.last })) })) : [] };
}

/** Somebody the business knows, offered while a name is typed. */
export interface Known { name: string; address: string }
export function knownLooked(x: unknown): Known[] {
  const l = (x as { people?: unknown } | null)?.people; return (Array.isArray(l) ? l : []).slice(0, 8).flatMap((p: Partial<Known>) => typeof p?.address === "string" && isAddress(p.address) ? [{ name: typeof p.name === "string" ? p.name.replace(/[\x00-\x1f\x7f<>]+/g, " ").trim().slice(0, 200) : "", address: plain(p.address) }] : []);
}
/** One email on a customer's page: which mailbox it stands in, when, which way and its subject. Never a word of it. */
export interface PageMail { key: string; box: string; at: number; mine: boolean; subject: string }

/** The days between two moments, for the question to the other services. */
export function spanOf(from: number, to: number): { from: string; to: string } {
  need(Number.isSafeInteger(from) && Number.isSafeInteger(to) && to > from && to - from <= SPAN * DAY && Math.abs(from) < 4e12 && Math.abs(to) < 4e12, "asked_wrong", "to"); const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10); return { from: day(from), to: day(to - 1) };
}
/** What another service answered, looked through: only kinds, days and links as they should be; anything else is left out. money: this person sees the days about money. */
export function looked(x: LinkedDays, money: boolean): LinkedDays {
  const kind = (k: unknown): k is DayKind => (DAY_KINDS as readonly unknown[]).includes(k) && (money || !MONEY_KINDS.includes(k as DayKind)), text = (s: unknown, most: number): string => typeof s === "string" ? s.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, most) : "", whole = (n: unknown): n is number => Number.isSafeInteger(n) && Math.abs(n as number) < 8e12;
  return { on: [...new Set(Array.isArray(x.on) ? x.on.filter(kind) : [])].sort(), days: (Array.isArray(x.days) ? x.days : []).filter((d) => d && kind(d.kind) && whole(d.day) && whole(d.until) && d.until >= d.day && (d.at === null ? d.end === null : whole(d.at) && whole(d.end) && d.end >= d.at)).slice(0, MOST).map((d) => ({ kind: d.kind, number: text(d.number, 80), title: text(d.title, 200), day: d.day, until: d.until, at: d.at, end: d.end, link: typeof d.link === "string" && /^https:\/\/[a-z0-9.-]+\//.test(d.link) ? d.link.slice(0, 1000) : "" })) };
}
