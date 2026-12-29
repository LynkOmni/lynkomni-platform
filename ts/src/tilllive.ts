/** The till at work (LynkPOS; rules in catalog/till.v1.json; prices in tillprice.ts): signing in, a basket, holding it and fetching it on
 *  another till, a manager's yes, split payments, returns and exchanges, lay-by, the cash drawer with a blind count, age checks, items
 *  stopped at every till, practice, self-scanning with checks, and signs for a manager to look at. It works with no network at all: every step
 *  is a line in the log, and joining the tills later gives the same shop whatever the order the lines come in. Whole numbers only. */
import { TILL_RULES } from "./till.generated.js";
import { tpCash, tpHalf, tpLabel, tpPriceAt, tpShare, tpTotal, type TpItem, type TpLabel, type TpLine, type TpOffer, type TpPrice, type TpTotal } from "./tillprice.js";

export type TlRole = (typeof TILL_RULES.roles)[number];
export interface TlPerson { id: string; role: TlRole }
export interface TlRes { ok: boolean; why?: string; id?: string }
export interface TlPay { id: string; way: string; amount: number; at: number; state: "counted" | "waiting" | "confirmed" | "failed"; given?: number; change?: number; ref?: string }
export interface TlSale {
  id: string; till: string; by: string; at: number; practice: boolean; customers?: string; codes: string[]; lines: TpLine[]; names: Record<string, string>; ages: Record<string, string>; removed: { line: string; by: string; yes: string | null; at: number }[];
  state: "open" | "held" | "paying" | "done" | "dropped"; pays: TlPay[]; receipt?: string; total?: TpTotal; rounding: number; day?: number; of?: string; back: Record<string, number>; layby?: { until: number }; self?: boolean; why?: string; held_at?: number;
  /** What staff wrote: "" for the whole sale, else by line. Kept with the sale on the device, never in an event. */ notes?: Record<string, string>; /** The customer, only with their yes. */ buyer?: { id: string; name: string; company?: string; address?: string; tax_no?: string }; /** Eaten here, taken away, collected later or delivered. */ how?: TlHow; /** The number of the paper that frees this sale from tax. */ no_tax?: string; /** The name staff gave a held basket. */ held_name?: string; /** Who sold it, when that is not the person at the till. */ seller?: string; /** One line that goes out another way than the rest. */ line_how?: Record<string, TlHow>; /** When goods are collected, and whether they are brought to the car. */ collect?: { at: number; car: boolean }; /** The whole sale was cancelled. */ cancelled?: boolean; /** The company LynkInv makes the invoice for. */ invoice?: { company: string; address: string; tax_no: string }; /** What each line costs before anything about tax was changed. */ gross?: Record<string, { unit: number; extra: number }>;
}
export interface TlShift { id: string; till: string; by: string; start: number; opened: number; moves: { kind: "in" | "out" | "safe" | "open_drawer"; amount: number; by: string; why: string; at: number }[]; counted?: number; expected?: number; diff?: number; reason?: string; closed?: number }
export interface TlFact { id: string; till: string; at: number; by: string; what: string; sale?: string; amount?: number; yes?: string | null; practice?: boolean }
/** How the goods go out. */
export const TL_HOWS = ["in", "away", "collect", "deliver"] as const; export type TlHow = (typeof TL_HOWS)[number];
/** The longest note on a line or a sale. */
export const TS_NOTE_MOST = 140;
const TL_OK: TlRes = { ok: true }, tlNo = (why: string): TlRes => ({ ok: false, why }), TL_DAY_S = 86_400, TL_LIM = TILL_RULES.limits;
const tlAmt = (n: unknown, least = 1): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= least;

export interface TlShop { /** How the shop's own scale writes its labels. */ labels?: TpLabel[]; id: string; area?: string; currency: string; cash_step: number; taxes: { included: boolean; bp: Record<string, number> }; /** Where the way goods go out changes the tax: another tax code for the item's own. */ how_tax?: Partial<Record<TlHow, Readonly<Record<string, string>>>>; items: TpItem[]; prices: TpPrice[]; offers: TpOffer[]; people: TlPerson[]; offset_min: number; limits?: Partial<{ discount_bp: Partial<Record<TlRole, number>>; return_days: number; refund_alone: number; count_reason_over: number }> }

export class LiveTill {
  sales: TlSale[] = []; shifts: TlShift[] = []; facts: TlFact[] = []; stopped: Record<string, { why: string; by: string; at: number }> = {}; stored: Record<string, number> = {}; used: Record<string, number> = {};
  /** Sold out for now: any member of staff says so, and says when it is back. */
  outs: Record<string, { by: string; at: number }> = {}; practice = false; private n = 0; private receipts = 0;
  constructor(readonly shop: TlShop, readonly till: string, private readonly now: () => number) {}

  // ------------------------------------------------------------------ people and limits
  person(id: string): TlPerson | null { return this.shop.people.find((p) => p.id === id) ?? null; }
  private boss(id: string | null | undefined): boolean { const r = id ? this.person(id)?.role : null; return r === "manager" || r === "owner"; }
  /** A manager's or the owner's yes, given with their own PIN; never by the person who asks. */
  private yes(by: string, yes: string | null | undefined): string | null { return !yes ? "tl_why_manager" : yes === by ? "tl_why_own" : this.boss(yes) ? null : "tl_why_manager"; }
  /** A business may only make a limit stricter. */
  discountLimit(role: TlRole): number { return Math.min(TL_LIM.discount_bp[role], this.shop.limits?.discount_bp?.[role] ?? 10_000); }
  limit(k: "return_days" | "refund_alone" | "count_reason_over"): number { return Math.min(TL_LIM[k], this.shop.limits?.[k] ?? Infinity); }
  private id(p: string): string { return `${this.till}-${p}${++this.n}`; }
  private say(by: string, what: string, x: Partial<TlFact> = {}): void { this.facts.push({ id: this.id("f"), till: this.till, at: this.now(), by, what, ...(this.practice ? { practice: true } : {}), ...x }); }
  private clock(): { at: number; day: number; minute: number } { const at = this.now(), l = at + this.shop.offset_min * 60, d = Math.floor(l / TL_DAY_S); return { at, day: ((((d + 3) % 7) + 7) % 7) + 1, minute: Math.floor((((l % TL_DAY_S) + TL_DAY_S) % TL_DAY_S) / 60) }; }

