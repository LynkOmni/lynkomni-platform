/** LynkSafety's yearly report on screen, drawn only here: on the staff desk (ts/src/safetydeskview.ts) before two people approve it, and on the public
 *  safety page once they have. Real counts from the desk's own totals, anything under 5 hidden. Words sz_, crv_reason and lrv_b_again. */
import { SAFETY_RULES } from "./safety.generated.js";
import type { SaDecision, SaReason } from "./safetylive.js";
import type { SzYear } from "./safetydesk.js";

export const SZ_WHY: Readonly<Record<SaReason, string>> = { danger: "sz_r_danger", child: "sz_r_child", threat: "sz_r_threat", sexual: "sz_r_sexual", hate: "sz_r_hate", scam: "sz_r_scam", fake: "sz_r_fake", privacy: "sz_r_privacy", job_fee: "sz_r_job", pay_outside: "sz_r_outside", illegal: "sz_r_illegal", counterfeit: "sz_r_copy", copying: "sz_r_work", unfair: "sz_r_unfair", untrue: "sz_r_untrue", spam: "sz_r_spam", other: "sz_r_other" };
export const SZ_DO: Readonly<Record<SaDecision, string>> = { no_action: "sz_d_none", warn: "sz_d_warn", hide: "sz_m_hide", remove: "sz_d_remove", limit: "sz_d_limit", close_account: "sz_d_close" };

/** The yearly report as everyone reads it: real counts, anything under 5 hidden. */
export function szYearHtml(L: { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string }, y: SzYear): string {
  const { t, esc } = L, x = y.totals, num = (n: number | null | undefined): string => (n === null || n === undefined ? t("sz_few") : new Intl.NumberFormat(L.lang).format(n)), row = (w: string, n: number | null | undefined): string => `<li><span>${esc(t(w))}</span><strong>${esc(num(n))}</strong></li>`;
  const why = (Object.keys(x.byReason) as SaReason[]).sort((a, b) => x.byReason[b]! - x.byReason[a]! || (a < b ? -1 : 1));
  return `<h3>${esc(new Intl.NumberFormat(L.lang, { useGrouping: false }).format(y.year))}</h3>${y.reason ? `<p data-names="off">${esc(y.reason)}</p>` : ""}<ul class="cc-rows">${row("sz_y_reports", x.reports)}${row("sz_y_hours", x.medianHours)}${row("lrv_b_again", x.appeals)}${row("sz_y_back", x.restored)}</ul>
    ${why.length ? `<h3>${esc(t("crv_reason"))}</h3><ul class="cc-rows" data-order="fixed" data-why="most_used">${why.map((r) => row(SZ_WHY[r], x.byReason[r])).join("")}</ul>` : ""}<h3>${esc(t("sz_decision"))}</h3><ul class="cc-rows" data-order="fixed" data-why="steps">${(Object.keys(SAFETY_RULES.decisions) as SaDecision[]).map((d) => row(SZ_DO[d], x.decisions[d])).join("")}</ul>`;
}
