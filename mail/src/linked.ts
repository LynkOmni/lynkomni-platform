/** The other services of the business beside the mail: their days in the calendar. Asked each time and never copied; which of them are shared at all, the business says over there. */
import { one, shape, type Sql } from "./store.js"; import { MailError } from "./wrong.js";

/** The kinds of days, the same as in the one shared calendar of the other services (catalog/shared.v1.json). */
export const DAY_KINDS = ["bill_due", "booking", "fee_due", "invoice_due", "leave", "lock_date", "promise_to_pay", "rent_due", "shift", "task"] as const;
export type DayKind = (typeof DAY_KINDS)[number];
/** Days that tell about money. Only people who run the mail see them, until the company says everybody may. */
export const MONEY_KINDS: readonly DayKind[] = ["bill_due", "fee_due", "invoice_due", "lock_date", "promise_to_pay", "rent_due"];
/** One day in another service. day and until: midnight UTC of the first and the last day. at and end: the moments, for what has a time. */
export interface LinkedDay { kind: DayKind; number: string; title: string; day: number; until: number; at: number | null; end: number | null; link: string }
export interface LinkedDays { /** What the business shares, also when nothing stands in these days. */ on: DayKind[]; days: LinkedDay[] }
export type MoneyFor = "run" | "all";
const DAY = 86_400_000, MOST = 2000, SPAN = 800, need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };

export class Linked {
  constructor(private s: Sql) { shape(s, "linked", [["CREATE TABLE linked (k TEXT PRIMARY KEY, v TEXT NOT NULL)"]]); }
  get money(): MoneyFor { return one<{ v: string }>(this.s, "SELECT v FROM linked WHERE k = 'money'")?.v === "all" ? "all" : "run"; }
  setMoney(v: MoneyFor): void { this.s.run("INSERT INTO linked (k, v) VALUES ('money', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", v); }
}

/** The days between two moments, for the question to the other services. */
export function spanOf(from: number, to: number): { from: string; to: string } {
  need(Number.isSafeInteger(from) && Number.isSafeInteger(to) && to > from && to - from <= SPAN * DAY && Math.abs(from) < 4e12 && Math.abs(to) < 4e12, "asked_wrong", "to"); const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10); return { from: day(from), to: day(to - 1) };
}
/** What another service answered, looked through: only kinds, days and links as they should be; anything else is left out. money: this person sees the days about money. */
export function looked(x: LinkedDays, money: boolean): LinkedDays {
  const kind = (k: unknown): k is DayKind => (DAY_KINDS as readonly unknown[]).includes(k) && (money || !MONEY_KINDS.includes(k as DayKind)), text = (s: unknown, most: number): string => typeof s === "string" ? s.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, most) : "", whole = (n: unknown): n is number => Number.isSafeInteger(n) && Math.abs(n as number) < 8e12;
  return { on: [...new Set(Array.isArray(x.on) ? x.on.filter(kind) : [])].sort(), days: (Array.isArray(x.days) ? x.days : []).filter((d) => d && kind(d.kind) && whole(d.day) && whole(d.until) && d.until >= d.day && (d.at === null ? d.end === null : whole(d.at) && whole(d.end) && d.end >= d.at)).slice(0, MOST).map((d) => ({ kind: d.kind, number: text(d.number, 80), title: text(d.title, 200), day: d.day, until: d.until, at: d.at, end: d.end, link: typeof d.link === "string" && /^https:\/\/[a-z0-9.-]+\//.test(d.link) ? d.link.slice(0, 1000) : "" })) };
}
