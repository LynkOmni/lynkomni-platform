/** A security company watching for its clients (LynkCCTV's external side; CCTV UPDATE, master blueprint section 89; rules in
 *  catalog/cctv.v1.json monitoring). It sees only what each owner opened to it (LiveCameraWatch.outsider), keeps its own cases, and never
 *  writes in a client's records: what it did goes to the client through told, handed in. LynkOmni never calls the police by itself. */
import { CCTV_RULES } from "./cctv.generated.js";
import { cmNo } from "./camlive.js";
export class LiveMonitoring {
    company;
    people;
    clients;
    now;
    told;
    cases = [];
    constructor(company, people, clients, now, told = () => undefined) {
        this.company = company;
        this.people = people;
        this.clients = clients;
        this.now = now;
        this.told = told;
    }
    client(id) { return this.clients.find((c) => c.id === id); }
    case_(client, alarm) { return this.cases.find((c) => c.client === client && c.alarm === alarm); }
    may(by) { return this.people.some((p) => p.id === by); }
    /** Alarms of every client that nobody here has finished, the worst first, then the oldest. */
    open() {
        const L = Object.keys(CCTV_RULES.levels), t = this.now(), W = CCTV_RULES.monitoring.waits_s;
        return this.clients.flatMap((client) => client.watch.outsider(this.company).alarms.map((id) => client.watch.a.alarms.find((a) => a.id === id)).filter((a) => a.level !== "care" && !this.case_(client.id, a.id)?.done).map((alarm) => ({ client, alarm, over: !this.case_(client.id, alarm.id) && t - alarm.t > (W[alarm.level] ?? Infinity) })))
            .sort((a, b) => L.indexOf(a.alarm.level) - L.indexOf(b.alarm.level) || a.alarm.t - b.alarm.t);
    }
    take(client, alarm, by) {
        if (!this.may(by))
            return cmNo("not_allowed");
        const was = this.case_(client, alarm);
        if (was)
            return was.by === by ? { ok: true, id: was.id } : { ok: false, why: "somebody_has_it", who: was.by };
        if (!this.open().some((o) => o.client.id === client && o.alarm.id === alarm))
            return cmNo("no_alarm");
        const id = `md${this.cases.length + 1}`;
        this.cases.push({ id, client, alarm, by, t: this.now(), looked: null, calls: [], sent: null, done: null });
        return { ok: true, id };
    }
    /** A lead may give a case to another operator, so nothing waits for somebody who went home. */
    pass(id, to, by) { const c = this.cases.find((x) => x.id === id); if (!c || c.done)
        return cmNo("no_case"); if (!this.may(to))
        return cmNo("no_person"); if (c.by !== by && this.people.find((p) => p.id === by)?.role !== "lead")
        return cmNo("not_yours"); c.by = to; return { ok: true, id }; }
    mine(id, by) { const c = this.cases.find((x) => x.id === id); return !c || c.done ? { no: cmNo("no_case") } : c.by !== by ? { no: cmNo("not_yours") } : { c }; }
    look(id, by) { const { c, no } = this.mine(id, by); if (!c)
        return no; const k = this.client(c.client), a = k.watch.a.alarms.find((x) => x.id === c.alarm); if (!k.watch.outsider(this.company).live.includes(a.camera))
        return cmNo("not_opened"); c.looked ??= this.now(); return { ok: true, id }; }
    /** Who is called next: the owner's order, everybody at most two times; null when nobody is left. */
    next(id) { const c = this.cases.find((x) => x.id === id), all = this.client(c.client).call; return all.length && c.calls.length < all.length * CCTV_RULES.monitoring.rounds ? all[c.calls.length % all.length] : null; }
    called(id, got, by) { const { c, no } = this.mine(id, by); if (!c)
        return no; if (c.looked === null)
        return cmNo("look_first"); const who = this.next(id); if (!who)
        return cmNo("nobody_left"); c.calls.push({ who, t: this.now(), got }); return { ok: true, id }; }
    send(id, by) { const { c, no } = this.mine(id, by); if (!c)
        return no; if (!this.client(c.client).guard)
        return cmNo("not_agreed"); if (c.looked === null)
        return cmNo("look_first"); c.sent ??= this.now(); return { ok: true, id }; }
    finish(id, what, note, by) {
        const { c, no } = this.mine(id, by);
        if (!c)
            return no;
        if (c.looked === null)
            return cmNo("look_first");
        if (!note.trim())
            return cmNo("reason_missing");
        if (what === "real" && !c.sent && !c.calls.some((x) => x.got) && c.calls.length < this.client(c.client).call.length)
            return cmNo("tell_somebody");
        c.done = { t: this.now(), what, note: note.trim() };
        this.told(c);
        return { ok: true, id };
    }
    /** What a client reads for a time: how many alarms, how long the first look took on average (whole seconds), and how many were nothing. */
    report(client, from, until) {
        const L = this.cases.filter((c) => c.client === client && c.done && c.t >= from && c.t < until), W = L.map((c) => c.looked - this.client(client).watch.a.alarms.find((a) => a.id === c.alarm).t);
        return { alarms: L.length, wait_s: W.length ? Math.floor(W.reduce((n, x) => n + x, 0) / W.length) : null, nothing: L.filter((c) => c.done.what === "false").length };
    }
}
