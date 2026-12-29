/** LynkInv's order to cash (enterprise step 3; catalog/requirements.v1.json SD-001, SD-002, AR-001; rules in catalog/o2c.v1.json;
 *  Johnny's task ERP-03). Quotes with kept versions and discount approvals, sales orders checked against credit, stock held in
 *  LynkStock, deliveries, invoices for what was delivered (posted once to LynkAcc with tax from LynkAcc's tax engine), and returns
 *  with credit notes for no more than was invoiced. Every document names the one before it, so a quote can be followed to the
 *  ledger. LynkCRM reads these through its customer page and never writes them. Money is whole minor units, quantities whole
 *  thousandths, discounts basis points. Printed numbers run per series (Q, SO, DN, INV, RMA, CN). */
import type { SaverDoor } from "./saverdoor.js";
import { O2C } from "./o2c.generated.js";
import { mulDiv } from "./books.js";
import type { LiveBooks } from "./acclive.js";
import type { LiveStock, Trace } from "./stocklive.js";
import type { TaxBook, TaxedLine, Party } from "./taxlive.js";
import type { LiveCPQ } from "./cpqlive.js";
import type { LiveSign, SignLevel } from "./signlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export interface SalesPerson { id: string; role: string }
export interface Res { ok: boolean; why?: string; id?: string }
export interface Profile { name: string; limit: number; terms: number; billTo: string; shipTo: string; payer: string; hold: boolean; country: string; business: boolean; taxNumber: string }
export interface PriceItem { sku: string; price: number; taxCode: string; goods: boolean; wh: string }
export interface QLine { sku: string; qty: number; price: number; discBp: number; bundle?: string; book?: string; /** The promotion the line was given on its day (SD-002): kept on the line with its name. */ promo?: { id: string; name: string; offBp: number };
  /** What the seller's own LynkSaver rule took off this line (off of its list price), in place of every other discount. */ saver?: { off: number; of: number; count: number; percent: number; rule: unknown; cost?: number } }
/** A promotion (catalog/o2c.v1.json promotions): a percentage off one item or every item ("*") from a minimum quantity between two days. */
export interface Promotion { id: string; name: string; sku: string; minQty: number; offBp: number; from: string; to: string; by: string; ended: string | null }
export interface Quote { no: string; version: number; customer: string; lines: QLine[]; orderDiscBp: number; state: typeof O2C.quote.states[number]; by: string; approvals: string[]; prev: string | null; day: string; validUntil: string; order: string | null; sign?: string | null }
export interface OLine extends QLine { holdId: string; delivered: number; invoiced: number }
export interface Order { no: string; quote: string | null; customer: string; lines: OLine[]; orderDiscBp: number; state: typeof O2C.order.states[number]; by: string; day: string; holdWhy: string[]; release: { who: string; why: string } | null }
export interface Delivery { no: string; order: string; day: string; lines: { line: number; qty: number; cost: number }[] }
export interface InvLine { line: number; sku: string; qty: number; net: number; parts: TaxedLine[]; delivery: string }
export interface Invoice { no: string; order: string; customer: string; day: string; due: string; lines: InvLine[]; net: number; tax: number; total: number; entry: string }
export interface Return { no: string; invoice: string; day: string; lines: { line: number; qty: number; condition: "good" | "damaged"; reason: string }[]; credit: string; net: number; tax: number }
/** What LynkCRM shows of a customer's sales: copies read through LynkInv and LynkAcc, never the records themselves (INT-001). */
export interface SalesStatus { quotes: { no: string; state: string; net: number; signature: string }[]; orders: { no: string; state: string }[]; invoices: { no: string; total: number; open: number; due: string }[] }
export interface TrailStep { kind: "quote" | "order" | "delivery" | "invoice" | "return" | "credit_note"; no: string; from: string | null; day: string; who: string }

