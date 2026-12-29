/** LynkMedix's care engine (MED, owner 24 December 2026; rules in catalog/health.v1.json): one patient record that works for days with no
 *  internet and joins without losing anything. Everything that happens is one entry in a log that is only ever added to; what a screen shows
 *  is worked out from it. Two devices that joined the same entries always show the same record.
 *  A named person decides: the engine warns, chases and lists, and never diagnoses, prescribes or signs. Medicine lists, critical limits and
 *  danger signs are handed in by the licensed partner, the laboratory lead and the clinical lead. Whole numbers only; times are minutes. */
import { alertMay, alertState } from "./alerts.js";
import { HEALTH_REG } from "./health.generated.js";
const mcNo = (why) => ({ ok: false, why });
const mcS = (v) => String(v);
const mcN = (v) => Number(v);
/** By time, then by device, then by that device's own count (10 after 9, never as text). */
export function medOrder(a, b) { const i = a.id.lastIndexOf(":"), j = b.id.lastIndexOf(":"), x = a.id.slice(0, i), y = b.id.slice(0, j); return a.at - b.at || (x < y ? -1 : x > y ? 1 : mcN(a.id.slice(i + 1)) - mcN(b.id.slice(j + 1))); }
/** Whose the entry is that this one names: a result goes with its test, a pack with its prescription. */
export const medFollows = (o, whose) => { for (const v of Object.values(o.d))
    if (typeof v === "string") {
        const p = whose.get(v);
        if (p !== undefined)
            return p;
    } return undefined; };
