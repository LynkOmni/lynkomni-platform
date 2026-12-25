/** A business's own help desk on screen (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-plans.md section 2): the tickets
 *  its helpers work on, what the owner and the leads set up (people, teams, opening hours, kinds of question, ready answers, help
 *  articles, automatic work) and the report. Drawn only here, from the working engine ts/src/ownhelp.ts; the conversation is the shared
 *  chat part and always names the business, never LynkSupport. Words: prefix ohv_, with the desk's sud_ and sul_ words where they say
 *  the same. Acts are ohv:<what>:<id>. */
import { ohDate } from "./ownhelp.js";
import type { OwnHelpDesk } from "./ownhelp.js";
import type { OhReport, OhRes, OhRole, OhThen, OhTicket, OhWhen, OhWhy } from "./ownhelp.js";
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { spHas, spLimit } from "./supportplan.js";
import type { SpLimit } from "./supportplan.js";
import { supMarkHtml } from "./supportmark.js";
import { alertTagHtml } from "./alertcard.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import { threadHtml } from "./chatview.js";
import type { ChatLook, ChatMsg } from "./chatview.js";
import type { ChatRegister } from "./chat.js";
import { sortedOptions } from "./menuorder.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";

type OhvT = (k: string, v?: Record<string, string | number>) => string;
export interface OhvLook { t: OhvT; esc: (s: string) => string; lang: string; dir: "ltr" | "rtl"; reg: ChatRegister; chat: ChatLook; num: (n: number) => string; /** A moment in the reader's words. */ when: (at: number) => string; business: string }
export type OhvPart = "people" | "teams" | "hours" | "kinds" | "ready" | "articles" | "rules";
export interface OhvState { D: OwnHelpDesk; me: string; now: number; online: boolean; open: string; draft: string; read: number; warn: string[]; details: string; note: string; tool: "" | "pass" | "ask"; to: string; why: string; part: OhvPart; f: Record<string, string>; days: number[]; adding: boolean; last: number; msg: Notice | null }
export const newOhvState = (D: OwnHelpDesk, me: string, now: number): OhvState => ({ D, me, now, online: true, open: "", draft: "", read: 0, warn: [], details: "", note: "", tool: "", to: "", why: "", part: "people", f: {}, days: [1, 2, 3, 4, 5, 6], adding: false, last: 7, msg: null });

const ohvBtn = (L: OhvLook, act: string, key: string, cls = "", more = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}"${more}>${L.esc(L.t(key))}</button>`;
type Opt = { value: string; label: string };
const ohvPick = (L: OhvLook, id: string, box: string, label: string, now: string, list: readonly Opt[], first = true): string => `<label class="sup-field" for="${id}"><span>${L.esc(L.t(label))}</span><select id="${id}" data-in="ohv:${box}">${(first ? [{ value: "", label: L.t("sud_pick") }, ...list] : list).map((o) => `<option value="${L.esc(o.value)}"${o.value === now ? " selected" : ""}>${L.esc(o.label)}</option>`).join("")}</select></label>`;
const ohvBox = (L: OhvLook, id: string, box: string, label: string, value: string, hint: string, long = false): string => `<label class="sup-field" for="${id}"><span>${L.esc(L.t(label))}</span>${long ? `<textarea class="sow-long" id="${id}" rows="2" data-in="ohv:${box}" data-draft="support:own:${box}" placeholder="${L.esc(hint)}">${L.esc(value)}</textarea>` : `<input id="${id}" data-in="ohv:${box}" value="${L.esc(value)}" placeholder="${L.esc(hint)}" autocomplete="off">`}</label>`;
const ohvSorted = (L: OhvLook, list: readonly Opt[]): Opt[] => sortedOptions([...list], L.lang).rest;
const ohvTeams = (L: OhvLook, D: OwnHelpDesk, but = ""): Opt[] => ohvSorted(L, D.teams.filter((t) => t.id !== but).map((t) => ({ value: t.id, label: t.name })));
const ohvName = (D: OwnHelpDesk, id: string): string => D.person(id)?.name ?? "";

