/** LynkMotion Air's working engine (section 7B; LOCATION UPDATE, master blueprint section 91; rules in catalog/flights.v1.json, read
 *  through ts/src/flights.generated.ts, on the shared location core ts/src/location.ts). Aircraft and drones, flight plans with a
 *  deadline the cloud watches, overdue flights, logs and hours, inspections, defects and their release, pilots' logbooks, duty
 *  times, drone zones, arrival times and sharing one flight, on LynkMotion alone. It is advisory: it never navigates, never files a
 *  plan with an authority and never says that a flight is allowed or safe. Papers and costs stay with LiveMotion. Whole numbers
 *  only: metres, seconds, landings. Times are UTC seconds, days are YYYY-MM-DD. */
import { FLIGHTS } from "./flights.generated.js";
import { locInZone, locLonDiff, locOffLineMm, locZoneProblems } from "./location.js";
const AV = FLIGHTS;
const avWhole = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const avNo = (why) => ({ ok: false, why });
const avDay = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const avDayNo = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
const avDayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && avDay(avDayNo(d) * 86_400) === d;
/** Whether two straight pieces of line touch or cross, worked in whole micro-degrees around the first point. */
function avCross(a, b, c, d) {
    const at = (p) => [BigInt(locLonDiff(a[1], p[1])), BigInt(p[0] - a[0])];
    const [A, B, C, D] = [at(a), at(b), at(c), at(d)];
    const side = (p, q, r) => { const x = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return x > 0n ? 1 : x < 0n ? -1 : 0; };
    const [s1, s2, s3, s4] = [side(A, B, C), side(A, B, D), side(C, D, A), side(C, D, B)];
    return s1 !== s2 && s3 !== s4;
}
/** Whether a drone's way, with a margin on both sides, touches a zone. */
export function avTouches(way, margin_m, z) {
    const line = way.length === 1 ? [way[0], way[0]] : way, near = margin_m * 1000;
    if (z.shape === "circle")
        return locOffLineMm([z.lat, z.lon], line) <= near + z.radius_m * 1000;
    const ring = z.shape === "polygon" ? [...z.points, z.points[0]] : [...z.points], reach = near + (z.shape === "corridor" ? z.width_m * 500 : 0);
    if (line.some((p) => locInZone(p, z) || locOffLineMm(p, ring) <= reach) || ring.some((p) => locOffLineMm(p, line) <= reach))
        return true;
    return line.some((p, i) => i > 0 && ring.some((q, k) => k > 0 && avCross(line[i - 1], p, ring[k - 1], q)));
}
export class LiveAir {
    people;
    now;
    crafts = [];
    flights = [];
    logs = [];
    inspections = [];
    signed = [];
    defects = [];
    certificates = [];
    duties = [];
    dutyRule = null;
    zones = null;
    shares = [];
    forecasts = new Map();
    calls = [];
    n = 0;
    constructor(people, now) {
        this.people = people;
        this.now = now;
    }
    id(p) { return `${p}${++this.n}`; }
    may(who, what) { const r = this.people.find((p) => p.id === who)?.role; return !!r && AV.roles[what].includes(r); }
    craft(id) { return this.crafts.find((c) => c.id === id); }
    flight(id) { return this.flights.find((f) => f.id === id); }
    runs(who, f) { return this.may(who, "operate") || who === f.pilot; }
    move(f, to) { if (!AV.flight.moves[f.state].includes(to))
        return false; f.state = to; return true; }
    addCraft(c) {
        if (!this.may(c.by, "manage"))
            return avNo("not_allowed");
        if (!c.name.trim() || !AV.kinds.includes(c.kind))
            return avNo("name_missing");
        if (this.crafts.some((x) => x.name.toLowerCase() === c.name.trim().toLowerCase()))
            return avNo("name_taken");
        if (![c.airframe_s ?? 0, c.landings ?? 0, ...(c.engines ?? [])].every(avWhole))
            return avNo("not_whole");
        const id = this.id("c");
        this.crafts.push({ id, name: c.name.trim(), kind: c.kind, airframe_s: c.airframe_s ?? 0, landings: c.landings ?? 0, engines: [...(c.engines ?? [])], needs: c.needs ?? [] });
        return { ok: true, id };
    }
    // ---- pilots: certificates, duty and rest
    addCertificate(person, kind, ends, by) {
        if (!this.may(by, "operate"))
            return avNo("not_allowed");
        if (!this.people.some((p) => p.id === person))
            return avNo("no_person");
        if (!kind.trim() || !avDayOk(ends))
            return avNo("date");
        this.certificates.push({ person, kind: kind.trim(), ends, told: [] });
        return { ok: true };
    }
    certificateReminders() {
        const today = avDayNo(avDay(this.now())), out = [];
        for (const c of this.certificates) {
            const days = avDayNo(c.ends) - today;
            if (days < 0 || this.certificates.some((x) => x.person === c.person && x.kind === c.kind && x.ends > c.ends))
                continue;
            const step = [...AV.certificates.remind_days].reverse().find((d) => days <= d);
            if (step === undefined || c.told.includes(step))
                continue;
            c.told.push(step);
            out.push({ person: c.person, kind: c.kind, days });
        }
        return out;
    }
    setDutyRule(r) {
        if (!this.may(r.by, "manage"))
            return avNo("not_allowed");
        if (!avWhole(r.flight_s) || !avWhole(r.duty_s) || !avWhole(r.rest_s))
            return avNo("not_whole");
        if (!r.source.trim())
            return avNo("source_missing");
        this.dutyRule = { flight_s: r.flight_s, duty_s: r.duty_s, rest_s: r.rest_s, source: r.source.trim() };
        return { ok: true };
    }
    addDuty(person, from, to, by) {
        if (!this.may(by, "operate") && by !== person)
            return avNo("not_allowed");
        if (!avWhole(from) || !avWhole(to) || to <= from)
            return avNo("times");
        if (this.duties.some((d) => d.person === person && d.from < to && from < d.to))
            return avNo("overlaps");
        this.duties.push({ person, from, to });
        return { ok: true };
    }
    /** What a flight between two times would do against the operator's own rule; null when no rule was set. */
    dutyCheck(person, from, to, skip = "") {
        const R = this.dutyRule;
        if (!R)
            return null;
        const out = [], day = AV.duty.window_s;
        // Flight time already logged or planned, together with this flight, in every day-long window that touches it.
        const legs = [{ from, to }, ...this.flights.filter((f) => f.id !== skip && f.pilot === person && f.state !== "cancelled").map((f) => {
                const l = this.current(f.id);
                return l ? { from: l.off_stand, to: l.on_stand } : { from: f.off ?? f.leave, to: f.down ?? f.deadline };
            })];
        const starts = legs.flatMap((l) => [l.from, l.to - day]).filter((s) => s < to && s + day > from);
        const flown = Math.max(...starts.map((s) => legs.reduce((sum, l) => sum + Math.max(0, Math.min(l.to, s + day) - Math.max(l.from, s)), 0)));
        if (flown > R.flight_s)
            out.push({ what: "flight", has_s: flown, rule_s: R.flight_s });
        const mine = this.duties.filter((d) => d.person === person), on = mine.find((d) => d.from <= from && d.to >= from), start = on?.from ?? from, end = Math.max(on?.to ?? to, to);
        if (end - start > R.duty_s)
            out.push({ what: "duty", has_s: end - start, rule_s: R.duty_s });
        const before = mine.filter((d) => d.to <= start).sort((a, b) => b.to - a.to)[0];
        if (before && start - before.to < R.rest_s)
            out.push({ what: "rest", has_s: start - before.to, rule_s: R.rest_s });
        return out;
    }
    // ---- flight plans and the deadline
    plan(p) {
        const c = this.craft(p.craft);
        if (!c)
            return avNo("no_craft");
        if (!this.may(p.by, "operate") && p.by !== p.pilot)
            return avNo("not_allowed");
        if (!this.may(p.pilot, "fly"))
            return avNo("no_pilot");
        if (!p.ref.trim() || this.flights.some((f) => f.ref === p.ref.trim()))
            return avNo("ref");
        if (!p.from.trim() || !p.to.trim())
            return avNo("place_missing");
        if (![p.leave, p.deadline, p.endurance_s, p.souls].every(avWhole) || p.deadline <= p.leave)
            return avNo("times");
        if (c.kind === "drone" ? p.souls !== 0 : p.souls < 1)
            return avNo("souls");
        if (p.deadline - p.leave > p.endurance_s)
            return avNo("beyond_fuel");
        if (this.flights.some((f) => f.craft === p.craft && (f.state === "planned" || f.state === "airborne") && f.leave < p.deadline && p.leave < f.deadline))
            return avNo("craft_taken");
        const id = this.id("f");
        this.flights.push({ id, craft: p.craft, ref: p.ref.trim(), pilot: p.pilot, others: p.others ?? [], from: p.from.trim(), to: p.to.trim(), leave: p.leave, deadline: p.deadline, endurance_s: p.endurance_s, souls: p.souls, state: "planned", off: null, down: null, told: [], reason: "", deadlines: [] });
        return { ok: true, id };
    }
    before(flight) {
        const f = this.flight(flight), c = this.craft(f.craft), today = avDay(this.now()), out = new Set();
        if (this.defects.some((d) => d.craft === c.id && d.grounding && !d.released_by))
            out.add("grounding_defect");
        if (this.due(c.id).some((d) => d.state === "due"))
            out.add("inspection_due");
        for (const kind of c.needs) {
            const mine = this.certificates.filter((x) => x.person === f.pilot && x.kind === kind);
            if (!mine.length)
                out.add("certificate_missing");
            else if (mine.every((x) => x.ends < today))
                out.add("certificate_expired");
        }
        if (this.dutyCheck(f.pilot, f.leave, f.deadline, f.id)?.length)
            out.add("duty_over");
        return [...out];
    }
    start(flight, t, by, reason = "") {
        const f = this.flight(flight);
        if (!f)
            return avNo("no_flight");
        if (!this.runs(by, f))
            return avNo("not_allowed");
        if (f.state !== "planned")
            return avNo("state");
        if (!avWhole(t) || t > this.now())
            return avNo("times");
        const blocks = this.before(flight);
        if (blocks.some((b) => AV.before.stops.includes(b)))
            return { ok: false, why: "grounded", blocks };
        // The reason comes from the operator, never from the pilot whose own flight it is.
        if (blocks.length && (!reason.trim() || !this.may(by, "operate")))
            return { ok: false, why: "needs_operator_reason", blocks };
        if (this.flights.some((x) => x.craft === f.craft && x.state === "airborne"))
            return avNo("craft_taken");
        this.move(f, "airborne");
        f.off = t;
        f.reason = reason.trim();
        // Leaving late moves nothing by itself: the deadline stays until somebody gives a new one.
        // Leaving early can only bring it forward: the flight is raised no later than its fuel lasts.
        f.deadline = Math.min(f.deadline, t + f.endurance_s);
        return { ok: true, blocks };
    }
    land(flight, t, by) {
        const f = this.flight(flight);
        if (!f)
            return avNo("no_flight");
        if (!this.runs(by, f))
            return avNo("not_allowed");
        if (!avWhole(t) || t > this.now() || t < (f.off ?? 0))
            return avNo("times");
        if (!this.move(f, "landed"))
            return avNo("state");
        f.down = t;
        return { ok: true, was_late_s: Math.max(0, t - f.deadline) };
    }
    cancel(flight, by) {
        const f = this.flight(flight);
        if (!f)
            return avNo("no_flight");
        if (!this.runs(by, f))
            return avNo("not_allowed");
        return this.move(f, "cancelled") ? { ok: true } : avNo("state");
    }
    extend(flight, deadline, reason, by) {
        const f = this.flight(flight);
        if (!f)
            return avNo("no_flight");
        if (!this.runs(by, f))
            return avNo("not_allowed");
        if (f.state !== "planned" && f.state !== "airborne")
            return avNo("state");
        if (!reason.trim())
            return avNo("reason_missing");
        if (!avWhole(deadline) || deadline <= Math.max(this.now(), f.off ?? f.leave))
            return avNo("times");
        if (deadline - (f.off ?? f.leave) > f.endurance_s)
            return avNo("beyond_fuel");
        f.deadlines.push({ was: f.deadline, reason: reason.trim(), by });
        f.deadline = deadline;
        f.told = [];
        return { ok: true };
    }
    /** Flights past their deadline, each step told once. The last known position is for the operations desk only. */
    overdue(positions = new Map()) {
        const out = [];
        for (const f of this.flights) {
            if (f.state !== "airborne")
                continue;
            const late_s = this.now() - f.deadline, seen = (positions.get(f.craft) ?? []).filter((x) => x.state === "ok" && x.t >= f.off).at(-1);
            AV.flight.late_steps_s.forEach((s, i) => {
                if (late_s < s || f.told.includes(i))
                    return;
                const tell = AV.flight.late_tells[i];
                f.told.push(i);
                out.push({ flight: f.id, tell, late_s, fuel_out: this.now() > f.off + f.endurance_s, last: seen && tell !== "contacts" ? { t: seen.t, place: [seen.lat, seen.lon] } : null });
            });
        }
        return out;
    }
    handToRescue(flight, by) {
        const f = this.flight(flight);
        if (!f)
            return avNo("no_flight");
        if (!this.may(by, "operate"))
            return avNo("not_allowed");
        return this.move(f, "handed_to_rescue") ? { ok: true } : avNo("state");
    }
    /** Who was called about a flight and what they said, kept with its time for the next person on shift. LynkOmni calls nobody itself. */
    called(flight, note, by) {
        if (!this.flight(flight))
            return avNo("no_flight");
        if (!this.may(by, "operate"))
            return avNo("not_allowed");
        if (!note.trim())
            return avNo("note_missing");
        this.calls.push({ flight, t: this.now(), by, note: note.trim() });
        return { ok: true };
    }
    // ---- logs, hours and the pilot's logbook
    current(flight) { return this.logs.filter((l) => l.flight === flight).at(-1); }
    writeLog(flight, x, by, reason = "") {
        const f = this.flight(flight), was = this.current(flight);
        if (!f)
            return avNo("no_flight");
        if (!this.runs(by, f))
            return avNo("not_allowed");
        if (f.state !== "landed")
            return avNo("not_landed");
        const v = [x.off_stand, x.take_off, x.landing, x.on_stand];
        if (![...v, x.landings, x.night_s].every(avWhole) || v.some((t, i) => i > 0 && t < v[i - 1]) || x.landing === x.take_off || x.on_stand > this.now())
            return avNo("times");
        const block_s = x.on_stand - x.off_stand, air_s = x.landing - x.take_off;
        if (x.landings < 1)
            return avNo("landings");
        if (x.night_s > block_s)
            return avNo("night");
        if (was && !reason.trim())
            return avNo("reason_missing");
        const id = this.id("l");
        this.logs.push({ id, flight, version: (was?.version ?? 0) + 1, off_stand: x.off_stand, take_off: x.take_off, landing: x.landing, on_stand: x.on_stand, landings: x.landings, night_s: x.night_s, block_s, air_s, by, reason: reason.trim(), confirmed: null });
        return { ok: true, id };
    }
    confirmLog(flight, by) {
        const f = this.flight(flight), l = this.current(flight);
        if (!f || !l)
            return avNo("no_log");
        if (by !== f.pilot)
            return avNo("pilot_confirms");
        if (l.confirmed)
            return avNo("already_confirmed");
        l.confirmed = by;
        return { ok: true };
    }
    /** The craft's hours: what it came with and every current log, so a correction is never counted twice. */
    hours(craft) {
        const c = this.craft(craft), mine = this.flights.filter((f) => f.craft === craft && f.state === "landed"), logs = mine.map((f) => this.current(f.id)).filter((l) => !!l);
        const air = logs.reduce((s, l) => s + l.air_s, 0), block = logs.reduce((s, l) => s + l.block_s, 0);
        return { airframe_s: c.airframe_s + air, engines: c.engines.map((e) => e + block), landings: c.landings + logs.reduce((s, l) => s + l.landings, 0), unlogged: mine.length - logs.length };
    }
    /** Only what the pilot confirmed counts; what waits is shown beside it. */
    logbook(pilot, from = 0, to = Number.MAX_SAFE_INTEGER) {
        const out = { flights: 0, block_s: 0, air_s: 0, night_s: 0, landings: 0, waiting: 0 };
        for (const f of this.flights) {
            const l = this.current(f.id);
            if (f.pilot !== pilot || !l || l.off_stand < from || l.off_stand >= to)
                continue;
            if (!l.confirmed) {
                out.waiting++;
                continue;
            }
            out.flights++;
            out.block_s += l.block_s;
            out.air_s += l.air_s;
            out.night_s += l.night_s;
            out.landings += l.landings;
        }
        return out;
    }
    // ---- inspections and defects
    measured(craft, m, engine) {
        const h = this.hours(craft);
        return m === "airframe_seconds" ? h.airframe_s : m === "landings" ? h.landings : m === "engine_seconds" ? h.engines[engine ?? 0] ?? 0 : avDayNo(avDay(this.now()));
    }
    addInspection(i) {
        if (!this.may(i.by, "manage") && !this.may(i.by, "engineer"))
            return avNo("not_allowed");
        const c = this.craft(i.craft);
        if (!c)
            return avNo("no_craft");
        if (!i.name.trim())
            return avNo("name_missing");
        if (!avWhole(i.every) || i.every === 0)
            return avNo("not_whole");
        if (i.measure === "engine_seconds" && c.engines[i.engine ?? 0] === undefined)
            return avNo("no_engine");
        const id = this.id("i"), engine = i.measure === "engine_seconds" ? i.engine ?? 0 : null;
        this.inspections.push({ id, craft: i.craft, name: i.name.trim(), measure: i.measure, engine, every: i.every, last: this.measured(i.craft, i.measure, engine), last_day: avDay(this.now()) });
        return { ok: true, id };
    }
    due(craft) {
        const R = AV.inspections, rank = { due: 0, soon: 1, ok: 2 };
        return this.inspections.filter((i) => i.craft === craft).map((i) => {
            const left = i.last + i.every - this.measured(craft, i.measure, i.engine);
            const soon = i.measure === "days" ? left <= Math.min(R.soon_days, i.every - 1) : left * 10_000 <= i.every * R.soon_bp;
            return { id: i.id, name: i.name, state: left <= 0 ? "due" : soon ? "soon" : "ok", left };
        }).sort((a, b) => rank[a.state] - rank[b.state] || (a.name < b.name ? -1 : 1));
    }
    /** An engineer signs that an inspection is done; who, when and at which count is kept and never changed. */
    inspected(id, by, note = "") {
        const i = this.inspections.find((x) => x.id === id);
        if (!i)
            return avNo("no_inspection");
        if (!this.may(by, "engineer"))
            return avNo("not_allowed");
        if (this.hours(i.craft).unlogged && i.measure !== "days")
            return avNo("logs_missing");
        i.last = this.measured(i.craft, i.measure, i.engine);
        i.last_day = avDay(this.now());
        this.signed.push({ inspection: id, craft: i.craft, name: i.name, at: i.last, by, t: this.now(), note: note.trim() });
        return { ok: true };
    }
    defect(craft, text, grounding, by) {
        if (!this.craft(craft))
            return avNo("no_craft");
        if (!this.may(by, "record"))
            return avNo("not_allowed");
        if (!text.trim())
            return avNo("text_missing");
        const id = this.id("d");
        this.defects.push({ id, craft, text: text.trim(), grounding, by, t: this.now(), fixed_by: null, work: "", released_by: null, backs: [] });
        return { ok: true, id };
    }
    fix(defect, work, by) {
        const d = this.defects.find((x) => x.id === defect);
        if (!d || d.released_by)
            return avNo("no_defect");
        if (!this.may(by, "engineer"))
            return avNo("not_allowed");
        if (d.fixed_by)
            return avNo("already_repaired");
        if (!work.trim())
            return avNo("work_missing");
        d.fixed_by = by;
        d.work = work.trim();
        return { ok: true };
    }
    /** The second person found the repair not right: it is open again, and what was tried stays on the record. */
    sendBack(defect, why, by) {
        const d = this.defects.find((x) => x.id === defect);
        if (!d || d.released_by)
            return avNo("no_defect");
        if (!d.fixed_by)
            return avNo("not_repaired");
        if (!this.may(by, "engineer") && !this.may(by, "manage"))
            return avNo("not_allowed");
        if (by === d.fixed_by)
            return avNo("another_person");
        if (!why.trim())
            return avNo("reason_missing");
        d.backs.push({ by, t: this.now(), why: why.trim(), work: d.work });
        d.fixed_by = null;
        d.work = "";
        return { ok: true };
    }
    release(defect, by) {
        const d = this.defects.find((x) => x.id === defect);
        if (!d || d.released_by)
            return avNo("no_defect");
        if (!d.fixed_by)
            return avNo("not_repaired");
        if (!this.may(by, "engineer") && !this.may(by, "manage"))
            return avNo("not_allowed");
        if (by === d.fixed_by)
            return avNo("another_person");
        d.released_by = by;
        return { ok: true };
    }
    // ---- drone zones
    /** The official data partner's zones, handed in whole. A broken zone refuses the lot, because a missing zone would mislead. */
    setZones(source, made, list) {
        if (!source.trim() || !avWhole(made) || made > this.now())
            return avNo("source_missing");
        if (list.some((z) => locZoneProblems(z.zone).length || !avWhole(z.from_m) || !avWhole(z.to_m) || z.to_m < z.from_m))
            return avNo("zone_broken");
        this.zones = { source: source.trim(), made, list };
        return { ok: true };
    }
    droneCheck(w) {
        const z = this.zones, head = { source: z?.source ?? null, made: z?.made ?? null };
        if (!z || !w.way.length || !avWhole(w.margin_m) || !avWhole(w.height_m) || w.to <= w.from)
            return { answer: "unknown", zones: [], ...head };
        // The drone climbs through every height below its highest, so only a zone that begins above it is out of reach.
        const hit = z.list.filter((x) => x.from_m <= w.height_m && (x.starts === null || x.starts < w.to) && (x.ends === null || x.ends > w.from) && avTouches(w.way, w.margin_m, x.zone)).map((x) => x.name).sort();
        if (hit.length)
            return { answer: "in_zone", zones: hit, ...head };
        return { answer: w.to - z.made > AV.zones.stale_s ? "unknown" : "none_known", zones: [], ...head };
    }
    // ---- arrival time and sharing one flight
    arrival(flight) {
        const f = this.flight(flight);
        if (!f || (f.state !== "planned" && f.state !== "airborne"))
            return null;
        const past = this.flights.filter((x) => x !== f && x.state === "landed" && x.from === f.from && x.to === f.to && x.off !== null && this.craft(x.craft).kind === this.craft(f.craft).kind).sort((a, b) => b.down - a.down).slice(0, AV.arrival.history).map((x) => x.down - x.off).sort((a, b) => a - b);
        if (past.length < AV.arrival.least_flights)
            return { at: f.deadline, source: "plan", flights: past.length, estimate: true };
        return { at: (f.off ?? f.leave) + past[Math.floor((past.length - 1) / 2)], source: "own_flights", flights: past.length, estimate: true };
    }
    /** The same estimate in its parts: from the stand to take-off, in the air, and from landing to the stand, each the middle of the
     *  last confirmed logs at that place. Where there are too few, the part is not known and the arrival falls back as arrival() does. */
    predict(flight) {
        const f = this.flight(flight), a = this.arrival(flight);
        if (!f || !a)
            return null;
        const kind = this.craft(f.craft).kind, L = AV.arrival, logs = this.flights.filter((x) => x !== f && x.state === "landed" && this.craft(x.craft).kind === kind).map((x) => ({ x, l: this.current(x.id) })).filter((y) => !!y.l?.confirmed).sort((p, q) => q.l.off_stand - p.l.off_stand);
        const mid = (v) => { const s = v.slice(0, L.history).sort((p, q) => p - q); return s.length < L.least_flights ? null : s[Math.floor((s.length - 1) / 2)]; };
        const outs = logs.filter((y) => y.x.from === f.from).map((y) => y.l.take_off - y.l.off_stand), airs = logs.filter((y) => y.x.from === f.from && y.x.to === f.to).map((y) => y.l.air_s), ins = logs.filter((y) => y.x.to === f.to).map((y) => y.l.on_stand - y.l.landing);
        const out_s = mid(outs), air = mid(airs), in_s = mid(ins), take_off = f.off ?? f.leave + (out_s ?? 0), air_s = air ?? Math.max(0, a.at - (f.off ?? f.leave)), landing = take_off + air_s;
        return { out_s, out_n: Math.min(outs.length, L.history), air_s, air_n: air === null ? a.flights : Math.min(airs.length, L.history), in_s, in_n: Math.min(ins.length, L.history), from: air === null ? a.source : "confirmed_logs", take_off, landing, on_stand: in_s === null ? null : landing + in_s, late_s: Math.max(0, landing - f.deadline), estimate: true };
    }
    // ---- weather, from the partner only
    setLimits(craft, x, by) {
        const c = this.craft(craft), v = Object.values(x).filter((n) => n !== undefined);
        if (!c)
            return avNo("no_craft");
        if (!this.may(by, "manage"))
            return avNo("not_allowed");
        if (!v.length || !v.every((n) => avWhole(n) && n > 0))
            return avNo("not_whole");
        c.limits = { ...x };
        return { ok: true };
    }
    /** The weather partner's forecast for one place, handed in. */
    setForecast(place, f) {
        if (!place.trim() || !f.source.trim() || !avWhole(f.made) || f.made > this.now())
            return avNo("source_missing");
        if (!f.hours.length || !f.hours.every((h) => avWhole(h.t) && avWhole(h.wind_mms) && (h.visibility_m === undefined || avWhole(h.visibility_m)) && (h.cloud_base_m === undefined || avWhole(h.cloud_base_m))))
            return avNo("not_whole");
        this.forecasts.set(place.trim(), { source: f.source.trim(), made: f.made, hours: [...f.hours].sort((a, b) => a.t - b.t) });
        return { ok: true };
    }
    /** The two ends of a flight against the owner's own limits. Never "safe": within the limits, over them or not known. */
    weather(flight) {
        const f = this.flight(flight), W = AV.weather;
        if (!f || (f.state !== "planned" && f.state !== "airborne"))
            return null;
        const lim = this.craft(f.craft).limits ?? {}, p = this.predict(flight);
        const over = (h) => [...(lim.wind_mms !== undefined && h.wind_mms > lim.wind_mms ? ["wind"] : []), ...(lim.visibility_m !== undefined && h.visibility_m !== undefined && h.visibility_m < lim.visibility_m ? ["visibility"] : []), ...(lim.cloud_base_m !== undefined && h.cloud_base_m !== undefined && h.cloud_base_m < lim.cloud_base_m ? ["cloud_base"] : [])];
        const known = (h) => lim.wind_mms !== undefined && lim.visibility_m !== undefined && lim.cloud_base_m !== undefined && h.visibility_m !== undefined && h.cloud_base_m !== undefined;
        const ends = [["from", f.from, p.take_off], ["to", f.to, p.landing]].filter(([e]) => e === "to" || f.state === "planned").map(([end, place, t]) => {
            const x = this.forecasts.get(place), hours = x && this.now() - x.made <= W.stale_s ? x.hours.filter((h) => Math.abs(h.t - t) <= W.around_s) : [], bad = hours.find((h) => over(h).length);
            const answer = bad ? "over_limits" : hours.some((h) => h.t <= t) && hours.some((h) => h.t >= t) && hours.every(known) ? "within_limits" : "unknown";
            return { end, answer, over: bad ? over(bad) : [], at: bad?.t ?? null, source: x?.source ?? null, made: x?.made ?? null };
        });
        return { answer: ends.some((e) => e.answer === "over_limits") ? "over_limits" : ends.every((e) => e.answer === "within_limits") ? "within_limits" : "unknown", ends };
    }
    share(flight, to, until, by) {
        const f = this.flight(flight);
        if (!f)
            return avNo("no_flight");
        if (!this.may(by, "manage"))
            return avNo("not_allowed");
        if (!to.length || to.some((x) => !x.trim()))
            return avNo("nobody");
        if (!avWhole(until) || until <= this.now() || until - this.now() > AV.share.max_s)
            return avNo("times");
        if (f.state !== "planned" && f.state !== "airborne")
            return avNo("state");
        const id = this.id("s");
        this.shares.push({ id, flight, to: [...to], until, stopped: null });
        return { ok: true, id };
    }
    stopShare(share, by) {
        const s = this.shares.find((x) => x.id === share);
        if (!s || s.stopped !== null)
            return avNo("no_share");
        if (!this.may(by, "manage"))
            return avNo("not_allowed");
        s.stopped = this.now();
        return { ok: true };
    }
    /** What a person the flight was shared with sees: its state, a share of the way and the estimate; never a position. */
    sharedView(share, who) {
        const s = this.shares.find((x) => x.id === share), f = s && this.flight(s.flight);
        if (!s || !f || !s.to.includes(who) || s.stopped !== null || this.now() >= s.until || (f.state !== "planned" && f.state !== "airborne"))
            return null;
        const a = this.arrival(f.id), step = AV.share.progress_step, part = f.off === null ? 0 : Math.floor(((this.now() - f.off) * 100) / Math.max(1, a.at - f.off) / step) * step;
        return { state: f.state, progress: Math.max(0, Math.min(100 - step, part)), arrives: Math.max(a.at, this.now()), estimate: true };
    }
}
