/** The ticket board and the tools of one ticket on LynkOmni's support desk (SUPPORT, owner locked 2026-12-25, section 9), drawn only here
 *  from ts/src/supportlive.ts and ts/src/supportcare.ts: tickets of the person's own desk with filters and saved views; on a ticket why it
 *  came to this helper, linked tickets, work asked of another team, an expert for a set time, the helper's own promise and a refund's real
 *  state; for the lead the promise "right person, first time", wrong turns, what nobody on shift can solve and solved tickets to read.
 *  Words: prefixes sud_ and sup_. Acts are sud:<what>:<id>. */
import { SUPPORT_RULES } from "./support.generated.js";
import type { LiveSupport, SuCase, SuTopic } from "./supportlive.js";
import { scMissing } from "./supportcare.js";
import { sfOpen, sfStep } from "./supportfind.js";
import { sortedOptions } from "./menuorder.js";
import type { SudLook, SudState } from "./supportdesk.js";
import { smSays } from "./supporttalk.js";
import { supMarkHtml, supUrgentHtml } from "./supportmark.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

/** A step in the staff's words: they wait for the customer, not for themselves. */
const tbStep = (c: SuCase): string => (c.step === "waiting_for_person" ? "sud_s_customer" : sfStep(c));
export interface TbFilter { topic: string; country: string; lang: string; step: string; words: string; urgent: boolean; label: string }
export interface TbState { on: boolean; f: TbFilter; views: TbFilter[]; tool: "" | "side" | "expert"; side: { topic: string; text: string }; expert: string; review: Record<string, string>; step: string }
const TB_ALL: TbFilter = { topic: "", country: "", lang: "", step: "", words: "", urgent: false, label: "" };
export const newTbState = (): TbState => ({ on: false, f: { ...TB_ALL }, views: [], tool: "", side: { topic: "", text: "" }, expert: "", review: {}, step: "" });

/** The tickets of this person's desk that fit every filter, urgent and soonest promise first, solved ones last. */
export function tbRows(H: LiveSupport, me: string, f: TbFilter): SuCase[] {
  const desk = H.helpers.find((h) => h.id === me)?.desk, w = f.words.trim().toLowerCase();
  return H.cases.filter((c) => c.step !== "joined" && c.step !== "assistant" && c.desk === desk && H.forHelper(me, c.id) !== null && (!f.topic || c.topic === f.topic) && (!f.label || !!c.labels?.includes(f.label)) && (!f.country || c.country === f.country) && (!f.lang || c.lang === f.lang) && (!f.step || tbStep(c) === f.step) && (!f.urgent || c.fast)
    && (!w || c.ref.toLowerCase().includes(w) || c.text.toLowerCase().includes(w))).sort((a, b) => Number(sfOpen(b)) - Number(sfOpen(a)) || Number(b.fast) - Number(a.fast) || (a.promise ?? 0) - (b.promise ?? 0));
}
const tbBtn = (L: SudLook, act: string, key: string, cls = "ghost"): string => `<button type="button" class="btn${cls ? ` ${cls}` : ""}" data-act="${L.esc(act)}">${L.esc(L.t(key))}</button>`;
const tbSel = (L: SudLook, id: string, box: string, label: string, now: string, rows: { value: string; label: string }[]): string => `<label class="field" for="${id}"><span>${L.esc(L.t(label))}</span><select id="${id}" data-in="${box}">${rows.map((r) => `<option value="${L.esc(r.value)}"${r.value === now ? " selected" : ""}>${L.esc(r.label)}</option>`).join("")}</select></label>`;
const tbTopics = (L: SudLook, some: readonly string[]): { value: string; label: string }[] => sortedOptions(some.map((x) => ({ value: x, label: L.t(`sud_t_${x}`) })), L.lang).rest;

