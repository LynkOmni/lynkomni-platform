/** Cinema in LynkBooking (section 8; blueprint 64.12.12; catalog/shows.v1.json cinema): the week's plan, a basket with its taxes, the distributor's part, passes,
 *  gift cards, a desk without a network, what each guest gets when a show stops, a film whose key is late, and a year that agrees. Seats are sold by
 *  ts/src/eventlive.ts, where a seat is never held twice. A report about a guest is only a reason to look. Money is whole minor units. */
import { bkAt, bkDate, bkDay, bkMinute, bkShare } from "./booklive.js";
import { SHOWS } from "./shows.generated.js";
const CI = SHOWS.cinema;
/** The week: every contract's number of shows, ads and cleaning inside, no more starts at one time than the staff can serve. Long films first. */
export function ciPlan(screens, films, days, starts_most) {
    const next = new Map(), starts = new Map(), shows = [], left = [], many = new Map();
    for (const f of [...films].sort((a, b) => b.min - a.min || (a.id < b.id ? -1 : 1))) {
        let n = f.shows;
        const len = f.min + CI.ads_min + CI.clean_min;
        while (n > 0) {
            let best = null;
            for (let day = 0; day < days; day++)
                for (const s of screens) {
                    if (s.seats < f.seats)
                        continue;
                    const k = `${s.id}|${day}`;
                    let at = Math.ceil((next.get(k) ?? s.open) / 5) * 5;
                    while ((starts.get(`${s.site}|${day}|${Math.floor(at / 10)}`) ?? 0) >= starts_most)
                        at = (Math.floor(at / 10) + 1) * 10;
                    if (at + len > s.close)
                        continue;
                    const used = many.get(`${f.id}|${day}`) ?? 0;
                    if (!best || used < best.used || (used === best.used && (at < best.at || (at === best.at && s.seats < best.s.seats))))
                        best = { s, day, at, used };
                }
            if (!best) {
                left.push({ film: f.id, n });
                break;
            }
            const { s, day, at } = best;
            next.set(`${s.id}|${day}`, at + len);
            many.set(`${f.id}|${day}`, best.used + 1);
            const q = `${s.site}|${day}|${Math.floor(at / 10)}`;
            starts.set(q, (starts.get(q) ?? 0) + 1);
            shows.push({ screen: s.id, site: s.site, film: f.id, day, at, free_at: at + len });
            n--;
        }
    }
    return { shows, left };
}
/** Seats left alone by a choice, and a choice as good that leaves none. It is only offered: nobody is stopped. */
export function ciLonely(row, taken, pick) { const lone = (p) => { const t = new Set([...taken, ...p]), out = []; for (let i = 1; i <= row; i++)
    if (!t.has(i) && (i === 1 || t.has(i - 1)) && (i === row || t.has(i + 1)) && (p.includes(i - 1) || p.includes(i + 1)))
        out.push(i); return out; }, alone = lone(pick); if (!alone.length)
    return { alone, instead: null }; let best = null; for (let a = 1; a + pick.length - 1 <= row; a++) {
    const p = pick.map((_, i) => a + i);
    if (p.some((x) => taken.has(x)) || lone(p).length)
        continue;
    if (!best || Math.abs(a - pick[0]) < Math.abs(best[0] - pick[0]))
        best = p;
} return { alone, instead: best }; }
/** A show that stops: nearly all seen is a show, otherwise a new ticket or the money, as each chooses on their own phone. */
export function ciStopped(minute, length, l) { const seen = minute * 10000 >= length * CI.seen_bp; return l.map((x) => ({ id: x.id, owed: !seen && x.choice === "money" ? x.paid : 0, ticket: !seen && x.choice !== "money" })); }
/** The country's own rule: some films allow a younger child with an adult, some never. */
export function ciAge(rule, ages) { const adult = ages.some((a) => a >= 18); return ages.filter((a) => a < rule.from && !(adult && rule.with_adult_from !== null && a >= rule.with_adult_from)); }
/** One basket: the code comes off the tickets by their weight, each tax is inside its own line, points only for what was paid. */
export function ciBasket(l, code) { const t = l.reduce((n, x) => n + (x.ticket ? x.amount : 0), 0), off = Math.min(code, t); let left = off; const last = l.reduce((k, x, i) => (x.ticket && x.amount ? i : k), -1), lines = l.map((x, i) => { if (!x.ticket || !t)
    return { what: x.what, pays: x.amount, bp: x.tax_bp }; const d = i === last ? left : Math.floor((off * x.amount) / t); left -= d; return { what: x.what, pays: x.amount - d, bp: x.tax_bp }; }), taxes = new Map(); let total = 0; const sums = new Map(); for (const x of lines) {
    total += x.pays;
    sums.set(x.bp, (sums.get(x.bp) ?? 0) + x.pays);
} for (const [bp, n] of sums)
    taxes.set(bp, n - Math.round((n * 10000) / (10000 + bp))); return { total, taxes, points: Math.floor(total / 100) * CI.points_per_unit, lines: lines.map(({ what, pays }) => ({ what, pays })) }; }
