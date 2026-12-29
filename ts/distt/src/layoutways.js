/** If A Supplier Fails and Pay In Parts, each country in its own way (LL piece 6: F11, F12; owner locked 26 December 2026; earnings doc part 12): the port of core/layout_ways.py,
 *  held against contract/vectors/layout-ways.v1.json (`python3 tools/layout_ways_vectors.py` after a change). The total is the same in every way: no interest and no fee. A country
 *  that nobody confirmed has the last way of each; it is never opened by guess. */
import { roundDiv } from "./books.js";
import { LAYOUT_MONEY } from "./layoutmoney.generated.js";
const LW = LAYOUT_MONEY.ways;
export const LW_LAST = { fails: { way: "C", keep_days: null }, parts: { way: "D", most_parts: null, most_days: null, notice: null, withdraw_days: null, partner: null }, confirmed: false };
export class LwBad extends Error {
}
const lwWhole = (n, a = 0) => typeof n === "number" && Number.isSafeInteger(n) && n >= a;
export function lwOk(x) { const f = x.fails, p = x.parts; return LW.fails.includes(f.way) && LW.parts.includes(p.way) && (f.way !== "B" || lwWhole(f.keep_days, 1)) && (p.way !== "B" || (lwWhole(p.most_parts, 1) && lwWhole(p.most_days, 1) && !!p.notice && lwWhole(p.withdraw_days))) && (p.way !== "C" || !!p.partner); }
export const lwSetting = (x) => (x && x.confirmed === true && lwOk(x) ? x : LW_LAST);
/** The buyer and the seller are in two countries: the stricter way of each. */
export function lwStricter(x, y) {
    const a = lwSetting(x), b = lwSetting(y), f = a.fails, g = b.fails, p = a.parts, q = b.parts, few = (u, v) => (u === null ? v : v === null ? u : Math.min(u, v)), most = (u, v) => (u === null ? v : v === null ? u : Math.max(u, v));
    const fails = f.way !== g.way ? { ...(LW.fails.indexOf(f.way) > LW.fails.indexOf(g.way) ? f : g) } : { way: f.way, keep_days: few(f.keep_days, g.keep_days) };
    const parts = p.way !== q.way ? { ...(LW.parts.indexOf(p.way) > LW.parts.indexOf(q.way) ? p : q) } : p.way === "C" && p.partner !== q.partner ? { ...LW_LAST.parts } : { way: p.way, most_parts: few(p.most_parts, q.most_parts), most_days: few(p.most_days, q.most_days), notice: p.notice === q.notice ? p.notice : [p.notice, q.notice].filter(Boolean).join(" / ") || null, withdraw_days: most(p.withdraw_days, q.withdraw_days), partner: p.partner };
    return { fails, parts, confirmed: a.confirmed && b.confirmed };
}
const lwTake = (day, amount, how = "online", keep = 0) => ({ day, amount, how, keep });
export const lwDeposit = (amount, limit = null, bp = null) => Math.min(amount, roundDiv(amount * Math.min(bp || LW.deposit_bp, limit ?? 10000), 10000));
const lwKeep = (s, take, day) => (s.fails.way === "A" || (s.fails.way === "B" && day - take <= s.fails.keep_days) ? day : 0);
/** Paid in full: all kept until hand-over, a deposit and the rest inside the days it may be kept, or a small deposit and the rest in person. */
export function lwOnce(x, amount, today, day, limit = null) {
    if (!lwWhole(amount, 1) || !lwWhole(today) || !lwWhole(day) || day < today)
        throw new LwBad("number");
    const s = lwSetting(x), first = lwDeposit(amount, limit);
    if (s.fails.way === "A")
        return [lwTake(today, amount, "online", day)];
    if (s.fails.way === "B") {
        const near = Math.max(today, day - s.fails.keep_days);
        return near === today ? [lwTake(today, amount, "online", day)] : [lwTake(today, first), lwTake(near, amount - first, "online", day)].filter((t) => t.amount);
    }
    return [lwTake(today, first), lwTake(day, amount - first, "person")].filter((t) => t.amount);
}
/** A deposit and equal parts on fixed days before the event, or null where this country has none online. The last part is never later than a week before. */
export function lwInParts(x, amount, today, day, n, first_bp = null, limit = null) {
    if (!lwWhole(amount, 1) || !lwWhole(n, 2) || !lwWhole(today) || !lwWhole(day) || day < today)
        throw new LwBad("number");
    const s = lwSetting(x), p = s.parts;
    if (p.way === "C")
        return null;
    if (p.way === "D") {
        const d = lwDeposit(amount, limit);
        return [lwTake(today, d, "online", lwKeep(s, today, day)), lwTake(day, amount - d, "person")].filter((t) => t.amount);
    }
    let last = day - LW.last_days_before, most = Math.min(LW.most_parts, n);
    if (p.way === "B") {
        most = Math.min(most, p.most_parts);
        last = Math.min(last, today + p.most_days);
    }
    const k = Math.min(most, Math.floor((last - today) / LW.between_days) + 1);
    if (k < 2)
        return null;
    const first = lwDeposit(amount, limit, first_bp || LW.first_bp), rest = amount - first, out = [lwTake(today, first, "online", lwKeep(s, today, day))];
    let had = 0;
    for (let i = 1; i < k; i++) {
        const d = today + Math.floor(((last - today) * i) / (k - 1)), upto = roundDiv(rest * i, k - 1);
        out.push(lwTake(d, upto - had, "online", lwKeep(s, d, day)));
        had = upto;
    }
    return out.filter((t) => t.amount);
}
/** LynkOmni's share comes out of each part in proportion, and adds up exactly. */
export function lwShares(share, plan) { const total = plan.reduce((a, x) => a + x.amount, 0); let had = 0, upto = 0; return plan.map((x) => { upto += x.amount; const n = roundDiv(share * upto, total), one = n - had; had = n; return one; }); }
/** If the seller fails after the first parts: what comes back from the partner, and what the seller itself owes. Said before paying. */
export function lwSafe(plan, taken) { const l = plan.slice(0, taken), back = l.reduce((a, x) => a + (x.keep ? x.amount : 0), 0); return { back, owes: l.reduce((a, x) => a + x.amount, 0) - back }; }
export const lwMissed = (day, now) => (now < day ? "open" : now < day + LW.miss_days ? "remind" : "over");
