/** The support team's desk (build section 6, LynkSupport): LynkOmni's own staff screen at staff.lynkomni.com/support, drawn only here from
 *  the working engine ts/src/supportlive.ts. A helper sees what is theirs and who waits at their desk, each with its answer clock; the
 *  engine gives out the work, nobody picks. One request opens beside the list: both clocks in the minutes the desk is open, what was
 *  already tried, the conversation from the shared chat part, a suggested answer that only a person sends, notes the person never sees,
 *  and the same person's other requests, joined only with a reason. Words: prefix sud_. Acts are sud:<what>:<id>; the chat's are ch:. */
import type { LiveSupport, SuCase, SuClock, SuDeskId } from "./supportlive.js";
import type { SupportAutomations } from "./supportauto.js";
import { sfiBoxHtml, sfiLine } from "./supportfile.js";
import { threadHtml } from "./chatview.js";
import type { ChatLook } from "./chatview.js";
import { supportBarHtml, supportBoardHtml, supportOffersHtml, supportPassHtml, supportShiftHtml } from "./supportleadview.js";
import { smSays, supTeam, supportTalk } from "./supporttalk.js";
import type { ChatRegister } from "./chat.js";
import { newTbState, ticketBoardAct, ticketBoardHtml, ticketFactsHtml, ticketToolsHtml } from "./ticketboard.js";
import type { TbState } from "./ticketboard.js";
import { coverHtml, coveredText, mayPractise, newStcState, practiceHtml, restHtml, supportTeamAct, ticketNeedsHtml } from "./supportteam.js";
import type { StcState } from "./supportteam.js";
import { newSqState, quickAct, quickHtml } from "./supportquick.js";
import type { SqState } from "./supportquick.js";
import { noticeHtml } from "./errorbox.js";
import { moreAct, moreListHtml, moreTalkHtml, moreToolsHtml, newSmState, smRelease } from "./supportmore.js";
import type { SmState } from "./supportmore.js";
import { supDangerHtml, supMarkHtml } from "./supportmark.js";
import type { Notice } from "./errorbox.js";

export interface SudLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; chat: ChatLook; reg: ChatRegister;
  /** A moment (whole minutes since 1970) as a day and time in the reader's language. */
  when: (at: number) => string;
  /** Someone's display name, or the helper's first name. */
  name: (id: string) => string }
export interface SudState { me: string; now: number; online: boolean; open: string; draft: string; warn: string[]; details: string; note: string; joining: string; why: string; msg: Notice | null;
  /** Passing the open request on, the notes of a shift that ends, and the lead's board. */ pass: { open: boolean; to: string; reason: string; note: string }; shift: Record<string, string> | null; board: boolean; /** The ticket board and the tools of one ticket. */ board2: TbState; /** Practice, covered messages, a tried change and LynkAssist's practice. */ care: StcState; /** Breaks, several at once and the keys. */ quick: SqState; /** Ready answers, aside, labels, and an answer that can be taken back. */ more: SmState }
export const newSudState = (me: string, now: number): SudState => ({ me, now, online: true, open: "", draft: "", warn: [], details: "", note: "", joining: "", why: "", msg: null, pass: { open: false, to: "", reason: "", note: "" }, shift: null, board: false, board2: newTbState(), care: newStcState(), quick: newSqState(), more: newSmState() });

const sudBtn = (L: SudLook, act: string, key: string, cls = "", off = ""): string => `<button type="button" class="btn${cls ? ` ${cls}` : ""}" data-act="${L.esc(act)}"${off ? ` disabled data-why="${L.esc(off)}"` : ""}>${L.esc(L.t(key))}</button>`;
const sudOpen = (c: SuCase): boolean => c.step === "waiting" || c.step === "assigned" || c.step === "waiting_for_person";
/** The desk of the person signed in: a restricted desk's requests never reach anyone else's list. */
const sudDesk = (H: LiveSupport, me: string): SuDeskId | undefined => H.helpers.find((h) => h.id === me)?.desk;
export const sudMine = (H: LiveSupport, me: string): SuCase[] => H.cases.filter((c) => c.helper === me && sudOpen(c)).sort((a, b) => (a.promise ?? 0) - (b.promise ?? 0));

/** The words of a suggested answer: no sentence twice, and nothing when the person was already told exactly this. */
export function sudDraft(sentences: string[], said: string[]): string {
  const d = [...new Set(sentences.map((x) => x.trim()).filter(Boolean))].join(" ");
  return said.some((x) => x.trim() === d) ? "" : d;
}

