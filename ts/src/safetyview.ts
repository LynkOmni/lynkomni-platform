/** LynkSafety on screen (build section 6), drawn only here from the working engine ts/src/safetylive.ts. The one report form is the same on every
 *  screen of LynkOmni (ts/src/reportform.ts): the thing reported is attached by the screen it was opened on and never typed again. The safety
 *  page adds the person's own reports (their step only) and the decisions about them, each with its rule, facts, who found it and how
 *  to ask for another look. Text on a tinted box is the primary text colour. Words: prefix sfr_. Acts are sfr:<what>:<id>. */
import type { LiveSafety } from "./safetylive.js";
import { reportAct, reportFormHtml, reportInput, sfBtn, sfP } from "./reportform.js";
import type { RfState, SfLook } from "./reportform.js";
import { sortedOptions } from "./menuorder.js";
import { noticeHtml } from "./errorbox.js";
import { HELP_RULES } from "./help.generated.js";
import { easyButtonHtml, easyHtml, easyReading, readAloudHtml, readAloudNote } from "./readaloud.js";
import type { ReadAloud } from "./readaloud.js";

export interface SfState extends RfState { appeal: string; why: string; missing: boolean; check: string; checked: string; helpOpen?: string; aloud?: ReadAloud }
function sfMine(H: LiveSafety, L: SfLook, st: SfState): string {
  const rows = H.mine(st.account).map((r) => { const s = H.status(r.id)!, c = H.find(r.case)!, end = s.acted === null ? (s.step === "received" ? L.t("sfr_first", { when: L.when(s.due) }) : "") : L.t(s.acted ? "sfr_out_acted" : "sfr_out_none");
    return `<li class="sfr-row"><strong>${L.esc(c.target.label || c.target.ref)}</strong><span>${L.esc(L.t(`sfr_r_${c.reason}`))}</span><span class="sfr-step">${L.esc(L.t(`sfr_s_${s.step}`))}</span>${end ? `<span>${L.esc(end)}</span>` : ""}<span class="sfr-id" dir="ltr">${L.esc(r.id)}</span></li>`; }).join("");
  return `<section class="sfr-sec"><h2>${L.esc(L.t("sfr_mine"))}</h2>${rows ? `<ul class="sfr-list">${rows}</ul>` : sfP(L, L.t("sfr_none"), "sfr-note")}</section>`;
}
/** Someone who reported without an account follows the report by its number: its step only, never what or who. */
function sfCheck(H: LiveSafety, L: SfLook, st: SfState): string {
  const s = st.checked ? H.status(st.checked) : null;
  const out = !st.checked ? "" : !s ? noticeHtml(L.t, { level: "error", text: L.t("sfr_check_none"), fix: { label: L.t("sfr_check_no"), focus: "sfCheck" } })
    : noticeHtml(L.t, { level: "info", text: [L.t(`sfr_s_${s.step}`), s.acted === null ? (s.step === "received" ? L.t("sfr_first", { when: L.when(s.due) }) : "") : L.t(s.acted ? "sfr_out_acted" : "sfr_out_none")].filter(Boolean).join(". ") });
  return `<section class="sfr-card"><h2>${L.esc(L.t("sfr_check"))}</h2><label class="sfr-field" for="sfCheck"><span>${L.esc(L.t("sfr_check_no"))}</span><input id="sfCheck" data-in="sfr:check" value="${L.esc(st.check)}" placeholder="${L.esc(L.t("sfr_check_hint"))}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>${out}<div class="sfr-btns">${sfBtn(L, "sfr:check", "sfr_check_go")}</div></section>`;
}
/** A decision about the person: what, the rule, the facts, who found it, and another look by someone else. */
function sfAbout(H: LiveSafety, L: SfLook, st: SfState): string {
  const list = H.about(st.account, st.now); if (list.length === 0) return "";
  return `<section class="sfr-sec"><h2>${L.esc(L.t("sfr_about"))}</h2>${list.map((a) => {
    if (!a.statement) return `<div class="sfr-card">${noticeHtml(L.t, { level: "info", text: L.t(`sfr_h_${a.held!}`, { what: a.label }) })}</div>`;
    const s = a.statement, p = a.appeal, open = st.appeal === a.id;
    const look = p ? noticeHtml(L.t, p.answer === "restored" ? { level: "success", text: L.t("sfr_restored") } : { level: "info", text: L.t(p.answer ? "sfr_kept" : "sfr_looking") }) + (p.answer ? sfP(L, L.t("sfr_facts", { facts: p.why })) : "")
      : st.now > s.until ? "" : open ? `<label class="sfr-field" for="sfWhy"><span>${L.esc(L.t("sfr_appeal_why"))}</span><textarea id="sfWhy" rows="3" data-in="sfr:why" data-draft="safety:appeal" placeholder="${L.esc(L.t("sfr_appeal_hint"))}">${L.esc(st.why)}</textarea></label>${st.missing ? noticeHtml(L.t, { level: "error", text: L.t("sfr_appeal_missing"), fix: { label: L.t("sfr_appeal_why"), focus: "sfWhy" } }) : ""}${st.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("sfr_ask_online") })}<div class="sfr-btns">${sfBtn(L, `sfr:ask:${a.id}`, "sfr_appeal_send", "sfr-primary")}</div>`
      : `${sfP(L, L.t("sfr_appeal_note", { when: L.when(s.until) }))}<div class="sfr-btns">${sfBtn(L, `sfr:appeal:${a.id}`, "sfr_appeal")}</div>`;
    return `<div class="sfr-card"><h3>${L.esc(L.t(`sfr_d_${s.decision}`, { what: a.label, n: s.days }))}</h3>${sfP(L, L.t("sfr_rule", { rule: L.t(`sfr_r_${s.rule}`) }))}${sfP(L, L.t("sfr_facts", { facts: s.facts }))}${sfP(L, L.t(`sfr_f_${s.foundBy}`))}${look}</div>`; }).join("")}</section>`;
}
const sfArticles = HELP_RULES.articles.filter((a) => a.topic === "safety" && a.audience === "everyone");
/** An article's own words, as they are read aloud. */
export function safetyArticleText(t: SfLook["t"], id: string): string { const a = sfArticles.find((x) => x.id === id); return a ? ["t", "s", ...Array.from({ length: a.body }, (_, i) => `b${i + 1}`)].map((k) => t(`hp_a_${id}_${k}`)).join("\n") : ""; }
/** Staying safe: LynkFAQ's own safety articles, A to Z, opened in place, in plain words and read aloud by the device. */
function sfStay(L: SfLook, st: SfState): string {
  const list = sortedOptions(sfArticles.map((a) => ({ value: a.id as string, label: L.t(`hp_a_${a.id}_t`) })), L.lang).rest;
  return `<section class="sfr-sec"><h2>${L.esc(L.t("sfr_stay"))}</h2><ul class="sfr-list">${list.map((o) => { const open = st.helpOpen === o.value, body = open ? safetyArticleText(L.t, o.value).split("\n").slice(1) : [];
    return `<li class="sfr-help"><button type="button" class="sfr-q" data-act="sfr:help:${L.esc(o.value)}" aria-expanded="${open}">${L.esc(o.label)}</button>${open ? `<div class="sfr-art">${st.aloud && easyReading() ? easyHtml(L.t, L.esc, body) : body.map((x, i) => `<p>${i === 0 ? `<strong>${L.esc(x)}</strong>` : L.esc(x)}</p>`).join("")}${st.aloud ? `<div class="sfr-btns">${readAloudHtml(L.t, L.esc, st.aloud, o.value)}${easyButtonHtml(L.t, L.esc)}</div>${readAloudNote(L.t, st.aloud, o.value)}` : ""}</div>` : ""}</li>`; }).join("")}</ul></section>`;
}
/** The whole safety page: for anyone, signed in or not. */
export function safetyPageHtml(H: LiveSafety, L: SfLook, st: SfState): string {
  const about = st.account ? sfAbout(H, L, st) : "";
  return `${st.online ? "" : noticeHtml(L.t, { level: "info", text: L.t("sfr_offline") })}${about}${reportFormHtml(L, st.form, st)}${st.account ? sfMine(H, L, st) : sfCheck(H, L, st)}${sfStay(L, st)}`;
}
/** The form's typing and choices, kept where the page is drawn from. Returns true when the page should be drawn again. */
export function safetyInput(st: SfState, box: string, value: string, checked: boolean): boolean {
  if (box === "sfr:why") st.why = value; else if (box === "sfr:check") st.check = value; else return reportInput(st, box, value, checked);
  return false;
}
export function safetyAct(H: LiveSafety, st: SfState, act: string): boolean {
  if (reportAct(H, st, act)) return true; const [, what = "", a = ""] = act.split(":");
  if (what === "help") { st.helpOpen = st.helpOpen === a ? "" : a; st.aloud?.stop(); return true; }
  if (what === "check") { st.checked = st.check.replace(/[\u2066\u2069]/gu, "").trim().toUpperCase(); return true; }
  if (what === "appeal") { st.appeal = a; st.why = ""; st.missing = false; return true; }
  if (what === "ask") { if (!st.online) return false; st.missing = st.why.trim() === ""; if (!st.missing && H.appeal(st.account, a, st.why, st.now).ok) { st.appeal = ""; st.why = ""; } return true; }
  return false;
}
