/** LynkMarket for buyers (MARKETPLACE UPDATE, blueprint 104 and 104.7; section 7 row 104.6): the TypeScript port of core/market.py.
 *  The rules live only in catalog/market.v1.json (ts/src/market.generated.ts); contract/vectors/market.v1.json proves both agree
 *  (`python3 tools/market_vectors.py`). Nothing here reads whether a seller pays: a paid place is the ad part's own labelled row. */
import { MARKET } from "./market.generated.js";

export type MkCategory = keyof typeof MARKET.categories;
export type MkGroup = (typeof MARKET.groups)[number];
export type MkWay = keyof typeof MARKET.ways;
export type MkSort = (typeof MARKET.find.sorts)[number];
export interface MkListing {
  id: string; shop: string; name: string; text?: string; category: string; price: number; currency: string; live: boolean; in_stock: boolean; listed: number;
  ways?: readonly string[]; unit?: { qty_milli: number; per: string }; condition?: string; stars_sum?: number; reviews?: number; metres?: number;
}
export interface MkFilters { group?: string; category?: string; way?: string; currency?: string; price_from?: number; price_to?: number; in_stock?: boolean; condition?: string; stars_from?: number; metres_to?: number }
export interface MkFee { rule: string; fee?: number; base?: number; per_km?: number; most_metres?: number; areas?: Record<string, number>; free_from?: number; by?: string; minutes?: number }
export interface MkShop { own?: MkFee; show_offers?: boolean; pays_up_to?: number; regular_off_bps?: number | null }
export interface MkOffer { id: string; verified: boolean; fee: number; minutes?: number | null; stars?: number | null }
export interface MkChoice { id: string; by: string; fee: number; seller_pays: number; buyer_pays: number; share: number; minutes: number | null; stars: number | null }
export interface MkRow { id: string; price: number; currency: string; unit: { amount: number; per: string } | null; stars: number | null; ways: string[]; best_price: boolean; best_unit: boolean; best_stars: boolean }
export interface MkAlert { kind: string; asked: number; price: number; currency: string; told: number | null }

const F = MARKET.find, MK_DAY = 86_400;
const CATS = MARKET.categories as Record<string, { group: string; kind: keyof typeof MARKET.kinds; opens_in?: string }>;
/** Whole-number division rounded half up, exact for every amount (amounts are never negative). */
const mkHalfUp = (top: bigint, bottom: bigint): number => Number((2n * top + bottom) / (2n * bottom));
const mkWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
type Key = readonly (number | string | boolean)[];
const byKey = <T>(key: (x: T) => Key) => (a: T, b: T): number => {
  const x = key(a), y = key(b);
  for (let i = 0; i < x.length; i++) { if (x[i]! < y[i]!) return -1; if (x[i]! > y[i]!) return 1; }
  return 0;
};

/** The categories a shop may list in now; one with its own legal rules stays closed until they are built. */
export const mkOpenCategories = (group?: string): string[] => Object.keys(CATS).filter((c) => !CATS[c]!.opens_in && (group === undefined || CATS[c]!.group === group));
export function mkWays(x: MkListing): string[] {
  const c = CATS[x.category]; if (!c || c.opens_in) return [];
  const allowed: readonly string[] = MARKET.kinds[c.kind];
  return allowed.filter((w) => (x.ways?.length ? x.ways : allowed).includes(w));
}
export const mkShown = (x: MkListing): boolean => x.live && mkWhole(x.price) && mkWays(x).length > 0;