/** A clock in words: how it stands, how many of its minutes are used and when it ends. The bar is only beside the words. */
function sudClock(L: SudLook, key: string, k: SuClock, over: boolean): string {
  const pct = Math.min(100, Math.floor((k.elapsed * 100) / k.target));
  return `<div class="sud-clock"><p class="sud-ch"><strong>${L.esc(L.t(key))}</strong> ${supMarkHtml(L.t, L.esc, k.state, over)}</p>
    <div class="sud-track" aria-hidden="true"><i class="sud-fill sud-${k.state}" style="inline-size:${pct}%"></i></div><p>${L.esc(L.t("sud_used", { used: k.elapsed, target: k.target }))}${k.due !== null ? ` · ${L.esc(L.t("sud_due", { time: L.when(k.due) }))}` : ""}</p></div>`;
}
function sudItem(H: LiveSupport, L: SudLook, st: SudState, c: SuCase): string {
  const k = H.clocks(c.id, st.now)!, now = k.reply.state === "met" || k.reply.state === "missed" && c.answered !== null ? k.resolve : k.reply, on = st.open === c.id;
  const pick = st.quick.pick && c.helper === st.me ? st.quick.pick.includes(c.id) : null; return `<li><button type="button" class="sud-item${pick ?? on ? " on" : ""}" ${pick === null ? `data-act="sud:open:${L.esc(c.id)}" aria-current="${on ? "true" : "false"}"` : `data-act="sud:pickit:${L.esc(c.id)}" aria-pressed="${pick}"`}><strong>${L.esc(L.name(c.account))}</strong><span>${L.esc(c.text)}</span>
    <span class="sud-meta">${supMarkHtml(L.t, L.esc, now.state, !sudOpen(c))}<span>${L.esc(now.due !== null ? L.t("sud_due", { time: L.when(now.due) }) : L.t(`sud_t_${c.topic}`))}</span></span></button></li>`;
}
function sudList(H: LiveSupport, L: SudLook, st: SudState): string {
  const desk = sudDesk(H, st.me), mine = sudMine(H, st.me), line = desk ? H.line(desk) : [];
  const part = (key: string, none: string, rows: SuCase[]): string => `<section class="sud-sec"><h2>${L.esc(L.t(key))} <span class="sud-n">${rows.length}</span></h2>${rows.length ? `<ul class="sud-list">${rows.map((c) => sudItem(H, L, st, c)).join("")}</ul>` : `<p class="sud-none">${L.esc(L.t(none))}</p>`}</section>`;
  return `<div class="sud-side">${quickHtml(H, L, st, mine)}${part("sud_yours", "sud_none", mine.filter((c) => !H.isAside(c, st.now)))}${moreListHtml(H, L, st, mine)}${part("sud_waiting", "sud_none_waiting", line)}</div>`;
}
/** The same person's other open requests at this desk: joined only with a reason; both histories stay. */
function sudOthers(H: LiveSupport, L: SudLook, st: SudState, c: SuCase): string {
  const others = H.cases.filter((x) => x.account === c.account && x.id !== c.id && x.desk === c.desk && sudOpen(x)); if (others.length === 0 || !sudOpen(c)) return "";
  return `<article class="sud-block"><h3>${L.esc(L.t("sud_others"))}</h3>${others.map((x) => `<div class="sud-other"><p><strong>${L.esc(x.text)}</strong> · ${L.esc(L.when(x.at))}</p>${st.joining !== x.id ? sudBtn(L, `sud:joining:${x.id}`, "sud_join", "ghost")
    : `<label class="field" for="sudWhy"><span>${L.esc(L.t("sud_join_why"))}</span><input id="sudWhy" data-in="sud:why" value="${L.esc(st.why)}" placeholder="${L.esc(L.t("sud_join_hint"))}" autocomplete="off"></label>${sudBtn(L, `sud:join:${x.id}`, "sud_join")}`}</div>`).join("")}</article>`;
}
const SUD_LOG: Readonly<Record<string, string>> = { opened: "sud_h_opened", given: "sud_h_given", back_in_line: "sud_h_back", raised: "sud_h_raised", passed: "sul_moves", joined: "sud_h_joined", resolved: "sud_h_solved", reopened: "sud_h_reopened", closed: "sud_h_closed" };
function sudHistory(L: SudLook, c: SuCase): string {
  const rows = c.audit.filter((a) => SUD_LOG[a.what]); return `<article class="sud-block"><h3>${L.esc(L.t("sud_history"))}</h3><ol class="sud-log">${rows.map((a) => `<li><span>${L.esc(L.when(a.at))}</span><span>${L.esc(L.t(SUD_LOG[a.what]!))}${a.what === "joined" && a.why ? `: ${L.esc(a.why)}` : ""}</span></li>`).join("")}</ol></article>`;
}
function sudCase(H: LiveSupport, A: SupportAutomations, L: SudLook, st: SudState): string {
  const c = st.open ? H.forHelper(st.me, st.open) : null; if (!c) return `<div class="sud-main"><p class="sud-none">${L.esc(L.t("sud_none"))}</p></div>`;
  const k = H.clocks(c.id, st.now)!, mine = c.helper === st.me && sudOpen(c), inIt = mine || (c.with.includes(st.me) && sudOpen(c)), s = mine ? A.suggest(st.me, c.id, st.now) : null, notes = c.messages.filter((m) => m.from === "note");
  const { msgs } = supportTalk(H, c, { name: L.name, now: st.now, me: st.me, team: (d) => supTeam(L.t, d), esc: L.esc, covered: (n) => coveredText(L, st, c, n), file: (m) => sfiLine(L.t, L.esc, m, st.me, !!H.helpers.find((h) => h.id === st.me)?.lead) });
  const draft = sudDraft(s?.answer?.sentences ?? [], c.messages.map((m) => m.text));
  // LynkAssist's help stands in the conversation for the helper only (CHAT IDENTITY 119): labelled so, never sent by itself, never on the person's page
  if (draft) msgs.push({ id: `${c.id}-tip`, author: "assistant", out: false, text: draft, at: st.now, state: "accepted", agentOnly: true, noteHtml: `<span class="sud-acts">${sudBtn(L, "sud:use", "sud_use", "ghost")}</span>` });
  const tried = c.tried.length ? `<p class="sud-tried"><strong>${L.esc(L.t("sud_tried"))}</strong> ${L.esc(c.messages.filter((m) => m.from === "assist").map((m) => m.text).join(" "))}</p>` : "";
  const talk = inIt ? threadHtml(L.reg, { ...L.chat, words: (x) => smSays(L.esc, x) }, { id: c.id, kind: "support", title: L.name(c.account), side: c.side, msgs, online: st.online, teamView: true, draft: st.draft, draftHint: L.t("sud_hint_answer"), warning: st.warn, ...(st.details ? { details: st.details } : {}), readerShowsSeen: true, act: "ch" }) + (mine ? moreTalkHtml(H, L, st, c) : "") + sfiBoxHtml(L.t, L.esc)
    : `<ul class="sud-log">${msgs.filter((m) => !m.line).map((m) => `<li><span>${L.esc(L.when(m.at))}</span><span>${smSays(L.esc, m.text)}</span>${m.noteHtml && c.messages.some((x) => x.file) ? m.noteHtml : ""}</li>`).join("")}</ul>`;
  const acts = mine ? `<div class="sud-acts">${sudBtn(L, "sud:wait", "sud_wait", "ghost")}${sudBtn(L, "sud:saysolve", "sud_say_solve", "ghost")}${sudBtn(L, "sud:solve", "sud_solve", "", c.answered === null ? L.t("sud_answer_first") : "")}${coverHtml(L, c)}</div>` : "";
  return `<div class="sud-main"><h2>${L.esc(L.name(c.account))} · ${L.esc(L.t(`sud_t_${c.topic}`))}</h2>${supDangerHtml(L.t, c)}${ticketFactsHtml(L, c)}${c.after ? `<p>${L.esc(L.t("sud_linked", { id: H.find(c.after)?.ref ?? "" }))}</p>` : ""}
    <div class="sud-clocks">${sudClock(L, "sud_first", k.reply, c.answered !== null || !sudOpen(c))}${sudClock(L, "sud_resolve", k.resolve, !sudOpen(c))}</div>${ticketNeedsHtml(H, L, c)}${c.mail ? noticeHtml(L.t, { level: c.mail.sure ? "info" : "warning", text: L.t(c.mail.sure ? "sud_mail" : "sud_unsure"), how: L.t("sud_mail_how") }) : ""}${tried}
    <article class="sud-block sud-talk">${talk}${acts}</article>
    ${sudOpen(c) ? moreToolsHtml(H, A, L, st, c, mine) : ""}${mine ? ticketToolsHtml(H, L, st, c) + supportPassHtml(H, L, st, c) : ""}
    <article class="sud-block"><h3>${L.esc(L.t("sud_add_note"))}</h3><p class="sud-only">${L.esc(L.t("sud_note_only"))}</p>${notes.map((m) => `<p class="sud-noted"><strong>${L.esc(L.name(m.who))}</strong> ${L.esc(m.text)}</p>`).join("")}
      <label class="field" for="sudNote"><span>${L.esc(L.t("sud_note"))}</span><input id="sudNote" data-in="sud:note" value="${L.esc(st.note)}" placeholder="${L.esc(L.t("sud_note_hint"))}" autocomplete="off"></label>${sudBtn(L, "sud:note", "sud_add_note", "ghost")}</article>
    ${sudOthers(H, L, st, c)}${sudHistory(L, c)}</div>`;
}
/** The whole desk for the helper signed in. */
export function supportDeskHtml(H: LiveSupport, A: SupportAutomations, L: SudLook, st: SudState): string {
  return `${st.msg ? `<div class="sud-msg">${noticeHtml(L.t, st.msg)}</div>` : ""}${supportBarHtml(H, L, st)}${st.shift ? supportShiftHtml(H, L, st) : ""}${st.board ? supportBoardHtml(H, A, L, st) : st.board2.on ? ticketBoardHtml(H, L, st) : st.care.practice && mayPractise(H, st) ? practiceHtml(H, L, st) : `${restHtml(H, L, st)}${supportOffersHtml(H, L, st)}<div class="sud-grid">${sudList(H, L, st)}${sudCase(H, A, L, st)}</div>`}`;
}
const sudOk = (t: SudLook["t"], key: string): Notice => ({ level: "success", text: t(key) });
const sudEmpty = (t: SudLook["t"], key: string, field: string, focus: string): Notice => ({ level: "error", text: t(key), fix: { label: t(field), focus } });
/** The desk writes only through the cloud: without a link nothing is sent, what was typed stays, and the screen says so. */
const sudOffline = (t: SudLook["t"]): Notice => ({ level: "error", text: t("offline"), how: t("fd_go_online") });
/** The helper's answer, already masked by the host. wait: LynkOmni now waits for the person, so the time to solve stops. */
export function sudSay(H: LiveSupport, st: SudState, t: SudLook["t"], text: string, wait = false): boolean {
  if (!st.online) { st.msg = sudOffline(t); return false; }
  if (text.trim() === "") { st.msg = sudEmpty(t, "sud_empty", "sud_hint_answer", "chIn"); return false; }
  const r = H.say(st.me, st.open, text, st.now, wait); if (r.ok) { st.draft = ""; st.warn = []; st.msg = sudOk(t, "sud_ok_sent"); } else if (r.why === "learner") st.msg = { level: "info", text: t("sul_learner") }; return r.ok;
}
/** The desk's own acts (the chat's stay with the host). True: draw again. */
export function supportDeskAct(H: LiveSupport, A: SupportAutomations, st: SudState, t: SudLook["t"], act: string, langs: readonly string[] = ["en"], L?: SudLook): boolean {
  const [, what = "", a = ""] = act.split(":"); if (what !== "open") st.msg = null; if (moreAct(H, A, st, t, what, a, L)) return true; if (["solve", "offer", "tolead", "endshift", "note", "join"].includes(what)) smRelease(H, st, t); if (supportTeamAct(H, st, t, act, langs)) return true; if (quickAct(H, st, t, what, a)) return true; if (ticketBoardAct(H, st, t, act)) { if (what === "tickets") st.care.practice = false; return true; }
  if (what === "open") { H.opened(st.me, a, st.now); H.sawIt(st.me, a); st.more.tool = ""; st.more.article = null; st.board2.on = false; st.care.practice = false; st.board2.tool = ""; Object.assign(st, { open: a, draft: "", warn: [], details: "", note: "", joining: "", why: "", msg: null, pass: { open: false, to: "", reason: "", note: "" } }); return true; }
  if (what === "use") { st.draft = sudDraft(A.suggest(st.me, st.open, st.now)?.answer?.sentences ?? [], []) || st.draft; return true; }
  if (!st.online && (what === "solve" || what === "note" || what === "join")) { st.msg = sudOffline(t); return true; }
  if (what === "solve") { if (H.resolve(st.me, st.open, st.now).ok) { st.open = sudMine(H, st.me)[0]?.id ?? ""; st.msg = sudOk(t, "sud_ok_solved"); H.assign(st.now); } return true; }
  if (what === "note") { if (st.note.trim() === "") st.msg = sudEmpty(t, "sud_empty", "sud_note", "sudNote"); else if (H.note(st.me, st.open, st.note.trim(), st.now).ok) { st.note = ""; st.msg = sudOk(t, "sud_ok_note"); } return true; }
  if (what === "joining") { st.joining = a; st.why = ""; return true; }
  if (what === "join") { const r = H.join(st.me, st.open, a, st.why, st.now); if (r.ok) { st.joining = ""; st.why = ""; st.msg = sudOk(t, "sud_both"); } else if (r.why === "reason") st.msg = sudEmpty(t, "sud_write_why", "sud_join_why", "sudWhy"); return true; }
  return false;
}
