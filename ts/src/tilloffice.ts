/** What the shop's office decides for its tills (LynkPOS; rules in catalog/till.v1.json): items and prices from a day on, offers, limits that may
 *  only be stricter, items stopped at every till at once, the service charge and the smallest coin. An owner or a manager decides; every
 *  change is a line with who and when. Each till reads the same shop, so nothing is copied and nothing drifts apart. Whole numbers only. */
import { TILL_RULES } from "./till.generated.js";
import { tpHalf, tpLabel, tpPriceAt, type TpItem, type TpLabel, type TpOffer, type TpPrice } from "./tillprice.js";
import { LiveTill, tlDay, tlSigns, type TlRes, type TlRole, type TlSale, type TlShop } from "./tilllive.js";

const toNo = (why: string): TlRes => ({ ok: false, why }), TO_OK: TlRes = { ok: true };
const toWhole = (n: unknown, least = 0): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= least;
export interface ToPlace { id: string; name: string; area: string }
export interface ToRow { /** Its number on the labels of the scale; it is then sold by weight. */ scale?: string; sku: string; name: string; price: number; group?: string; age?: number; weight?: boolean; deposit?: number }

export class LiveTillOffice {
  tills: LiveTill[] = []; log: { at: number; by: string; what: string; ref: string }[] = []; service = { bp: 0, from_guests: 1 };
  constructor(readonly shop: TlShop, readonly now: () => number) {}
  private boss(by: string): boolean { const r = this.shop.people.find((p) => p.id === by)?.role; return r === "manager" || r === "owner"; }
  private note(by: string, what: string, ref: string): TlRes { this.log.push({ at: this.now(), by, what, ref }); return TO_OK; }
  till(name: string): LiveTill { let t = this.tills.find((x) => x.till === name); if (!t) { t = new LiveTill(this.shop, name, this.now); t.hear(this.stops); this.tills.push(t); } return t; }

  // ---- items and prices
  /** One new item, or a change of its name and rules. The price is its first one, from now. */
  item(r: ToRow, by: string): TlRes {
    if (!this.boss(by)) return toNo("tl_why_manager"); const sku = r.sku.trim().toUpperCase(), name = r.name.trim(); if (!/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(sku) || !name) return toNo("tl_why_item"); if (!toWhole(r.price, 1)) return toNo("tl_why_price"); if ((r.age !== undefined && (!toWhole(r.age, 1) || r.age > 99)) || (r.deposit !== undefined && !toWhole(r.deposit))) return toNo("tl_why_amount");
    if (this.shop.items.some((x) => x.sku === sku)) return toNo("tl_why_twice");
    const scale = (r.scale ?? "").trim(); if (scale && !/^\d{1,6}$/.test(scale)) return toNo("tl_why_item"); if (scale && this.shop.items.some((x) => x.scale !== undefined && Number(x.scale) === Number(scale))) return toNo("tl_why_twice");
    const it: TpItem = { sku, name, ...(r.group?.trim() ? { group: r.group.trim() } : {}), ...(r.age ? { age: r.age } : {}), ...(r.weight ? { unit: "weight" as const } : {}), ...(r.deposit ? { deposit: r.deposit } : {}), ...(scale ? { scale, unit: "weight" as const } : {}) }; this.shop.items.push(it); this.shop.prices.push({ sku, price: r.price, from: this.now() }); return this.note(by, "item", sku);
  }
  /** A new price from a time on, never in the past: what was sold keeps its price. */
  price(sku: string, price: number, from: number, by: string, where: { shop?: string; area?: string; customers?: string } = {}): TlRes {
    if (!this.boss(by)) return toNo("tl_why_manager"); if (!this.shop.items.some((x) => x.sku === sku)) return toNo("tl_why_item"); if (!toWhole(price, 1)) return toNo("tl_why_price"); if (from < this.now()) return toNo("tl_why_late"); if ((where.shop && !this.places.some((p) => p.id === where.shop)) || (where.area && !this.places.some((p) => p.area === where.area))) return toNo("tl_why_shop");
    const w = { ...(where.shop ? { shop: where.shop } : {}), ...(where.area ? { area: where.area } : {}), ...(where.customers?.trim() ? { customers: where.customers.trim() } : {}) }; this.shop.prices = this.shop.prices.filter((p) => !(p.sku === sku && p.from === from && p.shop === w.shop && p.area === w.area && p.customers === w.customers)); this.shop.prices.push({ sku, price, from, ...w }); return this.note(by, "price", sku);
  }
  // ---- the shops of a chain: one list of prices, and each shop reads the nearest one
  places: ToPlace[] = [];
  place(p: { name: string; area?: string }, by: string): TlRes { if (!this.boss(by)) return toNo("tl_why_manager"); const name = p.name.trim(), area = (p.area ?? "").trim(); if (!name) return toNo("crl_why_name"); if (this.places.some((x) => x.name.toLowerCase() === name.toLowerCase())) return toNo("tl_why_twice"); const id = this.places.length ? `S${this.places.length + 1}` : this.shop.id; this.places.push({ id, name, area }); return this.note(by, "place", id); }
  /** What an item costs in every shop now, with the price that counts for everybody and for one group of customers. */
  across(sku: string, customers = ""): { place: ToPlace; price: number | null; group: number | null }[] { const at = this.now(), P = (p: ToPlace, c?: string): number | null => tpPriceAt(this.shop.prices, sku, at, { shop: p.id, area: p.area || undefined, customers: c }); return this.places.map((place) => ({ place, price: P(place), group: customers ? P(place, customers) : null })); }

