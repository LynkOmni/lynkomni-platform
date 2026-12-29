/** People sent out to work, kept safe (section 7B, blueprint 68.14 staff safety for LynkVote; rules in catalog/protection.v1.json
 *  teams), on LiveSentry. The same for every service: polling staff, visits, deliveries, rounds. Each person says they are fine at
 *  set times and when they are back; someone not heard from is reminded, then becomes an incident. Only the time and the way someone
 *  answered are kept, never where they are. It brings in no other service. */
import { GUARDING } from "./guarding.generated.js";
const TE = GUARDING.teams;
const otNo = (why) => ({ ok: false, why });
export class LiveTeams {
    desk;
    ask;
    teams = [];
    n = 0;
    constructor(desk, ask = () => undefined) {
        this.desk = desk;
        this.ask = ask;
    }
    role(who) { return this.desk.people.find((p) => p.id === who)?.role ?? ""; }
    may(who) { return TE.plan.includes(this.role(who)); }
    team(id) { return this.teams.find((x) => x.id === id); }
    member(id, who) { const x = this.team(id), m = x?.members.find((y) => y.id === who); return x && m && !x.kept ? [x, m] : null; }
    /** Plans a team: who goes where, how often they say they are fine and when they are due back. Everyone is asked to agree. */
    plan(by, d) {
        const people = [...new Set(d.people)], now = this.desk.now();
        if (!this.may(by))
            return otNo("not_allowed");
        if (!TE.kinds.includes(d.kind) || !TE.carry.includes(d.carry))
            return otNo("kind");
        if (!d.place.trim())
            return otNo("place_missing");
        if (people.length < TE.people[0])
            return otNo("nobody");
        if (people.length > TE.people[1])
            return otNo("too_many");
        if (people.length < 2 && TE.two_people.includes(d.carry))
            return otNo("two_people");
        if (!Number.isSafeInteger(d.every_s) || d.every_s < TE.every_s[0] || d.every_s > (people.length === 1 ? TE.alone_every_s : TE.every_s[1]))
            return otNo("every");
        if (!Number.isSafeInteger(d.back_by) || d.back_by <= now || d.back_by > now + TE.span_s)
            return otNo("back_by");
        if (people.some((p) => this.teams.some((x) => !x.ended && x.members.some((m) => m.id === p && m.back === null))))
            return otNo("already_out");
        const x = { id: `t${++this.n}`, kind: d.kind, carry: d.carry, place: d.place.trim(), by, made: now, left: null, every: d.every_s, ended: null, kept: null,
            members: people.map((id) => ({ id, agreed: null, heard: [], back: null, until: d.back_by, asked: 0, incident: null })) };
        this.teams.push(x);
        for (const p of people)
            this.ask(p, x);
        return { ok: true, id: x.id };
    }
    /** The person's own yes. Nobody says it for them. */
    agree(id, who) {
        const f = this.member(id, who);
        if (!f || f[0].ended)
            return otNo("no_team");
        f[1].agreed ??= this.desk.now();
        return { ok: true };
    }
    /** The team sets off once everyone agreed; from now on the times count. */
    leave(id, by) {
        const x = this.team(id), t = this.desk.now();
        if (!x || x.ended)
            return otNo("no_team");
        if (x.left !== null)
            return { ok: true, id };
        if (!this.may(by) && !x.members.some((m) => m.id === by))
            return otNo("not_allowed");
        if (x.members.some((m) => m.agreed === null))
            return otNo("not_agreed");
        x.left = t;
        for (const m of x.members)
            m.heard.push({ t, way: "app", by, what: "left", text: "" });
        return { ok: true, id };
    }
    /** When this person is next expected to say something: after the set time, and at the latest when they are due back. */
    due(id, who) {
        const f = this.member(id, who);
        if (!f || f[0].ended || f[0].left === null || f[1].back !== null)
            return null;
        const last = Math.max(...f[1].heard.map((h) => h.t));
        return last >= f[1].until ? last + TE.alone_every_s : Math.min(last + this.every(f[0]), f[1].until);
    }
    /** Once only one person is still out, they are alone: they are asked at least every hour, however the team started. */
    every(x) { return x.members.filter((m) => m.back === null).length === 1 ? Math.min(x.every, TE.alone_every_s) : x.every; }
    state(id, who) {
        const f = this.member(id, who);
        if (!f)
            return null;
        if (this.desk.incidents.some((i) => !i.closed && i.kind === "sos" && i.about === who))
            return "help";
        if (f[1].back !== null)
            return "back";
        const due = this.due(id, who), t = this.desk.now();
        if (due === null)
            return "asked";
        return t < due ? "fine" : t < due + TE.late_s ? "due" : t < due + TE.urgent_s ? "late" : "urgent";
    }
    /** "I am fine", "I am back" or "I need longer", by any way. `t` is when it was sent: a message that arrives late counts from then. */
    say(id, who, what, way = "app", t = this.desk.now()) { return this.put(id, who, who, what, way, t, ""); }
    longer(id, who, by_s, reason) {
        const f = this.member(id, who);
        if (!f || f[0].ended || f[0].left === null || f[1].back !== null)
            return otNo("no_team");
        if (!Number.isSafeInteger(by_s) || by_s <= 0 || by_s > TE.longer_s)
            return otNo("longer");
        if (!reason.trim())
            return otNo("reason_missing");
        const r = this.put(id, who, who, "longer", "app", this.desk.now(), reason.trim());
        if (r.ok)
            f[1].until = Math.max(f[1].until, this.desk.now()) + by_s;
        return r;
    }
    /** Someone at the desk spoke to them: kept under the name of who did, with how they know. */
    spoke(id, by, who, what, how) {
        if (!this.may(by) || by === who)
            return otNo("not_allowed");
        return how.trim() ? this.put(id, who, by, what, "call", this.desk.now(), how.trim()) : otNo("reason_missing");
    }
    put(id, who, by, what, way, t, text) {
        const f = this.member(id, who), now = this.desk.now();
        if (!f || f[0].ended || f[0].left === null)
            return otNo("no_team");
        if (!TE.ways.includes(way))
            return otNo("way");
        if (!Number.isSafeInteger(t))
            return otNo("time");
        const [x, m] = f, at = Math.max(x.left, t > now + TE.future_s ? now : Math.min(t, now));
        if (m.heard.some((h) => h.t === at && h.what === what && h.by === by))
            return { ok: true, id }; // the same message by a second way
        if (m.back !== null && what !== "back")
            return otNo("already_back");
        m.heard.push({ t: at, way, by, what, text });
        m.heard.sort((a, b) => a.t - b.t);
        m.asked = 0;
        if (what === "back")
            m.back ??= at;
        const due = this.due(id, who);
        if (m.incident && (m.back !== null || (due !== null && due > now))) {
            this.desk.heard(m.incident, who);
            m.incident = null;
        } // an old message proves nothing about now
        if (x.members.every((y) => y.back !== null))
            x.ended = { t: now, by: who, text: "" };
        return { ok: true, id };
    }
    /** Reminds whoever is due, then raises them in LynkSentry, then raises them as urgent. After 30 days only the numbers are left. */
    tick() {
        let n = 0;
        const t = this.desk.now();
        for (const x of this.teams) {
            if (x.ended) {
                if (!x.kept && t - x.ended.t >= TE.keep_days * 86400) {
                    x.kept = this.count(x);
                    x.members = [];
                    x.ended.by = "";
                    x.by = "";
                    x.ended.text = "";
                }
                continue;
            }
            for (const m of x.members) {
                const due = this.due(x.id, m.id);
                if (due === null || t < due)
                    continue;
                if (t - m.asked >= TE.remind_s) {
                    m.asked = t;
                    this.ask(m.id, x);
                    n++;
                }
                for (const [after, level] of [[TE.late_s, "warning"], [TE.urgent_s, "urgent"]]) {
                    if (t < due + after)
                        continue;
                    const r = this.desk.raise({ id: `team:${x.id}:${m.id}:${due}:${level}`, about: m.id, alarm: "gone_silent", level, t: Math.min(t, due + after) });
                    m.incident = r.id ?? m.incident;
                }
            }
        }
        return n;
    }
    count(x) {
        return { people: x.members.length, late: x.members.filter((m) => this.desk.incidents.some((i) => i.alarms.some((a) => a.id.startsWith(`team:${x.id}:${m.id}:`)))).length };
    }
    figures(id) { const x = this.team(id); return x ? x.kept ?? this.count(x) : null; }
    /** Ends a team while someone is not back yet: only an owner or manager, with a reason, and never while someone needs help. */
    end(id, by, reason) {
        const x = this.team(id);
        if (!x || x.ended)
            return otNo("no_team");
        if (!["owner", "manager"].includes(this.role(by)))
            return otNo("not_allowed");
        if (x.members.some((m) => this.state(id, m.id) === "help"))
            return otNo("someone_needs_help");
        if (!reason.trim())
            return otNo("reason_missing");
        x.ended = { t: this.desk.now(), by, text: reason.trim() };
        return { ok: true, id };
    }
}
