/** The rarer appointments of a guest in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json): an office with one place for each person, a day in several steps,
 *  a nurse who comes home, a vaccine whose second dose is kept, a talk at an hour that is day for everyone, who may see a child's visit, and a person or a place that changes.
 *  On ts/src/apptlive.ts; drawn inside ts/src/bookcare.ts. Words bc_q_ (web/bookcust). */
import { AmDoses, AmLeaves, AmPublic, amFirst, amMay, amReplace, amRound, amShared, amWrongDoor } from "./apptlive.js";
import { bkDate, bkDay } from "./booklive.js";
import { VsPlan } from "./visitlive.js";
const QC_STEPS = [{ id: "massage", min: 60, gap: 15 }, { id: "steam", min: 30, gap: 15 }, { id: "tea", min: 30, gap: 0 }], QC_ALL = QC_STEPS.reduce((n, s) => n + s.min + s.gap, 0), QC_WINDOWS = [480, 600, 840], QC_WAY = 900, QC_SECOND = [21, 42], QC_STREETS = { old: "4 Harbour Street", now: "12 Lake Road" };
export class ClinicPart {
    h;
    p;
    /** Forty places on the days that are open, ten of them kept for people who come to the desk. */
    office = new AmPublic(40, 10);
    doses = new AmDoses(20, 5, QC_SECOND);
    rooms = new VsPlan();
    second = 28;
    sees = new Map();
    seconds = new Map();
    behind = new Map();
    leaving = new Map();
    moved_by = "";
    constructor(h, p) {
        this.h = h;
        this.p = p;
        for (const s of QC_STEPS)
            for (const n of s.id === "tea" ? [1, 2, 3] : [1, 2])
                this.rooms.add({ id: `${s.id}${n}`, kind: s.id, after: 600 });
    }
    static is(id) { return ["office", "spa", "home", "jab", "talk"].includes(id); }
    /** The steps with a room for each, or nothing at all. */
    walk(by, at) { return amFirst(this.rooms, by, QC_STEPS.map((s) => ({ needs: [{ kind: s.id }], min: s.min, gap: s.gap })), at, at + QC_ALL * 60, QC_ALL * 60); }
    /** The first half hour that is free for all three, each in their own zone. */
    talk() { const today = bkDate(this.h.now(), this.h.zone()), of = (zone, from, to) => ({ zone, free: [1, 2, 3].map((d) => ({ day: bkDay(today, d), from, to })) }); return amShared([of(this.h.zone(), 420, 1320), of("Europe/London", 480, 1260), of("America/New_York", 420, 1260)], 30); }
    slots(id, day, mine) {
        const p = this.p(), now = this.h.now(), good = (l) => l.filter((m) => p.at(day, m) > now);
        if (id === "office")
            return mine ? [] : good([480, 510, 540, 600, 660, 720, 840, 900]);
        if (id === "home")
            return good([...QC_WINDOWS]);
        if (id === "jab")
            return good([540, 570, 600, 660, 720, 840]);
        if (id === "talk") {
            const t = this.talk();
            return t === null ? [] : [Math.round((t - p.at(day, 0)) / 60)];
        }
        return good([540, 600, 660, 720, 780, 840, 900]).filter((m) => { const r = this.walk("look", p.at(day, m)); this.rooms.leave("look"); return !!r; });
    }
    /** The talk sets its own day. */
    day(id, day) { const t = id === "talk" ? this.talk() : null; return t === null ? day : bkDate(t, this.h.zone()); }
    label(id, at) { const p = this.p(); return id === "home" ? this.between(at) : p.clock(at); }
    between(at) { const p = this.p(); return p.t("bc_q_between", { a: p.clock(at), b: p.clock(at + 7200) }); }
    /** What stands above the price, before booking. */
    about(id, at, mine) {
        const p = this.p();
        if (id === "office")
            return `${mine ? p.info(p.t("bc_q_limit"), "warning") : ""}${p.facts([p.t("bc_q_one"), p.t("bc_q_desk", { n: p.num(10) })])}`;
        if (!at)
            return "";
        if (id === "spa")
            return this.steps(at);
        if (id === "home")
            return p.facts([p.t("bc_q_home_how")]);
        if (id === "talk")
            return this.hours(at);
        return `${p.pick("second", p.t("bc_q_second"), String(this.second), this.later(at, QC_SECOND[0], QC_SECOND[1]))}${p.facts([p.t("bc_q_range", { a: p.num(QC_SECOND[0]), b: p.num(QC_SECOND[1]) })])}`;
    }
    later(first, a, b) { const p = this.p(), d = bkDate(first, this.h.zone()); return Array.from({ length: Math.floor((b - a) / 7) + 1 }, (_, i) => [String(a + i * 7), p.date(bkDay(d, a + i * 7))]); }
    steps(at) { const p = this.p(); let t = at; const l = QC_STEPS.map((s) => { const w = `${p.clock(t)}–${p.clock(t + s.min * 60)} ${p.t(`bc_q_${s.id}`)}`; t += (s.min + s.gap) * 60; return w; }); return `${p.h2(p.t("bc_q_steps"))}${p.facts([...l, p.t("bc_q_quiet", { n: p.num(QC_STEPS[0].gap) })])}`; }
    hours(at) { const p = this.p(), c = (zone) => new Intl.DateTimeFormat(p.locale, { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(at * 1000); return `${p.info(p.t("bc_q_talk_how"))}${p.facts([`Leo: ${c("Europe/London")}`, `Nia: ${c("America/New_York")}`])}`; }
    /** The nurse's own round of that day: when she stands at this door, and whether that is after the promised hours. */
    round(o) {
        const p = this.p(), day = bkDate(o.at, this.h.zone()), at = (m) => p.at(day, m), l = [{ id: "me", from: o.at, to: o.at + 7200, min: 30 }, { id: "a", from: at(480), to: at(600), min: 40 }, { id: "b", from: at(600), to: at(720), min: 45 }, { id: "c", from: at(840), to: at(960), min: 30 }], start = at(480) + (this.behind.get(o.id) ?? 0) * 60, r = amRound("clinic", start, l, () => QC_WAY);
        let t = start;
        for (const id of r.order) {
            const v = l.find((x) => x.id === id), come = Math.max(t + QC_WAY, v.from);
            if (id === "me")
                return { at: come, late: r.late.includes("me") };
            t = come + v.min * 60;
        }
        return { at: o.at, late: false };
    }
    /** Places, rooms and doses together with the booking; a code says what is wrong. */
    hold(id, key, day, at) { if (at <= this.h.now())
        return "bo_why_full"; if (id === "spa")
        return this.walk(key, at) ? [at] : "bo_why_full"; if (id === "jab")
        return [at, this.p().at(bkDay(day, this.second), Math.round((at - this.p().at(day, 0)) / 60))]; return [at]; }
    booked(id, o, child) {
        if (id === "office" && this.office.take(bkDate(o.at, this.h.zone()), this.h.me, "online") !== "ok")
            return false;
        if (id === "jab") {
            if (!this.doses.first())
                return false;
            this.seconds.set(o.id, this.second);
        }
        if (child)
            this.sees.set(o.id, new Map([["parent", { may: new Set(["see", "book", "cancel"]), until: null }], ["grand", { may: new Set(["see"]), until: o.at + 86400 }]]));
        return true;
    }
    drop(id, key, o) { if (id === "spa")
        this.rooms.leave(key); if (o.state !== "booked")
        return; if (id === "office")
        this.office.leave(bkDate(o.at, this.h.zone()), this.h.me, "online"); if (id === "jab")
        this.doses.gives_back(); }
    child(o) { return this.sees.has(o.id); }
    /** What stands on the booking. */
    order(id, o) { const p = this.p(); if (id === "spa")
        return this.steps(o.at); if (id === "talk")
        return this.hours(o.at); if (id === "jab")
        return p.info(p.t("bc_q_kept"), "success"); if (id !== "home")
        return ""; const r = this.round(o); return r.late ? p.info(p.t("bc_q_late", { time: p.clock(r.at) }), "warning") : p.info(p.t("bc_q_about", { time: p.clock(r.at) })); }
    /** A nurse who comes after the promised hours can be cancelled for nothing. */
    free(id, o) { return id === "home" && this.round(o).late; }
    /** Another day for the second dose: outside the right days a nurse decides. */
    secondBox(o, n) { const p = this.p(), at = o.at, w = this.doses.when(0, Number(n)); return p.box(p.t("bc_q_move"), `${p.pick("second_to", p.t("bc_q_second"), n, this.later(at, 14, 56))}${w === "ok" ? "" : p.info(p.t(w === "too_soon" ? "bc_q_soon" : "bc_q_far"), "warning", { how: p.t("bc_q_nurse") })}`, w === "ok" ? p.btn("second", p.t("bc_q_move"), "primary") : ""); }
    moveSecond(o, n, days) { if (this.doses.when(0, Number(n)) !== "ok")
        return false; const d = bkDate(o.at, this.h.zone()), p = this.p(); days[1] = p.at(bkDay(d, Number(n)), Math.round((o.at - p.at(d, 0)) / 60)); this.seconds.set(o.id, Number(n)); return true; }
    whoBox(o) {
        const p = this.p(), m = this.sees.get(o.id), now = this.h.now(), may = (id, what) => { const a = m.get(id); return amMay({ id, as: id === "parent" ? "parent" : "guardian", may: [...a.may], until: a.until }, { private: false }, what, now); };
        return p.box(p.t("bc_q_who"), `${p.sub(p.t("bc_q_who_how"))}${["parent", "grand"].map((id) => `${p.h2(p.t(`bc_q_${id}`))}${m.get(id).until !== null ? p.sub(p.t("bc_v_until", { date: p.when(m.get(id).until) })) : ""}${p.ticks(p.tick(`may_see_${id}`, may(id, "see"), p.t("bc_q_see")), p.tick(`may_cancel_${id}`, may(id, "cancel"), p.t("bc_q_cancel")))}`).join("")}`, "");
    }
    setMay(o, f, on) { const [, what, id] = f.split("_"), a = this.sees.get(o.id)?.get(id); if (!a)
        return; if (on) {
        a.may.add(what);
        a.may.add("see");
    }
    else {
        a.may.delete(what);
        if (what === "see")
            a.may.clear();
    } }
    /** A person who leaves, somebody who stands in, or a place that moved: said on the booking, and only the guest chooses. */
    change(c, o) {
        const p = this.p();
        if (c === "leaves")
            return `<section class="bc-ask">${p.info(p.t("bc_q_leaves"), "warning")}${p.acts(p.btn("choose:other", p.t("bc_q_other"), "primary"), p.btn("choose:keep", p.t("bc_q_wait")), p.btn("choose:money", p.t("bc_l_back")))}</section>`;
        if (c === "moved")
            return p.info(p.t("bc_q_moved", { address: QC_STREETS.now }), "warning");
        const r = amReplace(o.at, 45, this.h.now(), [{ id: "b", has: ["nurse"], free: true }], ["nurse"]);
        return r.by ? p.info(p.t("bc_q_stand")) : "";
    }
    /** Which word says what happens now. */
    says(o, x) { const L = this.leaving.get(o.id) ?? new AmLeaves([{ id: o.id, customer: this.h.me, paid: o.paid }]); this.leaving.set(o.id, L); L.say(this.h.me, x); return x === "other" ? "bc_q_other_did" : "bc_q_wait_did"; }
    /** A fee for not coming, taken from someone who was sent the old address. */
    fee(o) { return amWrongDoor({ address: QC_STREETS.old, t: o.at - 86400 * 3 }, [{ address: QC_STREETS.old, from: 0 }, { address: QC_STREETS.now, from: o.at - 86400 * 2 }], o.at, false, o.paid).back; }
}
