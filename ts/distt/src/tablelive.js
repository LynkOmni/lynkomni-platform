/** Restaurant tables in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json table), on ts/src/visitlive.ts. Nobody seated is moved, nobody is rushed below
 *  the time promised, an allergy reaches everyone who must know it, and notes on guests are only what they asked for themselves. Times are whole seconds, money is
 *  whole minor units, and guests are only references. */
import { VISITS } from "./visits.generated.js";
import { bkAt } from "./booklive.js";
import { vsMatch, vsParts } from "./visitlive.js";
const RS = VISITS.table, RS_DAY = 86400;
/** An evening of sittings: the most guests that can be seated, each party at one sitting it said yes to. */
export function rsEvening(tables, sittings, parties, promised) { const t = new Map(tables.map((x) => [x.id, x])), good = sittings.filter((s) => s.min >= promised), slots = [...tables].sort((a, b) => a.seats - b.seats).flatMap((x) => good.map((s) => `${x.id}|${s.id}`)); const m = vsMatch(parties.map((p) => ({ ...p, worth: p.n })), slots, (p, s) => { const [a, b] = s.split("|"); return t.get(a).seats >= p.n && p.ok.includes(b); }); return { seat: new Map([...m].map(([p, s]) => { const [table, sitting] = s.split("|"); return [p, { table: table, sitting: sitting }]; })), guests: parties.reduce((n, p) => n + (m.has(p.id) ? p.n : 0), 0), wait: parties.filter((p) => !m.has(p.id)).map((p) => p.id) }; }
/** Tables put together for a party: those it has already, and the fewest free ones beside them; nobody seated is moved. */
export function rsJoin(tables, has, n) { const by = new Map(tables.map((t) => [t.id, t])), seats = (l) => l.reduce((s, x) => s + by.get(x).seats, 0), starts = has.length ? [[...has]] : tables.filter((t) => t.free).map((t) => [t.id]); let now = starts; for (let i = 0; i < RS.join_most && now.length; i++) {
    const ok = now.filter((l) => seats(l) >= n).sort((a, b) => seats(a) - seats(b))[0];
    if (ok)
        return ok;
    const seen = new Set();
    now = now.filter((l) => l.length < RS.join_most).flatMap((l) => [...new Set(l.flatMap((x) => by.get(x).beside))].filter((x) => !l.includes(x) && by.get(x)?.free).map((x) => [...l, x])).filter((l) => { const k = [...l].sort().join(); return !seen.has(k) && !!seen.add(k); });
} return null; }
/** Who did not come so many times in so many days is asked for a deposit; a time that was explained does not count. */
export const rsDeposit = (l, now) => l.filter((x) => !x.came && !x.explained && x.t <= now && x.t > now - RS.no_show_days * RS_DAY).length >= RS.no_show_times;
/** An allergy goes to the kitchen, the waiter and the bill, and is asked again at the table before anything is served. */
export class RsAllergy {
    what;
    at;
    seen = new Map();
    constructor(what, at = ["kitchen", "waiter", "bill"]) {
        this.what = what;
        this.at = at;
    }
    read(where, by) { if (this.at.includes(where) || where === "table")
        this.seen.set(where, by); }
    open() { return [...this.at, "table"].filter((w) => !this.seen.has(w)); }
    serve(dish) { return dish.includes(this.what) ? "not_this" : this.open().some((w) => w !== "bill") ? "ask_first" : "serve"; }
}
/** One guest of a paid table leaves: the shown part back, or all of it once somebody else takes the chair. */
export const rsChair = (paid, start, t, rule, sold_again) => (sold_again || t <= start - rule.free_h * 3600 ? paid : Math.round((paid * rule.back_bp) / 10000));
/** The wait told to each party without a booking: the first table that fits, in their own order, as a time between two. */
export function rsWaits(parties, tables, stay, now) { const f = tables.map((t) => ({ ...t })), out = new Map(); for (const p of parties) {
    const t = f.filter((x) => x.seats >= p.n).sort((a, b) => Math.max(a.free_at, now) - Math.max(b.free_at, now) || a.seats - b.seats)[0];
    if (!t) {
        out.set(p.id, null);
        continue;
    }
    const at = Math.max(t.free_at, now);
    t.free_at = at + stay;
    const m = Math.round((at - now) / 60);
    out.set(p.id, { at, from: Math.max(0, Math.floor((m - 5) / 5) * 5), to: Math.ceil((m + 5) / 5) * 5 });
} return out; }
/** The kitchen makes so many meals in any half hour: a booking that would be too much is offered the nearest time that is not. */
export class RsKitchen {
    most;
    span;
    l = [];
    constructor(most, span = 1800) {
        this.most = most;
        this.span = span;
    }
    most_with(t, n) { const all = [...this.l, { t, n }]; return Math.max(...all.map((a) => all.reduce((s, b) => s + (b.t >= a.t && b.t < a.t + this.span ? b.n : 0), 0))); }
    fits(t, n) { return this.most_with(t, n) <= this.most; }
    nearest(t, n, step = 900, far = 12) { for (let i = 0; i <= far; i++)
        for (const x of i ? [t + i * step, t - i * step] : [t])
            if (this.fits(x, n))
                return x; return null; }
    add(t, n) { if (!this.fits(t, n))
        return false; this.l.push({ t, n }); return true; }
}
/** Another house of the same business near by, only after the guest's yes. */
export function rsNear(houses, yes) { const h = houses.filter((x) => x.free && x.m <= RS.walk_m).sort((a, b) => a.m - b.m)[0]; return { offer: h?.id ?? null, move: !!h && yes === true }; }
/** No power: orders and bills go on by this device, each kept once, and joined once when the network is back; later tables are told while there is time. */
export class RsDark {
    lines = new Map();
    joined = new Set();
    add(key, table, amount) { if (!this.lines.has(key))
        this.lines.set(key, { table, amount }); }
    bill(table) { return [...this.lines.values()].reduce((n, l) => n + (l.table === table ? l.amount : 0), 0); }
    join() { const l = [...this.lines.keys()].filter((k) => !this.joined.has(k)); for (const k of l)
        this.joined.add(k); return l; }
    static tell(later, back_at) { return later.filter((b) => b.at < back_at).map((b) => b.id); }
}
/** "The same table as then": the guest's own visit on that day, kept when it is free and still there. */
export function rsSame(mine, day, still, free) { const v = mine.find((x) => x.day === day); return !v ? { table: null, why: "not_found" } : !still.has(v.table) ? { table: null, why: "gone" } : free(v.table) ? { table: v.table, why: "kept" } : { table: null, why: "busy" }; }
/** A bill to the last cent: own dishes, shared ones over those who shared, the tip by what each had, and a gift card for its owner's part. */
export function rsSplit(guests, lines, tip, gift) { const own = new Map(guests.map((g) => [g, 0])); for (const l of lines)
    vsParts(l.amount, l.of.map(() => 1)).forEach((p, i) => own.set(l.of[i], own.get(l.of[i]) + p)); const tips = vsParts(tip, guests.map((g) => own.get(g))); guests.forEach((g, i) => own.set(g, own.get(g) + tips[i])); const g = gift ? Math.min(gift.left, own.get(gift.of)) : 0; if (gift)
    own.set(gift.of, own.get(gift.of) - g); return { pays: own, gift: g, total: [...own.values()].reduce((n, x) => n + x, 0) + g }; }
