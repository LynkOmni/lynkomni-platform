/** LynkInv's order to cash (enterprise step 3; catalog/requirements.v1.json SD-001, SD-002, AR-001; rules in catalog/o2c.v1.json;
 *  Johnny's task ERP-03). Quotes with kept versions and discount approvals, sales orders checked against credit, stock held in
 *  LynkStock, deliveries, invoices for what was delivered (posted once to LynkAcc with tax from LynkAcc's tax engine), and returns
 *  with credit notes for no more than was invoiced. Every document names the one before it, so a quote can be followed to the
 *  ledger. LynkCRM reads these through its customer page and never writes them. Money is whole minor units, quantities whole
 *  thousandths, discounts basis points. Printed numbers run per series (Q, SO, DN, INV, RMA, CN). */
import { O2C } from "./o2c.generated.js";
import { mulDiv } from "./books.js";
import type { LiveBooks } from "./acclive.js";
import type { LiveStock } from "./stocklive.js";
import type { TaxBook, TaxedLine, Party } from "./taxlive.js";

export interface SalesPerson { id: string; role: string }
export interface Res { ok: boolean; why?: string; id?: string }
export interface Profile { name: string; limit: number; terms: number; billTo: string; shipTo: string; payer: string; hold: boolean; country: string; business: boolean; taxNumber: string }
export interface PriceItem { sku: string; price: number; taxCode: string; goods: boolean; wh: string }
export interface QLine { sku: string; qty: number; price: number; discBp: number }
export interface Quote { no: string; version: number; customer: string; lines: QLine[]; orderDiscBp: number; state: typeof O2C.quote.states[number]; by: string; approvals: string[]; prev: string | null; day: string; validUntil: string; order: string | null }
export interface OLine extends QLine { holdId: string; delivered: number; invoiced: number }
export interface Order { no: string; quote: string | null; customer: string; lines: OLine[]; orderDiscBp: number; state: typeof O2C.order.states[number]; by: string; day: string; holdWhy: string[]; release: { who: string; why: string } | null }
export interface Delivery { no: string; order: string; day: string; lines: { line: number; qty: number; cost: number }[] }
export interface InvLine { line: number; sku: string; qty: number; net: number; parts: TaxedLine[]; delivery: string }
export interface Invoice { no: string; order: string; customer: string; day: string; due: string; lines: InvLine[]; net: number; tax: number; total: number; entry: string }
export interface Return { no: string; invoice: string; day: string; lines: { line: number; qty: number; condition: "good" | "damaged"; reason: string }[]; credit: string; net: number; tax: number }
export interface TrailStep { kind: "quote" | "order" | "delivery" | "invoice" | "return" | "credit_note"; no: string; from: string | null; day: string; who: string }

const dayAdd = (d: string, n: number): string => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const soWholeQty = (q: number): boolean => Number.isInteger(q) && q > 0;
/** The combined effect of a line discount and an order discount, in basis points (1 - (1 - a)(1 - b)). */
export const combinedBp = (a: number, b: number): number => a + b - mulDiv(a, b, 10000);
/** How many different approvers a discount needs, by the register's levels. */
export function approvalsFor(discBp: number): number { for (const l of O2C.discounts.levels) if (discBp <= l.up_to_bp) return l.approvals; return 2; }

export class LiveSales {
  profiles: Profile[] = []; prices: PriceItem[] = []; quotes: Quote[] = []; orders: Order[] = []; deliveries: Delivery[] = [];
  invoices: Invoice[] = []; returns: Return[] = []; trail: TrailStep[] = [];
  seller: Party = { country: "", business: true };
  private series: Record<string, number> = { Q: 1000, SO: 1000, DN: 1000, INV: 1000, RMA: 1000, CN: 1000 };
  constructor(public people: readonly SalesPerson[], private books: LiveBooks, private stock: LiveStock, private tax: TaxBook, private today: () => string) {}
  private next(s: string): string { this.series[s] = (this.series[s] ?? 1000) + 1; return `${s}-${this.series[s]}`; }
  private role = (who: string): string => this.people.find((p) => p.id === who)?.role ?? "";
  private note(kind: TrailStep["kind"], no: string, from: string | null, who: string): void { this.trail.push({ kind, no, from, day: this.today(), who }); }

