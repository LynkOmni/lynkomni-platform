/** LynkMedix's staff side on screen (build section 12), a part of LynkOmni's Control Center, drawn only here on ts/src/healthdesk.ts: the
 *  licences to check, Plus at no charge, the safety file and health safety reports. Never a patient, an illness, a medicine or a result.
 *  Words hz_, hl_ and cc_ (the page's own pack). Acts are hz:<what>:<value>. */
import { HEALTH_DESK } from "./healthdesk.generated.js";
import { HealthDesk, hzClass } from "./healthdesk.js";
import type { HzBack, HzHarm, HzKind, HzLook, HzPaper, HzReport, HzRes, HzStop, HzTrouble } from "./healthdesk.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import { menuOrder } from "./navigation.js";

export type HzTab = "papers" | "reports" | "file" | "free";
export interface HzvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; person: (id: string) => string; country: (code: string) => string; day: (d: string) => string; when: (minute: number) => string }
export interface HzvView { tab: HzTab; open: string; looks: HzLook[]; source: string; why: string; cause: string; change: string; lesson: string; risk: string; msg: Notice | null }
export const newHzvView = (): HzvView => ({ tab: "papers", open: "", looks: [], source: "", why: "", cause: "", change: "", lesson: "", risk: "", msg: null });
const HZ_TAB: Readonly<Record<HzTab, string>> = { papers: "hz_papers", reports: "hz_reports", file: "hz_file", free: "hz_free" };
const HZ_KIND: Readonly<Record<HzKind, string>> = { clinic: "hz_clinic", pharmacy: "hz_pharmacy", laboratory: "hz_laboratory", hospital: "hz_hospital", community: "hz_community", insurer: "hz_insurer", supplier: "hz_supplier" };
const HZ_BACK: Readonly<Record<HzBack, string>> = { not_in_register: "hz_b_not_in_register", other_name: "hz_b_other_name", other_work: "hz_b_other_work", ended: "hz_b_ended", unreadable: "hz_b_unreadable" };
const HZ_LOOK: Readonly<Record<HzLook, string>> = { in_register: "hz_l_in_register", same_name: "hz_l_same_name", same_work: "hz_l_same_work", same_day: "hz_l_same_day" };
const HZ_TROUBLE: Readonly<Record<HzTrouble, string>> = { wrong_person: "hz_k_wrong_person", medicine: "hz_k_medicine", result_lost: "hz_k_result_lost", screen_wrong: "hz_k_screen_wrong", record_seen: "hz_k_record_seen", too_slow: "hz_k_too_slow", something_else: "sz_r_other" };
const HZ_HARM: Readonly<Record<HzHarm, string>> = { none: "hz_h_none", almost: "hz_h_almost", harmed: "hz_h_harmed", serious: "hz_h_serious" };
const HZ_STOP: Readonly<Record<HzStop, string>> = { listening: "hl_listening", plan_calls: "hl_plan_calls", assistant_draft: "hz_assistant", insurer_link: "hl_insurers", supplier_link: "hl_suppliers", video_visit: "hl_video" };
const HZ_CLASS = { high: "hz_high", middle: "hz_middle", low: "hz_low" } as const;
const hzN = (L: HzvLook, n: number): string => new Intl.NumberFormat(L.lang).format(n);
const hzBtn = (L: HzvLook, act: string, word: string, cls = "btn ghost"): string => `<button type="button" class="${cls}" data-act="hz:${L.esc(act)}">${L.esc(L.t(word))}</button>`;
const hzBox = (L: HzvLook, id: string, word: string, k: string, v: string, eg: string): string => `<label class="field" for="${id}"><span>${L.esc(L.t(word))}</span><textarea id="${id}" class="hd-text" rows="2" data-in="hz:${k}" data-draft placeholder="${L.esc(eg)}">${L.esc(v)}</textarea></label>`;
const hzRow = (a: string, b: string): string => `<li data-names="off"><span>${a}</span><span>${b}</span></li>`;

