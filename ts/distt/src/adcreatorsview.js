export class AdCreatorsPage {
    h;
    known = [];
    deals = [];
    who = "";
    last = "";
    pay = "";
    label = "";
    wish = "";
    closes = "";
    calls = [];
    n = 0;
    constructor(h) {
        this.h = h;
    }
    static day(iso) { const m = Date.parse(`${iso}T00:00:00Z`); return Number.isFinite(m) ? Math.floor(m / 86_400_000) : -1; }
    /** What an ad of this deal still breaks: its words, and its last day. */
    static wrong(d, texts, end) { return [...(d.state === "yes" ? [] : ["yes"]), ...(texts.every((x) => x.includes(d.label)) ? [] : ["label"]), ...(end > d.last ? ["end"] : [])]; }
    html(L) {
        for (const d of this.deals)
            d.label ||= L.t("adp_cp_x"); // the sample ones, in the language of the page
        const { t, esc } = L, today = this.h.today(), over = (d) => d.last < today, say = (d) => (over(d) && d.state !== "no" ? t("adp_s_ended") : d.state === "asked" ? t("adp_st_waits", { name: d.name }) : t(d.state === "yes" ? "adp_sc_yes" : "adp_cp_no"));
        const field = (id, word, k, v, hint, more = "") => `<label class="sv-field" for="${id}"><span>${esc(t(word))}${k === "pay" ? " ($)" : ""}</span><input class="text" id="${id}" data-in="adp:o_q_${k}" placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"${more}></label>`;
        return `<h2>${esc(t("adp_fam_creators"))}</h2><p class="sv-note">${esc(t("adp_cp_note"))}</p>${this.deals.length ? `<ul class="sv-rows">${this.deals.map((d) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(d.name)}</span><span class="sv-sub">${esc(say(d))} · ${esc(L.day(d.last))} · <bdi data-names="off">${esc(d.label)}</bdi></span>${d.used && d.fee ? `<span class="sv-sub">${esc(d.paid ? t("adp_b_paid") : t("adp_cp_due", { n: L.money(d.fee), name: d.name }))}</span>` : ""}</span>${d.state === "yes" && !over(d) ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_q_make:${d.n}" aria-label="${esc(`${t("adp_cp_make")}: ${d.name}`)}">${esc(t("adp_cp_make"))}</button>` : ""}${d.used && d.fee && !d.paid ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_q_paid:${d.n}" aria-label="${esc(`${t("adp_cp_mark")}: ${d.name}`)}">${esc(t("adp_cp_mark"))}</button>` : ""}</li>`).join("")}</ul>` : ""}
      <label class="sv-field" for="acpWho"><span>${esc(t("adp_cp_who"))}</span><select id="acpWho" data-in="adp:o_q_who">${this.known.map((k) => `<option value="${esc(k)}"${k === this.who ? " selected" : ""}>${esc(k)}</option>`).join("")}</select></label>
      ${field("acpLast", "adp_last", "last", this.last, "", ' type="date"')}${field("acpPay", "adp_cp_pay", "pay", this.pay, "40.00", ' inputmode="decimal"')}${field("acpLabel", "adp_cp_label", "label", this.label, t("adp_cp_x"))}<p class="sv-btns"><button type="button" class="${L.btn.primary}" data-act="adp:o_q_ask">${esc(t("adp_cp_ask"))}</button></p>
      <h3>${esc(t("adp_ca_title"))}</h3>${this.calls.map((c) => `<p><strong dir="auto" data-names="off">${esc(c.wish)}</strong> <span class="sv-sub">${esc(`${t("adp_ca_closes")}: ${L.day(c.closes)} · ${L.money(c.fee)}`)}</span></p>${c.sent.length ? `<ul class="sv-rows">${c.sent.map((k) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(k)}</span></span>${c.took.includes(k) ? `<span>${esc(t("adp_sc_yes"))}</span>` : `<button type="button" class="${L.btn.secondary}" data-act="adp:o_q_take:${c.n}~${esc(k)}" aria-label="${esc(`${t("adp_ca_take")}: ${k}`)}">${esc(t("adp_ca_take"))}</button>`}</li>`).join("")}</ul>` : `<p class="sv-note">${esc(t("adp_ca_none"))}</p>`}`).join("")}
      <label class="sv-field" for="acpWish"><span>${esc(t("adp_ca_wish"))}</span><textarea id="acpWish" rows="2" maxlength="1000" data-in="adp:o_q_wish" data-draft="adp:o_q_wish" placeholder="${esc(t("adp_x_bread"))}">${esc(this.wish)}</textarea></label>${field("acpCloses", "adp_ca_closes", "closes", this.closes, "", ' type="date"')}<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_q_call">${esc(t("adp_ca_title"))}</button></p>`;
    }
    input(w, v) { if (w === "o_q_who")
        this.who = v;
    else if (w === "o_q_last")
        this.last = v;
    else if (w === "o_q_pay")
        this.pay = v;
    else if (w === "o_q_label")
        this.label = v;
    else if (w === "o_q_wish")
        this.wish = v;
    else if (w === "o_q_closes")
        this.closes = v; }
    /** null when it is not ours; else what is wrong as [field, word]. */
    act(w, v) {
        const d = this.deals.find((x) => String(x.n) === v);
        if (w === "o_q_make") {
            if (d && d.state === "yes" && d.last >= this.h.today())
                this.h.start(d);
            return [];
        }
        if (w === "o_q_paid") {
            if (d) {
                d.paid = true;
                this.h.log("adcreator.paid", { deal: d.n });
            }
            return [];
        }
        if (w === "o_q_take") {
            const [m, k] = [v.slice(0, v.indexOf("~")), v.slice(v.indexOf("~") + 1)], c = this.calls.find((x) => String(x.n) === m);
            if (c && c.sent.includes(k) && !c.took.includes(k)) {
                c.took.push(k);
                this.deals.unshift({ n: ++this.n, name: k, last: c.last, fee: c.fee, label: c.label, state: "yes", used: false, paid: false });
                this.h.log("adcreator.taken", { call: c.n });
            }
            return [];
        }
        if (w !== "o_q_ask" && w !== "o_q_call")
            return null;
        const bad = [], last = AdCreatorsPage.day(this.last), fee = this.pay.trim() ? this.h.cents(this.pay) : 0;
        if (last < this.h.today())
            bad.push(["acpLast", "adp_e_past"]);
        if (fee < 0)
            bad.push(["acpPay", "adp_e_number"]);
        if (!this.label.trim())
            bad.push(["acpLabel", "adp_e_words"]);
        if (w === "o_q_call") {
            const ends = AdCreatorsPage.day(this.closes);
            if (!this.wish.trim())
                bad.push(["acpWish", "adp_e_words"]);
            if (ends < this.h.today())
                bad.push(["acpCloses", "adp_e_past"]);
            else if (ends > last && last >= this.h.today())
                bad.push(["acpCloses", "adp_e_order"]);
            if (bad.length)
                return bad;
            const c = { n: ++this.n, wish: this.wish.trim(), closes: ends, last, fee, label: this.label.trim(), sent: [], took: [] };
            this.calls.unshift(c);
            this.wish = this.closes = "";
            this.h.log("adcreator.called", { call: c.n, closes: ends });
            this.h.ask(() => { c.sent = this.known.slice(0, 2); });
            return bad;
        }
        if (bad.length)
            return bad;
        const one = { n: ++this.n, name: this.who || this.known[0], last, fee, label: this.label.trim(), state: "asked", used: false, paid: false };
        this.deals.unshift(one);
        this.last = this.pay = this.label = "";
        this.h.log("adcreator.asked", { deal: one.n, last });
        this.h.ask(() => { one.state = "yes"; });
        return bad;
    }
}
