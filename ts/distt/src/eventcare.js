/** What an event needs around the sale in LynkBooking (section 8; blueprint 64.12.12; catalog/shows.v1.json): accounts that belong together, a new seat plan, a
 *  show that stops or moves, a draw anyone can check, places above the number that usually comes, an emptied arena, a crowd that grows, passes, stolen paper
 *  tickets, gifts beside tickets, one viewer for a link, a settlement by contract and one file for a dispute. A flag is only a reason for a person to look. */
import { bkAt, bkShare } from "./booklive.js";
import { SHOWS } from "./shows.generated.js";
/** Accounts tied by the same device, card or phone, or by an address only a home could share. Big groups are shown to a person, nothing is taken by itself. */
export function evRings(l) { const up = new Map(), find = (x) => { let r = x; while (up.get(r) !== r)
    r = up.get(r); while (up.get(x) !== r) {
    const n = up.get(x);
    up.set(x, r);
    x = n;
} return r; }, join = (a, b) => { up.set(find(a), find(b)); }, home = new Map(); for (const a of l) {
    up.set(a.id, a.id);
    home.set(a.address, (home.get(a.address) ?? 0) + 1);
} const first = new Map(); for (const a of l)
    for (const k of [`d${a.device}`, `c${a.card}`, ...(home.get(a.address) <= SHOWS.event.links.home_most ? [`a${a.address}`] : [])]) {
        const f = first.get(k);
        if (f === undefined)
            first.set(k, a.id);
        else
            join(f, a.id);
    } const g = new Map(); for (const a of l) {
    const r = find(a.id);
    (g.get(r) ?? g.set(r, []).get(r)).push(a.id);
} return [...g.values()].filter((x) => x.length >= SHOWS.event.links.accounts_min).sort((a, b) => b.length - a.length); }
/** Seats that are no longer there: each party together on the same level or a better one, the same level first, or the money back. */
export function evReseat(parties, rows) { const r = rows.map((x) => ({ ...x })), to = new Map(), back = []; for (const p of [...parties].sort((a, b) => a.level - b.level || b.n - a.n || (a.id < b.id ? -1 : 1))) {
    const f = r.filter((x) => x.level <= p.level && x.free >= p.n).sort((a, b) => b.level - a.level || a.free - b.free || (a.id < b.id ? -1 : 1))[0];
    if (f) {
        f.free -= p.n;
        to.set(p.id, f.id);
    }
    else
        back.push({ id: p.id, amount: p.paid });
} return { to, back }; }
/** Stopped in the middle: before the minute in the terms every ticket is good again on the new day, with its parking, or gives its money back when asked in time. */
export function evStopped(minute, counts_from, l, asks_back) { if (minute >= counts_from)
    return { again: [], back: [], over: l.map((x) => x.id) }; const gives = (x) => asks_back.has(x.of ?? x.id); return { again: l.filter((x) => !gives(x)).map((x) => x.id), back: l.filter(gives).map((x) => ({ id: x.id, amount: x.paid })), over: [] }; }
