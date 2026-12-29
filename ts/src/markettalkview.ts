/** Reading reviews and public questions on an item's page (rules: ts/src/markettalk.ts): the stars spread out, sorting and filters, a
 *  question everybody can read, and answers from the shop or from people who received the item. Nobody sees who asked or who answered.
 *  The cloud (services/market_talk.py) keeps the words. Words: web/market (prefix mko_t_ and mko_q_). */
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import { mtOrder, mtPick, mtSpread, mtWordsProblem } from "./markettalk.js";
import type { MtQuestion, MtSort } from "./markettalk.js";

export interface MvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number, digits?: number) => string; icon: (id: string) => string; btn: { primary: string; secondary: string } }
/** What a reader chose and typed on one item's page; `gone` are words this person took back or reported, hidden for them at once. */
export interface MvState { item: string; sort: MtSort; stars: number; pics: boolean; all: boolean; text: string; tell: boolean; tried: boolean; open: string; answer: string; asked: Record<string, MtQuestion[]>; answered: Record<string, string>; gone: string[]; told: "" | "mko_q_done" | "mko_q_adone" | "mk_v_pic_told" }
export const mvStart = (): MvState => ({ item: "", sort: "newest", stars: 0, pics: false, all: false, text: "", tell: false, tried: false, open: "", answer: "", asked: {}, answered: {}, gone: [], told: "" });
/** Whether what was chosen and typed belongs to this item. */
export const mvHere = (s: MvState, key: string): boolean => !s.item || s.item === key;
/** Another item opened: the choices and what was half typed go, this person's own words stay. */
export const mvOpen = (s: MvState, key: string): MvState => (s.item === key ? s : { ...mvStart(), asked: s.asked, answered: s.answered, gone: s.gone, item: key });
const MV_WHY: Record<string, string> = { contact_details: "mko_q_r_contact", insult: "mko_q_r_insult", not_about_the_item: "mko_q_r_other", against_the_law: "mko_q_r_law" };
const MV_SORT: Record<MtSort, string> = { newest: "mk_s_newest", highest: "mko_t_high", lowest: "mko_t_low" };

