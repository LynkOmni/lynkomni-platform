/** LynkMarket for buyers (MARKETPLACE UPDATE, blueprint 104 and 104.7; section 7 row 104.6): the TypeScript port of core/market.py.
 *  The rules live only in catalog/market.v1.json (ts/src/market.generated.ts); contract/vectors/market.v1.json proves both agree
 *  (`python3 tools/market_vectors.py`). Nothing here reads whether a seller pays: a paid place is the ad part's own labelled row. */
import type { PlLook } from "./picturelook.js";
import { MARKET } from "./market.generated.js";
import type { MrFacts, MrNo } from "./marketrules.js";

export type MkCategory = keyof typeof MARKET.categories;
export type MkGroup = (typeof MARKET.groups)[number];
export type MkWay = keyof typeof MARKET.ways;
export type MkSort = (typeof MARKET.find.sorts)[number];
export interface MkListing {
  id: string; shop: string; name: string; text?: string; category: string; price: number; currency: string; live: boolean; in_stock: boolean; listed: number;
  ways?: readonly string[]; unit?: { qty_milli: number; per: string }; code?: string | null; slug?: string; pic?: string; looks?: readonly PlLook[]; condition?: string; stars_sum?: number; reviews?: number; metres?: number;
  /** One of an item's sizes, colours and the like (ts/src/marketchoice.ts): the same group for all of them, the name without the choice, and the choice itself. */ group?: string; title?: string; pick?: Record<string, string>; /** More pictures than the first one. */ pics?: readonly string[];
  /** Its first day of sale, while it can only be ordered ahead (ts/src/marketahead.ts). */ from_day?: number | null;
  /** What the shop says goes well with it (ts/src/markethelps.ts). */ goes?: readonly string[];
  /** Prices for larger numbers, and every earlier price with the day it ended (ts/src/marketoffers.ts). */ steps?: readonly { from: number; price: number }[]; prices?: readonly (readonly number[])[];
  /** What it holds, by weight, how long it stays hot (ts/src/marketrules.ts); `open` and `rule`: what the cloud says of alcohol and pharmacy items now. */ facts?: MrFacts; open?: boolean; rule?: { no?: MrNo | null; delivery?: boolean; age?: number };
}
export interface MkFilters { group?: string; category?: string; way?: string; currency?: string; price_from?: number; price_to?: number; in_stock?: boolean; condition?: string; stars_from?: number; metres_to?: number }
export interface MkFee { rule: string; fee?: number; base?: number; per_km?: number; most_metres?: number; areas?: Record<string, number>; free_from?: number; by?: string; minutes?: number }
export interface MkShop { own?: MkFee; show_offers?: boolean; pays_up_to?: number; regular_off_bps?: number | null }
export interface MkOffer { id: string; verified: boolean; fee: number; minutes?: number | null; stars?: number | null }
export interface MkChoice { id: string; by: string; fee: number; seller_pays: number; buyer_pays: number; share: number; minutes: number | null; stars: number | null }
export interface MkRow { id: string; price: number; currency: string; unit: { amount: number; per: string } | null; stars: number | null; ways: string[]; best_price: boolean; best_unit: boolean; best_stars: boolean }
export interface MkAlert { kind: string; asked: number; price: number; currency: string; told: number | null }

const F = MARKET.find, MK_DAY = 86_400;
const CATS = MARKET.categories as Record<string, { group: string; kind: keyof typeof MARKET.kinds; rules?: string }>;
/** Whole-number division rounded half up, exact for every amount (amounts are never negative). */
export const mkHalfUp = (top: bigint, bottom: bigint): number => Number((2n * top + bottom) / (2n * bottom));
const mkWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
type Key = readonly (number | string | boolean)[];
const byKey = <T>(key: (x: T) => Key) => (a: T, b: T): number => {
  const x = key(a), y = key(b);
  for (let i = 0; i < x.length; i++) { if (x[i]! < y[i]!) return -1; if (x[i]! > y[i]!) return 1; }
  return 0;
};

