/** What the shop's office decides for its tills (LynkPOS; rules in catalog/till.v1.json): items and prices from a day on, offers, limits that may
 *  only be stricter, items stopped at every till at once, the service charge and the smallest coin. An owner or a manager decides; every
 *  change is a line with who and when. Each till reads the same shop, so nothing is copied and nothing drifts apart. Whole numbers only. */
import { TILL } from "./till.generated.js";
import type { TpItem, TpOffer } from "./tillprice.js";
import { LiveTill, tlDay, tlSigns, type TlRes, type TlRole, type TlShop } from "./tilllive.js";

const no = (why: string): TlRes => ({ ok: false, why }), OK: TlRes = { ok: true };
const whole = (n: unknown, least = 0): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= least;
export interface ToRow { sku: string; name: string; price: number; group?: string; age?: number; weight?: boolean; deposit?: number }

export class LiveTillOffice {
  tills: LiveTill[] = []; log: { at: number; by: string; what: string; ref: string }[] = []; service = { bp: 0, from_guests: 1 };
  constructor(readonly shop: TlShop, readonly now: () => number) {}
  private boss(by: string): boolean { const r = this.shop.people.find((p) => p.id === by)?.role; return r === "manager" || r === "owner"; }
  private note(by: string, what: string, ref: string): TlRes { this.log.push({ at: this.now(), by, what, ref }); return OK; }
  till(name: string): LiveTill { let t = this.tills.find((x) => x.till === name); if (!t) { t = new LiveTill(this.shop, name, this.now); t.hear(this.stops); this.tills.push(t); } return t; }

  // ---- items and prices
  /** One new item, or a change of its name and rules. The price is its first one, from now. */
  item(r: ToRow, by: string): TlRes {
    if (!this.boss(by)) return no("tl_why_manager"); const sku = r.sku.trim().toUpperCase(), name = r.name.trim(); if (!/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(sku) || !name) return no("tl_why_item"); if (!whole(r.price, 1)) return no("tl_why_price"); if ((r.age !== undefined && (!whole(r.age, 1) || r.age > 99)) || (r.deposit !== undefined && !whole(r.deposit))) return no("tl_why_amount");
    if (this.shop.items.some((x) => x.sku === sku)) return no("tl_why_twice");
    const it: TpItem = { sku, name, ...(r.group?.trim() ? { group: r.group.trim().toLowerCase() } : {}), ...(r.age ? { age: r.age } : {}), ...(r.weight ? { unit: "weight" as const } : {}), ...(r.deposit ? { deposit: r.deposit } : {}) }; this.shop.items.push(it); this.shop.prices.push({ sku, price: r.price, from: this.now() }); return this.note(by, "item", sku);
  }
  /** A new price from a time on, never in the past: what was sold keeps its price. */
  price(sku: string, price: number, from: number, by: string): TlRes { if (!this.boss(by)) return no("tl_why_manager"); if (!this.shop.items.some((x) => x.sku === sku)) return no("tl_why_item"); if (!whole(price, 1)) return no("tl_why_price"); if (from < this.now()) return no("tl_why_late"); this.shop.prices = this.shop.prices.filter((p) => !(p.sku === sku && p.from === from && !p.shop && !p.area && !p.customers)); this.shop.prices.push({ sku, price, from }); return this.note(by, "price", sku); }
  coming(): { sku: string; price: number; from: number }[] { return this.shop.prices.filter((p) => p.from > this.now()).sort((a, b) => a.from - b.from || (a.sku < b.sku ? -1 : 1)); }

  // ---- offers
  offer(o: TpOffer, by: string): TlRes {
    if (!this.boss(by)) return no("tl_why_manager"); const id = o.id.trim(), known = (s: string): boolean => this.shop.items.some((x) => x.sku === s); if (!id || this.shop.offers.some((x) => x.id === id)) return no("tl_why_name"); if (!whole(o.from) || !whole(o.to) || o.to <= o.from || o.to <= this.now()) return no("tl_why_late"); if ([...(o.skus ?? []), ...(o.with ?? [])].some((s) => !known(s))) return no("tl_why_item");
    const k = o.kind, ok = k === "n_for" ? whole(o.n, 2) && whole(o.price, 1) : k === "n_pay" ? whole(o.n, 2) && whole(o.pay, 1) && o.pay < o.n : k === "percent" ? whole(o.bp, 1) && o.bp <= 10_000 : k === "amount" ? whole(o.off, 1) : k === "together" ? whole(o.price, 1) && !!o.skus?.length && !!o.with?.length : whole(o.least, 1) && (whole(o.off, 1) || (whole(o.bp, 1) && o.bp <= 10_000)); if (!ok) return no("tl_why_amount");
    if (o.from_min !== undefined && !(whole(o.from_min) && whole(o.to_min, 1) && o.from_min < o.to_min && o.to_min <= 1440)) return no("tl_why_hours"); this.shop.offers.push({ ...o, id, ...(o.code ? { code: o.code.replace(/[\s-]/g, "").toUpperCase() } : {}) }); return this.note(by, "offer", id);
  }
  /** Ends now. A basket already being paid keeps what it was promised. */
  endOffer(id: string, by: string): TlRes { if (!this.boss(by)) return no("tl_why_manager"); const o = this.shop.offers.find((x) => x.id === id); if (!o || o.to <= this.now()) return no("tl_why_state"); o.to = this.now(); return this.note(by, "offer_end", id); }

