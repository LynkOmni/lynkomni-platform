/** What a stay's taxes and a week's or a month's price do to a price (LynkBooking section 8; blueprint 64.12.9 and 64.12.10): the one sum for the house's own pages (ts/src/hotellive.ts,
 *  ts/src/homelive.ts) and for a customer's page that keeps a copy (ts/src/bookcloud.ts). core/stay_rules.py gives the same answers. */
import type { BkAsk } from "./booklive.js";
import type { HtTax } from "./hotellive.js";

export interface StTaxLine { tag: string; n: number; each: number; amount: number }
export function stTaxes(list: readonly HtTax[], a: BkAsk, net: readonly { date: string; amount: number }[]): StTaxLine[] {
  const out: StTaxLine[] = [], first = net[0]?.date; if (!first) return out;
  for (const t of list) {
    const on = net.filter((x, i) => { const d = t.counts === "arrival" ? first : x.date; return d >= t.from && (t.to === null || d <= t.to) && (t.most_nights === null || i < t.most_nights); }); if (!on.length) continue;
    const pay = a.guests - (a.young ?? []).filter((y) => y < t.free_under).length, n = t.how === "share" ? 1 : t.how === "stay" ? 1 : t.how === "night" ? on.length : on.length * pay;
    if (t.how === "stay" && !on.some((x) => x.date === first)) continue; const each = t.how === "share" ? Math.floor((on.reduce((k, x) => k + x.amount, 0) * t.amount + 5_000) / 10_000) : t.amount; if (n && each) out.push({ tag: t.name, n, each, amount: n * each });
  }
  return out;
}
/** The lower price of a long stay; null: the usual one. */
export function stLong(l: { week_bp: number; month_bp: number } | undefined, nights: number, r: { week_nights: number; month_nights: number }): { tag: string; bp: number } | null { if (!l) return null; const t = nights >= r.month_nights ? { tag: "month", bp: l.month_bp } : nights >= r.week_nights ? { tag: "week", bp: l.week_bp } : null; return t && t.bp ? t : null; }
