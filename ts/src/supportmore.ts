/** By hand at LynkOmni's own support desk (SUPPORT, 2026-12-30): ready answers, a ticket put aside, labels, following, an answer taken back for some
 *  seconds, sending and solving in one press, bold words and lists, solved tickets like this one, and a ticket as a file. The rules are in
 *  ts/src/supportlive.ts and catalog/support.v1.json (desk_team.by_hand). Acts are sud:<what>:<id>; words come from the business's desk (support-own). */
import type { LiveSupport, SuCase } from "./supportlive.js";
import type { SudLook, SudState } from "./supportdesk.js";
import { noticeHtml } from "./errorbox.js";
import { menuOrder } from "./navigation.js";
import { SUPPORT_RULES } from "./support.generated.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import type { OutputKind } from "./outputs.js";
import type { SupportAutomations } from "./supportauto.js";
import { scHistory } from "./supportcare.js";
import { smSays } from "./supporttalk.js";

const SM = SUPPORT_RULES.desk_team.by_hand;
export interface SmHold { id: string; text: string; wait: boolean; solve: boolean; until: number }
export interface SmState { tool: "" | "ready" | "aside" | "labels"; title: string; text: string; label: string; tried: "" | "ready" | "label"; hold: SmHold | null; /** An article begun from a ticket. */ article: { title: string; text: string; tried: "" | "empty" | "typed" } | null }
export const newSmState = (): SmState => ({ tool: "", title: "", text: "", label: "", tried: "", hold: null, article: null });