const dayAdd = (d: string, n: number): string => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const soWholeQty = (q: number): boolean => Number.isInteger(q) && q > 0;
const soDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
/** The combined effect of a line discount and an order discount, in basis points (1 - (1 - a)(1 - b)). */
export const combinedBp = (a: number, b: number): number => a + b - mulDiv(a, b, 10000);
/** How many different approvers a discount needs, by the register's levels. */
export function approvalsFor(discBp: number): number { for (const l of O2C.discounts.levels) if (discBp <= l.up_to_bp) return l.approvals; return 2; }

export class LiveSales {
  profiles: Profile[] = []; prices: PriceItem[] = []; quotes: Quote[] = []; orders: Order[] = []; deliveries: Delivery[] = [];
  invoices: Invoice[] = []; returns: Return[] = []; trail: TrailStep[] = []; promotions: Promotion[] = [];
  seller: Party = { country: "", business: true };
  /** LynkCRM's configure, price and quote engine and LynkFiles' signing engine, used through their own engines (one engine, many doors). */
  cpq: LiveCPQ | null = null; signer: LiveSign | null = null;
  private series: Record<string, number> = { Q: 1000, SO: 1000, DN: 1000, INV: 1000, RMA: 1000, CN: 1000 };
  constructor(public people: readonly SalesPerson[], private books: LiveBooks, private stock: LiveStock, private tax: TaxBook, private today: () => string) {}
  /** LynkInv's own numbering when it is there (one series for every invoice, whichever way it is made), else this engine's. */
  numbers: { nextNumber(series: string): string; giveBack(series: string, no: string): void } | null = null;
  /** LynkInv's invoice records when it is there: an order's invoice and its return's credit note are kept there too (already posted
   *  here), so LynkInv chases, plans, disputes and takes payment on them like any other invoice. */
  ledger: { adoptSales(o: { no: string; customer: string; day: string; due: string; order: string; lines: { text: string; qty: number; net: number; tax: number }[]; net: number; tax: number; total: number }, by: string): Res;
    adoptCredit(o: { no: string; invoice: string; day: string; net: number; tax: number; reason: string }, by: string): Res } | null = null;
  private next(s: string): string { if (this.numbers && (s === "INV" || s === "CN")) return this.numbers.nextNumber(s); this.series[s] = (this.series[s] ?? 1000) + 1; return `${s}-${this.series[s]}`; }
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

  // ---- promotions (SD-002) ------------------------------------------------------------------------------------------------
  /** Sets a promotion: named, an owner or a manager only, a whole percentage of basis points, real days in order. */
  setPromotion(p: { name: string; sku: string; minQty: number; offBp: number; from: string; to: string }, by: string): Res {
    if (!(O2C.promotions.set_by as readonly string[]).includes(this.role(by))) return { ok: false, why: "so_why_role" };
    if (!p.name.trim()) return { ok: false, why: "so_why_name" };
    if (p.sku !== "*" && !this.price(p.sku)) return { ok: false, why: "so_why_price" };
    if (!Number.isInteger(p.minQty) || p.minQty < 0) return { ok: false, why: "so_why_qty" };
    if (!Number.isInteger(p.offBp) || p.offBp <= 0 || p.offBp >= 10000) return { ok: false, why: "so_why_discount" };
    if (!soDayOk(p.from) || !soDayOk(p.to) || p.to < p.from) return { ok: false, why: "so_why_dates" };
    if (this.promotions.filter((x) => !x.ended).length >= O2C.promotions.max) return { ok: false, why: "so_why_too_many" };
    const id = `PR-${this.promotions.length + 1}`;
    this.promotions.push({ id, name: p.name.trim(), sku: p.sku, minQty: p.minQty, offBp: p.offBp, from: p.from, to: p.to, by, ended: null });
    return { ok: true, id };
  }
  /** Ends a promotion at once; it stays on the lines that were given it and in the list for the trail. */
  endPromotion(id: string, by: string): Res {
    const p = this.promotions.find((x) => x.id === id && !x.ended);
    if (!p) return { ok: false, why: "so_why_state" };
    if (!(O2C.promotions.set_by as readonly string[]).includes(this.role(by))) return { ok: false, why: "so_why_role" };
    p.ended = this.today();
    return { ok: true, id };
  }
  /** The best promotion in force on a day for an item and quantity (the highest percentage; the first set wins a tie). */
  promoFor(sku: string, qty: number, day: string): Promotion | null {
    let best: Promotion | null = null;
    for (const p of this.promotions) {
      if (p.ended !== null && p.ended <= day) continue;
      if ((p.sku !== "*" && p.sku !== sku) || qty < p.minQty || day < p.from || day > p.to) continue;
      if (!best || p.offBp > best.offBp) best = p;
    }
    return best;
  }
  private withPromo(l: QLine, day: string): QLine {
    const p = this.promoFor(l.sku, l.qty, day);
    const { promo: _old, ...rest } = l;
    return p ? { ...rest, promo: { id: p.id, name: p.name, offBp: p.offBp } } : rest;
  }

