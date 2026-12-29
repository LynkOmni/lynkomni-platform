/** The laboratory (MED, section 121.12): a number on every tube, samples that cannot be used, the control before any result, values typed or
 *  read from a machine, a second look when one is dangerous or very different, corrections that keep the old value, other laboratories, and
 *  what is late. Rules in catalog/health.v1.json "laboratory"; every range is the laboratory lead's own and handed in. A released result goes
 *  through LiveMed.result, so a dangerous one calls the clinicians until one has seen it. LynkOmni never says what a result means. */
import { HEALTH_REG } from "./health.generated.js";
const LB = HEALTH_REG.laboratory, lbNo = (why) => ({ ok: false, why });
/** 41 with one place is "4.1"; no fractions are ever calculated. */
export function medValueText(v, places, dot = ".") { const s = String(Math.abs(v)).padStart(places + 1, "0"); return `${v < 0 ? "-" : ""}${places ? `${s.slice(0, -places)}${dot}${s.slice(-places)}` : s}`; }
/** A value and its unit stay in this order inside right-to-left text too: "6.8 mmol/L", never "mmol/L 6.8". */
export const medKeepOrder = (text, dir) => (dir === "rtl" ? `\u2066${text}\u2069` : text);
/** "4.1" or "4,1" with one place is 41; more digits than the test has are refused, never rounded. */
export function medValueRead(s, places) { const m = /^(\d{1,7})(?:[.,٫](\d+))?$/.exec(s.trim()); if (!m || (m[2]?.length ?? 0) > places)
    return null; return Number(m[1] + (m[2] ?? "").padEnd(places, "0")); }
