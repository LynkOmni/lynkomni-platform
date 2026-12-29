/** When a seller's work was not as promised, and when it asks to be paid outside LynkOmni (LL piece 12; claude/lynkomni-lynklayout-earnings.md 7 and 8; section 8; blueprint
 *  64.12.12): the page's part of services/layout_orders.py dispute, answer, take_offer, decide and outside. The host says how much should come back, the seller gives it back or
 *  offers less, and a person at LynkSupport decides when the two do not agree. The answers here are samples; the money itself goes back only on the payment partner's answer. */
import { noticeHtml } from "./errorbox.js";
import { loDone, loGive } from "./layoutorder.js";
const PT_SHARES = [2500, 5000, 10000];
export class PlanTalk {
    h;
    get;
    put;
    talks = new Map();
    open = "";
    why = "";
    part = 2500;
    came = new Set();
    out = new Set();
    constructor(h, get, put) {
        this.h = h;
        this.get = get;
        this.put = put;
    }
    get X() { return this.h.orders?.() ?? null; }
    clean() { this.talks.clear(); this.came.clear(); this.out.clear(); this.open = this.why = ""; this.part = 2500; }
    /** The day has come, so cancelling is over. */
    over(id) { return this.came.has(id) || this.talks.has(id) || this.passed(); }
    /** On a real page the day itself says so. */
    passed() { const d = this.h.day?.() ?? null; return !!this.X && d !== null && Math.floor(this.h.now() / 86400) >= d; }
    whole(p, bp) { const u = this.h.unit() || 1; return bp === 10000 ? p.taken : Math.min(p.taken, Math.round((p.taken * bp) / 10000 / u) * u); }
    html(p) {
        const { t, e, btn, money, field, select } = this.h, x = this.talks.get(p.id), acts = (s) => (s ? `<div class="acl-acts">${s}</div>` : ""), say = (level, text) => noticeHtml(t, { level, text });
        const outside = !["asked", "agreed", "booked", "waiting"].includes(p.state) ? "" : this.out.has(p.id) ? say("info", t("pp_d_outok")) : acts(btn(`getout:${p.id}`, "pp_d_out"));
        if (p.pay !== "online" || !["booked", "done"].includes(p.state))
            return outside;
        if (!x) {
            if (p.state === "booked" && !this.came.has(p.id) && !this.passed())
                return `${this.X ? "" : acts(btn(`getday2:${p.id}`, "pp_d_day"))}${outside}`;
            if (this.open !== p.id)
                return `${acts(btn(`getbad:${p.id}`, "pp_d_bad"))}${outside}`;
            return `<div class="pp-talk"><p class="note">${e(t("pp_d_how"))}</p><div class="acl-form">${field("getwhy", "pp_d_why", this.why, t("pp_d_why_eg"), "")}${select("getpart", "pp_d_back", PT_SHARES.map((n) => [String(n), money(this.whole(p, n))]), String(this.part))}</div>${acts(btn(`getclaim:${p.id}`, "pp_d_send", "primary") + btn("getbad:", "of_cancel"))}</div>`;
        }
        if (x.state === "settled")
            return x.gives ? "" : say("info", t("pp_d_set", { amount: money(0) }));
        const line = `<p class="note">${e(t("pp_d_asked", { amount: money(x.asks) }))}</p>`;
        if (x.state === "open")
            return `${line}${this.X ? "" : acts(btn(`gethalf:${p.id}`, "pp_d_half") + btn(`getfull:${p.id}`, "pp_d_full"))}`;
        if (x.state === "offered")
            return `${line}${say("info", t("pp_d_offer", { amount: money(x.offers) }))}${acts(btn(`gettake:${p.id}`, "pp_d_take", "primary") + (this.X ? "" : btn(`getlet:${p.id}`, "pp_d_let")))}`;
        return `${line}${say("info", t("pp_d_judged"))}${acts(btn(`getjudge:${p.id}`, "pp_d_judge"))}`;
    }
    settle(id, n) { const x = this.talks.get(id), o = this.get(); if (!x || !o || x.state === "settled")
        return; const p = o.parts.find((q) => q.id === id), d = p.state === "done" ? o : loDone(o, id); this.put(n ? loGive(d, id, n) : d); this.talks.set(id, { ...x, state: "settled", gives: n }); }
    /** The seller's own answer: all of it ends it; less is an offer. */
    answer(id, n) { if (this.X) {
        void this.X.answer(id, n);
        return;
    } const x = this.talks.get(id); if (!x || (x.state !== "open" && x.state !== "offered") || n < 0 || n > x.asks)
        return; if (n === x.asks)
        this.settle(id, n);
    else
        this.talks.set(id, { ...x, offers: n, state: "offered" }); }
    half(id) { const x = this.talks.get(id), u = this.h.unit() || 1; return x ? Math.min(x.asks, Math.round(x.asks / 2 / u) * u) : 0; }
    act(k, v) {
        if (k === "getday2") {
            this.came.add(v);
            return true;
        }
        if (k === "getbad") {
            this.open = v;
            this.why = "";
            return true;
        }
        if (k === "getout") {
            this.out.add(v);
            if (this.X)
                void this.X.outside(v);
            return true;
        }
        if (k === "getclaim") {
            const p = this.get()?.parts.find((q) => q.id === v), n = p ? this.whole(p, this.part) : 0;
            if (n > 0 && this.X) {
                void this.X.claim(v, n, this.why);
                this.open = "";
            }
            else if (n > 0) {
                this.talks.set(v, { asks: n, offers: 0, why: this.why, state: "open", gives: 0 });
                this.open = "";
            }
            return true;
        }
        if (k === "gethalf") {
            this.answer(v, this.half(v));
            return true;
        }
        if (k === "getfull") {
            this.answer(v, this.talks.get(v)?.asks ?? 0);
            return true;
        }
        if (k === "gettake" && this.X) {
            void this.X.take(v);
            return true;
        }
        if (k === "gettake") {
            const y = this.talks.get(v);
            if (y?.state === "offered")
                this.settle(v, y.offers);
            return true;
        }
        const x = this.talks.get(v);
        if (k === "getlet") {
            if (x?.state === "offered")
                this.talks.set(v, { ...x, state: "judged" });
            return true;
        }
        if (k === "getjudge") {
            if (x?.state === "judged")
                this.settle(v, x.offers);
            return true;
        }
        return false;
    }
    set(k, v) { if (k === "getwhy") {
        this.why = v.trim().slice(0, 300);
        return true;
    } if (k === "getpart") {
        this.part = Number(v) || 2500;
        return true;
    } return false; }
}
