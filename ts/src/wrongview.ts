/** "That is wrong" on screen (build section 6), drawn only here from the engine ts/src/wronglive.ts: the button and its reasons under an
 *  answer, and the checker's list on the support desk. Words in web/assist (prefix aw_). Acts are aw:<what>:<id>; the box is aw:why:<id>. */
import { TRUST } from "./assisttrust.generated.js";
import type { LiveWrongs, WrAnswer, WrItem } from "./wronglive.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

export interface WrLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; when: (at: number) => string }
/** asking: the reasons are open. sent: this page's own memory of what was said (a visitor has no account). waiting: said offline, kept here. */
export interface WrAsk { asking: boolean; sent: Record<string, number>; waiting: { answer: WrAnswer; reason: string; question: string }[] }
export const newWrAsk = (): WrAsk => ({ asking: false, sent: {}, waiting: [] });
const wrKey = (a: Pick<WrAnswer, "source" | "version" | "lang">): string => `${a.source}|${a.version}|${a.lang}`;
const REASON: Readonly<Record<string, string>> = { fact: "aw_r_fact", old: "aw_r_old", other: "aw_r_other", hard: "aw_r_hard", unsafe: "aw_r_unsafe" };
const DONE: Readonly<Record<string, string>> = { fixed: "aw_fixed", right: "aw_right" };
const btn = (L: WrLook, act: string, key: string, cls = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}">${L.esc(L.t(key))}</button>`;

/** Under an answer: the button, then its reasons, then by when a person looks at it, or what the person decided. */
export function wrongAskHtml(W: LiveWrongs, L: WrLook, st: WrAsk, account: string, a: WrAnswer): string {
  const mine = W.said(a, account), due = mine?.due ?? st.sent[wrKey(a)];
  if (mine && mine.closed !== null) return noticeHtml(L.t, { level: "info", text: L.t(DONE[mine.outcome]!) });
  if (st.waiting.some((w) => wrKey(w.answer) === wrKey(a))) return noticeHtml(L.t, { level: "info", text: L.t("aw_offline") });
  if (due !== undefined) return noticeHtml(L.t, { level: "success", text: L.t("aw_when", { when: L.when(due) }) });
  if (!st.asking) return `<div class="hp-btns">${btn(L, "aw:ask", "aw_btn")}</div>`;
  return `<div role="group" aria-label="${L.esc(L.t("aw_ask"))}"><p><strong>${L.esc(L.t("aw_ask"))}</strong></p><div class="hp-btns hp-col aw-says">${TRUST.wrong.reasons.map((r) => btn(L, `aw:say:${r}`, REASON[r]!)).join("")}</div></div>`;
}
/** The page's acts. Offline, what is said is kept and sent later by wrongSend. */
export function wrongAskAct(W: LiveWrongs, st: WrAsk, account: string, a: WrAnswer | null, question: string, online: boolean, now: number, act: string): boolean {
  const [area, what, reason = ""] = act.split(":"); if (area !== "aw" || !a) return false;
  if (what === "ask") { st.asking = true; return true; }
  if (what !== "say") return false;
  st.asking = false;
  if (!online) st.waiting.push({ answer: a, reason, question }); else wrPut(W, st, account, a, reason, question, now);
  return true;
}
function wrPut(W: LiveWrongs, st: WrAsk, account: string, a: WrAnswer, reason: string, question: string, now: number): void {
  const r = W.report(account, a, reason, question, now); if (r.ok) st.sent[wrKey(a)] = W.items.find((x) => x.id === r.id)!.due;
}
/** Back online: what waited is sent once. */
export function wrongSend(W: LiveWrongs, st: WrAsk, account: string, now: number): void { for (const w of st.waiting.splice(0)) wrPut(W, st, account, w.answer, w.reason, w.question, now); }

/** The checker's list. Nothing waiting: nothing drawn. */
export interface WrDesk { me: string; whys: Record<string, string>; msg: Notice | null }
export const newWrDesk = (me: string): WrDesk => ({ me, whys: {}, msg: null });
function wrItem(W: LiveWrongs, L: WrLook, st: WrDesk, x: WrItem): string {
  const second = x.agreed.length > 0, said = Object.entries(x.reasons).map(([r, n]) => `${L.t(REASON[r]!)} (${n})`);
  const acts = second && x.agreed[0]!.who === st.me ? `<p class="sud-only">${L.esc(L.t("aw_second"))}</p>`
    : `<label class="field" for="awWhy_${L.esc(x.id)}"><span>${L.esc(L.t("aw_why"))}</span><input id="awWhy_${L.esc(x.id)}" data-in="aw:why:${L.esc(x.id)}" value="${L.esc(st.whys[x.id] ?? "")}" placeholder="${L.esc(L.t("aw_hint"))}" autocomplete="off"></label>
      <div class="sud-acts">${TRUST.wrong.outcomes.map((o) => btn(L, `aw:${o}:${x.id}`, DONE[o]!, "btn ghost")).join("")}</div>`;
  return `<article class="sud-block"><h3>${L.esc(x.title)}</h3><p>${L.esc(x.sentences.join(" "))}</p>${x.questions.map((q) => `<p class="sud-only">${L.esc(q)}</p>`).join("")}
    <p><strong>${L.esc(L.t("aw_n", { n: W.count(x) }))}</strong></p><ul class="aw-why">${said.map((s) => `<li>${L.esc(s)}</li>`).join("")}</ul><p>${L.esc(L.t("aw_when", { when: L.when(x.due) }))}</p>
    ${second ? x.agreed.map((a) => `<p>${L.esc(L.t(DONE[a.outcome]!))}: ${L.esc(a.why)}</p>`).join("") : ""}${acts}</article>`;
}
export function wrongDeskHtml(W: LiveWrongs, L: WrLook, st: WrDesk): string {
  const rows = W.waiting(); if (rows.length === 0 && !st.msg) return "";
  return `<section class="aw-desk">${st.msg ? noticeHtml(L.t, st.msg) : ""}${rows.length ? `<h2>${L.esc(L.t("aw_desk"))} <span class="sud-n">${rows.length}</span></h2><div class="aw-list">${rows.map((x) => wrItem(W, L, st, x)).join("")}</div>` : ""}</section>`;
}
/** newest: the version of a source readers have now. */
export function wrongDeskAct(W: LiveWrongs, st: WrDesk, t: WrLook["t"], online: boolean, newest: (source: string) => number, now: number, act: string): boolean {
  const [area, what = "", id = ""] = act.split(":"); if (area !== "aw" || !TRUST.wrong.outcomes.includes(what)) return false;
  if (!online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  const x = W.items.find((i) => i.id === id); if (!x) return false;
  const r = W.decide(st.me, id, what, st.whys[id] ?? "", newest(x.source), now);
  if (r.ok) { delete st.whys[id]; st.msg = r.why ? { level: "info", text: t("aw_second") } : { level: "success", text: t(DONE[what]!) }; }
  else st.msg = r.why === "reason" ? { level: "error", text: t("aw_need"), fix: { label: t("aw_why"), focus: `awWhy_${id}` } }
    : r.why === "not_published" ? { level: "info", text: t("aw_first") } : { level: "info", text: t("aw_second") };
  return true;
}