  // ------------------------------------------------------------------ the basket
  open(by: string, o: { customers?: string; self?: boolean } = {}): TlRes {
    if (!this.person(by) && !o.self) return tlNo("tl_why_person"); if (!o.self && !this.practice && !this.shift()) return tlNo("tl_why_shift");
    const s: TlSale = { id: this.id("s"), till: this.till, by, at: this.now(), practice: this.practice, ...(o.customers ? { customers: o.customers } : {}), codes: [], lines: [], names: {}, ages: {}, removed: [], state: "open", pays: [], rounding: 0, back: {}, ...(o.self ? { self: true } : {}) }; this.sales.push(s); return { ok: true, id: s.id };
  }
  sale(id: string): TlSale | null { return this.sales.find((s) => s.id === id) ?? null; }
  private at(id: string): TlSale | null { const s = this.sale(id); return s && s.state === "open" ? s : null; }
  add(id: string, sku: string, qty = 1000, o: { choices?: Record<string, readonly string[]>; price?: number } = {}): TlRes {
    const s = this.at(id), it = this.shop.items.find((x) => x.sku === sku || x.barcode === sku); if (!s) return tlNo("tl_why_state"); if (!it) return tlNo("tl_why_item");
    if (this.stopped[it.sku]) return tlNo("tl_why_stopped"); if (this.outs[it.sku]) return tlNo("tl_why_out"); if (!tlAmt(qty) || (it.unit !== "weight" && qty % 1000)) return tlNo("tl_why_amount");
    // a label of the scale carries the price itself; anything else needs a price of today
    const unit = o.price ?? tpPriceAt(this.shop.prices, it.sku, this.now(), { shop: this.shop.id, area: this.shop.area, customers: s.customers }); if (unit === null) return tlNo("tl_why_price");
    const extra = tlChoices(it, o.choices ?? {}); if (extra === null) return tlNo("tl_why_choice"); const pick = JSON.stringify(o.choices ?? {});
    const same = s.lines.find((l) => l.sku === it.sku && (s.gross?.[l.id]?.unit ?? l.unit) === unit && (s.gross?.[l.id]?.extra ?? l.extra) === extra && !l.hand_bp && o.price === undefined && s.names[l.id + "/c"] === pick && !s.notes?.[l.id]); if (same && it.unit !== "weight") { same.qty += qty; return { ok: true, id: same.id }; }
    const l: TpLine = { id: this.id("l"), sku: it.sku, qty, unit, extra, group: it.group ?? "", tax: it.tax ?? "", deposit: it.deposit ?? 0, hand_bp: 0, no_offers: !!it.no_offers }; s.lines.push(l); s.names[l.id] = it.name; s.names[l.id + "/c"] = pick; if (o.price !== undefined) s.names[l.id + "/p"] = "1"; (s.gross ??= {})[l.id] = { unit, extra }; this.retax(s); return { ok: true, id: l.id };
  }
  /** Whatever was scanned: a product's own code, or a label of the shop's scale with its grams or its price. A wrong check digit is never sold. */
  scan(id: string, code: string, qty = 1000): TlRes {
    const c = code.replace(/[\s-]/g, ""); for (const L of this.shop.labels ?? []) { if (!c.startsWith(L.prefix) || c.length !== 13) continue; const r = tpLabel(c, L), it = r && this.shop.items.find((x) => x.scale !== undefined && x.scale.padStart(L.item, "0") === r.item); if (!it) return tlNo("tl_why_item"); return r.grams === undefined ? this.add(id, it.sku, 1000, { price: r.price! }) : this.add(id, it.sku, r.grams); }
    return this.add(id, /^\d+$/.test(c) ? c : code, qty);
  }
  /** Fewer, or none: it stays in the log. After payment started nothing is taken off. On a self-scanning basket the shopper may, and it is counted. */
  less(id: string, line: string, qty: number, by: string): TlRes {
    const s = this.at(id), l = s?.lines.find((x) => x.id === line); if (!s || !l) return tlNo("tl_why_state"); if (!tlAmt(qty) || qty > l.qty) return tlNo("tl_why_amount");
    l.qty -= qty; if (!l.qty) s.lines = s.lines.filter((x) => x !== l); s.removed.push({ line: l.sku, by, yes: null, at: this.now() }); this.say(by, "voids", { sale: id, amount: tpHalf(qty, l.unit + l.extra, 1000) }); return TL_OK;
  }
  /** More of a line that is there already, at the price it was sold for. */
  more(id: string, line: string, qty: number): TlRes { const s = this.at(id), l = s?.lines.find((x) => x.id === line); if (!s || !l) return tlNo("tl_why_state"); if (this.stopped[l.sku]) return tlNo("tl_why_stopped"); if (!tlAmt(qty) || (this.shop.items.find((i) => i.sku === l.sku)?.unit !== "weight" && qty % 1000)) return tlNo("tl_why_amount"); l.qty += qty; return TL_OK; }
  /** What staff wrote on a line, or on the whole sale (""); nothing typed takes it off. */
  note(id: string, line: string, text: string): TlRes { const s = this.at(id), x = text.replace(/\s+/g, " ").trim().slice(0, TS_NOTE_MOST); if (!s || (line && !s.lines.some((l) => l.id === line))) return tlNo("tl_why_state"); const n = { ...s.notes }; if (x) n[line] = x; else delete n[line]; s.notes = n; return TL_OK; }
  /** The customer of this sale, or nobody. Their group's own prices and offers apply at once, also to what is in the basket; a price a person or a scale typed stays. */
  buyer(id: string, who: { id: string; name: string; group?: string; company?: string; address?: string; tax_no?: string } | null): TlRes {
    const s = this.at(id); if (!s) return tlNo("tl_why_state"); if (who) s.buyer = { id: who.id, name: who.name, ...(who.company ? { company: who.company } : {}), ...(who.address ? { address: who.address } : {}), ...(who.tax_no ? { tax_no: who.tax_no } : {}) }; else delete s.buyer; if (who?.group) s.customers = who.group; else delete s.customers;
    for (const l of s.lines) { if (s.names[l.id + "/p"]) continue; const p = tpPriceAt(this.shop.prices, l.sku, this.now(), { shop: this.shop.id, area: this.shop.area, customers: s.customers }); if (p !== null) (s.gross ??= {})[l.id] = { unit: p, extra: s.gross?.[l.id]?.extra ?? l.extra }; } this.retax(s); return TL_OK;
  }
  /** Each line's tax code by the way it goes out; a sale without tax costs what is left when the tax inside the price is taken off. */
  private retax(s: TlSale): void {
    for (const l of s.lines) { const own = this.shop.items.find((i) => i.sku === l.sku)?.tax ?? "", g = s.gross?.[l.id]; const how = s.line_how?.[l.id] ?? s.how; l.tax = (how && this.shop.how_tax?.[how]?.[own]) || own; if (!g) continue; const bp = s.no_tax && this.shop.taxes.included ? (this.shop.taxes.bp[l.tax] ?? 0) : 0; l.unit = tpHalf(g.unit, 10_000, 10_000 + bp); l.extra = tpHalf(g.extra, 10_000, 10_000 + bp); }
  }
  /** One line goes out its own way: a cake to take home from a table that eats here. */
  lineOut(id: string, line: string, how: TlHow | null): TlRes { const s = this.at(id); if (!s || !s.lines.some((l) => l.id === line)) return tlNo("tl_why_state"); const m = { ...s.line_how }; if (how) m[line] = how; else delete m[line]; s.line_how = m; this.retax(s); return TL_OK; }
  /** When the goods are collected, in seconds; never in the past. */
  collects(id: string, at: number | null, car = false): TlRes { const s = this.at(id); if (!s) return tlNo("tl_why_state"); if (at === null) { delete s.collect; return TL_OK; } if (!Number.isSafeInteger(at) || at < this.now()) return tlNo("tl_why_late"); s.collect = { at, car }; return this.goesOut(id, "collect"); }
  /** Who sold it, for the shop's own figures and commission. */
  soldBy(id: string, who: string): TlRes { const s = this.at(id); if (!s) return tlNo("tl_why_state"); if (!this.person(who)) return tlNo("tl_why_person"); if (who === s.by) delete s.seller; else s.seller = who; return TL_OK; }
  /** Another price for one line. Lower than the shop's own counts like a discount and has the same limits; the reason stays in the log. */
  priceBy(id: string, line: string, price: number, by: string, why: string, yes?: string): TlRes {
    const s = this.at(id), l = s?.lines.find((x) => x.id === line), p = this.person(by); if (!s || !l) return tlNo("tl_why_state"); if (!p) return tlNo("tl_why_person"); if (!tlAmt(price)) return tlNo("tl_why_amount"); if (!why.trim()) return tlNo("tl_why_reason"); const was = tpPriceAt(this.shop.prices, l.sku, this.now(), { shop: this.shop.id, area: this.shop.area, customers: s.customers }) ?? s.gross?.[l.id]?.unit ?? l.unit, bp = price < was ? Math.ceil(((was - price) * 10_000) / was) : 0;
    if (bp > this.discountLimit(p.role)) { const w = this.yes(by, yes); if (w) return tlNo(w); if (bp > this.discountLimit(this.person(yes!)!.role)) return tlNo("tl_why_limit"); }
    (s.gross ??= {})[l.id] = { unit: price, extra: s.gross?.[l.id]?.extra ?? l.extra }; s.names[l.id + "/p"] = "1"; this.retax(s); this.say(by, "price", { sale: id, amount: price - was, yes: yes ?? null }); return TL_OK;
  }
  /** A sale of today is undone as a whole: all the money goes back the way it came. Nothing of it may have come back before, and a manager or the owner allows it. */
  cancel(id: string, by: string, why: string, yes?: string): TlRes & { amount?: number } {
    const s = this.sale(id); if (!s || s.state !== "done" || s.cancelled || Object.values(s.back).some((n) => n > 0) || this.now() - s.day! > TL_DAY_S) return tlNo("tl_why_cancel"); if (!this.boss(by)) { const w = this.yes(by, yes); if (w) return tlNo(w); }
    const r = this.giveBack(id, Object.fromEntries(s.lines.map((l) => [l.id, l.qty])), by, why, yes); if (r.ok) s.cancelled = true; return r;
  }
  /** One invoice for a finished sale, for a company with its name. LynkInv makes it; the receipt stays as it is. */
  invoiceFor(id: string, who: { company: string; address: string; tax_no: string }): TlRes { const s = this.sale(id), c = { company: who.company.trim().slice(0, 120), address: who.address.trim().slice(0, 120), tax_no: who.tax_no.trim().slice(0, 60) }; if (!s || s.state !== "done" || s.cancelled) return tlNo("tl_why_state"); if (s.invoice) return tlNo("tl_why_state"); if (!c.company) return tlNo("tl_why_name"); s.invoice = c; return TL_OK; }
  goesOut(id: string, how: TlHow | null): TlRes { const s = this.at(id); if (!s) return tlNo("tl_why_state"); if (how) s.how = how; else delete s.how; if (how !== "collect") delete s.collect; this.retax(s); return TL_OK; }
  /** Nobody pays tax by word alone: the number of the paper stays with the sale, and the log says who did it. null puts the tax back. */
  noTax(id: string, paper: string | null, by: string): TlRes { const s = this.at(id), x = (paper ?? "").replace(/\s+/g, " ").trim().slice(0, 60); if (!s) return tlNo("tl_why_state"); if (paper !== null && x.length < 3) return tlNo("tl_why_paper"); if (paper === null) delete s.no_tax; else { s.no_tax = x; this.say(by, "no_tax", { sale: id }); } this.retax(s); return TL_OK; }
  isOut(sku: string, by: string): TlRes { if (!this.person(by)) return tlNo("tl_why_person"); if (!this.shop.items.some((i) => i.sku === sku)) return tlNo("tl_why_item"); this.outs[sku] = { by, at: this.now() }; return TL_OK; }
  isBack(sku: string, by: string): TlRes { if (!this.person(by)) return tlNo("tl_why_person"); delete this.outs[sku]; return TL_OK; }
  /** An item and its price are changed by a manager or the owner, or with their yes. */
  mayChange(by: string, yes?: string): TlRes { if (this.boss(by)) return TL_OK; const w = this.yes(by, yes); return w ? tlNo(w) : TL_OK; }
  /** An item from now on at this price in this shop; a basket that is open keeps the price it was told. */
  sells(it: TpItem, price: number): TlRes { if (!it.sku || !it.name.trim()) return tlNo("tl_why_item"); if (!tlAmt(price)) return tlNo("tl_why_price"); const had = this.shop.items.find((i) => i.sku === it.sku); if (had) Object.assign(had, it, { name: had.name }); else this.shop.items.push(it); this.shop.prices.push({ sku: it.sku, price, from: this.now(), shop: this.shop.id }); return TL_OK; }
  discount(id: string, line: string, bp: number, by: string, why: string, yes?: string): TlRes {
    const s = this.at(id), l = s?.lines.find((x) => x.id === line), p = this.person(by); if (!s || !l) return tlNo("tl_why_state"); if (!p) return tlNo("tl_why_person"); if (!Number.isSafeInteger(bp) || bp < 0 || bp > 10_000) return tlNo("tl_why_amount"); if (!why.trim()) return tlNo("tl_why_reason");
    if (bp > this.discountLimit(p.role)) { const w = this.yes(by, yes); if (w) return tlNo(w); if (bp > this.discountLimit(this.person(yes!)!.role)) return tlNo("tl_why_limit"); }
    l.hand_bp = bp; this.say(by, "discounts", { sale: id, amount: tpHalf(tpHalf(l.qty, l.unit + l.extra, 1000), bp, 10_000), yes: yes ?? null }); return TL_OK;
  }
  /** On the house: the guest pays nothing for this line, the goods still leave the stock, and it is counted apart from discounts. A manager or the owner allows it. */
  onHouse(id: string, line: string, by: string, why: string, yes?: string): TlRes {
    const s = this.at(id), l = s?.lines.find((x) => x.id === line); if (!s || !l) return tlNo("tl_why_state"); if (!why.trim()) return tlNo("tl_why_reason"); if (!this.boss(by)) { const w = this.yes(by, yes); if (w) return tlNo(w); }
    l.hand_bp = 10_000; l.no_offers = true; this.say(by, "on_house", { sale: id, amount: tpHalf(l.qty, l.unit + l.extra, 1000), yes: yes ?? null }); return TL_OK;
  }
  /** A gift card is money the shop owes to whoever holds it, never a sale: a new one, or more on one it sold. Nothing is on it before the money is there. */
  gifts: Record<string, { by: string; at: number }> = {};
  giftIn(code: string, amount: number, by: string): TlRes { if (!this.person(by)) return tlNo("tl_why_person"); if (!/^\d{10}$/.test(code)) return tlNo("tl_why_card"); if (!tlAmt(amount)) return tlNo("tl_why_amount"); if (!this.gifts[code] && code in this.stored) return tlNo("tl_why_card"); this.gifts[code] ??= { by, at: this.now() }; this.stored[code] = (this.stored[code] ?? 0) + amount; this.say(by, "gift_card", { amount }); return TL_OK; }
  code(id: string, code: string): TlRes { const s = this.at(id), c = code.replace(/[\s-]/g, "").toUpperCase(); if (!s) return tlNo("tl_why_state"); if (!this.shop.offers.some((o) => o.code === c)) return tlNo("tl_why_code"); if (!s.codes.includes(c)) s.codes.push(c); return TL_OK; }
  total(id: string): TpTotal { const s = this.sale(id)!; return s.total ?? tpTotal(s.lines, this.shop.offers, { ...this.clock(), customers: s.customers, codes: s.codes, used: this.used }, s.no_tax ? { ...this.shop.taxes, bp: {} } : this.shop.taxes); }
  /** How old a buyer must be is the shop's own setting per item. The till keeps only how it was checked and by whom, never a birth date. */
  ageNeeded(id: string): number { const s = this.sale(id)!; return Math.max(0, ...s.lines.map((l) => (s.ages[l.sku] ? 0 : (this.shop.items.find((i) => i.sku === l.sku)?.age ?? 0)))); }
  age(id: string, how: (typeof TILL_RULES.age_checks)[number] | "refused", by: string): TlRes {
    const s = this.at(id); if (!s) return tlNo("tl_why_state"); if (!this.person(by)) return tlNo("tl_why_person"); const L = s.lines.filter((l) => this.shop.items.find((i) => i.sku === l.sku)?.age);
    if (how === "refused") { s.lines = s.lines.filter((l) => !L.includes(l)); this.say(by, "age_refused", { sale: id }); } else for (const l of L) s.ages[l.sku] = how; return TL_OK;
  }

