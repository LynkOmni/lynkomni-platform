/** Airport transfers in LynkBooking (section 8; blueprint 64.12.12; catalog/rides.v1.json transfer): a driver who follows the flight, waiting that costs only what
 *  was shown, leaving in time for the desk, groups into vehicles, a code that proves the right driver, papers over a border, shuttles, rotas, three rules for a
 *  closed airport and money that goes to the right one. Ways come from LynkMap through `way`. Nothing extra is charged without a yes. Money is whole minor units. */
import { bkDate, bkDay, bkMinute, bkShare } from "./booklive.js";
import { cbNo } from "./cablive.js";
import { CABS } from "./rides.generated.js";
const XF = CABS.transfer, xfUp = (n, step) => Math.ceil(n / step);
export class LiveTransfers {
    now;
    way;
    code;
    cars = new Map();
    trips = new Map();
    n = 0;
    constructor(now, way, code) {
        this.now = now;
        this.way = way;
        this.code = code;
    }
    fits(c, t) { return t.people > c.seats ? "seats" : t.bags > c.bags ? "bags" : t.needs.find((n) => !c.has.includes(n)) ?? null; }
    /** Why this car does not fit these people and bags, or nothing. */
    fitsCar(id, t) { return this.fits(this.cars.get(id), t); }
    addCar(x) { this.cars.set(x.id, { driver: `driver ${x.id}`, seats: 4, bags: 4, free_at: 0, has: [], papers: { driver: [], car: [] }, ...x }); }
    /** Seen at booking: seats, bags, and every need in one car, or no at once with the reason. */
    book(x) { const t = { people: 1, bags: 1, needs: [], flight: null, car: null, code: this.code(), state: "planned", free_min: XF.free_wait_min, step_price: 0, asks: null, paid: true, until: this.now() + XF.hold_min * 60, ...x, id: `x${++this.n}` }, why = [], c = [...this.cars.values()].find((k) => { if (x.car ? k.id !== x.car : k.own)
        return false; const w = this.fits(k, t); if (w) {
        why.push(w);
        return false;
    } return k.own || !this.busy(k.id, t); }); if (!c)
        return { ...cbNo(why.length === (x.car ? 1 : [...this.cars.values()].filter((k) => !k.own).length) ? "no_car_fits" : "full"), ...(why[0] ? { missing: why[0] } : {}) }; t.car = c.id; this.trips.set(t.id, t); return { ok: true, id: t.id }; }
    span(t) { return [t.at, t.at + (this.way(t.from, t.to)?.s ?? 0)]; }
    busy(car, t, but = "") { const [a, b] = this.span(t); return [...this.trips.values()].some((o) => { if (o.car !== car || o.id === t.id || o.id === but || o.state === "off" || o.state === "done" || (!o.paid && o.until < this.now()))
        return false; const [c, d] = this.span(o), after = this.way(o.to, t.from)?.s ?? Infinity, before = this.way(t.to, o.from)?.s ?? Infinity; return !(d + after <= a || b + before <= c); }); }
    /** The provider's answer. Too late, and the car may be gone: then nothing stands and the money goes back. */
    paid(id) { const t = this.trips.get(id); if (!t || t.paid || t.state === "off")
        return cbNo("state"); if (t.until < this.now() && this.busy(t.car, t)) {
        const o = this.other(t);
        if (!o) {
            t.state = "off";
            return cbNo("full");
        }
        t.car = o;
    } t.paid = true; return { ok: true }; }
    /** Free until the time that was shown, then a part. Never anything for a trip the business could not make. */
    cancelFee(id) { const t = this.trips.get(id); return !t.paid || this.now() <= t.at - XF.cancel_free_h * 3600 ? 0 : bkShare(t.price, XF.late_fee_bp); }
    cancel(id, who) { const t = this.trips.get(id); if (!t || who !== t.guest || t.state !== "planned")
        return cbNo("state"); const fee = this.cancelFee(id); t.state = "off"; t.asks = null; return { ok: true, fee }; }
    // ---- the flight moves
    /** Later is free. Another airport costs what the longer way costs, and only after the guest's yes. */
    flight(id, lands, airport, more) { const t = this.trips.get(id); if (!t || t.state !== "planned")
        return cbNo("state"); if (airport === t.from) {
        t.at = lands;
        if (this.busy(t.car, t))
            t.car = this.other(t);
        return t.car ? { ok: true, more: 0 } : cbNo("full");
    } const x = Math.max(0, more(airport, t.to) - t.price); t.asks = { to: airport, at: lands, more: x }; return { ok: true, more: x }; }
    agree(id, who, yes) { const t = this.trips.get(id); if (!t?.asks || who !== t.guest)
        return cbNo("state"); if (!yes) {
        t.asks = null;
        t.state = "off";
        return { ok: true };
    } t.from = t.asks.to; t.at = t.asks.at; t.price += t.asks.more; t.asks = null; if (this.busy(t.car, t))
        t.car = this.other(t); return t.car ? { ok: true } : cbNo("full"); }
    other(t, but = new Set()) { return [...this.cars.values()].find((c) => !c.own && !but.has(c.id) && !this.fits(c, t) && !this.busy(c.id, t))?.id ?? null; }
    /** Waiting: free as long as it said, then each step that was started, nothing hidden. */
    static wait(landed, out, free_min, step_price) { const free_until = landed + free_min * 60, over = Math.max(0, out - free_until); return { free_until, pays: xfUp(over / 60, XF.wait_step_min) * step_price }; }
    /** When to leave for the airport, and why: each part is named. */
    leave(from, airport, closes, bags, traffic_bp = XF.traffic_bp) { const w = this.way(from, airport); if (!w)
        return null; const drive = xfUp(w.s, 60), parts = [{ what: "drive", min: drive }, { what: "traffic", min: xfUp(drive * traffic_bp, 10000) }, { what: "margin", min: XF.margin_min }, ...(bags ? [{ what: "bags", min: XF.bag_drop_min }] : [])]; return { at: closes - parts.reduce((n, p) => n + p.min, 0) * 60, parts }; }
    /** The car cannot go on. A second one that is still in time, or the next flight is prepared for the guest's yes. */
    broken(id, where, closes, next) { const t = this.trips.get(id), l = [...this.cars.values()].filter((c) => !c.own && c.id !== t.car && !this.fits(c, t)).map((c) => { const a = this.way(c.at, where), b = this.way(where, t.to); return a && b ? { car: c.id, at_airport: Math.max(this.now(), c.free_at) + a.s + b.s } : null; }).filter((x) => x !== null).sort((x, y) => x.at_airport - y.at_airport)[0]; if (l && l.at_airport <= closes) {
        t.car = l.car;
        return { how: "car", ...l };
    } const f = next(); return f ? { how: "flight", ...f } : { how: "none" }; }
    /** The road is closed: every transfer of that time is worked out again, and leaves earlier where it must. */
    again(list, way) { const old = this.way; this.way = way; const out = list.map((x) => { const t = this.trips.get(x.id), l = this.leave(t.from, t.to, x.closes, t.bags > 0); if (!l || l.at < this.now())
        return { id: x.id, leave: l?.at ?? 0, ok: false }; t.at = Math.min(t.at, l.at); if (this.busy(t.car, t))
        t.car = this.other(t) ?? t.car; return { id: x.id, leave: t.at, ok: !this.busy(t.car, t) }; }); this.way = old; return out; }
    // ---- the right driver and the right guest
    /** Both sides prove it: the driver shows the guest's code, and the guest's own phone or paper says the driver's name and plate. */
    proves(id, car, code) { const t = this.trips.get(id); return !!t && t.car === car && t.code === code; }
    /** What stands on the sign: initials and a number, never a full name in a hall and never the code. Two guests never have the same sign. */
    sign(id, name) { const t = this.trips.get(id); return `${name.split(/\s+/).map((x) => [...x][0] ?? "").join("")} ${t.id.slice(1)}`; }
    /** All that is needed without data or local money: it is on the phone since the booking, and on paper. */
    card(id, point) { const t = this.trips.get(id), c = this.cars.get(t.car); return { point, code: t.code, car: c.id, driver: c.driver, paid: t.paid, at: t.at }; }
    /** Over a border by land: papers of the driver, the car and the guest, checked before the day. */
    border(id, guest) { const c = this.cars.get(this.trips.get(id).car); return [...XF.border_papers.driver.filter((p) => !c.papers.driver.includes(p)).map((p) => `driver:${p}`), ...XF.border_papers.car.filter((p) => !c.papers.car.includes(p)).map((p) => `car:${p}`), ...XF.border_papers.guest.filter((p) => !guest.includes(p)).map((p) => `guest:${p}`)]; }
    /** The guest is at one terminal, the driver at another: one of them moves, the one who is there first. No number is shared; they speak inside LynkChat. */
    join(driver_at, guest_at, walk) { const d = this.way(driver_at, guest_at), g = walk(guest_at, driver_at); if (!d && !g)
        return null; const who = !g || (d && d.s <= g.s) ? "driver" : "guest", s = who === "driver" ? d.s : g.s; return { who, to: who === "driver" ? guest_at : driver_at, s, in_time: s <= XF.meet_min * 60 }; }
    // ---- an airport closed by snow: three rules and no others
    snow(opens, wait_most) { return [...this.trips.values()].filter((t) => ["waiting", "on_way", "planned"].includes(t.state) && t.at < opens).map((t) => { if (t.state === "waiting") {
        t.state = "off";
        return { id: t.id, rule: "waiting", at: null, driver_gets: wait_most, guest_back: t.price - wait_most };
    } if (t.state === "on_way") {
        t.state = "off";
        const half = bkShare(t.price, 5000);
        return { id: t.id, rule: "on_way", at: null, driver_gets: half, guest_back: t.price - half };
    } t.at += opens - this.now(); return { id: t.id, rule: "planned", at: t.at, driver_gets: 0, guest_back: 0 }; }); }
    /** An empty way back at a lower price. It leaves only when the first guest is out, and never makes the next one wait. */
    emptyBack(id, price) { const t = this.trips.get(id), [, end] = this.span(t), next = [...this.trips.values()].filter((o) => o.car === t.car && o.id !== t.id && o.at >= end && o.state === "planned").sort((a, b) => a.at - b.at)[0], home = this.way(t.to, t.from), until = next ? next.at - home.s - (this.way(t.from, next.from)?.s ?? 0) : end + 3600; return until < end ? null : { from: t.to, to: t.from, from_t: end, until, price }; }
}
// ---- many guests
/** Guests of many flights into vehicles: together by hotel, nobody waits longer than the promise, and a vehicle that comes back goes again. */
export function xfGroups(cars, guests, airport, promise_s, way, stops_most = 2) {
    const free = cars.map((c) => ({ ...c, at: -Infinity })), runs = [], late = [];
    let left = [...guests].sort((a, b) => a.ready - b.ready || (a.hotel < b.hotel ? -1 : 1)), longest = 0;
    while (left.length) {
        const first = left[0], c = [...free].sort((a, b) => Math.max(a.at, first.ready) - Math.max(b.at, first.ready) || b.seats - a.seats)[0], until = Math.max(c.at, first.ready + promise_s), take = [], hotels = [];
        let room = c.seats;
        const near = (h) => way(first.hotel, h)?.s ?? Infinity;
        for (const g of [...left].filter((x) => x.ready <= until).sort((a, b) => near(a.hotel) - near(b.hotel) || a.ready - b.ready)) {
            const n = g.people ?? 1;
            if (n > room || (!hotels.includes(g.hotel) && hotels.length >= stops_most))
                continue;
            if (!hotels.includes(g.hotel))
                hotels.push(g.hotel);
            take.push(g);
            room -= n;
            if (!room)
                break;
        }
        if (!take.includes(first)) {
            late.push(first.who);
            left = left.slice(1);
            continue;
        }
        const leaves = Math.max(c.at, ...take.map((g) => g.ready));
        let t = leaves, at = airport;
        for (const h of hotels) {
            t += way(at, h).s;
            at = h;
        }
        c.at = t + way(at, airport).s;
        for (const g of take) {
            const w = leaves - g.ready;
            longest = Math.max(longest, w);
            if (w > promise_s)
                late.push(g.who);
        }
        runs.push({ car: c.id, guests: take.map((g) => g.who), leaves, stops: hotels });
        left = left.filter((g) => !take.includes(g));
    }
    return { runs, late, longest };
}
/** A congress's list changes every hour: what is new, what moved, who is gone. Each guest keeps one page. */
export function xfList(old, rows) { const now = new Map(), twice = []; for (const r of rows) {
    if (now.has(r.key))
        twice.push(r.key);
    now.set(r.key, r.text);
} return { now, added: [...now.keys()].filter((k) => !old.has(k)), changed: [...now].filter(([k, v]) => old.has(k) && old.get(k) !== v).map(([k]) => k), gone: [...old.keys()].filter((k) => !now.has(k)), twice }; }
/** More people than seats in a free shuttle: whose flight goes first has the place, then who asked first. The rest get something real. */
export function xfShuttle(seats, l, next) { const s = [...l].sort((a, b) => a.closes - b.closes || a.asked - b.asked); return { on: s.slice(0, seats).map((x) => x.who), other: s.slice(seats).map((x) => ({ who: x.who, way: next(x.who, x.closes) })) }; }
/** One digit wrong: the city and the hour do not fit, and the one that does is offered, never put in by itself. */
export function xfFlight(typed, from, lands, known) { const fits = (f) => f.from === from && Math.abs(f.lands - lands) <= 7200, same = known.find((f) => f.no === typed); if (same && fits(same))
    return { ok: true, mean: [] }; const off = (a, b) => (a.length === b.length ? [...a].filter((c, i) => c !== b[i]).length : 9); return { ok: false, mean: known.filter((f) => fits(f) && off(f.no, typed) === 1).map((f) => f.no) }; }