/** The categories a shop may list in now; one with its own rules (ts/src/marketrules.ts) is shown only from a shop that may sell it. */
export const mkOpenCategories = (group?: string): string[] => Object.keys(CATS).filter((c) => group === undefined || CATS[c]!.group === group);
export function mkWays(x: MkListing): string[] {
  const c = CATS[x.category]; if (!c || (c.rules && !x.open)) return [];                // alcohol and pharmacy items: only while the law and the licence stand
  const allowed: readonly string[] = MARKET.kinds[c.kind];
  return allowed.filter((w) => (x.ways?.length ? x.ways : allowed).includes(w));
}
export const mkShown = (x: MkListing): boolean => x.live && mkWhole(x.price) && mkWays(x).length > 0;

/** The words of a text, for matching: small letters, no accents, split at anything that is not a letter, a mark or a digit. */
export const mkWords = (text: string): string[] => text.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
/** Scripts written without spaces: a match may start inside a run. */
export const mkJoined = (w: string): boolean => /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/.test(w);
function score(x: MkListing, asked: readonly string[], label: string): number {
  const name = mkWords(x.name), other = [...mkWords(x.text ?? ""), ...mkWords(label), ...mkWords(x.shop)];
  const starts = (list: readonly string[], q: string): boolean => list.some((w) => w.startsWith(q) || (mkJoined(q) && w.includes(q)));
  let total = 0;
  for (const q of asked) {
    if (name.includes(q)) total += F.score.name_whole; else if (starts(name, q)) total += F.score.name_start; else if (starts(other, q)) total += F.score.other_start; else return 0;
  }
  return total;
}
/** How well a text by itself matches every word asked, or 0 (ts/src/markethelps.ts). */
export const mkFit = (text: string, asked: readonly string[]): number => score({ name: text, shop: "" } as MkListing, asked, "");
/** The rating in tenths of a star, or null below the least number of reviews (a rating is never made up). */
export const mkStars = (x: MkListing): number | null => ((x.reviews ?? 0) >= F.rating_from_reviews ? mkHalfUp(10n * BigInt(x.stars_sum ?? 0), BigInt(x.reviews!)) : null);

/** A product's own number (the one under its barcode: 8, 12, 13 or 14 digits) as 14 digits, or null when it is not one. */
export function mkProductCode(text: string | null | undefined): string | null {
  const n = (text ?? "").normalize("NFKC").replace(/[ -]/g, ""); if (!(MARKET.picture.code_digits as readonly number[]).includes([...n].length) || !/^\p{Nd}+$/u.test(n)) return null;
  const d = mkDigits(n); return [...d].reverse().reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0 && Number(d) ? d.padStart(14, "0") : null;
}
/** The listings that match every word and every filter, in order; what is priced in another currency than the price filter's is left
 *  out and counted, never converted by guess. */
