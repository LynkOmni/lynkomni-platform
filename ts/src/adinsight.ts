/** Understanding the results of adverts (LynkAds; build section 12): the TypeScript twin of core/ad_insight.py, checked against
 *  contract/vectors/ad-insight.v1.json: what is left after every cost, why one period differs from the one before, and the way from seen to
 *  ordered. Whole US cents; an order without costs is counted and said, never taken as profit. */
export interface AdMoneyOrder { by: string; state: string; value: number | null; goods: number | null; delivery: number | null; fees: number | null; tax: number | null; /** the first order of this customer here; not known when left out */ first?: boolean | null }
/** orders, sales, costs, left, orders with an unknown cost */
export type AdLeft = [number, number, number, number, number];
export function adLeft(orders: readonly AdMoneyOrder[], spent: Readonly<Record<string, number>>): Record<string, AdLeft> {
  const out: Record<string, AdLeft> = Object.fromEntries(Object.entries(spent).map(([k, c]) => [k, [0, 0, 0, -c, 0] as AdLeft]));
  for (const o of orders) {
    const r = Object.hasOwn(out, o.by) ? out[o.by]! : null; if (!r) continue;
    const kept = o.state === "confirmed", names = kept ? (["goods", "delivery", "fees", "tax"] as const) : (["delivery", "fees"] as const), costs = names.reduce((s, n) => s + (o[n] ?? 0), 0), sale = kept ? o.value ?? 0 : 0;
    r[0] += Number(kept); r[1] += sale; r[2] += costs; r[3] += sale - costs; if ((kept && (o.value ?? null) === null) || names.some((n) => (o[n] ?? null) === null)) r[4]++;
  }
  return out;
}
export const adBestLeft = (rows: Readonly<Record<string, AdLeft>>): string[] => Object.keys(rows).sort((a, b) => rows[b]![3] - rows[a]![3] || (a < b ? -1 : 1));

type AdSpentGot = Readonly<Record<string, readonly [number, number]>>;
export interface AdWhy { change: number; money: number; price: number; top: string }
const adiGcd = (a: bigint, b: bigint): bigint => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a; };
export function adWhy(was: AdSpentGot, now: AdSpentGot): AdWhy {
  let n = 0n, d = 1n, change = 0, top = "", most = 0;
  for (const p of [...new Set([...Object.keys(was), ...Object.keys(now)])].sort()) {
    const [s0, n0] = was[p] ?? [0, 0], [s1, n1] = now[p] ?? [0, 0], by = n1 - n0; change += by; if (Math.abs(by) > most) { most = Math.abs(by); top = p; }
    const x = s0 > 0 && n0 > 0 ? BigInt(s1 - s0) * BigInt(n0) : BigInt(by), y = s0 > 0 && n0 > 0 ? BigInt(s0) : 1n; n = n * y + x * d; d *= y; const g = adiGcd(n, d) || 1n; n /= g; d /= g;
  }
  const a = 2n * n + d, b = 2n * d, money = Number(a >= 0n || a % b === 0n ? a / b : a / b - 1n);
  return { change, money, price: change - money, top };
}
export function adWhySays(w: AdWhy, before: number): ["money" | "price", number][] {
  const few = Math.max(1, before); if (Math.abs(w.change) * 20 < few && Math.abs(w.money) * 20 < few) return [];
  return (["money", "price"] as const).filter((k) => w[k]).map((k): ["money" | "price", number] => [k, w[k]]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]) || (x[0] < y[0] ? -1 : 1));
}
export type AdPathRow = { seen: number | null; clicks: number | null };
export function adPath(rows: Readonly<Record<string, AdPathRow>>): [number, number, string[]] {
  const all = Object.entries(rows); return [all.reduce((s, [, r]) => s + (r.seen ?? 0), 0), all.reduce((s, [, r]) => s + (r.clicks ?? 0), 0), all.filter(([, r]) => r.seen === null || r.clicks === null).map(([p]) => p).sort()];
}
/** Groups of fewer people than this are never shown. */
export const AD_FEW = 5;
/** Orders from ads: [new customers, bought here before, not known]; null while one of the two groups is too small to show. */
export function adCustomers(orders: readonly Pick<AdMoneyOrder, "by" | "state" | "first">[]): [number, number, number] | null {
  const n: [number, number, number] = [0, 0, 0]; for (const o of orders) if (o.by && o.state === "confirmed") n[(o.first ?? null) === null ? 2 : o.first ? 0 : 1]++;
  return n.slice(0, 2).some((x) => x > 0 && x < AD_FEW) ? null : n;
}
export const adOfTenThousand = (part: number, whole: number): number | null => (whole <= 0 ? null : Math.floor((20_000 * part + whole) / (2 * whole)));
