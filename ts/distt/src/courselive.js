/** Classes, courses and exams in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json class), on ts/src/visitlive.ts. A class has the teachers it needs or it does
 *  not run, a free place goes in order with time to answer, a pass is counted line by line, and children leave only with those who may take them. Times are whole seconds,
 *  money is whole minor units, and people are only references. */
import { VISITS } from "./visits.generated.js";
import { VsInside, vsParts } from "./visitlive.js";
const KL = VISITS.class, KL_DAY = 86400;
/** Teachers are ill: who is free, may teach it and can be there in time takes it, the fullest classes first; the rest is said by name. */
export function klCover(classes, teachers, way) {
    const by = new Map(), t = teachers.map((x) => ({ ...x, busy: [...x.busy] })), can = (x, c) => x.kinds.includes(c.kind) && x.busy.length < x.most && x.busy.every((b) => b.to + way(b.place, c.place) <= c.from || c.to + way(c.place, b.place) <= b.from);
    for (const c of [...classes].sort((a, b) => b.n - a.n || a.from - b.from || (a.id < b.id ? -1 : 1))) {
        const x = t.filter((y) => can(y, c)).sort((a, b) => a.kinds.length - b.kinds.length || a.busy.length - b.busy.length || (a.id < b.id ? -1 : 1))[0];
        if (x) {
            x.busy.push(c);
            by.set(c.id, x.id);
        }
    }
    return { by, none: classes.filter((c) => !by.has(c.id)).map((c) => c.id) };
}
/** A course joined late: the lessons that are left are paid, and the certificate asks for those that count, also when made up later. */
export function klJoin(price, lessons, joins, came, made_up, needs_bp) { const each = vsParts(price, Array(lessons).fill(1)), missed = Array.from({ length: lessons }, (_, i) => i + 1).filter((l) => !came.has(l) && !made_up.has(l)); return { pays: each.slice(joins - 1).reduce((n, x) => n + x, 0), missed, certificate: (lessons - missed.length) * 10000 >= needs_bp * lessons }; }
/** A pass of classes: every use, gift, freeze and refund is a line, and the number left is their sum. */
export class KlPass {
    price;
    n;
    lines = [];
    until;
    frozen = [];
    may;
    constructor(price, n, owner, now, days) {
        this.price = price;
        this.n = n;
        this.until = now + days * KL_DAY;
        this.may = new Set([owner]);
        this.lines.push({ t: now, what: "bought", n, by: owner, key: "bought" });
    }
    left() { return this.lines.reduce((s, l) => s + l.n, 0); }
    share(who) { this.may.add(who); }
    freeze(from, days) { this.frozen.push({ from, to: from + days * KL_DAY }); this.until += days * KL_DAY; }
    use(key, who, t) { if (this.lines.some((l) => l.key === key && l.what === "used"))
        return "ok"; if (!this.may.has(who))
        return "not_yours"; if (this.frozen.some((f) => t >= f.from && t < f.to))
        return "frozen"; if (t >= this.until)
        return "ended"; if (this.left() < 1)
        return "empty"; this.lines.push({ t, what: "used", n: -1, by: who, key }); return "ok"; }
    back(key, t) { if (!this.lines.some((l) => l.key === key && l.what === "used") || this.lines.some((l) => l.key === key && l.what === "given_back"))
        return false; this.lines.push({ t, what: "given_back", n: 1, by: "school", key }); return true; }
    refund(n, t) { const x = Math.min(n, this.left()); if (x < 1)
        return 0; this.lines.push({ t, what: "refund", n: -x, by: "school", key: `r${this.lines.length}` }); return Math.floor((this.price * x) / this.n); }
}
/** Free places near the start: each is offered to one person at a time, in order, with time to answer that gets shorter in the last hour. */
export class KlWait {
    list;
    start;
    free;
    open = new Map();
    done = new Set();
    in = [];
    constructor(list, start, free = 0) {
        this.list = list;
        this.start = start;
        this.free = free;
    }
    tick(now) { for (const [w, u] of this.open)
        if (now >= u) {
            this.open.delete(w);
            this.done.add(w);
            this.free++;
        } const out = []; if (now >= this.start)
        return out; for (const w of this.list) {
        if (this.free < 1)
            break;
        if (this.open.has(w) || this.done.has(w))
            continue;
        this.free--;
        this.open.set(w, Math.min(this.start, now + (this.start - now <= 3600 ? KL.last_hour_answer_min : KL.answer_min) * 60));
        out.push(w);
    } return out; }
    yes(w, now) { const u = this.open.get(w); if (u === undefined || now >= u)
        return false; this.open.delete(w); this.done.add(w); this.in.push(w); return true; }
    no(w) { if (this.open.delete(w)) {
        this.done.add(w);
        this.free++;
    } }
}
/** How many may be in a class: by its places and by its teachers. */
export const klMost = (places, teachers, each) => Math.min(places, teachers * each);
/** A learner driver may take the test: the law's hours are done, and the teacher, the car and the hour before it are there. */
export const klRoad = (x) => { const short = Math.max(0, x.law - x.hours_done - x.hours_booked, x.law_night - x.night_done); return { ready: x.hours_done >= x.law && x.night_done >= x.law_night, short, can: short <= Math.floor((x.days_to_test * x.week_most) / 7) }; };
/** A monthly plan by days: each day is paid at the plan of that day, and a day on pause is not paid. */
export function klMonth(days, plans, pause, ends) { const n = new Map(); for (let d = 1; d <= days; d++) {
    if ((ends !== null && d > ends) || pause.some(([a, b]) => d >= a && d <= b))
        continue;
    const p = [...plans].filter((x) => x.from <= d).sort((a, b) => b.from - a.from)[0];
    if (p)
        n.set(p.price, (n.get(p.price) ?? 0) + 1);
} const lines = [...n].map(([price, c]) => ({ price, days: c, amount: Math.round((price * c) / days) })); return { bill: lines.reduce((s, l) => s + l.amount, 0), lines }; }
/** A class that moves to video: a link for each person that opens once at a time, and nobody else comes in. */
export class KlVideo {
    digest;
    start;
    end;
    who = new Map();
    on = new Map();
    constructor(booked, make, digest, start, end) {
        this.digest = digest;
        this.start = start;
        this.end = end;
        for (const b of booked)
            this.who.set(digest(make(b)), b);
    }
    enter(link, device, now) { const w = this.who.get(this.digest(link)); if (!w)
        return "no"; if (now < this.start - KL.open_early_min * 60)
        return "early"; if (now >= this.end)
        return "over"; const o = this.on.get(w); if (o !== undefined && o !== device)
        return "other_device"; this.on.set(w, device); return "in"; }
    leave(link) { const w = this.who.get(this.digest(link)); if (w)
        this.on.delete(w); }
}
/** Exam seats: those with more time sit together in a hall that stays open for it, neighbours never have the same paper, and no hall is over its number. */
export function klExam(people, halls, min, papers) { const left = halls.map((h) => ({ ...h, used: 0 })).sort((a, b) => b.open_min - a.open_min), out = new Map(); for (const p of [...people].sort((a, b) => b.extra_bp - a.extra_bp || (a.id < b.id ? -1 : 1))) {
    const m = Math.ceil((min * (10000 + p.extra_bp)) / 10000), h = p.extra_bp ? left.find((x) => x.used < x.seats && x.open_min >= m) : [...left].reverse().find((x) => x.used < x.seats && x.open_min >= m);
    if (!h)
        return null;
    h.used++;
    out.set(p.id, { hall: h.id, seat: h.used, paper: (h.used - 1) % papers, min: m });
} return out; }
/** A teacher of several schools: each school sees only "busy", with the way between places counted. */
export const klFree = (busy, asks, way) => ({ free: busy.every((b) => b.to + way(b.place, asks.place) <= asks.from || asks.to + way(asks.place, b.place) <= b.from), sees: busy.map((b) => ({ from: b.from, to: b.to, what: b.school === asks.school ? b.what : "busy" })) });
/** A child goes home only with somebody on the list for that day, checked by a code; everything else waits for the parent. */
export class KlHome {
    may;
    digest;
    log = [];
    constructor(may, digest) {
        this.may = may;
        this.digest = digest;
    }
    go(child, who, code, t) { const ok = (this.may.get(child) ?? []).some((m) => m.who === who && m.code === this.digest(code) && t >= m.from && t < m.to); this.log.push({ child, by: who, t, ok }); return ok; }
}
/** A family's week: for each child's class one of its times, so that the days with a trip are the fewest and nobody is in two places. */
export function klWeek(wants) { let best = null; const order = wants.map((_, i) => i).sort((a, b) => wants[a].times.length - wants[b].times.length), pick = Array(wants.length).fill(-1); const go = (k, days) => { if (best && days.size >= best.trips)
    return; if (k === order.length) {
    best = { trips: days.size, pick: [...pick] };
    return;
} const i = order[k], w = wants[i]; w.times.map((t, j) => ({ t, j })).sort((a, b) => Number(days.has(b.t.day)) - Number(days.has(a.t.day))).forEach(({ t, j }) => { if (order.slice(0, k).some((o) => { const x = wants[o], y = x.times[pick[o]]; return x.child === w.child && y.day === t.day && y.from < t.to && t.from < y.to; }))
    return; pick[i] = j; go(k + 1, new Set([...days, t.day])); pick[i] = -1; }); }; go(0, new Set()); const b = best; return b && { trips: b.trips, pick: new Map(wants.map((w, i) => [`${w.child}|${w.class}`, b.pick[i]])) }; }
