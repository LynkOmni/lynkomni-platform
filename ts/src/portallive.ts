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
import { IV_OPEN, INV_DECIMALS } from "./invlive.js";
import { sniffType } from "./drivers.js";
import { splitCsv, readAmount } from "./statements.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { totals } from "./invoices.js";
import type { Tax } from "./books.js";
import type { Invoice as IvInvoice, IvWay, LiveInvoices } from "./invlive.js";
import type { Delivery, LiveSales, Order, Quote } from "./saleslive.js";

export type PtRole = keyof typeof PORTAL.roles;
export type PtRight = (typeof PORTAL.roles)[PtRole][number];
export type PtReason = (typeof PORTAL.dispute_reasons)[number];
export interface PtRes { ok: boolean; why?: string; id?: string }
export interface PtPerson { id: string; account: string; customers: string[]; role: PtRole; state: "invited" | "active" | "removed"; invitedBy: string; invited: string; joined: string | null }
export interface PtRequest { id: string; kind: "dispute" | "plan"; customer: string; inv: string; person: string; reason: string; note: string; count: number; day: string; state: "open" | "settled" | "turned_down" | "approved"; by: string | null; /** The one line it is about; none means the whole invoice. */ line?: string; answer: string }
export interface PtLog { day: string; person: string; customer: string; what: string; ref: string; ok: boolean }
/** A request to join a company, from a person with a work email on one of the company's domains (only the domain is kept). */
export interface PtJoin { id: string; account: string; customer: string; domain: string; day: string; state: "asked" | "joined" | "turned_down" | "ended"; by: string | null }
/** The customer's own capped standing instruction, held by the licensed provider (LynkOmni keeps only its reference). */
export interface PtAutopay { id: string; customer: string; person: string; way: IvWay; cap: number; held: string; state: "on" | "stopped"; since: string }
export interface PtNotice { day: string; customer: string; kind: "autopay_soon" | "autopay_sent" | "autopay_over_cap" | "certificate_ends" | "delivery_failed"; ref: string; amount: number }
/** A pay link: one invoice, for whoever holds it, until its last day; only the digest of its key is kept. */
export interface PtLink { digest: string; no: string; until: string; by: string; made: string; stopped: boolean }
export interface PtRemitRow { no: string; paid: number; deducted: number; reason: string }
export interface PtRemittance { id: string; customer: string; person: string; day: string; ref: string; rows: PtRemitRow[]; state: "waiting" | "used"; receipt: string | null; disputes: string[] }
export interface PtCertificate { id: string; customer: string; person: string; kind: string; number: string; until: string; file: string; state: "waiting" | "accepted" | "turned_down"; by: string | null; answer: string }
export interface PtDelivery { id: string; no: string; customer: string; channel: string; address: string; state: "sent" | "accepted" | "confirmed" | "failed"; day: string; why: string; fallback: string | null }
export interface PtSurcharge { receipt: string; customer: string; amount: number; bp: number; state: "sent" | "confirmed" | "failed"; posted: string | null }
/** The company's own sign-in (the staff_directory connector): does its directory confirm this account for this company? Only the
 *  cloud asks it; the answer is never typed. */
export interface PtDirectory { confirms(issuer: string, account: string): boolean }
/** The country's surcharge rule, from its pack once a lawyer confirms it; null (the default) means no surcharge there. */
export type PtSurchargeRule = (country: string) => { max_bp: number } | null;
export interface PtCardLine { line: number; text: string; qty: number; unit_price: number; tax: number; total: number }
/** One company's page as a portal person sees it: frozen copies read from LynkInv (and its order engine), never the records. */
export interface PtView {
  customer: string; name: string; currency: string; open: number; overdue: number; credit: number; ageing: Record<string, number>;
  invoices: readonly { no: string; kind: "invoice" | "credit_note"; issued: string; due: string; total: number; open: number; state: string; disputed: boolean; promise: string | null; of: string | null; lines: readonly { text: string; total: number }[] }[];
  payments: readonly { id: string; day: string; amount: number; way: string; state: string; covers: readonly string[] }[];
  quotes: readonly { no: string; version: number; day: string; validUntil: string; state: string; lines: number; net: number }[];
  orders: readonly { no: string; day: string; state: string; quote: string | null }[];
  deliveries: readonly { no: string; order: string; day: string; lines: number }[];
  requests: readonly PtRequest[];
  autopay: Readonly<PtAutopay> | null; certificates: readonly Readonly<PtCertificate>[]; remittances: readonly { id: string; day: string; ref: string; rows: number; paid: number; state: string }[];
  notices: readonly Readonly<PtNotice>[]; signIn: boolean; surcharge_bp: number;
}