  // ---- customers and prices (SD-001, AR-001) ---------------------------------------------------------------------------------
  setProfile(p: Partial<Profile> & { name: string }): Res {
    const name = p.name.trim();
    if (!name) return { ok: false, why: "so_why_customer" };
    if (p.limit !== undefined && (!Number.isInteger(p.limit) || p.limit < 0)) return { ok: false, why: "so_why_amount" };
    if (p.terms !== undefined && (!Number.isInteger(p.terms) || p.terms < 0 || p.terms > 365)) return { ok: false, why: "so_why_terms" };
    if (p.country !== undefined && p.country !== "" && !/^[A-Z]{2}$/.test(p.country)) return { ok: false, why: "so_why_country" };
    const old = this.profile(name);
    const next: Profile = { limit: 0, terms: 30, billTo: name, shipTo: name, payer: name, hold: false, country: this.seller.country, business: true, taxNumber: "", ...old, ...p, ...{ name } };
    this.profiles = [...this.profiles.filter((x) => x.name !== name), next];
    return { ok: true, id: name };
  }
  profile = (name: string): Profile | undefined => this.profiles.find((p) => p.name === name.trim());
  setPrice(p: PriceItem): Res {
    if (!this.stock.items.some((i) => i.sku === p.sku)) return { ok: false, why: "st_why_sku" };
    if (!Number.isInteger(p.price) || p.price < 0) return { ok: false, why: "so_why_amount" };
    if (!this.tax.code(p.taxCode)) return { ok: false, why: "tx_why_code" };
    this.prices = [...this.prices.filter((x) => x.sku !== p.sku), p];
    return { ok: true, id: p.sku };
  }
  price = (sku: string): PriceItem | undefined => this.prices.find((p) => p.sku === sku);

  // ---- money on a line ------------------------------------------------------------------------------------------------------
  lineNet(l: QLine, orderDiscBp: number): number {
    const gross = mulDiv(l.qty, l.price, 1000), afterLine = gross - mulDiv(gross, l.discBp, 10000);
    return afterLine - mulDiv(afterLine, orderDiscBp, 10000);
  }
  deepest = (q: { lines: readonly QLine[]; orderDiscBp: number }): number => Math.max(0, ...q.lines.map((l) => combinedBp(l.discBp, q.orderDiscBp)));
  quoteNet = (q: Quote): number => q.lines.reduce((s, l) => s + this.lineNet(l, q.orderDiscBp), 0);
  private linesProblem(lines: readonly QLine[], orderDiscBp: number): string | null {
    if (!lines.length) return "so_why_lines";
    for (const l of lines) {
      if (!this.price(l.sku)) return "so_why_price";
      if (!soWholeQty(l.qty) || !Number.isInteger(l.price) || l.price < 0) return "so_why_qty";
      if (!Number.isInteger(l.discBp) || l.discBp < 0 || l.discBp > 10000) return "so_why_discount";
    }
    return Number.isInteger(orderDiscBp) && orderDiscBp >= 0 && orderDiscBp <= 10000 ? null : "so_why_discount";
  }