/** The words of a text, for matching: small letters, no accents, split at anything that is not a letter, a mark or a digit. */
export const mkWords = (text: string): string[] => text.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
/** Scripts written without spaces: a match may start inside a run. */
const joined = (w: string): boolean => /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/.test(w);
function score(x: MkListing, asked: readonly string[], label: string): number {
  const name = mkWords(x.name), other = [...mkWords(x.text ?? ""), ...mkWords(label), ...mkWords(x.shop)];
  const starts = (list: readonly string[], q: string): boolean => list.some((w) => w.startsWith(q) || (joined(q) && w.includes(q)));
  let total = 0;
  for (const q of asked) {
    if (name.includes(q)) total += F.score.name_whole; else if (starts(name, q)) total += F.score.name_start; else if (starts(other, q)) total += F.score.other_start; else return 0;
  }
  return total;
}
/** The rating in tenths of a star, or null below the least number of reviews (a rating is never made up). */
export const mkStars = (x: MkListing): number | null => ((x.reviews ?? 0) >= F.rating_from_reviews ? mkHalfUp(10n * BigInt(x.stars_sum ?? 0), BigInt(x.reviews!)) : null);

/** The listings that match every word and every filter, in order; what is priced in another currency than the price filter's is left
 *  out and counted, never converted by guess. */
export function mkFind(listings: readonly MkListing[], query = "", f: MkFilters = {}, sort: string = "best", labels: Record<string, string> = {}): { ids: string[]; other_currency: number } {
  const asked = mkWords([...query].slice(0, F.longest_query).join("")).slice(0, F.most_words);
  if (query.trim() && !asked.length) return { ids: [], other_currency: 0 };
  let other = 0; const kept: { x: MkListing; s: number; stars: number | null; metres: number | null }[] = [];
  for (const x of listings) {
    if (!mkShown(x)) continue;
    const s = asked.length ? score(x, asked, labels[x.category] ?? "") : 0, stars = mkStars(x), metres = x.metres ?? null;
    if ((asked.length && !s) || (f.group && CATS[x.category]!.group !== f.group) || (f.category && x.category !== f.category) || (f.way && !mkWays(x).includes(f.way)) || (f.in_stock && !x.in_stock)
      || (f.condition && x.condition !== f.condition) || (f.stars_from !== undefined && (stars === null || stars < f.stars_from)) || (f.metres_to !== undefined && (metres === null || metres > f.metres_to))) continue;
    if (f.price_from !== undefined || f.price_to !== undefined) {
      if (x.currency !== f.currency) { other++; continue; }
      if (x.price < (f.price_from ?? 0) || (f.price_to !== undefined && x.price > f.price_to)) continue;
    }
    kept.push({ x, s, stars, metres });
  }
  type K = (typeof kept)[number]; const cur = (k: K): Key => [k.x.currency !== f.currency, k.x.currency];
  const keys: Record<string, (k: K) => Key> = {
    best: (k) => [-k.s, -k.x.listed, k.x.id], newest: (k) => [-k.x.listed, k.x.id], price_low: (k) => [...cur(k), k.x.price, k.x.id], price_high: (k) => [...cur(k), -k.x.price, k.x.id],
    nearest: (k) => [k.metres === null, k.metres ?? 0, k.x.id], rating: (k) => [k.stars === null, -(k.stars ?? 0), -(k.x.reviews ?? 0), k.x.id],
  };
  kept.sort(byKey(Object.hasOwn(keys, sort) ? keys[sort]! : keys["best"]!));
  return { ids: kept.map((k) => k.x.id), other_currency: other };
}
/** How many items each open category has now; an empty category is not offered. */
export function mkCounts(listings: readonly MkListing[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of mkOpenCategories()) { const n = listings.filter((x) => x.category === c && mkShown(x)).length; if (n) out[c] = n; }
  return out;
}
export const mkPublicPage = (n: number): boolean => n >= MARKET.public_page_from;

