/** Appointments in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json visit), on ts/src/visitlive.ts. Need is set by staff, a reason for a visit is never on a
 *  shared screen or in a record that does not need it, everyone has a way in, and a new price or time is agreed before work goes on. Times are whole seconds,
 *  money is whole minor units, and people are only references. */
import { VISITS } from "./visits.generated.js";
import { bkAt, bkMinute } from "./booklive.js";
import { vsShare } from "./visitlive.js";
const AM = VISITS.visit;
/** Places a day for the public: so many for one person, and some kept for people at the desk who have no phone. */
export class AmPublic {
    places;
    desk_kept;
    each;
    by = new Map();
    online = 0;
    desk = 0;
    constructor(places, desk_kept, each = 1) {
        this.places = places;
        this.desk_kept = desk_kept;
        this.each = each;
    }
    take(day, person, way) { const s = this.by.get(person) ?? new Set(); if (s.has(day))
        return "ok"; if (s.size >= this.each)
        return "limit"; if (this.online + this.desk >= this.places || (way === "online" && this.online >= this.places - this.desk_kept))
        return "full"; s.add(day); this.by.set(person, s); this[way]++; return "ok"; }
    leave(day, person, way) { if (this.by.get(person)?.delete(day))
        this[way]--; }
}
/** A doctor is called away: who needs it most as staff set it, then who had the earlier time. */
export function amOrder(l, back_at) { let t = back_at; return [...l].sort((a, b) => a.need - b.need || a.at - b.at).map((x) => { const at = Math.max(t, x.need > 1 ? x.at : 0); t = at + x.min * 60; return { id: x.id, at }; }); }
/** One visit in steps with quiet minutes between them: the first start at which every step has its person and its place. */
export function amFirst(p, by, steps, from, to, step = 300) { for (let at = from; at < to; at += step) {
    let t = at;
    const legs = steps.map((s) => { const l = { needs: s.needs, from: t, to: t + s.min * 60 }; t = l.to + s.gap * 60; return l; });
    if (legs[legs.length - 1].to > to)
        return null;
    const units = p.take(by, legs);
    if (units)
        return { at, units };
} return null; }
/** Visits at homes in one day: the order that breaks the fewest promised hours, then the shortest; who will be late is known now. A long day looks only at the hours that end first. */
export function amRound(at, now, visits, way) { const most = visits.length < 11 ? 10 : visits.length < 14 ? 3 : 2; let best = { late: Infinity, ends: Infinity, order: [], l: [] }; const go = (here, t, left, order, l) => { if (l.length > best.late || (l.length === best.late && t >= best.ends))
    return; if (!left.length) {
    best = { late: l.length, ends: t, order, l };
    return;
} for (const v of [...left].sort((a, b) => a.to - b.to).slice(0, most)) {
    const come = Math.max(t + way(here, v.id), v.from);
    go(v.id, come + v.min * 60, left.filter((x) => x !== v), [...order, v.id], come > v.to ? [...l, v.id] : l);
} }; go(at, now, visits, [], []); return { order: best.order, late: best.l, ends: best.ends }; }
/** Treatments exactly so many days apart, none on a closed day: the first start that works, with one nurse for all when there is one. */
export function amCourse(n, apart, from, closed, nurses, far = 60) { let any = null; for (let d = from; d < from + far; d++) {
    const days = Array.from({ length: n }, (_, i) => d + i * apart);
    if (days.some((x) => closed.has(x)))
        continue;
    const one = [...nurses].find(([, free]) => days.every(free));
    if (one)
        return { days, nurse: one[0] };
    if (!any && days.every((x) => [...nurses.values()].some((f) => f(x))))
        any = { days, nurse: null };
} return any; }
/** A video visit over a border: only where the doctor may work, at an hour that is day for both, and each sees their own hour. */
export function amVideo(t, doctor, patient, day = [420, 1320]) { const d = bkMinute(t, doctor.zone), p = bkMinute(t, patient.zone), good = (x) => x >= day[0] && x < day[1]; return { ok: doctor.may.has(patient.country) && good(d) && good(p), why: !doctor.may.has(patient.country) ? "law" : good(d) && good(p) ? null : "hour", doctor: d, patient: p }; }
/** What a reminder may say on a phone that others see: the time and the word "appointment", never the place's kind or the reason. */
export const amRemind = (b, shared) => (shared ? { at: b.at, word: AM.shared_words[0] } : { at: b.at, place: b.place, word: AM.shared_words[0] });
/** Who may see, book or cancel for a child: each adult by what they were given and until when; a visit the law lets a teenager keep private is only theirs. */
export function amMay(who, b, what, now) { if (who.until !== null && now >= who.until)
    return false; if (who.as === "self")
    return b.private || what === "see" || who.may.includes(what); return !b.private && who.may.includes(what); }
