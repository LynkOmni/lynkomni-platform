const ASU_COSTS = ["creator", "fees", "goods", "delivery"];
export function adShopThree(shop, ads, spent, orders) {
    const s = (k, some = orders) => some.reduce((n, o) => n + (Number(o[k]) || 0), 0), paid = s("paid"), by = paid - s("tax") + s("help"), unknown = orders.filter((o) => ASU_COSTS.some((k) => (o[k] ?? null) === null)).length;
    const left = by - s("back") - ASU_COSTS.reduce((n, k) => n + s(k), 0) - spent, each = (x, y) => (y <= 0 ? null : Math.floor((200 * x + y) / (2 * y))), own = orders.filter((o) => o.own), some = (l) => l.filter(([, n]) => n !== 0);
    return { shop, ads, books: unknown ? null : left, a: some([["rest", paid - shop], ["tax", -s("tax")], ["help", s("help")], ["rest_ads", ads - by]]), b: some([["rest_ads", by - ads], ["back", -s("back")], ...ASU_COSTS.map((k) => [k, -s(k)]), ["spent", -spent]]), unknown,
        own: s("paid", own) - s("tax", own) + s("help", own), back: [each(ads, spent), unknown || !spent ? null : each(ads, spent + s("creator") + s("coupon") + s("fees")), unknown ? null : each(left + spent, spent)] };
}
