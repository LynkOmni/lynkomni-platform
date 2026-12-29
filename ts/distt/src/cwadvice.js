/** LynkChat's page "Paid advice" (catalog/chat-world.v1.json 61): the business offers its time or one answer at a price, a sample customer buys it,
 *  and the clock, the answer and the money owed back follow the real rules. It adds to ts/src/cwscreens.ts and uses only ts/src/chatadvice.ts.
 *  No money moves on this page: the payment partner's answers are labelled samples. */
import { PaidAdvice } from "./chatadvice.js";
import { CwScreens } from "./cwscreens.js";
import { CW_CUSTOMER, cwEsc } from "./cwview.js";
const CV_ACTS = ["avoffer", "avstop", "avbuy", "avpaid", "avgo", "avdrop", "avlater", "avend", "avanswer", "avback"], CV_US = "me", CV_LATER = 10;
export class CwAdvice extends CwScreens {
    D = null;
    later = 0;
    refs = 0;
    get sold() { return (this.D ??= new PaidAdvice("max")); }
    hour() { return this.c.now() + this.later; }
    more(page) { return page === "cht_advice" ? this.advicePage() : super.more(page); }
    advicePage() {
        this.sold.tick(this.hour());
        const q = this.f["avby"] === "question", offers = [...this.sold.offers.values()].filter((o) => o.on), sales = [...this.sold.sales.values()].reverse();
        const make = `<div class="acl-form">${this.select("avby", "cw_av_how", [["time", this.t("cw_av_time")], ["question", this.t("cw_av_question")]])}${this.field("avwhat", "of_col_what", this.t("cw_av_hint"))}${this.field("avprice", "of_price", "25.00", "decimal")}${this.field("avlen", q ? "co_unit_hours" : "sn_f_minutes", q ? "24" : "30", "numeric")}</div><div class="acl-acts">${this.btn("avoffer", "cw_av_offer", "primary")}</div><p class="note">${cwEsc(this.t("cw_av_licence"))}</p>`;
        const list = offers.length ? this.table(["of_col_what", "of_price", "of_col_action"], offers.map((o) => [`<strong dir="auto">${cwEsc(o.what)}</strong><br>${cwEsc(o.by === "time" ? this.t("sk_minutes", { n: o.minutes }) : this.t("cw_av_question"))}`, cwEsc(this.c.money(o.price)), `<div class="acl-acts">${this.btn(`avbuy:${o.id}`, "cw_av_buy", "primary")}${this.btn(`avstop:${o.id}`, "ag_stop")}</div>`]), [1]) : this.none();
        return `${this.top("cht_advice")}${this.section("cw_av_sell", make)}${this.section("cw_av_offers", list)}${sales.map((s) => this.sale(s)).join("")}`;
    }
    sale(s) {
        const what = this.sold.offers.get(s.offer).what, off = s.state === "talking" && s.runs === null, b = (k, w, main = false) => this.btn(`${k}:${s.id}`, w, main ? "primary" : "secondary"), p = (x) => `<p>${cwEsc(x)}</p>`;
        const now = s.state === "paying" ? this.t("acl_waiting") : s.state === "ready" ? this.t("cw_av_ready") : s.state === "talking" ? `${this.t("sk_left")}: ${this.t("sk_minutes", { n: this.sold.left(s.id, this.hour()) })}` : s.state === "waiting_answer" ? this.t("of_state_paid") : this.t("of_done");
        const ask = s.by === "question" && s.paid ? `<p><strong>${cwEsc(this.t("pl_col_question"))}:</strong> <span dir="auto">${cwEsc(s.question)}</span></p>${s.answer ? `<p><strong>${cwEsc(this.t("cm_col_answer"))}:</strong> <span dir="auto">${cwEsc(s.answer)}</span></p>` : ""}` : "", owe = s.owed - s.back;
        const acts = s.state === "paying" ? b("avpaid", "cw_av_paid", true) : s.state === "ready" ? b("avgo", "ag_start", true) : s.state === "talking" ? `${off ? b("avgo", "cw_cl_on", true) : b("avlater", "cw_av_later") + b("avdrop", "cw_cl_drop")}${b("avend", "cw_cl_end")}` : s.state === "waiting_answer" ? b("avanswer", "cw_sc_send", true) : owe ? b("avback", "cw_av_back", true) : "";
        return `<section class="of-form"><h2 dir="auto">${cwEsc(what)}</h2>${p(`${CW_CUSTOMER} · ${this.c.money(s.price)}`)}<p role="status"><strong>${cwEsc(now)}</strong></p>${off ? p(this.t("cw_av_stopped")) : ""}${ask}${s.state === "waiting_answer" ? `<div class="acl-form">${this.field("avsay", "cm_col_answer", this.t("cw_sc_later"))}</div>` : ""}${owe ? p(this.t("cw_av_owed", { money: this.c.money(owe) })) : ""}${s.back ? p(this.t("cw_av_returned", { money: this.c.money(s.back) })) : ""}${acts ? `<div class="acl-acts">${acts}</div>` : ""}</section>`;
    }
    act(a) {
        const [, , k = "", v = ""] = a.split(":");
        if (!a.startsWith("of:cw:") || !CV_ACTS.includes(k))
            return super.act(a);
        this.note = null;
        const D = this.sold, at = this.hour(), s = D.sales.get(v), len = Number(this.f["avlen"] || 0), q = this.f["avby"] === "question";
        if (k === "avoffer") {
            if (this.said(D.offer({ adviser: CV_US, what: this.f["avwhat"] ?? "", by: q ? "question" : "time", price: this.amount("avprice"), currency: this.c.currency(), minutes: len, hours: len, licensed: null }), "fw_ok_saved"))
                for (const f of ["avwhat", "avprice", "avlen"])
                    this.f[f] = "";
            return true;
        }
        if (k === "avstop") {
            D.stop(v);
            return true;
        }
        if (k === "avbuy") {
            const o = D.offers.get(v);
            if (!o)
                return true;
            let start = at + 1, r = D.buy(v, "customer", true, at, { start, question: this.t("cw_av_q") });
            for (let i = 0; i < 40 && r.why === "taken"; i++) {
                start += CV_LATER;
                r = D.buy(v, "customer", true, at, { start, question: this.t("cw_av_q") });
            }
            this.said(r, "fw_ok_saved");
            return true;
        }
        if (!s)
            return true;
        if (k === "avpaid")
            D.partner(v, { ref: `t${++this.refs}`, paid: true, amount: s.price }, at);
        else if (k === "avgo") {
            this.later += Math.max(0, (s.start ?? at) - at);
            D.arrive(v, CV_US, this.hour());
            D.arrive(v, "customer", this.hour());
        }
        else if (k === "avdrop")
            D.away(v, "customer", at);
        else if (k === "avlater")
            this.later += CV_LATER;
        else if (k === "avend")
            D.finish(v, CV_US, at);
        else if (k === "avanswer") {
            if (this.said(D.answer(v, CV_US, this.f["avsay"] ?? "", at), "cw_sc_sent"))
                this.f["avsay"] = "";
        }
        else
            D.returned(v, `t${++this.refs}`, s.owed - s.back);
        return true;
    }
}
