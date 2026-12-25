/** LynkCheck's staff review desk on screen (build section 12, table 117.16), a part of LynkOmni's Control Center, drawn only here on
 *  ts/src/checkdesk.ts: the one case to look at now, what to check before deciding, and the lead's figures. It never shows a name, face,
 *  number or document, and never says that a case is a second look. Words crv_ and cp_ (the page's own pack) and aw_ (web/assist).
 *  Acts are crv:<what>:<value>. */
import { CHECK_DESK } from "./checkdesk.generated.js";
import { cdMay, cdReasons, cdTicks } from "./checkdesk.js";
import type { CdCase, CdOutcome, CdTopic, CheckDesk } from "./checkdesk.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

export interface CrLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; service: (id: string) => string; person: (id: string) => string; when: (minute: number) => string }
/** One training case: its signs, and the answer a trained person gives. */
export interface CrTraining { topic: CdTopic; service: string; signs: Record<string, number>; outcome: CdOutcome }
export interface CrView { ticks: string[]; outcome: CdOutcome | ""; reason: string; words: string; msg: Notice | null; lesson: number; learned: boolean | null }
export const newCrView = (): CrView => ({ ticks: [], outcome: "", reason: "", words: "", msg: null, lesson: 0, learned: null });

const CR_TOPIC: Readonly<Record<CdTopic, string>> = { result: "crv_t_result", result_sensitive: "crv_t_result", connected: "crv_t_connected", fake: "crv_t_fake", not_me: "crv_t_not_me", issuer: "crv_t_issuer" };
const CR_SIGN: Readonly<Record<string, string>> = { same_device: "crv_s_device", same_number: "crv_s_number", new_sim: "crv_s_sim", reported: "crv_s_reported", many_scans: "crv_s_scans" };
const CR_TICK: Readonly<Record<string, string>> = { both: "crv_k_both", source: "crv_k_source", shared: "crv_k_shared", registry: "crv_k_registry" };
const CR_OUT: Readonly<Record<CdOutcome, string>> = { fine: "crv_o_fine", not_fine: "crv_o_not_fine" };
const CR_WHY: Readonly<Record<string, string>> = { match: "crv_r_match", shared: "crv_r_shared", mistake: "crv_r_mistake", no_match: "crv_r_no_match", copied: "crv_r_copied", not_real: "crv_r_not_real" };
/** The words of a kind of case and of a reason, for the other parts that name them. */
export const crTopicWord = (x: string): string => CR_TOPIC[x as CdTopic] ?? "crv_t_result";
export const crReasonWord = (x: string): string => CR_WHY[x] ?? "crv_r_match";
const crNum = (L: CrLook, n: number): string => new Intl.NumberFormat(L.lang).format(n);
const crBtn = (L: CrLook, act: string, word: string, cls = "btn ghost"): string => `<button type="button" class="${cls}" data-act="${L.esc(act)}">${L.esc(L.t(word))}</button>`;
/** The signs that carry a number; the others say no more than the heading. */
const crSigns = (L: CrLook, signs: Record<string, number>): string => { const xs = Object.entries(signs).filter(([s]) => CR_SIGN[s]); return xs.length ? `<h3>${L.esc(L.t("crv_why"))}</h3><ul class="cc-rows">${xs.map(([s, n]) => `<li>${L.esc(L.t(CR_SIGN[s]!, { n: crNum(L, n) }))}</li>`).join("")}</ul>` : ""; };
const crHead = (L: CrLook, topic: CdTopic, service: string, due: number | null): string => `<h2>${L.esc(L.t(CR_TOPIC[topic]))}</h2><p class="cc-meta"><span class="cc-chip">${L.esc(L.service(service))}</span>${due === null ? "" : `<span>${L.esc(L.t("crv_due", { when: L.when(due) }))}</span>`}</p>`;