/** The organiser may only choose what the terms allow, and every holder hears the same truth once, in their own language. */
export function evChanged(terms, choice, part_bp, l) { const tell = new Map(); if (!terms.includes(choice))
    return { ok: false, tell }; for (const t of l) {
    const x = tell.get(t.who) ?? { lang: t.lang, owed: 0 };
    x.owed += choice === "money_back" ? t.paid : choice === "go_on" ? bkShare(t.paid, part_bp) : 0;
    tell.set(t.who, x);
} return { ok: true, tell }; }
/** Who holds the money, and what a buyer can do. It is never LynkOmni. */
export const evHolder = (x) => ({ holds: x.paid_out ? x.organiser : x.partner, ask: x.partner, ref: x.ref });
/** A draw anyone can check: the list is fixed by its fingerprint before the drawn number is known, and the order follows from both. */
export function evDraw(ids, places, seed, hash) { return ids.map((id) => [hash(`${seed}|${id}`), id]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, places).map((x) => x[1]); }
export const evList = (ids, hash) => hash([...ids].sort().join("\n"));
/** The chance that more than `places` come when n are invited and each comes with the share given. */
export function evTooMany(n, places, comes_bp) { if (n <= places)
    return 0; const p = comes_bp / 10000, lp = Math.log(p), lq = Math.log(1 - p); let lc = 0, sum = 0; for (let k = 0; k < n; k++) {
    if (k > places)
        sum += Math.exp(lc + k * lp + (n - k) * lq);
    lc += Math.log(n - k) - Math.log(k + 1);
} return sum + Math.exp(n * lp); }
/** How many may be invited so that this chance stays under what the organiser accepts. */
export function evInvite(places, comes_bp, chance_bp) { let lo = places, hi = Math.ceil((places * 10000) / comes_bp) + 1; while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (evTooMany(m, places, comes_bp) * 10000 <= chance_bp)
        lo = m;
    else
        hi = m;
} return lo; }
/** An adults' show: at the sale only a yes or a no from the account, at the door one look at a paper. Neither a birth date nor a copy is kept. */
export function evAdult(step, adult, t) { return adult === null ? { ok: false, keep: null, ask: true } : { ok: adult, keep: { adult, t }, ask: false }; }
/** Payments of the stands, joined once each, and the organiser's part of every one. */
export class EvStands {
    bp;
    seen = new Set();
    sums = new Map();
    constructor(bp) {
        this.bp = bp;
    }
    join(key, stand, amount) { if (this.seen.has(key) || !this.bp.has(stand))
        return false; this.seen.add(key); const s = this.sums.get(stand) ?? { sold: 0, part: 0 }; s.sold += amount; this.sums.set(stand, s); return true; }
    settle() { return [...this.sums].map(([stand, s]) => { const part = bkShare(s.sold, this.bp.get(stand)); return { stand, sold: s.sold, part, keeps: s.sold - part }; }); }
}
/** Everybody out: each section to the nearest exit that is open and has room in the time, who is still inside, and back in only after a person says it is safe. */
export function evEmpty(sections, per_min, shut) { const load = new Map(), go = new Map(), no_exit = []; let minutes = 0; for (const s of [...sections].sort((a, b) => b.people - a.people)) {
    const e = s.exits.filter((x) => !shut.has(x.id) && per_min.has(x.id)).map((x) => ({ id: x.id, t: x.s / 60 + ((load.get(x.id) ?? 0) + s.people) / per_min.get(x.id) })).sort((a, b) => a.t - b.t)[0];
    if (!e) {
        no_exit.push(s.id);
        continue;
    }
    go.set(s.id, e.id);
    load.set(e.id, (load.get(e.id) ?? 0) + s.people);
    minutes = Math.max(minutes, e.t);
} return { go, minutes: Math.ceil(minutes), no_exit }; }
export class EvOut {
    inside;
    out = new Set();
    safe = null;
    constructor(inside) {
        this.inside = inside;
    }
    left(id) { if (this.inside.has(id))
        this.out.add(id); }
    missing() { return [...this.inside].filter((x) => !this.out.has(x)); }
    say(by) { this.safe = by; }
    again(id) { return this.safe !== null && this.out.delete(id); }
}
/** A season ticket: its price over the matches to the last unit. A match that is resold gives back at most its own part, and points only for matches seen. */
export function evSeason(price, matches) { const base = Math.floor(price / matches), more = price - base * matches; return Array.from({ length: matches }, (_, i) => base + (i < more ? 1 : 0)); }
export function evResell(parts, sold, seen, points_each) { for (const [m, p] of sold)
    if (p > (parts[m] ?? 0) || seen.has(m))
        return { ok: false, income: 0, points: 0 }; return { ok: true, income: [...sold.values()].reduce((n, x) => n + x, 0), points: seen.size * points_each }; }