  // ------------------------------------------------------------------ holding, dropping
  hold(id: string, name = ""): TlRes { const s = this.at(id), n = name.replace(/\s+/g, " ").trim().slice(0, 40); if (!s || !s.lines.length) return tlNo("tl_why_state"); if (n) s.held_name = n; s.state = "held"; s.held_at = this.now(); return TL_OK; }
  held(): TlSale[] { return this.sales.filter((s) => s.state === "held" && this.now() - s.held_at! < TL_LIM.hold_hours * 3600); }
  /** Any till of the shop may go on with a held basket; its prices are worked again, so an offer that ended is not promised. */
  takeBack(id: string, by: string): TlRes { const s = this.sale(id); if (!s || s.state !== "held") return tlNo("tl_why_state"); if (!this.person(by)) return tlNo("tl_why_person"); if (this.now() - s.held_at! >= TL_LIM.hold_hours * 3600) return tlNo("tl_why_late"); s.state = "open"; s.by = by; s.till = this.till; for (const l of s.lines) { const p = tpPriceAt(this.shop.prices, l.sku, this.now(), { shop: this.shop.id, area: this.shop.area, customers: s.customers }); if (p !== null && !l.hand_bp && !s.names[l.id + "/p"]) (s.gross ??= {})[l.id] = { unit: p, extra: s.gross?.[l.id]?.extra ?? l.extra }; } this.retax(s); return TL_OK; }
  /** The held basket moves to this till and is gone from the other, so it can never be paid twice. */
  bring(from: LiveTill, id: string, by: string): TlRes { const s = from.sale(id); if (!s || s.state !== "held" || from === this) return tlNo("tl_why_state"); from.sales = from.sales.filter((x) => x !== s); this.sales.push(s); const r = this.takeBack(id, by); if (!r.ok) { this.sales = this.sales.filter((x) => x !== s); from.sales.push(s); } return r; }
  drop(id: string, by: string, why: string, yes?: string): TlRes { const s = this.sale(id); if (!s || !["open", "held", "paying"].includes(s.state)) return tlNo("tl_why_state"); if (!why.trim()) return tlNo("tl_why_reason"); if (s.pays.some((p) => p.state !== "failed")) return tlNo("tl_why_paid"); if (s.lines.length && !this.boss(by)) { const w = this.yes(by, yes); if (w) return tlNo(w); } s.state = "dropped"; s.why = why; this.say(by, "voids", { sale: id, amount: this.total(id).total, yes: yes ?? null }); return TL_OK; }