/** The price of one kilogram, litre, metre or piece, or null when the seller gave no size. */
export function mkUnitPrice(x: MkListing): { amount: number; per: string } | null {
  const u = x.unit; if (!u || !(MARKET.compare.units as readonly string[]).includes(u.per) || !mkWhole(u.qty_milli) || !u.qty_milli) return null;
  return { amount: mkHalfUp(BigInt(x.price) * 1000n, BigInt(u.qty_milli)), per: u.per };
}
/** Two to four different listings side by side; what is best is marked only among those that can truly be compared. */
export function mkCompare(items: readonly MkListing[]): MkRow[] | null {
  if (items.length < MARKET.compare.least || items.length > MARKET.compare.most || new Set(items.map((x) => x.id)).size !== items.length || !items.every(mkShown)) return null;
  const units = items.map(mkUnitPrice), stars = items.map(mkStars), rated = stars.filter((s): s is number => s !== null);
  const oneMoney = new Set(items.map((x) => x.currency)).size === 1, oneUnit = oneMoney && units.every((u) => u !== null) && new Set(units.map((u) => u!.per)).size === 1;
  return items.map((x, i) => ({ id: x.id, price: x.price, currency: x.currency, unit: units[i]!, stars: stars[i]!, ways: mkWays(x), best_price: oneMoney && x.price === Math.min(...items.map((y) => y.price)),
    best_unit: oneUnit && units[i]!.amount === Math.min(...units.map((u) => u!.amount)), best_stars: rated.length > 1 && stars[i] === Math.max(...rated) }));
}

/** The ways every item of one shop's basket shares; `split` when none is shared (each part is then received in its own way). */
export function mkBasketWays(items: readonly MkListing[]): { ways: string[]; split: boolean } {
  const each = items.map(mkWays), ways = Object.keys(MARKET.ways).filter((w) => each.length > 0 && each.every((e) => e.includes(w)));
  return { ways, split: each.length > 0 && !ways.length };
}
/** The seller's own delivery fee, or why it is not offered here. A distance is charged by each started kilometre. */
export function mkOwnFee(r: MkFee, goods: number, metres: number | null = null, area: string | null = null): { fee: number } | { why: string } {
  let fee = 0;
  if (!(MARKET.delivery.rules as readonly string[]).includes(r.rule)) return { why: "not_offered" };
  if (r.rule === "distance") {
    if (metres === null) return { why: "no_place" };
    if (metres > r.most_metres!) return { why: "too_far" };
    fee = r.base! + r.per_km! * Math.ceil(metres / 1000);
  } else if (r.rule === "area") {
    if (area === null) return { why: "no_place" };
    if (!Object.hasOwn(r.areas!, area)) return { why: "not_there" };
    fee = r.areas![area]!;
  } else if (r.rule === "fixed") fee = r.fee!;
  return { fee: r.free_from !== undefined && goods >= r.free_from ? 0 : fee };
}
/** What the buyer may choose between, cheapest first, each with its whole fee, who pays it, its time and rating. LynkOmni's share is
 *  part of the fee, never added to it, and only on a delivery LynkOmni matched. */
export function mkDeliveryChoices(shop: MkShop, goods: number, metres: number | null = null, area: string | null = null, offers: readonly MkOffer[] = [], shareBps = 0): { choices: MkChoice[]; closed: string | null } {
  const out: MkChoice[] = []; let closed: string | null = null;
  if (shop.own) {
    const r = mkOwnFee(shop.own, goods, metres, area);
    if ("fee" in r) out.push({ id: "own", by: shop.own.by ?? "own_rider", fee: r.fee, seller_pays: 0, buyer_pays: r.fee, share: 0, minutes: shop.own.minutes ?? null, stars: null }); else closed = r.why;
  }
  for (const o of shop.show_offers ? offers : []) {
    if (!o.verified || !mkWhole(o.fee)) continue;
    const pays = Math.min(o.fee, shop.pays_up_to ?? 0);
    out.push({ id: o.id, by: "matched", fee: o.fee, seller_pays: pays, buyer_pays: o.fee - pays, share: mkHalfUp(BigInt(o.fee) * BigInt(shareBps), 10_000n), minutes: o.minutes ?? null, stars: o.stars ?? null });
  }
  out.sort(byKey((c) => [c.buyer_pays, c.minutes === null, c.minutes ?? 0, c.id]));
  return { choices: out, closed };
}
/** The full amount before paying, or null when a line or the way is not whole and clear. */
export function mkTotals(lines: readonly { price: number; qty_milli: number }[], way: string, choice: MkChoice | null = null): { goods: number; delivery: number; total: number; cash: boolean } | null {
  const w = (MARKET.ways as Record<string, { cash: boolean; fee: boolean }>)[way];
  if (!w || !lines.length || (choice !== null) !== w.fee || lines.some((x) => !mkWhole(x.price) || !mkWhole(x.qty_milli) || !x.qty_milli)) return null;
  const goods = lines.reduce((s, x) => s + mkHalfUp(BigInt(x.price) * BigInt(x.qty_milli), 1000n), 0), delivery = choice?.buyer_pays ?? 0;
  return { goods, delivery, total: goods + delivery, cash: w.cash };
}

