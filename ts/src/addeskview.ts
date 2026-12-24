/** The desk for reported adverts on the support team's screen (ADS UPDATE 79.10; build section 6), drawn only here from ts/src/addesk.ts:
 *  the reported adverts and the appeals, and, beside a request from an advertiser, that advertiser's own adverts. Words in the support
 *  desk's pack (prefix adk_) and web/assist (aw_). Acts are adk:<what>:<advert>; boxes adk:why:<advert> and adk:rule:<advert>. */
import type { AdDesk, AdkAd } from "./addesk.js";
import { ADS } from "./ads.generated.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

export interface AdkLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; when: (at: number) => string; name: (advertiser: string) => string; text: (ad: string) => string }
export interface AdkView { me: string; whys: Record<string, string>; rules: Record<string, string>; msg: Notice | null }
export const newAdkView = (me: string): AdkView => ({ me, whys: {}, rules: {}, msg: null });
const ADK_REASON: Readonly<Record<string, string>> = { scam: "adk_r_scam", harm: "aw_r_unsafe", untrue: "aw_r_fact", unsuitable: "adk_r_unsuitable" };
const ADK_STATE: Readonly<Record<string, string>> = { showing: "adk_s_showing", paused: "adk_s_paused", change: "adk_s_change", resent: "adk_s_paused", stopped: "adk_s_stopped" };
const ADK_DO: Readonly<Record<string, string>> = { back: "adk_back", change: "adk_change", stop: "adk_stop", restored: "adk_back", kept: "adk_keep" };

function adkCard(D: AdDesk, L: AdkLook, st: AdkView, a: AdkAd, now: number): string {
  const { t, esc } = L, id = esc(a.id), appeal = a.appeal !== null && a.appeal.answer === null, own = st.me === a.approver || (appeal && st.me === a.by);
  const n = Object.values(a.reasons).reduce((x, y) => x + y, 0), acts = appeal ? ADS.review.appeal_answers : ADS.review.outcomes;
  const said = Object.entries(a.reasons).map(([r, k]) => `<li>${esc(t(ADK_REASON[r]!))} (${k})</li>`).join("");
  const form = own ? `<p class="sud-only">${esc(t("aw_second"))}</p>`
    : `${appeal ? "" : `<label class="field" for="adkRule_${id}"><span>${esc(t("adk_rule"))}</span><select id="adkRule_${id}" data-in="adk:rule:${id}"><option value="">${esc(t("adk_need_rule"))}</option>${ADS.review.reasons.map((r) => `<option value="${r}"${st.rules[a.id] === r ? " selected" : ""}>${esc(t(ADK_REASON[r]!))}</option>`).join("")}</select></label>`}
      <label class="field" for="adkWhy_${id}"><span>${esc(t("aw_why"))}</span><input id="adkWhy_${id}" data-in="adk:why:${id}" value="${esc(st.whys[a.id] ?? "")}" placeholder="${esc(t("adk_hint"))}" autocomplete="off"></label>
      <div class="sud-acts">${acts.map((x) => `<button type="button" class="btn ghost" data-act="adk:${x}:${id}">${esc(t(ADK_DO[x]!))}</button>`).join("")}</div>`;
  return `<article class="sud-block"><h3>${esc(L.text(a.id))}</h3><p>${esc(t("adk_by", { name: L.name(a.advertiser) }))} · <strong>${esc(t(ADK_STATE[a.state]!))}</strong></p>
    ${appeal ? `<p><strong>${esc(t("adk_asks"))}</strong></p><p>${esc(t(ADK_REASON[a.rule]!))}: ${esc(a.why)}</p>` : n ? `<p><strong>${esc(t("aw_n", { n }))}</strong></p><ul class="aw-why">${said}</ul>` : ""}
    ${a.due === null ? "" : `<p>${esc(t("aw_when", { when: L.when(a.due) }))}</p>`}${D.lookAt(a.advertiser, now) ? `<p class="sud-only">${esc(t("adk_stops", { n: D.stoppedLately(a.advertiser, now) }))}</p>` : ""}${form}</article>`;
}
/** What waits. Nothing waiting: nothing drawn. */
export function adDeskHtml(D: AdDesk, L: AdkLook, st: AdkView, now: number): string {
  const rows = D.waiting(); if (rows.length === 0 && !st.msg) return "";
  return `<section class="aw-desk">${st.msg ? noticeHtml(L.t, st.msg) : ""}${rows.length ? `<h2>${L.esc(L.t("adk_title"))} <span class="sud-n">${rows.length}</span></h2><div class="aw-list">${rows.map((id) => adkCard(D, L, st, D.ads.get(id)!, now)).join("")}</div>` : ""}</section>`;
}
/** The advertiser support desk: the adverts of the advertiser whose request is open, each as the advertiser reads it. */
export function adkMineHtml(D: AdDesk, L: AdkLook, advertiser: string): string {
  const rows = [...D.ads.values()].filter((a) => a.advertiser === advertiser); if (rows.length === 0) return "";
  return `<section class="aw-desk"><div class="sud-block"><h3>${L.esc(L.t("adk_mine", { name: L.name(advertiser) }))}</h3><ul class="aw-why">${rows.map((a) => { const x = D.toldAdvertiser(a.id);
    return `<li>${L.esc(L.text(a.id))}: <strong>${L.esc(L.t(ADK_STATE[x.state]!))}</strong>${x.rule ? `. ${L.esc(L.t(ADK_REASON[x.rule]!))}` : ""}${x.why ? `. ${L.esc(x.why)}` : ""}</li>`; }).join("")}</ul></div></section>`;
}
export function adDeskAct(D: AdDesk, st: AdkView, t: AdkLook["t"], online: boolean, now: number, act: string): boolean {
  const [area, what = "", ad = ""] = act.split(":"); if (area !== "adk" || !(what in ADK_DO)) return false;
  if (!online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  const why = st.whys[ad] ?? "", bad = what === "restored" || what === "kept" ? D.answer(st.me, ad, what, why, now) : D.decide(st.me, ad, what, st.rules[ad] ?? "", why, now);
  if (bad === "") { delete st.whys[ad]; delete st.rules[ad]; st.msg = { level: "success", text: t(what === "change" ? "adk_s_change" : what === "stop" || what === "kept" ? "adk_s_stopped" : "adk_s_showing") }; }
  else st.msg = bad === "rule" ? { level: "error", text: t("adk_need_rule"), fix: { label: t("adk_rule"), focus: `adkRule_${ad}` } }
    : bad === "why" ? { level: "error", text: t("aw_need"), fix: { label: t("aw_why"), focus: `adkWhy_${ad}` } } : { level: "info", text: t("aw_second") };
  return true;
}
/** Typing and choosing are kept where the card is drawn from. */
export function adDeskInput(st: AdkView, box: string, value: string): boolean {
  const [area, what, ad = ""] = box.split(":"); if (area !== "adk") return false;
  if (what === "why") st.whys[ad] = value; else if (what === "rule") st.rules[ad] = value; else return false;
  return true;
}
