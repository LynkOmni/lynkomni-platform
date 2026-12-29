/** Tours and activities in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json tour), on ts/src/visitlive.ts. A tour runs only with everybody and everything
 *  it needs; what was promised is written down and only that decides; safety is asked before the sale and the answers are not kept; a sign is only a reason to look.
 *  Times are whole seconds, money is whole minor units, and guests are only references. */
import { VISITS } from "./visits.generated.js";
import { vsParts } from "./visitlive.js";
const TU = VISITS.tour, TU_H = 3600;
/** Mornings lost: who leaves first is moved first, on the first good morning they still have. Who has none is owed everything back. */
export function tuMoved(guests, days) {
    const left = new Map([...days].sort((a, b) => a.day - b.day).map((d) => [d.day, d.places])), to = new Map(), back = [];
    for (const g of [...guests].sort((a, b) => a.leaves - b.leaves || (a.id < b.id ? -1 : 1))) {
        const d = [...left].find(([day, p]) => day < g.leaves && p >= g.n);
        if (d) {
            left.set(d[0], d[1] - g.n);
            to.set(g.id, d[0]);
        }
        else
            back.push({ id: g.id, amount: g.paid });
    }
    return { to, back };
}
/** Fewer guests than the tour needs: the price if they still go, and it runs only when every one of them says yes. */
export class TuFew {
    who;
    said = new Map();
    each;
    constructor(price, least, who) {
        this.who = who;
        this.each = Math.max(price, Math.ceil((price * least) / who.length));
    }
    say(id, x) { if (!this.who.includes(id))
        return false; this.said.set(id, x); return true; }
    open() { return this.who.filter((w) => !this.said.has(w)); }
    runs() { return [...this.said.values()].some((x) => x !== "go") ? false : this.open().length ? null : true; }
}
/** The last hour a dive may end before a flight; more hours after several dives. */
export function tuDive(ends, dives, flight) { const hours = dives > 1 ? TU.dives_fly_h : TU.dive_fly_h, latest = flight - hours * TU_H; return { ok: ends <= latest, hours, latest }; }
/** Safety questions before the sale. What stops a guest is said to them; only "asked, and may take part" is kept. */
export function tuSafe(rule, a) { const out = (r, x) => x < r[0] || x > r[1], why = [...(out(rule.cm, a.cm) ? ["height"] : []), ...(out(rule.g, a.g) ? ["weight"] : []), ...(a.age < rule.from ? ["age"] : []), ...a.has.filter((h) => rule.not.includes(h))]; return { ok: !why.length, why, keep: { asked: true, ok: !why.length } }; }
/** A ship's guests on tours: only tours that are back in time are offered, first wish first, the ones with fewest wishes left before others. */
export function tuShip(ashore, leaves, tours, guests) {
    const last = leaves - TU.ship_margin_min * 60, good = new Map(tours.filter((t) => t.at >= ashore && t.at + t.min * 60 <= last).map((t) => [t.id, t.places])), sold = new Map(), none = [];
    for (const g of guests) {
        const t = g.wants.find((w) => (good.get(w) ?? 0) > 0);
        if (t) {
            good.set(t, good.get(t) - 1);
            sold.set(g.id, t);
        }
        else
            none.push(g.id);
    }
    return { sold, none, never: tours.filter((t) => !good.has(t.id)).map((t) => t.id) };
}
/** One group, its languages, wheelchairs and food: what is still missing is named, and nothing is sold while something is. */
export function tuFits(group, x) { const spoken = new Set(x.guides.flat()); return [...group.langs.filter((l) => !spoken.has(l)).map((l) => `language:${l}`), ...(x.bus.seats + x.bus.chairs < group.n || x.bus.seats < group.n - group.chairs ? ["seats"] : []), ...(x.bus.chairs < group.chairs ? ["chairs"] : []), ...(group.chairs && !x.path_flat ? ["path"] : []), ...group.foods.filter((f) => !x.lunch.includes(f)).map((f) => `food:${f}`)]; }
/** One price in the guest's currency with every line; a fee in another currency has its rate as a fraction with the day, and no rate means no price. */
export function tuPrice(currency, lines, rates) { const out = []; for (const l of lines) {
    const own = l.currency === currency, r = own ? null : rates[l.currency];
    if (!own && !r)
        return { missing: l.currency };
    out.push({ what: l.what, amount: r ? Math.ceil((l.n * l.each * r[0]) / r[1]) : l.n * l.each, rate: r ?? null });
} return { lines: out, total: out.reduce((n, l) => n + l.amount, 0) }; }
/** Somebody is not back: first a call, then the search, sooner when it gets dark. The last place is given only when the guest shared it. */
export function tuMissing(due, now, dark, last) { const m = TU.missing, search_at = Math.max(due + m.call_min * 60, Math.min(due + m.search_min * 60, dark - m.dark_min * 60)); return { step: now >= search_at ? "search" : now >= due + m.call_min * 60 ? "call" : "wait", search_at, last: last?.shared ? { place: last.place, t: last.t } : null }; }
/** Streets are closed: each lost stop is replaced by one of its own kind where there is one, and the minutes that are lost are paid back by their share. */
export function tuRoute(paid, stops, closed, others) { const free = others.filter((o) => !closed.has(o.id) && !stops.some((s) => s.id === o.id)), all = stops.reduce((n, s) => n + s.min, 0), route = []; let lost = 0; for (const s of stops) {
    if (!closed.has(s.id)) {
        route.push(s.id);
        continue;
    }
    const i = free.findIndex((o) => o.kind === s.kind);
    if (i < 0)
        lost += s.min;
    else
        route.push(free.splice(i, 1)[0].id);
} const lost_bp = Math.round((lost * 10000) / all), runs = 10000 - lost_bp >= TU.stops_least_bp; return { route: runs ? route : [], lost_bp, back: runs ? Math.round((paid * lost) / all) : paid, runs }; }
/** Guests who cancelled and were yet seen on the tour. Three or more by one guide is a reason to ask, never a judgement. */
export function tuOutside(l, least = 3) { const m = new Map(); for (const x of l)
    if (x.cancelled && x.seen)
        (m.get(x.guide) ?? m.set(x.guide, new Set()).get(x.guide)).add(x.guest); return [...m].filter(([, s]) => s.size >= least).map(([guide, s]) => ({ guide, n: s.size, next: "ask" })); }
