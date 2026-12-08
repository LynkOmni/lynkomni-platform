/** Configure, price and quote (enterprise step 3b; catalog/requirements.v1.json CPQ-001; rules in catalog/o2c.v1.json cpq; Johnny's
 *  task CRM-04). LynkCRM owns this engine and its records (price books and bundles); LynkInv's quotes use it through the same engine
 *  (one engine, many doors). A price book is a dated list of prices given to customers; a bundle is items sold together with required
 *  and optional parts, rules (requires, excludes) and its own discount. Configuring a bundle checks every rule and gives quote lines
 *  at the customer's prices on the quote day. Money is whole minor units, quantities whole thousandths, discounts basis points. */
import { O2C } from "./o2c.generated.js";

export interface CpqRes { ok: boolean; why?: string; id?: string; rule?: CpqRule }
export interface BookEntry { sku: string; price: number }
export interface PriceBook { id: string; name: string; from: string; to: string | null; entries: BookEntry[] }
export interface BundlePart { sku: string; qty: number; required: boolean }
export interface CpqRule { kind: typeof O2C.cpq.compatibility[number]; sku: string; other: string }
export interface Bundle { id: string; name: string; parts: BundlePart[]; rules: CpqRule[]; discBp: number }
export interface CpqLine { sku: string; qty: number; price: number; discBp: number; bundle: string; book: string }

const cpqDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const cpqWhole = (n: number): boolean => Number.isInteger(n) && n > 0;

export class LiveCPQ {
  books: PriceBook[] = []; bundles: Bundle[] = []; given: Record<string, string> = {};
  /** skuOk: the item exists in LynkStock; listPrice: the item's own price in LynkInv (used when a book has none). */
  constructor(private skuOk: (sku: string) => boolean, private listPrice: (sku: string) => number | undefined) {}

  // ---- price books -------------------------------------------------------------------------------------------------------------
  saveBook(o: { id: string; name: string; from: string; to?: string | null; entries: BookEntry[] }): CpqRes {
    const id = o.id.trim(), name = o.name.trim(), to = o.to ?? null;
    if (!id || !name) return { ok: false, why: "cpq_why_name" };
    if (!cpqDayOk(o.from) || (to !== null && (!cpqDayOk(to) || to < o.from))) return { ok: false, why: "cpq_why_dates" };
    if (!o.entries.length || o.entries.length > O2C.cpq.price_books.max_entries) return { ok: false, why: "cpq_why_entries" };
    const skus = new Set<string>();
    for (const e of o.entries) {
      if (!this.skuOk(e.sku)) return { ok: false, why: "st_why_sku" };
      if (skus.has(e.sku)) return { ok: false, why: "cpq_why_twice" };
      if (!Number.isInteger(e.price) || e.price < 0) return { ok: false, why: "so_why_amount" };
      skus.add(e.sku);
    }
    const book: PriceBook = { id, name, from: o.from, to, entries: o.entries.map((e) => ({ ...e })) };
    this.books = [...this.books.filter((b) => b.id !== id), book];
    return { ok: true, id };
  }
  book = (id: string): PriceBook | undefined => this.books.find((b) => b.id === id);
  /** Gives a customer one price book (an empty id takes it away). */
  give(customer: string, bookId: string): CpqRes {
    const c = customer.trim();
    if (!c) return { ok: false, why: "so_why_customer" };
    if (!bookId) { delete this.given[c]; return { ok: true, id: c }; }
    if (!this.book(bookId)) return { ok: false, why: "cpq_why_book" };
    this.given[c] = bookId; return { ok: true, id: c };
  }
  /** A customer's price for an item on a day: their book's price while the book runs, else the item's list price. */
  priceFor(customer: string, sku: string, day: string): { price: number; book: string } | null {
    const b = this.book(this.given[customer.trim()] ?? "");
    const e = b && b.from <= day && (b.to === null || day <= b.to) ? b.entries.find((x) => x.sku === sku) : undefined;
    if (e) return { price: e.price, book: b!.id };
    const list = this.listPrice(sku);
    return list === undefined ? null : { price: list, book: "" };
  }