/** The stars spread out over every review, each row a filter, then the order and the pictures. */
export function mvToolsHtml(all: readonly { stars: number; pictures: number }[], s: MvState, o: MvLook): string {
  const { t, esc } = o, rows = mtSpread(all), top = Math.max(1, ...rows.map(([, n]) => n));
  return `<div class="mk-spread" role="group" aria-label="${esc(t("mk_rating"))}" data-order="fixed" data-why="time_size">${rows.map(([k, n]) => `<button type="button" data-act="mk:v_star:${k}" aria-pressed="${s.stars === k}" aria-label="${esc(`${t("mk_out_of", { stars: o.num(k) })}: ${o.num(n)}`)}"${n || s.stars === k ? "" : ` disabled data-why="${esc(t("mko_t_none"))}"`}><span>${esc(o.num(k))}</span><span class="mk-barline" aria-hidden="true"><span style="inline-size:${Math.round((n * 100) / top)}%"></span></span><span>${esc(o.num(n))}</span></button>`).join("")}</div>
    <div class="mk-grid"><label><span>${esc(t("mk_sort"))}</span><select data-in="mk:v_sort" data-order="fixed" data-why="most_used">${MARKET.talk.sorts.map((x) => `<option value="${x}"${x === s.sort ? " selected" : ""}>${esc(t(MV_SORT[x]))}</option>`).join("")}</select></label>${all.some((r) => r.pictures) ? `<label class="mk-check"><input type="checkbox" data-act="toggle:mk:v_pics"${s.pics ? " checked" : ""}><span>${esc(t("mko_t_pics"))}</span></label>` : ""}</div>`;
}
/** The reviews as the reader asked for them. */
export function mvPick<R extends { stars: number; at?: number; shown: readonly unknown[] }>(all: readonly R[], s: MvState): R[] {
  const light = all.map((r, i) => ({ id: String(i).padStart(5, "0"), stars: r.stars, at: r.at ?? Number.MAX_SAFE_INTEGER - i, pictures: r.shown.length })); return mtPick(light, s.sort, s.stars, s.pics).map((id) => all[Number(id)]!);
}
const mvBox = (id: string, label: string, hint: string, value: string, field: string, most: number, o: MvLook, of: string): string => `<div class="mk-find"><label for="${id}">${o.esc(o.t(label))}</label><textarea id="${id}" rows="3" maxlength="${most}" data-must dir="auto" placeholder="${o.esc(o.t(hint))}" data-in="mk:${field}" data-draft="market:${field}:${o.esc(of)}">${o.esc(value)}</textarea></div>`;
const mvBad = (text: string, kind: "question" | "answer", id: string, tried: boolean, o: MvLook): string => { const no = tried ? mtWordsProblem(text, kind) : null; return no ? noticeHtml(o.t, { level: "error", text: o.t(no === "contact_details" ? "mk_no_contact" : "mk_need"), field: id, how: o.t(no === "contact_details" ? "mk_no_contact_how" : "mko_q_short") }) : ""; };
/** All questions on an item: the cloud's and this person's own of this visit. */
export const mvQuestions = (key: string, cloud: readonly MtQuestion[], s: MvState): MtQuestion[] => {
  const all = [...(s.asked[key] ?? []), ...cloud].filter((q) => !s.gone.includes(q.id)).map((q) => ({ ...q, answers: [...q.answers.filter((a) => !s.gone.includes(a.id)), ...(s.answered[q.id] && !s.gone.includes(`mine-${q.id}`) ? [{ id: `mine-${q.id}`, by: "buyer" as const, text: s.answered[q.id]!, at: 0, mine: true }] : [])] }));
  return mtOrder(all).map((id) => all.find((q) => q.id === id)!);
};
export function mvTalkHtml(key: string, cloud: readonly MtQuestion[], s0: MvState, online: boolean, o: MvLook): string {
  const { t, esc } = o, s = mvHere(s0, key) ? s0 : { ...mvStart(), asked: s0.asked, answered: s0.answered, gone: s0.gone }, all = mvQuestions(key, cloud, s), list = s.all ? all : all.slice(0, MARKET.talk.first), off = online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
  const report = (id: string): string => `<details class="mk-report"><summary>${esc(t("mko_q_report"))}</summary><div class="mk-help" data-order="fixed" data-why="most_used">${MARKET.talk.report_reasons.map((r) => `<button type="button" class="${o.btn.secondary}" data-act="mk:v_report:${esc(id)}~${r}"${off}>${esc(t(MV_WHY[r]!))}</button>`).join("")}</div></details>`;
  const own = (id: string, mine: boolean | undefined): string => (mine ? `<button type="button" class="mk-plainbtn" data-act="mk:v_back:${esc(id)}">${esc(t("mk_remove"))}</button>` : report(id));
  const q = (x: MtQuestion): string => `<li class="mk-q1"><p class="mk-lname" dir="auto">${esc(x.text)}</p>${x.answers.map((a) => `<div class="mk-a1"><p dir="auto">${esc(a.text)}</p><p class="mk-sub">${a.by === "shop" ? o.icon("ui-home") : o.icon("ui-check")}<span>${esc(t(a.by === "shop" ? "mko_q_shop" : "mko_q_buyer"))}</span></p>${own(a.id, a.mine)}</div>`).join("")}
    ${x.may && !s.answered[x.id] ? (s.open === x.id ? `<div data-form>${mvBox("mkA", "mko_q_answer", "hint_answer", s.answer, "v_answer", MARKET.talk.answer.longest, o, x.id)}${mvBad(s.answer, "answer", "mkA", s.tried, o)}<button type="button" class="${o.btn.primary}" data-send data-act="mk:v_say:${esc(x.id)}"${off}>${esc(t("mko_q_publish"))}</button></div>` : `<button type="button" class="${o.btn.secondary}" data-act="mk:v_open:${esc(x.id)}">${esc(t("mko_q_answer"))}</button>`) : ""}${own(x.id, x.mine)}</li>`;
  return `<section class="mk-talk"><h2>${esc(t("mko_q_title"))}</h2>${s.told ? noticeHtml(t, { level: "success", text: t(s.told) }) : ""}${list.length ? `<ul data-order="fixed" data-why="time_size">${list.map(q).join("")}</ul>` : `<p class="mk-sub">${esc(t("mko_q_none"))}</p>`}${all.length > list.length ? `<button type="button" class="${o.btn.secondary}" data-act="mk:v_all">${esc(`${t("mko_q_all")} (${o.num(all.length)})`)}</button>` : ""}
    <details class="mk-tools"${s.text || s.tried ? " open" : ""}><summary>${esc(t("mko_q_ask"))}</summary><div data-form>${mvBox("mkAsk", "mko_q_ask", "mk_h_q_hint", s.text, "v_text", MARKET.talk.question.longest, o, key)}${s.open ? "" : mvBad(s.text, "question", "mkAsk", s.tried, o)}<label class="mk-tick"><input type="checkbox" data-act="toggle:mk:v_tell"${s.tell ? " checked" : ""}><span>${esc(t("mko_q_tell"))}</span></label><button type="button" class="${o.btn.primary}" data-send data-act="mk:v_ask"${off}>${esc(t("mko_q_publish"))}</button><p class="mk-note">${esc(t("mko_q_note"))}</p></div></details></section>`;
}
/** What a tap does (without its "mk:"); false when it is not one of these. `key` is the item the page shows; `id` makes a new question's own number. */
export function mvTap(s: MvState, what: string, v: string, key: string, online: boolean, now: number, id: () => string): boolean {
  if (!what.startsWith("v_")) return false; if (!mvHere(s, key)) Object.assign(s, { ...mvStart(), asked: s.asked, answered: s.answered, gone: s.gone }); s.item = key; s.told = "";
  if (what === "v_star") s.stars = s.stars === Number(v) ? 0 : Number(v); else if (what === "v_pics") s.pics = !s.pics; else if (what === "v_all") s.all = true; else if (what === "v_tell") s.tell = !s.tell; else if (what === "v_open") { s.open = v; s.tried = false; s.answer = ""; }
  else if (!online) return true;
  else if (what === "v_ask") { s.open = ""; s.tried = true; if (!mtWordsProblem(s.text, "question")) { s.asked[key] = [{ id: id(), text: s.text.trim(), at: now, answers: [], mine: true }, ...(s.asked[key] ?? [])]; s.text = ""; s.tell = s.tried = false; s.all = true; s.told = "mko_q_done"; } }
  else if (what === "v_say") { s.tried = true; if (!mtWordsProblem(s.answer, "answer")) { s.answered[v] = s.answer.trim(); s.open = s.answer = ""; s.tried = false; s.told = "mko_q_adone"; } }
  else if (what === "v_back") { s.gone.push(v); if (v.startsWith("mine-")) { delete s.answered[v.slice(5)]; s.gone.pop(); } }
  else if (what === "v_report") { s.gone.push(v.split("~")[0]!); s.told = "mk_v_pic_told"; }
  return true;
}
/** Typing keeps the words and never redraws; a choice in the list draws again. Null: not one of these. */
export function mvInput(s: MvState, field: string, value: string): boolean | null { if (field === "v_text") { s.text = value; return false; } if (field === "v_answer") { s.answer = value; return false; } if (field === "v_sort") { s.sort = value as MtSort; return true; } return null; }