  // ------------------------------------------------------------------ paying
  due(id: string): number { const s = this.sale(id)!, t = this.total(id).total + s.rounding; return t - s.pays.filter((p) => p.state !== "failed").reduce((a, p) => a + p.amount, 0); }
  /** One way or several. Cash counts at once and gives change; stored value is taken from what the card holds; the rest waits for its provider. */
  pay(id: string, way: string, amount: number, o: { given?: number; card?: string; ref?: string } = {}): TlRes {
    const s = this.sale(id); if (!s || !["open", "paying"].includes(s.state) || !s.lines.length) return tlNo("tl_why_state"); if (this.ageNeeded(id)) return tlNo("tl_why_age"); if (s.lines.some((l) => this.stopped[l.sku])) return tlNo("tl_why_stopped");
    const W = TILL_RULES.ways, cash = way === "cash"; if (![...W.at_once, ...W.stored, ...W.provider].some((w) => w === way)) return tlNo("tl_why_way"); if (!tlAmt(amount)) return tlNo("tl_why_amount");
    if (!s.total) s.total = this.total(id); let due = this.due(id);
    // only what is left in cash is rounded to a coin, never what goes by card
    if (cash && amount === due) { const r = tpCash(due, this.shop.cash_step); s.rounding += r - due; due = r; amount = r; }
    if (amount > due) return this.unlock(s, "tl_why_over"); const p: TlPay = { id: this.id("p"), way, amount, at: this.now(), state: cash ? "counted" : "waiting", ...(o.ref ? { ref: o.ref } : {}) };
    if (cash) { const given = o.given ?? amount; if (!tlAmt(given) || given < amount) return this.unlock(s, "tl_why_cash"); p.given = given; p.change = given - amount; }
    if ((W.stored as readonly string[]).includes(way)) { const h = this.stored[o.card ?? ""] ?? 0; if (!o.card || h < amount) return this.unlock(s, "tl_why_card"); this.stored[o.card] = h - amount; p.ref = o.card; p.state = "counted"; }
    s.pays.push(p); s.state = "paying"; this.settle(s); return { ok: true, id: p.id };
  }
  /** Nothing is left to pay, because all of it is on the house or a reward took it: the sale is done, and it still has its receipt. */
  nothing(id: string): TlRes { const s = this.at(id); if (!s || !s.lines.length || this.total(id).total !== 0) return tlNo("tl_why_state"); if (this.ageNeeded(id)) return tlNo("tl_why_age"); s.total = this.total(id); this.finish(s); return TL_OK; }
  private unlock(s: TlSale, why: string): TlRes { if (!s.pays.some((p) => p.state !== "failed")) { delete s.total; s.rounding = 0; } return tlNo(why); }
  /** Written only from the provider's answer. A repeat changes nothing; a refusal opens the basket's rest again. */
  answer(id: string, pay: string, state: "confirmed" | "failed"): TlRes { const s = this.sale(id), p = s?.pays.find((x) => x.id === pay); if (!s || !p) return tlNo("tl_why_state"); if (p.state !== "waiting") return p.state === state ? TL_OK : tlNo("tl_why_state"); p.state = state; if (state === "failed" && s.state !== "done" && !s.pays.some((x) => x.state !== "failed")) { s.state = "open"; delete s.total; s.rounding = 0; } this.settle(s); return TL_OK; }
  private settle(s: TlSale): void {
    if (s.state === "done" || s.layby || this.due(s.id) !== 0 || s.pays.some((p) => p.state === "waiting") || !s.pays.length) return; this.finish(s);
  }
  private finish(s: TlSale): void {
    s.state = "done"; s.day = this.now(); s.receipt = s.practice ? `${this.till}-P` : `${this.till}-${String(++this.receipts).padStart(TILL_RULES.receipt.digits, "0")}`;
    if (!s.practice) { for (const o of Object.keys(s.total!.offers)) this.used[o] = (this.used[o] ?? 0) + 1; this.say(s.by, "sale", { sale: s.id, amount: s.total!.total }); }
  }

