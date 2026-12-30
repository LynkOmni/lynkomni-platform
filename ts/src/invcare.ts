/** LynkInv beside the invoice (every option the leaders have, pieces 2 and 3): the words of its messages, costs passed on to a
 *  customer, the figures of its reports, and proposals with one or more quotes to choose from. Whole minor units only; another
 *  currency is never added in, it stands apart. Records nothing about a person: only what was sent, sold, owed and paid. */
import type { IvCustomer, IvRes, Invoice, LiveInvoices } from "./invlive.js";
import { IV_OPEN, ivStep } from "./invlive.js";
import { ivLine } from "./invdoc.js";
import type { LiveBooks, Posted } from "./acclive.js";
import type { LiveSales, Quote } from "./saleslive.js";
import { dayNumber, mulDiv } from "./books.js";

export const IV_MAILS = ["issued", "reminder_before", "reminder_friendly", "reminder_firm", "reminder_final", "receipt", "quote"] as const;
export type IvMailKind = (typeof IV_MAILS)[number];
export const IV_BLANKS = ["name", "no", "amount", "date", "business"] as const;
export interface IvMail { subject: string; text: string }
export interface IvCost { id: string; date: string; what: string; account: string; amount: number }
export interface IvPart { heading: string; text: string; picture: string | null }
export interface IvProposal { id: string; customer: string; title: string; parts: IvPart[]; quotes: string[]; chosen: string | null; made: string; state: "draft" | "sent" | "chosen" | "refused" }
export interface IvRow { key: string; name: string; n: number; amount: number }

export class LiveInvCare {
  mails: Partial<Record<IvMailKind, IvMail>> = {}; proposals: IvProposal[] = []; passed = new Map<string, string>();
  constructor(public L: LiveInvoices, private today: () => string) {}

  // ---- the words of a message ---------------------------------------------------------------------------------------------------------
  /** Own words for a message. A blank it does not know is refused, so nobody receives "{nmae}". */
  setMail(kind: IvMailKind, m: IvMail): IvRes {
    if (!m.subject.trim() || !m.text.trim()) return { ok: false, why: "ivc_why_mail" };
    const odd = [...`${m.subject} ${m.text}`.matchAll(/\{([^{}]*)\}/g)].map((x) => x[1]!).find((x) => !(IV_BLANKS as readonly string[]).includes(x));
    if (odd !== undefined) return { ok: false, why: "ivc_why_blank" };
    this.mails[kind] = { subject: m.subject.trim().slice(0, 150), text: m.text.trim().slice(0, 2000) }; return { ok: true, id: kind };
  }
  /** The message a customer gets: own words, or the given ones, with the blanks filled. */
  mail(kind: IvMailKind, ours: IvMail, fill: Record<(typeof IV_BLANKS)[number], string>): IvMail {
    const m = this.mails[kind] ?? ours, put = (s: string): string => s.replace(/\{(\w+)\}/g, (a, k: string) => (k in fill ? fill[k as keyof typeof fill] : a)); return { subject: put(m.subject), text: put(m.text) };
  }
  /** Everybody at the customer who gets what we send. */
  to(c: IvCustomer): string[] { return [...new Set((c.people ?? []).filter((p) => p.gets).map((p) => p.email.trim().toLowerCase()))]; }

  // ---- costs passed on -----------------------------------------------------------------------------------------------------------------
  /** Costs in LynkAcc's books that no invoice has passed on yet, newest first. A cost that was taken back is not offered. */
  costs(B: LiveBooks, most = 50): IvCost[] {
    const ch = B.chart(), out: IvCost[] = [], live = (e: Posted): boolean => !e.reversedBy && !e.reverses && e.kind !== "year_end";
    for (let k = B.entries.length - 1; k >= 0 && out.length < most; k--) { const e = B.entries[k]!; if (!live(e)) continue; e.lines.forEach(([a, d], n) => { const id = `${e.id}#${n}`; if (d > 0 && ch[a]?.type === "expense" && !this.taken(id) && ["expense", "bill", "claim", "cheque"].includes(e.kind)) out.push({ id, date: e.date, what: [e.ref, e.party].filter(Boolean).join(" · "), account: a, amount: d }); }); }
    return out;
  }
  /** On an invoice that still stands, a draft included: then it is not offered again. */
  taken(id: string): boolean { return this.L.invoices.some((i) => i.kind === "invoice" && i.more?.costs?.includes(id) && !["void", "credited"].includes(i.state)); }
  /** The chosen costs on one draft, each with what we add to it. */
  passOn(o: { customer: string; costs: readonly { id: string; amount: number; text: string }[]; addBp: number; taxBp: number }, by: string): IvRes {
    const c = this.L.customer(o.customer); if (!c) return { ok: false, why: "iv_why_customer" }; if (c.currency !== this.L.base) return { ok: false, why: "ivd_why_foreign" };
    if (!o.costs.length) return { ok: false, why: "ivc_why_costs" }; if (o.costs.some((x) => this.taken(x.id))) return { ok: false, why: "iv_why_twice" };
    if (!Number.isSafeInteger(o.addBp) || o.addBp < 0 || o.addBp > 100_000) return { ok: false, why: "ivc_why_add" };
    return this.L.draft({ customer: c.id, lines: o.costs.map((x) => ({ text: x.text, qty: 1000, unit: x.amount + mulDiv(x.amount, o.addBp, 10000), tax_bp: o.taxBp })), more: { costs: o.costs.map((x) => x.id) } }, by);
  }

