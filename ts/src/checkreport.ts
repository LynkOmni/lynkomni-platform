/** LynkCheck's yearly report as everyone reads it (build section 12, table 117.16), drawn only here, on the status page and in the
 *  Control Center before it is approved. A hidden number is said in words, never left out. Words ctr_ (web/shell). */
import type { CtGroup, CtPublic, CtReport, CtShown } from "./checktrust.js";

export interface CtrLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; country: (code: string) => string }
const CTR_GROUP: Readonly<Record<CtGroup, string>> = { people: "ctr_g_people", businesses: "ctr_g_businesses", documents: "ctr_g_documents", tickets: "ctr_g_tickets", results: "ctr_g_results", devices: "ctr_g_devices", things: "ctr_g_things" };
export const ctrGroup = (g: string): string => CTR_GROUP[g as CtGroup] ?? "ctr_g_things";
const ctrDay = (L: CtrLook, day: number): string => new Intl.DateTimeFormat(L.lang, { dateStyle: "medium", timeZone: "UTC" }).format(day * 86_400_000);

/** public: with its day and edition; without them it is a draft (the page around it says so). */
export function checkReportHtml(L: CtrLook, r: CtReport, p?: Pick<CtPublic, "edition" | "reason" | "day">): string {
  const { t, esc } = L, num = (n: CtShown): string => esc(n === null ? t("ctr_few") : new Intl.NumberFormat(L.lang).format(n)), row = (w: string, n: CtShown): string => `<li><span>${esc(w)}</span><strong>${num(n)}</strong></li>`;
  const box = (w: string, rows: string): string => `<section class="ctr-box"><h3>${esc(w)}</h3><ul>${rows}</ul></section>`;
  const checks = (Object.keys(r.checks) as CtGroup[]).map((g) => box(t(ctrGroup(g)), row(t("ctr_passed"), r.checks[g]!.passed) + row(t("ctr_not"), r.checks[g]!.not_passed) + row(t("ctr_looked"), r.checks[g]!.look))).join("");
  const places = Object.entries(r.authority.countries).map(([c, n]) => row(L.country(c), n)).join("");
  return `<section class="ctr" aria-labelledby="ctrTitle"><h2 id="ctrTitle">${esc(t("ctr_title", { year: String(r.year) }))}</h2><p>${esc(t("ctr_lead"))}</p>
    ${p ? `<p class="ctr-small">${esc(t("ctr_public", { d: ctrDay(L, p.day) }))}${p.edition > 1 ? ` · ${esc(t("ctr_edition", { n: p.edition, why: p.reason }))}` : ""}</p>` : ""}
    <div class="ctr-cols">${checks}${box(t("ctr_wrong"), row(t("ctr_all"), r.wrong.asked) + row(t("ctr_changed"), r.wrong.changed) + row(t("ctr_in_time"), r.wrong.in_time))}${box(t("ctr_auth"), row(t("ctr_received"), r.authority.total.received) + row(t("ctr_answered"), r.authority.total.answered) + row(t("ctr_refused"), r.authority.total.refused) + places)}
    ${box(t("ctr_fair"), row(t("ctr_fair_n"), r.fairness.looked) + row(t("ctr_changed_things"), r.fairness.mended) + row(t("ctr_stolen"), r.stolen))}</div><p class="ctr-small">${esc(t("ctr_rule"))}</p></section>`;
}
