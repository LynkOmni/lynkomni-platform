/** Events in LynkBooking (section 8; blueprint 64.12.12; catalog/shows.v1.json): sections and seats, prices that rise by phase, a hold that keeps its price, one
 *  limit for each person over a whole tour, places for wheelchairs, supporters apart, passing a ticket on, gates that work without a network, and a hall that is
 *  never over its number. People are only references and codes are kept as digests. Money is whole minor units. */
import { bkShare } from "./booklive.js";
import { SHOWS } from "./shows.generated.js";
export const evNo = (why) => ({ ok: false, why });
export class LiveEvents {
    now;
    doors;
    events = new Map();
    tickets = new Map();
    n = 0;
    at = new Map();
    codes = new Map();
    keys = new Map();
    mine = new Map();
    inside = new Map();
    standing = new Map();
    lapse = [];
    constructor(now, doors) {
        this.now = now;
        this.doors = doors;
    }
    add(e) { const x = { tour: e.id, name: e.id, zone: "", opens: 0, adult: false, limit: 6, terms: { id: "t1", ends: SHOWS.event.ends, counts_from_min: 45 }, stopped: false, ...e }; this.events.set(x.id, x); return x; }
    /** Another layout of the hall for an event that is on sale: every place that somebody has stays theirs by its name, at the price they paid. If one would be gone, nothing changes and they are named. */
    relay(event, sections) {
        this.tidy();
        const ev = this.events.get(event);
        if (!ev)
            return evNo("no_event");
        const l = [...this.tickets.values()].filter((t) => t.event === event && t.state !== "gone" && t.state !== "lost"), to = new Map(), room = new Map(), lose = [];
        for (const t of l) {
            const was = this.sec(event, t.section), s = was.kind === "stand" ? sections.find((x) => x.kind === "stand" && x.id === was.id && (room.get(x) ?? 0) < x.room) : sections.find((x) => x.kind === was.kind && x.rows.some((r) => t.seat.startsWith(r.id) && /^\d+$/.test(t.seat.slice(r.id.length)) && Number(t.seat.slice(r.id.length)) <= r.seats && !r.not?.includes(Number(t.seat.slice(r.id.length)))));
            if (s) {
                to.set(t, s);
                room.set(s, (room.get(s) ?? 0) + 1);
            }
            else
                lose.push(t.id);
        }
        if (lose.length)
            return { ok: false, why: "lose", lose };
        for (const s of ev.sections)
            this.inside.delete(`${event}|${s.id}`);
        for (const k of [...this.at.keys()])
            if (k.startsWith(`${event}|`))
                this.at.delete(k);
        for (const k of [...this.standing.keys()])
            if (k.startsWith(`${event}|`))
                this.standing.delete(k);
        ev.sections = sections;
        for (const [t, s] of to) {
            t.section = s.id;
            t.phase = Math.min(t.phase, s.phases.length - 1);
            this.phase(event, s.id)[t.phase]++;
            if (t.seat)
                this.at.set(this.k(event, s.id, t.seat), t);
            else
                this.standing.set(`${event}|${s.id}`, (this.standing.get(`${event}|${s.id}`) ?? 0) + 1);
        }
        return { ok: true };
    }
    /** The hall itself sent another layout, which nobody here can refuse: who still has a place keeps it, a hold whose place is gone ends, and a paid ticket without a place waits for its owner's choice. Back come those tickets. */
    arrived(event, sections) {
        const r = this.relay(event, sections);
        if (!r.lose)
            return [];
        const lost = [];
        for (const t of r.lose.map((i) => this.tickets.get(i))) {
            const paid = t.state !== "held";
            t.chair = this.sec(event, t.section).kind === "chair";
            this.drop(t);
            if (paid) {
                const m = `${this.events.get(event).tour}|${t.owner}`;
                this.mine.set(m, (this.mine.get(m) ?? 0) + 1);
                t.state = "lost";
                lost.push(t.id);
            }
        }
        this.relay(event, sections);
        return lost;
    }
    /** The owner's own choice: as many other free places, at what was paid; a wheelchair place for who had one, and only then. The ticket and its code stay the same. */
    reseat(ids, seats) {
        this.tidy();
        const l = ids.map((i) => this.tickets.get(i));
        if (!l.length || l.some((t) => t?.state !== "lost" || t.event !== l[0].event))
            return evNo("state");
        if (seats.length !== l.length || new Set(seats).size !== l.length)
            return evNo("limit");
        const e = l[0].event, at = [];
        for (const seat of seats) {
            const s = this.events.get(e).sections.find((x) => x.rows.some((q) => { const n = seat.slice(q.id.length); return seat.startsWith(q.id) && /^\d+$/.test(n) && Number(n) >= 1 && Number(n) <= q.seats && !q.not?.includes(Number(n)); }));
            if (!s || this.at.has(this.k(e, s.id, seat)))
                return evNo("taken");
            at.push({ seat, s });
        }
        const chairs = at.filter((x) => x.s.kind === "chair"), other = at.filter((x) => x.s.kind !== "chair");
        if (chairs.length !== l.filter((t) => t.chair).length)
            return evNo("chair");
        for (const t of l) {
            const x = (t.chair ? chairs : other).shift();
            Object.assign(t, { seat: x.seat, section: x.s.id, phase: x.s.phases.length - 1, state: "sold" });
            delete t.chair;
            this.at.set(this.k(e, x.s.id, x.seat), t);
            this.phase(e, x.s.id)[t.phase]++;
        }
        return { ok: true };
    }
    sec(event, id) { return this.events.get(event)?.sections.find((s) => s.id === id); }
    k(e, s, seat) { return `${e}|${s}|${seat}`; }
    /** A hold that ended is free again, in the phase it came from. */
    tidy() { while (this.lapse.length && this.lapse[0].until <= this.now()) {
        const t = this.lapse.shift();
        if (t.state === "held")
            this.drop(t);
    } }
    drop(t) { t.state = "gone"; if (t.seat)
        this.at.delete(this.k(t.event, t.section, t.seat));
    else
        this.standing.set(`${t.event}|${t.section}`, this.standing.get(`${t.event}|${t.section}`) - 1); this.phase(t.event, t.section)[t.phase]--; const m = `${this.events.get(t.event).tour}|${t.owner}`; this.mine.set(m, this.mine.get(m) - 1); }
    phase(e, s) { const k = `${e}|${s}`; let p = this.inside.get(k); if (!p) {
        p = this.sec(e, s).phases.map(() => 0);
        this.inside.set(k, p);
    } return p; }
    size(s) { return s.kind === "stand" ? s.room : s.rows.reduce((n, r) => n + r.seats - (r.not?.length ?? 0), 0); }
    taken(e, s) { this.tidy(); return this.phase(e, s).reduce((n, x) => n + x, 0); }
    free(e, s) { const x = this.sec(e, s); return this.size(x) - this.taken(e, s); }
    /** What the page says: wheelchair places are counted apart, so neither hides the other. */
    left(e) { const l = this.events.get(e).sections; const n = (chair) => l.filter((s) => (s.kind === "chair") === chair).reduce((a, s) => a + this.free(e, s.id), 0); return { places: n(false), chairs: n(true) }; }
    /** The best seats side by side in a section, or null. */
    together(e, s, n) { this.tidy(); const x = this.sec(e, s); for (const r of x.rows) {
        let run = [];
        for (let i = 1; i <= r.seats; i++) {
            const seat = `${r.id}${i}`;
            run = r.not?.includes(i) || this.at.has(this.k(e, s, seat)) ? [] : [...run, seat];
            if (run.length === n)
                return run;
        }
    } return null; }
    /** Held for ten minutes at the price of this moment. Each place has the price of its own phase. */
    hold(e, s, who, x) {
        this.tidy();
        const had = this.keys.get(x.key);
        if (had)
            return { ok: true, ids: had, total: had.reduce((a, i) => a + this.tickets.get(i).price, 0) };
        const ev = this.events.get(e), c = this.sec(e, s);
        if (!ev || !c || ev.stopped)
            return evNo("no_event");
        if (this.now() < ev.opens)
            return evNo("not_open");
        if (ev.adult && !x.adult)
            return evNo("adult");
        if (c.kind === "chair" && !x.needs_chair)
            return evNo("chair_only");
        if (c.side !== "any" && x.club && x.club !== "any" && x.club !== c.side)
            return evNo("other_side");
        const n = x.seats?.length ?? x.n ?? 1, m = `${ev.tour}|${who}`;
        if (n < 1 || (this.mine.get(m) ?? 0) + n > ev.limit)
            return evNo("limit");
        if (this.free(e, s) < n)
            return evNo("full");
        const seats = c.kind === "stand" ? Array(n).fill("") : x.seats ? [...x.seats] : this.together(e, s, n);
        if (!seats)
            return evNo("apart");
        if (c.kind !== "stand" && (new Set(seats).size < n || seats.some((q) => this.at.has(this.k(e, s, q)) || !c.rows.some((r) => q.startsWith(r.id) && /^\d+$/.test(q.slice(r.id.length)) && Number(q.slice(r.id.length)) >= 1 && Number(q.slice(r.id.length)) <= r.seats && !r.not?.includes(Number(q.slice(r.id.length)))))))
            return evNo("taken");
        const p = this.phase(e, s), ids = [];
        let total = 0;
        for (const seat of seats) {
            let i = c.phases.findIndex((f, j) => j === c.phases.length - 1 || p[j] < f.n);
            if (i < 0)
                i = 0;
            const price = c.phases[i].price, t = { id: `t${++this.n}`, event: e, section: s, seat, price, paid: 0, owner: who, digest: "", state: "held", until: this.now() + SHOWS.hold_s, phase: i, chain: [], order: x.key, with: null };
            p[i]++;
            if (seat)
                this.at.set(this.k(e, s, seat), t);
            else
                this.standing.set(`${e}|${s}`, (this.standing.get(`${e}|${s}`) ?? 0) + 1);
            this.tickets.set(t.id, t);
            this.lapse.push(t);
            ids.push(t.id);
            total += price;
        }
        this.mine.set(m, (this.mine.get(m) ?? 0) + n);
        this.keys.set(x.key, ids);
        return { ok: true, ids, total };
    }
    /** The provider's answer, once: each ticket has its own code, given out here and kept only as a digest. */
    paid(key, amount) { this.tidy(); const l = (this.keys.get(key) ?? []).map((i) => this.tickets.get(i)); if (!l.length)
        return evNo("no_order"); if (l.every((t) => t.state === "sold"))
        return { ok: true }; if (l.some((t) => t.state !== "held"))
        return { ...evNo("hold_over"), owed_back: amount }; if (l.reduce((n, t) => n + t.price, 0) !== amount)
        return { ...evNo("amount"), owed_back: amount }; const codes = new Map(); for (const t of l) {
        t.state = "sold";
        t.paid = t.price;
        codes.set(t.id, this.code(t));
        t.chain.push({ who: t.owner, t: this.now(), price: t.price });
    } return { ok: true, codes }; }
    code(t) { if (t.digest)
        this.codes.delete(t.digest); const c = this.doors.code(); t.digest = this.doors.digest(c); this.codes.set(t.digest, t.id); return c; }
    /** To somebody else, never for more than was paid. The old code stops at once and the whole chain is kept. */
    pass(id, from, to, price, club = "any") { const t = this.tickets.get(id), ev = t && this.events.get(t.event), c = t && this.sec(t.event, t.section); if (!t || !ev || !c || t.owner !== from || t.state !== "sold" || from === to)
        return evNo("state"); if (price > t.chain.at(-1).price || price > t.paid)
        return evNo("too_much"); if (c.side !== "any" && club !== "any" && club !== c.side)
        return evNo("other_side"); const m = `${ev.tour}|${to}`; if ((this.mine.get(m) ?? 0) + 1 > ev.limit)
        return evNo("limit"); this.mine.set(m, (this.mine.get(m) ?? 0) + 1); this.mine.set(`${ev.tour}|${from}`, this.mine.get(`${ev.tour}|${from}`) - 1); t.owner = to; t.chain.push({ who: to, t: this.now(), price }); return { ok: true, code: this.code(t) }; }
    /** Tickets go back on sale. */
    back(ids) { let owed = 0; for (const i of ids) {
        const t = this.tickets.get(i);
        if (!t || (t.state !== "sold" && t.state !== "lost"))
            continue;
        owed += t.paid;
        this.codes.delete(t.digest);
        if (t.state === "sold")
            this.drop(t);
        else {
            t.state = "gone";
            const m = `${this.events.get(t.event).tour}|${t.owner}`;
            this.mine.set(m, this.mine.get(m) - 1);
        }
    } return owed; }
    byCode(code) { const id = this.codes.get(this.doors.digest(code)); return id ? this.tickets.get(id) : null; }
    scan(code, event, dir = "in") { const t = this.byCode(code); if (!t)
        return { ok: false, why: "not_valid" }; if (t.event !== event)
        return { ok: false, why: "elsewhere" }; if (dir === "out") {
        if (t.state !== "in")
            return { ok: false, why: "not_in" };
        t.state = "out";
        return { ok: true, ticket: t.id };
    } if (t.state === "lost")
        return { ok: false, why: "no_place" }; if (t.state !== "sold" && t.state !== "out")
        return { ok: false, why: "used" }; t.state = "in"; return { ok: true, ticket: t.id }; }
}
/** Everybody who came before the opening is put in a drawn order, the others behind them as they came. One place in the line for each person. */
export class EvLine {
    random;
    seen = new Set();
    early = [];
    late = [];
    order = null;
    i = 0;
    constructor(random) {
        this.random = random;
    }
    join(who) { if (this.seen.has(who))
        return false; this.seen.add(who); (this.order ? this.late : this.early).push(who); return true; }
    open() { const a = this.early; for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    } this.order = a; }
    /** The next ones may go in, never more at once than the shop can serve. */
    next(n) { if (!this.order)
        return []; const out = []; while (out.length < n) {
        const w = this.i < this.order.length ? this.order[this.i] : this.late[this.i - this.order.length];
        if (w === undefined)
            break;
        this.i++;
        out.push(w);
    } return out; }
    place(who) { const a = (this.order ?? []).indexOf(who), p = a >= 0 ? a : (this.order?.length ?? 0) + this.late.indexOf(who); return p - this.i + 1; }
}
/** Gates. Each ticket has one home gate; a gate without a network takes only its own, and no other gate takes those, so that a copy never gets in twice. */
export class EvGates {
    gates;
    valid;
    off = new Set();
    used = new Map();
    own = new Map();
    refused = { copy: 0, elsewhere: 0 };
    constructor(gates, valid) {
        this.gates = gates;
        this.valid = valid;
    }
    home(id) { let h = 2166136261; for (let i = 0; i < id.length; i++)
        h = Math.imul(h ^ id.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return ((h ^ (h >>> 15)) >>> 0) % this.gates; }
    scan(gate, id) { const h = this.home(id); if (!this.valid(id))
        return { ok: false, why: "not_valid" }; if (h !== gate && (this.off.has(gate) || this.off.has(h))) {
        this.refused.elsewhere++;
        return { ok: false, why: "other_gate", go: h };
    } if (this.off.has(gate)) {
        const s = this.own.get(gate) ?? new Set();
        this.own.set(gate, s);
        if (s.has(id) || this.used.has(id)) {
            this.refused.copy++;
            return { ok: false, why: "used" };
        }
        s.add(id);
        return { ok: true };
    } if (this.used.has(id)) {
        this.refused.copy++;
        return { ok: false, why: "used" };
    } this.used.set(id, gate); return { ok: true }; }
    /** The network is back: what the gate wrote joins, each once. */
    join(gate) { const s = this.own.get(gate) ?? new Set(); let n = 0; for (const id of s)
        if (!this.used.has(id)) {
            this.used.set(id, gate);
            n++;
        } this.own.delete(gate); this.off.delete(gate); return n; }
}
/** A hall with a number that is never passed. An entrance without a network has its own part of what was left. */
export class EvHall {
    most;
    in = 0;
    part = new Map();
    constructor(most) {
        this.most = most;
    }
    lent() { return [...this.part.values()].reduce((n, x) => n + x, 0); }
    offline(door, n) { const g = Math.max(0, Math.min(n, this.most - this.in - this.lent())); this.part.set(door, g); return g; }
    enter(door, n = 1) { const p = this.part.get(door); if (p !== undefined) {
        if (p < n)
            return false;
        this.part.set(door, p - n);
        this.in += n;
        return true;
    } if (this.in + this.lent() + n > this.most)
        return false; this.in += n; return true; }
    leave(door, n = 1) { this.in = Math.max(0, this.in - n); const p = this.part.get(door); if (p !== undefined)
        this.part.set(door, p + n); }
    online(door) { this.part.delete(door); }
}
/** A band that holds what was bought, each used only as it was sold. */
export class EvBand {
    rights;
    inside = false;
    constructor(rights) {
        this.rights = rights;
    }
    use(what, t) { const r = this.rights.get(what); if (!r)
        return evNo("not_bought"); if (t < r.from || t >= r.to)
        return evNo("time"); if (r.left < 1)
        return evNo("used"); r.left--; return { ok: true }; }
    gate(dir, t) { const r = this.rights.get("entry"); if (!r || t < r.from || t >= r.to)
        return evNo("time"); if ((dir === "in") === this.inside)
        return evNo(this.inside ? "used" : "not_in"); this.inside = dir === "in"; return { ok: true }; }
}
/** What each one gets of a ticket: the price after the member's part and the code, the tax inside it and the commission, which only a booking found here pays. */
export function evSplit(price, x) { const pays = Math.max(0, price - bkShare(price, x.member_bp ?? 0) - (x.code ?? 0)), tax = pays - Math.round((pays * 10000) / (10000 + x.tax_bp)), commission = x.found && pays ? Math.min(pays, bkShare(pays, SHOWS.commission.event_bps) + x.ticket_fee) : 0; return { pays, tax, commission, organiser: pays - commission }; }
