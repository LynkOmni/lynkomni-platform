/** LynkInv's own working engine (enterprise step 3d; Johnny's task INV-01; catalog/requirements.v1.json AR-002, AR-003, AR-004).
 *  It runs on its own, with no LynkAcc, and works the same once linked to LynkAcc's books (link): then every invoice, credit note,
 *  confirmed receipt, write-off and refund posts once, in the base currency at the invoice's recorded rate.
 *
 *  - Invoices of every kind (one-off, recurring subscription, usage, milestone, deposit, contract, instalment plan) on the rules of
 *    catalog/invoices.v1.json through ts/src/invoices.ts: exact totals in whole minor units, taxes on a line, the customer's currency
 *    with its rate as a fraction of whole numbers and its source.
 *  - Numbers come only when an invoice is issued, one series per kind with no gap ever (a draft has no number, so dropping a draft
 *    leaves none); an issued invoice never changes: a credit note corrects it.
 *  - Approval above the owner's amount, never by the person who prepared it.
 *  - Receipts: cash counts at once; any other way counts only when the provider confirms it. A receipt settles named invoices or
 *    the oldest first; what is left is the customer's credit balance (unapplied cash), used later or refunded through the provider
 *    (a refund counts only when the provider confirms it). Write-offs need two different people.
 *  - Getting paid: reminders (before, friendly, firm, final) only on a channel the customer agreed to, paused by a promise to pay
 *    or a dispute; payment plans; ageing; statements of account; the collection queue; every message kept in the history.
 *  Public ids are LOINV- (invoices and credit notes) and LORCP- (receipts) from the identifier registry. */
import { INVOICES } from "./invoices.generated.js";
import { ageing, applyPayment, dueDate, instalments, invMove, needsApproval, prorate, reminderDue, stages, usage, toBase } from "./invoices.js";
import type { Band, InvoicesRegister, OpenInv } from "./invoices.js";
import { dayNumber, fromDayNumber, mulDiv } from "./books.js";
import { GL } from "./gl.generated.js";
import { format, luhnDigit } from "./idformat.js";
import { randomBelow } from "./emulator.js";
import type { LiveBooks } from "./acclive.js";
import { ivLine, ivLookStart } from "./invdoc.js";
import type { IvItem, IvLook, IvMore, IvTax } from "./invdoc.js";

const IR = INVOICES as unknown as InvoicesRegister;
export const INV_DECIMALS = (GL as unknown as { decimals: Record<string, number> }).decimals;
export type IvSource = "one_off" | "subscription" | "usage" | "milestone" | "deposit" | "contract" | "instalment";
export const IV_SOURCES: readonly IvSource[] = ["one_off", "subscription", "usage", "milestone", "deposit", "contract", "instalment"];
export type IvWay = "cash" | "bank" | "card" | "mobile";
export interface IvRes { ok: boolean; why?: string; id?: string }
export interface IvPerson { id: string; role: string }
export interface IvCustomer { id: string; name: string; currency: string; terms: string; limit: number | null; channels: string[]; lang: string; owner: string; /** Where their invoices go; a new one is printed on the next invoice only. */ address?: string; /** The payer's name in LynkAcc's books when the customer came from a sales order (one party, whichever way it is invoiced). */ party?: string; /** Who receives what we send; where goods go; what they usually get off; no reminders to this one. */ people?: { name: string; job: string; email: string; phone?: string; gets: boolean }[]; goods?: string; off_bp?: number; taxNo?: string; quiet?: boolean; early?: { bp: number; days: number } }
/** A line. net and tax are what it comes to, worked once when the invoice is kept; every other service reads them. */
export interface IvLine { text: string; qty: number; unit: number; tax_bp: number; per?: string; off_bp?: number; taxes?: IvTax[]; net?: number; tax?: number }
export interface Rate { num: number; den: number; source: string }
export interface Invoice {
  id: string; no: string | null; kind: "invoice" | "credit_note"; customer: string; currency: string; rate: Rate | null;
  source: IvSource; ref: string; lines: IvLine[]; net: number; tax: number; total: number; base: { net: number; tax: number; total: number };
  state: string; issued: string | null; due: string | null; term: string; preparedBy: string; approvedBy: string | null;
  paid: number; credited: number; writtenOff: number; baseDone: number; of: string | null; reason: string; reminders: string[]; promise: string | null;
  /** The customer's address on the day it was issued: a street that is renamed later never changes it. */ address?: string;
  disputed: boolean; plan: { date: string; amount: number }[] | null; created: string;
  /** What it carries beside its lines, the day it goes out by itself, and the look its paper was sent with. */ more?: IvMore; sendOn?: string; look?: IvLook; /** No reminders for this one. */ quiet?: boolean;
}
export interface Receipt { id: string; customer: string; currency: string; amount: number; way: IvWay; date: string; ref: string; state: "sent" | "confirmed" | "failed"; alloc: { inv: string; amount: number }[]; unapplied: number; named: string[]; /** From abroad: what really arrived in the base currency, and what that is more or less than at the invoices' own rate. */ arrived?: number; fx?: number }
export interface Refund { id: string; customer: string; currency: string; amount: number; date: string; way: IvWay; state: "sent" | "confirmed" | "failed" }
export interface WriteOff { id: string; inv: string; amount: number; by: string; date: string; state: "waiting" | "approved"; approvedBy: string | null }
export type IvEvery = { unit: "day" | "week" | "month"; n: number };
export interface Subscription { id: string; customer: string; text: string; price: number; tax_bp: number; start: string; next: string; state: "active" | "paused" | "cancelled" | "ended"; ends: string | null; billed: string[];
  /** How often (a month when nothing is said), more items than the first, how many times at most, and a discount for the first few times. */ every?: IvEvery; more?: IvLine[]; times?: number; off?: { bp: number; times: number } }
export interface Comm { at: string; customer: string; inv: string | null; kind: string; channel: string }

const ivDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
export function ivAddDays(d: string, n: number): string { return fromDayNumber(dayNumber(d) + n); }
/** The same day a month later, or the month's last day when it has none. */
export function ivNextMonth(d: string): string {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1, last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}
/** The day a period later: so many days or weeks on, or the same day so many months later (counted from the first day, so a 31st stays a 31st where the month has one). */
export function ivStep(first: string, times: number, e: IvEvery = { unit: "month", n: 1 }): string {
  if (e.unit !== "month") return ivAddDays(first, times * e.n * (e.unit === "week" ? 7 : 1));
  const [y, m, d] = first.split("-").map(Number) as [number, number, number], k = m - 1 + times * e.n, yy = y + Math.floor(k / 12), mm = (k % 12) + 1, last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  return `${String(yy).padStart(4, "0")}-${String(mm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
const ivWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);
const OPEN = ["issued", "viewed", "part_paid", "overdue", "disputed"];
/** The states in which an invoice is still open (the customer portal reads them). */
export const IV_OPEN: readonly string[] = OPEN;

export class LiveInvoices {
  customers: IvCustomer[] = []; invoices: Invoice[] = []; receipts: Receipt[] = []; refunds: Refund[] = []; writeOffs: WriteOff[] = [];
  subs: Subscription[] = []; comms: Comm[] = []; meters: { customer: string; day: string; qty: number }[] = [];
  /** Who may approve, and the amount above which an invoice waits for approval (in the base currency, whole minor units). */
  approvalOver = IR.approval.default_over_minor; base = "USD";
  private series: Record<string, number> = {}; private used = new Set<string>(); private byId = new Map<string, Invoice>(); private byNo = new Map<string, Invoice>();
  private credit = new Map<string, number>(); private books: LiveBooks | null = null;
  /** LynkAcc's revenue engine as a door (ts/src/revlive.ts): an invoice with source "contract" and its contract id as ref credits
   *  the contract asset first and the contract liability for the rest, never revenue (catalog/revenue.v1.json accounts). */
  contracts: { billingLines(id: string, net: number): [string, number][] | string; billed(id: string, no: string, day: string, net: number): void } | null = null;
  constructor(public people: readonly IvPerson[], public today: () => string) {}
  private role = (who: string): string => this.people.find((p) => p.id === who)?.role ?? "";
  private pid(code: "INV" | "RCP"): string {
    for (;;) { const p11 = String(randomBelow(100000)).padStart(5, "0") + String(randomBelow(1000000)).padStart(6, "0"), id = format(code, p11 + luhnDigit(p11)); if (!this.used.has(id)) { this.used.add(id); return id; } }
  }
  /** The next printed number of a series (INV for invoices, CN for credit notes): 1001, 1002 and on, never a gap. */
  nextNumber(series: string): string { this.series[series] = (this.series[series] ?? 1000) + 1; return this.printed(series, this.series[series]!); }
  /** How a series is written: what stands in front and how many digits. The next number only ever goes up. */
  numbering: Record<string, { front: string; digits: number }> = {};
  private printed(series: string, n: number): string { const x = this.numbering[series]; return `${x ? x.front : `${series}-`}${String(n).padStart(x?.digits ?? 0, "0")}`; }
  /** The number the next invoice or credit note will get. */
  peek(series: string): string { return this.printed(series, (this.series[series] ?? 1000) + 1); }
  setNumbering(series: string, o: { front: string; digits: number; next: number }): IvRes {
    const front = o.front.trim(); if (!/^[\p{L}\p{N}./-]{0,12}$/u.test(front) || !ivWhole(o.digits) || o.digits < 0 || o.digits > 10) return { ok: false, why: "ivd_why_front" };
    if (!ivWhole(o.next) || o.next < 1) return { ok: false, why: "ivd_why_next" };
    if (Object.keys(this.numbering).some((k) => k !== series && this.numbering[k]!.front === front) || (series !== "CN" && front === "CN-") || (series !== "INV" && front === "INV-")) return { ok: false, why: "ivd_why_front_taken" };
    // a number once given is never given again, whatever stood in front of it then
    const used = [...this.byNo.keys()].filter((n) => n.startsWith(front) && /^\d+$/.test(n.slice(front.length))).map((n) => Number(n.slice(front.length)));
    if (used.some((n) => n >= o.next)) return { ok: false, why: "ivd_why_next" };
    this.numbering[series] = { front, digits: o.digits }; this.series[series] = o.next - 1; return { ok: true, id: this.peek(series) };
  }
  // ---- goods and services kept, and how the paper looks (ts/src/invdoc.ts) ------------------------------------------------------
  items: IvItem[] = []; look: IvLook = ivLookStart();
  keepItem(o: Omit<IvItem, "id">): IvRes {
    const text = o.text.trim(); if (!text) return { ok: false, why: "ivd_why_item" };
    if (!ivWhole(o.price) || o.price < 0) return { ok: false, why: "iv_why_amount" };
    if (INV_DECIMALS[o.currency] === undefined) return { ok: false, why: "gl_why_currency" };
    const had = this.items.find((x) => x.text.toLowerCase() === text.toLowerCase() && x.currency === o.currency);
    if (had) { Object.assign(had, { ...o, text }); return { ok: true, id: had.id }; }
    const id = `G${this.items.reduce((n, x) => Math.max(n, Number(x.id.slice(1))), 0) + 1}`; this.items.push({ ...o, text, id }); return { ok: true, id };
  }
  dropItem(id: string): IvRes { const n = this.items.length; this.items = this.items.filter((x) => x.id !== id); return n === this.items.length ? { ok: false, why: "iv_why_state" } : { ok: true, id }; }
  /** Gives the last number back only when it is still the last one handed out (a posting refused at once), so no gap is left. */
  giveBack(series: string, no: string): void { if (this.series[series] && no === this.printed(series, this.series[series]!)) this.series[series]!--; }
  inv = (key: string): Invoice | undefined => this.byNo.get(key) ?? this.byId.get(key);
  customer = (id: string): IvCustomer | undefined => this.customers.find((c) => c.id === id);
  private say(c: IvCustomer, inv: string | null, kind: string): void { this.comms.push({ at: this.today(), customer: c.id, inv, kind, channel: c.channels[0] ?? "" }); }
  open = (i: Invoice): number => i.total - i.paid - i.credited - i.writtenOff;
  private key = (customer: string, cur: string): string => `${customer}|${cur}`;
  creditOf = (customer: string, cur: string): number => this.credit.get(this.key(customer, cur)) ?? 0;
  private party = (c: IvCustomer, cur: string): string => (c.party && cur === c.currency ? c.party : `${c.name} · ${cur}`);
  private baseOf(i: Invoice, n: number): number { return i.rate ? toBase(n, i.rate.num, i.rate.den) : n; }
  /** The base amount of a part of an invoice being settled: at its rate, and exactly what is left in the base when it closes it,
   *  so the base amounts of the parts always add up to the invoice's base total. */
  private baseSettle(i: Invoice, n: number): number { const b = this.open(i) - n === 0 ? i.base.total - i.baseDone : Math.min(this.baseOf(i, n), i.base.total - i.baseDone); i.baseDone += b; return b; }

  // ---- linking to LynkAcc ------------------------------------------------------------------------------------------------------
  /** From now on every money effect also posts once to LynkAcc's books (a customer is one party per currency there). */
  link(books: LiveBooks): void { this.books = books; this.base = books.gl.entity.currency; }
  get linked(): boolean { return !!this.books; }
  /** LynkAcc's books when linked (for a part of LynkInv that posts its own fact once, such as a card surcharge). */
  linkedBooks(): LiveBooks | null { return this.books; }

  // ---- customers ---------------------------------------------------------------------------------------------------------------
  addCustomer(o: { name: string; currency: string; terms?: string; limit?: number | null; channels?: string[]; lang?: string; owner?: string; address?: string }): IvRes {
    if (!o.name.trim()) return { ok: false, why: "iv_why_name" };
    if (INV_DECIMALS[o.currency] === undefined) return { ok: false, why: "gl_why_currency" };
    const terms = o.terms ?? IR.terms.default;
    if (!(terms in IR.terms.library)) return { ok: false, why: "iv_why_terms" };
    if (o.limit != null && (!ivWhole(o.limit) || o.limit < 0)) return { ok: false, why: "iv_why_amount" };
    const id = `C${this.customers.length + 1}`;
    this.customers.push({ id, name: o.name.trim(), currency: o.currency, terms, limit: o.limit ?? null, channels: [...(o.channels ?? [])], lang: o.lang ?? "en", owner: o.owner ?? "", ...(o.address?.trim() ? { address: o.address.trim() } : {}) });
    return { ok: true, id };
  }

  /** What is kept about a customer, changed; every part is checked before any of it is kept. */
  changeCustomer(id: string, o: Partial<Pick<IvCustomer, "name" | "terms" | "channels" | "lang" | "address" | "goods" | "off_bp" | "taxNo" | "quiet" | "people" | "early">>): IvRes {
    const c = this.customer(id); if (!c) return { ok: false, why: "iv_why_customer" };
    if (o.name !== undefined && !o.name.trim()) return { ok: false, why: "iv_why_name" }; if (o.terms !== undefined && !(o.terms in IR.terms.library)) return { ok: false, why: "iv_why_terms" };
    if (o.off_bp !== undefined && (!ivWhole(o.off_bp) || o.off_bp < 0 || o.off_bp >= 10000)) return { ok: false, why: "ivd_why_off" };
    if (o.early && (o.early.bp || o.early.days) && (!ivWhole(o.early.bp) || o.early.bp <= 0 || o.early.bp >= 10000 || !ivWhole(o.early.days) || o.early.days < 1 || o.early.days > 365)) return { ok: false, why: "ivc_why_early" };
    if (o.people?.some((x) => x.phone && !/^\+?[\d\s().-]{6,24}$/.test(x.phone))) return { ok: false, why: "gw_why_bad_phone" };
    if (o.people?.some((x) => !x.name.trim() || (x.gets && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email)))) return { ok: false, why: "ivc_why_people" };
    const { early, ...rest } = o; Object.assign(c, rest); if (early) { if (early.bp) c.early = early; else delete c.early; } return { ok: true, id };
  }
  /** Where a customer's next invoices go. */
  setAddress(id: string, address: string): IvRes { const c = this.customer(id), a = address.trim().replace(/\s+/g, " "); if (!c) return { ok: false, why: "iv_why_customer" }; if (!a) return { ok: false, why: "ipl_why_address" }; c.address = a; this.newAddress = this.newAddress.filter((x) => x.customer !== id); return { ok: true, id }; }
  /** Addresses in a street that has a new name: each waits until a person says yes (MAP, automation map-address-draft). */
  newAddress: { customer: string; was: string; now: string }[] = [];
  streetRenamed(was: string, now: string): IvRes {
    const a = was.trim().replace(/\s+/g, " "), b = now.trim().replace(/\s+/g, " "); if (!a || !b || a.toLowerCase() === b.toLowerCase()) return { ok: false, why: "ipl_why_street" }; let n = 0;
    const find = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{M}\\p{N}])`, "giu");
    for (const c of this.customers) { const next = c.address?.replace(find, () => b); if (!next || next === c.address) continue; this.newAddress = this.newAddress.filter((x) => x.customer !== c.id); this.newAddress.push({ customer: c.id, was: c.address!, now: next }); n++; }
    return n ? { ok: true, id: String(n) } : { ok: false, why: "ipl_why_none" };
  }
  /** Yes: the next invoice carries the new address. No: the old one stays. An issued invoice changes in neither case. */
  takeAddress(id: string, yes: boolean): IvRes { const d = this.newAddress.find((x) => x.customer === id); if (!d) return { ok: false, why: "iv_why_state" }; this.newAddress = this.newAddress.filter((x) => x !== d); if (yes) this.customer(id)!.address = d.now; return { ok: true, id }; }

  // ---- invoices that come from sales orders (ERP-03 rerun) -------------------------------------------------------------------
  /** An invoice LynkInv's order engine (ts/src/saleslive.ts) has already issued and posted once to LynkAcc: kept here too, so it is
   *  chased, planned, disputed, paid and credited like any other invoice. Nothing posts again; its number is the one already given. */
  adoptSales(o: { no: string; customer: string; day: string; due: string; order: string; lines: { text: string; qty: number; net: number; tax: number }[]; net: number; tax: number; total: number }, by: string): IvRes {
    if (this.byNo.has(o.no)) return { ok: false, why: "iv_why_twice" };
    if (!ivDayOk(o.day) || !ivDayOk(o.due) || !ivWhole(o.total) || o.total !== o.net + o.tax) return { ok: false, why: "iv_why_lines" };
    let c = this.customers.find((x) => x.party === o.customer && x.currency === this.base);
    if (!c) { const r = this.addCustomer({ name: o.customer, currency: this.base }); if (!r.ok) return r; c = this.customer(r.id!)!; c.party = o.customer; }
    const lines: IvLine[] = o.lines.map((l) => ({ text: l.text, qty: l.qty, unit: l.qty ? Math.round((l.net * 1000) / l.qty) : l.net, tax_bp: l.net ? Math.round((l.tax * 10000) / l.net) : 0 }));
    const i: Invoice = { id: this.pid("INV"), no: o.no, kind: "invoice", customer: c.id, currency: this.base, rate: null, source: "one_off", ref: o.order, lines, net: o.net, tax: o.tax, total: o.total,
      base: { net: o.net, tax: o.tax, total: o.total }, state: "issued", issued: o.day, due: o.due, term: c.terms, preparedBy: by, approvedBy: null,
      paid: 0, credited: 0, writtenOff: 0, baseDone: 0, of: null, reason: "", reminders: [], promise: null, disputed: false, plan: null, created: o.day };
    this.invoices.push(i); this.byId.set(i.id, i); this.byNo.set(o.no, i);
    this.say(c, o.no, "issued");
    return { ok: true, id: o.no };
  }
  /** A credit note the order engine has already posted (a return): it lowers what is open on its invoice here too. */
  adoptCredit(o: { no: string; invoice: string; day: string; net: number; tax: number; reason: string }, by: string): IvRes {
    const i = this.inv(o.invoice), amount = o.net + o.tax;
    if (!i || !i.no || this.byNo.has(o.no)) return { ok: false, why: "iv_why_state" };
    if (!ivWhole(amount) || amount <= 0 || amount > i.total) return { ok: false, why: "of_credit_too_much" };
    const now = Math.min(amount, this.open(i)), back = amount - now;       // what was already paid becomes the customer's credit balance
    if (now) this.baseSettle(i, now);
    const note: Invoice = { ...i, id: this.pid("INV"), no: o.no, kind: "credit_note", lines: [{ text: o.reason, qty: -1000, unit: o.net, tax_bp: 0 }], net: -o.net, tax: -o.tax, total: -amount,
      base: { net: -o.net, tax: -o.tax, total: -amount }, state: "issued", issued: o.day, due: o.day, paid: 0, credited: 0, writtenOff: 0, baseDone: 0, of: i.no, reason: o.reason, reminders: [], plan: null, created: o.day, preparedBy: by, approvedBy: null, promise: null, disputed: false };
    delete note.more; this.invoices.push(note); this.byId.set(note.id, note); this.byNo.set(o.no, note);
    if (now) { i.credited += now; this.settle(i, "credit"); } if (back) this.credit.set(this.key(i.customer, i.currency), this.creditOf(i.customer, i.currency) + back);
    this.say(this.customer(i.customer)!, o.no, "credit_note");
    return { ok: true, id: o.no };
  }
  /** The customer kept for a payer of sales orders (whose books party is the payer's name). */
  customerFor = (payer: string): IvCustomer | undefined => this.customers.find((x) => x.party === payer && x.currency === this.base);

  // ---- invoices ----------------------------------------------------------------------------------------------------------------
  /** Works every line once and keeps its net and tax on it. */
  private calc(lines: IvLine[], more?: IvMore): { net: number; tax: number; total: number } {
    let net = 0, tax = 0;
    for (const l of lines) { const x = ivLine(l, more); l.net = x.net; l.tax = x.tax; net += x.net; tax += x.tax; }
    return { net, tax, total: net + tax };
  }
  /** Why what goes beside the lines cannot be kept, or null. */
  private moreWhy(m: IvMore | undefined, term: string): string | null {
    if (!m) return null;
    if (m.date !== undefined && (!ivDayOk(m.date) || m.date > this.today())) return "ivd_why_date";
    if (m.due !== undefined && (!ivDayOk(m.due) || m.due < (m.date ?? this.today()))) return "ivd_why_due";
    void term;
    return m.off_bp !== undefined && (!ivWhole(m.off_bp) || m.off_bp < 0 || m.off_bp >= 10000) ? "ivd_why_off" : null;
  }
  /** A draft in the customer's currency; a foreign currency needs its rate (whole numbers num/den to the base) and its source. */
  draft(o: { customer: string; lines: IvLine[]; source?: IvSource; ref?: string; rate?: Rate | null; term?: string; currency?: string; more?: IvMore }, by: string, was?: Invoice): IvRes {
    const c = this.customer(o.customer);
    if (!c) return { ok: false, why: "iv_why_customer" };
    const cur = o.currency ?? c.currency, source = o.source ?? "one_off";
    if (!IV_SOURCES.includes(source)) return { ok: false, why: "iv_why_source" };
    if (!o.lines.length || o.lines.some((l) => !l.text.trim() || !ivWhole(l.qty) || !ivWhole(l.unit) || !ivWhole(l.tax_bp) || l.qty === 0 || l.tax_bp < 0 || (l.off_bp !== undefined && (!ivWhole(l.off_bp) || l.off_bp < 0 || l.off_bp >= 10000)))) return { ok: false, why: "iv_why_lines" };
    const rate = cur === this.base ? null : o.rate ?? null;
    if (cur !== this.base && (!rate || !ivWhole(rate.num) || !ivWhole(rate.den) || rate.num <= 0 || rate.den <= 0 || !rate.source.trim())) return { ok: false, why: "iv_why_rate" };
    const why = this.moreWhy(o.more, o.term ?? c.terms); if (why) return { ok: false, why };
    const lines = o.lines.map((l) => ({ ...l, text: l.text.trim() })), t = this.calc(lines, o.more);
    if (t.total <= 0) return { ok: false, why: "iv_why_lines" };
    const i: Invoice = { id: was?.id ?? this.pid("INV"), no: null, kind: "invoice", customer: c.id, currency: cur, rate, source, ref: (o.ref ?? "").trim(), lines,
      ...t, base: { net: 0, tax: 0, total: 0 }, state: "draft", issued: null, due: null, term: o.term ?? c.terms, preparedBy: by, approvedBy: null,
      paid: 0, credited: 0, writtenOff: 0, baseDone: 0, of: null, reason: "", reminders: [], promise: null, disputed: false, plan: null, created: was?.created ?? this.today(), ...(o.more ? { more: structuredClone(o.more) } : {}) };
    i.base = rate ? { net: toBase(t.net, rate.num, rate.den), tax: toBase(t.tax, rate.num, rate.den), total: 0 } : { net: t.net, tax: t.tax, total: 0 };
    i.base.total = i.base.net + i.base.tax;
    if (was) this.invoices[this.invoices.indexOf(was)] = i; else this.invoices.push(i);
    this.byId.set(i.id, i);
    return { ok: true, id: i.id };
  }
  /** A draft changed: it keeps its place, and whoever said yes to it before must say yes again. */
  change(id: string, o: Parameters<LiveInvoices["draft"]>[0], by: string): IvRes {
    const i = this.inv(id);
    return !i || i.state !== "draft" ? { ok: false, why: "iv_why_state" } : this.draft(o, by, i);
  }
  /** A draft that goes out by itself on a later day. Where a second person must say yes, that is asked now, so nothing waits on the day. */
  sendLater(id: string, day: string, by: string): IvRes {
    const i = this.inv(id);
    if (!i || i.state !== "draft") return { ok: false, why: "iv_why_state" };
    if (!ivDayOk(day) || day <= this.today()) return { ok: false, why: "ivd_why_later" };
    i.sendOn = day; void by;
    if (!i.approvedBy && needsApproval(IR, i.base.total, this.approvalOver)) { i.state = invMove(IR, "draft", "submit")!; return { ok: true, id: "awaiting_approval" }; }
    return { ok: true, id };
  }
  /** Not by itself after all: it stays a draft. */
  notLater(id: string): IvRes { const i = this.inv(id); if (!i?.sendOn || i.no) return { ok: false, why: "iv_why_state" }; delete i.sendOn; return { ok: true, id }; }
  /** Sends every draft whose day has come, once. What cannot go says why and stays. */
  sendPlanned(day = this.today()): { sent: string[]; held: { id: string; why: string }[] } {
    const out = { sent: [] as string[], held: [] as { id: string; why: string }[] };
    for (const i of this.invoices.filter((x) => x.sendOn && x.sendOn <= day && x.state === "draft")) {
      const r = this.issue(i.id, i.preparedBy);
      if (r.ok && i.no) { out.sent.push(i.no); delete i.sendOn; } else out.held.push({ id: i.id, why: r.why ?? "of_waits_for_approval" });
    }
    return out;
  }
  /** Drops a draft (it never had a number). */
  dropDraft(id: string): IvRes {
    const i = this.inv(id);
    if (!i || i.state !== "draft") return { ok: false, why: "iv_why_state" };
    this.invoices = this.invoices.filter((x) => x !== i); this.byId.delete(i.id);
    return { ok: true, id };
  }
  /** Issues a draft (or sends it for approval when it is above the owner's amount); it gets its number only now. */
  issue(id: string, by: string): IvRes {
    const i = this.inv(id);
    if (!i || i.state !== "draft") return { ok: false, why: "iv_why_state" };
    if (!i.approvedBy && needsApproval(IR, i.base.total, this.approvalOver)) { i.state = invMove(IR, "draft", "submit")!; return { ok: true, id: "awaiting_approval" }; }
    return this.doIssue(i, by);
  }
  approve(id: string, by: string): IvRes {
    const i = this.inv(id);
    if (!i || i.state !== "awaiting_approval") return { ok: false, why: "iv_why_state" };
    if (by === i.preparedBy) return { ok: false, why: "iv_why_own" };
    if (!["owner", "manager"].includes(this.role(by))) return { ok: false, why: "iv_why_role" };
    i.approvedBy = by;
    if (i.sendOn && i.sendOn > this.today()) { i.state = "draft"; return { ok: true, id: "later" }; }   // said yes to now, sent on its day
    return this.doIssue(i, by);
  }
  private doIssue(i: Invoice, by: string): IvRes {
    const day = i.more?.date ?? this.today(), due = i.more?.due ?? dueDate(IR, day, i.term), c = this.customer(i.customer)!;
    const income = i.source === "contract" && this.contracts ? this.contracts.billingLines(i.ref, i.base.net) : [["4000", i.base.net] as [string, number]];
    if (typeof income === "string") return { ok: false, why: income };
    const no = this.nextNumber("INV");
    if (this.books) {
      const r = this.books.invoiceFromSales({ date: day, customer: this.party(c, i.currency), due, no, income, taxes: this.taxAccounts(i, i.base.tax), by });
      if (!r.ok) { this.giveBack("INV", no); return { ok: false, why: r.why ?? "iv_why_state" }; }
    }
    if (i.source === "contract" && this.contracts) this.contracts.billed(i.ref, no, day, i.base.net);
    i.no = no; i.issued = day; if (c.address) i.address = c.address; i.due = due; i.look = structuredClone(this.look); i.state = "issued"; this.byNo.set(no, i);
    this.say(c, no, "issued");
    this.useCredit(c, i.currency, day, by);                                          // a credit balance in that currency is used at once
    return { ok: true, id: no };
  }
  /** An invoice's tax in the base currency on the accounts its tax codes name (2100 where none is named), together exactly the amount. */
  private taxAccounts(i: Invoice, amount: number): [string, number][] {
    if (!amount) return [];
    const by = new Map<string, number>();
    for (const l of i.lines) { const each = ivLine(l, i.more).each; (l.taxes ?? [{ name: "", bp: l.tax_bp } as IvTax]).forEach((t, k) => { const a = t.account && this.books?.isAccount(t.account) ? t.account : "2100"; by.set(a, (by.get(a) ?? 0) + (each[k] ?? 0)); }); }
    const all = [...by.values()].reduce((s, n) => s + n, 0), rows = [...by].filter(([, n]) => n > 0); if (!all || !rows.length) return [["2100", amount]];
    let left = amount; return rows.map(([a, n], k) => { const x = k === rows.length - 1 ? left : Math.min(left, mulDiv(amount, n, all)); left -= x; return [a, x] as [string, number]; }).filter(([, n]) => n > 0);
  }
  /** A credit note against an issued invoice, never more than is open on it, with a reason; it has its own series (CN). */
  creditNote(invNo: string, amount: number, reason: string, by: string): IvRes {
    const i = this.inv(invNo);
    if (!i || !i.no || !OPEN.includes(i.state)) return { ok: false, why: "iv_why_state" };
    if (!ivWhole(amount) || amount <= 0 || amount > this.open(i)) return { ok: false, why: "of_credit_too_much" };
    if (!reason.trim()) return { ok: false, why: "ct_why_reason" };
    const day = this.today(), c = this.customer(i.customer)!, cn = this.nextNumber("CN");
    const tax = i.total ? Math.round((amount * i.tax) / i.total) : 0, net = amount - tax;
    const baseAll = this.baseSettle(i, amount), baseTax = Math.min(this.baseOf(i, tax), baseAll), baseNet = baseAll - baseTax;
    if (this.books) {
      const r = this.books.creditNoteFromSales({ date: day, customer: this.party(c, i.currency), invoice: i.no, income: [["4000", baseNet]], taxes: this.taxAccounts(i, baseTax), reason, ref: cn, by });
      if (!r.ok) { this.giveBack("CN", cn); i.baseDone -= baseAll; return { ok: false, why: r.why ?? "iv_why_state" }; }
    }
    const note: Invoice = { ...i, id: this.pid("INV"), no: cn, kind: "credit_note", lines: [{ text: reason.trim(), qty: -1000, unit: net, tax_bp: 0 }], net: -net, tax: -tax, total: -amount,
      base: { net: -baseNet, tax: -baseTax, total: -(baseNet + baseTax) }, state: "issued", issued: day, due: day, paid: 0, credited: 0, writtenOff: 0, baseDone: 0, of: i.no, reason: reason.trim(), reminders: [], plan: null, created: day, preparedBy: by, approvedBy: null, promise: null, disputed: false };
    delete note.more; this.invoices.push(note); this.byId.set(note.id, note); this.byNo.set(cn, note);
    i.credited += amount; this.settle(i, "credit");
    this.say(c, cn, "credit_note");
    return { ok: true, id: cn };
  }
  private settle(i: Invoice, how: "pay" | "credit" | "write_off"): void {
    if (this.open(i) > 0) { if (how === "pay" && i.state !== "overdue" && i.state !== "disputed") i.state = "part_paid"; return; }
    i.state = how === "write_off" ? "written_off" : how === "credit" && i.paid === 0 ? "credited" : "paid";
  }

  // ---- getting paid ------------------------------------------------------------------------------------------------------------
  /** A payment from a customer: cash counts at once, any other way waits for the provider's confirmation. */
  receive(o: { customer: string; currency: string; amount: number; way: IvWay; ref: string; invoices?: string[] }, by: string): IvRes {
    const c = this.customer(o.customer);
    if (!c) return { ok: false, why: "iv_why_customer" };
    if (!ivWhole(o.amount) || o.amount <= 0) return { ok: false, why: "iv_why_amount" };
    if (INV_DECIMALS[o.currency] === undefined) return { ok: false, why: "gl_why_currency" };
    if ((o.invoices ?? []).some((n) => { const i = this.inv(n); return !i || i.customer !== c.id || i.currency !== o.currency; })) return { ok: false, why: "iv_why_state" };
    const r: Receipt = { id: this.pid("RCP"), customer: c.id, currency: o.currency, amount: o.amount, way: o.way, date: this.today(), ref: o.ref.trim(), state: "sent", alloc: [], unapplied: 0, named: [...(o.invoices ?? [])] };
    this.receipts.push(r);
    if (o.way === "cash") return this.confirmReceipt(r.id, true, by);
    return { ok: true, id: r.id };
  }
  /** What an invoice comes to when it is paid early, and until which day; null when nothing was offered. */
  early(i: Invoice): { off: number; pay: number; until: string } | null { const e = i.more?.early; if (!e || !i.issued) return null; const off = mulDiv(i.total, e.bp, 10000); return { off, pay: i.total - off, until: ivAddDays(i.issued, e.days) }; }
  /** Paid in time and in full but for the discount: a credit note takes off what is left, with its tax, once. */
  private paidEarly(i: Invoice, day: string, by: string): void { const e = this.early(i); if (e && day <= e.until && this.open(i) === e.off && e.off > 0 && OPEN.includes(i.state)) this.creditNote(i.no!, e.off, `-${i.more!.early!.bp / 100}% · ${e.until}`, by); }
  /** The provider's answer on a payment (the cloud writes it; the sandbox here). Only then is the money used. */
  confirmReceipt(id: string, yes: boolean, by: string, arrived?: number): IvRes {
    const r = this.receipts.find((x) => x.id === id);
    if (!r || r.state !== "sent") return { ok: false, why: "iv_why_state" };
    if (!yes) { r.state = "failed"; return { ok: true, id }; }
    if (arrived !== undefined && (r.currency === this.base || !ivWhole(arrived) || arrived <= 0)) return { ok: false, why: "iv_why_amount" };
    const c = this.customer(r.customer)!, open: OpenInv[] = this.invoices.filter((i) => i.kind === "invoice" && i.customer === c.id && i.currency === r.currency && OPEN.includes(i.state) && this.open(i) > 0)
      .map((i) => ({ id: i.no!, outstanding: this.open(i), due: i.due! }));
    const used = applyPayment(r.amount, open, r.named.length ? r.named : null);
    r.state = "confirmed"; r.alloc = used.used.map((u) => ({ inv: u.id, amount: u.amount })); r.unapplied = used.credit_balance;
    const bases = used.used.map((u) => { const i = this.inv(u.id)!, b = this.baseSettle(i, u.amount); i.paid += u.amount; this.settle(i, "pay"); return b; });
    if (r.unapplied) this.credit.set(this.key(c.id, r.currency), this.creditOf(c.id, r.currency) + r.unapplied);
    if (this.books) {
      used.used.forEach((u, n) => { this.books!.received({ date: r.date, amount: bases[n]!, way: r.way, ref: r.ref || r.id, by, customer: this.party(c, r.currency), invoices: [u.id] }); });
      if (r.unapplied) this.books.received({ date: r.date, amount: this.receiptBase(r.currency, r.unapplied), way: r.way, ref: r.ref || r.id, by, customer: this.party(c, r.currency) });
    }
    for (const u of used.used) this.paidEarly(this.inv(u.id)!, r.date, by);
    if (arrived !== undefined) { r.arrived = arrived; r.fx = arrived - bases.reduce((a, b) => a + b, 0) - (r.unapplied ? this.receiptBase(r.currency, r.unapplied) : 0); if (r.fx && this.books) this.books.exchangeDifference({ date: r.date, amount: r.fx, way: r.way, ref: r.ref || r.id, by }); }
    this.say(c, null, "receipt");
    return { ok: true, id };
  }
  /** Money held on account in a foreign currency is kept in the base at the latest rate used for that customer and currency. */
  private receiptBase(cur: string, n: number): number {
    if (cur === this.base) return n;
    const last = [...this.invoices].reverse().find((i) => i.currency === cur && i.rate);
    return last ? toBase(n, last.rate!.num, last.rate!.den) : n;
  }
  /** Uses a customer's credit balance on their open invoices in that currency, oldest first. */
  useCredit(c: IvCustomer, cur: string, day: string, by: string): number {
    const bal = this.creditOf(c.id, cur);
    if (bal <= 0) return 0;
    const open = this.invoices.filter((i) => i.kind === "invoice" && i.customer === c.id && i.currency === cur && OPEN.includes(i.state) && this.open(i) > 0).map((i) => ({ id: i.no!, outstanding: this.open(i), due: i.due! }));
    const used = applyPayment(bal, open), n = bal - used.credit_balance;
    if (!n) return 0;
    for (const u of used.used) { const i = this.inv(u.id)!; this.baseSettle(i, u.amount); i.paid += u.amount; this.settle(i, "pay"); }
    this.credit.set(this.key(c.id, cur), used.credit_balance);
    if (this.books) this.books.applyCredit(this.party(c, cur), { date: day, by });
    return n;
  }
  /** Gives a credit balance back through the provider; it counts only when the provider confirms. */
  refund(customer: string, cur: string, amount: number, way: IvWay): IvRes {
    const c = this.customer(customer);
    if (!c) return { ok: false, why: "iv_why_customer" };
    const waiting = this.refunds.filter((x) => x.customer === customer && x.currency === cur && x.state === "sent").reduce((s, x) => s + x.amount, 0);
    if (!ivWhole(amount) || amount <= 0 || amount > this.creditOf(customer, cur) - waiting) return { ok: false, why: "iv_why_more_than_credit" };
    const f: Refund = { id: `RF-${this.refunds.length + 1}`, customer, currency: cur, amount, date: this.today(), way, state: "sent" };
    this.refunds.push(f);
    return { ok: true, id: f.id };
  }
  confirmRefund(id: string, yes: boolean, by: string): IvRes {
    const f = this.refunds.find((x) => x.id === id);
    if (!f || f.state !== "sent") return { ok: false, why: "iv_why_state" };
    f.state = yes ? "confirmed" : "failed";
    if (yes) {
      this.credit.set(this.key(f.customer, f.currency), this.creditOf(f.customer, f.currency) - f.amount);
      const c = this.customer(f.customer)!;
      if (this.books) this.books.refundCredit({ date: f.date, customer: this.party(c, f.currency), amount: this.receiptBase(f.currency, f.amount), way: f.way, ref: f.id, by });
      this.say(c, null, "refund");
    }
    return { ok: true, id };
  }
  /** A write-off of what is left on an overdue or disputed invoice: prepared by one person, approved by another. */
  prepareWriteOff(invNo: string, by: string): IvRes {
    const i = this.inv(invNo);
    if (!i || !["overdue", "disputed"].includes(i.state)) return { ok: false, why: "iv_why_state" };
    if (this.writeOffs.some((w) => w.inv === invNo && w.state === "waiting")) return { ok: false, why: "iv_why_twice" };
    const w: WriteOff = { id: `WO-${this.writeOffs.length + 1}`, inv: invNo, amount: this.open(i), by, date: this.today(), state: "waiting", approvedBy: null };
    this.writeOffs.push(w);
    return { ok: true, id: w.id };
  }
  approveWriteOff(id: string, by: string): IvRes {
    const w = this.writeOffs.find((x) => x.id === id);
    if (!w || w.state !== "waiting") return { ok: false, why: "iv_why_state" };
    if (by === w.by) return { ok: false, why: "iv_why_own" };
    if (!["owner", "manager"].includes(this.role(by))) return { ok: false, why: "iv_why_role" };
    const i = this.inv(w.inv)!, c = this.customer(i.customer)!;
    if (this.books) {
      const p = this.books.prepareAdjustment("bad_debt", { date: w.date, amount: i.base.total - i.baseDone, customer: this.party(c, i.currency), by: w.by });
      if (!p.ok) return { ok: false, why: p.why ?? "iv_why_state" };
      const a = this.books.approvePending(p.id!, by);
      if (!a.ok) return { ok: false, why: a.why ?? "iv_why_state" };
    }
    this.baseSettle(i, w.amount); w.state = "approved"; w.approvedBy = by; i.writtenOff += w.amount; this.settle(i, "write_off");
    return { ok: true, id };
  }
  promise(invNo: string, day: string): IvRes {
    const i = this.inv(invNo);
    if (!i || !OPEN.includes(i.state) || !ivDayOk(day) || day < this.today()) return { ok: false, why: "iv_why_date" };
    i.promise = day; this.say(this.customer(i.customer)!, invNo, "promise");
    return { ok: true, id: invNo };
  }
  /** Marks an invoice disputed (reminders stop) or settled again. Linked to LynkAcc, the disputed amount is held there too, out of
   *  the expected credit loss matrix and assessed on its own, so the dispute is recorded once and seen in both. */
  dispute(invNo: string, on: boolean, reason = "", by = ""): IvRes {
    const i = this.inv(invNo);
    if (!i || !OPEN.includes(i.state)) return { ok: false, why: "iv_why_state" };
    if (this.books && on !== i.disputed) {
      const c = this.customer(i.customer)!, party = this.party(c, i.currency);
      if (on) { const r = this.books.dispute({ customer: party, invoice: i.no!, amount: i.base.total - i.baseDone, reason: reason.trim() || "LynkInv", note: "", by }); if (!r.ok) return { ok: false, why: r.why ?? "iv_why_state" }; }
      else { const d = this.books.disputes.find((x) => x.state === "open" && x.party === party && this.books!.findItem("1100", party, i.no!)?.item === x.item); if (d) this.books.resolveDispute(d.id, "resolved", by); }
    }
    i.disputed = on;
    if (on) i.state = "disputed"; else if (i.state === "disputed") i.state = i.paid ? "part_paid" : "issued";
    return { ok: true, id: invNo };
  }
  /** A payment plan: what is open split exactly into instalments with dates; each is reminded on its own. */
  plan(invNo: string, count: number, start: string): IvRes {
    const i = this.inv(invNo);
    if (!i || !OPEN.includes(i.state)) return { ok: false, why: "iv_why_state" };
    if (!ivDayOk(start)) return { ok: false, why: "iv_why_date" };
    const parts = instalments(IR, this.open(i), count, start);
    if (!parts.length) return { ok: false, why: "iv_why_count" };
    i.plan = parts; this.say(this.customer(i.customer)!, invNo, "plan");
    return { ok: true, id: invNo };
  }
  /** The date the next reminder counts from: the first instalment not yet covered, or the due date. */
  private dueFor(i: Invoice): string {
    if (!i.plan) return i.due!;
    let paid = i.paid + i.credited;
    for (const p of i.plan) { if (paid < p.amount) return p.date; paid -= p.amount; }
    return i.plan[i.plan.length - 1]!.date;
  }

  /** The days for reminders: the register's own until the business sets others. */
  reminders: InvoicesRegister = IR;
  setReminders(o: { before: number; friendly: number; firm: number; final: number }): IvRes {
    const a = [o.friendly, o.firm, o.final]; if (![o.before, ...a].every((n) => ivWhole(n) && n >= 0 && n <= 365) || !(o.friendly < o.firm && o.firm < o.final)) return { ok: false, why: "ivc_why_days" };
    this.reminders = { ...IR, reminders: { ...IR.reminders, before_due_days: o.before, steps: [{ step: "friendly", after_due_days: o.friendly }, { step: "firm", after_due_days: o.firm }, { step: "final", after_due_days: o.final }] } }; return { ok: true };
  }
  // ---- the daily run: due dates, reminders, subscriptions -------------------------------------------------------------------------
  /** Marks invoices overdue and sends the reminder each one has reached (once per step, only on an agreed channel). */
  tick(day = this.today()): { overdue: number; reminders: number } {
    let overdue = 0, reminders = 0;
    for (const i of this.invoices) {
      if (i.kind !== "invoice" || !OPEN.includes(i.state) || this.open(i) <= 0) continue;
      const due = this.dueFor(i);
      if (day > due && invMove(IR, i.state, "due")) { i.state = "overdue"; overdue++; }
      const c = this.customer(i.customer)!;
      if (!c.channels.length || c.quiet || i.quiet) continue;
      // with a plan, each instalment is reminded on its own: steps already sent for an earlier instalment count again
      const sent = i.plan ? i.reminders.filter((s) => s.endsWith(`@${due}`)).map((s) => s.split("@")[0]!) : i.reminders;
      const step = reminderDue(this.reminders, due, day, sent, i.promise, i.disputed);
      if (step) { i.reminders.push(i.plan ? `${step}@${due}` : step); this.say(c, i.no, "reminder_" + step); reminders++; }
    }
    return { overdue, reminders };
  }
  addSubscription(o: { customer: string; text: string; price: number; tax_bp: number; start: string; every?: IvEvery; more?: IvLine[]; times?: number; ends?: string; off?: { bp: number; times: number } }): IvRes {
    if (!this.customer(o.customer) || !ivWhole(o.price) || o.price <= 0 || !ivDayOk(o.start) || !o.text.trim()) return { ok: false, why: "iv_why_lines" };
    if (o.every && (!["day", "week", "month"].includes(o.every.unit) || !ivWhole(o.every.n) || o.every.n < 1 || o.every.n > 366)) return { ok: false, why: "ivc_why_every" };
    if (o.times !== undefined && (!ivWhole(o.times) || o.times < 1) || o.ends !== undefined && (!ivDayOk(o.ends) || o.ends <= o.start)) return { ok: false, why: "ivc_why_ends" };
    if (o.off && (!ivWhole(o.off.bp) || o.off.bp < 1 || o.off.bp > 10000 || !ivWhole(o.off.times) || o.off.times < 1)) return { ok: false, why: "ivd_why_off" };
    const s: Subscription = { id: `S${this.subs.length + 1}`, customer: o.customer, text: o.text.trim(), price: o.price, tax_bp: o.tax_bp, start: o.start, next: o.start, state: "active", ends: o.ends ?? null, billed: [], ...(o.every ? { every: o.every } : {}), ...(o.more?.length ? { more: o.more } : {}), ...(o.times ? { times: o.times } : {}), ...(o.off ? { off: o.off } : {}) };
    this.subs.push(s);
    return { ok: true, id: s.id };
  }
  /** The lines of the next period: each item, with the discount of the first few times on each. */
  private subLines(s: Subscription): IvLine[] { const off = s.off && s.billed.length < s.off.times ? s.off.bp : 0; return [{ text: `${s.text} ${s.next}`, qty: 1000, unit: s.price, tax_bp: s.tax_bp }, ...(s.more ?? []).map((l) => ({ ...l }))].map((l) => (off ? { ...l, off_bp: off } : l)); }
  private subNext(s: Subscription): string { if (!s.every) return ivNextMonth(s.next); let k = 1; while (ivStep(s.start, k, s.every) <= s.next) k++; return ivStep(s.start, k, s.every); }
  private subEnd(s: Subscription): void { if ((s.times && s.billed.length >= s.times) || (s.ends && s.next >= s.ends)) s.state = "ended"; }
  /** Bills every active subscription whose period has started, once per period (running it twice changes nothing). */
  runSubscriptions(by: string, day = this.today(), rate?: Rate): string[] {
    const out: string[] = [];
    for (const s of this.subs.filter((x) => x.state === "active")) {
      while (s.next <= day && s.state === "active") {
        const c = this.customer(s.customer)!, free = s.off?.bp === 10000 && s.billed.length < s.off.times, r = free ? null : this.draft({ customer: c.id, lines: this.subLines(s), source: "subscription", ref: `${s.id}@${s.next}`, ...(rate ? { rate } : {}) }, by);
        if (r === null || r.ok) { if (r) out.push(this.issue(r.id!, by).id ?? ""); } else break;
        s.billed.push(s.next); s.next = this.subNext(s); this.subEnd(s);
      }
    }
    return out;
  }
  /** A plan change in the middle of a period: the days left at the new price less the old, charged (an invoice) or given back (a credit note on the period's invoice). */
  changePlan(id: string, price: number, by: string, rate?: Rate): IvRes {
    const s = this.subs.find((x) => x.id === id);
    if (!s || s.state !== "active" || !s.billed.length || s.off || !ivWhole(price) || price <= 0 || price === s.price) return { ok: false, why: "iv_why_state" };
    const from = s.billed[s.billed.length - 1]!, period = dayNumber(s.next) - dayNumber(from), left = dayNumber(s.next) - dayNumber(this.today());
    const diff = prorate(s.price, price, period, left), was = s.price; s.price = price;
    if (diff === 0) return { ok: true, id: "" };
    if (diff > 0) {
      const r = this.draft({ customer: s.customer, lines: [{ text: `${s.text}: ${left}/${period}`, qty: 1000, unit: diff, tax_bp: s.tax_bp }], source: "subscription", ref: `${s.id} change`, ...(rate ? { rate } : {}) }, by);
      return r.ok ? this.issue(r.id!, by) : r;
    }
    const last = this.invoices.find((i) => i.kind === "invoice" && i.ref === `${s.id}@${from}`)!, back = -diff + Math.round((-diff * s.tax_bp) / 10000);
    void was;
    return this.creditNote(last.no!, Math.min(back, this.open(last)), `${s.text}: ${left}/${period}`, by);
  }
  pause(id: string, on: boolean): IvRes {
    const s = this.subs.find((x) => x.id === id);
    if (!s || !["active", "paused"].includes(s.state)) return { ok: false, why: "iv_why_state" };
    s.state = on ? "paused" : "active";
    if (!on) { while (s.next < this.today()) s.next = this.subNext(s); this.subEnd(s); }           // a paused period is never billed afterwards
    return { ok: true, id };
  }
  cancel(id: string): IvRes { const s = this.subs.find((x) => x.id === id); if (!s || s.state === "cancelled") return { ok: false, why: "iv_why_state" }; s.state = "cancelled"; return { ok: true, id }; }
  /** A meter reading for billing by use (whole thousandths). */
  meter(customer: string, qty: number, day = this.today()): IvRes {
    if (!this.customer(customer) || !ivWhole(qty) || qty <= 0) return { ok: false, why: "iv_why_amount" };
    this.meters.push({ customer, day, qty }); return { ok: true, id: customer };
  }
  /** Bills use between two days (both included) by the bands and mode given; a period is billed once. */
  billUsage(customer: string, from: string, to: string, bands: Band[], mode: string, tax_bp: number, by: string, rate?: Rate): IvRes {
    const ref = `use ${from}..${to}`;
    if (this.invoices.some((i) => i.customer === customer && i.source === "usage" && i.ref === ref)) return { ok: false, why: "iv_why_twice" };
    const qty = this.meters.filter((m) => m.customer === customer && m.day >= from && m.day <= to).reduce((s, m) => s + m.qty, 0), amount = usage(qty, bands, mode);
    if (!amount) return { ok: false, why: "iv_why_nothing" };
    const r = this.draft({ customer, lines: [{ text: ref, qty: 1000, unit: amount, tax_bp }], source: "usage", ref, ...(rate ? { rate } : {}) }, by);
    return r.ok ? this.issue(r.id!, by) : r;
  }
  /** Milestones: a total split by shares in basis points; each stage is billed when it is done, once. */
  milestones(customer: string, project: string, total: number, sharesBp: number[]): IvRes {
    try { const parts = stages(total, sharesBp); this.stagePlans.set(`${customer}|${project}`, parts.map((amount) => ({ amount, billed: null }))); return { ok: true, id: project }; }
    catch { return { ok: false, why: "iv_why_shares" }; }
  }
  stagePlans = new Map<string, { amount: number; billed: string | null }[]>();
  billStage(customer: string, project: string, n: number, tax_bp: number, by: string, rate?: Rate): IvRes {
    const p = this.stagePlans.get(`${customer}|${project}`)?.[n - 1];
    if (!p) return { ok: false, why: "iv_why_state" };
    if (p.billed) return { ok: false, why: "iv_why_twice" };
    const r = this.draft({ customer, lines: [{ text: `${project} ${n}`, qty: 1000, unit: p.amount, tax_bp }], source: "milestone", ref: `${project}#${n}`, ...(rate ? { rate } : {}) }, by);
    if (!r.ok) return r;
    const iss = this.issue(r.id!, by);
    if (iss.ok) p.billed = iss.id ?? r.id!;
    return iss;
  }

  // ---- what is owed ------------------------------------------------------------------------------------------------------------
  /** Ageing of what is open, in one currency, on a day (register buckets). */
  ageing(cur: string, day = this.today()): Record<string, number> {
    const items = this.invoices.filter((i) => i.kind === "invoice" && i.currency === cur && OPEN.includes(i.state) && this.open(i) > 0).map((i) => ({ id: i.no!, outstanding: this.open(i), due: this.dueFor(i) }));
    return ageing(IR, items, day).totals;
  }
  /** The same buckets for one customer only (the customer portal and the customer's record). */
  ageingFor(customer: string, cur: string, day = this.today()): Record<string, number> {
    const items = this.invoices.filter((i) => i.kind === "invoice" && i.customer === customer && i.currency === cur && OPEN.includes(i.state) && this.open(i) > 0).map((i) => ({ id: i.no!, outstanding: this.open(i), due: this.dueFor(i) }));
    return ageing(IR, items, day).totals;
  }
  /** A statement of account: every invoice, credit note, confirmed payment and refund in one currency, with the running balance. */
  statement(customer: string, cur: string, from: string, to: string): { opening: number; rows: { day: string; what: string; ref: string; amount: number; balance: number }[]; closing: number } {
    const moves: { day: string; what: string; ref: string; amount: number }[] = [];
    for (const i of this.invoices) if (i.customer === customer && i.currency === cur && i.no) moves.push({ day: i.issued!, what: i.kind, ref: i.no, amount: i.total });
    for (const r of this.receipts) if (r.customer === customer && r.currency === cur && r.state === "confirmed") moves.push({ day: r.date, what: "receipt", ref: r.ref || r.id, amount: -r.amount });
    for (const f of this.refunds) if (f.customer === customer && f.currency === cur && f.state === "confirmed") moves.push({ day: f.date, what: "refund", ref: f.id, amount: f.amount });
    for (const w of this.writeOffs) { const i = this.inv(w.inv)!; if (w.state === "approved" && i.customer === customer && i.currency === cur) moves.push({ day: w.date, what: "write_off", ref: w.inv, amount: -w.amount }); }
    moves.sort((a, b) => a.day.localeCompare(b.day));
    const opening = moves.filter((m) => m.day < from).reduce((s, m) => s + m.amount, 0);
    let bal = opening;
    const rows = moves.filter((m) => m.day >= from && m.day <= to).map((m) => { bal += m.amount; return { ...m, balance: bal }; });
    return { opening, rows, closing: bal };
  }
  /** The collection queue: open overdue invoices, most days late first and then the largest, each with its customer's owner. */
  queue(day = this.today()): { no: string; customer: string; owner: string; open: number; currency: string; days: number; disputed: boolean; promise: string | null }[] {
    return this.invoices.filter((i) => i.kind === "invoice" && OPEN.includes(i.state) && this.open(i) > 0 && day > this.dueFor(i))
      .map((i) => ({ no: i.no!, customer: i.customer, owner: this.customer(i.customer)!.owner, open: this.open(i), currency: i.currency, days: dayNumber(day) - dayNumber(this.dueFor(i)), disputed: i.disputed, promise: i.promise }))
      .sort((a, b) => b.days - a.days || b.open - a.open || a.no.localeCompare(b.no));
  }
  /** What is still open for a customer in one currency (in that currency). */
  owed(customer: string, cur: string): number { return this.invoices.filter((i) => i.kind === "invoice" && i.customer === customer && i.currency === cur && OPEN.includes(i.state)).reduce((s, i) => s + this.open(i), 0); }
  /** The same in the base currency, at each invoice's own rate (what LynkAcc holds once linked). */
  owedBase(customer: string, cur: string): number {
    return this.invoices.filter((i) => i.kind === "invoice" && i.customer === customer && i.currency === cur && OPEN.includes(i.state)).reduce((s, i) => s + i.base.total - i.baseDone, 0);
  }
  /** A copy for LynkCRM and LynkAcc pages: frozen, read here and never changed there. */
  statusFor(customer: string): readonly { readonly no: string; readonly currency: string; readonly total: number; readonly open: number; readonly state: string; readonly due: string }[] {
    return Object.freeze(this.invoices.filter((i) => i.customer === customer && i.kind === "invoice" && i.no).map((i) => Object.freeze({ no: i.no!, currency: i.currency, total: i.total, open: this.open(i), state: i.state, due: i.due! })));
  }
  /** Numbers issued in a series, in order (the numbering check: no gap and no repeat). */
  numbers(series: string): string[] { const tail = (n: string): number => Number(/\d+$/.exec(n)?.[0] ?? 0); return this.invoices.filter((i) => i.no && (series === "CN") === (i.kind === "credit_note")).map((i) => i.no!).sort((a, b) => tail(a) - tail(b)); }
}

