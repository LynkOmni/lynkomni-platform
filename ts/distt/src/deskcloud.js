/** LynkBooking at a desk of the business (section 8; BOOKING UPDATE, master blueprint 64): the Business app, the front desk, the ticket checker, the kiosk and the board on the live
 *  bookings of services/bookings.py. The device runs the same engine on its own copy, so selling, letting in, moving and cancelling go on without internet. Each act is kept here in
 *  its order, with its time and who did it, until the cloud has it; the same act sent twice counts once. The cloud answers each one, and then its own list takes the place of the copy.
 *  A sale that met another one is never dropped: it waits for a manager. A name typed here goes to the cloud's vault, never into an event. */
import { LiveBookingPlus } from "./bookplus.js";
import { LiveBooking } from "./booklive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { keepValue, keptValue } from "./storage.js";
const DK_MOST = 200, dkKey = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
export const dkBox = (business) => { const k = `lynkomni.desk.v1.${business}`; return { keep: (s) => keepValue(k, s), kept: () => keptValue(k) }; };
/** A ticket's code as the cloud keeps it: bound to the business, however it was typed. */
export const dkDigest = (business) => (code) => shaHex(sha256(shaUtf8(`${business}|${code.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "")}`)));
/** The engine of a desk: every act that went well is also told to `send`. */
export class DeskBooking extends LiveBooking {
    send;
    deep = 0; /** Made here, by the act that made it. */
    made = new Map(); /** The cloud's id of what was made here. */
    called = new Map(); /** Held here and not sold yet. */
    fresh = new Set();
    constructor(people, now, doors, send) {
        super(people, now, doors);
        this.send = send;
    }
    get(id) { return super.get(id) ?? super.get(this.called.get(id) ?? ""); }
    real(x) { return typeof x === "string" ? (this.called.get(x) ?? (this.made.has(x) ? `key:${this.made.get(x)}` : x)) : Array.isArray(x) ? x.map((y) => this.real(y)) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => [k, this.real(v)])) : x; }
    tell(op, by, a, id, digest) { const k = this.send(op, by, this.real(a), digest ?? undefined); if (id && !this.made.has(id))
        this.made.set(id, k); }
    /** One act, and nothing of the smaller ones inside it. */
    one(f, then) { this.deep++; let r; try {
        r = f();
    }
    finally {
        this.deep--;
    } if (!this.deep)
        then(r); return r; }
    act(op, by, a, f, id) { const b = id ? this.get(id) : undefined; return this.one(f, (r) => { if (r.ok && !(id && this.fresh.has(id)))
        this.tell(op, by, a, id ? undefined : r.id, b && r.code ? b.digest : undefined); }); }
    /** What the cloud says of an act that made something: from now on it has the cloud's id. */
    known(key, id) { for (const [l, k] of this.made)
        if (k === key) {
            this.made.delete(l);
            if (id)
                this.called.set(l, id);
        } }
    /** The act that made this, while the cloud has not answered it. */
    from(id) { return this.made.get(id); }
    get selling() { return [...this.fresh].filter((x) => super.get(x)?.state === "held"); }
    /** A sale, once it is one: with the money that was taken for it. */
    sold(id, by) {
        const b = this.get(id);
        if (!b || b.state === "held" || b.state === "released" || !this.fresh.delete(id))
            return;
        this.tell("sell", by, { service: b.service, ask: b.ask, customer: b.customer }, id, b.digest);
        for (const f of this.later.get(id) ?? [])
            f();
        this.later.delete(id);
        for (const p of b.paid)
            if (!/^(pass|gift):/.test(p.ref))
                this.tell("cash", by, { id, amount: p.amount, ref: p.ref });
    }
    later = new Map();
    /** An act of ts/src/bookplus.ts on this desk. On a place that is held here and not sold yet it is told right after the sale. */
    more(op, by, a, f, id) {
        return this.one(f, (r) => { if (!r.ok)
            return; const say = () => this.tell(op, by, a, id ? undefined : r.id); if (id && this.fresh.has(id)) {
            this.later.set(id, [...(this.later.get(id) ?? []), say]);
            this.sold(id, by);
        }
        else
            say(); });
    }
    /** Who stands at this desk now: acts the engine itself needs nobody for are still somebody's. */
    by = "";
    addPlace(name, zone, by) { return this.act("add_place", by, { name, zone }, () => super.addPlace(name, zone, by)); }
    addUnit(x) { const { by, ...a } = x; return this.act("add_unit", by, a, () => super.addUnit(x)); }
    addService(x) { const { by, ...a } = x; return this.act("add_service", by, a, () => super.addService(x)); }
    addSession(x) { const { by, ...a } = x; return this.act("add_session", by, a, () => super.addSession(x)); }
    offer(service, svc, needs, by) { return this.act("offer", by, svc === null ? { service, on: false } : { service, svc, needs }, () => super.offer(service, svc, needs, by)); }
    block(x) { const { by, ...a } = x; return this.act("block", by, a, () => super.block(x)); }
    hold(service, a, x) { const r = super.hold(service, a, x); if (r.ok)
        this.fresh.add(r.id); return r; }
    book(id) { return this.one(() => super.book(id), (r) => { if (!r.ok)
        return; if (this.fresh.has(id))
        this.sold(id, this.by);
    else
        this.tell("book", this.by, { id }, undefined, r.code ? this.get(id).digest : undefined); }); }
    paid(id, amount, ref) { return this.one(() => super.paid(id, amount, ref), (r) => { if (this.fresh.has(id))
        this.sold(id, this.by);
    else if (r.ok)
        this.tell("cash", this.by, { id, amount, ref }, undefined, r.code ? this.get(id).digest : undefined); }); }
    refunded(id, amount, ref) { return this.act("cash_back", this.by, { id, amount, ref }, () => super.refunded(id, amount, ref), id); }
    answer(id, yes, by) { return this.act("answer", by, { id, yes }, () => super.answer(id, yes, by), id); }
    cancel(id, by, who) { return this.act("cancel", who, { id }, () => super.cancel(id, by, who), id); }
    change(id, a, who) { return this.act("change", who, { id, ask: a }, () => super.change(id, a, who), id); }
    noShow(id, by) { return this.act("no_show", by, { id }, () => super.noShow(id, by), id); }
    settle(id, keep, by) { return this.act("settle", by, { id, keep }, () => super.settle(id, keep, by), id); }
    settleClash(id, how, by) { return this.act("clash", by, { id, how }, () => super.settleClash(id, how, by), id); }
    toUnits(id, units, by) { return this.act("units", by, { id, units }, () => super.toUnits(id, units, by), id); }
    endsAt(id, to, quote, by) { return this.act("ends_at", by, { id, to, quote }, () => super.endsAt(id, to, quote, by), id); }
    less(id, amount, tag, by) { return this.act("less", by, { id, amount, tag }, () => super.less(id, amount, tag, by), id); }
    priceKept(id, quote, by) { return this.act("price_kept", by, { id, quote }, () => super.priceKept(id, quote, by), id); }
    wait(service, a, customer) { return this.act("wait", this.by, { service, ask: a, customer }, () => super.wait(service, a, customer)); }
    leaveWait(id, who) { return this.one(() => super.leaveWait(id, who), (r) => { if (r.ok)
        this.tell("leave_wait", this.by, { id }); }); }
    selfIn(id, who) { return this.act("in", this.by, { id }, () => super.selfIn(id, who), id); }
    came(f, by, place) { return this.one(f, (r) => { const b = r.answer; if (b === "ok")
        this.tell("door", by, { digest: this.get(r.booking).digest, place }); }); }
    door(code, place, by) { return this.came(() => super.door(code, place, by), by, place); }
    arrive(id, place, by) { return this.came(() => super.arrive(id, place, by), by, place); }
}
/** Passes, gifts, rules, questions and answers at a desk: the page's engine, each act told to the cloud. A gift's code leaves only as its digest; words go as they are and are kept in the vault. */
export class DeskPlus extends LiveBookingPlus {
    at;
    dg;
    /** The averages the cloud counted: a desk has only the newest reviews. */ counted = {}; /** Uses left as the cloud counted them, with the uses this desk knew then. */
    left = new Map();
    constructor(at, dg) {
        super(at, dg);
        this.at = at;
        this.dg = dg;
    }
    whole(x) {
        const map = (o) => new Map(Object.entries(o));
        this.rules = map(x.rules);
        this.last = map(x.last);
        this.forms = map(x.forms);
        this.gifts = x.gifts;
        this.reviews = x.reviews;
        this.counted = x.stars;
        this.passes = x.passes;
        this.left.clear();
        for (const p of x.passes)
            this.left.set(p.id, p.left - super.usesLeft(p.id));
        this.answers = new Map(Object.entries(x.answers).map(([b, a]) => [b, new Map(Object.entries(a).map(([n, r]) => [Number(n), r]))]));
    }
    usesLeft(id) { return Math.max(0, super.usesLeft(id) + (this.left.get(id) ?? 0)); }
    stars(service) { return this.counted[service] ?? { n: 0, tenths: null }; }
    setRules(service, rules, by) { return this.at.more("rules", by, { service, rules }, () => super.setRules(service, rules, by)); }
    setLast(service, within_s, bp, by) { return this.at.more("last", by, { service, within_s, bp }, () => super.setLast(service, within_s, bp, by)); }
    readCalendar(unit, site, text, by) { return this.at.more("calendar", by, { unit, site, text }, () => super.readCalendar(unit, site, text, by)); }
    setForm(service, form, by) { return this.at.more("form", by, { service, form }, () => super.setForm(service, form, by)); }
    sellPass(x) { const { by, ...a } = x; return this.at.more("pass_sell", by, a, () => super.sellPass(x)); }
    passPaid(id, amount, ref) { return this.at.more("pass_cash", this.at.by, { pass: id, amount, ref }, () => super.passPaid(id, amount, ref), undefined); }
    usePass(id, pass) { return this.at.more("use_pass", this.at.by, { id, pass }, () => super.usePass(id, pass), id); }
    gift(x) { return this.at.more("gift_sell", this.at.by, { amount: x.amount, currency: x.currency, days: x.days, code: this.dg(x.code) }, () => super.gift(x)); }
    giftPaid(id, amount, ref) { return this.at.more("gift_cash", this.at.by, { gift: id, amount, ref }, () => super.giftPaid(id, amount, ref)); }
    useGift(id, code, rest) { return this.at.more("use_gift", this.at.by, { id, code: this.dg(code), ...(rest?.trim() ? { rest: this.dg(rest) } : {}) }, () => super.useGift(id, code, rest), id); }
    giftBack(id, code) { return this.at.more("gift_back", this.at.by, { id, code: this.dg(code) }, () => super.giftBack(id, code), id); }
    answer(id, n, words, who) { return this.at.more("answer_for", this.at.by, { id, n, words }, () => super.answer(id, n, words, who), id); }
    reply(id, words, by) { return this.at.more("reply", by, { id, words }, () => super.reply(id, words, by), id); }
}
export class DeskCloud {
    call;
    h;
    jobs = [];
    loaded = false; /** The identity check of the owner is done: paid offers are shown to customers. */
    checked = false;
    busy = false;
    book;
    plus;
    constructor(business, people, code, call, h) {
        this.call = call;
        this.h = h;
        this.book = new DeskBooking(people, h.now, { code, digest: dkDigest(business) }, (op, by, a, digest) => { const key = (h.key ?? dkKey)(); this.jobs.push({ key, t: h.now(), by, op, a, ...(digest ? { digest } : {}) }); this.store(); queueMicrotask(() => void this.flush()); return key; });
        this.plus = new DeskPlus(this.book, dkDigest(business));
        try {
            const l = JSON.parse(h.kept?.() ?? "[]");
            if (Array.isArray(l))
                this.jobs = l.filter((j) => j && typeof j.op === "string" && typeof j.key === "string");
        }
        catch { /* unreadable: nothing waits */ }
    }
    get waits() { return this.jobs.length; }
    /** Whether something about this booking has not reached the cloud yet. */
    waiting(id) { const k = this.book.from(id), b = this.book.get(id); return this.jobs.some((j) => (!!k && (j.key === k || j.a["id"] === `key:${k}`)) || j.a["id"] === id || (!!b && j.a["id"] === b.id) || (j.op === "door" && !!b?.digest && j.a["digest"] === b.digest)); }
    store() { this.h.keep?.(this.jobs.length ? JSON.stringify(this.jobs) : null); }
    /** Sends what waits, in its order, then takes the cloud's list. Called by itself after each act, and by the page when the connection is back or some seconds went by. */
    async flush() {
        if (this.busy)
            return false;
        this.busy = true;
        try {
            while (this.jobs.length) {
                const l = this.jobs.slice(0, DK_MOST), r = await this.call("acts", { list: l });
                if (!r.ok) {
                    this.h.refused("", r.why ?? "");
                    return false;
                }
                const done = new Map(r["done"].map((x) => [x.key, x]));
                this.jobs = this.jobs.filter((j) => !done.has(j.key));
                this.store();
                for (const j of l) {
                    const x = done.get(j.key);
                    if (!x)
                        continue;
                    this.book.known(j.key, x.id);
                    if (!x.ok)
                        this.h.refused(j.op, x.why ?? "");
                    else if (x.clash)
                        this.h.refused(j.op, "clash");
                }
            }
            const x = await this.call("desk", {});
            if (!x.ok) {
                this.h.refused("", x.why ?? "");
                return false;
            }
            if (!this.jobs.length) {
                this.book.whole(x, this.book.selling);
                this.plus.whole(x["plus"]);
                this.loaded = true;
            }
            this.checked = x["checked"] === true;
            return true;
        }
        catch {
            return false;
        }
        finally {
            this.busy = false;
            this.h.after();
        }
    }
}
