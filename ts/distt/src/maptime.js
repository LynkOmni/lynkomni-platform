/** LynkMap learns from finished trips how long a way really takes (MAP 45, 46 and 58): by the hour and by the kind of day at the place (a
 *  working day, the weekend, a public holiday, a market day), so it can say the best time to leave; and how long people usually wait at a
 *  border, a port, an airport or a weighbridge. Nothing is said from too few trips, and a wait only from enough different vehicles.
 *  A person's own trips are kept only after they asked for it, only on their device. Everything said is "usually", never a promise.
 *  Rules: catalog/map.v1.json times. Words: web/map (mp_w_). */
import { MAP_REG } from "./map.generated.js";
const MT_R = MAP_REG.times, MT_DAY_MIN = 1440;
const mtMiddle = (x) => { const s = [...x].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : Math.round((s[n / 2 - 1] + s[n / 2]) / 2); };
/** The same way for everybody who starts and ends near the same places, by the same way of travelling. */
export function mtWay(from, to, mode) { const c = (p) => `${Math.round(p[0] / MT_R.near_udeg)},${Math.round(p[1] / MT_R.near_udeg)}`; return `${c(from)}>${c(to)}/${mode}`; }
/** The kind of day at a place; what the person knows (a market day) comes first. weekday: 1 is Monday. */
export function mtDay(x) { return x.market ? "market" : x.holiday ? "holiday" : x.weekend.includes(x.weekday) ? "weekend" : "work"; }
export class LiveTimes {
    trips = [];
    waits = [];
    /** Trips that cannot be true (no time at all, or far too long) are not kept: a person who stopped for lunch teaches nothing about the road. */
    finished(x) {
        if (!(x.planned_s > 0) || !(x.took_s > 0))
            return false;
        const bp = Math.round((x.took_s * 10_000) / x.planned_s);
        if (bp < MT_R.least_bp || bp > MT_R.most_bp)
            return false;
        this.trips.push({ way: x.way, min: ((x.min % MT_DAY_MIN) + MT_DAY_MIN) % MT_DAY_MIN, day: x.day, bp });
        if (this.trips.length > MT_R.keep)
            this.trips.shift();
        return true;
    }
    /** How many finished trips there are on this way on days of this kind. */
    count(way, day) { return this.trips.filter((t) => t.way === way && t.day === day).length; }
    /** Around this minute on a day of this kind; null when too few trips know it. */
    usual(way, day, min) {
        const m = ((min % MT_DAY_MIN) + MT_DAY_MIN) % MT_DAY_MIN, near = this.trips.filter((t) => { const d = Math.abs(t.min - m); return t.way === way && t.day === day && Math.min(d, MT_DAY_MIN - d) <= MT_R.band_min; });
        return near.length >= MT_R.min_trips ? { bp: mtMiddle(near.map((t) => t.bp)), trips: near.length } : null;
    }
    /** The quietest time to leave from now on, today and at most some hours ahead. best is null when leaving now is as good, or when not known. */
    best(way, day, now_min, planned_s) {
        const s = (u) => Math.round((planned_s * u.bp) / 10_000), u = this.usual(way, day, now_min), now = u && { s: s(u), trips: u.trips };
        let best = null;
        const first = MT_R.step_min - (now_min % MT_R.step_min);
        for (let d = first; d <= MT_R.ahead_min && now_min + d < MT_DAY_MIN; d += MT_R.step_min) {
            const x = this.usual(way, day, now_min + d);
            if (x && (!best || s(x) < best.s))
                best = { in_min: d, s: s(x), trips: x.trips };
        }
        if (best && now && (now.s - best.s < MT_R.worth_s || best.s * 10_000 > now.s * (10_000 - MT_R.worth_bp)))
            best = null;
        return { now, best };
    }
    waited(x) { if (!(x.s >= 0) || x.s > MT_R.wait_max_s)
        return false; this.waits.push(x); if (this.waits.length > MT_R.keep)
        this.waits.shift(); return true; }
    /** The usual wait at a place now: only from enough different vehicles in the last day, each counted once with its newest wait. */
    wait(place, now) {
        const by = new Map();
        for (const w of this.waits)
            if (w.place === place && w.t <= now && now - w.t < MT_R.wait_window_s && (by.get(w.vehicle)?.t ?? -1) <= w.t)
                by.set(w.vehicle, w);
        return by.size >= MT_R.min_vehicles ? { s: mtMiddle([...by.values()].map((w) => w.s)), vehicles: by.size } : null;
    }
    forget() { this.trips = []; }
}
