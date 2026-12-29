/** What every LynkJobs screen draws the same way (build section 8B): buttons, cards, the pay as people say it and the place. */
import type { JbJob } from "./jobslive.js";

export interface JuLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; online: boolean;
  money: (minor: number, currency: string) => string; date: (day: string) => string; when: (sec: number) => string; num: (n: number) => string; country: (code: string) => string; language: (code: string) => string }

export const juBtn = (L: JuLook, act: string, key: string, cls = "", name = "", more = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}"${name ? ` aria-label="${L.esc(`${L.t(key)}: ${name}`)}"` : ""}${more}>${L.esc(L.t(key))}</button>`;
export const juP = (L: JuLook, s: string, cls = "jo-note"): string => `<p class="${cls}">${L.esc(s)}</p>`;
export const juRow = (cells: string[]): string => (cells.some(Boolean) ? `<div class="jo-btns">${cells.filter(Boolean).join("")}</div>` : "");
export const juCard = (inner: string, more = ""): string => `<section class="jo-card"${more}>${inner}</section>`;
/** The pay as people say it: from, to and for what time. */
export function juPay(L: JuLook, j: Pick<JbJob, "pay">): string { const p = j.pay; if (p.per === "none") return L.t("jo_no_pay"); return L.t(`jo_per_${p.per}`, { pay: p.min === p.max ? L.money(p.min, p.currency) : `${L.money(p.min, p.currency)} – ${L.money(p.max, p.currency)}` }); }
export const juPlace = (L: JuLook, j: Pick<JbJob, "where" | "country" | "town">): string => (j.where === "remote" ? `${L.t("jo_w_remote")} · ${L.country(j.country)}` : [j.town, L.country(j.country), ...(j.where === "hybrid" ? [L.t("jo_w_hybrid")] : [])].join(" · "));
