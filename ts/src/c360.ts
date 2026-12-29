/** Customer 360 (enterprise step 8, requirement C360-003): one customer seen from sales, marketing, service, success, billing and
 *  usage, each part a frozen copy from the service that owns it, with where it came from and when it was read. LynkCRM shows them
 *  and never changes them; each owner is handed in as a door, so LynkCRM brings in none of their engines as running code. */
import type { LiveGrow } from "./growlive.js";
import type { LiveService } from "./servicelive.js";
import type { LiveSuccess } from "./successlive.js";
import type { SalesStatus } from "./saleslive.js";

export type C360Area = "sales" | "marketing" | "service" | "success" | "billing" | "usage" | "emails";
export const C360_AREAS: readonly C360Area[] = ["sales", "marketing", "service", "success", "billing", "usage", "emails"];
/** value is shown as it is; words, when given, are word names shown translated (joined) in place of value. */
export interface C360Line { label: string; value: number | string; words?: readonly string[]; /** The label is somebody's own text, like the subject of an email, and shown as it stands. */ own?: boolean }
export interface C360Facet { area: C360Area; from: string; at: string; lines: readonly C360Line[] }
/** A door for one part of the picture: given the customer's name and contact emails, a frozen copy or null when there is none. */
export type C360Door = (customer: { name: string; emails: readonly string[] }) => C360Facet | null;

const freeze = (f: C360Facet): C360Facet => Object.freeze({ ...f, lines: Object.freeze(f.lines.map((l) => Object.freeze({ ...l, ...(l.words ? { words: Object.freeze([...l.words]) } : {}) }))) });

/** LynkGrow: messages sent, opens, clicks, running journeys and channels left, across the customer's contacts. */
export const c360Marketing = (grow: LiveGrow, stamp: (minutes: number) => string): C360Door => ({ emails }) => {
  const parts = emails.map((e) => grow.summaryFor(e)).filter((x): x is NonNullable<typeof x> => !!x);
  if (!parts.length) return null;
  const sum = (k: "sent" | "opened" | "clicked" | "active"): number => parts.reduce((a, p) => a + p[k], 0);
  const left = [...new Set(parts.flatMap((p) => p.unsubscribed))].sort();
  return freeze({ area: "marketing", from: "lynkgrow", at: stamp(parts[0]!.at), lines: [
    { label: "c3_sent", value: sum("sent") }, { label: "c3_opened", value: sum("opened") }, { label: "c3_clicked", value: sum("clicked") },
    { label: "c3_journeys", value: sum("active") }, { label: "c3_left", value: "", words: left.map((ch) => `gr_ch_${ch}`) }] });
};
/** LynkCRM's service desk: open and solved cases for the customer's organisation. */
export const c360Service = (desk: LiveService, stamp: () => string): C360Door => ({ name }) => {
  const mine = desk.cases.filter((c) => c.org === name);
  if (!mine.length) return null;
  const open = mine.filter((c) => c.state !== "solved" && c.state !== "closed").length;
  return freeze({ area: "service", from: "lynkcrm_service", at: stamp(), lines: [{ label: "c3_cases_open", value: open }, { label: "c3_cases_solved", value: mine.length - open }] });
};
/** Customer success: the health score of each subscription (with its colour word) and seats in use, as usage. */
export const c360Success = (cs: LiveSuccess, day: () => string): C360Door => ({ name }) => {
  const subs = cs.subs.filter((s) => s.account === name && s.state === "active");
  if (!subs.length) return null;
  const h = subs.map((s) => cs.health(s.id, day()));
  return freeze({ area: "success", from: "lynkcrm_success", at: day(), lines: h.map((x, i) => ({ label: `c3_health_${x.rag}`, value: `${subs[i]!.id}: ${x.score}` })) });
};
export const c360Usage = (cs: LiveSuccess, day: () => string): C360Door => ({ name }) => {
  const subs = cs.subs.filter((s) => s.account === name && s.state === "active");
  const lines = subs.flatMap((s) => { const i = cs.inputs.get(s.id); return i?.activeSeats === null || i?.activeSeats === undefined ? [] : [{ label: "c3_seats", value: `${s.id}: ${i.activeSeats}/${s.seats}` }]; });
  return lines.length ? freeze({ area: "usage", from: "lynkcrm_success", at: day(), lines }) : null;
};
/** LynkInv's quotes, orders and invoices (open amounts in minor units), read through LiveSales' frozen copies. */
export const c360Sales = (status: (name: string) => SalesStatus, day: () => string): C360Door => ({ name }) => {
  const st = status(name);
  if (!st.quotes.length && !st.orders.length && !st.invoices.length) return null;
  return freeze({ area: "sales", from: "lynkinv", at: day(), lines: [{ label: "c3_quotes", value: st.quotes.length }, { label: "c3_orders", value: st.orders.length },
    { label: "c3_invoices_open", value: st.invoices.filter((i) => i.open > 0).length }] });
};
/** LynkAcc: what the customer owes in the books (minor units), as read now. */
export const c360Billing = (owed: (name: string) => number | null, money: (minor: number) => string, day: () => string): C360Door => ({ name }) => {
  const v = owed(name);
  return v === null ? null : freeze({ area: "billing", from: "lynkacc", at: day(), lines: [{ label: "c3_owed", value: money(v) }] });
};
/** One email with the customer, as the business's own mail answers it (services/mail_seen.py): never a word of it. */
export interface C360Mail { at: string; mine: boolean; subject: string }
/** The business's own mail, asked each time and kept nowhere: the newest emails by subject, with the day and which way. Null while nothing is shared. */
export const c360Emails = (mails: (emails: readonly string[]) => readonly C360Mail[] | null, stamp: () => string): C360Door => ({ emails }) => {
  const l = emails.length ? mails(emails) : null;
  return l?.length ? freeze({ area: "emails", from: "mail", at: stamp(), lines: l.slice(0, 10).map((m) => ({ label: m.subject || "\u2013", own: true, value: m.at, words: [m.mine ? "gr_col_sent" : "acl_col_received"] })) }) : null;
};
/** Every part that has something to show, in the fixed order; a missing door or an empty part is simply left out. */
export function c360(doors: Partial<Record<C360Area, C360Door>>, customer: { name: string; emails: readonly string[] }): C360Facet[] {
  return C360_AREAS.map((a) => doors[a]?.(customer) ?? null).filter((f): f is C360Facet => !!f);
}
