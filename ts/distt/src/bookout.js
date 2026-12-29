/** Tours and restaurant tables for a guest in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json): what is promised is written apart from what is hoped,
 *  safety is asked before the sale and the answers are not kept, a tour with too few guests or bad weather leaves the choice to the guest, a table waits as long as the next
 *  guests allow, an allergy reaches everyone who must know, and a bill is shared to the last cent. On ts/src/tourlive.ts and ts/src/tablelive.ts. Words bc_v_ (web/bookcust). */
import { bkDay } from "./booklive.js";
import { MpPart } from "./bookmore.js";
import { PlacePlan } from "./placeplan.js";
import { pdName, pdSvg } from "./plandraw.js";
import { pkKeys } from "./planpick.js";
import { RsKitchen, RsParty, rsChair, rsGrow, rsJoin, rsLate, rsNear, rsRain, rsSame, rsSplit, rsWaits } from "./tablelive.js";
import { TuFew, tuDive, tuLate, tuMoved, tuPass, tuRoute, tuSafe, tuTrip } from "./tourlive.js";
import { VISITS } from "./visits.generated.js";
import { VsPlaces, VsPlan } from "./visitlive.js";
const OT_H = 3600, OT_STAY = 90, OT_TIMES = [720, 750, 780, 810, 1080, 1110, 1140, 1170, 1200, 1230, 1260], OT_FOODS = ["none", "eggs", "gluten", "milk", "nuts", "shellfish"], OT_WHO = ["me", "ama", "leo"], OT_NAMES = { ama: "Ama", leo: "Leo" };
const OT_FOOD = { none: "bc_l_none", eggs: "bc_v_a_eggs", gluten: "bc_v_a_gluten", milk: "bc_v_a_milk", nuts: "bc_v_a_nuts", shellfish: "bc_v_a_shellfish" }, OT_HOUSES = [{ id: "grill", name: "Riverside Grill", handle: "riverside.grill", set: 0 }, { id: "hill", name: "Hill Kitchen", handle: "hill.kitchen", set: 25 }], OT_NEAR = { id: "garden", name: "Riverside Garden", m: 400 }, OT_BY = { name: "City Walks and Sea Trips", handle: "city.walks" };
/** Sights of the pass: what each is worth in it, and the weekdays it is closed (0 is Sunday). */
const OT_SIGHTS = [{ id: "fort", name: "Old Fort", worth: 12, shut: [] }, { id: "sea", name: "Sea Museum", worth: 14, shut: [1] }, { id: "garden", name: "Palm Garden", worth: 8, shut: [] }, { id: "tower", name: "Harbour Tower", worth: 10, shut: [] }, { id: "art", name: "City Art House", worth: 11, shut: [1, 2] }], OT_A_DAY = 2;
const OT_STOPS = [{ id: "Harbour Gate", kind: "gate", min: 30 }, { id: "Spice Market", kind: "market", min: 45 }, { id: "Lantern Street", kind: "street", min: 45 }], OT_OTHERS = [{ id: "Fish Market", kind: "market" }], OT_KID = "Leo", OT_JOIN = [["2"], ["1", "3"], ["2", "4"], ["3"]];
export class OutPart extends MpPart {
    S;
    tours = new Map();
    more = new Map();
    tables = new Map();
    kitchens = new Map();
    of = {};
    constructor(h) { super(h, ["tour", "table"]); this.S = this.fresh("tour"); }
    sights = new Set(OT_SIGHTS.map((x) => x.id));
    child = "";
    fresh(svc, day = "") { return { at: "list", id: "", why: "", did: "", open: "", svc, n: 2, age: 30, flies: 0, heart: false, pregnancy: false, day, time: 1140, food: "none", mine: "", wait: "", late: 15, tip: 0, stay: 2, same: false, water: false, medicine: false, carries: "" }; }
    fill() {
        if (this.tours.size)
            return;
        const u = this.h.unit(), add = (id, name, price, days, minute, min, most, x) => { this.tours.set(id, { id, name, price: price * u, at: this.on(days, minute), min, least: 1, places: new VsPlaces(most, this.h.now), dive: false, boats: [], sure: [], hope: [], ...x }); };
        add("whales", "Whale Boat", 30, 1, 480, 120, 20, { boats: [570, 660].map((m) => this.on(1, m)), sure: ["bc_v_s_sea"], hope: ["bc_v_h_whales"] });
        add("walk", "Old Town Walk", 12, 1, 630, 120, 14, { least: 4, sure: ["bc_v_s_guide"] });
        add("reef", "Reef Dive", 45, 2, 540, 240, 8, { dive: true, sure: ["bc_v_s_gear"], hope: ["bc_v_h_turtles"] });
        for (const id of ["grill", "hill", "garden"]) {
            const p = new VsPlan();
            [2, 2, 4, 6].forEach((n, i) => p.add({ id: `${i + 1}`, kind: "table", size: n, after: 600 }));
            this.tables.set(id, p);
            this.kitchens.set(id, new RsKitchen(20));
        }
        this.kitchens.get("grill").add(this.on(1, 1140), 19);
        const g = this.tables.get("grill");
        g.take("x0", [{ needs: [{ kind: "table", size: 6 }], from: this.on(1, 1215), to: this.on(1, 1320) }]);
        for (let i = 1; i < 4; i++)
            g.take(`x${i}`, [{ needs: [{ kind: "table" }], from: this.on(1, 1260), to: this.on(1, 1350) }]);
    }
    start(svc, day) { this.fill(); this.S = this.fresh(svc, day || this.today()); }
    // ---- tours
    tourList() { return `${this.head(this.t("bc_s_tour"))}${this.acts(this.btn("pass", this.t("bc_z_pass"), "secondary", false), this.btn("child", this.t("bc_z_school"), "secondary", false))}${this.list([...this.tours.values()].sort((a, b) => a.at - b.at).map((x) => this.row(`one:${x.id}`, "ui-compass", x.name, [this.when(x.at), this.t("bc_e_left", { n: this.num(x.places.free()) })], this.money(x.price))))}`; }
    /** Days are counted from the first one; a sight goes on a day it is open, and what fits on no day comes off the price. */
    passFor() { const S = this.S, u = this.h.unit(), from = S.day, open = (x) => Array.from({ length: S.stay }, (_, i) => i).filter((i) => !x.shut.includes(new Date(`${bkDay(from, i)}T00:00:00Z`).getUTCDay())), l = OT_SIGHTS.filter((x) => this.sights.has(x.id)), all = l.reduce((n, x) => n + x.worth * u, 0), p = tuPass(all, l.map((x) => ({ id: x.id, worth: x.worth, days: open(x) })), S.stay, OT_A_DAY); return { plan: p.plan, pays: (all - p.back) * S.n, all: all - p.back, from }; }
    planned(p) { const m = new Map(); for (const x of OT_SIGHTS) {
        const d = p.plan.get(x.id);
        if (d !== undefined)
            m.set(d, [...(m.get(d) ?? []), x.name]);
    } return [...m].sort((a, b) => a[0] - b[0]).map(([d, l]) => `${this.date(bkDay(p.from, d))}: ${l.join(", ")}`); }
    passPage() {
        const S = this.S, p = this.passFor(), out = OT_SIGHTS.filter((x) => this.sights.has(x.id) && !p.plan.has(x.id));
        return `${this.head(this.t("bc_z_pass"))}${this.sub(this.t("bc_z_pass_how", { n: this.num(OT_A_DAY) }))}${this.form(this.count("n", this.t("bc_people"), S.n, 8, 1), this.days("day", S.day, 7, 1), this.pick("stay", this.t("bc_v_how_long"), String(S.stay), [1, 2, 3].map((n) => [String(n), this.t("bc_v_pass_days", { n: this.num(n) })])))}${this.ticks(...OT_SIGHTS.map((x) => this.tick(`sight:${x.id}`, this.sights.has(x.id), x.name)))}${p.plan.size ? `${this.h2(this.t("bc_z_your_days"))}${this.facts(this.planned(p))}` : ""}${out.length ? this.info(this.t("bc_z_off", { list: out.map((x) => x.name).join(", ") })) : ""}${this.say()}${p.pays ? `<div class="bc-buy">${this.sums([[this.t("bc_each", { n: this.num(S.n), amount: this.money(p.all) }), this.money(p.pays)]], p.pays)}${this.acts(this.btn("paypass", this.t("bc_pay_now"), "primary"))}</div>` : ""}`;
    }
    /** A parent's yes to one trip of a school. Medicine has an adult who carries it; only a swimmer with a yes goes into the water. */
    trip() { const S = this.S; return tuTrip([{ id: "kid", yes_to: "whales", ...(S.medicine ? { medicine: { by: S.carries || null } } : {}), swims: S.water, water_yes: S.water }], "whales", 1, 10); }
    childPage() {
        const S = this.S, x = this.tours.get("whales"), name = OT_KID, r = this.trip(), top = `${this.head(this.t("bc_z_school"))}${this.big(x.name)}${this.sub(this.when(x.at))}`;
        if (this.child)
            return `${top}${this.info(this.t(this.child === "goes" ? "bc_z_goes" : "bc_z_stays", { name }), "success")}${this.acts(this.btn("child_again", this.t("change")))}`;
        return `${top}<h2 class="bc-g">${this.e(this.t("bc_z_child", { name }))}</h2>${this.ticks(this.tick("water", S.water, this.t("bc_z_water")), this.tick("medicine", S.medicine, this.t("bc_z_medicine")))}${S.medicine ? `${this.form(this.pick("carries", this.t("bc_z_carries"), S.carries, [["", this.t("bc_l_none")], ["teacher", this.t("bc_z_teacher")]], "most_used"))}${r.stay.length ? this.info(this.t("bc_z_medicine_first"), "warning") : ""}` : ""}${this.sub(this.t("bc_v_weather_rule"))}${this.acts(r.go.length ? this.btn("kid:goes", this.t("bc_z_yes", { name }), "primary") : "", this.btn("kid:stays", this.t("bc_z_no", { name })))}`;
    }
    /** The answers are read here and not kept. */
    safe(x) { const S = this.S; if (!x.dive)
        return { stop: [], fly: null }; const ends = x.at + x.min * 60, r = tuSafe({ cm: [0, 999], g: [0, 999999], from: 10, not: VISITS.tour.health }, { cm: 1, g: 1, age: S.age, has: [...(S.heart ? ["heart"] : []), ...(S.pregnancy ? ["pregnancy"] : [])] }); return { stop: r.why, fly: S.flies ? tuDive(ends, 1, ends + S.flies * OT_H) : null }; }
    tour() {
        const S = this.S, x = this.tours.get(S.id), s = this.safe(x), bad = !!s.stop.length || (!!s.fly && !s.fly.ok);
        const ask = x.dive ? `<h2 class="bc-g">${this.e(this.t("bc_v_safety"))}</h2>${this.form(this.count("age", this.t("bc_v_age"), S.age, 90, 5), this.pick("flies", this.t("bc_v_fly"), String(S.flies), [["0", this.t("bc_v_fly_no")], ...[12, 18, 24, 48].map((n) => [String(n), this.t("bc_v_hours", { n: this.num(n) })])]))}${this.ticks(this.tick("heart", S.heart, this.t("bc_v_heart")), this.tick("pregnancy", S.pregnancy, this.t("bc_v_pregnant")))}${this.sub(this.t("bc_v_not_kept"))}` : "";
        return `${this.head(x.name)}${this.big(this.when(x.at))}${this.sub(`${this.t("bc_late_min", { n: this.num(x.min) })} · ${this.t("bc_e_left", { n: this.num(x.places.free()) })}`)}${this.h2(this.t("bc_v_sure"))}${this.facts(x.sure.map((w) => this.t(w)))}${x.hope.length ? this.info(`${x.hope.map((w) => this.t(w)).join(" ")} ${this.t("bc_v_hope")}`) : ""}${this.form(this.count("n", this.t("bc_people"), S.n, 8, 1))}${ask}${s.stop.length ? this.info(this.t(s.stop[0] === "age" ? "bc_v_w_age" : "bc_v_w_health", { n: this.num(10) }), "warning") : ""}${s.fly && !s.fly.ok ? this.info(this.t("bc_v_w_fly", { n: this.num(s.fly.hours) }), "warning") : ""}${this.say()}<div class="bc-buy">${this.sums([[this.t("bc_each", { n: this.num(S.n), amount: this.money(x.price) }), this.money(S.n * x.price)]], S.n * x.price)}${bad ? "" : this.acts(this.btn("pay", this.t("bc_pay_now"), "primary"))}</div>${this.facts([this.t("bc_v_weather_rule"), ...(x.least > 1 ? [this.t("bc_v_least", { n: this.num(x.least) })] : []), ...(x.boats.length ? [this.t("bc_v_boat_rule", { n: this.num(10), amount: this.money(5 * this.h.unit()) })] : [])])}`;
    }
    // ---- tables
    houses() { return `${this.head(this.t("bc_s_table"))}${this.list(OT_HOUSES.map((x) => this.row(`one:${x.id}`, "ui-clock", x.name, [this.t(x.set ? "bc_v_set" : "bc_v_card")], x.set ? this.money(x.set * this.h.unit()) : this.t("bc_free"))), "most_used")}`; }
    want() {
        const S = this.S, from = this.at(S.day, S.time);
        const has = (t) => this.seats(S.id, S.n, t), K = this.kitchens.get(S.id);
        return { from, to: from + OT_STAY * 60, tables: has(from), cook: K.fits(from, S.n) ? from : OT_TIMES.map((m) => this.at(S.day, m)).filter((t) => t > this.h.now() && K.fits(t, S.n) && has(t).length).sort((a, b) => Math.abs(a - from) - Math.abs(b - from) || a - b)[0] ?? null };
    }
    /** One table that fits, or for a large party the fewest tables that stand together. */
    seats(house, n, t) { const P = this.tables.get(house), one = P.fits({ kind: "table", size: n }, t, t + OT_STAY * 60); return one.length ? one : n > 6 ? (rsJoin([...P.units.values()].map((u, i) => ({ id: u.id, seats: u.size, beside: OT_JOIN[i], free: P.isFree(u.id, t, t + OT_STAY * 60) })), [], n) ?? []) : []; }
    /** The room as the house laid it out, its tables named as in its own list. */
    room = null;
    laid() { if (this.room)
        return this.room; const P = new PlacePlan(), t = (n, x, y, chairs, shape, turn = 0) => { P.add("table", x, y, { name: String(n), chairs, shape, turn, whole: true }); }; P.add("thing", 50, 0, { what: "bar", w: 200, h: 44 }); t(1, -120, 10, 2, "round"); t(2, -120, 145, 2, "round"); t(3, -10, 125, 4, "round"); t(4, 125, 125, 6, "long"); P.add("thing", 0, 225, { what: "door", w: 90, h: 24 }); P.add("thing", 125, 225, { what: "toilet", w: 90, h: 40 }); P.confirm("sample"); return (this.room = P); }
    /** Which tables are free at the chosen time and large enough; one of them may be pressed. */
    roomHtml(free) { const S = this.S, P = this.laid(), t = (k, v) => this.t(k, v), esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), all = this.tables.get("grill"), state = (n) => (n === S.mine ? "yours" : free.includes(n) ? "" : "taken"); pkKeys(); if (S.mine && !free.includes(S.mine))
        S.mine = ""; return `${this.sub(S.mine ? `${t("pp_k_yours")}: ${t("pp_table_n", { name: this.num(Number(S.mine)) })}` : t("bc_v_pick_table"))}<div class="pp"><div class="pp-box pp-see">${pdSvg(P, { t, esc, num: (n) => this.num(n), see: true, state: (x) => state(P.part(x.part).name), part: (p) => (p.kind === "table" && free.includes(p.name) ? ` role="button" tabindex="0" aria-pressed="${p.name === S.mine}" aria-label="${esc(`${t("pp_table_n", { name: this.num(Number(p.name)) })}, ${t("bc_people")} ${this.num(all.units.get(p.name).size)}`)}" data-act="mp:table:${p.name}"` : p.kind === "table" ? ` aria-label="${esc(pdName(P, p, t))}"` : "") }, 120, t("pp_plan"))}</div></div>`; }
    /** The table of this guest's last visit to this house. */
    last(t) { const P = this.tables.get("grill"), then = bkDay(this.today(), -40); return rsSame([{ day: then, table: "3" }], then, new Set(P.units.keys()), (x) => P.units.get(x).size >= this.S.n && P.isFree(x, t, t + OT_STAY * 60)); }
    table() {
        const S = this.S, name = this.name(S.id), set = OT_HOUSES.find((x) => x.id === S.id)?.set ?? 0, times = OT_TIMES.filter((m) => this.at(S.day, m) > this.h.now());
        if (!times.includes(S.time))
            S.time = times.at(-1) ?? S.time;
        const w = this.want(), near = rsNear([{ id: OT_NEAR.id, m: OT_NEAR.m, free: S.id === "grill" && this.tables.get(OT_NEAR.id).fits({ kind: "table", size: S.n }, w.from, w.to).length > 0 }], null), hour = (t) => { const m = Math.round((t - this.at(S.day, 0)) / 60); return String(m); };
        const no = !times.length ? this.info(this.t("bc_none"), "info", { how: this.t("bc_none_how") }) : !w.tables.length ? this.info(this.t(near.offer ? "bc_v_near" : "bc_v_no_table", { place: OT_NEAR.name, n: this.num(OT_NEAR.m) }), "info", near.offer ? { fix: { label: this.t("bc_v_near_yes"), act: `mp:one:${OT_NEAR.id}` } } : {}) : w.cook === null ? this.info(this.t("bc_v_no_table")) : w.cook !== w.from ? this.info(this.t("bc_v_cook", { time: this.clock(w.cook) }), "info", { fix: { label: this.t("bc_v_take_time"), act: `mp:time:${hour(w.cook)}` } }) : "", ok = !no;
        return `${this.head(name)}${this.form(this.count("n", this.t("bc_people"), S.n, 12, 1), this.days("day", S.day))}${times.length ? this.chips("time", this.t("bc_pick_time"), times.map((m) => [String(m), this.clock(this.at(S.day, m))]), String(S.time)) : ""}${no}${this.form(this.pick("food", this.t("bc_v_allergy"), S.food, OT_FOODS.map((f) => [f, this.t(OT_FOOD[f])]), "most_used"))}${S.food === "none" ? "" : this.sub(this.t("bc_v_allergy_how"))}${ok && S.n > 6 ? this.info(this.t("bc_z_joined", { n: this.num(w.tables.length) }), "success") : ""}${S.id === "grill" && S.n <= 4 ? this.ticks(this.tick("same", S.same, this.t("bc_z_same"))) : ""}${ok && S.id === "grill" && S.same && S.n <= 4 ? this.info(this.t(this.last(w.from).table ? "bc_z_same_ok" : "bc_z_same_busy"), this.last(w.from).table ? "success" : "info") : ""}${ok && S.id === "grill" && S.n <= 6 && !(S.same && S.n <= 4) ? this.roomHtml(this.tables.get("grill").fits({ kind: "table", size: S.n }, w.from, w.to)) : ""}${this.say()}${ok ? `<div class="bc-buy">${set ? this.sums([[this.t("bc_each", { n: this.num(S.n), amount: this.money(set * this.h.unit()) }), this.money(S.n * set * this.h.unit())]], S.n * set * this.h.unit()) : ""}${this.acts(this.btn("pay", this.t(set ? "bc_pay_now" : "bc_book"), "primary"))}</div>` : ""}${set ? this.facts([this.t("bc_v_chair")]) : ""}${S.wait ? this.info(S.wait, "success") : S.id === "grill" ? this.acts(this.btn("walkin", this.t("bc_v_walkin"))) : ""}`;
    }
    name(id) { return OT_HOUSES.find((x) => x.id === id)?.name ?? OT_NEAR.name; }
    // ---- the bill, shared
    lines() { const u = this.h.unit(); return [{ what: "bc_v_d_starter", amount: 12 * u }, { what: "bc_v_d_fish", amount: 14 * u }, { what: "bc_v_d_stew", amount: 9 * u }, { what: "bc_v_d_juice", amount: 3 * u }]; }
    split() { const l = this.lines(), sum = l.reduce((n, x) => n + x.amount, 0); return rsSplit(OT_WHO, l.map((x) => ({ amount: x.amount, of: [...(this.of[x.what] ?? new Set(["me"]))] })), Math.round((sum * this.S.tip) / 100), null); }
    bill(o) {
        const r = this.split(), m = this.more.get(o.id), who = (w) => (w === "me" ? this.t("bc_you") : OT_NAMES[w]);
        return `${this.head(this.t("bc_v_split"))}${this.lines().map((x) => `<section class="bc-ask"><h2 class="bc-g">${this.e(this.t(x.what))}: ${this.e(this.money(x.amount))}</h2><div class="bc-needs three">${OT_WHO.map((w) => this.tick(`of:${x.what}:${w}`, (this.of[x.what] ?? new Set(["me"])).has(w), who(w))).join("")}</div></section>`).join("")}${this.form(this.pick("tip", this.t("bc_v_tip"), String(this.S.tip), [0, 5, 10, 15].map((n) => [String(n), n ? `${this.num(n)} %` : this.t("bc_l_none")])))}<div class="bc-buy">${this.sums([...r.pays].map(([w, n]) => [who(w), this.money(n)]), r.total)}${m.bill ? this.sub(this.t("bc_paid", { amount: this.money(m.bill) })) : this.acts(this.btn("mybill", this.t("bc_pay_part", { amount: this.money(r.pays.get("me")) }), "primary"))}</div>`;
    }
    // ---- a booking
    back(o) { const x = this.more.get(o.id); return o.svc === "tour" ? (this.h.now() <= o.at - 24 * OT_H ? o.paid : 0) : rsChair(o.paid, o.at, this.h.now(), { free_h: 24, back_bp: 5000 }, false) - x.bill; }
    boat(o) { const x = this.tours.get(this.more.get(o.id).of); return tuLate(this.S.n, o.at + this.S.late * 60, { left: o.at, free_min: 10, fee: 5 * this.h.unit(), back_bp: 3000 }, o.paid, x.boats.map((at, i) => ({ id: String(i), at, free: 6 }))); }
    order() {
        const S = this.S, o = this.orders.get(S.id), m = o && this.more.get(o.id);
        if (!o || !m) {
            S.at = "list";
            return this.html();
        }
        if (o.state === "held")
            return `${this.head(o.title)}${this.heldLine(o)}${this.acts(this.btn("again", this.t("bc_pay_now"), "primary"))}`;
        const tour = o.svc === "tour", pass = m.of === "pass", P = m.menus, live = o.state === "booked", now = this.h.now(), b = [], f = m.few, x = this.tours.get(m.of);
        const ask = m.changed === "few" ? this.choice(this.t("bc_v_few", { n: this.num(3), m: this.num(x.least) }), `${this.btn("choose:go", this.t("bc_v_few_go", { amount: this.money(f.each) }), "primary")}${this.btn("choose:wait", this.t("bc_v_few_wait"))}`) : m.changed === "few_said" ? this.info(this.t("bc_v_few_asked")) : m.changed === "few_yes" ? `<section class="bc-ask">${this.info(this.t("bc_v_few_all"), "success")}${this.acts(this.btn("extra", this.t("bc_v_pay_more", { amount: this.money(m.extra) }), "primary"))}</section>` : m.changed === "weather" ? this.choice(this.t("bc_v_sea"), m.next ? this.btn("choose:day", this.t("bc_v_go_on", { when: this.when(m.next) }), "primary") : "") : m.changed === "route" ? this.choice(this.t("bc_z_route", { list: m.stops.join(", "), amount: this.money(m.owed) }), this.btn("choose:route", this.t("bc_v_boat_yes"), "primary")) : m.changed === "rain" ? this.choice(this.t("bc_z_rain", { time: this.clock(m.next) }), this.btn("choose:in", this.t("bc_v_boat_yes"), "primary")) : "";
        if (live && !ask && !S.open) {
            if (tour ? x?.boats.length && now < o.at + 600 : now < o.at)
                b.push(this.btn("open:late", this.t("bc_late"), "secondary", false));
            if (P && now < o.at)
                b.push(this.btn("open:menus", this.t("bc_z_menus"), "secondary", false));
            if (!tour && !m.joined.length && now < o.at)
                b.push(this.btn("open:more", this.t("bc_v_more"), "secondary", false));
            if (!tour && now >= o.at)
                b.push(this.btn("bill", this.t("bc_v_split"), "secondary", false));
            if (now < o.at)
                b.push(this.btn("open:cancel", this.t("bo_cancel_booking"), "secondary", false));
        }
        let late = "";
        if (S.open === "late") {
            const pick = this.form(this.pick("late", this.t("bc_late_how"), String(S.late), [10, 15, 20, 30, 45].map((n) => [String(n), this.t("bc_late_min", { n: this.num(n) })])));
            if (tour) {
                const r = this.boat(o);
                late = this.box(this.t("bc_late"), `${pick}${this.info(r.boat === null ? this.t("bc_v_boat_none", { amount: this.money(r.back) }) : this.t(r.pay ? "bc_v_boat_fee" : "bc_v_boat_free", { time: this.clock(x.boats[Number(r.boat)]), amount: this.money(r.pay) }))}`, this.btn("late", this.t("bc_v_boat_yes"), "primary"));
            }
            else {
                const r = rsLate(o.at, S.late, OT_STAY, this.next(o, m));
                late = this.box(this.t("bc_late"), `${pick}${this.info(r.ok ? this.t("bc_v_kept", { time: this.clock(r.until) }) : this.t("bc_v_short", { n: this.num(r.stay_min) }), r.ok ? "info" : "warning")}`, this.btn("late", this.t("bc_v_tell"), "primary"));
            }
        }
        const more = S.open === "more" ? this.box(this.t("bc_v_more"), this.form(this.count("n", this.t("bc_people"), Math.min(6, S.n), 6, 1)), this.btn("grow", this.t("bc_v_more_do"), "primary")) : "";
        const sum = m.fish + m.stew, open = now <= o.at - 24 * OT_H, size = P ? this.party(o) : 0, dish = (id, w, v) => this.count(id, this.t(w), v, size), menus = S.open === "menus" && P ? this.box(this.t("bc_z_menus"), open ? `${this.form(dish("fish", "bc_v_d_fish", m.fish), dish("stew", "bc_v_d_stew", m.stew))}${this.info(this.t("bc_z_chosen", { n: this.num(sum), m: this.num(size) }), sum === size ? "success" : "info")}` : this.info(this.t("bc_z_menus_over"), "warning"), open && sum === size ? this.btn("menus", this.t("bc_v_tell"), "primary") : "") : "";
        const told = P?.changes ? [`${this.t("bc_v_d_fish")}: ${this.num(P.menus.get("fish") ?? 0)}, ${this.t("bc_v_d_stew")}: ${this.num(P.menus.get("stew") ?? 0)}`] : [], plan = pass ? this.facts(m.plan) : "", until = P && live && open ? this.sub(this.t("bc_z_menus_until", { when: this.when(o.at - 24 * OT_H) })) : "";
        return `${this.head(this.t("bc_ticket"))}${this.say()}${ask}${this.card(o, [...told, ...(m.joined.length ? [this.t("bc_z_joined", { n: this.num(m.joined.length + 1) })] : []), ...(m.food !== "none" ? [`${this.t("bc_v_allergy")}: ${this.t(OT_FOOD[m.food])}`] : [])])}${plan}${until}${this.paidLine(o)}${menus}${late}${more}${S.open === "cancel" ? this.askCancel(o, this.back(o)) : ""}${this.acts(...b)}`;
    }
    party(o) { return this.sizes.get(o.id) ?? 0; }
    sizes = new Map();
    /** When the next guests need this table, or one of the tables put together. */
    next(o, m) { const l = [m.table, ...m.joined].flatMap((x) => this.tables.get(m.of).uses(x).find((b) => b.from > o.at)?.from ?? []); return l.length ? Math.min(...l) : null; }
    html() { const S = this.S; if (S.at === "bill") {
        const o = this.orders.get(S.id);
        if (o)
            return this.bill(o);
        S.at = "list";
    } if (S.at === "pass")
        return this.passPage(); if (S.at === "child")
        return this.childPage(); return S.at === "order" ? this.order() : S.svc === "tour" ? (S.at === "one" ? this.tour() : this.tourList()) : S.at === "one" ? this.table() : this.houses(); }
    input(f, v, on) { const S = this.S, n = Number(v) || 0; S.why = ""; if (f.startsWith("of:")) {
        const [, d = "", w = ""] = f.split(":"), s = (this.of[d] ??= new Set(["me"]));
        if (on)
            s.add(w);
        else if (s.size > 1)
            s.delete(w);
        return;
    } if (f.startsWith("sight:")) {
        const s = f.slice(6);
        if (on)
            this.sights.add(s);
        else
            this.sights.delete(s);
        return;
    } if (f === "fish" || f === "stew") {
        const m = this.more.get(S.id);
        if (m)
            m[f] = n;
        return;
    } if (f === "heart" || f === "pregnancy" || f === "same" || f === "water" || f === "medicine")
        S[f] = on;
    else if (f === "day" || f === "food" || f === "carries")
        S[f] = v;
    else if (f === "stay" || f === "n" || f === "age" || f === "flies" || f === "late" || f === "tip")
        S[f] = n; }
    hold() {
        const S = this.S, key = `${this.h.me}-${++this.n}`, none = { few: null, next: 0, owed: 0, bill: 0, extra: 0, joined: [], plan: [], menus: null, fish: 0, stew: 0, stops: [], changed: "" };
        if (S.at === "pass") {
            const p = this.passFor();
            if (!p.pays)
                return null;
            const o = this.make({ svc: "tour", by: OT_BY, title: this.t("bc_z_pass"), at: this.at(p.from, 540), total: p.pays, what: this.t("bo_guests_n", { n: this.num(S.n) }) });
            this.more.set(o.id, { of: "pass", food: "none", table: key, ...none, plan: this.planned(p) });
            S.id = o.id;
            S.at = "order";
            return { do: "pay", order: o.id, amount: o.total };
        }
        if (S.svc === "tour") {
            const x = this.tours.get(S.id), s = this.safe(x);
            if (s.stop.length || (s.fly && !s.fly.ok))
                return null;
            if (!x.places.hold(key, S.n)) {
                S.why = "bo_why_full";
                return null;
            }
            const o = this.make({ svc: "tour", by: OT_BY, title: x.name, at: x.at, total: S.n * x.price, what: this.t("bo_guests_n", { n: this.num(S.n) }) });
            this.more.set(o.id, { of: x.id, food: "none", table: key, ...none });
            S.id = o.id;
            S.at = "order";
            return { do: "pay", order: o.id, amount: o.total };
        }
        const w = this.want(), h = OT_HOUSES.find((x) => x.id === S.id), total = (h?.set ?? 0) * this.h.unit() * S.n, o0 = this.tables.get(S.id), mine = S.id === "grill" && S.same && S.n <= 4 ? this.last(w.from).table : S.id === "grill" && S.n <= 6 ? S.mine || null : null, needs = S.n > 6 ? w.tables.map((x) => ({ kind: "table", only: [x] })) : [{ kind: "table", size: S.n, ...(mine ? { only: [mine] } : {}) }], got = w.cook === w.from && w.tables.length ? o0.take(key, [{ needs, from: w.from, to: w.to }]) : null;
        if (!got) {
            S.why = "bo_why_full";
            return null;
        }
        this.kitchens.get(S.id).add(w.from, S.n);
        const o = this.make({ svc: "table", by: { name: this.name(S.id), handle: h?.handle ?? "riverside.grill" }, title: this.name(S.id), at: w.from, total, what: this.t("bo_guests_n", { n: this.num(S.n) }) });
        this.more.set(o.id, { of: S.id, food: S.food, table: got[0][0], ...none, joined: got[0].slice(1), menus: S.n >= 6 && h?.set ? new RsParty(S.n, h.set * this.h.unit(), w.from - 24 * OT_H) : null, fish: S.n });
        this.sizes.set(o.id, S.n);
        S.id = o.id;
        S.at = "order";
        if (total)
            return { do: "pay", order: o.id, amount: total };
        this.free(o);
        return null;
    }
    booked(o, _n, _ref) { const m = this.more.get(o.id); if (m.of === "pass" && this.h.now() > o.until)
        return false; if (o.svc === "tour" && this.tours.get(m.of)?.places.keep(m.table) === false)
        return false; if (o.svc === "table" && this.h.now() > o.until && o.total) {
        this.leave(o, m);
        return false;
    } o.codes = [{ name: "", code: this.h.code() }]; return true; }
    leave(o, m) { if (o.svc === "tour")
        this.tours.get(m.of)?.places.drop(m.table);
    else {
        const P = this.tables.get(m.of), key = this.key(m, o);
        for (const u of [m.table, ...m.joined])
            P.leave(key, u);
    } }
    key(m, o) { return this.tables.get(m.of).uses(m.table).find((b) => b.from === o.at)?.by ?? ""; }
    /** What is paid beside the booking: the higher price everyone agreed to, a later boat, or a part of the bill. */
    paid(id, n, ref) { const o = this.orders.get(id), m = this.more.get(id); if (!o || !m || o.state !== "booked")
        return super.paid(id, n, ref); if (this.S.at === "bill") {
        if (m.bill)
            return false;
        m.bill = n;
        this.S.at = "order";
    }
    else {
        if (!m.extra)
            return false;
        if (m.changed === "few_yes") {
            m.changed = "chosen";
            this.S.did = this.t("bc_v_few_runs");
        }
        else {
            o.at = m.next;
            this.S.did = this.t("bc_v_boat_ok", { time: this.clock(o.at) });
        }
        m.extra = 0;
        o.total += n;
    } o.paid += n; return true; }
    act(a) {
        const S = this.S, [k = "", ...r] = a.split(":"), v = r.join(":");
        S.why = "";
        const did = S.did;
        S.did = "";
        if (k === "back") {
            S.open = "";
            if (S.at === "list")
                return { do: "home" };
            if (S.at === "bill") {
                S.at = "order";
                return null;
            }
            if (S.at === "order")
                return { do: "mine" };
            S.at = "list";
            return null;
        }
        if (k === "pass" || k === "child") {
            S.at = k;
            if (k === "pass" && S.day <= this.today())
                S.day = bkDay(this.today(), 1);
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
        if (k === "table") {
            S.mine = S.mine === v ? "" : v;
            return null;
        }
        if (k === "open") {
            S.open = v;
            if (!v)
                S.did = did;
            return null;
        }
        if (k === "bill") {
            S.at = "bill";
            return null;
        }
        if (!this.h.online())
            return null;
        if (k === "pay" || k === "paypass")
            return this.hold();
        if (k === "kid") {
            if (v === "goes" && !this.trip().go.length)
                return null;
            this.child = v;
            return null;
        }
        if (k === "child_again") {
            this.child = "";
            return null;
        }
        if (k === "walkin") {
            const now = this.h.now(), w = rsWaits([{ id: "a", n: 2 }, { id: "b", n: 4 }, { id: "me", n: S.n }], [{ id: "1", seats: 2, free_at: now + 600 }, { id: "2", seats: 2, free_at: now + 1500 }, { id: "3", seats: 4, free_at: now + 1200 }, { id: "4", seats: 6, free_at: now + 2400 }], OT_STAY * 60, now).get("me");
            S.wait = this.t("bc_v_walkin_ok", { a: this.num(w.from), b: this.num(w.to) });
            return null;
        }
        const o = this.orders.get(S.id), m = o && this.more.get(o.id);
        if (!o || !m)
            return null;
        if (k === "again") {
            if (o.until > this.h.now())
                return { do: "pay", order: o.id, amount: o.total };
            S.why = "bc_e_w_over";
            return null;
        }
        if (k === "extra")
            return { do: "pay", order: o.id, amount: m.extra };
        if (k === "mybill")
            return { do: "pay", order: o.id, amount: this.split().pays.get("me") };
        if (k === "cancel") {
            S.open = "";
            const n = this.back(o);
            this.leave(o, m);
            return this.giveBack(o, n);
        }
        if (k === "late") {
            S.open = "";
            if (o.svc === "tour") {
                const b = this.boat(o);
                if (b.boat === null) {
                    this.leave(o, m);
                    return this.giveBack(o, b.back);
                }
                m.next = this.tours.get(m.of).boats[Number(b.boat)];
                if (b.pay) {
                    m.extra = b.pay;
                    return { do: "pay", order: o.id, amount: b.pay };
                }
                o.at = m.next;
                S.did = this.t("bc_v_boat_ok", { time: this.clock(o.at) });
                return null;
            }
            const l = rsLate(o.at, S.late, OT_STAY, this.next(o, m));
            S.did = this.t("bc_v_kept", { time: this.clock(l.until) });
            return null;
        }
        if (k === "grow") {
            S.open = "";
            const p = this.tables.get(m.of), g = rsGrow(p, this.key(m, o), { kind: "table", size: S.n }, o.at, o.at + OT_STAY * 60);
            if (!g.ok) {
                S.why = "bc_v_no_larger";
                return null;
            }
            m.table = g.table;
            o.what = this.t("bo_guests_n", { n: this.num(S.n) });
            S.did = this.t("bc_v_grown");
            return null;
        }
        if (k === "menus") {
            const sum = m.fish + m.stew, t = this.h.now();
            if (!m.menus || sum !== this.party(o) || !m.menus.set("fish", m.fish, t) || !m.menus.set("stew", m.stew, t))
                return null;
            S.open = "";
            return null;
        }
        if (k === "choose" && v === "route") {
            m.changed = "chosen";
            const n = m.owed;
            m.owed = 0;
            o.back += n;
            return { do: "back", order: o.id, amount: n };
        }
        if (k === "choose" && v === "in") {
            const P = this.tables.get(m.of), key = this.key(m, o), old = [m.table, ...m.joined];
            this.leave(o, m);
            const got = P.take(key, [{ needs: [{ kind: "table", size: this.party(o) }], from: m.next, to: m.next + OT_STAY * 60 }]);
            if (!got) {
                P.take(key, [{ needs: old.map((x) => ({ kind: "table", only: [x] })), from: o.at, to: o.at + OT_STAY * 60 }]);
                S.why = "bo_why_full";
                return null;
            }
            m.changed = "chosen";
            m.table = got[0][0];
            m.joined = [];
            o.at = m.next;
            return null;
        }
        if (k === "choose") {
            if (v === "money") {
                m.changed = "chosen";
                this.leave(o, m);
                return this.giveBack(o, o.paid);
            }
            if (v === "go") {
                m.few.say(this.h.me, "go");
                m.changed = "few_said";
                return null;
            }
            if (v === "wait") {
                m.few.say(this.h.me, "wait");
                m.changed = "chosen";
                S.did = this.t("bc_v_few_told");
                return null;
            }
            o.at = m.next;
            m.changed = "chosen";
            return null;
        }
        return null;
    }
    /** The sandbox plays the other guests. */
    waits = ["choose:go"];
    later(_a, id) { const m = this.more.get(id), o = this.orders.get(id); if (!m?.few || !o || m.changed !== "few_said")
        return null; m.few.say("other1", "go"); if (m.few.runs()) {
        m.changed = "few_yes";
        m.extra = (m.few.each - this.tours.get(m.of).price) * this.S.n;
    } return null; }
    sample(k) {
        const buy = () => { const r = this.act("pay"); if (r?.do === "pay")
            this.paid(r.order, r.amount, "prov"); return this.S.id; }, tom = () => bkDay(this.today(), 1);
        if (k.startsWith("tour")) {
            this.start("tour", "");
            if (k === "tour")
                return null;
            if (k === "tour_pass") {
                this.act("pass");
                return null;
            }
            if (k === "tour_pass_mine") {
                this.act("pass");
                buy();
                return null;
            }
            if (k.startsWith("tour_child")) {
                this.child = "";
                this.act("child");
                if (k === "tour_child_ask")
                    this.S.medicine = true;
                if (k === "tour_child_yes") {
                    this.S.water = true;
                    this.act("kid:goes");
                }
                return null;
            }
            if (k === "tour_route") {
                this.act("one:walk");
                const id = buy(), m = this.more.get(id), c = tuRoute(this.orders.get(id).paid, OT_STOPS, new Set(["Spice Market", "Lantern Street"]), OT_OTHERS);
                m.changed = "route";
                m.stops = c.route;
                m.owed = c.back;
                return null;
            }
            if (k === "tour_safe" || k === "tour_fly") {
                this.act("one:reef");
                if (k === "tour_safe")
                    this.S.heart = true;
                else
                    this.S.flies = 12;
                return null;
            }
            if (k === "tour_weather") {
                this.act("one:reef");
                const id = buy(), m = this.more.get(id), o = this.orders.get(id);
                m.changed = "weather";
                const d = tuMoved([{ id, n: 2, leaves: 6, paid: o.paid }], [{ day: 3, places: 0 }, { day: 4, places: 8 }]).to.get(id);
                m.next = this.on(d, 540);
                return null;
            }
            this.act(k.startsWith("tour_few") ? "one:walk" : "one:whales");
            if (k === "tour_one")
                return null;
            if (k === "tour_pay")
                return this.act("pay");
            const id = buy(), m = this.more.get(id);
            if (k.startsWith("tour_few")) {
                m.few = new TuFew(this.tours.get("walk").price, 4, [this.h.me, "me2", "other1"]);
                m.few.say("me2", "go");
                m.changed = "few";
                if (k !== "tour_few") {
                    this.act("choose:go");
                    if (k === "tour_few_all")
                        this.later("choose:go", id);
                }
            }
            if (k === "tour_late") {
                this.act("open:late");
                this.S.late = 30;
            }
            if (k === "tour_cancel")
                this.act("open:cancel");
            return null;
        }
        this.start("table", tom());
        if (k === "dine")
            return null;
        if (k === "dine_set") {
            this.act("one:hill");
            return null;
        }
        if (k === "dine_menus" || k === "dine_rain") {
            this.act("one:hill");
            this.S.day = bkDay(this.today(), 3);
            this.S.n = k === "dine_rain" ? 2 : 8;
            const id = buy(), m = this.more.get(id), o = this.orders.get(id);
            if (k === "dine_menus") {
                this.act("open:menus");
                m.fish = 5;
                m.stew = 3;
            }
            else {
                const c = rsRain([{ id, n: 2, at: o.at, paid: o.paid }], [{ id: "2", seats: 2, at: o.at + 1800 }]).to.get(id);
                m.changed = "rain";
                m.next = o.at + (c.later ? 1800 : 0);
            }
            return null;
        }
        this.act("one:grill");
        if (k === "dine_cook")
            return null;
        if (k === "dine_joined" || k === "dine_same") {
            this.S.time = 1080;
            this.S.day = bkDay(this.today(), 2);
            this.S.n = k === "dine_same" ? 2 : 9;
            this.S.same = k === "dine_same";
            return null;
        }
        if (k === "dine_near") {
            this.S.time = 1260;
            return null;
        }
        if (k === "dine_walkin") {
            this.S.time = 1110;
            this.act("walkin");
            return null;
        }
        this.S.time = 1110;
        this.S.food = "nuts";
        if (k === "dine_one")
            return null;
        const id = buy(), o = this.orders.get(id);
        if (k === "dine_late")
            this.act("open:late");
        if (k === "dine_more")
            this.act("open:more");
        if (k === "dine_bill") {
            o.at = this.h.now() - OT_H;
            this.of = { bc_v_d_starter: new Set(OT_WHO), bc_v_d_fish: new Set(["me"]), bc_v_d_stew: new Set(["ama"]), bc_v_d_juice: new Set(["leo"]) };
            this.S.tip = 10;
            this.act("bill");
        }
        return null;
    }
}
