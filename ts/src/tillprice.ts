/** What a basket costs at the till (LynkPOS; rules in catalog/till.v1.json): prices by shop, area and customer group from a day on, labels of a
 *  scale, offers (three for a price, buy three pay two, a part off, two things together, spend and save) with the best mix for the customer, a
 *  hand discount, deposits on bottles, tax inside or on top, and cash rounded to the coins there are. Pure and offline: the same file runs
 *  on every till, in the cloud and in the tests. Whole minor units, whole thousandths, whole basis points. */
import { TILL_RULES } from "./till.generated.js";

/** top/bottom to the nearest whole number, half up; exact at any size. */
export const tpHalf = (a: number, b: number, bottom: number): number => Number((2n * BigInt(a) * BigInt(b) + BigInt(bottom)) / (2n * BigInt(bottom)));
/** An amount shared by weights, every part whole and the parts adding up to it exactly: the largest remainders take what is left. */
export function tpShare(amount: number, weights: readonly number[]): number[] {
  const all = weights.reduce((a, b) => a + b, 0); if (!all) return weights.map((_, i) => (i ? 0 : amount));
  const raw = weights.map((w) => ({ q: Number((BigInt(amount) * BigInt(w)) / BigInt(all)), r: (BigInt(amount) * BigInt(w)) % BigInt(all) })), out = raw.map((x) => x.q);
  let left = amount - out.reduce((a, b) => a + b, 0); for (const i of raw.map((_, k) => k).sort((x, y) => (raw[y]!.r > raw[x]!.r ? 1 : raw[y]!.r < raw[x]!.r ? -1 : x - y))) { if (!left) break; out[i]! += 1; left--; } return out;
}

export interface TpItem { sku: string; name: string; unit?: "each" | "weight"; tax?: string; group?: string; age?: number; deposit?: number; allergens?: readonly string[]; choices?: readonly TpChoice[]; station?: string; course?: number; no_offers?: boolean; barcode?: string; /** Its number on the labels of the shop's scale. */ scale?: string }
export interface TpChoice { id: string; least: number; most: number; options: readonly { id: string; price: number; choices?: readonly TpChoice[] }[] }
/** A price from a time on: for everybody, for one area, for one shop, or for a group of customers. The nearest one wins, then the newest. */
export interface TpPrice { sku: string; price: number; from: number; area?: string; shop?: string; customers?: string }
export function tpPriceAt(list: readonly TpPrice[], sku: string, at: number, where: { shop: string; area?: string | undefined; customers?: string | undefined }): number | null {
  const near = (p: TpPrice): number => (p.shop ? 4 : 0) + (p.customers ? 2 : 0) + (p.area ? 1 : 0); let best: TpPrice | null = null;
  for (const p of list) if (p.sku === sku && p.from <= at && (!p.shop || p.shop === where.shop) && (!p.area || p.area === where.area) && (!p.customers || p.customers === where.customers) && (!best || near(p) > near(best) || (near(p) === near(best) && p.from >= best.from))) best = p;
  return best?.price ?? null;
}

/** The check digit of an EAN or UPC code. */
export function tpCodeOk(code: string): boolean { if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false; const d = [...code].map(Number), last = d.pop()!; return (10 - (d.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0) % 10)) % 10 === last; }
export interface TpLabel { prefix: string; item: number; value: "price" | "weight" }
/** A label a shop's own scale printed: which item, and its price or its grams. null when it is an ordinary code or its check digit is wrong. */
export function tpLabel(code: string, L: TpLabel): { item: string; price?: number; grams?: number } | null {
  if (code.length !== 13 || !code.startsWith(L.prefix) || !tpCodeOk(code)) return null; const at = L.prefix.length, item = code.slice(at, at + L.item), v = Number(code.slice(at + L.item, 12)); return L.value === "price" ? { item, price: v } : { item, grams: v };
}

