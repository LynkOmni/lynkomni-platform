/** Passing on, the end of a shift and the team lead's board on LynkOmni's support desk (master blueprint 74; build section 12), drawn only
 *  here from ts/src/supportlive.ts: what a colleague offers you, passing a request on with a reason and a note, a shift that ends with a
 *  note for each request, and, for a lead, who waits, what is at risk, each person's load and limit, training, what was passed on and an
 *  estimate of the people needed. Words: prefix sul_ and sud_d_ (the teams). Acts are sud:<what>:<id>. */
import { SQ_WORD } from "./supportquick.js";
import { alertNoteHtml } from "./alertcard.js";
import { supCountsHtml } from "./supportmark.js";
import { SUPPORT_RULES } from "./support.generated.js";
import type { LiveSupport, SuCase, SuTopic } from "./supportlive.js";
import { supTeam } from "./supporttalk.js";
import type { SudLook, SudState } from "./supportdesk.js";
import { mayPractise, teamCareHtml } from "./supportteam.js";
import { ticketLeadHtml } from "./ticketboard.js";
import { noticeHtml } from "./errorbox.js";
import type { SupportAutomations } from "./supportauto.js";
import { moreLeadHtml } from "./supportmore.js";
import type { Notice } from "./errorbox.js";

const SUL_REASON: Readonly<Record<string, string>> = { outside_desk: "sul_r_outside_desk", needs_skill: "sul_r_needs_skill", needs_rights: "sul_r_needs_rights", higher_help: "sul_r_higher_help", other_team: "sul_r_other_team", not_solved: "sul_r_not_solved", shift_end: "sul_r_shift_end" };
const sulBtn = (L: SudLook, act: string, key: string, cls = ""): string => `<button type="button" class="btn${cls ? ` ${cls}` : ""}" data-act="${L.esc(act)}">${L.esc(L.t(key))}</button>`;
const sulPick = (L: SudLook, id: string, box: string, label: string, now: string, rows: (readonly [string, string])[]): string =>
  `<label class="field" for="${id}"><span>${L.esc(L.t(label))}</span><select id="${id}" data-in="${L.esc(box)}">${rows.map(([v, w]) => `<option value="${L.esc(v)}"${v === now ? " selected" : ""}>${L.esc(w)}</option>`).join("")}</select></label>`;
const sulBox = (L: SudLook, id: string, box: string, label: string, value: string): string =>
  `<label class="field" for="${id}"><span>${L.esc(label)}</span><input id="${id}" data-in="${L.esc(box)}" value="${L.esc(value)}" placeholder="${L.esc(L.t("sul_note_hint"))}" autocomplete="off"></label>`;
const sulLead = (H: LiveSupport, me: string): boolean => !!H.helpers.find((h) => h.id === me)?.lead;

