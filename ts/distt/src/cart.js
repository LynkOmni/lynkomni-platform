/** LynkCart's basket before paying on a device (section 7): the port of core/cart.py on catalog/checkout.v1.json cart; every case is
 *  proven in contract/vectors/checkout.v1.json. One summary that adds up exactly, discount codes, items offered beside the order, gift
 *  cards with another way, this country's ways to pay, saved ways, the buyer's own currency, subscriptions, a seller's domain, figures
 *  and a fair test of two layouts. Whole minor units only; nothing here asks a provider. */
import { CHECKOUT } from "./checkout.generated.js";
const CART = CHECKOUT.cart, CA_DAY = 86400;
const caInt = (n, least = 1) => typeof n === "number" && Number.isSafeInteger(n) && n >= least;
/** top/bottom to the nearest whole number, half up, exactly at any size a page can hold. */
const caHalf = (a, b, bottom) => Number((2n * BigInt(a) * BigInt(b) + BigInt(bottom)) / (2n * BigInt(bottom)));
const caFloor = (a, b, bottom) => Number((BigInt(a) * BigInt(b)) / BigInt(bottom));
/** Shares an amount over whole numbers in proportion, adding up exactly. */
export function caSpread(amount, over) {
    const total = over.reduce((a, b) => a + b, 0);
    if (!amount || !total)
        return over.map(() => 0);
    const out = over.map((x) => caFloor(amount, x, total)), rest = over.map((x) => Number((BigInt(amount) * BigInt(x)) % BigInt(total)));
    const left = amount - out.reduce((a, b) => a + b, 0);
    over.map((_, i) => i).sort((a, b) => rest[b] - rest[a] || a - b).slice(0, left).forEach((i) => { out[i] += 1; });
    return out;
}
export const caOff = (goods, p) => (!p ? 0 : Math.min(goods, p.off_bp !== undefined ? caHalf(goods, p.off_bp, 10000) : p.off ?? 0));
/** Every line rounds once, half up; the discount is shared over the lines so each line's tax is right. Null where the reference refuses. */
export function caSummary(lines, included, promo = null, delivery = 0, tip = 0) {
    if (!lines.length || lines.length > CART.most_lines || !caInt(delivery, 0) || !caInt(tip, 0) || !lines.every((l) => caInt(l.price, 0) && caInt(l.qty) && caInt(l.tax_bp ?? 0, 0) && (l.tax_bp ?? 0) <= 10000))
        return null;
    const goods = lines.map((l) => caHalf(l.price, l.qty, 1000)), sum = (x) => x.reduce((a, b) => a + b, 0), cut = caSpread(caOff(sum(goods), promo), goods);
    const out = lines.map((l, i) => { const net = goods[i] - cut[i], bp = l.tax_bp ?? 0, tax = included ? net - caHalf(net, 10000, 10000 + bp) : caHalf(net, bp, 10000); return { goods: goods[i], discount: cut[i], tax, total: included ? net : net + tax }; });
    return { lines: out, goods: sum(goods), discount: sum(cut), tax: sum(out.map((x) => x.tax)), included, delivery, tip, total: sum(out.map((x) => x.total)) + delivery + tip };
}
/** A typed code as it is compared: capitals, no spaces or hyphens; null when it cannot be one. */
export function caCode(text) { const x = (text ?? "").replace(/[\s-]/g, "").toUpperCase(); return x.length >= CART.codes.shortest && x.length <= CART.codes.longest && /^[A-Z0-9]+$/.test(x) ? x : null; }
export function caCodeProblem(p, goods, uses, mine, now) {
    if (!p)
        return "unknown";
    if (typeof p.ends_at === "number" && now >= p.ends_at)
        return "ended";
    if (typeof p.most_uses === "number" && uses >= p.most_uses)
        return "used_up";
    return p.each_once && mine ? "already_used" : goods < (p.least ?? 0) ? "too_small" : null;
}
/** The items shown beside the order: at most three, never one already in the basket, never on the pay step; none is ever ticked. */
export const caOffers = (offered, basket, step) => (step !== "basket" ? [] : offered.filter((x) => !basket.includes(x)).slice(0, CART.offers.most));
/** The gift cards in the buyer's order, each up to what it holds, then what another way pays. */
export function caSplit(total, stored) {
    if (!caInt(total, 0) || stored.length > CART.stored.most || new Set(stored.map((s) => s.id)).size !== stored.length)
        return null;
    let rest = total;
    const parts = [];
    for (const s of stored) {
        const n = Math.min(rest, Math.max(0, s.held));
        if (n) {
            parts.push({ id: s.id, amount: n });
            rest -= n;
        }
    }
    return { parts, rest };
}
/** The country's own ways its signed provider offers: the ones this buyer paid with first, the latest first. */
export function caWays(country, signed, used) {
    const can = country.filter((w) => signed.includes(w)), mine = [...new Set([...used].reverse())].filter((w) => can.includes(w));
    return [...mine, ...can.filter((w) => !mine.includes(w))];
}
export const caSavedUse = (s, amount, now) => (!s.most_paid || now >= s.last_used + CART.saved.idle_days * CA_DAY || amount > s.most_paid * CART.saved.above_times ? "step_up" : "one_tap");
/** The amount in the buyer's currency from a known, dated rate, held for a short time; null without one: never a guess. */
export function caQuote(amount, rate, now) {
    if (!rate || now < rate.at || now >= rate.at + CART.rate.oldest_hours * 3600 || !caInt(amount))
        return null;
    return { amount: Math.max(1, caHalf(amount, rate.num, rate.den)), until: now + CART.rate.hold_minutes * 60 };
}
export const caQuoteOpen = (q, now) => !!q && now < q.until;
export const caPlanOk = (every, trial, amount, most) => (!CART.plan.every.includes(every) ? "every" : !caInt(trial, 0) || trial > CART.plan.longest_trial_days ? "trial" : amount > most ? "over_most" : null);
export function caPlanDue(day, today, told, amount, most) {
    if (today < day)
        return day - today <= CART.plan.tell_days && told === null ? "tell" : null;
    if (today > day)
        return "missed";
    return amount > most || told === null || amount > told ? "hold" : "pay";
}
/** The host a seller typed, as it is kept, or null: never an address of LynkOmni, a number address or a path. */
export function caDomain(text) {
    const h = (text ?? "").trim().toLowerCase().replace(/\.+$/, ""), p = h.split(".");
    return h.length > 253 || p.length < 2 || !p.every((x) => /^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(x)) || /^\d+$/.test(p.at(-1)) || h.includes("lynkomni") || h.includes("cruxomni") ? null : h;
}
/** How many of each hundred who opened it paid, in tenths; a group below five is not shown. */
export function caFunnel(rows) {
    const S = CART.figures.steps, least = CART.figures.smallest;
    return { rows: rows.filter((r) => r.opened >= least).map((r) => { let at = null, most = 0; if (r.opened > r.paid)
            for (let i = 1; i < S.length; i++) {
                const n = r[S[i - 1]] - r[S[i]];
                if (at === null || n > most) {
                    at = S[i];
                    most = n;
                }
            } return { ...r, paid_of_100: caHalf(1000, r.paid, r.opened), lost_at: at }; }), hidden: rows.filter((r) => r.opened < least).reduce((n, r) => n + r.opened, 0) };
}
export const caLayout = (digest) => CART.layout_test.layouts[parseInt(digest.slice(0, 8), 16) % 2];
/** The fair result of a test: a winner only when chance would do this less than once in twenty. */
export function caCompare(a, b) {
    const L = CART.layout_test;
    if (Math.min(a.n, b.n) < L.least_each)
        return "too_few";
    const n = BigInt(a.n + b.n), p = BigInt(a.paid + b.paid), d = BigInt(a.paid) * BigInt(b.n) - BigInt(b.paid) * BigInt(a.n);
    return p === 0n || p === n || d * d * n * 10000n < BigInt(L.sure) * BigInt(a.n) * BigInt(b.n) * p * (n - p) ? "no_difference" : d > 0n ? "a" : "b";
}