/** An invoice's lines as its buyer sees them: each line's share of the total with tax, together exactly the invoice's own total. */
function ptLines(i: IvInvoice): { text: string; total: number }[] {
  const w = i.lines.map((l) => l.net !== undefined ? BigInt(l.net + (l.tax ?? 0)) : BigInt(l.qty) * BigInt(l.unit) * BigInt(10_000 + l.tax_bp)), all = w.reduce((s, x) => s + x, 0n); let left = i.total;
  return i.lines.map((l, k) => { const n = k === i.lines.length - 1 || all === 0n ? left : Number((BigInt(i.total) * w[k]! * 2n + all) / (all * 2n)); left -= n; return Object.freeze({ text: l.text, total: n }); });
}
export class LivePortal {
  people: PtPerson[] = []; requests: PtRequest[] = []; log: PtLog[] = [];
  joins: PtJoin[] = []; autopays: PtAutopay[] = []; notices: PtNotice[] = []; links: PtLink[] = []; remittances: PtRemittance[] = [];
  certificates: PtCertificate[] = []; deliveries: PtDelivery[] = []; surcharges: PtSurcharge[] = [];
  /** Per company: the work email domains that may ask to join, its own sign-in, how its invoices are delivered. */
  domains = new Map<string, string[]>(); signIn = new Map<string, string>(); deliveryTo = new Map<string, { channel: string; address: string }>();
  /** The business's card surcharge (basis points) and its own card cost (basis points), switched on only where the rule allows. */
  surcharge: { bp: number; cost_bp: number; country: string } | null = null;
  directory: PtDirectory | null = null; surchargeRule: PtSurchargeRule = () => null;
  /** The business's look (its trading name and brand colour, from its Brand look settings), shown on its portal and pay link pages. */
  look: { name: string; colour: string | null } | null = null;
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
    const invoices = mine.map((i) => Object.freeze({ no: i.no!, kind: i.kind, issued: i.issued ?? "", due: i.due ?? "", total: i.total, open: openOf(i), state: i.state, disputed: i.disputed, promise: i.promise, of: i.of, lines: Object.freeze(ptLines(i)) }));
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
      autopay: ((a) => (a ? Object.freeze({ ...a }) : null))(this.autopays.find((a) => a.customer === customer && a.state === "on")),
      certificates: Object.freeze(this.certificates.filter((x) => x.customer === customer).map((x) => Object.freeze({ ...x }))),
      remittances: Object.freeze(this.remittances.filter((x) => x.customer === customer).map((x) => Object.freeze({ id: x.id, day: x.day, ref: x.ref, rows: x.rows.length, paid: x.rows.reduce((t, r) => t + r.paid, 0), state: x.state }))),
      notices: Object.freeze(this.notices.filter((x) => x.customer === customer).map((x) => Object.freeze({ ...x }))), signIn: this.signIn.has(customer), surcharge_bp: this.surchargeBp("card"),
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
  dispute(person: string, no: string, reason: PtReason, note: string, line: number | null = null): PtRes {
    const i = this.inv.inv(no);
    if (!i || !i.no) { this.note(person, "", "dispute", no, false); return { ok: false, why: "pt_why_not_yours" }; }
    const may = this.may(person, i.customer, "dispute", "dispute", no); if (!may.ok) return may;
    if (!(PORTAL.dispute_reasons as readonly string[]).includes(reason)) return { ok: false, why: "pt_why_reason" };
    if (reason === "other" && !note.trim()) return { ok: false, why: "pt_why_note" };
    if (line !== null && !i.lines[line]) return { ok: false, why: "pt_why_not_yours" };
    if (this.requests.some((r) => r.inv === no && r.kind === "dispute" && r.state === "open")) return { ok: false, why: "pt_why_twice" };
    const d = this.inv.dispute(no, true, reason, `portal:${person}`); if (!d.ok) return { ok: false, why: d.why ?? "pt_why_state" };
    const id = this.id("PR");
    this.requests.push({ id, kind: "dispute", customer: i.customer, inv: no, person, reason, note: note.trim(), count: 0, day: this.today(), state: "open", by: null, answer: "", ...(line !== null ? { line: i.lines[line]!.text } : {}) });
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
  // ---- joining by themselves and the company's own sign-in -------------------------------------------------------------------------
  /** The business sets the work email domains that may ask to join a company (at most domains_max). */
  setDomains(by: string, customer: string, domains: string[]): PtRes {
    if (!this.staff(by)) return { ok: false, why: "pt_why_role" };
    if (!this.inv.customer(customer)) return { ok: false, why: "pt_why_customer" };
    const list = [...new Set(domains.map((d) => d.trim().toLowerCase()).filter(Boolean))];
    if (list.length > PORTAL.join.domains_max || list.some((d) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d))) return { ok: false, why: "pt_why_domain" };
    this.domains.set(customer, list); this.note(by, customer, "domains", list.join(","), true);
    return { ok: true, id: customer };
  }
  /** A person asks to join with a work email: only its domain is kept, and only a listed domain may ask. */
  askToJoin(account: string, customer: string, email: string): PtRes {
    const at = email.trim().toLowerCase().lastIndexOf("@"), domain = at > 0 ? email.trim().toLowerCase().slice(at + 1) : "";
    if (!account.trim() || !domain) return { ok: false, why: "pt_why_fill" };
    if (!(this.domains.get(customer) ?? []).includes(domain)) { this.note(account, customer, "ask_join", domain, false); return { ok: false, why: "pt_why_domain_not" }; }
    if (this.people.some((p) => p.account === account && p.state !== "removed") || this.joins.some((j) => j.account === account && j.customer === customer && j.state === "asked")) return { ok: false, why: "pt_why_twice" };
    const id = this.id("PJ");
    this.joins.push({ id, account, customer, domain, day: this.today(), state: "asked", by: null });
    this.note(account, customer, "ask_join", domain, true);
    return { ok: true, id };
  }
  /** A buyer admin of that company or the business says yes or no; the person joins as a viewer. Never the person who asked. */
  decideJoin(by: string, id: string, yes: boolean): PtRes {
    const j = this.joins.find((x) => x.id === id);
    if (!j || j.state !== "asked") return { ok: false, why: "pt_why_state" };
    if (dayGap(j.day, this.today()) > PORTAL.join.ask_days) { j.state = "ended"; return { ok: false, why: "pt_why_expired" }; }
    const admin = this.person(by);
    if (!this.staff(by) && !(admin?.state === "active" && admin.role === "buyer_admin" && admin.customers.includes(j.customer))) { this.note(by, j.customer, "decide_join", j.account, false); return { ok: false, why: "pt_why_role" }; }
    if (admin?.account === j.account) return { ok: false, why: "pt_why_own" };
    j.by = by; this.note(by, j.customer, "decide_join", j.account, true);
    if (!yes) { j.state = "turned_down"; return { ok: true, id }; }
    const pid = this.id("PP");
    this.people.push({ id: pid, account: j.account, customers: [j.customer], role: PORTAL.join.role as PtRole, state: "active", invitedBy: by, invited: this.today(), joined: this.today() });
    j.state = "joined";
    return { ok: true, id: pid };
  }
  /** The business names the company's own sign-in (its issuer); people its directory confirms come in as viewers. */
  setSignIn(by: string, customer: string, issuer: string): PtRes {
    if (!this.staff(by)) return { ok: false, why: "pt_why_role" };
    if (!this.inv.customer(customer) || !issuer.trim()) return { ok: false, why: "pt_why_fill" };
    this.signIn.set(customer, issuer.trim()); this.note(by, customer, "sign_in", issuer.trim(), true);
    return { ok: true, id: customer };
  }
  /** Signing in through the company's own sign-in: only an account its directory confirms, joining as a viewer the first time. */
  signInWithCompany(account: string, customer: string): PtRes {
    const issuer = this.signIn.get(customer);
    if (!issuer || !this.directory) { this.note(account, customer, "company_sign_in", "", false); return { ok: false, why: "pt_why_no_sign_in" }; }
    if (!this.directory.confirms(issuer, account)) { this.note(account, customer, "company_sign_in", issuer, false); return { ok: false, why: "pt_why_not_confirmed" }; }
    const have = this.people.find((p) => p.account === account && p.state === "active");
    if (have) { if (!have.customers.includes(customer)) return { ok: false, why: "pt_why_not_yours" }; this.note(have.id, customer, "company_sign_in", issuer, true); return { ok: true, id: have.id }; }
    const id = this.id("PP");
    this.people.push({ id, account, customers: [customer], role: PORTAL.sso.role as PtRole, state: "active", invitedBy: `directory:${issuer}`, invited: this.today(), joined: this.today() });
    this.note(id, customer, "company_sign_in", issuer, true);
    return { ok: true, id };
  }