// ---- the tickets -------------------------------------------------------------------------------------------------------------
const ohvOpen = (t: OhTicket): boolean => t.step === "waiting" || t.step === "with_helper" || t.step === "for_customer";
function ohvMark(L: OhvLook, D: OwnHelpDesk, t: OhTicket, now: number): string {
  const what = t.answered === null ? "answer" as const : "solve" as const, k = D.clock(t.id, now, what)!;
  return `${supMarkHtml(L.t, L.esc, k.state, !ohvOpen(t))}${t.urgent && ohvOpen(t) ? ` ${alertTagHtml(L.t, "urgent")}` : ""}${k.due !== null ? ` <span>${L.esc(L.t("sud_due", { time: L.when(k.due) }))}</span>` : ""}`;
}
function ohvList(L: OhvLook, st: OhvState): string {
  const D = st.D, mine = D.tickets.filter((t) => t.helper === st.me && ohvOpen(t)).sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.promise - b.promise), me = D.person(st.me)!, line = D.teams.filter((m) => me.teams.includes(m.id) || D.may(st.me, "review")).flatMap((m) => D.line(m.id, st.now)).filter((t) => D.sees(st.me, t.id)), done = D.tickets.filter((t) => !ohvOpen(t) && D.sees(st.me, t.id)).slice(-5).reverse();
  const row = (t: OhTicket): string => `<li class="sup-row"><button type="button" class="sup-q" data-act="ohv:open:${L.esc(t.id)}"><span class="sup-title" dir="auto">${L.esc(t.text)}</span><span dir="auto">${L.esc(t.name)}</span><span class="ohv-marks">${ohvMark(L, D, t, st.now)}</span></button></li>`;
  const part = (key: string, none: string, list: OhTicket[], more = ""): string => `<section class="sup-sec"><h2>${L.esc(L.t(key))} ${L.esc(L.num(list.length))}</h2>${list.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${list.map(row).join("")}</ul>` : `<p>${L.esc(L.t(none))}</p>`}${more}</section>`;
  const here = `<div class="sup-btns" role="group" aria-label="${L.esc(me.name)}">${ohvBtn(L, "ohv:here:1", "sul_on", "", ` aria-pressed="${me.online}"`)}${ohvBtn(L, "ohv:here:0", "sul_off", "", ` aria-pressed="${!me.online}"`)}</div>`;
  return `${here}${part("sud_yours", "sud_none", mine)}${part("sud_waiting", "sud_none_waiting", line, line.length ? `<div class="sup-btns">${ohvBtn(L, "ohv:next", "ohv_next", "sup-primary")}</div>` : "")}${done.length ? part("sup_s_resolved", "sud_none", done) : ""}`;
}
/** The conversation, with each arrival as a line: a helper of the business by display name, never LynkSupport. */
function ohvTalk(L: OhvLook, st: OhvState, t: OhTicket): ChatMsg[] {
  const out: ChatMsg[] = []; let who = "";
  t.messages.forEach((m, i) => {
    if (m.from === "note") return;
    if (m.from === "helper" && m.who !== who) { who = m.who; out.push({ id: `${t.id}-j${i}`, author: "system", out: false, text: "", at: m.at, state: "accepted", line: { kind: "business_joined", values: { name: ohvName(st.D, m.who) } } }); }
    out.push({ id: `${t.id}-${i}`, author: m.from === "customer" ? "customer" : m.from === "assistant" ? "assistant" : "business", out: m.who === st.me, text: m.text, at: m.at, state: "accepted", times: { written: m.at }, ...(m.from === "helper" ? { from: { name: ohvName(st.D, m.who), business: L.business } } : {}) });
  });
  return out;
}
function ohvTicket(L: OhvLook, st: OhvState, t: OhTicket): string {
  const D = st.D, { t: w, esc } = L, mine = t.helper === st.me && ohvOpen(t), kind = D.kinds.find((k) => k.id === t.kind)?.name ?? "", team = D.teams.find((m) => m.id === t.team)?.name ?? "", notes = t.messages.filter((m) => m.from === "note"), ready = D.ready.filter((a) => a.approved);
  const tools = !mine ? "" : `<section class="sup-card">${ready.length ? ohvPick(L, "ohvReady", "useready", "sow_l_ready_answers", "", ohvSorted(L, ready.map((a) => ({ value: a.id, label: a.title })))) : ""}
    <div class="sup-btns">${ohvBtn(L, "ohv:wait", "sud_wait", "", t.answered === null || t.step !== "with_helper" ? ` disabled data-why="${esc(w("sud_answer_first"))}"` : "")}${ohvBtn(L, "ohv:solve", "sud_solve", "sup-primary", t.answered === null ? ` disabled data-why="${esc(w("sud_answer_first"))}"` : "")}${t.kept ? "" : ohvBtn(L, "ohv:tool:pass", t.passed ? "sud_lead" : "sul_pass", "", ` aria-expanded="${st.tool === "pass"}"`)}${spHas(D.tier, "side_tasks") && D.teams.length > 1 ? ohvBtn(L, "ohv:tool:ask", "sud_side", "", ` aria-expanded="${st.tool === "ask"}"`) : ""}</div>
    ${st.tool === "" ? "" : `${st.tool === "pass" && t.passed ? "" : ohvPick(L, "ohvTo", "to", "sul_to", st.to, ohvTeams(L, D, t.team))}${ohvBox(L, "ohvWhy", "why", st.tool === "pass" ? "sul_reason" : "sud_side_text", st.why, w(st.tool === "pass" ? "sul_note_hint" : "sud_side_hint"))}<div class="sup-btns">${ohvBtn(L, `ohv:${st.tool}`, st.tool === "ask" ? "sud_side" : t.passed ? "sud_lead" : "sul_pass", "sup-primary")}</div>`}</section>`;
  const asks = t.asks.length ? `<section class="sup-card"><h2>${esc(w("sud_side"))}</h2>${t.asks.map((a) => `<p><strong dir="auto">${esc(D.teams.find((m) => m.id === a.team)?.name ?? "")}</strong> <span dir="auto">${esc(a.text)}</span></p>${a.answer ? `<p dir="auto">${esc(a.answer)}</p>` : ""}`).join("")}</section>` : "";
  return `<div class="sup-btns">${ohvBtn(L, "ohv:back", "back")}</div><section class="sup-card"><h2 dir="auto">${esc(t.name)}${kind ? ` · ${esc(kind)}` : ""}</h2><p class="sup-ref" data-names="off">${esc(t.ref)}</p><p class="ohv-marks">${ohvMark(L, D, t, st.now)}</p><p dir="auto">${esc(team)}${t.helper ? ` · ${esc(ohvName(D, t.helper))}` : ""}</p>${t.stars !== null ? `<p>${esc(w("ohv_rated", { n: L.num(t.stars) }))}</p>` : ""}</section>
    <section class="sup-card ohv-talk">${threadHtml(L.reg, L.chat, { id: t.id, kind: "customer_business", title: t.name, side: "internal", msgs: ohvTalk(L, st, t), online: st.online, teamView: true, draft: st.draft, draftHint: w("sud_hint_answer"), warning: st.warn, readerShowsSeen: true, act: "ch", ...(st.details ? { details: st.details } : {}), ...(mine ? {} : { muted: w(t.step === "waiting" ? "sud_waiting" : t.helper === st.me ? "sup_s_resolved" : "sup_s_with") }) })}</section>${tools}${asks}
    <section class="sup-card"><h2>${esc(w("sud_note"))}</h2>${notes.map((m) => `<p dir="auto"><strong>${esc(ohvName(D, m.who))}</strong> ${esc(m.text)}</p>`).join("")}${ohvBox(L, "ohvNote", "note", "sud_note_only", st.note, w("sud_note_hint"))}<div class="sup-btns">${ohvBtn(L, "ohv:note", "sud_add_note")}</div></section>`;
}

// ---- setting up --------------------------------------------------------------------------------------------------------------
const OHV_PARTS: Readonly<Record<OhvPart, { label: string; limit?: SpLimit }>> = { people: { label: "sow_l_helpers", limit: "helpers" }, teams: { label: "sow_l_teams", limit: "teams" }, hours: { label: "ohv_hours", limit: "calendars" }, kinds: { label: "ohv_kinds" }, ready: { label: "sow_l_ready_answers", limit: "ready_answers" }, articles: { label: "sow_l_articles", limit: "articles" }, rules: { label: "ohv_rules", limit: "rules" } };
const OHV_ROLE: Readonly<Record<OhRole, string>> = { owner: "ohv_owner", lead: "ohv_lead", helper: "ohv_helper" };
const OHV_WHEN: Readonly<Record<OhWhen, string>> = { opened: "ohv_w_opened", late: "ohv_w_late", solved: "ohv_w_solved" };
const OHV_THEN: Readonly<Record<OhThen, string>> = { team: "ohv_t_team", urgent: "ohv_t_urgent", ready_answer: "ohv_t_ready", tell_lead: "ohv_t_lead" };
const OHV_TIMES = [30, 60, 120, 240, 480, 960, 1440, 2880, 4320];
const ohvTime = (L: OhvLook, min: number): string => new Intl.NumberFormat(L.lang, min < 60 ? { style: "unit", unit: "minute", unitDisplay: "long" } : { style: "unit", unit: "hour", unitDisplay: "long" }).format(min < 60 ? min : min / 60);
const ohvDay = (L: OhvLook, d: number): string => new Intl.DateTimeFormat(L.lang, { weekday: "short", timeZone: "UTC" }).format(Date.UTC(2024, 0, d));      // 1 January 2024 was a Monday
const ohvClock = (L: OhvLook, m: number): string => (m === 1440 ? L.chat.clock(1439) : L.chat.clock(m));
const ohvTimeOpts = (L: OhvLook): Opt[] => OHV_TIMES.map((m) => ({ value: String(m), label: ohvTime(L, m) }));
const ohvWords = (s: string): string[] => s.split(/[,،、，;፣\n]/).map((x) => x.trim()).filter(Boolean);
function ohvRows(L: OhvLook, st: OhvState): { title: string; about: string; act?: string }[] {
  const D = st.D, { t: w } = L, own = (r: Record<string, string>): string => r[L.lang] ?? Object.values(r)[0] ?? "", team = (id: string): string => D.teams.find((m) => m.id === id)?.name ?? "";
  switch (st.part) {
    case "people": return D.people.map((p) => ({ title: p.name, about: `${w(OHV_ROLE[p.role])} · ${p.teams.map(team).join(", ")} · ${w(p.online ? "sul_on" : "sul_off")}` }));
    case "teams": return D.teams.map((m) => ({ title: m.name, about: `${w("ohv_answer_in")}: ${ohvTime(L, m.answer)} · ${w("ohv_solve_in")}: ${ohvTime(L, m.solve)}` }));
    case "hours": return D.hours.map((h) => ({ title: h.name, about: `${h.cal.days.map((d) => ohvDay(L, d)).join(", ")} · ${ohvClock(L, h.cal.open)} – ${ohvClock(L, h.cal.close)}` }));
    case "kinds": return D.kinds.map((k) => ({ title: k.name, about: `${team(k.team)}${k.words.length ? ` · ${k.words.join(", ")}` : ""}` }));
    case "ready": return D.ready.map((a) => ({ title: a.title, about: own(a.text) }));
    case "articles": return D.articles.map((a) => ({ title: own(a.title), about: w(a.live ? "ohv_live" : "ohv_hidden"), act: ohvBtn(L, `ohv:show:${a.id}`, a.live ? "ohv_hide" : "ohv_show") }));
    default: return D.rules.map((r) => ({ title: w(OHV_THEN[r.then]) + (r.then === "team" ? `: ${team(r.value)}` : ""), about: `${w(OHV_WHEN[r.when])}${r.words.length ? ` · ${r.words.join(", ")}` : ""}`, act: ohvBtn(L, `ohv:rule:${r.id}`, r.on ? "ohv_on" : "ohv_off", "", ` aria-pressed="${r.on}"`) }));
  }
}
function ohvForm(L: OhvLook, st: OhvState): string {
  const D = st.D, f = st.f, v = (k: string): string => f[k] ?? "", { t: w } = L, name = (hint: string): string => ohvBox(L, "ohvName", "name", "ohv_name", v("name"), hint), teams = ohvPick(L, "ohvTeam", "team", "ohv_team", v("team"), ohvTeams(L, D));
  const half: Opt[] = Array.from({ length: 49 }, (_, i) => ({ value: String(i * 30), label: ohvClock(L, i * 30) }));
  const names = new Intl.DisplayNames([L.lang], { type: "language", fallback: "code" }), langs = ohvSorted(L, SUPPORT_LANGS.map((x) => ({ value: x, label: names.of(x) ?? x })));
  const body = st.part === "people" ? `${name("Ben")}${ohvPick(L, "ohvRole", "role", "ohv_role", v("role") || "helper", (["helper", "lead", "owner"] as const).map((r) => ({ value: r, label: w(OHV_ROLE[r]) })), false)}${teams}${ohvPick(L, "ohvLang", "lang", "sud_lang", v("lang") || L.lang.split("-")[0]!, langs, false)}`
    : st.part === "teams" ? `${name(w("sud_t_orders"))}${ohvPick(L, "ohvHours", "hours", "ohv_hours", v("hours") || D.hours[0]!.id, ohvSorted(L, D.hours.map((h) => ({ value: h.id, label: h.name }))), false)}${ohvPick(L, "ohvAnswer", "answer", "ohv_answer_in", v("answer") || "240", ohvTimeOpts(L), false)}${ohvPick(L, "ohvSolve", "solve", "ohv_solve_in", v("solve") || "1440", ohvTimeOpts(L), false)}`
    : st.part === "hours" ? `${name(w("ohv_hours"))}<fieldset class="sow-set"><legend>${L.esc(w("ohv_days"))}</legend><div class="ohv-days">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<button type="button" class="ohv-day" data-act="ohv:day:${d}" aria-pressed="${st.days.includes(d)}">${L.esc(ohvDay(L, d))}</button>`).join("")}</div></fieldset>${ohvPick(L, "ohvFrom", "from", "ohv_from", v("from") || "540", half.slice(0, 48), false)}${ohvPick(L, "ohvTill", "till", "ohv_till", v("till") || "1080", half.slice(1), false)}${ohvBox(L, "ohvClosed", "closed", "ohv_closed", v("closed"), "2027-12-25, 2028-01-01")}`
    : st.part === "kinds" ? `${name(w("sup_is_delivery_late"))}${teams}${ohvBox(L, "ohvWords", "words", "ohv_words", v("words"), w("ohv_words_hint"), true)}`
    : st.part === "ready" || st.part === "articles" ? `${ohvBox(L, "ohvName", "name", "ohv_title", v("name"), w(st.part === "ready" ? "sup_is_delivery_late" : "sup_is_order_wrong"))}${ohvBox(L, "ohvText", "text", "ohv_text", v("text"), w(st.part === "ready" ? "ohv_ready_hint" : "ohv_article_hint"), true)}`
    : `${ohvPick(L, "ohvWhen", "when", "ohv_when", v("when") || "opened", (Object.keys(OHV_WHEN) as OhWhen[]).map((x) => ({ value: x, label: w(OHV_WHEN[x]) })), false)}${ohvBox(L, "ohvWords", "words", "ohv_if_words", v("words"), w("ohv_words_hint"), true)}${v("words").trim() ? `<p>${L.esc(((r) => w("ohv_try", { n: L.num(r.met), all: L.num(r.of) }))(D.tryRule(ohvWords(v("words")))))}</p>` : ""}${ohvPick(L, "ohvThen", "then", "ohv_then", v("then") || "tell_lead", (Object.keys(OHV_THEN) as OhThen[]).filter((x) => (v("when") || "opened") === "opened" || x === "tell_lead" || x === "ready_answer").map((x) => ({ value: x, label: w(OHV_THEN[x]) })), false)}${v("then") === "team" ? teams : ""}${v("then") === "ready_answer" ? ohvPick(L, "ohvReadyIs", "ready", "sow_l_ready_answers", v("ready"), ohvSorted(L, D.ready.map((a) => ({ value: a.id, label: a.title })))) : ""}`;
  return `<section class="sup-card">${body}<div class="sup-btns">${ohvBtn(L, "ohv:save", "ohv_add", "sup-primary")}${ohvBtn(L, "ohv:cancel", "sul_stay")}</div></section>`;
}
/** Languages a helper can be marked as speaking: those of the page itself, without written forms. */
const SUPPORT_LANGS = ["en", "fr", "es", "pt", "de", "it", "ar", "sw", "rw", "am", "ha", "yo", "zu", "hi", "ur", "bn", "zh", "ja", "ko", "tr", "ru", "uk", "pl", "nl"] as const;
function ohvSetup(L: OhvLook, st: OhvState): string {
  const D = st.D, P = OHV_PARTS[st.part], max = P.limit ? spLimit(D.tier, P.limit) : null, rows = ohvRows(L, st);
  const count = `${L.num(rows.length)}${max === null ? "" : ` / ${L.num(max)}`}`;
  return `${ohvPick(L, "ohvPart", "part", "ohv_setup", st.part, ohvSorted(L, (Object.keys(OHV_PARTS) as OhvPart[]).map((x) => ({ value: x, label: L.t(OHV_PARTS[x].label) }))), false)}
    <section class="sup-sec"><h2>${L.esc(L.t(P.label))} <span>${L.esc(count)}</span></h2>${rows.length ? `<ul class="sup-list" data-order="fixed" data-why="${st.part === "rules" ? "steps" : "numbered"}">${rows.map((r) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${L.esc(r.title)}</span><span dir="auto">${L.esc(r.about)}</span>${r.act ? `<div class="sup-btns">${r.act}</div>` : ""}</li>`).join("")}</ul>` : `<p>${L.esc(L.t("sud_none"))}</p>`}
    ${st.adding ? "" : `<div class="sup-btns">${ohvBtn(L, "ohv:add", "ohv_add", "sup-primary")}</div>`}</section>${st.adding ? ohvForm(L, st) : ""}`;
}

// ---- the report --------------------------------------------------------------------------------------------------------------
const ohvPeriods = (st: OhvState): number[] => { const d = SUPPORT_PLANS.desk.report_days[st.D.tier]; return [7, 30, 365].filter((n) => d === null || n <= d); };
const ohvReportOf = (st: OhvState): OhReport | OhRes => st.D.report(st.me, st.now - st.last * 1440, st.now + 1);
function ohvFigures(L: OhvLook, st: OhvState, r: OhReport): { label: string; value: string }[] {
  const of = (n: number, all: number): string => (all ? new Intl.NumberFormat(L.lang, { style: "percent" }).format(n / all) : "–"), people = r.solved - r.byAssistant;
  return [{ label: L.t("ohv_work"), value: L.num(r.tickets) }, { label: L.t("sup_s_resolved"), value: L.num(r.solved) }, { label: L.t("ohv_by_assistant"), value: L.num(r.byAssistant) }, { label: L.t("sud_first_person"), value: of(r.firstPerson, people) }, { label: L.t("ohv_in_time"), value: of(r.inTime, r.answeredCount) }, { label: L.t("sup_again"), value: L.num(r.again) },
    { label: L.t("ohv_stars"), value: r.stars.count ? new Intl.NumberFormat(L.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(r.stars.sum / r.stars.count) : "–" }, ...r.kinds.map((k) => ({ label: st.D.kinds.find((x) => x.id === k.id)?.name ?? L.t("sud_t_general"), value: L.num(k.n) }))];
}
const ohvAbout = (L: OhvLook, st: OhvState): string => L.t("ohv_period", { from: L.when(st.now - st.last * 1440), to: L.when(st.now) });
function ohvReport(L: OhvLook, st: OhvState): string {
  const r = ohvReportOf(st); if ("ok" in r) return `<p>${L.esc(L.t("sud_none"))}</p>`;
  return `${ohvPick(L, "ohvLast", "last", "ohv_report", String(st.last), ohvPeriods(st).map((n) => ({ value: String(n), label: L.t("ohv_last", { n: L.num(n) }) })), false)}<section class="sup-card"><p>${L.esc(ohvAbout(L, st))}</p><dl class="sow-rows">${ohvFigures(L, st, r).map((x) => `<div class="sow-row"><dt dir="auto">${L.esc(x.label)}</dt><dd>${L.esc(x.value)}</dd></div>`).join("")}</dl>${outputsHtml(L.t, L.esc, "ohvout", "")}</section>
    ${st.D.may(st.me, "take_data") ? `<section class="sup-card"><h2>${L.esc(L.t("ohv_take"))}</h2><p>${L.esc(L.t("ohv_take_rule"))}</p><div class="sup-btns">${ohvBtn(L, "ohv:take", "ohv_take")}</div></section>` : ""}`;
}
export function ohvDoc(L: OhvLook, st: OhvState): OutDoc | null {
  const r = ohvReportOf(st); if ("ok" in r) return null; const title = `${L.business} · ${L.t("ohv_report")}`;
  return { title, about: [ohvAbout(L, st)], sections: [{ heading: L.t("ohv_report"), table: { head: [L.t("ohv_report"), ""], rows: ohvFigures(L, st, r).map((x) => [x.label, x.value]), num: [1] } }], lang: L.lang, dir: L.dir, file: title };
}

/** One of the desk's pages; the host draws the tabs. */
export function ownDeskHtml(L: OhvLook, st: OhvState, tab: "work" | "setup" | "report"): string {
  const t = st.open ? st.D.sees(st.me, st.open) : null;
  return `${st.msg ? noticeHtml(L.t, st.msg) : ""}${tab === "setup" ? ohvSetup(L, st) : tab === "report" ? ohvReport(L, st) : t ? ohvTicket(L, st, t) : ohvList(L, st)}`;
}
/** Which of the desk's pages this person has: a helper only answers. */
export const ownDeskTabs = (st: OhvState): ("work" | "setup" | "report")[] => ["work", ...(st.D.may(st.me, "set_up") ? ["setup" as const] : []), ...(st.D.may(st.me, "reports") ? ["report" as const] : [])];

function ohvSaid(t: OhvT, r: OhRes, field: { label: string; focus: string }, done = "sow_saved"): Notice {
  if (r.ok) return { level: "success", text: t(done) };
  const need = (key: string, label = field.label, focus = field.focus): Notice => ({ level: "error", text: t(key), fix: { label: t(label), focus } }), W: Partial<Record<OhWhy, Notice>> = {
    limit: { level: "info", text: t("ohv_full", { n: r.limit ?? 0 }), fix: { label: t("ohv_see_plan"), act: "sow:tab:plan" } }, same: need("ohv_same"), hours: need("ohv_e_hours"), answered_since: { level: "warning", text: t("ohv_since"), fix: { label: t("ohv_read"), act: "ohv:read" } }, no_reason: need("sud_write_why", "sul_reason", "ohvWhy") };
  return W[r.why!] ?? need(r.why === "not_found" ? "sul_choose" : "sud_empty");
}
/** One press. True: draw again. */
export function ownDeskAct(L: OhvLook, st: OhvState, act: string): boolean {
  const D = st.D, { t } = L; let m = /^ohvout:(print|pdf|docx|xlsx|csv)$/.exec(act); if (m) { const d = ohvDoc(L, st); if (d) deliverOutput(d, m[1] as OutputKind); return false; }
  m = /^ohv:([a-z]+)(?::(.+))?$/.exec(act); if (!m) return false; const what = m[1]!, a = m[2] ?? "", say = (r: OhRes, f = { label: "sul_to", focus: "ohvTo" }, done?: string): boolean => { st.msg = ohvSaid(t, r, f, done); return true; };
  st.msg = null; const T = st.open ? D.find(st.open) : undefined;
  if (what === "open") { st.open = a; st.draft = ""; st.tool = ""; st.note = ""; st.warn = []; st.details = ""; st.read = D.find(a)?.messages.length ?? 0; return true; }
  if (what === "back") { st.open = ""; return true; }
  if (what === "read") { st.read = T?.messages.length ?? 0; return true; }
  if (what === "here") { D.setOnline(st.me, a === "1", st.now); if (a === "1") D.assign(st.now); return true; }
  if (what === "next") { const r = D.take(st.me, st.now); return r.ok ? ownDeskAct(L, st, `ohv:open:${r.id}`) : true; }
  if (what === "tool") { st.tool = st.tool === a ? "" : a as OhvState["tool"]; st.to = ""; st.why = ""; return true; }
  if (what === "wait") { const r = D.waitFor(st.me, st.open, st.now); return say(r); }
  if (what === "solve") { const r = D.solve(st.me, st.open, st.now); if (!r.ok) return say(r); st.open = ""; return say(r, undefined, "sud_ok_solved"); }
  if (what === "pass" || what === "ask") { const r = what === "pass" ? D.pass(st.me, st.open, st.to, st.why, st.now) : D.ask(st.me, st.open, st.to, st.why, st.now); if (r.ok) { st.tool = ""; st.why = ""; if (what === "pass") { D.assign(st.now); st.open = ""; } } return say(r, r.why === "empty" ? { label: "sud_side_text", focus: "ohvWhy" } : undefined, what === "pass" ? "sul_moves" : "sud_side_ok"); }
  if (what === "note") { const r = D.note(st.me, st.open, st.note, st.now); if (r.ok) { st.note = ""; st.read = T?.messages.length ?? 0; } return say(r, { label: "sud_note", focus: "ohvNote" }, "sud_ok_note"); }
  if (what === "add") { st.adding = true; st.f = {}; return true; }
  if (what === "cancel") { st.adding = false; return true; }
  if (what === "day") { const d = Number(a); st.days = st.days.includes(d) ? st.days.filter((x) => x !== d) : [...st.days, d].sort(); return true; }
  if (what === "show") { const x = D.articles.find((y) => y.id === a); if (x) D.showArticle(st.me, a, !x.live, st.now); return true; }
  if (what === "rule") { const x = D.rules.find((y) => y.id === a); if (x) D.switchRule(st.me, a, !x.on, st.now); return true; }
  if (what === "take") { const all = D.takeData(st.me, st.now); if (all) ohvFile(`${L.business}.json`, JSON.stringify(all, null, 1)); return true; }
  if (what === "save") return ohvSave(L, st);
  return false;
}
function ohvSave(L: OhvLook, st: OhvState): boolean {
  const D = st.D, f = st.f, v = (k: string): string => (f[k] ?? "").trim(), at = st.now, by = st.me; let field = { label: "ohv_name", focus: "ohvName" }, r: OhRes;
  if (st.part === "people") { r = D.addPerson(by, { id: `p${D.people.length + 1}-${at}`, name: v("name"), role: (v("role") || "helper") as OhRole, teams: v("team") ? [v("team")] : D.teams.length === 1 ? [D.teams[0]!.id] : [], langs: [v("lang") || L.lang.split("-")[0]!] }, at); if (r.why === "empty" && v("name")) field = { label: "ohv_team", focus: "ohvTeam" }; }
  else if (st.part === "teams") { const answer = Number(v("answer") || 240), solve = Number(v("solve") || 1440); r = solve < answer ? { ok: false, why: "hours" } : D.addTeam(by, { name: v("name"), hours: v("hours") || D.hours[0]!.id, answer, solve }, at); if (r.why === "hours") { st.msg = { level: "error", text: L.t("ohv_e_times"), fix: { label: L.t("ohv_solve_in"), focus: "ohvSolve" } }; return true; } }
  else if (st.part === "hours") { r = D.addHours(by, v("name"), { offset: D.hours[0]!.cal.offset, days: st.days, open: Number(v("from") || 540), close: Number(v("till") || 1080), holidays: ohvWords(v("closed")) }, at); if (r.why === "hours") field = ohvWords(v("closed")).every(ohDate) ? { label: "ohv_till", focus: "ohvTill" } : { label: "ohv_closed", focus: "ohvClosed" }; }
  else if (st.part === "kinds") { r = D.addKind(by, { name: v("name"), team: v("team") || (D.teams.length === 1 ? D.teams[0]!.id : ""), words: ohvWords(v("words")) }, at); if (r.why === "not_found") field = { label: "ohv_team", focus: "ohvTeam" }; }
  else if (st.part === "ready" || st.part === "articles") { const text = { [L.lang]: v("text") }; r = st.part === "ready" ? D.addReady(by, { title: v("name"), text }, at) : D.addArticle(by, { title: { [L.lang]: v("name") }, text, live: false }, at); if (r.why === "empty") field = v("name") ? { label: "ohv_text", focus: "ohvText" } : { label: "ohv_title", focus: "ohvName" }; }
  else { const then = (v("then") || "tell_lead") as OhThen; r = D.addRule(by, { when: (v("when") || "opened") as OhWhen, words: ohvWords(v("words")), then, value: then === "team" ? v("team") : then === "ready_answer" ? v("ready") : "" }, at); field = then === "ready_answer" ? { label: "sow_l_ready_answers", focus: "ohvReadyIs" } : { label: "ohv_team", focus: "ohvTeam" }; }
  if (r.ok) { st.adding = false; st.f = {}; } st.msg = ohvSaid(L.t, r, field); if (r.why === "not_found") st.msg = { level: "error", text: L.t("sud_pick"), fix: { label: L.t(field.label), focus: field.focus } }; return true;
}
/** Typing and choosing; "chosen" draws again. */
export function ownDeskInput(L: OhvLook, st: OhvState, box: string, value: string): "typed" | "chosen" | "" {
  const [area, k = ""] = box.split(":"); if (area !== "ohv") return "";
  if (k === "note") { st.note = value; return "typed"; } if (k === "why") { st.why = value; return "typed"; } if (k === "to") { st.to = value; return "chosen"; }
  if (k === "part") { st.part = value as OhvPart; st.adding = false; st.f = {}; st.msg = null; return "chosen"; } if (k === "last") { st.last = Number(value); return "chosen"; }
  if (k === "useready") { const x = st.D.readyFor(value, st.open); if (x) st.draft = x; return "chosen"; }
  st.f[k] = value; return ["name", "words", "text", "closed"].includes(k) ? "typed" : "chosen";
}
/** Sends the answer in the box; card numbers and codes were hidden before. True: it was kept. */
export function ownDeskSay(L: OhvLook, st: OhvState, text: string): boolean {
  const r = st.D.say(st.me, st.open, text, st.now, st.read); if (r.ok) { st.draft = ""; st.warn = []; st.read = st.D.find(st.open)!.messages.length; st.msg = null; } else st.msg = ohvSaid(L.t, r, { label: "ch_write", focus: "chIn" }); return r.ok;
}
function ohvFile(name: string, text: string): void { const u = URL.createObjectURL(new Blob([text], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