export function ticketBoardHtml(H: LiveSupport, L: SudLook, st: SudState): string {
  const { t, esc } = L, B = st.board2, all = { value: "", label: t("sup_all") }, own = tbRows(H, st.me, TB_ALL), rows = tbRows(H, st.me, B.f), some = (g: (c: SuCase) => string): string[] => [...new Set(own.map(g))].filter(Boolean);
  const names = (kind: "region" | "language", list: string[]): { value: string; label: string }[] => { const d = new Intl.DisplayNames([L.lang], { type: kind, fallback: "code" }); return sortedOptions(list.map((x) => { let label = x; try { label = d.of(x) ?? x; } catch { /* a code the browser does not know stays a code */ } return { value: x, label }; }), L.lang).rest; };
  const row = (c: SuCase): string => { const k = H.clocks(c.id, st.now), n = k ? (c.answered === null ? k.reply : k.resolve) : null;
    return `<li><button type="button" class="sud-item" data-act="sud:open:${esc(c.id)}"><span class="tb-top"><strong>${esc(c.text)}</strong>${n ? supMarkHtml(t, esc, n.state, !sfOpen(c)) : ""}${c.fast && sfOpen(c) ? supUrgentHtml(t) : ""}</span>
      <span class="sud-meta"><span data-names="off">${esc(c.ref)}</span><span>${esc(t(`sud_t_${c.topic}`))}</span><span>${esc(t(tbStep(c)))}</span>${c.helper ? `<span>${esc(L.name(c.helper))}</span>` : ""}</span></button></li>`; };
  return `<section class="sud-block tb-board"><h2>${esc(t("sud_board"))} <span class="sud-n">${rows.length}</span></h2>
    <div class="sul-form tb-filters">${tbSel(L, "tbTopic", "sud:f:topic", "sud_area", B.f.topic, [all, ...tbTopics(L, some((c) => c.topic))])}${tbSel(L, "tbStep", "sud:f:step", "sud_step", B.f.step, [all, ...some(tbStep).map((x) => ({ value: x, label: t(x) }))])}${H.labelsOf(st.me).length ? tbSel(L, "tbLabel", "sud:f:label", "ohd_label", B.f.label, [all, ...sortedOptions(H.labelsOf(st.me).map((x) => ({ value: x, label: x })), L.lang).rest]) : ""}${tbSel(L, "tbCountry", "sud:f:country", "sud_country", B.f.country, [all, ...names("region", some((c) => c.country))])}${tbSel(L, "tbLang", "sud:f:lang", "sud_lang", B.f.lang, [all, ...names("language", some((c) => c.lang))])}</div>
    <label class="field" for="tbWords"><span>${esc(t("sup_find"))}</span><input id="tbWords" data-in="sud:f:words" data-recents="support-board" value="${esc(B.f.words)}" placeholder="LOCASE-" autocomplete="off"></label>
    <div class="sud-acts"><button type="button" class="btn ghost" aria-pressed="${B.f.urgent}" data-act="sud:urgent">${esc(t("sud_urgent"))}</button>${tbBtn(L, "sud:find", "sup_find")}${tbBtn(L, "sud:saveview", "sud_save_view")}${B.views.map((v, i) => `<button type="button" class="btn ghost" data-act="sud:view:${i}">${esc([v.topic && t(`sud_t_${v.topic}`), v.step && t(v.step), v.country, v.lang, v.urgent && t("sud_urgent"), v.words].filter(Boolean).join(" · ") || t("sup_all"))}</button>`).join("")}</div>
    ${rows.length ? `<ul class="sud-list">${rows.map(row).join("")}</ul>` : `<p class="sud-none">${esc(t("sup_no_match"))}</p>`}</section>`;
}

