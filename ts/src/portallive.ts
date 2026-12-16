/** LynkInv's customer portal (enterprise step 7, Johnny's ERP-03B; requirement SD-004; rules in catalog/portal.v1.json, read through
 *  ts/src/portal.generated.ts). A buyer's people, invited by the business to one or more of its customer companies (a parent and its
 *  branches), sign in with their own LynkOmni account and see only those companies' quotes, orders, deliveries, invoices, credit
 *  notes, statement and payments, as their role allows. They accept a quote, pay several invoices in full or one in part through the
 *  payment engine (counted only when the provider confirms), dispute, promise a date and ask for a plan; the business settles disputes
 *  and approves plans. Every view, download and action is logged, refusals included. Every figure is read from LynkInv's own records
 *  (ts/src/invlive.ts) and, when it is there, LynkInv's order engine (ts/src/saleslive.ts), both handed in: LynkInv's portal works on
 *  its own with invoices only and shows quotes, orders and deliveries once the order engine is there (one engine, many doors).
 *  Days are YYYY-MM-DD. Money is whole minor units. */
import { PORTAL } from "./portal.generated.js";
import { IV_OPEN } from "./invlive.js";
import type { Invoice as IvInvoice, IvWay, LiveInvoices } from "./invlive.js";
import type { Delivery, LiveSales, Order, Quote } from "./saleslive.js";

export type PtRole = keyof typeof PORTAL.roles;
export type PtRight = (typeof PORTAL.roles)[PtRole][number];
export type PtReason = (typeof PORTAL.dispute_reasons)[number];
export interface PtRes { ok: boolean; why?: string; id?: string }
export interface PtPerson { id: string; account: string; customers: string[]; role: PtRole; state: "invited" | "active" | "removed"; invitedBy: string; invited: string; joined: string | null }
export interface PtRequest { id: string; kind: "dispute" | "plan"; customer: string; inv: string; person: string; reason: string; note: string; count: number; day: string; state: "open" | "settled" | "turned_down" | "approved"; by: string | null; answer: string }
export interface PtLog { day: string; person: string; customer: string; what: string; ref: string; ok: boolean }
/** One company's page as a portal person sees it: frozen copies read from LynkInv (and its order engine), never the records. */
export interface PtView {
  customer: string; name: string; currency: string; open: number; overdue: number; credit: number; ageing: Record<string, number>;
  invoices: readonly { no: string; kind: "invoice" | "credit_note"; issued: string; due: string; total: number; open: number; state: string; disputed: boolean; promise: string | null; of: string | null }[];
  payments: readonly { id: string; day: string; amount: number; way: string; state: string; covers: readonly string[] }[];
  quotes: readonly { no: string; version: number; day: string; validUntil: string; state: string; lines: number; net: number }[];
  orders: readonly { no: string; day: string; state: string; quote: string | null }[];
  deliveries: readonly { no: string; order: string; day: string; lines: number }[];
  requests: readonly PtRequest[];
}