/** Papers with their last day: a tour is sold only when each lasts to the end of the tour. */
export const tuPapers = (papers, needs, last_day) => needs.filter((p) => !papers[p] || papers[p] < last_day);
/** Each visa needs so many days; some can only be asked for after another. What is no longer possible is said before the sale. */
export function tuVisas(booked, enters) { const ready = new Map(), get = (c, seen = []) => { const have = ready.get(c); if (have !== undefined)
    return have; const e = enters.find((x) => x.country === c); const r = (e.after && !seen.includes(e.after) ? get(e.after, [...seen, c]) : booked) + e.wait; ready.set(c, r); return r; }; for (const e of enters)
    get(e.country); return { late: enters.filter((e) => ready.get(e.country) > e.day).map((e) => e.country), ready }; }
/** The boat has left: the next one with room, free or for the late fee that was shown; none today means the shown part back. */
export function tuLate(n, came, r, paid, next) { const b = [...next].sort((a, c) => a.at - c.at).find((x) => x.at >= came && x.free >= n); return b ? { boat: b.id, pay: came <= r.left + r.free_min * 60 ? 0 : r.fee * n, back: 0 } : { boat: null, pay: 0, back: Math.round((paid * r.back_bp) / 10000) }; }
/** A private tour shared by families, and one leaves: by the rule they saw, the others share the price or the one who leaves still pays. */
export function tuShare(price, families, leaves, rule, most) { const before = vsParts(price, families.map(() => 1)); if (rule === "leaver_pays")
    return { pays: new Map(families.map((f, i) => [f, before[i]])), ask: false }; const stay = families.filter((f) => f !== leaves), now = vsParts(price, stay.map(() => 1)); return { pays: new Map([...stay.map((f, i) => [f, now[i]]), [leaves, 0]]), ask: now[0] > most }; }