/** Rain on the terrace: bookings in the order of their time, each to a table inside that fits, else to a later one, else told and paid back. */
export function rsRain(l, inside) { const f = [...inside], to = new Map(), back = []; for (const b of [...l].sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1))) {
    const c = f.filter((t) => t.seats >= b.n && t.at >= b.at && t.at - b.at <= 5400).sort((x, y) => x.at - y.at || x.seats - y.seats)[0];
    if (c) {
        f.splice(f.indexOf(c), 1);
        to.set(b.id, { table: c.id, later: c.at > b.at });
    }
    else
        back.push({ id: b.id, amount: b.paid });
} return { to, back }; }
/** Sittings that move with the sunset: minutes after it, on whole five minutes, never before it. */
export const rsSunset = (sunset, after) => after.map((a) => Math.ceil((sunset + a) / 5) * 5);
/** One guest with tables at several houses at one hour: asked to choose, and those not chosen are free again in time for others. */
export function rsFive(l, keeps, now, ask_s = 6 * 3600) { const clash = l.filter((a) => l.some((b) => b !== a && a.at < b.at + b.min * 60 && b.at < a.at + a.min * 60)).map((x) => x.id), first = Math.min(...l.map((x) => x.at)); return { clash, ask: !!clash.length && !keeps && now >= first - ask_s, free: keeps && clash.includes(keeps) ? clash.filter((x) => x !== keeps) : [] }; }
/** A note on a guest is only what the guest asked for; guesses, their job, faith or family are not written down. */
export const rsNote = (kind, from_guest) => (from_guest && ["table", "food", "access", "birthday"].includes(kind) ? "keep" : "not_kept");
/** A set menu for a company: changes until the last day, and one bill for the number agreed or those who came, whichever is more. */
export class RsParty {
    agreed;
    each;
    last_change;
    menus = new Map();
    changes = 0;
    constructor(agreed, each, last_change) {
        this.agreed = agreed;
        this.each = each;
        this.last_change = last_change;
    }
    set(menu, n, t) { if (t > this.last_change || n < 0)
        return false; this.menus.set(menu, n); this.changes++; return true; }
    count() { return [...this.menus.values()].reduce((a, b) => a + b, 0); }
    bill(came) { return Math.max(this.agreed, came) * this.each; }
}
/** "Running late": the table is kept longer only as far as the next guests allow, and the kitchen starts later with it. */
export function rsLate(start, says_min, stay_min, next) { const comes = start + says_min * 60, end = next ?? Infinity, stay = Math.min(stay_min, Math.floor((end - comes) / 60)), ok = says_min <= RS.hold_min || stay * 10 >= stay_min * 8; return { until: ok ? comes + RS.hold_min * 60 : start + RS.hold_min * 60, cook_at: ok ? comes : start, stay_min: Math.max(0, stay), ok }; }
/** Dishes that are gone: only guests who chose one are told, once, with what is like it. */
export function rsGone(l, gone, like) { return l.map((b) => ({ id: b.id, gone: b.dishes.filter((d) => gone.has(d)) })).filter((x) => x.gone.length).map((x) => ({ ...x, instead: x.gone.map((d) => like[d]).filter((d) => !!d && !gone.has(d)) })); }
/** Commission for guests who sat down, never for more than LynkBooking brought, and never for a business's own guests. */
export const rsCommission = (booked, seated, brought, each) => (brought ? Math.min(booked, seated) * each : 0);
/** Many tables under many names from few phones for one evening: a person looks before the evening, and nothing is cancelled by itself. */
export function rsNames(l) { const m = new Map(); for (const x of l)
    for (const k of [`${x.evening}|d|${x.device}`, `${x.evening}|p|${x.phone}`])
        (m.get(k) ?? m.set(k, []).get(k)).push(x.id); const out = new Map(); for (const [k, ids] of m)
    if (ids.length >= RS.names_min) {
        const e = k.split("|")[0];
        for (const i of ids)
            (out.get(e) ?? out.set(e, new Set()).get(e)).add(i);
    } return [...out].map(([evening, s]) => ({ evening, ids: [...s], next: "look" })); }