export interface TpLine { id: string; sku: string; qty: number; unit: number; extra: number; group: string; tax: string; deposit: number; hand_bp: number; no_offers: boolean }
/** An offer. days: 1 Monday to 7 Sunday; from_min and to_min: minutes of the day, for a happy hour. */
export interface TpOffer { id: string; kind: (typeof TILL_RULES.offers.kinds)[number]; from: number; to: number; skus?: readonly string[]; groups?: readonly string[]; n?: number; pay?: number; price?: number; bp?: number; off?: number; least?: number; with?: readonly string[]; days?: readonly number[]; from_min?: number; to_min?: number; customers?: string; code?: string; most?: number; /** A reward this customer earned: it comes off beside the shop's best offer, never instead of it. */ own?: boolean }
export interface TpAsk { at: number; day: number; minute: number; customers?: string | undefined; codes?: readonly string[]; used?: Readonly<Record<string, number>> }
export const tpOpen = (o: TpOffer, a: TpAsk): boolean => a.at >= o.from && a.at < o.to && (!o.days || o.days.includes(a.day)) && (o.from_min === undefined || (a.minute >= o.from_min && a.minute < o.to_min!)) && (!o.customers || o.customers === a.customers) && (!o.code || (a.codes ?? []).includes(o.code)) && (o.most === undefined || (a.used?.[o.id] ?? 0) < o.most);

