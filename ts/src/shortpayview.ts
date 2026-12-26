/** What the QR code of a printed receipt, invoice or quote opens (blueprint 110.6 and 110.9; section 9): the business, the amount,
 *  the day and the state, and Continue to pay for an invoice that is still owed. Never who the customer is or what was bought. A
 *  wrong, an unknown and a private number look the same. The facts come from services/short_pay.py; words: web/checkout (ck_p_). */
import type { CkLook } from "./checkoutview.js";
import { noticeHtml } from "./errorbox.js";

export interface SpView {
  state: "open" | "not_found" | "wait"; kind: "r" | "i" | "q" | "s"; shop: string; amount: number; online: boolean; payReady: boolean;
  /** the printed number, what is still owed, the day (already written for the reader) and the paper's own state */
  number?: string; due?: number; day?: string; every?: number; st: string;
  /** the number the person typed, and the minutes left to wait */
  typed: string; wait?: number; soonHtml: string;
}
const spClosed = (st: string): boolean => ["paid", "void", "credited", "written_off"].includes(st);
/** The box for the number on the paper, for when the square code cannot be read. */
function spType(v: SpView, o: CkLook): string {
  const off = v.online && v.state !== "wait" ? "" : " disabled";
  return `<div class="ck-field"><label for="ckPaper">${o.esc(o.t("ck_p_type"))}</label><input id="ckPaper" data-in="ck:paper" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" value="${o.esc(v.typed)}" placeholder="LOINV-1234-5678-9015"></div><div class="ck-acts"><button type="button" class="${o.btn.primary}" data-act="ck:paper"${off}>${o.esc(o.t("ck_open"))}</button></div>`;
}
export function spPaperHtml(v: SpView, o: CkLook): string {
  const { t, esc } = o, safe = `<p class="ck-note ck-safe">${o.icon("ui-lock")}<span>${esc(t("ck_p_private"))}</span></p>`, offline = v.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") });
  if (v.state !== "open") {
    const why = v.state === "wait" ? noticeHtml(t, { level: "warning", text: t("ck_p_wait"), how: t("ck_p_wait_how", { n: v.wait ?? 0 }) }) : noticeHtml(t, { level: "error", text: t("ck_p_none"), how: t("ck_p_none_how") });
    return `<section class="ck-card">${why}${spType(v, o)}${offline}${safe}</section>`;
  }
  const row = (k: string, val: string, cls = ""): string => `<div${cls ? ` class="${cls}"` : ""}><dt>${esc(t(k))}</dt><dd>${esc(val)}</dd></div>`;
  const part = v.kind === "i" && !spClosed(v.st) && v.due !== undefined && v.due < v.amount;
  const sums = `<dl class="ck-sums">${v.number ? row("ck_p_no", v.number) : ""}${row("ck_total", o.money(v.amount), "ck-total")}${part ? row("ck_due", o.money(v.due ?? 0), "ck-due") : ""}${v.kind === "r" && v.day ? row("ck_p_day", v.day) : ""}</dl>`;
  const when = v.kind === "i" && !spClosed(v.st) && v.day ? `<p class="ck-note">${esc(t("ck_p_due_on", { date: v.day }))}</p>` : v.kind === "s" && v.every ? `<p class="ck-note">${esc(t("ck_p_every", { n: v.every }))}</p>` : "";
  const says: Record<string, ["success" | "info" | "warning", string]> = {
    r_real: ["success", "ck_p_real"], r_voided: ["warning", "ck_p_voided"], i_paid: ["success", "ck_st_paid"], i_closed: ["info", "ck_p_closed"], q_open: ["info", "ck_p_quote_open"], q_accepted: ["success", "ck_p_quote_done"],
    s_active: ["success", "ck_c_on"], s_paused: ["info", "ck_p_s_paused"], s_cancelled: ["info", "ck_c_stopped"] };
  const say = v.kind === "i" ? (v.st === "paid" ? says["i_paid"] : spClosed(v.st) ? says["i_closed"] : undefined) : says[`${v.kind}_${v.st}`];
  const pay = v.kind === "i" && !say ? (v.payReady ? `${offline}<div class="ck-acts"><button type="button" class="${o.btn.primary}" data-act="ck:paypaper"${v.online ? "" : " disabled"}>${esc(t("ck_continue"))}</button></div>` : v.soonHtml) : "";
  const note = say ? noticeHtml(t, { level: say[0], text: t(say[1]) }) : "";
  return `<section class="ck-card"><header class="ck-head"><p class="ck-from">${esc(t("ck_from", { shop: v.shop }))}</p><h1>${esc(t({ r: "ck_p_t_r", i: "ck_p_t_i", q: "ck_p_t_q", s: "ck_p_t_s" }[v.kind]))}</h1></header>${sums}${when}${note}${pay}${safe}</section>`;
}