/** Entries that are only ever added. Joining the same entry twice changes nothing. */
export class MedLog {
    dev;
    seq;
    m = new Map();
    sorted = null;
    last = -Infinity;
    constructor(dev, seq = 0) {
        this.dev = dev;
        this.seq = seq;
    }
    get size() { return this.m.size; }
    /** A device's own entries never run backwards, even when its clock does. */
    add(o) {
        const op = { ...o, at: Math.max(o.at, this.last), id: `${this.dev}:${++this.seq}` };
        this.last = op.at;
        this.m.set(op.id, op);
        if (this.sorted && (!this.sorted.length || medOrder(this.sorted.at(-1), op) < 0))
            this.sorted.push(op);
        else
            this.sorted = null;
        return op;
    }
    join(from) {
        let added = 0, same = 0;
        for (const o of from)
            if (this.m.has(o.id))
                same++;
            else {
                this.m.set(o.id, o);
                added++;
                const [d, k] = o.id.split(":");
                if (d === this.dev) {
                    this.seq = Math.max(this.seq, mcN(k));
                    this.last = Math.max(this.last, o.at);
                }
            }
        if (added)
            this.sorted = null;
        return { added, same };
    }
    /** Oldest first; the entry's own id settles a tie, so every device has the same order. */
    all() { return (this.sorted ??= [...this.m.values()].sort(medOrder)); }
    has(id) { return this.m.has(id); }
}
export class LiveMed {
    staff;
    now;
    opt;
    log;
    cache = null;
    constructor(dev, staff, now, opt = {}) {
        this.staff = staff;
        this.now = now;
        this.opt = opt;
        this.log = new MedLog(dev);
    }
    // ---- who may do what
    clock() { return this.now(); }
    /** Whether this place's country lets it use this part. Care in front of a person is never in that list. */
    allows(what) { const l = this.opt.law?.() ?? null; return l === null || l[what] === true; }
    needsTwo(item) { return this.opt.list?.two_people?.includes(item) ?? false; }
    who(id) { const s = this.staff.find((x) => x.id === id); return s && (s.until === undefined || s.until > this.now()) ? s : null; }
    roleOf(by) { return this.who(by)?.role ?? null; }
    can(by, act) { const s = this.who(by); return !!s && HEALTH_REG.can[act].includes(s.role); }
    /** Writes one entry. The pharmacy and the laboratory (medpharm.ts, medlab.ts) write through here too, after their own checks. */
    put(by, p, kind, d) { this.cache = null; return this.log.add({ at: this.now(), by, p, kind, d }); }
    join(from) { this.cache = null; return this.log.join(from); }
    // ---- reading the log
    read() {
        if (this.cache && this.cache.n === this.log.size)
            return this.cache;
        const root = new Map(), by = new Map(), moved = new Map(), raw = this.log.all();
        for (const o of raw) {
            if (o.kind === "patient")
                root.set(o.p, o.p);
            if (o.kind === "joined")
                root.set(mcS(o.d.gone), o.p);
            if (o.kind === "parted") {
                root.set(mcS(o.d.gone), mcS(o.d.gone));
                for (const x of o.d.gone_too)
                    moved.set(x, mcS(o.d.gone));
                for (const x of o.d.keep_too)
                    moved.set(x, o.p);
            }
        }
        const find = (p) => { let x = p, k = 0; while (root.has(x) && root.get(x) !== x && k++ < 50)
            x = root.get(x); return x; };
        for (const p of root.keys())
            root.set(p, find(p));
        // only between two people who were once joined and parted; nobody else's entry ever changes hands
        const once = new Set(raw.filter((o) => o.kind === "parted").flatMap((o) => [o.p, mcS(o.d.gone)])), whose = new Map();
        const all = once.size ? raw.map((o) => { if (!once.has(o.p))
            return o; const p = moved.get(o.id) ?? medFollows(o, whose) ?? o.p; whose.set(o.id, p); return p === o.p ? o : { ...o, p }; }) : raw;
        for (const o of all) {
            const p = root.get(o.p) ?? o.p, l = by.get(p);
            if (l)
                l.push(o);
            else
                by.set(p, [o]);
        }
        return (this.cache = { n: this.log.size, by, root, all });
    }
    /** Every entry with the person it belongs to now: after two records were parted, some belong to the other one. What leaves the device is
     *  always the entry as it was written (log.all). */
    all() { return this.read().all; }
    id(p) { return this.read().root.get(p) ?? p; }
    of(p, kind) { const l = this.read().by.get(this.id(p)) ?? []; return kind ? l.filter((o) => o.kind === kind) : l; }
    kinds(kind) { return this.all().filter((o) => o.kind === kind); }
    patients() { const r = this.read().root; return [...r.keys()].filter((p) => r.get(p) === p); }
    // ---- the patient
    /** A patient may be unknown: a tag stands for the name until somebody knows it. The name itself is only a vault reference. */
    register(by, x) {
        if (!this.can(by, "register"))
            return mcNo("role");
        if (!x.ref && !x.tag)
            return mcNo("name_or_tag");
        const p = `${this.log.dev}-P${this.kinds("patient").filter((o) => o.id.startsWith(`${this.log.dev}:`)).length + 1}`;
        this.put(by, p, "patient", { ref: x.ref ?? null, tag: x.tag ?? null });
        return { ok: true, p };
    }
    /** Two records of one person become one only when a named person says so; everything of both stays. */
    joinPatients(by, keep, gone, why) {
        if (!this.can(by, "join"))
            return mcNo("role");
        if (this.id(keep) === this.id(gone))
            return mcNo("same");
        if (!why.trim())
            return mcNo("reason");
        if (![keep, gone].every((p) => this.read().root.has(p)))
            return mcNo("unknown");
        this.put(by, this.id(keep), "joined", { gone: this.id(gone), why });
        return { ok: true };
    }
    /** The joins that still hold in this person's record, the newest first, with the birth day each side had by itself. */
    joins(p) {
        const me = this.id(p), born = (q) => mcS(this.log.all().filter((o) => o.kind === "field" && o.p === q && o.d.field === "born").at(-1)?.d.value ?? "");
        const on = new Map();
        for (const o of this.log.all()) {
            if (o.kind === "joined")
                on.set(mcS(o.d.gone), o);
            if (o.kind === "parted")
                on.delete(mcS(o.d.gone));
        }
        return [...on].filter(([g]) => this.id(g) === me).map(([gone, o]) => ({ id: o.id, gone, keep: o.p, by: o.by, at: o.at, born: [born(gone), born(o.p)] })).sort((a, b) => b.at - a.at || (a.gone < b.gone ? -1 : 1));
    }
    /** What was written into the one record since the two became one, so that a person says whose it is. What a tablet wrote under the second
     *  one's own record is plainly theirs, and an entry that refers to another goes with it: neither is asked about. */
    unsorted(gone) {
        const j = this.joins(gone).find((x) => x.gone === gone);
        if (!j)
            return [];
        const l = this.of(gone), ids = new Map(l.map((o) => [o.id, ""])), log = new Map(this.log.all().map((o) => [o.id, o])), since = log.get(j.id), here = [j.keep, this.id(gone)];
        return l.filter((o) => medOrder(since, o) < 0 && here.includes(log.get(o.id).p) && !HEALTH_REG.parting.never_asked.includes(o.kind) && medFollows(o, ids) === undefined);
    }
    /** Two records that were joined by mistake become two again. Whose each new entry is comes from a doctor or the clinical lead, for every one of them. */
    part(by, gone, why, whose) {
        if (!this.can(by, "settle"))
            return mcNo("role");
        const j = this.joins(gone).find((x) => x.gone === gone);
        if (!j)
            return mcNo("unknown");
        if (!why.trim())
            return mcNo("reason");
        const l = this.unsorted(gone);
        if (l.some((o) => !whose[o.id]))
            return mcNo("not_sorted");
        this.put(by, j.keep, "parted", { gone, why: why.trim(), gone_too: l.filter((o) => whose[o.id] === "gone").map((o) => o.id), keep_too: l.filter((o) => whose[o.id] === "keep").map((o) => o.id) });
        return { ok: true };
    }
    /** Both records ask for a check after they were parted, with the allergies the other one has. */
    partNews(p) {
        const me = this.id(p), seen = new Set(this.of(p, "parted_seen").map((o) => mcS(o.d.parted)));
        return this.kinds("parted").filter((o) => !seen.has(o.id)).flatMap((o) => { const a = this.id(o.p), b = this.id(mcS(o.d.gone)); return a === b || (me !== a && me !== b) ? [] : [{ id: o.id, other: me === a ? b : a, allergies: this.allergies(me === a ? b : a).filter((x) => !this.allergies(me).includes(x)) }]; });
    }
    /** Who this person was once wrongly joined with: never suggested again. */
    partedFrom(p) { const me = this.id(p); return this.kinds("parted").flatMap((o) => { const a = this.id(o.p), b = this.id(mcS(o.d.gone)); return a === me ? [b] : b === me ? [a] : []; }); }
    partSeen(by, p, id) { if (!this.can(by, "confirm"))
        return mcNo("role"); if (!this.partNews(p).some((x) => x.id === id))
        return mcNo("unknown"); this.put(by, this.id(p), "parted_seen", { parted: id }); return { ok: true }; }
    /** Allergies and warnings are always added together, whoever wrote them and wherever. */
    allergy(by, p, to) { if (!this.can(by, "allergy"))
        return mcNo("role"); this.put(by, p, "allergy", { to }); return { ok: true }; }
    allergies(p) { return [...new Set(this.of(p, "allergy").map((o) => mcS(o.d.to)))].sort(); }
    /** One value that two people may change apart. Each change names the one it was made on, so a clash is seen and never overwritten. */
    setField(by, p, field, value) {
        if (!this.can(by, "field"))
            return mcNo("role");
        this.put(by, p, "field", { field, value, on: this.heads(p, field).map((o) => o.id) });
        return { ok: true };
    }
    heads(p, field) { const l = this.of(p, "field").filter((o) => o.d.field === field), old = new Set(l.flatMap((o) => o.d.on)); return l.filter((o) => !old.has(o.id)); }
    field(p, field) {
        const h = this.heads(p, field), v = new Set(h.map((o) => mcS(o.d.value)));
        return { value: v.size === 1 ? [...v][0] : null, disagree: v.size > 1 ? h.map((o) => ({ value: mcS(o.d.value), by: o.by, at: o.at })) : [] };
    }
    settle(by, p, field, value) {
        if (!this.can(by, "settle"))
            return mcNo("role");
        if (!this.field(p, field).disagree.length)
            return mcNo("nothing_to_settle");
        this.put(by, p, "field", { field, value, on: this.heads(p, field).map((o) => o.id), settled: true });
        return { ok: true };
    }
    disagreements() {
        const out = [];
        for (const p of this.patients())
            for (const f of new Set(this.of(p, "field").map((o) => mcS(o.d.field))))
                if (this.field(p, f).disagree.length)
                    out.push({ p, field: f });
        return out;
    }
    // ---- triage and notes
    signs(by, p, s, colour) {
        if (!this.can(by, "signs"))
            return mcNo("role");
        const c = colour ?? this.opt.danger?.(s) ?? null;
        this.put(by, p, "signs", { s, colour: c });
        return { ok: true, colour: c };
    }
    arrive(by, p) { if (!this.can(by, "register"))
        return mcNo("role"); this.put(by, p, "arrived", {}); return { ok: true }; }
    /** Danger first, then who came first. Nobody is ever dropped from the line. */
    line() {
        const rank = { red: 0, orange: 1, yellow: 2, green: 3, black: 4 }, out = [];
        for (const p of this.patients()) {
            const a = this.of(p, "arrived").at(-1);
            if (!a)
                continue;
            if (this.of(p).some((o) => (o.kind === "seen" || o.kind === "admitted") && o.at >= a.at))
                continue;
            const c = this.of(p, "signs").filter((o) => o.at >= a.at && o.d.colour).at(-1);
            out.push({ p, colour: c?.d.colour ?? "green", at: a.at });
        }
        return out.sort((x, y) => rank[x.colour] - rank[y.colour] || x.at - y.at || (x.p < y.p ? -1 : 1));
    }
    /** A note is signed by the person who writes it. A correction shows the old one, who changed it and why. */
    note(by, p, text, o = {}) {
        if (!this.can(by, "note"))
            return mcNo("role");
        if (o.fixes && !o.why?.trim())
            return mcNo("reason");
        return { ok: true, id: this.put(by, p, "note", { text, topic: o.topic ?? null, fixes: o.fixes ?? null, why: o.why ?? null }).id };
    }
    seen(by, p) { if (!this.can(by, "note"))
        return mcNo("role"); this.put(by, p, "seen", {}); return { ok: true }; }
    // ---- tests: every one is followed until somebody closes it
    order(by, p, test) { if (!this.can(by, "order"))
        return mcNo("role"); return { ok: true, id: this.put(by, p, "order", { test }).id }; }
    /** Past the limits the laboratory lead handed in. */
    danger(test, value) { const l = this.opt.limits?.[test]; return !!l && ((l.low !== undefined && value < l.low) || (l.high !== undefined && value > l.high)); }
    result(by, order, value) {
        if (!this.can(by, "result"))
            return mcNo("role");
        const o = this.all().find((x) => x.id === order && x.kind === "order");
        if (!o)
            return mcNo("unknown");
        if (!Number.isSafeInteger(value))
            return mcNo("whole_number");
        const critical = this.danger(mcS(o.d.test), value);
        this.put(by, o.p, "result", { order, value, critical });
        return { ok: true, critical };
    }
    confirm(by, order) { if (!this.can(by, "confirm"))
        return mcNo("role"); const o = this.orders().find((x) => x.id === order); if (!o || o.released === null)
        return mcNo("no_result"); this.put(by, o.p, "confirmed", { order }); return { ok: true }; }
    orders(p) {
        const m = new Map();
        for (const o of p === undefined ? this.all() : this.of(p)) {
            if (o.kind === "order")
                m.set(o.id, { id: o.id, p: o.p, test: mcS(o.d.test), by: o.by, at: o.at, result: null, critical: false, released: null, confirmed: null, steps: [] });
            const x = m.get(mcS(o.d.order));
            if (!x)
                continue;
            if (o.kind === "result") {
                x.result = mcN(o.d.value);
                x.critical = o.d.critical === true;
                x.released = o.at;
                x.confirmed = null;
                x.steps = [{ t: o.at, by: o.by, what: "raised" }];
            }
            if (o.kind === "confirmed") {
                x.confirmed ??= { by: o.by, at: o.at };
                x.steps.push({ t: o.at, by: o.by, what: "seen" });
            }
            if (o.kind === "answered")
                x.steps.push({ t: o.at, by: o.by, what: o.d.what, ...(o.d.to ? { to: mcS(o.d.to) } : {}), ...(o.d.text ? { text: mcS(o.d.text) } : {}) });
        }
        return [...m.values()];
    }
    /** Every dangerous result that nobody has finished, by the shared rules of LIVE ALERTS (ts/src/alerts.ts): looking at it never closes
     *  it, taking it stops the calls, silence starts them again, and it is done only with a note of what was done. */
    dangerous(ladder, wait = HEALTH_REG.chase.again_minutes) {
        const c = HEALTH_REG.chase, rule = { step: Math.max(1, Math.min(wait, c.again_minutes)), each: c.move_up_after_calls, round: false, quiet: c.quiet_minutes };
        return this.orders().filter((o) => o.critical && o.released !== null).map((o) => ({ order: o.id, p: o.p, st: alertState(rule, o.steps, ladder, this.now()) })).filter((x) => x.st.state !== "done");
    }
    /** I'm going, I need help, pass, accept, a note, or done: written down like everything else. */
    answer(by, order, what, o = {}) {
        if (!this.can(by, "confirm"))
            return mcNo("role");
        const x = this.dangerous([]).find((y) => y.order === order);
        if (!x)
            return mcNo("no_result");
        if (what === "pass" && !this.can(o.to ?? "", "confirm"))
            return mcNo("no_person");
        const why = alertMay(what, x.st, by, o);
        if (why)
            return mcNo(why);
        this.put(by, x.p, "answered", { order, what, ...(o.to ? { to: o.to } : {}), ...(o.text?.trim() ? { text: o.text.trim() } : {}) });
        return { ok: true };
    }
    /** Who must be called now for a critical result: at once, again after each wait, and one step up after the set number of calls. */
    chase(ladder, wait) {
        return this.dangerous(ladder, wait).filter((x) => x.st.state === "open").map((x) => ({ order: x.order, p: x.p, call: x.st.call[0], calls: x.st.calls, waited: x.st.waited }));
    }
    refer(by, p, to) { if (!this.can(by, "refer"))
        return mcNo("role"); return { ok: true, id: this.put(by, p, "referral", { to }).id }; }
    closeReferral(by, id, how) { if (!this.can(by, "refer"))
        return mcNo("role"); const o = this.all().find((x) => x.id === id && x.kind === "referral"); if (!o || !how.trim())
        return mcNo("unknown"); this.put(by, o.p, "referral_closed", { id, how }); return { ok: true }; }
    /** Nothing lost: every test and referral nobody has closed, the oldest first, each with a named person. */
    open() {
        const done = new Set(this.kinds("referral_closed").map((o) => mcS(o.d.id))), gone = (id) => this.who(id) === null;
        const lead = this.staff.find((s) => s.role === "clinical_lead" && !gone(s.id))?.id ?? "owner";
        return [...this.orders().filter((o) => !o.confirmed || (o.critical && !o.steps.some((x) => x.what === "done"))).map((o) => ({ kind: "test", id: o.id, p: o.p, owner: gone(o.by) ? lead : o.by, at: o.at })),
            ...this.kinds("referral").filter((o) => !done.has(o.id)).map((o) => ({ kind: "referral", id: o.id, p: o.p, owner: gone(o.by) ? lead : o.by, at: o.at }))].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    }
    // ---- medicines
    /** What the licensed list says about this medicine for this patient, with the day of the list. No list, no silence: it says so. */
    check(p, item, but) {
        const L = this.opt.list;
        if (!L)
            return { warnings: ["no_list"], list_day: null };
        const of = [item, ...(L.of[item] ?? [])], w = [];
        if (!L.of[item])
            w.push("not_on_list");
        for (const a of this.allergies(p))
            if (of.includes(a))
                w.push(`allergy:${a}`);
        for (const r of this.rx(p)) {
            if (r.id === but || r.stopped)
                continue;
            const o = [r.item, ...(L.of[r.item] ?? [])];
            if (L.clash.some(([a, b]) => (of.includes(a) && o.includes(b)) || (of.includes(b) && o.includes(a))))
                w.push(`clash:${r.item}`);
        }
        return { warnings: [...new Set(w)], list_day: L.day };
    }
    /** What the list or the allergies say now that the prescriber had not seen: an allergy written down after the prescription, a new clash.
     *  A clash the prescriber accepted on the other medicine, or answered here, is not asked again. */
    news(rx) {
        const known = new Set([...rx.warned, ...this.of(rx.p, "rx_answer").filter((o) => o.d.rx === rx.id && o.d.go === true).flatMap((o) => o.d.warned)]), all = this.rx(rx.p);
        return this.check(rx.p, rx.item, rx.id).warnings.filter((w) => !known.has(w) && !(w.startsWith("clash:") && all.some((x) => x.item === w.slice(6) && x.warned.includes(`clash:${rx.item}`))));
    }
    /** The doctor may go on after a warning, with a reason that is kept beside it. */
    prescribe(by, p, item, qty, reason, how, days) {
        if (!this.can(by, "prescribe"))
            return mcNo("role");
        if (!Number.isSafeInteger(qty) || qty < 1 || (days !== undefined && (!Number.isSafeInteger(days) || days < 1)))
            return mcNo("whole_number");
        if (this.needsTwo(item) && !this.allows("controlled_electronic"))
            return mcNo("paper_needed"); // a controlled medicine then needs the country's paper form
        const c = this.check(p, item);
        if (c.warnings.length && !reason?.trim())
            return { ok: false, why: "warning", warnings: c.warnings, list_day: c.list_day };
        return { ok: true, id: this.put(by, p, "rx", { item, qty, warned: c.warnings, reason: reason ?? null, how: how?.trim() || null, ...(days === undefined ? {} : { days }) }).id, warned: c.warnings };
    }
    rx(p) {
        const m = new Map();
        for (const o of p === undefined ? this.all() : this.of(p)) {
            if (o.kind === "rx")
                m.set(o.id, { id: o.id, p: o.p, item: mcS(o.d.item), qty: mcN(o.d.qty), by: o.by, at: o.at, warned: o.d.warned, reason: o.d.reason, how: o.d.how ?? null, given: [], days: o.d.days ?? null, left: mcN(o.d.qty), asked: null, stopped: null, ready: null, door: null, handed: null });
            const x = o.d.rx === undefined ? undefined : m.get(mcS(o.d.rx));
            if (!x)
                continue;
            if (o.kind === "dispensed") {
                x.given.push({ batch: mcS(o.d.batch), qty: mcN(o.d.qty), at: o.at, by: o.by, second: o.d.second ?? null });
                x.left -= mcN(o.d.qty);
                x.ready = o.at;
                x.door = x.handed = null;
            }
            if (o.kind === "unpacked") {
                const g = x.given.filter((y) => y.at === x.ready);
                x.given = x.given.filter((y) => y.at !== x.ready);
                for (const y of g)
                    x.left += y.qty;
                x.ready = x.given.at(-1)?.at ?? null;
                x.handed = x.ready;
            }
            if (o.kind === "rx_asked")
                x.asked = { id: o.id, by: o.by, why: mcS(o.d.why), at: o.at };
            if (o.kind === "rx_answer") {
                x.asked = null;
                if (o.d.go !== true)
                    x.stopped = mcS(o.d.why);
            }
            if (o.kind === "to_door")
                x.door = o.at;
            if (o.kind === "handed")
                x.handed = o.at;
        }
        return [...m.values()];
    }
    receive(by, item, batch, qty, expiry) { if (!this.can(by, "stock"))
        return mcNo("role"); if (!Number.isSafeInteger(qty) || qty < 1)
        return mcNo("whole_number"); const old = this.stock().find((b) => b.batch === batch); if (old && (old.item !== item || old.expiry !== expiry))
        return mcNo("other_pack"); if (expiry <= this.now())
        return mcNo("out_of_date"); this.put(by, "", "batch", { item, batch, qty, expiry }); return { ok: true }; }
    /** Held by a recall, a warm fridge or a person: nothing of it leaves, here or on any device that has joined. */
    hold(by, batch, why) { if (!this.can(by, "stock"))
        return mcNo("role"); if (!why.trim())
        return mcNo("reason"); this.put(by, "", "hold", { batch, why }); return { ok: true }; }
    stock() {
        const m = new Map(), all = this.all();
        for (const o of all)
            if (o.kind === "batch") {
                const b = m.get(mcS(o.d.batch));
                if (b)
                    b.left += mcN(o.d.qty);
                else
                    m.set(mcS(o.d.batch), { batch: mcS(o.d.batch), item: mcS(o.d.item), expiry: mcN(o.d.expiry), left: mcN(o.d.qty), hold: null });
            }
        for (const o of all) {
            const b = o.d.batch === undefined ? undefined : m.get(mcS(o.d.batch));
            if (!b)
                continue;
            if (o.kind === "dispensed" || o.kind === "vaccine")
                b.left -= mcN(o.d.qty);
            if (o.kind === "unpacked")
                b.left += mcN(o.d.qty);
            if (o.kind === "written_off")
                b.left -= mcN(o.d.qty);
            if (o.kind === "counted")
                b.left += mcN(o.d.diff);
            if (o.kind === "hold")
                b.hold = mcS(o.d.why);
            if (o.kind === "let_go")
                b.hold = null;
        }
        return [...m.values()];
    }
    /** The shelf that ends first, never held and never out of date; null when there is not enough. */
    pick(item, qty) {
        const out = [];
        let need = qty;
        for (const b of this.stock().filter((x) => x.item === item && !x.hold && x.expiry > this.now() && x.left > 0).sort((a, b) => a.expiry - b.expiry || (a.batch < b.batch ? -1 : 1))) {
            if (!need)
                break;
            const q = Math.min(need, b.left);
            out.push({ batch: b.batch, qty: q });
            need -= q;
        }
        return need ? null : out;
    }
    /** Out of the shelf that ends first, never held and never out of date. Some medicines need a second person. Nothing leaves while the
     *  prescriber has a question to answer, or when something new speaks against it. `part` gives what there is; the rest stays owed. */
    dispense(by, rx, second, part) {
        if (!this.can(by, "dispense"))
            return mcNo("role");
        const r = this.rx().find((x) => x.id === rx);
        if (!r)
            return mcNo("unknown");
        if (r.left < 1)
            return mcNo("already_given");
        if (r.stopped)
            return mcNo("stopped");
        if (r.asked)
            return mcNo("asked");
        if (this.news(r).length)
            return mcNo("warning");
        if (this.needsTwo(r.item) && (!second || second === by || !this.can(second, "dispense")))
            return mcNo("second_person");
        if (part !== undefined && (!Number.isSafeInteger(part) || part < 1 || part > r.left))
            return mcNo("whole_number");
        const from = this.pick(r.item, part ?? r.left);
        if (!from)
            return mcNo("not_enough");
        for (const f of from)
            this.put(by, r.p, "dispensed", { rx, batch: f.batch, qty: f.qty, second: second ?? null });
        return { ok: true, from };
    }
    /** Everyone who received a batch, each once, so the pharmacist can reach them. */
    received(batch) {
        const n = new Map();
        for (const o of this.all())
            if (o.d.batch === batch && (o.kind === "dispensed" || o.kind === "vaccine" || o.kind === "unpacked"))
                n.set(this.id(o.p), (n.get(this.id(o.p)) ?? 0) + (o.kind === "unpacked" ? -1 : 1) * mcN(o.d.qty));
        return [...n].filter(([, q]) => q > 0).map(([p]) => p).sort();
    }
    /** A fridge that left the maker's range for longer than the maker allows: every batch in it is held at once. */
    fridge(by, batches, reads, range) {
        let worst = 0, from = null;
        for (const r of reads) {
            if (r.centi < range.low || r.centi > range.high) {
                from ??= r.at;
                worst = Math.max(worst, r.at - from);
            }
            else
                from = null;
        }
        const held = worst > range.minutes ? batches.filter((b) => this.hold(by, b, "cold_chain").ok) : [];
        return { held, outside: worst };
    }
    vaccinate(by, p, vaccine) {
        if (!this.can(by, "vaccine"))
            return mcNo("role");
        const f = this.pick(vaccine, 1);
        if (!f)
            return mcNo("not_enough");
        this.put(by, p, "vaccine", { vaccine, batch: f[0].batch, qty: 1 });
        return { ok: true, batch: f[0].batch };
    }
    /** The next dates, from the ministry's own list of days after birth. */
    vaccineDates(p, born, list) {
        const n = {};
        for (const o of this.of(p, "vaccine"))
            n[mcS(o.d.vaccine)] = (n[mcS(o.d.vaccine)] ?? 0) + 1;
        return list.map((x) => ({ vaccine: x.vaccine, dose: x.dose, due: born + x.day * 1440, done: (n[x.vaccine] ?? 0) >= x.dose }));
    }
    // ---- wards
    admit(by, p, bed) { if (!this.can(by, "bed"))
        return mcNo("role"); const b = this.beds(); if (b.has(bed))
        return mcNo("bed_taken"); if ([...b.values()].includes(this.id(p)))
        return mcNo("has_a_bed"); this.put(by, p, "admitted", { bed }); return { ok: true }; }
    move(by, p, bed) { if (!this.can(by, "bed"))
        return mcNo("role"); const b = this.beds(); if (b.has(bed))
        return mcNo("bed_taken"); if (![...b.values()].includes(this.id(p)))
        return mcNo("no_bed"); this.put(by, p, "moved", { bed }); return { ok: true }; }
    discharge(by, p) { if (!this.can(by, "bed"))
        return mcNo("role"); if (![...this.beds().values()].includes(this.id(p)))
        return mcNo("no_bed"); this.put(by, p, "discharged", {}); return { ok: true }; }
    beds() {
        const at = new Map();
        for (const o of this.all()) {
            const p = this.id(o.p);
            if (o.kind === "admitted" || o.kind === "moved")
                at.set(p, mcS(o.d.bed));
            if (o.kind === "discharged")
                at.delete(p);
        }
        return new Map([...at].map(([p, b]) => [b, p]));
    }
    /** A dose on the round: once for each planned time, by two people where the list asks for it. A missed one stays on the list until said why. */
    give(by, p, item, due, o = {}) {
        if (!this.can(by, "give"))
            return mcNo("role");
        if (this.of(p, "dose").some((x) => x.d.item === item && x.d.due === due))
            return mcNo("already_given");
        if (o.missed === undefined && this.opt.list?.two_people?.includes(item) && (!o.second || o.second === by || !this.can(o.second, "give")))
            return mcNo("second_person");
        if (o.missed !== undefined && !o.missed.trim())
            return mcNo("reason");
        this.put(by, p, "dose", { item, due, second: o.second ?? null, missed: o.missed ?? null });
        return { ok: true };
    }
    // ---- money: a bill line carries a care code, never why
    bill(by, p, lines) {
        if (!this.can(by, "bill"))
            return mcNo("role");
        if (!lines.length || lines.some((l) => !Number.isSafeInteger(l.cents) || l.cents < 0))
            return mcNo("whole_number");
        const cents = lines.reduce((a, l) => a + l.cents, 0);
        return { ok: true, id: this.put(by, p, "bill", { lines, cents }).id, cents };
    }
    cash(by, bill, cents) {
        if (!this.can(by, "bill"))
            return mcNo("role");
        const o = this.all().find((x) => x.id === bill && x.kind === "bill"), left = this.owed(bill);
        if (!o || !Number.isSafeInteger(cents) || cents < 1 || cents > left)
            return mcNo("amount");
        this.put(by, o.p, "cash", { bill, cents });
        return { ok: true, left: left - cents };
    }
    owed(bill) { let c = 0; for (const o of this.all()) {
        if (o.id === bill)
            c += mcN(o.d.cents);
        if (o.kind === "cash" && o.d.bill === bill)
            c -= mcN(o.d.cents);
    } return c; }
    // ---- who sees what
    /** Each person sees only their part, and every look is written down. Extra-locked notes need a reason when life is at risk. */
    view(by, p, o = {}) {
        const s = this.who(by);
        if (!s)
            return mcNo("role");
        const glass = o.save_life?.trim() ? this.can(by, "break_glass") : false;
        if (o.save_life !== undefined && !glass)
            return mcNo("reason");
        const mine = new Set(HEALTH_REG.roles[s.role]);
        if (glass)
            for (const x of ["allergies", "medicines", "tests", "notes", "locked"])
                mine.add(x);
        const all = this.of(p, "note"), locked = (x) => HEALTH_REG.locked_topics.includes(mcS(x.d.topic)), parts = {};
        const first = this.of(p, "patient").find((x) => x.d.ref) ?? this.of(p, "patient")[0];
        if (mine.has("identity"))
            parts.identity = { ref: first?.d.ref ?? null, tag: this.of(p, "patient")[0]?.d.tag ?? null };
        if (mine.has("visit"))
            parts.visit = this.of(p, "arrived").length;
        if (mine.has("allergies"))
            parts.allergies = this.allergies(p);
        if (mine.has("medicines"))
            parts.medicines = this.rx(p).map((r) => r.item);
        if (mine.has("tests"))
            parts.tests = this.orders(p).map((x) => ({ test: x.test, result: x.result }));
        if (mine.has("vaccines"))
            parts.vaccines = this.of(p, "vaccine").map((x) => x.d.vaccine);
        if (mine.has("notes"))
            parts.notes = all.filter((x) => !locked(x)).map((x) => x.d.text);
        if (mine.has("locked"))
            parts.locked = all.filter(locked).map((x) => x.d.text);
        if (mine.has("money"))
            parts.money = this.of(p, "bill").reduce((a, x) => a + this.owed(x.id), 0);
        this.put(by, p, "look", { parts: Object.keys(parts), glass: glass ? o.save_life : null });
        return { ok: true, parts, hidden: mine.has("notes") && !mine.has("locked") ? all.filter(locked).length : 0 };
    }
    /** What the person and the privacy lead are told: every look, and first the ones by somebody with no care tie that day. */
    looks(p) {
        const ties = new Set(this.of(p).filter((o) => o.kind !== "look").map((o) => `${o.by}/${Math.floor(o.at / 1440)}`));
        return this.of(p, "look").map((o) => ({ by: o.by, at: o.at, glass: o.d.glass ?? null, odd: !ties.has(`${o.by}/${Math.floor(o.at / 1440)}`) && !o.d.glass }));
    }
    /** The person, and only the person, lets another place see the record, until a day, and may stop it at any time. */
    share(p, place, until, person) { if (person !== `person:${this.id(p)}`)
        return mcNo("only_the_person"); if (until <= this.now())
        return mcNo("needs_an_end"); this.put(person, p, "share", { place, until }); return { ok: true }; }
    stop(p, place, person) { if (person !== `person:${this.id(p)}`)
        return mcNo("only_the_person"); this.put(person, p, "unshare", { place }); return { ok: true }; }
    shared(p, place) { let on = false; for (const o of this.of(p))
        if (o.d.place === place) {
            if (o.kind === "share")
                on = mcN(o.d.until) > this.now();
            if (o.kind === "unshare")
                on = false;
        } return on; }
    /** What another place gets: the summary while shared; afterwards nothing new, only what the law makes that place keep. */
    forPlace(p, place) { if (!this.shared(p, place))
        return mcNo("not_shared"); return { ok: true, ops: this.of(p).filter((o) => o.kind !== "look" && !(o.kind === "note" && HEALTH_REG.locked_topics.includes(mcS(o.d.topic)))) }; }
    // ---- the emergency card: short enough for a printed code, readable with no internet
    card(p) { const f = (k) => encodeURIComponent(this.field(p, k).value ?? ""); return [HEALTH_REG.rights.card_starts_with, f("blood_group"), this.allergies(p).map(encodeURIComponent).join(","), f("conditions"), [...new Set(this.rx(p).map((r) => r.item))].map(encodeURIComponent).join(","), f("contact")].join("|"); }
    static readCard(s) {
        const x = s.trim().split("\n").at(-1).split("|"); // plain words for anybody come first, the reader's line last if (x[0] !== HEALTH_REG.rights.card_starts_with || x.length !== 6) return mcNo("not_a_card");
        const l = (v) => v.split(",").filter(Boolean).map(decodeURIComponent);
        try {
            return { ok: true, blood_group: decodeURIComponent(x[1]), allergies: l(x[2]), conditions: decodeURIComponent(x[3]), medicines: l(x[4]), contact: decodeURIComponent(x[5]) };
        }
        catch {
            return mcNo("not_a_card");
        }
    }
}
export const MED_CHECKS = ["before_anaesthesia", "before_cut", "before_leaving"];
/** Each room in its order; an emergency goes next in the room that is free first, and no case under way is stopped. Recovery beds are counted. */
export function medTheatre(cases, day, late = {}, urgent) {
    const rooms = [...new Set(cases.map((c) => c.room))].sort(), refused = [...cases, ...(urgent ? [urgent.c] : [])].filter((c) => !MED_CHECKS.every((k) => c.checks.includes(k))).map((c) => c.id), slots = [];
    const queue = new Map(rooms.map((r) => [r, cases.filter((c) => c.room === r && !refused.includes(c.id))])), free = new Map(rooms.map((r) => [r, day.from + (late[r] ?? 0)]));
    const run = (r, c, from) => { slots.push({ id: c.id, room: r, from, to: from + c.minutes, recovery: from + c.minutes + day.recovery }); free.set(r, from + c.minutes + day.clean); };
    let wait = urgent && !refused.includes(urgent.c.id) ? urgent : null;
    if (wait) {
        for (const r of rooms) {
            const q = queue.get(r);
            while (q.length && free.get(r) < wait.at)
                run(r, q.shift(), free.get(r));
        }
        const r = [...rooms].sort((a, b) => Math.max(free.get(a), wait.at) - Math.max(free.get(b), wait.at) || (a < b ? -1 : 1))[0];
        run(r, wait.c, Math.max(free.get(r), wait.at));
        wait = null;
    }
    for (const r of rooms)
        for (const c of queue.get(r))
            run(r, c, free.get(r));
    slots.sort((a, b) => a.from - b.from || (a.room < b.room ? -1 : 1));
    const waiting = slots.filter((s) => slots.filter((x) => x.to <= s.to && x.recovery > s.to && x !== s && (x.to < s.to || x.id < s.id)).length >= day.beds).map((s) => s.id);
    return { slots, waiting_bed: waiting, ends: Object.fromEntries(rooms.map((r) => [r, Math.max(...slots.filter((s) => s.room === r).map((s) => s.to))])), refused };
}
