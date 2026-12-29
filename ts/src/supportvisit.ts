/** Asking for help without an account (SUPPORT 14.12), on LynkOmni's own support page and on a business's help desk: what happened and an
 *  email address, nothing else. General help is answered by email; anything about an account gets the same words every time, so nobody
 *  learns whether an account exists; danger shows the emergency words first. Words: prefix sow_v_ and sup_text. Acts are sv:send. */
import { emailFieldHtml } from "./emailfield.js";
import type { EmailValue } from "./emailfield.js";
import { alertNoteHtml } from "./alertcard.js";
import { noticeHtml } from "./errorbox.js";
import { scVisitor } from "./supportcare.js";
import type { SuTopic } from "./supportlive.js";

export interface SvState { text: string; email: EmailValue; tried: boolean; answer: "" | "general" | "sign_in" | "urgent" }
export const newSvState = (): SvState => ({ text: "", email: { text: "", valid: false }, tried: false, answer: "" });
interface SvView { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string }
export function visitorHtml(L: SvView, A: SvState): string {
  const { t, esc } = L, said = A.answer === "" ? "" : A.answer === "urgent" ? alertNoteHtml(t, { word: "take_care", text: t("sow_v_urgent"), how: t("sow_v_ok") }) : noticeHtml(t, A.answer === "general" ? { level: "success", text: t("sow_v_ok") } : { level: "info", text: t("sow_v_sign") });
  return `<section class="sup-card" data-form>${said}
    <label class="sup-field" for="svText"><span>${esc(t("sow_v_text"))}</span><textarea id="svText" rows="3" data-must data-must-say="${esc(t("sup_text_missing"))}" data-in="sv:text" data-draft="support:visitor" placeholder="${esc(t("sup_text_hint"))}">${esc(A.text)}</textarea></label>
    ${A.tried && A.text.trim() === "" ? noticeHtml(t, { level: "error", text: t("sup_text_missing"), fix: { label: t("sow_v_text"), focus: "svText" } }) : ""}
    ${emailFieldHtml({ t }, { id: "svEmail", label: t("sow_v_email"), text: A.email.text, submitted: A.tried, dataIn: "sv:email" })}
    <div class="sup-btns"><button type="button" class="sup-primary" data-act="sv:send" data-send>${esc(t("sup_start"))}</button></div></section>`;
}
/** Send: nothing leaves until something is written and the address is right. True: draw again. */
export function visitorAct(A: SvState, act: string, topic: SuTopic = "general"): boolean {
  if (act !== "sv:send") return false; A.tried = true; A.answer = ""; if (A.text.trim() === "" || !A.email.valid) return true;
  A.answer = scVisitor(A.email.text, A.text, topic); A.text = ""; A.tried = false; return true;
}
