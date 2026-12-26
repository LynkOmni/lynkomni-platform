/** The money that a layout brings (LL piece 4; owner locked 26 December 2026; section 8; blueprint 64.12.12): the port of core/layout_money.py, held against
 *  contract/vectors/layout-money.v1.json (`python3 tools/layout_money_vectors.py` after a change). Whole minor units; one share, worked out once on the final price and rounded
 *  once; every rate comes from billing. LynkOmni never holds the seller's money. */
import { roundDiv } from "./books.js";
import { LAYOUT_MONEY } from "./layoutmoney.generated.js";

export type LmEarning = (typeof LAYOUT_MONEY.earnings)[number]["id"]; export type LmHow = keyof typeof LAYOUT_MONEY.channels; export type LmState = "expected" | "earned" | "received" | "back"; export type LmLine = (typeof LAYOUT_MONEY.lines)[number];
type LmRow = { id: string; rate: string; kind: string; line: LmLine; done: string };
export const lmRow = (id: string): LmRow | undefined => (LAYOUT_MONEY.earnings as readonly LmRow[]).find((x) => x.id === id);
export interface LmMore { source?: string; tier?: string; cur?: string; fixed?: Partial<Record<"ticket" | "guest" | "cap" | "store_cap", number>>; guests?: number; tickets?: number }
export class LmBad extends Error {}
const lmWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0, LM_RATE: Record<string, "stay_bps" | "transport_bps" | "rental_and_space_bps"> = { stay: "stay_bps", transfer: "transport_bps", space: "rental_and_space_bps", thing: "rental_and_space_bps" }, LM_OWN = ["own_link", "qr", "front_desk", "returning"], LM_SOURCES = ["lynkbooking", ...LM_OWN];

/** LynkOmni's share of one sale. A currency whose fixed amounts are not known is never guessed. */
export function lmShare(earning: string, amount: number, m: LmMore = {}): number {
  const E = lmRow(earning), source = m.source ?? "lynkbooking", tier = m.tier ?? "free", cur = m.cur ?? LAYOUT_MONEY.rates.currency, f = m.fixed ?? {}, R = LAYOUT_MONEY.rates; if (!E) throw new LmBad("earning"); if (!lmWhole(amount)) throw new LmBad("number");
  if (E.rate === "booking") {
    if (!LM_SOURCES.includes(source)) throw new LmBad("source"); if (LM_OWN.includes(source)) return Math.min(amount, roundDiv(amount * R.booking.own_customers_bps, 10000));
    if (E.kind === "table") { if (cur !== "USD" && f.guest === undefined) throw new LmBad("fixed"); return (m.guests ?? 0) * (f.guest ?? R.booking.table_guest_cents); }
    if (E.kind === "event") { if (cur !== "USD" && f.ticket === undefined) throw new LmBad("fixed"); return amount ? Math.min(amount, roundDiv(amount * R.booking.event_bps, 10000) + (m.tickets ?? 0) * (f.ticket ?? R.booking.event_ticket_cents)) : 0; }
    return Math.min(amount, roundDiv(amount * R.booking[LM_RATE[E.kind]!], 10000));
  }
  if (LM_OWN.includes(source) && (E.rate === "storefront" || E.rate === "delivery")) return 0;
  if (E.rate === "storefront") { const bp = (R.storefront as Record<string, number>)[tier]; if (bp === undefined) throw new LmBad("tier"); const n = roundDiv(amount * bp, 10000); if (tier !== "max") return n; const cap = cur === "USD" ? R.cap_usd_cents : f.store_cap; if (cap === undefined) throw new LmBad("fixed"); return Math.min(n, cap); }
  if (E.rate === "delivery") return roundDiv(amount * R.delivery, 10000); throw new LmBad("rate");
}
export interface LmTerms { price: number; charge: number; share: number; gets: number }
/** What the seller sees before the yes. */
export function lmTerms(amount: number, share: number, charge = 0, later = false): LmTerms { if (!lmWhole(amount) || !lmWhole(share) || !lmWhole(charge) || (share + charge > amount && !later)) throw new LmBad("number"); return { price: amount, charge, share, gets: Math.max(0, amount - share - charge) }; }

