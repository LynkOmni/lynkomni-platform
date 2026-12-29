/** What people find through somebody else's layout, on LynkBooking's customer page (LL piece 9 and E3; owner locked 26 December 2026; section 8; blueprint 64.12.12): places
 *  that are still free today (E5), a stall to rent at a market (E4), a hall's own page where a visitor lays out an event and asks for a day (E17), and the invitation of a
 *  guest with the way there, rooms nearby and a ride home (E3). The full price stands before paying and nobody pays to stand higher. Samples only; the cloud's side is
 *  services/layout_sellers.py. Words bc_j_ (web/bookcust). */
import { bkDay } from "./booklive.js";
import { MpPart } from "./bookmore.js";
import { loFits, lsOffered } from "./layoutfit.js";
import { pdBox, pdMini } from "./plandraw.js";
import { PlacePlan } from "./placeplan.js";
const SL_BY = { market: { name: "Riverside Market", handle: "riverside.market" }, hall: { name: "Lakeside Hall", handle: "lakeside.hall" } }, SL_HALL = { most: 260, w: 3000, h: 2600, price: 1000 };
/** What still has places today: how many, from what price, and until when they are sold. */
const SL_TODAY = [{ svc: "event", icon: "ui-bolt", name: "Harbour Concert", n: 42, keep: 10, price: 18, until: 1140 }, { svc: "cinema", icon: "ui-grid", name: "Star Cinema", n: 24, keep: 6, price: 5, until: 1250 }, { svc: "table", icon: "ui-receipt", name: "Riverside Grill", n: 6, keep: 2, price: 0, until: 1230 }];
export class SellPart extends MpPart {
    S = this.fresh();
    taken = new Set(["A3", "B1", "C4"]);
    kept = new Map();
    constructor(h) { super(h, ["today", "stall", "trial", "invite"]); }
    fresh() { return { at: "list", id: "", why: "", did: "", open: "", n: 120, how: "round", day: "", pick: [], sent: "" }; }
    svc = "today";
    start(svc, day = "") { this.svc = svc; this.S = { ...this.fresh(), day: day || bkDay(this.today(), svc === "trial" ? 30 : 5) }; }
    pic(P) { return `<div class="pp-pic pp-large">${pdMini(P, { t: this.t, esc: (s) => this.e(s), num: (n) => this.num(n) })}</div>`; }
    // ---- places that are still free today
    todayPage() {
        const u = this.h.unit(), now = this.h.now(), l = SL_TODAY.map((x) => ({ ...x, left: lsOffered(Array.from({ length: x.n }, (_, i) => [String(i), false]), x.keep).length, end: this.on(0, x.until) })).filter((x) => x.left && x.end > now).sort((a, b) => a.end - b.end || b.left - a.left);
        return `${this.head(this.t("bc_j_today"))}${this.sub(this.t("bc_j_today_how"))}${l.length ? this.list(l.map((x) => this.row(`go:${x.svc}`, x.icon, x.name, [this.t("bc_j_left", { n: this.num(x.left) }), this.t("bc_j_until", { time: this.clock(x.end) })], x.price ? this.money(x.price * u) : ""))) : this.info(this.t("bc_j_none_today"))}`;
    }
    // ---- a stall at a market
    stalls() { const u = this.h.unit(); return ["A", "B", "C"].flatMap((r, i) => Array.from({ length: 5 }, (_, k) => ({ id: `${r}${k + 1}`, price: (i ? 20 : 30) * u }))); }
    market() { const P = new PlacePlan(); for (let r = 0; r < 3; r++)
        for (let k = 0; k < 5; k++)
            P.add("table", (k - 2) * 150, r * 170, { name: `${"ABC"[r]}${k + 1}`, chairs: 1, shape: "long" }); P.title_all("Riverside Market"); return P; }
    stallPage() {
        const S = this.S, l = this.stalls(), free = l.filter((x) => !this.taken.has(x.id)), chosen = l.filter((x) => S.pick.includes(x.id)), total = chosen.reduce((a, x) => a + x.price, 0), all = chosen.map((x) => [x.id, this.money(x.price)]);
        const box = (x) => { const on = S.pick.includes(x.id); return `<button type="button" class="bc-time" aria-pressed="${on}" data-act="mp:stall:${x.id}"><b>${this.e(x.id)}</b><small>${this.e(this.money(x.price))}</small></button>`; };
        return `${this.head(this.t("bc_j_stall"))}${this.say()}${this.sub(`${SL_BY.market.name} · ${this.date(S.day)}`)}${this.pic(this.market())}<fieldset class="bc-times" data-order="fixed" data-why="numbered"><legend>${this.e(this.t("bc_j_free_stalls", { n: this.num(free.length) }))}</legend>${free.map(box).join("")}</fieldset>${this.form(this.days("day", S.day, 5, 3))}${chosen.length ? this.sums(all, total) : ""}${this.acts(this.btn("rent", this.t("bc_pay_now"), "primary"))}`;
    }
    // ---- a hall's own page
    event() {
        const S = this.S, P = new PlacePlan(), n = Math.max(10, S.n);
        P.add("thing", 0, 0, { what: "stage", w: 320, h: 80 });
        if (S.how === "rows")
            P.add("rows", 0, 260, { seats: Array.from({ length: Math.ceil(n / 20) }, (_, i) => Math.min(20, n - i * 20)) });
        else {
            const per = S.how === "round" ? 8 : 12, m = Math.ceil(n / per), across = Math.max(2, Math.ceil(Math.sqrt(m * (S.how === "round" ? 1.2 : 0.8))));
            for (let i = 0; i < m; i++)
                P.add("table", ((i % across) - (across - 1) / 2) * (S.how === "round" ? 200 : 330), 220 + Math.floor(i / across) * 200, { name: this.num(i + 1), chairs: Math.min(per, n - i * per), shape: S.how });
        }
        return P;
    }
    trialPage() {
        const S = this.S, P = this.event(), b = pdBox(P, 0), fits = loFits(SL_HALL, { people: S.n, w: Math.ceil(b.w), h: Math.ceil(b.h) }) !== null, name = SL_BY.hall.name, price = SL_HALL.price * this.h.unit();
        const how = [["long", this.t("bc_j_long")], ["round", this.t("bc_j_round")], ["rows", this.t("bc_j_rows")]], form = this.form(this.pick("n", this.t("bc_people"), String(S.n), [20, 40, 60, 80, 100, 120, 160, 200, 240, 260, 300].map((n) => [String(n), this.num(n)])), this.pick("how", this.t("bc_j_sit"), S.how, how, "alpha"), this.days("day", S.day, 60, 7));
        const end = S.sent === "yes" ? `${this.info(this.t("bc_j_yes", { name }), "success")}${this.sums([[name, this.money(price)]], price)}${this.acts(this.btn("hall", this.t("bc_pay_now"), "primary"))}` : S.sent ? `${this.info(this.t("bc_j_asked", { name }))}${this.acts(this.btn("sayyes", this.t("bc_j_try_yes")))}` : fits ? `${this.sums([[name, this.money(price)]], price)}${this.acts(this.btn("send", this.t("bc_j_ask"), "primary"))}` : this.info(this.t("bc_j_small", { n: this.num(SL_HALL.most) }), "warning", { how: this.t("bc_j_small_how") });
        return `${this.head(this.t("bc_j_trial"))}${this.sub(this.t("bc_j_trial_how", { name }))}${S.sent ? "" : form}${this.pic(P)}${end}`;
    }
    // ---- a guest's invitation
    invitePage() {
        const at = this.at(bkDay(this.today(), 21), 960), rows = [["open:way", "ui-compass", "bc_way", "bc_j_way_how"], ["open:hotel", "ui-home", "bc_j_rooms", "bc_j_rooms_how"], ["open:local", "ui-locate", "bc_j_ride", "bc_j_ride_how"]];
        return `${this.head(this.t("bc_j_invite"))}${this.big("Ama & Kofi")}${this.sub(`${SL_BY.hall.name} · ${this.when(at)}`)}${this.list(rows.map(([a, i, w, how]) => this.row(a, i, this.t(w), [this.t(how)])), "steps")}${this.sub(this.t("bc_j_invite_free"))}`;
    }
    order() {
        const S = this.S, o = this.orders.get(S.id);
        if (!o) {
            S.at = "list";
            return this.html();
        }
        if (o.state === "held")
            return `${this.head(o.title)}${this.heldLine(o)}${this.acts(this.btn("again", this.t("bc_pay_now"), "primary"))}`;
        const live = o.state === "booked", back = this.back(o);
        return `${this.head(this.t("bc_ticket"))}${this.say()}${this.card(o)}${this.paidLine(o)}${S.open === "cancel" ? this.askCancel(o, back) : live && this.h.now() < o.at ? this.acts(this.btn("open:cancel", this.t("bo_cancel_booking"), "secondary", false)) : ""}`;
    }
    /** Free to cancel until three days before; after that half stays with the market or the hall. */
    back(o) { return o.at - this.h.now() > 3 * 86400 ? o.paid : Math.floor(o.paid / 2); }
    html() { return this.S.at === "order" ? this.order() : this.svc === "stall" ? this.stallPage() : this.svc === "trial" ? this.trialPage() : this.svc === "invite" ? this.invitePage() : this.todayPage(); }
    act(a) {
        const S = this.S, [k = "", v = ""] = a.split(":");
        S.did = S.why = "";
        if (k === "back") {
            if (S.at === "order") {
                S.at = "list";
                S.id = "";
                return { do: "mine" };
            }
            if (S.sent) {
                S.sent = "";
                return null;
            }
            return { do: "home" };
        }
        if (k === "go")
            return { do: "open", svc: v };
        if (k === "open" && ["way", "hotel", "local"].includes(v))
            return { do: "open", svc: v };
        if (k === "open") {
            S.open = v;
            return null;
        }
        if (k === "stall") {
            S.pick = S.pick.includes(v) ? S.pick.filter((x) => x !== v) : [...S.pick, v].sort();
            return null;
        }
        if (k === "send") {
            S.sent = "asked";
            return null;
        }
        if (k === "sayyes") {
            S.sent = "yes";
            return null;
        }
        if (k === "rent") {
            const l = this.stalls().filter((x) => S.pick.includes(x.id));
            if (!l.length) {
                S.why = "bc_j_pick";
                return null;
            }
            if (l.some((x) => this.taken.has(x.id))) {
                S.pick = S.pick.filter((x) => !this.taken.has(x));
                S.why = "bo_why_full";
                return null;
            }
            const o = this.make({ svc: "stall", by: SL_BY.market, title: SL_BY.market.name, at: this.at(S.day, 480), total: l.reduce((x, y) => x + y.price, 0), what: l.map((x) => x.id).join(", ") });
            for (const x of l)
                this.taken.add(x.id);
            this.kept.set(o.id, l.map((x) => x.id));
            S.pick = [];
            S.id = o.id;
            S.at = "order";
            return { do: "pay", order: o.id, amount: o.total };
        }
        if (k === "hall") {
            const o = this.make({ svc: "trial", by: SL_BY.hall, title: SL_BY.hall.name, at: this.at(S.day, 600), total: SL_HALL.price * this.h.unit(), what: this.t("bo_guests_n", { n: this.num(S.n) }) });
            S.id = o.id;
            S.at = "order";
            S.sent = "";
            return { do: "pay", order: o.id, amount: o.total };
        }
        const o = this.orders.get(S.id);
        if (k === "again" && o)
            return { do: "pay", order: o.id, amount: o.total };
        if (k === "cancel" && o) {
            S.open = "";
            for (const x of this.kept.get(o.id) ?? [])
                this.taken.delete(x);
            return this.giveBack(o, this.back(o));
        }
        return null;
    }
    input(f, v) { const S = this.S; S.why = ""; if (f === "n")
        S.n = Number(v) || 20; if (f === "how")
        S.how = v; if (f === "day")
        S.day = v; }
    booked(o) { if (this.h.now() > o.until) {
        for (const x of this.kept.get(o.id) ?? [])
            this.taken.delete(x);
        return false;
    } o.codes = [{ name: "", code: this.h.code() }]; return true; }
    sample(k) {
        this.start(k.startsWith("stall") ? "stall" : k.startsWith("trial") ? "trial" : k.startsWith("invite") ? "invite" : "today");
        const S = this.S;
        if (k === "stall_pick")
            S.pick = ["A1", "B2"];
        if (k === "trial_long")
            S.how = "long";
        if (k === "trial_small")
            S.n = 300;
        if (k === "trial_asked")
            S.sent = "asked";
        if (k === "trial_yes")
            S.sent = "yes";
        if (k === "stall_done") {
            S.pick = ["A1", "B2"];
            const r = this.act("rent");
            if (r?.do === "pay")
                this.paid(r.order, r.amount, "sample");
        }
        return null;
    }
}