  // ------------------------------------------------------------------ lay-by: pay in parts, take it when all is paid
  layby(id: string, first: number, until: number, way = "cash"): TlRes { const s = this.at(id); if (!s) return tlNo("tl_why_state"); if (until <= this.now()) return tlNo("tl_why_late"); if (!tlAmt(first) || first >= this.total(id).total) return tlNo("tl_why_amount"); s.layby = { until }; const r = this.pay(id, way, first); if (!r.ok) delete s.layby; return r; }
  /** Handed over only when everything is paid and confirmed. */
  hand(id: string): TlRes { const s = this.sale(id); if (!s?.layby || s.state !== "paying") return tlNo("tl_why_state"); if (this.due(id) !== 0 || s.pays.some((p) => p.state === "waiting")) return tlNo("tl_why_due"); delete s.layby; this.settle(s); return TL_OK; }

  /** The customer does not want it any more: cash paid so far goes back with a manager's yes, and the goods are free again. */
  layOff(id: string, by: string, yes?: string): TlRes & { amount?: number } {
    const s = this.sale(id); if (!s?.layby || s.state !== "paying" || s.pays.some((p) => p.state === "waiting" || p.state === "confirmed")) return tlNo("tl_why_state"); if (!this.boss(by)) { const w = this.yes(by, yes); if (w) return tlNo(w); }
    const amount = s.pays.filter((p) => p.state === "counted").reduce((a, p) => a + p.amount, 0), rid = this.id("r"); s.state = "dropped"; this.refunds.push({ id: rid, sale: id, by, till: this.till, at: this.now(), amount, rounding: 0, ways: [{ id: "layby", way: "cash", amount }], why: "lay-by", practice: s.practice }); this.say(by, "refunds", { sale: id, amount, yes: yes ?? null }); return { ok: true, id: rid, amount };
  }

