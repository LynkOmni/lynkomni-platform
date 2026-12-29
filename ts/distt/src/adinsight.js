export function adLeft(orders, spent) {
    const out = Object.fromEntries(Object.entries(spent).map(([k, c]) => [k, [0, 0, 0, -c, 0]]));
    for (const o of orders) {
        const r = Object.hasOwn(out, o.by) ? out[o.by] : null;
        if (!r)
            continue;
        const kept = o.state === "confirmed", names = kept ? ["goods", "delivery", "fees", "tax"] : ["delivery", "fees"], costs = names.reduce((s, n) => s + (o[n] ?? 0), 0), sale = kept ? o.value ?? 0 : 0;
        r[0] += Number(kept);
        r[1] += sale;
        r[2] += costs;
        r[3] += sale - costs;
        if ((kept && (o.value ?? null) === null) || names.some((n) => (o[n] ?? null) === null))
            r[4]++;
    }
    return out;
}
export const adBestLeft = (rows) => Object.keys(rows).sort((a, b) => rows[b][3] - rows[a][3] || (a < b ? -1 : 1));
const adiGcd = (a, b) => { while (b)
    [a, b] = [b, a % b]; return a < 0n ? -a : a; };
export function adWhy(was, now) {
    let n = 0n, d = 1n, change = 0, top = "", most = 0;
    for (const p of [...new Set([...Object.keys(was), ...Object.keys(now)])].sort()) {
        const [s0, n0] = was[p] ?? [0, 0], [s1, n1] = now[p] ?? [0, 0], by = n1 - n0;
        change += by;
        if (Math.abs(by) > most) {
            most = Math.abs(by);
            top = p;
        }
        const x = s0 > 0 && n0 > 0 ? BigInt(s1 - s0) * BigInt(n0) : BigInt(by), y = s0 > 0 && n0 > 0 ? BigInt(s0) : 1n;
        n = n * y + x * d;
        d *= y;
        const g = adiGcd(n, d) || 1n;
        n /= g;
        d /= g;
    }
    const a = 2n * n + d, b = 2n * d, money = Number(a >= 0n || a % b === 0n ? a / b : a / b - 1n);
    return { change, money, price: change - money, top };
}
export function adWhySays(w, before) {
    const few = Math.max(1, before);
    if (Math.abs(w.change) * 20 < few && Math.abs(w.money) * 20 < few)
        return [];
    return ["money", "price"].filter((k) => w[k]).map((k) => [k, w[k]]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]) || (x[0] < y[0] ? -1 : 1));
}
export function adPath(rows) {
    const all = Object.entries(rows);
    return [all.reduce((s, [, r]) => s + (r.seen ?? 0), 0), all.reduce((s, [, r]) => s + (r.clicks ?? 0), 0), all.filter(([, r]) => r.seen === null || r.clicks === null).map(([p]) => p).sort()];
}
/** Groups of fewer people than this are never shown. */
export const AD_FEW = 5;
/** Orders from ads: [new customers, bought here before, not known]; null while one of the two groups is too small to show. */
export function adCustomers(orders) {
    const n = [0, 0, 0];
    for (const o of orders)
        if (o.by && o.state === "confirmed")
            n[(o.first ?? null) === null ? 2 : o.first ? 0 : 1]++;
    return n.slice(0, 2).some((x) => x > 0 && x < AD_FEW) ? null : n;
}
export const adOfTenThousand = (part, whole) => (whole <= 0 ? null : Math.floor((20_000 * part + whole) / (2 * whole)));
