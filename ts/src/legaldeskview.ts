/** "Legal requests" in LynkOmni's Control Center (build section 12, table 103.9), drawn only here on ts/src/legaldesk.ts: requests from
 *  courts and other authorities, decided by two people, and a legal name seen only with the person's yes. Words ldv_, ctv_, crv_ and cc_
 *  (the page's own pack), aw_ (web/assist). Acts and inputs start with ldv:. */
import { noticeHtml } from "./errorbox.js";
import { eyeValueHtml } from "./eye.js";
import type { Notice } from "./errorbox.js";
import { LEGAL_DESK } from "./legaldesk.generated.js";
import { LD_FIELDS, ldMay } from "./legaldesk.js";
import type { LdBasis, LdField, LdHow, LdRefuse, LdRequest, LdWhy, LegalNames, LegalRequests } from "./legaldesk.js";

export interface LdvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; country: (code: string) => string; countries: readonly string[]; when: (minute: number) => string; answer: (id: string) => Partial<Record<LdField, string>>; name: (id: string) => string }
export interface LdvData { requests: LegalRequests; names: LegalNames }
export interface LdvView { msg: Notice | null; f: Record<string, string>; ticks: string[]; shown: string }
export const newLdvView = (): LdvView => ({ msg: null, f: { country: "RW", basis: "", why: "" }, ticks: [], shown: "" });

const LDV_DAY = 1440, ldvDay = (lang: string, m: number): string => new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" }).format(m * 60_000);
const LDV_BASIS: Readonly<Record<LdBasis, string>> = { court_order: "ldv_b_court", written_law: "ldv_b_law", life_in_danger: "ldv_b_life" };
const LDV_HOW: Readonly<Record<LdHow, string>> = { official_number: "ldv_h_number", official_address: "ldv_h_address", in_person: "ldv_h_person" };
const LDV_FIELD: Readonly<Record<LdField, string>> = { username: "username", opened: "ldv_f_opened", country: "cc_s_country", display_names: "ldv_f_names", contact: "ldv_f_contact", legal_name: "ldv_f_legal", activity: "ldv_f_activity" };
const LDV_REFUSE: Readonly<Record<LdRefuse, string>> = { not_real: "ldv_r_real", not_allowed: "ldv_r_allowed", too_wide: "ldv_r_wide", no_account: "ldv_r_none" };
const LDV_WHY: Readonly<Record<LdWhy, string>> = { papers_differ: "ldv_w_papers", payout_name: "ldv_w_payout", business_papers: "ldv_w_business" };
const ldvBtn = (L: LdvLook, act: string, word: string, cls = "btn ghost"): string => `<button type="button" class="${cls}" data-act="ldv:${L.esc(act)}">${L.esc(L.t(word))}</button>`;
const ldvList = (L: LdvLook, xs: readonly string[]): string => new Intl.ListFormat(L.lang, { type: "conjunction" }).format(xs.map((f) => L.t(LDV_FIELD[f as LdField] ?? "ldv_f_activity")));
const ldvBox = (L: LdvLook, v: LdvView, key: string, label: string, hint: string, num = false): string => `<label class="field" for="ldv_${key}"><span>${L.esc(L.t(label))}</span><input id="ldv_${key}" data-in="ldv:${key}" value="${L.esc(v.f[key] ?? "")}" placeholder="${L.esc(hint)}"${num ? ' inputmode="numeric"' : ""} autocomplete="off"></label>`;
const ldvPick = (L: LdvLook, v: LdvView, key: string, label: string, xs: readonly (readonly [string, string])[], empty = true): string => `<label class="field" for="ldv_${key}"><span>${L.esc(L.t(label))}</span><select id="ldv_${key}" data-in="ldv:${key}">${empty ? `<option value="">${L.esc(L.t("crv_choose"))}</option>` : ""}${xs.map(([id, w]) => `<option value="${L.esc(id)}"${id === v.f[key] ? " selected" : ""}>${L.esc(w)}</option>`).join("")}</select></label>`;
const ldvTicks = (L: LdvLook, v: LdvView, at: string, legend: string, xs: readonly string[]): string => `<fieldset class="crv-ticks ldv-ticks"><legend>${L.esc(L.t(legend))}</legend>${xs.map((f) => `<label class="crv-tick"><input type="checkbox" id="ldv_t_${L.esc(at)}_${L.esc(f)}" data-in="ldv:tick:${L.esc(at)}:${L.esc(f)}"${v.ticks.includes(`${at}:${f}`) ? " checked" : ""}><span>${L.esc(L.t(LDV_FIELD[f as LdField] ?? "ldv_f_activity"))}</span></label>`).join("")}</fieldset>`;

