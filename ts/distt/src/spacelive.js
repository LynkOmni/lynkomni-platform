/** Spaces in LynkBooking: rooms, desks, halls, courts, stalls and doors (section 8; blueprint 64.12.12; catalog/visits.v1.json space), on ts/src/visitlive.ts. What is free is
 *  truly free, with the time to build and to clear; people inside can always get out; a published rule decides and no opinion does. Times are whole seconds, money is
 *  whole minor units, and people are only references. */
import { VISITS } from "./visits.generated.js";
import { bkMinute, bkDate, bkWeekday } from "./booklive.js";
import { vsMatch, vsParts, vsTax } from "./visitlive.js";
const SQ = VISITS.space, SQ_DAY = 86400;
/** Who may see and book what in a shared tower: their own, and what is shared, by the rule of the one who owns it. */
export class SqTower {
    u = new Map();
    add(id, of, most_h = 24) { this.u.set(id, { of, most_h }); }
    sees(company) { return [...this.u].filter(([, x]) => x.of === null || x.of === company).map(([k]) => k); }
    may(company, id, hours) { const x = this.u.get(id); return !x || (x.of !== null && x.of !== company) ? "not_known" : hours > x.most_h ? "too_long" : "ok"; }
}
/** The same room for many weeks: each date has its own answer, with another room of the same kind when it is taken. */
export function sqSeries(p, by, room, dates, holidays) { const u = p.units.get(room); return dates.map((d) => { if (holidays.has(d.day))
    return { day: d.day, is: "holiday", room: null }; const got = p.take(`${by}|${d.day}`, [{ needs: [{ kind: u.kind, size: u.size, has: u.has, first: [room] }], from: d.from, to: d.to }])?.[0]?.[0] ?? null; return { day: d.day, is: got === room ? "booked" : got ? "other_room" : "none", room: got }; }); }
/** An evening with the hours to build before it and to clear after it: all of them are taken, or none. */
export const sqHall = (p, by, need, from, to, build_h, clear_h) => p.take(by, [{ needs: [need], from: from - build_h * 3600, to: to + clear_h * 3600 }])?.[0] ?? null;
/** Rooms booked and left empty are free again after some minutes, never while somebody is inside or when nothing can tell. */
export const sqEmpty = (l, now) => l.filter((b) => !b.checked_in && b.people === false && now >= b.from + SQ.empty_min * 60 && now < b.to).map((b) => b.id);
/** A court from one sport to the next: the work, how long it takes with so many hands, and the first time the next group can play. */
export function sqChange(from, to, work, hands, ends) { const off = from.filter((x) => !to.includes(x)), on = to.filter((x) => !from.includes(x)), all = [...off, ...on].map((x) => work[x] ?? 0), min = Math.max(Math.ceil(all.reduce((n, x) => n + x, 0) / hands), ...all, 0); return { off, on, min, ready: ends + min * 60 }; }
/** The price of an hour hall: each minute at the rate of its hour, less for members, with light, cleaning and a deposit apart. */
export function sqPrice(from, to, zone, r, member) { let h = 0, light = 0; for (let t = from; t < to; t += 60) {
    const m = bkMinute(t, zone), night = m >= r.night_from, wk = bkWeekday(bkDate(t, zone)) > 4;
    h += r.hour * (10000 + (wk ? r.weekend_bp : 0) + (night ? r.night_bp : 0));
    if (night)
        light += r.light_hour;
} const hours = Math.round(h / 600000), l = Math.round(light / 60), less = member ? -Math.round((hours * r.member_bp) / 10000) : 0, lines = [["hours", hours], ["light", l], ["cleaning", r.cleaning], ["member", less]].filter(([, a]) => a).map(([what, amount]) => ({ what, amount })); return { lines, total: lines.reduce((n, x) => n + x.amount, 0), deposit: r.deposit }; }
/** The fire rule: a list over the number is found before the day, with a hall that is large enough when there is one. */
export function sqFire(guests, staff, most, halls) { const n = guests + staff, ok = n <= most; return { ok, over: Math.max(0, n - most), other: ok ? null : [...halls].filter((h) => h.free && h.most >= n).sort((a, b) => a.most - b.most)[0]?.id ?? null }; }
/** Paying in parts: told before, told when late, and the date is safe until the last day that was shown. */
export function sqPays(total, dues, paid, now, r) { const parts = vsParts(total, dues.map(() => 1)); let sum = 0; for (let i = 0; i < dues.length; i++) {
    sum += parts[i];
    if (paid >= sum)
        continue;
    const d = now - dues[i], owes = dues.reduce((n, x, j) => n + (x <= now ? parts[j] : 0), 0) - paid;
    return { parts, owes: Math.max(0, owes), next: dues[i], state: d < -r.tell ? "ok" : d <= 0 ? "tell" : d <= r.safe / 2 ? "late" : d <= r.safe ? "at_risk" : "free" };
} return { parts, owes: 0, next: null, state: "ok" }; }
/** Fewer desks than people: each team sits together on its days, and no day has more people than desks. The days they want come first; when that leaves a team
 *  without a place, the emptiest days come first and their wishes decide only between equal days. */