  // ---- the rules at the till
  /** Only stricter than the register, and only by the owner. */
  limits(x: { cashier_bp: number; manager_bp: number; return_days: number; refund_alone: number; count_reason_over: number }, by: string): TlRes {
    if (this.shop.people.find((p) => p.id === by)?.role !== "owner") return no("tl_why_owner"); const L = TILL.limits; if (!Object.values(x).every((n) => whole(n))) return no("tl_why_amount");
    if (x.cashier_bp > L.discount_bp.cashier || x.manager_bp > L.discount_bp.manager || x.cashier_bp > x.manager_bp || x.return_days > L.return_days || x.refund_alone > L.refund_alone || x.count_reason_over > L.count_reason_over) return no("tl_why_stricter");
    this.shop.limits = { discount_bp: { cashier: x.cashier_bp, manager: x.manager_bp }, return_days: x.return_days, refund_alone: x.refund_alone, count_reason_over: x.count_reason_over }; return this.note(by, "limits", "");
  }
  limitsNow(): { cashier_bp: number; manager_bp: number; return_days: number; refund_alone: number; count_reason_over: number } { const L = TILL.limits, S = this.shop.limits, d = (r: TlRole): number => Math.min(L.discount_bp[r], S?.discount_bp?.[r] ?? 10_000); return { cashier_bp: d("cashier"), manager_bp: d("manager"), return_days: Math.min(L.return_days, S?.return_days ?? Infinity), refund_alone: Math.min(L.refund_alone, S?.refund_alone ?? Infinity), count_reason_over: Math.min(L.count_reason_over, S?.count_reason_over ?? Infinity) }; }
  coin(step: number, by: string): TlRes { if (!this.boss(by)) return no("tl_why_manager"); if (!whole(step, 1)) return no("tl_why_amount"); this.shop.cash_step = step; return this.note(by, "coin", String(step)); }
  charge(bp: number, from_guests: number, by: string): TlRes { if (!this.boss(by)) return no("tl_why_manager"); if (!whole(bp) || bp > 3000 || !whole(from_guests, 1)) return no("tl_why_amount"); this.service.bp = bp; this.service.from_guests = from_guests; return this.note(by, "service", String(bp)); }

  // ---- stopped items: every till at once
  stops: Record<string, { why: string; by: string; at: number }> = {};
  stop(sku: string, why: string, by: string): TlRes { if (!this.boss(by)) return no("tl_why_manager"); if (!this.shop.items.some((x) => x.sku === sku)) return no("tl_why_item"); if (this.stops[sku]) return no("tl_why_state"); if (!why.trim()) return no("tl_why_reason"); this.stops[sku] = { why: why.trim(), by, at: this.now() }; for (const t of this.tills) t.hear(this.stops); return this.note(by, "stopped", sku); }
  /** Selling it again is the word of somebody else than who stopped it. */
  free(sku: string, by: string): TlRes { if (!this.boss(by)) return no("tl_why_manager"); const s = this.stops[sku]; if (!s) return no("tl_why_state"); if (s.by === by) return no("tl_why_own"); delete this.stops[sku]; for (const t of this.tills) delete t.stopped[sku]; return this.note(by, "freed", sku); }
  bought(sku: string, days: number): { receipt: string; qty: number; day: number }[] { return this.tills.flatMap((t) => t.bought(sku, this.now() - days * 86_400)).sort((a, b) => b.day - a.day || (a.receipt < b.receipt ? -1 : 1)); }

  // ---- the day
  day(): ReturnType<typeof tlDay> { return tlDay(this.tills); }
  signs(): ReturnType<typeof tlSigns> { return tlSigns(this.tills.flatMap((t) => t.facts), this.now()); }
}
