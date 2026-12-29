import { AD_EVERYBODY, AD_KINDS, adAsksFirst, adFair, adLooks, adShuts } from "./adchoices.js";
import { noticeHtml } from "./errorbox.js";
export const AF_KIND = { homes: "adp_fa_homes", jobs: "adp_fa_jobs", loans: "adp_fa_loans", politics: "adp_fa_politics" };
const AF_WHAT = { age: "adp_se_age", gender: "adp_fa_gender", postcode: "adp_fa_postcode", places_out: "adp_fa_places", similar: "adp_se_similar", left_out: "adp_se_leave", fans: "adp_se_fans", interests: "adp_su_wedding" };
export class AdFairPage {
    h;
    /** The words a person at LynkOmni was asked to look at. */
    asked = new Set();
    constructor(h) {
        this.h = h;
    }
    looks() { return adLooks(this.h.texts()); }
    /** The kind whose rules hold now: what was said, else what the words look like. */
    kind() { const a = this.h.about(); if (AD_KINDS.includes(a))
        return a; const s = this.looks(); return AD_EVERYBODY.includes(s) ? s : ""; }
    closed() { return AD_EVERYBODY.includes(this.kind()); }
    /** The fields for the campaign (core/ad_choices.py money). */
    ask() { const a = this.h.about(), s = this.looks(); return { about: a || null, looks: !AD_KINDS.includes(a) && AD_EVERYBODY.includes(s) ? s : "" }; }
    shut() { return this.closed() ? adShuts(this.h.who()) : []; }
    open() { return !this.h.about() && this.looks() !== ""; }
    list(L, x) { return new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(x); }
    names(L) { return this.list(L, this.shut().map((c) => L.t(AF_WHAT[c]))); }
    waits() { return this.asked.has(this.h.texts().join("\n")); }
    notes(L) {
        const { t, esc } = L, btn = (act, word) => `<button type="button" class="${L.btn.secondary}" data-act="adp:${act}">${esc(t(word))}</button>`, seems = this.looks(), about = this.h.about(), shut = this.shut(), kind = this.kind(), note = (s) => `<p class="sv-note">${esc(s)}</p>`;
        const who = { ...this.h.who(), about: kind }, far = kind ? this.h.platforms().filter((p) => adFair(p, who).some(([, w]) => w === "km")) : [], asks = kind ? this.h.platforms().filter((p) => adAsksFirst(p, who)) : [];
        return `${this.open() ? `${noticeHtml(t, { level: "warning", text: t("adp_fa_looks", { n: t(AF_KIND[seems]) }) })}<p class="sv-btns">${btn(`o_fa_yes:${seems}`, "adp_fa_yes")}${btn("o_fa_no", "adp_fa_no")}</p>` : ""}
      ${shut.length ? `${noticeHtml(t, { level: "warning", text: t("adp_fa_all", { n: this.names(L) }) })}<p class="sv-btns">${btn("o_fa_off", "adp_fa_off")}${about === "none" && !this.waits() ? btn("o_fa_person", "adp_fa_person") : ""}</p>${about === "none" && this.waits() ? noticeHtml(t, { level: "info", text: t("adp_fa_asked") }) : ""}` : this.closed() && about !== "none" && about ? note(t("adp_fa_open")) : ""}
      ${about === "politics" ? noticeHtml(t, { level: "info", text: t("adp_fa_law", { n: this.list(L, this.h.lands().map(L.country)) }) }) : ""}${far.length ? note(t("adp_fa_km", { name: this.list(L, far.map(this.h.name)) })) : ""}${asks.map((p) => (this.h.permit?.(p) === "asked" ? noticeHtml(t, { level: "info", text: t("adp_fa_ask_sent", { name: this.h.name(p) }) }) : `${note(t("adp_fa_ask", { name: this.h.name(p) }))}<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_fa_permit:${p}">${esc(t("adp_fa_ask_btn", { name: this.h.name(p) }))}</button></p>`)).join("")}`;
    }
    html(L, always = true) {
        const { t, esc } = L, a = this.h.about(), pick = always || AD_KINDS.includes(a) ? `<label class="sv-field" for="adoAbout"><span>${esc(t("adp_fa_title"))}</span><select id="adoAbout" data-in="adp:o_about"><option value="none">${esc(t("adp_fa_none"))}</option>${AD_KINDS.map((k) => `<option value="${k}"${k === a ? " selected" : ""}>${esc(t(AF_KIND[k]))}</option>`).join("")}</select></label>` : "";
        return `${pick}<div id="adoFair" tabindex="-1" aria-live="polite">${this.notes(L)}</div>`;
    }
    redraw(L) { const n = typeof document === "undefined" ? null : document.getElementById("adoFair"); if (n) {
        const x = this.notes(L);
        if (n.innerHTML !== x)
            n.innerHTML = x;
    } }
    person() { this.asked.add(this.h.texts().join("\n")); }
    /** What stops the ad, each beside its own box. */
    wrong(L) {
        const { t } = L, shut = this.shut(), out = [];
        if (this.open())
            out.push({ field: "adoFair", text: t("adp_fa_looks", { n: t(AF_KIND[this.looks()]) }) });
        if (shut.length)
            out.push({ field: "adoFair", text: this.h.about() === "none" && this.waits() ? t("adp_fa_asked") : t("adp_fa_all", { n: this.names(L) }) });
        if (this.h.about() === "politics")
            out.push({ field: "adoFair", text: t("adp_fa_law", { n: this.list(L, this.h.lands().map(L.country)) }) });
        return out;
    }
}