export function sqDesks(desks, teams, week) {
    const go = (wish_first) => { const free = new Map(week.map((d) => [d, desks])), on = new Map(), full = []; for (const t of [...teams].sort((a, b) => b.n * b.days - a.n * a.days || (a.id < b.id ? -1 : 1))) {
        const wish = (a, b) => Number(t.wants.includes(b)) - Number(t.wants.includes(a)), room = (a, b) => free.get(b) - free.get(a), l = [...week].filter((d) => free.get(d) >= t.n).sort((a, b) => (wish_first ? wish(a, b) || room(a, b) : room(a, b) || wish(a, b)) || a - b).slice(0, t.days);
        if (l.length < t.days)
            full.push(t.id);
        for (const d of l)
            free.set(d, free.get(d) - t.n);
        on.set(t.id, l.sort((a, b) => a - b));
    } return { on, full }; };
    const a = go(true);
    if (!a.full.length)
        return a;
    const b = go(false);
    return b.full.length < a.full.length ? b : a;
}
/** A film day: each place needs its own yes from the owner and, outside, from the city, for that day. */
export const sqMay = (places, days, yes) => places.flatMap((p) => days.flatMap((d) => [...(p.outside && !yes.has(`city|${p.id}|${d}`) ? [`city|${p.id}|${d}`] : []), ...(yes.has(`owner|${p.id}|${d}`) ? [] : [`owner|${p.id}|${d}`])]));
/** Doors: a code opens only its own doors in its own time. Whoever is inside can always get out, also with no power and no network. */
export class SqDoors {
    digest;
    log = [];
    kept = new Map();
    online = true;
    stopped = new Set();
    constructor(digest) {
        this.digest = digest;
    }
    give(code, x) { this.kept.set(this.digest(code), x); }
    stop(code) { this.stopped.add(this.digest(code)); }
    in(code, door, t) { const d = this.digest(code), x = this.kept.get(d), ok = !!x && !this.stopped.has(d) && x.doors.includes(door) && t >= x.from && t < x.to; this.log.push({ door, t, ok, way: "in" }); return ok; }
    out(door, t) { this.log.push({ door, t, ok: true, way: "out" }); return true; }
}
/** A season on few fields: each team trains so many times, and the good hours go round so that no team has two more than another. */
export function sqSeason(teams, weeks, slots, each) { if (teams.length * each > slots.length)
    return null; const good = new Map(teams.map((t) => [t.id, 0])), sides = new Map([["girls", 0], ["boys", 0]]), of = new Map(teams.map((t) => [t.id, t.side])), size = new Map(); for (const t of teams)
    size.set(t.side, (size.get(t.side) ?? 0) + 1); const plan = []; for (let w = 0; w < weeks; w++) {
    const g = slots.filter((s) => s.good), o = slots.filter((s) => !s.good), need = new Map(teams.map((t) => [t.id, each])), give = (s) => { const t = [...need].filter(([, n]) => n > 0).map(([id]) => id).sort((a, b) => (s.good ? good.get(a) - good.get(b) || sides.get(of.get(a)) / size.get(of.get(a)) - sides.get(of.get(b)) / size.get(of.get(b)) : good.get(b) - good.get(a)) || need.get(b) - need.get(a) || (a < b ? -1 : 1))[0]; if (!t)
        return; need.set(t, need.get(t) - 1); if (s.good) {
        good.set(t, good.get(t) + 1);
        sides.set(of.get(t), sides.get(of.get(t)) + 1);
    } plan.push({ week: w, team: t, slot: s.id, good: s.good }); };
    for (const s of [...g, ...o])
        give(s);
} return { plan, good }; }
/** A private talk: the camera itself must say it is off for the whole time, without a silent hole, before the paper says so. */
export function sqOff(says, from, to, every) { const l = says.filter((s) => s.t >= from - every && s.t <= to + every).sort((a, b) => a.t - b.t); if (l.some((s) => !s.off && s.t >= from && s.t <= to))
    return { proved: false, why: "on" }; let last = -Infinity; for (const s of l) {
    if (s.t <= from)
        last = s.t;
    else {
        if (s.t - Math.max(last, from - every) > every)
            return { proved: false, why: "silent" };
        last = s.t;
    }
} return last >= to && l.some((s) => s.t <= from) ? { proved: true, why: "ok" } : { proved: false, why: "silent" }; }
/** Rooms that cannot be used: meetings move, who needs it most first, to a room large enough, and as many as can stay on their own floor. */
export function sqMove(meetings, rooms) {
    const r = new Map(rooms.map((x) => [x.id, x])), m = new Map(meetings.map((x) => [x.id, x])), slots = [...rooms].sort((a, b) => a.seats - b.seats).map((x) => x.id), stay = new Set();
    const go = (l) => vsMatch(l.map((x) => ({ id: x.id, worth: x.need * 100000 + x.n })), slots, (x, s) => r.get(s).seats >= m.get(x.id).n && (!stay.has(x.id) || r.get(s).floor === m.get(x.id).floor));
    let to = go(meetings);
    const who = meetings.filter((x) => to.has(x.id));
    for (const x of [...who].sort((a, b) => b.need - a.need)) {
        stay.add(x.id);
        const t = go(who);
        if (t.size === who.length)
            to = t;
        else
            stay.delete(x.id);
    }
    return { to, none: meetings.filter((x) => !to.has(x.id)).map((x) => x.id) };
}
/** Something is broken: what it was still worth, less what insurance pays, from the deposit; without proof nothing is taken. */
export function sqDamage(cost, months, lasts, insured, deposit, proof) { const worth = Math.round((cost * Math.max(0, lasts - months)) / lasts), owes = !proof ? 0 : insured.pays ? Math.min(worth, insured.own) : worth, from_deposit = Math.min(owes, deposit); return { worth, owes, from_deposit, back: deposit - from_deposit, still: owes - from_deposit }; }
/** Over the time: free for the first minutes, then by the minute, and never into the next group's time without its yes. */
export function sqOver(ends, now, r, next) { const m = Math.max(0, Math.ceil((now - ends) / 60)); return { min: m, pay: m <= r.free_min ? 0 : (m - r.free_min) * r.minute, stop: !!next && now >= next.at && !next.yes }; }
/** Two ask for one hall on one day: who asked first, and a draw when it was the same minute. What they are for is not asked. */
export function sqFirst(l, opens, draw) { const ok = l.filter((x) => x.complete && x.asked >= opens).map((x) => ({ ...x, m: Math.floor(x.asked / 60) })).sort((a, b) => a.m - b.m); if (!ok.length)
    return { gets: null, why: "none" }; const same = ok.filter((x) => x.m === ok[0].m); return same.length === 1 ? { gets: same[0].id, why: "first" } : { gets: [...same].sort((a, b) => (draw(a.id) < draw(b.id) ? -1 : 1))[0].id, why: "draw" }; }
