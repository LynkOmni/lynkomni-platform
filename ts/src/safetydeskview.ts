/** The staff desk of LynkSafety on screen (build section 12), a part of LynkOmni's Control Center, drawn only here on ts/src/safetydesk.ts: what to look
 *  at first, one case with what people wrote (never who), a step that can be undone, the decision with its rule and facts, the second person, another
 *  look, and for the lead the recognised bodies and the yearly report. Words sz_, cc_ and crv_ (the page's own pack). Acts are szd:<what>:<value>. */
import { SAFETY_RULES } from "./safety.generated.js";
import { saReasons } from "./safetylive.js";
import type { SaCase, SaDecision, SaMeasure, SaReason, SaRes, SaThing } from "./safetylive.js";
import { szTwo } from "./safetydesk.js";
import type { SafetyDesk } from "./safetydesk.js";
import { SZ_DO, SZ_WHY, szYearHtml } from "./safetyyear.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import { menuOrder } from "./navigation.js";

export interface SzLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; person: (id: string) => string; when: (minute: number) => string }
export interface SzView { open: string; decision: SaDecision | ""; rule: SaReason | ""; days: string; facts: string; why: string; msg: Notice | null }
export const newSzView = (): SzView => ({ open: "", decision: "", rule: "", days: "7", facts: "", why: "", msg: null });
const SZ_THING: Readonly<Record<SaThing, string>> = { offer: "sz_k_offer", shop: "sz_k_shop", advert: "sz_k_ad", message: "sz_k_message", review: "sz_k_review", job: "sz_k_job", property: "sz_k_home", profile: "sz_k_profile", email: "sz_k_email", page: "sz_k_page" };
const SZ_MEANWHILE: Readonly<Record<SaMeasure, string>> = { hide_from_search: "sz_m_hide", pause_orders: "sz_m_pause" };
const szNum = (L: SzLook, n: number): string => new Intl.NumberFormat(L.lang).format(n);
const szBtn = (L: SzLook, act: string, word: string, cls = "btn ghost"): string => `<button type="button" class="${cls}" data-act="szd:${L.esc(act)}">${L.esc(L.t(word))}</button>`;
const szPick = (L: SzLook, id: string, word: string, k: string, now: string, xs: readonly { id: string; label: string }[], fixed = ""): string => `<label class="field" for="${id}"><span>${L.esc(L.t(word))}</span><select id="${id}" data-in="szd:${k}"${fixed ? ` data-order="fixed" data-why="${fixed}"` : ""}>${xs.map((x) => `<option value="${L.esc(x.id)}"${x.id === now ? " selected" : ""}>${L.esc(x.label)}</option>`).join("")}</select></label>`;
const szName = (L: SzLook, c: SaCase): string => c.target.label || c.target.ref;
const szBox = (L: SzLook, id: string, word: string, k: string, v: string, hint: string): string => `<label class="field" for="${id}"><span>${L.esc(L.t(word))}</span><textarea id="${id}" class="hd-text" rows="3" data-in="szd:${k}" data-draft placeholder="${L.esc(L.t(hint))}">${L.esc(v)}</textarea></label>`;

