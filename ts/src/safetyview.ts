/** LynkSafety on screen (build section 6), drawn only here from the working engine ts/src/safetylive.ts. reportFormHtml is the one report
 *  form for every screen of LynkOmni: the thing reported is attached by the screen it was opened on and never typed again. The safety
 *  page adds the person's own reports (their step only) and the decisions about them, each with its rule, facts, who found it and how
 *  to ask for another look. Text on a tinted box is the primary text colour. Words: prefix sfr_. Acts are sfr:<what>:<id>. */
import { SAFETY_RULES } from "./safety.generated.js";
import { saDue, saReasons, saUrgent } from "./safetylive.js";
import type { LiveSafety, SaReason, SaTarget, SaThing } from "./safetylive.js";
import { sortedOptions } from "./menuorder.js";
import { noticeHtml } from "./errorbox.js";
import { alertNoteHtml } from "./alertcard.js";
import { HELP_RULES } from "./help.generated.js";
import { easyButtonHtml, easyHtml, easyReading, readAloudHtml, readAloudNote } from "./readaloud.js";
import type { ReadAloud } from "./readaloud.js";

export interface SfLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; when: (at: number) => string;
  /** The country's emergency numbers from its pack, the main one first, only when confirmed from an official source; else none. */
  emergency?: { country: string; numbers: readonly string[] } }
export interface SfForm { attached: SaTarget | null; kind: SaThing; ref: string; reason: SaReason | ""; text: string; noName: boolean; bad: "" | "ref" | "reason" | "wait" | "own"; sent: string }
export interface SfState { account: string; now: number; online: boolean; form: SfForm; appeal: string; why: string; missing: boolean; waiting: SfForm[]; check: string; checked: string; helpOpen?: string; aloud?: ReadAloud }
/** A report made offline: kept, and never shown as sent or numbered before it is. */
const QUEUED = "queued";
export const newSfForm = (attached: SaTarget | null = null): SfForm => ({ attached, kind: attached?.kind ?? "offer", ref: attached?.ref ?? "", reason: "", text: "", noName: false, bad: "", sent: "" });

const sfBtn = (L: SfLook, act: string, key: string, cls = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}">${L.esc(L.t(key))}</button>`;
const sfP = (L: SfLook, text: string, cls = ""): string => `<p${cls ? ` class="${cls}"` : ""}>${L.esc(text)}</p>`;
const sfSelect = (L: SfLook, id: string, dataIn: string, label: string, opts: readonly { value: string; label: string }[], now: string, first = ""): string =>
  `<label class="sfr-field" for="${id}"><span>${L.esc(label)}</span><select id="${id}" data-in="${dataIn}">${first ? `<option value=""${now === "" ? " selected" : ""}>${L.esc(first)}</option>` : ""}${opts.map((o) => `<option value="${L.esc(o.value)}"${o.value === now ? " selected" : ""}>${L.esc(o.label)}</option>`).join("")}</select></label>`;