  // ---- the scale's labels
  label(L: TpLabel, by: string): TlRes { if (!this.boss(by)) return toNo("tl_why_manager"); if (!/^2\d?$/.test(L.prefix) || !toWhole(L.item, 3) || L.item > 6 || L.prefix.length + L.item > 9) return toNo("tl_why_label"); this.shop.labels = [...(this.shop.labels ?? []).filter((x) => !x.prefix.startsWith(L.prefix) && !L.prefix.startsWith(x.prefix)), L]; return this.note(by, "label", L.prefix); }
  /** What a label says, before it is ever sold: the item, its grams and what it costs. null when it is no label of this scale. */
  read(code: string): { name: string; grams: number | null; price: number | null } | null {
    const c = code.replace(/[\s-]/g, ""), L = (this.shop.labels ?? []).find((x) => c.startsWith(x.prefix)), r = L ? tpLabel(c, L) : null, it = r && this.shop.items.find((x) => x.scale !== undefined && x.scale.padStart(L!.item, "0") === r.item); if (!r || !it) return null;
    const kg = tpPriceAt(this.shop.prices, it.sku, this.now(), { shop: this.shop.id, area: this.shop.area }); return { name: it.name, grams: r.grams ?? null, price: r.price ?? (kg === null ? null : tpHalf(r.grams!, kg, 1000)) };
  }

  // ---- after an outage: a till sends all it did, in any order and as often as it likes, and nothing counts twice
  heard: Record<string, number> = {};
  /** A till spoke; what it sends joins by its own numbers. How many sales and returns were new. */
  receive(name: string, sent: { sales: readonly TlSale[]; refunds: LiveTill["refunds"] }): { sales: number; refunds: number } {
    const T = this.till(name), S = new Set(T.sales.map((s) => s.id)), R = new Set(T.refunds.map((r) => r.id)), out = { sales: 0, refunds: 0 }; this.heard[name] = this.now();
    for (const s of sent.sales) { if (!S.has(s.id)) { T.sales.push(s); S.add(s.id); out.sales++; } else { const i = T.sales.findIndex((x) => x.id === s.id); if (T.sales[i]!.state !== "done") T.sales[i] = s; } } for (const r of sent.refunds) if (!R.has(r.id)) { T.refunds.push(r); R.add(r.id); out.refunds++; } return out;
  }
  /** Each till and how long nobody heard from it; a quiet one goes on selling by itself. */
  links(): { till: string; heard: number | null; quiet: boolean }[] { return this.tills.map((t) => { const h = this.heard[t.till] ?? null; return { till: t.till, heard: h, quiet: h !== null && this.now() - h > TILL_RULES.link.quiet_s }; }); }
  coming(): TpPrice[] { return this.shop.prices.filter((p) => p.from > this.now()).sort((a, b) => a.from - b.from || (a.sku < b.sku ? -1 : 1)); }

  // ---- offers
  offer(o: TpOffer, by: string): TlRes {
    if (!this.boss(by)) return toNo("tl_why_manager"); const id = o.id.trim(), known = (s: string): boolean => this.shop.items.some((x) => x.sku === s); if (!id || this.shop.offers.some((x) => x.id === id)) return toNo("tl_why_name"); if (!toWhole(o.from) || !toWhole(o.to) || o.to <= o.from || o.to <= this.now()) return toNo("tl_why_late"); if ([...(o.skus ?? []), ...(o.with ?? [])].some((s) => !known(s))) return toNo("tl_why_item");
    const k = o.kind, ok = k === "n_for" ? toWhole(o.n, 2) && toWhole(o.price, 1) : k === "n_pay" ? toWhole(o.n, 2) && toWhole(o.pay, 1) && o.pay < o.n : k === "percent" ? toWhole(o.bp, 1) && o.bp <= 10_000 : k === "amount" ? toWhole(o.off, 1) : k === "together" ? toWhole(o.price, 1) && !!o.skus?.length && !!o.with?.length : toWhole(o.least, 1) && (toWhole(o.off, 1) || (toWhole(o.bp, 1) && o.bp <= 10_000)); if (!ok) return toNo("tl_why_amount");
    if (o.from_min !== undefined && !(toWhole(o.from_min) && toWhole(o.to_min, 1) && o.from_min < o.to_min && o.to_min <= 1440)) return toNo("tl_why_hours"); this.shop.offers.push({ ...o, id, ...(o.code ? { code: o.code.replace(/[\s-]/g, "").toUpperCase() } : {}) }); return this.note(by, "offer", id);
  }
  /** Ends now. A basket already being paid keeps what it was promised. */
  endOffer(id: string, by: string): TlRes { if (!this.boss(by)) return toNo("tl_why_manager"); const o = this.shop.offers.find((x) => x.id === id); if (!o || o.to <= this.now()) return toNo("tl_why_state"); o.to = this.now(); return this.note(by, "offer_end", id); }

