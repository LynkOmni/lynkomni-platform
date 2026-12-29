/** Care for the people behind LynkOmni's support desk, and trying things before they count (SUPPORT 14.13 to 14.20, 15.23, 15.28), drawn
 *  only here from ts/src/supportlive.ts and ts/src/supportcare.ts: what the person asked for and who else is on the ticket, covering a
 *  message that hurts, a rest after a hard one, practising on sample tickets until a skill is earned, and, for the lead, practice answers
 *  to read, a routing change tried on past tickets and LynkAssist's own practice. Words: prefix sud_ and sup_. Acts are stc:<what>:<id>. */
import { SUPPORT_RULES } from "./support.generated.js";
import { LiveSupport } from "./supportlive.js";
import type { SuCase, SuTopic } from "./supportlive.js";
import { scBlank, scPast, scRehearse, scTry } from "./supportcare.js";
import type { ScTrialRun } from "./supportcare.js";
import { srNeeds } from "./supportroute.js";
import { sortedOptions } from "./menuorder.js";
import type { SudLook, SudState } from "./supportdesk.js";
import { noticeHtml } from "./errorbox.js";
import { eyeWordHtml } from "./eye.js";
import type { Notice } from "./errorbox.js";

export interface StcState { practice: boolean; issue: string; answer: string; shown: string[]; tryIssue: string; tryTo: string; tried: boolean; /** The lead's samples for new or changed problems, while typing. */ briefs: Record<string, string>; run: ScTrialRun | null }
export const newStcState = (): StcState => ({ practice: false, issue: "", answer: "", shown: [], tryIssue: "", tryTo: "", tried: false, briefs: {}, run: null });
const STC = SUPPORT_RULES.routing;
const stcBtn = (L: SudLook, act: string, key: string, cls = "ghost"): string => `<button type="button" class="btn${cls ? ` ${cls}` : ""}" data-act="${L.esc(act)}">${L.esc(L.t(key))}</button>`;
const stcSel = (L: SudLook, id: string, box: string, label: string, now: string, rows: { value: string; label: string }[]): string => `<label class="field" for="${id}"><span>${L.esc(L.t(label))}</span><select id="${id}" data-in="${box}">${[{ value: "", label: L.t("sud_pick") }, ...sortedOptions(rows, L.lang).rest].map((r) => `<option value="${L.esc(r.value)}"${r.value === now ? " selected" : ""}>${L.esc(r.label)}</option>`).join("")}</select></label>`;
const stcSkill = (issue: string): string => { const i = STC.issues.find((x) => x.id === issue); return i ? srNeeds(i.topic, "", i.id).skill : ""; };
const stcMe = (H: LiveSupport, st: SudState): LiveSupport["helpers"][number] | undefined => H.helpers.find((h) => h.id === st.me);