/** Just after midnight: the date and the night it belongs to, so that everybody means the same. */
export function xfNight(t, zone) { const m = bkMinute(t, zone), date = bkDate(t, zone); return { date, time: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, night: m < 300 ? [bkDay(date, -1), date] : null }; }
/** The flight is cancelled: every mix of keeping, moving and cancelling, the smallest loss first. */
export function xfLoss(parts, fly_again) { let all = [{ lose: 0, plan: [] }]; for (const p of parts)
    all = all.flatMap((x) => p.ways.filter((w) => w.needs_new_flight === fly_again || !w.needs_new_flight).map((w) => ({ lose: x.lose + w.lose, plan: [...x.plan, { what: p.what, do: w.do }] }))); return all.sort((a, b) => a.lose - b.lose); }
/** A chain to one lodge. When one part cannot go, the whole chain is made again from there, and says so when it cannot reach. */
export function xfChain(ways, at, to, t, off, change_s = 1800) { let best = null; const go = (p, now, ids, seen) => { if (best && now >= best.t)
    return; if (p === to) {
    best = { ids, t: now };
    return;
} for (const w of ways)
    if (w.from === p && !off.has(w.id) && !seen.has(w.to) && w.leaves >= now + (ids.length ? change_s : 0))
        go(w.to, w.leaves + w.s, [...ids, w.id], new Set([...seen, w.to])); }; go(at, t, [], new Set([at])); return best?.ids ?? null; }