  /** The seller's own LynkSaver rule on the different items of one order, as a door (ts/src/saverdoor.ts, area lynkstock.orders). */
  saver: SaverDoor | null = null;
  private listOf = (l: QLine): number => mulDiv(l.qty, l.price, 1000);
  /** The whole order at the better of the two: its promotions and discounts, or LynkSaver; never both. */
  private withSaver(lines: readonly QLine[], disc: number): QLine[] {
    const plain = lines.map(({ saver: _old, ...l }): QLine => l), t = this.saver ? plain.map((l) => { const p = this.price(l.sku), unit = p && p.goods !== false ? this.stock.avgCost(l.sku, p.wh) : 0; return { id: l.sku, price: this.listOf(l), ...(unit ? { cost: mulDiv(l.qty, unit, 1000) } : {}) }; }) : [];
    const q = t.length && t.every((x) => x.price > 0) ? this.saver!.today(this.today(), t) : null; if (!q || q.pay >= plain.reduce((s, l) => s + this.lineNet(l, disc), 0)) return plain;
    return plain.map((l, i) => ({ ...l, saver: { off: t[i]!.price - q.lines[i]!, of: t[i]!.price, count: q.count, percent: q.percent, rule: q.rule, ...(t[i]!.cost === undefined ? {} : { cost: t[i]!.cost! }) } }));
  }
  /** The net of the units from `a` to `b` of a line, so that parts of a delivery always add up to the line. */
  private netPart(l: QLine, a: number, b: number, disc: number): number { return l.saver ? this.lineNet({ ...l, qty: b }, disc) - this.lineNet({ ...l, qty: a }, disc) : this.lineNet({ ...l, qty: b - a }, disc); }
  /** With LynkSaver a return is credited what all cost less the price of what is kept, by the rule of that day, shared over what came back. */
  private saverBack(iv: Invoice, o: Order, lines: readonly { line: number; qty: number }[]): Map<number, number> | null {
    const rule = o.lines.find((l) => l.saver)?.saver?.rule; if (!this.saver || !rule) return null;
    const back = (i: number): number => this.invoices.filter((x) => x.order === o.no).reduce((n, x) => n + this.returnedQty(x.no, i), 0), now = (i: number): number => lines.filter((x) => x.line === i).reduce((n, x) => n + x.qty, 0);
    const cost = (left: (l: QLine, i: number) => number): number => this.saver!.under(rule, o.lines.flatMap((l, i) => { const q = left(l, i); return q > 0 ? [{ id: l.sku, price: mulDiv(q, l.price, 1000), ...(l.saver?.cost === undefined ? {} : { cost: mulDiv(l.saver.cost, q, l.qty) }) }] : []; }));
    const had = this.returns.filter((r) => r.invoice === iv.no).reduce((n, r) => n + r.net, 0), all = Math.max(0, Math.min(iv.net - had, cost((l, i) => l.qty - back(i)) - cost((l, i) => l.qty - back(i) - now(i))));
    const each = lines.map((x) => { const il = iv.lines.find((l) => l.line === x.line)!; return mulDiv(il.net, x.qty, il.qty); }), sum = each.reduce((a, b) => a + b, 0), out = new Map<number, number>(); let run = 0, done = 0;
    lines.forEach((x, k) => { run += each[k]!; const upto = sum ? mulDiv(all, run, sum) : 0; out.set(k, upto - done); done = upto; }); return out;
  }