/** Each city opens at the same hour of its own clock. */
export const evOpens = (cities, minute) => cities.map((c) => ({ id: c.id, t: bkAt(c.date, minute, c.zone) })).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
/** A pass opens its own doors in its own hours and nothing else. */
export const evDoor = (p, door, t) => !p.stopped && p.doors.includes(door) && t >= p.from && t < p.to;
/** Paper tickets of a shop: the stolen ones stop, and what it had is what it sold, still has and lost. */
export function evPaper(printed, sold, stolen, counted) { const stop = printed.filter((c) => stolen.has(c)), left = printed.filter((c) => !stolen.has(c) && !sold.has(c)).length; return { stop, agrees: left === counted && ![...stolen].some((c) => sold.has(c)), differ: counted - left }; }
/** Dinner, gift and auction kept apart: only the worth of what is received is a sale with tax inside, everything above it is a gift. */
export function evGift(paid, worth, tax_bp) { const sale = Math.min(paid, worth); return { sale, gift: paid - sale, tax: sale - Math.round((sale * 10000) / (10000 + tax_bp)) }; }
/** An online place: one viewer at a time, in a country the show is licensed for, at its hour. A second screen of the same viewer takes over. */
export class EvStream {
    s;
    on = new Map();
    constructor(s) {
        this.s = s;
    }
    watch(ticket, screen, country, t) { if (t < this.s.from)
        return { ok: false, why: "early" }; if (t >= this.s.to)
        return { ok: false, why: "over" }; if (!this.s.countries.has(country))
        return { ok: false, why: "country" }; const old = this.on.get(ticket); this.on.set(ticket, screen); return { ok: true, ...(old && old !== screen ? { stops: old } : {}) }; }
    plays(ticket, screen) { return this.on.get(ticket) === screen; }
}
/** The event moves to another town: who stays gets a seat there, who does not gets the money, and what was booked for the way is repaired or named with its cost. */
export function evMoved(l, organiser_pays) { return l.map((x) => { const costs = x.way.reduce((n, w) => n + (w.free ? 0 : w.costs), 0); return { id: x.id, back: x.keeps ? 0 : x.paid, change: x.way.map((w) => w.id), costs, who_pays: !costs ? "nobody" : organiser_pays ? "organiser" : "guest" }; }); }
/** People on so many square metres, and where the count will be in ten minutes. Slower entry is only proposed; a person says yes. */
export function evCrowd(people, m2, in_min, out_min, staff_free) { const C = SHOWS.event.crowd, at = (n) => (n * 10 >= m2 * C.danger_per_10m2 ? "danger" : n * 10 >= m2 * C.busy_per_10m2 ? "busy" : "calm"), now = at(people), soon = at(people + (in_min - out_min) * C.ahead_min), s = soon === "danger" || now === "danger"; return { now, soon, send: Math.min(staff_free, s ? 6 : soon === "busy" ? 2 : 0), slow: s && in_min > out_min }; }
/** One basic phone at the door of a village: a code by text, and the answer in one line. Works from the phone's own list. */
export class EvText {
    list;
    digest;
    used = new Set();
    constructor(list, digest) {
        this.list = list;
        this.digest = digest;
    }
    say(text) { const d = this.digest(text.trim().toUpperCase().replace(/[^A-Z0-9]/g, "")); if (!this.list.has(d))
        return "not_valid"; if (this.used.has(d))
        return "used"; this.used.add(d); return "ok"; }
    count() { return this.used.size; }
}
/** One night by contract: tax and costs first, the artist the higher of the minimum and the share, then the promoters by their parts. A loss is shared the same way. */
export function evSettle(income, x) { const tax = income - Math.round((income * 10000) / (10000 + x.tax_bp)), hall = Math.max(x.hall, bkShare(income - tax, x.hall_bp)), net = income - tax - hall - x.costs, artist = Math.max(x.artist_min, bkShare(Math.max(0, net), x.artist_bp)), rest = net - artist, all = x.promoters.reduce((n, p) => n + p, 0); const p = x.promoters.map((q) => Math.trunc((rest * q) / all)); p[0] += rest - p.reduce((n, q) => n + q, 0); return { tax, hall, artist, promoters: p, agrees: tax + hall + x.costs + artist + p.reduce((n, q) => n + q, 0) === income }; }
/** Everything about one ticket in one file, and what is missing is said. */
export function evFile(have, bought, now) { const file = {}, missing = []; for (const k of SHOWS.event.file)
    if (have[k] === undefined || have[k] === null)
        missing.push(k);
    else
        file[k] = have[k]; return { file, missing, kept: now - bought <= SHOWS.event.keep_years * 366 * 86400 }; }