/** A dance course: places open in pairs, singles wait for the other side in the order they came, and those who come as two go together. */
export class KlPairs {
    most;
    in = [];
    lead = [];
    follow = [];
    constructor(most) {
        this.most = most;
    }
    pair(a, b) { if (this.in.length >= this.most)
        return false; this.in.push([a, b]); return true; }
    single(who, side) { const other = side === "lead" ? this.follow : this.lead; if (this.in.length >= this.most)
        return "full"; const o = other.shift(); if (o === undefined) {
        (side === "lead" ? this.lead : this.follow).push(who);
        return "waits";
    } this.in.push(side === "lead" ? [who, o] : [o, who]); return "in"; }
    waits(side) { return side === "lead" ? this.lead : this.follow; }
}
/** Term starts: residents from their hour, everybody from the later one, one place for each class and person. */
export class KlTerm {
    places;
    residents_from;
    all_from;
    got = new Set();
    taken = new Map();
    constructor(places, residents_from, all_from) {
        this.places = places;
        this.residents_from = residents_from;
        this.all_from = all_from;
    }
    book(who, resident, cls, now) { const k = `${who}|${cls}`; if (this.got.has(k))
        return "ok"; if (now < (resident ? this.residents_from : this.all_from))
        return "not_yet"; const n = this.taken.get(cls) ?? 0; if (n >= (this.places.get(cls) ?? 0))
        return "full"; this.taken.set(cls, n + 1); this.got.add(k); return "ok"; }
}
/** The teacher has not come: people wait ten minutes at most for an answer; without one the class goes back on each pass, once. */
export const klNoTeacher = (start, now, other_at) => (other_at !== null && other_at <= start + KL.decide_min * 60 ? "starts_late" : now >= start + KL.decide_min * 60 ? "give_back" : "wait");
/** Training that must be done again: whose is over, whose ends soon, and how many paid places are still there. */
export function klAgain(l, every_days, soon_days, today, bought, used) { const over = l.filter((x) => x.done === null || today >= x.done + every_days).map((x) => x.who), soon = l.filter((x) => x.done !== null && today < x.done + every_days && today >= x.done + every_days - soon_days).map((x) => x.who), places = bought - used; return { over, soon, places, short: Math.max(0, over.length + soon.length - places) }; }
/** Somebody was hurt: the record has all it needs, few can read it, and the class stays stopped until somebody else has looked. */
export class KlHurt {
    by;
    may;
    r = {};
    looked = null;
    reads = [];
    constructor(by, may) {
        this.by = by;
        this.may = may;
    }
    write(k, v) { this.r[k] = v; }
    missing() { return ["what", "when", "where", "help", "who_saw"].filter((k) => !this.r[k]); }
    read(who) { const ok = who === this.by || this.may.includes(who); this.reads.push({ who, ok }); return ok ? { ...this.r } : null; }
    look(who) { if (this.missing().length || who === this.by)
        return false; this.looked = who; return true; }
    runs() { return this.looked !== null; }
}
/** The prices that may be put together as the school says: each group one, the best, and never under the least. */
export function klPrice(base, have, together, least_bp) { const best = new Map(); for (const h of have)
    if ((best.get(h.group)?.bp ?? -1) < h.bp)
        best.set(h.group, h); const one = [...best].sort((a, b) => b[1].bp - a[1].bp), join = one.filter(([g]) => together.has(g)), sum = join.reduce((n, [, x]) => n + x.bp, 0), alone = one.find(([g]) => !together.has(g)); const use = alone && alone[1].bp > sum ? [alone] : join, bp = use.reduce((n, [, x]) => n + x.bp, 0); return { pays: Math.round((base * Math.max(least_bp, 10000 - bp)) / 10000), used: use.map(([, x]) => x.id) }; }
