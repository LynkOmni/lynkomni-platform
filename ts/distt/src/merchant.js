/** LynkOmni merchant app rules (blueprint sections 2 and 5): who sees what on the role-aware home, stock levels and alerts,
 *  the day's summary, the insight of the day and the mode manager. No browser or Node APIs, so the same file runs in the phone
 *  emulator, the real app and the tests. Money is integer minor units; quantities are integer thousandths (1000 = one piece). */
import { lineTotal } from "./pos.js";
/** Roles of the contract ($defs.role). The owner always sees profit; the others only when the owner allows it. */
export const ROLES = ["owner", "manager", "cashier"];
export const canSeeProfit = (role, p) => role === "owner" || p.staffSeeProfit;
/** Settings that change what others may do (permissions, removing staff) stay with the owner. */
export const canChangeSettings = (role) => role === "owner";
export function homeBlocks(role, p) {
    const money = canSeeProfit(role, p) ? ["sales", "profit"] : role === "cashier" ? [] : ["sales"];
    return role === "owner" ? [...money, "new_sale", "alerts", "chats", "insight", "pending"]
        : [...money, "new_sale", "stock_check", "alerts", "chats", "pending"];
}
/** Stock after a sale. A sale is NEVER blocked: stock may go below zero and is flagged for the owner instead. */
export function afterSale(levels, sale) {
    const out = { ...levels };
    for (const l of sale.lines)
        out[l.product_id] = (out[l.product_id] ?? 0) - l.quantity_milli;
    return out;
}
export function adjust(levels, productId, deltaMilli) {
    if (!Number.isSafeInteger(deltaMilli) || deltaMilli === 0)
        throw new Error("invalid_quantity");
    return { ...levels, [productId]: (levels[productId] ?? 0) + deltaMilli };
}
/** A count replaces the level; the difference is what the device believed, kept for the owner. */
export function counted(levels, productId, countedMilli) {
    if (!Number.isSafeInteger(countedMilli) || countedMilli < 0)
        throw new Error("invalid_quantity");
    return { levels: { ...levels, [productId]: countedMilli }, differenceMilli: countedMilli - (levels[productId] ?? 0) };
}
export const stockState = (levelMilli, reorderAtMilli) => (levelMilli < 0 ? "negative" : levelMilli <= reorderAtMilli ? "low" : "ok");
/** Products that need the owner: below zero first (a conflict to look at), then low stock. */
export function stockAlerts(items, levels) {
    const negative = [], low = [];
    for (const i of items) {
        const s = stockState(levels[i.productId] ?? 0, i.reorderAtMilli);
        if (s === "negative")
            negative.push(i.productId);
        else if (s === "low")
            low.push(i.productId);
    }
    return { negative, low };
}
/** Cost of a line, rounded half up to a whole minor unit like line totals. */
export const lineCost = (qtyMilli, unitCost) => lineTotal(qtyMilli, unitCost, 0);
/** The daily closing summary. Voided sales do not count. Non-cash money counts as received only when the provider confirmed it. */
export function daySummary(sales, costs) {
    const s = { count: 0, total: 0, profit: 0, cash: 0, confirmed: 0, waiting: 0, failed: 0 };
    for (const d of sales) {
        if (d.voided)
            continue;
        s.count += 1;
        s.total += d.sale.total;
        s.profit += d.sale.lines.reduce((a, l) => a + l.line_total - lineCost(l.quantity_milli, costs[l.product_id] ?? 0), 0);
        const last = d.payments[d.payments.length - 1];
        if (!last)
            continue;
        if (last.status === "cash_received")
            s.cash += last.amount;
        else if (last.status === "confirmed")
            s.confirmed += last.amount;
        else if (last.status === "failed")
            s.failed += last.amount;
        else
            s.waiting += last.amount;
    }
    return s;
}
/** One insight for the day (section 5): the best seller by quantity, or nothing before the first sale. */
export function insight(sales) {
    const q = new Map();
    for (const d of sales)
        if (!d.voided)
            for (const l of d.sale.lines) {
                const h = q.get(l.product_id) ?? { name: l.product_name, qtyMilli: 0 };
                h.qtyMilli += l.quantity_milli;
                q.set(l.product_id, h);
            }
    let best = null;
    for (const [productId, v] of q)
        if (!best || v.qtyMilli > best.qtyMilli)
            best = { productId, ...v };
    return best;
}
export const mode = (link, forcedOffline) => (link === "good" && !forcedOffline ? "online" : "offline");
/** Weak links still try to send now and then; a forced offline never sends. */
export const maySync = (link, forcedOffline) => !forcedOffline && link !== "none";
/** The sync chip: how many items wait, and the least advanced state among them (five-state vocabulary only). */
export function pending(states) {
    const waiting = states.filter((s) => s === "queued" || s === "sent");
    return { count: waiting.length, state: waiting.includes("queued") ? "queued" : waiting.length ? "sent" : "accepted" };
}
