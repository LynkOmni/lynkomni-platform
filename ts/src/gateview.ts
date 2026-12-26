/** The parts LynkGate's screens share (GATE UPDATE, master blueprint section 90): the words of an answer, the passages list and the
 *  amounts typed at a booth. Words live in web/gate (prefix ga_). A screen never words an answer itself. */
import { alertNoteHtml } from "./alertcard.js";
import { noticeHtml } from "./errorbox.js";
import type { GtAnswer, GtFlag, GtPassed } from "./gatelive.js";

type GvT = (k: string, v?: Record<string, string | number>) => string;
const gvEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const GV_FLAG: Partial<Record<GtFlag, string>> = { plate_unsure: "ga_f_unsure", passback: "ga_f_same_way", watch_list: "ga_f_watch" };
const GV_WHY: Record<string, string> = { not_known: "ga_w_not_known", full: "ga_w_full", no_ticket: "ga_w_no_ticket", ticket_unknown: "ga_w_no_ticket", ticket_used: "ga_w_used", pass_used: "ga_w_used", pass_ended: "ga_w_ended", ended: "ga_w_ended", pass_early: "ga_w_early", pass_unknown: "ga_w_unknown", pass_cancelled: "ga_w_ended" };
/** What the answer is and why, in words: open, pay, please check, or not yet. Never an accusation. */
export function gvAnswerHtml(a: GtAnswer, t: GvT, money: (n: number) => string): string {
  const why = [...a.flags.map((f) => GV_FLAG[f]), a.why ? GV_WHY[a.why] : undefined].filter((k, i, l): k is string => !!k && l.indexOf(k) === i).map((k) => t(k)).join(" ");
  if (a.answer === "open") return noticeHtml(t, { level: "success", text: t("ga_go") });
  if (a.answer === "pay") return `<p class="due"><strong>${gvEsc(t("ga_to_pay", { amount: money(a.due) }))}</strong></p>`;
  const say = t(a.answer === "stop" ? "ga_no" : "ga_look");
  return alertNoteHtml(t, a.answer === "stop" || !why ? { word: "please_check", text: say, ...(why ? { how: why } : {}) } : { word: "please_check", text: why, how: say });
}
/** What a lane's sign says: the word, its shape and its tone. The sign over the lane and the control room say it alike. */
export function gvSign(sign: "closed" | "go" | "full" | "pay" | "welcome" | "wait", x: { due: number; urgent: boolean; dir: "in" | "out" }, t: GvT, money: (n: number) => string): { word: string; icon: string; tone: "calm" | "go" | "stop" | "wait" } {
  if (x.urgent) return { word: t("ga_s_clear"), icon: "ui-warning", tone: "stop" };
  if (sign === "go") return { word: t("ga_s_go"), icon: "ui-go-straight", tone: "go" };
  if (sign === "pay") return { word: t("ga_s_pay", { amount: money(x.due) }), icon: "ui-float", tone: "calm" };
  if (sign === "wait") return { word: t("ga_s_wait"), icon: "ui-clock", tone: "wait" };
  if (sign === "full" || sign === "closed") return { word: t(sign === "full" ? "ga_s_full" : "ppl_counter_closed"), icon: "ui-close", tone: "stop" };
  return { word: t(x.dir === "in" ? "welcome" : "thanks"), icon: "ui-go-straight", tone: "calm" };
}
/** The same amount as it is typed back into the box. */
export function gvTyped(minor: number, decimals: number): string { const s = String(minor).padStart(decimals + 1, "0"); return decimals ? `${s.slice(0, -decimals)}.${s.slice(-decimals)}` : s; }
/** The notes a driver is likely to hand over: the exact amount, then the next round amounts above it. */
export function gvNotes(due: number): number[] {
  const out = [due]; for (let k = 1; out.length < 4 && k < 1e12; k *= 10) for (const m of [1, 2, 5]) { const n = Math.ceil(due / (m * k)) * m * k; if (n > out[out.length - 1]! && String(n).replace(/0+$/, "").length === 1 && out.length < 4) out.push(n); }
  return out;
}
/** One line of the passages list. */
export function gvPassedHtml(p: GtPassed, t: GvT, clock: (s: number) => string, money: (n: number) => string, who: string, by: string, chip = ""): string {
  const sub = [who, p.price ? money(p.price) : "", by ? t("ga_by", { name: by }) : "", p.reason].filter(Boolean).map(gvEsc).join(" · ");
  return `<div class="row"><div><strong>${gvEsc(t(p.dir === "in" ? "ga_l_in" : "ga_l_out", { time: clock(p.t) }))}</strong>${sub ? `<span class="sub">${sub}</span>` : ""}</div>${chip}</div>`;
}