/** The mornings a ticket can come back, at the opening time of the offices. */
export const smDays = (now: number): number[] => { const day = Math.floor(now / 1440), open = SUPPORT_RULES.calendars.office.open - SUPPORT_RULES.calendars.office.offset; return [1, 2, 3, 7, 14, 30].map((n) => (day + n) * 1440 + open).filter((x) => x - now <= SM.aside_days * 1440); };
const smBtn = (L: SudLook, act: string, key: string, cls = "ghost", more = ""): string => `<button type="button" class="btn${cls ? ` ${cls}` : ""}" data-act="${L.esc(act)}"${more}>${L.esc(L.t(key))}</button>`;
const smTag = (L: SudLook, act: string, label: string, on: boolean): string => `<button type="button" class="btn ghost sq-on" data-act="${L.esc(act)}" aria-pressed="${on}" dir="auto">${L.esc(label)}</button>`;
const smBox = (L: SudLook, id: string, box: string, label: string, value: string, hint: string, long = false): string => `<label class="field" for="${id}"><span>${L.esc(L.t(label))}</span>${long ? `<textarea id="${id}" rows="3" data-must data-in="${box}" data-draft="support:ready" placeholder="${L.esc(hint)}">${L.esc(value)}</textarea>` : `<input id="${id}" data-must data-in="${box}" value="${L.esc(value)}" placeholder="${L.esc(hint)}" maxlength="${SM.name_max}" autocomplete="off">`}</label>`;
const smMiss = (L: SudLook, label: string, focus: string): string => noticeHtml(L.t, { level: "error", text: L.t("sud_empty"), fix: { label: L.t(label), focus } });
const smDate = (L: SudLook, at: number): string => new Intl.DateTimeFormat(L.lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(at * 60_000);
const smSorted = <T>(L: SudLook, rows: readonly T[], label: (x: T) => string): T[] => menuOrder(rows.map((x, i) => ({ id: String(i), label: label(x) })), L.lang).map((r) => rows[Number(r.id)]!);
/** Writing a ready answer: the lead's for the team, or one's own. */
const smForm = (L: SudLook, M: SmState, team: boolean): string => `<div data-form>${smBox(L, "smTitle", "sud:mtitle", "ohv_title", M.title, L.t("sud_t_orders"))}${smBox(L, "smText", "sud:mtext", "ohv_text", M.text, L.t("ohv_ready_hint", { name: "{name}", number: "{number}" }), true)}${M.tried === "ready" ? smMiss(L, M.title.trim() ? "ohv_text" : "ohv_title", M.title.trim() ? "smText" : "smTitle") : ""}${smBtn(L, `sud:mkeep:${team ? "team" : "own"}`, team ? "ohv_add" : "otj_keep", "", " data-send")}</div>`;

/** Above the box of an answer: bold and list, ready answers; below it the answer that goes in a moment. */
export function moreTalkHtml(H: LiveSupport, L: SudLook, st: SudState, c: SuCase): string {
  const M = st.more, { t, esc } = L, all = smSorted(L, H.readyOf(st.me), (r) => r.title), own = all.filter((r) => r.own === st.me);
  const ready = M.tool !== "ready" ? "" : `<section class="sm-tool">${all.length ? `<div class="sud-acts" role="group" aria-label="${esc(t("sow_l_ready_answers"))}" data-order="alpha">${all.map((r) => `<button type="button" class="btn ghost" data-act="sud:mput:${esc(r.id)}" dir="auto">${esc(r.title)}</button>`).join("")}</div>` : ""}<details${M.title || M.text || M.tried === "ready" ? " open" : ""}><summary>${esc(t("otj_own"))}</summary>${own.length ? `<ul class="sud-log sm-own" data-order="alpha">${own.map((r) => `<li><span dir="auto">${esc(r.title)}</span>${smBtn(L, `sud:mdrop:${r.id}`, "olv_remove", "ghost", ` aria-label="${esc(t("olv_remove"))}: ${esc(r.title)}"`)}</li>`).join("")}</ul>` : ""}${smForm(L, M, false)}</details></section>`;
  const hold = M.hold && M.hold.id === c.id ? `<div class="sm-hold" role="status"><strong>${esc(t("otc_going"))}</strong><span class="sm-text" dir="auto">${smSays(esc, M.hold.text)}</span>${smBtn(L, "sud:unsend", "ohp_back")}</div>` : "";
  return `${hold}<div class="sud-acts">${smBtn(L, "sud:mbold", "ohi_bold")}${smBtn(L, "sud:mlist", "ohd_list")}${smBtn(L, "sud:mtool:ready", "sow_l_ready_answers", "ghost", ` aria-expanded="${M.tool === "ready"}"`)}</div>${ready}`;
}
/** A help article begun from this ticket: read and corrected here, then somebody else says yes. */
function smArticle(A: SupportAutomations, L: SudLook, st: SudState, c: SuCase): string {
  const X = st.more.article, { t, esc } = L; if (!X) return A.articleFrom(st.me, c.id, L.name(c.account)) ? `<div class="sud-acts">${smBtn(L, "sud:martfrom", "ohd_from")}</div>` : "";
  return `<section class="sm-tool" data-form><h3>${esc(t("ohd_from"))}</h3><p>${esc(t("ohd_from_rule"))}</p>${smBox(L, "smArtTitle", "sud:marttitle", "ohv_title", X.title, t("sud_x_printer"))}${smBox(L, "smArtText", "sud:marttext", "ohv_text", X.text, t("sud_x_fix"), true)}${X.tried === "empty" ? smMiss(L, X.title.trim() ? "ohv_text" : "ohv_title", X.title.trim() ? "smArtText" : "smArtTitle") : X.tried === "typed" ? noticeHtml(t, { level: "error", text: t("sud_no_money"), fix: { label: t("ohv_text"), focus: "smArtText" } }) : ""}<div class="sud-acts">${smBtn(L, "sud:martsave", "sow_save", "", " data-send")}${smBtn(L, "sud:martstop", "sul_stay")}</div></section>`;
}
const SM_DAYS = 14;
const smDay = (L: SudLook, d: number): string => smDate(L, d * 1440);
/** Each of the last days: what came and what was solved, as bars and as a file. */
function smDaysHtml(H: LiveSupport, L: SudLook, st: SudState): string {
  const { t, esc } = L, rows = H.days(st.me, SM_DAYS, st.now), top = Math.max(1, ...rows.flatMap((r) => [r.came, r.solved])), n = new Intl.NumberFormat(L.lang); if (!rows.some((r) => r.came || r.solved)) return "";
  const bar = (key: string, v: number, cls: string): string => `<span class="sm-bar"><span>${esc(t(key))}</span><span class="sud-track" aria-hidden="true"><i class="sud-fill${cls}" style="inline-size:${Math.floor((v * 100) / top)}%"></i></span><strong>${n.format(v)}</strong></span>`;
  return `<section class="sud-block"><h3>${esc(t("ohe_days"))}</h3><ul class="sm-days" data-order="fixed" data-why="time_size">${rows.filter((r) => r.came || r.solved).map((r) => `<li><strong>${esc(smDay(L, r.day))}</strong>${bar("sud_h_opened", r.came, "")}${bar("sup_s_resolved", r.solved, " sud-met")}</li>`).join("")}</ul>${outputsHtml(t, esc, "sud:mdays", "btn ghost")}</section>`;
}
/** What may be done with the ticket beside answering. */
export function moreToolsHtml(H: LiveSupport, A: SupportAutomations, L: SudLook, st: SudState, c: SuCase, mine: boolean): string {
  const M = st.more, { t, esc } = L, names = smSorted(L, H.labelsOf(st.me), (x) => x), aside = H.isAside(c, st.now), follows = c.follows?.[st.me] !== undefined, like = mine ? H.alike(st.me, c.id) : [];
  const days = M.tool === "aside" && mine ? `<p>${esc(t("ohb_aside_rule"))}</p><div class="sud-acts" role="group" aria-label="${esc(t("ohb_aside"))}" data-order="fixed" data-why="time_size">${smDays(st.now).map((d) => smTag(L, `sud:muntil:${d}`, smDate(L, d), c.aside?.until === d)).join("")}</div>` : "";
  const labels = M.tool === "labels" && names.length ? `<div class="sud-acts" role="group" aria-label="${esc(t("ohd_labels"))}" data-order="alpha">${names.map((x) => smTag(L, `sud:mlabel:${encodeURIComponent(x)}`, x, !!c.labels?.includes(x))).join("")}</div>` : "";
  return `<article class="sud-block">${aside ? `<p role="status"><strong>${esc(t("ohb_aside"))}</strong> · ${esc(smDate(L, c.aside!.until))}</p>` : ""}${c.labels?.length ? `<p class="tb-facts"><strong>${esc(t("ohd_labels"))}</strong>${c.labels.map((x) => `<span dir="auto">${esc(x)}</span>`).join("")}</p>` : ""}
    <div class="sud-acts">${!mine || c.fast ? "" : aside ? smBtn(L, "sud:muntil:0", "ohb_back") : smBtn(L, "sud:mtool:aside", "ohb_aside", "ghost", c.answered === null ? ` disabled data-why="${esc(t("sud_answer_first"))}"` : ` aria-expanded="${M.tool === "aside"}"`)}${names.length ? smBtn(L, "sud:mtool:labels", "ohd_labels", "ghost", ` aria-expanded="${M.tool === "labels"}"`) : ""}${mine ? "" : smBtn(L, "sud:mfollow", follows ? "otj_unfollow" : "otj_follow", "ghost", ` aria-pressed="${follows}"`)}</div>${days}${labels}${smArticle(A, L, st, c)}
    ${like.length ? `<h3>${esc(t("otc_like"))}</h3><ul class="sud-log sm-like" data-order="fixed" data-why="most_used">${like.map((x) => `<li><strong dir="auto">${esc(x.text)}</strong><span dir="auto">${smSays(esc, x.answer)}</span></li>`).join("")}</ul>` : ""}${outputsHtml(t, esc, "sud:mfile", "btn ghost")}</article>`;
}
/** For the lead: the team's ready answers, the labels, and the words of ratings without a name. */
export function moreLeadHtml(H: LiveSupport, A: SupportAutomations, L: SudLook, st: SudState): string {
  const { t, esc } = L, M = st.more, team = smSorted(L, H.readyOf(st.me).filter((r) => r.own === ""), (r) => r.title), names = smSorted(L, H.labelsOf(st.me), (x) => x), said = H.ratedWords(st.me), arts = A.articlesWaiting(st.me);
  const row = (label: string, act: string): string => `<li><span dir="auto">${esc(label)}</span>${smBtn(L, act, "olv_remove", "ghost", ` aria-label="${esc(t("olv_remove"))}: ${esc(label)}"`)}</li>`;
  return `${arts.length ? `<section class="sud-block"><h3>${esc(t("sow_l_articles"))} <span class="sud-n">${arts.length}</span></h3>${arts.map((a) => `<div class="sud-other"><p><strong dir="auto">${esc(a.title)}</strong></p>${a.body.map((p) => `<p dir="auto">${esc(p)}</p>`).join("")}<div class="sud-acts">${smBtn(L, `sud:martyes:${a.id}`, "ohv_approve")}${smBtn(L, `sud:martno:${a.id}`, "ohv_refuse")}</div></div>`).join("")}</section>` : ""}${smDaysHtml(H, L, st)}<section class="sud-block"><h3>${esc(t("sow_l_ready_answers"))} <span class="sud-n">${team.length}</span></h3>${team.length ? `<ul class="sud-log sm-own" data-order="alpha">${team.map((r) => row(r.title, `sud:mdrop:${r.id}`)).join("")}</ul>` : ""}${smForm(L, M, true)}</section>
    <section class="sud-block" data-form><h3>${esc(t("ohd_labels"))} <span class="sud-n">${names.length}</span></h3>${names.length ? `<ul class="sud-log sm-own" data-order="alpha">${names.map((x) => row(x, `sud:mdroplabel:${encodeURIComponent(x)}`)).join("")}</ul>` : ""}${smBox(L, "smLabel", "sud:mname", "ohd_label", M.label, t("sud_t_orders"))}${M.tried === "label" ? smMiss(L, "ohd_label", "smLabel") : ""}${smBtn(L, "sud:maddlabel", "ohv_add", "", " data-send")}</section>
    ${said.length ? `<section class="sud-block"><h3>${esc(t("olv_p_rating"))}</h3><ul class="sud-log sm-like" data-order="fixed" data-why="time_size">${said.map((x) => `<li><strong>${esc(t("ohv_rated", { n: x.stars }))}</strong><span dir="auto">${esc(x.text)}</span></li>`).join("")}</ul></section>` : ""}`;
}
/** Tickets put aside, and tickets this helper follows. */
export function moreListHtml(H: LiveSupport, L: SudLook, st: SudState, mine: readonly SuCase[]): string {
  const { t, esc } = L, aside = mine.filter((c) => H.isAside(c, st.now)).sort((a, b) => a.aside!.until - b.aside!.until), follow = H.followed(st.me).filter((x) => x.c.helper !== st.me);
  const part = (key: string, rows: { c: SuCase; more: string }[]): string => (rows.length ? `<section class="sud-sec"><h2>${esc(t(key))} <span class="sud-n">${rows.length}</span></h2><ul class="sud-list" data-order="fixed" data-why="time_size">${rows.map(({ c, more }) => `<li><button type="button" class="sud-item${st.open === c.id ? " on" : ""}" data-act="sud:open:${esc(c.id)}" aria-current="${st.open === c.id}"><strong>${esc(L.name(c.account))}</strong><span>${esc(c.text)}</span>${more ? `<span class="sud-meta">${esc(more)}</span>` : ""}</button></li>`).join("")}</ul></section>` : "");
  return `${part("ohb_aside", aside.map((c) => ({ c, more: smDate(L, c.aside!.until) })))}${part("otj_followed", follow.map(({ c, news }) => ({ c, more: news ? t("otj_news") : "" })))}`;
}
const smOff = (t: SudLook["t"]): SudState["msg"] => ({ level: "error", text: t("offline"), how: t("fd_go_online") });
/** Sends what was held. Not sent: the words go back into the box and the screen says why. */
export function smRelease(H: LiveSupport, st: SudState, t: SudLook["t"]): boolean {
  const h = st.more.hold; if (!h) return false; st.more.hold = null; const back = (msg: SudState["msg"]): false => { if (st.open === h.id && !st.draft.trim()) st.draft = h.text; st.msg = msg; return false; };
  if (!st.online) return back(smOff(t)); const r = H.say(st.me, h.id, h.text, st.now, h.wait);
  if (!r.ok) return back(r.why === "learner" ? { level: "info", text: t("sul_learner") } : r.why === "money_not_confirmed" ? { level: "warning", text: t("sud_money") } : { level: "info", text: t("sud_moved") });
  if (h.solve && H.resolve(st.me, h.id, st.now).ok) { H.assign(st.now); if (st.open === h.id) st.open = H.cases.find((c) => c.helper === st.me && c.step === "assigned")?.id ?? ""; st.msg = { level: "success", text: t("sud_ok_solved") }; } else st.msg = { level: "success", text: t("sud_ok_sent") };
  return true;
}
/** Holds an answer (already masked by the host) for the seconds in which it can be taken back. Refused at once: nothing written, or no link. */
export function smHold(H: LiveSupport, st: SudState, t: SudLook["t"], text: string, how: { wait?: boolean; solve?: boolean }, ms: number): boolean {
  smRelease(H, st, t); st.msg = null; if (!st.online) { st.msg = smOff(t); return false; } if (!text.trim()) { st.msg = { level: "error", text: t("sud_empty"), fix: { label: t("sud_hint_answer"), focus: "chIn" } }; return false; }
  st.more.hold = { id: st.open, text: text.trim(), wait: !!how.wait, solve: !!how.solve, until: ms + SM.undo_seconds * 1000 }; st.draft = ""; st.warn = []; return true;
}
const SM_LOCAL = ["mtool", "mput", "mbold", "mlist", "unsend", "mfile", "mdays", "martfrom", "martstop"];
/** One press; true: draw again. */
export function moreAct(H: LiveSupport, A: SupportAutomations, st: SudState, t: SudLook["t"], what: string, a: string, L?: SudLook): boolean {
  const M = st.more, c = H.find(st.open); if (!SM_LOCAL.includes(what) && !["mkeep", "mdrop", "muntil", "mlabel", "mfollow", "maddlabel", "mdroplabel", "martsave", "martyes", "martno"].includes(what)) return false;
  if (what === "mtool") { M.tool = M.tool === a ? "" : (a as SmState["tool"]); M.tried = ""; return true; }
  if (what === "mbold") { st.draft = `${st.draft}${st.draft && !/\s$/.test(st.draft) ? " " : ""}**${t("ohi_bold")}**`; return true; }
  if (what === "mlist") { st.draft = `${st.draft}${st.draft && !st.draft.endsWith("\n") ? "\n" : ""}- ${t("ohd_list")}`; return true; }
  if (what === "mput") { const r = H.readyOf(st.me).find((x) => x.id === a); if (r && c) { const x = r.text.replaceAll("{name}", L ? L.name(c.account) : c.account).replaceAll("{number}", c.ref); st.draft = st.draft.trim() ? `${st.draft.trimEnd()}\n${x}` : x; M.tool = ""; } return true; }
  if (what === "unsend") { if (M.hold) { st.open = M.hold.id; st.draft = M.hold.text; M.hold = null; st.msg = null; } return true; }
  if (what === "mfile") { if (c && L && H.forHelper(st.me, c.id)) deliverOutput(scHistory(c, { t, when: L.when, name: L.name, lang: L.lang, dir: document.querySelector("#screen")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr", me: st.me }), a as OutputKind); return true; }
  if (what === "martfrom") { const x = c && A.articleFrom(st.me, c.id, L ? L.name(c.account) : c.account); M.article = x ? { ...x, tried: "" } : null; return true; }
  if (what === "martstop") { M.article = null; return true; }
  if (what === "mdays") { if (L) deliverOutput({ title: t("ohe_days"), about: [], sections: [{ heading: t("ohe_days"), table: { head: [t("ohr_day"), t("sud_h_opened"), t("sup_s_resolved")], rows: H.days(st.me, SM_DAYS, st.now).map((r) => [smDay(L, r.day), String(r.came), String(r.solved)]), num: [1, 2] } }], lang: L.lang, dir: document.querySelector("#screen")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr", file: "lynksupport-days" }, a as OutputKind); return true; }
  if (!st.online) { st.msg = smOff(t); return true; }
  if (what === "martsave" && M.article) { const X = M.article, r = A.saveArticle(st.me, st.open, X.title, X.text); if (r.ok) { M.article = null; st.msg = { level: "success", text: t("ohx_waits") }; } else X.tried = r.why === "typed" ? "typed" : "empty"; return true; }
  if (what === "martyes" || what === "martno") { const r = A.answerArticle(st.me, a, what === "martyes", st.now); if (r.ok) st.msg = { level: "success", text: t("sow_saved") }; return true; }
  const saved = (): void => { st.msg = { level: "success", text: t("sow_saved") }; }, full = (): void => { st.msg = { level: "warning", text: t("sud_list_full") }; };
  if (what === "mkeep") { const r = H.addReady(st.me, M.title, M.text, a === "team"); if (r.ok) { M.title = ""; M.text = ""; M.tried = ""; saved(); } else if (r.why === "full") full(); else M.tried = "ready"; }
  else if (what === "mdrop") H.dropReady(st.me, a);
  else if (what === "muntil") { if (H.setAside(st.me, st.open, Number(a), st.now).ok) M.tool = ""; }
  else if (what === "mlabel") { if (H.label(st.me, st.open, decodeURIComponent(a)).why === "full") full(); }
  else if (what === "mfollow") H.follow(st.me, st.open);
  else if (what === "maddlabel") { const r = H.addLabel(st.me, M.label); if (r.ok) { M.label = ""; M.tried = ""; saved(); } else if (r.why === "full") full(); else M.tried = "label"; }
  else H.dropLabel(st.me, decodeURIComponent(a));
  return true;
}
export function moreInput(st: SudState, box: string, value: string): boolean { const M = st.more; if (box === "sud:mtitle") M.title = value; else if (box === "sud:mtext") M.text = value; else if (box === "sud:mname") M.label = value; else if (box === "sud:marttitle") { if (M.article) M.article.title = value; } else if (box === "sud:marttext") { if (M.article) M.article.text = value; } else return false; return true; }