/** Whether a message the person asked for goes out now: once for each lower price, and once when an item is back. */
export function mkAlertDue(a: MkAlert, x: MkListing, now: number): boolean {
  if (now >= a.asked + MARKET.alerts.days * MK_DAY || !mkShown(x) || x.currency !== a.currency || !x.in_stock) return false;
  return a.kind === "price_drop" ? x.price < (a.told === null ? a.price : Math.min(a.told, a.price)) : a.kind === "back_in_stock" && a.told === null;
}
/** Today's price beside the price paid then. */
export function mkBuyAgain(line: { price: number; currency: string }, x: MkListing | null): { state: string; price: number | null } {
  if (!x || !mkShown(x)) return { state: "gone", price: null };
  if (!x.in_stock) return { state: "out_of_stock", price: x.price };
  if (x.currency !== line.currency) return { state: "other_currency", price: x.price };
  return { state: x.price === line.price ? "same" : x.price < line.price ? "lower" : "higher", price: x.price };
}

// ---- orders: the same rules as core/market.py; the cloud alone moves an order, a screen only asks
export type MkStep = keyof typeof MARKET.orders.steps;
const STEPS = MARKET.orders.steps as Record<string, { state: string; to: readonly string[] }>;
/** null when this side may move the order now, otherwise why not. */
export function mkMayMove(step: MkStep, to: MkStep, who: "buyer" | "shop" | "cloud"): null | "ended" | "not_yours" | "not_now" {
  const s = STEPS[step]!;
  if (!s.to.length) return "ended";
  if (!(MARKET.orders.by[who] as readonly string[]).includes(to)) return "not_yours";
  return !s.to.includes(to) || (who === "buyer" && !(MARKET.orders.buyer_may_cancel as readonly string[]).includes(step)) ? "not_now" : null;
}
/** All that was paid, delivery included, as soon as the order ends without being received; otherwise 0. */
export const mkOwedBack = (paid: number, step: MkStep): number => (!STEPS[step]!.to.length && step !== "received" ? paid : 0);
/** The one of the five states a person sees for this step. */
export const mkShownState = (step: MkStep): string => STEPS[step]!.state;

