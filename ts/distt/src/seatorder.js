/** Food and drinks brought to somebody's own place (LynkLayout, 47; owner 25 December 2026; section 8; blueprint 64.12.12): the port of core/seat_orders.py, held to it by
 *  contract/vectors/seat-orders.v1.json. Made only once it is paid, or paid in cash when it is handed over; it follows the ticket when somebody is moved; what cannot be brought
 *  is given back. Staff see the place and the things, never who sits there. */
import { LAYOUTS } from "./layouts.generated.js";
const SO = LAYOUTS.seat_orders;
export class SoBad extends Error {
}
const soWhole = (n, a = 0) => typeof n === "number" && Number.isSafeInteger(n) && n >= a;
export function soOrder(id, ticket, place, want, menu, pay, now, end) {
    if (!SO.pay.includes(pay) || !place || !ticket)
        throw new SoBad("none");
    if (now >= end - SO.stop_before_end_min * 60)
        throw new SoBad("late");
    const l = Object.entries(want);
    if (!l.length || l.some(([, n]) => !soWhole(n, 1)) || l.reduce((a, [, n]) => a + n, 0) > SO.most_items)
        throw new SoBad("number");
    if (l.some(([k, n]) => !menu[k] || !soWhole(menu[k].price) || menu[k].left < n))
        throw new SoBad("few");
    const total = l.reduce((a, [k, n]) => a + menu[k].price * n, 0);
    return [{ id, ticket, place, items: l.map(([k, n]) => [k, n, menu[k].price]).sort((a, b) => (a[0] < b[0] ? -1 : 1)), total, pay, state: pay === "online" && total ? "waiting" : "paid", at: now, owed: 0 }, Object.fromEntries(Object.entries(menu).map(([k, x]) => [k, { ...x, left: x.left - (want[k] ?? 0) }]))];
}
export function soPaid(o, amount) { if ((o.state !== "waiting" && o.state !== "ended") || o.pay !== "online")
    return o; if (amount !== o.total)
    throw new SoBad("number"); return o.state === "waiting" ? { ...o, state: "paid" } : { ...o, owed: amount }; }
const soAgain = (o, menu) => { const n = new Map(o.items.map(([k, c]) => [k, c])); return Object.fromEntries(Object.entries(menu).map(([k, x]) => [k, { ...x, left: x.left + (n.get(k) ?? 0) }])); };
export function soStep(o, to, menu) { if (!(o.state === "paid" || (o.state === "making" && to !== "making")))
    throw new SoBad("state"); return to !== "back" ? [{ ...o, state: to }, menu] : [{ ...o, state: "back", owed: o.pay === "online" ? o.total : 0 }, soAgain(o, menu)]; }
export const soMoved = (l, ticket, place) => l.map((o) => (o.ticket === ticket && ["waiting", "paid", "making"].includes(o.state) ? { ...o, place } : o));
export function soClose(l, menu) { let m = menu; return [l.map((o) => { if (o.state === "waiting") {
        m = soAgain(o, m);
        return { ...o, state: "ended" };
    } if (o.state !== "paid" && o.state !== "making")
        return o; const [x, y] = soStep(o, "back", m); m = y; return x; }), m]; }
export const soBring = (l) => l.filter((o) => o.state === "paid" || o.state === "making").sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).map((o) => ({ id: o.id, place: o.place, items: o.items.map(([k, n]) => [k, n]), state: o.state, cash: o.pay === "cash" ? o.total : 0, at: o.at }));