  // ---- the rules at the till
  /** Only stricter than the register, and only by the owner. */
  limits(x: { cashier_bp: number; manager_bp: number; return_days: number; refund_alone: number; count_reason_over: number }, by: string): TlRes {
    if (this.shop.people.find((p) => p.id === by)?.role !== "owner") return toNo("tl_why_owner"); const L = TILL_RULES.limits; if (!Object.values(x).every((n) => toWhole(n))) return toNo("tl_why_amount");
    if (x.cashier_bp > L.discount_bp.cashier || x.manager_bp > L.discount_bp.manager || x.cashier_bp > x.manager_bp || x.return_days > L.return_days || x.refund_alone > L.refund_alone || x.count_reason_over > L.count_reason_over) return toNo("tl_why_stricter");
    this.shop.limits = { discount_bp: { cashier: x.cashier_bp, manager: x.manager_bp }, return_days: x.return_days, refund_alone: x.refund_alone, count_reason_over: x.count_reason_over }; return this.note(by, "limits", "");
  }
  limitsNow(): { cashier_bp: number; manager_bp: number; return_days: number; refund_alone: number; count_reason_over: number } { const L = TILL_RULES.limits, S = this.shop.limits, d = (r: TlRole): number => Math.min(L.discount_bp[r], S?.discount_bp?.[r] ?? 10_000); return { cashier_bp: d("cashier"), manager_bp: d("manager"), return_days: Math.min(L.return_days, S?.return_days ?? Infinity), refund_alone: Math.min(L.refund_alone, S?.refund_alone ?? Infinity), count_reason_over: Math.min(L.count_reason_over, S?.count_reason_over ?? Infinity) }; }
  coin(step: number, by: string): TlRes { if (!this.boss(by)) return toNo("tl_why_manager"); if (!toWhole(step, 1)) return toNo("tl_why_amount"); this.shop.cash_step = step; return this.note(by, "coin", String(step)); }
  charge(bp: number, from_guests: number, by: string): TlRes { if (!this.boss(by)) return toNo("tl_why_manager"); if (!toWhole(bp) || bp > 3000 || !toWhole(from_guests, 1)) return toNo("tl_why_amount"); this.service.bp = bp; this.service.from_guests = from_guests; return this.note(by, "service", String(bp)); }

  // ---- stopped items: every till at once
  stops: Record<string, { why: string; by: string; at: number }> = {};
  stop(sku: string, why: string, by: string): TlRes { if (!this.boss(by)) return toNo("tl_why_manager"); if (!this.shop.items.some((x) => x.sku === sku)) return toNo("tl_why_item"); if (this.stops[sku]) return toNo("tl_why_state"); if (!why.trim()) return toNo("tl_why_reason"); this.stops[sku] = { why: why.trim(), by, at: this.now() }; for (const t of this.tills) t.hear(this.stops); return this.note(by, "stopped", sku); }
  /** Selling it again is the word of somebody else than who stopped it. */
  free(sku: string, by: string): TlRes { if (!this.boss(by)) return toNo("tl_why_manager"); const s = this.stops[sku]; if (!s) return toNo("tl_why_state"); if (s.by === by) return toNo("tl_why_own"); delete this.stops[sku]; for (const t of this.tills) delete t.stopped[sku]; return this.note(by, "freed", sku); }
  bought(sku: string, days: number): { receipt: string; qty: number; day: number }[] { return this.tills.flatMap((t) => t.bought(sku, this.now() - days * 86_400)).sort((a, b) => b.day - a.day || (a.receipt < b.receipt ? -1 : 1)); }

  // ---- the day
  day(): ReturnType<typeof tlDay> { return tlDay(this.tills); }
  signs(): ReturnType<typeof tlSigns> { return tlSigns(this.tills.flatMap((t) => t.facts), this.now()); }
}