/** Whether a time is inside the opening hours of a part of the house, with holidays, the last order and the stay. */
export function rsOpen(h, day, at, stay) { if (h.closed.has(day))
    return "holiday"; const s = h.hours.find(([a, b]) => at >= a && at < b); return !s ? "closed" : at > h.last_order || at + stay > s[1] ? "too_late" : "ok"; }
/** A regular guest of a group: each country sees what its own law allows and the guest said yes to, never where else they ate. */
export function rsShown(g, home, asks, law, yes) { const may = home === asks ? Object.keys(g) : (law[asks] ?? []).filter((k) => yes.includes(k)); return Object.fromEntries(may.filter((k) => k !== "visits" && k in g).map((k) => [k, g[k]])); }
/** An old guest book: one phone or one email is one guest; a name alone is only asked about. */
export function rsGuestBook(l) { const clean = (x) => [...(x.phone.replace(/\D/g, "").length > 6 ? [`p${x.phone.replace(/\D/g, "").replace(/^0+/, "")}`] : []), ...(x.email.includes("@") ? [`e${x.email.trim().toLowerCase()}`] : [])], up = new Map(), find = (x) => { let r = x; while (up.has(r))
    r = up.get(r); return r; }, by = new Map(), names = new Map(); for (const x of l)
    for (const k of clean(x)) {
        const o = by.get(k);
        if (o === undefined)
            by.set(k, x.id);
        else if (find(o) !== find(x.id))
            up.set(find(x.id), find(o));
    } const g = new Map(); for (const x of l) {
    const r = find(x.id);
    (g.get(r) ?? g.set(r, []).get(r)).push(x.id);
    const n = x.name.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
    if (n)
        (names.get(n) ?? names.set(n, new Set()).get(n)).add(r);
} return { join: [...g.values()].filter((x) => x.length > 1), ask: [...names.values()].filter((s) => s.size > 1).map((s) => [...s]) }; }
/** Closed for some days: each guest is told once, with another place when there is one. */
export function rsClosed(l, from, to, other, told) { const m = new Map(); for (const b of l)
    if (b.from >= from && b.from < to)
        (m.get(b.who) ?? m.set(b.who, []).get(b.who)).push(b.id); return [...m].filter(([w]) => !told.has(w)).map(([who, ids]) => { told.add(who); return { who, ids, other }; }); }
