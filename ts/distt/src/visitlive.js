/** What tours, tables, appointments, classes and spaces share in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json): people, rooms and things
 *  that are free together or not at all, a number of places held and kept, a number of people inside that is never passed, and a year that agrees. */
import { bkShare } from "./booklive.js";
export class VsPlan {
    units = new Map();
    busy = new Map();
    add(x) { this.units.set(x.id, { size: 1, has: [], after: 0, from: -Infinity, to: Infinity, ...x }); }
    isFree(id, from, to, but = "") { const u = this.units.get(id); return from >= u.from && to <= u.to && !(this.busy.get(id) ?? []).some((b) => b.by !== but && from < b.to + u.after && to + u.after > b.from); }
    /** The ones that fit, the smallest first, so that the big one stays for who needs it. */
    fits(n, from, to) { const f = n.first ?? []; return [...this.units.values()].filter((u) => u.kind === n.kind && u.size >= (n.size ?? 1) && (n.has ?? []).every((h) => u.has.includes(h)) && (!n.only || n.only.includes(u.id)) && this.isFree(u.id, from, to)).sort((a, b) => Number(f.includes(b.id)) - Number(f.includes(a.id)) || a.size - b.size || a.has.length - b.has.length || (a.id < b.id ? -1 : 1)).map((u) => u.id); }
    /** Every leg with everything it needs, or nothing at all. */
    take(by, legs) {
        const out = [], put = [];
        const undo = () => { for (const [u] of put)
            this.leave(by, u); return null; };
        for (const l of legs) {
            const all = l.needs.flatMap((n) => Array.from({ length: n.n ?? 1 }, () => this.fits(n, l.from, l.to))), order = all.map((_, i) => i).sort((a, b) => all[a].length - all[b].length), got = new Map(), who = new Map();
            const seek = (i, seen) => { for (const u of all[i]) {
                if (seen.has(u))
                    continue;
                seen.add(u);
                const o = who.get(u);
                if (o === undefined || seek(o, seen)) {
                    who.set(u, i);
                    got.set(i, u);
                    return true;
                }
            } return false; };
            for (const i of order)
                if (!seek(i, new Set()))
                    return undo();
            const ids = all.map((_, i) => got.get(i));
            for (const u of ids) {
                (this.busy.get(u) ?? this.busy.set(u, []).get(u)).push({ from: l.from, to: l.to, by });
                put.push([u, by]);
            }
            out.push(ids);
        }
        return out;
    }
    leave(by, unit) { for (const [u, l] of this.busy)
        if (!unit || u === unit)
            this.busy.set(u, l.filter((b) => b.by !== by)); }
    uses(id) { return [...(this.busy.get(id) ?? [])].sort((a, b) => a.from - b.from); }
    clashes() { let n = 0; for (const [u, l] of this.busy) {
        const s = [...l].sort((a, b) => a.from - b.from);
        for (let i = 1; i < s.length; i++)
            if (s[i].from < s[i - 1].to + this.units.get(u).after)
                n++;
    } return n; }
}
/** A number of places: held for a while, kept when paid, free again when the time is over. Whoever sells, it is one number. */
export class VsPlaces {
    most;
    now;
    held = new Map();
    kept = new Map();
    constructor(most, now) {
        this.most = most;
        this.now = now;
    }
    free() { for (const [k, h] of this.held)
        if (h.until <= this.now())
            this.held.delete(k); return this.most - [...this.held.values()].reduce((n, h) => n + h.n, 0) - [...this.kept.values()].reduce((n, x) => n + x, 0); }
    hold(k, n, s = 600) { if (this.held.has(k) || this.kept.has(k))
        return true; if (n < 1 || this.free() < n)
        return false; this.held.set(k, { n, until: this.now() + s }); return true; }
    keep(k) { if (this.kept.has(k))
        return true; this.free(); const h = this.held.get(k); if (!h)
        return false; this.held.delete(k); this.kept.set(k, h.n); return true; }
    drop(k) { this.held.delete(k); this.kept.delete(k); }
}
/** People inside over time: a stay is allowed only when the number is never above the most at any moment of it. */
export class VsInside {
    most;
    l = [];
    constructor(most) {
        this.most = most;
    }
    at(t) { return this.l.reduce((n, x) => n + (x.from <= t && t < x.to ? x.n : 0), 0); }
    peak(from, to) { return Math.max(this.at(from), ...this.l.filter((x) => x.from > from && x.from < to).map((x) => this.at(x.from))); }
    add(by, from, to, n) { if (this.peak(from, to) + n > this.most)
        return false; this.l.push({ from, to, n, by }); return true; }
    out(by, t) { for (const x of this.l)
        if (x.by === by && x.to > t)
            x.to = Math.max(x.from, t); }
}
/** Money to parts that add up to it, the first ones a unit more. */
export function vsParts(total, weights) { const all = weights.reduce((n, w) => n + w, 0), s = weights.map((w) => (all ? Math.floor((total * w) / all) : 0)); let left = total - s.reduce((n, x) => n + x, 0); for (let i = 0; left > 0 && i < s.length; i++)
    if (weights[i]) {
        s[i]++;
        left--;
    } return s; }
export const vsTax = (n, bp) => n - Math.round((n * 10000) / (10000 + bp));
/** A year by country or house: what came in is commission, tax, costs, refunds and what the business keeps. */
export class VsYear {
    t = new Map();
    of(k) { let x = this.t.get(k); if (!x) {
        x = { n: 0, paid: 0, back: 0, tax: 0, costs: 0, commission: 0, keeps: 0, held: 0 };
        this.t.set(k, x);
    } return x; }
    row(k, r) { const x = this.of(k), kept = r.paid - (r.back ?? 0) - (r.held ?? 0), tax = vsTax(kept, r.tax_bp), c = kept > 0 ? r.commission : 0; x.n++; x.paid += r.paid; x.back += r.back ?? 0; x.held += r.held ?? 0; x.tax += tax; x.costs += r.costs ?? 0; x.commission += c; x.keeps += kept - tax - (r.costs ?? 0) - c; }
    agrees() { return [...this.t.values()].every((x) => x.paid === x.back + x.held + x.tax + x.costs + x.commission + x.keeps); }
    differ(books) { return [...books].map(([k, n]) => ({ k, by: this.of(k).paid - n })).filter((x) => x.by); }
}
/** Stars that come from many new accounts or one device on few days: shown to a person, never taken away by itself. */
export function vsStarsLook(l, least = 10) { const top = (f) => { const m = new Map(); for (const x of l)
    m.set(f(x), (m.get(f(x)) ?? 0) + 1); return Math.max(0, ...m.values()); }, why = [...(top((x) => x.device) >= 5 ? ["device"] : []), ...(top((x) => x.day) >= least && top((x) => x.day) * 2 >= l.length ? ["day"] : []), ...(l.length >= least && l.filter((x) => x.first).length * 10 >= l.length * 8 ? ["new"] : [])]; return { look: why.length >= 2, why }; }
export const vsShare = bkShare;
/** Each one gets a place that suits, so that the worth of those who have one is as large as it can be (the heaviest first, moving others along when that helps). */
export function vsMatch(l, slots, suits) { const has = new Map(), put = (x, seen) => { for (const s of slots) {
    if (seen.has(s) || !suits(x, s))
        continue;
    seen.add(s);
    const o = has.get(s);
    if (!o || put(o, seen)) {
        has.set(s, x);
        return true;
    }
} return false; }; for (const x of [...l].sort((a, b) => b.worth - a.worth || (a.id < b.id ? -1 : 1)))
    put(x, new Set()); return new Map([...has].map(([s, x]) => [x.id, s])); }