export class LiveLab {
    M;
    tests;
    courier;
    constructor(M, tests, courier = null) {
        this.M = M;
        this.tests = tests;
        this.courier = courier;
    }
    test(id) { return this.tests.find((t) => t.id === id); }
    /** The number on the tube says nothing about whose it is or what is asked. */
    static no(op) { return op.replace(":", "-").toUpperCase(); }
    /** Everything asked for and not yet released, late first, then the oldest. */
    lines() { return this.M.orders().map((o) => this.line(o)); }
    waiting() { return this.lines().filter((x) => x.state !== "released").sort((a, b) => Number(b.late) - Number(a.late) || a.order.at - b.order.at); }
    released() { return this.lines().filter((x) => x.state === "released").sort((a, b) => b.order.released - a.order.released); }
    line(o) {
        const x = { order: o, state: "to_take", no: null, value: null, from: null, place: null, refused: null, waited: this.M.clock() - o.at, late: false };
        let sample = "";
        for (const e of this.M.of(o.p)) {
            if (e.d.order !== o.id)
                continue;
            if (e.kind === "sample") {
                sample = e.id;
                x.state = "taken";
                x.no = LiveLab.no(e.id);
                x.value = null;
                x.from = null;
                x.place = null;
                x.refused = null;
            }
            if (e.kind === "sample_here" && e.d.sample === sample)
                x.state = "here";
            if (e.kind === "sample_refused" && e.d.sample === sample) {
                x.state = "to_take";
                x.no = null;
                x.value = null;
                x.from = null;
                x.refused = String(e.d.why);
            }
            if (e.kind === "sample_away" && e.d.sample === sample) {
                x.state = "away";
                x.place = String(e.d.place);
            }
            if (e.kind === "lab_value" && e.d.sample === sample) {
                x.state = "to_check";
                x.value = Number(e.d.value);
                x.from = e.d.from;
            }
        }
        if (o.released !== null) {
            x.state = "released";
            x.value = o.result;
        }
        x.late = x.state !== "released" && x.waited > (this.test(o.test)?.minutes ?? Infinity);
        return x;
    }
    one(order) { const o = this.M.orders().find((y) => y.id === order); return o && this.line(o); }
    byNo(no) { const n = no.trim().toUpperCase(); return this.lines().find((x) => x.no === n); }
    // ---- the sample
    /** Taken with the person in front of you: the name is asked, then the tube gets its number. */
    take(by, order, asked) { const x = this.one(order); if (!this.M.can(by, "sample"))
        return lbNo("role"); if (!x || x.state !== "to_take")
        return lbNo("unknown"); if (!asked)
        return lbNo("ask_the_name"); return { ok: true, no: LiveLab.no(this.M.put(by, x.order.p, "sample", { order }).id) }; }
    /** A tube is known only by its number. An unknown number is refused, never guessed. */
    arrive(by, no) { const x = this.byNo(no); if (!this.M.can(by, "result"))
        return lbNo("role"); if (!x)
        return lbNo("no_such_number"); if (x.state === "taken")
        this.M.put(by, x.order.p, "sample_here", { order: x.order.id, sample: this.sampleOf(x) }); return { ok: true, order: x.order.id }; }
    sampleOf(x) { return this.M.of(x.order.p, "sample").filter((e) => e.d.order === x.order.id).at(-1).id; }
    /** A sample that cannot be used goes back to be taken again; whoever asked for the test sees why. */
    refuse(by, order, why) { const x = this.one(order); if (!this.M.can(by, "result"))
        return lbNo("role"); if (!x || !x.no || x.state === "released")
        return lbNo("unknown"); if (!LB.refuse_whys.includes(why))
        return lbNo("reason"); this.M.put(by, x.order.p, "sample_refused", { order, sample: this.sampleOf(x), why }); return { ok: true }; }
    // ---- the control: a known sample is measured first; until it is right, no result of that test leaves
    control(by, test, value) { const t = this.test(test); if (!this.M.can(by, "result"))
        return lbNo("role"); if (!t)
        return lbNo("unknown"); if (!Number.isSafeInteger(value) || value < 0)
        return lbNo("number"); const passed = value >= t.control.low && value <= t.control.high; this.M.put(by, "", "lab_control", { test, value, passed }); return { ok: true, passed }; }
    lastControl(test) { const t = this.test(test), o = this.M.kinds("lab_control").filter((e) => e.d.test === test).at(-1); return !o || !t ? null : { value: Number(o.d.value), passed: o.d.passed === true, at: o.at, by: o.by, now: this.M.clock() - o.at <= t.control_minutes }; }
    ready(test) { const c = this.lastControl(test); return !!c && c.passed && c.now; }
    // ---- the value
    /** Written down by hand. A value no person can have is refused; the control comes first. */
    enter(by, order, value) { const x = this.one(order); if (!this.M.can(by, "result"))
        return lbNo("role"); if (!x || (x.state !== "here" && x.state !== "to_check"))
        return lbNo("unknown"); return this.keep(by, x, value, x.from === "away" ? "away" : "hand"); }
    keep(by, x, value, from) {
        const t = this.test(x.order.test);
        if (!t)
            return lbNo("unknown");
        if (!Number.isSafeInteger(value))
            return lbNo("number");
        if (value < t.possible.low || value > t.possible.high)
            return lbNo("not_possible");
        if (from !== "away" && !this.ready(t.id))
            return lbNo("control_first");
        this.M.put(by, x.order.p, "lab_value", { order: x.order.id, sample: this.sampleOf(x), value, from });
        return { ok: true };
    }
    /** The machine's own message. It is kept with its tube only when number and test both fit a sample that is here; otherwise it waits for a person. */
    machine(no, test, value) { const x = this.byNo(no); if (x && x.order.test === test && (x.state === "here" || x.state === "to_check") && this.keep("machine", x, value, "machine").ok)
        return "kept"; this.M.put("machine", "", "lab_stray", { no: no.trim().toUpperCase(), test, value }); return "stray"; }
    strays() { const done = new Set(this.M.kinds("lab_stray_done").map((o) => String(o.d.id))); return this.M.kinds("lab_stray").filter((o) => !done.has(o.id)).map((o) => ({ id: o.id, no: String(o.d.no), test: String(o.d.test), value: Number(o.d.value), at: o.at })); }
    /** A person reads the tube and says whose it is, or that it is not used. */
    settle(by, id, no) { const s = this.strays().find((x) => x.id === id); if (!this.M.can(by, "result"))
        return lbNo("role"); if (!s)
        return lbNo("unknown"); if (no !== null) {
        const x = this.byNo(no);
        if (!x)
            return lbNo("no_such_number");
        if (x.order.test !== s.test || (x.state !== "here" && x.state !== "to_check"))
            return lbNo("other_test");
        const r = this.keep(by, x, s.value, "machine");
        if (!r.ok)
            return r;
    } this.M.put(by, "", "lab_stray_done", { id, no: no?.trim().toUpperCase() ?? null }); return { ok: true }; }
    /** The same person's last released value of this test, before this one. */
    before(order) { const o = this.M.orders().find((x) => x.id === order); if (!o)
        return null; const l = this.M.orders(o.p).filter((x) => x.id !== order && x.test === o.test && x.released !== null && x.at <= o.at).sort((a, b) => a.released - b.released).at(-1); return l ? { value: l.result, at: l.released } : null; }
    usual(test, value) { const t = this.test(test); return !t ? "usual" : value < t.usual.low ? "below" : value > t.usual.high ? "above" : "usual"; }
    /** Dangerous, or far from the last time: the label and the value are looked at once more before anybody is told. */
    lookAgain(order) { const x = this.one(order), t = x && this.test(x.order.test); if (!x || !t || x.value === null)
        return false; const b = this.before(order); return this.M.danger(t.id, x.value) || (!!b && Math.abs(x.value - b.value) > t.jump); }
    release(by, order, looked = false) { const x = this.one(order); if (!this.M.can(by, "result"))
        return lbNo("role"); if (!x || x.state !== "to_check" || x.value === null)
        return lbNo("unknown"); if (x.from !== "away" && !this.ready(x.order.test))
        return lbNo("control_first"); if (this.lookAgain(order) && !looked)
        return lbNo("look_again"); return this.M.result(by, order, x.value); }
    /** A released value is never changed in silence: the old one stays, the reason stays, and it must be seen again. */
    correct(by, order, value, why) { const x = this.one(order), t = x && this.test(x.order.test); if (!this.M.can(by, "result"))
        return lbNo("role"); if (!x || !t || x.state !== "released")
        return lbNo("unknown"); if (!why.trim())
        return lbNo("reason"); if (!Number.isSafeInteger(value) || value === x.value)
        return lbNo("number"); if (value < t.possible.low || value > t.possible.high)
        return lbNo("not_possible"); this.M.put(by, x.order.p, "lab_fixed", { order, was: x.value, why: why.trim() }); return this.M.result(by, order, value); }
    fixed(order) { return this.M.kinds("lab_fixed").filter((o) => o.d.order === order).map((o) => ({ was: Number(o.d.was), why: String(o.d.why), by: o.by, at: o.at })); }
    // ---- another laboratory
    /** The parcel carries the tube's number and nothing else. */
    sendAway(by, order, place) { const x = this.one(order); if (!this.M.can(by, "result"))
        return lbNo("role"); if (!x || !x.no || x.state !== "here")
        return lbNo("unknown"); if (!place.trim())
        return lbNo("place"); if (this.courier && !this.courier({ ref: x.no }))
        return lbNo("not_sent"); this.M.put(by, x.order.p, "sample_away", { order, sample: this.sampleOf(x), place: place.trim() }); return { ok: true, ref: x.no }; }
    /** What the other laboratory answered, for the number it was sent. It is looked at here before it is released. */
    back(by, no, value) { const x = this.byNo(no); if (!this.M.can(by, "result"))
        return lbNo("role"); if (!x)
        return lbNo("no_such_number"); if (x.state !== "away")
        return lbNo("unknown"); const r = this.keep(by, x, value, "away"); return r.ok ? { ok: true, order: x.order.id } : r; }
}