  // ---- paying automatically -------------------------------------------------------------------------------------------------------
  /** A person who may pay sets the company's standing instruction with its cap; the provider holds it and answers with its reference. */
  setAutopay(person: string, customer: string, way: IvWay, cap: number, held: string): PtRes {
    const may = this.may(person, customer, "pay", "autopay", String(cap)); if (!may.ok) return may;
    if (!(PORTAL.autopay.ways as readonly string[]).includes(way)) return { ok: false, why: "pt_why_way" };
    if (!Number.isInteger(cap) || cap <= 0) return { ok: false, why: "pt_why_amount" };
    if (!held.trim()) return { ok: false, why: "pt_why_held" };
    for (const a of this.autopays) if (a.customer === customer && a.state === "on") a.state = "stopped";
    const id = this.id("AP");
    this.autopays.push({ id, customer, person, way, cap, held: held.trim(), state: "on", since: this.today() });
    return { ok: true, id };
  }
  /** Stopped at any time by a person who may pay for that company. */
  stopAutopay(person: string, id: string): PtRes {
    const a = this.autopays.find((x) => x.id === id && x.state === "on"); if (!a) return { ok: false, why: "pt_why_state" };
    const may = this.may(person, a.customer, "pay", "autopay_stop", id); if (!may.ok) return may;
    a.state = "stopped"; return { ok: true, id };
  }
  /** The registered automation standing-collection, run each day: notice_days before a due day the company is told; on the due day
   *  each invoice under the cap is sent to the provider (counted only when it confirms); one over the cap is never collected and the
   *  company is told so. Disputed invoices and invoices already waiting on the provider are left alone. */
  runAutopay(day = this.today()): { told: number; sent: string[]; over: number } {
    const out = { told: 0, sent: [] as string[], over: 0 };
    for (const a of this.autopays.filter((x) => x.state === "on")) {
      const c = this.inv.customer(a.customer)!;
      const open = this.inv.invoices.filter((i) => i.customer === a.customer && i.kind === "invoice" && i.no && IV_OPEN.includes(i.state) && i.currency === c.currency && !i.disputed && this.inv.open(i) > 0 && this.waiting(i.no) === 0);
      for (const i of open) {
        const amt = this.inv.open(i);
        if (i.due === portalAddDays(day, PORTAL.autopay.notice_days) && !this.notices.some((n) => n.kind === "autopay_soon" && n.ref === i.no)) { this.notices.push({ day, customer: a.customer, kind: amt > a.cap ? "autopay_over_cap" : "autopay_soon", ref: i.no!, amount: amt }); out.told += 1; }
        if (i.due! > day) continue;
        if (amt > a.cap) { if (!this.notices.some((n) => n.kind === "autopay_over_cap" && n.ref === i.no)) this.notices.push({ day, customer: a.customer, kind: "autopay_over_cap", ref: i.no!, amount: amt }); out.over += 1; continue; }
        const r = this.inv.receive({ customer: a.customer, currency: c.currency, amount: amt, way: a.way, ref: a.held, invoices: [i.no!] }, `autopay:${a.id}`);
        if (r.ok) { out.sent.push(r.id!); this.notices.push({ day, customer: a.customer, kind: "autopay_sent", ref: i.no!, amount: amt }); }
      }
    }
    return out;
  }