  private paidNos = new Set<string>();
  /** LynkInv (or whoever took the money) says an invoice of an order is paid in full: only now LynkOmni's share counts. */
  paidUp(no: string, cash: boolean): void {
    const iv = this.inv(no), o = iv ? this.so(iv.order) : undefined; if (!iv || !o || !this.saver?.tell || this.paidNos.has(no) || !o.lines.some((l) => l.saver)) return; this.paidNos.add(no); this.tellSaver("paid", iv, o, iv.net - this.returns.filter((r) => r.invoice === no).reduce((n, r) => n + r.net, 0), cash);
  }
  private tellSaver(what: "paid" | "back", iv: Invoice, o: Order, pays: number, cash = false): void {
    const things = iv.lines.flatMap((l) => { const q = l.qty - this.returnedQty(iv.no, l.line), ol = o.lines[l.line]!; return q > 0 ? [{ id: l.sku, price: mulDiv(q, ol.price, 1000), ...(ol.saver?.cost === undefined ? {} : { cost: mulDiv(ol.saver.cost, q, ol.qty) }) }] : []; });
    this.saver!.tell!({ what, ref: iv.no, rest: this.invoices.filter((x) => x.order === o.no && x.no !== iv.no && this.paidNos.has(x.no)).map((x) => x.no), things, pays, saver: true, day: this.today(), cash });
  }