/** One of the people a visit needs cannot come: another who can do the same, or the customer is told while still at home. */
export function amReplace(at, travel_min, now, others, needs) { const o = others.find((x) => x.free && needs.every((n) => x.has.includes(n))); return { by: o?.id ?? null, tell: !o, in_time: now <= at - travel_min * 60 }; }
/** Who is next: those with a time from that time on, in the order of their times; others in between in the order they came. */
export function amNext(l, now) { const here = l.filter((x) => x.came <= now), due = here.filter((x) => x.at !== null && x.at <= now && x.came <= x.at + AM.late_min * 60).sort((a, b) => a.at - b.at)[0]; return due?.id ?? here.filter((x) => x.at === null || x.came > x.at + AM.late_min * 60).sort((a, b) => a.came - b.came)[0]?.id ?? null; }
/** Doses at one place: a second dose is kept for each first one, a day outside the right ones is for a nurse to decide, and an open bottle is finished with people who said they can come. */
export class AmDoses {
    doses;
    bottle;
    second;
    kept = 0;
    given = 0;
    constructor(doses, bottle, second) {
        this.doses = doses;
        this.bottle = bottle;
        this.second = second;
    }
    first() { if (this.doses - this.kept < 2)
        return false; this.doses--; this.kept++; this.given++; return true; } /** A first dose that was not taken: it and the one kept for later are free again. */
    gives_back() { if (this.kept) {
        this.kept--;
        this.doses++;
        this.given--;
    } }
    when(first_day, day) { const d = day - first_day; return d < this.second[0] ? "too_soon" : d > this.second[1] ? "too_late" : "ok"; }
    again(first_day, day) { const w = this.when(first_day, day); if (w !== "ok")
        return w; if (this.kept) {
        this.kept--;
        this.doses--;
        this.given++;
    } return "ok"; }
    left() { return this.doses; }
    call(list, closes_in) { const open = (this.bottle - (this.given % this.bottle)) % this.bottle; return list.filter((x) => x.min <= closes_in).slice(0, Math.min(open, Math.floor((this.doses - this.kept) / 2))).map((x) => x.id); }
}
/** The papers a visit needs, looked at when booking: each missing or ended one is named. */
export const amPapers = (needs, have, day) => needs.filter((n) => !have.has(n) || have.get(n) < day);
/** Commission: a share of the first visit of a customer LynkBooking brought, never over the most, and nothing after it. */
export const amCommission = (price, visit, brought) => (brought && visit === 1 ? Math.min(vsShare(price, VISITS.commission.appointment_first_visit_bps), VISITS.commission.appointment_first_visit_cap_cents) : 0);
/** A person leaves the business: each coming visit stays, and only the customer chooses. No list of customers goes out. */
export class AmLeaves {
    l;
    said = new Map();
    constructor(l) {
        this.l = l;
    }
    say(customer, x) { this.said.set(customer, x); }
    state() { return this.l.map((b) => { const now = this.said.get(b.customer) ?? "asked"; return { id: b.id, now, back: now === "cancel" ? b.paid : 0 }; }); }
    copy(by) { return by === "owner" ? this.l.map((b) => b.id) : null; }
}
/** The rule a customer saw when booking decides, only late changes count, and a reason is never written down. */
export function amCancels(l, rule, now) { const keep = l.map((x) => ({ t: x.t, late: x.before_h < rule.free_h })), count = keep.filter((x) => x.late && x.t > now - rule.days * 86400).length; return { count, deposit: count >= rule.times, keep }; }
/** A day that falls away: everybody moves to the next days in their own order, and as many as can keep their hour. */
export function amMoveDay(l, days) { const to = new Map(), f = days.map((d) => ({ day: d.day, n: new Map() })); days.forEach((d, i) => d.free.forEach((x) => f[i].n.set(x, (f[i].n.get(x) ?? 0) + 1))); const left = []; for (const b of [...l].sort((a, c) => a.at - c.at || (a.id < c.id ? -1 : 1))) {
    const d = f.find((x) => [...x.n.values()].some((n) => n > 0));
    if (!d) {
        left.push(b.id);
        continue;
    }
    const at = (d.n.get(b.at) ?? 0) > 0 ? b.at : [...d.n].filter(([, n]) => n > 0).map(([a]) => a).sort((a, c) => Math.abs(a - b.at) - Math.abs(c - b.at) || a - c)[0];
    d.n.set(at, d.n.get(at) - 1);
    to.set(b.id, { day: d.day, at });
} return { to, left }; }
/** More is found during the work: a new price and time, and the next customer, are all agreed first; without a yes only the first work is done and paid. */
export class AmMore {
    price;
    min;
    open = null;
    constructor(price, min) { this.price = price; this.min = min; }
    ask(price, min, next) { this.open = { price, min, need: new Set(["customer", ...(next ? [next] : [])]) }; }
    say(who, yes) { const o = this.open; if (!o || !o.need.has(who))
        return o ? "waits" : "first_work_only"; if (!yes) {
        this.open = null;
        return "first_work_only";
    } o.need.delete(who); if (o.need.size)
        return "waits"; this.price += o.price; this.min += o.min; this.open = null; return "goes_on"; }
}
/** The first price shown is what is paid, unless a change was agreed before the work. */
export function amPrice(base, adds, changes) { const first = base + adds.reduce((n, a) => n + a.amount, 0); return { first, pays: changes.filter((c) => c.agreed && c.before_work).reduce((n, c) => n + c.amount, first) }; }
/** Visits written down without a network on several devices: joined once, in their real order, one line for one person and hour. */
export function amJoin(l, have) { const add = [], seen = new Set(have), at = new Map(), twice = []; for (const x of [...l].sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : 1))) {
    if (seen.has(x.key))
        continue;
    seen.add(x.key);
    const k = `${x.person}|${Math.floor(x.t / 3600)}`, o = at.get(k);
    if (o) {
        twice.push([o, x.key]);
        continue;
    }
    at.set(k, x.key);
    add.push(x.key);
} return { add, twice }; }
/** The ways one office gives, and the people who would have none: that is said to the office before it opens its booking. */
export function amWays(ways, langs, p) { const w = []; if (ways.has("screen") && p.phone === "smart" && (p.sees ? p.reads : true) && langs.has(p.lang))
    w.push(p.sees ? "screen" : "screen_read_aloud"); if (ways.has("voice") && p.hears && p.phone !== "none" && langs.has(p.lang))
    w.push("voice"); if (ways.has("menu") && p.sees && p.reads && p.phone !== "none" && langs.has(p.lang))
    w.push("menu"); if (ways.has("desk"))
    w.push(!p.hears && ways.has("sign") ? "desk_with_signs" : langs.has(p.lang) || !ways.has("interpreter") ? "desk" : "desk_with_interpreter"); return w; }