// ---- problems, returns and reviews: the same rules as core/market.py
export interface MkLine { listing: string; price: number; qty_milli: number }
export interface MkReturnRule { days: number; who_pays: string }
const CONTACT = /[^\s@]+@[^\s@]+\.[^\s@]+|https?:\/\/|www\.|(?:\p{Nd}[\s().-]*){7,}/u, MK_HOUR = 3600;
export const mkLineValue = (l: MkLine): number => mkHalfUp(BigInt(l.price) * BigInt(l.qty_milli), 1000n);
/** What a buyer may report now. `since` is when it was received, or placed while it is still to come. */
export function mkProblemKinds(step: MkStep, since: number, now: number): string[] {
  if (step === "received" && now >= since + MARKET.problems.days * MK_DAY) return [];
  return Object.entries(MARKET.problems.kinds as Record<string, { steps: readonly string[]; after_hours?: number }>).filter(([, k]) => k.steps.includes(step) && now >= since + (k.after_hours ?? 0) * MK_HOUR).map(([k]) => k);
}
/** The most that may be given back for the chosen items: what they cost, with the delivery when every item is meant, never more than is left. */
export function mkMostBack(lines: readonly MkLine[], delivery: number, already: number, picked: readonly string[]): number {
  const all = lines.every((l) => picked.includes(l.listing)), sum = (x: readonly MkLine[]): number => x.reduce((n, l) => n + mkLineValue(l), 0);
  return Math.max(0, Math.min(sum(lines.filter((l) => picked.includes(l.listing))) + (all ? delivery : 0), sum(lines) + delivery - already));
}
export const mkOverdue = (askedAt: number, now: number): boolean => now >= askedAt + MARKET.problems.answer_hours * MK_HOUR;
export const mkReturnRuleOk = (r: MkReturnRule | null | undefined): boolean => !!r && mkWhole(r.days) && r.days > 0 && r.days <= MARKET.returns.most_days && (MARKET.returns.who_pays as readonly string[]).includes(r.who_pays);
/** null when this item can go back now, otherwise why not. The rule is the one on the day it was bought. */
export function mkMayReturn(rule: MkReturnRule | null | undefined, category: string, receivedAt: number, now: number): null | "not_this_kind" | "no_returns" | "too_late" {
  if (!(MARKET.returns.kinds as readonly string[]).includes(CATS[category]?.kind ?? "")) return "not_this_kind";
  if (!mkReturnRuleOk(rule)) return "no_returns";
  return now >= receivedAt + rule!.days * MK_DAY ? "too_late" : null;
}
/** null when the review can be shown, otherwise why not. */
export function mkReviewProblem(stars: number, text: string): null | "stars" | "too_long" | "contact_details" {
  if (!mkWhole(stars) || stars < 1 || stars > MARKET.reviews.stars) return "stars";
  if ([...text].length > MARKET.reviews.longest_text) return "too_long";
  return CONTACT.test(text) ? "contact_details" : null;
}
export const mkMayReview = (step: MkStep, receivedAt: number, now: number): boolean => step === "received" && now < receivedAt + MARKET.reviews.days * MK_DAY;

// ---- regular orders: the same rules as core/market.py
export type MkEvery = (typeof MARKET.regular.every)[number];
/** The day (counted from 1 January 1970) of the n-th order; a month keeps its day, or takes its last one. */
export function mkRegularDay(first: number, every: MkEvery, n: number): number {
  if (every !== "month") return first + n * (every === "week" ? 7 : 14);
  const d = new Date(first * MK_DAY * 1000), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, last = Date.UTC(y, m + 1, 0) / 1000 / MK_DAY;
  return Math.min(Date.UTC(y, m, 1) / 1000 / MK_DAY + d.getUTCDate() - 1, last);
}
/** One item's price in a regular order: the shop's own discount, rounded once, half up. */
export const mkRegularPrice = (price: number, offBps: number): number => price - mkHalfUp(BigInt(price) * BigInt(offBps), 10000n);
export const mkMayRepeat = (items: readonly { category: string }[]): boolean => items.length > 0 && items.every((x) => (MARKET.regular.kinds as readonly string[]).includes(CATS[x.category]?.kind ?? ""));
export const mkRegularMost = (total: number, pct: number): number => total + mkHalfUp(BigInt(total) * BigInt(pct), 100n);

// ---- the shop's own side: the same rules as core/market.py
export type MkShopAct = MkStep | "hand_over" | "done_online";
/** What the shop may do with an order now, the good way first. Handing over needs the buyer's own code. */
export function mkShopNext(step: MkStep, way: string): MkShopAct[] {
  switch (step) {
    case "placed": return ["accepted", "refused"];
    case "accepted": return ["ready", "failed"];
    case "ready": return [way === "delivery" ? "on_the_way" : way === "online" ? "done_online" : "hand_over", "failed"];
    case "on_the_way": return ["hand_over", "failed"];
    default: return [];
  }
}
export const mkFewer = (n: number): boolean => n > 0 && n < MARKET.seller_figures.smallest;
export const mkPerHundred = (part: number, all: number): number | null => (all >= MARKET.seller_figures.smallest && part <= all ? mkHalfUp(1000n * BigInt(part), BigInt(all)) : null);
export function mkChange(now: number, before: number): number | null {
  if (before < MARKET.seller_figures.smallest) return null;
  return (now >= before ? 1 : -1) * mkHalfUp(100n * BigInt(Math.abs(now - before)), BigInt(before));
}