interface Unit { line: number; price: number }
/** One offer on what is still free. Whole units only for "n" offers; weighed goods take part in a part off. */
function tpOne(o: TpOffer, L: readonly TpLine[], free: number[], off: number[], hits: Record<string, number>, times = Infinity): number {
  let done = 0;
  const inn = (l: TpLine): boolean => !l.no_offers && !l.hand_bp && ((!o.skus && !o.groups) || !!o.skus?.includes(l.sku) || !!o.groups?.includes(l.group)), gain = (i: number, amount: number): void => { off[i]! += amount; hits[o.id] = (hits[o.id] ?? 0) + amount; };
  if (o.kind === "percent" || o.kind === "amount") { L.forEach((l, i) => { if (!inn(l) || !free[i]) return; const whole = tpHalf(free[i]!, l.unit, 1000), cut = o.kind === "percent" ? tpHalf(whole, o.bp!, 10_000) : Math.min(whole, tpHalf(free[i]!, o.off!, 1000)); if (cut > 0) { gain(i, cut); free[i] = 0; } }); return 0; }
  const units: Unit[] = []; L.forEach((l, i) => { if (inn(l)) for (let k = 0; k < Math.floor(free[i]! / 1000); k++) units.push({ line: i, price: l.unit }); });
  if (o.kind === "together") {
    // each pair takes one free piece of either side, the dearest first; one piece is never both halves
    const side = (i: number, mate: boolean): boolean => { const l = L[i]!; return mate ? !l.no_offers && !l.hand_bp && o.with!.includes(l.sku) : inn(l); }, dearest = (mate: boolean, taken: number): number => { let at = -1; L.forEach((l, i) => { if (side(i, mate) && free[i]! - (i === taken ? 1000 : 0) >= 1000 && (at < 0 || l.unit > L[at]!.unit)) at = i; }); return at; };
    while (done < times) { const a = dearest(false, -1), b = a < 0 ? -1 : dearest(true, a); if (b < 0) break; const x = L[a]!.unit, y = L[b]!.unit, cut = x + y - o.price!; if (cut <= 0) break; const [q] = tpShare(cut, [x, y]); gain(a, q!); gain(b, cut - q!); free[a]! -= 1000; free[b]! -= 1000; done++; }
    return done;
  }
  // dearest first, so each group of n holds things of a like price and the customer saves the most
  units.sort((a, b) => b.price - a.price || a.line - b.line);
  for (let k = 0; k + o.n! <= units.length && done < times; k += o.n!) {
    const g = units.slice(k, k + o.n!), sum = g.reduce((s, u) => s + u.price, 0), cut = o.kind === "n_for" ? sum - o.price! : g.slice(o.pay!).reduce((s, u) => s + u.price, 0); if (cut <= 0) continue;
    tpShare(cut, g.map((u) => u.price)).forEach((c, i) => gain(g[i]!.line, c)); for (const u of g) free[u.line]! -= 1000; done++;
  }
  return done;
}
export interface TpTotal { lines: { id: string; goods: number; off: number; hand: number; net: number }[]; goods: number; off: number; hand: number; deposits: number; tax: { code: string; on: number; tax: number }[]; tax_on_top: number; total: number; offers: Record<string, number> }
/** The whole basket. taxes: basis points by tax code, inside the price or on top of it; the business sets them, nothing here knows a country. */
export function tpTotal(lines: readonly TpLine[], offers: readonly TpOffer[], ask: TpAsk, taxes: { included: boolean; bp: Readonly<Record<string, number>> } = { included: true, bp: {} }): TpTotal {
  const goods = lines.map((l) => tpHalf(l.qty, l.unit, 1000) + tpHalf(l.qty, l.extra, 1000)), open = offers.filter((o) => tpOpen(o, ask)), items = open.filter((o) => o.kind !== "spend");
  let best = { off: lines.map(() => 0), hits: {} as Record<string, number>, sum: 0, order: [] as readonly TpOffer[], caps: {} as Record<string, number>, did: {} as Record<string, number> };
  const run = (order: readonly TpOffer[], caps: Record<string, number> = {}): boolean => {
    const free = lines.map((l) => l.qty), off = lines.map(() => 0), hits: Record<string, number> = {}, did: Record<string, number> = {}; for (const o of order) did[o.id] = tpOne(o, lines, free, off, hits, caps[o.id]);
    const sum = off.reduce((a, b) => a + b, 0); if (sum <= best.sum) return false; best = { off, hits, sum, order, caps, did }; return true; };
  // only offers that touch this basket are tried, in every order while they are few; many: the best saving first
  const alone = items.map((o) => { const free = lines.map((l) => l.qty), off = lines.map(() => 0); tpOne(o, lines, free, off, {}); return { o, sum: off.reduce((a, b) => a + b, 0) }; }).filter((x) => x.sum > 0).sort((a, b) => b.sum - a.sum || (a.o.id < b.o.id ? -1 : 1)).map((x) => x.o);
  const walk = (left: TpOffer[], done: TpOffer[]): void => { if (!left.length) { run(done); return; } left.forEach((o, i) => walk([...left.slice(0, i), ...left.slice(i + 1)], [...done, o])); };
  if (alone.length <= TILL_RULES.offers.tries_most) walk(alone, []); else { run(alone); alone.forEach((o) => run([o, ...alone.filter((x) => x !== o)])); }
  // an offer in groups may be better used fewer times, when another one saves more on what is left
  for (let more = true; more;) { more = false; for (const o of best.order) { const n = best.did[o.id] ?? 0; if (n > 0 && run(best.order, { ...best.caps, [o.id]: n - 1 })) { more = true; break; } } }
  const hand = lines.map((l, i) => tpHalf(goods[i]!, l.hand_bp, 10_000)), after = goods.map((g, i) => g - best.off[i]! - hand[i]!), sum = after.reduce((a, b) => a + b, 0);
  // spend and save: the one that saves most, over everything that may have an offer
  let top: { id: string; cut: number } | null = null; const base = after.map((n, i) => (lines[i]!.no_offers ? 0 : n)), may = base.reduce((a, b) => a + b, 0);
  for (const o of open) if (o.kind === "spend" && !o.own && may >= o.least!) { const cut = Math.min(may, o.bp !== undefined ? tpHalf(may, o.bp, 10_000) : o.off!); if (!top || cut > top.cut) top = { id: o.id, cut }; }
  if (top) best.hits[top.id] = top.cut; let gone = top?.cut ?? 0; for (const o of open) if (o.kind === "spend" && o.own && may - gone >= o.least!) { best.hits[o.id] = o.off!; gone += o.off!; }
  const spend = gone ? tpShare(gone, base) : base.map(() => 0);
  const net = after.map((n, i) => n - spend[i]!), by: Record<string, number> = {}; lines.forEach((l, i) => { by[l.tax] = (by[l.tax] ?? 0) + net[i]!; });
  const tax = Object.keys(by).sort().filter((c) => taxes.bp[c]).map((code) => { const bp = taxes.bp[code]!, on = by[code]!; return { code, on, tax: taxes.included ? on - tpHalf(on, 10_000, 10_000 + bp) : tpHalf(on, bp, 10_000) }; }), top_tax = taxes.included ? 0 : tax.reduce((a, x) => a + x.tax, 0), deposits = lines.reduce((a, l) => a + tpHalf(l.qty, l.deposit, 1000), 0);
  return { lines: lines.map((l, i) => ({ id: l.id, goods: goods[i]!, off: best.off[i]! + spend[i]!, hand: hand[i]!, net: net[i]! })), goods: goods.reduce((a, b) => a + b, 0), off: best.sum + gone, hand: hand.reduce((a, b) => a + b, 0), deposits, tax, tax_on_top: top_tax, total: sum - gone + deposits + top_tax, offers: best.hits };
}
/** Cash to the smallest coin there is (step in minor units), half up. The difference is shown on the receipt and kept apart in the count. */
export const tpCash = (total: number, step: number): number => (step > 1 ? Math.floor((total * 2 + step) / (2 * step)) * step : total);
