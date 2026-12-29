/** Emails and texts beside a campaign (LynkAds, ADS-36; build section 12): who may hear it, the most the texts can cost, the words, and what went out.
 *  Drawn only here, inside Your ads, on ts/src/adletters.ts. In real use services/ad_letters.py asks every yes again at the moment of sending. Words adp_le_. */
import { AD_LETTERS, AdPost, adLetterWay } from "./adletters.js";
export class AdLettersPage {
    h;
    people = [];
    price = 200;
    words = "";
    short = "";
    most = "";
    run = null;
    post = new AdPost();
    n = 0;
    constructor(h) {
        this.h = h;
    }
    count(way) { return this.people.filter((p) => (adLetterWay(p.yes, true) || "none") === way).length; }
    /** The most the texts can cost: everybody who hears it by text, twice. */
    dear() { return Math.ceil((this.count("text") * this.price) / 100) * AD_LETTERS.offer; }
    /** Everybody who may hear it now does. */
    go(offer, most) {
        const r = { offer, email: 0, text: 0, asleep: 0, full: 0, money: 0, used: 0, most, over: false }, day = this.h.today();
        for (const p of this.people) {
            if (!p.yes.length)
                continue;
            if (!p.awake) {
                r.asleep++;
                continue;
            }
            if (this.post.why(offer, p.id, day)) {
                r.full++;
                continue;
            }
            const yes = p.yes.filter((x) => (x === "email" ? this.words : this.short).trim()), w = adLetterWay(yes, (r.used + 1) * this.price <= most * 100);
            if (!w) {
                if (yes.length)
                    r.money++;
                continue;
            }
            this.post.got(offer, p.id, day);
            r[w]++;
            if (w === "text")
                r.used++;
        }
        this.run = r;
        this.h.log("adletters.sent", { email: r.email, text: r.text, asleep: r.asleep });
    }
    html(L) {
        const { t, esc } = L, num = (n) => new Intl.NumberFormat(L.locale).format(n), r = this.run, row = (word, v) => `<li><span class="sv-main"><span class="sv-nm">${esc(t(word))}</span></span><strong>${esc(v)}</strong></li>`;
        return `<h2>${esc(t("adp_b_direct"))}</h2><p class="sv-note">${esc(t("adp_le_note", { n: num(AD_LETTERS.offer) }))}</p><ul class="sv-rows">${row("adp_le_email", num(this.count("email")))}${row("adp_le_text", num(this.count("text")))}${row("adp_le_none", num(this.count("none")))}</ul>
      ${r ? `<h3>${esc(t("adp_o_results"))}</h3><p class="ad-text" dir="auto" data-names="off">${esc(r.offer)}</p><ul class="sv-rows">${row("adp_le_email", num(r.email))}${row("adp_le_text", `${num(r.text)} · ${L.money(Math.ceil((r.used * this.price) / 100))}`)}${r.asleep ? row(r.over ? "adp_o_stopped" : "adp_le_night", num(r.asleep)) : ""}${r.full ? row("adp_le_often", num(r.full)) : ""}${r.money ? row("adp_le_money", num(r.money)) : ""}</ul>${r.over || !r.asleep ? "" : `<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_l_stop">${esc(t("adp_o_stop"))}</button></p>`}` : ""}
      <label class="sv-field" for="aleWords"><span>${esc(t("adp_le_ew"))} (${esc(L.language)})</span><textarea id="aleWords" rows="4" data-in="adp:o_l_words" data-draft="adp:o_l_words" placeholder="${esc(t("adp_x_bread"))}">${esc(this.words)}</textarea></label>
      <label class="sv-field" for="aleShort"><span>${esc(t("adp_le_tw"))} (${esc(L.language)})</span><textarea id="aleShort" rows="2" data-in="adp:o_l_short" data-draft="adp:o_l_short" placeholder="${esc(t("adp_x_bread"))}">${esc(this.short)}</textarea></label>
      <label class="sv-field" for="aleMost"><span>${esc(t("adp_le_most"))} ($)</span><input class="text" id="aleMost" data-in="adp:o_l_most" inputmode="decimal" placeholder="20.00" value="${esc(this.most)}" autocomplete="off"></label>
      <p class="sv-note">${esc(t("adp_le_cost", { n: L.money(this.dear()) }))}</p><p class="sv-btns"><button type="button" class="${L.btn.primary}" data-act="adp:o_l_go">${esc(t("adp_send"))}</button></p>`;
    }
    input(w, v) { if (w === "o_l_words")
        this.words = v;
    else if (w === "o_l_short")
        this.short = v;
    else if (w === "o_l_most")
        this.most = v; }
    /** null when it is not ours; else what is wrong as [field, word, values]. */
    act(w, money) {
        if (w === "o_l_stop") {
            if (this.run) {
                this.run.over = true;
                this.h.log("adletters.stopped", {});
            }
            return [];
        }
        if (w !== "o_l_go")
            return null;
        const bad = [], long = (id, s, n) => { if ([...s.trim()].length > n)
            bad.push([id, "adp_e_long", { n }]); };
        if (!this.words.trim() && !this.short.trim())
            bad.push(["aleWords", "adp_e_words"]);
        long("aleWords", this.words, AD_LETTERS.email);
        long("aleShort", this.short, AD_LETTERS.text);
        const most = this.most.trim() ? this.h.cents(this.most) : 0;
        if (this.short.trim() && most < 1)
            bad.push(["aleMost", "adp_e_least", { n: money(1) }]);
        if (bad.length)
            return bad;
        this.go((this.words.trim() || this.short.trim()).slice(0, 60), most);
        return bad;
    }
    static sample(h) { const p = new AdLettersPage(h); p.people = Array.from({ length: 640 }, (_, i) => ({ id: `r${i}`, yes: i % 5 === 0 ? [] : i % 5 < 3 ? ["email"] : i % 5 === 3 ? ["text"] : ["email", "text"], awake: i % 7 !== 2 })); return p; }
}
