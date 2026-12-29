/** The money that a layout brings (LL piece 4; owner locked 26 December 2026; section 8; blueprint 64.12.12): the port of core/layout_money.py, held against
 *  contract/vectors/layout-money.v1.json (`python3 tools/layout_money_vectors.py` after a change). Whole minor units; one share, worked out once on the final price and rounded
 *  once; every rate comes from billing. LynkOmni never holds the seller's money. */
import { roundDiv } from "./books.js";
import { LAYOUT_MONEY } from "./layoutmoney.generated.js";
export const lmRow = (id) => LAYOUT_MONEY.earnings.find((x) => x.id === id);
export class LmBad extends Error {
}
const lmWhole = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0, LM_RATE = { stay: "stay_bps", transfer: "transport_bps", space: "rental_and_space_bps", thing: "rental_and_space_bps" }, LM_OWN = ["own_link", "qr", "front_desk", "returning"], LM_SOURCES = ["lynkbooking", ...LM_OWN];
/** LynkOmni's share of one sale. A currency whose fixed amounts are not known is never guessed. */
export function lmShare(earning, amount, m = {}) {
    const E = lmRow(earning), source = m.source ?? "lynkbooking", tier = m.tier ?? "free", cur = m.cur ?? LAYOUT_MONEY.rates.currency, f = m.fixed ?? {}, R = LAYOUT_MONEY.rates;
    if (!E)
        throw new LmBad("earning");
    if (!lmWhole(amount))
        throw new LmBad("number");
    if (E.rate === "booking") {
        if (!LM_SOURCES.includes(source))
            throw new LmBad("source");
        if (LM_OWN.includes(source))
            return Math.min(amount, roundDiv(amount * R.booking.own_customers_bps, 10000));
        if (E.kind === "table") {
            if (cur !== "USD" && f.guest === undefined)
                throw new LmBad("fixed");
            return (m.guests ?? 0) * (f.guest ?? R.booking.table_guest_cents);
        }
        if (E.kind === "event") {
            if (cur !== "USD" && f.ticket === undefined)
                throw new LmBad("fixed");
            return amount ? Math.min(amount, roundDiv(amount * R.booking.event_bps, 10000) + (m.tickets ?? 0) * (f.ticket ?? R.booking.event_ticket_cents)) : 0;
        }
        return Math.min(amount, roundDiv(amount * R.booking[LM_RATE[E.kind]], 10000));
    }
    if (LM_OWN.includes(source) && (E.rate === "storefront" || E.rate === "delivery"))
        return 0;
    if (E.rate === "storefront") {
        const bp = R.storefront[tier];
        if (bp === undefined)
            throw new LmBad("tier");
        const n = roundDiv(amount * bp, 10000);
        if (tier !== "max")
            return n;
        const cap = cur === "USD" ? R.cap_usd_cents : f.store_cap;
        if (cap === undefined)
            throw new LmBad("fixed");
        return Math.min(n, cap);
    }
    if (E.rate === "delivery")
        return roundDiv(amount * R.delivery, 10000);
    throw new LmBad("rate");
}
/** What the seller sees before the yes. */
export function lmTerms(amount, share, charge = 0, later = false) { if (!lmWhole(amount) || !lmWhole(share) || !lmWhole(charge) || (share + charge > amount && !later))
    throw new LmBad("number"); return { price: amount, charge, share, gets: Math.max(0, amount - share - charge) }; }
export function lmEntry(ref, earning, how, cur, amount, share, at, land = "") { const c = LAYOUT_MONEY.channels[how]; if (!lmRow(earning) || c === undefined)
    throw new LmBad("earning"); if (!lmWhole(amount) || !lmWhole(share) || !ref)
    throw new LmBad("number"); return { ref, earning, channel: c, cur, amount, share, at, refunded: 0, back: 0, back_at: [], earned_at: 0, received: 0, received_at: [], land }; }
export const lmEarn = (e, at) => (e.earned_at || (e.amount > 0 && e.refunded >= e.amount) ? e : { ...e, earned_at: at });
/** The share goes back in the same proportion, worked out on all that went back, so that a full refund gives all of it. */
export function lmRefund(e, amount, at) { if (!lmWhole(amount) || !amount || e.refunded + amount > e.amount)
    throw new LmBad("number"); const r = e.refunded + amount, b = roundDiv(e.share * r, e.amount); return { ...e, refunded: r, back: b, back_at: [...e.back_at, [at, b - e.back]] }; }
export function lmReceive(e, amount, at = 0) { if (!Number.isSafeInteger(amount))
    throw new LmBad("number"); return { ...e, received: e.received + amount, received_at: [...e.received_at, [at || e.at, amount]] }; }