  // ---- reports ----------------------------------------------------------------------------------------------------------------------------
  private sent(from: string, to: string, cur: string): Invoice[] { return this.L.invoices.filter((i) => i.no && i.issued && i.issued >= from && i.issued <= to && i.currency === cur); }
  /** What was sold, before tax, credit notes taken off: by customer, by item or by month. */
  sold(by: "customer" | "item" | "month", from: string, to: string, cur: string): IvRow[] {
    const m = new Map<string, IvRow>(), add = (key: string, name: string, n: number, amount: number): void => { const x = m.get(key) ?? { key, name, n: 0, amount: 0 }; x.n += n; x.amount += amount; m.set(key, x); };
    for (const i of this.sent(from, to, cur)) {
      const back = i.kind === "credit_note", one = back ? 0 : 1;
      if (by === "customer") add(i.customer, this.L.customer(i.customer)?.name ?? "", one, i.net);
      else if (by === "month") add(i.issued!.slice(0, 7), i.issued!.slice(0, 7), one, i.net);
      else if (back) add("", "", 0, i.net);                                            // a credit note names no item: it stands on its own line
      else for (const l of i.lines) { const text = l.text.replace(/ \d{4}-\d{2}-\d{2}$/, ""); add(text.toLowerCase(), text, 1, l.net ?? ivLine(l, i.more).net); }
    }
    return [...m.values()].sort((a, b) => (by === "month" ? (a.key < b.key ? -1 : 1) : b.amount - a.amount || (a.name < b.name ? -1 : 1)));
  }
  /** Tax on what was sent, for each rate; a credit note takes its part of its invoice's rates back. */
  tax(from: string, to: string, cur: string): { name: string; net: number; tax: number }[] {
    const m = new Map<string, { name: string; net: number; tax: number }>();
    for (const i of this.sent(from, to, cur)) {
      const of = i.of ? this.L.inv(i.of) : i; if (!of) continue; const rows = new Map<string, { net: number; tax: number }>();
      for (const l of of.lines) { const x = ivLine(l, of.more), name = l.taxes?.length ? l.taxes.map((t) => `${t.name ? `${t.name} ` : ""}${t.bp / 100}%`).join(" + ") : `${l.tax_bp / 100}%`, r = rows.get(name) ?? { net: 0, tax: 0 }; r.net += l.net ?? x.net; r.tax += l.tax ?? x.tax; rows.set(name, r); }
      let net = i.net, tax = i.tax; const all = [...rows]; all.forEach(([name, r], k) => { const last = k === all.length - 1, a = last ? net : mulDiv(i.net, r.net, of.net || 1), b = last ? tax : of.tax ? mulDiv(i.tax, r.tax, of.tax) : 0; net -= a; tax -= b; const s = m.get(name) ?? { name, net: 0, tax: 0 }; s.net += a; s.tax += b; m.set(name, s); });
    }
    return [...m.values()].sort((a, b) => (a.name < b.name ? 1 : -1));
  }
  /** How many days customers take to pay in full, from the day it was sent, for invoices paid in the period. */
  daysToPay(from: string, to: string): { customer: string; name: string; n: number; days: number; late: number }[] {
    const m = new Map<string, { customer: string; name: string; n: number; sum: number; late: number }>();
    for (const i of this.L.invoices.filter((x) => x.kind === "invoice" && x.state === "paid" && x.issued)) {
      const day = this.L.receipts.filter((r) => r.state === "confirmed" && r.alloc.some((a) => a.inv === i.no)).reduce((d, r) => (r.date > d ? r.date : d), ""); if (!day || day < from || day > to) continue;
      const x = m.get(i.customer) ?? { customer: i.customer, name: this.L.customer(i.customer)?.name ?? "", n: 0, sum: 0, late: 0 }; x.n++; x.sum += dayNumber(day) - dayNumber(i.issued!); if (i.due && day > i.due) x.late++; m.set(i.customer, x);
    }
    return [...m.values()].map(({ sum, ...x }) => ({ ...x, days: Math.round(sum / x.n) })).sort((a, b) => b.days - a.days);
  }
  /** What should come in, week by week: open invoices by the day they should be paid (a plan by its parts, a promise by its day), and what repeats. It is what was agreed, not a forecast. */
  coming(weeks: number, cur: string): { from: string; to: string; owed: number; repeats: number }[] {
    const t0 = this.today(), rows = Array.from({ length: weeks }, (_, k) => ({ from: ivStep(t0, k, { unit: "week", n: 1 }), to: ivStep(ivStep(t0, k + 1, { unit: "week", n: 1 }), -1, { unit: "day", n: 1 }), owed: 0, repeats: 0 })), at = (d: string) => rows.find((r) => d <= r.to);
    for (const i of this.L.invoices.filter((x) => x.kind === "invoice" && x.currency === cur && IV_OPEN.includes(x.state) && this.L.open(x) > 0)) {
      if (!i.plan) { const r = at(i.promise ?? i.due!); if (r) r.owed += this.L.open(i); continue; }
      let gone = i.total - this.L.open(i); for (const p of i.plan) { const left = Math.max(0, p.amount - gone); gone = Math.max(0, gone - p.amount); const r = at(p.date); if (r) r.owed += left; }
    }
    for (const s of this.L.subs.filter((x) => x.state === "active" && this.L.customer(x.customer)?.currency === cur)) {
      const step = s.every ?? { unit: "month" as const, n: 1 }; let n = s.billed.length;
      for (let k = 0; k < 400; k++) { const d = ivStep(s.next, k, step); if (d > rows[rows.length - 1]!.to || (s.ends && d >= s.ends) || (s.times && n >= s.times)) break; const off = s.off && n < s.off.times ? s.off.bp : 0; n++; const all = [{ qty: 1000, unit: s.price, tax_bp: s.tax_bp }, ...(s.more ?? [])].reduce((sum, l) => { const x = ivLine({ ...l, off_bp: off || ("off_bp" in l ? l.off_bp ?? 0 : 0) }); return sum + x.net + x.tax; }, 0), r = at(d); if (r) r.repeats += all; }
    }
    return rows;
  }
  /** Quotes answered in a period: how many and how much was won and lost, and what still waits. */
  quotes(S: LiveSales, from: string, to: string): Record<"won" | "lost" | "open", { n: number; amount: number }> {
    const out = { won: { n: 0, amount: 0 }, lost: { n: 0, amount: 0 }, open: { n: 0, amount: 0 } };
    for (const q of S.quotes.filter((x) => x.day >= from && x.day <= to)) { const k = ["accepted", "converted", "ordered"].includes(q.state) ? "won" : ["rejected", "expired"].includes(q.state) ? "lost" : ["draft", "superseded", "revised", "cancelled"].includes(q.state) ? null : "open"; if (!k) continue; out[k].n++; out[k].amount += this.net(S, q); }
    return out;
  }
  net(S: LiveSales, q: Quote): number { return q.lines.reduce((s, l) => s + S.lineNet(l, q.orderDiscBp), 0); }

