/** Three figures for the same shop on a platform (ADS piece 9): the TypeScript twin of core/ad_shopsum.py, checked against contract/vectors/ad-shopsum.v1.json. */
export interface AdShopOrder { paid?: number | null; tax?: number | null; help?: number | null; back?: number | null; coupon?: number | null; creator?: number | null; fees?: number | null; goods?: number | null; delivery?: number | null; own?: boolean }
export type AdShopStep = [string, number];
export interface AdShopThree { shop: number; ads: number; /** what is left, or null while a cost is not known */ books: number | null; a: AdShopStep[]; b: AdShopStep[]; unknown: number; own: number; back: [number | null, number | null, number | null] }
const ASU_COSTS = ["creator", "fees", "goods", "delivery"] as const;
export function adShopThree(shop: number, ads: number, spent: number, orders: readonly AdShopOrder[]): AdShopThree {
  const s = (k: keyof AdShopOrder, some = orders): number => some.reduce((n, o) => n + (Number(o[k]) || 0), 0), paid = s("paid"), by = paid - s("tax") + s("help"), unknown = orders.filter((o) => ASU_COSTS.some((k) => (o[k] ?? null) === null)).length;
  const left = by - s("back") - ASU_COSTS.reduce((n, k) => n + s(k), 0) - spent, each = (x: number, y: number): number | null => (y <= 0 ? null : Math.floor((200 * x + y) / (2 * y))), own = orders.filter((o) => o.own), some = (l: AdShopStep[]): AdShopStep[] => l.filter(([, n]) => n !== 0);
  return { shop, ads, books: unknown ? null : left, a: some([["rest", paid - shop], ["tax", -s("tax")], ["help", s("help")], ["rest_ads", ads - by]]), b: some([["rest_ads", by - ads], ["back", -s("back")], ...ASU_COSTS.map((k): AdShopStep => [k, -s(k)]), ["spent", -spent]]), unknown,
    own: s("paid", own) - s("tax", own) + s("help", own), back: [each(ads, spent), unknown || !spent ? null : each(ads, spent + s("creator") + s("coupon") + s("fees")), unknown ? null : each(left + spent, spent)] };
}