/** A room moves to another floor and what belongs to it goes with it: all of it, or everything stays as it was. */
export function sqWith(p, by, needs, leg, floor) { const old = [...p.units.keys()].filter((u) => p.uses(u).some((b) => b.by === by)), r = p.take(`${by}+`, [{ needs: needs.map((n) => ({ ...n, has: [...(n.has ?? []), floor] })), ...leg }]); if (!r)
    return null; p.leave(`${by}+`); for (const u of old)
    p.leave(by, u); return p.take(by, [{ needs: needs.map((n, i) => ({ ...n, only: [r[0][i]] })), ...leg }])[0]; }
/** The morning market: regular sellers who said yes keep theirs, the rest is drawn in an order anybody can work out again; who had none yesterday comes first. */
export function sqMarket(stalls, regular, asks, seed, hash) { const kept = regular.filter((r) => r.comes).map((r) => r.id), order = [...asks].sort((a, b) => b.none_before - a.none_before || (hash(`${seed}|${a.id}`) < hash(`${seed}|${b.id}`) ? -1 : 1)).map((a) => a.id), n = Math.max(0, stalls - kept.length); return { kept, drawn: order.slice(0, n), none: order.slice(n) }; }
/** Someone books for a company: the yes comes from the address the register has, never from one they gave; the key waits for it. */
export function sqFor(gave, register, said) { const c = register.get(gave.company) ?? null; return { ask: c, key: c !== null && !!said && said.contact === c && said.yes }; }
/** Noise after the quiet hour: both sides are written down, the host is told each time, and only a measure over the limit counts. */
export class SqNoise {
    limit_db;
    l = [];
    constructor(limit_db) {
        this.limit_db = limit_db;
    }
    say(t, by, db = null) { this.l.push({ t, by, db }); }
    state(zone) { const late = this.l.filter((x) => { const m = bkMinute(x.t, zone); return m >= SQ.quiet_from_min || m < 420; }); return { tell_host: late.filter((x) => x.by !== "host").length, proved: late.filter((x) => x.by === "measure" && (x.db ?? 0) > this.limit_db).length, calls: late.filter((x) => x.by === "neighbour").length }; }
}
/** One pass for many cities: its price goes to the places by the days used, each with its own tax, and a month without a day stays with the seller. */
export function sqPassShare(price, fee_bp, days) { const fee = Math.round((price * fee_bp) / 10000), rest = price - fee, p = vsParts(rest, days.map((d) => d.n)); return { fee, places: days.map((d, i) => ({ place: d.place, gets: p[i], tax: vsTax(p[i], d.tax_bp) })), kept: rest - p.reduce((n, x) => n + x, 0) }; }
/** Rooms for prayer, nursing and quiet are free of charge and never for a meeting. */
export const sqFree = (kind, what, price) => (SQ.never_for_meetings.includes(kind) ? { ok: what === "own_use", pays: 0 } : { ok: true, pays: price });
/** Halls become shelters: families stay together, who needs it most first, in the nearest hall that has what they need. */
export function sqShelter(families, halls) { const left = new Map(halls.map((h) => [h.id, h.most])), to = new Map(), none = []; for (const f of [...families].sort((a, b) => a.need - b.need || b.n - a.n || (a.id < b.id ? -1 : 1))) {
    const h = [...halls].filter((x) => left.get(x.id) >= f.n && f.needs.every((y) => x.has.includes(y))).sort((a, b) => a.has.length - f.needs.length - (b.has.length - f.needs.length) || a.m - b.m)[0];
    if (h) {
        left.set(h.id, left.get(h.id) - f.n);
        to.set(f.id, h.id);
    }
    else
        none.push(f.id);
} return { to, none }; }
/** Whether somebody who needs a lift can reach a floor on that day, and the same kind of place they can reach. */
export function sqReach(place, out, day, others) { const can = (x) => x.floor === 0 || (x.lift !== null && !out.some((o) => o.lift === x.lift && day >= o.from && day <= o.to)); return can(place) ? { ok: true, other: null } : { ok: false, other: others.find((x) => x.free && can(x))?.id ?? null }; }
/** A building is sold: each booking, deposit and promise goes to the new owner, and the sums before and after are the same. */
export function sqSold(l, day, owner) { const c = l.filter((x) => x.at >= day); return { moved: c.map(({ id, paid, deposit, promised }) => ({ id, owner, paid, deposit, promised })), tell: [...new Set(c.map((x) => x.who))], paid: c.reduce((n, x) => n + x.paid, 0), deposits: c.reduce((n, x) => n + x.deposit, 0) }; }
/** A paper book and a phone: each line of the book has its page and line, comes in once, and a clash waits for the committee. */
export class SqBook {
    days = new Map();
    seen = new Set();
    clash = [];
    put(day, who, key) { if (this.seen.has(key))
        return this.days.get(day) === who ? "ok" : "clash"; this.seen.add(key); const h = this.days.get(day); if (h === undefined || h === who) {
        this.days.set(day, who);
        return "ok";
    } this.clash.push({ day, has: h, asks: who }); return "clash"; }
    settle(day, who, votes, of) { const c = this.clash.find((x) => x.day === day && (x.has === who || x.asks === who)); if (!c || votes.size * 2 <= of)
        return false; this.days.set(day, who); this.clash = this.clash.filter((x) => x !== c); return true; }
    differ(book) { return [...new Set([...book.keys(), ...this.days.keys()])].filter((d) => book.get(d) !== this.days.get(d)).sort(); }
}
/** Hours of a year: used, empty and closed make all of them, and the energy of empty hours is said apart. */
export function sqHours(open, used, energy) { const empty = open - used; return { used, empty, bp: open ? Math.round((used * 10000) / open) : 0, energy: used * energy.used_hour + empty * energy.empty_hour, wasted: empty * energy.empty_hour }; }
export const sqDay = SQ_DAY;
