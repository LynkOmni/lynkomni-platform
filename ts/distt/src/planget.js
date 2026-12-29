/** Get What You Need, Find A Hall and Book It All, on the page of the layout maker (LL piece 5: E1, E2, E3, E13, E14, F1; owner locked 26 December 2026; section 8; blueprint
 *  64.12.12): one order with several sellers on ts/src/layoutorder.ts. It opens only when pressed. A seller hears of it when the host presses Send, and then sees the number of
 *  things, the date and the area: never a guest, never the layout. The full price stands before the yes; what is not on LynkOmni is said to be missing. The sellers here are a
 *  sample; the cloud's side is services/layout_orders.py. Words pp_o_ (web/office). */
import { noticeHtml } from "./errorbox.js";
import { pcNeeds } from "./plancount.js";
import { pdBox } from "./plandraw.js";
import { lmShare, lmTerms } from "./layoutmoney.js";
import { LW_LAST, lwInParts, lwOnce, lwSafe, lwSetting } from "./layoutways.js";
import { LAYOUT_MONEY } from "./layoutmoney.generated.js";
import { loFits } from "./layoutfit.js";
import { laMayShow } from "./layoutads.js";
import { lsWorkers } from "./layoutsell.js";
import { loAsk, loBest, loGet, loCancel, loDone, loFail, loGivenBack, loKept, loMore, loOrder, loPaid, loPart, loPay, loReady, loTook, loReplace, loReply, loUnpaid } from "./layoutorder.js";
import { skeletonHtml } from "./placeholder.js";
import { PlanTalk } from "./plantalk.js";
import { scDate, scDay } from "./supplycal.js";
const GT_GROUPS = ["hall", "hire", "van", "cake", "planner", "crew", "rooms", "rides"], GT_WORD = { hall: "pp_o_hall", hire: "pp_o_hire", cake: "pp_cake", rooms: "pp_o_rooms", rides: "pp_o_rides", van: "pp_o_van", planner: "pp_o_planner", crew: "pp_o_crew" }, GT_EARN = { hall: "E2", hire: "E1h", cake: "E1g", rooms: "E3s", rides: "E3r", van: "E14", planner: "E7", crew: "E15" };
const GT_LINKS = ["sellers", "guests", "delivery", "offered", "ads", "chat", "map", "assist", "phone"], GT_OF = { hall: "sellers", hire: "sellers", cake: "sellers", planner: "sellers", crew: "sellers", rooms: "guests", rides: "guests", van: "delivery" };
const GT_CREW = ["setup", "waiter", "security"], GT_ROLE = { setup: "pp_o_r_setup", waiter: "pp_o_r_waiter", security: "pp_o_r_security" };
export const GT_STATE = { chosen: "dv_not_sent", asked: "pp_o_s_asked", agreed: "pp_o_s_yes", refused: "pp_o_s_no", waiting: "pp_o_s_wait", booked: "bo_s_confirmed", done: "of_done", failed: "pp_o_s_failed", cancelled: "bo_s_cancelled" };
const GT_SELLERS = [
    { id: "h1", group: "hall", name: "Lakeside Hall", metres: 3200, stars: 48, free: 30, keep: 3000, hall: { most: 260, w: 3000, h: 2600 }, price: 1000, parts: true }, { id: "h2", group: "hall", name: "Garden Pavilion", metres: 7800, stars: 46, free: 14, keep: 2000, hall: { most: 400, w: 4000, h: 3000 }, price: 1350, parts: true }, { id: "h3", group: "hall", name: "Old Town Room", metres: 900, stars: 44, free: 7, keep: 5000, hall: { most: 90, w: 1400, h: 1200 }, price: 380, parts: true },
    { id: "s1", group: "hire", name: "Bright Party Hire", metres: 5200, stars: 47, free: 7, keep: 2500, bp: 10000, parts: true }, { id: "s2", group: "hire", name: "City Event Things", metres: 11400, stars: 45, free: 3, keep: 5000, bp: 9200, without: ["dance", "stage"] }, { id: "s3", group: "hire", name: "All Tents And Tables", metres: 18000, stars: 49, free: 14, keep: 1000, bp: 10800 },
    { id: "c1", group: "cake", name: "Sweet Corner Bakery", metres: 2400, stars: 49, free: 5, keep: 5000, price: 150 }, { id: "r1", group: "rooms", name: "Hillview Hotel", metres: 1900, stars: 43, free: 2, keep: 10000, price: 500 }, { id: "d1", group: "rides", name: "Green Hills Coach", metres: 4100, stars: 46, free: 1, keep: 10000, price: 100 }, { id: "v1", group: "van", name: "Swift Van", metres: 3000, stars: 48, free: 1, keep: 0, price: 80 },
    { id: "p1", group: "planner", name: "Clear Day Planning", metres: 2900, stars: 48, free: 10, keep: 3000, price: 180 }, { id: "p2", group: "planner", name: "Ama Osei Events", metres: 6100, stars: 47, free: 7, keep: 2000, price: 140 }, { id: "w1", group: "crew", name: "Many Hands Crew", metres: 3300, stars: 46, free: 5, keep: 4000, hour: { setup: 6, waiter: 7, security: 9 } }, { id: "w2", group: "crew", name: "Evening Team", metres: 5600, stars: 48, free: 3, keep: 3000, hour: { setup: 7, waiter: 8, security: 9 } },
];
const GT_SPONSOR = { id: "a1", group: "hire", name: "Grand Event Rentals", metres: 21000, stars: 45, free: 7, keep: 2000, bp: 10400 };
const GT_RIVALS = { h1: "h2", h2: "h1", h3: "h1", s1: "s3", s2: "s1", s3: "s1", p1: "p2", p2: "p1", w1: "w2", w2: "w1" }, GT_CHARGE_BP = 200;
/** Sample rules, only to look at each way; a country's real one comes from its pack. */
const GT_FAILS = { A: "pp_o_w_fa", B: "pp_o_w_fb", C: "pp_o_w_fc" }, GT_PARTS = { A: "pp_o_w_pa", B: "pp_o_w_pb", C: "pp_o_w_pc", D: "pp_o_w_pd" };
const gtWay = (f, p) => ({ fails: { way: f, keep_days: f === "B" ? 30 : null }, parts: { way: p, most_parts: p === "B" ? 3 : null, most_days: p === "B" ? 60 : null, notice: p === "B" ? "sample" : null, withdraw_days: p === "B" ? 14 : null, partner: p === "C" ? "Sample Lender" : null }, confirmed: true });
export class PlanGet {
    h;
    open = false;
    day = "";
    area = "";
    pick = new Map();
    cash = new Set();
    o = null;
    who = new Map();
    asked = 0;
    sure = "";
    tryF = "";
    tryP = "";
    split = new Map();
    read = false;
    takes = new Map();
    had = new Map();
    stopped = new Set();
    talk;
    constructor(h) {
        this.h = h;
        this.talk = new PlanTalk({ ...h, day: () => this.on }, () => this.o, (o) => { this.o = o; });
    }
    clean() { this.open = false; this.gift = false; this.pick.clear(); this.cash.clear(); this.o = null; this.who.clear(); this.split.clear(); this.read = false; this.takes.clear(); this.had.clear(); this.stopped.clear(); this.talk.clean(); this.X?.clean(); }
    get X() { return this.h.orders?.() ?? null; }
    /** What the cloud says of the order, onto this page. */
    sync() {
        const X = this.X;
        if (!X)
            return;
        this.o = X.order;
        if (X.order && loReady(X.order) && this.online)
            X.ready();
        for (const [i, w] of Object.entries(X.plans)) {
            this.takes.set(i, w.takes);
            this.had.set(i, w.takes.filter((x) => x.state === "taken").length || 1);
            if (w.stopped)
                this.stopped.add(i);
        }
        this.talk.talks.clear();
        for (const [i, x] of Object.entries(X.talks))
            this.talk.talks.set(i, x);
        for (const x of X.inbox)
            if (x.talk)
                this.talk.talks.set(x.ref, x.talk);
        if (X.order?.parts.some((p) => p.state === "booked") && !this.told) {
            this.told = true;
            const d = this.on;
            if (d !== null)
                this.h.kept(d);
        }
    }
    told = false;
    /** One seller for a part, also when only its order is known here. */
    seller(p) { const g = GT_GROUPS.find((x) => GT_EARN[x] === p.earning) ?? "hire"; return this.who.get(p.id) ?? { id: p.seller, group: g, name: this.h.t(GT_WORD[g]), metres: 0, stars: 0, free: 0, keep: p.keep_bp, price: p.amount }; }
    ask() { return { day: this.on, need: this.size(), needs: this.needs(), people: this.team(), quarters: this.hours * 4 }; }
    real(g) { const l = this.X?.offers[g] ?? []; return l.map((o) => ({ id: o.id, group: g, name: o.name || this.h.t(GT_WORD[g]), metres: o.metres, stars: o.stars, free: o.free_days, keep: o.keep_bp, price: o.price, parts: o.parts, real: o, ...(o.most ? { hall: { most: o.most, w: 0, h: 0 } } : {}) })); }
    /** This country's own way, or the last one of each while nobody confirmed it. */
    get way() { if (this.X)
        return lwSetting(Object.values(this.X.plans).find((x) => x.setting)?.setting ?? LW_LAST); const w = lwSetting(this.h.way?.() ?? LW_LAST); return this.tryF || this.tryP ? gtWay(this.tryF || w.fails.way, this.tryP || w.parts.way) : w; }
    plan(p) { if (this.X)
        return this.takes.get(p.id) ?? [{ day: Math.floor(this.h.now() / 86400), amount: p.amount, how: "online", keep: 0 }]; const t = Math.floor(this.h.now() / 86400), d = Math.max(t, this.on ?? t), n = this.split.get(p.id) ?? 0; return (n && this.seller(p).parts ? lwInParts(this.way, p.amount, t, d, n) : null) ?? lwOnce(this.way, p.amount, t, d); }
    get limits() { return this.way.parts.way === "B" && !!this.o?.parts.some((p) => p.state === "agreed" && p.pay === "online" && (this.split.get(p.id) ?? 0) > 1 && this.seller(p).parts); }
    get unit() { return this.X ? 1 : this.h.unit() ?? 0; }
    needs() { return pcNeeds(this.h.P()); }
    get people() { return Math.max(1, this.h.P().totals().places); }
    size() { const b = pdBox(this.h.P(), 0); return { people: this.people, w: Math.ceil(b.w), h: Math.ceil(b.h) }; }
    has(s) { if (s.real) {
        const l = this.needs();
        return (s.real.has ?? []).flatMap((i) => (l[i] ? [l[i]] : []));
    } return this.needs().filter((x) => !s.without?.includes(x.item) && this.h.price(x) !== undefined); }
    /** The full price of one seller for this layout; null when nothing of it is there. */
    cost(s) { if (s.real)
        return s.real.price; if (s.hour) {
        const ask = this.team(), rates = Object.fromEntries(GT_CREW.map((r) => [r, s.hour[r] * this.unit]));
        try {
            return Math.round(lsWorkers(rates, ask, this.hours * 4) / this.unit) * this.unit;
        }
        catch {
            return null;
        }
    } if (s.group !== "hire")
        return (s.price ?? 0) * this.unit || null; const l = this.has(s); return l.length ? Math.round((l.reduce((a, x) => a + x.n * this.h.price(x), 0) * s.bp) / 10000 / this.unit) * this.unit : null; }
    /** How many of each kind of worker and for how long, as the host typed it. */
    crew = new Map([["setup", 4], ["waiter", 6], ["security", 2]]);
    hours = 5;
    team() { return Object.fromEntries([...this.crew].filter(([, n]) => n > 0)); }
    /** Who can do it, in the usual order: what fits, how near, the price and how well rated. */
    list(g) {
        if (this.X)
            return this.real(g);
        if (!this.unit)
            return [];
        const need = this.size(), l = GT_SELLERS.filter((s) => s.group === g).flatMap((s) => { const price = this.cost(s), unfit = s.hall ? loFits(s.hall, need) : g === "hire" ? 10000 - Math.floor((this.has(s).length * 10000) / Math.max(1, this.needs().length)) : 0; return price === null || unfit === null ? [] : [{ s, unfit, price }]; });
        return loBest(l.map((x) => ({ id: x.s.id, unfit: x.unfit, metres: x.s.metres, price: x.price, stars: x.s.stars }))).map((i) => GT_SELLERS.find((s) => s.id === i));
    }
    get on() { const d = scDay(this.day); return Number.isInteger(d) && d >= Math.floor(this.h.now() / 86400) ? d : null; }
    part(s, id, instead = "") { const d = this.on; return loPart(id, GT_EARN[s.group], s.id, this.cost(s), { pay: this.cash.has(s.group) ? "cash" : "online", free_until: Math.max(0, d - s.free), keep_bp: s.keep, of: s.group === "van" ? "hire" : "", instead }); }
    chosen() { return this.groups().flatMap((g) => { const s = (this.X ? this.real(g) : [...GT_SELLERS, GT_SPONSOR]).find((x) => x.id === this.pick.get(g)); return s && (g !== "van" || this.pick.get("hire")) ? [s] : []; }); }
    card(x) { return `<section class="of-form pp-wide pp-get"><h2>${this.h.e(this.h.t("pp_o_h"))}</h2>${x}</section>`; }
    note(k, v) { return `<p class="note">${this.h.e(this.h.t(k, v))}</p>`; }
    km(m) { return this.h.t("vf_away", { n: new Intl.NumberFormat(this.h.lang(), { maximumFractionDigits: 1 }).format(m / 1000) }); }
    rule(p) { const t = this.h.t; return p.keep_bp ? t("pp_o_rule", { day: this.date(p.free_until), amount: this.h.money(loKept({ ...p, pay: "online" }, p.free_until + 1)) }) : t("pp_o_rule0"); }
    date(d) { return new Intl.DateTimeFormat(this.h.lang(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d * 86_400_000); }
    // ---- what it works with (LL piece 11; services/layout_links.py): each switched off by the business, and the layout still works alone
    off = new Set();
    q = "";
    said = new Map();
    get online() { return this.h.online?.() ?? true; }
    /** Why an order cannot go out now, for the button that waits. */
    net(x = "") { return this.online ? x : ` disabled data-why="${this.h.e(this.h.t("pp_o_offline"))}"`; }
    groups() { return GT_GROUPS.filter((g) => !this.off.has(GT_OF[g]) && (!this.X || ["hall", "hire", "planner", "crew"].includes(g))); }
    linked = false;
    linksHtml() { const { t, e } = this.h, X = this.X; if (X && this.showLinks && !this.linked && this.online) {
        this.linked = true;
        void X.say("links").then((r) => { if (r)
            this.links(r);
        else
            this.linked = false; });
    } return `<details class="of-form pp-wide pp-links"${this.showLinks ? " open" : ""}><summary data-act="${e(this.h.act)}:getlinks">${e(t("pp_l_h"))}</summary><p class="note">${e(t("pp_l_how"))}</p><div class="pp-ticks" data-order="fixed" data-why="most_used">${GT_LINKS.map((l) => `<label class="pp-tick" for="pv_getlink_${l}"><input type="checkbox" id="pv_getlink_${l}" data-pv-set="getlink_${l}"${this.off.has(l) ? "" : " checked"}><span>${e(l === "chat" ? "LynkChat" : l === "map" ? "LynkMap" : l === "assist" ? "LynkAssist" : t(`pp_l_${l}`))}</span></label>`).join("")}</div></details>`; }
    links(r) { this.off.clear(); for (const x of r["off"])
        this.off.add(x); }
    showLinks = false;
    /** One question to a seller, in LynkChat. The seller sees the request that it already has, and nobody's name. */
    question(p) { const { t, e, btn, field } = this.h; if (this.X || this.off.has("chat") || !["asked", "agreed", "booked"].includes(p.state))
        return ""; const had = this.said.get(p.id); return had ? `<p class="note">${e(t("pp_o_q_sent"))}</p><blockquote class="pp-q" data-names="off">${e(had)}</blockquote>` : this.q === p.id ? `<div class="acl-form">${field(`getq_${p.id}`, "cu_ask", "", t("pp_o_q_eg"), "")}</div>` : `<div class="acl-acts">${btn(`getq:${p.id}`, "pp_o_q", "secondary", this.net())}</div>`; }
    // ---- paid places (LL piece 10): labelled, under the normal list, never in its order; and offers that a brand pays for
    gift = false;
    paid(g, sel, row) {
        if (this.X || g !== "hire" || this.off.has("ads") || !laMayShow("E9", this.h.P().kind, { answers: this.h.P().answers, tier: this.h.tier?.() ?? "free" }))
            return "";
        const s = GT_SPONSOR;
        if (this.cost(s) === null)
            return "";
        void sel;
        return `<div class="pp-paid"><p class="pp-cap"><span class="pp-ad">${this.h.e(this.h.t("pp_o_ad"))}</span> ${this.h.e(this.h.t("pp_o_ad_how"))}</p>${row(s)}</div>`;
    }
    brand() {
        const P = this.h.P(), { t, e, btn } = this.h;
        if (this.X || this.off.has("ads") || P.kind !== "wedding" && P.kind !== "birthday" && P.kind !== "conference" || !laMayShow("E8", P.kind, { answers: P.answers }))
            return "";
        return `<section class="pp-brand"><h3 class="pp-cap"><span class="pp-ad">${e(t("pp_o_ad"))}</span> ${e(t("pp_o_offers"))}</h3>${this.note("pp_o_offers_how")}<div class="pp-part"><div><span><strong data-names="off">Baobab Lemonade</strong><br><span class="note">${e(t("pp_o_gift", { n: this.h.n(this.people) }))}</span></span>${this.gift ? `<span class="pp-state pp-st-booked">${e(t("pp_o_gift_has"))}</span>` : ""}</div><div class="acl-acts">${btn("getgift", this.gift ? "of_cancel" : "pp_o_gift_take")}</div></div></section>`;
    }
    html() {
        const { t, e, n, money, btn } = this.h, X = this.X;
        this.sync();
        if (!this.needs().length)
            return "";
        if (!this.o && !this.groups().length)
            return "";
        if (!this.open && !this.o)
            return this.card(`${this.note("pp_o_how")}<div class="acl-acts">${btn("getopen:1", "pp_o_h", "primary")}</div>`);
        if (!this.unit)
            return this.card(noticeHtml(t, { level: "info", text: t("pp_o_none") }));
        if (this.o)
            return this.card(this.order(this.o));
        if (!this.day)
            this.day = scDate(Math.floor(this.h.now() / 86400) + 60);
        if (X && this.on !== null && this.online)
            X.look(this.ask());
        const groups = this.groups().filter((g) => g !== "van" || this.pick.get("hire")).map((g) => {
            const l = this.list(g), sel = (this.pick.get(g) ?? "").replace("none", ""), row = (id, name, line, price) => `<label class="pp-offer"><input type="radio" id="pvg_${g}_${e(id)}" name="pvg_${g}" data-pv-set="getpick_${g}" value="${e(id)}"${sel === id ? " checked" : ""}><span><strong${id ? ' data-names="off"' : ""}>${e(name)}</strong>${line ? `<br><span class="note">${e(line)}</span>` : ""}</span><b>${e(price)}</b></label>`;
            const crew = g !== "crew" ? "" : `<div class="pp-crew">${GT_CREW.map((r) => this.h.field(`getcrew_${r}`, GT_ROLE[r], String(this.crew.get(r) ?? 0), "4", ' inputmode="numeric"')).join("")}${this.h.field("gethours", "co_unit_hours", String(this.hours), "5", ' inputmode="numeric"')}</div>${this.note("pp_o_adults")}`;
            const line = (s) => [s.metres ? this.km(s.metres) : "", s.hall ? t("pp_o_most", { n: n(s.hall.most) }) : g === "hire" ? t("pp_o_has", { a: n(this.has(s).length), b: n(this.needs().length) }) : "", s.stars ? t("bo_stars_n", { n: new Intl.NumberFormat(this.h.lang(), { minimumFractionDigits: 1 }).format(s.stars / 10) }) : ""].filter(Boolean).join(" · ");
            return `<fieldset class="pp-offers" data-order="fixed" data-why="most_used"><legend>${e(t(GT_WORD[g]))}</legend>${crew}${l.map((s) => row(s.id, s.name, line(s), money(this.cost(s)))).join("") || noticeHtml(t, { level: "info", text: t("pp_o_nobody") })}${row("", t(g === "van" ? "pp_o_own" : ["planner", "crew", "rooms", "rides"].includes(g) ? "fw_out_skipped" : "pp_o_have"), "", "")}${this.paid(g, sel, (s) => row(s.id, s.name, line(s), money(this.cost(s))))}</fieldset>`;
        }).join("");
        if (X?.waiting)
            return this.card(`${this.note("pp_o_how")}<div data-wait-area>${skeletonHtml("list", t("loading"))}</div>`);
        const l = this.chosen(), sum = l.reduce((a, s) => a + this.cost(s), 0), bad = this.on === null;
        return this.card(`${this.note("pp_o_how")}<div class="acl-form">${this.h.field("getday", "of_col_date", this.day, this.day, ' inputmode="numeric"')}${this.h.field("getarea", "pp_o_where", this.area, "Lakeside", "")}</div>${bad ? noticeHtml(t, { level: "warning", text: t("sy_w_late") }) : ""}<div class="pp-groups">${groups}</div>${this.brand()}<div class="pp-due"><span>${e(t("pp_o_total"))}</span><strong>${e(money(sum))}</strong></div>${X && l.length ? `<div class="acl-form">${l.map((s) => this.how(s.group, s.name, this.cash.has(s.group) ? "cash" : "online")).join("")}</div>` : ""}${noticeHtml(t, { level: "info", text: t("pp_o_see") })}<div class="acl-acts">${this.h.raw("getsend", t("pp_o_send", { n: n(l.length) }), "primary", l.length && !bad ? this.net() : ` disabled data-why="${e(t(bad ? "sy_w_late" : "pp_w_nothing"))}"`)}${btn("getopen:0", "pp_s_not")}</div>`);
    }
    how(id, name, v) { const { t, e } = this.h; return this.h.select(`getcash_${id}`, "", [["online", t("cc_status_online")], ["cash", t("pp_o_cash")]], v).replace("<span></span>", `<span data-names="off">${e(name)}</span>`); }
    order(o) {
        const { t, e, money, btn, raw } = this.h, X = this.X, asked = !X && o.parts.some((p) => p.state === "asked"), fresh = o.parts.filter((p) => p.state === "chosen"), agreed = o.parts.filter((p) => p.state === "agreed"), due = agreed.reduce((a, p) => a + p.amount, 0), hand = o.parts.filter((p) => p.pay === "cash" && !["refused", "failed", "cancelled"].includes(p.state)).reduce((a, p) => a + p.amount, 0);
        const row = (p) => {
            const s = this.seller(p), mine = this.partner(p), open = mine - p.back, other = (p.state === "failed" || p.state === "refused") && !o.parts.some((q) => q.instead === p.id && !["refused", "failed", "cancelled"].includes(q.state)) ? this.other(s) : null, d = other ? this.cost(other) - p.amount : 0;
            const more = (x) => (x ? t(x > 0 ? "pp_o_more" : "pp_o_less", { amount: money(Math.abs(x)) }) : t("pp_o_same")), over = this.talk.over(p.id), acts = [!X && p.state === "booked" && !over ? raw(`getfail:${p.id}`, t("pp_o_try_fail"), "secondary") : "", p.state === "booked" && ["E7", "E15"].includes(p.earning) ? btn(`getgood:${p.id}`, "pp_o_good") : "", p.state === "booked" && !over ? btn(`getdrop:${p.id}`, "of_cancel") : ""].join("");
            return `<li class="pp-part"><div><span><strong data-names="off">${e(s.name)}</strong><br><span class="note">${e(t(GT_WORD[s.group]))}${p.pay === "cash" ? ` · ${e(t("pp_o_cash"))}` : ""}</span></span><b>${e(money(p.amount))}</b></div><p class="pp-state pp-st-${p.state}">${e(t(GT_STATE[p.state]))}${p.instead ? ` · ${e(more(loMore(o, p.id)))}` : ""}</p>${["agreed", "booked", "chosen", "asked"].includes(p.state) ? `<p class="note">${e(this.rule(p))}</p>` : ""}${mine ? noticeHtml(t, { level: open > 0 ? "info" : "success", text: t(open > 0 ? "pp_o_back" : "pp_o_back_done", { amount: money(mine) }) }) : ""}${p.owed > mine ? noticeHtml(t, { level: "warning", text: t("pp_o_debt", { amount: money(p.owed - mine) }) }) : ""}${other ? `<div class="pp-other"><p class="note">${e(t("pp_o_other"))}</p><p><strong data-names="off">${e(other.name)}</strong> ${e(money(this.cost(other)))} · ${e(more(d))}</p>${btn(`getnew:${p.id}`, "pp_o_take", "primary")}</div>` : ""}${this.later(p)}${this.sure === p.id ? `${noticeHtml(t, { level: "warning", text: t("pp_o_drop", { amount: money(p.pay === "cash" ? 0 : p.amount - loKept(p, Math.floor(this.h.now() / 86400))) }) })}<div class="acl-acts">${btn(`getsure:${p.id}`, "acl_yes", "primary")}${btn("getsure:", "acl_no")}</div>` : acts ? `<div class="acl-acts">${acts}</div>` : ""}${this.talk.html(p)}${this.question(p)}</li>`;
        };
        const pay = loReady(o) ? `<div class="pp-due"><span>${e(t("pp_o_total"))}</span><strong>${e(money(due))}</strong></div>${hand ? this.note("pp_o_hand", { amount: money(hand) }) : ""}<div class="acl-form">${X ? "" : this.h.select("gettryf", "pp_o_try_way", LAYOUT_MONEY.ways.fails.map((f) => [f, t(GT_FAILS[f])]), this.way.fails.way)}${X ? "" : this.h.select("gettryp", "pp_o_parts", LAYOUT_MONEY.ways.parts.map((f) => [f, t(GT_PARTS[f])]), this.way.parts.way)}</div><ul class="pp-parts">${agreed.map((p) => this.howPaid(p)).join("")}</ul>${this.way.parts.way === "C" ? noticeHtml(t, { level: "info", text: t("pp_o_lender", { name: this.way.parts.partner ?? "" }) }) : ""}${this.limits ? `${noticeHtml(t, { level: "info", text: t("pp_o_step", { n: this.h.n(this.way.parts.withdraw_days ?? 0) }) })}<label class="pp-tick" for="pv_getread"><input type="checkbox" id="pv_getread" data-pv-set="getread"${this.read ? " checked" : ""}><span>${e(t("pp_o_read"))}</span></label>` : ""}<div class="acl-form">${X ? "" : agreed.map((p) => this.how(p.id, this.seller(p).name, p.pay)).join("")}</div><div class="acl-acts">${raw(`getpay:${due}`, t("pp_o_pay", { amount: money(agreed.reduce((a, p) => a + (p.pay === "online" ? this.plan(p)[0].amount : 0), 0)) }), "primary", this.limits && !this.read ? ` disabled data-why="${e(t("pp_o_read"))}"` : this.net())}</div>${this.note("pp_o_same_total")}${X ? "" : this.note("pp_o_test")}` : "";
        return `<ul class="pp-parts">${o.parts.map(row).join("")}</ul>${fresh.length ? `<div class="acl-acts">${raw("getask", t("pp_o_send", { n: this.h.n(fresh.length) }), "primary", this.net())}</div>` : ""}${asked ? `<div class="acl-acts">${btn("getyes", "pp_o_try_yes")}</div>` : ""}${pay}${o.due ? noticeHtml(t, { level: "info", text: t("pp_o_s_wait") }) : ""}${o.parts.some((p) => p.state === "booked") ? this.note("pp_o_kept") : ""}<div class="acl-acts">${btn("getend", "gr_close")}</div>`;
    }
    /** What is taken on which day, and what happens to it when the seller does not come: said before the yes. */
    howPaid(p) {
        const { t, e, money } = this.h, s = this.seller(p), head = `<div><strong data-names="off">${e(s.name)}</strong><b>${e(money(p.amount))}</b></div>`;
        if (p.pay === "cash")
            return `<li class="pp-part">${head}<p class="note">${e(t("pp_o_cash"))}</p></li>`;
        const l = this.plan(p), safe = lwSafe(l.filter((x) => x.how === "online"), l.length);
        const can = s.parts && (this.way.parts.way === "A" || this.way.parts.way === "B");
        return `<li class="pp-part">${head}<ul class="pp-takes">${l.map((x, i) => this.takeRow(x, i === 0)).join("")}</ul>${safe.back ? `<p class="note">${e(t("pp_o_keeps", { amount: money(safe.back) }))}</p>` : ""}${safe.owes ? `<p class="note">${e(t("pp_o_owes", { amount: money(safe.owes) }))}</p>` : ""}${can ? this.h.select(`getsplit_${p.id}`, "pp_o_parts", [["0", t("pp_o_all")], ...[2, 3, 4].map((n) => [String(n), t("pp_o_n", { n: this.h.n(n) })])], String(this.split.get(p.id) ?? 0)) : ""}</li>`;
    }
    /** What the partner gives back at once; the rest is the failed seller's own debt, and is said to be that. */
    partner(p) { if (this.X)
        return p.owed; const l = this.takes.get(p.id); return !l || p.state !== "failed" ? p.owed : Math.min(p.owed, lwSafe(l, this.had.get(p.id) ?? 1).back); }
    takeRow(x, now, done = false) { const { t, e, money } = this.h; return `<li><span>${e(now ? t("fc_col_now") : this.date(x.day))}${x.how === "person" ? ` · ${e(t("pp_o_cash"))}` : ""}${done ? ` · ${e(t("of_state_paid"))}` : ""}</span><b>${e(money(x.amount))}</b></li>`; }
    /** The later parts of something that is booked, which the host can stop and then pays by hand. */
    later(p) {
        const l = this.takes.get(p.id);
        if (!l || l.length < 2 || p.state !== "booked")
            return "";
        const { t, e, btn } = this.h, had = this.had.get(p.id) ?? 1, next = l[had], more = next?.how === "online";
        return `<ul class="pp-takes">${l.map((x, i) => this.takeRow(x, false, i < had)).join("")}</ul>${this.stopped.has(p.id) ? `<p class="note">${e(t("pp_o_stopped"))}</p>` : ""}${more ? `<div class="acl-acts">${this.X ? "" : btn(`getnext:${p.id}`, this.stopped.has(p.id) ? "of_do_pay_all" : "pp_o_try_next")}${this.stopped.has(p.id) ? "" : btn(`getstop:${p.id}`, "pp_o_stop")}</div>` : ""}`;
    }
    other(s) { if (this.X)
        return this.real(s.group).find((x) => x.real.seller !== s.id && x.real.seller !== s.real?.seller && ![...this.who.values()].some((y) => y.id === x.id)) ?? null; if (s.group === "van")
        return this.hire() ? s : null; const x = GT_SELLERS.find((y) => y.id === GT_RIVALS[s.id]); return x && this.cost(x) !== null && (!x.hall || loFits(x.hall, this.size()) !== null) && ![...this.who.values()].includes(x) ? x : null; }
    /** The hire that still stands, for its delivery. */
    hire() { return this.o?.parts.find((p) => p.earning === "E1h" && !["refused", "failed", "cancelled"].includes(p.state))?.id ?? ""; }
    /** What each seller is shown: counts, date and area, and its own four figures. */
    requests() { const X = this.X; if (X) {
        X.first();
        this.sync();
        return X.inbox.map((x) => ({ ref: x.ref, title: this.h.t(GT_WORD[GT_GROUPS.find((g) => GT_EARN[g] === x.earning) ?? "hire"]), day: x.day, area: x.area, n: x.people, things: x.things.map((y) => `${this.h.n(y.n)} × ${this.h.name(y)}`), terms: x.terms, state: x.state, ...(x.talk ? { talk: x.talk } : {}) }));
    } const o = this.o; return !o ? [] : o.parts.filter((p) => ["asked", "agreed", "booked", "waiting"].includes(p.state) || this.talk.talks.has(p.id)).map((p) => { const s = this.seller(p); return { ref: p.id, title: this.h.t(GT_WORD[s.group]), day: this.on ?? 0, area: this.area, n: this.people, things: s.group === "hire" || s.group === "van" ? this.has(s.group === "van" ? this.who.get("hire") : s).map((x) => `${this.h.n(x.n)} × ${this.h.name(x)}`) : [], terms: lmTerms(p.amount, lmShare(p.earning, p.amount), p.pay === "online" ? Math.round((p.amount * GT_CHARGE_BP) / 10000) : 0), state: p.state, talk: this.talk.talks.get(p.id) }; }); }
    /** A seller's own answer. */
    answer(id, yes) { if (this.X) {
        void this.X.reply(id, yes);
        return;
    } if (this.o?.parts.some((p) => p.id === id && p.state === "asked"))
        this.o = loReply(this.o, id, yes); }
    /** The payment partner's answer, which the page plays as a practice partner: only then a part is booked. */
    settle(ok = true) { const o = this.o; if (!o)
        return; if (o.due)
        this.o = ok ? loPaid(o, `p${++this.asked}`, o.due) : loUnpaid(o);
    else
        for (const p of o.parts)
            if (this.partner(p) > p.back)
                this.o = loGivenBack(this.o, p.id, `b${++this.asked}`, this.partner(p) - p.back); if (this.o.parts.some((p) => p.state === "booked") && this.on !== null)
        this.h.kept(this.on); }
    /** The partner that this page plays answers after a moment. */
    going = false;
    wait(then) { const X = this.X; if (X) {
        const o = X.order;
        if (!o || this.going || typeof window === "undefined" || !o.parts.some((p) => p.state === "asked" || p.state === "waiting" || p.owed > p.back))
            return;
        this.going = true;
        window.setTimeout(() => { this.going = false; if (this.online)
            void X.see(); }, 15_000);
        return;
    } if (!this.waits || this.going || typeof window === "undefined")
        return; this.going = true; window.setTimeout(() => { this.going = false; this.settle(); then(); }, 1500); }
    get waits() { return !this.X && !!this.o && (this.o.due > 0 || this.o.parts.some((p) => this.partner(p) > p.back)); }
    act(k, v) {
        const t = this.h.t, X = this.X;
        if (X && k.startsWith("get") && this.send(X, k, v))
            return true;
        if (this.talk.act(k, v))
            return true;
        if (k === "getlinks") {
            this.showLinks = !this.showLinks;
            return true;
        }
        if (k === "getq") {
            this.q = v;
            return true;
        }
        if (k === "getgift") {
            this.gift = !this.gift;
            return true;
        }
        if (k === "getopen") {
            this.open = v === "1";
            return true;
        }
        if (k === "getsend") {
            const l = this.chosen();
            if (!l.length || this.on === null)
                return true;
            const id = (s) => s.group;
            this.who = new Map(l.map((s) => [id(s), s]));
            this.o = loAsk(loOrder(`g${++this.asked}`, "", l.map((s) => this.part(s, id(s)))));
            return true;
        }
        const o = this.o;
        if (!o)
            return false;
        if (k === "getask") {
            this.o = loAsk(o);
            return true;
        }
        if (k === "getyes") {
            for (const p of o.parts)
                this.answer(p.id, true);
            return true;
        }
        if (k === "getend") {
            this.clean();
            return true;
        }
        if (k === "getpay") {
            if (this.limits && !this.read)
                return true;
            this.takes.clear();
            for (const p of o.parts)
                if (p.state === "agreed" && p.pay === "online") {
                    this.takes.set(p.id, this.plan(p));
                    this.had.set(p.id, 1);
                }
            try {
                this.o = loPay({ ...o, parts: o.parts.map((p) => (this.takes.has(p.id) ? { ...p, now: this.takes.get(p.id)[0].amount } : p)) }, Number(v));
                if (!this.o.due)
                    this.settle();
            }
            catch {
                this.h.tell("warning", t("sd_why_state"));
            }
            return true;
        }
        if (k === "getstop") {
            this.stopped.add(v);
            return true;
        }
        if (k === "getnext") {
            const l = this.takes.get(v), i = this.had.get(v) ?? 1, x = l?.[i];
            if (x?.how === "online") {
                this.o = loTook(o, v, `n${++this.asked}`, x.amount);
                this.had.set(v, i + 1);
            }
            return true;
        }
        if (k === "getfail") {
            this.o = loFail(o, v);
            return true;
        }
        if (k === "getgood") {
            this.o = loDone(o, v);
            return true;
        }
        if (k === "getdrop") {
            this.sure = v;
            return true;
        }
        if (k === "getsure") {
            this.sure = "";
            if (v)
                this.o = loCancel(o, v, Math.floor(this.h.now() / 86400));
            return true;
        }
        if (k === "getnew") {
            const s = this.other(this.who.get(v));
            if (s) {
                const id = `${s.group}${this.who.size}`;
                this.o = loReplace(o, v, { ...this.part(s, id, v), of: s.group === "van" ? this.hire() : "" });
                this.who.set(id, s);
            }
            return true;
        }
        return false;
    }
    /** On a real page every press goes to the cloud, and the page changes when it has answered. */
    send(X, k, v) {
        if (X.busy && ["getsend", "getask", "getpay", "getsure", "getnew", "getgood", "getclaim", "gettake", "getstop", "getout"].includes(k))
            return true;
        const o = X.order;
        if (k === "getsend") {
            const l = this.chosen();
            if (l.length && this.on !== null) {
                this.who = new Map(l.map((s) => [s.group, s]));
                this.told = false;
                void X.send({ ...this.ask(), area: this.area, layout: this.h.layout?.() }, l.map((s) => ({ id: s.group, offer: s.real, pay: this.cash.has(s.group) ? "cash" : "online" })));
            }
            return true;
        }
        if (!o)
            return false;
        if (k === "getask") {
            void X.again();
            return true;
        }
        if (k === "getpay") {
            if (!this.limits || this.read)
                void X.pay(Number(v), Object.fromEntries(this.split), this.read);
            return true;
        }
        if (k === "getsure") {
            this.sure = "";
            if (v)
                void X.cancel(v);
            return true;
        }
        if (k === "getnew") {
            const s = this.other(this.seller(loGet(o, v)));
            if (s)
                void X.other(v, s.real).then((id) => { if (id)
                    this.who.set(id, s); });
            return true;
        }
        if (k === "getgood") {
            void X.good(v);
            return true;
        }
        if (k === "getstop") {
            void X.byHand(v);
            return true;
        }
        return ["getyes", "getfail", "getnext"].includes(k);
    }
    set(k, v) {
        if (this.talk.set(k, v))
            return true;
        if (k === "getday") {
            this.day = v.trim();
            return true;
        }
        if (k.startsWith("getlink_")) {
            const l = k.slice(8);
            if (this.X) {
                void this.X.say("link", { link: l, on: this.off.has(l) }).then((r) => { if (r)
                    this.links(r); });
                this.showLinks = true;
                return true;
            }
            if (this.off.has(l))
                this.off.delete(l);
            else
                this.off.add(l);
            this.showLinks = true;
            return true;
        }
        if (k.startsWith("getq_")) {
            const x = v.trim().slice(0, 300);
            if (x) {
                this.said.set(k.slice(5), x);
                this.q = "";
            }
            return true;
        }
        if (k === "gethours") {
            const n = Number(v);
            if (Number.isInteger(n) && n >= 1 && n <= 24)
                this.hours = n;
            return true;
        }
        if (k.startsWith("getcrew_")) {
            const n = Number(v);
            if (Number.isInteger(n) && n >= 0 && n <= 200)
                this.crew.set(k.slice(8), n);
            return true;
        }
        if (k === "getarea") {
            this.area = v.trim().slice(0, 60);
            return true;
        }
        if (k.startsWith("getpick_")) {
            const g = k.slice(8);
            if (v)
                this.pick.set(g, v);
            else
                this.pick.set(g, "none");
            return true;
        }
        if (k === "gettryf") {
            this.tryF = v;
            return true;
        }
        if (k === "gettryp") {
            this.tryP = v;
            return true;
        }
        if (k === "getread") {
            this.read = !this.read;
            return true;
        }
        if (k.startsWith("getsplit_")) {
            this.split.set(k.slice(9), Number(v));
            if (this.X)
                void this.X.plan(Object.fromEntries(this.split));
            return true;
        }
        if (k.startsWith("getcash_")) {
            const id = k.slice(8), o = this.o;
            if (this.X) {
                if (v === "cash")
                    this.cash.add(id);
                else
                    this.cash.delete(id);
                return true;
            }
            if (o)
                this.o = { ...o, parts: o.parts.map((p) => (p.id === id && p.state === "agreed" ? { ...p, pay: v === "cash" ? "cash" : "online" } : p)) };
            return true;
        }
        return false;
    }
}
