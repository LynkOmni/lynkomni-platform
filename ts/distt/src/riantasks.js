/** LynkRian's one-tap tasks on a business's own records: the port of core/rian_tasks.py. Rules: catalog/rian-tasks.v1.json; cases:
 *  contract/vectors/rian-tasks.v1.json (python3 tools/rian_tasks_vectors.py). No model is asked and nothing is sent, ordered or changed
 *  here. Amounts are whole minor units; days are "2026-12-25". */
import { RIAN_TASKS } from "./riantasks.generated.js";
/** A real calendar day as a number, or null. */
function rtDay(s) {
    if (typeof s !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s) || s.startsWith("0000"))
        return null;
    const at = Date.parse(`${s}T00:00:00Z`);
    return Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== s ? null : at / 864e5;
}
const rtWhole = (v) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
/** Text in the order of its characters, the same on every device. */
const rtText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** n / d to the nearest whole number, a half away from zero. */
function rtHalfAway(n, d) { const [a, b] = [BigInt(Math.abs(n)), BigInt(d)], q = Number((2n * a + b) / (2n * b)); return n < 0 && q ? -q : q; }
/** One draft for each customer and currency, the longest overdue first. */
export function rtChaseLate(invoices, today) {
    const now = rtDay(today), rows = new Map(), out = Object.fromEntries(RIAN_TASKS.chase_late.left_out.map((k) => [k, 0]));
    for (const i of invoices) {
        const due = rtDay(i.due);
        if (due === null || !rtWhole(i.left) || !i.customer || !i.currency) {
            out["incomplete"]++;
            continue;
        }
        if (!i.left || due >= now)
            continue;
        if (i.held && Object.hasOwn(out, i.held)) {
            out[i.held]++;
            continue;
        }
        const k = JSON.stringify([i.customer, i.currency]), r = rows.get(k) ?? { customer: i.customer, currency: i.currency, total: 0, days: 0, invoices: [] };
        rows.set(k, r);
        r.total += i.left;
        r.days = Math.max(r.days, now - due);
        r.invoices.push({ id: i.id, due: i.due, days: now - due, left: i.left });
    }
    for (const r of rows.values())
        r.invoices.sort((a, b) => b.days - a.days || rtText(a.id, b.id));
    return { drafts: [...rows.values()].sort((a, b) => b.days - a.days || rtText(a.customer, b.customer) || rtText(a.currency, b.currency)), left_out: out };
}
/** What to order for tomorrow, and what is too new to say (quantities in whole thousandths). */
export function rtTomorrowStock(items, sales, today) {
    const r = RIAN_TASKS.tomorrow_stock, tomorrow = rtDay(today) + 1, days = Array.from({ length: r.weeks }, (_, w) => tomorrow - 7 * (w + 1)), sold = new Map();
    for (const s of sales) {
        const d = rtDay(s.day);
        if (d === null || !rtWhole(s.quantity))
            continue;
        const m = sold.get(s.item) ?? new Map();
        sold.set(s.item, m);
        m.set(d, (m.get(d) ?? 0) + s.quantity);
    }
    const order = [], too_new = [];
    for (const i of items) {
        const m = sold.get(i.id), first = m ? Math.min(...m.keys()) : tomorrow, known = days.filter((d) => first <= d);
        if (known.length < r.weeks_min) {
            too_new.push(i.id);
            continue;
        }
        const need = Math.ceil(known.reduce((n, d) => n + (m.get(d) ?? 0), 0) / known.length), there = i.on_hand + (i.arriving ?? []).reduce((n, a) => { const d = rtDay(a.day); return d !== null && d <= tomorrow ? n + a.quantity : n; }, 0);
        if (need > there)
            order.push({ item: i.id, need, there, order: need - Math.max(0, there), weeks: known.length });
    }
    return { order: order.sort((a, b) => b.order - a.order || rtText(a.item, b.item)), too_new };
}
/** The last seven full days beside the seven before, for each currency. */
export function rtWeekSummary(sales, costs, today) {
    const now = rtDay(today), out = new Map(), best = new Map();
    let left_out = 0;
    for (const [sold, rows] of [[true, sales], [false, costs]])
        for (const s of rows) {
            const d = rtDay(s.day);
            if (d === null || !Number.isSafeInteger(s.amount) || !s.currency) {
                left_out++;
                continue;
            }
            const back = now - d;
            if (back < 1 || back > 14)
                continue;
            const r = out.get(s.currency) ?? { currency: s.currency, sales: 0, costs: 0, before: 0, costs_before: 0, left: 0, change_bp: null, best: null }, m = best.get(s.currency) ?? new Map();
            out.set(s.currency, r);
            best.set(s.currency, m);
            if (back > 7) {
                if (sold)
                    r.before += s.amount;
                else
                    r.costs_before += s.amount;
            }
            else if (sold) {
                r.sales += s.amount;
                m.set(s.day, (m.get(s.day) ?? 0) + s.amount);
            }
            else
                r.costs += s.amount;
        }
    for (const r of out.values()) {
        r.left = r.sales - r.costs;
        r.change_bp = r.before > 0 ? rtHalfAway(10000 * (r.sales - r.before), r.before) : null;
        let top = 0;
        for (const [day, n] of [...best.get(r.currency)].sort((a, b) => rtText(a[0], b[0])))
            if (n > top) {
                top = n;
                r.best = day;
            }
    }
    return { weeks: [...out.values()].sort((a, b) => rtText(a.currency, b.currency)), left_out };
}
/** Tomorrow's bookings in time order, with clashes and what nobody has confirmed. */
export function rtTomorrowBookings(bookings, today) {
    const tomorrow = rtDay(today) + 1, rows = bookings.filter((b) => rtDay(b.day) === tomorrow && b.state !== "cancelled").sort((a, b) => a.start - b.start || a.end - b.end || rtText(a.id, b.id)), clash = new Set();
    rows.forEach((a, n) => { for (const b of rows.slice(n + 1))
        if (a.with && a.with === b.with && b.start < a.end && a.start < b.end) {
            clash.add(a.id);
            clash.add(b.id);
        } });
    return { rows: rows.map((b) => ({ id: b.id, start: b.start, end: b.end, with: b.with, clash: clash.has(b.id), to_confirm: b.state !== "confirmed" })), clashes: clash.size };
}
/** Rent that is late or falls due soon, the longest overdue first. */
export function rtRentDue(rents, today) {
    const now = rtDay(today), rows = [], totals = new Map();
    let left_out = 0;
    for (const r of rents) {
        const due = rtDay(r.due);
        if (due === null || !rtWhole(r.left) || !r.currency) {
            left_out++;
            continue;
        }
        if (!r.left || due > now + RIAN_TASKS.rent_due.ahead_days)
            continue;
        rows.push({ id: r.id, tenant: r.tenant, due: r.due, days: now - due, left: r.left, currency: r.currency });
        totals.set(r.currency, (totals.get(r.currency) ?? 0) + r.left);
    }
    return { rows: rows.sort((a, b) => b.days - a.days || rtText(a.tenant, b.tenant) || rtText(a.id, b.id)), totals: [...totals].sort((a, b) => rtText(a[0], b[0])).map(([currency, left]) => ({ currency, left })), left_out };
}
/** A Confirm card for a new price, or why there is none. */
export function rtPriceChange(old, price, cost) {
    if (!rtWhole(price) || !price)
        return { ok: false, why: "not_a_price" };
    if (price === old)
        return { ok: false, why: "same_price" };
    return { ok: true, why: null, old, new: price, change: price - old, change_bp: old ? rtHalfAway(10000 * (price - old), old) : null, above_cost: cost === null ? null : price - cost, below_cost: cost !== null && price < cost };
}
