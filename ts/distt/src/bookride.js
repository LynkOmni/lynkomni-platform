import { LiveBoat } from "./boatlive.js";
import { bkDate, bkDay, bkShare } from "./booklive.js";
import { BOOKINGS } from "./bookings.generated.js";
import { noticeHtml } from "./errorbox.js";
import { LiveLine } from "./linelive.js";
import { LineOps } from "./lineops.js";
import { LINES } from "./lines.generated.js";
import { menuOrder } from "./navigation.js";
import { ppHall } from "./placeplan.js";
import { PlanPick } from "./planpick.js";
import { qrSvg } from "./qr.js";
import { LiveRail } from "./raillive.js";
export const LR_SVCS = ["bus", "train", "ferry"];
const LR_PASS = { trips: 10, pay: 8 }, LR_COUNTS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40];
const LR_BAG = { bag: "ln_b_bag", big: "ln_b_big", bicycle: "ln_b_bicycle", motorbike: "ln_b_motorbike", goods: "ln_b_goods" };
const LR_STEP = { taken: "ln_s_taken", loaded: "ln_s_loaded", moved: "ln_s_moved", unloaded: "ln_s_unloaded", given: "ln_s_given" }, LR_WORD = { bus: "bc_s_bus", train: "bc_s_train", ferry: "bc_s_ferry" }, LR_MOST = 40;
const LR_WHY = { too_heavy: "ln_why_room", no_room: "ln_why_room", needs_place: "ln_why_taken", women: "ln_why_taken", taken: "ln_why_taken", stop_closed: "ln_why_closed" };
export const lrStart = (svc = "bus") => ({ at: "search", svc, from: "", to: "", day: "", adults: 1, kids: 0, kind: "", bed: "", car: "", metres: 4.5, card: "", pass: "", trip: "", seats: [], order: "", cancelling: false, bag: "bag", kg: 18, adding: false, why: "" });
export class RidePart {
    h;
    S = lrStart();
    L;
    O;
    R;
    boats; /** Beds on night lines: how many cabins, what a bed costs, and who has asked for one. */
    beds = new Map();
    cars = new Map();
    svc = new Map();
    told = new Map();
    packs = new Map();
    by_pass = new Map();
    constructor(h) {
        this.h = h;
        this.L = new LiveLine([{ id: h.by, role: "owner" }], h.now, { code: h.code, digest: h.digest });
        this.O = new LineOps(this.L);
        this.R = new LiveRail(this.L);
        this.boats = new LiveBoat([{ id: h.by, role: "owner" }], h.now);
    }
    get k() { return this.h.look(); }
    t = (w, v) => this.k.t(w, v);
    // ---- small parts
    btn(act, word, kind = "secondary", net = true) { const e = this.k.esc, off = net && !this.h.online(); return `<button type="button" class="${kind}" data-act="lr:${e(act)}"${off ? ` disabled data-why="${e(this.t("bc_offline"))}"` : net ? " data-wait" : ""}>${e(word)}</button>`; }
    head(word) { const e = this.k.esc; return `<div class="bc-head"><button type="button" class="bc-back" data-act="lr:back" aria-label="${e(this.t("back"))}">${this.k.icon("ui-arrow-left")}</button><h1>${e(word)}</h1></div>`; }
    pick(id, label, value, list, order = 'data-order="fixed" data-why="time_size"') { const e = this.k.esc; return `<label class="bc-f" for="lr${id}"><span>${e(label)}</span><select id="lr${id}" data-in="lr:${id}" ${order}>${list.map(([v, w]) => `<option value="${e(v)}"${v === value ? " selected" : ""}>${e(w)}</option>`).join("")}</select></label>`; }
    money(n) { return this.k.money(n, this.h.currency()); }
    clock(s, zone) { return new Intl.DateTimeFormat(this.k.locale, { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(s * 1000); }
    date(d) { return new Intl.DateTimeFormat(this.k.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
    when(s, zone) { return `${this.date(bkDate(s, zone))}, ${this.clock(s, zone)}`; }
    ends(x) { const r = this.L.route(this.L.trips.get(x.trip)), a = r.stops[x.from], b = r.stops[x.to]; return { a: a.name, b: b.name, za: a.zone, zb: b.zone }; }
    stops(svc) { return [...new Set([...this.L.routes.values()].filter((r) => this.svc.get(r.id) === svc).flatMap((r) => r.stops.map((s) => s.name)))]; }
    counts(least) { return [...(least ? [] : [0]), ...LR_COUNTS].map((n) => [String(n), this.k.num(n)]); }
    // ---- the search
    people() { const S = this.S, woman = S.kind === "woman" ? { woman: true } : {}, grown = Array.from({ length: S.adults }, (_, i) => ({ who: i ? `${this.h.me}-${i + 1}` : this.h.me, age: 30, ...woman, ...(S.kind === "chair" && !i ? { chair: true } : {}) })); return [...grown, ...Array.from({ length: S.kids }, (_, i) => ({ who: `${this.h.me}-c${i + 1}`, age: 8 }))]; }
    open(t, a, b) { const all = [...new Map([...(this.S.kind === "woman" ? this.L.free(t.id, a, b, { woman: true }) : this.L.free(t.id, a, b)), ...(this.S.kind === "chair" ? this.L.free(t.id, a, b, { chair: true }) : [])].filter((s) => (this.S.kind === "first") === s.add > 0).map((s) => [s.no, s])).values()]; return { all, enough: all.length >= this.S.adults + this.S.kids && (this.S.kind !== "chair" || all.some((s) => s.kind === "wheelchair")) }; }
    /** Every trip of the day that goes from here to there, the soonest first. */
    found() {
        const S = this.S, out = [];
        for (const t of this.L.trips.values()) {
            if (t.state !== "planned" || this.svc.get(t.route) !== S.svc)
                continue;
            const r = this.L.route(t), a = r.stops.findIndex((x) => x.name === S.from), b = r.stops.findIndex((x) => x.name === S.to);
            if (a < 0 || b <= a || t.closed.has(a) || t.closed.has(b))
                continue;
            const at = this.L.at(t.id, a);
            if (at <= this.h.now() || bkDate(at, r.stops[a].zone) !== S.day)
                continue;
            const o = this.open(t, a, b);
            out.push({ trip: t, from: a, to: b, seats: o.all.length, enough: o.enough });
        }
        return out.sort((x, y) => this.L.at(x.trip.id, x.from) - this.L.at(y.trip.id, y.from));
    }
    /** The seats of this party: the ones they chose, then the ones that fit best. A wheelchair place is found by the engine. */
    picks(t, a, b) { const free = this.open(t, a, b).all.filter((s) => s.kind !== "wheelchair"), own = this.S.seats.map((n) => free.find((s) => s.no === n)).filter((s) => !!s), rest = free.filter((s) => !own.includes(s)); return this.people().map((p) => (p.chair ? null : own.shift() ?? rest.shift() ?? null)); }
    carPrice() { const S = this.S, u = this.h.unit(); return !S.car ? 0 : S.car === "motorbike" ? 6 * u : Math.ceil(S.metres * 2) * 2 * u * (S.car === "truck" ? 2 : 1); } // by each half metre
    total(t, a, b) { const l = this.picks(t, a, b), n = this.S.adults + this.S.kids; const each = this.people().map((p, i) => this.L.price(t.id, a, b, p, l[i]?.add ?? 0, this.S.card).total); return each.reduce((m, x) => m + x, 0) - each.slice(0, this.leaders()).reduce((m, x) => m + x, 0) + (this.S.bed ? n * (this.beds.get(t.route)?.price ?? 0) : 0) + (this.S.svc === "ferry" ? this.carPrice() : 0); }
    /** Grown-ups who travel free with a group of children, by the railway's rule. */
    leaders() { return this.S.svc === "train" ? LiveRail.freeLeaders(this.S.kids, this.S.adults) : 0; }
    /** The pass that opens this trip: paid, with trips left, for one grown-up between its two stops in either direction. */
    myPass() { const S = this.S; return S.adults !== 1 || S.kids || S.kind === "first" || S.bed || S.car || S.card ? undefined : [...this.packs.values()].find((p) => p.svc === S.svc && !p.gone && this.L.passes.get(p.pass)?.left && [p.from, p.to].includes(S.from) && [p.from, p.to].includes(S.to)); }
    passPrice() { const r = this.found()[0]; return r ? this.L.price(r.trip.id, r.from, r.to, { age: 30 }, 0).total * LR_PASS.pay : 0; }
    passOffer() {
        const S = this.S, own = this.myPass(), n = this.passPrice();
        if (S.adults !== 1 || S.kids || S.kind || !(own || n))
            return "";
        const { esc, num } = this.k;
        return `<section class="bc-ask"><h2 class="bc-g">${esc(own ? this.t("bc_p_mine") : this.t("bc_p_title", { n: num(LR_PASS.trips) }))}</h2><p>${esc(own ? this.t("bc_p_left", { n: num(this.L.passes.get(own.pass).left), m: num(own.trips) }) : this.t("bc_p_how", { from: S.from, to: S.to, n: num(LR_PASS.trips), m: num(LR_PASS.pay) }))}</p><div class="bc-acts">${own ? this.btn(`pass:${own.id}`, this.t("bc_p_open"), "secondary", false) : this.btn("passbuy", `${this.t("bc_p_buy")} · ${this.money(n)}`)}</div></section>`;
    }
    passHtml() {
        const p = this.packs.get(this.S.pass);
        if (!p) {
            this.S.at = "search";
            return this.search();
        }
        const { esc, num } = this.k, e = this.L.passes.get(p.pass), back = e ? Math.floor((p.price * e.left) / p.trips) : 0;
        const uses = (e?.uses ?? []).map((u) => { const t = this.L.trips.get(u.trip); return `<li>${this.k.icon("ui-check")}<span>${esc(this.when(t.start, this.L.route(t).stops[0].zone))}</span></li>`; }).join("");
        return `${this.head(this.t("bc_p_mine"))}<article class="bc-tkt"><header><strong data-names="off">${esc(`${p.from} – ${p.to}`)}</strong><span class="bc-chip bc-${p.gone ? "cancelled" : "confirmed"}">${esc(this.t(p.gone ? "bo_s_cancelled" : e ? "bo_s_confirmed" : "bo_to_pay"))}</span></header><p class="bc-big">${esc(this.t("bc_p_left", { n: num(e?.left ?? p.trips), m: num(p.trips) }))}</p><p class="bc-sub">${esc(p.company)}</p></article>${uses ? `<ul class="bc-has">${uses}</ul>` : ""}${p.owed ? noticeHtml(this.t, { level: "info", text: this.t("bc_back_waits", { amount: this.money(p.owed) }) }) : p.back ? noticeHtml(this.t, { level: "success", text: this.t("bc_back_done", { amount: this.money(p.back) }) }) : ""}${p.gone ? "" : e ? `<div class="bc-acts">${this.btn("passgo", this.t("bc_p_book"), "primary", false)}${back ? this.btn("passback", this.t("bc_p_money", { amount: this.money(back) })) : ""}</div>` : `<div class="bc-acts">${this.btn("passpay", this.t("bc_pay_now"), "primary")}</div>`}`;
    }
    sailing(t) { const s = this.boats.sailings.get(t.id) ?? this.boats.sail(t.id, { people: 400, jackets: 400, infant_jackets: 20, deck_cm: 6000, weight_kg: 60000, lift: true, cabins: {}, kept: 0 }, t.start, this.h.zone()); for (const [ref, c] of this.cars)
        if (c.trip === t.id && !["held", "confirmed"].includes(this.L.orders.get(c.order)?.state ?? "")) {
            s.items.delete(ref);
            this.cars.delete(ref);
        } return s; }
    fill() { const S = this.S, l = this.stops(S.svc), today = bkDate(this.h.now(), this.h.zone()); if (!l.includes(S.from))
        S.from = l[0] ?? ""; if (!l.includes(S.to) || S.to === S.from)
        S.to = l.filter((x) => x !== S.from).at(-1) ?? ""; if (!S.day || S.day < today)
        S.day = today; }
    search() {
        this.fill();
        const S = this.S, { esc, num } = this.k, today = bkDate(this.h.now(), this.h.zone()), alpha = 'data-order="alpha"', air = menuOrder(this.stops(S.svc).map((x) => ({ id: x, label: x })), this.k.lang).map((x) => [x.id, x.label]), days = Array.from({ length: 60 }, (_, i) => [bkDay(today, i), this.date(bkDay(today, i))]), rows = this.found();
        const form = `<div class="bc-form"><div class="bc-grid">${this.pick("from", this.t("bc_f_from"), S.from, air.filter(([x]) => x !== S.to || x === S.from), alpha)}${this.pick("to", this.t("bc_f_to"), S.to, air.filter(([x]) => x !== S.from), alpha)}${this.pick("day", this.t("bc_day"), S.day, days)}${this.pick("adults", this.t("bc_f_adults"), String(S.adults), this.counts(1))}${this.pick("kids", this.t("bc_f_children", { a: num(LINES.ages.lap_under), b: num(LINES.ages.child_under - 1) }), String(S.kids), this.counts(0))}${this.pick("kind", this.t("ln_seat_for"), S.kind, [["", this.t("ln_for_any")], ["woman", this.t("ln_for_woman")], ["chair", this.t("ln_for_chair")], ...(S.svc === "train" ? [["first", this.t("bc_l_first")]] : [])], 'data-order="fixed" data-why="most_used"')}</div>${this.btn("turn", this.t("bc_l_turn"), "secondary", false)}</div>`;
        const list = rows.length ? `<ul class="bc-list" data-order="fixed" data-why="time_size">${rows.map((r) => { const z = this.ends({ trip: r.trip.id, from: r.from, to: r.to }), R = this.L.route(r.trip); return `<li class="bc-row"><button type="button" class="bc-open" data-act="lr:trip:${esc(r.trip.id)}"${r.enough ? "" : ` disabled data-why="${esc(this.t("bo_why_full"))}"`}><span class="bc-ic">${this.k.icon("ui-clock")}</span><span class="bc-txt"><strong>${esc(`${this.clock(this.L.at(r.trip.id, r.from, true), z.za)} – ${this.clock(this.L.at(r.trip.id, r.to, true), z.zb)}`)}</strong><span class="bc-sub">${esc(`${R.company} · ${R.name}`)}</span><span class="bc-when">${esc(r.enough ? this.t("bo_left_n", { n: num(r.seats) }) : this.t("bo_why_full"))}</span></span><span class="bc-price"><strong>${esc(this.money(this.total(r.trip, r.from, r.to)))}</strong></span></button></li>`; }).join("")}</ul>` : noticeHtml(this.t, { level: "info", text: this.t("bc_none"), how: this.t("bc_none_how") });
        return `${this.head(this.t(LR_WORD[S.svc]))}${form}${list}${this.passOffer()}`;
    }
    // ---- one trip: its stops, the seats, the price
    seating = null;
    trip() {
        const S = this.S, t = this.L.trips.get(S.trip), r = t && this.L.route(t), a = r?.stops.findIndex((x) => x.name === S.from) ?? -1, b = r?.stops.findIndex((x) => x.name === S.to) ?? -1;
        if (!t || !r || a < 0 || b <= a) {
            S.at = "search";
            return this.search();
        }
        const { esc, num } = this.k, bus = this.L.vehicles.get(t.vehicle), open = this.open(t, a, b), free = new Set(open.all.map((s) => s.no)), need = S.adults + S.kids, rule = r.rules.cancel;
        S.seats = S.seats.filter((s) => free.has(s));
        const way = `<ol class="bc-steps" data-order="fixed" data-why="steps">${r.stops.slice(a, b + 1).map((s, i) => `<li>${this.k.icon(i && i < b - a ? "ui-go-straight" : "ui-locate")}<span><strong>${esc(this.clock(this.L.at(t.id, a + i, true), s.zone))}</strong><span data-names="off">${esc(s.name)}</span></span></li>`).join("")}</ol>`;
        const kind = new Map(bus.seats.map((s) => [s.no, s.kind])), P = ppHall("front", [{ n: 4, count: Math.ceil(bus.seats.length / 4), price: 0, by: "vehicle" }], [2]), at = P.places(), gone = at.filter((x) => !kind.has(x.label)).map((x) => x.id), chairs = at.filter((x) => kind.get(x.label) === "wheelchair").map((x) => x.id);
        if (gone.length)
            P.mark(gone, "gone");
        if (chairs.length)
            P.mark(chairs, "wheelchair");
        const old = this.seating, pick = this.seating = new PlanPick({ t: this.t, esc, num, money: (n) => this.money(n), act: "lr:pk", people: () => S.adults + S.kids, about: (l) => (kind.get(l) === "women" ? this.t("ln_seat_women", { n: l }) : "") }, P, new Set(P.places().filter((x) => !free.has(x.label)).map((x) => x.id)));
        pick.seats = S.seats;
        if (old) {
            pick.zoom = old.zoom;
            pick.note = old.note;
        }
        const seats = pick.html();
        const free_s = BOOKINGS.cancel[rule].free_until_s, until = free_s === null ? null : this.L.at(t.id, a) - free_s, m = this.money(this.total(t, a, b)), pass = this.myPass();
        return `${this.head(`${S.from} – ${S.to}`)}<p class="bc-big">${esc(this.when(this.L.at(t.id, a, true), r.stops[a].zone))}</p><p class="bc-sub">${esc(`${r.company} · ${r.name} · ${bus.name}`)}</p>${this.late(t)}${way}${this.plat(t, a)}${seats}${this.more(t)}${S.why ? noticeHtml(this.t, { level: "warning", text: this.t(S.why) }) : ""}
      <div class="bc-buy"><dl class="bc-sums"><div class="bc-total"><dt>${esc(`${this.t("bc_full_price")} (${num(need)})`)}</dt><dd>${esc(m)}</dd></div></dl><p class="bc-sub">${esc(until === null ? this.t("bo_never_free") : until < this.h.now() ? this.t("bc_l_fee", { fee: this.money(bkShare(this.total(t, a, b), r.rules.late_bp)) }) : this.t("bo_free_until", { time: this.when(until, r.stops[a].zone) }))}</p><p class="bc-sub">${esc(this.t("ln_bag_rule"))}</p><div class="bc-acts">${pass ? this.btn("passuse", this.t("bc_p_use", { n: num(this.L.passes.get(pass.pass).left) }), "primary") : ""}${this.btn("pay", this.t("bc_pay_now"), pass ? "secondary" : "primary")}</div></div>`;
    }
    more(t) {
        const S = this.S, bed = this.beds.get(t.route), night = bed ? this.pick("bed", `${this.t("bc_l_bed")} (${this.money(bed.price)})`, S.bed, [["", this.t("bc_l_none")], ["any", this.t("bc_l_bed_any")], ["family", this.t("bc_l_bed_family")], ["women", this.t("bc_l_bed_women")]], 'data-order="fixed" data-why="most_used"') : "";
        const car = S.svc !== "ferry" ? "" : this.pick("car", this.t("bc_l_car"), S.car, [["", this.t("bc_l_none")], ["car", this.t("ex_vh_car")], ["motorbike", this.t("ln_b_motorbike")], ["truck", this.t("ln_k_truck")]], 'data-order="fixed" data-why="most_used"') + (S.car === "car" || S.car === "truck" ? this.pick("metres", this.t("bc_l_metres"), String(S.metres), Array.from({ length: S.car === "truck" ? 31 : 17 }, (_, i) => { const m = (S.car === "truck" ? 6 : 3) + i * 0.5; return [String(m), this.k.num(m, m % 1 ? 1 : 0)]; })) : "");
        const cards = Object.keys(this.L.route(t).rules.codes).filter((c) => c === "student" || c === "resident"), card = cards.length ? this.pick("card", this.t("bc_p_card"), S.card, [["", this.t("bc_l_none")], ...cards.map((c) => [c, this.t(`bc_p_${c}`)])], 'data-order="fixed" data-why="most_used"') : "", free = this.leaders();
        return `${night || car || card ? `<div class="bc-grid">${night}${car}${card}</div>` : ""}${S.card ? noticeHtml(this.t, { level: "info", text: this.t("bc_p_show") }) : ""}${free ? noticeHtml(this.t, { level: "success", text: this.t("bc_p_leaders", { n: this.k.num(free) }) }) : ""}`;
    }
    late(t) { return t.late_s ? noticeHtml(this.t, { level: "warning", text: this.t("ln_late_now", { n: this.k.num(Math.round(t.late_s / 60)) }) }) : ""; }
    plat(t, stop) { const p = this.R.say(t.id, stop, "phone"), e = this.k.esc; return p ? `${p.was ? noticeHtml(this.t, { level: "warning", text: this.t("bc_l_changed", { was: p.was }) }) : ""}<p><strong>${e(this.t("bc_l_platform", { n: p.platform }))}</strong></p>` : ""; }
    // ---- the tickets
    live(o) { return (this.L.orders.get(o)?.tickets ?? []).map((x) => this.L.tickets.get(x)).filter((x) => !["moved", "cancelled"].includes(x.state)); }
    tellHtml(x) {
        const d = this.told.get(x.id);
        if (!d)
            return "";
        const e = this.k.esc, z = this.ends(x);
        if (d.kind === "moved")
            return noticeHtml(this.t, { level: "info", text: this.t("bc_l_moved") });
        const back = this.btn(`no:${x.id}`, this.t("bc_l_back"));
        if (d.kind === "closed")
            return `<section class="bc-ask"><h2 class="bc-g">${e(this.t("bc_l_closed", { stop: d.end === "from" ? z.a : z.b }))}</h2><div class="bc-acts">${d.other === null ? "" : this.btn(`yes:${x.id}`, this.t("ln_to_stop", { stop: this.L.route(this.L.trips.get(x.trip)).stops[d.other].name }), "primary")}${back}</div></section>`;
        const n = d.next ? this.L.next(x, this.L.due_at(x), true, this.live(x.order).length)[0] : undefined;
        return `<section class="bc-ask"><h2 class="bc-g">${e(this.t("bc_l_left"))}</h2><p>${e(this.t("ln_on_top", { amount: this.money(this.live(x.order).reduce((m, y) => m + (this.told.get(y.id)?.on_top ?? 0), 0)) }))}</p><div class="bc-acts">${n ? this.btn(`yes:${x.id}`, this.t("bc_l_next", { time: this.when(n.at, z.za) }), "primary") : ""}${back}</div></section>`;
    }
    order() {
        const S = this.S, o = this.L.orders.get(S.order);
        if (!o || o.customer !== this.h.me) {
            S.at = "search";
            return this.search();
        }
        const { esc, num } = this.k, all = this.live(o.id), one = all[0] ?? this.L.tickets.get(o.tickets.at(-1)), t = this.L.trips.get(one.trip), z = this.ends(one), paid = this.L.paidIn(o) - o.back.reduce((n, p) => n + p.amount, 0), due = Math.max(0, this.L.due(o) - paid);
        if (o.state === "held")
            return `${this.head(this.t(LR_WORD[S.svc]))}${noticeHtml(this.t, { level: "info", text: this.t("bc_held", { n: num(Math.max(1, Math.ceil((o.until - this.h.now()) / 60))) }) })}<p class="bc-big">${esc(`${z.a} – ${z.b}`)}</p><div class="bc-acts">${this.btn("again", this.t("bc_pay_now"), "primary")}</div>`;
        const tk = all.map((x) => { const y = this.ends(x), out = this.told.get(x.id)?.kind === "left", code = this.h.codes.get(x.id); return `<article class="bc-tkt"><header><strong>${esc(`${y.a} – ${y.b}`)}</strong>${out ? "" : `<span class="bc-chip bc-${x.state === "boarded" ? "checked_in" : "confirmed"}">${esc(this.t(x.state === "boarded" ? "ln_on_board" : "bo_s_confirmed"))}</span>`}</header><p class="bc-big">${esc(this.when(this.L.at(x.trip, x.from, true), y.za))}</p><p class="bc-sub">${esc(`${this.L.route(this.L.trips.get(x.trip)).company} · ${this.L.vehicles.get(this.L.trips.get(x.trip).vehicle).name}`)}</p>${out ? "" : `<p><strong>${esc(x.seat ? this.t("ln_seat", { n: x.seat }) : this.t("ln_on_lap"))}</strong></p>`}${code && x.digest && !out ? `<div class="bc-qr">${qrSvg(code, this.t("bo_ticket_code"), esc)}</div><p class="bc-code" dir="ltr" aria-label="${esc(this.t("bo_ticket_code"))}">${esc(`${code.slice(0, 4)} ${code.slice(4)}`)}</p>` : ""}${out ? "" : this.plat(this.L.trips.get(x.trip), x.from)}</article>`; }).join(""), told = all.find((x) => this.told.has(x.id));
        this.O.follow();
        const bags = [...this.O.bags.values()].filter((b) => all.some((x) => x.id === b.ticket)), bagList = bags.length ? `<ul class="bc-list">${bags.map((b) => `<li class="bc-card"><strong>${esc(`${this.t(LR_BAG[b.kind])} · ${this.t("ln_n_kg", { n: num(b.kg) })}`)}</strong><p class="bc-sub">${esc(`${b.tag} · ${b.steps.length ? this.t(LR_STEP[b.steps.at(-1).step]) : this.t("ln_not_taken")}${b.price ? ` · ${this.money(b.price)}` : ""}`)}</p></li>`).join("")}</ul>` : "";
        const got = all.reduce((n, x) => n + (this.R.claims.get(x.id) ?? 0), 0), mine = this.R.extras.filter((x) => !x.back && all.some((y) => y.id === x.ticket)), car = [...this.cars].find(([, c]) => c.order === o.id), sail = car && this.boats.sailings.get(car[1].trip)?.items.get(car[0]);
        const has = [...mine.filter((x) => ["dinner", "bed"].includes(x.what)).map((x) => `${this.t(x.what === "bed" ? "bc_l_bed" : "ex_meal_dinner")} · ${this.money(x.price)}`), ...(sail ? [`${this.t(sail.kind === "truck" ? "ln_k_truck" : sail.kind === "motorbike" ? "ln_b_motorbike" : "ex_vh_car")}${sail.cm ? ` · ${num(sail.cm / 100, sail.cm % 100 ? 1 : 0)} m` : ""}`] : []), ...(all.some((x) => this.R.helps.has(x.id)) ? [this.t("bc_l_help_ok")] : [])];
        const extras = `${has.length ? `<ul class="bc-has">${has.map((x) => `<li>${this.k.icon("ui-check")}<span>${esc(x)}</span></li>`).join("")}</ul>` : ""}${got ? noticeHtml(this.t, { level: "success", text: this.t("bc_l_delay", { amount: this.money(got) }) }) : ""}`, meal = S.svc === "train" && !mine.some((x) => x.what === "dinner") ? this.btn("dinner", `${this.t("ex_meal_dinner")} · ${this.money(12 * this.h.unit())}`) : "", help = all.some((x) => x.chair) && !all.some((x) => this.R.helps.has(x.id)) ? this.btn("help", this.t("bc_l_help")) : "";
        const kinds = LINES.bags.kinds, add = S.adding ? `<section class="bc-ask"><h2 class="bc-g">${esc(this.t("ln_add_bag"))}</h2><div class="bc-grid">${this.pick("bag", this.t("ln_luggage"), S.bag, kinds.map((x) => [x, this.t(LR_BAG[x])]))}${this.pick("kg", this.t("ln_kg"), String(S.kg), Array.from({ length: 32 }, (_, i) => [String((i + 1) * 5), num((i + 1) * 5)]).concat([["18", num(18)], ["23", num(23)]]).sort((p, q) => Number(p[0]) - Number(q[0])))}</div>${S.why ? noticeHtml(this.t, { level: "warning", text: this.t(S.why) }) : `<p class="bc-sub">${esc(this.t("ln_bag_rule"))}</p>`}<div class="bc-acts">${this.btn("bagok", this.t("ln_add_bag"), "primary")}${this.btn("bagno", this.t("bc_not_now"), "secondary", false)}</div></section>` : "";
        const on_pass = this.by_pass.get(o.id), past = all.every((x) => this.h.now() >= this.L.at(x.trip, x.from, true)), fee = o.free_until !== null && this.h.now() <= o.free_until ? 0 : all.reduce((n, x) => n + bkShare(x.price, o.late_bp), 0);
        const cancel = S.cancelling ? `<div class="bc-ask"><h2 class="bc-g">${esc(this.t("bc_cancel"))}</h2>${on_pass ? noticeHtml(this.t, { level: "info", text: this.t(o.free_until !== null && this.h.now() <= o.free_until ? "bc_p_goes_back" : "bc_p_used") }) : noticeHtml(this.t, { level: fee ? "warning" : "info", text: fee ? this.t("bc_cancel_fee", { fee: this.money(fee) }) : this.t("bc_cancel_nothing"), ...(paid > fee ? { how: this.t("bc_cancel_free", { amount: this.money(paid - fee) }) } : {}) })}<div class="bc-acts">${this.btn("cancel", this.t("bo_cancel_booking"), "primary")}${this.btn("keep", this.t("bc_not_now"), "secondary", false)}</div></div>` : "";
        const ways = !all.length || past || told && this.told.get(told.id).kind !== "moved" || S.cancelling || S.adding ? "" : `<div class="bc-acts">${this.btn("bag", this.t("ln_add_bag"), "secondary", false)}${meal}${help}${this.btn("cancelling", this.t("bo_cancel_booking"), "secondary", false)}</div>`;
        return `${this.head(this.t("bc_ticket"))}${all.length ? this.late(t) : noticeHtml(this.t, { level: "info", text: this.t("bo_s_cancelled") })}${told ? this.tellHtml(told) : ""}${tk}${extras}${all.length ? `<p class="bc-sub">${esc(this.t("bc_ticket_how"))}</p>` : ""}${this.owed(o.id)}${due ? noticeHtml(this.t, { level: "info", text: this.t("bc_pay_there", { amount: this.money(due) }), fix: { label: this.t("bc_pay_now"), act: "lr:rest" } }) : ""}${all.length ? `<h2 class="bc-g">${esc(this.t("ln_luggage"))}</h2>${bagList || `<p class="bc-sub">${esc(this.t("ln_bag_rule"))}</p>`}` : ""}${add}${S.why && !S.adding ? noticeHtml(this.t, { level: "warning", text: this.t(S.why) }) : ""}${cancel}${ways}`;
    }
    owed(id) { const o = this.L.orders.get(id); return o.owed_back ? noticeHtml(this.t, { level: "info", text: this.t("bc_back_waits", { amount: this.money(o.owed_back) }) }) : ""; }
    /** The person's trips for My bookings. */
    trips() {
        const { esc, icon } = this.k, l = [...this.L.orders.values()].filter((o) => o.customer === this.h.me && ["held", "confirmed"].includes(o.state)), own = [...this.packs.values()].filter((p) => p.paid && !p.gone);
        if (!l.length && !own.length)
            return "";
        return `<section><h2 class="bc-g">${esc(this.t("bc_l_trips"))}</h2>${l.map((o) => { const x = this.live(o.id)[0] ?? this.L.tickets.get(o.tickets.at(-1)), z = this.ends(x); return `<div class="bc-card"><button type="button" class="bc-open" data-act="lr:order:${esc(o.id)}"><span class="bc-ic">${icon("ui-go-straight")}</span><span class="bc-txt"><strong>${esc(`${z.a} – ${z.b}`)}</strong><span class="bc-sub">${esc(this.when(this.L.at(x.trip, x.from, true), z.za))}</span>${esc(this.t(x.state === "cancelled" ? "bo_s_cancelled" : o.state === "held" ? "bo_to_pay" : "bo_s_confirmed"))}${this.told.has(x.id) ? `<strong>${esc(this.t("ln_please_check"))}</strong>` : ""}</span><span class="bc-go">${icon("ui-chevron-right")}</span></button>${this.owed(o.id)}</div>`; }).join("")}${own.map((p) => `<div class="bc-card"><button type="button" class="bc-open" data-act="lr:pass:${esc(p.id)}"><span class="bc-ic">${icon("ui-receipt")}</span><span class="bc-txt"><strong>${esc(`${this.t("bc_p_mine")} · ${p.from} – ${p.to}`)}</strong><span class="bc-sub">${esc(this.t("bc_p_left", { n: this.k.num(this.L.passes.get(p.pass).left), m: this.k.num(p.trips) }))}</span></span><span class="bc-go">${icon("ui-chevron-right")}</span></button></div>`).join("")}</section>`;
    }
    html() { const S = this.S, off = this.h.online() ? "" : noticeHtml(this.t, { level: "info", text: this.t("bc_offline") }); return `<div class="bc">${off}${S.at === "search" ? this.search() : S.at === "trip" ? this.trip() : S.at === "pass" ? this.passHtml() : this.order()}</div>`; }
    address() { return `/booking/${this.S.svc}${this.S.at === "search" ? "" : `?step=${this.S.at}`}`; }
    /** What the pay step says about an order. */
    paying(id) { const p = this.packs.get(id); if (p)
        return { name: p.company, what: `${this.t("bc_p_title", { n: this.k.num(p.trips) })}, ${p.from} – ${p.to}` }; const o = this.L.orders.get(id), x = o && this.L.tickets.get(o.tickets[0]); if (!o || !x)
        return null; const z = this.ends(x); return { name: o.company, what: `${z.a} – ${z.b}, ${this.when(this.L.at(x.trip, x.from), z.za)}` }; }
    // ---- steps
    input(f, v) {
        const S = this.S, n = Number(v) || 0;
        S.why = "";
        if (f === "from") {
            if (S.to === v)
                S.to = S.from;
            S.from = v;
        }
        else if (f === "to")
            S.to = v;
        else if (f === "day")
            S.day = v;
        else if (f === "adults")
            S.adults = Math.min(LR_MOST, Math.max(1, n));
        else if (f === "kids")
            S.kids = Math.min(LR_MOST, Math.max(0, n));
        else if (f === "kind")
            S.kind = v;
        else if (f === "card")
            S.card = v;
        else if (f === "bed")
            S.bed = v;
        else if (f === "car") {
            S.car = v;
            S.metres = v === "truck" ? 12 : 4.5;
        }
        else if (f === "metres")
            S.metres = n || 4.5;
        else if (f === "bag")
            S.bag = v;
        else if (f === "kg")
            S.kg = n;
        return true;
    }
    start(svc) { this.S = { ...lrStart(svc), day: this.S.day }; this.fill(); }
    act(a) {
        const S = this.S, L = this.L, i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1);
        S.why = "";
        if (k === "back") {
            if (S.at === "search")
                return { do: "home" };
            if (S.at === "order" || S.at === "pass")
                return { do: "mine" };
            S.at = "search";
            return null;
        }
        if (k === "turn") {
            [S.from, S.to] = [S.to, S.from];
            return null;
        }
        if (k === "trip") {
            S.trip = v;
            S.seats = [];
            S.at = "trip";
            return null;
        }
        if (k === "pass" || (k === "order" && this.packs.has(v))) {
            S.pass = v;
            S.at = "pass";
            S.svc = this.packs.get(v)?.svc ?? S.svc;
            return null;
        }
        if (k === "passgo") {
            const p = this.packs.get(S.pass);
            if (p) {
                Object.assign(S, lrStart(p.svc), { from: p.from, to: p.to, day: S.day });
            }
            return null;
        }
        if (k === "order") {
            S.order = v;
            S.cancelling = S.adding = false;
            S.at = "order";
            const t = this.live(v)[0];
            if (t)
                S.svc = this.svc.get(L.trips.get(t.trip).route) ?? S.svc;
            return null;
        }
        if (k === "pk") {
            if (this.seating) {
                this.seating.act(v);
                S.seats = this.seating.seats;
            }
            return null;
        }
        if (k === "seat") {
            S.seats = S.seats.includes(v) ? S.seats.filter((x) => x !== v) : [...S.seats, v].slice(-(S.adults + S.kids));
            return null;
        }
        if (k === "cancelling" || k === "keep") {
            S.cancelling = k === "cancelling";
            return null;
        }
        if (k === "bag" || k === "bagno") {
            S.adding = k === "bag";
            return null;
        }
        if (!this.h.online())
            return null;
        if (k === "dinner" || k === "help") {
            const x = this.live(S.order).find((y) => k === "dinner" || y.chair);
            if (!x || x.state !== "live")
                return null;
            if (k === "help") {
                if (!this.R.helpFor(x.id).ok)
                    S.why = "bc_l_help_no";
                return null;
            }
            this.R.extra(x.id, "dinner", 12 * this.h.unit());
            return null;
        }
        if (k === "passbuy") {
            const r = this.found()[0], price = this.passPrice();
            if (!r || !price)
                return null;
            const id = L.id("pack");
            this.packs.set(id, { id, svc: S.svc, company: L.route(r.trip).company, from: S.from, to: S.to, trips: LR_PASS.trips, price, paid: 0, pass: "", owed: 0, back: 0, gone: false });
            S.pass = id;
            return { do: "pay", order: id, amount: price };
        }
        if (k === "passpay" || k === "passback") {
            const p = this.packs.get(S.pass);
            if (!p || p.gone)
                return null;
            if (k === "passpay")
                return p.paid ? null : { do: "pay", order: p.id, amount: p.price };
            const e = L.passes.get(p.pass);
            if (!e?.left)
                return null;
            p.owed = Math.floor((p.price * e.left) / p.trips);
            p.gone = true;
            e.left = 0;
            return { do: "back", order: p.id };
        }
        if (k === "passuse") {
            const p = this.myPass(), t = L.trips.get(S.trip);
            if (!p || !t)
                return null;
            const r = L.route(t), a = r.stops.findIndex((x) => x.name === S.from), z = r.stops.findIndex((x) => x.name === S.to), seat = this.picks(t, a, z)[0];
            if ([...L.passes.get(p.pass).uses].some((u) => u.trip === t.id && u.who === this.h.me)) {
                S.why = "bo_why_already";
                return null;
            }
            const h = L.hold(t.id, a, z, [{ ...this.people()[0], ...(seat ? { seat: seat.no } : {}) }], { customer: this.h.me, key: L.id("key"), source: "lynkbooking", code: "pass" });
            if (!h.ok) {
                S.why = LR_WHY[h.why ?? ""] ?? "bo_why_full";
                return null;
            }
            L.usePass(p.pass, t.id, this.h.me);
            this.by_pass.set(h.id, p.id);
            for (const [x, c] of Object.entries(L.agree(h.id, this.h.by).codes ?? {}))
                this.h.codes.set(x, c);
            S.order = h.id;
            S.at = "order";
            return { do: "made", order: h.id };
        }
        if (k === "pay") {
            const t = L.trips.get(S.trip), r = L.route(t), a = r.stops.findIndex((x) => x.name === S.from), z = r.stops.findIndex((x) => x.name === S.to), got = this.picks(t, a, z), p = this.people().map((x, j) => ({ ...x, ...(got[j] ? { seat: got[j].no } : {}) })), key = L.id("key"), bed = S.bed ? this.beds.get(t.route) : undefined, n = p.length, ship = S.svc === "ferry" && S.car ? this.sailing(t) : null;
            const asked = (bed?.parties.get(t.id) ?? []).filter((x) => ["held", "confirmed"].includes(L.orders.get(x.order)?.state ?? "")), mine = { ref: key, n, kind: S.bed || "any" };
            if (bed && !LiveRail.cabins([...asked, mine], bed.cabins).ok) {
                S.why = "bo_why_full";
                return null;
            }
            if (ship) {
                const w = this.boats.add(t.id, { ref: key, kind: S.car, people: 0, infants: 0, cm: S.car === "motorbike" ? 0 : Math.round(S.metres * 100), kg: S.car === "truck" ? 30000 : S.car === "car" ? 2500 : 300 });
                if (!w.ok) {
                    S.why = "bc_l_car_no";
                    return null;
                }
            }
            const h = L.hold(t.id, a, z, p, { customer: this.h.me, key, source: "lynkbooking", ...(S.card ? { code: S.card } : {}) });
            if (!h.ok) {
                ship?.items.delete(key);
                S.why = LR_WHY[h.why ?? ""] ?? "bo_why_full";
                return null;
            }
            const o = L.orders.get(h.id);
            if (bed) {
                bed.parties.set(t.id, [...asked, { ...mine, order: o.id }]);
                this.R.extra(o.tickets[0], "bed", n * bed.price);
            }
            if (ship) {
                this.cars.set(key, { trip: t.id, order: o.id });
                this.R.extra(o.tickets[0], S.car, this.carPrice());
            }
            if (this.leaders())
                this.R.leadersFree(o.id, this.h.by);
            S.order = o.id;
            return { do: "pay", order: o.id, amount: L.due(o) };
        }
        const o = L.orders.get(S.order);
        if (!o || o.customer !== this.h.me)
            return null;
        if (k === "again")
            return { do: "pay", order: o.id, amount: L.due(o) };
        if (k === "rest")
            return { do: "pay", order: o.id, amount: Math.max(0, L.due(o) - L.paidIn(o) + o.back.reduce((n, p) => n + p.amount, 0)) };
        if (k === "cancel") {
            const p = this.packs.get(this.by_pass.get(o.id) ?? "");
            if (p && o.free_until !== null && this.h.now() <= o.free_until)
                for (const x of this.live(o.id))
                    L.passBack(p.pass, x.trip, x.who);
            for (const x of this.live(o.id)) {
                this.O.cancel(x.id, "customer", this.h.me);
                this.told.delete(x.id);
                for (const e of this.R.extras)
                    if (e.ticket === x.id && !e.back) {
                        e.back = true;
                        o.extra -= e.price;
                    }
            }
            L.settle(o);
            for (const [ref, c] of this.cars)
                if (c.order === o.id) {
                    this.boats.drop(c.trip, ref);
                    this.cars.delete(ref);
                }
            S.cancelling = false;
            return { do: "back", order: o.id };
        }
        if (k === "bagok") {
            const x = this.live(o.id)[0];
            if (!x)
                return null;
            const r = this.O.addBag(x.id, S.bag, S.kg, this.h.by);
            if (!r.ok)
                S.why = LR_WHY[r.why ?? ""] ?? "bo_why_full";
            else
                S.adding = false;
            return null;
        }
        if (k === "yes" || k === "no") {
            let done = false;
            for (const x of this.live(o.id)) { // one answer for everyone of the booking
                const d = this.told.get(x.id);
                if (!d || d.kind === "moved")
                    continue;
                const r = d.kind === "left" ? L.leftOut(x.id, k === "yes" ? "next" : "back", this.h.by) : L.otherStop(x.id, k === "yes" ? d.other : null, this.h.by);
                if (!r.ok)
                    continue;
                done = true;
                this.told.delete(x.id);
                const code = r.code;
                if (code && r.id)
                    this.h.codes.set(r.id, code);
            }
            if (!done) {
                S.why = "bo_why_full";
                return null;
            }
            this.carry(o.id);
            return { do: "back", order: o.id };
        }
        return null;
    }
    /** The provider's answer, written by the cloud: only then there are tickets. */
    paid(order, amount, ref) { const p = this.packs.get(order); if (p) {
        if (p.paid || amount !== p.price)
            return false;
        const x = this.L.sellPass(this.h.me, p.trips, p.price, this.h.by);
        if (!x.ok)
            return false;
        p.paid = amount;
        p.pass = x.id;
        return true;
    } const r = this.L.paid(order, amount, ref); for (const [k, c] of Object.entries(r.codes ?? {}))
        this.h.codes.set(k, c); return r.ok; }
    /** Money that waits to go back for a booking or a pass, and the provider's answer that it did. */
    owes(id) { return this.packs.get(id)?.owed ?? this.L.orders.get(id)?.owed_back ?? 0; }
    gaveBack(id, n, ref) { const p = this.packs.get(id); if (p) {
        p.owed = Math.max(0, p.owed - n);
        p.back += n;
    }
    else
        this.L.refunded(id, n, ref); }
    /** A vehicle goes along to the new sailing; where it does not fit, its price comes back. */
    carry(order) { const o = this.L.orders.get(order), x = this.live(order)[0]; for (const [ref, c] of this.cars) {
        if (c.order !== order || !x || c.trip === x.trip)
            continue;
        const it = this.boats.sailings.get(c.trip)?.items.get(ref);
        this.boats.drop(c.trip, ref);
        if (it && (this.sailing(this.L.trips.get(x.trip)), this.boats.add(x.trip, it).ok))
            c.trip = x.trip;
        else {
            this.cars.delete(ref);
            for (const e of this.R.extras)
                if (!e.back && o.tickets.includes(e.ticket) && e.what === it?.kind) {
                    e.back = true;
                    o.extra -= e.price;
                    this.L.settle(o);
                }
        }
    } }
    // ---- the operator's side in this sample
    /** A smaller vehicle, a closed stop or a trip that does not run: everyone it touches is told here. */
    swap(trip, vehicle) { for (const x of this.L.swap(trip, vehicle, this.h.by).left ?? [])
        this.told.set(x.ticket, { kind: "left", next: x.next, on_top: x.on_top }); }
    close(trip, stop) { const t = this.L.trips.get(trip); for (const x of this.L.closeStop(t.route, stop, this.h.now(), t.start + 86_400, this.h.by).told ?? [])
        this.told.set(x.ticket, { kind: "closed", end: x.end, other: x.other }); }
    callOff(trip) { const r = this.L.cancelTrip(trip, this.h.by), out = this.L.rescue(r.people ?? [], new Set(), this.h.now() + 3 * 86_400, this.h.by); for (const p of out.placed) {
        const n = this.L.tickets.get(this.L.tickets.get(p.ticket)?.moved ?? "");
        if (!n)
            continue;
        this.told.set(n.id, { kind: "moved" });
        this.h.codes.set(n.id, p.code);
        this.carry(n.order);
    } for (const x of out.waiting)
        this.L.cancel(x, "operator", this.h.by); }
    line(svc, company, name, stops, every, seats, days = 21, first_rows = 0) {
        const u = this.h.unit(), by = this.h.by, rules = { cancel: "flexible", late_bp: 3000, moved_bp: 2500, ages: { baby: 0, child: 5000 }, early: null, seasons: [], weekdays: {}, codes: { pass: 10000, student: 2500, ...(svc === "ferry" ? { resident: 5000 } : {}) }, women: "choice", per_person: 60, drive_max_min: 1440, bags: { free: 1, free_kg: 23, price: Object.fromEntries(LINES.bags.kinds.map((k, i) => [k, [3, 6, 8, 25, 20][i] * u])), most_kg: { bag: 30, big: 60, bicycle: 25, motorbike: 160, goods: 90 }, lost_most: 400 * u } };
        const id = this.L.addRoute({ name, company, currency: this.h.currency(), stops: stops.map(([n, min]) => ({ name: n, min, zone: this.h.zone() })), rules, fares: [{ from: 0, upto: stops.map(([, , p]) => Math.round(p * u)) }], papers: null }, by).id;
        this.svc.set(id, svc);
        const first = bkDate(this.h.now(), this.h.zone());
        every.forEach((m, i) => { const v = this.L.addVehicle({ name: `${company.split(" ").map((w) => w[0]).join("")} ${i + 1}`, owner: company, lift: true, hold_kg: 900, seats: this.plan(seats).map((s, k) => (k >= 4 && k < 4 + first_rows * 4 ? { ...s, add: 8 * u } : s)) }, by).id; for (let d = 0; d < days; d++)
            this.L.addTrip({ route: id, vehicle: v, driver: `${id}-${i}`, date: bkDay(first, d), minute: m }, by); });
        return id;
    }
    plan(n) { return Array.from({ length: n }, (_, i) => ({ no: `${Math.floor(i / 4) + 1}${"ABCD"[i % 4]}`, kind: i === 0 ? "wheelchair" : i > 0 && i < 4 ? "women" : "normal", add: 0 })); }
}
/** Opened once the later part has arrived. */
export const lrOpen = (h) => new RidePart(h);
