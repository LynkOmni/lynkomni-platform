/** The basket of a selling device on the one till engine (ts/src/tilllive.ts): the same Cart the devices already use, so receipts and
 *  SaleRecorded carry the shop's offers, codes and hand discounts by themselves. Held baskets, age checks, stopped items, paying in
 *  several ways and giving back follow the same rules as Johnny's POS-01 to POS-20. */
import { Cart } from "./pos.js";
import type { CartLine, PaymentMethod, PaymentPayload, Product } from "./pos.js";
import { LiveTill } from "./tilllive.js";
import type { TlRes, TlRole, TlSale, TlShop } from "./tilllive.js";
import type { TpChoice, TpItem, TpOffer, TpTotal } from "./tillprice.js";

export interface TcItem extends Product { /** Its tax code in this shop. */ tax?: string; age?: number; allergens?: readonly string[]; choices?: readonly TpChoice[]; station?: string; course?: number; no_offers?: boolean; /** Sold by weight: its number on the labels of the shop's scale; the price is for a kilogram. */ scale?: string }
const TC_ROLES: readonly string[] = ["cashier", "manager", "owner"];
export const tcItem = (p: TcItem): TpItem => ({ sku: p.id, name: p.name, group: p.category, ...(p.barcode ? { barcode: p.barcode } : {}), ...(p.age ? { age: p.age } : {}), ...(p.tax ? { tax: p.tax } : {}), ...(p.allergens ? { allergens: p.allergens } : {}), ...(p.choices ? { choices: p.choices } : {}), ...(p.station ? { station: p.station } : {}), ...(p.course ? { course: p.course } : {}), ...(p.no_offers ? { no_offers: true } : {}), ...(p.scale ? { scale: p.scale, unit: "weight" as const } : {}) });
/** How the sample shop's scale writes its labels, and one of them: 639 grams of the goods with the number 2345. */
export const TC_LABELS = [{ prefix: "21", item: 5, value: "weight" as const }], TC_LABEL = "2102345006391";
/** A sample of the counter next door with one basket somebody held there, for the screens until the shop's own tills are joined. */
export function tcNext(shop: TlShop, now: () => number, skus: readonly string[]): LiveTill {
  const T = new LiveTill(shop, "C2", () => now() - 600), by = shop.people[0]!.id; T.start(by, 0); const id = T.open(by).id!; for (const s of skus) T.add(id, s, 1000); T.hold(id); return T;
}
/** The shop as this device knows it: its own list, its offers and its people. A role that never sells counts as a cashier here. */
/** A sample tax for the previews, never a country's: 10% inside the price of household goods, 5% inside food and drink that is taken away, 10% when it is eaten here. */
export const TC_TAX = { taxes: { included: true, bp: { std: 1000, food: 1000, low: 500 } }, how_tax: { away: { food: "low" }, collect: { food: "low" }, deliver: { food: "low" } } }, tcTax = (category: string): string => (category === "home" ? "std" : "food");
export function tcShop(o: { items: readonly TcItem[]; offers: readonly TpOffer[]; people: readonly { person: string; role: string }[]; currency: string; offset_min?: number; /** The previews' sample tax. */ sample_tax?: boolean }): TlShop {
  return { labels: [...TC_LABELS], id: "S1", currency: o.currency, cash_step: 1, ...(o.sample_tax ? TC_TAX : { taxes: { included: true, bp: {} } }), offset_min: o.offset_min ?? 0, offers: [...o.offers], people: o.people.map((p) => ({ id: p.person, role: (TC_ROLES.includes(p.role) ? p.role : "cashier") as TlRole })),
    items: o.items.map((p) => ({ ...tcItem(p), ...(o.sample_tax ? { tax: tcTax(p.category ?? "") } : {}) })), prices: o.items.map((p) => ({ sku: p.id, price: p.price, from: 0 })) };
}
export class TillCart extends Cart {
  /** The basket being sold ("" when none), and why the last thing was refused. */
  id = ""; why = ""; private pays: Record<string, string> = {};
  constructor(readonly till: LiveTill, private readonly products: () => readonly TcItem[], private readonly who: () => string) { super(); }
  sale(): TlSale | null { return this.id ? this.till.sale(this.id) : null; }
  private start(): string {
    if (this.sale()?.state === "open") return this.id; const by = this.who(); if (!this.till.shift() && !this.till.practice) this.till.start(by, 0);
    const r = this.till.open(by); this.why = r.why ?? ""; return (this.id = r.id ?? "");
  }
  override add(product: Product, qtyMilli = 1000): void { const id = this.start(); if (!id) return; const r = this.till.add(id, product.id, qtyMilli); this.why = r.why ?? ""; if (!r.ok && !this.sale()?.lines.length) { this.till.drop(id, this.who(), "-"); this.id = ""; } }
  /** An item with its size, kind or extras. */
  chosen(sku: string, qty: number, choices: Record<string, readonly string[]>): TlRes { const id = this.start(); if (!id) return { ok: false, why: this.why }; const r = this.till.add(id, sku, qty, { choices }); this.why = r.why ?? ""; if (!r.ok && !this.sale()?.lines.length) { this.till.drop(id, this.who(), "-"); this.id = ""; } return r; }
  /** What is chosen on a line, in the words of this device. */
  label: (id: string) => string = (id) => id;
  picks(s: TlSale, line: string): string[] { return Object.values(JSON.parse(s.names[`${line}/c`] ?? "{}") as Record<string, string[]>).flat().map((x) => this.label(x)); }
  /** Any amount without an item of its own: only the kind of goods, so tax and reports stay right. Each one is a line of its own. */
  any(kind: string, amount: number): TlRes { const id = this.start(); if (!id) return { ok: false, why: this.why }; const r = this.till.add(id, kind, 1000, { price: amount }); this.why = r.why ?? ""; return r; }
  /** Whatever the scanner read: a product's own code, or a label of the shop's scale. The goods it was, or null and why. */
  scan(code: string): TcItem | null { const id = this.start(); if (!id) return null; const r = this.till.scan(id, code), s = this.sale(), l = s?.lines.find((x) => x.id === r.id); this.why = r.why ?? ""; if (!r.ok) { if (!s?.lines.length) { this.till.drop(id, this.who(), "-"); this.id = ""; } return null; } return this.products().find((p) => p.id === l?.sku) ?? null; }
  /** One piece less of what was added last; weighed goods go as they were weighed. */
  fewer(productId: string): void { const s = this.sale(), l = [...(s?.lines ?? [])].reverse().find((x) => x.sku === productId); this.why = ""; if (!s || !l) return; const r = this.till.less(s.id, l.id, l.qty % 1000 ? l.qty : Math.min(1000, l.qty), this.who()); this.why = r.why ?? ""; }
  override setQty(productId: string, qtyMilli: number): void {
    const s = this.sale(), had = s?.lines.filter((l) => l.sku === productId) ?? []; let gap = Math.max(0, qtyMilli) - had.reduce((n, l) => n + l.qty, 0); this.why = ""; if (!s) return;
    if (gap > 0) { const r = this.till.add(s.id, productId, gap); this.why = r.why ?? ""; return; }
    for (const l of [...had].reverse()) { const n = Math.min(l.qty, -gap); if (n > 0) { const r = this.till.less(s.id, l.id, n, this.who()); if (!r.ok) { this.why = r.why!; return; } gap += n; } }
  }
  override remove(productId: string): void { this.setQty(productId, 0); }
  /** A new sale. A basket nobody paid is taken off and stays in the log. */
  override clear(): void { const s = this.sale(); if (s && s.state === "open") for (const l of [...s.lines]) this.till.less(s.id, l.id, l.qty, this.who()); this.id = ""; this.why = ""; }
  /** The basket went on elsewhere (to the kitchen, to another table): it leaves the till, and nobody took anything off. */
  leave(): void { const s = this.sale(); if (s && s.state === "open" && !s.pays.some((p) => p.state !== "failed")) s.lines = []; this.id = ""; this.why = ""; }
  /** A table's dishes become the basket of its bill, each with its choices; false (and why) when one cannot be sold. */
  fill(dishes: readonly { sku: string; qty: number; choices?: Record<string, readonly string[]>; price?: number }[]): boolean {
    this.leave(); const id = this.start(); if (!id) return false;
    for (const d of dishes) { const r = this.till.add(id, d.sku, d.qty * 1000, { ...(d.choices ? { choices: d.choices } : {}), ...(d.price === undefined ? {} : { price: d.price }) }); if (!r.ok) { this.leave(); this.why = r.why!; return false; } } return true;
  }
  /** Goes on with a sale that is partly paid already. */
  resume(id: string): boolean { const s = this.till.sale(id); if (!s || (s.state !== "open" && s.state !== "paying")) return false; this.id = id; this.why = ""; return true; }
  worked(): TpTotal | null { const s = this.sale(); return s?.lines.length ? this.till.total(s.id) : null; }
  override lines(): readonly CartLine[] {
    const s = this.sale(), t = this.worked(); if (!s || !t) return (this.items = []);
    return (this.items = s.lines.flatMap((l, i) => { const p = this.products().find((x) => x.id === l.sku); return p ? [{ product: p.price === l.unit + l.extra ? p : { ...p, price: l.unit + l.extra }, qtyMilli: l.qty, discount: t.lines[i]!.off + t.lines[i]!.hand, line: l.id, ...(this.picks(s, l.id).length ? { chosen: this.picks(s, l.id) } : {}), ...(s.notes?.[l.id] ? { note: s.notes[l.id]! } : {}) }] : []; }));
  }
  override count(): number { this.lines(); return super.count(); }
  override total(): number { this.lines(); return super.total(); }
  /** What the shop's offers gave, by the name of each offer. */
  offers(): [string, number][] { return Object.entries(this.worked()?.offers ?? {}).filter(([, n]) => n > 0); }
  /** The age a buyer must be and nobody has checked yet; 0 when nothing waits. */
  age(): number { const s = this.sale(); return s?.state === "open" ? this.till.ageNeeded(s.id) : 0; }
  /** Goods in the basket that were stopped at every till meanwhile. */
  stopped(): string[] { return [...new Set((this.sale()?.lines ?? []).filter((l) => this.till.stopped[l.sku]).map((l) => l.sku))]; }
  /** What this shop sells, for a return without a receipt. */
  goods(): readonly TcItem[] { return this.products().filter((p) => p.price > 0); }
  /** The cash the drawer started with, as the device counted it: the till then knows what can be taken out. */
  float(n: number): void { const h = this.till.shift(); if (h) h.closed = h.opened; this.till.start(this.who(), n); }
  /** The drawer was counted and closed on this device. */
  shut(counted: number, why = "-"): void { this.till.count(counted, this.who(), why); }
  hold(name = ""): boolean { const s = this.sale(), r = this.till.hold(s?.id ?? "", name); this.why = r.why ?? ""; if (r.ok) this.id = ""; return r.ok; }
  takeBack(id: string): boolean { if (this.till.sale(id)?.state !== "held") { this.why = "tl_why_state"; return false; } if (this.sale()?.lines.length && !this.hold()) return false; const r = this.till.takeBack(id, this.who()); this.why = r.why ?? ""; if (r.ok) this.id = id; return r.ok; }
  /** A basket held at another till of the shop goes on here; it can never be paid twice. */
  bring(from: LiveTill, id: string): boolean { if (from.sale(id)?.state !== "held") { this.why = "tl_why_state"; return false; } if (this.sale()?.lines.length && !this.hold()) return false; const r = this.till.bring(from, id, this.who()); this.why = r.why ?? ""; if (r.ok) this.id = id; return r.ok; }
  /** What is still to pay: what waits for its provider is already taken, what failed is not. */
  due(): number { const s = this.sale(); return s?.lines.length ? this.till.due(s.id) : 0; }
  /** The device recorded a payment (the contract's own payload): cash counts at once, everything else waits for the provider's answer. */
  took(p: Pick<PaymentPayload, "payment_id" | "method" | "amount">, given?: number): boolean {
    const s = this.sale(); if (!s) return false; const way: Record<PaymentMethod, string> = { cash: "cash", mobile_money: "mobile_money", bank_transfer: "bank_transfer", card: "card", credit: "wallet", other: "wallet" };
    const r = this.till.pay(s.id, way[p.method], p.amount, given === undefined ? {} : { given }); this.why = r.why ?? ""; if (r.ok) this.pays[p.payment_id] = `${s.id}/${r.id}`; return r.ok;
  }
  /** A whole sale was voided: nothing of it can come back a second time. */
  voided(id: string): void { const s = this.till.sale(id); if (s) for (const l of s.lines) s.back[l.id] = l.qty; }
  /** Only the provider's answer confirms or fails it. */
  answered(paymentId: string, ok: boolean): void { const [s = "", p = ""] = (this.pays[paymentId] ?? "").split("/"); if (p) this.till.answer(s, p, ok ? "confirmed" : "failed"); }
}