export interface LmEntry { ref: string; earning: string; channel: number; cur: string; amount: number; share: number; at: number; refunded: number; back: number; back_at: [number, number][]; earned_at: number; received: number; received_at: [number, number][]; land: string }
export function lmEntry(ref: string, earning: string, how: string, cur: string, amount: number, share: number, at: number, land = ""): LmEntry { const c = (LAYOUT_MONEY.channels as Record<string, number>)[how]; if (!lmRow(earning) || c === undefined) throw new LmBad("earning"); if (!lmWhole(amount) || !lmWhole(share) || !ref) throw new LmBad("number"); return { ref, earning, channel: c, cur, amount, share, at, refunded: 0, back: 0, back_at: [], earned_at: 0, received: 0, received_at: [], land }; }
export const lmEarn = (e: LmEntry, at: number): LmEntry => (e.earned_at || (e.amount > 0 && e.refunded >= e.amount) ? e : { ...e, earned_at: at });
/** The share goes back in the same proportion, worked out on all that went back, so that a full refund gives all of it. */
export function lmRefund(e: LmEntry, amount: number, at: number): LmEntry { if (!lmWhole(amount) || !amount || e.refunded + amount > e.amount) throw new LmBad("number"); const r = e.refunded + amount, b = roundDiv(e.share * r, e.amount); return { ...e, refunded: r, back: b, back_at: [...e.back_at, [at, b - e.back]] }; }
export function lmReceive(e: LmEntry, amount: number, at = 0): LmEntry { if (!Number.isSafeInteger(amount)) throw new LmBad("number"); return { ...e, received: e.received + amount, received_at: [...e.received_at, [at || e.at, amount]] }; }
export const lmLeft = (e: LmEntry): number => e.share - e.back;
export const lmState = (e: LmEntry): LmState => (e.share && e.back >= e.share ? "back" : e.received && e.received >= lmLeft(e) ? "received" : e.earned_at ? "earned" : "expected");
export interface LmCount { expected: number; earned: number; received: number; back: number; income: number; lines: Record<string, number>; channels: Record<string, number>; by: Record<string, number> }
/** The four numbers for each currency and the income by its line in the books: earned on its day, and what goes back comes off on its own day. */
export function lmCount(l: readonly LmEntry[], from = 0, to = Number.MAX_SAFE_INTEGER): Record<string, LmCount> {
  const out = new Map<string, LmCount>(), day = (t: number): boolean => t >= from && t < to, sum = (x: readonly [number, number][]): number => x.reduce((a, [, n]) => a + n, 0);
  for (const e of l) {
    let c = out.get(e.cur); if (!c) out.set(e.cur, (c = { expected: 0, earned: 0, received: 0, back: 0, income: 0, lines: Object.fromEntries(LAYOUT_MONEY.lines.map((k) => [k, 0])), channels: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, by: {} }));
    if (day(e.at) && !e.earned_at) c.expected += lmLeft(e); c.received += sum(e.received_at.filter(([t]) => day(t))); c.back += sum(e.back_at.filter(([t]) => day(t))); let inc = 0;
    if (e.earned_at) { if (day(e.earned_at)) inc += e.share - sum(e.back_at.filter(([t]) => t <= e.earned_at)); c.earned += inc; inc -= sum(e.back_at.filter(([t]) => t > e.earned_at && day(t))); }
    const line = lmRow(e.earning)!.line; c.income += inc; c.lines[line]! += inc; c.channels[String(e.channel)]! += inc; if (inc) c.by[e.earning] = (c.by[e.earning] ?? 0) + inc;
  }
  return Object.fromEntries([...out].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, { ...v, by: Object.fromEntries(Object.entries(v.by).sort(([a], [b]) => (a < b ? -1 : 1))) }]));
}