  // ---- money on a line ------------------------------------------------------------------------------------------------------
  /** A line's net: the promotion first, then the line discount, then the order discount, each in whole minor units. */
  lineNet(l: QLine, orderDiscBp: number): number {
    if (l.saver) { const full = mulDiv(l.qty, l.price, 1000); return full - mulDiv(full, l.saver.off, l.saver.of); }
    const list = mulDiv(l.qty, l.price, 1000), gross = list - mulDiv(list, l.promo?.offBp ?? 0, 10000), afterLine = gross - mulDiv(gross, l.discBp, 10000);
    return afterLine - mulDiv(afterLine, orderDiscBp, 10000);
  }
  deepest = (q: { lines: readonly QLine[]; orderDiscBp: number }): number => Math.max(0, ...q.lines.filter((l) => !l.saver).map((l) => combinedBp(l.discBp, q.orderDiscBp)));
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
  quote(o: { customer: string; lines: { sku: string; qty: number; price?: number; discBp?: number; bundle?: string }[]; orderDiscBp?: number; by: string }): Res {
    if (!this.profile(o.customer)) return { ok: false, why: "so_why_customer" };
    let lines: QLine[] = o.lines.map((l) => { const from = this.cpq?.priceFor(o.customer, l.sku, this.today()); return this.withPromo({ sku: l.sku, qty: l.qty, price: l.price ?? from?.price ?? this.price(l.sku)?.price ?? -1, discBp: l.discBp ?? 0, ...(l.bundle ? { bundle: l.bundle } : {}), ...(from?.book ? { book: from.book } : {}) }, this.today()); });
    const why = this.linesProblem(lines, o.orderDiscBp ?? 0);
    if (why) return { ok: false, why };
    lines = this.withSaver(lines, o.orderDiscBp ?? 0);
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
  /** A quote of one or more bundles configured in LynkCRM's engine (each with the optional parts chosen and how many), with any
   *  other lines; a choice that breaks a bundle's rule is refused with that rule. */
  quoteBundles(o: { customer: string; bundles: { id: string; chosen: string[]; count: number }[]; lines?: { sku: string; qty: number; discBp?: number }[]; orderDiscBp?: number; by: string }): Res & { rule?: unknown } {
    if (!this.cpq) return { ok: false, why: "cpq_why_bundle" };
    if (!this.profile(o.customer)) return { ok: false, why: "so_why_customer" };
    const lines: { sku: string; qty: number; price: number; discBp: number; bundle: string }[] = [];
    for (const b of o.bundles) {
      const c = this.cpq.configure(b.id, b.chosen, b.count, o.customer, this.today());
      if (c.why) return { ok: false, why: c.why, ...(c.rule ? { rule: c.rule } : {}) };
      lines.push(...c.lines.map((l) => ({ sku: l.sku, qty: l.qty, price: l.price, discBp: l.discBp, bundle: l.bundle })));
    }
    return this.quote({ customer: o.customer, lines: [...lines, ...(o.lines ?? [])], ...(o.orderDiscBp !== undefined ? { orderDiscBp: o.orderDiscBp } : {}), by: o.by });
  }
  /** The fingerprint of exactly what a quote version says (what a signer signs). */
  quoteHash(q: Quote): string { return shaHex(sha256(shaUtf8(JSON.stringify({ no: q.no, version: q.version, customer: q.customer, lines: q.lines.map((l) => [l.sku, l.qty, l.price, l.discBp]), orderDiscBp: q.orderDiscBp, validUntil: q.validUntil, net: this.quoteNet(q) })))); }
  /** Sends an issued quote to be signed through LynkFiles; the quote is then accepted only when signed in full on this version. */
  sendForSignature(no: string, signers: string[], level: SignLevel, by: string): Res {
    const q = this.q(no);
    if (!this.signer) return { ok: false, why: "sg_why_level" };
    if (!q || !["issued", "viewed"].includes(q.state)) return { ok: false, why: q?.state === "in_review" ? "so_why_not_approved" : "so_why_state" };
    if (q.sign && this.signer.req(q.sign) && !["cancelled", "declined", "expired"].includes(this.signer.state(this.signer.req(q.sign)!))) return { ok: false, why: "so_why_twice" };
    const r = this.signer.request({ doc: q.no, version: q.version, hash: this.quoteHash(q), signers, level, by });
    if (r.ok) q.sign = r.id!;
    return r.ok ? { ok: true, id: r.id! } : { ok: false, why: r.why ?? "sg_why_signers" };
  }
  signState(q: Quote): string { const r = q.sign && this.signer ? this.signer.req(q.sign) : undefined; return r ? this.signer!.state(r) : ""; }
  /** A change makes a new version (approval starts again); the old one is kept, marked revised. */
  revise(no: string, change: { lines?: QLine[]; orderDiscBp?: number }, by: string): Res {
    const q = this.q(no);
    if (!q || !this.move(q, "revised")) return { ok: false, why: "so_why_state" };
    const lines = change.lines ?? q.lines, disc = change.orderDiscBp ?? q.orderDiscBp, why = this.linesProblem(lines, disc);
    if (why) { q.state = this.quotes.find((x) => x.prev === q.no) ? "revised" : "issued"; return { ok: false, why }; }
    if (q.sign && this.signer) this.signer.cancel(q.sign, by);
    const nv: Quote = { ...q, sign: null, no: `${q.no.split("/")[0]}/${q.version + 1}`, version: q.version + 1, lines: this.withSaver(lines.map((l) => (l.promo ? { ...l } : this.withPromo(l, this.today()))), disc), orderDiscBp: disc, state: "draft", by, approvals: [], prev: q.no, day: this.today(), validUntil: dayAdd(this.today(), O2C.quote.valid_days) };
    this.quotes.push(nv); this.note("quote", nv.no, q.no, by);
    return { ok: true, id: nv.no };
  }
  respond(no: string, answer: "accepted" | "rejected" | "viewed"): Res {
    const q = this.q(no);
    if (!q) return { ok: false, why: "so_why_state" };
    if (answer === "accepted" && this.today() > q.validUntil) { this.move(q, "expired"); return { ok: false, why: "so_why_expired" }; }
    if (answer === "accepted" && q.sign && !(this.signer?.complete(q.sign, this.quoteHash(q)))) return { ok: false, why: "so_why_unsigned" };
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
    return o.lines.reduce((s, l) => { const left = l.qty - l.invoiced; if (left <= 0) return s; const net = this.netPart(l, l.invoiced, l.qty, o.orderDiscBp); return s + net + this.taxOf(o.customer, l.sku, net); }, 0);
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
    if (!o.quote) o = { ...o, lines: this.withSaver(o.lines.map((l) => this.withPromo(l, this.today())), o.orderDiscBp ?? 0) };   // a direct order takes promotions on its day
    const no = this.next("SO"), disc = o.orderDiscBp ?? 0;
    const value = o.lines.reduce((s, l) => { const n = this.lineNet(l, disc); return s + n + this.taxOf(o.customer, l.sku, n); }, 0);
    const holdWhy = this.creditChecks(o.customer, value);
    // goods are held in LynkStock; a service is not stock: nothing is held, and it is delivered when it is performed
    const lines: OLine[] = o.lines.map((l) => { const h = this.isGoods(l.sku) ? this.stock.hold({ ref: no, sku: l.sku, wh: this.price(l.sku)!.wh, qty: l.qty, day: this.today() }) : { id: "" }; return { ...l, holdId: h.id ?? "", delivered: 0, invoiced: 0 }; });
    this.orders.push({ no, quote: o.quote ?? null, customer: o.customer.trim(), lines, orderDiscBp: disc, state: holdWhy.length ? "credit_hold" : "confirmed", by: o.by, day: this.today(), holdWhy, release: null });
    this.note("order", no, o.quote ?? null, o.by);
    return { ok: true, id: no };
  }
  so = (no: string): Order | undefined => this.orders.find((x) => x.no === no);
  private isGoods = (sku: string): boolean => this.price(sku)?.goods !== false;
  /** What a line can deliver now: held units for goods, what is left to perform for a service. */
  ready(l: OLine): number { return l.holdId ? this.stock.holds.find((h) => h.id === l.holdId)?.held ?? 0 : Math.max(0, l.qty - l.delivered); }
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
    for (const l of o.lines) if (l.holdId) this.stock.release(l.holdId, this.today());
    o.state = "cancelled"; return { ok: true, id: no };
  }
  backorders = (o: Order): number => o.lines.reduce((s, l) => { const h = l.holdId ? this.stock.holds.find((x) => x.id === l.holdId) : undefined; return s + (h ? this.stock.backorder(h) : 0); }, 0);