/** The last part of an item's address: its readable name (made by the cloud, core/readable.py), then the id that decides. */
export const mkItemPart = (x: Pick<MkListing, "id" | "slug">): string => (x.slug ? `${x.slug}-${x.id}` : x.id);
/** The id in the last part of an address, read in any case, or null. */
export const mkItemId = (part: string): string | null => /^(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?(LOLST-\d{4}-\d{4}-\d{4})$/i.exec(part)?.[1]?.toUpperCase() ?? null;
export function mkFind(listings: readonly MkListing[], query = "", f: MkFilters = {}, sort: string = "best", labels: Record<string, string> = {}): { ids: string[]; other_currency: number } {
  const asked = mkWords([...query].slice(0, F.longest_query).join("")).slice(0, F.most_words);
  if (query.trim() && !asked.length) return { ids: [], other_currency: 0 };
  const code = mkProductCode(query);                                   // a product's number finds only that product
  let other = 0; const kept: { x: MkListing; s: number; stars: number | null; metres: number | null }[] = [];
  for (const x of listings) {
    if (!mkShown(x)) continue;
    const s = code ? Number(mkProductCode(x.code) === code) : asked.length ? score(x, asked, labels[x.category] ?? "") : 0, stars = mkStars(x), metres = x.metres ?? null;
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
  const had = new Set<string>(), ids = kept.filter(({ x }) => !x.group || (!had.has(x.group) && !!had.add(x.group))).map((k) => k.x.id);   // an item with choices stands once, as its best match (ts/src/marketchoice.ts)
  return { ids, other_currency: other };
}
/** How many items each open category has now; an empty category is not offered. */
export function mkCounts(listings: readonly MkListing[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of mkOpenCategories()) { const n = new Set(listings.filter((x) => x.category === c && mkShown(x)).map((x) => x.group ?? x.id)).size; if (n) out[c] = n; }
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
export function mkTotals(lines: readonly { price: number; qty_milli: number; off?: number }[], way: string, choice: MkChoice | null = null): { goods: number; delivery: number; total: number; cash: boolean } | null {
  const w = (MARKET.ways as Record<string, { cash: boolean; fee: boolean }>)[way];
  if (!w || !lines.length || (choice !== null) !== w.fee || lines.some((x) => !mkWhole(x.price) || !mkWhole(x.qty_milli) || !x.qty_milli)) return null;
  const goods = lines.reduce((s, x) => s + mkHalfUp(BigInt(x.price) * BigInt(x.qty_milli), 1000n) - (x.off ?? 0), 0), delivery = choice?.buyer_pays ?? 0;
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
export interface MkLine { /** What an offer took off this line. */ off?: number; listing: string; price: number; qty_milli: number }
export interface MkReturnRule { days: number; who_pays: string }
const CONTACT = /[^\s@]+@[^\s@]+\.[^\s@]+|https?:\/\/|www\.|(?:\p{Nd}[\s().-]*){7,}/u, MK_HOUR = 3600;
export const mkLineValue = (l: MkLine): number => mkHalfUp(BigInt(l.price) * BigInt(l.qty_milli), 1000n) - (l.off ?? 0);
/** What a buyer may report now. `since` is when it was received, or placed while it is still to come. */
export function mkProblemKinds(step: MkStep, since: number, now: number): string[] {
  if (step === "received" && now >= since + MARKET.problems.days * MK_DAY) return [];
  return Object.entries(MARKET.problems.kinds as Record<string, { steps: readonly string[]; after_hours?: number }>).filter(([, k]) => k.steps.includes(step) && now >= since + (k.after_hours ?? 0) * MK_HOUR).map(([k]) => k);
}
/** The most that may be given back for the chosen items: what they cost, with the delivery when every item is meant, never more than is left. */
export function mkMostBack(lines: readonly MkLine[], delivery: number, already: number, picked: readonly string[], given: Readonly<Record<string, number>> = {}): number {
  const all = lines.every((l) => picked.includes(l.listing)), sum = (x: readonly MkLine[]): number => x.reduce((n, l) => n + mkLineValue(l), 0);
  return Math.max(0, Math.min(lines.filter((l) => picked.includes(l.listing)).reduce((n, l) => n + Math.max(0, mkLineValue(l) - (given[l.listing] ?? 0)), 0) + (all ? delivery : 0), sum(lines) + delivery - already));
}
/** What has gone back for each item once `amount` more is given for `picked`, so no item is ever paid back twice. */
export function mkSpreadBack(lines: readonly MkLine[], picked: readonly string[], amount: number, given: Readonly<Record<string, number>> = {}): Record<string, number> {
  const out: Record<string, number> = { ...given };
  for (const l of lines) { const n = picked.includes(l.listing) ? Math.min(amount, Math.max(0, mkLineValue(l) - (out[l.listing] ?? 0))) : 0; if (n) { out[l.listing] = (out[l.listing] ?? 0) + n; amount -= n; } }
  return out;
}
export const mkOverdue = (askedAt: number, now: number): boolean => now >= askedAt + MARKET.problems.answer_hours * MK_HOUR;
export const mkReturnRuleOk = (r: MkReturnRule | null | undefined): boolean => !!r && mkWhole(r.days) && r.days > 0 && r.days <= MARKET.returns.most_days && (MARKET.returns.who_pays as readonly string[]).includes(r.who_pays);
/** null when this item can go back now, otherwise why not. The rule is the one on the day it was bought. */
export function mkMayReturn(rule: MkReturnRule | null | undefined, category: string, receivedAt: number, now: number): null | "not_this_kind" | "no_returns" | "too_late" {
  if (!(MARKET.returns.kinds as readonly string[]).includes(CATS[category]?.kind ?? "") || CATS[category]?.rules === "pharmacy") return "not_this_kind";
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
export const mkMayRepeat = (items: readonly { category: string }[]): boolean => items.length > 0 && items.every((x) => (MARKET.regular.kinds as readonly string[]).includes(CATS[x.category]?.kind ?? "") && !CATS[x.category]?.rules);
export const mkRegularMost = (total: number, pct: number): number => total + mkHalfUp(BigInt(total) * BigInt(pct), 100n);

// ---- the shop's own side: the same rules as core/market.py
export type MkShopAct = MkStep | "hand_over" | "done_online";
/** What the shop may do with an order now, the good way first. Handing over needs the buyer's own code. */
/** An accepted order the shop is still preparing after the time it gave itself; without a time it is never called late. */
export const mkOrderLate = (step: MkStep, readyBy: number | null | undefined, now: number): boolean => step === "accepted" && readyBy !== null && readyBy !== undefined && now >= readyBy;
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
export interface MkStanding { kind: "late" | "refused" | "problem"; n: number | null; of: number | null }
/** One shop's orders of the days shown: ready later than promised, refused or not answered, with a problem; null while they are too few. */
export function mkStanding(orders: readonly { step: string; late: boolean; problem: boolean }[]): MkStanding[] {
  const taken = orders.filter((o) => ["ready", "on_the_way", "received", "failed"].includes(o.step)), got = orders.filter((o) => o.step === "received");
  const row = (kind: MkStanding["kind"], of: typeof orders, f: (o: (typeof orders)[number]) => boolean): MkStanding => (of.length >= MARKET.seller_figures.smallest ? { kind, n: of.filter(f).length, of: of.length } : { kind, n: null, of: null });
  return [row("late", taken, (o) => o.late), row("refused", orders, (o) => o.step === "refused" || o.step === "lapsed"), row("problem", got, (o) => o.problem)];
}
export const mkPerHundred = (part: number, all: number): number | null => (all >= MARKET.seller_figures.smallest && part <= all ? mkHalfUp(1000n * BigInt(part), BigInt(all)) : null);
export function mkChange(now: number, before: number): number | null {
  if (before < MARKET.seller_figures.smallest) return null;
  return (now >= before ? 1 : -1) * mkHalfUp(100n * BigInt(Math.abs(now - before)), BigInt(before));
}

// ---- LynkAssist helps a person shop ---------------------------------------------------------------------------------------------
/** Help for a seller with one item (catalog/market.v1.json coach): it advises and changes nothing. */
export interface MkCoachFacts { category: string; in_stock: boolean; text?: string; pictures: number; ways: readonly string[]; unit?: unknown; seen: number | null; orders: number; problems?: Readonly<Record<string, number>> }
export interface MkAdvice { kind: (typeof MARKET.coach.kinds)[number]; what?: string; n?: number }
export function mkCoach(x: MkCoachFacts): MkAdvice[] {
  const C = MARKET.coach, kind = CATS[x.category]!.kind, text = [...(x.text ?? "").trim()].length, out = new Map<string, Omit<MkAdvice, "kind">>();
  if (!x.in_stock) out.set("out_of_stock", {});
  const [what, n] = Object.entries(x.problems ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).reduce<[string, number]>((m, p) => (p[1] > m[1] ? p : m), ["", 0]); if (n >= C.problem_from) out.set("problem", { what, n });
  if (x.pictures < C.pictures_good) out.set(x.pictures ? "few_pictures" : "no_picture", {}); if (text < C.text_good) out.set(text ? "short_text" : "no_text", {});
  const bought = x.seen !== null && x.seen >= C.seen_from ? mkPerHundred(x.orders, x.seen) : null; if (bought !== null && bought < C.bought_low_tenths) out.set("not_bought", {});
  if ((kind === "food" || kind === "goods") && x.ways.length === 1 && x.ways[0] === "pickup") out.set("pickup_only", {}); if (kind === "food" && !x.unit) out.set("no_unit", {});
  return C.kinds.filter((k) => out.has(k)).map((k) => ({ kind: k, ...out.get(k)! })).slice(0, C.most);
}
/** Words that buyers look for and that no name in the shop says. */
export function mkCoachWords(looked: readonly string[], names: readonly string[]): string[] {
  const have = names.map(mkWords), said = (w: string): boolean => have.some((n) => mkWords(w).every((p) => n.some((h) => h.startsWith(p))));
  return looked.filter((w) => mkWords(w).length && !said(w)).slice(0, MARKET.coach.words_most);
}
export interface MkRead { terms: string[]; price_to: number | null; way: string | null }
const HELP = MARKET.helper, SIZES = new Set(HELP.sizes.map((x) => mkWords(x).join("")));
/** Whether what follows a number is a size, and what is left of it: in a script without spaces a size may start a longer run. */
function afterNumber(run: string): [boolean, string] {
  if (SIZES.has(run)) return [true, ""];
  if (mkJoined(run)) for (let n = run.length - 1; n > 0; n--) if (SIZES.has(run.slice(0, n))) return [true, run.slice(n)];
  return [false, run];
}
const mkDigits = (s: string): string => [...s].filter((c) => /\p{Nd}/u.test(c)).map((c) => { let z = c.codePointAt(0)!; const at = z; while (at - z < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1))) z--; return String(at - z); }).join("");
const mkChars = (s: string): number => [...s].length;
/** The listing's own word when a typed word means it: the same start, or the same word with a short ending; null otherwise. */
const HANGUL = /[\u1100-\u11ff]/;                                       // a Korean syllable is up to three letters here
function mkLike(asked: string, word: string): string | null {
  if (asked === word || (mkJoined(asked) && (asked.includes(word) || word.includes(asked)))) return mkChars(word) > 1 || asked === word || /[\u3400-\u9fff]/.test(word) ? word : null;
  if (mkChars(asked) >= HELP.word_from && word.startsWith(asked)) return asked;
  return mkChars(word) >= HELP.word_from && asked.startsWith(word) && mkChars(asked) - mkChars(word) <= HELP.ending * (HANGUL.test(word) ? 3 : 1) ? word : null;
}
/** The words that name a thing: a short word between others (for, and, de, la) names nothing; numbers and sizes neither. */
const mkNaming = (name: string): string[] => mkWords(name).filter((x, i, w) => !/^\p{Nd}+$/u.test(x) && !(/^\p{Nd}/u.test(x) && SIZES.has(x.replace(/^\p{Nd}+/u, ""))) && !(i > 0 && /^\p{Nd}+$/u.test(w[i - 1]!) && SIZES.has(x))).filter((x, i, w) => i === 0 || i === w.length - 1 || mkChars(x) > HELP.word_from || mkJoined(x) || HANGUL.test(x));
const inOrder = (a: string, b: string): number => { const x = [...a], y = [...b]; for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!; if (d) return d; } return x.length - y.length; };
/** What a person asks for in their own words. A number is the most to pay unless a size follows it; a word counts only when a shop uses it. */
export function mkHelpRead(typed: string, listings: readonly MkListing[], labels: Record<string, string>, wayLabels: Record<string, string>, decimals: number): MkRead {
  const text = [...typed].slice(0, F.longest_query).join("").normalize("NFKC"); let price: number | null = null, last = 0; const rest: string[] = [];
  for (const m of text.matchAll(/(\p{Nd}+(?:[.,\u066b\u066c\u00a0\u202f ]\p{Nd}{3}(?!\p{Nd}))*)(?:[.,\u066b](\p{Nd}{1,2})(?!\p{Nd}))?[ \u00a0]*([\p{L}\p{M}\u05f4\u200c]*)/gu)) {
    rest.push(text.slice(last, m.index)); last = m.index + m[0].length;
    const all = mkDigits(m[1]!), part = mkDigits(m[2] ?? ""), [size, left] = afterNumber(mkWords(m[3] ?? "").join(""));
    rest.push(` ${left} `);
    if (size || part.length > decimals || all.length > 12) continue;
    price = Math.max(price ?? 0, Number(all + part.padEnd(decimals, "0"))) || null;
  }
  let asked = mkWords(rest.join("") + text.slice(last));
  const way = Object.keys(MARKET.ways).find((w) => { const l = mkWords(wayLabels[w] ?? ""); return l.length === 1 && asked.includes(l[0]!); }) ?? null;
  if (way) { const l = mkWords(wayLabels[way]!)[0]; asked = asked.filter((a) => a !== l); }
  const known = [...new Set(listings.filter(mkShown).flatMap((x) => [...mkNaming(x.name), ...mkNaming(labels[x.category] ?? "")]))], terms: string[] = [];
  for (const a of asked) {
    const best = known.flatMap((w) => mkLike(a, w) ?? []).sort((x, y) => mkChars(y) - mkChars(x) || inOrder(x, y))[0];
    if (best && !terms.includes(best)) terms.push(best);
  }
  return { terms: terms.slice(0, F.most_words), price_to: price, way };
}
/** Items that fit everything, one for each thing named, the closest above the price, or none: only what can be bought now. */
export function mkHelpSuggest(listings: readonly MkListing[], read: MkRead, currency: string, labels: Record<string, string>): { mode: "all" | "each" | "over" | "none"; ids: string[] } {
  if (!read.terms.length) return { mode: "none", ids: [] };
  const f: MkFilters = { in_stock: true, ...(read.way ? { way: read.way } : {}) }, under: MkFilters = { ...f, currency, ...(read.price_to ? { price_to: read.price_to } : {}) };
  const ids = mkFind(listings, read.terms.join(" "), under, "best", labels).ids; if (ids.length) return { mode: "all", ids: ids.slice(0, HELP.suggest) };
  const near = read.price_to ? mkFind(listings.filter((x) => x.currency === currency), read.terms.join(" "), f, "price_low", labels).ids.slice(0, 1) : [];
  if (near.length) return { mode: "over", ids: near };                     // one thing that is all of it, only dearer, says more than parts of it
  const each: string[] = [];
  if (read.terms.length > 1) for (const w of read.terms) { const id = mkFind(listings, w, under, "best", labels).ids[0]; if (id && !each.includes(id)) each.push(id); }
  return { mode: each.length ? "each" : "none", ids: each };
}
/** The sentences of the shop's own text that hold a word of the question; none when the shop does not say. */
export function mkHelpSay(question: string, text: string): string[] {
  const asked = mkWords(question).filter((w) => mkChars(w) >= HELP.word_from || mkJoined(w));
  return text.split(/(?<=[.!?\u3002\uff01\uff1f\u061f\u0964\u1362])\s*|\n+/).map((p) => (p ?? "").trim()).filter((p) => p && asked.some((a) => mkWords(p).some((w) => mkLike(a, w)))).slice(0, HELP.say);
}
/** For its size, how many of the similar items cost more; null when nothing can truly be compared. */
export function mkHelpValue(x: MkListing, listings: readonly MkListing[]): { cheaper: number; of: number } | null {
  const u = mkUnitPrice(x); if (!u) return null;
  const near = listings.filter((y) => y.id !== x.id && mkShown(y) && y.category === x.category && y.currency === x.currency).map(mkUnitPrice).filter((n) => n !== null && n.per === u.per);
  return near.length ? { cheaper: near.filter((n) => u.amount < n!.amount).length, of: near.length } : null;
}
/** The problem and the items a person's own words name. A kind only when one fits best; nothing is guessed. */
export function mkHelpReport(text: string, lines: readonly { listing: string; name: string }[], kinds: readonly string[], kindLabels: Record<string, string>): { kind: string | null; items: string[] } {
  const said = mkWords(text).filter((w) => mkChars(w) >= HELP.word_from || mkJoined(w));
  const fits = (named: readonly string[]): number => [...new Set(named)].filter((w) => said.some((a) => mkLike(a, w))).length;
  const n = kinds.map((k) => fits(mkWords(kindLabels[k] ?? "").filter((w) => mkChars(w) > HELP.word_from || mkJoined(w)))), top = Math.max(0, ...n), best = top ? kinds.filter((_, i) => n[i] === top) : [];
  return { kind: best.length === 1 ? best[0]! : null, items: lines.filter((l) => fits(mkNaming(l.name))).map((l) => l.listing) };
}
