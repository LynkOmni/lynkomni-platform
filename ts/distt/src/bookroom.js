/** Rooms, halls and studios to hire for a guest in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json space): one price with each line, a list of people that is
 *  over the fire number is found before paying, a room that can be reached without steps, the same hour for many weeks with an answer for each date, paying in parts, a door
 *  that opens with the ticket and always lets people out, and staying longer only when nobody waits. On ts/src/spacelive.ts. Words bc_v_ (web/bookcust). */
import { bkDate, bkDay, bkMinute } from "./booklive.js";
import { MpPart } from "./bookmore.js";
import { SqDoors, sqFire, sqFree, sqHall, sqPays, sqPrice, sqReach, sqSeries } from "./spacelive.js";
import { VsPlan } from "./visitlive.js";
const RM_H = 3600, RM_BY = { name: "Work Loft", handle: "work.loft" }, RM_IS = { booked: "bo_s_confirmed", other_room: "bc_v_other_room", none: "bo_cannot_book", holiday: "bc_v_holiday" };
export class RoomPart extends MpPart {
    S;
    rooms = new Map();
    more = new Map();
    P = new VsPlan();
    D;
    out = [];
    constructor(h) { super(h, ["space"]); this.S = this.fresh(); this.D = new SqDoors((s) => `#${s}`); }
    fresh(day = "") { return { at: "list", id: "", why: "", did: "", open: "", svc: "space", n: 6, day, from: 600, hours: 2, weeks: 1, steps: false, parts: 1, longer: 60 }; }
    fill() {
        if (this.rooms.size)
            return;
        const u = this.h.unit();
        for (const r of [{ id: "loft", name: "Loft Meeting Room", word: "bc_v_r_meeting", most: 12, floor: 2, lift: "A", hour: 15 * u, clean: 0, deposit: 0, build: 0, kind: "meeting" }, { id: "studio", name: "Garden Studio", word: "bc_v_r_meeting", most: 14, floor: 0, lift: null, hour: 18 * u, clean: 0, deposit: 0, build: 0, kind: "meeting" }, { id: "hall", name: "Garden Hall", word: "bc_v_r_hall", most: 80, floor: 0, lift: null, hour: 60 * u, clean: 40 * u, deposit: 100 * u, build: 2, kind: "hall" }, { id: "quiet", name: "Quiet Room", word: "bc_v_r_quiet", most: 2, floor: 0, lift: null, hour: 0, clean: 0, deposit: 0, build: 0, kind: "quiet" }])
            this.rooms.set(r.id, r);
        for (const r of this.rooms.values())
            this.P.add({ id: r.id, kind: r.kind, size: 1 });
        this.P.take("x1", [{ needs: [{ kind: "meeting", only: ["loft"] }], from: this.on(1, 780), to: this.on(1, 900) }]);
        this.P.take("x2", [{ needs: [{ kind: "meeting", only: ["loft"] }], from: this.on(15, 600), to: this.on(15, 720) }]);
        const t = bkDay(this.today(), 1);
        this.out = [{ lift: "A", from: t, to: t }];
    }
    start(_svc, day) { this.fill(); this.S = this.fresh(day || bkDay(this.today(), 1)); }
    room(id = this.S.id) { return this.rooms.get(id); }
    listPage() { return `${this.head(this.t("bc_s_space"))}${this.list([...this.rooms.values()].map((r) => this.row(`one:${r.id}`, "ui-home", r.name, [this.t(r.word), this.t("bc_v_most", { n: this.num(r.most) }), ...(r.hour ? [this.t("bc_v_an_hour", { amount: this.money(r.hour) })] : [])], r.hour ? "" : this.t("bc_free"))), "most_used")}`; }
    want() { const S = this.S, r = this.room(), from = this.at(S.day, S.from), to = from + S.hours * RM_H, b = r.build * RM_H, price = sqPrice(from, to, this.h.zone(), { hour: r.hour, weekend_bp: 2000, night_from: 1080, night_bp: 1000, member_bp: 0, light_hour: r.kind === "hall" ? 4 * this.h.unit() : 0, cleaning: r.clean, deposit: r.deposit }, false); return { from, to, price: { ...price, total: sqFree(r.kind, "own_use", price.total).pays }, free: from > this.h.now() && this.P.isFree(r.id, from - b, to + b) }; }
    dates() { const S = this.S; return Array.from({ length: S.weeks }, (_, i) => { const day = bkDay(S.day, 7 * i), from = this.at(day, S.from); return { day, from, to: from + S.hours * RM_H }; }); }
    one() {
        const S = this.S, r = this.room(), w = this.want(), all = [...this.rooms.values()], fire = sqFire(S.n, 0, r.most, all.filter((x) => x.kind !== "quiet").map((x) => ({ id: x.id, most: x.most, free: x.id !== r.id }))), reach = S.steps ? sqReach({ floor: r.floor, lift: r.lift }, this.out, S.day, all.filter((x) => x.id !== r.id && x.kind === r.kind && x.most >= S.n).map((x) => ({ id: x.id, floor: x.floor, lift: x.lift, free: this.P.isFree(x.id, w.from, w.to) }))) : { ok: true, other: null };
        const go = (id) => (id ? { fix: { label: this.t("bc_v_see", { room: this.room(id).name }), act: `mp:one:${id}` } } : {}), stop = !fire.ok ? this.info(this.t("bc_v_fire", { n: this.num(r.most) }), "warning", go(fire.other)) : !reach.ok ? this.info(this.t("bc_v_lift"), "warning", go(reach.other)) : !w.free ? this.info(this.t("bo_not_free"), "info", { how: this.t("bc_v_not_free_how") }) : "";
        const LINE = { hours: "bc_v_hours_line", light: "bc_v_light", cleaning: "bc_c_u_cleaning" }, total = w.price.total * S.weeks, late = r.kind === "hall" && S.weeks === 1 && w.from - this.h.now() > 14 * 86400;
        return `${this.head(r.name)}${this.sub(`${this.t(r.word)} · ${this.t("bc_v_most", { n: this.num(r.most) })} · ${this.t(r.floor ? "bc_v_floor" : "bc_n_step_free", { n: this.num(r.floor) })}`)}${this.form(this.count("n", this.t("bc_people"), S.n, 100, 1), this.days("day", S.day, 28, 1), this.pick("from", this.t("bc_f_from"), String(S.from), Array.from({ length: 15 }, (_, i) => [String(420 + i * 60), this.clock(this.at(S.day, 420 + i * 60))])), this.pick("hours", this.t("bc_v_how_long"), String(S.hours), [1, 2, 3, 4, 6, 8].map((n) => [String(n), this.t("bc_v_hours", { n: this.num(n) })])), r.kind === "meeting" ? this.pick("weeks", this.t("bc_v_weeks"), String(S.weeks), [1, 2, 3, 4, 8].map((n) => [String(n), this.num(n)])) : "", late ? this.pick("parts", this.t("bc_v_parts"), String(S.parts), [1, 2, 3].map((n) => [String(n), this.num(n)])) : "")}${this.ticks(this.tick("steps", S.steps, this.t("bc_v_steps")))}${stop}${r.build ? this.sub(this.t("bc_v_build", { n: this.num(r.build) })) : ""}${this.say()}${stop ? "" : `<div class="bc-buy">${this.sums([...w.price.lines.map((l) => [this.t(LINE[l.what]), this.money(l.amount)]), ...(S.weeks > 1 ? [[this.t("bc_v_weeks"), this.num(S.weeks)]] : [])], total)}${r.hour ? this.sub(this.t("bc_v_dearer", { time: this.clock(this.at(S.day, 1080)) })) : ""}${r.deposit ? this.sub(this.t("bc_c_deposit", { amount: this.money(r.deposit) })) : ""}${late && S.parts > 1 ? this.sub(this.t("bc_v_parts_first", { amount: this.money(sqPays(total, Array(S.parts).fill(0), 0, 0, { tell: 0, safe: 0 }).parts[0]) })) : ""}${this.acts(this.btn("pay", this.t(total ? "bc_pay_now" : "bc_book"), "primary"))}</div>`}`;
    }
    // ---- a booking
    /** Each date that is still more than a day away gives its own part back. */
    back(o, m = this.more.get(o.id)) { const l = m.dates.filter((d) => d.room), late = l.filter((d) => this.at(d.day, bkMinute(m.from, this.h.zone())) < this.h.now() + 24 * RM_H).length; return o.paid - Math.ceil((o.paid * late) / Math.max(1, l.length)); }
    owes(o, m) { return sqPays(o.total, m.dues, o.paid, this.h.now(), { tell: 3 * 86400, safe: 7 * 86400 }); }
    nextIn(m) { return this.P.uses(m.of).find((b) => b.from >= m.until && !b.by.startsWith(m.key))?.from ?? null; }
    longer(m) { const next = this.nextIn(m), to = m.until + this.S.longer * 60; return { ok: next === null || to <= next, pay: Math.round((this.room(m.of).hour * this.S.longer) / 60), next }; }
    order() {
        const S = this.S, o = this.orders.get(S.id), m = o && this.more.get(o.id);
        if (!o || !m) {
            S.at = "list";
            return this.html();
        }
        if (o.state === "held")
            return `${this.head(o.title)}${this.heldLine(o)}${this.acts(this.btn("again", this.t("bc_pay_now"), "primary"))}`;
        const live = o.state === "booked", now = this.h.now(), b = [], p = m.dues.length > 1 && live ? this.owes(o, m) : null, L = this.longer(m);
        if (live && !S.open && !m.other) {
            if (now < m.until)
                b.push(this.btn("door", this.t("bc_v_door"), "primary", false));
            if (now >= m.from - 1800 && now < m.until && o.total)
                b.push(this.btn("open:longer", this.t("bc_v_longer"), "secondary", false));
            if (now < o.at)
                b.push(this.btn("open:cancel", this.t("bo_cancel_booking"), "secondary", false));
        }
        const series = m.dates.length > 1 ? `<ul class="bc-has">${m.dates.map((d) => `<li>${this.k.icon(d.is === "none" || d.is === "holiday" ? "ui-close" : "ui-check")}<span>${this.e(`${this.date(d.day)}: ${this.t(RM_IS[d.is])}${d.is === "other_room" ? ` (${this.room(d.room).name})` : ""}`)}</span></li>`).join("")}</ul>` : "", parts = p?.next ? `${this.info(this.t(p.state === "ok" ? "bc_v_part_next" : p.state === "tell" ? "bc_v_part_soon" : "bc_v_part_late", { amount: this.money(p.parts[this.part(o, p)]), date: this.date(bkDate(p.next, this.h.zone())) }), p.state === "ok" ? "info" : "warning")}${this.acts(this.btn("part", this.t("bc_pay_part", { amount: this.money(p.parts[this.part(o, p)]) })))}` : "";
        const lift = live && m.other ? this.choice(this.t("bc_z_lift", { room: this.room(m.other).name }), this.btn("choose:room", this.t("bc_v_boat_yes"), "primary"), o.paid > 0) : "";
        const longer = S.open === "longer" ? this.box(this.t("bc_v_longer"), `${this.form(this.pick("longer", this.t("bc_v_how_long"), String(S.longer), [30, 60, 90, 120].map((n) => [String(n), this.t("bc_late_min", { n: this.num(n) })])))}${L.ok ? this.big(this.money(L.pay)) : this.info(this.t("bc_v_next_group", { time: this.clock(L.next) }), "warning")}`, L.ok ? this.btn("longer", this.t("bc_pay_now"), "primary") : "") : "";
        return `${this.head(this.t("bc_ticket"))}${this.say()}${lift}${m.door ? this.info(this.t(m.door, { time: this.clock(m.from) }), m.door === "bc_v_door_open" ? "success" : "info") : ""}${this.card(o, [this.t("bc_m_ends", { time: this.clock(m.until) })])}${series}${m.deposit && live ? this.sub(this.t("bc_c_deposit", { amount: this.money(m.deposit) })) : ""}${this.paidLine(o)}${parts}${longer}${S.open === "cancel" ? this.askCancel(o, this.back(o)) : ""}${this.acts(...b)}${live ? this.sub(this.t("bc_v_way_out")) : ""}`;
    }
    /** The first part that is not paid. */
    part(o, p) { let sum = 0; for (let i = 0; i < p.parts.length; i++) {
        sum += p.parts[i];
        if (o.paid < sum)
            return i;
    } return p.parts.length - 1; }
    html() { return this.S.at === "order" ? this.order() : this.S.at === "one" ? this.one() : this.listPage(); }
    input(f, v, on) { const S = this.S, n = Number(v) || 0; S.why = ""; if (f === "steps")
        S.steps = on;
    else if (f === "day")
        S.day = v;
    else if (f === "n" || f === "from" || f === "hours" || f === "weeks" || f === "parts" || f === "longer")
        S[f] = n; if (this.room()?.kind !== "meeting")
        S.weeks = 1; if (this.room()?.kind !== "hall")
        S.parts = 1; }
    hold() {
        const S = this.S, r = this.room(), w = this.want(), key = `${this.h.me}-${++this.n}`;
        if (S.n > r.most || !w.free) {
            S.why = "bo_why_full";
            return null;
        }
        const dates = S.weeks > 1 ? sqSeries(this.P, key, r.id, this.dates(), new Set()) : [{ day: S.day, is: "booked", room: r.id }];
        if (S.weeks === 1 && !sqHall(this.P, `${key}|${S.day}`, { kind: r.kind, only: [r.id] }, w.from, w.to, r.build, r.build)) {
            S.why = "bo_why_full";
            return null;
        }
        const got = dates.filter((d) => d.room).length, total = w.price.total * got, soon = w.from - this.h.now() <= 14 * 86400, parts = soon ? 1 : S.parts, now = this.h.now(), dues = Array.from({ length: parts }, (_, i) => now + Math.floor(((w.from - 7 * 86400 - now) * i) / Math.max(1, parts - 1))), first = sqPays(total, dues, 0, now, { tell: 0, safe: 0 }).parts[0];
        const o = this.make({ svc: "space", by: RM_BY, title: r.name, at: w.from, total, what: this.t("bo_guests_n", { n: this.num(S.n) }) });
        this.more.set(o.id, { of: r.id, key, dates, from: w.from, to: w.to, dues, first, deposit: r.deposit, extra: 0, until: w.to, door: "", other: "" });
        S.id = o.id;
        S.at = "order";
        if (total)
            return { do: "pay", order: o.id, amount: first };
        this.free(o);
        return null;
    }
    booked(o, _n, _ref) { const m = this.more.get(o.id); if (this.h.now() > o.until && o.total) {
        this.leave(m);
        return false;
    } const code = this.h.code(); o.codes = [{ name: "", code }]; this.D.give(code, { doors: [m.of], from: m.from - 600, to: m.to }); return true; }
    leave(m) { for (const d of m.dates)
        this.P.leave(`${m.key}|${d.day}`); }
    paid(id, n, ref) { const o = this.orders.get(id), m = this.more.get(id); if (!o || !m || o.state !== "booked")
        return super.paid(id, n, ref); if (m.extra) {
        if (!this.P.take(`${m.key}+${m.until}`, [{ needs: [{ kind: this.room(m.of).kind, only: [m.of] }], from: m.until, to: m.extra }])) {
            m.extra = 0;
            return false;
        }
        m.until = m.extra;
        m.extra = 0;
        this.D.give(o.codes[0].code, { doors: [m.of], from: m.from - 600, to: m.until });
        o.total += n;
        o.paid += n;
        this.S.did = this.t("bc_v_longer_ok", { time: this.clock(m.until) });
        return true;
    } if (o.paid >= o.total)
        return false; o.paid += n; return true; }
    act(a) {
        const S = this.S, [k = "", ...r] = a.split(":"), v = r.join(":");
        S.why = "";
        const did = S.did;
        S.did = "";
        if (k === "back") {
            S.open = "";
            if (S.at === "list")
                return { do: "home" };
            if (S.at === "order")
                return { do: "mine" };
            S.at = "list";
            return null;
        }
        if (k === "one") {
            S.at = "one";
            S.id = v;
            if (this.room().kind === "quiet")
                S.n = 1;
            return null;
        }
        if (k === "open") {
            S.open = v;
            if (!v)
                S.did = did;
            return null;
        }
        const o = this.orders.get(S.id), m = o && this.more.get(o.id);
        if (k === "door" && o && m) {
            m.door = this.D.in(o.codes[0].code, m.of, this.h.now()) ? "bc_v_door_open" : "bc_v_door_wait";
            return null;
        }
        if (!this.h.online())
            return null;
        if (k === "pay")
            return this.hold();
        if (!o || !m)
            return null;
        if (k === "again") {
            if (o.until > this.h.now())
                return { do: "pay", order: o.id, amount: m.first };
            S.why = "bc_e_w_over";
            return null;
        }
        if (k === "part") {
            const p = this.owes(o, m);
            return { do: "pay", order: o.id, amount: p.parts[this.part(o, p)] };
        }
        if (k === "longer") {
            const L = this.longer(m);
            if (!L.ok)
                return null;
            S.open = "";
            m.extra = m.until + S.longer * 60;
            return { do: "pay", order: o.id, amount: L.pay };
        }
        if (k === "choose") {
            const day = m.dates[0].day, was = m.of;
            if (v === "money") {
                m.other = "";
                this.leave(m);
                this.D.stop(o.codes[0].code);
                return this.giveBack(o, o.paid);
            }
            this.leave(m);
            if (!sqHall(this.P, `${m.key}|${day}`, { kind: this.room(m.other).kind, only: [m.other] }, m.from, m.to, this.room(m.other).build, this.room(m.other).build)) {
                sqHall(this.P, `${m.key}|${day}`, { kind: this.room(was).kind, only: [was] }, m.from, m.to, this.room(was).build, this.room(was).build);
                S.why = "bo_why_full";
                return null;
            }
            m.of = m.other;
            m.other = "";
            m.dates[0].room = m.of;
            o.title = this.room(m.of).name;
            this.D.give(o.codes[0].code, { doors: [m.of], from: m.from - 600, to: m.to });
            return null;
        }
        if (k === "cancel") {
            S.open = "";
            const n = this.back(o);
            this.leave(m);
            this.D.stop(o.codes[0].code);
            return this.giveBack(o, n);
        }
        return null;
    }
    sample(k) {
        const buy = () => { const r = this.act("pay"); if (r?.do === "pay")
            this.paid(r.order, r.amount, "prov"); return this.S.id; };
        this.start("space", "");
        if (k === "room")
            return null;
        if (k === "room_quiet") {
            this.act("one:quiet");
            return null;
        }
        if (k === "room_hall" || k === "room_parts") {
            this.act("one:hall");
            Object.assign(this.S, { n: 60, day: bkDay(this.today(), 25), from: 1020, hours: 4, parts: 3 });
            if (k === "room_parts")
                buy();
            return null;
        }
        this.act("one:loft");
        if (k === "room_one")
            return null;
        if (k === "room_fire") {
            this.S.n = 20;
            return null;
        }
        if (k === "room_lift") {
            this.S.steps = true;
            return null;
        }
        if (k === "room_weeks") {
            this.S.weeks = 4;
            buy();
            return null;
        }
        if (k === "room_pay")
            return this.act("pay");
        const id = buy(), m = this.more.get(id), o = this.orders.get(id);
        if (k === "room_door" || k === "room_longer") {
            const d = m.from - this.h.now() + 1800;
            this.leave(m);
            m.from -= d;
            m.to -= d;
            m.until -= d;
            o.at = m.from;
            this.D.give(o.codes[0].code, { doors: [m.of], from: m.from, to: m.to });
            if (k === "room_door")
                this.act("door");
            else
                this.act("open:longer");
        }
        if (k === "room_broken")
            m.other = sqReach({ floor: 2, lift: "A" }, this.out, m.dates[0].day, [{ id: "studio", floor: 0, lift: null, free: this.P.isFree("studio", m.from, m.to) }]).other ?? "";
        if (k === "room_cancel")
            this.act("open:cancel");
        return null;
    }
}