function ldvOne(L: LdvLook, v: LdvView, x: LdRequest, me: string, at: number): string {
  const { t, esc } = L, id = x.id, what = x.given.length ? t("ldv_gives", { what: ldvList(L, x.given) }) : t("ldv_refuses", { why: t(LDV_REFUSE[x.reason as LdRefuse] ?? "ldv_r_real") });
  const head = `<h3>${esc(x.body)} · ${esc(L.country(x.country))}</h3><p class="cc-meta"><span class="cc-chip">${esc(t(LDV_BASIS[x.basis as LdBasis]))}</span>${x.state === "closed" ? "" : `<span>${esc(t("crv_due", { when: L.when(x.due) }))}</span>`}</p><p>${esc(t("ldv_fields"))}: ${esc(ldvList(L, x.asked))}</p><p class="cc-small" dir="ltr">${esc(x.about)} · ${esc(x.paper)}</p>`;
  if (x.state === "new") return `<section class="cc-block">${head}<p>${esc(t("ldv_confirm"))}</p><div class="cc-acts">${LEGAL_DESK.confirmed_by.map((h) => ldvBtn(L, `confirm:${id}:${h}`, LDV_HOW[h])).join("")}${ldvBtn(L, `fake:${id}`, "ldv_r_real")}</div></section>`;
  if (x.state === "confirmed") return `<section class="cc-block">${head}${ldvTicks(L, v, id, "ldv_give", x.asked)}<div class="cc-form">${ldvPick(L, v, `reason-${id}`, "ldv_refuse", LEGAL_DESK.refuse.map((r) => [r, t(LDV_REFUSE[r])] as const))}${ldvBox(L, v, `quiet-${id}`, "ldv_quiet", "0", true)}${ldvBox(L, v, `words-${id}`, "aw_why", t("ldv_words_hint"))}</div><div class="cc-acts">${ldvBtn(L, `propose:${id}`, "ctv_ask", "btn")}</div></section>`;
  if (x.state === "proposed") return `<section class="cc-block">${head}<p><strong>${esc(what)}</strong></p><p>${esc(x.words)}</p>${x.by === me ? `<p class="cc-small">${esc(t("ctv_waits"))}</p>` : `<div class="cc-acts">${ldvBtn(L, `yes:${id}`, "ctv_yes", "btn")}${ldvBtn(L, `back:${id}`, "ppl_sv_send_back")}</div>`}</section>`;
  const mine = me === x.by || me === x.yes, open = x.given.length > 0 && mine && at < x.closed + LEGAL_DESK.open_days * LDV_DAY, got = v.shown === id ? L.answer(id) : null;
  return `<section class="cc-block">${head}<p><strong>${esc(what)}</strong></p><p class="cc-small">${esc(x.told ? t("ldv_told") : x.reason === "no_account" ? t("ldv_r_none") : t("ldv_tell", { d: ldvDay(L.lang, x.closed + x.quiet * LDV_DAY) }))}</p>${open ? `<div class="cc-acts">${ldvBtn(L, `answer:${id}`, "ldv_open")}</div>` : ""}${got ? `<ul class="cc-rows" data-names="off">${x.given.map((f) => `<li><span>${esc(t(LDV_FIELD[f as LdField] ?? "ldv_f_activity"))}</span><strong>${esc(got[f as LdField] ?? t("ldv_hand"))}</strong></li>`).join("")}</ul>` : ""}</section>`;
}
function ldvNames(L: LdvLook, d: LdvData, v: LdvView, me: string, at: number): string {
  const { t, esc } = L, mine = Object.values(d.names.all).filter((x) => x.by === me).reverse();
  return `<h2>${esc(t("ldv_f_names"))}</h2><p class="cc-small">${esc(t("ldv_name_lead"))}</p><div class="ctv-cols"><section class="cc-block"><div class="cc-form">${ldvBox(L, v, "case", "ldv_case", "LOCASE-1001")}${ldvBox(L, v, "who", "ldv_about", "LOID-4821-9035-7715")}${ldvPick(L, v, "why", "ldv_why", LEGAL_DESK.name.why.map((w) => [w, t(LDV_WHY[w])] as const))}</div><div class="cc-acts">${ldvBtn(L, "asks", "ldv_ask", "btn")}</div></section>${mine.map((x) => {
    const st = d.names.state(x.id, at); return `<section class="cc-block"><h3 dir="ltr">${esc(x.case)}</h3><p>${esc(t(LDV_WHY[x.why as LdWhy]))}</p><p>${esc(st === "open" ? t("ldv_st_yes", { when: L.when(x.until) }) : t(st === "waiting" ? "ldv_st_waiting" : st === "no" ? "ldv_st_no" : "ctv_ended"))}</p>${st === "open" ? `<p class="lrv-name">${eyeValueHtml({ id: `ldv-${x.id}`, value: v.shown === x.id ? L.name(x.id) : "", on: v.shown === x.id, ltr: false, act: `ldv:${v.shown === x.id ? "unsee" : "see"}:${x.id}`, words: { show: t("ldv_see"), hide: `${t("fd_eye_hide")}: ${t("ldv_f_names")}` } })}</p>` : ""}</section>`; }).join("")}</div>`;
}
export function legalDeskHtml(L: LdvLook, d: LdvData, v: LdvView, me: string, role: string, at: number): string {
  const { t, esc } = L, xs = Object.values(d.requests.all), live = xs.filter((x) => x.state !== "closed").sort((a, b) => a.due - b.due), done = xs.filter((x) => x.state === "closed").reverse();
  const work = !ldMay(role, "work") ? "" : `<h2>${esc(t("cp_legal"))}</h2><p class="cc-small">${esc(t("ldv_lead"))}</p>${xs.length ? `<div class="ctv-cols">${[...live, ...done].map((x) => ldvOne(L, v, x, me, at)).join("")}</div>` : `<p>${esc(t("ldv_none"))}</p>`}
    <section class="cc-block"><h3>${esc(t("ldv_new"))}</h3><div class="cc-form">${ldvBox(L, v, "body", "ctv_body", t("ldv_body_hint"))}${ldvPick(L, v, "country", "cc_s_country", L.countries.map((c) => [c, L.country(c)] as const), false)}${ldvBox(L, v, "paper", "ctv_paper", "LODOC-4820-5137-3967")}${ldvPick(L, v, "basis", "ldv_basis", (Object.keys(LDV_BASIS) as LdBasis[]).map((b) => [b, t(LDV_BASIS[b])] as const))}${ldvBox(L, v, "about", "ldv_about", "LOID-4821-9035-7715")}</div>${ldvTicks(L, v, "new", "ldv_fields", LD_FIELDS)}<p class="cc-small">${esc(t("ldv_never"))}</p><div class="cc-acts">${ldvBtn(L, "add", "ldv_add", "btn")}</div></section>`;
  return `${v.msg ? noticeHtml(t, v.msg) : ""}${work}${ldMay(role, "name") ? ldvNames(L, d, v, me, at) : ""}`;
}
/** Typing, choosing and ticking; true when it was this part's. */
export function legalDeskInput(v: LdvView, k: string, value: string, on = false): boolean {
  const [a, key = "", at = "", f = ""] = k.split(":"); if (a !== "ldv") return false;
  if (key === "tick") { const x = `${at}:${f}`; v.ticks = on ? [...new Set([...v.ticks, x])] : v.ticks.filter((y) => y !== x); } else v.f[key] = value; return true;
}
/** One press; true when it was this part's. log gets each step with codes only. */
export function legalDeskAct(d: LdvData, v: LdvView, t: LdvLook["t"], me: { person: string; role: string }, online: boolean, at: number, act: string, log: (type: string, payload: Record<string, unknown>) => void): boolean {
  const [a, k = "", id = "", x = ""] = act.split(":"); if (a !== "ldv") return false; v.msg = null;
  if (!online) { v.shown = ""; v.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  const go = (word: string, focus: string, label: string, n?: number): void => { v.msg = { level: "error", text: t(word, n ? { n } : {}), fix: { label: t(label), focus: `ldv_${focus}` } }; };
  const ok = (type: string, more: Record<string, unknown>): void => { v.msg = { level: "success", text: t("cc_ok") }; log(type, more); };
  const picked = (w: string): string[] => v.ticks.filter((y) => y.startsWith(`${w}:`)).map((y) => y.slice(w.length + 1)), drop = (w: string): void => { v.ticks = v.ticks.filter((y) => !y.startsWith(`${w}:`)); };
  const R = d.requests, f = v.f, tellNow = (): void => { for (const i of R.to_tell(at)) { R.told(i, at); log("legal.told", { request: i }); } };
  if (k === "add") {
    const n = `legal-${Object.keys(R.all).length + 1}`, out = R.open(me.role, me.person, n, f["body"] ?? "", f["country"] ?? "", f["paper"] ?? "", f["basis"] ?? "", f["about"] ?? "", picked("new"), at);
    if (out === "body") go("ctv_err_body", "body", "ctv_body"); else if (out === "paper") go("ctv_err_paper", "paper", "ctv_paper"); else if (out === "basis") go("crv_choose", "basis", "ldv_basis"); else if (out === "about") go("ldv_err_about", "about", "ldv_about"); else if (out === "fields") go("ldv_err_fields", "t_new_username", "fd_go_to");
    else if (!out) { drop("new"); f["body"] = f["paper"] = f["about"] = f["basis"] = ""; ok("legal.opened", { request: n, country: R.all[n]!.country, basis: R.all[n]!.basis }); }
  } else if (k === "confirm") { if (!R.confirm(me.role, id, x)) ok("legal.confirmed", { request: id, how: x }); }
  else if (k === "fake") { if (!R.propose(me.role, me.person, id, [], "not_real", t("ldv_r_real"), 0)) ok("legal.proposed", { request: id, answer: "refused" }); }
  else if (k === "propose") {
    const q = (f[`quiet-${id}`] ?? "").trim() || "0", out = R.propose(me.role, me.person, id, picked(id), f[`reason-${id}`] ?? "", f[`words-${id}`] ?? "", /^\d{1,4}$/.test(q) ? Number(q) : -1);
    if (out === "reason") go("ldv_err_reason", `reason-${id}`, "ldv_refuse"); else if (out === "words") go("aw_need", `words-${id}`, "aw_why"); else if (out === "days") go("ldv_err_days", `quiet-${id}`, "ldv_quiet", LEGAL_DESK.quiet_max_days); else if (!out) { drop(id); ok("legal.proposed", { request: id, answer: R.all[id]!.answer }); }
  } else if (k === "back") { if (!R.back(me.role, me.person, id)) ok("legal.sent_back", { request: id }); }
  else if (k === "yes") { if (!R.approve(me.role, me.person, id, at)) { ok("legal.decided", { request: id, answer: R.all[id]!.answer }); tellNow(); } }
  else if (k === "answer") { v.shown = R.look(me.role, me.person, id, at) ? "" : id; if (v.shown) log("legal.looked", { request: id }); }
  else if (k === "asks") {
    const n = `name-${Object.keys(d.names.all).length + 1}`, out = d.names.ask(me.role, me.person, n, f["case"] ?? "", f["who"] ?? "", f["why"] ?? "", at);
    if (out === "case") go("ldv_err_case", "case", "ldv_case"); else if (out === "about") go("ldv_err_about", "who", "ldv_about"); else if (out === "reason") go("crv_choose", "why", "ldv_why"); else if (!out) { f["case"] = f["who"] = f["why"] = ""; ok("legal.name_asked", { request: n, case: d.names.all[n]!.case }); }
  } else if (k === "unsee") v.shown = "";
  else if (k === "see") { v.shown = d.names.look(me.role, me.person, id, at) ? "" : id; if (v.shown) log("legal.name_seen", { request: id }); }
  return true;
}
