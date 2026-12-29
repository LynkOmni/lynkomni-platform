/** Starting country by country, and the words the owner locks (LynkAds; build section 12), on ts/src/adworld.ts. Drawn only here, inside Your
 *  adverts. Words adp_wd_ and adp_bl_. */
import type { AdplLook } from "./adplanview.js";
import type { AdWent } from "./adworld.js";

export interface AdwLook extends AdplLook { country: (code: string) => string }
/** Why the next country waits for a person. */
export const ADW_WHY: Readonly<Record<Exclude<AdWent, "">, string>> = { dear: "adp_wd_dear", silent: "adp_wd_silent", refused: "adp_wd_refused", stopped: "adp_wd_stopped" };
export function adWavesHtml(L: AdwLook, on: boolean, waves: readonly { where: string; after: number }[], free: readonly string[], form: { wc: string; wa: string }): string {
  const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n);
  return `<label class="ad-tick" for="adoWaves"><input type="checkbox" id="adoWaves" data-act="adp:o_waves"${on ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${esc(t("adp_wd_waves"))}</span><span class="sv-sub">${esc(t("adp_wd_waves_h"))}</span></span></label>${on ? `
    ${waves.length ? `<ul class="sv-rows">${waves.map((w, n) => `<li><span class="sv-main"><span class="sv-nm">${esc(L.country(w.where))}</span><span class="sv-sub">${esc(t("adp_wd_after"))}: ${num(w.after)}</span></span><button type="button" class="${L.btn.secondary}" data-act="adp:o_wave_off:${n}" aria-label="${esc(`${t("adp_c_remove")}: ${L.country(w.where)}`)}">${esc(t("adp_c_remove"))}</button></li>`).join("")}</ul>` : ""}
    ${free.length ? `<div class="ad-rule"><label class="sv-field" for="adoWc"><span>${esc(t("adp_country"))}</span><select id="adoWc" data-in="adp:o_wc">${free.map((c): [string, string] => [c, L.country(c)]).sort((a, b) => a[1].localeCompare(b[1], L.locale)).map(([c, n]) => `<option value="${esc(c)}"${c === form.wc ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label><label class="sv-field" for="adoWa"><span>${esc(t("adp_wd_after"))}</span><input class="text" id="adoWa" data-in="adp:o_wa" inputmode="numeric" placeholder="7" value="${esc(form.wa)}" autocomplete="off"></label></div><p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_wave">${esc(t("adp_wd_add"))}</button></p>` : ""}` : ""}`;
}
export interface AdwRow { id: string; name: string; open: boolean; waves: { where: string; day: number; cents: number; started: boolean }[]; why: string }
/** Every launch that still has a country to start: what has started, what comes when, and what waits for a person. */
export function adLaunchesHtml(L: AdwLook, rows: readonly AdwRow[]): string {
  const { t, esc } = L; if (!rows.length) return "";
  return `<h2>${esc(t("adp_wd_waves"))}</h2>${rows.map((r) => { const next = r.waves.findIndex((w) => !w.started); return `<section class="ad-test" aria-label="${esc(r.name)}"><p><strong dir="auto" data-names="off">${esc(r.name)}</strong></p><ul class="sv-rows">${r.waves.map((w, n) => `<li><span class="sv-main"><span class="sv-nm">${esc(L.country(w.where))}</span><span class="sv-sub">${esc(L.money(w.cents))} · ${esc(w.started ? t("adp_s_approved") : n === next && r.why ? t("adp_wd_held") : t("adp_n_later", { n: L.day(w.day) }))}</span></span></li>`).join("")}</ul>${r.why ? `<p>${esc(t(r.why))}</p>` : ""}<p class="sv-btns"><button type="button" class="${r.why ? L.btn.primary : L.btn.secondary}" data-act="adp:o_wd_go:${esc(r.id)}">${esc(t("adp_wd_now"))}</button><button type="button" class="${L.btn.secondary}" data-act="adp:o_wd_off:${esc(r.id)}">${esc(t("adp_wd_none"))}</button></p></section>`; }).join("")}`;
}