  // ---- proposals ---------------------------------------------------------------------------------------------------------------------------
  /** Words and pictures round one quote, or round two to four the customer chooses between. */
  propose(o: { customer: string; title: string; parts: readonly IvPart[]; quotes: readonly string[] }, S: LiveSales, id = ""): IvRes {
    const parts = o.parts.filter((p) => p.heading.trim() || p.text.trim() || p.picture), qs = [...new Set(o.quotes)].map((n) => S.quotes.find((q) => q.no === n));
    if (!o.title.trim() || !parts.length) return { ok: false, why: "ivc_why_words" }; if (!qs.length || qs.length > 4) return { ok: false, why: "ivc_why_quotes" };
    if (qs.some((q) => !q || q.customer !== o.customer)) return { ok: false, why: "ivc_why_other" }; if (parts.length > 12) return { ok: false, why: "ivc_why_words" };
    const had = this.proposals.find((p) => p.id === id); if (had && had.state !== "draft") return { ok: false, why: "iv_why_state" };
    const p: IvProposal = { id: had?.id ?? `P${this.proposals.length + 1}`, customer: o.customer, title: o.title.trim(), parts: parts.map((x) => ({ heading: x.heading.trim(), text: x.text.trim(), picture: x.picture })), quotes: qs.map((q) => q!.no), chosen: null, made: this.today(), state: "draft" };
    if (had) this.proposals[this.proposals.indexOf(had)] = p; else this.proposals.push(p); return { ok: true, id: p.id };
  }
  /** Out to the customer: every quote in it must be sent already, so nobody chooses what was never agreed inside the business. */
  sendProposal(id: string, S: LiveSales): IvRes { const p = this.proposals.find((x) => x.id === id); if (!p || p.state !== "draft") return { ok: false, why: "iv_why_state" }; if (p.quotes.some((n) => !["issued", "viewed"].includes(S.quotes.find((q) => q.no === n)?.state ?? ""))) return { ok: false, why: "ivc_why_unsent" }; p.state = "sent"; return { ok: true, id }; }
  /** The customer takes one: that quote is accepted and the others are turned down, all at once or not at all. Null: none of them. */
  choose(id: string, no: string | null, S: LiveSales): IvRes {
    const p = this.proposals.find((x) => x.id === id); if (!p || p.state !== "sent" || (no !== null && !p.quotes.includes(no))) return { ok: false, why: "iv_why_state" };
    if (no) { const r = S.respond(no, "accepted"); if (!r.ok) return { ok: false, why: r.why ?? "iv_why_state" }; } for (const q of p.quotes) if (q !== no) S.respond(q, "rejected");
    p.chosen = no; p.state = no ? "chosen" : "refused"; return { ok: true, id };
  }
}
