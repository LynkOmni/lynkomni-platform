import { bkAt, bkDate, bkDay } from "./booklive.js";
import { noticeHtml } from "./errorbox.js";
import { menuOrder } from "./navigation.js";
export class MpPart {
    h;
    svcs;
    orders = new Map();
    n = 0;
    constructor(h, svcs) {
        this.h = h;
        this.svcs = svcs;
    }
    get k() { return this.h.look(); }
    t = (w, v) => this.k.t(w, v);
    e = (s) => this.k.esc(s);
    money(n) { return this.k.money(n, this.h.currency()); }
    num(n) { return this.k.num(n); }
    clock(s) { return new Intl.DateTimeFormat(this.k.locale, { hour: "2-digit", minute: "2-digit", timeZone: this.h.zone() }).format(s * 1000); }
    date(d) { return new Intl.DateTimeFormat(this.k.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
    when(s) { return `${this.date(bkDate(s, this.h.zone()))}, ${this.clock(s)}`; }
    today() { return bkDate(this.h.now(), this.h.zone()); }
    on(days, minute) { return bkAt(bkDay(this.today(), days), minute, this.h.zone()); }
    btn(act, word, kind = "secondary", net = true) { const off = net && !this.h.online(); return `<button type="button" class="${kind}" data-act="mp:${this.e(act)}"${off ? ` disabled data-why="${this.e(this.t("bc_offline"))}"` : net ? " data-wait" : ""}>${this.e(word)}</button>`; }
    acts(...b) { const l = b.filter(Boolean); return l.length ? `<div class="bc-acts">${l.join("")}</div>` : ""; }
    head(word) { return `<div class="bc-head"><button type="button" class="bc-back" data-act="mp:back" aria-label="${this.e(this.t("back"))}">${this.k.icon("ui-arrow-left")}</button><h1>${this.e(word)}</h1></div>`; }
    pick(id, label, value, list, order = "time_size") { const l = order === "alpha" ? menuOrder(list.map(([i, w]) => ({ id: i, label: w })), this.k.lang).map((x) => [x.id, x.label]) : list; return `<label class="bc-f" for="mp${id}"><span>${this.e(label)}</span><select id="mp${id}" data-in="mp:${id}"${order === "alpha" ? ' data-order="alpha"' : ` data-order="fixed" data-why="${order}"`}>${l.map(([v, w]) => `<option value="${this.e(v)}"${v === value ? " selected" : ""}>${this.e(w)}</option>`).join("")}</select></label>`; }
    count(id, label, value, most, from = 0) { return this.pick(id, label, String(value), Array.from({ length: most - from + 1 }, (_, i) => [String(i + from), this.num(i + from)])); }
    tick(id, on, word) { return `<label><input type="checkbox" data-in="mp:${this.e(id)}"${on ? " checked" : ""}><span>${this.e(word)}</span></label>`; }
    ticks(...l) { return `<div class="bc-needs">${l.join("")}</div>`; }
    form(...l) { return `<div class="bc-form"><div class="bc-grid">${l.join("")}</div></div>`; }
    facts(l) { return `<ul class="bc-has">${l.map((f) => `<li>${this.k.icon("ui-check")}<span>${this.e(f)}</span></li>`).join("")}</ul>`; }
    info(text, level = "info", more = {}) { return noticeHtml(this.t, { level, text, ...more }); }
    sub(text) { return `<p class="bc-sub">${this.e(text)}</p>`; }
    h2(text) { return `<h2 class="bc-g">${this.e(text)}</h2>`; }
    big(text) { return `<p class="bc-big" data-names="off">${this.e(text)}</p>`; }
    box(title, body, acts) { return `<section class="bc-ask">${this.h2(title)}${body}<div class="bc-acts">${acts}${this.btn("open:", this.t(acts ? "bc_not_now" : "close"), "secondary", false)}</div></section>`; }
    say() { return `${this.S.did ? this.info(this.S.did, "success") : ""}${this.S.why ? this.info(this.t(this.S.why), "warning") : ""}`; }
    sums(l, total) { return `<dl class="bc-sums">${l.map(([w, b]) => `<div><dt>${this.e(w)}</dt><dd>${this.e(b)}</dd></div>`).join("")}<div class="bc-total"><dt>${this.e(this.t("bc_full_price"))}</dt><dd>${this.e(this.money(total))}</dd></div></dl>`; }
    row(act, icon, name, lines, price = "", why = "") { return `<li class="bc-row"><button type="button" class="bc-open" data-act="mp:${this.e(act)}"${why ? ` disabled data-why="${this.e(why)}"` : ""}><span class="bc-ic">${this.k.icon(icon)}</span><span class="bc-txt"><strong data-names="off">${this.e(name)}</strong>${lines.map((l) => `<span class="bc-sub">${this.e(l)}</span>`).join("")}</span>${price ? `<span class="bc-price"><strong>${this.e(price)}</strong></span>` : ""}</button></li>`; }
    list(rows, why = "time_size") { return rows.length ? `<ul class="bc-list" data-order="fixed" data-why="${why}">${rows.join("")}</ul>` : this.info(this.t("bc_none"), "info", { how: this.t("bc_none_how") }); }
    /** A ticket: its name, its state in words, its time and its codes. */
    card(o, lines = [], state = "") { const off = o.state === "cancelled"; return `<article class="bc-tkt"><header><strong data-names="off">${this.e(o.title)}</strong><span class="bc-chip bc-${off ? "cancelled" : "confirmed"}">${this.e(this.t(state || (off ? "bo_s_cancelled" : "bo_s_confirmed")))}</span></header><p class="bc-big">${this.e(this.when(o.at))}</p>${o.what ? `<p data-names="off">${this.e(o.what)}</p>` : ""}${lines.map((l) => this.sub(l)).join("")}${off ? "" : o.codes.map((c) => `${o.codes.length > 1 || c.name ? this.sub(c.name) : ""}<p class="bc-code" dir="ltr">${this.e(c.code)}</p>`).join("")}</article>`; }
    paidLine(o) { return o.back ? this.info(this.t(o.back_done ? "bc_back_done" : "bc_back_waits", { amount: this.money(o.back) }), o.back_done ? "success" : "info") : o.paid ? this.sub(this.t("bc_paid", { amount: this.money(o.paid) })) : ""; }
    heldLine(o) { return this.info(this.t("bc_held", { n: this.num(Math.max(1, Math.ceil((o.until - this.h.now()) / 60))) })); }
    make(x) { const o = { id: `${x.svc}-${this.h.now()}-${++this.n}`, what: "", paid: 0, back: 0, back_done: false, until: this.h.now() + 600, codes: [], state: "held", ...x }; this.orders.set(o.id, o); return o; }
    giveBack(o, n) { const back = Math.min(o.paid - o.back, n); o.state = "cancelled"; if (back <= 0)
        return null; o.back = back; return { do: "back", order: o.id, amount: back }; }
    /** The payment provider's answer, once. False: the hold was over, and the money goes back. */
    paid(id, amount, ref) { const o = this.orders.get(id); if (!o || o.paid || !this.booked(o, amount, ref))
        return false; o.paid = amount; o.state = "booked"; return true; }
    refunded(id) { const o = this.orders.get(id); if (o)
        o.back_done = true; }
    /** What goes back at once after a payment. */
    owing(_id) { return 0; }
    /** Steps that wait for somebody else, whom the sandbox plays a little later. */
    waits = [];
    later(_act, _id) { return null; }
    /** Booked without paying online now; the page writes these down. */
    made = [];
    free(o) { if (this.booked(o, 0, "")) {
        o.state = "booked";
        this.made.push(o.id);
    } }
    choice(text, more, back = true) { return `<section class="bc-ask">${this.info(text, "warning")}${this.acts(more, back ? this.btn("choose:money", this.t("bc_l_back")) : "")}</section>`; }
    chips(act, label, l, on) { return `<fieldset class="bc-times" data-order="fixed" data-why="time_size"><legend>${this.e(label)}</legend>${l.map(([v, w, sub]) => `<button type="button" class="bc-time" aria-pressed="${v === on}" data-act="mp:${this.e(act)}:${this.e(v)}">${this.e(w)}${sub ? `<span class="bc-sub">${this.e(sub)}</span>` : ""}</button>`).join("")}</fieldset>`; }
    days(id, value, n = 7, from = 0) { return this.pick(id, this.t("bc_day"), value, Array.from({ length: n }, (_, i) => { const d = bkDay(this.today(), i + from); return [d, this.date(d)]; })); }
    at(day, minute) { return bkAt(day, minute, this.h.zone()); }
    askCancel(o, back) { return this.box(this.t("bc_cancel"), this.info(this.t(back || !o.paid ? "bc_cancel_nothing" : "bc_too_late"), "info", back ? { how: this.t("bc_cancel_free", { amount: this.money(back) }) } : {}), this.btn("cancel", this.t("bo_cancel_booking"), "primary")); }
    coming() { return [...this.orders.values()].filter((o) => o.state === "booked"); }
}
/** The parts together: one place that knows which service is open. */
export class MoreHub {
    parts;
    h;
    now = "";
    constructor(parts, h) {
        this.parts = parts;
        this.h = h;
    }
    has(svc) { return this.parts.some((p) => p.svcs.includes(svc)); }
    part(svc = this.now) { return this.parts.find((p) => p.svcs.includes(svc)) ?? this.parts[0]; }
    start(svc, day = "") { this.now = svc; this.part().start(svc, day); }
    of(order) { return this.parts.find((p) => p.orders.has(order)) ?? null; }
    order(id) { return this.of(id)?.orders.get(id) ?? null; }
    act(a) { if (a.startsWith("order:")) {
        const id = a.slice(6), o = this.order(id);
        if (!o)
            return { do: "home" };
        this.now = o.svc;
        const S = this.part().S;
        S.at = "order";
        S.id = id;
        S.open = "";
        S.why = "";
        S.did = "";
        return null;
    } const r = this.part().act(a); if (r?.do === "open" && this.has(r.svc)) {
        this.start(r.svc);
        return null;
    } return r; }
    input(f, v, on = false) { this.part().input(f, v, on); }
    /** A typed sentence with several services in it opens as one order. */
    read(text) { const p = this.part("mix"); if (!("read" in p) || !p.read(text))
        return false; this.now = "mix"; return true; }
    /** A suggested trip that was kept is paid as one order. */
    adopt(ids) { const p = this.part("mix"); if (!("adopt" in p) || !p.adopt(ids))
        return false; this.now = "mix"; return true; }
    html() { const L = this.h.look(); return `<div class="bc">${this.h.online() ? "" : noticeHtml(L.t, { level: "info", text: L.t("bc_offline") })}${this.part().html()}</div>`; }
    address() { const S = this.part().S; return `/booking/${this.now}${S.at === "list" ? "" : `?step=${S.at === "order" ? "order" : "offer"}`}`; }
    /** Bookings made since the last look that needed no payment. */
    made() { return this.parts.flatMap((p) => p.made.splice(0).map((i) => p.orders.get(i))); }
    trips() { const L = this.h.look(), l = this.parts.flatMap((p) => p.coming()).sort((a, b) => a.at - b.at); return l.length ? `<section><h2 class="bc-g">${L.esc(L.t("bc_e_mine"))}</h2>${l.map((o) => `<div class="bc-card"><button type="button" class="bc-open" data-act="mp:order:${L.esc(o.id)}"><span class="bc-ic">${L.icon("ui-clock")}</span><span class="bc-txt"><strong data-names="off">${L.esc(o.title)}</strong><span class="bc-sub">${L.esc(L.t(`bc_s_${o.svc}`))}</span></span><span class="bc-go">${L.icon("ui-chevron-right")}</span></button></div>`).join("")}</section>` : ""; }
}