/** A kitchen for a class: places and stoves are enough, and what one guest must not touch is on no stove at all. */
export function tuKitchen(parties, k, dishes) {
    const not = new Set(parties.flatMap((p) => p.not)), left = dishes.filter((d) => !d.has.some((h) => not.has(h))).map((d) => d.id), stoves = [], n = parties.reduce((s, p) => s + p.n, 0);
    for (const p of [...parties].sort((a, b) => Number(!!b.not.length) - Number(!!a.not.length) || b.n - a.n)) {
        let left_n = p.n;
        while (left_n > 0) {
            let s = p.not.length ? undefined : stoves.find((x) => x.length < k.each && !parties.some((q) => q.not.length && x.includes(q.id)));
            if (!s) {
                s = [];
                stoves.push(s);
            }
            while (left_n > 0 && s.length < k.each) {
                s.push(p.id);
                left_n--;
            }
        }
    }
    return { ok: n <= k.places && stoves.length <= k.stoves && left.length > 0, stoves, dishes: left };
}
/** Only what was promised in words decides; a hope that was called a hope is not owed. */
export function tuPromise(paid, said, happened) { const owed = said.filter((s) => s.sure && !happened.has(s.what)); return { back: Math.min(paid, owed.reduce((n, s) => n + Math.round((paid * s.back_bp) / 10000), 0)), owed: owed.map((s) => s.what) }; }
/** Tips and pay of the guides by the company's own shares. Each guide can read each line that made the sum. */
export class TuPay {
    l = [];
    add(tour, tip, guides) { if (!guides.length || this.l.some((x) => x.tour === tour))
        return false; const p = vsParts(tip, guides.map((g) => g.share)); guides.forEach((g, i) => this.l.push({ tour, guide: g.id, tip: p[i], pay: g.pay })); return true; }
    mine(guide) { return this.l.filter((x) => x.guide === guide).map(({ tour, tip, pay }) => ({ tour, tip, pay })); }
    sum(guide) { return this.l.filter((x) => !guide || x.guide === guide).reduce((n, x) => n + x.tip + x.pay, 0); }
}
/** A voice tour kept on the phone: each person goes at their own speed, and what is not on the phone is said before going in. */
export class TuVoice {
    stops;
    have;
    lang;
    at = 0;
    constructor(stops, have, lang) {
        this.stops = stops;
        this.have = have;
        this.lang = lang;
    }
    missing() { return this.stops.filter((s) => !this.have.has(`${this.lang}/${s}`)); }
    play() { const s = this.stops[this.at]; return s !== undefined && this.have.has(`${this.lang}/${s}`) ? `${this.lang}/${s}` : null; }
    next() { if (this.at < this.stops.length)
        this.at++; return this.play(); }
    go(stop) { const i = this.stops.indexOf(stop); if (i >= 0)
        this.at = i; return this.play(); }
    say(lang) { this.lang = lang; return this.play(); }
}
/** Children on a trip: nobody goes without a parent's yes to this trip; medicine has an adult who carries it; only swimmers with a yes go into the water. */
export function tuTrip(kids, trip, adults, each) { const why = (k) => (k.yes_to !== trip ? "no_yes" : k.medicine && !k.medicine.by ? "medicine" : null), go = kids.filter((k) => !why(k)); return { go: go.map((k) => k.id), stay: kids.filter((k) => why(k)).map((k) => ({ id: k.id, why: why(k) })), water: go.filter((k) => k.swims && k.water_yes).map((k) => k.id), adults_short: Math.max(0, Math.ceil(go.length / each) - adults) }; }
/** A pass for sights over days, at most so many a day: the plan with the most sights; for what cannot be, its share of the pass back. */
export function tuPass(paid, sights, days, a_day) {
    const slot = Array(days * a_day).fill(null), by = new Map(sights.map((s) => [s.id, s]));
    const put = (s, seen) => { for (let i = 0; i < slot.length; i++) {
        if (seen.has(i) || !s.days.includes(Math.floor(i / a_day)))
            continue;
        seen.add(i);
        if (slot[i] === null || put(by.get(slot[i]), seen)) {
            slot[i] = s.id;
            return true;
        }
    } return false; };
    for (const s of [...sights].sort((a, b) => b.worth - a.worth))
        put(s, new Set());
    const plan = new Map();
    slot.forEach((s, i) => { if (s)
        plan.set(s, Math.floor(i / a_day)); });
    const parts = vsParts(paid, sights.map((s) => s.worth));
    return { plan, back: sights.reduce((n, s, i) => n + (plan.has(s.id) ? 0 : parts[i]), 0) };
}
/** A village guide sells through an agent point: the guide's answer comes by basic phone, the partner pays the guide after the tour, once, on the same day. */
export class TuVillage {
    sales = new Map();
    ask(id, price) { if (!this.sales.has(id))
        this.sales.set(id, { price, guide_yes: null, done: null, paid: "no" }); }
    answer(id, key) { const s = this.sales.get(id); if (!s || s.guide_yes !== null || !["1", "2"].includes(key))
        return "again"; s.guide_yes = key === "1"; return key === "1" ? "yes" : "no"; }
    done(id, t, commission_bp) { const s = this.sales.get(id); if (!s?.guide_yes || s.done !== null)
        return null; s.done = t; s.paid = "asked"; const commission = Math.round((s.price * commission_bp) / 10000); return { pay: s.price - commission, commission }; }
    partner(id, ok) { const s = this.sales.get(id); if (s?.paid === "asked")
        s.paid = ok ? "confirmed" : "no"; }
}
/** Everyone on every running tour is counted. Only what somebody saw is told, and only to the person the guest named. */
export class TuCount {
    s = new Map();
    constructor(l) { for (const x of l)
        this.s.set(x.id, { tour: x.tour, family: x.family ?? null, state: "not_known", t: 0 }); }
    seen(id, state, t) { const x = this.s.get(id); if (!x || t < x.t)
        return false; x.state = state; x.t = t; return true; }
    count() { const n = { safe: 0, hurt: 0, not_known: 0 }; for (const x of this.s.values())
        n[x.state]++; return n; }
    first() { const m = new Map(); for (const x of this.s.values())
        if (x.state === "not_known")
            m.set(x.tour, (m.get(x.tour) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([t]) => t); }
    tell(id, asks) { const x = this.s.get(id); return !x || x.family !== asks ? null : { state: x.state === "hurt" ? "call_us" : x.state, t: x.t }; }
}