/** Danger to a person: the local emergency number at once, one tap to call it. LynkOmni never makes the call and is no emergency service. */
export function emergencyHtml(L: SfLook): string {
  const e = L.emergency, calls = e?.numbers.length ? `${sfP(L, L.t("sfr_call_in", { country: e.country }))}<div class="sfr-btns">${e.numbers.map((n, i) => `<a class="sfr-call${i === 0 ? " sfr-primary" : ""}" href="tel:${L.esc(n.replace(/\D/g, ""))}">${L.esc(L.t("sfr_call", { number: n }))}</a>`).join("")}</div>` : "";
  return alertNoteHtml(L.t, { word: "take_care", text: L.t("sfr_danger") }) + calls;
}
/** The one report form. Attached: only what is wrong is asked. Danger shows the emergency line at once. */
export function reportFormHtml(L: SfLook, f: SfForm, o: { now: number; account: string }): string {
  if (f.sent === QUEUED) return `<section class="sfr-card">${noticeHtml(L.t, { level: "info", text: L.t("sfr_queued") })}${f.reason !== "" && saUrgent(f.reason) ? emergencyHtml(L) : ""}<div class="sfr-btns">${sfBtn(L, "sfr:again", "sfr_again")}</div></section>`;
  if (f.sent) return `<section class="sfr-card">${noticeHtml(L.t, { level: "success", text: L.t("sfr_sent", { id: f.sent }) })}${sfP(L, L.t("sfr_sent_next"))}${f.reason !== "" && saUrgent(f.reason) ? emergencyHtml(L) : ""}<div class="sfr-btns">${sfBtn(L, "sfr:again", "sfr_again")}</div></section>`;
  const things = sortedOptions((Object.keys(SAFETY_RULES.things) as SaThing[]).map((k) => ({ value: k as string, label: L.t(`sfr_k_${k}`) })), L.lang).rest;
  const sorted = sortedOptions(saReasons(f.kind).filter((k) => k !== "other" && k !== "danger").map((k) => ({ value: k as string, label: L.t(`sfr_r_${k}`) })), L.lang).rest;
  const reasons = [{ value: "danger", label: L.t("sfr_r_danger") }, ...sorted, { value: "other", label: L.t("sfr_r_other") }];   // danger is always first, something else always last
  const what = f.attached
    ? `<p class="sfr-what"><strong>${L.esc(L.t("sfr_attached", { what: f.attached.label }))}</strong></p>`
    : `${sfSelect(L, "sfThing", "sfr:kind", L.t("sfr_thing"), things, f.kind)}<label class="sfr-field" for="sfRef"><span>${L.esc(L.t("sfr_ref"))}</span><input id="sfRef" data-in="sfr:ref" value="${L.esc(f.ref)}" placeholder="${L.esc(L.t("sfr_ref_hint"))}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>${f.bad === "ref" ? noticeHtml(L.t, { level: "error", text: L.t("sfr_ref_missing"), fix: { label: L.t("sfr_ref"), focus: "sfRef" } }) : ""}`;
  return `<section class="sfr-card"><h2>${L.esc(L.t("sfr_new"))}</h2>${what}
    ${sfSelect(L, "sfReason", "sfr:reason", L.t("sfr_reason"), reasons, f.reason, L.t("sfr_choose"))}
    ${f.bad === "reason" ? noticeHtml(L.t, { level: "error", text: L.t("sfr_reason_missing"), fix: { label: L.t("sfr_reason"), focus: "sfReason" } }) : ""}
    ${f.reason !== "" && saUrgent(f.reason) ? emergencyHtml(L) : ""}
    <label class="sfr-field" for="sfText"><span>${L.esc(L.t("sfr_text"))}</span><textarea id="sfText" rows="3" maxlength="${SAFETY_RULES.text_max}" data-in="sfr:text" data-draft="safety:new" placeholder="${L.esc(L.t("sfr_text_hint"))}">${L.esc(f.text)}</textarea></label>
    ${o.account ? `<label class="sfr-tick"><input type="checkbox" data-in="sfr:noname"${f.noName ? " checked" : ""}><span>${L.esc(L.t("sfr_noname"))}</span></label>` : ""}
    ${f.bad === "wait" || f.bad === "own" ? noticeHtml(L.t, { level: "error", text: L.t(`sfr_${f.bad}`), how: L.t(`sfr_${f.bad}_how`) }) : ""}
    ${f.reason ? sfP(L, L.t("sfr_first", { when: L.when(saDue(f.reason, o.now)) })) : ""}${sfP(L, L.t("sfr_private"), "sfr-note")}
    <div class="sfr-btns">${sfBtn(L, "sfr:send", "sfr_send", "sfr-primary")}</div></section>`;
}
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
  const f = st.form;
  if (box === "sfr:ref") f.ref = value; else if (box === "sfr:text") f.text = value; else if (box === "sfr:why") st.why = value; else if (box === "sfr:check") st.check = value; else if (box === "sfr:noname") f.noName = checked;
  else if (box === "sfr:kind") { f.kind = value as SaThing; if (f.reason && !saReasons(f.kind).includes(f.reason)) f.reason = ""; f.bad = ""; return true; }
  else if (box === "sfr:reason") { f.reason = value as SaReason | ""; f.bad = ""; return true; }
  return false;
}
const sfSend = (H: LiveSafety, st: SfState, f: SfForm): { ok: boolean; why?: string; id?: string } => H.report({ reporter: f.noName ? "" : st.account, target: f.attached ?? { kind: f.kind, ref: f.ref, label: "", owner: "", lang: "" }, reason: f.reason as SaReason, text: f.text, at: st.now });
/** Back online: what was kept goes now, in order, and the last one shows its number. One that is refused opens again with why. */
export function safetyOnline(H: LiveSafety, st: SfState): boolean {
  if (!st.online || st.waiting.length === 0) return false;
  for (const f of st.waiting.splice(0)) { const r = sfSend(H, st, f); st.form = { ...f, sent: r.ok ? r.id! : "", bad: r.ok ? "" : r.why === "wait" || r.why === "own" ? r.why : "ref" }; } return true;
}
export function safetyAct(H: LiveSafety, st: SfState, act: string): boolean {
  const [, what = "", a = ""] = act.split(":"), f = st.form;
  if (what === "help") { st.helpOpen = st.helpOpen === a ? "" : a; st.aloud?.stop(); return true; }
  if (what === "again") { st.form = newSfForm(); return true; }
  if (what === "check") { st.checked = st.check.trim().toUpperCase(); return true; }
  if (what === "send") {
    f.bad = ""; if (!f.attached && f.ref.trim() === "") { f.bad = "ref"; return true; } if (f.reason === "") { f.bad = "reason"; return true; }
    if (!st.online) { st.waiting.push({ ...f }); f.sent = QUEUED; return true; }
    const r = sfSend(H, st, f);
    if (r.ok) f.sent = r.id!; else f.bad = r.why === "wait" || r.why === "own" ? r.why : r.why === "reason" ? "reason" : "ref"; return true;
  }
  if (what === "appeal") { st.appeal = a; st.why = ""; st.missing = false; return true; }
  if (what === "ask") { if (!st.online) return false; st.missing = st.why.trim() === ""; if (!st.missing && H.appeal(st.account, a, st.why, st.now).ok) { st.appeal = ""; st.why = ""; } return true; }
  return false;
}
