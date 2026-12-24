/** "Fairness and reports" in LynkOmni's Control Center (build section 12, table 117.16), drawn only here on ts/src/checktrust.ts: the
 *  quarter's fairness file, the views given to regulators and the yearly report before it is public. Never a name, and only the reviewer
 *  from outside answers for what stands out. Words ctv_ (the page's own pack) and ctr_. Acts and inputs start with ctv:. */
import { checkReportHtml, ctrGroup } from "./checkreport.js";
import { CHECK_TRUST } from "./checktrust.generated.js";
import { CheckReports, FairnessFile, RegulatorViews, ctKey, ctMay } from "./checktrust.js";
import type { CtBy, CtCase, CtJudged, CtWhy } from "./checktrust.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

export interface CtvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; country: (code: string) => string; countries: readonly string[]; language: (code: string) => string; service: (id: string) => string; group: (kind: string) => string; topic: (id: string) => string; reason: (id: string) => string }
export interface CtvData { file: FairnessFile; views: RegulatorViews; reports: CheckReports; cases: CtCase[] }
export interface CtvView { msg: Notice | null; words: Record<string, string>; body: string; paper: string; days: string; country: string; see: string }
export const newCtvView = (): CtvView => ({ msg: null, words: {}, body: "", paper: "", days: "7", country: "RW", see: "" });

const CTV_BY: Readonly<Record<CtBy, string>> = { country: "cc_s_country", language: "ctv_language", way: "ctv_way" };
const CTV_WAY: Readonly<Record<string, string>> = { basic: "ctv_basic", desk: "ctv_desk", phone: "ctv_phone" };
const CTV_WHY: Readonly<Record<CtWhy, string>> = { pass: "ctv_pass", finish: "ctv_finish", changed: "ctv_changed" };
const ctvPc = (L: CtvLook, bp: number): string => new Intl.NumberFormat(L.lang, { style: "percent", maximumFractionDigits: 0 }).format(Math.floor(bp / 100) / 100);
const ctvDay = (L: CtvLook, day: number): string => new Intl.DateTimeFormat(L.lang, { dateStyle: "medium", timeZone: "UTC" }).format(day * 86_400_000);
const ctvBtn = (L: CtvLook, act: string, word: string, cls = "btn ghost"): string => `<button type="button" class="${cls}" data-act="ctv:${L.esc(act)}">${L.esc(L.t(word))}</button>`;
const ctvName = (L: CtvLook, r: CtJudged): string => (r.by === "country" ? L.country(r.group) : r.by === "language" ? L.language(r.group) : L.t(CTV_WAY[r.group] ?? "ctv_phone"));
const ctvWords = (L: CtvLook, id: string, v: CtvView): string => `<label class="field" for="ctvW-${L.esc(id)}"><span>${L.esc(L.t("aw_why"))}</span><input id="ctvW-${L.esc(id)}" data-in="ctv:words:${L.esc(id)}" value="${L.esc(v.words[id] ?? "")}" placeholder="${L.esc(L.t("ctv_hint"))}" autocomplete="off"></label>`;