function szHead(D: SafetyDesk, L: SzLook, c: SaCase, at: number): string {
  const { t, esc } = L, b = D.bodyOf(c), n = D.live.reports.filter((r) => r.case === c.id).length, late = c.looked === null && at > c.due, held = D.live.held(c.id, at);
  return `<h2 data-names="off">${esc(szName(L, c))}</h2><p class="cc-meta"><span class="cc-chip">${esc(t(SZ_THING[c.target.kind]))}</span><strong>${esc(t(SZ_WHY[c.reason]))}</strong>${c.looked === null ? `<span>${esc(t("crv_due", { when: L.when(c.due) }))}</span>` : ""}${n ? `<span>${esc(t("crv_s_reported", { n: szNum(L, n) }))}</span>` : ""}</p>
    ${late ? noticeHtml(t, { level: "warning", text: t("crv_late"), how: t("cp_look") }) : ""}${b ? `<p>${esc(t("sz_body", { name: b.name }))}</p>` : ""}${held ? `<p><strong>${esc(t(SZ_MEANWHILE[held]))}</strong> · ${esc(t("sz_until", { when: L.when(c.interim!.to) }))}</p>` : ""}`;
}
function szCase(D: SafetyDesk, L: SzLook, st: SzView, c: SaCase, me: string, at: number, seen: string): string {
  const { t, esc } = L, wrote = D.live.reports.filter((r) => r.case === c.id && r.text !== ""), mine = c.by === me, p = c.proposed, days = st.decision === "limit";
  const outside = (SAFETY_RULES.things[c.target.kind] as { outside?: boolean }).outside === true, may = (SAFETY_RULES.interim.urgency as readonly string[]).includes(c.urgency) && !c.interim ? SAFETY_RULES.interim.measures.filter((m) => (SAFETY_RULES.interim.for[m] as readonly string[]).includes(c.target.kind)) : [];
  const all = (Object.keys(SAFETY_RULES.decisions) as SaDecision[]).filter((d) => !outside || d === "no_action");
  const what = p ? `<p><strong>${esc(t(SZ_DO[p.decision]))}</strong> · ${esc(t(SZ_WHY[p.rule]))}</p><p data-names="off">${esc(p.facts)}</p>${p.by === me ? `<p>${esc(t("ctv_second"))}</p>` : `<div class="cc-acts">${szBtn(L, "agree", "ctv_yes", "btn")}${szBtn(L, "back", "hd_back")}</div>`}`
    : !mine ? `${c.by ? `<p>${esc(L.person(c.by))}</p>` : ""}<div class="cc-acts">${szBtn(L, "take", "sz_take", "btn")}</div>`
    : `${may.length ? `<h3>${esc(t("sz_meanwhile"))}</h3><div class="cc-acts">${may.map((m) => szBtn(L, `hold:${m}`, SZ_MEANWHILE[m])).join("")}</div>` : ""}
      <div class="cc-form">${szPick(L, "szDo", "sz_decision", "decision", st.decision, [{ id: "", label: t("crv_choose") }, ...all.map((d) => ({ id: d, label: t(SZ_DO[d]) }))], "steps")}${st.decision && st.decision !== "no_action" ? szPick(L, "szRule", "sz_rule", "rule", st.rule || c.reason, menuOrder(saReasons(c.target.kind).map((r) => ({ id: r, label: t(SZ_WHY[r]) })), L.lang)) : ""}${days ? szPick(L, "szDays", "ctv_days", "days", st.days, SAFETY_RULES.decisions.limit.days.map((d) => ({ id: `${d}`, label: szNum(L, d) })), "time_size") : ""}</div>
      ${st.decision && st.decision !== "no_action" ? `${szBox(L, "szFacts", "sz_facts", "facts", st.facts, "sz_x_facts")}<p class="cc-small">${esc(t("lrv_told"))}${st.decision === "close_account" || szTwo(c, { decision: st.decision, rule: st.rule || c.reason }) ? ` ${esc(t("ctv_second"))}` : ""}</p>` : ""}<div class="cc-acts">${szBtn(L, "decide", "cc_save", "btn")}</div>`;
  return `<section class="cc-block">${szHead(D, L, c, at)}${seen}${wrote.length ? `<h3>${esc(t("sz_wrote"))}</h3><ul class="cc-log" data-order="fixed" data-why="time_size">${wrote.map((r) => `<li data-names="off">${esc(r.text)}</li>`).join("")}</ul>` : ""}${what}</section>`;
}
function szAppeal(D: SafetyDesk, L: SzLook, st: SzView, c: SaCase, me: string): string {
  const { t, esc } = L, s = c.statement!, part = c.decided!.by.includes(me) || c.interim?.by === me;
  return `<section class="cc-block"><h2 data-names="off">${esc(szName(L, c))}</h2><p><strong>${esc(t(SZ_DO[s.decision]))}</strong> · ${esc(t(SZ_WHY[s.rule]))}</p><p data-names="off">${esc(s.facts)}</p><h3>${esc(t("sz_they_say"))}</h3><p data-names="off">${esc(c.appeal!.text)}</p>
    ${part ? `<p>${esc(t("ctv_second"))}</p>` : `${szBox(L, "szWhy", "crv_reason", "why", st.why, "sz_x_back")}<div class="cc-acts">${szBtn(L, "restore", "sz_put_back", "btn")}${szBtn(L, "keep", "sz_stays")}</div>`}</section>`;
}
/** seen: what LynkOmni's own check saw about a case (ts/src/goodscheckview.ts); more: what stands under the desk. */
export function safetyDeskHtml(D: SafetyDesk, L: SzLook, st: SzView, me: string, at: number, seen: (id: string) => string = () => "", more = ""): string {
  const { t, esc } = L, q = D.queue(me), again = D.appeals(me), lead = D.lead(me), wait = D.years.find((y) => y.day === null), shown = D.publicYears()[0], last = new Date(at * 60_000).getUTCFullYear() - 1, open = q.find((c) => c.id === st.open) ?? q[0];
  const item = (c: SaCase): string => `<li><button type="button" class="cc-item" data-act="szd:open:${esc(c.id)}" aria-current="${c.id === open?.id}"><strong data-names="off">${esc(szName(L, c))}</strong><span>${esc(t(SZ_WHY[c.reason]))}</span></button></li>`;
  const work = D.desks(me).length ? `<div class="cc-grid"><div class="cc-side"><h2 class="hd-h">${esc(t("sz_first"))}</h2>${q.length ? `<ul class="cc-list" data-order="fixed" data-why="safety">${q.map(item).join("")}</ul>` : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}</div>
    <div class="cc-main">${open ? szCase(D, L, st, open, me, at, seen(open.id)) : ""}${again.length ? `<h2 class="hd-h">${esc(t("lrv_b_again"))}</h2>${again.map((c) => szAppeal(D, L, st, c, me)).join("")}` : ""}</div></div>` : "";
  const bodies = D.bodyFigures(), box = lead ? `${bodies.length ? `<section class="cc-block"><h2>${esc(t("sz_bodies"))}</h2><ul class="cc-rows">${bodies.map((b) => `<li data-names="off"><span>${esc(b.body.name)}</span><span>${esc(b.decided < SAFETY_RULES.totals.hide_below ? t("cp_few") : t("sz_right", { n: szNum(L, b.right), of: szNum(L, b.decided) }))}</span>${b.look ? `<strong>${esc(t("cp_look"))}</strong>` : ""}</li>`).join("")}</ul></section>` : ""}` : "";
  const year = lead || !D.desks(me).length ? `<section class="cc-block"><h2>${esc(t("sz_year"))}</h2>${wait ? `${szYearHtml(L, wait)}<p>${esc(t("ctv_draft"))}</p><p>${esc(t("ctv_approvals", { n: szNum(L, wait.yes.length) }))}</p>${wait.yes.includes(me) ? `<p>${esc(t("ctv_second"))}</p>` : `<div class="cc-acts">${szBtn(L, `year_yes:${wait.year}`, "ctv_yes", "btn")}</div>`}` : shown ? szYearHtml(L, shown) : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}${lead && !wait && !(shown && shown.year === last) ? `<div class="cc-acts">${szBtn(L, `year:${last}`, "sz_make")}</div>` : ""}<p class="cc-small">${esc(t("cp_min", { n: szNum(L, SAFETY_RULES.totals.hide_below) }))}</p></section>` : "";
  return `${st.msg ? `<div class="cc-msg">${noticeHtml(t, st.msg)}</div>` : ""}${work}${more}${box}${year}`;
}
export function safetyDeskInput(st: SzView, k: string, v: string): "chosen" | "typed" | "" {
  if (!k.startsWith("szd:")) return ""; const w = k.slice(4);
  if (w === "decision") st.decision = v as SaDecision | ""; else if (w === "rule") st.rule = v as SaReason; else if (w === "days") st.days = v; else if (w === "facts" || w === "why") { st[w] = v; return "typed"; } else return "";
  return "chosen";
}
/** One press; true when it was the desk's. kept is told each step that was kept, by its case and what was done, never who or why. */
export function safetyDeskAct(D: SafetyDesk, st: SzView, L: SzLook, me: string, online: boolean, at: number, act: string, kept: (id: string, what: string) => void): boolean {
  const m = /^szd:([a-z_]+)(?::(.*))?$/s.exec(act); if (!m) return false; const { t } = L, w = m[1]!, v = m[2] ?? ""; st.msg = null;
  const clear = (): void => { st.decision = ""; st.rule = ""; st.days = "7"; st.facts = ""; st.why = ""; }, q = D.queue(me), id = (q.find((c) => c.id === st.open) ?? q[0])?.id ?? "", ask = D.appeals(me)[0]?.id ?? "";
  if (w === "open") { st.open = v; clear(); return true; }
  if (!online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  let r: SaRes, on = id;
  if (w === "take") { r = D.live.take(me, id, at); if (r.ok) st.open = id; } else if (w === "hold") r = D.live.hold(me, id, v as SaMeasure, at);
  else if (w === "decide") { const c = D.live.find(id); r = st.decision === "" ? { ok: false, why: "decision" } : D.decide(me, id, { decision: st.decision, rule: st.rule || c?.reason || "other", facts: st.decision === "no_action" ? "" : st.facts, days: st.decision === "limit" ? Number(st.days) : 0 }, at); }
  else if (w === "agree" || w === "back") r = D.live.second(me, id, w === "agree", at); else if (w === "restore" || w === "keep") { on = ask; r = D.answer(me, ask, w === "restore", st.why, at); }
  else if (w === "year") { on = v; r = D.draft(me, Number(v), at); } else if (w === "year_yes") { on = v; r = D.approveYear(me, Number(v), at); } else return false;
  if (r.ok) { if (w !== "take" && w !== "hold") { clear(); if (w !== "back") st.open = ""; } kept(on, w); st.msg = w === "take" ? null : { level: "success", text: t("cc_ok") }; return true; }
  const field = (word: string, label: string, focus: string): Notice => ({ level: "error", text: t(word), fix: { label: t(label), focus } }), answer = w === "restore" || w === "keep";
  st.msg = r.why === "decision" ? field("crv_choose", "sz_decision", "szDo") : r.why === "facts" ? field("sz_e_facts", "sz_facts", "szFacts") : r.why === "reason" ? field("si_need_why", "crv_reason", "szWhy") : r.why === "names_reporter" ? field("sz_e_names", answer ? "crv_reason" : "sz_facts", answer ? "szWhy" : "szFacts") : { level: "info", text: t("crv_known") };
  return true;
}
