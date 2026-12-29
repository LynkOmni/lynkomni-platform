/** A shop's offers and codes on LynkMarket, prices for larger numbers and the price before (catalog/market.v1.json offers). What comes off
 *  is worked out by the one offer engine, the same as at the till (ts/src/tillprice.ts). The Python reference is core/market_offers.py;
 *  contract/vectors/market.v1.json (shop_offers) proves both agree. Words: ts/src/marketofferview.ts. */
import { MARKET } from "./market.generated.js";
import { TILL_RULES } from "./till.generated.js";
import { tpHalf, tpTotal } from "./tillprice.js";
import type { TpLine, TpOffer } from "./tillprice.js";
import type { MkListing } from "./market.js";

const MO_RULES = MARKET.offers, MO_DAY = 86_400, MO_CODE = new RegExp(`^[A-Z0-9]{${MO_RULES.code.least},${MO_RULES.code.longest}}$`);
/** An offer of one shop: the till's offer, with a code the buyer types or none, and once for each buyer or not. */
export interface MoOffer extends TpOffer { shop?: string; once?: boolean }
export type MoItem = Pick<MkListing, "id" | "category" | "price"> & { listed?: number; prices?: readonly (readonly [number, number] | readonly number[])[]; steps?: readonly MoStep[] };
export interface MoStep { from: number; price: number }
export type MoLine = readonly [MoItem, number];
export type MoWhy = "unknown" | "not_yet" | "over" | "used_up" | "used_before" | "not_these" | "spend_more";
export type MoBad = "kind" | "days" | "code" | "most" | "amount" | "percent" | "items" | "price" | "no_saving" | "group";