// ---- day by day, for the page "Earned through LynkLayout"
export const LM_COLS = ["expected", "earned", "received", "back", "income"] as const; export type LmCol = (typeof LM_COLS)[number];
export interface LmDay extends Record<LmCol, number> { day: number; earning: string; channel: number; land: string; cur: string }
export const lmDayOf = (t: number): number => Math.floor((t + LAYOUT_MONEY.day_zone_seconds) / 86400);
/** What one share did, step by step; added up over any days it gives the same as counting them together. */
export function lmSteps(e: LmEntry): [number, Partial<Record<LmCol, number>>][] { const out: [number, Partial<Record<LmCol, number>>][] = [[e.at, { expected: e.share }]]; let pre = 0; for (const [t, n] of e.back_at) if (!e.earned_at || t <= e.earned_at) { pre += n; out.push([t, { expected: -n, back: n }]); } else out.push([t, { back: n, income: -n }]); if (e.earned_at) { const n = e.share - pre; out.push([e.earned_at, { expected: -n, earned: n, income: n }]); } return [...out, ...e.received_at.map(([t, n]): [number, Partial<Record<LmCol, number>>] => [t, { received: n }])]; }
/** Totals for each day, earning, channel, country and currency. No order and no seller is in them. */
export function lmRows(l: readonly LmEntry[]): LmDay[] {
  const out = new Map<string, LmDay>(); for (const e of l) for (const [t, x] of lmSteps(e)) { const day = lmDayOf(t), k = [day, e.earning, e.channel, e.land, e.cur].join("|"); let r = out.get(k); if (!r) out.set(k, (r = { day, earning: e.earning, channel: e.channel, land: e.land, cur: e.cur, expected: 0, earned: 0, received: 0, back: 0, income: 0 })); for (const c of LM_COLS) r[c] += x[c] ?? 0; }
  const cmp = (a: string | number, b: string | number): number => (a < b ? -1 : a > b ? 1 : 0); return [...out.values()].filter((r) => LM_COLS.some((c) => r[c])).sort((a, b) => cmp(a.day, b.day) || cmp(a.earning, b.earning) || cmp(a.channel, b.channel) || cmp(a.land, b.land) || cmp(a.cur, b.cur));
}
/** The first day and the day after the last: a day, a week from Monday, a month or a year. */
export function lmPeriod(kind: "day" | "week" | "month" | "year", day: number): [number, number] { const d = new Date(day * 86_400_000), y = d.getUTCFullYear(), m = d.getUTCMonth(), at = (a: number, b: number): number => Date.UTC(a, b, 1) / 86_400_000; if (kind === "day") return [day, day + 1]; if (kind === "week") { const a = day - ((d.getUTCDay() + 6) % 7); return [a, a + 7]; } return kind === "month" ? [at(y, m), at(y, m + 1)] : [at(y, 0), at(y + 1, 0)]; }
export interface LmSeen extends Record<LmCol, number> { cur: string; key: string }
/** The figures of a period. What is still expected is the state at its end; the others are what happened in it. */
export function lmView(rows: readonly LmDay[], a: number, z: number, by: "earning" | "channel" | "land" | null = null): LmSeen[] {
  const out = new Map<string, LmSeen>(); for (const r of rows) { const key = by ? String(r[by]) : "", k = `${r.cur}|${key}`; let x = out.get(k); if (!x) out.set(k, (x = { cur: r.cur, key, expected: 0, earned: 0, received: 0, back: 0, income: 0 })); if (r.day < z) x.expected += r.expected; if (r.day >= a && r.day < z) for (const c of LM_COLS) if (c !== "expected") x[c] += r[c]; }
  return [...out.values()].filter((x) => LM_COLS.some((c) => x[c])).sort((p, q) => (p.cur < q.cur ? -1 : p.cur > q.cur ? 1 : p.key < q.key ? -1 : 1));
}
