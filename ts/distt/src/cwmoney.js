/** Two more LynkChat pages (catalog/chat-world.v1.json 16 and 6). "Bills in the chat": a bill split in parts that add up exactly, each part paid only
 *  when the payment partner says so, and a refund with the partner's own steps. "Answers outside LynkOmni": which way an answer goes, LynkOmni first
 *  and free, a partner only without it and with its price before sending. They add to ts/src/cwapps.ts and use only ts/src/chatdeal.ts and
 *  ts/src/chatreach.ts. No money moves and nothing leaves this page: the partners' answers are labelled samples. */
import { RefundMirror, splitBill } from "./chatdeal.js";
import { CwApps } from "./cwapps.js";
import { CW_CUSTOMER, cwEsc } from "./cwview.js";
/** The sample people around the bill (sample names, never translated) and the partners' sample prices, in the smallest unit of the business's money. */
const CN_PEOPLE = [CW_CUSTOMER, "Ben", "Cara", "Dan", "Eve", "Finn"], CN_PRICE = { rich: 4, text: 3 }, CN_ACTS = ["blsplit", "blpaid", "blback", "blnews", "ousend"], CN_HAS = ["app", "rich", "text", "none"];
const CN_STEP = { asked: "cw_bl_asked", sent_to_partner: "cw_bl_sent", partner_working: "cw_bl_working", returned: "cw_bl_returned", refused: "sc_f_refused" };
export class CwMoney extends CwApps {
    bill = null;
    refund = new RefundMirror();
    news = 0;
    more(page) { return page === "cht_bills" ? this.billsPage() : page === "cht_outside" ? this.outsidePage() : super.more(page); }
    billsPage() {
        const b = this.bill, count = CN_PEOPLE.slice(1).map((_x, i) => [String(i + 2), String(i + 2)]), form = `<div class="acl-form">${this.field("bltotal", "acl_f_amount_plain", "50.00", "decimal")}${this.select("blpeople", "cw_bl_people", count)}</div><div class="acl-acts">${this.btn("blsplit", "cw_bl_split", "primary")}</div>`;
        if (!b)
            return `${this.top("cht_bills")}${this.section("cw_bl_split", form)}`;
        const left = b.parts.reduce((n, p) => n + (p.paid ? 0 : p.part), 0), r = this.refund.all.get("bill");
        const parts = this.table(["gl_f_name", "bd_col_part", "of_col_state"], b.parts.map((p, i) => [`<bdi>${cwEsc(p.person)}</bdi>`, cwEsc(this.c.money(p.part)), p.paid ? cwEsc(this.t("of_state_paid")) : `<div class="acl-acts">${this.btn(`blpaid:${i}`, "cw_av_paid")}</div>`]), [1]);
        const back = r ? `${this.table(["of_col_state", "acl_f_amount_plain"], r.steps.map((s) => [cwEsc(this.t(CN_STEP[s.step])), s.amount ? cwEsc(this.c.money(s.amount)) : ""]), [1])}${r.returned + r.refused < r.asked ? `<div class="acl-acts">${this.btn("blnews", "cw_bl_next", "primary")}</div>` : ""}` : `<div class="acl-form">${this.field("blback", "acl_f_amount_plain", "10.00", "decimal")}</div><div class="acl-acts">${this.btn("blback", "cw_bl_refund", "primary")}</div>`;
        return `${this.top("cht_bills")}${this.section("cw_bl_split", form)}<section class="of-form"><h2>${cwEsc(this.c.money(b.total))}</h2><p role="status"><strong>${cwEsc(left ? this.t("bo_d_to_pay", { amount: this.c.money(left) }) : this.t("of_state_paid"))}</strong></p>${parts}</section>${left < b.total ? this.section("cw_bl_refund", back) : ""}`;
    }
    way() { const h = this.f["ouhas"] ?? "app"; return this.reach.wayTo({ app: h === "app", rich: h === "rich", phone: h === "rich" || h === "text" }, CN_PRICE); }
    outsidePage() {
        const w = this.way(), name = !w ? "" : w.way === "app" ? "LynkOmni" : this.t(w.way === "text" ? "sd_ch_text" : "cw_ou_rich"), has = CN_HAS.map((k) => [k, k === "app" ? "LynkOmni" : this.t(k === "rich" ? "cw_ou_rich" : k === "text" ? "cw_ou_only" : "cw_ou_none")]);
        return `${this.top("cht_outside")}<div class="acl-form">${this.select("ouhas", "cw_ou_has", has)}</div>${this.section("cw_ou_goes", w ? `<p><strong>${cwEsc(name)}</strong></p><p>${cwEsc(w.cents ? this.t("cw_ou_price", { money: this.c.money(w.cents) }) : this.t("hb_free"))}</p><div class="acl-acts">${this.btn("ousend", "of_send_open", "primary")}</div>` : `<p>${cwEsc(this.t("cw_ou_wait"))}</p>`)}`;
    }
    act(a) {
        const [, , k = "", v = ""] = a.split(":");
        if (!a.startsWith("of:cw:") || !CN_ACTS.includes(k))
            return super.act(a);
        this.note = null;
        const b = this.bill, now = this.c.now(), no = (word) => { this.note = { ok: false, text: this.t(word) }; return true; };
        if (k === "ousend") {
            if (this.way())
                this.note = { ok: true, text: this.t("pa_ok_delivered") };
            return true;
        }
        if (k === "blsplit") {
            const total = this.amount("bltotal"), n = Number(this.f["blpeople"] ?? 2), p = total > 0 ? splitBill(total, CN_PEOPLE.slice(0, n)) : null;
            if (!p)
                return no("cw_why_number");
            this.bill = { total, parts: p.map((x) => ({ ...x, paid: false })) };
            this.refund = new RefundMirror();
            this.news = 0;
            return true;
        }
        if (!b)
            return true;
        const paid = b.parts.reduce((n, p) => n + (p.paid ? p.part : 0), 0);
        if (k === "blpaid") {
            const p = b.parts[Number(v)];
            if (p)
                p.paid = true;
            return true;
        }
        if (k === "blback") {
            const back = this.amount("blback");
            if (back < 1 || back > paid)
                return no("cw_bl_most");
            this.refund.ask("bill", back, this.c.currency(), now);
            return true;
        }
        const r = this.refund.all.get("bill");
        if (!r)
            return true;
        const left = r.asked - r.returned - r.refused, step = ["sent_to_partner", "partner_working"][this.news];
        this.news += 1;
        this.refund.partner("bill", step ? { ref: `n${this.news}`, step, amount: 0, at: now } : { ref: `n${this.news}`, step: "returned", amount: left, at: now });
        return true;
    }
}
