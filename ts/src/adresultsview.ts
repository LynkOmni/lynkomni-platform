/** The result page of LynkAds (build section 12): every campaign by platform, by campaign and by day, for a period beside the one before it,
 *  and the orders that really came beside what each platform says. Drawn only here, on ts/src/adresults.ts; print, PDF, Word, Excel and CSV
 *  come from the same figures. Words adp_. */
import { adResultTable, adResultTotal } from "./adresults.js";
import type { AdResultRow, AdRun } from "./adresults.js";
import { outputsHtml } from "./outputs.js";
import type { DocCell, OutDoc } from "./outputs.js";

export interface AdrLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; locale: string; btn: { primary: string; secondary: string }; money: (cents: number) => string; day: (day: number) => string }
export interface AdrData { runs: readonly AdRun[]; names: Readonly<Record<string, string>>; today: number; span: number; /** by platform: orders counted by LynkOmni's own books, and what the platform says */ orders: Readonly<Record<string, readonly [number, number]>>; platform: (k: string) => string }
export const AD_SPANS = [7, 14, 30] as const;

export function adResultsHtml(L: AdrLook, d: AdrData): { html: string; doc: OutDoc } {
  const { t, esc } = L, b = d.today, a = b - d.span + 1, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), cell = (cents: number | null): DocCell => (cents === null ? "–" : { text: L.money(cents), minor: cents, decimals: 2 });
  const now = adResultTotal(d.runs, a, b), was = adResultTotal(d.runs, 2 * a - b - 1, a - 1), text = (c: DocCell): string => (typeof c === "string" ? c : c.text);
  const table = (first: string, rows: AdResultRow[], name: (k: string | number) => string): { head: string[]; rows: DocCell[][]; num: number[] } => ({
    head: [t(first), t("adp_spent"), t("adp_o_results"), t("adp_r_each")],
    rows: rows.map(([k, s, n, e]) => [name(k), cell(s), num(n), cell(e)]), num: [1, 2, 3] });
  const days = adResultTable(d.runs, "day", a, b), top = Math.max(1, ...days.map((r) => r[1]));
  const parts: [string, ReturnType<typeof table>][] = [["adp_r_by_platform", table("adp_where", adResultTable(d.runs, "platform", a, b), (k) => d.platform(String(k)))], ["adp_r_orders", { head: [t("adp_where"), t("adp_r_orders"), t("adp_r_says")], rows: Object.entries(d.orders).map(([k, [n, m]]) => [d.platform(k), num(n), num(m)]), num: [1, 2] }], ["adp_r_by_campaign", table("adp_name", adResultTable(d.runs, "campaign", a, b), (k) => d.names[k] ?? String(k))], ["adp_r_by_day", table("adp_r_day", days, (k) => L.day(Number(k)))]];
  const draw = ([word, x]: (typeof parts)[number]): string => `<h3>${esc(t(word))}</h3>${word === "adp_r_by_day" ? `<div class="ad-days" aria-hidden="true">${days.map((r) => `<span style="block-size:${Math.max(2, Math.round((r[1] * 100) / top))}%"></span>`).join("")}</div>` : ""}
      ${x.rows.length ? `<div class="ad-table" tabindex="0" role="region" aria-label="${esc(t(word))}"><table class="of-table"><thead><tr>${x.head.map((h, i) => `<th scope="col"${x.num.includes(i) ? ' class="of-num"' : ""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${x.rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td class="of-num">${esc(text(c))}</td>` : `<th scope="row" dir="auto" data-names="off">${esc(text(c))}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>` : `<p class="sv-note">${esc(t("adp_r_none"))}</p>`}`;
  const line = (word: string, x: readonly [number, number, number | null], v: Record<string, string | number> = {}): string => `<li><span class="sv-main"><span class="sv-nm">${esc(t(word, v))}</span><span class="sv-sub">${esc(t("adp_o_results"))}: ${num(x[1])}${x[2] === null ? "" : ` · ${esc(t("adp_r_each"))}: ${esc(L.money(x[2]))}`}</span></span><strong>${esc(L.money(x[0]))}</strong></li>`;
  const about = `${L.day(a)} – ${L.day(b)}`;
  const doc: OutDoc = { title: t("adp_o_results"), about: [about], lang: L.lang, dir: new Intl.Locale(L.lang === "sr-Latn" ? "sr" : L.lang).maximize().script?.match(/^(Arab|Hebr|Thaa|Syrc)$/) ? "rtl" : "ltr", file: `${t("adp_o_results")}-${about}`, sections: parts.map(([w, x]) => ({ heading: t(w), table: x })) };
  const html = `<div class="sv-chips" role="group" aria-label="${esc(t("adp_dates"))}">${AD_SPANS.map((n) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${n === d.span}" data-act="adp:o_span:${n}">${esc(t("adp_r_last", { n: num(n) }))}</button>`).join("")}</div>
    <ul class="sv-rows">${line("adp_r_last", now, { n: num(d.span) })}${line("adp_r_before", was, { n: num(d.span) })}</ul>${parts.map(draw).join("")}<p class="sv-note">${esc(t("adp_few", { n: 5 }))}</p>${outputsHtml((k) => t(k), esc, "adp:o_out", L.btn.secondary)}`;
  return { html, doc };
}