  // ---- bundles -----------------------------------------------------------------------------------------------------------------
  saveBundle(o: { id: string; name: string; parts: BundlePart[]; rules?: CpqRule[]; discBp?: number }): CpqRes {
    const id = o.id.trim(), name = o.name.trim(), rules = o.rules ?? [], disc = o.discBp ?? 0;
    if (!id || !name) return { ok: false, why: "cpq_why_name" };
    if (!o.parts.length || o.parts.length > O2C.cpq.bundles.max_parts) return { ok: false, why: "cpq_why_parts" };
    const skus = o.parts.map((p) => p.sku);
    if (new Set(skus).size !== skus.length) return { ok: false, why: "cpq_why_twice" };
    for (const p of o.parts) {
      if (!this.skuOk(p.sku) || this.listPrice(p.sku) === undefined) return { ok: false, why: "so_why_price" };
      if (!cpqWhole(p.qty)) return { ok: false, why: "so_why_qty" };
    }
    if (!Number.isInteger(disc) || disc < 0 || disc > 10000) return { ok: false, why: "so_why_discount" };
    for (const r of rules) {
      if (!(O2C.cpq.compatibility as readonly string[]).includes(r.kind) || r.sku === r.other || !skus.includes(r.sku) || !skus.includes(r.other)) return { ok: false, why: "cpq_why_rule", rule: r };
    }
    const bundle: Bundle = { id, name, parts: o.parts.map((p) => ({ ...p })), rules: rules.map((r) => ({ ...r })), discBp: disc };
    const own = this.broken(bundle, bundle.parts.filter((p) => p.required).map((p) => p.sku));
    if (own) return { ok: false, why: "cpq_why_contradiction", rule: own };
    this.bundles = [...this.bundles.filter((b) => b.id !== id), bundle];
    return { ok: true, id };
  }
  bundle = (id: string): Bundle | undefined => this.bundles.find((b) => b.id === id);
  /** The first rule a set of parts breaks, or null. */
  broken(b: Bundle, skus: readonly string[]): CpqRule | null {
    for (const r of b.rules) {
      if (!skus.includes(r.sku)) continue;
      if (r.kind === "requires" && !skus.includes(r.other)) return r;
      if (r.kind === "excludes" && skus.includes(r.other)) return r;
    }
    return null;
  }
  /** A bundle as quote lines for a customer on a day: required parts and the optional parts chosen, each times the number of
   *  bundles, at the customer's prices, with the bundle's discount. A choice that breaks a rule is refused with that rule. */
  configure(bundleId: string, chosen: readonly string[], count: number, customer: string, day: string): { lines: CpqLine[]; why: string | null; rule?: CpqRule } {
    const b = this.bundle(bundleId);
    if (!b) return { lines: [], why: "cpq_why_bundle" };
    if (!Number.isInteger(count) || count < 1) return { lines: [], why: "so_why_qty" };
    if (chosen.some((s) => !b.parts.some((p) => p.sku === s && !p.required))) return { lines: [], why: "cpq_why_option" };
    const parts = b.parts.filter((p) => p.required || chosen.includes(p.sku)), rule = this.broken(b, parts.map((p) => p.sku));
    if (rule) return { lines: [], why: rule.kind === "requires" ? "cpq_why_requires" : "cpq_why_excludes", rule };
    const lines: CpqLine[] = [];
    for (const p of parts) {
      const pr = this.priceFor(customer, p.sku, day);
      if (!pr) return { lines: [], why: "so_why_price" };
      lines.push({ sku: p.sku, qty: p.qty * count, price: pr.price, discBp: b.discBp, bundle: b.id, book: pr.book });
    }
    return { lines, why: null };
  }

  toJSON(): unknown { return { books: this.books, bundles: this.bundles, given: this.given }; }
  load(o: { books?: PriceBook[]; bundles?: Bundle[]; given?: Record<string, string> }): void { this.books = o.books ?? []; this.bundles = o.bundles ?? []; this.given = o.given ?? {}; }
}