  // ------------------------------------------------------------------ returns and exchanges
  /** What each piece of a line really cost, after offers, a hand discount and tax on top; the last piece takes what is left. */
  private worth(s: TlSale, line: string, qty: number): number {
    const t = s.total!, i = s.lines.findIndex((l) => l.id === line), l = s.lines[i]!, tops = tpShare(t.tax_on_top, t.lines.map((x) => x.net)), whole = t.lines[i]!.net + tops[i]! + tpHalf(l.qty, l.deposit, 1000), had = s.back[line] ?? 0, upto = (q: number): number => tpHalf(whole, q, l.qty); return upto(had + qty) - upto(had);
  }
  /** Things come back with their receipt. The money goes back the way it came, cash last; above the limit a manager says yes. The sale itself never changes. */
  giveBack(id: string, back: Readonly<Record<string, number>>, by: string, why: string, yes?: string, /** A swap: all of it as store credit under this code, for what is taken instead. */ swap?: string): TlRes & { amount?: number; ways?: { way: string; amount: number; ref?: string }[] } {
    const s = this.sale(id); if (!s || s.state !== "done") return tlNo("tl_why_state"); if (!this.person(by)) return tlNo("tl_why_person"); if (!why.trim()) return tlNo("tl_why_reason"); const ids = Object.keys(back); if (!ids.length) return tlNo("tl_why_amount");
    for (const l of ids) { const x = s.lines.find((y) => y.id === l); if (!x || !tlAmt(back[l]) || (s.back[l] ?? 0) + back[l]! > x.qty) return tlNo("tl_why_more"); }
    const amount = ids.reduce((a, l) => a + this.worth(s, l, back[l]!), 0), late = this.now() - s.day! > this.limit("return_days") * TL_DAY_S; if ((amount > this.limit("refund_alone") || late || by === s.by) && !this.boss(by)) { const w = this.yes(by, yes); if (w) return tlNo(w); }
    if (swap) { for (const l of ids) s.back[l] = (s.back[l] ?? 0) + back[l]!; this.stored[swap] = (this.stored[swap] ?? 0) + amount; const ways = [{ id: "swap", way: "store_credit", amount, ref: swap }], rid = this.id("r"); this.refunds.push({ id: rid, sale: id, by, till: this.till, at: this.now(), amount, rounding: 0, ways, why, practice: s.practice }); this.say(by, "refunds", { sale: id, amount, yes: yes ?? null }); return { ok: true, id: rid, amount, ways }; }
    const gone: Record<string, number> = {}; for (const f of this.refunds) if (f.sale === id) for (const w of f.ways) gone[w.id] = (gone[w.id] ?? 0) + w.amount; let left = amount; const ways: { id: string; way: string; amount: number; ref?: string }[] = [];
    for (const p of [...s.pays].filter((q) => q.state === "counted" || q.state === "confirmed").sort((a, b) => Number(a.way === "cash") - Number(b.way === "cash"))) { const x = Math.min(left, p.amount - (gone[p.id] ?? 0)); if (x > 0) { ways.push({ id: p.id, way: p.way, amount: x, ...(p.ref ? { ref: p.ref } : {}) }); left -= x; } }
    // the few minor units a coin rounding took away are the shop's: they go back in cash
    if (left > 0) { const c = ways.find((w) => w.way === "cash"); if (c) c.amount += left; else ways.push({ id: "round", way: "cash", amount: left }); }
    // cash goes back in the coins there are, as it came
    let rounding = 0; for (const w of ways) if (w.way === "cash") { const c = tpCash(w.amount, this.shop.cash_step); rounding += c - w.amount; w.amount = c; }
    for (const l of ids) s.back[l] = (s.back[l] ?? 0) + back[l]!; for (const w of ways) if (w.ref && (TILL_RULES.ways.stored as readonly string[]).includes(w.way)) this.stored[w.ref] = (this.stored[w.ref] ?? 0) + w.amount;
    const rid = this.id("r"); this.refunds.push({ id: rid, sale: id, by, till: this.till, at: this.now(), amount, rounding, ways, why, practice: s.practice }); this.say(by, "refunds", { sale: id, amount, yes: yes ?? null }); return { ok: true, id: rid, amount, ways };
  }
  refunds: { id: string; sale: string | null; by: string; till: string; at: number; amount: number; rounding: number; ways: { id: string; way: string; amount: number; ref?: string }[]; why: string; practice: boolean }[] = [];
  /** No receipt: store credit only, at the lowest price of the last weeks, and always with a manager. */
  noReceipt(sku: string, qty: number, card: string, by: string, why: string, yes?: string): TlRes & { amount?: number } {
    const it = this.shop.items.find((x) => x.sku === sku); if (!it) return tlNo("tl_why_item"); if (!tlAmt(qty) || !card) return tlNo("tl_why_amount"); if (!why.trim()) return tlNo("tl_why_reason"); if (!this.boss(by)) { const w = this.yes(by, yes); if (w) return tlNo(w); }
    const now = this.now(), since = now - TL_LIM.no_receipt_days * TL_DAY_S, mine = this.shop.prices.filter((p) => p.sku === sku && (!p.shop || p.shop === this.shop.id) && (!p.area || p.area === this.shop.area) && p.from <= now), was = tpPriceAt(this.shop.prices, sku, since, { shop: this.shop.id, area: this.shop.area }), low = Math.min(...mine.filter((p) => p.from > since).map((p) => p.price), was ?? Infinity);
    if (!Number.isFinite(low)) return tlNo("tl_why_price"); const amount = tpHalf(qty, low, 1000); this.stored[card] = (this.stored[card] ?? 0) + amount; const rid = this.id("r"); this.refunds.push({ id: rid, sale: null, by, till: this.till, at: now, amount, rounding: 0, ways: [{ id: "credit", way: "store_credit", amount, ref: card }], why, practice: this.practice }); this.say(by, "refunds", { amount, yes: yes ?? null }); return { ok: true, id: rid, amount };
  }