export class LivePortal {
  people: PtPerson[] = []; requests: PtRequest[] = []; log: PtLog[] = [];
  private n = 0;
  /** LynkInv's own records; its order engine (quotes, orders and deliveries) when it is there. */
  constructor(readonly inv: LiveInvoices, readonly sales: LiveSales | null = null) {}
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }
  private today = (): string => this.inv.today();
  private staff = (by: string): boolean => (PORTAL.staff_roles as readonly string[]).includes(this.inv.people.find((p) => p.id === by)?.role ?? "");
  person = (id: string): PtPerson | undefined => this.people.find((p) => p.id === id);
  private note(person: string, customer: string, what: string, ref: string, ok: boolean): void { this.log.push({ day: this.today(), person, customer, what, ref, ok }); }
  /** May this person do this for this company? Every answer, yes or no, is logged. */
  private may(person: string, customer: string, right: PtRight, what: string, ref: string): PtRes {
    const p = this.person(person);
    const why = !p || p.state !== "active" ? "pt_why_not_in" : !p.customers.includes(customer) ? "pt_why_not_yours" : !(PORTAL.roles[p.role] as readonly string[]).includes(right) ? "pt_why_role" : "";
    this.note(person, customer, what, ref, !why);
    return why ? { ok: false, why } : { ok: true };
  }

  // ---- people --------------------------------------------------------------------------------------------------------------------
  /** The business invites a person (their LynkOmni account) to one or more of its customer companies, with a role. A buyer admin
   *  invites within their own companies only. */
  invite(by: string, account: string, customers: string[], role: PtRole): PtRes {
    if (!account.trim() || !customers.length || !(role in PORTAL.roles)) return { ok: false, why: "pt_why_fill" };
    if (customers.some((c) => !this.inv.customer(c))) return { ok: false, why: "pt_why_customer" };
    if (!this.staff(by)) {
      const admin = this.person(by);
      if (!admin || admin.state !== "active" || admin.role !== "buyer_admin" || customers.some((c) => !admin.customers.includes(c))) { this.note(by, customers[0]!, "invite", account, false); return { ok: false, why: "pt_why_role" }; }
    }
    if (this.people.some((p) => p.account === account && p.state !== "removed")) return { ok: false, why: "pt_why_twice" };
    const id = this.id("PP");
    this.people.push({ id, account, customers: [...customers], role, state: "invited", invitedBy: by, invited: this.today(), joined: null });
    for (const c of customers) this.note(by, c, "invite", account, true);
    return { ok: true, id };
  }
  /** The invited person signs in with the account the invitation named, within invite_days. */
  join(id: string, account: string): PtRes {
    const p = this.person(id);
    if (!p || p.state !== "invited") return { ok: false, why: "pt_why_not_in" };
    if (p.account !== account) return { ok: false, why: "pt_why_not_yours" };
    if (dayGap(p.invited, this.today()) > PORTAL.invite_days) return { ok: false, why: "pt_why_expired" };
    p.state = "active"; p.joined = this.today(); this.note(id, p.customers[0]!, "join", account, true);
    return { ok: true, id };
  }
  /** The business or a buyer admin of every company concerned changes a person's role or takes them off. Nobody changes their own. */
  setRole(by: string, id: string, role: PtRole | "removed"): PtRes {
    const p = this.person(id); if (!p) return { ok: false, why: "pt_why_not_in" };
    if (by === id) return { ok: false, why: "pt_why_own" };
    const admin = this.person(by);
    if (!this.staff(by) && !(admin?.state === "active" && admin.role === "buyer_admin" && p.customers.every((c) => admin.customers.includes(c)))) return { ok: false, why: "pt_why_role" };
    if (role === "removed") p.state = "removed"; else p.role = role;
    this.note(by, p.customers[0]!, "role", role, true);
    return { ok: true, id };
  }
  /** The companies a person may open. */
  companies(person: string): string[] { const p = this.person(person); return p?.state === "active" ? [...p.customers] : []; }

  // ---- what a person sees --------------------------------------------------------------------------------------------------------
  /** One company's page for a person, or a refusal. Read from LynkInv (and its order engine) at this moment; nothing is kept here. */
  view(person: string, customer: string): PtView | PtRes {
    const may = this.may(person, customer, "view", "view", customer); if (!may.ok) return may;
    const c = this.inv.customer(customer)!, I = this.inv, day = this.today();
    const mine = I.invoices.filter((i) => i.customer === customer && i.no);
    const openOf = (i: IvInvoice): number => (i.kind === "invoice" && IV_OPEN.includes(i.state) ? I.open(i) : 0);
    const invoices = mine.map((i) => Object.freeze({ no: i.no!, kind: i.kind, issued: i.issued ?? "", due: i.due ?? "", total: i.total, open: openOf(i), state: i.state, disputed: i.disputed, promise: i.promise, of: i.of }));
    const payments = I.receipts.filter((r) => r.customer === customer).map((r) => Object.freeze({ id: r.id, day: r.date, amount: r.amount, way: r.way, state: r.state, covers: Object.freeze(r.state === "confirmed" ? r.alloc.map((a) => a.inv) : [...r.named]) }));
    const name = c.party ?? c.name, S = this.sales;
    const quotes = S ? S.quotes.filter((q) => q.customer === name && (PORTAL.quote_states_shown as readonly string[]).includes(q.state)).map((q: Quote) => Object.freeze({ no: q.no, version: q.version, day: q.day, validUntil: q.validUntil, state: q.state as string, lines: q.lines.length, net: S.quoteNet(q) })) : [];
    const orders = S ? S.orders.filter((o) => o.customer === name).map((o: Order) => Object.freeze({ no: o.no, day: o.day, state: o.state as string, quote: o.quote })) : [];
    const deliveries = S ? S.deliveries.filter((d: Delivery) => orders.some((o) => o.no === d.order)).map((d) => Object.freeze({ no: d.no, order: d.order, day: d.day, lines: d.lines.length })) : [];
    const cur = c.currency;
    return Object.freeze({
      customer, name: c.name, currency: cur, open: I.owed(customer, cur), overdue: invoices.filter((i) => i.open > 0 && i.due < day).reduce((s, i) => s + i.open, 0),
      credit: I.creditOf(customer, cur), ageing: Object.freeze(I.ageingFor(customer, cur, day)), invoices: Object.freeze(invoices), payments: Object.freeze(payments),
      quotes: Object.freeze(quotes), orders: Object.freeze(orders), deliveries: Object.freeze(deliveries), requests: Object.freeze(this.requests.filter((r) => r.customer === customer).map((r) => Object.freeze({ ...r }))),
    });
  }
  /** The statement of account for a company, as LynkInv keeps it. */
  statement(person: string, customer: string, from: string, to: string): ReturnType<LiveInvoices["statement"]> | PtRes {
    const may = this.may(person, customer, "view", "statement", `${from}..${to}`); if (!may.ok) return may;
    return this.inv.statement(customer, this.inv.customer(customer)!.currency, from, to);
  }
  /** A document to download: an invoice or credit note's lines and totals, exactly as LynkInv keeps them. */
  download(person: string, no: string): { no: string; kind: string; issued: string; due: string; currency: string; lines: readonly { text: string; qty: number; unit: number; tax_bp: number }[]; net: number; tax: number; total: number } | PtRes {
    const i = this.inv.inv(no);
    if (!i || !i.no) { this.note(person, "", "download", no, false); return { ok: false, why: "pt_why_not_yours" }; }
    const may = this.may(person, i.customer, "download", "download", no); if (!may.ok) return may;
    return Object.freeze({ no: i.no, kind: i.kind, issued: i.issued ?? "", due: i.due ?? "", currency: i.currency, lines: Object.freeze(i.lines.map((l) => Object.freeze({ ...l }))), net: i.net, tax: i.tax, total: i.total });
  }

  // ---- what a person does ----------------------------------------------------------------------------------------------------------
  /** Accepts or turns down a quote of one of the person's companies (through the order engine's own rules: validity and signature). */
  answerQuote(person: string, no: string, answer: "accepted" | "rejected"): PtRes {
    const q = this.sales?.quotes.find((x) => x.no === no);
    const cust = q ? this.inv.customers.find((c) => (c.party ?? c.name) === q.customer) : undefined;
    if (!q || !cust || !(PORTAL.quote_states_shown as readonly string[]).includes(q.state)) { this.note(person, "", "quote", no, false); return { ok: false, why: "pt_why_not_yours" }; }
    const may = this.may(person, cust.id, "accept", answer, no); if (!may.ok) return may;
    const r = this.sales!.respond(no, answer);
    return r.ok ? { ok: true, id: no } : { ok: false, why: r.why ?? "pt_why_state" };
  }
  /** Pays through the payment engine: several invoices in full, or one in part, by an electronic way; it is sent to the provider and
   *  counts only when the provider confirms it (LynkInv's confirmReceipt, written by the cloud). Returns the payment's reference. */
  pay(person: string, customer: string, items: { no: string; amount: number }[], way: IvWay, ref = ""): PtRes {
    const may = this.may(person, customer, "pay", "pay", items.map((x) => x.no).join(",")); if (!may.ok) return may;
    if (!(PORTAL.ways as readonly string[]).includes(way)) return { ok: false, why: "pt_why_way" };
    if (!items.length || new Set(items.map((x) => x.no)).size !== items.length) return { ok: false, why: "pt_why_fill" };
    const I = this.inv, c = I.customer(customer)!;
    for (const x of items) {
      const i = I.inv(x.no);
      if (!i || i.customer !== customer || i.kind !== "invoice" || !IV_OPEN.includes(i.state)) return { ok: false, why: "pt_why_not_yours" };
      if (i.currency !== c.currency) return { ok: false, why: "pt_why_currency" };
      if (!Number.isInteger(x.amount) || x.amount <= 0 || x.amount > I.open(i)) return { ok: false, why: "pt_why_amount" };
      if (items.length > 1 && x.amount !== I.open(i)) return { ok: false, why: "pt_why_part_one" };
      if (this.waiting(x.no) > 0 && x.amount > I.open(i) - this.waiting(x.no)) return { ok: false, why: "pt_why_waiting" };
    }
    const r = I.receive({ customer, currency: c.currency, amount: items.reduce((s, x) => s + x.amount, 0), way, ref: ref.trim(), invoices: items.map((x) => x.no) }, `portal:${person}`);
    return r.ok ? { ok: true, id: r.id } : { ok: false, why: r.why ?? "pt_why_state" };
  }
  /** What is already sent to the provider for an invoice and not yet answered (so nobody pays it twice meanwhile). */
  waiting(no: string): number { return this.inv.receipts.filter((r) => r.state === "sent" && r.named.includes(no)).reduce((s, r) => s + (r.named.length === 1 ? r.amount : this.inv.open(this.inv.inv(no)!)), 0); }
  /** Disputes an invoice with a reason: reminders stop (LynkInv, and LynkAcc when linked); only the business settles it. */
  dispute(person: string, no: string, reason: PtReason, note: string): PtRes {
    const i = this.inv.inv(no);
    if (!i || !i.no) { this.note(person, "", "dispute", no, false); return { ok: false, why: "pt_why_not_yours" }; }
    const may = this.may(person, i.customer, "dispute", "dispute", no); if (!may.ok) return may;
    if (!(PORTAL.dispute_reasons as readonly string[]).includes(reason)) return { ok: false, why: "pt_why_reason" };
    if (reason === "other" && !note.trim()) return { ok: false, why: "pt_why_note" };
    if (this.requests.some((r) => r.inv === no && r.kind === "dispute" && r.state === "open")) return { ok: false, why: "pt_why_twice" };
    const d = this.inv.dispute(no, true, reason, `portal:${person}`); if (!d.ok) return { ok: false, why: d.why ?? "pt_why_state" };
    const id = this.id("PR");
    this.requests.push({ id, kind: "dispute", customer: i.customer, inv: no, person, reason, note: note.trim(), count: 0, day: this.today(), state: "open", by: null, answer: "" });
    return { ok: true, id };
  }
  /** The business settles a dispute: a credit note for the amount it accepts, or turned down with a reason. Never the buyer. */
  settle(by: string, id: string, answer: { credit: number } | { turnDown: string }): PtRes {
    const r = this.requests.find((x) => x.id === id && x.kind === "dispute" && x.state === "open");
    if (!r) return { ok: false, why: "pt_why_state" };
    if (!this.staff(by)) return { ok: false, why: "pt_why_role" };
    this.inv.dispute(r.inv, false, "", by);
    if ("credit" in answer) {
      const cn = this.inv.creditNote(r.inv, answer.credit, `${r.reason}: ${r.note}`.trim(), by);
      if (!cn.ok) { this.inv.dispute(r.inv, true, r.reason, by); return { ok: false, why: cn.why ?? "pt_why_amount" }; }
      r.state = "settled"; r.answer = cn.id ?? "";
    } else {
      if (!answer.turnDown.trim()) { this.inv.dispute(r.inv, true, r.reason, by); return { ok: false, why: "pt_why_note" }; }
      r.state = "turned_down"; r.answer = answer.turnDown.trim();
    }
    r.by = by; this.note(by, r.customer, "settle", r.inv, true);
    return { ok: true, id };
  }
  /** A date the buyer promises to pay by; reminders wait until then. */
  promise(person: string, no: string, day: string): PtRes {
    const i = this.inv.inv(no); if (!i || !i.no) { this.note(person, "", "promise", no, false); return { ok: false, why: "pt_why_not_yours" }; }
    const may = this.may(person, i.customer, "promise", "promise", no); if (!may.ok) return may;
    const r = this.inv.promise(no, day);
    return r.ok ? { ok: true, id: no } : { ok: false, why: "pt_why_date" };
  }
  /** Asks for a payment plan; it stays a request until the business approves it. */
  askPlan(person: string, no: string, count: number): PtRes {
    const i = this.inv.inv(no); if (!i || !i.no) { this.note(person, "", "plan", no, false); return { ok: false, why: "pt_why_not_yours" }; }
    const may = this.may(person, i.customer, "plan", "plan", no); if (!may.ok) return may;
    if (!Number.isInteger(count) || count < 2 || count > PORTAL.plan_max) return { ok: false, why: "pt_why_count" };
    if (!IV_OPEN.includes(i.state) || this.inv.open(i) <= 0) return { ok: false, why: "pt_why_state" };
    if (this.requests.some((r) => r.inv === no && r.kind === "plan" && r.state === "open")) return { ok: false, why: "pt_why_twice" };
    const id = this.id("PR");
    this.requests.push({ id, kind: "plan", customer: i.customer, inv: no, person, reason: "", note: "", count, day: this.today(), state: "open", by: null, answer: "" });
    return { ok: true, id };
  }
  /** The business approves a plan from a start day (LynkInv splits what is open exactly) or turns it down with a reason. */
  decidePlan(by: string, id: string, answer: { start: string } | { turnDown: string }): PtRes {
    const r = this.requests.find((x) => x.id === id && x.kind === "plan" && x.state === "open");
    if (!r) return { ok: false, why: "pt_why_state" };
    if (!this.staff(by)) return { ok: false, why: "pt_why_role" };
    if ("start" in answer) {
      const p = this.inv.plan(r.inv, r.count, answer.start); if (!p.ok) return { ok: false, why: p.why ?? "pt_why_date" };
      r.state = "approved";
    } else { if (!answer.turnDown.trim()) return { ok: false, why: "pt_why_note" }; r.state = "turned_down"; r.answer = answer.turnDown.trim(); }
    r.by = by; this.note(by, r.customer, "plan_decided", r.inv, true);
    return { ok: true, id };
  }
  /** The business's list of requests still waiting for it. */
  waitingForBusiness(): PtRequest[] { return this.requests.filter((r) => r.state === "open"); }
}

const dayGap = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
