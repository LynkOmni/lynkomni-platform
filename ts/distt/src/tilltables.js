import { tpHalf, tpShare } from "./tillprice.js";
import { tlChoices } from "./tilllive.js";
const TB_OK = { ok: true }, tbNo = (why) => ({ ok: false, why });
const tbWhole = (n, least = 1) => typeof n === "number" && Number.isSafeInteger(n) && n >= least;
export class LiveTables {
    menu;
    priceOf;
    now;
    service;
    tables = [];
    out = {};
    n = 0;
    constructor(menu, priceOf, now, service = { bp: 0, from_guests: 1 }) {
        this.menu = menu;
        this.priceOf = priceOf;
        this.now = now;
        this.service = service;
    }
    id(p) { return `${p}${++this.n}`; }
    open(name, guests, by) { if (!tbWhole(guests))
        return tbNo("tl_why_amount"); if (this.tables.some((t) => !t.closed && t.names.includes(name)))
        return tbNo("tl_why_table"); const t = { id: this.id("t"), names: [name], guests, by, opened: this.now(), allergies: {}, dishes: [], bills: [] }; this.tables.push(t); return { ok: true, id: t.id }; }
    get(id) { return this.tables.find((t) => t.id === id && !t.closed) ?? null; }
    /** What a guest must not have. Dishes already ordered are looked at again. */
    allergy(id, seat, list) { const t = this.get(id); if (!t || !tbWhole(seat) || seat > t.guests)
        return tbNo("tl_why_state"); t.allergies[seat] = [...list]; for (const d of t.dishes)
        if (d.seat === seat || d.seat === 0)
            d.warn = this.warn(t, d.sku, d.seat); return TB_OK; }
    warn(t, sku, seat) { const has = this.menu.find((m) => m.sku === sku)?.allergens, asked = seat ? (t.allergies[seat] ?? []) : [...new Set(Object.values(t.allergies).flat())]; if (!asked.length)
        return []; return has ? asked.filter((a) => has.includes(a)) : ["ask_kitchen"]; }
    /** seat 0 is for the whole table. A warning never stops the order: the waiter asks the guest and the kitchen. */
    order(id, sku, seat, o = {}) {
        const t = this.get(id), m = this.menu.find((x) => x.sku === sku);
        if (!t || t.bills.length)
            return tbNo("tl_why_state");
        if (!m)
            return tbNo("tl_why_item");
        if (this.out[sku])
            return tbNo("tl_why_out");
        if (!tbWhole(seat, 0) || seat > t.guests || !tbWhole(o.qty ?? 1))
            return tbNo("tl_why_amount");
        const p = this.priceOf(sku), x = tlChoices(m, o.choices ?? {});
        if (p === null)
            return tbNo("tl_why_price");
        if (x === null)
            return tbNo("tl_why_choice");
        const d = { id: this.id("d"), sku, name: m.name, seat, qty: o.qty ?? 1, price: p + x, course: o.course ?? m.course ?? 1, station: m.station ?? "", note: o.note ?? "", state: "waiting", warn: this.warn(t, sku, seat), ...(o.choices ? { choices: o.choices, extra: x } : {}) };
        t.off = 0;
        t.dishes.push(d);
        return { ok: true, id: d.id, warn: d.warn };
    }
    /** One course goes to its stations, each dish once; the tickets say seat, note and allergy. */
    send(id, course) { const t = this.get(id), out = {}; for (const d of t?.dishes ?? [])
        if (d.state === "waiting" && d.course === course) {
            d.state = "sent";
            d.sent_at = this.now();
            (out[d.station] ??= []).push(d);
        } return out; }
    ready(dish) { const d = this.dish(dish); if (d?.state !== "sent")
        return tbNo("tl_why_state"); d.state = "ready"; d.ready_at = this.now(); return TB_OK; }
    serve(dish) { const d = this.dish(dish); if (d?.state !== "ready")
        return tbNo("tl_why_state"); d.state = "served"; return TB_OK; }
    dish(id) { return this.tables.flatMap((t) => t.dishes).find((d) => d.id === id); }
    /** What is not sent yet comes off freely; what the kitchen has needs a manager who is not the one who asks. */
    off(id, dish, by, yes = null) { const t = this.get(id), d = t?.dishes.find((x) => x.id === dish); if (!t || !d || d.state === "off" || t.bills.length)
        return tbNo("tl_why_state"); if (d.state !== "waiting") {
        if (!yes?.manager)
            return tbNo("tl_why_manager");
        if (yes.id === by)
            return tbNo("tl_why_own");
    } d.state = "off"; t.off = 0; return TB_OK; }
    /** The next course may go once everything sent of this one is on the table. */
    next(id) { const t = this.get(id); if (!t || t.dishes.some((d) => d.state === "sent" || d.state === "ready"))
        return null; const w = t.dishes.filter((d) => d.state === "waiting").map((d) => d.course); return w.length ? Math.min(...w) : null; }
    /** A station's list, oldest first, with the minutes it waits. */
    station(name) { return this.tables.filter((t) => !t.closed).flatMap((t) => t.dishes.filter((d) => d.station === name && d.state === "sent").map((d) => ({ table: t.names.join("+"), dish: d, minutes: Math.floor((this.now() - d.sent_at) / 60) }))).sort((a, b) => a.dish.sent_at - b.dish.sent_at || (a.dish.id < b.dish.id ? -1 : 1)); }
    move(id, to) { const t = this.get(id); if (!t)
        return tbNo("tl_why_state"); if (this.tables.some((x) => x !== t && !x.closed && x.names.includes(to)))
        return tbNo("tl_why_table"); t.names = [to]; return TB_OK; }
    /** Two parties become one: seats of the second follow after those of the first, with their allergies. */
    join(id, other) { const a = this.get(id), b = this.get(other); if (!a || !b || a === b || a.bills.length || b.bills.length)
        return tbNo("tl_why_state"); for (const d of b.dishes)
        a.dishes.push({ ...d, seat: d.seat ? d.seat + a.guests : 0 }); for (const [s, l] of Object.entries(b.allergies))
        a.allergies[Number(s) + a.guests] = l; a.guests += b.guests; a.off = 0; a.names.push(...b.names); b.dishes = []; b.closed = this.now(); return TB_OK; }
    /** Guests who leave without ordering: the table is free again. */
    close(id) { const t = this.get(id); if (!t || t.dishes.some((d) => d.state !== "off"))
        return tbNo("tl_why_state"); t.closed = this.now(); return TB_OK; }
    /** The till worked out the shop's offers for these dishes: they come off the bill, shared by what each part costs. */
    offers(id, off) { const t = this.get(id); if (!t || t.bills.length)
        return tbNo("tl_why_state"); const full = this.sum(t); if (!tbWhole(off, 0) || off > full)
        return tbNo("tl_why_amount"); t.off = off; return TB_OK; }
    sum(t) { return t.dishes.filter((d) => d.state !== "off").reduce((a, d) => a + d.qty * d.price, 0); }
    owed(id) { const t = this.tables.find((x) => x.id === id), goods = this.sum(t) - (t.off ?? 0), service = t.guests >= this.service.from_guests ? tpHalf(goods, this.service.bp, 10_000) : 0; return { goods, service, total: goods + service }; }
    /** even: n parts. seats: each pays their own, dishes for the table shared by all. lines: chosen dishes, every dish in exactly one bill. amounts: as told, adding up. */
    split(id, how, o = {}) {
        const t = this.get(id);
        if (!t || t.bills.some((b) => b.paid))
            return tbNo("tl_why_state");
        if (t.dishes.some((d) => d.state === "waiting"))
            return tbNo("tl_why_waiting");
        const w = this.owed(id);
        if (!w.total)
            return tbNo("tl_why_state");
        const live = t.dishes.filter((d) => d.state !== "off");
        let goods;
        if (how === "even") {
            if (!tbWhole(o.parts) || o.parts > 99)
                return tbNo("tl_why_amount");
            goods = tpShare(w.goods, Array(o.parts).fill(1));
        }
        else if (how === "seats") {
            goods = Array(t.guests).fill(0);
            for (const d of live)
                if (d.seat)
                    goods[d.seat - 1] += d.qty * d.price;
            tpShare(live.filter((d) => !d.seat).reduce((a, d) => a + d.qty * d.price, 0), goods.map(() => 1)).forEach((x, i) => { goods[i] += x; });
        }
        else if (how === "lines") {
            const all = (o.lines ?? []).flat();
            if (all.length !== live.length || new Set(all).size !== all.length || !live.every((d) => all.includes(d.id)))
                return tbNo("tl_why_split");
            goods = o.lines.map((g) => g.reduce((a, x) => { const d = live.find((y) => y.id === x); return a + d.qty * d.price; }, 0));
        }
        else {
            const A = o.amounts ?? [];
            if (!A.length || !A.every((x) => tbWhole(x)) || A.reduce((a, b) => a + b, 0) !== w.total)
                return tbNo("tl_why_split");
            t.bills = A.map((amount) => ({ id: this.id("b"), how, amount, service: 0, tip: 0, paid: false }));
            tpShare(w.service, A).forEach((x, i) => { t.bills[i].service = x; });
            return { ok: true, bills: t.bills };
        }
        if (t.off)
            goods = tpShare(w.goods, goods);
        const sv = tpShare(w.service, goods);
        t.bills = goods.map((g, i) => ({ id: this.id("b"), how, amount: g + sv[i], service: sv[i], tip: 0, paid: false })).filter((b) => b.amount > 0);
        return { ok: true, bills: t.bills };
    }
    unsplit(id) { const t = this.get(id); if (!t || t.bills.some((b) => b.paid))
        return tbNo("tl_why_state"); t.bills = []; return TB_OK; }
    /** Paid means the till says so: cash taken, or the provider confirmed. The table closes with its last bill. */
    paid(id, bill, tip = 0) { const t = this.get(id), b = t?.bills.find((x) => x.id === bill); if (!t || !b || b.paid)
        return tbNo("tl_why_state"); if (!tbWhole(tip, 0))
        return tbNo("tl_why_amount"); b.paid = true; b.tip = tip; if (t.bills.every((x) => x.paid))
        t.closed = this.now(); return TB_OK; }
    tips(from, to) { return this.tables.filter((t) => t.closed && t.closed >= from && t.closed < to).flatMap((t) => t.bills).reduce((a, b) => a + b.tip, 0); }
    /** Best times to sit: minutes from opening to closing, the middle one. */
    turn() { const m = this.tables.filter((t) => t.closed && t.bills.length).map((t) => Math.floor((t.closed - t.opened) / 60)).sort((a, b) => a - b); return m.length ? m[Math.floor((m.length - 1) / 2)] : null; }
}
/** Tips among the team, to the last coin: the same for each, or by minutes worked and the weight of the job. The house takes no part. */
export function tbTips(amount, team, how) {
    const in_ = team.filter((p) => p.minutes > 0);
    if (!tbWhole(amount, 0) || !in_.length || new Set(in_.map((p) => p.person)).size !== in_.length)
        return null;
    const s = tpShare(amount, in_.map((p) => (how === "even" ? 1 : p.minutes * (p.weight ?? 1))));
    return Object.fromEntries(in_.map((p, i) => [p.person, s[i]]));
}