  // ---- pay links -------------------------------------------------------------------------------------------------------------------
  /** The business makes a pay link for one open invoice; the key is returned once and only its digest is kept. */
  makeLink(by: string, no: string, days: number = PORTAL.links.days_default, key?: string): PtRes & { key?: string } {
    if (!this.staff(by)) return { ok: false, why: "pt_why_role" };
    const i = this.inv.inv(no);
    if (!i || !i.no || i.kind !== "invoice" || !IV_OPEN.includes(i.state)) return { ok: false, why: "pt_why_state" };
    if (!Number.isInteger(days) || days < 1 || days > PORTAL.links.days_max) return { ok: false, why: "pt_why_link_days" };
    const k = key ?? Array.from(crypto.getRandomValues(new Uint8Array(PORTAL.links.token_bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
    this.links.push({ digest: ptDigest(k), no, until: portalAddDays(this.today(), days), by, made: this.today(), stopped: false });
    return { ok: true, id: no, key: k };
  }
  private link(key: string): PtLink | null {
    const d = ptDigest(key), l = this.links.find((x) => x.digest === d);
    return l && !l.stopped && l.until >= this.today() ? l : null;
  }
  /** What a pay link shows: that invoice only. */
  linkView(key: string): { no: string; business: string; due: string; total: number; open: number; currency: string; surcharge_bp: number } | PtRes {
    const l = this.link(key); if (!l) return { ok: false, why: "pt_why_link" };
    const i = this.inv.inv(l.no)!;
    return Object.freeze({ no: i.no!, business: this.look?.name ?? "", due: i.due ?? "", total: i.total, open: IV_OPEN.includes(i.state) ? this.inv.open(i) : 0, currency: i.currency, surcharge_bp: this.surchargeBp("card") });
  }
  /** Pays through a pay link: the open amount or part of it, by an electronic way; counted only when the provider confirms. */
  payByLink(key: string, amount: number, way: IvWay): PtRes {
    const l = this.link(key); if (!l) return { ok: false, why: "pt_why_link" };
    if (!(PORTAL.ways as readonly string[]).includes(way)) return { ok: false, why: "pt_why_way" };
    const i = this.inv.inv(l.no)!;
    if (!IV_OPEN.includes(i.state) || !Number.isInteger(amount) || amount <= 0 || amount > this.inv.open(i) - this.waiting(l.no)) return { ok: false, why: "pt_why_amount" };
    const r = this.inv.receive({ customer: i.customer, currency: i.currency, amount, way, ref: `link:${l.digest.slice(0, 12)}`, invoices: [l.no] }, "pay_link");
    if (r.ok) this.addSurcharge(r.id!, i.customer, amount, way);
    return r.ok ? { ok: true, id: r.id } : { ok: false, why: r.why ?? "pt_why_state" };
  }
  stopLink(by: string, no: string): PtRes { if (!this.staff(by)) return { ok: false, why: "pt_why_role" }; let n = 0; for (const l of this.links) if (l.no === no && !l.stopped) { l.stopped = true; n += 1; } return n ? { ok: true, id: no } : { ok: false, why: "pt_why_state" }; }

  // ---- remittances and certificates --------------------------------------------------------------------------------------------
  /** A remittance advice from the buyer: a CSV (checked by its bytes) of invoice, paid, deducted and reason, each row one of the
   *  company's own open invoices and never more than is open. A deduction opens a dispute with its reason. Nothing moves money. */
  uploadRemittance(person: string, customer: string, bytes: Uint8Array, ref: string): PtRes & { problems?: { row: number; why: string }[] } {
    const may = this.may(person, customer, "pay", "remittance", ref); if (!may.ok) return may;
    if (!(PORTAL.remittance.file_kinds as readonly string[]).includes(sniffType(bytes))) return { ok: false, why: "pt_why_file" };
    const c = this.inv.customer(customer)!, rows = splitCsv(new TextDecoder().decode(bytes)).filter((r) => r.some((x) => x.trim()));
    const head = (rows[0] ?? []).map((x) => x.trim().toLowerCase()), col = (k: string): number => head.indexOf(k);
    if (PORTAL.remittance.columns.slice(0, 2).some((k) => col(k) < 0)) return { ok: false, why: "pt_why_columns" };
    const body = rows.slice(1); if (!body.length || body.length > PORTAL.remittance.rows_max) return { ok: false, why: "pt_why_rows" };
    const out: PtRemitRow[] = [], problems: { row: number; why: string }[] = [];
    body.forEach((r, n) => {
      const no = (r[col("invoice")] ?? "").trim(), paid = ptMinor(r[col("paid")] ?? "", c.currency), ded = col("deducted") >= 0 && (r[col("deducted")] ?? "").trim() ? ptMinor(r[col("deducted")]!, c.currency) : 0;
      const reason = col("reason") >= 0 ? (r[col("reason")] ?? "").trim() : "", i = this.inv.inv(no);
      const why = !i || i.customer !== customer || i.kind !== "invoice" ? "pt_why_not_yours" : paid === null || ded === null ? "pt_why_amount" : !IV_OPEN.includes(i.state) || paid + ded > this.inv.open(i) || paid + ded <= 0 ? "pt_why_more_than_open"
        : ded > 0 && !(PORTAL.dispute_reasons as readonly string[]).includes(reason) ? "pt_why_reason" : out.some((x) => x.no === no) ? "pt_why_twice" : "";
      if (why) problems.push({ row: n + 2, why }); else out.push({ no, paid: paid!, deducted: ded!, reason });
    });
    if (problems.length) return { ok: false, why: "pt_why_rows_problem", problems };
    const id = this.id("RA"), disputes: string[] = [];
    for (const x of out.filter((y) => y.deducted > 0)) { const d = this.dispute(person, x.no, x.reason as PtReason, ""); if (d.ok) disputes.push(d.id!); }
    this.remittances.push({ id, customer, person, day: this.today(), ref: ref.trim(), rows: out, state: "waiting", receipt: null, disputes });
    return { ok: true, id };
  }
  /** The business records the payment the advice describes (by its bank reference): one receipt per row, naming that row's invoice
   *  with that row's amount, so the payment follows the advice exactly. */
  receiveAdvice(by: string, id: string, way: IvWay = "bank"): PtRes {
    if (!this.staff(by)) return { ok: false, why: "pt_why_role" };
    const a = this.remittances.find((x) => x.id === id && x.state === "waiting"); if (!a) return { ok: false, why: "pt_why_state" };
    const rows = a.rows.filter((x) => x.paid > 0); if (!rows.length) return { ok: false, why: "pt_why_amount" };
    const c = this.inv.customer(a.customer)!, ids: string[] = [];
    for (const x of rows) {
      const r = this.inv.receive({ customer: a.customer, currency: c.currency, amount: x.paid, way, ref: a.ref || a.id, invoices: [x.no] }, by);
      if (!r.ok) return { ok: false, why: r.why ?? "pt_why_state" };
      ids.push(r.id!);
    }
    a.state = "used"; a.receipt = ids.join(","); this.note(by, a.customer, "remittance_used", a.id, true);
    return { ok: true, id: ids.join(",") };
  }
  /** A certificate from the buyer (a PDF or a picture, checked by its bytes) with its number and last day. */
  sendCertificate(person: string, customer: string, kind: string, number: string, until: string, bytes: Uint8Array): PtRes {
    const may = this.may(person, customer, "dispute", "certificate", kind); if (!may.ok) return may;
    if (!(PORTAL.certificates.kinds as readonly string[]).includes(kind) || !number.trim()) return { ok: false, why: "pt_why_fill" };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until <= this.today()) return { ok: false, why: "pt_why_date" };
    const type = sniffType(bytes); if (!(PORTAL.certificates.file_kinds as readonly string[]).includes(type)) return { ok: false, why: "pt_why_file" };
    const id = this.id("CE");
    this.certificates.push({ id, customer, person, kind, number: number.trim(), until, file: shaHex(sha256(bytes)), state: "waiting", by: null, answer: "" });
    return { ok: true, id };
  }
  /** The business accepts or turns down a certificate (never the sender); it never changes a tax by itself. */
  decideCertificate(by: string, id: string, yes: boolean, answer = ""): PtRes {
    const c = this.certificates.find((x) => x.id === id && x.state === "waiting"); if (!c) return { ok: false, why: "pt_why_state" };
    if (!this.staff(by)) return { ok: false, why: "pt_why_role" };
    if (!yes && !answer.trim()) return { ok: false, why: "pt_why_note" };
    c.state = yes ? "accepted" : "turned_down"; c.by = by; c.answer = answer.trim(); this.note(by, c.customer, "certificate", id, true);
    return { ok: true, id };
  }
  /** Accepted certificates of a company that are still in force on a day, and those ending within warn_days (told once). */
  certificatesOn(customer: string, day = this.today()): { valid: PtCertificate[]; ending: PtCertificate[] } {
    const valid = this.certificates.filter((c) => c.customer === customer && c.state === "accepted" && c.until >= day);
    const ending = valid.filter((c) => dayGap(day, c.until) <= PORTAL.certificates.warn_days);
    for (const c of ending) if (!this.notices.some((n) => n.kind === "certificate_ends" && n.ref === c.id)) this.notices.push({ day, customer, kind: "certificate_ends", ref: c.id, amount: 0 });
    return { valid, ending };
  }

  // ---- delivery into the customer's own systems ---------------------------------------------------------------------------------
  setDelivery(by: string, customer: string, channel: string, address: string): PtRes {
    if (!this.staff(by)) return { ok: false, why: "pt_why_role" };
    if (!(PORTAL.delivery.channels as readonly string[]).includes(channel) || !this.inv.customer(customer)) return { ok: false, why: "pt_why_fill" };
    if ((PORTAL.delivery.network as readonly string[]).includes(channel) && !address.trim()) return { ok: false, why: "pt_why_address" };
    this.deliveryTo.set(customer, { channel, address: address.trim() }); return { ok: true, id: customer };
  }
  /** Sends an issued invoice or credit note the company's way: through the network for its own accounts portal or e-invoices. */
  deliver(no: string): PtRes {
    const i = this.inv.inv(no); if (!i || !i.no) return { ok: false, why: "pt_why_state" };
    const to = this.deliveryTo.get(i.customer) ?? { channel: "portal", address: "" };
    if (this.deliveries.some((d) => d.no === no && d.channel === to.channel && d.state !== "failed")) return { ok: false, why: "pt_why_twice" };
    const id = this.id("DL"), net = (PORTAL.delivery.network as readonly string[]).includes(to.channel);
    this.deliveries.push({ id, no, customer: i.customer, channel: to.channel, address: to.address, state: net ? "sent" : "confirmed", day: this.today(), why: "", fallback: null });
    return { ok: true, id };
  }
  /** The network's answer (the cloud writes it). A failure goes by email instead, once, and the company's people are told. */
  deliveryAnswer(id: string, state: "accepted" | "confirmed" | "failed", why = ""): PtRes {
    const d = this.deliveries.find((x) => x.id === id); if (!d || !(PORTAL.delivery.network as readonly string[]).includes(d.channel)) return { ok: false, why: "pt_why_state" };
    const order = ["sent", "accepted", "confirmed"];
    if (d.state === "failed" || d.state === "confirmed" || (state !== "failed" && order.indexOf(state) <= order.indexOf(d.state))) return { ok: false, why: "pt_why_state" };
    d.state = state; d.why = why;
    if (state === "failed") {
      const fid = this.id("DL"); d.fallback = fid;
      this.deliveries.push({ id: fid, no: d.no, customer: d.customer, channel: PORTAL.delivery.fallback, address: "", state: "confirmed", day: this.today(), why: "", fallback: null });
      this.notices.push({ day: this.today(), customer: d.customer, kind: "delivery_failed", ref: d.no, amount: 0 });
    }
    return { ok: true, id };
  }

  // ---- card surcharge and card line data -------------------------------------------------------------------------------------
  /** The business switches a card surcharge on: only where its country's rule is confirmed, never above that rule, the register's cap
   *  or its own card cost. */
  setSurcharge(by: string, country: string, bp: number, cost_bp: number): PtRes {
    if (!this.staff(by)) return { ok: false, why: "pt_why_role" };
    if (bp === 0) { this.surcharge = null; return { ok: true, id: "off" }; }
    const rule = this.surchargeRule(country); if (!rule) return { ok: false, why: "pt_why_surcharge_country" };
    if (![bp, cost_bp].every((n) => Number.isInteger(n) && n > 0) || bp > Math.min(rule.max_bp, PORTAL.surcharge.cap_bp, cost_bp)) return { ok: false, why: "pt_why_surcharge_high" };
    this.surcharge = { bp, cost_bp, country }; return { ok: true, id: String(bp) };
  }
  surchargeBp(way: string): number { return this.surcharge && (PORTAL.surcharge.ways as readonly string[]).includes(way) && this.surchargeRule(this.surcharge.country) ? this.surcharge.bp : 0; }
  /** The surcharge on an amount, rounded once (half up); shown before paying. */
  surchargeOn(amount: number, way: string): number { const bp = this.surchargeBp(way); return bp ? Math.floor((amount * bp + 5000) / 10000) : 0; }
  private addSurcharge(receipt: string, customer: string, amount: number, way: string): void {
    const s = this.surchargeOn(amount, way); if (s) this.surcharges.push({ receipt, customer, amount: s, bp: this.surchargeBp(way), state: "sent", posted: null });
  }
  /** The provider's answer on a portal or link payment (the cloud writes it): LynkInv counts the payment, and a surcharge posts once
   *  to LynkAcc when linked (clearing to other income, key sur:<receipt>, a second person approves). */
  confirm(id: string, yes: boolean, by: string): PtRes {
    const r = this.inv.confirmReceipt(id, yes, by); if (!r.ok) return { ok: false, why: r.why ?? "pt_why_state" };
    const s = this.surcharges.find((x) => x.receipt === id && x.state === "sent");
    if (s) {
      s.state = yes ? "confirmed" : "failed";
      const B = this.inv.linkedBooks();
      if (yes && B) { const p = B.sendKeyed({ date: this.today(), lines: [[PORTAL.surcharge.posts.debit, s.amount, 0], [PORTAL.surcharge.posts.credit, 0, s.amount]], ref: id, by, key: `sur:${id}` }); if (p.ok) s.posted = p.id ?? null; }
    }
    return { ok: true, id };
  }
  /** The line data a card provider asks for with a business card payment (level III): each line's text, quantity, unit price and tax. */
  cardDetail(no: string): PtCardLine[] {
    const i = this.inv.inv(no); if (!i || !i.no) return [];
    // each line worked by the same totals as the invoice itself, so the lines add up to what was charged
    return i.lines.map((l, n) => { if (l.net !== undefined) return Object.freeze({ line: n + 1, text: l.text, qty: l.qty, unit_price: l.unit, tax: l.tax ?? 0, total: l.net + (l.tax ?? 0) }); const t = totals([{ qty: l.qty, unit_minor: l.unit, taxes: l.tax_bp ? [{ kind: "sales", rate_bp: l.tax_bp } as Tax] : [] }]); return Object.freeze({ line: n + 1, text: l.text, qty: l.qty, unit_price: l.unit, tax: t.total - t.net, total: t.total }); });
  }

  /** The business's list of requests still waiting for it. */
  waitingForBusiness(): PtRequest[] { return this.requests.filter((r) => r.state === "open"); }
}

export const ptDigest = (key: string): string => shaHex(sha256(shaUtf8(key)));
/** A decimal string from a file as whole minor units of the currency, or null (never a float). */
export function ptMinor(text: string, currency: string): number | null {
  const d = INV_DECIMALS[currency]; const a = readAmount(text);
  if (d === undefined || a === null || a.startsWith("-")) return null;
  const [w, f = ""] = a.split("."); if (f.length > d) return null;
  const n = Number(w) * 10 ** d + Number((f + "0".repeat(d)).slice(0, d));
  return Number.isSafeInteger(n) ? n : null;
}
const portalAddDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const dayGap = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