  // ---- quotes (SD-002) -------------------------------------------------------------------------------------------------------
  quote(o: { customer: string; lines: { sku: string; qty: number; price?: number; discBp?: number }[]; orderDiscBp?: number; by: string }): Res {
    if (!this.profile(o.customer)) return { ok: false, why: "so_why_customer" };
    const lines = o.lines.map((l) => ({ sku: l.sku, qty: l.qty, price: l.price ?? this.price(l.sku)?.price ?? -1, discBp: l.discBp ?? 0 }));
    const why = this.linesProblem(lines, o.orderDiscBp ?? 0);
    if (why) return { ok: false, why };
    const no = this.next("Q"), day = this.today();
    this.quotes.push({ no, version: 1, customer: o.customer.trim(), lines, orderDiscBp: o.orderDiscBp ?? 0, state: "draft", by: o.by, approvals: [], prev: null, day, validUntil: dayAdd(day, O2C.quote.valid_days), order: null });
    this.note("quote", no, null, o.by);
    return { ok: true, id: no };
  }
  q = (no: string): Quote | undefined => this.quotes.find((x) => x.no === no);
  private move(q: Quote, to: Quote["state"]): boolean { if (!(O2C.quote.moves[q.state] as readonly string[]).includes(to)) return false; q.state = to; return true; }
  needs = (q: Quote): number => approvalsFor(this.deepest(q));
  /** Sends a quote for approval, or straight to issued when its discount needs none. */
  submit(no: string): Res {
    const q = this.q(no);
    if (!q || q.state !== "draft") return { ok: false, why: "so_why_state" };
    return this.move(q, this.needs(q) ? "in_review" : "issued") ? { ok: true, id: no } : { ok: false, why: "so_why_state" };
  }
  /** One approval. Never the person who asked, never the same person twice, only the roles the level names. */
  approve(no: string, who: string): Res {
    const q = this.q(no);
    if (!q || q.state !== "in_review") return { ok: false, why: "so_why_state" };
    if (who === q.by) return { ok: false, why: "so_why_own" };
    if (q.approvals.includes(who)) return { ok: false, why: "so_why_twice" };
    const level = O2C.discounts.levels.find((l) => this.deepest(q) <= l.up_to_bp);
    if (!((level && "roles" in level ? level.roles : []) as readonly string[]).includes(this.role(who))) return { ok: false, why: "so_why_role" };
    q.approvals.push(who);
    if (q.approvals.length >= this.needs(q)) this.move(q, "approved");
    return { ok: true, id: no };
  }
  issue(no: string): Res {
    const q = this.q(no);
    if (!q || (q.state !== "approved" && !(q.state === "draft" && !this.needs(q)))) return { ok: false, why: q && q.state === "in_review" ? "so_why_not_approved" : "so_why_state" };
    return this.move(q, "issued") ? { ok: true, id: no } : { ok: false, why: "so_why_state" };
  }
  /** A change makes a new version (approval starts again); the old one is kept, marked revised. */
  revise(no: string, change: { lines?: QLine[]; orderDiscBp?: number }, by: string): Res {
    const q = this.q(no);
    if (!q || !this.move(q, "revised")) return { ok: false, why: "so_why_state" };
    const lines = change.lines ?? q.lines, disc = change.orderDiscBp ?? q.orderDiscBp, why = this.linesProblem(lines, disc);
    if (why) { q.state = this.quotes.find((x) => x.prev === q.no) ? "revised" : "issued"; return { ok: false, why }; }
    const nv: Quote = { ...q, no: `${q.no.split("/")[0]}/${q.version + 1}`, version: q.version + 1, lines: lines.map((l) => ({ ...l })), orderDiscBp: disc, state: "draft", by, approvals: [], prev: q.no, day: this.today(), validUntil: dayAdd(this.today(), O2C.quote.valid_days) };
    this.quotes.push(nv); this.note("quote", nv.no, q.no, by);
    return { ok: true, id: nv.no };
  }
  respond(no: string, answer: "accepted" | "rejected" | "viewed"): Res {
    const q = this.q(no);
    if (!q) return { ok: false, why: "so_why_state" };
    if (answer === "accepted" && this.today() > q.validUntil) { this.move(q, "expired"); return { ok: false, why: "so_why_expired" }; }
    return this.move(q, answer) ? { ok: true, id: no } : { ok: false, why: "so_why_state" };
  }