/** The tabs this person may open: what a role never does is not shown to it. */
export function hzTabs(D: HealthDesk, me: string): HzTab[] {
  const may = (x: string): boolean => D.may(me, x), out: HzTab[] = []; if (may("check") || may("approve")) out.push("papers"); if (may("report") || may("close")) out.push("reports"); if (may("file") || may("sign")) out.push("file"); if (may("check") || may("free")) out.push("free"); return out;
}
function hzPaper(D: HealthDesk, L: HzvLook, st: HzvView, p: HzPaper, me: string): string {
  const { t, esc } = L, facts = `<ul class="cc-rows" data-order="fixed" data-why="most_used">${hzRow(esc(t("hz_licence")), `<strong>${esc(p.ref)}</strong>`)}${hzRow(esc(p.authority), esc(L.country(p.country)))}${hzRow(esc(t("hd_to")), esc(L.day(p.to)))}${p.controlled ? hzRow(esc(t("hz_controlled", { day: L.day(p.controlled) })), "") : ""}${p.source ? hzRow(esc(t("hz_source")), esc(p.source)) : ""}</ul>`;
  const backs = `<h3>${esc(t("hd_back"))}</h3><div class="cc-acts">${menuOrder(HEALTH_DESK.licence.back.map((b) => ({ id: b, label: t(HZ_BACK[b]) })), L.lang).map((b) => hzBtn(L, `back:${b.id}`, HZ_BACK[b.id as HzBack])).join("")}</div>`;
  const work = p.state === "stopped" ? `<p><strong>${esc(t("hz_withdrawn"))}</strong></p><p>${esc(p.stop!.why)}</p>${p.stop!.by === me || !D.may(me, "approve") ? `<p>${esc(t("ctv_second"))}</p>` : `<div class="cc-acts">${hzBtn(L, "stays", "hz_stays", "btn")}${hzBtn(L, "again", "hz_again")}</div>`}`
    : p.state === "checked" ? `${p.by === me || !D.may(me, "approve") ? `<p>${esc(t("ctv_second"))}</p>` : `<div class="cc-acts">${hzBtn(L, "approve", "ctv_yes", "btn")}</div>`}${backs}`
    : D.may(me, "check") ? `<ul class="cc-list" data-order="fixed" data-why="steps">${HEALTH_DESK.licence.looks.map((l) => `<li><button type="button" class="cc-item" data-act="hz:look:${l}" aria-pressed="${st.looks.includes(l)}"><strong>${st.looks.includes(l) ? "✓ " : ""}${esc(t(HZ_LOOK[l]))}</strong></button></li>`).join("")}</ul>${hzBox(L, "hzSource", "hz_source", "source", st.source, "health.example")}<div class="cc-acts">${hzBtn(L, "check", "cc_save", "btn")}</div>${backs}` : "";
  return `<section class="cc-block"><h2 data-names="off">${esc(p.name)}</h2><p class="cc-meta"><span class="cc-chip">${esc(t(HZ_KIND[p.kind]))}</span></p>${facts}${work}</section>`;
}
function hzPapers(D: HealthDesk, L: HzvLook, st: HzvView, me: string): string {
  const { t, esc } = L, q = D.queue(), open = q.find((p) => p.id === st.open) ?? q[0], live = D.papers.filter((p) => p.state === "live");
  const items = q.map((p) => `<li><button type="button" class="cc-item" data-act="hz:open:${p.id}" aria-current="${p === open}"><strong data-names="off">${esc(p.name)}</strong><span>${esc(t(p.state === "stopped" ? "hz_withdrawn" : HZ_KIND[p.kind]))}</span></button></li>`).join("");
  const stop = D.may(me, "stop") && live.length ? `<section class="cc-block"><h2>${esc(t("hd_s_approved"))}</h2><ul class="cc-rows" data-order="alpha">${menuOrder(live.map((p) => ({ id: p.id, label: p.name })), L.lang).map((x) => { const p = D.paper(x.id)!; return `<li data-names="off" data-label="${esc(p.name)}"><span>${esc(p.name)}</span><span>${esc(L.day(p.to))}</span>${hzBtn(L, `stop:${p.id}`, "hz_withdrawn")}</li>`; }).join("")}</ul>${hzBox(L, "hzWhy", "crv_reason", "why", st.why, t("hz_withdrawn"))}</section>` : "";
  return `<div class="cc-grid"><div class="cc-side">${items ? `<ul class="cc-list" data-order="fixed" data-why="safety">${items}</ul>` : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}</div><div class="cc-main">${open ? hzPaper(D, L, st, open, me) : ""}${stop}</div></div>`;
}
function hzReport(D: HealthDesk, L: HzvLook, st: HzvView, x: HzReport, me: string, at: number): string {
  const { t, esc } = L, stops = HEALTH_DESK.reports.stop.filter((s) => D.works(s)), late = x.looked === null && at > x.due;
  const work = x.asked ? `<h3>${esc(t("sk_r_cause"))}</h3><p data-names="off">${esc(x.cause)}</p><h3>${esc(t("hz_change"))}</h3><p data-names="off">${esc(x.change)}</p><h3>${esc(t("hz_lesson"))}</h3><p data-names="off">${esc(x.lesson)}</p>${x.asked === me || !D.may(me, "close") ? `<p>${esc(t("ctv_second"))}</p>` : `<div class="cc-acts">${hzBtn(L, "close", "ctv_yes", "btn")}${hzBtn(L, "reopen", "hd_back")}</div>`}`
    : !x.by ? (D.may(me, "report") ? `<div class="cc-acts">${hzBtn(L, "take", "sz_take", "btn")}</div>` : "") : x.by !== me ? `<p>${esc(L.person(x.by))}</p>`
    : `${hzBox(L, "hzCause", "sk_r_cause", "cause", st.cause, t("hz_x_cause"))}${hzBox(L, "hzChange", "hz_change", "change", st.change, t("hz_x_did"))}${hzBox(L, "hzLesson", "hz_lesson", "lesson", st.lesson, t("hz_x_did"))}<label class="field" for="hzRisk"><span>${esc(t("hz_file"))}</span><select id="hzRisk" data-in="hz:risk"><option value="" data-place="first">${esc(t("crv_choose"))}</option>${menuOrder(D.risks.map((r) => ({ id: r.id, label: r.what })), L.lang).map((r) => `<option value="${r.id}"${st.risk === r.id ? " selected" : ""}>${esc(r.label)}</option>`).join("")}</select></label><div class="cc-acts">${hzBtn(L, "answer", "cc_save", "btn")}</div>`;
  const off = D.may(me, "stop") && stops.length ? `<h3>${esc(t("aq_what"))}</h3><div class="cc-acts">${menuOrder(stops.map((s) => ({ id: s, label: t(HZ_STOP[s]) })), L.lang).map((s) => hzBtn(L, `off:${s.id}`, HZ_STOP[s.id as HzStop])).join("")}</div>` : "";
  return `<section class="cc-block"><h2>${esc(t(HZ_TROUBLE[x.kind]))}</h2><p class="cc-meta"><strong>${esc(t(HZ_HARM[x.harm]))}</strong>${x.looked === null ? `<span>${esc(t("crv_due", { when: L.when(x.due) }))}</span>` : ""}</p>${late ? noticeHtml(t, { level: "warning", text: t("crv_late"), how: t("cp_look") }) : ""}<p data-names="off">${esc(x.words)}</p>${work}${off}</section>`;
}
function hzReports(D: HealthDesk, L: HzvLook, st: HzvView, me: string, at: number): string {
  const { t, esc } = L, q = D.open(), open = q.find((x) => x.id === st.open) ?? q[0], lessons = D.lessons();
  const items = q.map((x) => `<li><button type="button" class="cc-item" data-act="hz:open:${x.id}" aria-current="${x === open}"><strong>${esc(t(HZ_TROUBLE[x.kind]))}</strong><span>${esc(t(HZ_HARM[x.harm]))}</span></button></li>`).join("");
  const off = D.off.length ? `<section class="cc-block"><h2>${esc(t("aq_switches"))}</h2><ul class="cc-rows" data-order="fixed" data-why="time_size">${D.off.map((o) => `<li><span>${esc(t("aq_off_done", { what: t(HZ_STOP[o.part]) }))}</span>${D.may(me, "close") && o.asked !== me ? hzBtn(L, `on:${o.part}`, "aq_btn_on") : `<span>${esc(t("aq_other"))}</span>`}</li>`).join("")}</ul></section>` : "";
  return `<div class="cc-grid"><div class="cc-side">${items ? `<ul class="cc-list" data-order="fixed" data-why="safety">${items}</ul>` : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}</div><div class="cc-main">${open ? hzReport(D, L, st, open, me, at) : ""}${off}${lessons.length ? `<section class="cc-block"><h2>${esc(t("hz_lesson"))}</h2><ul class="cc-rows" data-order="fixed" data-why="time_size">${lessons.map((x) => hzRow(`${esc(t(HZ_TROUBLE[x.kind]))}: ${esc(x.lesson)}`, esc(L.day(x.day)))).join("")}</ul></section>` : ""}</div></div>`;
}
function hzFile(D: HealthDesk, L: HzvLook, me: string, version: string): string {
  const { t, esc } = L, miss = D.missing(version), signed = D.signed.find((s) => s.version === version), wrote = D.risks.some((r) => r.by === me);
  const rows = [...D.risks].sort((a, b) => b.after[0] * b.after[1] - a.after[0] * a.after[1] || (a.id < b.id ? -1 : 1)).map((r) => `<li data-names="off"><span><strong>${esc(r.what)}</strong><br>${esc(r.did)}</span><span>${esc(t(HZ_CLASS[hzClass(r.before)]))} → <strong>${esc(t(HZ_CLASS[hzClass(r.after)]))}</strong><br>${esc(t(r.passed === version ? "hz_tested" : "hz_untested"))}</span></li>`).join("");
  return `<section class="cc-block"><h2>${esc(t("hd_version", { n: version }))}</h2><p>${esc(t("hz_file_rule"))}</p>${rows ? `<ul class="cc-rows" data-order="fixed" data-why="safety">${rows}</ul>` : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}
    ${signed ? noticeHtml(t, { level: "success", text: t("hz_signed", { name: L.person(signed.by) }) }) : miss.length ? noticeHtml(t, { level: "warning", text: t("hz_way", { n: hzN(L, miss.length) }), how: t("cp_look") }) : D.may(me, "sign") && !wrote ? `<div class="cc-acts">${hzBtn(L, "sign", "hz_sign", "btn")}</div>` : `<p>${esc(t("role_safety_officer"))}</p>`}</section>`;
}
function hzFree(D: HealthDesk, L: HzvLook, me: string): string {
  const { t, esc } = L, F = HEALTH_DESK.free_plus, live = D.papers.filter((p) => p.state === "live" && (F.kinds as readonly string[]).includes(p.kind)), nm = (org: string): string => D.papers.find((p) => p.org === org)?.name ?? "";
  const wait = D.free.filter((f) => !f.ok && !f.ended).map((f) => `<li data-names="off"><span><strong>${esc(nm(f.org))}</strong><br>${esc(t(f.as === "public" ? "hz_public" : "hz_charity"))} · ${esc(f.ref)}</span>${f.by === me || !D.may(me, "free") ? `<span>${esc(t("ctv_second"))}</span>` : `<span class="cc-acts">${hzBtn(L, `give:${f.id}`, "hz_give", "btn")}${hzBtn(L, `nogive:${f.id}`, "hd_back")}</span>`}</li>`).join("");
  const have = D.free.filter((f) => f.ok && !f.ended).map((f) => hzRow(`<strong>${esc(nm(f.org))}</strong>`, esc(L.day(f.to!)))).join("");
  const ask = D.may(me, "check") ? menuOrder(live.filter((p) => !D.free.some((f) => f.org === p.org && !f.ended)).map((p) => ({ id: p.org, label: p.name })), L.lang).map((p) => `<li data-names="off" data-label="${esc(p.label)}"><span>${esc(p.label)}</span><span class="cc-acts">${hzBtn(L, `ask:charity:${p.id}`, "hz_charity")}${hzBtn(L, `ask:public:${p.id}`, "hz_public")}</span></li>`).join("") : "";
  return `<section class="cc-block"><h2>${esc(t("hz_free"))}</h2><p>${esc(t("hz_free_rule"))}</p>${wait || have ? "" : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}${wait ? `<ul class="cc-rows" data-order="fixed" data-why="time_size">${wait}</ul>` : ""}${have ? `<h3>${esc(t("hd_s_approved"))}</h3><ul class="cc-rows" data-order="fixed" data-why="time_size">${have}</ul>` : ""}</section>${ask ? `<section class="cc-block"><h2>${esc(t("hz_give"))}</h2><ul class="cc-rows" data-order="alpha">${ask}</ul></section>` : ""}`;
}
export function healthDeskHtml(D: HealthDesk, L: HzvLook, st: HzvView, me: string, at: number, version: string): string {
  const tabs = hzTabs(D, me); if (!tabs.includes(st.tab)) st.tab = tabs[0] ?? "papers"; const xs = menuOrder(tabs.map((x) => ({ id: x, label: L.t(HZ_TAB[x]) })), L.lang);
  return `${xs.length > 1 ? `<nav class="cp-bar" data-order="alpha" aria-label="LynkMedix">${xs.map((x) => `<button type="button" class="cp-part" data-act="hz:tab:${x.id}" aria-current="${x.id === st.tab}">${L.esc(x.label)}</button>`).join("")}</nav>` : ""}${st.msg ? `<div class="cc-msg">${noticeHtml(L.t, st.msg)}</div>` : ""}${st.tab === "papers" ? hzPapers(D, L, st, me) : st.tab === "reports" ? hzReports(D, L, st, me, at) : st.tab === "file" ? hzFile(D, L, me, version) : hzFree(D, L, me)}`;
}
export function healthDeskInput(st: HzvView, k: string, v: string): "chosen" | "typed" | "" { if (!k.startsWith("hz:")) return ""; const w = k.slice(3); if (w === "risk") { st.risk = v; return "chosen"; } if (w === "source" || w === "why" || w === "cause" || w === "change" || w === "lesson") { st[w] = v; return "typed"; } return ""; }
/** One press; true when it was the desk's. kept is told what was done and about which entry, never who or why. */
export function healthDeskAct(D: HealthDesk, st: HzvView, L: HzvLook, me: string, online: boolean, version: string, act: string, kept: (what: string, about: string) => void): boolean {
  const m = /^hz:([a-z]+)(?::(.*))?$/s.exec(act); if (!m) return false; const { t } = L, w = m[1]!, v = m[2] ?? ""; st.msg = null;
  const clear = (): void => { st.looks = []; st.source = ""; st.why = ""; st.cause = ""; st.change = ""; st.lesson = ""; st.risk = ""; };
  if (w === "tab") { st.tab = v as HzTab; st.open = ""; clear(); return true; } if (w === "open") { st.open = v; clear(); return true; } if (w === "look") { const l = v as HzLook; st.looks = st.looks.includes(l) ? st.looks.filter((x) => x !== l) : [...st.looks, l]; return true; }
  if (!online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  const p = D.queue().find((x) => x.id === st.open) ?? D.queue()[0], x = D.open().find((y) => y.id === st.open) ?? D.open()[0], pid = p?.id ?? "", rid = x?.id ?? ""; let r: HzRes, on = pid;
  if (w === "check") r = D.check(me, pid, st.looks, st.source); else if (w === "approve") r = D.approve(me, pid); else if (w === "back") r = D.sendBack(me, pid, v as HzBack); else if (w === "stays" || w === "again") r = D.second(me, pid, w === "stays"); else if (w === "stop") { on = v; r = D.stop(me, v, st.why); }
  else if (w === "take") { on = rid; r = D.take(me, rid); if (r.ok) st.open = rid; } else if (w === "answer") { on = rid; r = D.answer(me, rid, { cause: st.cause, change: st.change, lesson: st.lesson, risk: st.risk }); } else if (w === "close" || w === "reopen") { on = rid; r = D.close(me, rid, w === "close"); }
  else if (w === "off") { on = v; r = D.switchOff(me, v as HzStop, rid || null); } else if (w === "on") { on = v; r = D.switchOn(me, v as HzStop); } else if (w === "sign") { on = version; r = D.sign(me, version, D.print(version)); }
  else if (w === "give" || w === "nogive") { on = v; r = D.give(me, v, w === "give"); } else if (w === "ask") { const [as = "", org = ""] = v.split(/:(.*)/s); on = org; r = D.ask(me, { org, as: as as "public" | "charity", proof: as === "public" ? "ministry_list" : "charity_register", ref: D.papers.find((q) => q.org === org)?.ref ?? "" }); } else return false;
  if (r.ok) { if (w !== "take" && w !== "off") clear(); kept(w, on); st.msg = w === "take" ? null : { level: "success", text: t("cc_ok") }; return true; }
  const fix = (word: string, label: string, focus: string): Notice => ({ level: "error", text: t(word), fix: { label: t(label), focus } });
  st.msg = r.why === "looks" ? { level: "error", text: t("hz_need_looks"), how: t("cp_look") } : r.why === "source" ? fix("hz_source", "hz_source", "hzSource") : r.why === "reason" ? fix("si_need_why", "crv_reason", "hzWhy") : r.why === "names" ? fix("hz_e_names", "sk_r_cause", "hzCause") : r.why === "fields" ? fix("sk_e_parts", "sk_r_cause", "hzCause") : r.why === "line" ? fix("crv_choose", "hz_file", "hzRisk") : r.why === "second" || r.why === "role" ? { level: "info", text: t("ctv_second") } : r.why === "open" ? { level: "info", text: t("crv_late") } : { level: "info", text: t("crv_known") };
  return true;
}
