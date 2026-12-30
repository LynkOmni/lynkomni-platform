/** Correcting a refused ad and sending it again in one go (LynkAds, ADS-19), and on the result page the credit rule, what came of the ads, and all
 *  channels together (ADS-13, 14, 15; build section 12). In real use services/ad_outside.py fix, kinds, rule_of_credit and signed decide. Words adp_fx_, adp_cr_, adp_mx_. */
import { AD_CREDIT, adCredit } from "./adcredit.js";
import type { AdCredit } from "./adcredit.js";
import { AD_MIX_WEEKS, adMix } from "./admix.js";

export interface AfxLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; language: string; btn: { primary: string; secondary: string }; money: (cents: number) => string }
export interface AfxNo { key: string; name: string; why: string; closed: boolean }
/** A sale with every ad its buyer came through before; the days are only used to share the credit. */
export interface AfxSale { touches: [string, number][]; cents: number; day: number }
const AFX_WHY: Readonly<Record<string, string>> = { words: "adp_fx_words", claim: "adp_fx_words", price_words: "adp_fx_words", picture: "adp_fx_picture", text_in_photo: "adp_fx_picture", page: "adp_fx_page", landing_page: "adp_fx_page", age_label: "adp_fx_age" };
const AFX_RULE: Readonly<Record<AdCredit, string>> = { last: "adp_cr_last", first: "adp_cr_first", even: "adp_cr_even", ends: "adp_cr_ends", near: "adp_cr_near" };

export const adFixWords = (why: string): boolean => AFX_WHY[why] === "adp_fx_words";
export function adFixHtml(L: AfxLook, no: readonly AfxNo[], text: string, head: string): string {
  if (!no.length) return ""; const { t, esc } = L, open = no.some((x) => !x.closed);
  return `<h3>${esc(t("adp_fx_title"))}</h3><ul class="sv-rows">${no.map((x) => `<li><span class="sv-main"><span class="sv-nm" data-names="off">${esc(x.name)}</span><span class="sv-sub">${esc(x.closed ? t("adp_fx_closed", { name: x.name }) : t(AFX_WHY[x.why] ?? "adp_fx_none"))}</span></span></li>`).join("")}</ul>${open ? `<label class="sv-field" for="adoFixText"><span>${esc(t("adp_words"))} (${esc(L.language)})</span><textarea id="adoFixText" rows="2" data-in="adp:o_fx_text" data-draft="adp:o_fx_text" placeholder="${esc(t("adp_x_bread"))}">${esc(text)}</textarea></label><label class="sv-field" for="adoFixHead"><span>${esc(t("adp_o_head"))}</span><input class="text" id="adoFixHead" data-in="adp:o_fx_head" placeholder="${esc(t("adp_x_bread"))}" value="${esc(head)}" autocomplete="off"></label><p class="sv-note">${esc(t("adp_fx_note"))}</p><p class="sv-btns"><button type="button" class="${L.btn.primary}" data-act="adp:o_fx_go">${esc(t("adp_fx_go"))}</button></p>` : ""}`;
}

export function adCreditHtml(L: AfxLook, rule: AdCredit, sales: readonly AfxSale[], name: (k: string) => string): string {
  if (!sales.length) return ""; const { t, esc } = L, sum: Record<string, number> = {}; for (const s of sales) for (const [k, n] of Object.entries(adCredit(s.touches, rule, s.cents, s.day))) sum[k] = (sum[k] ?? 0) + n;
  return `<h3>${esc(t("adp_cr_title"))}</h3><label class="sv-field" for="adoCredit"><span>${esc(t("adp_cr_note"))}</span><select id="adoCredit" data-in="adp:o_credit">${AD_CREDIT.map((k) => `<option value="${k}"${k === rule ? " selected" : ""}>${esc(t(AFX_RULE[k]))}</option>`).join("")}</select></label><ul class="sv-rows">${Object.entries(sum).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([k, n]) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(name(k))}</span></span><strong>${esc(L.money(n))}</strong></li>`).join("")}</ul>`;
}
/** Orders, bookings and calls, each once; a call is never an order. */
export function adKindsHtml(L: AfxLook, n: { sale: number; booking: number; call: number; sign_up?: number; basket?: number; form?: number }): string {
  const num = (x: number): string => new Intl.NumberFormat(L.locale).format(x); if (!n.booking && !n.call && !n.sign_up && !n.basket && !n.form) return "";
  return `<h3>${L.esc(L.t("adp_kd_title"))}</h3><ul class="sv-rows">${([["adp_r_orders", n.sale], ["adp_g_bookings", n.booking], ["adp_kd_calls", n.call], ["adp_ct_sign_up", n.sign_up ?? 0], ["adp_ct_basket", n.basket ?? 0], ["adp_ct_form", n.form ?? 0]] as const).filter(([w, x]) => x || !w.startsWith("adp_ct_")).map(([w, x]) => `<li><span class="sv-main"><span class="sv-nm">${L.esc(L.t(w))}</span></span><strong>${num(x)}</strong></li>`).join("")}</ul>`;
}
export function adMixHtml(L: AfxLook, spent: Readonly<Record<string, readonly number[]>>, sold: readonly number[], name: (k: string) => string): string {
  if (!sold.length) return ""; const { t, esc } = L, num = (x: number): string => new Intl.NumberFormat(L.locale).format(x), m = adMix(spent, sold), twin = new Set(m.alike.flat());
  const rows = Object.entries(m.channels).sort((a, b) => (b[1].back?.[1] ?? 0) - (a[1].back?.[1] ?? 0));
  return `<h3>${esc(t("adp_mx_title"))}</h3><p class="sv-note">${esc(t("adp_mx_note"))}</p>${m.state === "few" ? `<p class="sv-note">${esc(t("adp_mx_few", { n: num(AD_MIX_WEEKS) }))}</p>` : `<ul class="sv-rows">${rows.map(([k, r]) => `<li><span class="sv-main"><span class="sv-nm" data-names="off">${esc(name(k))}</span><span class="sv-sub">${esc(r.state === "ok" && r.back ? t("adp_mx_back", { n: L.money(r.back[1]), m: L.money(100), a: L.money(r.back[0]), b: L.money(r.back[2]) }) : t(twin.has(k) ? "adp_mx_alike" : "adp_lf_unsure"))}</span></span></li>`).join("")}</ul>`}`;
}