export const lmLeft = (e) => e.share - e.back;
export const lmState = (e) => (e.share && e.back >= e.share ? "back" : e.received && e.received >= lmLeft(e) ? "received" : e.earned_at ? "earned" : "expected");
/** The four numbers for each currency and the income by its line in the books: earned on its day, and what goes back comes off on its own day. */
export function lmCount(l, from = 0, to = Number.MAX_SAFE_INTEGER) {
    const out = new Map(), day = (t) => t >= from && t < to, sum = (x) => x.reduce((a, [, n]) => a + n, 0);
    for (const e of l) {
        let c = out.get(e.cur);
        if (!c)
            out.set(e.cur, (c = { expected: 0, earned: 0, received: 0, back: 0, income: 0, lines: Object.fromEntries(LAYOUT_MONEY.lines.map((k) => [k, 0])), channels: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, by: {} }));
        if (day(e.at) && !e.earned_at)
            c.expected += lmLeft(e);
        c.received += sum(e.received_at.filter(([t]) => day(t)));
        c.back += sum(e.back_at.filter(([t]) => day(t)));
        let inc = 0;
        if (e.earned_at) {
            if (day(e.earned_at))
                inc += e.share - sum(e.back_at.filter(([t]) => t <= e.earned_at));
            c.earned += inc;
            inc -= sum(e.back_at.filter(([t]) => t > e.earned_at && day(t)));
        }
        const line = lmRow(e.earning).line;
        c.income += inc;
        c.lines[line] += inc;
        c.channels[String(e.channel)] += inc;
        if (inc)
            c.by[e.earning] = (c.by[e.earning] ?? 0) + inc;
    }
    return Object.fromEntries([...out].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, { ...v, by: Object.fromEntries(Object.entries(v.by).sort(([a], [b]) => (a < b ? -1 : 1))) }]));
}
// ---- day by day, for the page "Earned through LynkLayout"
export const LM_COLS = ["expected", "earned", "received", "back", "income"];
export const lmDayOf = (t) => Math.floor((t + LAYOUT_MONEY.day_zone_seconds) / 86400);
/** What one share did, step by step; added up over any days it gives the same as counting them together. */
export function lmSteps(e) { const out = [[e.at, { expected: e.share }]]; let pre = 0; for (const [t, n] of e.back_at)
    if (!e.earned_at || t <= e.earned_at) {
        pre += n;
        out.push([t, { expected: -n, back: n }]);
    }
    else
        out.push([t, { back: n, income: -n }]); if (e.earned_at) {
    const n = e.share - pre;
    out.push([e.earned_at, { expected: -n, earned: n, income: n }]);
} return [...out, ...e.received_at.map(([t, n]) => [t, { received: n }])]; }
/** Totals for each day, earning, channel, country and currency. No order and no seller is in them. */
export function lmRows(l) {
    const out = new Map();
    for (const e of l)
        for (const [t, x] of lmSteps(e)) {
            const day = lmDayOf(t), k = [day, e.earning, e.channel, e.land, e.cur].join("|");
            let r = out.get(k);
            if (!r)
                out.set(k, (r = { day, earning: e.earning, channel: e.channel, land: e.land, cur: e.cur, expected: 0, earned: 0, received: 0, back: 0, income: 0 }));
            for (const c of LM_COLS)
                r[c] += x[c] ?? 0;
        }
    const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    return [...out.values()].filter((r) => LM_COLS.some((c) => r[c])).sort((a, b) => cmp(a.day, b.day) || cmp(a.earning, b.earning) || cmp(a.channel, b.channel) || cmp(a.land, b.land) || cmp(a.cur, b.cur));
}
/** The first day and the day after the last: a day, a week from Monday, a month or a year. */
export function lmPeriod(kind, day) { const d = new Date(day * 86_400_000), y = d.getUTCFullYear(), m = d.getUTCMonth(), at = (a, b) => Date.UTC(a, b, 1) / 86_400_000; if (kind === "day")
    return [day, day + 1]; if (kind === "week") {
    const a = day - ((d.getUTCDay() + 6) % 7);
    return [a, a + 7];
} return kind === "month" ? [at(y, m), at(y, m + 1)] : [at(y, 0), at(y + 1, 0)]; }
/** The figures of a period. What is still expected is the state at its end; the others are what happened in it. */
export function lmView(rows, a, z, by = null) {
    const out = new Map();
    for (const r of rows) {
        const key = by ? String(r[by]) : "", k = `${r.cur}|${key}`;
        let x = out.get(k);
        if (!x)
            out.set(k, (x = { cur: r.cur, key, expected: 0, earned: 0, received: 0, back: 0, income: 0 }));
        if (r.day < z)
            x.expected += r.expected;
        if (r.day >= a && r.day < z)
            for (const c of LM_COLS)
                if (c !== "expected")
                    x[c] += r[c];
    }
    return [...out.values()].filter((x) => LM_COLS.some((c) => x[c])).sort((p, q) => (p.cur < q.cur ? -1 : p.cur > q.cur ? 1 : p.key < q.key ? -1 : 1));
}
