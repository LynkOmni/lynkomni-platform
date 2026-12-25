/** How a ticket's time stands, as a label (LIVE ALERTS, owner 24 December 2026; catalog/alerts.v1.json). A live ticket that is late says
 *  Overdue and one that nears its time says At risk, both orange: red is only for "now", which here means a topic that goes straight to
 *  a person, such as someone in danger. What is already over (answered late, solved late) is history, not an alert, and stays a plain
 *  word. Every desk and board of LynkSupport draws these labels only here. */
import { alertNoteHtml, alertTagHtml } from "./alertcard.js";
import type { SuCase, SuClock } from "./supportlive.js";

type T = (k: string, v?: Record<string, string | number>) => string;
type Esc = (v: string) => string;

/** The label of one clock; `over`: that part of the ticket has ended, so nothing calls for anyone any more. */
export function supMarkHtml(t: T, esc: Esc, state: SuClock["state"], over = false): string {
  if (!over && state === "missed") return alertTagHtml(t, "overdue");
  if (!over && state === "at_risk") return alertTagHtml(t, "check_due", t("sud_c_at_risk"));
  return `<span class="sud-chip${state === "met" ? " sud-met" : ""}">${esc(t(`sud_c_${state}`))}</span>`;
}
/** How many are near their time and how many are late; at nought the word stays, without the colour. */
export function supCountsHtml(t: T, esc: Esc, risk: number, late: number): string {
  const one = (word: "overdue" | "check_due", name: string, n: number): string => { const x = `${name}: ${n}`; return n ? alertTagHtml(t, word, x) : `<span class="sud-chip">${esc(x)}</span>`; };
  return `${one("check_due", t("sud_c_at_risk"), risk)} ${one("overdue", t("al_overdue"), late)}`;
}
/** A topic that goes straight to a person. */
export const supUrgentHtml = (t: T): string => alertTagHtml(t, "urgent");
/** Someone is in danger: the first thing the helper reads on an open ticket. */
export const supDangerHtml = (t: T, c: Pick<SuCase, "issue" | "step">): string => c.issue === "in_danger" && (c.step === "waiting" || c.step === "assigned" || c.step === "waiting_for_person") ? alertNoteHtml(t, { word: "urgent", text: t("sup_is_in_danger") }) : "";