/** What this person asked for, and who else is on the ticket. */
export function ticketNeedsHtml(H: LiveSupport, L: SudLook, c: SuCase): string {
  const { t, esc } = L, need = H.needsOf(c.account), on = c.mates.filter((m) => m.yes); if (!need.length && !on.length) return "";
  return `<article class="sud-block">${need.length ? `<h3>${esc(t("sud_needs"))}</h3><ul class="stc-list">${need.map((x) => `<li>${esc(t(`sup_nd_${x}`))}</li>`).join("")}</ul>` : ""}${on.length ? `<h3>${esc(t("sup_mates"))}</h3><ul class="stc-list">${on.map((m) => `<li>${esc(L.name(m.who))} · ${esc(t(`sup_mate_${m.as}`))}</li>`).join("")}</ul>` : ""}</article>`;
}
/** What stands in place of a covered message: its cover, and a button that opens it on purpose. */
export function coveredText(L: SudLook, st: SudState, c: SuCase, n: number): { text: string; noteHtml: string } | null {
  const k = `${c.id}|${n}`; return st.care.shown.includes(k) ? { text: c.messages[n]!.text, noteHtml: `<span class="sud-acts">${stcBtn(L, `stc:fine:${n}`, "ch_rude_not")}</span>` } : { text: L.t("sud_covered"), noteHtml: `<span class="sud-acts">${eyeWordHtml("btn ghost", `stc:show:${k}`, L.t("sud_uncover"))}</span>` };
}
/** Under the conversation: cover the person's last message. */
export function coverHtml(L: SudLook, c: SuCase): string { const m = [...c.messages].reverse().find((x) => x.from === "person"); return m && !m.covered ? stcBtn(L, "stc:cover", "sud_cover") : ""; }
/** A rest that may be taken or is being taken. */
export function restHtml(H: LiveSupport, L: SudLook, st: SudState): string {
  const h = stcMe(H, st); if (h?.rests !== undefined && st.now < h.rests) return `<div class="sud-block stc-rest" role="status"><p>${L.esc(L.t("sud_rest_on", { time: L.when(h.rests) }))}</p>${stcBtn(L, "stc:ready", "sud_rest_end")}</div>`;
  return H.mayRest(st.me, st.now) ? `<div class="sud-block stc-rest" role="status"><p>${L.esc(L.t("sud_rest_why"))}</p>${stcBtn(L, "stc:rest", "sud_rest")}</div>` : "";
}
/** Only someone whose skills are earned one by one has something to practise. */
export const mayPractise = (H: LiveSupport, st: SudState): boolean => stcMe(H, st)?.skills !== undefined || H.freshFor(st.me).length > 0;
/** One sample and the box for the answer. */
const stcSample = (L: SudLook, C: StcState, p: { id: string; text: string }): string => `<p class="sud-noted" dir="auto">${L.esc(p.text)}</p><label class="field" for="stcAnswer"><span>${L.esc(L.t("sud_pr_answer"))}</span><textarea id="stcAnswer" rows="3" data-in="stc:answer" data-draft="support:practice" placeholder="${L.esc(L.t("sud_hint_answer"))}">${L.esc(C.answer)}</textarea></label>${stcBtn(L, `stc:send:${p.id}`, "sud_pr_send", "")}`;
export function practiceHtml(H: LiveSupport, L: SudLook, st: SudState): string {
  const { t, esc } = L, C = st.care, h = stcMe(H, st)!, news = H.freshFor(st.me), now = H.practice.find((p) => p.who === st.me && p.state === "open");
  const fresh = news.length ? `<section class="sud-block"><h2>${esc(t("sud_fr"))}</h2><p>${esc(t("sud_fr_rule"))}</p>${news.map((n) => { const p = H.practice.find((x) => x.who === st.me && x.issue === n.issue && (x.state === "open" || x.state === "sent")); return `<div class="sud-other"><p><strong>${esc(t(`sup_is_${n.issue}`))}</strong></p>${p === now && p ? stcSample(L, C, p) : p ? `<p>${esc(t("sud_pr_sent"))}</p>` : n.sample ? (now ? "" : stcBtn(L, `stc:fresh:${n.issue}`, "sud_pr_start", "")) : `<p>${esc(t("sud_pr_none"))}</p>`}</div>`; }).join("")}</section>` : "";
  if (h.skills === undefined) return fresh; const desk = SUPPORT_RULES.desks.find((d) => d.id === h.desk)!, skill = stcSkill(C.issue), mine = H.practice.filter((p) => p.who === st.me && p.skill === skill), open = mine.find((p) => p.state === "open"), wait = mine.filter((p) => p.state === "sent").length;
  const issues = STC.issues.filter((i) => (desk.topics as readonly string[]).includes(i.topic)).map((i) => ({ value: i.id as string, label: t(`sup_is_${i.id}`) })), good = H.goodSamples(st.me, skill), has = !!skill && h.skills!.includes(skill);
  const body = !skill ? "" : has ? noticeHtml(t, { level: "success", text: t("sud_pr_won") }) : `<p><strong>${esc(t("sud_pr_count", { n: good, max: STC.practice.good }))}</strong></p>${wait ? `<p>${esc(t("sud_pr_sent"))}</p>` : ""}${open ? stcSample(L, C, open) : now ? "" : stcBtn(L, "stc:sample", "sud_pr_start", "")}`;
  return `${fresh}<section class="sud-block"><h2>${esc(t("sud_pr"))}</h2><p>${esc(t("sud_pr_rule", { n: STC.practice.good }))}</p>${stcSel(L, "stcIssue", "stc:issue", "sud_pr_skill", C.issue, issues)}${body}</section>`;
}
/** The lead's part: practice to read, messages that were covered, a change tried first, LynkAssist's practice. */
export function teamCareHtml(H: LiveSupport, L: SudLook, st: SudState): string {
  const { t, esc } = L, C = st.care, desk = stcMe(H, st)?.desk, read = H.practice.filter((p) => p.state === "sent" && p.who !== st.me && H.helpers.some((h) => h.id === p.who && h.desk === desk)), rough = H.rough(st.me, st.now);
  const all = STC.issues.map((i) => ({ value: i.id as string, label: t(`sup_is_${i.id}`) })), topics = SUPPORT_RULES.topics.filter((x) => !(SUPPORT_RULES.fast_topics as readonly string[]).includes(x) && x !== "complaint").map((x) => ({ value: x as string, label: t(`sud_t_${x}`) }));
  const R = C.tried ? stcTrial(H, C) : null, res = !R ? "" : R.tickets === 0 ? noticeHtml(t, { level: "info", text: t("sud_tr_few") }) : `<p>${esc(t("sud_tr_res", { before: R.before, after: R.after, n: R.tickets }))}</p>${R.may_go_live ? stcBtn(L, "stc:use", "sud_tr_use", "") : noticeHtml(t, { level: "warning", text: t("sud_tr_worse") })}`;
  const name = (x: string): string => { try { return new Intl.DisplayNames([L.lang], { type: "language" }).of(x) ?? x; } catch { return x; } };
  return `${rough.length ? `<section class="sud-block"><h3>${esc(t("sud_rough"))}</h3><ul class="sud-log sul-rows">${rough.map((c) => `<li><span>${esc(c.helper ? L.name(c.helper) : "")}</span><span data-names="off">${esc(c.ref)}</span></li>`).join("")}</ul></section>` : ""}
    ${read.length ? `<section class="sud-block"><h3>${esc(t("sud_pr_read"))}</h3>${read.map((p) => `<div class="sud-other"><p><strong>${esc(L.name(p.who))}</strong></p><p dir="auto">${esc(p.text)}</p><p class="sud-noted" dir="auto">${esc(p.answer)}</p><div class="sud-acts">${stcBtn(L, `stc:good:${p.id}`, "sud_good")}${stcBtn(L, `stc:again:${p.id}`, "sud_better")}</div></div>`).join("")}</section>` : ""}
    ${H.freshFor(st.me).length ? `<section class="sud-block"><h3>${esc(t("sud_fr"))}</h3>${H.freshFor(st.me).map((n) => `<label class="field" for="stcBrief_${esc(n.issue)}"><span>${esc(t(`sup_is_${n.issue}`))}: ${esc(t("sud_fr_write"))}</span><textarea id="stcBrief_${esc(n.issue)}" rows="2" data-in="stc:brief:${esc(n.issue)}" data-draft="support:brief" placeholder="${esc(t("sud_x_printer"))}">${esc(C.briefs[n.issue] ?? "")}</textarea></label>${stcBtn(L, `stc:brief:${n.issue}`, "sud_fr_give", "")}`).join("")}</section>` : ""}
    <section class="sud-block"><h3>${esc(t("sud_tr"))}</h3>${stcSel(L, "stcTry", "stc:try", "sup_issue", C.tryIssue, all)}${stcSel(L, "stcTo", "stc:to", "sud_tr_to", C.tryTo, topics)}${stcBtn(L, "stc:trial", "sud_tr_go")}${res}</section>
    <section class="sud-block"><h3>${esc(t("sud_rh"))}</h3><p>${esc(t("sud_rh_rule"))}</p>${stcBtn(L, "stc:run", "sud_rh_go")}${C.run ? `<p><strong>${esc(t("sud_rh_res", { ok: C.run.right, n: C.run.n }))}</strong></p>${noticeHtml(t, C.run.ready ? { level: "success", text: t("sud_rh_good") } : { level: "warning", text: t("sud_rh_bad"), how: [...new Set(C.run.wrong.map((w) => name(w.lang)))].join(", ") })}` : ""}</section>`;
}
const stcTo = (to: string): string => (SUPPORT_RULES.routing.topic_skill as Readonly<Record<string, string>>)[to] ?? "";
const stcTrial = (H: LiveSupport, C: StcState): ReturnType<typeof scTry> => scTry(scPast(H), (x) => (x.issue === C.tryIssue ? stcTo(C.tryTo) || srNeeds(C.tryTo, x.service).skill : srNeeds(x.topic, x.service, x.issue).skill));
/** One press of these parts. True: draw again. */
export function supportTeamAct(H: LiveSupport, st: SudState, t: SudLook["t"], act: string, langs: readonly string[] = ["en"]): boolean {
  const [area, what = "", ...rest] = act.split(":"), a = rest.join(":"), C = st.care; if (area !== "stc") return false; st.msg = null;
  const need = (key: string, label: string, focus: string): Notice => ({ level: "error", text: t(key), fix: { label: t(label), focus } }), ok = (key: string): Notice => ({ level: "success", text: t(key) });
  if (what === "practice") { C.practice = true; st.board = false; st.board2.on = false; return true; }
  if (what === "show") { C.shown.push(a); return true; }
  if (!st.online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  if (["trial", "use", "run"].includes(what) && !stcMe(H, st)?.lead) return true;
  if (what === "fine") { H.notHurtful(st.me, st.open, Number(a), st.now); return true; }
  if (what === "cover") { const c = H.find(st.open); if (c) { const n = c.messages.map((m) => m.from).lastIndexOf("person"); H.cover(st.me, c.id, n, st.now); } }
  else if (what === "rest") H.rest(st.me, st.now); else if (what === "ready") H.ready(st.me);
  else if (what === "sample") { if (H.sample(st.me, stcSkill(C.issue), scBlank).why === "none") st.msg = { level: "info", text: t("sud_pr_none") }; }
  else if (what === "fresh") H.sampleFresh(st.me, a);
  else if (what === "brief") { if (H.writeSample(st.me, a, C.briefs[a] ?? "").why === "empty") st.msg = need("sud_empty", "sud_fr_write", `stcBrief_${a}`); else { delete C.briefs[a]; st.msg = ok("sud_ok_note"); } }
  else if (what === "send") { if (H.sendSample(st.me, a, C.answer).ok) { C.answer = ""; st.msg = ok("sud_pr_sent"); } else st.msg = need("sud_empty", "sud_pr_answer", "stcAnswer"); }
  else if (what === "good" || what === "again") { if (H.judge(st.me, a, what === "good").ok) st.msg = ok("sud_ok_note"); }
  else if (what === "trial") { C.tried = !!C.tryIssue && !!C.tryTo; if (!C.tried) st.msg = C.tryIssue ? need("sud_pick", "sud_tr_to", "stcTo") : need("sud_pick", "sup_issue", "stcTry"); }
  else if (what === "use") { if (C.tried && stcTrial(H, C).may_go_live && H.release({ change: [{ id: C.tryIssue, topic: C.tryTo as SuTopic, skill: stcTo(C.tryTo) }] }).ok) { C.tried = false; C.tryIssue = ""; C.tryTo = ""; st.msg = ok("sud_tr_ok"); } }
  else if (what === "run") C.run = scRehearse(() => new LiveSupport([{ id: "x", desk: "general", langs: ["en"], lead: false, online: true, last: 0 }]), langs, st.now);
  return true;
}
/** Typing and choosing; "chosen" draws again. */
export function supportTeamInput(st: SudState, box: string, value: string): "typed" | "chosen" | "" {
  const [area, k] = box.split(":"), C = st.care; if (area !== "stc") return "";
  if (k === "brief") { C.briefs[box.split(":")[2] ?? ""] = value; return "typed"; }
  if (k === "answer") { C.answer = value; return "typed"; }
  if (k === "issue") C.issue = value; else if (k === "try") { C.tryIssue = value; C.tried = false; } else if (k === "to") { C.tryTo = value; C.tried = false; } else return "";
  return "chosen";
}
