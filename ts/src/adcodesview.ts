/** Codes to print for one ad, each with its own scans and orders, and what each platform suggests itself (ADS piece 10; improvements 202 and 203). Cloud:
 *  services/ad_codes.py and AdOutside.advice. A scan is one more in a total: nobody is followed. Words adp_co_ and adp_av_. */
import { noticeHtml } from "./errorbox.js";
import { qrSvg } from "./qr.js";

export interface AdPrintCode { n: number; name: string; scans: number; orders: number }
export interface AdAdvice { id: string; kind: "budget" | "bid" | "people" | "picture" | "words"; cents: number | null }
export interface AdCodesRun { id: string; link: string; codes: AdPrintCode[]; advice: Readonly<Record<string, readonly AdAdvice[]>>; live: boolean }
export interface AdCodesLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string }; money: (cents: number) => string }
const ACV_KIND: Readonly<Record<AdAdvice["kind"], string>> = { budget: "adp_av_budget", bid: "adp_av_bid", people: "adp_av_people", picture: "adp_av_picture", words: "adp_av_words" };
/** The address in a printed code: the ad's page with the code's own mark. */
export const adCodeLink = (r: { id: string; link: string }, n: number): string => `${r.link}${r.link.includes("?") ? "&" : "?"}ad=${r.id}.print~${n}`;

export class AdCodesPage {
  name = ""; open = 0; bad = "";
  constructor(private h: { may: () => boolean; log: (type: string, payload: Record<string, unknown>) => void; name: (platform: string) => string }) {}
  act(r: AdCodesRun, a: string, v: string): boolean {
    if (a === "o_co_open") { this.open = this.open === Number(v) ? 0 : Number(v); return true; } if (a !== "o_co_make" || !this.h.may()) return a === "o_co_make";
    const name = this.name.trim(), low = name.toLowerCase(); this.bad = !name || [...name].length > 80 ? "adp_e_name" : r.codes.some((c) => c.name.toLowerCase() === low) ? "adp_wh_e_twice" : ""; if (this.bad) return true;
    const n = r.codes.length + 1; r.codes.push({ n, name, scans: 0, orders: 0 }); this.name = ""; this.open = n; this.h.log("adcode.made", { campaign: r.id, code: n }); return true;
  }
  input(w: string, v: string): boolean { if (w !== "o_co_name") return false; this.name = v; return true; }
  html(L: AdCodesLook, r: AdCodesRun): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), rows = [...r.codes].sort((a, b) => b.orders - a.orders || b.scans - a.scans || a.n - b.n), said = Object.entries(r.advice).filter(([, l]) => l.length);
    const code = (c: AdPrintCode): string => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(c.name)}</span><span class="sv-sub">${esc(t("adp_co_count", { a: num(c.scans), n: num(c.orders) }))}</span>${this.open === c.n ? `<span class="ad-qr">${qrSvg(adCodeLink(r, c.n), c.name, esc)}</span>` : ""}</span><button type="button" class="${L.btn.secondary}" aria-expanded="${this.open === c.n}" data-act="adp:o_co_open:${c.n}" aria-label="${esc(`${t("adp_co_show")}: ${c.name}`)}">${esc(t("adp_co_show"))}</button></li>`;
    return `${r.link && (rows.length || (r.live && this.h.may())) ? `<h3>${esc(t("adp_co_title"))}</h3><p class="sv-note">${esc(t("adp_co_note"))}</p>${rows.length ? `<ul class="sv-rows">${rows.map(code).join("")}</ul>` : ""}${r.live && this.h.may() ? `${this.bad ? noticeHtml(t, { level: "error", field: "adCoName", text: t(this.bad), how: t("adp_edit") }) : ""}<label class="sv-field" for="adCoName"><span>${esc(t("adp_co_name"))}</span><input class="text" id="adCoName" data-in="adp:o_co_name" maxlength="80" placeholder="${esc(t("adp_co_x"))}" value="${esc(this.name)}" autocomplete="off"></label><p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_co_make">${esc(t("adp_co_make"))}</button></p>` : ""}` : ""}
      ${said.length ? `<h3>${esc(t("adp_av_title"))}</h3><p class="sv-note">${esc(t("adp_av_note"))}</p><ul class="sv-rows">${said.flatMap(([p, l]) => l.map((x) => `<li><span class="sv-main"><span class="sv-nm">${esc(t(ACV_KIND[x.kind]))}</span><span class="sv-sub" data-names="off">${esc(this.h.name(p))}</span></span>${x.cents === null ? "" : `<strong>${esc(L.money(x.cents))}</strong>`}</li>`)).join("")}</ul>` : ""}`;
  }
}