  // ---- sales orders, credit and stock (SD-002, SD-003, AR-001) ------------------------------------------------------------------
  /** Exposure: what the payer owes in LynkAcc plus confirmed orders not yet invoiced (with their tax). */
  exposure(customer: string): number {
    const p = this.profile(customer)?.payer ?? customer;
    const open = this.orders.filter((o) => this.profile(o.customer)?.payer === p && o.state !== "cancelled").reduce((s, o) => s + this.uninvoicedValue(o), 0);
    return this.books.owedBy(p) + open;
  }
  private uninvoicedValue(o: Order): number {
    return o.lines.reduce((s, l) => { const left = l.qty - l.invoiced; if (left <= 0) return s; const net = this.lineNet({ ...l, qty: left }, o.orderDiscBp); return s + net + this.taxOf(o.customer, l.sku, net); }, 0);
  }
  private taxOf(customer: string, sku: string, net: number): number { const parts = this.taxParts(customer, sku, net, this.today()); return parts ? parts.reduce((s, x) => s + x.tax, 0) : 0; }
  private taxParts(customer: string, sku: string, net: number, day: string): TaxedLine[] | null {
    const pr = this.price(sku), c = this.profile(customer);
    if (!pr || !c) return null;
    const code = this.tax.determine(pr.taxCode, this.seller, { country: c.country, business: c.business, taxNumber: c.taxNumber }, pr.goods);
    const r = this.tax.line(net, [code], day, "exclusive");
    return r.why ? null : r.parts;
  }
  /** Why an order would go on credit hold now (empty when it can go ahead). */
  creditChecks(customer: string, adding: number): string[] {
    const c = this.profile(customer);
    if (!c) return ["manual_hold"];
    const out: string[] = [];
    if (c.limit > 0 && this.exposure(customer) + adding > c.limit) out.push("limit");
    const late = this.books.openItems("customers", this.today()).items.some((it) => it.party === c.payer && it.late > O2C.credit.overdue_days);
    if (late) out.push("overdue");
    if (c.hold) out.push("manual_hold");
    return out;
  }
  /** One accepted quote makes exactly one order. */
  convert(quoteNo: string, by: string): Res {
    const q = this.q(quoteNo);
    if (!q || q.state !== "accepted" || q.order) return { ok: false, why: q?.order ? "so_why_twice" : "so_why_state" };
    const r = this.order({ customer: q.customer, lines: q.lines, orderDiscBp: q.orderDiscBp, by, quote: q.no });
    if (r.ok) { q.order = r.id!; this.move(q, "converted"); }
    return r;
  }
  /** Confirms an order: holds stock (shortages wait as backorders) and checks credit. */
  order(o: { customer: string; lines: QLine[]; orderDiscBp?: number; by: string; quote?: string }): Res {
    if (!this.profile(o.customer)) return { ok: false, why: "so_why_customer" };
    const why = this.linesProblem(o.lines, o.orderDiscBp ?? 0);
    if (why) return { ok: false, why };
    const no = this.next("SO"), disc = o.orderDiscBp ?? 0;
    const value = o.lines.reduce((s, l) => { const n = this.lineNet(l, disc); return s + n + this.taxOf(o.customer, l.sku, n); }, 0);
    const holdWhy = this.creditChecks(o.customer, value);
    const lines: OLine[] = o.lines.map((l) => { const h = this.stock.hold({ ref: no, sku: l.sku, wh: this.price(l.sku)!.wh, qty: l.qty }); return { ...l, holdId: h.id ?? "", delivered: 0, invoiced: 0 }; });
    this.orders.push({ no, quote: o.quote ?? null, customer: o.customer.trim(), lines, orderDiscBp: disc, state: holdWhy.length ? "credit_hold" : "confirmed", by: o.by, day: this.today(), holdWhy, release: null });
    this.note("order", no, o.quote ?? null, o.by);
    return { ok: true, id: no };
  }
  so = (no: string): Order | undefined => this.orders.find((x) => x.no === no);
  /** Releases a credit hold: an owner or manager who did not enter the order, with a reason. */
  releaseHold(no: string, who: string, why: string): Res {
    const o = this.so(no);
    if (!o || o.state !== "credit_hold") return { ok: false, why: "so_why_state" };
    if (who === o.by) return { ok: false, why: "so_why_own" };
    if (!["owner", "manager"].includes(this.role(who))) return { ok: false, why: "so_why_role" };
    if (!why.trim()) return { ok: false, why: "so_why_reason" };
    o.release = { who, why: why.trim() }; o.state = "released";
    return { ok: true, id: no };
  }
  cancel(no: string): Res {
    const o = this.so(no);
    if (!o || o.lines.some((l) => l.delivered > 0)) return { ok: false, why: "so_why_state" };
    for (const l of o.lines) this.stock.release(l.holdId);
    o.state = "cancelled"; return { ok: true, id: no };
  }
  backorders = (o: Order): number => o.lines.reduce((s, l) => { const h = this.stock.holds.find((x) => x.id === l.holdId); return s + (h ? this.stock.backorder(h) : 0); }, 0);