  // ---- delivery (SD-003) ----------------------------------------------------------------------------------------------------
  /** Delivers what is held on the named lines (all held units when qty is left out); posts the cost once. */
  deliver(no: string, by: string, pick?: { line: number; qty: number; lot?: string; serials?: string[]; bin?: string }[]): Res {
    const o = this.so(no);
    if (!o || !["confirmed", "released", "partly_delivered", "delivered", "partly_invoiced"].includes(o.state)) return { ok: false, why: o?.state === "credit_hold" ? "so_why_on_hold" : "so_why_state" };
    const want: { line: number; qty: number; lot?: string; serials?: string[]; bin?: string }[] = pick ?? o.lines.map((l, i) => ({ line: i, qty: this.ready(l) })).filter((x) => x.qty > 0);
    if (!want.length) return { ok: false, why: "so_why_nothing_held" };
    // the whole delivery is checked before anything leaves: half a delivery never goes out without its papers
    for (const w of want) { const l = o.lines[w.line]; if (!l) return { ok: false, why: "so_why_line" }; if (!l.holdId && (!soWholeQty(w.qty) || w.qty > this.ready(l))) return { ok: false, why: "so_why_qty" }; }
    if (new Set(want.map((w) => w.line)).size !== want.length) return { ok: false, why: "st_why_twice" };
    const bad = this.stock.deliverProblem(want.filter((w) => o.lines[w.line]!.holdId).map((w) => ({ ...w, holdId: o.lines[w.line]!.holdId })), "", this.today());
    if (bad) return { ok: false, why: bad };
    const dn = this.next("DN"), lines: Delivery["lines"] = [];
    for (const w of want) {
      const l = o.lines[w.line]!;
      const r = l.holdId ? this.stock.deliver({ holdId: l.holdId, qty: w.qty, ref: dn, day: this.today(), ...(w.lot ? { lot: w.lot } : {}), ...(w.serials?.length ? { serials: w.serials } : {}), ...(w.bin ? { bin: w.bin } : {}) }) : { ok: true, cost: 0 };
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
      const net = this.netPart(l, l.invoiced, l.invoiced + qty, o.orderDiscBp), parts = this.taxParts(o.customer, l.sku, net, day) ?? [];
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
    if (!r.ok) { if (this.numbers) this.numbers.giveBack("INV", inv); else this.series["INV"]!--; return { ok: false, why: r.why ?? "so_why_state" }; }
    for (const l of lines) o.lines[l.line]!.invoiced += l.qty;
    this.invoices.push({ no: inv, order: no, customer: o.customer, day, due, lines, net, tax, total: net + tax, entry: r.id ?? "" });
    this.ledger?.adoptSales({ no: inv, customer: c.payer, day, due, order: no, lines: lines.map((l) => ({ text: l.sku, qty: l.qty, net: l.net, tax: l.parts.reduce((s2, p) => s2 + p.tax, 0) })), net, tax, total: net + tax }, by);
    o.state = o.lines.every((l) => l.invoiced >= l.qty) ? "invoiced" : "partly_invoiced";
    this.note("invoice", inv, no, by);
    return { ok: true, id: inv };
  }
  inv = (no: string): Invoice | undefined => this.invoices.find((x) => x.no === no);
  returnedQty = (invNo: string, line: number): number => this.returns.filter((r) => r.invoice === invNo).reduce((s, r) => s + r.lines.filter((x) => x.line === line).reduce((t, x) => t + x.qty, 0), 0);

  // ---- returns and credit notes (SD-003, AR-003) ----------------------------------------------------------------------------
  /** Goods back on an invoice: stock back (good condition at the cost it left at), and a credit note with the invoice's own prices
   *  and tax codes, for no more than was invoiced less earlier returns. */
  returnGoods(invNo: string, lines: { line: number; qty: number; condition: "good" | "damaged"; reason: string; serials?: string[]; lot?: string }[], by: string): Res {
    const iv = this.inv(invNo), o = iv ? this.so(iv.order) : undefined;
    if (!iv || !o) return { ok: false, why: "so_why_state" };
    if (!lines.length || lines.some((x) => !(O2C.returns.reasons as readonly string[]).includes(x.reason))) return { ok: false, why: "so_why_reason" };
    const sum = new Map<number, number>();                                // one line in two conditions counts together
    for (const x of lines) {
      const il = iv.lines.find((l) => l.line === x.line), n = (sum.get(x.line) ?? 0) + x.qty; sum.set(x.line, n);
      if (!il || !soWholeQty(x.qty) || n > il.qty - this.returnedQty(invNo, x.line)) return { ok: false, why: "so_why_more_than_invoiced" };
    }
    // which lots and serials came back: known when only one answer is possible, otherwise they are named (never guessed)
    const came: ({ serials?: string[]; lot?: string; of?: string } | null)[] = [], left = new Map<number, Trace[]>();
    for (const x of lines) {
      const ol = o.lines[x.line]!, track = this.stock.item(ol.sku)?.tracking ?? "none";
      if (!ol.holdId) { came.push(null); continue; }
      const of = ol.holdId;
      if (track === "none") { came.push({ of }); continue; }
      if (!left.has(x.line)) left.set(x.line, this.stock.outWith(ol.holdId));
      const out = left.get(x.line)!.filter((p) => p.qty > 0), named = (x.serials ?? []).map((n) => n.trim()).filter(Boolean);
      if (track === "serial") {
        const all = out.map((p) => p.serial), pick = named.length ? named : all.length * 1000 === x.qty ? all : [];
        if (pick.length * 1000 !== x.qty || new Set(pick).size !== pick.length) return { ok: false, why: "wh_why_serials" };
        if (pick.some((n) => !all.includes(n))) return { ok: false, why: "so_why_not_sent" };
        out.forEach((p) => { if (pick.includes(p.serial)) p.qty = 0; }); came.push({ serials: pick, of });
      } else {
        const lots = [...new Set(out.map((p) => p.lot))], lot = (x.lot ?? "").trim() || (lots.length === 1 ? lots[0]! : "");
        if (!lot) return { ok: false, why: "wh_why_lot" };
        const of1 = out.filter((p) => p.lot === lot); if (of1.reduce((s, p) => s + p.qty, 0) < x.qty) return { ok: false, why: "so_why_not_sent" };
        let n = x.qty; for (const p of of1) { const t = Math.min(n, p.qty); p.qty -= t; n -= t; }
        came.push({ lot, of });
      }
    }
    const rma = this.next("RMA"), cn = this.next("CN"), day = this.today();
    let net = 0; const taxes = new Map<string, number>(); let cost = 0;
    const bySaver = this.saverBack(iv, o, lines);
    for (const [k, x] of lines.entries()) {
      const il = iv.lines.find((l) => l.line === x.line)!, part = bySaver?.get(k); net += part ?? mulDiv(il.net, x.qty, il.qty);
      for (const p of il.parts) if (p.tax) taxes.set(p.account, (taxes.get(p.account) ?? 0) + (part === undefined ? mulDiv(p.tax, x.qty, il.qty) : il.net ? mulDiv(p.tax, part, il.net) : 0));
    }
    const tax = [...taxes.values()].reduce((s, n) => s + n, 0);
    // the books say yes before anything goes back on the shelf, so a refused return changes nothing at all
    const r = this.books.creditNoteFromSales({ date: day, customer: this.profile(iv.customer)!.payer, invoice: invNo, income: [["4000", net]], taxes: [...taxes.entries()], reason: lines[0]!.reason, ref: cn, by, paid: true });
    if (!r.ok) { this.series["RMA"]!--; if (this.numbers) this.numbers.giveBack("CN", cn); else this.series["CN"]!--; return { ok: false, why: r.why ?? "so_why_state" }; }
    for (const [i, x] of lines.entries()) {
      const il = iv.lines.find((l) => l.line === x.line)!, ol = o.lines[x.line]!, pr = this.price(ol.sku)!;
      if (!ol.holdId) continue;   // a service gives nothing back to stock: the credit note alone
      const unit = this.stock.deliveredUnitCost(il.delivery, ol.sku) ?? this.stock.avgCost(ol.sku, pr.wh), own = this.stock.costBack(ol.holdId, x.qty, came[i] ?? {});
      const back = this.stock.returnIn({ sku: ol.sku, wh: pr.wh, qty: x.qty, unitCost: unit, ...(own === null ? {} : { cost: own }), condition: x.condition, ref: `${rma}:${i}`, day, ...came[i] });
      cost += (back.cost ?? 0) - (back.costDiff ?? 0);
    }
    if (cost) this.books.stockCost({ date: day, ref: rma, amount: -cost, by });
    this.returns.push({ no: rma, invoice: invNo, day, lines, credit: cn, net, tax });
    if (bySaver && this.saver?.tell && this.paidNos.has(iv.no)) this.tellSaver("back", iv, o, net);
    this.ledger?.adoptCredit({ no: cn, invoice: invNo, day, net, tax, reason: lines[0]!.reason }, by);
    this.note("return", rma, invNo, by); this.note("credit_note", cn, rma, by);
    return { ok: true, id: cn };
  }

  // ---- what LynkCRM reads (INT-001) ----------------------------------------------------------------------------------------------
  /** A customer's quotes, orders and invoices as frozen copies: LynkCRM shows them and can change none of them. */
  statusFor(customer: string): SalesStatus {
    const name = customer.trim(), payer = this.profile(name)?.payer ?? name;
    const quotes = this.quotes.filter((q) => q.customer === name).map((q) => Object.freeze({ no: q.no, state: q.state as string, net: this.quoteNet(q), signature: this.signState(q) }));
    const orders = this.orders.filter((o) => o.customer === name).map((o) => Object.freeze({ no: o.no, state: o.state as string }));
    const invoices = this.invoices.filter((i) => i.customer === name).map((i) => Object.freeze({ no: i.no, total: i.total, open: this.books.findItem("1100", payer, i.no)?.open ?? 0, due: i.due }));
    return Object.freeze({ quotes: Object.freeze(quotes) as SalesStatus["quotes"], orders: Object.freeze(orders) as SalesStatus["orders"], invoices: Object.freeze(invoices) as SalesStatus["invoices"] });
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
