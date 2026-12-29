/** The page "Sales on my website" of Your ads outside LynkOmni (ADS piece 6; improvement 183): the line for the business's own website, its own
 *  server's key, a sample visitor to try it with, and what a platform's own tag means. Cloud: services/ad_site.py. Words adp_ws_ of web/advert. */
import { copyFieldHtml } from "./copyfield.js";
import { AD_SITE_DAYS, AD_SITE_TAG, AD_SITE_TO } from "./adsite.generated.js";
import { noticeHtml } from "./errorbox.js";
/** A website's name, tidied, or "" when it is none. No such file ever stands on LynkOmni's own pages (services/ad_site.py host). */
export function adSiteHost(text) {
    const s = text.trim().toLowerCase();
    let h = "";
    try {
        h = s ? new URL(s.includes("//") ? s : `https://${s}`).hostname.replace(/^www\./, "") : "";
    }
    catch {
        return "";
    }
    return /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/.test(h) && h !== "lynkomni.com" && !h.endsWith(".lynkomni.com") ? h : "";
}
const ASV_YES = "lynkOrders.yes();\nlynkOrders.no();", asvOrder = (money) => `lynkOrders.order({ id: "1001", value: 4500, currency: "${money}" });`;
const asvServer = (key, money) => `POST ${AD_SITE_TO}\nAuthorization: Bearer ${key}\n\n{"id": "1001", "state": "paid", "value": 4500, "currency": "${money}", "ad": "", "yes": true}`;
export class AdSitePage {
    h;
    own = null;
    tags = [];
    site = "";
    key = "";
    bad = false;
    n = 0;
    /** The sample visitor: what they said, and what came of their order. */
    said = "";
    got = "";
    constructor(h) {
        this.h = h;
    }
    text(k) { const code = this.own?.code ?? ""; return k === "tag" ? AD_SITE_TAG.replace("@SITE@", code) : k === "yes" ? ASV_YES : k === "order" ? asvOrder(this.h.currency()) : asvServer(this.key, this.h.currency()); }
    input(w, v) { if (w !== "o_ws_site")
        return ""; this.site = v; this.bad = false; return "typed"; }
    act(w, v) {
        if (w === "o_ws_said") {
            this.said = v === "yes" ? "yes" : "no";
            this.got = "";
            return true;
        }
        if (w === "o_ws_try") {
            this.got = this.said === "yes" ? "counted" : "none";
            if (this.own && this.got === "counted")
                this.own.heard++;
            return true;
        }
        if (!this.h.may())
            return true;
        if (w === "o_ws_add") {
            const host = adSiteHost(this.site);
            this.bad = !host;
            if (host) {
                this.own = { host, code: `web_practice${++this.n}`, heard: 0, server: false };
                this.said = this.got = "";
                this.h.log("adsite.added", {});
            }
            return true;
        }
        if (w === "o_ws_off") {
            this.own = null;
            this.key = "";
            this.h.log("adsite.removed", {});
            return true;
        }
        if (w === "o_ws_key" && this.own) {
            this.own.server = true;
            this.key = `lads_practice_${++this.n}`;
            this.h.log("adsite.connected", {});
            return true;
        }
        if (w === "o_ws_key_off" && this.own) {
            this.own.server = false;
            this.key = "";
            return true;
        }
        if (w === "o_ws_tag" && this.h.platforms().includes(v)) {
            this.tags = this.tags.includes(v) ? this.tags.filter((x) => x !== v) : [...this.tags, v];
            this.h.log("adsite.tag", { platform: v });
            return true;
        }
        return true;
    }
    html(L, problem) {
        const { t, esc } = L, num = (n) => new Intl.NumberFormat(L.locale).format(n), may = this.h.may(), note = (k, v) => `<p class="sv-note">${esc(t(k, v))}</p>`, btn = (act, word, main = false, on) => `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}"${on === undefined ? "" : ` aria-pressed="${on}"`} data-act="adp:${act}">${esc(t(word))}</button>`;
        const code = (k, label) => copyFieldHtml(t, { name: label, value: this.text(k), long: true }), step = (n, k) => `<h3>${num(n)}. ${esc(t(k))}</h3>`;
        const o = this.own, setup = o ? `<ul class="sv-rows"><li><span class="sv-main"><span class="sv-nm" dir="ltr" data-names="off">${esc(o.host)}</span><span class="sv-sub">${esc(t("adp_ws_heard", { n: num(o.heard) }))}</span></span>${may ? btn("o_ws_off", "adp_c_remove") : ""}</li></ul>
      ${step(1, "adp_ws_step1")}${code("tag", t("adp_ws_step1"))}${step(2, "adp_ws_step2")}${note("adp_ws_only")}${code("yes", t("adp_ws_step2"))}${step(3, "adp_ws_step3")}${code("order", t("adp_ws_step3"))}
      ${this.h.practice() ? `<h3>${esc(t("adp_ws_try"))}</h3><div class="sv-chips" role="group" aria-label="${esc(t("adp_ws_try"))}">${btn("o_ws_said:yes", "adp_ws_said_yes", false, this.said === "yes")}${btn("o_ws_said:no", "adp_ws_said_no", false, this.said === "no")}</div><p class="sv-btns">${btn("o_ws_try", "adp_ws_order")}</p><div aria-live="polite">${this.got ? noticeHtml(t, { level: this.got === "counted" ? "success" : "info", text: t(this.got === "counted" ? "adp_ws_counted" : "adp_ws_none") }) : ""}</div>` : ""}
      <h3>${esc(t("adp_ws_server"))}</h3>${note("adp_ws_server_h")}${this.key ? `${noticeHtml(t, { level: "warning", text: t("adp_ws_key_h") })}${code("server", t("adp_ws_server"))}` : ""}${may ? `<p class="sv-btns">${btn("o_ws_key", "adp_ws_key")}${o.server ? btn("o_ws_key_off", "adp_ws_key_off") : ""}</p>` : ""}`
            : `<label class="sv-field" for="adWs"><span>${esc(t("adp_ws_site"))}</span><input class="text" id="adWs" type="url" inputmode="url" dir="ltr" data-in="adp:o_ws_site" placeholder="bakery.example" value="${esc(this.site)}" autocomplete="off"></label>${this.bad ? problem(t("adp_ws_e_site")) : ""}${may ? `<p class="sv-btns">${btn("o_ws_add", "adp_ws_add", true)}</p>` : ""}`;
        const out = this.h.platforms(), tags = out.length ? `<div>${out.map((p) => `<label class="ad-tick" for="adWs_${esc(p)}"><input type="checkbox" id="adWs_${esc(p)}" data-act="adp:o_ws_tag:${esc(p)}"${this.tags.includes(p) ? " checked" : ""}${may ? "" : ` disabled data-why="${esc(t("adp_ws_who"))}"`}><span class="sv-main"><span class="sv-nm">${esc(t("adp_ws_tag", { name: this.h.name(p) }))}</span></span></label>`).join("")}</div>` : "";
        return `<h2>${esc(t("adp_ws_title"))}</h2>${note("adp_ws_intro", { n: num(AD_SITE_DAYS) })}${setup}<h3>${esc(t("adp_ws_tags"))}</h3>${note("adp_ws_tags_h")}${tags}`;
    }
}