  // ---- delivery (SD-003) ----------------------------------------------------------------------------------------------------
  /** Delivers what is held on the named lines (all held units when qty is left out); posts the cost once. */
  deliver(no: string, by: string, pick?: { line: number; qty: number }[]): Res {
    const o = this.so(no);
    if (!o || !["confirmed", "released", "partly_delivered", "delivered", "partly_invoiced"].includes(o.state)) return { ok: false, why: o?.state === "credit_hold" ? "so_why_on_hold" : "so_why_state" };
    const want = pick ?? o.lines.map((l, i) => ({ line: i, qty: this.stock.holds.find((h) => h.id === l.holdId)?.held ?? 0 })).filter((x) => x.qty > 0);
    if (!want.length) return { ok: false, why: "so_why_nothing_held" };
    const dn = this.next("DN"), lines: Delivery["lines"] = [];
    for (const w of want) {
      const l = o.lines[w.line];
      if (!l) return { ok: false, why: "so_why_line" };
      const r = this.stock.deliver({ holdId: l.holdId, qty: w.qty, ref: dn, day: this.today() });
      if (!r.ok) return { ok: false, why: r.why ?? "so_why_state" };
      l.delivered += w.qty; lines.push({ line: w.line, qty: w.qty, cost: r.cost ?? 0 });
    }
    const cost = lines.reduce((s, x) => s + x.cost, 0);
    if (cost) this.books.stockCost({ date: this.today(), ref: dn, amount: cost, by });
    this.deliveries.push({ no: dn, order: no, day: this.today(), lines });
    o.state = o.lines.every((l) => l.delivered >= l.qty) ? "delivered" : "partly_delivered";
    this.note("delivery", dn, no, by);
    return { ok: true, id: dn };
  }

  // ---- invoicing (AR-002 one-off part; posts to LynkAcc once) --------------------------------------------------------------
  /** Invoices every unit delivered and not yet invoiced on an order. */
  invoice(no: string, by: string): Res {
    const o = this.so(no), c = o ? this.profile(o.customer) : undefined;
    if (!o || !c) return { ok: false, why: "so_why_state" };
    const day = this.today(), lines: InvLine[] = [];
    o.lines.forEach((l, i) => {
      const qty = l.delivered - l.invoiced;
      if (qty <= 0) return;
      const net = this.lineNet({ ...l, qty }, o.orderDiscBp), parts = this.taxParts(o.customer, l.sku, net, day) ?? [];
      const dn = [...this.deliveries].reverse().find((d) => d.order === no && d.lines.some((x) => x.line === i))?.no ?? "";
      lines.push({ line: i, sku: l.sku, qty, net, parts, delivery: dn });
    });
    if (!lines.length) return { ok: false, why: "so_why_nothing_delivered" };
    if (lines.some((l) => !l.parts.length)) return { ok: false, why: "tx_why_no_rate" };
    const inv = this.next("INV"), net = lines.reduce((s, l) => s + l.net, 0);
    const taxes = new Map<string, number>();
    for (const l of lines) for (const p of l.parts) if (p.tax) taxes.set(p.account, (taxes.get(p.account) ?? 0) + p.tax);
    const tax = [...taxes.values()].reduce((s, n) => s + n, 0), due = dayAdd(day, c.terms);
    const r = this.books.invoiceFromSales({ date: day, customer: c.payer, due, no: inv, income: [["4000", net]], taxes: [...taxes.entries()], by });
    if (!r.ok) { this.series["INV"]!--; return { ok: false, why: r.why ?? "so_why_state" }; }
    for (const l of lines) o.lines[l.line]!.invoiced += l.qty;
    this.invoices.push({ no: inv, order: no, customer: o.customer, day, due, lines, net, tax, total: net + tax, entry: r.id ?? "" });
    o.state = o.lines.every((l) => l.invoiced >= l.qty) ? "invoiced" : "partly_invoiced";
    this.note("invoice", inv, no, by);
    return { ok: true, id: inv };
  }
  inv = (no: string): Invoice | undefined => this.invoices.find((x) => x.no === no);
  returnedQty = (invNo: string, line: number): number => this.returns.filter((r) => r.invoice === invNo).reduce((s, r) => s + r.lines.filter((x) => x.line === line).reduce((t, x) => t + x.qty, 0), 0);