/** A visit list where names are hidden: each role sees only the lines and the fields it has a right to, and each look is kept. */
export class AmHidden {
    l;
    looks = [];
    constructor(l) {
        this.l = l;
    }
    show(who, role) { return this.l.filter((x) => role !== "party" || x.for.includes(who)).map((x) => { const name = role === "party" || (role === "clerk" && x.for.includes(who)); this.looks.push({ who, id: x.id, name }); return { at: x.at, id: x.id, name: name ? x.name : null }; }); }
}
/** A home with a danger that was recorded lawfully and is not old: the staff member knows that and goes with another; what happened is not told. */
export function amSafe(flag, now, staff) { const on = !!flag && flag.by !== flag.checked_by && now < flag.until; return { go: !on || staff.length > 1, say: on ? "go_with_another" : "nothing" }; }
/** Donors asked this week: only with their yes, of the groups that are needed, long enough after the last time, and no more than are needed. */
export function amDonors(l, need, today, r) { const left = new Map([...need].map(([g, n]) => [g, Math.ceil((n * 10000) / r.comes_bp)])), out = []; for (const d of [...l].sort((a, b) => (a.last ?? -Infinity) - (b.last ?? -Infinity) || (a.id < b.id ? -1 : 1))) {
    if (!d.yes || (left.get(d.group) ?? 0) < 1 || (d.last !== null && today - d.last < r.apart) || (d.asked !== null && today - d.asked < r.ask_apart))
        continue;
    left.set(d.group, left.get(d.group) - 1);
    out.push(d.id);
} return out; }
/** The first time good for everyone, each with free times in their own zone and day. */
export function amShared(l, min) { const s = l.map((p) => p.free.map((f) => [bkAt(f.day, f.from, p.zone), bkAt(f.day, f.to, p.zone)])), starts = s.flat().map(([a]) => a).sort((a, b) => a - b); return starts.find((t) => s.every((x) => x.some(([a, b]) => a <= t && t + min * 60 <= b))) ?? null; }
/** A seller says they are the office: only a code that LynkOmni gave to that office, still in use, says so. */
export function amOffice(code, codes, digest, says) { const c = codes.get(digest(code)); return !c || c.office !== says ? "false" : c.on ? "true" : "ended"; }
/** A no-show fee is asked about: when the customer was sent an address that was old by then, the fee goes back. */
export function amWrongDoor(sent, addresses, visit, told_new, fee) { const real = [...addresses].filter((a) => a.from <= visit).sort((a, b) => b.from - a.from)[0]?.address ?? null; return { was: real, back: real !== null && real !== sent.address && !told_new ? fee : 0 }; }
/** Offices move in: what came and what was counted agree for each office, wrong rows are named, and an office that does not agree is not opened. */
export function amMoveIn(rows, counts, langs, now) { const seen = new Set(), n = new Map(), wrong = []; for (const r of rows) {
    const why = seen.has(r.id) ? "twice" : !counts.has(r.office) ? "office" : r.at < now ? "past" : !langs.has(r.lang) ? "language" : null;
    seen.add(r.id);
    if (why)
        wrong.push({ id: r.id, why });
    else
        n.set(r.office, (n.get(r.office) ?? 0) + 1);
} const wait = [...counts].map(([office, c]) => ({ office, by: (n.get(office) ?? 0) - c })).filter((x) => x.by); return { open: [...counts.keys()].filter((o) => !wait.some((w) => w.office === o)), wait, wrong }; }
/** How long people waited, by office and area, never for a group under the least; those far above the middle of all are named. */
export function amFair(l) { const mid = (x) => { const s = [...x].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; }, m = new Map(); for (const x of l) {
    const k = `${x.office}|${x.area}`;
    (m.get(k) ?? m.set(k, []).get(k)).push(x.days);
} const all = l.length ? mid(l.map((x) => x.days)) : 0, rows = [...m].map(([key, d]) => ({ key, n: d.length < AM.group_least ? 0 : d.length, middle: d.length < AM.group_least ? null : mid(d) })); return { rows, behind: rows.filter((r) => r.middle !== null && r.middle * 2 >= all * 3).map((r) => r.key) }; }
