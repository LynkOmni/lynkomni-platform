/** Appointments and classes for a guest in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json): the papers to bring are named, a reminder on a phone that others
 *  see says only "appointment", a new time or price is agreed first, a class pass is counted line by line, a free place is offered in order with time to answer, and a course
 *  joined late costs only the lessons that are left. On ts/src/apptlive.ts and ts/src/courselive.ts. Words bc_v_ (web/bookcust). */
import { AmMore, amCourse, amNext, amRemind, amVideo } from "./apptlive.js";
import { ClinicPart } from "./bookclinic.js";
import { bkDate, bkDay } from "./booklive.js";
import { MpPart } from "./bookmore.js";
import { KlPass, KlVideo, KlWait, klJoin, klMonth, klRecording } from "./courselive.js";
import { VISITS } from "./visits.generated.js";
import { VsPlaces, VsPlan } from "./visitlive.js";
const HC_PAUSE = 7, HC_NEEDS = 8000, HC_H = 3600, HC_CLINIC = { name: "Family Clinic", handle: "family.clinic" }, HC_SALON = { name: "Corner Salon", handle: "corner.salon" }, HC_STUDIO = { name: "Sunrise Studio", handle: "sunrise.studio" }, HC_LINE = { bought: "bc_v_l_bought", used: "bc_v_l_used", given_back: "bc_v_l_back", refund: "bc_v_l_refund" };
export class CarePart extends MpPart {
    S;
    kinds = [];
    classes = new Map();
    more = new Map();
    P = new VsPlan();
    pass = null;
    pass_order = "";
    line = null;
    paused = false;
    family = false; /** The monthly plan: its price, and what was chosen for the next month. */
    month = null; /** Lessons of the course this guest came to. */
    came = new Set();
    Q;
    constructor(h) {
        super(h, ["appointment", "class"]);
        this.S = this.fresh("appointment");
        this.Q = new ClinicPart(h, () => ({ locale: this.k.locale, t: this.t, e: this.e, num: (n) => this.num(n), money: (n) => this.money(n), clock: (n) => this.clock(n), when: (n) => this.when(n), date: (d) => this.date(d), at: (d, m) => this.at(d, m), info: (x, l, m) => this.info(x, l, m), facts: (l) => this.facts(l), h2: (x) => this.h2(x), sub: (x) => this.sub(x), btn: (a, w, k, n) => this.btn(a, w, k, n), acts: (...b) => this.acts(...b), pick: (i, l, v, x, o) => this.pick(i, l, v, x, o), ticks: (...l) => this.ticks(...l), tick: (i, o, w) => this.tick(i, o, w), box: (a, b, c) => this.box(a, b, c) }));
    }
    fresh(svc, day = "") { return { at: "list", id: "", why: "", did: "", open: "", svc, who: "me", day, time: 0, shared: false, wait: "", plan: "two", second_to: "28" }; }
    fill() {
        if (this.kinds.length)
            return;
        const u = this.h.unit();
        this.kinds = [{ id: "check", word: "bc_v_k_check", by: HC_CLINIC, min: 30, price: 20 * u, papers: ["bc_v_p_id", "bc_v_p_ins"] }, { id: "hair", word: "bc_v_k_hair", by: HC_SALON, min: 45, price: 15 * u, papers: [] }, { id: "video", word: "bc_v_k_video", by: HC_CLINIC, min: 20, price: 18 * u, papers: [] }, { id: "back", word: "bc_z_back", by: HC_CLINIC, min: 30, price: 12 * u, papers: ["bc_v_p_id"], course: { n: 6, apart: 3 } },
            { id: "office", word: "bc_q_office", by: { name: "City Office", handle: "city.office" }, min: 15, price: 0, papers: ["bc_v_p_id"] }, { id: "spa", word: "bc_q_spa", by: { name: "Quiet Garden", handle: "quiet.garden" }, min: 150, price: 60 * u, papers: [] }, { id: "home", word: "bc_q_home", by: HC_CLINIC, min: 30, price: 25 * u, papers: ["bc_v_p_id"] }, { id: "jab", word: "bc_q_jab", by: HC_CLINIC, min: 15, price: 30 * u, papers: ["bc_v_p_id"] }, { id: "talk", word: "bc_q_talk", by: HC_CLINIC, min: 30, price: 22 * u, papers: [] }];
        for (const k of this.kinds)
            this.P.add({ id: k.id, kind: k.id, after: 300 });
        for (const m of [540, 600, 690])
            this.P.take(`x${m}`, [{ needs: [{ kind: "check" }], from: this.on(1, m), to: this.on(1, m + 30) }]);
        const add = (id, name, days, m, min, price, most, lessons = 1, next = 1) => { this.classes.set(id, { id, name, at: this.on(days, m), min, price: price * u, places: new VsPlaces(most, this.h.now), lessons, next }); };
        add("yoga", "Morning Yoga", 1, 420, 60, 6, 12);
        add("dance", "Evening Dance", 1, 1110, 60, 8, 16);
        add("words", "Everyday French", 2, 1080, 90, 100, 10, 10, 3);
        this.classes.get("yoga").places.hold("others", 12);
        this.classes.get("yoga").places.keep("others");
    }
    start(svc, day) { this.fill(); this.S = this.fresh(svc, day || this.today()); }
    // ---- appointments
    visits() { return `${this.head(this.t("bc_s_appointment"))}${this.list(this.kinds.map((k) => this.row(`one:${k.id}`, k.id === "video" || k.id === "talk" ? "ui-phone" : "ui-user", this.t(k.word), [k.by.name, this.t("bc_late_min", { n: this.num(k.min) })], this.cost(k) ? this.money(this.cost(k)) : this.t("bc_free"))), "most_used")}`; }
    hours(t) { return amVideo(t, { zone: "Europe/Berlin", may: new Set(["here"]) }, { zone: this.h.zone(), country: "here" }); }
    cost(k) { return k.price * (k.course?.n ?? 1); }
    /** The days of a treatment: the clinic is closed on Sundays, and one person for all of them comes first. */
    treat(k) { const c = k.course, off = (d) => new Date(`${bkDay(this.S.day, d)}T00:00:00Z`).getUTCDay(), closed = new Set(Array.from({ length: 80 }, (_, d) => d).filter((d) => off(d) === 0)), r = amCourse(c.n, c.apart, 0, closed, new Map([["a", (d) => off(d) !== 3], ["b", () => true]])); return r ? { at: r.days.map((d) => this.at(bkDay(this.S.day, d), this.S.time)), one: r.nurse !== null } : { at: [], one: false }; }
    /** Whether this person already has a place at the office. */
    mine() { return [...this.orders.values()].some((o) => o.state === "booked" && this.more.get(o.id)?.of === "office"); }
    slots(k) { if (ClinicPart.is(k.id))
        return this.Q.slots(k.id, this.S.day, this.mine()); const day = this.S.day, out = []; for (let m = 480; m + k.min <= 1080; m += 30) {
        const t = this.at(day, m);
        if (t > this.h.now() && this.P.isFree(k.id, t, t + k.min * 60) && (k.id !== "video" || this.hours(t).ok))
            out.push(m);
    } return out.filter((_, i, l) => l.length <= 12 || i % 2 === 0).slice(0, 12); }
    says(k, at, shared) { const kind = this.kinds.find((x) => x.id === k), r = amRemind({ at, place: kind.by.name, reason: "" }, shared); return `${r.place ?? this.t("bo_k_appointment")}, ${this.when(r.at)}`; }
    visit() {
        const S = this.S, k = this.kinds.find((x) => x.id === S.id), q = ClinicPart.is(k.id) ? k.id : null;
        if (q)
            S.day = this.Q.day(q, S.day);
        const l = this.slots(k);
        if (!l.includes(S.time))
            S.time = l[0] ?? 0;
        const T = k.course && l.length ? this.treat(k) : null, at = T?.at[0] ?? this.at(S.day, S.time), v = k.id === "video" && l.length ? this.hours(at) : null;
        return `${this.head(this.t(k.word))}${this.sub(`${k.by.name} · ${this.t("bc_late_min", { n: this.num(k.min) })}`)}${this.form(this.pick("who", this.t("bc_v_who"), S.who, [["me", this.t("bc_v_me")], ["child", this.t("bc_v_child")]], "most_used"), q === "talk" ? "" : this.days("day", S.day))}${l.length ? this.chips("time", this.t("bc_pick_time"), l.map((m) => [String(m), q ? this.Q.label(q, this.at(S.day, m)) : this.clock(this.at(S.day, m))]), String(S.time)) : q === "office" && this.mine() ? "" : this.info(this.t("bc_none"), "info", { how: this.t("bc_none_how") })}${q ? this.Q.about(q, l.length ? at : 0, this.mine()) : ""}${T ? `${this.h2(this.t("bc_z_visits"))}${this.facts(T.at.map((x) => this.when(x)))}${T.one ? this.sub(this.t("bc_z_same_person")) : ""}` : ""}${v ? this.info(this.t("bc_v_video_hour", { time: this.clockOf(v.doctor) })) : ""}${k.papers.length ? `${this.h2(this.t("bc_v_bring"))}${this.facts(k.papers.map((p) => this.t(p)))}` : ""}${this.ticks(this.tick("shared", S.shared, this.t("bc_v_shared")))}${l.length ? this.sub(this.t("bc_v_says", { text: this.says(k.id, at, S.shared) })) : ""}${this.say()}${l.length && !k.price ? this.acts(this.btn("there", this.t("bc_a_book"), "primary")) : l.length ? `<div class="bc-buy">${this.sums(k.course ? [[this.t("bc_each", { n: this.num(k.course.n), amount: this.money(k.price) }), this.money(this.cost(k))]] : [], this.cost(k))}${this.acts(this.btn("pay", this.t("bc_pay_now"), "primary"), k.id === "video" || k.id === "talk" ? "" : this.btn("there", this.t("bc_pay_place")))}</div>` : ""}${k.price ? this.facts([this.t("bc_v_first_price")]) : ""}`;
    }
    clockOf(minute) { return new Intl.DateTimeFormat(this.k.locale, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(minute * 60000); }
    // ---- classes, a pass and a waiting list
    left(c) { return { n: c.lessons - c.next + 1, pays: c.lessons > 1 ? klJoin(c.price, c.lessons, c.next, new Set(), new Set(), 0).pays : c.price }; }
    classList() { const l = [...this.classes.values()].sort((a, b) => a.at - b.at); return `${this.head(this.t("bc_s_class"))}${this.acts(this.btn("pass", this.t(this.pass ? "bc_v_pass_mine" : "bc_v_pass_buy"), "secondary", false), this.btn("plan", this.t("bc_z_plan"), "secondary", false))}${this.list(l.map((c) => this.row(`one:${c.id}`, "ui-clock", c.name, [this.when(c.at), c.places.free() ? this.t("bc_e_left", { n: this.num(c.places.free()) }) : this.t("bc_v_full")], this.money(this.left(c).pays))))}`; }
    klass() {
        const S = this.S, c = this.classes.get(S.id), L = this.left(c), free = c.places.free() > 0 || S.wait === "offered", n = this.pass && c.lessons === 1 ? this.pass.left() : 0, wait = S.wait === "waits" ? this.info(this.t("bc_v_waits"), "success") : S.wait === "offered" ? this.info(this.t("bc_v_offered", { time: this.clock(Math.min(c.at, this.h.now() + VISITS.class.answer_min * 60)) }), "success") : "";
        return `${this.head(c.name)}${this.big(this.when(c.at))}${this.sub(`${HC_STUDIO.name} · ${this.t("bc_late_min", { n: this.num(c.min) })}`)}${c.lessons > 1 ? this.info(this.t("bc_v_course", { n: this.num(L.n), all: this.num(c.lessons) })) : ""}${wait}${this.say()}${free ? `<div class="bc-buy">${this.sums([], L.pays)}${this.acts(n ? this.btn("use", this.t("bc_v_use", { n: this.num(n) }), "primary") : "", this.btn("pay", this.t("bc_pay_now"), n ? "secondary" : "primary"), S.wait === "offered" ? this.btn("nowait", this.t("bc_not_now")) : "")}</div>` : S.wait ? "" : `${this.info(this.t("bc_v_full"))}${this.acts(this.btn("wait", this.t("bc_v_wait"), "primary"))}`}`;
    }
    passPage() {
        const P = this.pass, u = this.h.unit(), top = this.head(this.t("bc_v_pass"));
        if (!P)
            return `${top}${this.big(this.t("bc_v_pass_of", { n: this.num(10) }))}${this.facts([this.t("bc_v_pass_days", { n: this.num(90) }), this.t("bc_v_pass_back")])}<div class="bc-buy">${this.sums([], 50 * u)}${this.acts(this.btn("buypass", this.t("bc_pay_now"), "primary"))}</div>`;
        return `${top}${this.say()}${this.big(this.t("bc_v_use_left", { n: this.num(P.left()) }))}${this.sub(this.t("bc_v_until", { date: this.when(P.until) }))}${this.paused ? this.info(this.t("bc_v_paused", { n: this.num(14) })) : ""}${this.family ? this.info(this.t("bc_v_family")) : ""}<ul class="bc-has">${P.lines.map((l) => `<li>${this.k.icon(l.n > 0 ? "ui-plus" : "ui-minus")}<span>${this.e(`${this.when(l.t)}: ${this.t(HC_LINE[l.what] ?? "bc_v_l_used")}, ${this.num(Math.abs(l.n))}`)}</span></li>`).join("")}</ul>${this.acts(this.paused ? "" : this.btn("pause", this.t("bc_v_pause", { n: this.num(14) })), this.family ? "" : this.btn("family", this.t("bc_v_share")), P.left() ? this.btn("rest", this.t("bc_v_rest", { n: this.num(P.left()) })) : "")}`;
    }
    // ---- a monthly plan, a recording and a certificate
    left_of(day) { const [y, m, d] = day.split("-").map(Number); return { days: new Date(Date.UTC(y, m, 0)).getUTCDate(), at: d }; }
    priceOf(k) { return (k === "two" ? 20 : 35) * this.h.unit(); }
    /** What this month costs from today, by its days. */
    now_bill() { const x = this.left_of(this.today()); return klMonth(x.days, [{ from: x.at, price: this.priceOf(this.S.plan) }], [], null); }
    next_month() { const [y, m] = this.today().split("-").map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10); }
    next_bill() { const M = this.month; return !M || M.ends ? 0 : klMonth(this.left_of(this.next_month()).days, [{ from: 1, price: M.price }], M.pause ? [[1, HC_PAUSE]] : [], null).bill; }
    planPage() {
        const M = this.month, S = this.S, top = this.head(this.t("bc_z_plan")), word = (k) => this.t(k === "two" ? "bc_z_two" : "bc_z_all");
        if (!M) {
            const b = this.now_bill();
            return `${top}${this.chips("planpick", this.t("bc_z_which"), ["two", "all"].map((k) => [k, word(k), this.t("bc_z_month", { amount: this.money(this.priceOf(k)) })]), S.plan)}${this.say()}<div class="bc-buy">${this.sums([[this.t("bc_z_rest", { n: this.num(b.lines[0].days) }), this.money(b.bill)]], b.bill)}${this.acts(this.btn("buyplan", this.t("bc_pay_now"), "primary"))}</div>${this.facts([this.t("bc_z_ask_first")])}`;
        }
        const last = this.date(bkDay(this.next_month(), -1));
        return `${top}${this.say()}${this.big(word(M.kind))}${M.ends ? this.info(this.t("bc_z_ended", { date: last })) : `${this.sub(this.t("bc_z_next", { amount: this.money(this.next_bill()) }))}${this.facts([this.t("bc_z_ask_first")])}`}${M.pause && !M.ends ? this.info(this.t("bc_z_paused", { n: this.num(HC_PAUSE) })) : ""}${this.acts(M.pause || M.ends ? "" : this.btn("planpause", this.t("bc_z_pause", { n: this.num(HC_PAUSE) })), M.ends ? this.btn("plankeep", this.t("bc_z_keep")) : this.btn("planend", this.t("bc_z_end")))}`;
    }
    /** Only who booked can watch, and the minutes with people who said no are not there. */
    record(o) { const r = klRecording(60, [{ from: 20, to: 26 }], this.h.me, new Set(o.state === "booked" ? [this.h.me] : [])); return `${this.head(this.t("bc_z_record"))}${this.big(o.title)}${this.sub(this.when(o.at))}${r ? `${this.facts(r.parts.map(([a, b]) => this.t("bc_z_minutes", { a: this.num(a), b: this.num(b) })))}${this.info(this.t("bc_z_cut"))}` : ""}`; }
    certificate(o) { const c = this.classes.get(this.more.get(o.id).of), j = klJoin(c.price, c.lessons, c.next, new Set([...this.came, ...Array.from({ length: c.next - 1 }, (_, i) => i + 1)]), new Set(), HC_NEEDS); return `${this.head(this.t("bc_z_certificate"))}${this.big(o.title)}${j.certificate ? `${this.info(this.t("bc_z_finished", { name: HC_STUDIO.name, date: this.date(bkDate(this.h.now(), this.h.zone())) }), "success")}${this.big(o.codes[0]?.code ?? "")}${this.sub(this.t("bc_z_lessons", { n: this.num(c.lessons - j.missed.length), m: this.num(c.lessons) }))}` : this.info(this.t("bc_z_missed", { n: this.num(j.missed.length) }), "warning")}`; }
    // ---- a booking
    back(o) { if (this.Q.free(this.more.get(o.id).of, o))
        return o.paid; const l = this.more.get(o.id).days, free = l.filter((d) => this.h.now() <= d - 24 * HC_H).length; return l.length > 1 ? Math.floor((o.paid * free) / l.length) : this.h.now() <= o.at - 24 * HC_H ? o.paid : 0; }
    order() {
        const S = this.S, o = this.orders.get(S.id), m = o && this.more.get(o.id);
        if (!o || !m) {
            S.at = "list";
            return this.html();
        }
        if (o.state === "held")
            return `${this.head(o.title)}${this.heldLine(o)}${this.acts(this.btn("again", this.t("bc_pay_now"), "primary"))}`;
        const live = o.state === "booked", now = this.h.now(), b = [], visit = m.kind === "visit";
        const ask = m.changed === "away" ? this.choice(this.t("bc_v_away"), this.btn("choose:time", this.t("bc_v_come_at", { when: this.when(m.next) }), "primary")) : m.changed === "more" ? `<section class="bc-ask">${this.info(this.t("bc_v_found", { amount: this.money(m.extra), n: this.num(m.min) }), "warning", { how: this.t("bc_v_found_how") })}${this.acts(this.btn("choose:yes", this.t("bc_v_found_yes"), "primary"), this.btn("choose:no", this.t("bc_v_found_no")))}</section>` : m.changed === "more_said" ? this.info(this.t("bc_v_found_asked")) : m.changed === "more_yes" ? `<section class="bc-ask">${this.info(this.t("bc_v_found_goes"), "success")}${this.acts(this.btn("extra", this.t("bc_v_pay_more", { amount: this.money(m.extra) }), "primary"))}</section>` : m.changed === "video" ? `${this.info(this.t("bc_v_online"), "info", m.here ? { how: this.t("bc_v_early", { time: this.clock(o.at - VISITS.class.open_early_min * 60) }) } : {})}${this.acts(this.btn("enter", this.t("bc_v_enter"), "primary"))}` : m.changed === "nobody" ? this.info(this.t(m.by_pass ? "bc_v_nobody_pass" : "bc_v_nobody")) : m.changed === "leaves" || m.changed === "stand" || m.changed === "moved" ? this.Q.change(m.changed, o) : "";
        if (live && !S.open && visit && m.of === "jab" && now < o.at)
            b.push(this.btn("open:second", this.t("bc_q_move"), "secondary", false));
        if (live && !S.open && this.Q.child(o))
            b.push(this.btn("open:who", this.t("bc_q_who"), "secondary", false));
        if (live && !S.open && (!ask || ["video", "stand", "moved"].includes(m.changed))) {
            if (visit && !["video", "home", "talk"].includes(m.of) && !m.here)
                b.push(this.btn("here", this.t("bc_v_here")));
            if (now < (m.days.at(-1) ?? o.at))
                b.push(this.btn("open:cancel", this.t("bo_cancel_booking"), "secondary", false));
            const c = this.classes.get(m.of);
            if (c && !ask && now >= o.at + c.min * 60)
                b.push(this.btn("record", this.t("bc_z_record"), "secondary", false));
            if (c && c.lessons > 1 && now >= o.at + (c.lessons - c.next) * 7 * 86400)
                b.push(this.btn("done", this.t("bc_z_certificate"), "secondary", false));
        }
        const kind = this.kinds.find((k) => k.id === m.of), papers = visit && kind.papers.length ? [`${this.t("bc_v_bring")}: ${kind.papers.map((p) => this.t(p)).join(", ")}`] : [], before = m.here && visit ? this.before(o) : -1, own = live && m.by_pass && now < o.at;
        return `${this.head(this.t("bc_ticket"))}${this.say()}${ask}${this.card(o, papers)}${m.days.length > 1 ? `${this.h2(this.t("bc_z_visits"))}${this.facts(m.days.map((x) => this.when(x)))}` : ""}${live && visit ? this.Q.order(m.of, o) : ""}${!o.paid && o.total && live ? this.sub(this.t("bc_pay_there", { amount: this.money(o.total) })) : ""}${visit && live ? this.sub(this.t("bc_v_says", { text: this.says(m.of, o.at, m.shared) })) : ""}${m.here && visit ? this.info(before ? this.t("bc_v_before", { n: this.num(before) }) : this.t("bc_v_next"), "success") : ""}${this.paidLine(o)}${S.open === "second" ? this.Q.secondBox(o, S.second_to) : S.open === "who" ? this.Q.whoBox(o) : ""}${S.open === "cancel" ? own ? this.box(this.t("bc_cancel"), this.info(this.t("bc_v_pass_gets")), this.btn("cancel", this.t("bo_cancel_booking"), "primary")) : this.askCancel(o, this.back(o)) : ""}${this.acts(...b)}`;
    }
    /** How many go in before this guest: those with a time in the order of their times, the others in the order they came. */
    before(o) { const now = Math.max(this.h.now(), o.at), l = [{ id: "a", came: o.at - 1200, at: o.at - 900 }, { id: "b", came: o.at - 600, at: null }, { id: o.id, came: o.at - 300, at: o.at }]; let n = 0; const left = [...l]; for (;;) {
        const x = amNext(left, now);
        if (x === null || x === o.id)
            return n;
        n++;
        left.splice(left.findIndex((y) => y.id === x), 1);
    } }
    html() { const S = this.S, on = S.at === "record" || S.at === "done" ? this.orders.get(S.id) : undefined; if (on)
        return S.at === "record" ? this.record(on) : this.certificate(on); return S.at === "plan" ? this.planPage() : S.at === "order" ? this.order() : S.at === "pass" ? this.passPage() : S.svc === "appointment" ? (S.at === "one" ? this.visit() : this.visits()) : S.at === "one" ? this.klass() : this.classList(); }
    input(f, v, on) { const S = this.S; S.why = ""; if (f === "shared")
        S.shared = on;
    else if (f === "day")
        S.day = v;
    else if (f === "who")
        S.who = v;
    else if (f === "second")
        this.Q.second = Number(v);
    else if (f === "second_to")
        S.second_to = v;
    else if (f.startsWith("may_")) {
        const o = this.orders.get(S.id);
        if (o)
            this.Q.setMay(o, f, on);
    } }
    hold(there = false) {
        const S = this.S, key = `${this.h.me}-${++this.n}`, base = { key, here: false, changed: "", next: 0, more: null, extra: 0, min: 0, video: null, by_pass: false, used: "", days: [], shared: S.shared, child: S.svc === "appointment" && S.who === "child" };
        if (S.svc === "appointment") {
            const k = this.kinds.find((x) => x.id === S.id), got = ClinicPart.is(k.id) ? k.id === "office" && this.mine() ? "bc_q_limit" : this.Q.hold(k.id, key, S.day, this.at(S.day, S.time)) : null;
            if (typeof got === "string") {
                S.why = got;
                return null;
            }
            const days = got ?? (k.course ? this.treat(k).at : [this.at(S.day, S.time)]), at = days[0] ?? 0;
            if (at <= this.h.now() || !got && !this.P.take(key, days.map((d) => ({ needs: [{ kind: k.id }], from: d, to: d + k.min * 60 })))) {
                S.why = "bo_why_full";
                return null;
            }
            const o = this.make({ svc: "appointment", by: k.by, title: this.t(k.word), at, total: this.cost(k), what: `${k.by.name}, ${this.t(S.who === "me" ? "bc_v_me" : "bc_v_child")}` });
            this.more.set(o.id, { of: k.id, kind: "visit", ...base, days });
            S.id = o.id;
            S.at = "order";
            if (there) {
                this.free(o);
                return null;
            }
            return { do: "pay", order: o.id, amount: o.total };
        }
        const c = this.classes.get(S.id);
        if (S.wait !== "offered" && !c.places.hold(key, 1)) {
            S.why = "bo_why_full";
            return null;
        }
        if (S.wait === "offered" && !this.line?.yes(this.h.me, this.h.now())) {
            S.wait = "";
            S.why = "bc_v_w_answer";
            return null;
        }
        if (S.wait === "offered") {
            c.places.most++;
            c.places.hold(key, 1);
        }
        const L = this.left(c), o = this.make({ svc: "class", by: HC_STUDIO, title: c.name, at: c.at, total: there ? 0 : L.pays, what: HC_STUDIO.name });
        this.more.set(o.id, { of: c.id, kind: "class", ...base, by_pass: there });
        S.id = o.id;
        S.at = "order";
        S.wait = "";
        if (there) {
            this.free(o);
            return null;
        }
        return { do: "pay", order: o.id, amount: o.total };
    }
    booked(o, _n, _ref) {
        const m = this.more.get(o.id);
        if (m.kind === "plan") {
            this.month = { order: o.id, kind: m.of, price: this.priceOf(m.of), pause: false, ends: false, from: this.today() };
            return true;
        }
        if (m.kind === "pass") {
            this.pass = new KlPass(o.total, 10, this.h.me, this.h.now(), 90);
            this.pass_order = o.id;
            return true;
        }
        if (m.kind === "class" && !this.classes.get(m.of).places.keep(m.key))
            return false;
        if (m.kind === "visit") {
            if (this.h.now() > o.until) {
                this.drop(m, o);
                return false;
            }
            if (ClinicPart.is(m.of) && !this.Q.booked(m.of, o, m.child)) {
                this.drop(m, o);
                return false;
            }
            if (m.child && !ClinicPart.is(m.of))
                this.Q.booked("home", o, true);
        }
        o.codes = [{ name: "", code: this.h.code() }];
        return true;
    }
    coming() { return super.coming().filter((o) => !["pass", "plan"].includes(this.more.get(o.id)?.kind ?? "")); }
    paid(id, n, ref) { const o = this.orders.get(id), m = this.more.get(id); if (!o || !m || o.state !== "booked") {
        const ok = super.paid(id, n, ref);
        if (ok && (m?.kind === "pass" || m?.kind === "plan"))
            this.S.at = m.kind;
        return ok;
    } if (!m.extra || m.changed !== "more_yes")
        return false; m.changed = "chosen"; m.extra = 0; o.paid += n; o.total += n; return true; }
    act(a) {
        const S = this.S, [k = "", ...r] = a.split(":"), v = r.join(":"), now = this.h.now();
        S.why = "";
        const did = S.did;
        S.did = "";
        if (k === "back") {
            S.open = "";
            if (S.at === "list")
                return { do: "home" };
            if (S.at === "record" || S.at === "done") {
                S.at = "order";
                return null;
            }
            if (S.at === "order")
                return { do: "mine" };
            S.at = "list";
            S.wait = "";
            return null;
        }
        if (k === "one") {
            S.at = "one";
            S.id = v;
            S.wait = "";
            return null;
        }
        if (k === "time") {
            S.time = Number(v);
            return null;
        }
        if (k === "pass" || k === "plan" || k === "record" || k === "done") {
            S.at = k;
            return null;
        }
        if (k === "planpick") {
            S.plan = v;
            return null;
        }
        if (k === "open") {
            S.open = v;
            if (!v)
                S.did = did;
            return null;
        }
        if (!this.h.online())
            return null;
        if (k === "pay")
            return this.hold();
        if (k === "there")
            return this.hold(true);
        if (k === "buypass") {
            const o = this.make({ svc: "class", by: HC_STUDIO, title: this.t("bc_v_pass"), at: now, total: 50 * this.h.unit() });
            this.more.set(o.id, { of: "", kind: "pass", key: "", child: false, here: false, shared: false, changed: "", next: 0, more: null, extra: 0, min: 0, video: null, by_pass: false, used: "", days: [] });
            return { do: "pay", order: o.id, amount: o.total };
        }
        if (k === "buyplan") {
            if (this.month)
                return null;
            const o = this.make({ svc: "class", by: HC_STUDIO, title: this.t("bc_z_plan"), at: now, total: this.now_bill().bill });
            this.more.set(o.id, { of: S.plan, kind: "plan", key: "", child: false, here: false, shared: false, changed: "", next: 0, more: null, extra: 0, min: 0, video: null, by_pass: false, used: "", days: [] });
            return { do: "pay", order: o.id, amount: o.total };
        }
        if (k === "planpause" || k === "planend" || k === "plankeep") {
            const M = this.month;
            if (!M)
                return null;
            if (k === "planpause")
                M.pause = true;
            else
                M.ends = k === "planend";
            return null;
        }
        if (k === "use") {
            const u = `p${++this.n}`, w = this.pass.use(u, this.h.me, this.classes.get(S.id).at);
            if (w !== "ok") {
                S.why = w === "frozen" ? "bc_v_w_paused" : w === "ended" ? "bo_why_over" : "bo_why_uses";
                return null;
            }
            this.hold(true);
            const m = this.more.get(S.id);
            if (m)
                m.used = u;
            else
                this.pass.back(u, now);
            return null;
        }
        if (k === "wait") {
            this.line = new KlWait([this.h.me], this.classes.get(S.id).at);
            S.wait = "waits";
            return null;
        }
        if (k === "nowait") {
            this.line?.no(this.h.me);
            S.wait = "";
            return null;
        }
        if (k === "pause") {
            this.pass.freeze(now, 14);
            this.paused = true;
            return null;
        }
        if (k === "family") {
            this.pass.share("family");
            this.family = true;
            return null;
        }
        if (k === "rest") {
            const o = this.orders.get(this.pass_order), back = this.pass.refund(this.pass.left(), now);
            if (!back)
                return null;
            o.back += back;
            S.did = this.t("bc_back_waits", { amount: this.money(back) });
            return { do: "back", order: o.id, amount: back };
        }
        const o = this.orders.get(S.id), m = o && this.more.get(o.id);
        if (!o || !m)
            return null;
        if (k === "again") {
            if (o.until > now)
                return { do: "pay", order: o.id, amount: o.total };
            S.why = "bc_e_w_over";
            return null;
        }
        if (k === "extra")
            return { do: "pay", order: o.id, amount: m.extra };
        if (k === "here") {
            m.here = true;
            return null;
        }
        if (k === "enter") {
            const x = m.video.enter(`${o.id}-link`, "phone", now);
            if (x === "in")
                S.did = this.t("bc_v_in");
            m.here = x === "early";
            return null;
        }
        if (k === "cancel") {
            S.open = "";
            const n = this.back(o);
            this.drop(m, o);
            if (m.by_pass) {
                this.pass.back(m.used, now);
                o.state = "cancelled";
                S.did = this.t("bc_v_pass_got");
                return null;
            }
            return this.giveBack(o, n);
        }
        if (k === "second") {
            if (this.Q.moveSecond(o, S.second_to, m.days)) {
                S.open = "";
                S.did = this.t("bc_q_moved_to", { date: this.date(bkDate(m.days[1], this.h.zone())) });
            }
            return null;
        }
        if (k === "choose" && (v === "other" || v === "keep")) {
            S.did = this.t(this.Q.says(o, v === "other" ? "other" : "wait"));
            m.changed = "chosen";
            return null;
        }
        if (k === "choose") {
            if (v === "money") {
                m.changed = "chosen";
                this.drop(m, o);
                return this.giveBack(o, o.paid);
            }
            if (v === "time") {
                o.at = m.next;
                m.changed = "chosen";
                return null;
            }
            if (v === "yes") {
                m.more.say("customer", true);
                m.changed = "more_said";
                return null;
            }
            m.more.say("customer", false);
            m.changed = "chosen";
            m.extra = 0;
            S.did = this.t("bc_v_found_first");
            return null;
        }
        return null;
    }
    drop(m, o) { if (ClinicPart.is(m.of))
        this.Q.drop(m.of, m.key, o);
    else if (m.kind === "class")
        this.classes.get(m.of).places.drop(m.key);
    else
        this.P.leave(m.key); }
    /** The sandbox plays the next customer, and somebody who gives a place back. */
    waits = ["choose:yes", "wait"];
    later(a, id) { if (a === "wait") {
        if (this.S.wait === "waits" && this.line) {
            this.line.free = 1;
            if (this.line.tick(this.h.now()).includes(this.h.me))
                this.S.wait = "offered";
        }
        return null;
    } const m = this.more.get(id); if (m?.changed === "more_said" && m.more.say("next", true) === "goes_on")
        m.changed = "more_yes"; return null; }
    sample(k) {
        const buy = () => { const r = this.act("pay"); if (r?.do === "pay")
            this.paid(r.order, r.amount, "prov"); return this.S.id; }, tom = bkDay(this.today(), 1);
        if (k.startsWith("visit")) {
            this.start("appointment", tom);
            if (k === "visit")
                return null;
            if (k === "visit_course" || k === "visit_course_paid") {
                this.act("one:back");
                this.html();
                if (k === "visit_course_paid")
                    buy();
                return null;
            }
            if (k === "visit_video") {
                this.act("one:video");
                return null;
            }
            this.act(k.startsWith("visit_more") ? "one:hair" : "one:check");
            if (k === "visit_one")
                return null;
            if (k === "visit_shared") {
                this.S.shared = true;
                return null;
            }
            if (k === "visit_there" || k === "visit_here") {
                this.html();
                this.act("there");
                if (k === "visit_here")
                    this.act("here");
                return null;
            }
            this.html();
            if (k === "visit_pay")
                return this.act("pay");
            const id = buy(), m = this.more.get(id), o = this.orders.get(id);
            if (k === "visit_away") {
                m.changed = "away";
                m.next = o.at + 3 * HC_H;
            }
            if (k.startsWith("visit_more")) {
                o.at = this.h.now() - 1200;
                m.more = new AmMore(o.total, 45);
                m.extra = 6 * this.h.unit();
                m.min = 20;
                m.more.ask(m.extra, 20, "next");
                m.changed = "more";
                if (k === "visit_more_yes") {
                    this.act("choose:yes");
                    this.later("choose:yes", id);
                }
            }
            if (k === "visit_cancel")
                this.act("open:cancel");
            return null;
        }
        if (k.startsWith("clinic")) {
            this.start("appointment", tom);
            const [, id = "office", more = ""] = k.split("_");
            if (id === "child")
                this.S.who = "child";
            this.act(`one:${["office", "spa", "home", "jab", "talk"].includes(id) ? id : "check"}`);
            this.html();
            if (!more && id !== "child" && id !== "leaves" && id !== "stand" && id !== "moved" && id !== "fee")
                return null;
            if (id === "office")
                this.act("there");
            else
                buy();
            const o = this.orders.get(this.S.id), m = this.more.get(o.id);
            if (id === "child")
                this.act("open:who");
            if (id === "leaves" || id === "stand" || id === "moved")
                m.changed = id;
            if (more === "late") {
                this.Q.behind.set(o.id, 240);
            }
            if (more === "move") {
                this.S.second_to = "14";
                this.act("open:second");
            }
            if (more === "again") {
                this.start("appointment", tom);
                this.act("one:office");
            }
            if (id === "fee") {
                o.at = this.h.now() - HC_H;
                m.days = [o.at];
                this.S.did = this.t("bc_q_fee", { amount: this.money(this.Q.fee(o)) });
                return this.giveBack(o, this.Q.fee(o));
            }
            return null;
        }
        this.start("class", "");
        if (k === "klass")
            return null;
        if (k.startsWith("klass_plan")) {
            this.act("plan");
            this.month = null;
            if (k !== "klass_plan") {
                this.S.plan = "all";
                const r = this.act("buyplan");
                if (r?.do === "pay")
                    this.paid(r.order, r.amount, "prov");
                if (k === "klass_plan_pause")
                    this.act("planpause");
                if (k === "klass_plan_end")
                    this.act("planend");
            }
            return null;
        }
        if (k.startsWith("klass_cert")) {
            this.act("one:words");
            const o = this.orders.get(buy());
            o.at = this.h.now() - 60 * 86400;
            this.came = new Set(k === "klass_cert" ? [3, 4, 5, 7, 8, 9, 10] : [3, 4, 5]);
            this.act("done");
            return null;
        }
        if (k === "klass_record") {
            this.act("one:dance");
            const o = this.orders.get(buy());
            o.at = this.h.now() - 86400;
            this.act("record");
            return null;
        }
        if (k === "klass_course") {
            this.act("one:words");
            return null;
        }
        if (k === "klass_full" || k === "klass_offered") {
            this.act("one:yoga");
            if (k === "klass_offered") {
                this.act("wait");
                this.later("wait", "");
            }
            return null;
        }
        if (k === "klass_buy") {
            this.act("pass");
            return null;
        }
        const r = this.act("buypass");
        if (r?.do === "pay")
            this.paid(r.order, r.amount, "prov");
        this.start("class", "");
        this.act("one:dance");
        if (k === "klass_one")
            return null;
        this.act("use");
        const m = this.more.get(this.S.id), o = this.orders.get(this.S.id);
        if (k === "klass_pass") {
            this.act("open:cancel");
            this.act("cancel");
            this.S.at = "pass";
            this.S.did = "";
        }
        if (k === "klass_video") {
            m.changed = "video";
            m.video = new KlVideo([this.h.me], () => `${o.id}-link`, (s) => s, o.at, o.at + 3600);
            this.act("enter");
        }
        if (k === "klass_nobody") {
            m.changed = "nobody";
            this.pass.back(m.used, this.h.now());
            o.state = "cancelled";
        }
        return null;
    }
}