function ctvFair(L: CtvLook, d: CtvData, v: CtvView, role: string): string {
  const { t, esc } = L, f = d.file, open = f.open();
  const part = (r: CtJudged): string => {
    const key = ctKey(r), id = String(f.rows.indexOf(r)), s = f.said[key], line = `<span>${esc(ctvName(L, r))}</span>${r.state === "few" ? `<span>${esc(t("cp_few"))}</span>` : `<strong>${esc(t("ctv_pass", { n: ctvPc(L, r.pass!) }))}</strong>`}`;
    if (r.state !== "look") return `<li>${line}</li>`;
    const why = r.why.filter((w) => w !== "pass").map((w) => t(CTV_WHY[w], { n: ctvPc(L, r[w]!) })).join(" · ");
    const done = s ? `<p class="cc-small">${esc(t(s.what === "mend" ? (s.mended ? "ctv_mended" : "ctv_mend") : "ctv_explained"))}: ${esc(s.mended || s.words)}</p>` : "";
    const acts = !s ? (ctMay(role, "answer") ? `${ctvWords(L, id, v)}<div class="cc-acts">${ctvBtn(L, `say:${id}:explained`, "ctv_explained")}${ctvBtn(L, `say:${id}:mend`, "ctv_mend")}</div>` : `<p class="cc-small">${esc(t("ctv_outside"))}</p>`)
      : s.what === "mend" && !s.mended && ctMay(role, "mend") ? `${ctvWords(L, id, v)}<div class="cc-acts">${ctvBtn(L, `mend:${id}`, "ctv_mended", "btn")}</div>` : "";
    return `<li class="ctv-look">${line}<div class="ctv-more"><p><span class="cc-chip">${esc(t("cp_look"))}</span>${why ? ` ${esc(why)}` : ""}</p>${done}${acts}</div></li>`;
  };
  const pairs = [...new Set(f.rows.map((r) => `${r.kind}|${r.by}`))].map((k) => { const xs = f.rows.filter((r) => `${r.kind}|${r.by}` === k), r = xs[0]!; return `<section class="cc-block"><h3>${esc(t(ctrGroup(L.group(r.kind))))} · ${esc(t(CTV_BY[r.by]))}</h3><ul class="cc-rows">${xs.map(part).join("")}</ul></section>`; }).join("");
  return `<h2>${esc(t("ctr_fair"))} · ${esc(f.quarter)}</h2><p class="cc-small">${esc(t("ctv_lead"))}</p>${noticeHtml(t, open.length ? { level: "info", text: t("ctv_left", { n: open.length }) } : { level: "success", text: t("ctv_closed") })}<div class="ctv-cols">${pairs}</div>`;
}
function ctvViews(L: CtvLook, d: CtvData, v: CtvView, role: string, at: number): string {
  if (!ctMay(role, "grant")) return "";
  const { t, esc } = L, word = { waiting: "ctv_waits", open: "", ended: "ctv_ended", stopped: "ctv_stopped" } as const;
  const one = (id: string): string => {
    const x = d.views.all[id]!, st = d.views.state(id, at), seen = v.see === id ? RegulatorViews.lines(x, d.cases) : null;
    return `<section class="cc-block"><h3>${esc(x.body)} · ${esc(L.country(x.country))}</h3><p>${esc(st === "open" ? t("ctv_until", { d: ctvDay(L, Math.floor(x.until / 1440)) }) : t(word[st]))} · ${esc(t("ctv_looks", { n: x.looks.length }))}</p>
      <div class="cc-acts">${st === "waiting" ? ctvBtn(L, `yes:${id}`, "ctv_yes", "btn") : ""}${ctvBtn(L, `see:${id}`, "ctv_see")}${st === "open" || st === "waiting" ? ctvBtn(L, `stop:${id}`, "ctv_stop") : ""}</div>
      ${seen ? `<ul class="cc-rows">${seen.map((c) => `<li><span>${esc(c.case)} · ${esc(L.topic(c.topic))} · ${esc(L.service(c.service))}</span><span>${esc(ctvDay(L, c.closed))} · ${esc(L.reason(c.reason))}</span></li>`).join("") || `<li>${esc(t("ctv_nothing"))}</li>`}</ul>` : ""}</section>`;
  };
  return `<h2>${esc(t("ctv_reg"))}</h2><p class="cc-small">${esc(t("ctv_reg_lead"))}</p><div class="ctv-cols"><section class="cc-block"><div class="cc-form">
      <label class="field" for="ctvBody"><span>${esc(t("ctv_body"))}</span><input id="ctvBody" data-in="ctv:body" value="${esc(v.body)}" placeholder="${esc(t("ctv_body_hint"))}" autocomplete="off"></label>
      <label class="field" for="ctvPaper"><span>${esc(t("ctv_paper"))}</span><input id="ctvPaper" data-in="ctv:paper" value="${esc(v.paper)}" placeholder="LODOC-4820-5137-3967" autocomplete="off"></label>
      <label class="field" for="ctvPlace"><span>${esc(t("cc_s_country"))}</span><select id="ctvPlace" data-in="ctv:country">${L.countries.map((c) => `<option value="${c}"${c === v.country ? " selected" : ""}>${esc(L.country(c))}</option>`).join("")}</select></label>
      <label class="field" for="ctvDays"><span>${esc(t("ctv_days"))}</span><input id="ctvDays" inputmode="numeric" data-in="ctv:days" value="${esc(v.days)}" placeholder="7" autocomplete="off"></label></div><div class="cc-acts">${ctvBtn(L, "ask", "ctv_ask", "btn")}</div></section>${Object.keys(d.views.all).map(one).join("")}</div>`;
}
function ctvReport(L: CtvLook, d: CtvData, role: string): string {
  if (!ctMay(role, "report")) return "";
  const { t, esc } = L, y = Object.keys(d.reports.drafts)[0], dr = y ? d.reports.drafts[y]! : null, p = d.reports.public[d.reports.public.length - 1];
  if (dr) return `${noticeHtml(t, { level: "info", text: t("ctv_draft") })}<p>${esc(t("ctv_approvals", { n: dr.yes.length }))}</p><div class="cc-acts">${ctvBtn(L, `pub:${dr.report.year}`, "ctv_yes", "btn")}</div>${checkReportHtml(L, dr.report)}`;
  return p ? checkReportHtml(L, p.report, p) : "";
}
export function checkTrustHtml(L: CtvLook, d: CtvData, v: CtvView, role: string, at: number): string {
  return `${v.msg ? noticeHtml(L.t, v.msg) : ""}${ctvFair(L, d, v, role)}${ctvViews(L, d, v, role, at)}${ctvReport(L, d, role)}`;
}
export function checkTrustInput(v: CtvView, key: string, value: string): boolean {
  const [a, k = "", id = ""] = key.split(":"); if (a !== "ctv") return false;
  if (k === "words") v.words[id] = value; else if (k === "body") v.body = value; else if (k === "paper") v.paper = value; else if (k === "days") v.days = value; else if (k === "country") v.country = value; else return false;
  return true;
}
/** One press; true when it was this part's. log gets each step with codes only. */
export function checkTrustAct(d: CtvData, v: CtvView, t: CtvLook["t"], me: { person: string; role: string }, online: boolean, at: number, act: string, log: (type: string, payload: Record<string, unknown>) => void): boolean {
  const [a, k = "", x = "", y = ""] = act.split(":"); if (a !== "ctv") return false;
  const day = Math.floor(at / 1440), ok = (type: string, payload: Record<string, unknown>): void => { v.msg = { level: "success", text: t("cc_ok") }; log(type, payload); };
  const second: Notice = { level: "error", text: t("ctv_second"), fix: { label: t("dk_lock"), act: "gate:lock" } }, field = (word: string, focus: string, label: string, n?: number): Notice => ({ level: "error", text: t(word, n ? { n } : {}), fix: { label: t(label), focus } });
  if (k === "see") { v.see = v.see === x ? "" : x; v.msg = null; return true; }
  if (!online) { v.msg = { level: "error", text: t("state_offline_title"), how: t("fd_go_online") }; return true; }
  v.msg = null;
  if (k === "say" || k === "mend") {
    const r = d.file.rows[Number(x)]; if (!r) return true;
    const key = ctKey(r), w = v.words[x] ?? "", out = k === "say" ? d.file.answer(me.role, me.person, key, y, w) : d.file.mend(me.role, me.person, key, w);
    if (out === "words") v.msg = field("aw_need", `ctvW-${x}`, "aw_why"); else if (!out) { delete v.words[x]; ok(k === "say" ? "check.fairness_answered" : "check.fairness_mended", { quarter: d.file.quarter, row: key }); }
  } else if (k === "ask") {
    const id = `view-${Object.keys(d.views.all).length + 1}`, out = d.views.ask(me.role, me.person, id, v.body, v.paper, v.country, CHECK_TRUST.regulator.topics, day - 365, day, /^\d{1,2}$/.test(v.days.trim()) ? Number(v.days) : 0);
    if (out === "body") v.msg = field("ctv_err_body", "ctvBody", "ctv_body"); else if (out === "paper") v.msg = field("ctv_err_paper", "ctvPaper", "ctv_paper"); else if (out === "days") v.msg = field("ctv_err_days", "ctvDays", "ctv_days", CHECK_TRUST.regulator.max_days);
    else if (!out) { v.body = v.paper = ""; ok("check.view_asked", { view: id, country: v.country }); }
  } else if (k === "yes") { const out = d.views.approve(me.role, me.person, x, at); if (out === "same_person") v.msg = second; else if (!out) ok("check.view_opened", { view: x }); }
  else if (k === "stop") { if (!d.views.stop(me.role, x)) ok("check.view_stopped", { view: x }); }
  else if (k === "pub") { const out = d.reports.approve(me.role, me.person, Number(x), day); if (out === "same_person") v.msg = second; else if (out === "more") ok("check.report_approved", { year: Number(x) }); else if (!out) ok("check.report_public", { year: Number(x) }); }
  return true;
}
