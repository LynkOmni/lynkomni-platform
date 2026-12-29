import { bkAt, bkDate, bkDay, bkShare } from "./booklive.js";
import { CabCare } from "./cabcare.js";
import { LiveCabs } from "./cablive.js";
import { noticeHtml } from "./errorbox.js";
import { menuOrder } from "./navigation.js";
import { CABS } from "./rides.generated.js";
import { LiveTransfers, xfFlight, xfNight, xfPassport, xfShuttle, xfTime } from "./xferlive.js";
const TP_KIND = { taxi: "bc_x_taxi", moto: "bc_x_moto", wheelchair: "bc_x_ramp", minibus: "bc_x_minibus" }, TP_LEFT = { medicine: "bc_x_l_medicine", papers: "bc_x_l_papers", phone: "bc_x_l_phone", bag: "ln_b_bag", other: "bc_x_l_other" }, TP_SAY = ["came_late", "longer_way", "rude"], TP_SAID = { came_late: "bc_x_s_late", longer_way: "bc_x_s_longer", rude: "bc_x_s_rude" };
const TP_WHY = { nobody: "bc_x_w_nobody", too_many: "bc_x_w_seats", no_way: "bc_no_way", full: "bo_why_full", seats: "bc_x_w_seats", bags: "bc_x_w_bags", ramp: "bc_x_w_needs", dog: "bc_x_w_needs", child_seat: "bc_x_w_needs", state: "bo_why_already", border: "bc_y_w_border", past: "bo_why_past" }, TP_PART = { drive: "bc_x_p_drive", traffic: "bc_x_p_traffic", margin: "bc_x_p_margin", bags: "bc_x_p_bags" };
export const tpStart = (svc = "local") => ({ svc, at: "search", from: "market", to: "hotel", near: "", people: 1, kind: "taxi", ramp: false, seat: false, dog: false, other: false, share: false, id: "", open: "", next: "", what: "phone", said: "came_late", fact: "", way: "out", day: "", hour: 14, city: "Nairobi", flight: "", bags: 1, closes: 10, why: "", did: "" });
export class CabPart {
    h;
    S = tpStart();
    C;
    W;
    T;
    pays = new Map();
    family = new Set();
    places = new Map();
    flights = [];
    live = new Map();
    n = 0;
    road = true;
    /** Who rides along in a shared car, and when each gets there. */
    with_me = new Map();
    /** The employer's rule for rides home: from work, at these hours, to the address it was given once and cannot read. */
    company = null;
    /** Guests who have a place in the hotel's shuttle, and cars that broke down with what happens now. */
    shuttle = [];
    broke = new Map();
    constructor(h) {
        this.h = h;
        const u = h.unit(), way = (a, b) => { const p = this.places.get(a), q = this.places.get(b); if (!p || !q || !this.road)
            return null; const m = Math.round((Math.abs(p.x - q.x) + Math.abs(p.y - q.y)) * 1000); return { m, s: Math.round(m / 8) }; };
        this.C = new LiveCabs([{ id: h.by, role: "owner" }], h.now, { currency: h.currency(), fares: [{ from: 0, base: u, km: Math.round(0.6 * u), minute: Math.round(0.1 * u), least: 2 * u }], law_most_bp: null, own_most_bp: 5000, detour_most_bp: 2000, free_cancel_s: 120, cancel_fee: u, kind_bp: { moto: 6000, minibus: 14000 }, share_bp: 3000 }, way);
        this.W = new CabCare(way);
        this.T = new LiveTransfers(h.now, way, h.code);
    }
    get k() { return this.h.look(); }
    t = (w, v) => this.k.t(w, v);
    // ---- small parts
    btn(act, word, kind = "secondary", net = true) { const e = this.k.esc, off = net && !this.h.online(); return `<button type="button" class="${kind}" data-act="tp:${e(act)}"${off ? ` disabled data-why="${e(this.t("bc_offline"))}"` : net ? " data-wait" : ""}>${e(word)}</button>`; }
    head(word) { const e = this.k.esc; return `<div class="bc-head"><button type="button" class="bc-back" data-act="tp:back" aria-label="${e(this.t("back"))}">${this.k.icon("ui-arrow-left")}</button><h1>${e(word)}</h1></div>`; }
    pick(id, label, value, list, order = "time_size") { const e = this.k.esc; return `<label class="bc-f" for="tp${id}"><span>${e(label)}</span><select id="tp${id}" data-in="tp:${id}"${order === "alpha" ? ' data-order="alpha"' : ` data-order="fixed" data-why="${order}"`}>${list.map(([v, w]) => `<option value="${e(v)}"${v === value ? " selected" : ""}>${e(w)}</option>`).join("")}</select></label>`; }
    text(id, label, value, hint, dir = "") { const e = this.k.esc; return `<label class="bc-f" for="tp${id}"><span>${e(label)}</span><input id="tp${id}" type="text" maxlength="${dir ? 10 : 60}" autocomplete="off" data-in="tp:${id}"${dir} value="${e(value)}" placeholder="${e(hint)}"></label>`; }
    tick(id, on, word) { const e = this.k.esc; return `<label><input type="checkbox" data-in="tp:${id}"${on ? " checked" : ""}><span>${e(this.t(word))}</span></label>`; }
    money(n) { return this.k.money(n, this.h.currency()); }
    clock(s) { return new Intl.DateTimeFormat(this.k.locale, { hour: "2-digit", minute: "2-digit", timeZone: this.h.zone() }).format(s * 1000); }
    date(d) { return new Intl.DateTimeFormat(this.k.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
    when(s) { return `${this.date(bkDate(s, this.h.zone()))}, ${this.clock(s)}`; }
    /** Just after midnight nobody has to guess which night is meant. */
    night(s) { const n = xfNight(s, this.h.zone()).night; return n ? `<p class="bc-sub">${this.k.esc(this.t("bc_x_night", { a: this.date(n[0]), b: this.date(n[1]) }))}</p>` : ""; }
    name(id) { return this.places.get(id)?.name ?? ""; }
    spots(but = []) { return menuOrder([...this.places].filter(([id]) => !but.includes(id)).map(([id, p]) => ({ id, label: p.name })), this.k.lang).map((x) => [x.id, x.label]); }
    li(w, b) { const e = this.k.esc; return `<div><dt>${e(w)}</dt><dd>${e(b)}</dd></div>`; }
    facts(l) { return `<ul class="bc-has">${l.map((f) => `<li>${this.k.icon("ui-check")}<span>${this.k.esc(f)}</span></li>`).join("")}</ul>`; }
    info(text, level = "info", more = {}) { return noticeHtml(this.t, { level, text, ...more }); }
    far(m) { return new Intl.NumberFormat(this.k.locale, { style: "unit", unit: "kilometer", maximumFractionDigits: 1 }).format(m / 1000); }
    min(s) { return this.k.num(Math.max(1, Math.ceil(s / 60))); }
    // ---- a ride now
    ask(kind = this.S.kind) { const S = this.S, needs = [...(S.ramp ? ["ramp"] : []), ...(S.seat ? ["child_seat"] : [])]; return { from: S.from, to: S.to, kind, people: S.people, ...(needs.length ? { needs } : {}), area: this.name(S.from), ...(S.share && kind === "taxi" && S.people < 3 ? { shared: true } : {}), ...(S.other ? { rider: { who: `${this.h.me}-other`, tell: "voice", door: this.name(S.from) } } : {}) }; }
    found() { return Object.keys(TP_KIND).filter((k) => [...this.C.drivers.values()].some((d) => d.kind === k)).filter((k) => !this.S.ramp || k === "wheelchair").map((kind) => { const o = this.C.offer(this.ask(kind)); return { kind, total: o.price?.total ?? 0, wait: Math.max(1, o.wait_min ?? 0), why: o.ok ? null : o.why === "nobody" && ![...this.C.drivers.values()].some((d) => d.kind === kind && d.seats >= this.S.people) ? "too_many" : o.why }; }); }
    rideSearch() {
        const S = this.S, { esc, num } = this.k, m = S.near.trim() ? CabCare.find(S.near, [...this.places].map(([id, p]) => ({ id, names: p.words }))) : null, rows = this.found(), near = m ? (m.id ? (m.id === S.to ? "" : this.info(this.t("bc_x_found", { place: this.name(m.id) }), "info", { fix: { label: this.t("bc_x_go_there"), act: `tp:there:${m.id}` } })) : m.ask.length ? `<p>${esc(this.t("bc_x_which"))}</p><div class="bc-acts">${m.ask.map((x) => this.btn(`there:${x}`, this.name(x), "secondary", false)).join("")}</div>` : S.near.trim().length > 3 ? this.info(this.t("bc_x_unknown")) : "") : "";
        const form = `<div class="bc-form"><div class="bc-grid">${this.pick("from", this.t("bc_f_from"), S.from, this.spots(), "alpha")}${this.pick("to", this.t("bc_f_to"), S.to, this.spots([S.from]), "alpha")}${this.pick("people", this.t("bc_people"), String(S.people), [1, 2, 3, 4, 5, 6, 7].map((n) => [String(n), num(n)]))}</div>${this.text("near", this.t("bc_x_near"), S.near, this.t("bc_x_near_eg"))}${near}<div class="bc-needs">${this.tick("ramp", S.ramp, "bc_x_ramp")}${this.tick("seat", S.seat, "bc_c_l_seat")}${this.tick("other", S.other, "bc_x_other")}${S.people < 3 ? this.tick("share", S.share, "bc_y_share") : ""}</div></div>`;
        const list = `<ul class="bc-list" data-order="fixed" data-why="most_used">${rows.map((r) => `<li class="bc-row"><button type="button" class="bc-open" data-act="tp:offer:${r.kind}"${r.why ? ` disabled data-why="${esc(this.t(TP_WHY[r.why] ?? "bo_why_full"))}"` : ""}><span class="bc-ic">${this.k.icon("ui-transfer")}</span><span class="bc-txt"><strong>${esc(this.t(TP_KIND[r.kind]))}</strong><span class="bc-sub">${esc(r.why ? this.t(TP_WHY[r.why] ?? "bo_why_full") : this.t("bc_x_comes", { n: num(r.wait) }))}</span></span>${r.why ? "" : `<span class="bc-price"><strong>${esc(this.money(r.total))}</strong></span>`}</button></li>`).join("")}</ul>`;
        return `${this.head(this.t("bc_s_local"))}${form}${rows.length ? list : this.info(this.t("bc_x_w_nobody"))}`;
    }
    say() { return this.S.why ? this.info(this.t(TP_WHY[this.S.why] ?? "bo_why_full"), "warning") : ""; }
    route() { return `<p class="bc-big" data-names="off">${this.k.esc(`${this.name(this.S.from)} – ${this.name(this.S.to)}`)}</p>`; }
    rideOffer() {
        const S = this.S, o = this.C.offer(this.ask()), { esc, num } = this.k, R = this.C.rules;
        if (!o.ok) {
            S.at = "search";
            S.why = o.why;
            return this.rideSearch();
        }
        const shared = this.ask().shared ? this.info(this.t("bc_y_share_how", { time: this.clock(this.latest(o.wait_min * 60, o.price.s)) })) : "", co = this.company, firm = co ? `<p class="bc-sub">${esc(this.t("bc_y_company_rule", { place: this.name(co.work), a: this.clock(bkAt(bkDate(this.h.now(), this.h.zone()), co.after, this.h.zone())), b: this.clock(bkAt(bkDate(this.h.now(), this.h.zone()), co.before, this.h.zone())) }))}</p>` : "";
        return `${this.head(this.t(TP_KIND[S.kind]))}${this.route()}<div class="bc-buy"><dl class="bc-sums"><div class="bc-total"><dt>${esc(this.t("bc_full_price"))}</dt><dd>${esc(this.money(o.price.total))}</dd></div></dl><p class="bc-sub">${esc(`${this.t("bc_x_comes", { n: num(Math.max(1, o.wait_min)) })} · ${this.t("bc_about", { min: this.min(o.price.s), far: this.far(o.price.m) })}`)}</p>${shared}${this.say()}<div class="bc-acts">${this.btn("pay", this.t("bc_pay_now"), "primary")}${this.btn("cash", this.t("bc_x_cash"))}${this.firmPays() ? this.btn("company", this.t("bc_y_company")) : ""}</div>${firm}</div><h2 class="bc-g">${esc(this.t("bc_x_only"))}</h2>${this.facts([this.t("bc_x_r_closed", { amount: this.money(bkShare(o.price.total, R.detour_most_bp)) }), this.t("bc_x_r_change"), this.t("bc_x_r_cancel", { n: num(R.free_cancel_s / 60), fee: this.money(Math.min(R.cancel_fee, o.price.total)) }), ...(CABS.kinds[S.kind].helmet ? [this.t("bc_c_r_helmet")] : [])])}`;
    }
    /** The latest arrival a rider says yes to when others ride along: half as long again as alone. */
    latest(wait, s) { return this.h.now() + wait + Math.round(s * 1.5); }
    firmPays() { const c = this.company, S = this.S; return !!c && !S.other && this.W.staff({ after: c.after, before: c.before, work: c.work, zone: this.h.zone(), home: c.home, digest: (x) => x }, { who: this.h.me, from: S.from, to: S.to, t: this.h.now() }).ok; }
    /** Another rider asks to ride along. Only a way on which nobody comes later than they agreed to is taken. */
    joins(id, x) { const r = this.C.rides.get(id), d = r?.driver ? this.C.drivers.get(r.driver) : null; if (!r?.ask.shared || r.state !== "accepted" || !d || this.with_me.has(id))
        return false; const start = r.arrives, p = this.W.pool(r.ask.from, start, d.seats - (r.ask.people ?? 1) + 1, [{ who: r.customer, from: r.ask.from, to: r.ask.to, by: this.latest(start - this.h.now(), r.price.s) }, x]); if (!p)
        return false; this.with_me.set(id, p.order.find((o) => o.who === r.customer && o.what === "out").at); return true; }
    mineRide() { const r = this.C.rides.get(this.S.id); return r && r.customer === this.h.me ? r : null; }
    ride() {
        const S = this.S, r = this.mineRide();
        if (!r) {
            S.at = "search";
            return this.rideSearch();
        }
        const { esc, num } = this.k, pay = this.pays.get(r.id), d = r.driver ? this.C.drivers.get(r.driver) : null, door = r.steps.some((x) => x.what === "at_door"), a = r.ask, left = Math.max(1, Math.ceil(((r.arrives ?? 0) - this.h.now()) / 60));
        if (r.state === "asked" && pay.way === "online" && !pay.paid)
            return `${this.head(this.t("bc_x_mine"))}${this.info(this.t("bc_held", { n: num(Math.max(1, Math.ceil((pay.until - this.h.now()) / 60))) }))}<div class="bc-acts">${this.btn("rest", this.t("bc_pay_now"), "primary")}</div>`;
        const word = r.state === "asked" ? "bc_x_looking" : r.state === "accepted" ? (door ? "bc_x_here" : "bo_s_confirmed") : r.state === "on_way" ? "ln_on_way" : r.state === "done" ? "done" : "bo_s_cancelled", along = this.with_me.get(r.id), big = r.state === "accepted" ? (door ? this.t("bc_x_here") : this.t("bc_x_comes", { n: num(left) })) : r.state === "on_way" ? this.t("bc_x_there", { time: this.clock(along ?? r.started + r.price.s) }) : `${this.name(a.from)} – ${this.name(a.to)}`;
        const top = `<article class="bc-tkt"><header><strong data-names="off">${esc(`${this.name(a.from)} – ${this.name(a.to)}`)}</strong><span class="bc-chip bc-${r.state === "cancelled" ? "cancelled" : r.state === "on_way" ? "checked_in" : "confirmed"}">${esc(this.t(word))}</span></header>${big === `${this.name(a.from)} – ${this.name(a.to)}` ? "" : `<p class="bc-big">${esc(big)}</p>`}${d && r.state !== "cancelled" ? `<p data-names="off"><strong>${esc(d.name)}</strong></p><p class="bc-code" dir="ltr">${esc(d.plate)}</p><p class="bc-sub">${esc(this.t("bc_x_plate"))}</p>` : ""}</article>`;
        const change = r.next ? `<section class="bc-ask">${this.info(this.t(r.next.ask.to === r.ask.to ? "bc_y_stop_price" : "bc_x_new_price", { a: this.money(r.price.total), b: this.money(r.next.price.total), place: this.name(r.next.ask.to === r.ask.to ? r.next.ask.stops?.at(-1) ?? "" : r.next.ask.to) }))}<div class="bc-acts">${this.btn("yes", this.t("bc_f_price_yes", { amount: this.money(r.next.price.total) }), "primary")}${this.btn("no", this.t("bc_not_now"))}</div></section>` : "", told = r.ask.rider && d && r.state === "accepted" ? this.info(this.t("bc_x_told", { name: d.name, plate: d.plate })) : along && ["accepted", "on_way"].includes(r.state) ? this.info(this.t("bc_y_share_with", { time: this.clock(along) })) : "", fam = this.family.has(r.id) ? this.info(this.t("bc_x_family"), "success") : "", did = S.did ? this.info(S.did, "success") : "";
        const credit = this.C.credits.get(this.h.me) ?? 0, money = r.state === "cancelled" ? (pay.paid > pay.fee ? this.info(this.t("bc_back_waits", { amount: this.money(pay.paid - pay.fee) })) : pay.fee ? this.info(this.t("bc_l_fee", { fee: this.money(pay.fee) })) : "") : `<p class="bc-sub">${esc(pay.way === "company" ? this.t("bc_y_company_paid", { amount: this.money(r.price.total - r.credit) }) : pay.way === "cash" ? this.t(r.state === "done" ? "bc_paid" : "bc_x_cash_due", { amount: this.money(r.price.total - r.credit) }) : this.t("bc_paid", { amount: this.money(pay.paid) }))}</p>${pay.way === "online" && r.price.total > pay.paid && r.state !== "asked" ? this.info(this.t("bc_c_open", { amount: this.money(r.price.total - pay.paid) }), "info", { fix: { label: this.t("bc_pay_now"), act: "tp:rest" } }) : ""}${credit ? this.info(this.t("bc_x_credit", { amount: this.money(credit) })) : ""}`;
        const b = [];
        if (!S.open && !r.next) {
            if (r.state === "on_way")
                b.push(this.btn("quiet", this.t("bc_x_quiet"), "primary"));
            if (["accepted", "on_way"].includes(r.state)) {
                if (!r.ask.shared && pay.way !== "company")
                    b.push(this.btn("open:change", this.t("bc_x_change"), "secondary", false));
                if (!r.ask.shared && !r.ask.stops?.length && pay.way !== "company")
                    b.push(this.btn("open:stop", this.t("bc_y_stop"), "secondary", false));
                if (!this.family.has(r.id))
                    b.push(this.btn("share", this.t("bc_x_share")));
                b.push(this.btn("open:card", this.t("bc_x_card"), "secondary", false));
            }
            if (["asked", "accepted"].includes(r.state))
                b.push(this.btn("open:cancel", this.t("bo_cancel_booking"), "secondary", false));
            if (r.state === "done")
                b.push(this.btn("open:lost", this.t("bc_x_lost"), "secondary", false), this.btn("open:wrong", this.t("bc_x_wrong"), "secondary", false));
        }
        return `${this.head(this.t("bc_x_mine"))}${did}${top}${told}${fam}${money}${this.say()}${change}${S.open === "cancel" ? this.cancelBox(this.C.cancelFee(r.id), pay.paid) : S.open === "change" || S.open === "stop" ? this.changeBox(r) : S.open === "lost" ? this.lostBox(r) : S.open === "wrong" ? this.wrongBox() : S.open === "card" ? this.cardBox(this.name(a.to), r.price.total) : ""}${b.length ? `<div class="bc-acts">${b.join("")}</div>` : ""}`;
    }
    box(title, body, acts) { return `<section class="bc-ask"><h2 class="bc-g">${this.k.esc(title)}</h2>${body}<div class="bc-acts">${acts}${this.btn("open:", this.t(acts ? "bc_not_now" : "close"), "secondary", false)}</div></section>`; }
    cancelBox(fee, paid) { return this.box(this.t("bc_cancel"), this.info(fee ? this.t("bc_cancel_fee", { fee: this.money(fee) }) : this.t("bc_cancel_nothing"), fee ? "warning" : "info", paid > fee ? { how: this.t("bc_cancel_free", { amount: this.money(paid - fee) }) } : {}), this.btn("cancel", this.t("bo_cancel_booking"), "primary")); }
    changeBox(r) { const l = this.spots([r.ask.to, r.ask.from]); if (!l.some(([v]) => v === this.S.next))
        this.S.next = l[0][0]; const stop = this.S.open === "stop"; return this.box(this.t(stop ? "bc_y_stop" : "bc_x_change"), this.pick("next", this.t(stop ? "bc_y_stop_at" : "bc_f_to"), this.S.next, l, "alpha"), this.btn(stop ? "stop" : "price", this.t("bc_x_see_price"), "primary")); }
    back(r) { const f = r.price.fare; const x = this.W.back([{ ride: r.id, what: this.S.what, at: r.ask.to, home: r.ask.from, found: this.h.now() }], (m, s) => Math.max(f.least, f.base + Math.round((f.km * m) / 1000) + Math.round((f.minute * s) / 60)))[0]; return x; }
    lostBox(r) { const b = this.back(r); return this.box(this.t("bc_x_lost"), `${this.pick("what", this.t("bc_what"), this.S.what, CABS.left_behind.map((w) => [w, this.t(TP_LEFT[w])]), "safety")}<p>${this.k.esc(b.pays ? this.t("bc_x_bring", { amount: this.money(b.pays) }) : this.t("bc_x_bring_free"))}</p>`, this.btn("bring", this.t("bc_x_bring_do"), "primary")); }
    wrongBox() { return this.box(this.t("bc_x_wrong"), `${this.pick("said", this.t("bc_what"), this.S.said, TP_SAY.map((w) => [w, this.t(TP_SAID[w])]), "most_used")}${this.S.fact ? this.info(this.S.fact) : ""}`, this.btn("say", this.t("bc_h_report"), "primary")); }
    /** For a driver who does not speak the rider's language: the place in large letters and the price that everybody pays. */
    cardBox(place, total) { return this.box(this.t("bc_x_card"), `<p class="bc-code" data-names="off">${this.k.esc(place)}</p><p class="bc-big">${this.k.esc(this.money(total))}</p>`, ""); }
    // ---- an airport transfer
    known() { return this.flights.map((f) => ({ no: f.no, from: f.from, lands: bkAt(this.S.day, f.minute, this.h.zone()) })); }
    fill() { const S = this.S, today = bkDate(this.h.now(), this.h.zone()); if (!S.day || S.day < today)
        S.day = bkDay(today, 1); if (S.to === "airport")
        S.to = "hotel"; }
    /** What was asked, or the reason it cannot be made. */
    asked() {
        this.fill();
        const S = this.S, needs = this.needs(), out = S.way === "in", f = S.flight.replace(/\s/g, "").toUpperCase(), fl = this.known().find((x) => x.no.replace(/\s/g, "") === f), from = out ? S.to : "airport", to = out ? "airport" : S.to, w = this.C.way(from, to), over = to === "border" || from === "border";
        if (!w)
            return { why: "no_way" };
        const closes = bkAt(S.day, S.closes * 60, this.h.zone()), leave = out ? this.T.leave(from, to, closes, S.bags > 0) : null, at = out ? leave.at : fl?.lands ?? bkAt(S.day, S.hour * 60, this.h.zone());
        if (at < this.h.now())
            return { why: "past" };
        const all = [...this.T.cars.values()].filter((c) => !c.own), fit = all.filter((c) => (!over || this.crosses(c.id)) && c.seats >= S.people && c.bags >= S.bags && needs.every((n) => c.has.includes(n))).sort((a, b) => a.seats - b.seats)[0];
        if (!fit)
            return { why: !all.some((c) => c.seats >= S.people) ? "seats" : !all.some((c) => c.seats >= S.people && c.bags >= S.bags) ? "bags" : over && !all.some((c) => this.crosses(c.id)) ? "border" : needs[0] ?? "full" };
        const u = this.h.unit();
        return { from, to, at, price: (fit.seats > 4 ? 6 * u : 4 * u) + Math.round((w.m * u) / 1000), car: fit.id, leave };
    }
    /** A car goes over a border only with every paper of its own and of its driver. */
    crosses(id) { const c = this.T.cars.get(id), B = CABS.transfer.border_papers; return B.driver.every((p) => c.papers.driver.includes(p)) && B.car.every((p) => c.papers.car.includes(p)); }
    /** The hotel's own shuttle: a place for each guest, the earliest check-in first. */
    ownBus() { const S = this.S, c = [...this.T.cars.values()].find((x) => x.own && x.at === S.to); if (!c || S.way !== "in")
        return null; const closes = bkAt(S.day, S.closes * 60, this.h.zone()), mine = Array.from({ length: S.people }, (_, i) => ({ who: `me${i}`, closes, asked: this.h.now() })), on = xfShuttle(c.seats, [...this.shuttle.filter((x) => x.closes === closes), ...mine], () => null).on, keeps = this.shuttle.every((x) => x.closes !== closes || on.includes(x.who)); return { car: c.id, free: keeps && mine.every((m) => on.includes(m.who)) }; }
    /** A car that would go back empty after another guest, on the same way, and not gone before this guest is there. */
    emptyOne() { const S = this.S, a = this.asked(); if ("why" in a)
        return null; for (const t of this.T.trips.values()) {
        if (t.guest === this.h.me || !t.car || t.state !== "planned" || this.T.fitsCar(t.car, { people: S.people, bags: S.bags, needs: this.needs() }))
            continue;
        const e = this.T.emptyBack(t.id, bkShare(a.price, 6000));
        if (e && e.from === a.from && e.to === a.to && e.until >= a.at && Math.max(e.from_t, a.at) > this.h.now() && (S.way === "out" || e.from_t <= a.at) && bkDate(e.from_t, this.h.zone()) === S.day)
            return { car: t.car, from_t: Math.max(e.from_t, a.at), until: e.until, price: e.price };
    } return null; }
    needs() { const S = this.S; return [...(S.seat ? ["child_seat"] : []), ...(S.ramp ? ["ramp"] : []), ...(S.dog ? ["dog"] : [])]; }
    /** One digit wrong is noticed here, because the city and the time do not fit. */
    flightSays() { const S = this.S, no = S.flight.trim().toUpperCase(); if (S.way === "in" || !no)
        return { ok: true, html: "" }; const bare = (x) => x.replace(/\s/g, ""), l = this.known().map((f) => ({ ...f, no: bare(f.no) })), r = xfFlight(bare(no), S.city, bkAt(S.day, S.hour * 60, this.h.zone()), l); return r.ok ? { ok: true, html: this.info(this.t("bc_x_lands", { no, time: this.clock(l.find((f) => f.no === bare(no)).lands) }), "success") } : { ok: false, html: this.info(this.t("bc_x_no_flight", { no, city: S.city }), "warning", r.mean[0] ? { fix: { label: this.t("bc_x_mean", { no: this.flights.find((f) => bare(f.no) === r.mean[0]).no }), act: `tp:mean:${r.mean[0]}` } } : { how: this.t("bc_x_check_no") }) }; }
    xferSearch() {
        this.fill();
        const S = this.S, { esc, num } = this.k, today = bkDate(this.h.now(), this.h.zone()), days = Array.from({ length: 90 }, (_, i) => [bkDay(today, i), this.date(bkDay(today, i))]), hours = Array.from({ length: 24 }, (_, i) => [String(i), this.clock(bkAt(S.day, i * 60, this.h.zone()))]), cities = [...new Set(this.flights.map((f) => f.from))].sort().map((c) => [c, c]), a = this.asked(), fl = this.flightSays();
        const form = `<div class="bc-form">${this.pick("way", this.t("ln_way"), S.way, [["out", this.t("bc_x_from_air")], ["in", this.t("bc_x_to_air")]], "most_used")}<div class="bc-grid">${this.pick("to", this.t(S.way === "in" ? "bc_f_from" : "bc_f_to"), S.to, this.spots(["airport"]), "alpha")}${this.pick("day", this.t("bc_day"), S.day, days)}${S.way === "in" ? this.pick("closes", this.t("bc_x_closes"), String(S.closes), hours) : `${this.pick("hour", this.t("bc_x_landing"), String(S.hour), hours)}${this.pick("city", this.t("bc_x_city"), S.city, cities, "alpha")}${this.text("flight", this.t("bc_x_flight"), S.flight, "LK 412", ' dir="ltr"')}`}${this.pick("people", this.t("bc_people"), String(S.people), [1, 2, 3, 4, 5, 6, 7].map((n) => [String(n), num(n)]))}${this.pick("bags", this.t("ln_luggage"), String(S.bags), Array.from({ length: 11 }, (_, i) => [String(i), num(i)]))}</div>${fl.html}<div class="bc-needs">${this.tick("seat", S.seat, "bc_c_l_seat")}${this.tick("ramp", S.ramp, "bc_x_ramp")}${this.tick("dog", S.dog, "bc_x_dog")}</div></div>`;
        const row = !fl.ok ? "" : "why" in a ? this.info(this.t(TP_WHY[a.why] ?? "bo_why_full"), "info", { how: this.t("bc_none_how") }) : `<ul class="bc-list" data-order="fixed" data-why="time_size"><li class="bc-row"><button type="button" class="bc-open" data-act="tp:offer:x"><span class="bc-ic">${this.k.icon("ui-transfer")}</span><span class="bc-txt"><strong data-names="off">${esc(this.T.cars.get(a.car).id)}</strong><span class="bc-sub">${esc(this.t("bc_x_room", { n: num(this.T.cars.get(a.car).seats), m: num(this.T.cars.get(a.car).bags) }))}</span><span class="bc-when">${esc(this.when(a.at))}</span></span><span class="bc-price"><strong>${esc(this.money(a.price))}</strong></span></button></li>${this.extras()}</ul>${this.ownBus()?.free === false ? this.info(this.t("bc_y_shuttle_full")) : ""}`;
        return `${this.head(this.t("bc_s_transfer"))}${form}${row}`;
    }
    extras() { const { esc } = this.k, b = this.ownBus(), e = this.emptyOne(), row = (act, name, sub, price) => `<li class="bc-row"><button type="button" class="bc-open" data-act="tp:${act}"${this.h.online() ? "" : ` disabled data-why="${esc(this.t("bc_offline"))}"`}><span class="bc-ic">${this.k.icon("ui-transfer")}</span><span class="bc-txt"><strong>${esc(name)}</strong><span class="bc-sub">${esc(sub)}</span></span><span class="bc-price"><strong>${esc(price)}</strong></span></button></li>`, a = this.asked(); return `${e ? row("empty", this.t("bc_y_empty"), this.t("bc_y_empty_when", { a: this.clock(e.from_t), b: this.clock(e.until) }), this.money(e.price)) : ""}${b?.free && !("why" in a) ? row("shuttle", this.t("bc_y_shuttle"), this.when(a.at), this.t("bc_free")) : ""}`; }
    step() { return Math.round(2 * this.h.unit()); }
    xferOffer() {
        const S = this.S, a = this.asked();
        if ("why" in a) {
            S.at = "search";
            return this.xferSearch();
        }
        const { esc, num } = this.k, X = CABS.transfer, free = a.at - X.cancel_free_h * 3600, why = a.leave ? `<dl class="bc-sums">${a.leave.parts.map((p) => this.li(this.t(TP_PART[p.what]), this.t("bc_late_min", { n: num(p.min) }))).join("")}</dl>` : "";
        return `${this.head(this.t("bc_s_transfer"))}<p class="bc-big" data-names="off">${esc(`${this.name(a.from)} – ${this.name(a.to)}`)}</p><p class="bc-big">${esc(a.leave ? this.t("bc_leave", { time: this.when(a.at) }) : this.when(a.at))}</p>${this.night(a.at)}${why}<div class="bc-buy"><dl class="bc-sums"><div class="bc-total"><dt>${esc(this.t("bc_full_price"))}</dt><dd>${esc(this.money(a.price))}</dd></div></dl>${this.say()}<div class="bc-acts">${this.btn("pay", this.t("bc_pay_now"), "primary")}</div></div><h2 class="bc-g">${esc(this.t("bc_x_only"))}</h2>${this.facts([...(S.way === "out" ? [this.t("bc_x_r_follow"), this.t("bc_x_r_wait", { n: num(X.free_wait_min), m: num(X.wait_step_min), amount: this.money(this.step()) }), this.t("bc_x_r_change")] : []), free > this.h.now() ? this.t("bo_free_until", { time: this.when(free) }) : this.t("bc_l_fee", { fee: this.money(bkShare(a.price, X.late_fee_bp)) })])}`;
    }
    mineTrip() { const t = this.T.trips.get(this.S.id); return t && t.guest === this.h.me ? t : null; }
    trip() {
        const S = this.S, t = this.mineTrip();
        if (!t) {
            S.at = "search";
            return this.xferSearch();
        }
        const { esc, num } = this.k, pay = this.pays.get(t.id), title = this.t("bc_s_transfer");
        if (!t.paid && t.state === "planned")
            return `${this.head(title)}${this.info(this.t("bc_held", { n: num(Math.max(1, Math.ceil((t.until - this.h.now()) / 60))) }))}<p class="bc-big">${esc(this.when(t.at))}</p><div class="bc-acts">${this.btn("rest", this.t("bc_pay_now"), "primary")}</div>`;
        const c = this.T.card(t.id, this.t("bc_x_point")), out = t.from !== t.to && t.flight !== null, bad = this.broke.get(t.id), line = bad === undefined ? "" : this.info(bad ? this.t("bc_y_broke", { car: bad.car, time: this.clock(bad.at) }) : this.t("bc_y_broke_none"), "warning"), over = t.state !== "off" && (t.to === "border" || t.from === "border") ? this.info(this.t("bc_y_border")) : "", live = this.live.get(t.id), age = live ? xfTime(live, t.at, this.h.now()) : null, w = t.state === "off" ? "bo_s_cancelled" : t.state === "done" ? "done" : t.state === "on_way" ? "ln_on_way" : "bo_s_confirmed";
        const top = `<article class="bc-tkt"><header><strong data-names="off">${esc(`${this.name(t.from)} – ${this.name(t.to)}`)}</strong><span class="bc-chip bc-${t.state === "off" ? "cancelled" : "confirmed"}">${esc(this.t(w))}</span></header><p class="bc-big">${esc(this.when(t.at))}</p>${this.night(t.at)}${t.state === "off" ? "" : `<p data-names="off"><strong>${esc(c.driver)}</strong> · <span dir="ltr">${esc(c.car)}</span></p>${out ? `<p class="bc-sub">${esc(c.point)}</p><p class="bc-code" dir="ltr">${esc(this.T.sign(t.id, this.h.name))}</p>` : ""}<p class="bc-sub">${esc(this.t("bc_x_code", { code: t.code }))}</p>`}</article>`;
        const fl = age && t.state === "planned" && !t.asks ? this.info(`${this.t("bc_x_lands", { no: t.flight ?? "", time: this.clock(age.lands) })}${age.from === "old" ? ` ${this.t("bc_x_old", { n: num(age.age_min) })}` : ""}`, age.from === "old" ? "warning" : "info") : "", asks = t.asks ? `<section class="bc-ask">${this.info(this.t("bc_x_other_air", { place: this.name(t.asks.to), time: this.clock(t.asks.at), amount: this.money(t.asks.more) }), "warning")}<div class="bc-acts">${this.btn("yes", this.t("bc_x_come_there", { amount: this.money(t.asks.more) }), "primary")}${this.btn("no", this.t("bc_x_not_there"))}</div></section>` : "";
        const money = t.state === "off" ? (pay.paid > pay.fee ? this.info(this.t("bc_back_waits", { amount: this.money(pay.paid - pay.fee) })) : "") : `${t.price ? `<p class="bc-sub">${esc(this.t("bc_paid", { amount: this.money(pay.paid) }))}</p>` : ""}${t.price > pay.paid && !t.asks ? this.info(this.t("bc_c_open", { amount: this.money(t.price - pay.paid) }), "info", { fix: { label: this.t("bc_pay_now"), act: "tp:rest" } }) : ""}`, b = S.open || t.asks ? "" : t.state === "planned" ? this.btn("open:cancel", this.t("bo_cancel_booking"), "secondary", false) : t.state === "done" ? this.btn("passport", this.t("bc_x_lost"), "primary") : "";
        return `${this.head(title)}${S.did ? this.info(S.did, "success") : ""}${line}${asks}${top}${over}${fl}${money}${this.say()}${S.open === "cancel" ? this.cancelBox(this.T.cancelFee(t.id), pay.paid) : ""}${b ? `<div class="bc-acts">${b}</div>` : ""}`;
    }
    // ---- the whole page
    trips() {
        const { esc, icon } = this.k, l = [...[...this.C.rides.values()].filter((r) => r.customer === this.h.me && ["asked", "accepted", "on_way"].includes(r.state)).map((r) => ({ id: r.id, svc: "local", from: r.ask.from, to: r.ask.to, note: this.t(r.state === "on_way" ? "ln_on_way" : r.state === "asked" ? "bc_x_looking" : "bo_s_confirmed") })), ...[...this.T.trips.values()].filter((t) => t.guest === this.h.me && ["planned", "waiting", "on_way"].includes(t.state)).map((t) => ({ id: t.id, svc: "transfer", from: t.from, to: t.to, note: this.when(t.at) }))];
        return l.length ? `<section><h2 class="bc-g">${esc(this.t("bc_x_mine_all"))}</h2>${l.map((r) => `<div class="bc-card"><button type="button" class="bc-open" data-act="tp:trip:${r.svc}:${esc(r.id)}"><span class="bc-ic">${icon("ui-transfer")}</span><span class="bc-txt"><strong data-names="off">${esc(`${this.name(r.from)} – ${this.name(r.to)}`)}</strong><span class="bc-sub">${esc(r.note)}</span></span><span class="bc-go">${icon("ui-chevron-right")}</span></button></div>`).join("")}</section>` : "";
    }
    html() { const S = this.S, off = this.h.online() ? "" : this.info(this.t("bc_offline")), ride = S.svc === "local"; return `<div class="bc">${off}${S.at === "search" ? (ride ? this.rideSearch() : this.xferSearch()) : S.at === "offer" ? (ride ? this.rideOffer() : this.xferOffer()) : ride ? this.ride() : this.trip()}</div>`; }
    address() { const S = this.S; return `/booking/${S.svc === "local" ? "local-transport" : "transfer"}${S.at === "search" ? "" : `?step=${S.at === "trip" ? "order" : "offer"}`}`; }
    paying(id) { const r = this.C.rides.get(id), t = this.T.trips.get(id); return r ? { name: "Neighbour Taxi", what: `${this.t(TP_KIND[r.ask.kind ?? "taxi"])}, ${this.name(r.ask.from)} – ${this.name(r.ask.to)}` } : t ? { name: "Airport Ride", what: `${this.t("bc_s_transfer")}, ${this.when(t.at)}` } : null; }
    // ---- steps
    input(f, v, on = false) {
        const S = this.S, n = Number(v) || 0;
        S.why = "";
        S.fact = "";
        if (f === "from") {
            S.from = v;
            if (S.to === v)
                S.to = [...this.places.keys()].find((x) => x !== v && x !== "airport");
        }
        else if (f === "to")
            S.to = v;
        else if (f === "near")
            S.near = v;
        else if (f === "people")
            S.people = n || 1;
        else if (f === "bags")
            S.bags = n;
        else if (f === "ramp")
            S.ramp = on;
        else if (f === "seat")
            S.seat = on;
        else if (f === "dog")
            S.dog = on;
        else if (f === "other")
            S.other = on;
        else if (f === "share")
            S.share = on;
        else if (f === "next")
            S.next = v;
        else if (f === "what")
            S.what = v;
        else if (f === "said")
            S.said = v;
        else if (f === "way")
            S.way = v;
        else if (f === "day")
            S.day = v;
        else if (f === "hour")
            S.hour = n;
        else if (f === "closes")
            S.closes = n;
        else if (f === "city")
            S.city = v;
        else if (f === "flight")
            S.flight = v;
    }
    take(way) { const S = this.S, x = this.C.ask(this.ask(), { customer: this.h.me, key: `${this.h.me}-${this.h.now()}-${++this.n}` }); if (!x.ok) {
        S.why = x.why;
        return null;
    } const r = this.C.rides.get(x.id), due = this.C.useCredit(r.id); this.pays.set(r.id, { way, paid: 0, ref: "", until: this.h.now() + 600, fee: 0 }); S.id = r.id; S.at = "trip"; if (way !== "online" || due === 0) {
        this.C.match();
        this.made.push(r.id);
        return null;
    } return { do: "pay", order: r.id, amount: due }; }
    act(a) {
        const S = this.S, i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), was = S.did;
        S.why = "";
        S.did = "";
        if (k === "start") {
            this.S = { ...tpStart(v), day: S.day };
            this.fill();
            return null;
        }
        if (k === "back") {
            if (S.at === "search")
                return { do: "home" };
            const old = S.at;
            S.open = "";
            if (old === "trip")
                return { do: "mine" };
            S.at = "search";
            return null;
        }
        if (k === "there") {
            S.to = v === S.from ? S.to : v;
            if (v === S.from)
                S.why = "no_way";
            return null;
        }
        if (k === "mean") {
            S.flight = this.flights.find((f) => f.no.replace(/\s/g, "") === v)?.no ?? S.flight;
            return null;
        }
        if (k === "offer") {
            if (S.svc === "local")
                S.kind = v;
            S.at = "offer";
            return null;
        }
        if (k === "trip") {
            const [svc, id] = v.split(":");
            S.svc = svc;
            S.id = id;
            S.at = "trip";
            S.open = "";
            return null;
        }
        if (k === "open") {
            S.open = v;
            S.fact = "";
            S.did = v ? "" : was;
            return null;
        }
        if (!this.h.online())
            return null;
        if (k === "cash")
            return this.take("cash");
        if (k === "company")
            return this.firmPays() ? this.take("company") : null;
        if (k === "shuttle") {
            const s = this.ownBus(), x = this.asked();
            if (!s?.free || "why" in x) {
                S.why = "full";
                return null;
            }
            const b = this.T.book({ guest: this.h.me, from: x.from, to: x.to, at: x.at, price: 0, people: S.people, bags: 0, car: s.car, paid: true });
            if (!b.ok) {
                S.why = b.missing ?? b.why;
                return null;
            }
            const closes = bkAt(S.day, S.closes * 60, this.h.zone());
            for (let i = 0; i < S.people; i++)
                this.shuttle.push({ who: `${b.id}-${i}`, closes, asked: this.h.now() });
            this.pays.set(b.id, { way: "online", paid: 0, ref: "", until: 0, fee: 0 });
            this.made.push(b.id);
            S.id = b.id;
            S.at = "trip";
            return null;
        }
        if (k === "empty") {
            const e = this.emptyOne(), x = this.asked();
            if (!e || "why" in x) {
                S.why = "full";
                return null;
            }
            const b = this.T.book({ guest: this.h.me, from: x.from, to: x.to, at: e.from_t, price: e.price, people: S.people, bags: S.bags, needs: this.needs(), car: e.car, paid: false });
            if (!b.ok) {
                S.why = b.missing ?? b.why;
                return null;
            }
            this.pays.set(b.id, { way: "online", paid: 0, ref: "", until: 0, fee: 0 });
            S.id = b.id;
            S.at = "trip";
            return { do: "pay", order: b.id, amount: e.price };
        }
        if (k === "pay" && S.svc === "local")
            return this.take("online");
        if (k === "pay") {
            const x = this.asked();
            if ("why" in x) {
                S.why = x.why;
                return null;
            }
            const b = this.T.book({ guest: this.h.me, from: x.from, to: x.to, at: x.at, price: x.price, people: S.people, bags: S.bags, needs: this.needs(), flight: S.way === "out" ? S.flight.trim().toUpperCase() : null, step_price: this.step(), ...(x.from === "border" || x.to === "border" ? { car: x.car } : {}), paid: false });
            if (!b.ok) {
                S.why = b.missing ?? b.why;
                return null;
            }
            this.pays.set(b.id, { way: "online", paid: 0, ref: "", until: 0, fee: 0 });
            S.id = b.id;
            S.at = "trip";
            return { do: "pay", order: b.id, amount: x.price };
        }
        const pay = this.pays.get(S.id), r = S.svc === "local" ? this.mineRide() : null, t = S.svc === "transfer" ? this.mineTrip() : null;
        if (!pay)
            return null;
        if (k === "rest")
            return { do: "pay", order: S.id, amount: Math.max(0, (r ? r.price.total - r.credit : t.price) - pay.paid) };
        if (k === "cancel") {
            const x = r ? this.C.cancel(r.id, this.h.me) : this.T.cancel(S.id, this.h.me);
            S.open = "";
            if (!x.ok) {
                S.why = x.why;
                return null;
            }
            this.shuttle = this.shuttle.filter((y) => !y.who.startsWith(`${S.id}-`));
            pay.fee = Math.min(x.fee ?? 0, pay.way === "cash" ? Infinity : pay.paid);
            return pay.paid > pay.fee ? { do: "back", order: S.id, amount: pay.paid - pay.fee } : null;
        }
        if (k === "yes" || k === "no") {
            const y = k === "yes", x = r ? this.C.agree(r.id, this.h.me, y) : this.T.agree(S.id, this.h.me, y);
            if (!x.ok)
                S.why = x.why;
            else if (t && !y && pay.paid)
                return { do: "back", order: t.id, amount: pay.paid };
            return null;
        }
        if (r) {
            if (k === "price" || k === "stop") {
                if (pay.way === "company" || r.ask.shared)
                    return null;
                const x = this.C.change(r.id, k === "stop" ? { stops: [S.next] } : { to: S.next });
                if (!x.ok)
                    S.why = x.why;
                S.open = "";
            }
            else if (k === "share") {
                this.C.watch(r.id, `${this.h.me}-family`, this.h.me);
                this.family.add(r.id);
            }
            else if (k === "quiet") {
                const x = this.C.quietHelp(r.id, this.h.me, () => "");
                if (x.ok)
                    S.did = this.t("bc_x_quiet_done");
            }
            else if (k === "bring") {
                const b = this.back(r);
                S.open = "";
                S.did = this.t("bc_x_bring_soon", { time: this.clock(this.h.now() + b.s) });
            }
            else if (k === "say") {
                const x = CabCare.facts(r, [{ by: this.h.me, says: S.said }], r.price.m), y = x.known[0];
                S.fact = !y ? this.t("bc_x_person") : S.said === "came_late" ? this.t("bc_x_f_late", { n: this.k.num(y.seen) }) : this.t(y.true_ ? "bc_x_person" : "bc_x_f_way");
            }
            return null;
        }
        if (t && k === "passport") {
            const l = [...this.T.cars.values()].map((c) => ({ who: c.id, s: this.C.way(c.at, "airport")?.s ?? Infinity })), x = xfPassport(l, this.h.now(), this.h.now() + 5400);
            S.did = x ? this.t("bc_x_bring_soon", { time: this.clock(x.at) }) : this.t("bc_x_person");
        }
        return null;
    }
    /** The provider's answer: only then a driver is sent, or the transfer stands. */
    paid(id, amount, ref) { const p = this.pays.get(id); if (!p || p.ref === ref)
        return false; const t = this.T.trips.get(id); if (t && !t.paid && !this.T.paid(id).ok) {
        p.ref = ref;
        p.paid = amount;
        return false;
    } p.ref = ref; p.paid += amount; if (!t)
        this.C.match(); return true; }
    refunded(id) { const p = this.pays.get(id); if (p) {
        p.paid = p.fee;
    } }
    /** Booked with nothing to pay; the page writes these down. */
    made = [];
    /** The car of a transfer cannot go on: another one that is still in time, or a person calls the guest. */
    breaks(id, where, closes) { const x = this.T.broken(id, where, closes, () => null); this.broke.set(id, x.how === "car" ? { car: x.car, at: x.at_airport } : null); }
    // ---- the business's side in this sample
    town() {
        const spots = [["market", "Nova Market", 0, 0, ["Nova market", "marché Nova", "soko Nova", "isoko Nova"]], ["hotel", "Sola Hotel", 3, 2, ["Sola hotel", "hôtel Sola"]], ["hospital", "Lumo Hospital", 5, 1, ["Lumo hospital", "hôpital Lumo", "hospitali Lumo"]], ["station", "Kigo Station", 1, 4, ["Kigo station", "gare Kigo"]], ["school", "Mira School", 2, 5, ["Mira school", "école Mira", "shule Mira"]], ["lake", "Bay of Reeds", 9, 3, ["reeds bay", "lake"]], ["airport", "Kigo Airport", 12, 6, ["airport", "aéroport", "uwanja wa ndege"]], ["airport2", "Mount Airport", 34, 9, ["mount airport"]], ["border", "Border Town", 16, 2, ["border", "mpaka"]]];
        for (const [id, name, x, y, words] of spots)
            this.places.set(id, { name, x, y, words });
        const L = this.C, z = this.h.zone();
        for (const [name, plate, kind, at, seats, needs, helmets] of [["Ama", "RAC 210 A", "taxi", "station", 4, ["child_seat"], 0], ["Jean", "RAC 214 C", "taxi", "hospital", 4, [], 0], ["Musa", "RAD 220 M", "moto", "market", 1, [], 1], ["Lea", "RAC 230 W", "wheelchair", "hotel", 4, ["ramp", "child_seat"], 0], ["Eric", "RAC 240 B", "minibus", "school", 14, [], 0]]) {
            const id = L.addDriver({ id: name.toLowerCase(), name, plate, kind, at, seats, needs: [...needs], helmets, free_at: this.h.now(), idle_since: this.h.now() });
            for (const p of CABS.papers)
                L.paper(id, p, "ok");
            L.looked(id, this.h.by, true);
            L.face(id, true, z);
        }
        this.T.addCar({ id: "RAC 301 T", driver: "Grace", at: "airport", seats: 4, bags: 4, has: ["child_seat"] });
        this.T.addCar({ id: "RAC 302 T", driver: "Paul", at: "market", seats: 7, bags: 8, has: ["child_seat", "ramp"], papers: { driver: [...CABS.transfer.border_papers.driver], car: [...CABS.transfer.border_papers.car] } });
        this.T.addCar({ id: "RAC 310 S", driver: "Iris", at: "hotel", seats: 8, bags: 12, own: true });
        this.company = { after: 1200, before: 360, work: "hospital", home: new Map([[this.h.me, "hotel"]]) };
        const g = bkAt(bkDay(bkDate(this.h.now(), z), 1), 810, z);
        this.T.trips.set("other", { id: "other", guest: "other", people: 5, bags: 4, needs: [], from: "hotel", to: "airport", flight: null, at: g, price: 0, car: "RAC 302 T", code: "", state: "planned", free_min: 0, step_price: 0, asks: null, paid: true, until: 0 });
        this.flights = [{ no: "LK 412", from: "Nairobi", minute: 855 }, { no: "LK 472", from: "Lagos", minute: 860 }, { no: "LK 90", from: "Accra", minute: 20 }];
    }
}
/** Opened once the later part has arrived. */
export const cabOpen = (h) => new CabPart(h);
