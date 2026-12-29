/** A health device and the cloud (MED, section 121; services/health.py is the other side). The device works for days alone: everything it
 *  writes stands in its own log first. When there is internet it brings what the cloud does not have, then takes what the others wrote.
 *  An entry leaves the queue only when the cloud names it. One that the cloud set aside is shown with its reason and stays in the log.
 *  Sending again never writes anything twice, and a failed round loses nothing: it waits a little longer each time and tries again. */
import { HEALTH_CLOUD } from "./healthcloud.generated.js";
export class LiveMedSync {
    M;
    door;
    now;
    got;
    aside;
    away = new Set();
    at;
    busy = null;
    fails = 0;
    nextTry = 0;
    clockAhead = false;
    constructor(M, door, now, kept = { got: [], aside: [], at: 0 }) {
        this.M = M;
        this.door = door;
        this.now = now;
        this.got = new Set(kept.got);
        this.aside = new Map(kept.aside);
        this.at = kept.at;
    }
    /** What the device writes down beside its log, so a restart goes on from here. */
    keep() { return { got: [...this.got], aside: [...this.aside], at: this.at }; }
    queue() { return this.M.log.all().filter((o) => !this.got.has(o.id) && !this.aside.has(o.id)); }
    setAside() { return [...this.aside].map(([id, why]) => ({ id, why })); }
    state(id) { return this.got.has(id) ? "accepted" : this.aside.has(id) ? "failed" : this.away.has(id) ? "sent" : "queued"; }
    due() { return this.now() >= this.nextTry; }
    /** One round. Two rounds never run at once. False when the internet went away; nothing is lost and the next one starts where this ended. */
    round() { return (this.busy ??= this.go().finally(() => { this.busy = null; })); }
    async go() {
        try {
            for (let q = this.queue(); q.length; q = this.queue()) {
                const l = q.slice(0, HEALTH_CLOUD.most_in_a_batch);
                this.away = new Set(l.map((o) => o.id));
                const r = await this.door.take(l);
                this.clockAhead = r.clock_ahead;
                let moved = 0;
                for (const id of r.got)
                    if (this.away.has(id)) {
                        this.got.add(id);
                        moved++;
                    }
                for (const x of r.aside)
                    if (x.id && this.away.has(x.id)) {
                        this.aside.set(x.id, x.why);
                        moved++;
                    }
                this.away = new Set();
                if (!moved)
                    throw new Error("the cloud named nothing");
            }
            for (let more = true; more;) {
                const r = await this.door.give(this.at);
                this.M.join(r.entries);
                for (const o of r.entries) {
                    this.got.add(o.id);
                    this.aside.delete(o.id);
                }
                more = r.more && r.at > this.at;
                this.at = Math.max(this.at, r.at);
            }
            this.fails = 0;
            this.nextTry = 0;
            return true;
        }
        catch {
            this.away = new Set();
            this.nextTry = this.now() + Math.min(300_000, 5_000 * 2 ** this.fails++);
            return false;
        }
    }
}
export class LiveMedNames {
    S;
    M;
    door;
    wait;
    busy = false;
    constructor(S, M, door, wait = []) {
        this.S = S;
        this.M = M;
        this.door = door;
        this.wait = wait;
    }
    hand(p, name, born) { this.wait.push({ p, name: name.trim(), born }); }
    /** What a restart needs; on a real device it stands in its encrypted database. */
    waiting() { return this.wait; }
    async flush() {
        if (this.busy)
            return false;
        this.busy = true;
        try {
            for (const x of [...this.wait]) {
                const o = this.M.of(x.p, "patient")[0];
                if (!o || this.S.state(o.id) !== "accepted")
                    continue;
                await this.door.handName(x.p, x.name, x.born);
                this.wait = this.wait.filter((y) => y !== x);
            }
            return true;
        }
        catch {
            return false;
        }
        finally {
            this.busy = false;
        }
    }
}
/** The cloud's lists on a staff tablet. Nothing asked here is written down on the device: it is held for the person who asked, and gone at
 *  Lock, at the next person's record and when another member of staff signs in. The cloud checks every right again. */