/** The distributor's part of a week for the whole chain, at least the minimum, and shared over the screens so that they add up to the last unit. */
export function ciDistributor(week_bp, week, takings, least) { const sum = takings.reduce((n, x) => n + x, 0), part = Math.max(least, bkShare(sum, week_bp[Math.min(week, week_bp.length - 1)])); if (!sum)
    return { part, screens: takings.map((_, i) => Math.floor(part / takings.length) + (i < part % takings.length ? 1 : 0)) }; const s = takings.map((x) => Math.floor((part * x) / sum)); let left = part - s.reduce((n, x) => n + x, 0); for (const i of takings.map((x, i) => [((part * x) % sum) / sum, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[1])) {
    if (left-- <= 0)
        break;
    s[i]++;
} return { part, screens: s }; }
/** A pass for one film a day. The cinema's day ends at six in the morning, the pass belongs to one person, and a new phone takes the place of the old one. */
export class CiPass {
    who;
    zone;
    days = new Set();
    phone = "";
    constructor(who, zone) {
        this.who = who;
        this.zone = zone;
    }
    move(phone) { const old = this.phone; this.phone = phone; return old; }
    day(at) { const d = bkDate(at, this.zone); return bkMinute(at, this.zone) < CI.day_from_min ? bkDay(d, -1) : d; }
    use(at, x) { if (x.who !== this.who)
        return { ok: false, why: "other_person" }; if (x.phone !== this.phone)
        return { ok: false, why: "other_phone" }; const d = this.day(at); if (this.days.has(d))
        return { ok: false, why: "today" }; this.days.add(d); return { ok: true }; }
    back(at) { return this.days.delete(this.day(at)); }
}
/** Buses are late: the facts for each start, and the latest one that still leaves the next show its time. */
export function ciWait(planned, groups, next_free, length) { const all = groups.reduce((n, g) => n + g.n, 0); return [...new Set([planned, ...groups.map((g) => g.at).filter((t) => t > planned)])].sort((a, b) => a - b).map((at) => { const here = groups.reduce((n, g) => n + (g.at <= at ? g.n : 0), 0); return { at, here, missing: all - here, can: at + (length + CI.clean_min) * 60 <= next_free }; }); }
export const ciTeachers = (children, teachers) => Math.max(0, teachers - Math.ceil(children / CI.teacher_per));
/** The desk has its own seats for a day without a network. Nobody online can take those, so both sides meet without a clash. */
export class CiDesk {
    own = new Map();
    sold = [];
    keys = new Set();
    give(show, seats) { this.own.set(show, new Set(seats)); }
    online(show, seat) { return !this.own.get(show)?.has(seat); }
    sell(show, seat, key) { const s = this.own.get(show); if (this.keys.has(key))
        return true; if (!s?.has(seat) || this.sold.some((x) => x.show === show && x.seat === seat))
        return false; this.keys.add(key); this.sold.push({ show, seat, key }); return true; } /** The network is back: what was not sold is free for everyone. */
    back() { let n = 0; for (const [show, s] of this.own) {
        for (const x of this.sold)
            if (x.show === show)
                s.delete(x.seat);
        n += s.size;
    } this.own.clear(); return n; }
}
/** Snacks to the seat: taken from the stock when they are paid, given once, and put back when nobody could bring them. */
export class CiSnacks {
    stock;
    orders = new Map();
    constructor(stock) {
        this.stock = stock;
    }
    order(id, seat, items) { if (this.orders.has(id))
        return { ok: true }; for (const [k, n] of items)
        if ((this.stock.get(k) ?? 0) < n)
            return { ok: false, missing: k }; for (const [k, n] of items)
        this.stock.set(k, this.stock.get(k) - n); this.orders.set(id, { seat, items, state: "paid" }); return { ok: true }; }
    done(id, given) { const o = this.orders.get(id); if (o?.state !== "paid")
        return false; o.state = given ? "given" : "back"; if (!given)
        for (const [k, n] of o.items)
            this.stock.set(k, this.stock.get(k) + n); return true; }
}
/** Help that is shown only where the equipment was tried today and works. */
export const ciHelps = (screen, film, day) => film.filter((w) => screen.some((e) => e.what === w && e.tried === day && e.works));
export const ciWindy = (dms) => dms >= CI.wind_most_dms;
/** Somebody may be filming: the seat and its ticket for the staff, and nothing about the guest is kept when it was nothing. */
export class CiLook {
    open = new Map();
    found = [];
    say(id, seat, ticket, t) { this.open.set(id, { seat, ticket, t }); return { tell: "staff", seat }; }
    close(id, by, was) { const o = this.open.get(id); if (!o)
        return false; this.open.delete(id); if (was)
        this.found.push({ ...o, by }); return true; }
}
/** A private show on a night with tickets sold: only when every one of them said yes, each with an equal seat elsewhere or the money. */
export const ciPrivate = (sold, answers) => ({ can: sold.every((s) => ["move", "money"].includes(answers.get(s) ?? "")), ask: sold.filter((s) => !answers.has(s)) });
/** A time that the clock skips does not exist and is never sold. */
export const ciReal = (date, minute, zone) => { const t = bkAt(date, minute, zone); return bkDate(t, zone) === date && bkMinute(t, zone) === minute; };
/** The price the law fixes for a day is the whole price: no code and no extra change it, and a pass that covers the film still costs nothing. */
export const ciLaw = (law, x) => (x.pass ? (law === null ? x.extra : 0) : law ?? Math.max(0, x.price - x.code) + x.extra);
/** A gift card: every use and every return is a line, so the balance can be read at any time. */
export class CiGift {
    worth;
    lines = [];
    constructor(worth) {
        this.worth = worth;
    }
    left() { return this.worth - this.lines.reduce((n, l) => n + l.n, 0); }
    use(ref, n) { const had = this.lines.find((l) => l.ref === ref && l.n > 0); if (had)
        return had.n; const x = Math.min(n, this.left()); if (x > 0)
        this.lines.push({ ref, n: x }); return x; }
    back(ref) { const u = this.lines.find((l) => l.ref === ref && l.n > 0); if (!u || this.lines.some((l) => l.ref === ref && l.n < 0))
        return false; this.lines.push({ ref, n: -u.n }); return true; }
}
/** A festival: each level of pass may choose from its own hour, and what is free ten minutes before is for everyone. */
export const ciMay = (levels_h, level, start, now) => now < start && (now >= start - CI.public_min * 60 || (level !== null && now >= start - (levels_h[level] ?? 0) * 3600));
/** Damage between two looks at the hall: only the time is said, never who. Without a look before, nothing can be said about anybody. */
export const ciDamage = (looks, found) => ({ from: looks.filter((l) => l.fine && l.t < found).at(-1)?.t ?? null, to: found, blame: null });
/** Another hall for a show: big enough and free for the whole time, the smallest first. */
export function ciHall(halls, sold, from, to) { return halls.filter((h) => h.seats >= sold && h.busy.every(([a, b]) => to <= a || from >= b)).sort((a, b) => a.seats - b.seats)[0]?.id ?? null; }
/** Stars only from a ticket that was checked in, once each. */
export class CiStars {
    from = new Map();
    say(ticket, checked_in, stars) { if (!checked_in || this.from.has(ticket) || !Number.isInteger(stars) || stars < 1 || stars > 5)
        return false; this.from.set(ticket, stars); return true; }
    mean10() { return this.from.size ? Math.round(([...this.from.values()].reduce((n, x) => n + x, 0) * 10) / this.from.size) : null; }
}
/** The film does not open without the distributor's key: first a warning, then no more sales, and ticket holders hear it before they leave home. */
export function ciKey(has, start, now) { return has ? "sell" : now >= start - CI.key.stop_h * 3600 ? "stop" : now >= start - CI.key.warn_h * 3600 ? "warn" : "sell"; }
export const ciTimes = (at, length, ads = CI.ads_min) => ({ doors: at - 900, ads: at, film: at + ads * 60, ends: at + (ads + length) * 60 });
/** Seats side by side, each with what its own guest needs, or null. */
export function ciPair(seats, a, b) { for (const x of seats)
    if (x.free && x.has.includes(a)) {
        const y = seats.find((s) => s.free && s.row === x.row && Math.abs(s.no - x.no) === 1 && s.has.includes(b));
        if (y)
            return [x.id, y.id];
    } return null; }
/** Friends in their own homes: most votes win, the first named when equal, and all parts are paid in ten minutes or everyone gets theirs back. */
export class CiFriends {
    who;
    options;
    votes = new Map();
    parts = new Map();
    held = 0;
    constructor(who, options) {
        this.who = who;
        this.options = options;
    }
    vote(w, o) { if (!this.who.includes(w) || !this.options.includes(o))
        return false; this.votes.set(w, o); return true; }
    wins() { if (this.votes.size < this.who.length)
        return null; const n = (o) => [...this.votes.values()].filter((v) => v === o).length; return [...this.options].sort((a, b) => n(b) - n(a))[0]; }
    hold(total, now) { this.held = now; const k = this.who.length, b = Math.floor(total / k); return this.who.map((w, i) => { const n = b + (i < total - b * k ? 1 : 0); this.parts.set(w, { n, ref: "" }); return n; }); }
    pay(w, ref, now) { const p = this.parts.get(w); if (!p || p.ref || now > this.held + CI.group_pay_s)
        return false; p.ref = ref; return true; }
    end(now) { const l = [...this.parts]; if (l.every(([, p]) => p.ref))
        return { booked: true, back: [] }; return now <= this.held + CI.group_pay_s ? null : { booked: false, back: l.filter(([, p]) => p.ref).map(([who, p]) => ({ who, n: p.n })) }; }
}
/** A lower price for a show that stays empty, never under what the contract asks for each ticket. */
export const ciLow = (price, floor, sold, seats, off_bp) => (sold * 4 >= seats ? price : Math.max(floor, price - bkShare(price, off_bp)));
/** After an alarm each show has its own answer: not begun starts later, hardly begun starts again, nearly over was seen, the rest gets money or a ticket. */
export const ciAlarm = (minute, length) => (minute <= 0 ? "later" : minute <= CI.again_most_min ? "again" : minute * 10000 >= length * CI.seen_bp ? "seen" : "choose");
/** The books of one evening from one phone: what came in is what was sold, with the tax and the distributor's part beside it. */
export function ciEvening(tickets, snacks, x) { const tax = (n, bp) => n - Math.round((n * 10000) / (10000 + bp)), a = tax(tickets, x.ticket_tax_bp), b = tax(snacks, x.snack_tax_bp), film = bkShare(tickets - a, x.film_bp), lines = [{ account: "cash", debit: tickets + snacks, credit: 0 }, { account: "tickets", debit: 0, credit: tickets - a }, { account: "snacks", debit: 0, credit: snacks - b }, { account: "tax", debit: 0, credit: a + b }, { account: "film_cost", debit: film, credit: 0 }, { account: "distributor", debit: 0, credit: film }]; return { lines, ok: lines.reduce((n, l) => n + l.debit - l.credit, 0) === 0 }; }
/** A year in each country: admissions, tax, distributor, commission, and what is still open on passes and gift cards. */
export class CiYear {
    t = new Map();
    c(id) { let x = this.t.get(id); if (!x) {
        x = { seen: 0, paid: 0, tax: 0, film: 0, commission: 0, keeps: 0, open: 0 };
        this.t.set(id, x);
    } return x; }
    ticket(country, paid, tax_bp, film_bp, fee, found) { const x = this.c(country), tax = paid - Math.round((paid * 10000) / (10000 + tax_bp)), film = bkShare(paid - tax, film_bp), com = found && paid ? Math.min(paid, bkShare(paid, SHOWS.commission.event_bps) + fee) : 0; x.seen++; x.paid += paid; x.tax += tax; x.film += film; x.commission += com; x.keeps += paid - tax - film - com; }
    gift(country, sold, used) { this.c(country).open += sold - used; }
    of(country) { return { ...this.c(country) }; }
    agrees() { return [...this.t.values()].every((x) => x.paid === x.tax + x.film + x.commission + x.keeps && x.open >= 0); }
}