function crCase(L: CrLook, st: CrView, x: CdCase): string {
  const { t, esc } = L, pick = st.outcome;
  return `<section class="cc-block">${crHead(L, x.topic, x.service, x.due)}${crSigns(L, x.signs)}
    <fieldset class="crv-ticks"><legend>${esc(t("crv_before"))}</legend>${cdTicks(x.topic).map((k) => `<label class="crv-tick"><input type="checkbox" id="crv_tick_${esc(k)}" data-in="crv:tick:${esc(k)}"${st.ticks.includes(k) ? " checked" : ""}><span>${esc(t(CR_TICK[k]!))}</span></label>`).join("")}</fieldset>
    <div class="cc-form"><label class="field" for="crv_out"><span>${esc(t("cc_answer"))}</span><select id="crv_out" data-in="crv:out"><option value="">${esc(t("crv_choose"))}</option>${(["fine", "not_fine"] as const).map((o) => `<option value="${o}"${o === pick ? " selected" : ""}>${esc(t(CR_OUT[o]))}</option>`).join("")}</select></label>
    ${pick ? `<label class="field" for="crv_reason"><span>${esc(t("crv_reason"))}</span><select id="crv_reason" data-in="crv:reason"><option value="">${esc(t("crv_choose"))}</option>${cdReasons(pick).map((r) => `<option value="${esc(r)}"${r === st.reason ? " selected" : ""}>${esc(t(CR_WHY[r]!))}</option>`).join("")}</select></label>` : ""}
    <label class="field" for="crv_words"><span>${esc(t("aw_why"))}</span><input id="crv_words" data-in="crv:words" value="${esc(st.words)}" placeholder="${esc(t("crv_hint"))}" autocomplete="off"></label></div>
    <div class="cc-acts">${crBtn(L, "crv:decide", "cc_save", "btn")}${crBtn(L, "crv:ask", "crv_ask")}${crBtn(L, "crv:know", "crv_know")}</div><p class="cc-small">${esc(t("crv_never"))}</p></section>`;
}
function crLesson(L: CrLook, D: CheckDesk, st: CrView, me: string, lessons: readonly CrTraining[]): string {
  const { t, esc } = L, x = lessons[st.lesson % lessons.length]!, right = (D.trained.get(me) ?? []).slice(-CHECK_DESK.training.cases).filter(Boolean).length;
  return `<section class="cc-block"><p class="cc-meta"><span class="cc-chip">${esc(t("crv_training"))}</span><span>${esc(t("crv_right", { n: crNum(L, right), of: crNum(L, CHECK_DESK.training.right) }))}</span></p>${crHead(L, x.topic, x.service, null)}${crSigns(L, x.signs)}
    ${st.learned === null ? `<div class="cc-acts">${crBtn(L, "crv:learn:fine", "crv_o_fine")}${crBtn(L, "crv:learn:not_fine", "crv_o_not_fine")}</div>` : `${noticeHtml(t, st.learned ? { level: "success", text: t("aw_right") } : { level: "info", text: t("crv_l_wrong", { answer: t(CR_OUT[x.outcome]) }) })}<div class="cc-acts">${crBtn(L, "crv:lesson", "crv_next", "btn")}</div>`}<p class="cc-small">${esc(t("crv_never"))}</p></section>`;
}
function crBoard(L: CrLook, D: CheckDesk, at: number): string {
  const { t, esc } = L, b = D.board(at), row = (w: string, v: string): string => `<li><span>${esc(w)}</span><strong>${esc(v)}</strong></li>`;
  const topics = (["result", "connected", "fake", "not_me", "issuer"] as const).map((k) => row(t(CR_TOPIC[k]), crNum(L, (b.topics[k] ?? 0) + (k === "result" ? b.topics["result_sensitive"] ?? 0 : 0)))).join("");
  return `<div class="cc-cards"><section class="cc-block"><h2>${esc(t("crv_waiting"))}</h2><ul class="cc-rows">${topics}</ul></section>
    <section class="cc-block"><h2>${esc(t("cp_look"))}</h2><ul class="cc-rows">${row(t("crv_late"), crNum(L, b.late))}${row(t("crv_asked"), crNum(L, b.asked))}${row(t("crv_lead"), crNum(L, b.lead))}</ul></section>
    <section class="cc-block"><h2>${esc(t("crv_again"))}</h2>${b.again ? `<ul class="cc-rows">${row(t("crv_same"), `${crNum(L, b.again.same)} / ${crNum(L, b.again.all)}`)}</ul>` : `<p>${esc(t("cp_few"))}</p>`}<p class="cc-small">${esc(t("crv_again_rule"))}</p></section>
    <section class="cc-block"><h2>${esc(t("crv_today"))}</h2><ul class="cc-rows">${Object.entries(b.people).map(([p, n]) => row(L.person(p), `${crNum(L, n)} / ${crNum(L, CHECK_DESK.day_limit)}`)).join("")}</ul></section></div>`;
}
export function checkDeskHtml(D: CheckDesk, L: CrLook, st: CrView, me: string, role: string, at: number, lessons: readonly CrTraining[]): string {
  const { t, esc } = L, look = cdMay(role, "look"); if (!look && !cdMay(role, "lead")) return "";
  const held = [...D.cases.values()].find((x) => x.state === "held" && x.holder === me), msg = st.msg ? `<div class="cc-msg">${noticeHtml(t, st.msg)}</div>` : "";
  const mine = held ? crCase(L, st, held) : look && !D.ready(me) ? crLesson(L, D, st, me, lessons) : `<section class="cc-block"><h2>${esc(t("cp_checks"))}</h2><p>${esc(t("crv_rule"))}</p><div class="cc-acts">${crBtn(L, "crv:next", "crv_next", "btn")}</div></section>`;
  return `${msg}${mine}${cdMay(role, "board") ? crBoard(L, D, at) : ""}`;
}
/** Typing and choosing; "chosen" asks for a new drawing. */
export function checkDeskInput(st: CrView, k: string, v: string, on = false): "chosen" | "typed" | "" {
  const [a, w = "", id = ""] = k.split(":"); if (a !== "crv") return "";
  if (w === "tick") { st.ticks = on ? [...new Set([...st.ticks, id])] : st.ticks.filter((x) => x !== id); return "typed"; }
  if (w === "out") { st.outcome = v === "fine" || v === "not_fine" ? v : ""; st.reason = ""; return "chosen"; }
  if (w === "reason") { st.reason = v; return "typed"; } if (w === "words") { st.words = v; return "typed"; } return "";
}
export function checkDeskAct(D: CheckDesk, st: CrView, t: CrLook["t"], me: string, online: boolean, at: number, lessons: readonly CrTraining[], act: string): boolean {
  const [a, w = "", v = ""] = act.split(":"); if (a !== "crv") return false; st.msg = null;
  const clean = (msg: Notice): true => { Object.assign(st, { ticks: [], outcome: "", reason: "", words: "", msg }); return true; };
  if (w === "learn") { const x = lessons[st.lesson % lessons.length]!; st.learned = v === x.outcome; if (D.train(me, st.learned)) st.msg = { level: "success", text: t("crv_l_done") }; return true; }
  if (w === "lesson") { st.lesson += 1; st.learned = null; return true; }
  const held = [...D.cases.values()].find((x) => x.state === "held" && x.holder === me);
  if (!online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  if (w === "next") { const [id, why] = D.next(me, at); if (!id) st.msg = { level: "info", text: t(why === "limit" ? "crv_limit" : "crv_none") }; return true; }
  if (!held) return false;
  if (w === "know") return D.know(me, held.id, at) === "" && clean({ level: "success", text: t("crv_known") });
  if (w === "ask") { if (D.ask(me, held.id, at) === "") return clean({ level: "success", text: t("crv_asked_ok") }); st.msg = { level: "info", text: t("crv_ask_no") }; return true; }
  if (w !== "decide") return false;
  const r = D.decide(me, held.id, st.outcome, st.reason, st.words, st.ticks, at);
  if (r === "" || r === "more") return clean({ level: "success", text: t("cc_ok") });
  st.msg = r === "outcome" ? { level: "error", text: t("crv_choose"), fix: { label: t("cc_answer"), focus: "crv_out" } } : r === "ticks" ? { level: "error", text: t("crv_before"), fix: { label: t("fd_go_to"), focus: `crv_tick_${cdTicks(held.topic).find((k) => !st.ticks.includes(k))!}` } }
    : r === "reason" ? { level: "error", text: t("crv_choose"), fix: { label: t("crv_reason"), focus: "crv_reason" } } : r === "words" ? { level: "error", text: t("aw_need"), fix: { label: t("aw_why"), focus: "crv_words" } } : { level: "info", text: t("crv_back") };
  return true;
}