  // ------------------------------------------------------------------ the drawer
  /** The till's own clock, in seconds. */
  time(): number { return this.now(); }
  shift(): TlShift | null { return this.shifts.find((x) => x.till === this.till && x.closed === undefined) ?? null; }
  start(by: string, float: number): TlRes { if (!this.person(by)) return tlNo("tl_why_person"); if (this.shift()) return tlNo("tl_why_state"); if (!tlAmt(float, 0)) return tlNo("tl_why_amount"); const h: TlShift = { id: this.id("h"), till: this.till, by, start: float, opened: this.now(), moves: [] }; this.shifts.push(h); return { ok: true, id: h.id }; }
  move(kind: "in" | "out" | "safe" | "open_drawer", amount: number, by: string, why: string, yes?: string): TlRes { const h = this.shift(); if (!h) return tlNo("tl_why_shift"); if (!tlAmt(amount, kind === "open_drawer" ? 0 : 1)) return tlNo("tl_why_amount"); if (!why.trim()) return tlNo("tl_why_reason"); if (kind === "out" && !this.boss(by)) { const w = this.yes(by, yes); if (w) return tlNo(w); } if (kind !== "in" && kind !== "open_drawer" && amount > this.expected(h)) return tlNo("tl_why_over"); h.moves.push({ kind, amount: kind === "open_drawer" ? 0 : amount, by, why, at: this.now() }); if (kind === "open_drawer") this.say(by, "drawer"); return TL_OK; }
  private expected(h: TlShift): number {
    const end = h.closed ?? Infinity, cash = this.sales.filter((s) => s.till === h.till && !s.practice).flatMap((s) => s.pays).filter((p) => p.way === "cash" && p.state === "counted" && p.at >= h.opened && p.at <= end).reduce((a, p) => a + p.amount, 0), out = this.refunds.filter((r) => r.till === h.till && !r.practice && r.at >= h.opened && r.at <= end).flatMap((r) => r.ways).filter((w) => w.way === "cash").reduce((a, w) => a + w.amount, 0);
    return h.start + cash - out + h.moves.reduce((a, m) => a + (m.kind === "in" ? m.amount : m.kind === "open_drawer" ? 0 : -m.amount), 0);
  }
  /** Counted blind: the till says what it expected only after the count is in. A larger difference needs a reason, and the count never changes. */
  count(counted: number, by: string, reason = ""): TlRes & { expected?: number; diff?: number } {
    const h = this.shift(); if (!h) return tlNo("tl_why_shift"); if (!tlAmt(counted, 0)) return tlNo("tl_why_amount"); if (h.counted === undefined) h.counted = counted; else if (h.counted !== counted) return tlNo("tl_why_counted"); if (this.sales.some((s) => s.till === this.till && !s.practice && !s.layby && s.state === "paying")) return tlNo("tl_why_paying");
    const expected = this.expected(h), diff = h.counted - expected; if (Math.abs(diff) > this.limit("count_reason_over") && !reason.trim()) return { ...tlNo("tl_why_reason"), expected, diff }; Object.assign(h, { expected, diff, reason, closed: this.now() }); this.say(by, "count", { amount: diff }); return { ok: true, id: h.id, expected, diff };
  }
  /** What a cashier sees of an open shift: never the expected cash. */
  peek(): { opened: number; sales: number } | null { const h = this.shift(); return h ? { opened: h.opened, sales: this.sales.filter((s) => s.till === this.till && s.state === "done" && !s.practice && s.day! >= h.opened).length } : null; }