/** A few stools by basic phone: hour, then number of people, then yes. Three keys, and nothing is booked before the last one. */
export class RsStools {
    stools;
    hours;
    taken = new Map();
    constructor(stools, hours) {
        this.stools = stools;
        this.hours = hours;
    }
    call(keys) { const [a, b, c] = keys, h = a === undefined ? undefined : this.hours[Number(a) - 1]; if (a === undefined)
        return { say: "hour" }; if (h === undefined)
        return { say: "again" }; const free = this.stools - (this.taken.get(h) ?? 0), n = Number(b); if (b === undefined)
        return free ? { say: "people", free, hour: h } : { say: "full", hour: h }; if (!Number.isInteger(n) || n < 1)
        return { say: "again" }; if (n > free)
        return { say: "full", free, hour: h }; if (c === undefined)
        return { say: "yes", hour: h }; if (c !== "1")
        return { say: "hour" }; this.taken.set(h, (this.taken.get(h) ?? 0) + n); return { say: "booked", hour: h }; }
}
/** A sitting is so many real minutes, also on the night the clocks change. */
export const rsSitting = (day, minute, stay, zone) => { const from = bkAt(day, minute, zone); return { from, to: from + stay * 60 }; };
/** More people at a table: the new one is taken before the old one is given up, so that nobody is left without a table. */
export function rsGrow(p, id, need, from, to) { const old = [...p.units.keys()].find((u) => p.uses(u).some((b) => b.by === id)), u = p.units.get(old); if (u.size >= (need.size ?? 1))
    return { ok: true, table: old }; const r = p.take(id, [{ needs: [need], from, to }]); if (!r)
    return { ok: false, table: old }; p.leave(id, old); return { ok: true, table: r[0][0] }; }
/** Dinner on a boat: the courses are counted from the hour it really leaves, and food that cannot wait is made again. */
export const rsBoat = (sails, late_min, courses) => courses.map((c) => ({ id: c.id, at: sails + (late_min + c.after) * 60, again: c.started && late_min > c.keeps_min }));
