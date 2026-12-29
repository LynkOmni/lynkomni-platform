/** Two things by hand on LynkOmni's own support desk (SUPPORT; services/support_mail.py is the cloud's side): the emails no ticket was made of,
 *  only for a lead, and a question a helper writes down for somebody who asked in person, answered by email. General help only: nothing
 *  about an account is ever answered to an address alone. Words: ohm_ and ohb_, as on a business's own desk. Acts are sas:<what>:<id>. */
import { emailFieldHtml } from "./emailfield.js";
import type { EmailValue } from "./emailfield.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import type { LiveSupport } from "./supportlive.js";

export type SasWhy = "automatic" | "list" | "no_person" | "empty" | "too_many";
export interface SasMail { id: number; from: string; subject: string; text: string; why: SasWhy; at: number }
export interface SasState { mails: SasMail[]; days: number; /** The set-aside emails are open. */ shows: boolean; ask: { email: EmailValue; text: string; tried: boolean } | null; msg: Notice | null }
export const newSasState = (mails: SasMail[] = [], days = 30): SasState => ({ mails, days, shows: false, ask: null, msg: null });
interface SasLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; when: (at: number) => string }
const SAS_WHY: Readonly<Record<SasWhy, string>> = { automatic: "ohm_w_auto", no_person: "ohm_w_auto", list: "ohm_w_list", empty: "ohm_w_empty", too_many: "ohm_w_many" };
const sasBtn = (L: SasLook, act: string, key: string, cls = "", more = ""): string => `<button type="button" class="btn${cls ? ` ${cls}` : ""}" data-act="${act}"${more}>${L.esc(L.t(key))}</button>`;

export function supportAsideHtml(L: SasLook, s: SasState, lead: boolean): string {
  const { t, esc } = L, A = s.ask, said = s.msg ? noticeHtml(t, s.msg) : "";
  if (A) return `${said}<article class="sud-block sas" data-form><h3>${esc(t("ohb_for"))}</h3><p>${esc(t("ohb_for_rule"))}</p>${emailFieldHtml({ t }, { id: "sasMail", label: t("ohr_w_email"), text: A.email.text, submitted: A.tried, dataIn: "sas:email" })}
    <label class="field" for="sasText"><span>${esc(t("ohv_text"))}</span><textarea id="sasText" rows="3" data-must data-must-say="${esc(t("sup_text_missing"))}" data-in="sas:text" data-draft="support:for" placeholder="${esc(t("sup_text_hint"))}">${esc(A.text)}</textarea></label>${A.tried && !A.text.trim() ? noticeHtml(t, { level: "error", text: t("sup_text_missing"), fix: { label: t("ohv_text"), focus: "sasText" } }) : ""}
    <div class="sud-acts">${sasBtn(L, "sas:save", "sow_save", "", " data-send")}${sasBtn(L, "sas:for", "sul_stay", "ghost")}</div></article>`;
  const list = s.shows && lead ? `<article class="sud-block sas"><h3>${esc(t("ohm_aside"))}</h3><p>${esc(s.mails.length ? t("ohm_aside_rule", { days: s.days }) : t("ohm_none"))}</p>${s.mails.length ? `<ul class="sas-list" data-order="fixed" data-why="time_size">${s.mails.map((x) => `<li class="sud-other"><p><strong dir="auto">${esc(x.subject || x.text.slice(0, 80) || x.from)}</strong> · <bdi dir="ltr">${esc(x.from)}</bdi></p><p>${esc(t(SAS_WHY[x.why]))} · ${esc(L.when(x.at))}</p>${x.text ? `<p dir="auto">${esc(x.text.slice(0, 200))}</p>` : ""}${x.subject || x.text ? `<div class="sud-acts">${sasBtn(L, `sas:make:${x.id}`, "ohm_make", "ghost")}</div>` : ""}</li>`).join("")}</ul>` : ""}</article>` : "";
  return `${said}<div class="sud-acts sas-bar">${sasBtn(L, "sas:for", "ohb_for", "ghost")}${lead ? sasBtn(L, "sas:aside", "ohm_aside", "ghost", ` aria-expanded="${s.shows}"`) : ""}</div>${list}`;
}
/** One press. The new ticket goes the way of every other: to who can solve it. */
export function supportAsideAct(H: LiveSupport, s: SasState, L: SasLook, me: string, online: boolean, lang: string, now: number, act: string): boolean {
  const [area, what = "", a = ""] = act.split(":"); if (area !== "sas") return false; const { t } = L; s.msg = null;
  if (what === "for") { s.ask = s.ask ? null : { email: { text: "", valid: false }, text: "", tried: false }; return true; }
  if (what === "aside") { s.shows = !s.shows; return true; }
  if (!online && (what === "save" || what === "make")) { s.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  const open = (from: string, text: string): boolean => { const r = H.open({ account: `mail-${from.trim().toLowerCase()}`, topic: "general", side: "internal", asks: "person", service: "", level: "help", lang, country: "", text, at: now }); if (!r.ok) return false; const c = H.find(r.id!)!; c.mail = { sure: true }; if (c.step === "assistant") H.person(c.id, now); H.assign(now); s.msg = { level: "success", text: `${t("sow_saved")} ${c.ref}` }; return true; };
  if (what === "save" && s.ask) { const A = s.ask; A.tried = true; if (A.email.valid && A.text.trim() && open(A.email.text, A.text.trim())) s.ask = null; return true; }
  if (what === "make" && H.helpers.some((h) => h.id === me && h.lead)) { const x = s.mails.find((y) => y.id === Number(a)); if (x && open(x.from, [x.subject, x.text].filter(Boolean).join("\n"))) s.mails = s.mails.filter((y) => y !== x); return true; }
  return true;
}
