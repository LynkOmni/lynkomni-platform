/** LynkMotion's working engine (section 7B; LOCATION UPDATE, master blueprint section 91; rules in catalog/motion.v1.json, read
 *  through ts/src/motion.generated.ts, on the shared location core ts/src/location.ts). Units, who has them, trips and mileage,
 *  servicing, documents, checks before a trip, fuel or charging, and costs, on LynkMotion alone. It brings in no other service:
 *  mileage claims, repair bills and customers' arrival times are read by other services through its frozen copies. Whole numbers
 *  only: metres, seconds, millilitres or watt-hours, and whole minor units of money. Times are UTC seconds, days are YYYY-MM-DD. */
import { MOTION } from "./motion.generated.js";
import { locDistanceM, locTrips } from "./location.js";
const MOT = MOTION;
const wholeUp = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const moDay = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const moDayNo = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
const moDayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && moDay(moDayNo(d) * 86_400) === d;
/** a x b / c, rounded half up, exact for any whole numbers. */
const moShare = (a, b, c) => Number((2n * BigInt(a) * BigInt(b) + BigInt(c)) / (2n * BigInt(c)));
const moCopy = (x) => JSON.parse(JSON.stringify(x));
const moNo = (why) => ({ ok: false, why });
export class LiveMotion {
    people;
    now;
    units = [];
    trips = [];
    plans = [];
    docs = [];
    checks = [];
    fills = [];
    costs = [];
    spans = [];
    n = 0;
    constructor(people, now) {
        this.people = people;
        this.now = now;
    }
    id(p) { return `${p}${++this.n}`; }
    may(who, what) { const r = this.people.find((p) => p.id === who)?.role; return !!r && MOT.roles[what].includes(r); }
    unit(id) { return this.units.find((u) => u.id === id); }
    // ---- units and who has them
    addUnit(u) {
        if (!this.may(u.by, "manage"))
            return moNo("not_allowed");
        if (!u.name.trim())
            return moNo("name_missing");
        if (this.units.some((x) => x.name.trim().toLowerCase() === u.name.trim().toLowerCase()))
            return moNo("name_taken");
        if (!wholeUp(u.reading_m ?? 0) || !wholeUp(u.tank ?? 0))
            return moNo("not_whole");
        const id = this.id("u");
        this.units.push({ id, name: u.name.trim(), kind: u.kind, energy: u.energy ?? "liquid", tank: u.tank ?? 0, reading_m: u.reading_m ?? 0, reading_t: this.now(), by: u.by });
        return { ok: true, id };
    }
    /** A unit's measures for routes; one left out is simply not known. */
    setSize(unit, size, by) {
        const u = this.unit(unit), v = Object.values(size).filter((x) => x !== undefined);
        if (!u)
            return moNo("no_unit");
        if (!this.may(by, "manage"))
            return moNo("not_allowed");
        if (!v.length || !v.every((x) => wholeUp(x) && x > 0))
            return moNo("size");
        u.size = { ...size };
        return { ok: true };
    }
    /** The distance on the clock: the last reading and every trip that ended since. */
    odometer(unit, at = this.now()) {
        const u = this.unit(unit);
        if (!u)
            return 0;
        // A trip under way when the reading was taken counts only for its part after it.
        return u.reading_m + this.trips.filter((t) => t.unit === unit && t.end > u.reading_t && t.end <= at)
            .reduce((s, t) => s + (t.start >= u.reading_t ? t.distance_m : moShare(t.distance_m, t.end - u.reading_t, t.duration_s)), 0);
    }
    /** A reading taken from the vehicle itself. It never goes back; the difference from the trips is given, never hidden. */
    setReading(unit, metres, by) {
        const u = this.unit(unit);
        if (!u)
            return moNo("no_unit");
        if (!this.may(by, "record"))
            return moNo("not_allowed");
        if (!wholeUp(metres))
            return moNo("not_whole");
        if (metres < u.reading_m)
            return moNo("goes_back");
        const differs_m = metres - this.odometer(unit);
        u.reading_m = metres;
        u.reading_t = this.now();
        return { ok: true, differs_m };
    }
    driverAt(unit, t) {
        return this.spans.find((s) => s.unit === unit && s.from <= t && (s.to === null || s.to > t))?.driver ?? null;
    }
    /** What stands in the way of giving a unit to a driver: unsafe faults always; expired documents unless a manager gives a reason. */
    blocks(unit, driver) {
        const today = moDay(this.now());
        return {
            unsafe: this.checks.filter((c) => c.unit === unit).flatMap((c) => c.faults.filter((f) => f.fault === "unsafe" && !f.cleared_by).map((f) => f.item)),
            expired: this.docs.filter((d) => (d.of === unit || d.of === driver) && d.ends < today && !this.docs.some((n) => n.of === d.of && n.kind === d.kind && n.ends >= today)).map((d) => d.kind),
        };
    }
    give(unit, driver, by, reason = "") {
        if (!this.may(by, "manage"))
            return moNo("not_allowed");
        if (!this.unit(unit))
            return moNo("no_unit");
        if (!this.people.some((p) => p.id === driver))
            return moNo("no_person");
        if (this.driverAt(unit, this.now()))
            return moNo("already_given");
        const blocks = this.blocks(unit, driver);
        if (blocks.unsafe.length)
            return { ok: false, why: "unsafe", blocks };
        if (blocks.expired.length && !reason.trim())
            return { ok: false, why: "expired_needs_reason", blocks };
        this.spans.push({ unit, driver, from: this.now(), to: null, reason: reason.trim() });
        return { ok: true };
    }
    takeBack(unit, by) {
        const s = this.spans.find((x) => x.unit === unit && x.to === null);
        if (!s)
            return moNo("not_given");
        if (!this.may(by, "manage") && by !== s.driver)
            return moNo("not_allowed");
        s.to = this.now();
        return { ok: true };
    }
    // ---- trips and mileage
    /** Works the trips of one stretch of positions out again. A new trip takes the place of those it overlaps and keeps their
     *  purpose when they agree; a claimed trip never changes, and the difference is kept beside it. */
    readTrips(unit, kept) {
        const u = this.unit(unit);
        if (!u)
            return moNo("no_unit");
        let added = 0, changed = 0;
        const firstSeen = kept.find((x) => x.state === "ok")?.t ?? 0;
        for (const t of locTrips(kept, u.kind)) {
            if (t.open)
                continue;
            // Positions that begin in the middle of a trip already known are only its tail: the whole trip stays.
            if (t.start === firstSeen && this.trips.some((x) => x.unit === unit && x.start < t.start && x.end >= t.end))
                continue;
            const over = this.trips.filter((x) => x.unit === unit && x.start < t.end && t.start < x.end);
            const claimed = over.filter((x) => x.claimed);
            if (claimed.length) {
                const diff = t.distance_m - over.reduce((s, x) => s + x.distance_m, 0);
                if (claimed[0].differs_m !== diff) {
                    claimed[0].differs_m = diff;
                    changed++;
                }
                continue;
            }
            if (over.length === 1 && over[0].start === t.start && over[0].end === t.end && over[0].distance_m === t.distance_m)
                continue;
            const purposes = new Set(over.map((x) => x.purpose));
            this.trips = this.trips.filter((x) => !over.includes(x));
            this.trips.push({ ...t, id: over[0]?.id ?? this.id("t"), unit, driver: this.driverAt(unit, t.start), purpose: purposes.size === 1 ? [...purposes][0] : null, claimed: null, differs_m: 0 });
            if (over.length)
                changed++;
            else
                added++;
        }
        this.trips.sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1));
        return { ok: true, added, changed };
    }
    /** What a trip was for: said by its driver or a manager, never guessed. */
    setPurpose(trip, purpose, by) {
        const t = this.trips.find((x) => x.id === trip);
        if (!t)
            return moNo("no_trip");
        if (t.claimed)
            return moNo("claimed");
        if (by !== t.driver && !this.may(by, "manage"))
            return moNo("not_allowed");
        if (!MOT.trips.purposes.includes(purpose))
            return moNo("purpose");
        t.purpose = purpose;
        return { ok: true };
    }
    mileage(f) {
        const out = { business: 0, private: 0, unsaid: 0, trips: 0 };
        for (const t of this.trips) {
            if (t.start < f.from || t.start >= f.to || (f.unit && t.unit !== f.unit) || (f.driver && t.driver !== f.driver))
                continue;
            out[t.purpose ?? "unsaid"] += t.distance_m;
            out.trips++;
        }
        return out;
    }
    /** A driver's business trips for an expense claim, each claimed once. LynkAcc prices them by the organisation's own policy. */
    claim(driver, from, to, by, ref) {
        if (by !== driver)
            return moNo("not_allowed");
        if (!ref.trim())
            return moNo("ref_missing");
        const mine = this.trips.filter((t) => t.driver === driver && t.purpose === "business" && !t.claimed && t.start >= from && t.start < to);
        if (!mine.length)
            return moNo("nothing_to_claim");
        for (const t of mine)
            t.claimed = ref.trim();
        return { ok: true, metres: mine.reduce((s, t) => s + t.distance_m, 0), trips: mine.map((t) => t.id) };
    }
    /** Seconds on the road out of the seconds asked about, in basis points, and the days it never moved. */
    use(unit, from, to) {
        const inside = this.trips.filter((t) => t.unit === unit && t.start < to && t.end > from);
        const driven_s = inside.reduce((s, t) => s + Math.min(t.end, to) - Math.max(t.start, from), 0);
        const moved = new Set();
        for (const t of inside)
            for (let d = moDayNo(moDay(Math.max(t.start, from))); d <= moDayNo(moDay(Math.min(t.end, to) - 1)); d++)
                moved.add(String(d));
        const days = to > from ? moDayNo(moDay(to - 1)) - moDayNo(moDay(from)) + 1 : 0;
        return { driven_s, used_bp: to > from ? moShare(driven_s, 10_000, to - from) : 0, still_days: days - moved.size };
    }
    // ---- servicing
    engineSeconds(unit) { return this.trips.filter((t) => t.unit === unit).reduce((s, t) => s + t.duration_s, 0); }
    addPlan(p) {
        if (!this.may(p.by, "manage"))
            return moNo("not_allowed");
        if (!this.unit(p.unit))
            return moNo("no_unit");
        if (!p.name.trim())
            return moNo("name_missing");
        const given = [p.metres, p.engine_seconds, p.days].filter((x) => x !== undefined);
        if (!given.length)
            return moNo("interval_missing");
        if (!given.every((x) => wholeUp(x) && x > 0))
            return moNo("not_whole");
        const id = this.id("s");
        this.plans.push({ id, unit: p.unit, name: p.name.trim(), metres: p.metres ?? null, engine_seconds: p.engine_seconds ?? null, days: p.days ?? null, last_m: this.odometer(p.unit), last_s: this.engineSeconds(p.unit), last_day: moDay(this.now()) });
        return { ok: true, id };
    }
    /** Every service with what is left of it, the most pressing first. */
    due(unit) {
        const S = MOT.service, today = moDayNo(moDay(this.now()));
        const rank = { due: 0, soon: 1, ok: 2 };
        return this.plans.filter((p) => !unit || p.unit === unit).map((p) => {
            const left_m = p.metres === null ? null : p.last_m + p.metres - this.odometer(p.unit);
            const left_s = p.engine_seconds === null ? null : p.last_s + p.engine_seconds - this.engineSeconds(p.unit);
            const left_days = p.days === null ? null : moDayNo(p.last_day) + p.days - today;
            const part = (left, all) => left === null || all === null ? "ok" : left <= 0 ? "due" : left * 10_000 <= all * S.soon_bp ? "soon" : "ok";
            const byDay = left_days === null ? "ok" : left_days <= 0 ? "due" : left_days <= S.soon_days ? "soon" : "ok";
            const state = [part(left_m, p.metres), part(left_s, p.engine_seconds), byDay].reduce((a, b) => (rank[b] < rank[a] ? b : a));
            return { plan: p.id, unit: p.unit, name: p.name, state, left_m, left_s, left_days };
        }).sort((a, b) => rank[a.state] - rank[b.state] || (a.plan < b.plan ? -1 : 1));
    }
    serviced(plan, by, cost) {
        const p = this.plans.find((x) => x.id === plan);
        if (!p)
            return moNo("no_plan");
        if (!this.may(by, "manage"))
            return moNo("not_allowed");
        if (cost) {
            const r = this.addCost({ unit: p.unit, day: moDay(this.now()), kind: "service", ...cost, by });
            if (!r.ok)
                return r;
        }
        p.last_m = this.odometer(p.unit);
        p.last_s = this.engineSeconds(p.unit);
        p.last_day = moDay(this.now());
        return { ok: true };
    }
    // ---- documents
    addDoc(d) {
        if (!this.may(d.by, "manage"))
            return moNo("not_allowed");
        if (!this.unit(d.of) && !this.people.some((p) => p.id === d.of))
            return moNo("no_unit");
        if (!moDayOk(d.ends))
            return moNo("day");
        const id = this.id("d");
        this.docs.push({ id, of: d.of, kind: d.kind, ends: d.ends, told: [] });
        return { ok: true, id };
    }
    /** The reminders to give today. Each is given once; after days offline only the nearest one is, never a pile. */
    remind() {
        const today = moDayNo(moDay(this.now())), out = [];
        for (const d of this.docs) {
            if (this.docs.some((n) => n !== d && n.of === d.of && n.kind === d.kind && n.ends > d.ends))
                continue;
            const left = moDayNo(d.ends) - today, reached = MOT.documents.remind_days.filter((r) => left <= r);
            if (left < 0 || !reached.length || reached.every((r) => d.told.includes(r)))
                continue;
            d.told = [...reached];
            out.push({ doc: d.id, of: d.of, kind: d.kind, left_days: left });
        }
        return out;
    }
    // ---- checks before a trip
    check(unit, by, faults) {
        if (!this.unit(unit))
            return moNo("no_unit");
        if (!this.may(by, "record"))
            return moNo("not_allowed");
        if (faults.some((f) => !f.note.trim()))
            return moNo("note_missing");
        const id = this.id("c");
        this.checks.push({ id, unit, by, t: this.now(), faults: faults.map((f) => ({ ...f, note: f.note.trim(), fixed_by: null, cleared_by: null })) });
        return { ok: true, id };
    }
    fixed(check, item, by) {
        const c = this.checks.find((x) => x.id === check), f = c?.faults.find((x) => x.item === item);
        if (!c || !f)
            return moNo("no_fault");
        if (!this.may(by, "record"))
            return moNo("not_allowed");
        if (by === c.by)
            return moNo("same_person");
        f.fixed_by = by;
        return { ok: true };
    }
    clear(check, item, by) {
        const c = this.checks.find((x) => x.id === check), f = c?.faults.find((x) => x.item === item);
        if (!c || !f)
            return moNo("no_fault");
        if (!this.may(by, "manage"))
            return moNo("not_allowed");
        if (!f.fixed_by)
            return moNo("not_fixed");
        if (by === c.by)
            return moNo("same_person");
        f.cleared_by = by;
        return { ok: true };
    }
    // ---- fuel, charging and costs
    /** A fill or a charge. An odd one is kept and marked Please check, with why; it is never refused and never an accusation. */
    addFill(x) {
        const u = this.unit(x.unit), F = MOT.fuel;
        if (!u)
            return moNo("no_unit");
        if (!this.may(x.by, "record"))
            return moNo("not_allowed");
        if (!wholeUp(x.amount) || x.amount === 0 || !wholeUp(x.cost))
            return moNo("not_whole");
        if (!/^[A-Z]{3}$/.test(x.currency))
            return moNo("currency");
        const t = this.now(), odometer_m = this.odometer(x.unit), before = this.fills.filter((f) => f.unit === x.unit);
        const check = [];
        if (u.tank && x.amount > u.tank)
            check.push("over_tank");
        if (x.place && x.unit_place && locDistanceM(x.place, x.unit_place) > F.far_m)
            check.push("far_from_unit");
        let per_100km = null;
        const lastFull = before.map((f) => f.full).lastIndexOf(true);
        if (x.full && lastFull >= 0) {
            const metres = odometer_m - before[lastFull].odometer_m;
            const used = before.slice(lastFull + 1).reduce((s, f) => s + f.amount, 0) + x.amount;
            if (metres > 0)
                per_100km = moShare(used, 100_000, metres);
            const past = before.filter((f) => f.per_100km !== null && !f.check.includes("high_use")).map((f) => f.per_100km);
            if (per_100km !== null && past.length >= F.min_history && per_100km * past.length * 10_000 > past.reduce((s, n) => s + n, 0) * F.high_use_bp)
                check.push("high_use");
        }
        const id = this.id("f");
        this.fills.push({ id, unit: x.unit, t, amount: x.amount, cost: x.cost, currency: x.currency, full: x.full, by: x.by, odometer_m, check, per_100km });
        this.costs.push({ id: this.id("k"), unit: x.unit, day: moDay(t), kind: "fuel", amount: x.cost, currency: x.currency, ref: x.ref?.trim() || id, by: x.by });
        return { ok: true, id, check: [...check], per_100km };
    }
    addCost(c) {
        if (!this.may(c.by, "manage"))
            return moNo("not_allowed");
        if (!this.unit(c.unit))
            return moNo("no_unit");
        if (!wholeUp(c.amount) || c.amount === 0)
            return moNo("not_whole");
        if (!moDayOk(c.day))
            return moNo("day");
        if (!/^[A-Z]{3}$/.test(c.currency))
            return moNo("currency");
        if (!c.ref.trim())
            return moNo("ref_missing");
        if (this.costs.some((x) => x.unit === c.unit && x.kind === c.kind && x.ref === c.ref.trim()))
            return moNo("already_there");
        const id = this.id("k");
        this.costs.push({ id, unit: c.unit, day: c.day, kind: c.kind, amount: c.amount, currency: c.currency, ref: c.ref.trim(), by: c.by });
        return { ok: true, id };
    }
    /** What a unit cost between two days, each currency apart, and the cost of a kilometre in it (null without distance). */
    costOf(unit, from, to, by) {
        if (!this.may(by, "read_costs"))
            return null;
        const a = moDayNo(from) * 86_400, m = this.mileage({ unit, from: a, to: (moDayNo(to) + 1) * 86_400 }), metres = m.business + m.private + m.unsaid;
        const out = new Map();
        for (const c of this.costs) {
            if (c.unit !== unit || c.day < from || c.day > to)
                continue;
            const r = out.get(c.currency) ?? { currency: c.currency, total: 0, kinds: {}, per_km: null };
            r.total += c.amount;
            r.kinds[c.kind] = (r.kinds[c.kind] ?? 0) + c.amount;
            out.set(c.currency, r);
        }
        return [...out.values()].map((r) => ({ ...r, per_km: metres ? moShare(r.total, 1000, metres) : null })).sort((x, y) => (x.currency < y.currency ? -1 : 1));
    }
    /** The frozen copy other services read: never a position, a name or a cost. */
    statusFor(unit) {
        if (!this.unit(unit))
            return null;
        const t = this.trips.filter((x) => x.unit === unit).at(-1);
        return Object.freeze(moCopy({ unit, given: this.driverAt(unit, this.now()) !== null, last_trip_end: t?.end ?? null, service: this.due(unit)[0]?.state ?? "ok", unsafe: this.blocks(unit, "").unsafe.length > 0 }));
    }
}