/** The rota set by law. Whoever's turn it is gets the ride; who refuses goes to the end, and it is written down. */
export class XfRota {
    q;
    log = [];
    constructor(q) {
        this.q = q;
    }
    next(ride, says) { for (let i = this.q.length; i > 0; i--) {
        const c = this.q.shift();
        this.q.push(c);
        const yes = says(c);
        this.log.push({ ride, company: c, what: yes ? "took" : "refused" });
        if (yes)
            return c;
    } return null; }
    order() { return this.q; }
}
/** A price by zone. On the line between two the lower one counts, every time the same. */
export const xfZone = (at, zones) => zones.filter((z) => at >= z.from && at <= z.to).map((z) => z.price).sort((a, b) => a - b)[0] ?? null;
/** A guest who needs care: the vehicle, the person and the paper, all three, or no early. */
export const xfCare = (have, day) => CABS.transfer.medical.filter((k) => (have.get(k) ?? "") < day);
/** Workers for many farms with one contact person: who came, who did not, and a list that is signed once for each farm. */
export function xfWorkers(list, seen) { const m = new Map(); for (const x of list) {
    const f = m.get(x.farm) ?? { came: [], missing: [], signed: "" };
    (seen.has(x.who) ? f.came : f.missing).push(x.who);
    m.set(x.farm, f);
} return m; }
/** One ride charged to three: the one who booked it to their name pays, the others get everything back. */
export const xfPays = (right, charged) => { const keeps = charged.find((c) => c.who === right) ?? null; return { keeps, back: charged.filter((c) => c !== keeps) }; };
/** A transfer on a room bill: the hotel's part, the driver's and the commission add up to the bill in its own currency, to the last unit. */
export function xfSplit(total, hotel_bp, found) { const commission = bkShare(total, found ? CABS.commission.transport_bps : CABS.commission.own_customers_bps), hotel = bkShare(total, hotel_bp); return { hotel, commission, driver: total - hotel - commission }; }
/** A passport left in the car: the quickest way it can be back before the gate closes, or the truth that none is. */
export function xfPassport(ways, now, gate) { const w = [...ways].sort((a, b) => a.s - b.s)[0]; return w && now + w.s <= gate ? { who: w.who, at: now + w.s } : null; }
/** Flight times: the live one while it is fresh, then the last known one with its age, and the driver is there a little earlier in case the flight made up time. */
export function xfTime(live, plan, now) { if (!live)
    return { lands: plan, be_there: plan, from: "plan", age_min: 0 }; const age_min = Math.floor((now - live.seen) / 60), old = age_min > XF.old_data_min; return { lands: live.lands, be_there: live.lands - (old ? XF.old_data_min * 60 : 0), from: old ? "old" : "live", age_min }; }
/** A year of transfers, each counted once. */
export class XfYear {
    n = 0;
    on_time = 0;
    wait_min = 0;
    complaints = 0;
    paid = 0;
    commission = 0;
    drivers = 0;
    row(price, late_min, wait, complaint, found) { const c = bkShare(price, found ? CABS.commission.transport_bps : CABS.commission.own_customers_bps); this.n++; if (late_min <= 5)
        this.on_time++; this.wait_min += wait; if (complaint)
        this.complaints++; this.paid += price; this.commission += c; this.drivers += price - c; }
    report() { return { on_time_bp: Math.floor((this.on_time * 10000) / this.n), wait_avg_s: Math.floor((this.wait_min * 60) / this.n), complaints_per_10000: Math.floor((this.complaints * 10000) / this.n), agrees: this.paid === this.commission + this.drivers }; }
}
