/** LynkCart's basket before paying on a device (section 7): the port of core/cart.py on catalog/checkout.v1.json cart; every case is
 *  proven in contract/vectors/checkout.v1.json. One summary that adds up exactly, discount codes, items offered beside the order, gift
 *  cards with another way, this country's ways to pay, saved ways, the buyer's own currency, subscriptions, a seller's domain, figures
 *  and a fair test of two layouts. Whole minor units only; nothing here asks a provider. */
import { CHECKOUT } from "./checkout.generated.js";

const CART = CHECKOUT.cart, CA_DAY = 86400;
const caInt = (n: unknown, least = 1): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= least;
/** top/bottom to the nearest whole number, half up, exactly at any size a page can hold. */
const caHalf = (a: number, b: number, bottom: number): number => Number((2n * BigInt(a) * BigInt(b) + BigInt(bottom)) / (2n * BigInt(bottom)));
const caFloor = (a: number, b: number, bottom: number): number => Number((BigInt(a) * BigInt(b)) / BigInt(bottom));

export interface CaLine { price: number; qty: number; tax_bp?: number }
export interface CaPromo { off_bp?: number; off?: number; least?: number; ends_at?: number | null; most_uses?: number | null; each_once?: boolean }
export interface CaSummary { lines: { goods: number; discount: number; tax: number; total: number }[]; goods: number; discount: number; tax: number; included: boolean; delivery: number; tip: number; total: number }
/** Shares an amount over whole numbers in proportion, adding up exactly. */
export function caSpread(amount: number, over: readonly number[]): number[] {
  const total = over.reduce((a, b) => a + b, 0); if (!amount || !total) return over.map(() => 0);
  const out = over.map((x) => caFloor(amount, x, total)), rest = over.map((x) => Number((BigInt(amount) * BigInt(x)) % BigInt(total)));
  const left = amount - out.reduce((a, b) => a + b, 0); over.map((_, i) => i).sort((a, b) => rest[b]! - rest[a]! || a - b).slice(0, left).forEach((i) => { out[i]! += 1; });
  return out;
}
export const caOff = (goods: number, p: CaPromo | null | undefined): number => (!p ? 0 : Math.min(goods, p.off_bp !== undefined ? caHalf(goods, p.off_bp, 10000) : p.off ?? 0));
/** Every line rounds once, half up; the discount is shared over the lines so each line's tax is right. Null where the reference refuses. */
export function caSummary(lines: readonly CaLine[], included: boolean, promo: CaPromo | null = null, delivery = 0, tip = 0): CaSummary | null {
  if (!lines.length || lines.length > CART.most_lines || !caInt(delivery, 0) || !caInt(tip, 0) || !lines.every((l) => caInt(l.price, 0) && caInt(l.qty) && caInt(l.tax_bp ?? 0, 0) && (l.tax_bp ?? 0) <= 10000)) return null;
  const goods = lines.map((l) => caHalf(l.price, l.qty, 1000)), sum = (x: readonly number[]): number => x.reduce((a, b) => a + b, 0), cut = caSpread(caOff(sum(goods), promo), goods);
  const out = lines.map((l, i) => { const net = goods[i]! - cut[i]!, bp = l.tax_bp ?? 0, tax = included ? net - caHalf(net, 10000, 10000 + bp) : caHalf(net, bp, 10000); return { goods: goods[i]!, discount: cut[i]!, tax, total: included ? net : net + tax }; });
  return { lines: out, goods: sum(goods), discount: sum(cut), tax: sum(out.map((x) => x.tax)), included, delivery, tip, total: sum(out.map((x) => x.total)) + delivery + tip };
}
/** A typed code as it is compared: capitals, no spaces or hyphens; null when it cannot be one. */
export function caCode(text: string | null | undefined): string | null { const x = (text ?? "").replace(/[\s-]/g, "").toUpperCase(); return x.length >= CART.codes.shortest && x.length <= CART.codes.longest && /^[A-Z0-9]+$/.test(x) ? x : null; }
export function caCodeProblem(p: CaPromo | null, goods: number, uses: number, mine: boolean, now: number): "unknown" | "ended" | "used_up" | "already_used" | "too_small" | null {
  if (!p) return "unknown"; if (typeof p.ends_at === "number" && now >= p.ends_at) return "ended"; if (typeof p.most_uses === "number" && uses >= p.most_uses) return "used_up";
  return p.each_once && mine ? "already_used" : goods < (p.least ?? 0) ? "too_small" : null;
}
/** The items shown beside the order: at most three, never one already in the basket, never on the pay step; none is ever ticked. */
export const caOffers = (offered: readonly string[], basket: readonly string[], step: string): string[] => (step !== "basket" ? [] : offered.filter((x) => !basket.includes(x)).slice(0, CART.offers.most));
/** The gift cards in the buyer's order, each up to what it holds, then what another way pays. */
export function caSplit(total: number, stored: readonly { id: string; held: number }[]): { parts: { id: string; amount: number }[]; rest: number } | null {
  if (!caInt(total, 0) || stored.length > CART.stored.most || new Set(stored.map((s) => s.id)).size !== stored.length) return null;
  let rest = total; const parts: { id: string; amount: number }[] = []; for (const s of stored) { const n = Math.min(rest, Math.max(0, s.held)); if (n) { parts.push({ id: s.id, amount: n }); rest -= n; } } return { parts, rest };
}
/** The country's own ways its signed provider offers: the ones this buyer paid with first, the latest first. */
export function caWays(country: readonly string[], signed: readonly string[], used: readonly string[]): string[] {
  const can = country.filter((w) => signed.includes(w)), mine = [...new Set([...used].reverse())].filter((w) => can.includes(w)); return [...mine, ...can.filter((w) => !mine.includes(w))];
}
export const caSavedUse = (s: { most_paid: number; last_used: number }, amount: number, now: number): "one_tap" | "step_up" => (!s.most_paid || now >= s.last_used + CART.saved.idle_days * CA_DAY || amount > s.most_paid * CART.saved.above_times ? "step_up" : "one_tap");
/** The amount in the buyer's currency from a known, dated rate, held for a short time; null without one: never a guess. */
export function caQuote(amount: number, rate: { num: number; den: number; at: number } | null, now: number): { amount: number; until: number } | null {
  if (!rate || now < rate.at || now >= rate.at + CART.rate.oldest_hours * 3600 || !caInt(amount)) return null; return { amount: Math.max(1, caHalf(amount, rate.num, rate.den)), until: now + CART.rate.hold_minutes * 60 };
}
export const caQuoteOpen = (q: { until: number } | null, now: number): boolean => !!q && now < q.until;
/** What 12 months cost, or null where the payments do not fit 12 months exactly (weeks). */
export const caPlanYear = (every: string, amount: number): number | null => (every === "month" ? 12 * amount : every === "year" ? amount : null);
export interface CaOther { every: string; amount: number; most: number }
export const caPlanOther = (every: string, amount: number, other: CaOther): "every" | "over_most" | null => (other.every === every || caPlanYear(other.every, 1) === null || caPlanYear(every, amount) === null ? "every" : other.amount > other.most ? "over_most" : null);
/** The same 12 months both ways; `less` is what the cheaper one spares. */
export function caPlanCompare(every: string, amount: number, other: CaOther): { this: number; other: number; less: number } { const a = caPlanYear(every, amount)!, b = caPlanYear(other.every, other.amount)!; return { this: a, other: b, less: Math.abs(a - b) }; }
/** Free days without a way to pay: told once in the last days, over by themselves. */
export const caFreeDue = (end: number, today: number, told: boolean): "tell" | "end" | null => (today >= end ? "end" : !told && end - today <= CART.plan.tell_days ? "tell" : null);
export const caPlanOk = (every: string, trial: number, amount: number, most: number): "every" | "trial" | "over_most" | null => (!(CART.plan.every as readonly string[]).includes(every) ? "every" : !caInt(trial, 0) || trial > CART.plan.longest_trial_days ? "trial" : amount > most ? "over_most" : null);
export function caPlanDue(day: number, today: number, told: number | null, amount: number, most: number): "tell" | "pay" | "hold" | "missed" | null {
  if (today < day) return day - today <= CART.plan.tell_days && told === null ? "tell" : null; if (today > day) return "missed"; return amount > most || told === null || amount > told ? "hold" : "pay";
}
/** The host a seller typed, as it is kept, or null: never an address of LynkOmni, a number address or a path. */
export function caDomain(text: string | null | undefined): string | null {
  const h = (text ?? "").trim().toLowerCase().replace(/\.+$/, ""), p = h.split("."); return h.length > 253 || p.length < 2 || !p.every((x) => /^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(x)) || /^\d+$/.test(p.at(-1)!) || h.includes("lynkomni") || h.includes("cruxomni") ? null : h;
}
type CaStep = (typeof CART.figures.steps)[number];
export type CaRow = { key: string } & Record<CaStep, number>;
/** How many of each hundred who opened it paid, in tenths; a group below five is not shown. */
export function caFunnel(rows: readonly CaRow[]): { rows: (CaRow & { paid_of_100: number; lost_at: CaStep | null })[]; hidden: number } {
  const S = CART.figures.steps, least = CART.figures.smallest;
  return { rows: rows.filter((r) => r.opened >= least).map((r) => { let at: CaStep | null = null, most = 0; if (r.opened > r.paid) for (let i = 1; i < S.length; i++) { const n = r[S[i - 1]!] - r[S[i]!]; if (at === null || n > most) { at = S[i]!; most = n; } } return { ...r, paid_of_100: caHalf(1000, r.paid, r.opened), lost_at: at }; }), hidden: rows.filter((r) => r.opened < least).reduce((n, r) => n + r.opened, 0) };
}
export const caLayout = (digest: string): "a" | "b" => CART.layout_test.layouts[parseInt(digest.slice(0, 8), 16) % 2]!;
/** The fair result of a test: a winner only when chance would do this less than once in twenty. */
export function caCompare(a: { n: number; paid: number }, b: { n: number; paid: number }): "too_few" | "no_difference" | "a" | "b" {
  const L = CART.layout_test; if (Math.min(a.n, b.n) < L.least_each) return "too_few"; const n = BigInt(a.n + b.n), p = BigInt(a.paid + b.paid), d = BigInt(a.paid) * BigInt(b.n) - BigInt(b.paid) * BigInt(a.n);
  return p === 0n || p === n || d * d * n * 10000n < BigInt(L.sure) * BigInt(a.n) * BigInt(b.n) * p * (n - p) ? "no_difference" : d > 0n ? "a" : "b";
}
