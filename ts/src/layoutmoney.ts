/** The money that a layout brings (LL piece 4; owner locked 26 December 2026; section 8; blueprint 64.12.12): the port of core/layout_money.py, held against
 *  contract/vectors/layout-money.v1.json (`python3 tools/layout_money_vectors.py` after a change). Whole minor units; one share, worked out once on the final price and rounded
 *  once; every rate comes from billing. LynkOmni never holds the seller's money. */
import { SOURCES, commission } from "./booking.js";
import { roundDiv } from "./books.js";
import { LAYOUT_MONEY as LM } from "./layoutmoney.generated.js";

export type LmEarning = (typeof LM.earnings)[number]["id"]; export type LmHow = keyof typeof LM.channels; export type LmState = "expected" | "earned" | "received" | "back"; export type LmLine = (typeof LM.lines)[number];
type LmRow = { id: string; rate: string; kind: string; line: LmLine; done: string };
export const lmRow = (id: string): LmRow | undefined => (LM.earnings as readonly LmRow[]).find((x) => x.id === id);
export interface LmMore { source?: string; tier?: string; cur?: string; fixed?: Partial<Record<"ticket" | "guest" | "cap" | "store_cap", number>>; guests?: number; tickets?: number }
export class LmBad extends Error {}
const lmWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0, LM_OWN = ["own_link", "qr", "front_desk", "returning"];

/** LynkOmni's share of one sale. A currency whose fixed amounts are not known is never guessed. */
export function lmShare(earning: string, amount: number, m: LmMore = {}): number {
  const E = lmRow(earning), source = m.source ?? "lynkbooking", tier = m.tier ?? "free", cur = m.cur ?? "USD", f = m.fixed ?? {}, R = LM.rates; if (!E) throw new LmBad("earning"); if (!lmWhole(amount)) throw new LmBad("number");
  if (E.rate === "booking") {
    if (!(SOURCES as readonly string[]).includes(source) || source === "partner") throw new LmBad("source");
    if (cur !== "USD" && !LM_OWN.includes(source) && ((E.kind === "event" && f.ticket === undefined) || (E.kind === "table" && f.guest === undefined))) throw new LmBad("fixed");
    const n = commission(R.booking, E.kind, source, amount, false, m.guests ?? 0, E.kind === "table" ? 0 : m.tickets ?? 0, f)!; return E.kind === "table" ? n : Math.min(amount, n);
  }
  if (E.rate === "storefront") { const bp = (R.storefront as Record<string, number>)[tier]; if (bp === undefined) throw new LmBad("tier"); const n = roundDiv(amount * bp, 10000); if (tier !== "max") return n; const cap = cur === "USD" ? R.cap_usd_cents : f.store_cap; if (cap === undefined) throw new LmBad("fixed"); return Math.min(n, cap); }
  if (E.rate === "delivery") return roundDiv(amount * R.delivery, 10000); throw new LmBad("rate");
}
export interface LmTerms { price: number; charge: number; share: number; gets: number }
/** What the seller sees before the yes. */
export function lmTerms(amount: number, share: number, charge = 0): LmTerms { if (!lmWhole(amount) || !lmWhole(share) || !lmWhole(charge) || share + charge > amount) throw new LmBad("number"); return { price: amount, charge, share, gets: amount - share - charge }; }

export interface LmEntry { ref: string; earning: string; channel: number; cur: string; amount: number; share: number; at: number; refunded: number; back: number; back_at: [number, number][]; earned_at: number; received: number }
export function lmEntry(ref: string, earning: string, how: string, cur: string, amount: number, share: number, at: number): LmEntry { const c = (LM.channels as Record<string, number>)[how]; if (!lmRow(earning) || c === undefined) throw new LmBad("earning"); if (!lmWhole(amount) || !lmWhole(share) || !ref) throw new LmBad("number"); return { ref, earning, channel: c, cur, amount, share, at, refunded: 0, back: 0, back_at: [], earned_at: 0, received: 0 }; }
export const lmEarn = (e: LmEntry, at: number): LmEntry => (e.earned_at || (e.amount > 0 && e.refunded >= e.amount) ? e : { ...e, earned_at: at });
/** The share goes back in the same proportion, worked out on all that went back, so that a full refund gives all of it. */
export function lmRefund(e: LmEntry, amount: number, at: number): LmEntry { if (!lmWhole(amount) || !amount || e.refunded + amount > e.amount) throw new LmBad("number"); const r = e.refunded + amount, b = roundDiv(e.share * r, e.amount); return { ...e, refunded: r, back: b, back_at: [...e.back_at, [at, b - e.back]] }; }
export function lmReceive(e: LmEntry, amount: number): LmEntry { if (!Number.isSafeInteger(amount)) throw new LmBad("number"); return { ...e, received: e.received + amount }; }
export const lmLeft = (e: LmEntry): number => e.share - e.back;
export const lmState = (e: LmEntry): LmState => (e.share && e.back >= e.share ? "back" : e.received && e.received >= lmLeft(e) ? "received" : e.earned_at ? "earned" : "expected");
export interface LmCount { expected: number; earned: number; received: number; back: number; income: number; lines: Record<string, number>; channels: Record<string, number>; by: Record<string, number> }
/** The four numbers for each currency and the income by its line in the books: earned on its day, and what goes back comes off on its own day. */
export function lmCount(l: readonly LmEntry[], from = 0, to = Number.MAX_SAFE_INTEGER): Record<string, LmCount> {
  const out = new Map<string, LmCount>(), day = (t: number): boolean => t >= from && t < to, sum = (x: readonly [number, number][]): number => x.reduce((a, [, n]) => a + n, 0);
  for (const e of l) {
    let c = out.get(e.cur); if (!c) out.set(e.cur, (c = { expected: 0, earned: 0, received: 0, back: 0, income: 0, lines: Object.fromEntries(LM.lines.map((k) => [k, 0])), channels: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, by: {} }));
    if (day(e.at) && !e.earned_at) c.expected += lmLeft(e); if (day(e.at)) c.received += e.received; c.back += sum(e.back_at.filter(([t]) => day(t))); let inc = 0;
    if (e.earned_at) { if (day(e.earned_at)) inc += e.share - sum(e.back_at.filter(([t]) => t <= e.earned_at)); c.earned += inc; inc -= sum(e.back_at.filter(([t]) => t > e.earned_at && day(t))); }
    const line = lmRow(e.earning)!.line; c.income += inc; c.lines[line]! += inc; c.channels[String(e.channel)]! += inc; if (inc) c.by[e.earning] = (c.by[e.earning] ?? 0) + inc;
  }
  return Object.fromEntries([...out].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, { ...v, by: Object.fromEntries(Object.entries(v.by).sort(([a], [b]) => (a < b ? -1 : 1))) }]));
}