  // ---- returns and credit notes (SD-003, AR-003) ----------------------------------------------------------------------------
  /** Goods back on an invoice: stock back (good condition at the cost it left at), and a credit note with the invoice's own prices
   *  and tax codes, for no more than was invoiced less earlier returns. */
  returnGoods(invNo: string, lines: { line: number; qty: number; condition: "good" | "damaged"; reason: string }[], by: string): Res {
    const iv = this.inv(invNo), o = iv ? this.so(iv.order) : undefined;
    if (!iv || !o) return { ok: false, why: "so_why_state" };
    if (!lines.length || lines.some((x) => !(O2C.returns.reasons as readonly string[]).includes(x.reason))) return { ok: false, why: "so_why_reason" };
    for (const x of lines) {
      const il = iv.lines.find((l) => l.line === x.line);
      if (!il || !soWholeQty(x.qty) || x.qty > il.qty - this.returnedQty(invNo, x.line)) return { ok: false, why: "so_why_more_than_invoiced" };
    }
    const rma = this.next("RMA"), cn = this.next("CN"), day = this.today();
    let net = 0; const taxes = new Map<string, number>(); let cost = 0;
    for (const x of lines) {
      const il = iv.lines.find((l) => l.line === x.line)!, part = mulDiv(il.net, x.qty, il.qty);
      net += part;
      for (const p of il.parts) if (p.tax) taxes.set(p.account, (taxes.get(p.account) ?? 0) + mulDiv(p.tax, x.qty, il.qty));
      const ol = o.lines[x.line]!, pr = this.price(ol.sku)!, unit = this.stock.deliveredUnitCost(il.delivery, ol.sku) ?? this.stock.avgCost(ol.sku, pr.wh);
      const back = this.stock.returnIn({ sku: ol.sku, wh: pr.wh, qty: x.qty, unitCost: unit, condition: x.condition, ref: `${rma}:${x.line}`, day });
      cost += back.cost ?? 0;
    }
    const tax = [...taxes.values()].reduce((s, n) => s + n, 0);
    const r = this.books.creditNoteFromSales({ date: day, customer: this.profile(iv.customer)!.payer, invoice: invNo, income: [["4000", net]], taxes: [...taxes.entries()], reason: lines[0]!.reason, ref: cn, by });
    if (!r.ok) return { ok: false, why: r.why ?? "so_why_state" };
    if (cost) this.books.stockCost({ date: day, ref: rma, amount: -cost, by });
    this.returns.push({ no: rma, invoice: invNo, day, lines, credit: cn, net, tax });
    this.note("return", rma, invNo, by); this.note("credit_note", cn, rma, by);
    return { ok: true, id: cn };
  }

  // ---- the one trail -------------------------------------------------------------------------------------------------------
  /** Every document from a quote (or an order) down to the ledger, in order, each with the one before it. */
  chain(start: string): TrailStep[] {
    const out: TrailStep[] = [], seen = new Set<string>(), queue = [start];
    while (queue.length) {
      const no = queue.shift()!;
      if (seen.has(no)) continue; seen.add(no);
      const s = this.trail.find((t) => t.no === no); if (s) out.push(s);
      for (const t of this.trail) if (t.from === no) queue.push(t.no);
      const q = this.q(no); if (q?.order) queue.push(q.order);
    }
    return out;
  }
}