  // ------------------------------------------------------------------ stopping an item, joining tills, figures
  stop(sku: string, by: string, why: string): TlRes { if (!this.boss(by)) return tlNo("tl_why_manager"); if (!why.trim()) return tlNo("tl_why_reason"); this.stopped[sku] = { why, by, at: this.now() }; this.say(by, "stopped"); return TL_OK; }
  free(sku: string, by: string): TlRes { if (!this.boss(by)) return tlNo("tl_why_manager"); if (!this.stopped[sku]) return tlNo("tl_why_state"); delete this.stopped[sku]; return TL_OK; }
  /** Another till, or the shop's office, stopped something: the newest word wins. */
  hear(stops: Readonly<Record<string, { why: string; by: string; at: number }>>): void { for (const [k, v] of Object.entries(stops)) if (!this.stopped[k] || this.stopped[k]!.at < v.at) this.stopped[k] = v; }
  /** Who bought a stopped item, as receipts; a name only where the customer is known to the shop. */
  bought(sku: string, from: number): { receipt: string; qty: number; day: number }[] { return this.sales.filter((s) => s.state === "done" && !s.practice && s.day! >= from).flatMap((s) => s.lines.filter((l) => l.sku === sku && l.qty > (s.back[l.id] ?? 0)).map((l) => ({ receipt: s.receipt!, qty: l.qty - (s.back[l.id] ?? 0), day: s.day! }))); }
  signs(now = this.now()): { person: string; sign: string; times: number; most: number }[] { return tlSigns(this.facts, now); }
}

/** What the chosen options add. null when a choice that must be made is missing, or too many are taken. An option may bring its own choices. */
export function tlChoices(it: Pick<TpItem, "choices">, pick: Readonly<Record<string, readonly string[]>>): number | null {
  const seen = new Set<string>(), walk = (list: TpItem["choices"], path: string): number | null => { let sum = 0; for (const c of list ?? []) { const key = path + c.id, p = pick[key] ?? []; seen.add(key); if (p.length < c.least || p.length > c.most) return null; for (const id of p) { const o = c.options.find((x) => x.id === id); if (!o) return null; sum += o.price; } for (const id of new Set(p)) { const more = walk(c.options.find((x) => x.id === id)!.choices, `${key}/${id}/`); if (more === null) return null; sum += more; } } return sum; };
  const sum = walk(it.choices, ""); return sum === null || Object.keys(pick).some((k) => !seen.has(k)) ? null : sum;
}

/** Practice never counts. A person far above the others on enough sales is a sign to look, never an accusation: Please check. */
export function tlSigns(facts: readonly TlFact[], now: number): { person: string; sign: string; times: number; most: number }[] {
  const W = TILL_RULES.watch, F = facts.filter((f) => !f.practice && f.at > now - W.window_days * TL_DAY_S && f.at <= now), n: Record<string, number> = {}, by = (what: string): Record<string, number> => { const o: Record<string, number> = {}; for (const f of F) if (f.what === what) o[f.by] = (o[f.by] ?? 0) + 1; return o; }; Object.assign(n, by("sale")); const who = Object.keys(n).filter((p) => n[p]! >= W.least_sales), out: { person: string; sign: string; times: number; most: number }[] = [];
  for (const sign of W.signs) { const c = by(sign); for (const p of who) { const rest = who.filter((x) => x !== p), s = rest.reduce((a, x) => a + n[x]!, 0), k = rest.reduce((a, x) => a + (c[x] ?? 0), 0); if (!s) continue; const most = Math.floor((W.times * n[p]! * (k + 1)) / s); if ((c[p] ?? 0) > Math.max(2, most)) out.push({ person: p, sign, times: c[p]!, most }); } } return out;
}

/** Many tills, one shop's day. The same sale arriving twice counts once, in whatever order; cash, cards and what came back stand apart. */
export function tlDay(tills: readonly { sales: readonly TlSale[]; refunds: LiveTill["refunds"] }[]): { sales: number; total: number; off: number; tax: number; rounding: number; back: number; ways: Record<string, number>; waiting: number } {
  const S = new Map<string, TlSale>(), R = new Map<string, LiveTill["refunds"][number]>(); for (const t of tills) { for (const s of t.sales) if (!s.practice && s.state === "done") S.set(s.id, s); for (const r of t.refunds) if (!r.practice) R.set(r.id, r); }
  const out = { sales: S.size, total: 0, off: 0, tax: 0, rounding: 0, back: 0, ways: {} as Record<string, number>, waiting: 0 }, W = (w: string, a: number): void => { out.ways[w] = (out.ways[w] ?? 0) + a; };
  for (const s of S.values()) { out.total += s.total!.total; out.off += s.total!.off + s.total!.hand; out.tax += s.total!.tax.reduce((a, x) => a + x.tax, 0); out.rounding += s.rounding; for (const p of s.pays) if (p.state !== "failed") W(p.way, p.amount); } for (const r of R.values()) { out.back += r.amount; out.rounding -= r.rounding; for (const w of r.ways) W(w.way, -w.amount); }
  const all = new Map<string, TlSale>(); for (const t of tills) for (const s of t.sales) if (!s.practice && s.state === "paying") all.set(s.id, s); out.waiting = all.size; return out;
}

/** Self-scanning: is this basket looked at before it goes? By signs first, else by a share of baskets drawn from the basket's own number. */
export function tlLook(s: Pick<TlSale, "removed" | "ages" | "lines">, o: { draw: number; new_shopper: boolean; grams?: { told: number; weighed: number }; age: boolean }): string | null {
  const X = TILL_RULES.self; if (o.age) return "age"; if (o.grams && Math.abs(o.grams.told - o.grams.weighed) > X.weight_off_g) return "weight"; if (s.removed.length >= 3) return "taken_off"; return o.draw % 10_000 < (o.new_shopper ? X.new_bp : X.check_bp) ? "drawn" : null;
}