/** What colleagues offer the person signed in; nothing: nothing drawn. */
export function supportOffersHtml(H: LiveSupport, L: SudLook, st: SudState): string {
  const { t, esc } = L, rows = H.offeredTo(st.me, st.now); if (rows.length === 0) return "";
  return `<section class="sul-offers"><h2>${esc(t("sul_offered"))} <span class="sud-n">${rows.length}</span></h2>${rows.map((c) => `<article class="sud-block"><h3>${esc(L.name(c.account))}</h3><p>${esc(c.text)}</p>
    <p><strong>${esc(t("sul_from", { name: L.name(c.pass!.from) }))}</strong> · ${esc(t(SUL_REASON[c.pass!.reason]!))}</p><p class="sud-noted">${esc(c.pass!.note)}</p>
    <div class="sud-acts">${sulBtn(L, `sud:accept:${c.id}`, "sul_accept")}${sulBtn(L, `sud:decline:${c.id}`, "sul_decline", "ghost")}</div></article>`).join("")}</section>`;
}
/** Passing the open request on: closed until asked for; while it is offered, who it waits for and until when. */
export function supportPassHtml(H: LiveSupport, L: SudLook, st: SudState, c: SuCase): string {
  const { t, esc } = L, P = st.pass;
  if (c.pass) return `<article class="sud-block"><h3>${esc(t("sul_pass"))}</h3><p>${esc(t("sul_wait", { name: c.pass.to ? L.name(c.pass.to) : supTeam(t, c.pass.desk), time: L.when(c.pass.until) }))}</p>${sulBtn(L, `sud:decline:${c.id}`, "sul_take", "ghost")}</article>`;
  if (!P.open) return `<div class="sud-acts">${sulBtn(L, "sud:passing", "sul_pass", "ghost")}</div>`;
  // right person, first time: the helper says what it is really about and the system names the team; after one pass only the team lead takes it
  if (c.kept || H.passes(c) >= SUPPORT_RULES.routing.passes) return `<article class="sud-block"><h3>${esc(t("sud_lead"))}</h3>${sulBox(L, "sulNote", "sud:pnote", t("sul_note"), P.note)}<div class="sud-acts">${sulBtn(L, "sud:tolead", "sud_lead")}${sulBtn(L, "sud:passing", "sul_stay", "ghost")}</div></article>`;
  const to = H.passTo(c.id), about = to.desks.length ? SUPPORT_RULES.topics.filter((x) => x !== c.topic && x !== "complaint" && (SUPPORT_RULES.fast_topics as readonly string[]).includes(x) === c.fast) : [], who: (readonly [string, string])[] = [["", t("sul_choose")], ...to.helpers.map((h) => [`h.${h}`, L.name(h)] as const), ...about.map((d) => [`t.${d}`, `${t("sud_about")} ${t(`sud_t_${d}`)}`] as const).sort((a, b) => a[1].localeCompare(b[1], L.lang))];
  return `<article class="sud-block"><h3>${esc(t("sul_pass"))}</h3><div class="sul-form">${sulPick(L, "sulTo", "sud:to", "sul_to", P.to, who)}${sulPick(L, "sulWhy", "sud:reason", "sul_reason", P.reason, [["", t("sul_choose_reason")], ...SUPPORT_RULES.desk_team.pass_reasons.map((x) => [x, t(SUL_REASON[x]!)] as const)])}</div>
    ${sulBox(L, "sulNote", "sud:pnote", t("sul_note"), P.note)}<div class="sud-acts">${sulBtn(L, "sud:offer", "sul_offer")}${sulBtn(L, "sud:passing", "sul_stay", "ghost")}</div></article>`;
}
/** Ending a shift: a note for each open request, then a colleague has them. */
export function supportShiftHtml(H: LiveSupport, L: SudLook, st: SudState): string {
  const { t, esc } = L, mine = H.cases.filter((c) => c.helper === st.me && (c.step === "assigned" || c.step === "waiting_for_person"));
  return `<section class="sud-block sul-shift"><h3>${esc(t("sul_shift"))}</h3>${mine.length ? `<p>${esc(t("sul_shift_rule"))}</p>${mine.map((c) => sulBox(L, `sulShift_${c.id}`, `sud:shift:${c.id}`, `${L.name(c.account)}: ${c.text}`, st.shift?.[c.id] ?? "")).join("")}` : ""}<div class="sud-acts">${sulBtn(L, "sud:shiftgo", "sul_shift_go")}${sulBtn(L, "sud:shift", "sul_stay", "ghost")}</div></section>`;
}
/** The two views of a lead, and End my shift for everyone. */
export function supportBarHtml(H: LiveSupport, L: SudLook, st: SudState): string {
  const { t, esc } = L, tab = (on: boolean, act: string, key: string): string => `<button type="button" class="btn ghost sul-tab" data-act="${act}" aria-current="${on}">${esc(t(key))}</button>`;
  return `<div class="sud-acts sul-bar">${sulLead(H, st.me) ? `${tab(!st.board && !st.board2.on, "sud:mine", "sul_mine")}${tab(st.board, "sud:board", "sul_board")}` : tab(!st.board2.on && !st.care.practice, "sud:mine", "sul_mine")}${tab(!st.board && st.board2.on, "sud:tickets", "sud_board")}${mayPractise(H, st) ? tab(st.care.practice, "stc:practice", "sud_pr") : ""}${st.shift ? "" : sulBtn(L, "sud:shift", "sul_shift", "ghost")}</div>`;
}
export function supportBoardHtml(H: LiveSupport, A: SupportAutomations, L: SudLook, st: SudState): string {
  const { t, esc } = L, B = H.board(st.me, st.now); if (!B) return "";
  const risky = [...new Set([...B.missed, ...B.atRisk, ...B.noOwner])].map((id) => H.find(id)!), max = SUPPORT_RULES.assignment.max_open, F = H.forecast(st.me, Math.floor(st.now / 1440) * 1440), top = Math.max(1, ...(F ?? []).map((x) => x.people));
  const talks = H.cases.filter((c) => c.desk === H.helpers.find((h) => h.id === st.me)!.desk && c.helper && c.helper !== st.me && (c.step === "assigned" || c.step === "waiting_for_person"));
  return `${B.noOwner.length ? alertNoteHtml(t, { word: "overdue", text: t("sul_alarm", { n: B.noOwner.length }), how: t("sul_alarm_how") }) : ""}<div class="sul-cards">
    <section class="sud-block"><h3>${esc(t("sud_waiting"))}</h3><p class="sul-big">${B.waiting}</p><p>${esc(t("sul_longest", { n: B.longest }))}</p><p>${supCountsHtml(t, esc, B.atRisk.length, B.missed.length)}</p>
      ${risky.length ? `<ul class="sud-log sul-rows">${risky.map((c) => `<li><span>${esc(L.name(c.account))}</span><span>${esc(c.text)}</span></li>`).join("")}</ul>` : ""}</section>
    <section class="sud-block"><h3>${esc(t("sul_people"))}</h3>${B.helpers.map((h) => `<div class="sud-other"><p><strong>${esc(L.name(h.id))}</strong> · ${esc(t(h.away ? SQ_WORD[h.away]! : h.online ? "sul_on" : "sul_off"))}</p><p>${esc(t("sul_open", { open: h.open, limit: h.limit }))} · ${esc(t("sul_hard", { n: h.hard }))}</p>
      ${h.id === st.me ? "" : `<div class="sul-form">${sulPick(L, `sulLimit_${h.id}`, `sud:limit:${h.id}`, "sul_limit", String(h.limit), Array.from({ length: max }, (_, i) => [String(i + 1), String(i + 1)] as const))}<button type="button" class="btn ghost" aria-pressed="${h.learner}" data-act="sud:learner:${esc(h.id)}">${esc(t("sul_train"))}</button></div>`}</div>`).join("")}</section>
    ${talks.length ? `<section class="sud-block"><h3>${esc(t("sul_talks"))}</h3>${talks.map((c) => `<div class="sud-other"><p><strong>${esc(L.name(c.account))}</strong> · ${esc(L.name(c.helper!))}</p><p>${esc(c.text)}</p>${c.with.includes(st.me) ? `<p class="sud-only">${esc(t("sul_in"))}</p>` : sulBtn(L, `sud:joinin:${c.id}`, "sul_join", "ghost")}</div>`).join("")}</section>` : ""}
    ${ticketLeadHtml(H, L, st)}${moreLeadHtml(H, A, L, st)}${teamCareHtml(H, L, st)}
    <section class="sud-block"><h3>${esc(t("sul_forecast"))}</h3>${F ? `<p class="sud-only">${esc(t("sul_fc_note"))}</p><ul class="sul-bars" data-order="fixed" data-why="time_size">${F.map((x) => `<li><span>${esc(L.chat.clock(x.hour * 60))}</span><span class="sud-track" aria-hidden="true"><i class="sud-fill" style="inline-size:${Math.floor((x.people * 100) / top)}%"></i></span><strong>${x.people}</strong></li>`).join("")}</ul>` : `<p>${esc(t("sul_fc_few"))}</p>`}</section>
    ${B.moves.length ? `<section class="sud-block"><h3>${esc(t("sul_moves"))}</h3><ul class="sud-log">${B.moves.map((m) => `<li><span>${esc(L.when(m.at))}</span><span>${esc(t("sul_move", { from: L.name(m.from), to: L.name(m.to) }))}. ${esc(t(SUL_REASON[m.reason] ?? "sul_r_other_team"))}${m.note ? `: ${esc(m.note)}` : ""}</span></li>`).join("")}</ul></section>` : ""}</div>`;
}
const SUL_ACTS = ["passing", "offer", "accept", "decline", "shift", "shiftgo", "board", "mine", "joinin", "learner", "tolead"];
/** One press of these parts. True: draw again. */
export function supportLeadAct(H: LiveSupport, st: SudState, t: SudLook["t"], act: string): boolean {
  const [area, what = "", a = ""] = act.split(":"); if (area !== "sud" || !SUL_ACTS.includes(what)) return false;
  const ok = (key: string): Notice => ({ level: "success", text: t(key) }), miss = (key: string, label: string, focus: string): Notice => ({ level: "error", text: t(key), fix: { label: t(label), focus } });
  st.msg = null;
  if (what === "passing") { st.pass = { open: !st.pass.open, to: "", reason: "", note: "" }; return true; }
  if (what === "shift") { st.shift = st.shift ? null : {}; return true; }
  if (what === "board" || what === "mine") { st.board = what === "board"; st.board2.on = false; st.care.practice = false; return true; }
  if (!st.online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  if (what === "offer") {
    const { to, reason, note } = st.pass, id = to.slice(2), r = H.pass(st.me, st.open, to.startsWith("h.") ? { helper: id } : { turn: { topic: id as SuTopic } }, reason, note, st.now);
    if (r.ok) { st.pass = { open: false, to: "", reason: "", note: "" }; st.msg = ok("sul_ok_offered"); }
    else st.msg = r.why === "reason" ? miss("sul_choose_reason", "sul_reason", "sulWhy") : r.why === "note" ? miss("sul_need_note", "sul_note", "sulNote") : miss("sul_choose", "sul_to", "sulTo");
  } else if (what === "tolead") { const r = H.toLead(st.me, st.open, st.pass.note, st.now); if (r.ok) { st.pass = { open: false, to: "", reason: "", note: "" }; st.open = ""; st.msg = ok("sul_ok_offered"); } else if (r.why === "note") st.msg = miss("sul_need_note", "sul_note", "sulNote"); }
  else if (what === "accept") { const r = H.accept(st.me, a, st.now); if (r.ok) st.open = a; st.msg = r.ok ? ok("sul_ok_accepted") : { level: "info", text: t(r.why === "full" ? "sul_full" : "sul_gone") }; }
  else if (what === "decline") { const mine = H.find(a)?.pass?.from === st.me; if (H.decline(st.me, a, st.now).ok) st.msg = ok(mine ? "sul_ok_kept" : "sul_ok_back"); }
  else if (what === "shiftgo") { const r = H.endShift(st.me, st.shift ?? {}, st.now); if (r.ok) { st.shift = null; st.open = ""; st.msg = ok("sul_shift_done"); } else if (r.needs) st.msg = miss("sul_need_note", "sul_note", `sulShift_${r.needs[0]}`); }
  else if (what === "joinin") { if (H.joinIn(st.me, a, st.now).ok) { st.open = a; st.board = false; st.msg = { level: "info", text: t("sul_in") }; } }
  else if (what === "learner") H.setHelper(st.me, a, { learner: !H.helpers.find((h) => h.id === a)?.learner });
  return true;
}
/** Typing and choosing; "chosen" draws again. */
export function supportLeadInput(H: LiveSupport, st: SudState, box: string, value: string): "typed" | "chosen" | "" {
  const [area, k, id = ""] = box.split(":"); if (area !== "sud") return "";
  if (k === "to") st.pass.to = value; else if (k === "reason") st.pass.reason = value; else if (k === "pnote") st.pass.note = value; else if (k === "shift" && st.shift) st.shift[id] = value;
  else if (k === "limit") { if (st.online) H.setHelper(st.me, id, { limit: Number(value) }); return "chosen"; } else return "";
  return "typed";
}
