/** Email as a way into a business's own help desk, as the business sees it (SUPPORT; services/own_help_mail.py is the cloud's side): the address customers write to,
 *  how to forward one's own support address to it, and the emails no ticket was made of. Drawn inside the desk's set-up; words prefix ohm_. */
import { copyFieldHtml } from "./copyfield.js";
import { noticeHtml } from "./errorbox.js";

type OhmT = (k: string, v?: Record<string, string | number>) => string;
export type OhmWhy = "automatic" | "list" | "no_person" | "empty" | "too_many";
export interface OhmAside { id: number; from: string; subject: string; text: string; why: OhmWhy; at: string }
/** What the cloud says: an address for each brand (none before the business has its handle), and what was set aside, newest first. */
export interface OhmState { addresses: readonly { brand: string; address: string }[]; aside: OhmAside[]; days: number }
const OHM_WHY: Readonly<Record<OhmWhy, string>> = { automatic: "ohm_w_auto", no_person: "ohm_w_auto", list: "ohm_w_list", empty: "ohm_w_empty", too_many: "ohm_w_many" };

export function ownMailHtml(t: OhmT, esc: (s: string) => string, m: OhmState): string {
  const many = m.addresses.length > 1;
  return `<p>${esc(t("ohm_rule"))}</p><section class="sup-sec"><h2>${esc(t("ohr_w_email"))}</h2>${m.addresses.length ? m.addresses.map((a) => `${many ? `<p><strong dir="auto">${esc(a.brand)}</strong></p>` : ""}${copyFieldHtml(t, { name: many ? `${t("ohr_w_email")}, ${a.brand}` : t("ohr_w_email"), value: a.address })}`).join("") + `<p>${esc(t("ohm_forward"))}</p>` : `<p>${esc(t("ohm_no_address"))}</p>`}</section>
    <section class="sup-sec"><h2>${esc(t("ohm_aside"))}</h2><p>${esc(m.aside.length ? t("ohm_aside_rule", { days: m.days }) : t("ohm_none"))}</p>${m.aside.length ? `<ul class="sup-list" data-order="fixed" data-why="time_size">${m.aside.map((x) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${esc(x.subject || x.text.slice(0, 80) || x.from)}</span><span><bdi dir="ltr">${esc(x.from)}</bdi></span><span>${esc(t(OHM_WHY[x.why]))} · ${esc(x.at)}</span>${x.text ? `<span dir="auto">${esc(x.text.slice(0, 200))}</span>` : ""}${x.subject || x.text ? `<div class="sup-btns"><button type="button" data-act="ohm:make:${x.id}">${esc(t("ohm_make"))}</button></div>` : ""}</li>`).join("")}</ul>` : ""}</section>`;
}
/** On the ticket of a sender the delivery partner could not prove. */
export const ohmUnsure = (t: OhmT): string => noticeHtml(t, { level: "warning", text: t("ohm_unsure"), how: t("ohm_unsure_how") });
