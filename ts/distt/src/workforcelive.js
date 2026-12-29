/** LynkHR's working records (enterprise step 5a; catalog/requirements.v1.json HCM-001, HCM-002, HCM-003 and HCM-004; rules in
 *  catalog/workforce.v1.json on top of catalog/hr.v1.json; Johnny's HR-01). The organisation (units and positions), every person's
 *  place in it as changes that take effect from a day, scope by role and reporting line, leave policies per country with monthly or
 *  upfront accrual, carry-over and requests counted on working days, recruitment from the requisition to the hire, review cycles with
 *  objectives and calibration, and skills and training with the gaps a position's required courses leave. It works on its own; pay,
 *  time and cost come in step 5b. Leave is whole half days, money whole minor units, full-time shares and weights whole basis points. */
import { WORKFORCE } from "./workforce.generated.js";
import { HR } from "./hr.generated.js";
import { expiryStage } from "./hr.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { format, luhnDigit } from "./idformat.js";
import { randomBelow } from "./emulator.js";
const WFR = WORKFORCE, WFH = HR;
const wfDayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const WF_WEEK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
/** The same day some months later (the month's last day where that day does not exist). */
export function wfAddMonths(day, months) {
    const [y, m, d] = day.split("-").map(Number);
    const t = m - 1 + months, ny = y + Math.floor(t / 12), nm = ((t % 12) + 12) % 12, last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
    return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
const wfMonthStart = (y, m) => `${y}-${String(m).padStart(2, "0")}-01`;
const wfMonthEnd = (y, m) => fromDayNumber(dayNumber(m === 12 ? `${y + 1}-01-01` : wfMonthStart(y, m + 1)) - 1);
/** A random staff id from the id registry (LOSTF-), never sequential and never reused. */
export function staffId(used) {
    for (;;) {
        const p11 = String(randomBelow(100000)).padStart(5, "0") + String(randomBelow(1000000)).padStart(6, "0");
        const id = format("STF", p11 + luhnDigit(p11));
        if (!used.has(id)) {
            used.add(id);
            return id;
        }
    }
}
export class LiveWorkforce {
    today;
    units = [];
    positions = [];
    staff = [];
    changes = [];
    users = [];
    policies = [];
    leave = [];
    /** Rules a later year replaced, with the last year they counted for. */
    oldPolicies = [];
    /** Unused leave paid out with somebody's final pay: it is used up. */
    paidOut = [];
    openings = [];
    reqs = [];
    apps = [];
    offers = [];
    cycles = [];
    skills = [];
    levels = [];
    courses = [];
    done = [];
    ids = new Set();
    seq = 0;
    byPerson = new Map();
    n = {};
    memo = new Map();
    constructor(today) {
        this.today = today;
    }
    next(prefix) { this.n[prefix] = (this.n[prefix] ?? 1000) + 1; return `${prefix}-${this.n[prefix]}`; }
    touch() { this.memo.clear(); }
    user(id) { return this.users.find((u) => u.id === id); }
    role(id) { return this.user(id)?.role ?? "staff"; }
    /** The owner covers every country; HR the countries they look after (all, when none are named). */
    covers(id, country) { const u = this.user(id); return u?.role === "owner" || (u?.role === "hr" && (!u.countries?.length || u.countries.includes(country))); }
    boss(id) { const r = this.role(id); return r === "owner" || r === "hr"; }
    person(idOrRef) { return this.staff.find((p) => p.id === idOrRef || p.ref === idOrRef); }
    unit(id) { return this.units.find((u) => u.id === id); }
    position(id) { return this.positions.find((p) => p.id === id); }
    // ---- organisation (HCM-001) --------------------------------------------------------------------------------------------------
    addUnit(u, by) {
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        if (!u.id.trim() || !u.name.trim())
            return { ok: false, why: "wf_why_name" };
        if (this.unit(u.id))
            return { ok: false, why: "wf_why_twice" };
        if (u.parent ? !this.unit(u.parent) : this.units.length > 0)
            return { ok: false, why: "wf_why_parent" };
        this.units.push({ id: u.id, name: u.name.trim(), kind: u.kind, parent: u.parent, costCentre: u.costCentre ?? "" });
        return { ok: true, id: u.id };
    }
    addPosition(p, by) {
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        if (!p.id.trim() || !p.title.trim())
            return { ok: false, why: "wf_why_name" };
        if (this.position(p.id))
            return { ok: false, why: "wf_why_twice" };
        if (!this.unit(p.unit))
            return { ok: false, why: "wf_why_unit" };
        if (p.reportsTo && !this.position(p.reportsTo))
            return { ok: false, why: "wf_why_reports" };
        const fte = p.fte ?? WFR.org.fte_full_bp;
        if (!Number.isInteger(fte) || fte < 1 || fte > WFR.org.fte_full_bp || !Number.isInteger(p.budget) || p.budget < 0)
            return { ok: false, why: "wf_why_number" };
        if (!/^[A-Z]{3}$/.test(p.currency))
            return { ok: false, why: "wf_why_currency" };
        this.positions.push({ id: p.id, title: p.title.trim(), unit: p.unit, reportsTo: p.reportsTo, fte, budget: p.budget, currency: p.currency, hold: null, courses: [...(p.courses ?? [])] });
        this.touch();
        return { ok: true, id: p.id };
    }
    holdPosition(id, hold, by) {
        const p = this.position(id);
        if (!p)
            return { ok: false, why: "wf_why_position" };
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        p.hold = hold;
        return { ok: true };
    }
    /** Open, filled, frozen or closed on a day: filled while somebody holds it. */
    positionState(id, day = this.today()) {
        const p = this.position(id);
        if (!p)
            return "closed";
        if (p.hold)
            return p.hold;
        return [...this.placedOn(day).values()].some((x) => x.position === id) ? "filled" : "open";
    }
    // ---- changes that take effect from a day (HCM-001) -------------------------------------------------------------------------
    /** Hires a person (or brings one over when moving in) from a day: a hire change with the position and country. */
    hire(e, by) {
        if (!HR.workers.includes(e.kind))
            return { ok: false, why: "wf_why_kind" };
        if (!e.name.trim())
            return { ok: false, why: "wf_why_name" };
        if (e.ref && this.person(e.ref))
            return { ok: false, why: "wf_why_twice" };
        if (!/^[A-Z]{2}$/.test(e.country))
            return { ok: false, why: "wf_why_country" };
        const id = staffId(this.ids);
        this.staff.push({ id, ref: e.ref || id, name: e.name.trim(), kind: e.kind, joined: e.day, joining: [] });
        const r = this.change({ person: id, kind: "hire", day: e.day, reason: e.reason ?? "", data: { position: e.position, country: e.country, fte: e.fte } }, by);
        if (!r.ok) {
            this.staff.pop();
            this.ids.delete(id);
            return r;
        }
        return { ok: true, id };
    }
    change(c, by) { return this.enter(c, by, false); }
    enter(c, by, correcting) {
        const p = this.person(c.person);
        if (!p)
            return { ok: false, why: "wf_why_person" };
        if (!WFR.changes.may_enter.includes(this.role(by)))
            return { ok: false, why: "wf_why_role" };
        const where = c.kind === "hire" ? c.data?.country : (this.placed(p.id, c.day) ?? this.placed(p.id) ?? this.lastPlace(p.id))?.country;
        if (!this.covers(by, where ?? ""))
            return { ok: false, why: "wf_why_scope" };
        if (!wfDayOk(c.day))
            return { ok: false, why: "wf_why_day" };
        const reason = (c.reason ?? "").trim();
        if (WFR.changes.back_dated_needs_reason && c.day < this.today() && !reason)
            return { ok: false, why: "wf_why_reason" };
        const d = { ...(c.data ?? {}) };
        if (d.position !== undefined) {
            const pos = this.position(d.position);
            if (!pos)
                return { ok: false, why: "wf_why_position" };
            if (pos.hold)
                return { ok: false, why: "wf_why_held" };
        }
        if (d.fte !== undefined && (!Number.isInteger(d.fte) || d.fte < 1 || d.fte > WFR.org.fte_full_bp))
            return { ok: false, why: "wf_why_number" };
        if (c.kind === "hire" && (!d.position || !d.country))
            return { ok: false, why: "wf_why_position" };
        if ((c.kind === "transfer" || c.kind === "promotion") && !d.position)
            return { ok: false, why: "wf_why_position" };
        if (c.kind === "fte_change" && d.fte === undefined)
            return { ok: false, why: "wf_why_number" };
        if (c.kind === "manager_change" && d.manager && !this.person(d.manager))
            return { ok: false, why: "wf_why_person" };
        if (c.kind !== "hire" && c.day < p.joined)
            return { ok: false, why: "wf_why_before_join" };
        if (!correcting && c.kind === "hire" && this.history(p.id).length && this.placed(p.id, c.day))
            return { ok: false, why: "wf_why_twice" };
        if (c.kind !== "hire" && !this.placed(p.id, c.day))
            return { ok: false, why: "wf_why_not_on_staff" };
        if (c.kind === "manager_change" && d.manager && (this.person(d.manager).id === p.id || this.above(p.id, this.person(d.manager).id, c.day)))
            return { ok: false, why: "wf_why_circle" };
        if (d.manager)
            d.manager = this.person(d.manager).id;
        // a change HR enters about themself always waits for somebody else, whatever its kind
        const waits = WFR.changes.need_approval.includes(c.kind) || by === p.id;
        const id = this.next("CHG");
        const ch = { id, seq: ++this.seq, person: p.id, kind: c.kind, day: c.day, entered: this.today(), by, reason, data: { ...d }, state: waits ? "waiting" : "in_force", approvedBy: null, corrects: null };
        this.changes.push(ch);
        this.byPerson.set(p.id, [...(this.byPerson.get(p.id) ?? []), ch].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.seq - b.seq)));
        this.touch();
        return { ok: true, id };
    }
    decideChange(id, yes, by, reason = "") {
        const c = this.changes.find((x) => x.id === id);
        if (!c || c.state !== "waiting")
            return { ok: false, why: "wf_why_state" };
        if (c.by === by || c.person === by)
            return { ok: false, why: "wf_why_own" };
        if (!WFR.changes.may_approve.includes(this.role(by)))
            return { ok: false, why: "wf_why_role" };
        if (!this.covers(by, (c.data.country ?? (this.placed(c.person, c.day) ?? this.lastPlace(c.person))?.country) ?? ""))
            return { ok: false, why: "wf_why_scope" };
        if (!yes && !reason.trim())
            return { ok: false, why: "wf_why_reason" };
        const old = c.corrects ? this.changes.find((x) => x.id === c.corrects) : undefined;
        if (yes && old) {
            if (old.state !== "in_force")
                return { ok: false, why: "wf_why_state" };
            old.state = "corrected";
        }
        c.state = yes ? "in_force" : "refused";
        c.approvedBy = by;
        if (!yes)
            c.reason = reason.trim();
        this.touch();
        return { ok: true };
    }
    /** A wrong change is never edited: a correction on the same day takes its place, with a reason. Correcting a change that needed a
     *  second person needs one too: the first stays in force until somebody else approves the correction. */
    correct(id, data, reason, by) {
        const c = this.changes.find((x) => x.id === id);
        if (!c || c.state !== "in_force")
            return { ok: false, why: "wf_why_state" };
        if (!reason.trim())
            return { ok: false, why: "wf_why_reason" };
        const r = this.enter({ person: c.person, kind: c.kind, day: c.day, reason, data: { ...c.data, ...data } }, by, true);
        if (!r.ok)
            return r;
        const n = this.changes.find((x) => x.id === r.id);
        n.corrects = c.id;
        if (n.state === "in_force")
            c.state = "corrected";
        this.touch();
        return r;
    }
    history(person) { return this.byPerson.get(person) ?? []; }
    /** Where a person stands on a day, from the changes in force up to that day; null before they join or after they leave. */
    placed(person, day = this.today()) { return this.placedOn(day).get(person) ?? null; }
    placeOne(e, day) {
        let at = null, endDay = null;
        for (const c of this.history(e.id)) {
            if (c.state !== "in_force" || c.day > day)
                continue;
            const d = c.data;
            if (c.kind === "hire") {
                const pos = this.position(d.position);
                at = { id: e.id, ref: e.ref, name: e.name, kind: e.kind, position: pos.id, unit: pos.unit, country: d.country, fte: d.fte ?? pos.fte, manager: null, away: false, ended: false };
                endDay = null;
                continue;
            }
            if (!at)
                continue;
            if (d.position) {
                const pos = this.position(d.position);
                at.position = pos.id;
                at.unit = pos.unit;
                if (d.fte === undefined && c.kind !== "fte_change")
                    at.fte = pos.fte;
            }
            if (d.country)
                at.country = d.country;
            if (d.fte !== undefined)
                at.fte = d.fte;
            if (c.kind === "manager_change")
                at.manager = d.manager ?? null;
            if (c.kind === "leave_of_absence")
                at.away = true;
            if (c.kind === "return")
                at.away = false;
            if (c.kind === "end")
                endDay = c.day;
        }
        if (at && endDay && day > endDay)
            return null;
        return at;
    }
    /** The last day of somebody who has left by a day (null while they are on staff, or once they are hired again). */
    leftOn(person, by = "9999-12-31") {
        let end = null;
        for (const c of this.history(person)) {
            if (c.state !== "in_force" || c.day > by)
                continue;
            if (c.kind === "end")
                end = c.day;
            else if (c.kind === "hire")
                end = null;
        }
        return end;
    }
    /** Is somebody away for the whole of a day: on a leave of absence, or on approved leave that covers all of it? */
    awayOn(person, day) {
        return !!this.placed(person, day)?.away || this.leave.some((q) => q.person === person && q.state === "approved" && q.from <= day && day <= q.to && !(q.halfStart && day === q.from) && !(q.halfEnd && day === q.to));
    }
    /** Everyone on staff on a day, with their manager: the one named by a manager change, else the holder of the position theirs reports to. */
    placedOn(day) {
        const hit = this.memo.get(day);
        if (hit)
            return hit;
        const out = new Map(), holder = new Map();
        for (const e of this.staff) {
            const p = this.placeOne(e, day);
            if (p) {
                out.set(e.id, p);
                if (!holder.has(p.position))
                    holder.set(p.position, e.id);
            }
        }
        for (const p of out.values()) {
            if (p.manager && out.has(p.manager))
                continue;
            let up = this.position(p.position)?.reportsTo ?? null, m = null;
            while (up && !m) {
                const h = holder.get(up);
                if (h && h !== p.id)
                    m = h;
                else
                    up = this.position(up)?.reportsTo ?? null;
            }
            p.manager = m;
        }
        this.memo.set(day, out);
        return out;
    }
    /** Is the second person above the first on that day (their manager, or their manager's manager, and so on)? */
    above(manager, person, day = this.today()) {
        const all = this.placedOn(day);
        let m = all.get(person)?.manager ?? null;
        const seen = new Set();
        while (m && !seen.has(m)) {
            if (m === manager)
                return true;
            seen.add(m);
            m = all.get(m)?.manager ?? null;
        }
        return false;
    }
    inScope(viewer, person, day = this.today()) {
        if (viewer === person)
            return true;
        const u = this.user(viewer);
        if (u?.role === "owner")
            return true;
        if (u?.role === "hr") {
            const p = this.placedOn(day).get(person);
            return !!p && (!u.countries?.length || u.countries.includes(p.country));
        }
        return this.above(viewer, person, day);
    }
    /** The people a viewer may see on a day: lists, counts and searches start here and never show anyone else. */
    scope(viewer, day = this.today()) { return [...this.placedOn(day).values()].filter((p) => this.inScope(viewer, p.id, day)); }
    /** Leave requests of the people a viewer may see. */
    leaveFor(viewer) { return this.leave.filter((q) => this.inScope(viewer, q.person, q.from)); }
    directReports(manager, day = this.today()) { return [...this.placedOn(day).values()].filter((p) => p.manager === manager); }
    // ---- leave policies, balances and requests (HCM-003) -----------------------------------------------------------------------
    setPolicy(p, by) {
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        if (!/^[A-Z]{2}$/.test(p.country))
            return { ok: false, why: "wf_why_country" };
        if (!p.week.length || p.week.some((d) => !WFR.leave.weekdays.includes(d)))
            return { ok: false, why: "wf_why_week" };
        if (p.holidays.some((d) => !wfDayOk(d)))
            return { ok: false, why: "wf_why_day" };
        for (const [k, r] of Object.entries(p.kinds)) {
            if (!WFH.leave.kinds.includes(k))
                return { ok: false, why: "wf_why_kind" };
            if ((r.perYear !== null && (!Number.isInteger(r.perYear) || r.perYear < 0)) || !Number.isInteger(r.carryCap) || r.carryCap < 0 || !Number.isInteger(r.waitingMonths) || r.waitingMonths < 0)
                return { ok: false, why: "wf_why_number" };
            if (!WFR.leave.accruals.includes(r.accrual))
                return { ok: false, why: "wf_why_accrual" };
        }
        const since = p.since ?? +this.today().slice(0, 4), old = this.policies.find((x) => x.country === p.country);
        if (!Number.isInteger(since))
            return { ok: false, why: "wf_why_number" };
        if (old && old.since > since)
            return { ok: false, why: "wf_why_state" };
        if (old && old.since < since)
            this.oldPolicies.push({ ...old, until: since - 1 });
        this.policies = this.policies.filter((x) => x.id !== p.id && x.country !== p.country);
        this.policies.push({ ...p, since, week: [...p.week], holidays: [...p.holidays].sort(), kinds: { ...p.kinds } });
        return { ok: true, id: p.id };
    }
    policyFor(person, day = this.today()) { const p = this.placed(person, day) ?? this.lastPlace(person); return p ? this.policyOf(p.country, +day.slice(0, 4)) : undefined; }
    /** A country's rules in a calendar year: the ones that counted then, never a later change. */
    policyOf(country, year) { return this.oldPolicies.find((x) => x.country === country && x.since <= year && year <= x.until) ?? this.policies.find((x) => x.country === country); }
    lastPlace(person) { const e = this.person(person); if (!e)
        return null; let d = e.joined; for (const c of this.history(person))
        if (c.state === "in_force" && c.day > d)
            d = c.day; return this.placed(person, d); }
    /** An opening balance carried into a year (when moving in from another system), set by HR or the owner. */
    setOpening(person, kind, year, half, by) {
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        if (by === person)
            return { ok: false, why: "wf_why_own" };
        if (!Number.isInteger(half) || half < 0)
            return { ok: false, why: "wf_why_number" };
        this.openings = this.openings.filter((o) => !(o.person === person && o.kind === kind && o.year === year));
        this.openings.push({ person, kind, year, half, by });
        return { ok: true };
    }
    /** Working days of a policy between two days, both included: the week's days that are not holidays. */
    workingDays(pol, from, to) {
        let n = 0;
        for (let d = dayNumber(from); d <= dayNumber(to); d++) {
            const s = fromDayNumber(d);
            if (pol.week.includes(WF_WEEK[new Date(d * 86400000).getUTCDay()]) && !pol.holidays.includes(s))
                n++;
        }
        return n;
    }
    /** Half days earned in a year by a day, rounded down once: each whole calendar month on staff counts at the rules of the country
     *  the person is in at its end; monthly months count once they have ended, upfront ones from 1 January, the day they join or the
     *  day they move to that country. */
    earned(person, kind, year, day = this.today()) {
        const e = this.person(person);
        if (!e || !WFH.on_payroll.includes(e.kind) || day < `${year}-01-01` || day < e.joined)
            return 0;
        const now = (this.placed(person, day) ?? this.lastPlace(person))?.country;
        let sum = 0;
        for (let m = 1; m <= 12; m++) {
            const a = wfMonthStart(year, m), z = wfMonthEnd(year, m);
            if (a < e.joined || !this.placed(person, a))
                continue;
            const at = this.placed(person, z);
            if (!at)
                continue;
            const r = this.policyOf(at.country, year)?.kinds[kind];
            if (!r || r.perYear === null)
                continue;
            if (r.accrual === "monthly" ? z <= day : at.country === now || a <= day)
                sum += r.perYear;
        }
        return Math.floor(sum / 12);
    }
    /** Half days of a request between two days, so the parts of a request that crosses a month always add up to it. */
    halfIn(q, from, to) {
        const pol = this.policyFor(q.person, q.from);
        const upTo = (d) => { if (d >= q.to)
            return q.half; if (d < q.from || !pol)
            return 0; return Math.min(q.half, this.workingDays(pol, q.from, d) * 2 - (q.halfStart && this.workingDays(pol, q.from, q.from) ? 1 : 0)); };
        return Math.max(0, upTo(to) - (from > q.from ? upTo(fromDayNumber(dayNumber(from) - 1)) : 0));
    }
    used(person, kind, year, states) {
        // leave after somebody's last day is never taken, and leave paid out with their final pay is used up
        const left = this.leftOn(person), out = states.includes("approved") ? this.paidOut.filter((x) => x.person === person && x.kind === kind && x.year === year).reduce((a, x) => a + x.half, 0) : 0;
        return out + this.leave.filter((q) => q.person === person && q.kind === kind && q.from.startsWith(`${year}-`) && states.includes(q.state)).reduce((a, q) => a + (left && q.to > left ? this.halfIn(q, q.from, left) : q.half), 0);
    }
    /** Carried into a year: the opening balance when one was set, else last year's remainder up to the cap (zero in the year they join). */
    carried(person, kind, year) {
        const o = this.openings.find((x) => x.person === person && x.kind === kind && x.year === year);
        if (o)
            return o.half;
        const e = this.person(person);
        if (!e || `${year}-01-01` <= e.joined)
            return 0;
        const pol = this.policyFor(person, `${year - 1}-12-31`), r = pol?.kinds[kind];
        if (!r || r.perYear === null)
            return 0;
        const left = this.carried(person, kind, year - 1) + this.earned(person, kind, year - 1, `${year - 1}-12-31`) - this.used(person, kind, year - 1, ["approved"]);
        return Math.max(0, Math.min(left, r.carryCap));
    }
    /** What lapsed at the end of a year: the remainder above the cap. */
    lapsed(person, kind, year) {
        const pol = this.policyFor(person, `${year}-12-31`), r = pol?.kinds[kind];
        if (!r || r.perYear === null)
            return 0;
        const left = this.carried(person, kind, year) + this.earned(person, kind, year, `${year}-12-31`) - this.used(person, kind, year, ["approved"]);
        return Math.max(0, left - r.carryCap);
    }
    balance(person, kind, day = this.today()) {
        const y = +day.slice(0, 4), carried = this.carried(person, kind, y), earned = this.earned(person, kind, y, day);
        const taken = this.used(person, kind, y, ["approved"]), asked = this.used(person, kind, y, ["asked"]);
        return { carried, earned, taken, asked, available: carried + earned - taken - asked };
    }
    requestLeave(q, by) {
        const e = this.person(q.person);
        if (!e)
            return { ok: false, why: "wf_why_person" };
        if (by !== e.id && !this.boss(by))
            return { ok: false, why: "wf_why_own_only" };
        if (!wfDayOk(q.from) || !wfDayOk(q.to) || q.to < q.from)
            return { ok: false, why: "wf_why_day" };
        if (q.from.slice(0, 4) !== q.to.slice(0, 4))
            return { ok: false, why: "wf_why_year" };
        if (!this.placed(e.id, q.from) || !this.placed(e.id, q.to))
            return { ok: false, why: "wf_why_not_on_staff" };
        const pol = this.policyFor(e.id, q.from), r = pol?.kinds[q.kind];
        if (!pol || !r)
            return { ok: false, why: "wf_why_no_policy" };
        let half = this.workingDays(pol, q.from, q.to) * 2;
        // a half day counts only on a day that is worked
        if (q.halfStart && this.workingDays(pol, q.from, q.from))
            half -= 1;
        if (q.halfEnd && q.to !== q.from && this.workingDays(pol, q.to, q.to))
            half -= 1;
        if (half <= 0)
            return { ok: false, why: "wf_why_no_days" };
        if (r.waitingMonths && q.from < wfAddMonths(e.joined, r.waitingMonths))
            return { ok: false, why: "wf_why_waiting" };
        if (this.leave.some((x) => x.person === e.id && (x.state === "asked" || x.state === "approved") && x.from <= q.to && q.from <= x.to))
            return { ok: false, why: "wf_why_overlap" };
        if (r.perYear !== null) {
            const b = this.balance(e.id, q.kind, q.from > this.today() ? q.from : this.today());
            if (half > b.available)
                return { ok: false, why: "wf_why_balance", value: b.available };
        }
        const id = this.next("LV");
        this.leave.push({ id, person: e.id, kind: q.kind, from: q.from, to: q.to, half, ...(q.halfStart ? { halfStart: true } : {}), ...(q.halfEnd && q.to !== q.from ? { halfEnd: true } : {}), by, state: "asked", decidedBy: null, reason: "" });
        return { ok: true, id, value: half };
    }
    /** Who may decide a request: never the person; their manager or anyone above them on the first day, HR in scope, or the owner. */
    mayDecideLeave(id, by) {
        const q = this.leave.find((x) => x.id === id);
        if (!q || by === q.person)
            return false;
        const r = this.role(by);
        return r === "owner" || (r === "hr" && this.inScope(by, q.person, q.from)) || this.above(by, q.person, q.from);
    }
    decideLeave(id, yes, by, reason = "") {
        const q = this.leave.find((x) => x.id === id);
        if (!q || q.state !== "asked")
            return { ok: false, why: "wf_why_state" };
        if (by === q.person)
            return { ok: false, why: "wf_why_own" };
        if (!this.mayDecideLeave(id, by))
            return { ok: false, why: "wf_why_approver" };
        if (!yes && !reason.trim())
            return { ok: false, why: "wf_why_reason" };
        q.state = yes ? "approved" : "declined";
        q.decidedBy = by;
        q.reason = reason.trim();
        return { ok: true };
    }
    cancelLeave(id, by) {
        const q = this.leave.find((x) => x.id === id);
        if (!q || (q.state !== "asked" && q.state !== "approved"))
            return { ok: false, why: "wf_why_state" };
        if (by !== q.person && !this.mayDecideLeave(id, by))
            return { ok: false, why: "wf_why_approver" };
        if (this.today() >= q.from)
            return { ok: false, why: "wf_why_started" };
        q.state = "cancelled";
        return { ok: true };
    }
    /** Days when a request would leave more than the team's share away (shown, never refused): the team is the manager's direct reports. */
    clashes(id) {
        const q = this.leave.find((x) => x.id === id);
        if (!q)
            return [];
        const p = this.placed(q.person, q.from);
        if (!p?.manager)
            return [];
        const team = this.directReports(p.manager, q.from).map((x) => x.id), out = [];
        for (let d = dayNumber(q.from); d <= dayNumber(q.to); d++) {
            const s = fromDayNumber(d), away = this.leave.filter((x) => x.id !== q.id && x.state === "approved" && team.includes(x.person) && x.from <= s && s <= x.to).length;
            if ((away + 1) * 10000 > WFH.leave.max_away_share_bp * team.length)
                out.push(s);
        }
        return out;
    }
    // ---- recruitment to onboarding (HCM-002) ---------------------------------------------------------------------------------
    askRequisition(position, reason, by) {
        const p = this.position(position);
        if (!p)
            return { ok: false, why: "wf_why_position" };
        if (this.positionState(position) !== "open")
            return { ok: false, why: "wf_why_not_open" };
        if (this.reqs.some((r) => r.position === position && (r.state === "asked" || r.state === "approved")))
            return { ok: false, why: "wf_why_twice" };
        if (!reason.trim())
            return { ok: false, why: "wf_why_reason" };
        const id = this.next("REQ");
        this.reqs.push({ id, position, by, reason: reason.trim(), state: "asked", approvedBy: null });
        return { ok: true, id };
    }
    decideRequisition(id, yes, by) {
        const r = this.reqs.find((x) => x.id === id);
        if (!r || r.state !== "asked")
            return { ok: false, why: "wf_why_state" };
        if (r.by === by)
            return { ok: false, why: "wf_why_own" };
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        r.state = yes ? "approved" : "refused";
        r.approvedBy = by;
        return { ok: true };
    }
    apply(req, name, source) {
        const r = this.reqs.find((x) => x.id === req);
        if (!r || r.state !== "approved")
            return { ok: false, why: "wf_why_req" };
        if (!name.trim())
            return { ok: false, why: "wf_why_name" };
        const id = this.next("APP");
        this.apps.push({ id, req, name: name.trim(), source: source.trim(), stage: "applied", end: null, why: "", endDay: null, interviewers: [], conflicts: [], scores: {}, purged: false });
        return { ok: true, id };
    }
    app(id) { return this.apps.find((a) => a.id === id); }
    /** Forward one stage; into an offer only once every interviewer's scores are in. Hired comes only from an accepted offer. */
    advance(id, by) {
        const a = this.app(id);
        if (!a || a.end)
            return { ok: false, why: "wf_why_state" };
        if (!this.boss(by) && this.reqs.find((r) => r.id === a.req)?.by !== by)
            return { ok: false, why: "wf_why_role" };
        const i = WFR.recruiting.stages.indexOf(a.stage), to = WFR.recruiting.stages[i + 1];
        if (!to || to === "hired")
            return { ok: false, why: "wf_why_state" };
        if (to === "offer" && this.scores(id) === null)
            return { ok: false, why: "wf_why_scores" };
        a.stage = to;
        return { ok: true };
    }
    endApplicant(id, how, reason) {
        const a = this.app(id);
        if (!a || a.end || a.stage === "hired")
            return { ok: false, why: "wf_why_state" };
        if (!reason.trim())
            return { ok: false, why: "wf_why_reason" };
        a.end = how;
        a.why = reason.trim();
        a.endDay = this.today();
        const o = this.offers.find((x) => x.app === id && x.state !== "accepted");
        if (o)
            o.state = "declined";
        return { ok: true };
    }
    addInterviewer(id, who) {
        const a = this.app(id);
        if (!a || a.end || a.stage !== "interview")
            return { ok: false, why: "wf_why_state" };
        if (!this.person(who) && !this.user(who))
            return { ok: false, why: "wf_why_person" };
        if (!a.interviewers.includes(who))
            a.interviewers.push(who);
        return { ok: true };
    }
    declareConflict(id, who) {
        const a = this.app(id);
        if (!a || !a.interviewers.includes(who))
            return { ok: false, why: "wf_why_person" };
        if (!a.conflicts.includes(who))
            a.conflicts.push(who);
        delete a.scores[who];
        return { ok: true };
    }
    score(id, who, scores) {
        const a = this.app(id);
        if (!a || a.end || a.stage !== "interview")
            return { ok: false, why: "wf_why_state" };
        if (!a.interviewers.includes(who))
            return { ok: false, why: "wf_why_interviewer" };
        if (a.conflicts.includes(who))
            return { ok: false, why: "wf_why_conflict" };
        if (!scores.length || scores.some((s) => !Number.isInteger(s) || s < 1 || s > WFR.recruiting.score_max))
            return { ok: false, why: "wf_why_score" };
        a.scores[who] = [...scores];
        return { ok: true };
    }
    /** Sealed until every interviewer without a conflict has scored: then the average of every score, in hundredths, rounded half up. */
    scores(id) {
        const a = this.app(id);
        if (!a)
            return null;
        const who = a.interviewers.filter((w) => !a.conflicts.includes(w));
        if (!who.length || who.some((w) => !a.scores[w]))
            return null;
        const all = who.flatMap((w) => a.scores[w]), sum = all.reduce((x, y) => x + y, 0);
        return Math.floor((sum * 200 + all.length) / (2 * all.length));
    }
    makeOffer(id, amount, start, by) {
        const a = this.app(id);
        if (!a || a.end || a.stage !== "offer")
            return { ok: false, why: "wf_why_state" };
        if (!this.boss(by) && this.reqs.find((r) => r.id === a.req)?.by !== by)
            return { ok: false, why: "wf_why_role" };
        if (!Number.isInteger(amount) || amount <= 0)
            return { ok: false, why: "wf_why_number" };
        if (!wfDayOk(start))
            return { ok: false, why: "wf_why_day" };
        this.offers = this.offers.filter((o) => !(o.app === id && o.state !== "accepted"));
        this.offers.push({ app: id, amount, start, by, approvedBy: null, state: "made", hire: null });
        return { ok: true };
    }
    offer(id) { return this.offers.find((o) => o.app === id && o.state !== "declined"); }
    approveOffer(id, by) {
        const o = this.offer(id);
        if (!o || o.state !== "made")
            return { ok: false, why: "wf_why_state" };
        if (o.by === by)
            return { ok: false, why: "wf_why_own" };
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        const pos = this.position(this.reqs.find((r) => r.id === this.app(id).req).position);
        if (o.amount > pos.budget && this.role(by) !== "owner")
            return { ok: false, why: "wf_why_owner_budget" };
        o.state = "approved";
        o.approvedBy = by;
        return { ok: true };
    }
    /** The applicant accepts: a hire from the start day into the requisition's position, with the joining checklist. */
    acceptOffer(id, e, by) {
        const a = this.app(id), o = this.offer(id);
        if (!a || !o || o.state !== "approved")
            return { ok: false, why: "wf_why_state" };
        const r = this.reqs.find((x) => x.id === a.req);
        // somebody may have moved into the position since the offer was made
        if (this.positionState(r.position, o.start) === "filled")
            return { ok: false, why: "wf_why_not_open" };
        const h = this.hire({ ref: "", name: a.name, kind: e.kind, day: o.start, position: r.position, country: e.country, reason: o.start < this.today() ? "offer" : "" }, by);
        if (!h.ok)
            return h;
        o.state = "accepted";
        o.hire = h.id;
        a.stage = "hired";
        r.state = "filled";
        for (const x of this.apps)
            if (x.req === r.id && !x.end && x.id !== a.id) {
                x.end = "rejected";
                x.why = "filled";
                x.endDay = this.today();
            }
        return { ok: true, id: h.id };
    }
    joiningStep(person, step, by) {
        const e = this.person(person);
        if (!e)
            return { ok: false, why: "wf_why_person" };
        if (!(WFH.checklists["joining"] ?? []).some((i) => i.id === step))
            return { ok: false, why: "wf_why_step" };
        if (by === person)
            return { ok: false, why: "wf_why_own" };
        if (!e.joining.includes(step))
            e.joining.push(step);
        return { ok: true };
    }
    /** Applicants who were not hired lose their details after the keep days; only counts stay. */
    purge() {
        let n = 0;
        for (const a of this.apps)
            if (a.end && !a.purged && a.endDay && dayNumber(this.today()) - dayNumber(a.endDay) >= WFR.recruiting.keep_days) {
                a.name = "";
                a.source = "";
                a.why = "";
                a.scores = {};
                a.purged = true;
                n++;
            }
        return n;
    }
    funnel(req) {
        const out = {};
        for (const s of [...WFR.recruiting.stages, ...WFR.recruiting.ends])
            out[s] = 0;
        for (const a of this.apps.filter((x) => x.req === req))
            out[a.end ?? a.stage] += 1;
        return out;
    }
    // ---- review cycles (HCM-004) -------------------------------------------------------------------------------------------------
    createCycle(name, from, to, by) {
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        if (!name.trim())
            return { ok: false, why: "wf_why_name" };
        if (!wfDayOk(from) || !wfDayOk(to) || to < from)
            return { ok: false, why: "wf_why_day" };
        const people = [...this.placedOn(from).values()].filter((p) => WFR.reviews.reviewed_kinds.includes(p.kind)).map((p) => p.id);
        const id = this.next("CYC");
        this.cycles.push({ id, name: name.trim(), from, to, phase: "setup", by, people, objectives: {}, self: {}, mgr: {}, excused: {}, calib: {} });
        return { ok: true, id, value: people.length };
    }
    cycle(id) { return this.cycles.find((c) => c.id === id); }
    nextPhase(id, by) {
        const c = this.cycle(id);
        if (!c)
            return { ok: false, why: "wf_why_state" };
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        const i = WFR.reviews.phases.indexOf(c.phase), to = WFR.reviews.phases[i + 1];
        if (!to)
            return { ok: false, why: "wf_why_state" };
        if (to === "released" && c.people.some((p) => !c.mgr[p] && !c.excused[p]))
            return { ok: false, why: "wf_why_reviews_left", value: c.people.filter((p) => !c.mgr[p] && !c.excused[p]).length };
        c.phase = to;
        return { ok: true };
    }
    setObjectives(id, person, list, by) {
        const c = this.cycle(id);
        if (!c || !c.people.includes(person))
            return { ok: false, why: "wf_why_person" };
        if (c.phase !== "setup" && c.phase !== "self")
            return { ok: false, why: "wf_why_phase" };
        if (by !== person && !this.above(by, person) && !this.boss(by))
            return { ok: false, why: "wf_why_scope" };
        if (!list.length || list.some((o) => !o.text.trim() || !Number.isInteger(o.weight) || o.weight <= 0) || list.reduce((a, o) => a + o.weight, 0) !== 10000)
            return { ok: false, why: "wf_why_weights" };
        c.objectives[person] = list.map((o) => ({ text: o.text.trim(), weight: o.weight }));
        return { ok: true };
    }
    rating(n) { return Number.isInteger(n) && n >= 1 && n <= WFR.reviews.rating_max; }
    selfReview(id, person, rating, by) {
        const c = this.cycle(id);
        if (!c || !c.people.includes(person))
            return { ok: false, why: "wf_why_person" };
        if (by !== person)
            return { ok: false, why: "wf_why_own_only" };
        if (c.phase !== "self")
            return { ok: false, why: "wf_why_phase" };
        if (!this.rating(rating))
            return { ok: false, why: "wf_why_score" };
        c.self[person] = rating;
        return { ok: true };
    }
    managerReview(id, person, rating, by) {
        const c = this.cycle(id);
        if (!c || !c.people.includes(person))
            return { ok: false, why: "wf_why_person" };
        if (by === person)
            return { ok: false, why: "wf_why_own" };
        if (this.placed(person)?.manager !== by)
            return { ok: false, why: "wf_why_manager" };
        if (c.phase !== "manager")
            return { ok: false, why: "wf_why_phase" };
        if (!this.rating(rating))
            return { ok: false, why: "wf_why_score" };
        c.mgr[person] = { rating, by };
        return { ok: true };
    }
    excuse(id, person, reason, by) {
        const c = this.cycle(id);
        if (!c || !c.people.includes(person))
            return { ok: false, why: "wf_why_person" };
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        if (by === person)
            return { ok: false, why: "wf_why_own" };
        if (!reason.trim())
            return { ok: false, why: "wf_why_reason" };
        c.excused[person] = reason.trim();
        return { ok: true };
    }
    calibrate(id, person, rating, reason, by) {
        const c = this.cycle(id);
        if (!c || !c.mgr[person])
            return { ok: false, why: "wf_why_person" };
        if (c.phase !== "calibration")
            return { ok: false, why: "wf_why_phase" };
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        if (by === person)
            return { ok: false, why: "wf_why_own" };
        if (!reason.trim())
            return { ok: false, why: "wf_why_reason" };
        if (!this.rating(rating))
            return { ok: false, why: "wf_why_score" };
        const was = c.calib[person]?.from ?? c.mgr[person].rating;
        c.calib[person] = { from: was, to: rating, reason: reason.trim(), by };
        c.mgr[person] = { ...c.mgr[person], rating };
        return { ok: true };
    }
    /** Counts by rating among the people a viewer may see: never a forced curve, never a ranking. */
    distribution(id, viewer) {
        const c = this.cycle(id), out = Array.from({ length: WFR.reviews.rating_max }, () => 0);
        if (!c)
            return out;
        for (const p of c.people) {
            const r = c.mgr[p];
            if (r && this.inScope(viewer, p, c.from))
                out[r.rating - 1] += 1;
        }
        return out;
    }
    // ---- skills and training (HCM-004) -------------------------------------------------------------------------------------------
    addSkill(id, name, by) { if (!this.boss(by))
        return { ok: false, why: "wf_why_role" }; if (!id.trim() || !name.trim())
        return { ok: false, why: "wf_why_name" }; if (this.skills.some((s) => s.id === id))
        return { ok: false, why: "wf_why_twice" }; this.skills.push({ id, name: name.trim() }); return { ok: true, id }; }
    setLevel(person, skill, level, by) {
        if (!this.skills.some((s) => s.id === skill))
            return { ok: false, why: "wf_why_skill" };
        if (by === person)
            return { ok: false, why: "wf_why_own" };
        if (!this.boss(by) && !this.above(by, person))
            return { ok: false, why: "wf_why_scope" };
        if (!Number.isInteger(level) || level < 1 || level > WFR.skills.levels)
            return { ok: false, why: "wf_why_score" };
        this.levels = this.levels.filter((l) => !(l.person === person && l.skill === skill));
        this.levels.push({ person, skill, level, by, day: this.today() });
        return { ok: true };
    }
    addCourse(c, by) {
        if (!this.boss(by))
            return { ok: false, why: "wf_why_role" };
        if (!c.id.trim() || !c.name.trim())
            return { ok: false, why: "wf_why_name" };
        if (c.months !== null && (!Number.isInteger(c.months) || c.months < 1))
            return { ok: false, why: "wf_why_number" };
        if (this.courses.some((x) => x.id === c.id))
            return { ok: false, why: "wf_why_twice" };
        this.courses.push({ ...c, name: c.name.trim() });
        return { ok: true, id: c.id };
    }
    complete(person, course, day, by) {
        if (!this.courses.some((c) => c.id === course))
            return { ok: false, why: "wf_why_course" };
        if (!this.person(person))
            return { ok: false, why: "wf_why_person" };
        if (!wfDayOk(day) || day > this.today())
            return { ok: false, why: "wf_why_day" };
        if (by === person && !this.boss(by))
            return { ok: false, why: "wf_why_own" };
        this.done.push({ person, course, day, by });
        return { ok: true };
    }
    /** The day a completion stops counting (null when the course never lapses). */
    validUntil(course, day) { const c = this.courses.find((x) => x.id === course); return c?.months ? wfAddMonths(day, c.months) : null; }
    lastDone(person, course, day) { return this.done.filter((d) => d.person === person && d.course === course && d.day <= day).map((d) => d.day).sort().pop() ?? null; }
    /** Required courses a person in scope lacks on a day: never done, or lapsed (with the day it lapsed). */
    gaps(viewer, day = this.today()) {
        const out = [];
        for (const p of this.scope(viewer, day))
            for (const c of this.position(p.position)?.courses ?? []) {
                const last = this.lastDone(p.id, c, day), until = last ? this.validUntil(c, last) : null;
                if (!last)
                    out.push({ person: p.id, course: c, lapsed: null });
                else if (until && until <= day)
                    out.push({ person: p.id, course: c, lapsed: until });
            }
        return out;
    }
    /** Completions that lapse soon, at LynkHR's reminder steps (60, 30, 7 and 0 days). */
    expiring(viewer, day = this.today()) {
        const out = [];
        for (const p of this.scope(viewer, day))
            for (const c of this.position(p.position)?.courses ?? []) {
                const last = this.lastDone(p.id, c, day), until = last ? this.validUntil(c, last) : null;
                if (!until)
                    continue;
                const st = expiryStage(WFH, until, day);
                if (st !== null && st !== "expired")
                    out.push({ person: p.id, course: c, until, stage: st });
            }
        return out;
    }
}
