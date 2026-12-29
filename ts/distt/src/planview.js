import { noticeHtml } from "./errorbox.js";
import { LAYOUTS } from "./layouts.generated.js";
import { poRead } from "./planorder.js";
import { pfFilm } from "./planfilm.js";
import { keepValue, keptValue } from "./storage.js";
import { PL_KINDS, PL_SIZE, plKind, plObject, plPut, plQuestion, plStart, plTidy } from "./placekinds.js";
import { PlacePlan, ppAround, ppTable } from "./placeplan.js";
import { PD_THINGS, pdBox, pdColour, pdIcon, pdInner, pdKey, pdMini, pdName, pdSvg } from "./plandraw.js";
import { PlanPick, pkKeys } from "./planpick.js";
import { PlanMore } from "./planmore.js";
import { PlanBoth } from "./planboth.js";
import { PlanMine } from "./planmine.js";
import { EN_DESIGNS, PlanEarn } from "./planearn.js";
import { LAYOUT_MONEY } from "./layoutmoney.generated.js";
import { PlanGet } from "./planget.js";
import { PlanNeed, ndName } from "./planneed.js";
import { LayoutCloud, lcBox } from "./layoutcloud.js";
import { OrderCloud } from "./ordercloud.js";
import { PlanWalk } from "./planwalk.js";
import { soBring, soOrder, soPaid, soStep } from "./seatorder.js";
const PV_TIPS = 7, PV_SWATCHES = LAYOUTS.colours.length, PV_MARKS = ["wheelchair", "companion", "sofa", "poor", "women", "kept", "walk", "closed", "gone", ""], PV_TICKS = ["sofa", "balc", "stand", "side", "dance", "cake", "music", "food", "play", "ter", "bar", "deck"];
/** Why the cloud did not take a step of an order. */
const PV_NO = { offline: "pp_o_offline", not_allowed: "lu_not_allowed", few: "sy_few", taken: "sy_few", cannot: "sy_few", soon: "pp_o_none", off: "pp_o_none", days: "sy_w_days", late: "sy_w_late", number: "bo_why_number", people: "bo_why_number", notice: "pp_o_read" };
const PLN_WHY = { ok: "", locked: "pp_w_locked", sold: "pp_w_sold", number: "bo_why_number", none: "pp_w_none", full: "pp_w_full", fixed: "pp_w_fixed" };
const PV_MARK_WORD = { wheelchair: "pp_m_wheel", sofa: "pp_sofa", walk: "pp_walkway", kept: "pp_m_kept", companion: "pp_m_companion", poor: "pp_m_poor", women: "pp_m_women", closed: "pp_m_closed", gone: "pp_m_gone", "": "pp_m_normal" };
/** The words of the kinds, their templates and their questions, for the pages that carry only the words they name. */
export const PV_WORDS = ["pp_r_cinema", "pp_r_concert", "pp_r_theatre", "pp_r_wedding", "pp_r_birthday", "pp_r_conference", "pp_r_restaurant", "pp_r_stadium", "pp_r_exam", "pp_r_bus", "pp_r_boat", "pp_r_flight", "pp_r_office", "pp_r_ward", "pp_r_market", "pp_r_parking", "pp_r_empty"];
const pvInt = (s) => (/^\d{1,6}$/.test((s ?? "").trim()) ? Number(s) : NaN), pvList = (s) => s.split(/[,;،、，；፣\s]+/).filter(Boolean).map(pvInt);
/** Digits of any script as the usual ones. */
const pvDigits = (s) => s.replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef]/g, (c) => String(c.charCodeAt(0) - (c < "\u06f0" ? 0x660 : c < "\u0900" ? 0x6f0 : c < "\u0980" ? 0x966 : 0x9e6)));
/** LynkOmni's own prices are fixed in US dollars (services/billing.py PRICE_CURRENCY). */
const PV_PRICED_IN = "USD";
let pvCount = 0;
export class PlanView {
    h;
    /** Two layouts on one page never hear each other's hands. */
    me = `pp${++pvCount}`;
    P;
    tab = "build";
    on = new Set();
    many = false;
    zoom = 100;
    note = null;
    /** Where the person is: the kind, the template, the details, the finished layout, and then changing it. */
    step = 1;
    ask = { kind: "wedding", a: {}, name: "", text: {} };
    had = false;
    /** The person's own layouts, which come first among the templates. */
    mine = [];
    words = "";
    /** How long each saved layout stays, and No Deletion. */
    N;
    /** What it needs, a budget, and the family who chooses. */
    Q;
    /** One order with several sellers. */
    G;
    /** What a business may earn with this layout. */
    W;
    marking = null;
    more = false;
    menu = true;
    renaming = false;
    tip = 0;
    film = 0;
    beside = 0;
    tall = false;
    picked = "";
    found = "";
    typed = "";
    finding = "";
    pull = null;
    skip = false;
    last = { id: "", t: 0 };
    scroll = { x: 0, y: 0 };
    pinch = null;
    away = null;
    to = null;
    wide = 340;
    /** Floors, photo, guests' answers, papers, the day itself. */
    M;
    before = "";
    cash = 0;
    sampled = null;
    constructor(h, plan) {
        this.h = h;
        this.P = plan ?? this.fresh();
        if (plan) {
            this.step = 5;
            this.had = true;
        }
        this.M = new PlanMore({ t: this.t, e: this.e, n: this.n, money: h.money, lang: h.lang, act: h.act, btn: (a, w, c, m) => this.btn(a, w, c, m), raw: (a, x, c, m) => this.raw(a, x, c, m), field: (k, w, v, eg, m) => this.field(k, w, v, eg, m), select: (k, w, l, v) => this.select(k, w, l, v), P: () => this.P, taken: () => this.gone(), said: (x, g) => this.said(x, g), tell: (level, text) => { this.note = { level, text }; }, draw: () => this.redraw(), bring: () => this.bring(), arrows: (to) => this.arrows(to), draft: (d) => this.drafted(d) });
        this.Q = new PlanNeed({ orders: () => this.O, t: this.t, e: this.e, n: this.n, now: h.now, lang: h.lang, act: h.act, money: h.money, minor: h.minor, btn: (a, w, c, m) => this.btn(a, w, c, m), raw: (a, x, c, m) => this.raw(a, x, c, m), field: (k, w, v, eg, m, l) => this.field(k, w, v, eg, m, l), select: (k, w, l, v) => this.select(k, w, l, v), P: () => this.P, mine: () => this.mine, kinds: () => this.kinds(), table: (n) => this.t("pp_table_n", { name: this.n(n) }), price: (x) => h.price?.(x), sample: () => h.sample?.() != null, tell: (level, text) => { this.note = { level, text }; }, work: (P) => { this.work(P); this.step = 4; }, plan: (b) => PlacePlan.from(b, h.now, (n) => this.t("pp_table_n", { name: this.n(n) })) });
        const money = { t: this.t, e: this.e, n: this.n, now: h.now, lang: h.lang, act: h.act, money: h.money, btn: (a, w, c, m) => this.btn(a, w, c, m), raw: (a, x, c, m) => this.raw(a, x, c, m), field: (k, w, v, eg, m, l) => this.field(k, w, v, eg, m, l), select: (k, w, l, v) => this.select(k, w, l, v), P: () => this.P, name: (x) => ndName(this.t, this.n, x), price: (x) => h.price?.(x), unit: () => h.sample?.() ?? null, tier: () => h.tier?.() ?? "free", online: () => h.online?.() ?? true, tell: (level, text) => { this.note = { level, text }; }, kept: (day) => { const m = this.mine.find((x) => x.name === this.P.name); if (m)
                m.booked = (day + 1) * 86400; }, orders: () => this.O, layout: () => this.mine.find((x) => x.name === this.P.name)?.id };
        this.G = new PlanGet(money);
        this.W = new PlanEarn({ ...money, minor: h.minor, off: () => this.G.off });
        this.N = new PlanMine({ places: () => h.places?.() ?? [], t: this.t, e: this.e, n: this.n, now: h.now, lang: h.lang, act: h.act, btn: (a, w, c, m) => this.btn(a, w, c, m), raw: (a, x, c, m) => this.raw(a, x, c, m), field: (k, w, v, eg, m) => this.field(k, w, v, eg, m), select: (k, w, l, v) => this.select(k, w, l, v), mine: () => this.mine, tier: () => h.tier?.() ?? "free", usd: h.usd ?? ((c) => new Intl.NumberFormat(h.lang(), { style: "currency", currency: LAYOUT_MONEY.rates.currency, ...(c % 100 ? {} : { maximumFractionDigits: 0 }) }).format(c / 100)), sample: () => h.sample?.() != null, tell: (level, text) => { this.note = { level, text }; }, cloud: () => this.C, again: () => this.redraw() });
        if (h.cloud) {
            this.C = new LayoutCloud(h.cloud.call, { now: h.now, after: () => this.redraw(), refused: (w, name) => { const x = w === "not_allowed" ? this.t("lu_not_allowed") : this.N.why(w); this.note = { level: "warning", text: `${name ? `${name}: ` : ""}${this.t("acl_t_refused")}${x ? `. ${x}` : ""}` }; }, ...lcBox(h.cloud.who) });
            this.O = new OrderCloud(h.cloud.call, { cur: () => h.currency?.() ?? LAYOUT_MONEY.rates.currency, after: () => this.redraw(), refused: (w) => { this.note = { level: "warning", text: this.t(PV_NO[w] ?? "sd_why_state") }; } });
            this.mine = this.C.mine;
            this.N.gone = this.C.gone;
            void this.C.load().then(() => this.C.flush());
        }
    }
    /** What the cloud holds of this business; null on a sample. */
    C = null;
    /** Its order with several sellers. */
    O = null;
    t = (k, v) => this.h.t(k, v);
    e = (s) => this.h.esc(s);
    n = (x) => this.h.num(x);
    fresh() { return new PlacePlan(this.h.now, (n) => this.t("pp_table_n", { name: this.n(n) })); }
    get sample() { const u = this.h.sample?.() ?? null; return u === null ? null : { unit: u }; }
    get unit_word() { const u = plKind(this.P.kind).unit; return u === "seat" ? "" : `_${u}`; }
    /** The one part that is chosen. */
    one() { return this.on.size === 1 && !this.many ? this.P.part([...this.on][0]) : undefined; }
    btn(act, word, cls = "secondary", more = "") { return this.raw(act, this.t(word), cls, more); }
    raw(act, text, cls = "secondary", more = "") { return `<button type="button" class="${cls}" data-act="${this.h.act}:${this.e(act)}"${more}>${this.e(text)}</button>`; }
    off(yes) { return yes ? "" : ` disabled data-why="${this.e(this.t("pp_w_nothing"))}"`; }
    /** A field that is kept as soon as it is left. */
    field(k, word, v, eg = "", more = ' inputmode="numeric"', label = this.t(word)) { return `<label class="of-field" for="pv_${k}"><span>${this.e(label)}</span><input id="pv_${k}" data-pv-set="${k}" autocomplete="off" value="${this.e(v)}" placeholder="${this.e(this.t("of_grid_eg", { x: eg || v || "1" }))}"${more}></label>`; }
    select(k, word, l, v, set = "set") { return `<label class="of-field" for="pv_${k}"><span>${this.e(this.t(word))}</span><select id="pv_${k}" data-pv-${set}="${k}" data-order="fixed" data-why="most_used">${l.map(([a, b]) => `<option value="${this.e(a)}"${a === v ? " selected" : ""}>${this.e(b)}</option>`).join("")}</select></label>`; }
    tick(k, word, on, set = "set") { return `<label class="pp-tick" for="pv_${k}"><input type="checkbox" id="pv_${k}" data-pv-${set}="${k}"${on ? " checked" : ""}><span>${this.e(this.t(word))}</span></label>`; }
    said(r, good = "") { this.note = r === "ok" ? (good ? { level: "success", text: good } : null) : { level: "warning", text: this.t(PLN_WHY[r]) }; return r === "ok"; }
    /** What a part is called when it has no name of its own. */
    label(p) { return pdName(this.P, p, this.t); }
    // ---- the page
    shown = null;
    /** The layout as somebody sees it who walks in it. */
    K = new PlanWalk(() => this.P);
    walkHtml() {
        if (!this.P.places().length)
            return "";
        const K = this.K, card = (x) => `<section class="of-form pp-wide pp-walk"><h2>${this.e(this.t("pp_wk_h"))}</h2><p class="note">${this.e(this.t("pp_wk_how"))}</p>${x}</section>`;
        if (!K.open)
            return card(`<div class="acl-acts">${this.btn("walk:go", "pp_wk_h", "primary")}</div>`);
        const b = K.before(this.t), said = b ? this.t("pp_wk_near", { what: b.name, n: this.n(b.m) }) : "";
        return card(`${K.html(said || this.t("pp_wk_h"), this.e)}<p class="note" role="status">${this.e(K.stopped ? this.t("pp_wk_stop") : said)}</p><div class="pp-steps" data-order="fixed" data-why="steps">${["left", "fwd", "right", "back"].map((k) => this.btn(`walk:${k}`, `pp_wk_${k}`)).join("")}</div><div class="acl-acts">${this.btn("walk:end", "gr_close")}</div>`);
    }
    /** What was read out of a drawing, as a layout nobody has confirmed. */
    drafted(d) {
        if (!d) {
            this.note = { level: "warning", text: this.t("pp_rd_none") };
            return;
        }
        const P = this.fresh(), was = this.P;
        if (d.stage)
            P.add("thing", d.stage.x, d.stage.y, { what: "stage", w: Math.max(60, d.stage.w), h: Math.max(30, d.stage.h) });
        for (const x of d.tables.slice(0, 400))
            P.add("table", x.x, x.y, { shape: x.round ? "round" : "long", chairs: Math.min(LAYOUTS.limits.chairs, x.chairs || (d.chairs ? 2 : 8)) });
        for (const r of d.rows)
            P.add("rows", r.x, r.y, { seats: r.seats.slice(0, LAYOUTS.limits.rows).map((n) => Math.min(n, 200)) });
        P.b.kind = was.kind;
        P.title_all(was.name || this.t("pp_mine"));
        const under = this.M.under;
        this.work(P);
        this.M.under = under && { ...under, size: 100, at: d.sheet };
        this.step = 5;
        this.note = { level: "success", text: this.t("pp_rd_ok", { a: this.n(d.tables.length), b: this.n(P.places().length) }) };
    }
    /** Food and drinks to a place: on a sample a few of the seats that are taken have ordered; on a real page the cloud's own list for where this layout is used. */
    food = null;
    brought = null;
    took(r) { if (!r)
        return; this.brought = r["bring"]; for (const x of (r["sales"] ?? []))
        this.h.sold?.(x); }
    bring() {
        const word = { popcorn: "pp_f_snack", water: "hm_o_water" }, name = (k) => (word[k] ? this.t(word[k]) : k), O = this.O, at = this.h.where?.() ?? null;
        if (this.P.priv)
            return null;
        if (O) {
            if (!at)
                return null;
            if (!this.brought && this.h.online?.() !== false) {
                this.brought = [];
                void O.say("bring", { ...at }).then((r) => { this.took(r); this.redraw(); });
            }
            return { list: this.brought ?? [], name, step: (id, to) => { void O.say("bring_step", { ...at, id, to }).then((r) => { this.took(r); this.redraw(); }); } };
        }
        const u = this.sample?.unit;
        if (!u || plKind(this.P.kind).staff)
            return null;
        const menu = { popcorn: { price: 3 * u, left: 99 }, water: { price: u, left: 99 } };
        if (!this.food) {
            const names = this.P.names(), now = this.h.now();
            this.food = [...this.gone()].map((i) => names.get(i) ?? "").filter(Boolean).slice(0, 3).map((p, i) => soOrder(`s${i}`, `s${i}`, p, i === 1 ? { water: 2 } : { popcorn: 1, water: 1 }, menu, i === 2 ? "cash" : "online", now + i, now + 7200)[0]).map((o) => (o.pay === "online" ? soPaid(o, o.total) : o));
        }
        return { list: soBring(this.food), name, step: (id, to) => { this.food = this.food.map((o) => (o.id === id ? soStep(o, to, menu)[0] : o)); } };
    }
    /** What a customer sees, on the same layout; nothing here is sold. A sample has a few places taken. */
    see() { return (this.shown ??= new PlanPick({ t: this.t, esc: this.h.esc, num: this.h.num, money: this.h.money, act: `${this.h.act}:see` }, this.P, this.gone())); }
    /** Who has a place: what is sold, or on a sample a few of them, the same ones for the customer's view and for the day. */
    gone() { if (!this.sample)
        return this.P.sold; if (this.sampled)
        return this.sampled; const taken = new Set(this.P.sold); for (const x of this.P.places()) {
        const p = this.P.part(x.part), w = p.kind === "table" && p.whole ? p.id : x.id;
        let q = 7;
        for (const c of w)
            q = (q * 31 + c.charCodeAt(0)) % 9973;
        if (x.mark !== "closed" && ((q * 7919) % 9973) / 9973 < (p.kind === "table" && p.whole ? 0.25 : x.mark === "wheelchair" || x.mark === "companion" ? 0 : 0.2))
            taken.add(x.id);
    } return (this.sampled = taken); }
    html() {
        if (typeof requestAnimationFrame !== "undefined")
            requestAnimationFrame(() => this.settle());
        pkKeys();
        if (this.tab === "see" && !this.P.priv)
            this.zoom = this.see().zoom;
        const F = this.P.fixed, laid = this.step > 3, see = this.tab === "see", tabs = ["build", ...(this.P.priv ? ["guests"] : []), ...(plKind(this.P.kind).staff ? [] : ["see"]), ...(plKind(this.P.kind).staff || !this.P.ok ? [] : ["day"])].map((x) => `<button type="button" role="tab" aria-selected="${this.tab === x}" data-act="${this.h.act}:tab:${x}">${this.e(this.t(x === "build" ? "pp_build" : x === "day" ? "pp_day" : x === "guests" ? "pp_guests" : this.P.priv ? "pp_see_guests" : "pp_see"))}</button>`).join("");
        const note = this.note ? `<div class="pp-toast" role="status">${noticeHtml(this.t, { level: this.note.level, text: this.note.text })}</div>` : "", side = see ? (this.P.priv ? this.findHtml() : this.see().side()) + this.walkHtml() : this.tab === "day" ? this.M.dayHtml() : this.tab === "guests" ? `${this.M.guest()}${this.guests()}${this.M.papers()}` : F ? this.fixedHtml() : `${this.details()}${this.looks()}${this.Q.html()}${this.walkHtml()}${this.getHtml()}${this.keptHtml()}`;
        return `<div class="pp${see ? " pp-see" : this.tab === "day" ? " pp-day" : ""}" data-pp-root="${this.me}"><button type="button" hidden data-pp-again data-act="${this.h.act}:drawn"></button><div class="pp-head"><p class="note">${this.e(this.t("pp_intro"))}</p><div class="pp-bar">${this.btn("tip:1", "pp_how")}${this.h.sample && laid && !F && !this.two && this.tab === "build" ? this.btn("trytwo", "pp_b_try") : ""}${laid ? `<div class="pp-tabs" role="tablist">${tabs}</div>` : ""}</div></div>${this.tipHtml()}${this.two?.html() ?? ""}${this.tab === "build" ? this.wizard() : ""}${laid ? `<div class="pp-main"><section class="of-form pp-work${this.tall ? " pp-full" : ""}">${this.bar()}${see || F || this.tab === "day" ? "" : this.tray()}${this.M.floors()}${this.picture()}${this.tab === "build" ? this.quick() : ""}${this.tab === "day" ? this.M.key() : pdKey(this.P, this.look(), this.h.money)}${see || this.tab === "day" ? "" : this.totals()}</section><div class="pp-side">${side}</div></div>` : ""}${note}</div>`;
    }
    /** The films open by themselves once, when the first layout stands there to be changed; afterwards only when asked. */
    firstTime() { if (typeof document === "undefined" || this.tip || this.tab !== "build" || this.step !== 5 || this.P.fixed || this.two || keptValue("lynkomni.layouts.films.v1"))
        return; keepValue("lynkomni.layouts.films.v1", "1"); this.play(1); }
    play(n) { this.tip = n; this.film = Date.now(); }
    tipHtml() { this.firstTime(); return this.tip ? `<section class="of-form pp-tip">${pfFilm(this.tip, Date.now() - this.film, this.t("pp_fm_n", { n: this.n(this.tip) }), this.e)}<p><strong>${this.e(this.t(`pp_tip_${this.tip}`))}</strong></p><div class="acl-acts"><span class="note">${this.e(this.t("gv_of", { a: this.n(this.tip), b: this.n(PV_TIPS) }))}</span>${this.tip < PV_TIPS ? this.btn(`tip:${this.tip + 1}`, "bu_col_next", "primary") : ""}${this.btn(`tip:${this.tip}`, "pp_fm_again")}${this.btn("tip:0", "gr_close")}</div></section>` : ""; }
    count(P) { const T = P.totals(); return [this.t("pp_n_places", { n: this.n(T.places) }), T.tables ? this.t("pp_n_tables", { n: this.n(T.tables) }) : ""].filter(Boolean).join(" · "); }
    /** A flight comes from the airline, so only the sample shows one. */
    kinds() { return (this.h.kinds ?? PL_KINDS).filter((k) => !plKind(k).fixed || this.sample); }
    minis = new Map();
    /** A small picture and the number of places of a template, made once. */
    mini(kind, id) { const key = `${kind}|${id}|${this.h.lang()}`, had = this.minis.get(key); if (had)
        return had; const P = this.fresh(), a = plKind(kind).templates.find((x) => x.id === id).answers; plPut(P, kind, plStart(kind, a), "", this.t); const h = `<div class="pp-pic">${pdMini(P, { t: this.t, esc: this.h.esc, num: this.h.num })}</div><div><strong>${this.e(this.t(`pp_t_${kind}_${id}`))}</strong><p class="note">${this.e(this.count(P))}</p></div>`; this.minis.set(key, h); return h; }
    /** Layouts by designers, below the ready ones, which stay free. The buyer says first that it is opened at once. */
    bought = new Set();
    agreed = "";
    designers(k) {
        const u = this.sample?.unit, l = u ? EN_DESIGNS.filter((x) => x.kind === k) : [];
        if (!l.length)
            return "";
        return `<h3 class="pp-cap">${this.e(this.t("pp_e_by"))}</h3><div class="pp-cards">${l.map((x) => { const P = this.fresh(); plPut(P, k, plStart(k, { n: x.n }), x.name, this.t); return `<div><div class="pp-pic">${pdMini(P, { t: this.t, esc: this.h.esc, num: this.h.num })}</div><div><strong data-names="off">${this.e(x.name)}</strong><p class="note">${this.e(`${x.by} · ${this.count(P)} · ${this.h.money(x.price * u)}`)}</p></div>${this.bought.has(x.id) ? `<div class="pp-bar">${this.btn(`dsopen:${x.id}`, "pp_use", "primary")}</div>` : `${this.tick(`dsnow_${x.id}`, "pp_e_now", this.agreed === x.id)}<div class="pp-bar">${this.btn(`dsbuy:${x.id}`, "pp_e_buy", "secondary", this.agreed === x.id ? "" : ` disabled data-why="${this.e(this.t("pp_e_now"))}"`)}</div>`}</div>`; }).join("")}</div>`;
    }
    wizard() {
        const S = this.step, k = this.ask.kind, K = plKind(k), path = `<ol class="pp-path">${["pp_kind", "pp_template", "pp_details", "pp_your"].map((w, i) => `<li${i + 1 === S ? ' aria-current="step"' : ""}>${this.e(this.t(w))}</li>`).join("")}</ol>`, h2 = (w, v) => `<h2>${this.e(this.t(w, v))}</h2>`, card = (x) => `<section class="of-form pp-make">${x}</section>`, kind = this.t(`pp_r_${k}`);
        if (S === 1)
            return card(`${path}${h2("pp_what_for")}<div class="pp-kinds" data-order="fixed" data-why="most_used">${this.kinds().map((q) => `<button type="button" data-act="${this.h.act}:kind:${q}">${pdIcon(plKind(q).icon)}<span>${this.e(this.t(`pp_r_${q}`))}</span></button>`).join("")}</div><div class="pp-say"><label class="of-field" for="pv_say"><span>${this.e(this.t("pp_say"))}</span><textarea id="pv_say" data-in="${this.h.act}:say" rows="2" autocomplete="off" placeholder="${this.e(this.t("of_grid_eg", { x: this.t("pp_say_eg") }))}">${this.e(this.words)}</textarea></label>${this.btn("say", "pp_make_it")}</div>${this.Q.budget()}${this.had ? `<div class="acl-acts">${this.btn("back", "pp_back_to")}</div>` : ""}`);
        if (S === 2)
            return card(`${path}${h2("pp_choose_t", { kind })}<p>${this.e(this.t(K.fixed ? "pp_t_fixed" : "pp_t_how"))}</p><div class="pp-cards">${this.mine.map((m, i) => (m.kind === k && m.book ? `<div><div class="pp-pic">${pdMini(PlacePlan.from(m.book), { t: this.t, esc: this.h.esc, num: this.h.num })}</div><div><strong data-names="off">${this.e(m.name)}</strong><p class="note">${this.e(`${this.t("pp_mine")} · ${this.count(PlacePlan.from(m.book))}`)}</p></div>${this.btn(`open:${i}`, "pp_use", "primary")}</div>` : "")).join("")}${K.templates.map((x) => `<div>${this.mini(k, x.id)}<div class="pp-bar">${this.btn(`as:${x.id}`, "pp_as_it_is", "primary")}${K.ask.length ? this.btn(`ask:${x.id}`, "pp_change_d") : ""}</div></div>`).join("")}</div>${this.designers(k)}<div class="acl-acts">${this.btn("go:1", "pp_back")}${K.ask.length ? this.btn("ask:", "pp_ask_me") : ""}</div>`);
        if (S === 3)
            return card(`${path}${h2("pp_tell", { kind })}<p class="note">${this.e(this.t("pp_tell_how"))}</p><div class="pp-asks"><label class="of-field" for="pq_name"><span>${this.e(this.t("crl_f_name"))}</span><input id="pq_name" data-pv-ask="name" autocomplete="off" value="${this.e(this.ask.name)}" placeholder="${this.e(this.t("of_grid_eg", { x: this.t("pp_my", { kind }) }))}"></label>${K.ask.map((q) => this.question(q)).join("")}</div><div class="acl-acts">${this.btn("go:2", "pp_back")}${this.btn("make", "pp_make", "primary")}</div>`);
        const P = this.P, name = `<strong data-names="off">${this.e(P.name)}</strong>`, again = plKind(P.kind).ask.length && !P.fixed ? this.btn("again", "pp_change_a") : "", w = P.totals().wheelchair;
        if (S === 4)
            return card(`${path}${h2("pp_here")}<p>${name}: ${this.e([this.count(P), w ? this.t("pp_n_wheel", { n: this.n(w) }) : ""].filter(Boolean).join(" · "))}. ${this.e(this.t("pp_is_right"))}</p>${this.changed()}<div class="acl-acts">${this.btn("yes", "pp_yes", "primary")}${P.fixed ? "" : this.btn("hand", "pp_by_hand")}${again}${this.btn("go:1", "pp_start_again")}</div>`);
        return card(`<div class="pp-line"><p>${name} ${this.e(P.fixed?.by === "provider" ? "" : this.t(P.fixed ? "pp_stays" : P.ok ? "pp_confirmed" : "pp_not_yet"))}</p><div class="pp-bar">${P.ok ? "" : this.btn("yes", "pp_confirm", "primary")}${again}${P.ok && !P.fixed ? this.btn("stay", "pp_stay") : P.fixed?.by === "user" ? this.btn("release", "pp_unlock") : ""}${this.btn("go:1", "pp_new")}</div></div>`);
    }
    /** The layout as it was with the changes made by hand, beside the new one made from the answers. */
    changed() { if (!this.before)
        return ""; const was = PlacePlan.from(this.before), pic = (w, P) => `<div><strong>${this.e(this.t(w))}</strong><div class="pp-pic">${pdMini(P, { t: this.t, esc: this.h.esc, num: this.h.num })}</div><p class="note">${this.e(this.count(P))}</p></div>`; return `<div class="pp-cards pp-both">${pic("pp_before", was)}${pic("pp_after", this.P)}</div><p class="note">${this.e(this.t("pp_by_hand_gone"))}</p><div class="acl-acts">${this.btn("old", "pp_keep_old")}</div>`; }
    question(q) {
        const Q = plQuestion(q), v = this.ask.a[q], w = `pp_q_${q}`;
        if (Q.kind === "tick")
            return this.tick(q, w, !!v, "ask");
        if (Q.kind === "choice")
            return this.select(q, w, Q.of.map((x) => [x, this.t(`pp_o_${q === "sit" ? "sit_" : q === "shape" ? "" : `${q}_`}${x}`)]), String(v), "ask");
        const text = this.ask.text[q] ?? (Q.kind === "money" ? (v ? this.h.money(Number(v)).replace(/[^\d.,٫٬]/g, "") : "") : String(v ?? ""));
        return `<label class="of-field" for="pq_${q}"><span>${this.e(this.t(w))}</span><input id="pq_${q}" data-pv-ask="${q}" autocomplete="off" inputmode="${Q.kind === "money" ? "decimal" : "numeric"}" value="${this.e(text)}" placeholder="${this.e(this.t("of_grid_eg", { x: Q.kind === "money" ? "25" : String(Math.max(Q.least, 8)) }))}"></label>`;
    }
    bar() { const s = this.P.steps, build = this.tab === "build" && !this.P.fixed, sign = (a, w, x, ok) => `<button type="button" class="secondary" data-act="${this.h.act}:${a}" aria-label="${this.e(this.t(w))}"${this.off(ok)}>${x}</button>`; return `<div class="pp-line"><h2 data-names="off">${this.e(this.P.name)}</h2><div class="pp-bar pp-tools">${build ? `${this.btn("many", "pp_many", "secondary", ` aria-pressed="${this.many}"`)}${this.btn("undo", "of_undo", "secondary", this.off(s.back > 0))}${this.btn("redo", "pp_redo", "secondary", this.off(s.on > 0))}` : ""}${sign("zoom:-1", "pp_smaller", "−", this.zoom > 100)}${this.btn("zoom:0", "pp_fit")}${sign("zoom:1", "pp_bigger", "+", this.zoom < 600)}${this.btn("tall", this.tall ? "gr_close" : "pp_full")}</div></div>`; }
    /** The parts that can be pulled onto the layout, or the guests who have no table yet. */
    tray() {
        if (this.tab === "guests") {
            const T = this.one(), l = T?.kind === "table" ? this.P.at(T.id) : this.P.guests.filter((g) => !this.seated(g.id));
            return `<p class="note">${this.e(this.picked ? this.t("pp_g_picked", { name: this.P.guests.find((g) => g.id === this.picked)?.name ?? "" }) : T?.kind === "table" ? this.t(l.length ? "pp_g_at" : "pp_g_empty", { table: T.name }) : this.t(!this.P.guests.length ? "pp_g_first" : l.length ? "pp_g_pull" : "pp_g_all"))}</p>${l.length || T ? `<div class="pp-tray">${l.map((g) => `<button type="button" class="pp-chip" data-pv-guest="${g.id}" data-act="${this.h.act}:guest:${g.id}" aria-pressed="${this.picked === g.id}"><span data-names="off">${this.e(g.name)}</span>${g.need ? `<small>${this.e(g.need)}</small>` : ""}</button>`).join("")}${T ? this.btn("none", "pp_close_t") : ""}</div>` : ""}`;
        }
        const l = [["rows", "pp_rows"], ["round", "pp_round_table"], ["long", "pp_long_table"], ["area", "pp_area"], ...PD_THINGS.map((x) => [x, `pp_${x}`])];
        return `<p class="note">${this.e(this.t("pp_pull"))}</p><div class="pp-tray" data-order="fixed" data-why="most_used">${l.map(([k, w]) => `<button type="button" class="pp-chip" data-pv-add="${k}" data-act="${this.h.act}:add:${k}">${pdIcon(k)}<span>${this.e(this.t(w))}</span></button>`).join("")}</div>${this.objects()}${this.prices()}`;
    }
    /** More things that can stand there, and something the maker names. */
    objects() { const l = LAYOUTS.objects.list.filter((o) => o.id !== "other").map((o) => [o.id, this.t(`pp_ob_${o.id}`)]); return `<label class="of-field pp-more-obj" for="pv_object"><span>${this.e(this.t("pp_ob_h"))}</span><select id="pv_object" data-pv-set="object" data-order="alpha"><option value="" data-place="first" selected>${this.e(this.t("rd_choose"))}</option>${l.map(([a, b]) => `<option value="${a}">${this.e(b)}</option>`).join("")}<option value="other" data-place="last">${this.e(this.t("pp_ob_other"))}</option></select></label>`; }
    /** The prices of this layout, to pull onto a section or a table, or to press before it. */
    prices() { const l = this.P.priv ? [] : [...new Set(this.P.sections.map((s) => s.price).filter(Boolean))].sort((a, b) => b - a); return l.length > 1 ? `<p class="note">${this.e(this.t(this.cash ? "pp_price_pick" : "pp_prices", { amount: this.h.money(this.cash) }))}</p><div class="pp-tray" data-order="fixed" data-why="numbered">${l.map((n) => `<button type="button" class="pp-chip" data-pv-price="${n}" data-act="${this.h.act}:cash:${n}" aria-pressed="${this.cash === n}">${this.e(this.h.money(n))}</button>`).join("")}</div>` : ""; }
    priced(id, n) { const p = this.P.part(id); if (p && p.kind !== "thing")
        this.said(this.P.price(id, n), this.t("pp_price_set", { part: this.label(p), amount: this.h.money(n) })); this.cash = 0; }
    look(box, guides) {
        if (this.tab === "see" && !this.P.priv)
            return this.see().look();
        const priv = this.P.priv, build = this.tab === "build", F = !!this.P.fixed;
        return { t: this.t, esc: this.h.esc, num: this.h.num, on: this.on, found: this.found, see: this.tab === "see" || this.tab === "day", unit: this.unit(), under: this.tab === "build" ? this.M.under : null, handles: build && this.marking === null && !this.many && !F, ...(box ? { box } : {}), ...(guides ? { guides } : {}), ...(priv ? { guests: (id) => this.P.at(id).length } : {}),
            part: (p) => (F || this.tab === "see" || (this.tab === "guests" && p.kind !== "table") ? "" : ` role="button" tabindex="0" aria-label="${this.e(this.label(p))}" aria-pressed="${this.on.has(p.id)}" data-act="${this.h.act}:pick:${p.id}"`), ...(this.tab === "day" ? this.M.look() : {}) };
    }
    /** How many steps of the layout one pixel shows, as wide as the page was at the last look. */
    unit() { const w = pdBox(this.P).w; return w / (Math.min(this.wide / w, 1.4) * w * (this.zoom / 100)); }
    picture() {
        const p = this.one(), build = this.tab === "build" && !this.P.fixed, menu = p && build && this.menu && this.marking === null && !this.renaming ? this.menuHtml(p) : "", ren = p && this.renaming ? `<input class="pp-ren" id="pv_name" autocomplete="off" aria-label="${this.e(this.t("crl_f_name"))}" value="${this.e(this.label(p))}" placeholder="${this.e(this.t("of_grid_eg", { x: this.t("pp_name_eg") }))}">` : "";
        return `<div class="pp-hold"><div class="pp-box" tabindex="0" role="region" aria-label="${this.e(this.t("pp_plan"))}" data-pp-box>${pdSvg(this.P, this.look(), this.zoom, this.t("pp_plan"))}${this.P.parts.length ? "" : `<p class="note pp-empty">${this.e(this.t("pp_empty"))}</p>`}</div>${menu}${ren}<div class="pp-bin" hidden>${this.e(this.t("pp_drop_delete"))}</div><div class="pp-ghost" hidden></div></div>`;
    }
    stepper(k, words) { return `<div class="pp-step"><button type="button" data-act="${this.h.act}:step:${k}:-1" aria-label="${this.e(`${words}: ${this.t("pp_fewer")}`)}">−</button><span>${this.e(words)}</span><button type="button" data-act="${this.h.act}:step:${k}:1" aria-label="${this.e(`${words}: ${this.t("pp_plus")}`)}">+</button></div>`; }
    steppers(p, size = true) { const u = this.unit_word; return p.kind === "rows" ? this.stepper("seats", this.t(`pp_n_in_row${u === "_desk" ? "" : u}`, { n: this.n(Math.max(...p.seats, 0)) })) + this.stepper("rows", this.t("pp_n_rows", { n: this.n(p.seats.length) })) : p.kind === "table" ? this.stepper("chairs", this.t(u === "_desk" ? "pp_n_chairs_desk" : "pp_n_chairs", { n: this.n(p.chairs) })) + (size ? this.stepper("size", this.t("pp_size_n", { n: this.n(p.size) })) : "") : p.kind === "area" ? this.stepper("room", this.t("pp_n_places", { n: this.n(p.room) })) : ""; }
    swatches(p) { const c = this.P.sec(p)?.colour ?? 0; return `<div class="pp-sw">${Array.from({ length: PV_SWATCHES }, (_, i) => `<button type="button" data-act="${this.h.act}:colour:${i}" aria-label="${this.e(this.t("pp_colour_n", { n: this.n(i + 1) }))}" aria-pressed="${c === i}" style="background:${pdColour(i)}"></button>`).join("")}</div>`; }
    marks(p) { return PV_MARKS.filter((m) => m !== "walk" || p.kind === "rows").map((m) => this.btn(`mark:${m || "normal"}`, PV_MARK_WORD[m], "secondary", ` aria-pressed="${this.marking === m}"`)).join(""); }
    /** The small menu beside the chosen part. Its top can be held to move the part. */
    menuHtml(p) {
        const a = (k, w, m = "") => `<button type="button" data-act="${this.h.act}:${k}"${m}>${this.e(this.t(w))}</button>`, top = `<div class="pp-grip" data-pv-grip><strong data-names="off">${this.e(this.label(p))}</strong><small>${this.e(this.t("pp_grip"))}</small><button type="button" class="pp-close" data-act="${this.h.act}:hide" aria-label="${this.e(this.t("gr_close"))}">×</button></div>`, zone = this.P.sec(p)?.name ?? "";
        if (this.more)
            return `<div class="pp-menu">${top}${p.kind !== "thing" && !this.P.priv ? this.stepper("price", this.t("pp_price_n", { amount: this.h.money(this.P.sec(p)?.price ?? 0) })) : ""}${p.kind === "rows" ? `${this.stepper("gap", this.t("pp_space_n", { n: this.n(p.gap) }))}<div class="pp-three">${this.marks(p)}</div>` : ""}${p.kind === "table" ? `<div class="pp-three">${["round", "long", "bar"].map((s) => a(`shape:${s}`, `pp_s_${s}`, ` aria-pressed="${p.shape === s}"`)).join("")}</div>${this.raw("same", this.t("pp_same", { section: zone }), "")}` : ""}${p.kind === "thing" ? "" : this.swatches(p)}<div class="pp-three">${a("turn", "pp_turn")}${a("lock", p.lock ? "pp_unlock" : "of_lock", ` aria-pressed="${p.lock}"`)}</div>${a("more", "pp_back")}</div>`;
        return `<div class="pp-menu">${top}${this.steppers(p)}<div class="pp-three">${a("rename", "pp_rename")}${a("copy", "dp_copy")}${a("del", "gl_delete_record", ' class="pp-del"')}</div>${a("more", "pp_more")}</div>`;
    }
    arrows(to = "nudge") { return ["left", "right", "up", "down"].map((d) => `<button type="button" class="pp-arrow" data-act="${this.h.act}:${to}:${d}" aria-label="${this.e(this.t(`pp_to_${d}`))}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${{ left: "M19 12H5M11 6l-6 6 6 6", right: "M5 12h14M13 6l6 6-6 6", up: "M12 19V5M6 11l6-6 6 6", down: "M12 5v14M6 13l6 6 6-6" }[d]}"/></svg></button>`).join(""); }
    /** The quick row under the layout: the same work with buttons. */
    quick() {
        const p = this.one(), F = this.P.fixed, say = (w) => `<div class="pp-quick"><p class="note">${this.e(w)}</p></div>`;
        if (F)
            return say(this.t(F.by === "provider" ? "pp_fixed" : "pp_fixed_own", { name: F.who }));
        if (this.marking !== null)
            return `<div class="pp-quick"><p class="note">${this.e(this.marking === "walk" ? this.t("pp_mark_walk") : this.t("pp_mark_how", { mark: this.t(PV_MARK_WORD[this.marking]) }))}</p>${this.marking === "walk" ? "" : this.field("which", "pp_which", this.typed, "A1, B3-B6", "")}${this.btn("marked", "ag_finish", "primary")}</div>`;
        if (this.many)
            return this.on.size ? `<div class="pp-quick"><strong>${this.e(this.t("dp_chosen", { n: this.n(this.on.size) }))}</strong>${this.btn("line:row", "pp_line_row")}${this.btn("line:column", "pp_line_col")}${this.btn("spread", "pp_spread")}${this.arrows()}${this.btn("del", "gl_delete_record")}</div>` : say(this.t("pp_many_how"));
        return p ? `<div class="pp-quick">${this.steppers(p, false)}${this.arrows()}${this.btn("copy", "dp_copy")}${this.btn("turn", "pp_turn")}${this.btn("lock", p.lock ? "pp_unlock" : "of_lock", "secondary", ` aria-pressed="${p.lock}"`)}${this.btn("del", "gl_delete_record")}</div>` : say(this.t("pp_hold"));
    }
    totals() { const T = this.P.totals(), l = [["vt_places", T.places], ["pp_n_sections", this.P.parts.filter((p) => p.kind === "rows" || p.kind === "area").length], ["vt_tables", T.tables], ["pp_wheelchair", T.wheelchair]].filter(([, n]) => n).map(([w, n]) => [String(w), this.n(Number(n))]); if (T.worth && !this.P.priv)
        l.push(["pp_worth", this.h.money(T.worth)]); return l.length ? `<dl class="pp-totals">${l.map(([w, v]) => `<div><dt>${this.e(this.t(w))}</dt><dd>${this.e(v)}</dd></div>`).join("")}</dl>` : ""; }
    // ---- beside the layout
    /** A length in metres, with one figure behind the point. */
    metres(n) { return new Intl.NumberFormat(this.h.lang(), { maximumFractionDigits: 1 }).format(((n * LAYOUTS.unit_cm) / 100) / (this.P.b.feet ? 0.3048 : 1)); }
    /** Exact numbers for the chosen part; each is kept when its field is left. */
    details() {
        const p = this.one(), P = this.P, priv = P.priv, card = (h, x) => `<section class="of-form"><h2>${this.e(this.t(h))}</h2>${x}</section>`;
        if (!p)
            return card("pp_any", `<p class="note">${this.e(this.t("pp_any_how"))}</p>${this.tick("priv", "pp_by_invite", priv)}${this.field("most", "pp_most", P.most ? String(P.most) : "", "500")}`) + this.M.place();
        const S = P.sec(p), price = priv || p.kind === "thing" ? "" : this.field("price", p.kind === "table" ? "pp_price_each" : "of_price", S?.price ? this.h.money(S.price).replace(/[^\d.,٫٬]/g, "") : "", "25", ' inputmode="decimal"'), wheel = Object.values(p.marks).filter((m) => m === "wheelchair").length, rows = p.kind === "rows", u = this.unit_word;
        const form = rows ? `${this.field("rows", "pp_f_rows", String(p.seats.length))}${this.field("cols", `pp_f_in_row${u === "_desk" ? "" : u}`, String(Math.max(...p.seats)))}${this.field("walks", "pp_walks", p.walks.join(", "), "4, 12", "")}${this.select("by", "pp_row_names", [["letter", "A, B, C"], ["number", "1, 2, 3"], ["vehicle", "1A, 1B, 2A"]], p.by)}${price}${this.field("gap", "pp_space", String(p.gap), "10")}` : p.kind === "table" ? `${this.field("chairs", u === "_desk" ? "pp_i_desks" : "pp_i_seats", String(p.chairs))}${this.field("size", "pp_size", String(p.size))}${this.select("shape", "pp_shape", [["round", this.t("pp_s_round")], ["long", this.t("pp_s_long")], ["bar", this.t("pp_s_bar_long")]], p.shape)}${this.field("zone", "pp_section", S?.name ?? "", this.t("pp_name_eg"), '')}${this.field("wheel", "pp_wheelchair", String(wheel))}${price}${priv ? "" : this.select("whole", "pp_booked_as", [["table", this.t("pp_whole")], ["chair", this.t("pp_each_chair")]], p.whole ? "table" : "chair")}` : `${p.kind === "area" ? this.field("room", "vt_places", String(p.room)) + price + this.field("wheel", "pp_wheelchair", String(p.chairs)) : ""}${this.field("w", P.b.feet ? "pp_width_ft" : "pp_width", this.metres(p.w), "4", ' inputmode="decimal"')}${this.field("h", P.b.feet ? "pp_depth_ft" : "pp_depth", this.metres(p.h), "2", ' inputmode="decimal"')}`;
        return card(rows ? "pp_p_rows" : p.kind === "table" ? "pp_p_table" : p.kind === "area" ? "pp_p_area" : "pp_p_thing", `${this.field("title", "crl_f_name", this.label(p), this.t("pp_name_eg"), '')}<div class="pp-two">${form}</div>${rows ? `${this.field("lens", "pp_lens", new Set(p.seats).size > 1 ? p.seats.join(", ") : "", "10, 12, 14", "")}<label class="of-field" for="pv_bend"><span>${this.e(this.t("pp_curve"))}</span><input type="range" id="pv_bend" data-pv-set="bend" min="0" max="${LAYOUTS.limits.bend}" step="5" value="${p.bend}"></label>` : ""}${rows || p.kind === "table" ? `<div><p class="pp-cap">${this.e(this.t("pp_mark"))}</p><div class="pp-bar">${this.marks(p)}</div></div>` : ""}${wheel ? `<div class="acl-acts">${this.btn("companions", "pp_companions")}</div>` : ""}${p.kind === "thing" ? "" : this.field("smost", "pp_sec_most", S?.most ? String(S.most) : "", "200")}${P.floors.length > 1 ? this.select("to_floor", "pp_floor_to", P.floors.map((_, i) => [String(i), this.M.floorName(i)]), String(p.floor ?? 0)) : ""}${p.kind === "table" ? this.raw("same", this.t("pp_same_long", { section: S?.name ?? "" })) : ""}${p.kind === "thing" ? "" : `<div><p class="pp-cap">${this.e(this.t("pp_colour"))}</p>${this.swatches(p)}</div>`}<div><p class="pp-cap">${this.e(this.t("pp_move_turn"))}</p><p class="note">${this.e(this.t("pp_move_how"))}</p><div class="pp-bar">${this.arrows()}${this.btn("turn", "pp_turn")}</div></div><div class="pp-two pp-end"><label class="of-field" for="pv_copies"><span>${this.e(this.t("pp_copies"))}</span><input id="pv_copies" inputmode="numeric" autocomplete="off" value="1" placeholder="${this.e(this.t("of_grid_eg", { x: "5" }))}"></label>${this.btn("copies", "pp_make_copies")}</div><div class="acl-acts">${this.btn("none", "ag_finish", "primary")}${this.btn("del", "gl_delete_record")}</div>`);
    }
    guestName(id) { return this.P.guests.find((g) => g.id === id)?.name ?? ""; }
    wrong(c) { const nm = (i) => { const p = i ? this.P.part(i) : undefined; return p ? this.label(p) : ""; }; return c.why === "overlap" ? this.t("pp_c_overlap", { a: nm(c.parts[0]), b: nm(c.parts[1]) }) : c.why === "same_name" ? this.t("pp_c_same_name", { name: nm(c.parts[0]) }) : c.why === "full_table" ? this.t("pp_c_full_table", { table: nm(c.parts[0]) }) : c.why === "empty" ? this.t("pp_c_empty") : c.why === "section_many" ? this.t("pp_c_section_many", { section: nm(c.parts[0]), n: this.n(c.n) }) : c.why === "apart" || c.why === "together" ? this.t(`pp_c_${c.why}`, { a: this.guestName(c.parts[0]), b: this.guestName(c.parts[1]) }) : this.t(`pp_c_${c.why}`, { n: this.n(c.n) }); }
    /** What is wrong, each with the button that helps. */
    looks() {
        const l = this.P.checks(), help = (c) => (c.why === "empty" ? this.btn("add:rows", "pp_add_rows") : c.why === "no_wheelchair" ? this.btn("fix:wheel", "pp_add_one") : c.why === "no_door" ? this.btn("add:door", "pp_add_door") : c.why === "too_many" ? this.btn("none", "pp_change") : ["no_table", "apart", "together"].includes(c.why) ? this.btn("tab:guests", "pp_open") : this.btn(`look:${c.parts.at(-1)}`, "bo_show"));
        return `<section class="of-form"><h2>${this.e(this.t("pp_checks"))}</h2>${!l.length ? noticeHtml(this.t, { level: "success", text: this.t("pp_all_right") }) : `${this.btn("fix", "pp_fix", "primary")}<ul class="rows pp-rows">${l.slice(0, 6).map((c) => `<li><span>${this.e(this.wrong(c))}</span>${help(c)}</li>`).join("")}</ul>${l.length > 6 ? `<p class="note">${this.e(this.t("pp_and_more", { n: this.n(l.length - 6) }))}</p>` : ""}`}</section>`;
    }
    /** The person's own layouts, and every earlier version of this one. */
    getHtml() { this.G.wait(() => document.querySelector(`[data-pp-root="${this.me}"] [data-pp-again]`)?.click()); return this.P.fixed ? "" : this.G.html() + this.W.html() + this.G.linksHtml(); }
    keptHtml() { const l = this.P.versions, when = (t) => new Intl.DateTimeFormat(this.h.lang(), { dateStyle: "medium", timeStyle: "short" }).format(t * 1000); return `<section class="of-form pp-wide"><h2>${this.e(this.t("pp_kept"))}</h2><div class="acl-acts">${this.btn("save", "pp_keep_this")}</div>${this.N.list()}${l.length > 1 ? `<p class="pp-cap">${this.e(this.t("pp_earlier"))}</p><ul class="rows pp-rows">${[...l.entries()].slice(-6, -1).reverse().map(([i, v]) => `<li><span>${this.e(when(v.t))}<br><span class="note">${this.e(v.by)}</span></span>${this.btn(`version:${i + 1}`, "pp_open")}</li>`).join("")}</ul>` : ""}</section>${this.N.html()}${this.Q.family()}`; }
    fixedHtml() { const F = this.P.fixed; return `<section class="of-form"><h2>${this.e(this.t("pp_fixed_h"))}</h2><p>${this.e(this.t(F.by === "provider" ? "pp_fixed_how" : "pp_fixed_own", { name: F.who }))}</p><div class="acl-acts">${plKind(this.P.kind).staff ? "" : this.btn("tab:see", "pp_see", "primary")}</div></section>`; }
    seated(g) { return this.P.parts.some((p) => p.kind === "table" && this.P.at(p.id).some((x) => x.id === g)); }
    guests() { const G = this.P.guests, tables = this.P.parts.filter((p) => p.kind === "table"), of = (g) => tables.find((p) => this.P.at(p.id).some((x) => x.id === g))?.id ?? "", none = G.filter((g) => !of(g.id) && g.reply !== "no").length, eg = this.e(this.t("of_grid_eg", { x: this.t("pp_g_eg") })); return `<section class="of-form"><h2>${this.e(this.t("pp_g_list"))}</h2><p class="note">${this.e([this.t("bo_guests_n", { n: this.n(G.length) }), G.some((g) => g.reply) ? this.M.answers() : "", G.length ? (none ? this.t("pp_c_no_table", { n: this.n(none) }) : this.t("pp_g_all_short")) : ""].filter(Boolean).join(" · "))}</p>${G.length ? `<div class="acl-acts">${this.btn("place", "pp_g_place", "primary")}${this.btn("empty", "pp_g_empty_all")}</div><p class="note">${this.e(this.t("pp_g_how"))}</p>` : ""}<label class="of-field" for="pv_new"><span>${this.e(this.t("pp_g_names"))}</span><textarea id="pv_new" data-draft="layout-guests" rows="3" placeholder="${eg}"></textarea></label><p class="note">${this.e(this.t("pp_g_after"))}</p><div class="acl-acts">${this.btn("invite", "pp_g_add")}</div><label class="of-field" for="pv_file"><span>${this.e(this.t("pp_g_file"))}</span><input type="file" id="pv_file" data-pv-file="guests" accept=".csv,.txt,text/csv,text/plain"></label>${G.length ? `<ul class="rows pp-rows pp-guests">${G.map((g, i) => `<li><span><button type="button" class="pp-name" data-act="${this.h.act}:about:${g.id}"><strong data-names="off">${this.e(g.name)}</strong></button>${g.group || g.need || g.food || g.reply ? `<br><span class="note">${this.e([g.reply ? this.t(g.reply === "yes" ? "pp_g_yes" : "pp_g_notcome") : "", g.group, g.food, g.need].filter(Boolean).join(", "))}</span>` : ""}</span><select id="pv_g${i}" data-pv-seat="${g.id}" aria-label="${this.e(this.t("pp_g_for", { name: g.name }))}" data-order="fixed" data-why="numbered"><option value="">${this.e(this.t("pp_g_none"))}</option>${tables.map((t) => `<option value="${t.id}"${of(g.id) === t.id ? " selected" : ""}>${this.e(t.name)}</option>`).join("")}</select><button type="button" class="secondary" data-act="${this.h.act}:leave:${g.id}" aria-label="${this.e(`${this.t("gl_delete_record")}: ${g.name}`)}">×</button></li>`).join("")}</ul>` : ""}</section>`; }
    /** A guest types their own name and sees only their own table. */
    findHtml() { return `<section class="of-form"><h2>${this.e(this.t("pp_find"))}</h2><label class="of-field" for="pv_find"><span>${this.e(this.t("pp_your_name"))}</span><input id="pv_find" autocomplete="off" data-names="off" value="${this.e(this.finding)}" placeholder="${this.e(this.t("of_grid_eg", { x: "Ama Osei" }))}"></label><div class="acl-acts">${this.btn("find", "bo_show", "primary")}</div><p class="note">${this.e(this.t("pp_find_how"))}</p></section>${this.asked ? this.M.reply(this.asked) : ""}`; }
    /** The guest who just found their own name. */
    asked = "";
    // ---- steps
    /** A sentence such as "Wedding for 200, tables of 8" in the reader's own language: the word of a kind and one or two numbers. */
    say(text) {
        const things = [...PD_THINGS.filter((x) => x !== "wall" && x !== "door").map((x) => [x, this.t(`pp_${x}`)]), ...LAYOUTS.objects.list.filter((o) => o.id !== "other").map((o) => [`ob:${o.id}`, this.t(`pp_ob_${o.id}`)])];
        const r = poRead(pvDigits(text), { kinds: this.kinds().filter((x) => x !== "empty" && x !== "flight").map((x) => [x, this.t(`pp_r_${x}`)]), guests: [this.t("pp_guests")], tables: this.t("vt_tables"), wheel: this.t("pp_m_wheel"), things }, this.h.lang());
        if (!r)
            return false;
        const kind = r.kind, asks = plKind(kind).ask;
        this.begin(kind, { n: r.n, ...(r.per && asks.includes("per") ? { per: r.per } : {}), ...(r.wheel && asks.includes("wc") ? { wc: r.wheel } : {}), ...Object.fromEntries(asks.filter((q) => r.things.includes(q)).map((q) => [q, true])) });
        this.make();
        if (this.step !== 4)
            return true;
        const P = this.P, there = new Set(P.parts.map((p) => (p.obj ? `ob:${p.obj}` : p.what)));
        let x = 0;
        for (const k of r.things)
            if (!there.has(k)) {
                const l = P.seen.map(ppAround), low = l.length ? Math.max(...l.map((b) => b.y1)) + 24 : 0, q = P.part(this.addPart(k, 0, 0));
                if (!q)
                    continue;
                const [w, h] = [q.w, q.h];
                if (!x) {
                    x = l.length ? Math.min(...l.map((b) => b.x0)) : 0;
                    this.beside = low;
                }
                q.x = Math.round(x + w / 2);
                q.y = Math.round(this.beside + h / 2);
                x += w + 40;
            }
        this.on.clear();
        this.beside = 0;
        if (r.things.length || text.includes("\n"))
            this.note = { level: "info", text: this.t("pp_rd_ok", { a: this.n(P.totals().tables), b: this.n(P.totals().places) }) };
        return true;
    }
    begin(kind, a, template = "", name = "") { this.ask = { kind, a: plStart(kind, a, this.sample ? { ...this.sample, template } : null), name, text: {} }; }
    /** The whole layout from the answers; it is not used before the person has said yes. */
    make() {
        const A = this.ask, a = { ...A.a };
        for (const q of plKind(A.kind).ask) {
            const Q = plQuestion(q), s = A.text[q];
            if (s === undefined || (Q.kind !== "number" && Q.kind !== "money"))
                continue;
            const v = Q.kind === "money" ? (s.trim() ? this.h.minor(s) : 0) : pvInt(pvDigits(s));
            if (v === null || Number.isNaN(v)) {
                this.note = { level: "warning", text: `${this.t(`pp_q_${q}`)}: ${this.t("bo_why_number")}` };
                return;
            }
            a[q] = v;
        }
        const name = A.name.trim() || this.t("pp_my", { kind: this.t(`pp_r_${A.kind}`) }), P = this.had && !this.P.fixed ? this.P : this.fresh(), was = P === this.P && P.parts.length && P.kind === A.kind && P.byHand ? P.book : "";
        if (!this.said(plPut(P, A.kind, a, name, this.t, this.sample)))
            return;
        this.P = P;
        P.byHand = false;
        this.before = was;
        A.a = plTidy(A.kind, a);
        A.name = name;
        A.text = {};
        if (plKind(A.kind).fixed) {
            P.confirm(this.h.by());
            P.fixed = { by: "provider", who: "Sample Air" };
        }
        this.had = true;
        this.step = A.kind === "empty" ? 5 : 4;
        this.clean();
    }
    clean() { this.K.open = false; this.food = this.brought = null; this.on.clear(); this.zoom = 100; this.many = false; this.marking = null; this.renaming = this.more = false; this.picked = this.found = ""; this.shown = null; this.sampled = null; this.P.floor = 0; this.M.clean(); this.cash = 0; this.tab = "build"; this.scroll = { x: 0, y: 0 }; }
    addPart(k, x, y) {
        const P = this.P, table = k === "round" || k === "long", kind = k === "rows" || k === "area" ? k : table ? "table" : "thing", same = P.parts.filter((p) => p.kind === kind).length;
        let id = "";
        if (kind === "thing") {
            const o = k.startsWith("ob:") ? k.slice(3) : "", [w, h] = o ? plObject(o) : PL_SIZE[k];
            id = P.add("thing", x, y, { what: o ? "object" : k, w, h, ...(o ? { obj: o } : {}) });
        }
        else {
            const zone = kind === "table" ? P.parts.find((p) => p.kind === "table")?.section ?? P.section(this.t("vt_tables"), 0, 0) : P.section(kind === "rows" ? this.t("pp_section_n", { n: this.n(same + 1) }) : this.t("pp_i_standing"), 0, same % 6);
            id = P.add(kind, x, y, kind === "rows" ? { seats: [10, 10, 10, 10, 10], walks: [5], section: zone } : table ? { chairs: k === "round" ? 8 : 10, shape: k, section: zone, whole: P.parts.find((p) => p.kind === "table")?.whole ?? true } : { section: zone });
        }
        if (id) {
            this.on = new Set([id]);
            this.menu = true;
            this.many = this.more = this.renaming = false;
            this.marking = null;
        }
        else
            this.said(P.fixed ? "fixed" : "none");
        return id;
    }
    pickPart(id) { this.renaming = false; this.found = ""; if (this.cash && this.tab === "build") {
        this.priced(id, this.cash);
        return;
    } if (this.tab === "guests") {
        if (this.P.part(id)?.kind !== "table")
            return;
        if (this.picked) {
            this.sit(this.picked, id);
            this.picked = "";
            return;
        }
        this.on = this.on.has(id) ? new Set() : new Set([id]);
        return;
    } if (this.many) {
        if (this.on.has(id))
            this.on.delete(id);
        else
            this.on.add(id);
        return;
    } if (!this.on.has(id)) {
        this.more = false;
        this.marking = null;
    } this.on = new Set([id]); this.menu = true; }
    sit(guest, table) { const g = this.P.guests.find((x) => x.id === guest); if (!g)
        return; if (!table) {
        this.said(this.P.stand(guest), this.t("pp_g_no", { name: g.name }));
        return;
    } const r = this.P.sit(guest, table), T = this.P.part(table).name; if (r === "full")
        this.note = { level: "warning", text: this.t("pp_g_full", { table: T }) };
    else
        this.said(r, this.t("pp_g_sits", { name: g.name, table: T })); }
    /** The places that were typed: A1, B3-B6. */
    which(p, text) { const own = this.P.places().filter((x) => x.part === p.id), by = new Map(own.map((x) => [(p.kind === "table" ? String(x.no) : x.label).toLowerCase(), x])), out = []; for (const w of pvDigits(text).split(/[,;،、，；፣\s]+/).filter(Boolean)) {
        const one = by.get(w.toLowerCase());
        if (one) {
            out.push(one.id);
            continue;
        }
        const hits = [...w].flatMap((c, i) => (c === "-" ? [[by.get(w.slice(0, i).toLowerCase()), by.get(w.slice(i + 1).toLowerCase())]] : [])).find(([a, b]) => a && b);
        if (!hits)
            return null;
        const [a, b] = [hits[0], hits[1]];
        if (a.row !== b.row)
            return null;
        out.push(...own.filter((x) => x.row === a.row && x.no >= Math.min(a.no, b.no) && x.no <= Math.max(a.no, b.no)).map((x) => x.id));
    } return out.length ? out : null; }
    act(a) {
        if (a === "trytwo") {
            this.trytwo();
            return;
        }
        if (a.startsWith("both:")) {
            if (this.two?.act(a.slice(5)))
                this.two = null;
            return;
        }
        const [k = "", ...r] = a.split(":"), v = r.join(":"), P = this.P, p = this.one(), ids = [...this.on];
        if (k === "drawn")
            return;
        if (k !== "tip")
            this.note = null;
        const F = P.fixed;
        if (k === "walk") {
            if (v === "go")
                this.K.start();
            else if (v === "end")
                this.K.open = false;
            else
                this.K.step(v);
            return;
        }
        if (k === "see") {
            this.see().act(v);
            return;
        }
        if (k === "cash") {
            this.cash = this.cash === Number(v) ? 0 : Number(v);
            this.on.clear();
            return;
        }
        if (k === "tab") {
            this.asked = "";
            this.cash = 0;
            this.M.clean();
            this.tab = v;
            this.shown = null;
            this.on.clear();
            this.picked = this.found = "";
            this.many = false;
            this.marking = null;
            return;
        }
        if (k === "tip") {
            this.play(Number(v));
            return;
        }
        if (k === "zoom") {
            this.zoom = v === "0" ? 100 : Math.max(100, Math.min(600, Math.round(this.zoom * (v === "1" ? 1.35 : 1 / 1.35))));
            if (this.shown)
                this.shown.zoom = this.zoom;
            return;
        }
        if (k === "tall") {
            this.tall = !this.tall;
            this.zoom = 100;
            return;
        }
        if (k === "hide") {
            this.menu = false;
            return;
        }
        if (k === "none") {
            this.on.clear();
            this.marking = null;
            this.picked = "";
            return;
        }
        // the four steps
        if (k === "go") {
            this.step = Number(v);
            this.tab = "build";
            return;
        }
        if (k === "back") {
            this.step = P.ok ? 5 : 4;
            return;
        }
        if (k === "say") {
            if (!this.say(this.words))
                this.note = { level: "info", text: this.t("pp_say_help") };
            return;
        }
        if (k === "make") {
            this.make();
            return;
        }
        if (k === "kind") {
            const q = v;
            this.begin(q, {});
            if (q === "empty") {
                this.make();
                return;
            }
            this.step = 2;
            return;
        }
        if (k === "dsbuy" || k === "dsopen") {
            const x = EN_DESIGNS.find((d) => d.id === v);
            if (!x || (k === "dsbuy" && this.agreed !== v))
                return;
            if (k === "dsbuy") {
                this.bought.add(v);
                this.agreed = "";
                this.note = { level: "success", text: this.t("pp_e_bought") };
                return;
            }
            this.begin(x.kind, { n: x.n }, "", x.name);
            this.make();
            return;
        }
        if (k === "as" || k === "ask") {
            const T = plKind(this.ask.kind).templates.find((x) => x.id === v), name = T ? this.t(`pp_t_${this.ask.kind}_${v}`) : this.t("pp_my", { kind: this.t(`pp_r_${this.ask.kind}`) });
            this.begin(this.ask.kind, T?.answers ?? {}, v, name);
            if (k === "as")
                this.make();
            else
                this.step = 3;
            return;
        }
        if (k === "again") {
            this.ask = { kind: P.kind, a: { ...P.answers }, name: P.name, text: {} };
            this.step = 3;
            return;
        }
        if (k === "hand") {
            this.step = 5;
            this.note = { level: "info", text: this.t("pp_hold") };
            return;
        }
        if (k === "old") {
            if (this.P.undo())
                this.P.byHand = true;
            this.before = "";
            this.clean();
            this.step = 5;
            return;
        }
        if (k === "yes") {
            this.before = "";
            if (F?.by === "provider") {
                this.step = 5;
                return;
            }
            if (!this.said(P.confirm(this.h.by())))
                return;
            this.keep();
            this.step = 5;
            const n = P.checks().length;
            this.note = n ? { level: "info", text: this.t("pp_yes_but", { n: this.n(n) }) } : { level: "success", text: this.t("pp_confirmed_n", { name: P.name }) };
            return;
        }
        if (k === "stay") {
            this.on.clear();
            this.said(P.stay(this.h.by()), this.t("pp_stays_n", { name: P.name }));
            return;
        }
        if (k === "release") {
            this.said(P.release(this.h.by()));
            return;
        }
        if (k === "open") {
            const m = this.mine[Number(v)];
            if (!m || this.N.half(m, () => this.act(`open:${this.mine.indexOf(m)}`)))
                return;
            this.N.used(m);
            this.P = PlacePlan.from(m.book, this.h.now, (n) => this.t("pp_table_n", { name: this.n(n) }));
            this.had = true;
            this.step = 5;
            this.clean();
            return;
        }
        if (this.N.act(k, v) || this.Q.act(k, v) || this.G.act(k, v) || this.W.act(k, v))
            return;
        if (k === "save") {
            P.save(this.h.by());
            this.keep();
            this.note = { level: "success", text: this.t("pp_saved_n", { name: P.name }) };
            return;
        }
        if (k === "reply") {
            const r = P.answer(this.asked, v, this.box("pv_my_food"));
            if (this.said(r))
                this.note = { level: "success", text: this.t(v === "yes" ? "pp_thanks_yes" : "pp_thanks_no") };
            return;
        }
        if (k === "find") {
            this.asked = this.finding;
            const l = P.find(this.finding);
            this.found = P.parts.find((q) => q.kind === "table" && q.name === l[0]?.table)?.id ?? "";
            const q = this.found ? P.part(this.found) : null;
            if (q)
                this.to = [q.x, q.y];
            this.note = l.length ? { level: "success", text: this.t("pp_found", { table: l.map((x) => x.table).join(", ") }) } : { level: "info", text: this.t("pp_not_found") };
            return;
        }
        if (["day", "come", "help", "shift", "out", "gone", "price", "noprice", "doc"].includes(k) || (k === "floor" && /^\d+$/.test(v))) {
            this.M.act(k, v);
            if (k === "floor")
                this.on.clear();
            return;
        }
        if (F) {
            this.said("fixed");
            return;
        }
        if (this.M.act(k, v)) {
            if (k === "floor")
                this.on.clear();
            return;
        }
        // the layout itself
        if (k === "undo") {
            if (!P.undo())
                this.said("sold");
            this.trim();
        }
        else if (k === "redo") {
            P.redo();
            this.trim();
        }
        else if (k === "many") {
            this.many = !this.many;
            this.marking = null;
            if (!this.many)
                this.on.clear();
        }
        else if (k === "add") {
            const l = P.seen.map(ppAround), x = l.length ? Math.round((Math.min(...l.map((b) => b.x0)) + Math.max(...l.map((b) => b.x1))) / 2) : 0, low = l.length ? Math.max(...l.map((b) => b.y1)) + 24 : 0, id = this.addPart(v, x, 0), q = P.part(id);
            if (q && l.length) {
                q.y += low - ppAround(q).y0;
                q.y = Math.ceil(q.y / 5) * 5;
            }
            if (q)
                this.to = [q.x, q.y];
        }
        else if (k === "pick")
            this.pickPart(v);
        else if (k === "look") {
            this.on = new Set([v]);
            this.many = false;
            const q = P.part(v);
            if (q) {
                this.to = [q.x, q.y];
                P.floor = q.floor ?? 0;
            }
        }
        else if (k === "more")
            this.more = !this.more;
        else if (k === "rename")
            this.renaming = !this.renaming;
        else if (k === "del") {
            if (this.said(P.remove(ids), this.t("pp_deleted")))
                this.on.clear();
        }
        else if (k === "copy") {
            const [c] = p ? P.copy(p.id) : [];
            if (c) {
                this.on = new Set([c]);
                const q = P.part(c);
                this.to = [q.x, q.y];
            }
        }
        else if (k === "copies") {
            const n = pvInt(pvDigits(this.box("pv_copies"))), l = p && n > 0 && n <= LAYOUTS.limits.copies ? P.copy(p.id, n) : [];
            if (this.said(l.length ? "ok" : "number", this.t("pp_copied", { n: this.n(l.length) }))) {
                this.on = new Set([l.at(-1)]);
                const q = P.part(l.at(-1));
                this.to = [q.x, q.y];
            }
        }
        else if (k === "turn") {
            if (p)
                this.said(P.turn(p.id, p.turn + 45));
        }
        else if (k === "lock") {
            if (p)
                this.said(P.lock(p.id, !p.lock), p.lock ? this.t("pp_unlocked") : this.t("pp_locked"));
        }
        else if (k === "nudge")
            this.said(P.move(ids, v === "left" ? -10 : v === "right" ? 10 : 0, v === "up" ? -10 : v === "down" ? 10 : 0));
        else if (k === "line")
            this.said(P.line_up(ids, v));
        else if (k === "spread") {
            const l = P.parts.filter((q) => this.on.has(q.id)), wide = (q) => Math.max(...l.map((z) => z[q])) - Math.min(...l.map((z) => z[q]));
            if (l.length < 3)
                this.note = { level: "info", text: this.t("pp_three") };
            else
                this.said(P.spread(ids, wide("x") >= wide("y") ? "row" : "column"));
        }
        else if (k === "step" && p) {
            const [w = "", d = "1"] = v.split(":"), n = Number(d), S = P.sec(p);
            this.said(w === "rows" ? P.rows(p.id, p.seats.length + n) : w === "seats" ? this.longer(p, n) : w === "chairs" ? P.chairs(p.id, p.chairs + n) : w === "price" ? P.price(p.id, Math.max(0, (S?.price ?? 0) + n * (this.h.minor("1") ?? 1))) : w === "gap" ? P.set(p.id, { gap: Math.max(0, Math.min(LAYOUTS.limits.gap, p.gap + 4 * n)) }) : P.set(p.id, w === "size" ? { size: p.size + 10 * n } : { room: Math.max(0, p.room + 10 * n) }));
        }
        else if (k === "shape" && p)
            this.said(P.set(p.id, { shape: v }));
        else if (k === "colour" && p)
            this.said(P.colour(p.id, Number(v)));
        else if (k === "same" && p)
            this.said(P.same_for_all(p.id), this.t("pp_same_done", { section: P.sec(p)?.name ?? "" }));
        else if (k === "mark") {
            const m = (v === "normal" ? "" : v);
            this.marking = this.marking === m ? null : m;
            this.typed = "";
            this.renaming = false;
        }
        else if (k === "marked")
            this.marking = null;
        else if (k === "fix") {
            if (v === "wheel")
                this.said(P.one_wheel());
            else {
                const n = P.fix().length;
                this.note = n ? { level: "info", text: this.t("pp_left_for_you", { n: this.n(n) }) } : { level: "success", text: this.t("pp_all_right") };
                this.trim();
            }
        }
        else if (k === "version") {
            if (this.said(P.open(Number(v))))
                this.on.clear();
        }
        else if (k === "invite")
            this.listed(this.box("pv_new"));
        else if (k === "place") {
            const n = P.place_all();
            this.note = n ? { level: "warning", text: this.t("pp_c_no_table", { n: this.n(n) }) } : { level: "success", text: this.t("pp_g_all_short") };
        }
        else if (k === "empty")
            this.said(P.stand_all());
        else if (k === "leave") {
            this.said(P.uninvite(v));
            this.picked = "";
        }
        else if (k === "guest")
            this.picked = this.picked === v ? "" : v;
    }
    /** Guests from what was typed or from a file, one on each line: the name, the group and a need. A first line that only names the columns is left out by the person. */
    listed(text) { const l = text.replace(/^\uFEFF/, "").split(/\r?\n/).slice(0, 2000).map((x) => x.split(/[,;،、，；፣\t]/).map((y) => y.trim().replace(/^"|"$/g, ""))).filter((x) => x[0]).map(([name = "", group = "", ...need]) => ({ name: name.slice(0, 60), group: group.slice(0, 40), need: need.filter(Boolean).join(", ").slice(0, 80) })); if (!l.length)
        this.note = { level: "warning", text: this.t("bo_why_name") };
    else {
        this.P.invite(l);
        this.note = { level: "success", text: this.t("pp_g_added", { n: this.n(l.length) }) };
    } }
    box(id) { return typeof document === "undefined" ? "" : (this.root()?.querySelector(`#${id}`)?.value ?? ""); }
    /** One of the person's own, opened; a layout to work on that somebody gives; and this one kept among the own. */
    kept(m) { return PlacePlan.from(m.book, this.h.now, (n) => this.t("pp_table_n", { name: this.n(n) })); }
    /** Somebody else changed this layout since the version this person began with: what both want becomes one, with a question only where they differ. */
    both(base, theirs, by) { this.two = new PlanBoth({ t: this.t, esc: this.h.esc, act: this.h.act, plan: (b) => PlacePlan.from(JSON.stringify(b), this.h.now, (n) => this.t("pp_table_n", { name: this.n(n) })), done: (P) => { const at = this.step; this.work(P); this.step = at === 5 && !P.ok ? 4 : at; this.note = { level: "success", text: this.t("pp_b_in") }; } }, base, JSON.parse(this.P.book), theirs, by); }
    two = null;
    /** A sample of it: another person moved the first part, took another away and gave the layout a new name, while this person moved the first part too. */
    trytwo() { const base = JSON.parse(this.P.book), theirs = JSON.parse(this.P.book), l = theirs.parts.filter((p) => !p.lock); if (!l.length)
        return; l[0].y += 40; const away = l.length > 2 ? l.at(-1).id : ""; theirs.parts = theirs.parts.filter((p) => p.id !== away); theirs.at_table = Object.fromEntries(Object.entries(theirs.at_table).filter(([, t]) => t !== away)); this.P.move([l[0].id], 40, 0); this.both(base, theirs, "Kofi"); }
    work(P) { this.P = PlacePlan.from(P.book, this.h.now, (n) => this.t("pp_table_n", { name: this.n(n) })); this.had = true; this.step = 5; this.before = ""; this.clean(); }
    keepIt() { this.keep(); }
    /** Kept under its name among the person's own; the same name keeps the newest. */
    keep() { const m = { name: this.P.name, kind: this.P.kind, book: this.P.book }, i = this.mine.findIndex((x) => x.name === m.name); const had = i < 0 ? { ...m, last: 0 } : Object.assign(this.mine[i], m); if (i < 0)
        this.mine.unshift(had); this.N.kept(had); }
    /** One seat more or less in every row, each keeping its own length. */
    longer(p, n) { const seats = p.seats.map((x) => Math.max(1, x + n)); if (Math.max(...seats) > LAYOUTS.limits.seats)
        return "number"; return this.P.lengths(p.id, seats); }
    /** A field that was left. */
    set(k, v, on) {
        const p = this.one(), P = this.P, n = pvInt(pvDigits(v));
        this.note = null;
        if (k.startsWith("dsnow_")) {
            this.agreed = on ? k.slice(6) : "";
            return;
        }
        if (k === "priv") {
            this.said(P.invitation(on));
            return;
        }
        if (this.N.set(k, v) || this.Q.set(k, v) || this.G.set(k, v) || this.W.set(k, v) || this.M.set(k, v))
            return;
        if (k === "object") {
            if (v) {
                this.act(`add:ob:${v}`);
                if (v === "other")
                    this.renaming = true;
            }
            return;
        }
        if (k === "most") {
            this.said(P.limit(v.trim() ? n : 0));
            return;
        }
        if (!p)
            return;
        const long = () => { const m = Number(pvDigits(v).replace(",", ".").replace("٫", ".")); return Number.isFinite(m) && m > 0 ? Math.round((m * (P.b.feet ? 30.48 : 100)) / LAYOUTS.unit_cm) : NaN; };
        if (k === "which") {
            const l = this.which(p, v);
            this.typed = "";
            if (!l) {
                this.typed = v;
                this.note = { level: "info", text: this.t("pp_which_help") };
            }
            else
                this.said(P.mark(l, this.marking));
            return;
        }
        if (k === "price") {
            const m = v.trim() ? this.h.minor(v) : 0;
            this.said(m === null ? "number" : P.price(p.id, m));
            return;
        }
        if (k === "title") {
            this.said(P.rename(p.id, v));
            return;
        }
        if (k === "zone") {
            this.said(P.zone(p.id, v));
            return;
        }
        if (k === "smost") {
            this.said(P.section_limit(p.section, v.trim() ? n : 0));
            return;
        }
        if (k === "to_floor") {
            this.M.act("to_floor", `${p.id}:${v}`);
            return;
        }
        this.said(k === "rows" ? P.rows(p.id, n) : k === "cols" ? (n > LAYOUTS.limits.seats ? "number" : P.seats(p.id, n)) : k === "lens" ? (v.trim() ? P.lengths(p.id, pvList(pvDigits(v))) : "ok") : k === "walks" ? P.walks(p.id, pvList(pvDigits(v))) : k === "chairs" ? P.chairs(p.id, n) : k === "wheel" ? P.wheels(p.id, n) : k === "whole" ? P.set(p.id, { whole: v === "table" }) : k === "by" ? P.set(p.id, { by: v }) : k === "shape" ? P.set(p.id, { shape: v }) : k === "w" || k === "h" ? P.set(p.id, { [k]: long(), ...(p.what === "cake" ? { w: long(), h: long() } : {}) }) : P.set(p.id, { [k]: n }));
    }
    trim() { for (const i of this.on)
        if (!this.P.part(i))
            this.on.delete(i); }
    /** True when the page has to be drawn again, because other fields belong to the choice. */
    input(k, value) { if (k.startsWith("see:"))
        return this.see().input(k.slice(4), value); if (k === "say")
        this.words = value.slice(0, 8000); return false; }
    /** A wedding with its guests, some of them without a table yet, and one layout that was kept before. */
    sampleOf(names, groups) { this.had = false; this.mine = []; this.begin("birthday", plKind("birthday").templates[1].answers, "family", this.t("pp_t_birthday_family")); this.make(); this.P.confirm(this.h.by()); this.keep(); this.had = false; this.begin("wedding", { ...plKind("wedding").templates[3].answers, n: 48 }, "small", this.t("pp_my", { kind: this.t("pp_r_wedding") })); this.make(); this.P.invite(names.map((name, i) => ({ name, group: groups[i % 5 < 3 ? 0 : 1], need: "" }))); this.P.place_all(); this.note = null; this.step = 5; this.P.save(this.h.by()); }
    // ---- by hand
    redraw() { if (this.h.draw)
        this.h.draw();
    else
        this.root()?.querySelector("[data-pp-again]")?.click(); }
    root() { return typeof document === "undefined" ? null : document.querySelector(`[data-pp-root="${this.me}"]`); }
    /** How much the whole page is shown smaller or larger. */
    scale() { const b = this.root()?.querySelector("[data-pp-box]"); return b && b.offsetWidth ? b.getBoundingClientRect().width / b.offsetWidth || 1 : 1; }
    spot(x, y, B) { const r = this.root().querySelector(".pp-svg").getBoundingClientRect(); return [B.x + ((x - r.left) / r.width) * B.w, B.y + ((y - r.top) / r.height) * B.h]; }
    over(x, y, q) { const e = this.root()?.querySelector(q); if (!e || e.hidden)
        return false; const r = e.getBoundingClientRect(); return x > r.left && x < r.right && y > r.top && y < r.bottom; }
    /** After every draw: the place where the plan was looked at, the menu beside its part, and the hands. */
    settle() {
        const R = this.root();
        if (!R)
            return;
        const b = R.querySelector("[data-pp-box]");
        if (!b)
            return;
        if (!this.away)
            this.hands();
        b.scrollLeft = this.scroll.x;
        b.scrollTop = this.scroll.y;
        b.onscroll = () => { this.scroll = { x: b.scrollLeft, y: b.scrollTop }; this.menuAt(); };
        if (b.clientWidth > 20 && Math.abs(b.clientWidth - this.wide) > 4)
            this.wide = b.clientWidth;
        const svg = R.querySelector(".pp-svg"), B = pdBox(this.P);
        if (svg && !this.pull)
            svg.innerHTML = pdInner(this.P, this.look());
        const see = this.tab === "see" && !this.P.priv ? this.see() : null, to = see?.to ?? this.to;
        if (see) {
            this.zoom = see.zoom;
            see.to = null;
        }
        this.to = null;
        if (to && svg) {
            const k = svg.getBoundingClientRect().width / this.scale() / B.w;
            b.scrollLeft = (to[0] - B.x) * k - b.clientWidth / 2;
            b.scrollTop = (to[1] - B.y) * k - b.clientHeight / 2;
        }
        const toast = R.querySelector(".pp-toast");
        if (toast && this.note?.level !== "warning") {
            const was = this.note;
            window.setTimeout(() => { toast.remove(); if (this.note === was)
                this.note = null; }, 4500);
        }
        this.menuAt();
        const m = R.querySelector(".pp-menu"), wait = 460 - (Date.now() - this.last.t);
        if (m && wait > 0 && !this.renaming) {
            m.style.pointerEvents = "none";
            window.setTimeout(() => { m.style.pointerEvents = ""; }, wait);
        } // a second press on the part still reaches the part
        const ren = R.querySelector("#pv_name"), g = this.one() ? R.querySelector(`[data-pp="${this.one().id}"]`) : null;
        if (ren && g) {
            const h = R.querySelector(".pp-hold").getBoundingClientRect(), q = g.getBoundingClientRect(), k = this.scale(), x = ((q.left + q.right) / 2 - h.left) / k, y = ((q.top + q.bottom) / 2 - h.top) / k;
            ren.style.left = `${Math.max(116, Math.min(h.width / k - 116, x))}px`;
            ren.style.top = `${Math.max(28, Math.min(h.height / k - 28, y))}px`;
            ren.focus({ preventScroll: true });
            ren.select();
            ren.onblur = () => { if (this.renaming)
                this.named(ren.value); };
        }
    }
    named(v) { const p = this.one(); this.renaming = false; if (p && v.trim() && v.trim() !== this.label(p))
        this.said(this.P.rename(p.id, v)); this.redraw(); }
    menuAt() {
        const R = this.root(), m = R?.querySelector(".pp-menu"), g = this.one();
        if (!R || !m || !g)
            return;
        const H = R.querySelector(".pp-hold"), part = R.querySelector(`[data-pp="${g.id}"]`), k = this.scale();
        if (!part)
            return;
        const h = H.getBoundingClientRect(), r = part.getBoundingClientRect(), box = R.querySelector("[data-pp-box]").getBoundingClientRect(), w = m.offsetWidth, tall = m.offsetHeight, room = h.width / k, clamp = (n, a, z) => Math.max(a, Math.min(z, n));
        let y = (r.top - h.top) / k - tall - 34;
        const under = (r.bottom - h.top) / k + 34, low = (box.bottom - h.top) / k;
        let x = ((r.left + r.right) / 2 - h.left) / k - w / 2;
        if (y < 4) {
            if (under + tall <= low + (room < w + 260 ? tall : 60))
                y = under;
            else {
                const right = (r.right - h.left) / k + 40, left = (r.left - h.left) / k - 40 - w;
                y = clamp((r.top - h.top) / k, 4, Math.max(4, low - tall - 6));
                x = right + w <= room ? right : left >= 0 ? left : room - right > left + w ? right : left;
            }
        }
        m.style.left = `${clamp(x, 6, Math.max(6, room - w - 6))}px`;
        m.style.top = `${clamp(y, 4, Math.max(4, low + 40))}px`;
        m.style.visibility = "visible";
    }
    paint() { const d = this.pull; if (!d || this.due)
        return; this.due = true; requestAnimationFrame(() => { this.due = false; const s = this.root()?.querySelector(".pp-svg"); if (s && this.pull)
        s.innerHTML = pdInner(this.P, this.look(this.pull.box, this.guides)); }); }
    bending = "";
    due = false;
    guides = { x: null, y: null };
    ghost(text, e) { const R = this.root(), g = R?.querySelector(".pp-ghost"); if (!R || !g)
        return; g.hidden = !e; if (!e)
        return; const h = R.querySelector(".pp-hold").getBoundingClientRect(), k = this.scale(); g.textContent = text; g.style.left = `${Math.max(50, Math.min(h.width / k - 50, (e.clientX - h.left) / k))}px`; g.style.top = `${(e.clientY - h.top) / k}px`; }
    free() { return { m: "move", id: "", h: "", x: 0, y: 0, at: [0, 0], ids: [], tried: false, went: false, touch: false, pointer: 0, timer: 0, from: null, guest: "", cash: 0, what: "", box: pdBox(this.P), was: new Set() }; }
    /** One try after another while the hand pulls: the last one stays and is one step for Undo. */
    again(f) { const d = this.pull; if (d.tried)
        this.P.undo(true); const n = this.P.steps.back; f(); d.tried = this.P.steps.back > n; }
    partAt(x, y) { return [...this.P.seen].reverse().find((p) => { const b = ppAround(p); return p.kind !== "thing" && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1; }); }
    tableAt(x, y, B, but = "") { const [a, b] = this.spot(x, y, B); return this.P.seen.find((p) => p.kind === "table" && p.id !== but && Math.hypot(p.x - a, p.y - b) < Math.max(ppTable(p).w, ppTable(p).h) / 2 + 30); }
    hands() {
        const d = document, on = (k, f, o = {}) => d.addEventListener(k, f, o);
        this.away = () => undefined;
        const mine = (e) => { const R = this.root(); return R && e.target instanceof Element && R.contains(e.target) ? R : null; }, look = (e, q) => e.target.closest(q);
        on("pointerdown", (e) => {
            const spot = mine(e) && e.isPrimary && !e.button && look(e, "[data-pm-corner]");
            if (spot) {
                this.M.grab(spot, e);
                return;
            }
            if (!mine(e) || !e.isPrimary || e.button || this.P.fixed || this.renaming)
                return;
            this.skip = false;
            const tray = look(e, "[data-pv-add],[data-pv-guest],[data-pv-price]"), base = { ...this.free(), x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse", pointer: e.pointerId };
            if (tray) {
                const w = (this.pull = { ...base, m: "tray", what: tray.dataset["pvAdd"] ?? "", guest: tray.dataset["pvGuest"] ?? "", cash: Number(tray.dataset["pvPrice"] ?? 0), id: tray.textContent?.trim() ?? "" });
                if (w.touch)
                    w.timer = window.setTimeout(() => { w.timer = 0; }, 220);
                else
                    w.timer = 0;
                return;
            }
            if (this.tab !== "build")
                return;
            const hand = look(e, "[data-h]")?.dataset["h"], grip = look(e, "[data-pv-grip]") && !look(e, "button"), place = look(e, "[data-pl]")?.dataset["pl"] ?? "", part = hand || grip ? this.one()?.id ?? "" : look(e, "[data-pp]")?.dataset["pp"] ?? place.split(":")[0];
            if (!part)
                return;
            const p = this.P.part(part);
            if (!p)
                return;
            const at = this.spot(e.clientX, e.clientY, base.box);
            if (hand) {
                e.preventDefault();
                this.pull = { ...base, m: "hand", h: hand, id: part, at, from: structuredClone(p) };
                return;
            }
            if (this.marking !== null) {
                if (place && this.marking !== "walk" && this.on.has(part)) {
                    e.preventDefault();
                    this.pull = { ...base, m: "paint", id: part, went: true };
                    this.brush(place);
                }
                return;
            }
            if (p.lock)
                return;
            const ids = this.on.has(part) && this.many ? [...this.on] : [part], go = () => { this.pull = { ...base, m: "move", id: part, ids, at, from: structuredClone(p) }; };
            if (base.touch && !grip && !this.on.has(part)) {
                const w = (this.pull = { ...base, m: "wait", id: part });
                w.timer = window.setTimeout(() => { if (this.pull !== w)
                    return; go(); try {
                    navigator.vibrate?.(12);
                }
                catch { /* a phone without it */ } if (!this.many)
                    this.on = new Set([part]); this.paint(); }, 260);
            }
            else
                go();
        });
        on("pointermove", (e) => this.moved(e));
        on("pointerup", (e) => this.dropped(e, true));
        on("pointercancel", (e) => this.dropped(e, false));
        on("touchmove", (e) => { if (this.pinch && e.touches.length === 2) {
            if (e.cancelable)
                e.preventDefault();
            const z = Math.max(100, Math.min(600, Math.round((this.pinch.z * gap(e.touches)) / this.pinch.d))), s = this.root()?.querySelector(".pp-svg");
            this.zoom = z;
            if (s)
                s.style.inlineSize = `${z}%`;
            return;
        } const p = this.pull; if (p && p.m !== "wait" && (p.m !== "tray" || p.went || !p.timer) && e.cancelable)
            e.preventDefault(); }, { passive: false });
        const gap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
        on("touchstart", (e) => { if (e.touches.length === 2 && mine(e) && look(e, "[data-pp-box]")) {
            this.stop();
            this.pinch = { d: Math.max(10, gap(e.touches)), z: this.zoom };
        } }, { passive: true });
        on("touchend", (e) => { if (this.pinch && e.touches.length < 2) {
            this.pinch = null;
            this.redraw();
        } });
        on("change", (e) => { const el = e.target; if (!mine(e))
            return; const k = el.dataset?.["pvSet"], q = el.dataset?.["pvAsk"], g = el.dataset?.["pvSeat"]; const f = el.dataset?.["pvFile"]; if (f) {
            const x = el.files?.[0];
            if (x && f === "layout")
                void x.text().then((y) => { const b = this.N.read(y); if (b) {
                    this.work(PlacePlan.from(JSON.stringify(b)));
                    this.step = 4;
                } this.redraw(); });
            else if (x)
                this.M.file(f, x, (y) => this.listed(y));
            return;
        } if (k) {
            this.set(k, el.value, el.checked);
            const id = el.id;
            this.redraw();
            requestAnimationFrame(() => { if (document.activeElement === document.body)
                this.root()?.querySelector(`#${id}`)?.focus({ preventScroll: true }); });
        }
        else if (g) {
            this.note = null;
            this.sit(g, el.value);
            this.redraw();
        }
        else if (q && q !== "name") {
            if (PV_TICKS.includes(q))
                this.ask.a[q] = el.checked;
            else if (el.tagName === "SELECT")
                this.ask.a[q] = el.value;
        } });
        on("input", (e) => { const el = e.target; if (!mine(e))
            return; const q = el.dataset?.["pvAsk"]; if (q === "name")
            this.ask.name = el.value;
        else if (q && el.type !== "checkbox" && el.tagName === "INPUT")
            this.ask.text[q] = el.value; if (el.id === "pv_find")
            this.finding = el.value; if (el.id === "pv_bend") {
            const p = this.one();
            if (p) {
                const s = this.root()?.querySelector(".pp-svg");
                this.P.undo(this.bending === p.id);
                this.P.set(p.id, { bend: Number(el.value) });
                this.bending = p.id;
                if (s)
                    s.innerHTML = pdInner(this.P, this.look(pdBox(this.P)));
            }
        } });
        on("contextmenu", (e) => { if (mine(e) && this.pull)
            e.preventDefault(); });
        on("click", (e) => { if (!mine(e))
            return; if (this.skip && e.isTrusted) {
            this.skip = false;
            e.preventDefault();
            e.stopPropagation();
            return;
        } const place = this.tab === "see" || this.tab === "day" ? "" : look(e, "[data-pl]")?.dataset["pl"]; if (!place)
            return; const id = place.split(":")[0]; if (this.marking === "walk" && this.on.has(id)) {
            const no = Number(place.split("-").at(-1));
            e.stopPropagation();
            this.said(this.P.walk(id, no));
            this.redraw();
            return;
        } e.stopPropagation(); if (this.marking === null && !this.P.fixed) {
            this.pressed(id);
            this.act(`pick:${id}`);
            this.redraw();
        } }, { capture: true });
        on("click", (e) => { const id = mine(e) ? look(e, "[data-pp]")?.dataset["pp"] : undefined; if (id)
            this.pressed(id); }, { capture: true });
        on("keydown", (e) => { if (!mine(e))
            return; const el = e.target; const at = el.dataset?.["pmCorner"], way = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" }[e.key]; if (at !== undefined && way && !e.defaultPrevented) {
            e.preventDefault();
            this.M.act("corner", at);
            this.M.act("corner_to", way);
            this.redraw();
            return;
        } if (el.id === "pv_name") {
            if (e.key === "Enter") {
                e.preventDefault();
                this.named(el.value);
            }
            else if (e.key === "Escape") {
                e.preventDefault();
                this.renaming = false;
                this.redraw();
            }
            return;
        } if (el.id === "pv_say" && e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            this.act("say");
            this.redraw();
            return;
        } if (el.id === "pv_find" && e.key === "Enter") {
            e.preventDefault();
            this.finding = el.value;
            this.act("find");
            this.redraw();
            return;
        } if (e.key === "Escape" && this.tall) {
            this.act("tall");
            this.redraw();
            return;
        } if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
            return; const part = this.tab === "see" || this.tab === "day" ? null : el.closest("[data-pp]"); if (part && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            const id = part.dataset["pp"];
            this.act(`pick:${id}`);
            this.redraw();
            requestAnimationFrame(() => this.root()?.querySelector(`[data-pp="${id}"]`)?.focus({ preventScroll: true }));
            return;
        } if (part && this.on.size && /^Arrow/.test(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            const id = part.dataset["pp"];
            this.act(`nudge:${e.key.slice(5).toLowerCase()}`);
            this.redraw();
            requestAnimationFrame(() => this.root()?.querySelector(`[data-pp="${id}"]`)?.focus({ preventScroll: true }));
            return;
        } if (part && this.on.size && (e.key === "Delete" || e.key === "Backspace")) {
            e.preventDefault();
            this.act("del");
            this.redraw();
            return;
        } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
            e.preventDefault();
            this.act(e.shiftKey ? "redo" : "undo");
            this.redraw();
        } }, { capture: true });
    }
    /** Two quick presses on one part write its name. */
    pressed(id) { const now = Date.now(); if (this.tab === "build" && !this.many && this.last.id === id && now - this.last.t < 450) {
        this.last = { id: "", t: 0 };
        this.on = new Set([id]);
        window.setTimeout(() => { if (!this.renaming) {
            this.act("rename");
            this.redraw();
        } }, 0);
        return;
    } this.last = { id, t: now }; }
    brush(place) { const d = this.pull, x = this.marking; if (d.was.has(place))
        return; d.was.add(place); this.again(() => this.P.mark([...d.was], x)); this.paint(); }
    stop() { const d = this.pull; if (!d)
        return; window.clearTimeout(d.timer); if (d.tried)
        this.P.undo(true); this.pull = null; this.guides = { x: null, y: null }; this.ghost("", null); const bin = this.root()?.querySelector(".pp-bin"); if (bin)
        bin.hidden = true; }
    moved(e) {
        const d = this.pull, R = this.root();
        if (!d || !R || e.pointerId !== d.pointer)
            return;
        const far = Math.hypot(e.clientX - d.x, e.clientY - d.y), px = (e.clientX - d.x), py = (e.clientY - d.y);
        if (d.m === "wait") {
            if (far > 8) {
                window.clearTimeout(d.timer);
                this.pull = null;
            }
            return;
        }
        if (d.m === "tray") {
            if (!d.went) {
                if (far < 8)
                    return;
                if (d.touch && d.timer && Math.abs(py) < Math.abs(px)) {
                    window.clearTimeout(d.timer);
                    this.pull = null;
                    return;
                }
                d.went = true;
                window.clearTimeout(d.timer);
                d.timer = 0;
            }
            const t = d.guest && this.over(e.clientX, e.clientY, "[data-pp-box]") ? this.tableAt(e.clientX, e.clientY, d.box) : undefined;
            this.ghost(t ? `${d.id} → ${t.name}` : d.id, e);
            return;
        }
        if (!d.went && far < 5)
            return;
        d.went = true;
        R.classList.add("pp-pulling");
        if (d.m === "paint") {
            const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-pl]");
            if (el && el.dataset["pl"].startsWith(`${d.id}:`))
                this.brush(el.dataset["pl"]);
            return;
        }
        const [sx, sy] = this.spot(e.clientX, e.clientY, d.box), o = d.from, P = this.P;
        if (d.m === "move") {
            let dx = sx - d.at[0], dy = sy - d.at[1];
            const lim = 8 * this.unit(), rest = P.seen.filter((q) => !d.ids.includes(q.id)), own = ppAround(o), near = (move, a, z) => { let best = null; for (const b of rest.map(ppAround))
                for (const line of [b[a], (b[a] + b[z]) / 2, b[z]])
                    for (const at of [own[a], (own[a] + own[z]) / 2, own[z]]) {
                        const off = line - at - move;
                        if (Math.abs(off) < lim && (!best || Math.abs(off) < Math.abs(best[0])))
                            best = [off, line];
                    } return best; }, gx = near(dx, "x0", "x1"), gy = near(dy, "y0", "y1");
            if (gx)
                dx += gx[0];
            if (gy)
                dy += gy[0];
            this.guides = { x: gx ? gx[1] : null, y: gy ? gy[1] : null };
            this.again(() => P.move(d.ids, dx, dy));
            const bin = R.querySelector(".pp-bin");
            bin.hidden = false;
            bin.classList.toggle("pp-hot", this.over(e.clientX, e.clientY, ".pp-bin"));
            this.paint();
            return;
        }
        const a = (-o.turn * Math.PI) / 180, ex = sx - d.at[0], ey = sy - d.at[1], lx = ex * Math.cos(a) - ey * Math.sin(a), ly = ex * Math.sin(a) + ey * Math.cos(a), whole = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(n)));
        let say = "";
        if (d.h === "wide") {
            if (o.kind === "rows") {
                const n = Math.round(lx / (34 + o.gap)), seats = o.seats.map((x) => whole(x + n, 1, LAYOUTS.limits.seats));
                this.again(() => P.lengths(o.id, seats));
                say = this.t("pp_n_in_row", { n: this.n(Math.max(...seats)) });
            }
            else if (o.kind === "table") {
                const n = whole(o.chairs + lx / (o.shape === "round" ? 12 : o.shape === "long" ? 17 : 34), 1, LAYOUTS.limits.chairs);
                this.again(() => P.chairs(o.id, n));
                say = this.t("pp_n_chairs", { n: this.n(P.part(o.id).chairs) });
            }
            else {
                const w = whole((o.w + 2 * lx) / 5, 4, 600) * 5;
                this.again(() => P.set(o.id, { w, ...(o.what === "cake" ? { h: w } : {}) }));
                say = this.P.b.feet ? `${this.t("pp_width_ft")}: ${this.metres(w)}` : this.t("pp_wide_n", { n: this.metres(w) });
            }
        }
        if (d.h === "deep") {
            if (o.kind === "rows") {
                const n = whole(o.seats.length + ly / (38 + o.gap), 1, LAYOUTS.limits.rows);
                this.again(() => P.rows(o.id, n));
                say = this.t("pp_n_rows", { n: this.n(n) });
            }
            else {
                const h = whole((o.h + 2 * ly) / 5, 2, 600) * 5;
                this.again(() => P.set(o.id, { h }));
                say = this.P.b.feet ? `${this.t("pp_depth_ft")}: ${this.metres(h)}` : this.t("pp_deep_n", { n: this.metres(h) });
            }
        }
        if (d.h === "bend") {
            const n = whole((o.bend - ly) / 5, 0, LAYOUTS.limits.bend / 5) * 5;
            this.again(() => P.set(o.id, { bend: n }));
            say = this.t("pp_bend_n", { n: this.n(n) });
        }
        if (d.h === "size") {
            const f = Math.hypot(sx - o.x, sy - o.y) / Math.max(8, Math.hypot(d.at[0] - o.x, d.at[1] - o.y)), n = whole((o.size * f) / 5, 10, 60) * 5;
            this.again(() => P.set(o.id, { size: n }));
            say = this.t("pp_size_n", { n: this.n(n) });
        }
        if (d.h === "turn") {
            const n = Math.round((o.turn + ((Math.atan2(sy - o.y, sx - o.x) - Math.atan2(d.at[1] - o.y, d.at[0] - o.x)) * 180) / Math.PI) / 15) * 15;
            this.again(() => P.turn(o.id, n));
            say = this.t("pp_turned_n", { n: this.n(P.part(o.id).turn) });
        }
        if (d.h === "copy") {
            this.again(() => (P.copy(o.id, 1, [o.x + ex, o.y + ey]).length ? "ok" : "none"));
        }
        if (say)
            this.ghost(say, e);
        this.paint();
    }
    dropped(e, good) {
        const d = this.pull;
        if (!d || e.pointerId !== d.pointer)
            return;
        window.clearTimeout(d.timer);
        const bin = good && d.m === "move" && d.went && this.over(e.clientX, e.clientY, ".pp-bin"), R = this.root();
        if (!d.went && d.m !== "paint") {
            this.pull = null;
            return;
        }
        this.skip = true;
        window.setTimeout(() => { this.skip = false; }, 60);
        R?.classList.remove("pp-pulling");
        if (!good || bin) {
            this.stop();
            if (bin) {
                this.on = new Set(d.ids);
                this.act("del");
            }
            this.redraw();
            return;
        }
        this.pull = null;
        this.guides = { x: null, y: null };
        if (d.m === "tray") {
            if (this.over(e.clientX, e.clientY, "[data-pp-box]")) {
                if (d.cash) {
                    const t = this.partAt(...this.spot(e.clientX, e.clientY, d.box));
                    if (t)
                        this.priced(t.id, d.cash);
                    else
                        this.note = { level: "info", text: this.t("pp_price_drop") };
                }
                else if (d.what)
                    this.addPart(d.what, ...this.spot(e.clientX, e.clientY, d.box));
                else {
                    const t = this.tableAt(e.clientX, e.clientY, d.box);
                    if (t) {
                        this.sit(d.guest, t.id);
                        this.picked = "";
                    }
                    else
                        this.note = { level: "info", text: this.t("pp_g_drop") };
                }
            }
        }
        else if (d.m === "move") {
            if (!this.many) {
                this.on = new Set([d.id]);
                this.menu = true;
            }
            const o = d.from, t = d.ids.length === 1 && o.kind === "table" ? this.P.seen.find((q) => q.kind === "table" && q.id !== d.id && Math.hypot(q.x - this.P.part(d.id).x, q.y - this.P.part(d.id).y) < ppTable(q).w * 0.4) : undefined;
            if (t) {
                if (d.tried)
                    this.P.undo(true);
                this.said(this.P.swap(d.id, t.id), this.t("pp_swapped", { a: o.name, b: t.name }));
            }
        }
        else if (d.h === "copy") {
            const c = this.P.parts.at(-1);
            if (d.tried && c)
                this.on = new Set([c.id]);
        }
        this.redraw();
    }
}