const moWhole = (n: number | undefined | null): n is number => Number.isInteger(n) && n! >= 0;
export const moCodeOf = (text: string): string => text.replace(/[\s-]/g, "").toUpperCase();
/** Alcohol and pharmacy items have rules of their own and are never in an offer. */
export const moTakesPart = (x: { category: string }): boolean => !(MARKET.categories as Record<string, { rules?: string }>)[x.category]?.rules;
export const moIn = (o: MoOffer, x: MoItem): boolean => (!o.skus && !o.groups) || !!o.skus?.includes(x.id) || !!o.groups?.includes(x.category);
/** Why this offer cannot be kept, or null. items: the shop's listings. */
export function moProblem(o: MoOffer, items: readonly MoItem[]): MoBad | null {
  if (!(TILL_RULES.offers.kinds as readonly string[]).includes(o.kind)) return "kind";
  if (!moWhole(o.from) || !moWhole(o.to) || o.to <= o.from || o.to - o.from > MO_RULES.longest_days * MO_DAY) return "days";
  if (o.code && !MO_CODE.test(o.code)) return "code";
  if (o.most !== undefined && (!moWhole(o.most) || !o.most)) return "most";
  const bpOk = moWhole(o.bp) && o.bp >= MO_RULES.percent_least_bp && o.bp <= MO_RULES.percent_most_bp;
  if (o.kind === "spend") return !moWhole(o.least) || !o.least ? "amount" : o.bp !== undefined ? (bpOk ? null : "percent") : moWhole(o.off) && o.off > 0 && o.off < o.least ? null : "amount";
  const mine = items.filter((x) => moTakesPart(x) && moIn(o, x)); if (!mine.length) return "items"; const low = Math.min(...mine.map((x) => x.price));
  if (o.kind === "percent") return bpOk ? null : "percent";
  if (o.kind === "amount") return moWhole(o.off) && o.off > 0 && o.off < low ? null : "amount";
  if (o.kind === "together") { const mate = items.filter((x) => moTakesPart(x) && o.with?.includes(x.id)).map((x) => x.price); return !mate.length ? "items" : !moWhole(o.price) || !o.price ? "price" : o.price < low + Math.min(...mate) ? null : "no_saving"; }
  if (!moWhole(o.n) || o.n < 2 || o.n > MO_RULES.group_most) return "group";
  if (o.kind === "n_pay") return moWhole(o.pay) && o.pay >= 1 && o.pay < o.n ? null : "group";
  return !moWhole(o.price) || !o.price ? "price" : o.price < o.n * low ? null : "no_saving";
}
/** The price of one when this many are bought: the furthest step reached. */
export const moStepPrice = (price: number, steps: readonly MoStep[] | undefined, qtyMilli: number): number => (steps ?? []).reduce((p, s) => (qtyMilli >= s.from * 1000 ? s.price : p), price);
/** number, price or null: each step for more pieces and a lower price than the one before. */
export function moStepsProblem(price: number, steps: readonly MoStep[]): "number" | "price" | null {
  let n = 1, p = price; if (steps.length > MO_RULES.steps_most) return "number";
  for (const s of steps) { if (!moWhole(s.from) || s.from <= n) return "number"; if (!moWhole(s.price) || !s.price || s.price >= p) return "price"; n = s.from; p = s.price; }
  return null;
}
const moLines = (lines: readonly MoLine[]): TpLine[] => lines.map(([x, qty]) => ({ id: x.id, sku: x.id, qty, unit: x.price, extra: 0, group: x.category, tax: "", deposit: 0, hand_bp: 0, no_offers: !moTakesPart(x) }));
export interface MoOff { off: number[]; sum: number; offers: Record<string, number> }
/** What comes off each line now, in the mix that saves the buyer most. An offer once for each buyer and used is left out by the caller. */
export function moOff(lines: readonly MoLine[], offers: readonly MoOffer[], now: number, codes: readonly string[] = [], used: Readonly<Record<string, number>> = {}): MoOff {
  const t = tpTotal(moLines(lines), offers, { at: now, day: 1, minute: 0, codes, used }); return { off: t.lines.map((l) => l.off), sum: t.off, offers: t.offers };
}
/** Why a typed code takes nothing off, or null when it counts. before: offers this buyer used already. */
export function moCodeAnswer(offers: readonly MoOffer[], typed: string, lines: readonly MoLine[], now: number, used: Readonly<Record<string, number>> = {}, before: readonly string[] = []): MoWhy | null {
  const code = moCodeOf(typed), o = code ? offers.find((x) => x.code === code) : undefined; if (!o) return "unknown";
  if (now < o.from) return "not_yet"; if (now >= o.to) return "over"; if (o.most !== undefined && (used[o.id] ?? 0) >= o.most) return "used_up"; if (o.once && before.includes(o.id)) return "used_before";
  return moOff(lines, [o], now, [code]).sum ? null : o.kind === "spend" ? "spend_more" : "not_these";
}
/** One piece now with the best offer that needs no code and no second piece. */
export function moOnePrice(x: MoItem, offers: readonly MoOffer[], now: number, price = x.price): { price: number; offer: string | null } {
  let best = { price, offer: null as string | null }; if (!moTakesPart(x)) return best;
  for (const o of offers) { if ((o.kind !== "percent" && o.kind !== "amount") || o.code || now < o.from || now >= o.to || !moIn(o, x)) continue; const p = price - (o.kind === "percent" ? tpHalf(price, o.bp!, 10_000) : Math.min(price, o.off!)); if (p < best.price) best = { price: p, offer: o.id }; }
  return best;
}
/** The lowest price anybody could pay for one piece in the 30 days before `since`, offers of that time included; null when it was not on sale. */
export function moBefore(x: MoItem, offers: readonly MoOffer[], since: number): number | null {
  const start = Math.max(since - MO_RULES.before_days * MO_DAY, x.listed ?? 0), past = x.prices ?? []; if (start >= since) return null;
  const at = (t: number): number => past.find((p) => t < p[0]!)?.[1] ?? x.price, inside = (t: number): boolean => t > start && t < since;
  return Math.min(...[start, ...past.map((p) => p[0]!).filter(inside), ...offers.flatMap((o) => [o.from, o.to]).filter(inside)].map((t) => moOnePrice(x, offers, t, at(t)).price));
}
export interface MoShown { price: number; before: number | null; off_bp: number }
/** What stands beside an item. `before` only when buyers really paid more in the 30 days before the offer. */
export function moShown(x: MoItem, offers: readonly MoOffer[], now: number): MoShown {
  const one = moOnePrice(x, offers, now), was = one.offer ? moBefore(x, offers, offers.find((o) => o.id === one.offer)!.from) : null;
  return was === null || was <= one.price ? { price: one.price, before: null, off_bp: 0 } : { price: one.price, before: was, off_bp: Math.floor(((was - one.price) * 10_000) / was) };
}
/** What the offer would have taken off on past orders; an estimate, never a promise. */
export function moEstimate(o: MoOffer, orders: readonly (readonly MoLine[])[]): { orders: number; touched: number; sales: number; off: number } {
  const { code: _c, most: _m, once: _o, ...rest } = o, plain: MoOffer = { ...rest, from: 0, to: 1 }, out = { orders: orders.length, touched: 0, sales: 0, off: 0 };
  for (const lines of orders) { const less = moOff(lines, [plain], 0).sum; out.sales += lines.reduce((n, [x, q]) => n + tpHalf(x.price, q, 1000), 0); out.touched += less ? 1 : 0; out.off += less; }
  return out;
}