/** The facts of the ticket and why it came to this helper. */
export function ticketFactsHtml(L: SudLook, c: SuCase): string {
  const { t, esc } = L; return `<p class="tb-facts"><span data-names="off">${esc(t("sud_no", { id: c.ref }))}</span>${c.stops ? `<span>${esc(t(`sup_st_${c.stops}`))}</span>` : ""}${c.found && c.found !== "lead" ? `<span>${esc(t(`sud_w_${c.found}`))}</span>` : ""}</p>`;
}
/** The tools of the open ticket, for the helper who has it. */
export function ticketToolsHtml(H: LiveSupport, L: SudLook, st: SudState, c: SuCase): string {
  const { t, esc } = L, B = st.board2, word = c.words.find((w) => w.kept === null), kin = [...new Set(c.linked)].map((id) => H.find(id)!).filter(Boolean), looking = c.experts.filter((e) => st.now < e.until);
  const linked = kin.length ? `<article class="sud-block"><h3>${esc(t("sud_linkeds"))}</h3>${kin.map((x) => `<div class="sud-other"><p><strong>${esc(x.text)}</strong></p><p>${esc(t(`sud_t_${x.topic}`))} · ${esc(t(tbStep(x)))}${x.helper ? ` · ${esc(L.name(x.helper))}` : ""}</p></div>`).join("")}</article>` : "";
  const money = c.money ? noticeHtml(t, { level: c.money === "confirmed" ? "success" : c.money === "refused" ? "warning" : "info", text: t(`sup_m_${c.money}`), ...(c.money === "refused" || c.money === "confirmed" ? {} : { how: t("sud_money") }) }) : "";
  const side = B.tool !== "side" ? "" : `<article class="sud-block"><h3>${esc(t("sud_side"))}</h3>${tbSel(L, "tbSideTopic", "sud:side:topic", "sud_area", B.side.topic, [{ value: "", label: t("sul_choose") }, ...tbTopics(L, SUPPORT_RULES.topics.filter((x) => x !== c.topic && x !== "complaint" && !(SUPPORT_RULES.fast_topics as readonly string[]).includes(x)))])}
    <label class="field" for="tbSide"><span>${esc(t("sud_side_text"))}</span><input id="tbSide" data-in="sud:side:text" value="${esc(B.side.text)}" placeholder="${esc(t("sud_side_hint"))}" autocomplete="off"></label><div class="sud-acts">${tbBtn(L, "sud:sidego", "sud_side", "")}${tbBtn(L, "sud:tool:", "sul_stay")}</div></article>`;
  const people = H.helpers.filter((h) => h.online && h.desk !== c.desk && !SUPPORT_RULES.desks.find((d) => d.id === h.desk && "restricted" in d));
  const expert = B.tool !== "expert" ? "" : `<article class="sud-block"><h3>${esc(t("sud_expert"))}</h3>${tbSel(L, "tbExpert", "sud:expertwho", "sul_to", B.expert, [{ value: "", label: t("sul_choose") }, ...people.map((h) => ({ value: h.id, label: L.name(h.id) }))])}<div class="sud-acts">${tbBtn(L, "sud:expertgo", "sud_expert", "")}${tbBtn(L, "sud:tool:", "sul_stay")}</div></article>`;
  const plan = `<article class="sud-block"><h3>${esc(t("sup_plan"))}</h3>${c.plan.length ? `<ol class="tb-plan" data-order="fixed" data-why="steps">${c.plan.map((s, i) => `<li><span dir="auto">${esc(s.text)}</span> ${s.done !== null ? `<strong>${esc(t("sup_plan_done"))}</strong>` : tbBtn(L, `sud:plandone:${i}`, "sup_plan_done")}</li>`).join("")}</ol>` : ""}
    <label class="field" for="tbStepNew"><span>${esc(t("sup_plan_next"))}</span><input id="tbStepNew" data-in="sud:step" value="${esc(B.step)}" placeholder="${esc(t("sup_plan_hint"))}" autocomplete="off"></label>${tbBtn(L, "sud:planadd", "sup_plan_add")}</article>`;
  return `${money}${word ? `<p class="sud-only">${esc(t("sud_word_on", { time: L.when(word.until) }))}</p>` : ""}${looking.map((e) => `<p class="sud-only">${esc(t("sud_expert_ok", { name: L.name(e.who), time: L.when(e.until) }))}</p>`).join("")}
    <div class="sud-acts">${B.tool ? "" : `${tbBtn(L, "sud:tool:side", "sud_side")}${people.length ? tbBtn(L, "sud:tool:expert", "sud_expert") : ""}`}${word ? "" : tbBtn(L, "sud:word", "sud_word")}${!c.money && (c.topic === "payments" || c.topic === "billing" || c.topic === "orders") ? tbBtn(L, "sud:refund", "sud_refund") : ""}</div>${side}${expert}${plan}${linked}`;
}
/** For the lead: the promise in figures, wrong turns, what nobody on shift can solve, and solved tickets to read. */
export function ticketLeadHtml(H: LiveSupport, L: SudLook, st: SudState): string {
  const { t, esc } = L, desk = H.helpers.find((h) => h.id === st.me)?.desk, F = H.firstTime(st.now - 7 * 1440, st.now + 1), n = F.reduce((x, r) => x + r.solved, 0), share = (k: "first_team_bp" | "first_person_bp"): number => Math.floor(F.reduce((x, r) => x + r[k] * r.solved, 0) / n / 100), G = SUPPORT_RULES.routing.goals_bp;
  const pct = (n: number): string => new Intl.NumberFormat(L.lang, { style: "percent", maximumFractionDigits: 0 }).format(n / 100);
  const wrong = H.cases.filter((c) => c.desk === desk && c.audit.some((a) => a.what === "wrong_route" || a.what === "wrong_said")), lack = scMissing(H, st.now), read = H.toReview(st.me, st.now);
  const R = H.rated();
  return `${R ? `<section class="sud-block"><h3>${esc(t("olv_p_rating"))}</h3><p class="sul-big">${esc(new Intl.NumberFormat(L.lang, { maximumFractionDigits: 2 }).format(R.average100 / 100))}</p></section>` : ""}${n ? `<section class="sud-block"><h3>${esc(t("sud_first_team"))}</h3><p class="sul-big">${esc(pct(share("first_team_bp")))}</p><p>${esc(t("sud_goal", { n: pct(G.first_team / 100) }))}</p><h3>${esc(t("sud_first_person"))}</h3><p class="sul-big">${esc(pct(share("first_person_bp")))}</p><p>${esc(t("sud_goal", { n: pct(G.first_person / 100) }))}</p></section>` : ""}
    ${wrong.length ? `<section class="sud-block"><h3>${esc(t("sud_wrong"))} <span class="sud-n">${wrong.length}</span></h3><ul class="sud-log sul-rows">${wrong.map((c) => `<li><span>${esc(t(`sud_t_${c.topic}`))}</span><span>${esc(c.text)}</span></li>`).join("")}</ul></section>` : ""}
    ${lack.length ? `<section class="sud-block"><h3>${esc(t("sud_missing"))}</h3><ul class="sud-log sul-rows">${lack.map((x) => `<li><span>${esc(t(`sud_t_${x.topic}`))}</span><span>${x.waiting}</span></li>`).join("")}</ul></section>` : ""}
    ${read.length ? `<section class="sud-block"><h3>${esc(t("sud_review"))}</h3>${read.map((id) => { const c = H.find(id)!; return `<div class="sud-other"><p><strong>${esc(c.text)}</strong></p>${c.messages.filter((m) => m.from === "helper").map((m) => `<p>${esc(L.name(m.who))}: ${smSays(esc, m.text)}</p>`).join("")}<label class="field" for="tbRev_${esc(id)}"><span>${esc(t("sud_review_why"))}</span><input id="tbRev_${esc(id)}" data-in="sud:rev:${esc(id)}" value="${esc(st.board2.review[id] ?? "")}" placeholder="${esc(t("sud_review_hint"))}" autocomplete="off"></label><div class="sud-acts">${tbBtn(L, `sud:good:${id}`, "sud_good")}${tbBtn(L, `sud:better:${id}`, "sud_better")}</div></div>`; }).join("")}</section>` : ""}`;
}
const TB_ACTS = ["tickets", "urgent", "find", "saveview", "view", "tool", "sidego", "expertgo", "word", "refund", "good", "better", "planadd", "plandone"];
export function ticketBoardAct(H: LiveSupport, st: SudState, t: SudLook["t"], act: string): boolean {
  const [area, what = "", a = ""] = act.split(":"), B = st.board2; if (area !== "sud" || !TB_ACTS.includes(what)) return false;
  const need = (key: string, label: string, focus: string): Notice => ({ level: "error", text: t(key), fix: { label: t(label), focus } }), ok = (key: string): Notice => ({ level: "success", text: t(key) }); st.msg = null;
  if (what === "tickets") { B.on = true; st.board = false; return true; }
  if (what === "urgent") { B.f.urgent = !B.f.urgent; return true; }
  if (what === "find") return true;
  if (what === "saveview") { if (!B.views.some((v) => JSON.stringify(v) === JSON.stringify(B.f))) B.views.push({ ...B.f }); return true; }
  if (what === "view") { const v = B.views[Number(a)]; if (v) B.f = { ...v }; return true; }
  if (what === "tool") { B.tool = a as TbState["tool"]; return true; }
  if (!st.online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  if (what === "sidego") {
    if (!B.side.topic) st.msg = need("sul_choose", "sud_area", "tbSideTopic"); else if (B.side.text.trim() === "") st.msg = need("sud_empty", "sud_side_text", "tbSide");
    else if (H.sideTask(st.me, st.open, { topic: B.side.topic as SuTopic, text: B.side.text }, SUPPORT_RULES.routing.expert_minutes[2]!, st.now).ok) { B.tool = ""; B.side = { topic: "", text: "" }; st.msg = ok("sud_side_ok"); }
  } else if (what === "expertgo") { if (!B.expert) st.msg = need("sul_choose", "sul_to", "tbExpert"); else if (H.askExpert(st.me, st.open, B.expert, SUPPORT_RULES.routing.expert_minutes[0]!, st.now).ok) { B.tool = ""; B.expert = ""; } }
  else if (what === "planadd") { const r = H.planStep(st.me, st.open, B.step, st.now); if (r.ok) B.step = ""; else st.msg = r.why === "empty" ? need("sud_empty", "sup_plan_next", "tbStepNew") : { level: "warning", text: t(r.why === "full" ? "sup_plan_full" : "sud_money") }; }
  else if (what === "plandone") H.planDone(st.me, st.open, Number(a), st.now);
  else if (what === "word") H.giveWord(st.me, st.open, st.now + 60, st.now);
  else if (what === "refund") H.askRefund(st.me, st.open, st.now);
  else if (what === "good" || what === "better") { const r = H.review(st.me, a, what === "good", B.review[a] ?? "", st.now); if (r.why === "reason") st.msg = need("sud_write_why", "sud_review_why", `tbRev_${a}`); else if (r.ok) st.msg = ok("sud_ok_note"); }
  return true;
}
/** Typing and choosing; "chosen" draws again. */
export function ticketBoardInput(st: SudState, box: string, value: string): "typed" | "chosen" | "" {
  const [area, k, id = ""] = box.split(":"), B = st.board2; if (area !== "sud") return "";
  if (k === "f") { if (id === "words") { B.f.words = value; return "typed"; } (B.f as unknown as Record<string, string>)[id] = value; return "chosen"; }
  if (k === "side") { if (id === "topic") B.side.topic = value; else B.side.text = value; return "typed"; }
  if (k === "step") { B.step = value; return "typed"; }
  if (k === "expertwho") { B.expert = value; return "typed"; }
  if (k === "rev") { B.review[id] = value; return "typed"; }
  return "";
}