/** A certificate's code says what it is, for whom by the name the holder gives, and since when; never other marks. */
export function klCertificate(code, name, l, digest) { const c = l.get(digest(code)); if (!c)
    return { true: false, why: "not_known" }; if (c.name !== digest(name.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ")))
    return { true: false, why: "other_name" }; return c.on ? { true: true, course: c.course, day: c.day } : { true: false, why: "ended" }; }
/** A teacher's pay for one class: by those who came, at least the least, and more when it was full enough. */
export const klPay = (came, places, r) => Math.max(r.least, came * r.each) + (came * 10000 >= places * r.bonus_bp ? r.bonus : 0);
/** Evenings without a network: who came is written on two devices, joined once, and each pass gives one class for each evening. */
export function klCame(l, done) { const s = new Set(done), came = new Map(), use = []; for (const x of l) {
    const k = `${x.class}|${x.who}`;
    if (s.has(k))
        continue;
    s.add(k);
    (came.get(x.class) ?? came.set(x.class, []).get(x.class)).push(x.who);
    use.push(k);
} return { came, use }; }
/** Two groups join: only people of the group's own level, tested not too long ago; the others are named with their level. */
export const klLevels = (l, level, today, good_days) => { const again = l.filter((x) => today - x.tested > good_days), ok = l.filter((x) => !again.includes(x)); return { in: ok.filter((x) => x.score >= level[0] && x.score < level[1]).map((x) => x.who), other: ok.filter((x) => x.score < level[0] || x.score >= level[1]).map((x) => x.who), test_again: again.map((x) => x.who) }; };
/** What each person needs to take part, and what the class still has to bring: nobody is refused for it. */
export function klNeeds(l, has) { const n = new Map(); for (const x of l)
    for (const k of x.needs)
        n.set(k, (n.get(k) ?? 0) + 1); return { bring: new Map([...n].map(([k, c]) => [k, c - (has[k] ?? 0)]).filter(([, c]) => c > 0)) }; }
/** A recording: the parts in which somebody who said no can be seen or heard are cut, and only people of the class see it. */
export function klRecording(len, no, who, booked) { if (!booked.has(who))
    return null; const parts = []; let t = 0; for (const x of [...no].sort((a, b) => a.from - b.from)) {
    if (x.from > t)
        parts.push([t, Math.min(len, x.from)]);
    t = Math.max(t, x.to);
} if (t < len)
    parts.push([t, len]); return { parts }; }
/** A school closes for good: what each pupil is owed, by whom, and other schools that teach the same and have a place. */
export function klCloses(l, others) { return l.map((x) => ({ who: x.who, owed: vsParts(x.paid, Array(x.lessons).fill(1)).slice(x.done).reduce((n, p) => n + p, 0), by: x.money_at, offers: others.filter((o) => o.course === x.course && o.free > 0).map((o) => o.school) })); }
/** The pool: classes and the club are counted for their whole time, and the public fills what is left. */
export function klPool(most, fixed) { const pool = new VsInside(most); let ok = true; for (const f of fixed)
    ok = pool.add(f.id, f.from, f.to, f.n) && ok; return { ok, pool, free: (a, b) => most - pool.peak(a, b) }; }
/** A teacher with a basic phone: a paper pass has a number, and each lesson is a short message with the numbers that came. */
export class KlTree {
    left = new Map();
    days = new Set();
    sell(no, lessons) { this.left.set(no, (this.left.get(no) ?? 0) + lessons); }
    came(day, text) { const r = { ok: [], empty: [], unknown: [] }; for (const no of new Set(text.split(/[^0-9]+/).filter(Boolean))) {
        const n = this.left.get(no);
        if (n === undefined)
            r.unknown.push(no);
        else if (this.days.has(`${day}|${no}`))
            r.ok.push(no);
        else if (n < 1)
            r.empty.push(no);
        else {
            this.left.set(no, n - 1);
            this.days.add(`${day}|${no}`);
            r.ok.push(no);
        }
    } return r; }
}
/** After a draw, a place stays with its winner for the first minutes; what is empty then goes to those who are there, in the drawn order, and to late winners last. */
export function klFill(drawn, places, came, start, now) { const end = start + KL.fill_min * 60, first = drawn.slice(0, places); if (now < end)
    return first; const here = (w, by) => came.has(w) && came.get(w) <= by, l = first.filter((w) => here(w, end)); return [...l, ...drawn.slice(places).filter((w) => here(w, now)), ...first.filter((w) => !l.includes(w) && here(w, now))].slice(0, places); }
/** The year of a school: money paid ahead is income only when the class was given; what is not used is still owed. */
export class KlAhead {
    paid = 0;
    used = 0;
    back = 0;
    p = new Map();
    buy(id, price, n) { this.p.set(id, { parts: vsParts(price, Array(n).fill(1)), at: 0 }); this.paid += price; }
    use(id) { const x = this.p.get(id); if (!x || x.at >= x.parts.length)
        return 0; const a = x.parts[x.at++]; this.used += a; return a; }
    refund(id) { const x = this.p.get(id); if (!x)
        return 0; const a = x.parts.slice(x.at).reduce((n, y) => n + y, 0); x.at = x.parts.length; this.back += a; return a; }
    owed() { return [...this.p.values()].reduce((n, x) => n + x.parts.slice(x.at).reduce((s, y) => s + y, 0), 0); }
    agrees() { return this.paid === this.used + this.back + this.owed(); }
}
