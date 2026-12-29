/** LynkGuard's working engine (section 7B; LOCATION UPDATE, master blueprint section 91; rules in catalog/protection.v1.json, read
 *  through ts/src/guarding.generated.ts, on the shared location core). The owner sets the protection beforehand; the engine notices
 *  when it is broken, runs theft mode, recovery links and the safe stop. It works alone; alarms go to LynkSentry only through
 *  onAlarm, handed in. An alarm is never an accusation, and nothing here contacts the police. */
import { GUARDING } from "./guarding.generated.js";
import { locDistanceM, locReportEvery, locSilence, locZoneMoves } from "./location.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
const GG = GUARDING.guard, GUA_T = GUARDING.theft, GS = GUARDING.safe_stop;
const gdNo = (why) => ({ ok: false, why });
const gdDigest = (s) => shaHex(sha256(shaUtf8(s)));
export class LiveGuard {
    people;
    now;
    items = [];
    alarms = [];
    links = [];
    stops = [];
    onAlarm = () => undefined;
    said = new Set();
    n = 0;
    constructor(people, now) {
        this.people = people;
        this.now = now;
    }
    may(who, roles) { const r = this.people.find((p) => p.id === who)?.role; return !!r && roles.includes(r); }
    item(unit) { return this.items.find((i) => i.unit === unit); }
    // ---- what the owner sets beforehand
    protect(x) {
        if (!this.may(x.by, GG.protect))
            return gdNo("not_allowed");
        const m = x.moved_m ?? GG.moved_m, h = x.hours;
        if (!Number.isSafeInteger(m) || m < GG.moved_m_range[0] || m > GG.moved_m_range[1])
            return gdNo("distance");
        if (h && ![h.from_min, h.to_min].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 1440))
            return gdNo("hours");
        const was = this.item(x.unit);
        const it = { unit: x.unit, kind: x.kind, moved_m: m, hours: h ?? null, zone: x.zone ?? null, trusted: [...(x.trusted ?? [])], certified_stop: x.certified_stop ?? false, armed: was?.armed ?? null, theft: was?.theft ?? null };
        this.items = [...this.items.filter((i) => i.unit !== x.unit), it];
        return { ok: true };
    }
    arm(unit, place, by) {
        const i = this.item(unit);
        if (!i)
            return gdNo("not_protected");
        if (!this.may(by, GG.arm))
            return gdNo("not_allowed");
        i.armed = { t: this.now(), place, by };
        return { ok: true };
    }
    disarm(unit, by) {
        const i = this.item(unit);
        if (!i)
            return gdNo("not_protected");
        if (!this.may(by, GG.arm))
            return gdNo("not_allowed");
        i.armed = null;
        return { ok: true };
    }
    // ---- noticing
    say(unit, alarm, t, once) {
        const key = `${unit}|${alarm}|${once}`;
        if (this.said.has(key))
            return null;
        this.said.add(key);
        const a = { id: `a${++this.n}`, unit, alarm, level: GUARDING.alarms[alarm].level, t, ended: null };
        this.alarms.push(a);
        this.onAlarm(a);
        return a;
    }
    /** Reads one stretch of positions and the hardware's own signals. Reading the same stretch again says nothing new. */
    watch(unit, kept, signals = []) {
        const i = this.item(unit), out = [];
        if (!i)
            return [];
        for (const s of signals)
            out.push(this.say(unit, s.alarm, s.t, String(s.t)));
        let bad = 0, away = 0, awayAt = 0, off = true;
        for (const x of kept) {
            bad = x.state === "device_suspects" || x.state === "jump" ? bad + 1 : 0;
            if (bad === GG.jam_fixes)
                out.push(this.say(unit, "jamming", x.t, String(Math.floor(x.t / 3600))));
            if (x.state !== "ok")
                continue;
            if (i.armed && x.t > i.armed.t) {
                const gone = locDistanceM(i.armed.place, [x.lat, x.lon]) - x.acc_m > i.moved_m;
                if (gone) {
                    if (!away) {
                        awayAt = x.t;
                        off = true;
                    }
                    away++;
                    off = off && x.engine_on === false;
                }
                else
                    away = 0;
                if (away === 2)
                    out.push(this.say(unit, off ? "towed" : "moved_without_owner", awayAt, String(i.armed.t)));
            }
            else if (!i.armed && i.hours && (x.speed_mms ?? 0) > 0) {
                const min = ((Math.floor(x.t / 60) + i.hours.offset_min) % 1440 + 1440) % 1440, { from_min: f, to_min: to } = i.hours;
                const inside = f <= to ? min >= f && min < to : min >= f || min < to;
                if (!inside)
                    out.push(this.say(unit, "after_hours", x.t, String(Math.floor((x.t / 60 + i.hours.offset_min - to) / 1440)))); // once a night
            }
        }
        if (i.zone)
            for (const m of locZoneMoves(kept, i.zone))
                if (m.what === "left")
                    out.push(this.say(unit, "zone_breach", m.t, String(m.t)));
        return out.filter((a) => a !== null);
    }
    /** Said once for each silence; a unit whose last word was an empty battery has not gone silent. */
    silent(unit, last_t, every_s, battery = null) {
        return this.item(unit) && locSilence(last_t, every_s, this.now(), battery) === "silent" ? this.say(unit, "gone_silent", this.now(), String(last_t)) : null;
    }
    /** It was me: from the owner, a manager or a trusted contact of that unit. The alarm stays in the record, and the watch stops. */
    itWasMe(alarm, by) {
        const a = this.alarms.find((x) => x.id === alarm), i = a && this.item(a.unit);
        if (!a || !i)
            return gdNo("no_alarm");
        if (!this.may(by, GG.protect) && !i.trusted.includes(by))
            return gdNo("not_allowed");
        if (!a.ended)
            a.ended = { by, t: this.now() };
        i.armed = null;
        return { ok: true };
    }
    // ---- theft mode and recovery
    theft(unit, on, by) {
        const i = this.item(unit);
        if (!i)
            return gdNo("not_protected");
        if (!this.may(by, GUA_T.on))
            return gdNo("not_allowed");
        i.theft = on ? i.theft ?? { t: this.now(), by } : null;
        if (!on)
            for (const l of this.links)
                if (l.unit === unit)
                    l.stopped = true;
        return { ok: true };
    }
    reportEvery(unit, tier, moving, battery = null) {
        return locReportEvery(tier, moving, battery, !!this.item(unit)?.theft);
    }
    /** A link for the police or a recovery partner: one unit, only in theft mode, only for its hours. The secret is shown once. */
    link(unit, hours, to, by, secret) {
        const i = this.item(unit);
        if (!i?.theft)
            return gdNo("not_in_theft_mode");
        if (!this.may(by, GUA_T.on))
            return gdNo("not_allowed");
        if (!Number.isSafeInteger(hours) || hours < 1 || hours > GUA_T.link_hours_max)
            return gdNo("hours");
        if (!to.trim())
            return gdNo("who_missing");
        if (secret.length < 32)
            return gdNo("secret_short");
        const id = `l${++this.n}`;
        this.links.push({ id, unit, digest: gdDigest(secret), ends: this.now() + hours * 3600, stopped: false, to: to.trim(), opened: 0 });
        return { ok: true, id };
    }
    /** The unit a link opens, or null. A wrong, ended or stopped link gives the same answer. */
    openLink(secret) {
        const l = this.links.find((x) => x.digest === gdDigest(secret));
        if (!l || l.stopped || l.ends <= this.now())
            return null;
        l.opened++;
        return { unit: l.unit, ends: l.ends };
    }
    stopLink(id, by) {
        const l = this.links.find((x) => x.id === id);
        if (!l)
            return gdNo("no_link");
        if (!this.may(by, GUA_T.on))
            return gdNo("not_allowed");
        l.stopped = true;
        return { ok: true };
    }
    // ---- the safe stop
    /** What stands in the way right now. Standing still is the fitting's own fresh word, never worked out from an old position. */
    stopProblems(unit, live) {
        const i = this.item(unit), out = [];
        if (!i)
            return ["not_protected"];
        if (!GS.kinds.includes(i.kind))
            out.push("never_for_this_kind");
        if (!i.certified_stop)
            out.push("not_certified");
        if (!live.online)
            out.push("offline");
        if (live.speed_mms === null || live.speed_t > this.now() || this.now() - live.speed_t > GS.still_s)
            out.push("speed_unknown");
        else if (live.speed_mms > 0)
            out.push("moving");
        return out;
    }
    askStop(unit, by, pin_ok, reason, live) {
        if (!this.may(by, GS.ask))
            return gdNo("not_allowed");
        if (!pin_ok)
            return gdNo("pin");
        if (!reason.trim())
            return gdNo("reason_missing");
        const problems = this.stopProblems(unit, live);
        if (problems.length)
            return { ok: false, why: problems[0], problems };
        if (this.stops.some((s) => s.unit === unit && (s.state === "asked" || s.state === "sent")))
            return gdNo("already_asked");
        const id = `s${++this.n}`, t = this.now();
        this.stops.push({ id, unit, by, reason: reason.trim(), second: null, state: "asked", asked: t, log: [{ t, state: "asked", by }] });
        return { ok: true, id };
    }
    /** The second person. Everything is looked at again, because it may have driven off meanwhile. */
    agreeStop(id, by, pin_ok, live) {
        const s = this.stops.find((x) => x.id === id);
        if (!s || s.state !== "asked")
            return gdNo("not_asked");
        if (!this.may(by, GS.second))
            return gdNo("not_allowed");
        if (by === s.by)
            return gdNo("same_person");
        if (!pin_ok)
            return gdNo("pin");
        if (this.now() - s.asked > GS.wait_s) {
            this.stopTo(s, "dropped", "system");
            return gdNo("too_late");
        }
        const problems = this.stopProblems(s.unit, live);
        if (problems.length) {
            this.stopTo(s, "dropped", "system");
            return { ok: false, why: problems[0], problems };
        }
        s.second = by;
        this.stopTo(s, "sent", by);
        return { ok: true };
    }
    /** The fitting's own answer, the only thing that makes a stop confirmed or failed. */
    stopAnswer(id, done) {
        const s = this.stops.find((x) => x.id === id);
        if (!s || s.state !== "sent")
            return gdNo("not_sent");
        this.stopTo(s, done ? "confirmed" : "failed", "fitting");
        return { ok: true };
    }
    stopTo(s, state, by) { s.state = state; s.log.push({ t: this.now(), state, by }); }
}
