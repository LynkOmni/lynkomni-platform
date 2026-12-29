/** What the hiring team reads beyond a profile (build section 8B): the words for this job, work and school the person wrote down, their CV file,
 *  and the change to an offer they ask for. Drawn only here, for the desk and the person alike. Words jd_ in web/jobsdesk. */
import type { JbApp, JbJob, JbOffer, JbPast, JbShares } from "./jobslive.js";
import { juBtn, juRow } from "./jobsui.js";
import type { JuLook } from "./jobsui.js";

/** One line of work or school: what, where and when. */
export const jcLine = (L: JuLook, x: JbPast): string => [x.what, x.where, x.to ? `${L.date(x.from)} – ${L.date(x.to)}` : L.t("jc_since", { day: L.date(x.from) }), x.words].filter(Boolean).join(" · ");
/** A language, with how well it is spoken where the person said it. */
export const jcLang = (L: JuLook, l: string, g: Partial<JbShares>): string => (g.speak?.[l] ? `${L.language(l)} (${L.t(`jf_lv_${g.speak[l]}`)})` : L.language(l));
const jcList = (L: JuLook, l: readonly string[]): string => `<ul class="jo-list" data-names="off">${l.map((x) => `<li><bdi>${L.esc(x)}</bdi></li>`).join("")}</ul>`;

export function jcGave(L: JuLook, a: JbApp, g: Partial<JbShares>): string {
  return `${g.letter ? `<h3>${L.esc(L.t("jd_letter_got"))}</h3><p data-names="off" dir="auto">${L.esc(g.letter)}</p>` : ""}${g.past?.length ? `<h3>${L.esc(L.t("jd_past_got"))}</h3>${jcList(L, g.past.map((x) => jcLine(L, x)))}` : ""}${g.refs?.length ? `<h3>${L.esc(L.t("jd_refs"))}</h3><ul class="jo-parts">${g.refs.map((x) => `<li><strong data-names="off" dir="auto">${L.esc(x.name)}</strong><span class="jo-note" data-names="off" dir="auto">${L.esc(x.how)}</span><span data-names="off" dir="auto">${L.esc(x.words)}</span></li>`).join("")}</ul>` : ""}${g.file ? `<h3>${L.esc(L.t("jd_cv"))}</h3><p><bdi data-names="off">${L.esc(g.file.name)}</bdi></p>${juRow([juBtn(L, `jd:cv:${a.id}`, "jd_cv_open", "", g.file.name)])}` : ""}`;
}
/** The change a person asks for, in one line. */
export function jcAsks(L: JuLook, o: JbOffer, j: JbJob): string { const x = o.asked!; return [x.amount !== null ? L.t(`jo_per_${j.pay.per}`, { pay: L.money(x.amount, j.pay.currency) }) : "", x.start ? L.t("jo_starts", { day: L.date(x.start) }) : "", x.words].filter(Boolean).join(" · "); }