export class LiveMedDesk {
    M;
    door;
    online;
    after;
    list = [];
    held = null;
    turn = 0;
    constructor(M, door, online, after = async () => undefined) {
        this.M = M;
        this.door = door;
        this.online = online;
        this.after = after;
    }
    shown(by, p = "") { return this.held?.by === by && this.held.what.p === p ? this.held.what : null; }
    clear() { this.turn++; this.held = null; this.list = []; }
    async ask(f, keep) {
        if (!this.online())
            return { ok: false, why: "offline" };
        const turn = this.turn;
        try {
            const v = await f();
            if (turn === this.turn)
                keep(v);
            return { ok: true };
        }
        catch (e) {
            const w = e instanceof Error ? e.message : "";
            return { ok: false, why: ["role", "not_shared", "unknown", "reason"].includes(w) ? w : "offline" };
        }
    }
    /** Only the clinical lead and the owner see what did not fit, and only the clinical lead settles it. */
    leads(by) { return ["clinical_lead", "owner"].includes(this.M.roleOf(by) ?? ""); }
    load(by) { return this.leads(by) ? this.ask(() => this.door.asides(by), (l) => { this.list = l; }) : Promise.resolve({ ok: false, why: "role" }); }
    /** A changed entry, a wrong device or something unreadable is never taken in over what is there. */
    mayTake(a) { return a.why === "role" || a.why === "person_unknown"; }
    async settle(by, ref, takeIn) {
        const a = this.list.find((x) => x.ref === ref);
        if (this.M.roleOf(by) !== "clinical_lead")
            return { ok: false, why: "role" };
        if (!a || (takeIn && !this.mayTake(a)))
            return { ok: false, why: "unknown" };
        const r = await this.ask(() => this.door.settle(by, ref, takeIn), () => { this.list = this.list.filter((x) => x.ref !== ref); });
        if (r.ok)
            await this.after();
        return r;
    }
    code(by, p) { return this.M.can(by, "register") ? this.ask(() => this.door.personCode(by, p), (code) => { this.held = { by, what: { kind: "code", p, code } }; }) : Promise.resolve({ ok: false, why: "role" }); }
    elsewhere(by, p) { return this.ask(() => this.door.elsewhere(by, p), (places) => { this.held = { by, what: { kind: "elsewhere", p, places } }; }); }
    card(by, code, why) {
        if (!this.M.can(by, "break_glass"))
            return Promise.resolve({ ok: false, why: "role" });
        if (!why.trim())
            return Promise.resolve({ ok: false, why: "reason" });
        return this.ask(() => this.door.emergency(by, code.replace(/[\s-]/g, "").toUpperCase(), why.trim()), (facts) => { this.held = { by, what: { kind: "card", p: "", facts } }; });
    }
}
/** An allergy another place wrote that nobody wrote here yet. */
export const medNewAllergies = (places, here) => [...new Set(places.flatMap((x) => x.entries.filter((o) => o.kind === "allergy").map((o) => String(o.d.to).toLowerCase())))].filter((a) => !here.some((h) => h.toLowerCase() === a)).sort();
/** A stand-in for the cloud in demos and tests: the same answers as services/health.py for one place, kept in memory only. */
export class MedSandCloud {
    newCode;
    online;
    log = [];
    shared = new Map();
    cards = new Map();
    looks = [];
    aside = [];
    constructor(newCode, online = () => true) {
        this.newCode = newCode;
        this.online = online;
    }
    net() { if (!this.online())
        throw new Error("offline"); }
    async take(l) { this.net(); for (const o of l)
        if (!this.log.some((x) => x.id === o.id))
            this.log.push(o); return { got: l.map((o) => o.id), aside: [], clock_ahead: false }; }
    async give(after) { this.net(); return { entries: this.log.slice(after), at: this.log.length, more: false }; }
    async asides() { this.net(); return [...this.aside]; }
    async settle(_by, ref, takeIn) { this.net(); const a = this.aside.find((x) => x.ref === ref); if (!a)
        throw new Error("unknown"); if (takeIn)
        this.log.push(a.entry); this.aside = this.aside.filter((x) => x !== a); }
    async personCode(_by, _p) { this.net(); return this.newCode(); }
    async elsewhere(by, p) { this.net(); const l = this.shared.get(p); if (!l)
        throw new Error("not_shared"); this.looks.push({ by, why: null }); return l; }
    async emergency(by, code, why) { this.net(); const c = this.cards.get(code); if (!c)
        throw new Error("unknown"); this.looks.push({ by, why }); return c; }
}
