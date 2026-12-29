/** Local rides in LynkBooking (section 8; blueprint 64.12.12; catalog/rides.v1.json): one price before the yes, waiting times that are true, fair matching, a
 *  shared ride inside everyone's own limit, changes only with a new yes, a driver's hours and papers, a quiet call for help, and a rank keeper when the network is
 *  gone. Ways come from LynkMap through `way`; a position is used and never kept. Money is whole minor units; people are only references. */
import { bkDate, bkShare } from "./booklive.js";
import { CABS } from "./rides.generated.js";
export const cbNo = (why) => ({ ok: false, why });
const cbSum = (l) => l.reduce((n, x) => n + x, 0);
export class LiveCabs {
    people;
    now;
    rules;
    way;
    drivers = new Map();
    rides = new Map(); /** Change that a driver could not give, for the rider's next ride. */
    credits = new Map();
    drops = [];
    help = [];
    n = 0;
    keys = new Map();
    constructor(people, now, rules, way) {
        this.people = people;
        this.now = now;
        this.rules = rules;
        this.way = way;
    }
    may(who, what) { const r = this.people.find((p) => p.id === who)?.role; return !!r && CABS.roles[what].includes(r); }
    next(p) { return `${p}${++this.n}`; }
    step(r, what, by) { r.steps.push({ t: this.now(), what, by }); }
    // ---- drivers: papers, face, hours
    addDriver(x) { const id = x.id ?? this.next("d"); this.drivers.set(id, { kind: "taxi", seats: 4, helmets: 0, needs: [], free_at: this.now(), idle_since: this.now(), papers: new Map(), seen_by: null, face: null, work: [], stopped: "", ...x, id }); return id; }
    /** The official register answers for each paper, and a person looks at them too. Good-looking paper alone opens nothing. */
    paper(id, what, register) { const d = this.drivers.get(id); if (!d)
        return cbNo("no_driver"); d.papers.set(what, register); return { ok: true }; }
    looked(id, by, good) { const d = this.drivers.get(id); if (!d || !this.may(by, "desk"))
        return cbNo("not_allowed"); d.seen_by = good ? by : null; if (!good)
        d.stopped = "papers"; return { ok: true }; }
    /** The face check at the start of a day, answered by the licensed partner. Another face stops the account until a person has looked. */
    face(id, same, zone) { const d = this.drivers.get(id); if (!d)
        return cbNo("no_driver"); d.face = { day: bkDate(this.now(), zone), same }; if (!same)
        d.stopped = "face"; return same ? { ok: true } : cbNo("other_person"); }
    /** Minutes at the wheel in the last 24 hours, in this app and in the ones the driver told us about. */
    worked(id) { const d = this.drivers.get(id), from = this.now() - 86400; return Math.floor(cbSum(d.work.map((w) => Math.max(0, Math.min(w.to, this.now()) - Math.max(w.from, from)))) / 60); }
    can(id, minutes = 0) { const d = this.drivers.get(id); if (!d)
        return cbNo("no_driver"); if (d.stopped)
        return cbNo(d.stopped); if (CABS.papers.some((p) => d.papers.get(p) !== "ok") || !d.seen_by)
        return cbNo("papers"); if (!d.face?.same)
        return cbNo("face"); const w = this.worked(id) + minutes; if (w > CABS.hours.most_min)
        return cbNo("rest"); return { ok: true, rest_soon: w >= CABS.hours.ask_from_min }; }
    // ---- the price
    fareAt(t) { return this.rules.fares.filter((f) => f.from <= t).sort((a, b) => a.from - b.from).at(-1) ?? this.rules.fares[0]; }
    /** The whole way over every stop. The language, the phone and the country of the rider are not in it. */
    price(a, surge_bp = 0, fare = this.fareAt(this.now())) { const l = [a.from, ...(a.stops ?? []), a.to]; let m = 0, s = 0; for (let i = 1; i < l.length; i++) {
        const w = this.way(l[i - 1], l[i]);
        if (!w)
            return null;
        m += w.m;
        s += w.s;
    } const top = Math.min(surge_bp, this.rules.own_most_bp, this.rules.law_most_bp ?? Infinity), raw = bkShare(fare.base + Math.round((fare.km * m) / 1000) + Math.round((fare.minute * s) / 60), this.rules.kind_bp?.[a.kind ?? "taxi"] ?? 10000), alone = Math.max(fare.least, raw), plain = a.shared ? bkShare(alone, 10000 - (this.rules.share_bp ?? 0)) : alone; return { total: plain + bkShare(plain, top), m, s, surge_bp: top, fare }; }
    // ---- who comes, and when
    fits(d, a) { const n = a.people ?? 1; return d.kind === (a.kind ?? "taxi") && n <= Math.min(d.seats, CABS.kinds[d.kind].seats_most) && (!CABS.kinds[d.kind].helmet || d.helmets >= n) && (a.needs ?? []).every((x) => d.needs.includes(x)); }
    /** The first who can really be there: when they are free, and the way from there. */
    best(a, t = this.now(), but = new Set()) { let out = null; for (const d of this.drivers.values()) {
        if (but.has(d.id) || !this.fits(d, a) || !this.can(d.id).ok)
            continue;
        const w = this.way(d.at, a.from);
        if (!w)
            continue;
        const arrives = Math.max(t, d.free_at) + w.s;
        if (!out || arrives < out.arrives || (arrives === out.arrives && d.idle_since < out.idle))
            out = { driver: d.id, arrives, idle: d.idle_since };
    } return out && { driver: out.driver, arrives: out.arrives }; }
    /** What the rider reads before the yes. */
    offer(a, surge_bp = 0) { const n = a.people ?? 1; if (n > CABS.kinds[a.kind ?? "taxi"].seats_most)
        return cbNo("too_many"); const p = this.price(a, surge_bp); if (!p)
        return cbNo("no_way"); const b = this.best(a); if (!b)
        return cbNo("nobody"); return { ok: true, price: p, wait_min: Math.ceil((b.arrives - this.now()) / 60) }; }
    ask(a, x) { const had = this.keys.get(x.key); if (had)
        return { ok: true, id: had }; const o = this.offer(a, x.surge_bp ?? 0); if (!o.ok)
        return o; const id = this.next("r"); this.rides.set(id, { id, key: x.key, customer: x.customer, ask: a, price: o.price, asked: this.now(), driver: null, arrives: null, state: "asked", started: null, ended: null, next: null, steps: [], credit: 0, watch: [], source: x.source ?? "lynkbooking" }); this.keys.set(x.key, id); return { ok: true, id, wait_min: o.wait_min }; }
    /** Everybody who waits, in the order they asked: each gets the driver who is there first, and hears that time. Among equals the driver who waited longest goes. */
    match() { const out = []; for (const r of [...this.rides.values()].filter((x) => x.state === "asked").sort((a, b) => a.asked - b.asked || (a.id.length - b.id.length || (a.id < b.id ? -1 : 1)))) {
        const b = this.best(r.ask);
        if (!b)
            continue;
        this.give(r, b.driver, b.arrives);
        out.push({ ride: r.id, driver: b.driver, wait_s: b.arrives - r.asked });
    } return out; }
    give(r, driver, arrives) { const d = this.drivers.get(driver); r.driver = driver; r.arrives = arrives; r.state = "accepted"; d.free_at = arrives + r.price.s; d.idle_since = d.free_at; d.at = r.ask.to; this.step(r, "accepted", driver); }
    /** What a driver sees before a yes: the area, the way and the price. The address comes after it. */
    driverSees(id) { const r = this.rides.get(id), open = r.driver !== null; return { area: r.ask.area ?? "", km: Math.round(r.price.m / 100) / 10, pays: r.price.total, ...(open ? { from: r.ask.from, to: r.ask.to, ...(r.ask.rider?.door ? { door: r.ask.rider.door } : {}) } : {}) }; }
    /** A driver gives a ride back. The rider gets the next one at once, and the pattern is written down. */
    driverDrops(id, driver) { const r = this.rides.get(id); if (!r || r.driver !== driver || r.state !== "accepted")
        return cbNo("state"); this.drops.push({ driver, t: this.now(), area: r.ask.area ?? "", saw: true }); const d = this.drivers.get(driver); d.free_at = this.now(); r.driver = null; r.arrives = null; r.state = "asked"; this.step(r, "dropped", driver); const b = this.best(r.ask, this.now(), new Set([driver])); if (!b)
        return { ok: true }; this.give(r, b.driver, b.arrives); return { ok: true, again: { driver: b.driver, wait_min: Math.ceil((b.arrives - this.now()) / 60) } }; }
    /** Drivers who give back rides to the same area again and again after they saw the address. A person looks; nothing happens by itself. */
    patterns() { const from = this.now() - CABS.cancel_pattern.days * 86400, out = []; for (const d of this.drivers.keys()) {
        const l = this.drops.filter((x) => x.driver === d && x.saw && x.t >= from);
        for (const area of new Set(l.map((x) => x.area))) {
            const times = l.filter((x) => x.area === area).length;
            if (area && times >= CABS.cancel_pattern.times && times * 10000 >= l.length * CABS.cancel_pattern.share_bp)
                out.push({ driver: d, area, times });
        }
    } return out; }
    /** Free before a driver said yes, for a short time after it, and whenever the driver is later than told. Then the fee that was shown. */
    cancelFee(id) { const r = this.rides.get(id), yes = r.steps.filter((x) => x.what === "accepted").at(-1)?.t; return r.state !== "accepted" || yes === undefined || this.now() - yes <= this.rules.free_cancel_s || this.now() > r.arrives + CABS.late_s ? 0 : Math.min(this.rules.cancel_fee, r.price.total); }
    cancel(id, who) { const r = this.rides.get(id); if (!r || who !== r.customer || !["asked", "accepted"].includes(r.state))
        return cbNo("state"); const fee = this.cancelFee(id), d = r.driver ? this.drivers.get(r.driver) : null; if (d) {
        d.free_at = this.now();
        d.idle_since = this.now();
    } r.state = "cancelled"; r.next = null; this.step(r, "cancelled", who); return { ok: true, fee }; }
    // ---- the ride itself
    atDoor(id, driver) { const r = this.rides.get(id); if (!r || r.driver !== driver || r.state !== "accepted" || r.steps.some((x) => x.what === "at_door"))
        return cbNo("state"); this.step(r, "at_door", driver); return { ok: true }; }
    start(id, driver) { const r = this.rides.get(id); if (!r || r.driver !== driver || r.state !== "accepted")
        return cbNo("state"); const c = this.can(driver, Math.ceil(r.price.s / 60)); if (!c.ok)
        return c; r.state = "on_way"; r.started = this.now(); this.step(r, "started", driver); return { ok: true }; }
    end(id, driver) { const r = this.rides.get(id); if (!r || r.driver !== driver || r.state !== "on_way")
        return cbNo("state"); r.state = "done"; r.ended = this.now(); r.next = null; this.drivers.get(driver).work.push({ from: r.started, to: r.ended, app: "lynkbooking" }); this.step(r, "ended", driver); return { ok: true, total: r.price.total }; }
    /** A longer way because the road is closed. Only the rule that was shown may move the price. */
    closedRoad(id, extra_m, extra_s) { const r = this.rides.get(id); if (!r || r.state !== "on_way")
        return cbNo("state"); const f = r.price.fare, cost = Math.round((f.km * extra_m) / 1000) + Math.round((f.minute * extra_s) / 60), more = Math.min(cost, bkShare(r.price.total, this.rules.detour_most_bp)); r.price = { ...r.price, total: r.price.total + more, m: r.price.m + extra_m, s: r.price.s + extra_s }; this.step(r, "closed_road", "cloud"); return { ok: true, more, total: r.price.total }; }
    /** The rider wants to go elsewhere, or to stop on the way. The new price waits for their yes; without it nothing changes. */
    change(id, x) { const r = this.rides.get(id); if (!r || !["asked", "accepted", "on_way"].includes(r.state))
        return cbNo("state"); const ask = { ...r.ask, ...x }, p = this.price(ask, r.price.surge_bp, r.price.fare); if (!p)
        return cbNo("no_way"); r.next = { ask, price: p, pays: p.total - r.price.total }; return { ok: true, total: p.total, more: p.total - r.price.total }; }
    agree(id, who, yes) { const r = this.rides.get(id); if (!r?.next || who !== r.customer)
        return cbNo("state"); if (yes) {
        r.ask = r.next.ask;
        r.price = r.next.price;
        if (r.driver && r.state === "accepted") {
            const d = this.drivers.get(r.driver);
            d.free_at = r.arrives + r.price.s;
            d.at = r.ask.to;
        }
        this.step(r, "changed", who);
    } r.next = null; return { ok: true }; }
    /** Metres really driven. A jump no car can make is a mistake of the signal: there the road between the good points counts. */
    metres(points, gap) {
        let m = 0, jumps = 0, good = points[0];
        if (!good)
            return { m, jumps };
        for (const p of points.slice(1)) {
            const s = Math.max(1, p.t - good.t), d = gap(good.at, p.at);
            if (d / s > CABS.gps.fastest_mps) {
                jumps++;
                continue;
            }
            m += s <= CABS.gps.missing_s ? d : this.way(good.at, p.at)?.m ?? d;
            good = p;
        }
        return { m, jumps };
    }
    // ---- people around the ride
    /** Family sees the arrival from the cloud, also when the rider's phone is dead. */
    watch(id, who, by) { const r = this.rides.get(id); if (!r || by !== r.customer)
        return cbNo("not_allowed"); r.watch.push(who); return { ok: true }; }
    sees(id, who) { const r = this.rides.get(id); if (!r || !(r.watch.includes(who) || who === r.customer))
        return null; const s = r.started === null ? 0 : r.ended !== null ? 100 : Math.min(95, Math.floor(((this.now() - r.started) * 20) / Math.max(1, r.price.s)) * 5); return { state: r.state, arrives: r.started === null ? (r.arrives ?? 0) + r.price.s || null : r.ended ?? r.started + r.price.s, share: s }; }
    /** A quiet call for help. The right people see the place now; the driver's screen stays as it is. */
    quietHelp(id, who, place) { const r = this.rides.get(id); if (!r || who !== r.customer || r.state !== "on_way")
        return { ...cbNo("state"), driver_shows: null }; const at = place(), to = ["safety_desk", ...r.watch]; this.help.push({ ride: id, t: this.now(), told: to }); return { ok: true, told: to.map((x) => ({ to: x, place: at })), driver_shows: null }; }
    /** Booked for somebody else: they hear or read who comes, and the driver gets the right door. */
    tell(id) { const r = this.rides.get(id), d = r?.driver ? this.drivers.get(r.driver) : null; if (!r || !d)
        return []; const min = Math.max(0, Math.ceil((r.arrives - this.now()) / 60)), me = { to: r.customer, by: "app", name: d.name, plate: d.plate, min }; return r.ask.rider ? [{ ...me, to: r.ask.rider.who, by: r.ask.rider.tell }, me] : [me]; }
    // ---- cash without change
    /** The note was too big. What was not given back is the rider's, and comes off the next ride. */
    cash(id, given, back) { const r = this.rides.get(id); if (!r || r.state !== "done")
        return cbNo("state"); const due = r.price.total - r.credit, kept = given - due - back; if (given < due || back < 0 || kept < 0)
        return cbNo("not_whole"); if (kept)
        this.credits.set(r.customer, (this.credits.get(r.customer) ?? 0) + kept); this.step(r, "cash", r.driver); return { ok: true, kept }; }
    useCredit(id) { const r = this.rides.get(id), have = this.credits.get(r.customer) ?? 0, use = Math.min(have, r.price.total); r.credit = use; this.credits.set(r.customer, have - use); return r.price.total - use; }
    // ---- no network: basic phones and the keeper of a rank
    /** Drivers in the order they came to the rank, riders in the order they called. Everything joins later, each once. */
    rank(list) { const free = [], wait = [], pairs = []; let again = 0; for (const e of [...list].sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : 1))) {
        if (this.keys.has(`rank:${e.key}`)) {
            again++;
            continue;
        }
        this.keys.set(`rank:${e.key}`, "1");
        if (e.what === "driver") {
            if (this.can(e.who).ok)
                free.push(e.who);
        }
        else
            wait.push({ who: e.who, ask: e.ask, key: e.key });
        for (const w of [...wait]) {
            const i = free.findIndex((d) => this.fits(this.drivers.get(d), w.ask));
            if (i < 0)
                continue;
            const d = free.splice(i, 1)[0];
            wait.splice(wait.indexOf(w), 1);
            pairs.push({ rider: w.who, driver: d });
            const p = this.price(w.ask);
            if (p) {
                const id = this.next("r");
                this.rides.set(id, { id, key: w.key, customer: w.who, ask: w.ask, price: p, asked: e.t, driver: d, arrives: e.t, state: "accepted", started: null, ended: null, next: null, steps: [{ t: e.t, what: "rank", by: d }], credit: 0, watch: [], source: "rank" });
            }
        }
    } return { pairs, waiting: wait.map((w) => w.who), again }; }
}
