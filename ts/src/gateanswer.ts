/** What a gate answers to whoever is in front of it, at the lane booth and on the guard's phone (GATE UPDATE 90; LIVE ALERTS). Open and pay
 *  are the app's own words; anything a person has to look at is a live alert that says Please check, never an app warning and never an
 *  accusation. Words live in web/gate (prefix ga_) and web/alerts. */
import { alertNoteHtml } from "./alertcard.js";
import { noticeHtml } from "./errorbox.js";
import type { GtAnswer, GtFlag } from "./gatelive.js";

type GnT = (k: string, v?: Record<string, string | number>) => string;
const gnEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const GN_FLAG: Record<GtFlag, string> = { plate_unsure: "ga_f_unsure", passback: "ga_f_same_way", watch_list: "ga_f_watch", tailgate: "ga_f_tailgate", cloned_tag: "ga_f_cloned", tag_plate_differ: "ga_f_differ", overweight: "ga_f_heavy", dangerous_goods: "ga_f_goods", below_zero: "ga_f_below", no_payment: "ga_f_unpaid", overstay: "ga_f_over" };
const GN_WHY: Record<string, string> = { not_known: "ga_w_not_known", full: "ga_w_full", no_ticket: "ga_w_no_ticket", ticket_unknown: "ga_w_no_ticket", ticket_used: "ga_w_used", pass_used: "ga_w_used", pass_ended: "ga_w_ended", ended: "ga_w_ended", pass_early: "ga_w_early", pass_unknown: "ga_w_unknown", pass_cancelled: "ga_w_ended" };
/** Every sign at a lane, in words, for the control room: something to look at, never an accusation. */
export const gnSigns = (signs: readonly GtFlag[], t: GnT): string => signs.map((f) => t(GN_FLAG[f])).join(" ");
export function gvAnswerHtml(a: GtAnswer, t: GnT, money: (n: number) => string): string {
  const why = [...a.flags.map((f) => GN_FLAG[f]), a.why ? GN_WHY[a.why] : undefined].filter((k, i, l): k is string => !!k && l.indexOf(k) === i).map((k) => t(k)).join(" ");
  if (a.answer === "open") return noticeHtml(t, { level: "success", text: t("ga_go") });
  if (a.answer === "pay") return `<p class="due"><strong>${gnEsc(t("ga_to_pay", { amount: money(a.due) }))}</strong></p>`;
  const what = t(a.answer === "stop" ? "ga_no" : "ga_look"); return alertNoteHtml(t, why ? { word: "please_check", text: why, how: what } : { word: "please_check", text: what });
}
