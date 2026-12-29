/** The calendar of adverts, busy days and the ceilings for one day and one month (LynkAds; build section 12), on ts/src/adplan.ts. Drawn only here,
 *  inside Your adverts. Words adp_pl_. */
import { AD_BUSY, AD_TIMES, adAhead, adClashes } from "./adplan.js";
import type { AdBusy, AdRun } from "./adplan.js";
import { noticeHtml } from "./errorbox.js";

export interface AdplLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string }; money: (cents: number) => string; day: (day: number) => string }
export const AD_WEEKS = 4;
/** Four weeks of adverts: each one as a line over the days, the money of each week, and own adverts that make each other dearer. */
export function adCalendarHtml(L: AdplLook, runs: readonly AdRun[], names: Readonly<Record<string, string>>, platform: (k: string) => string, first: number, today: number): string {
  const { t, esc } = L, n = AD_WEEKS * 7, on = runs.filter((r) => r.start < first + n && r.end >= first), days = adAhead(runs, first, n), pct = (d: number): number => Math.round((d * 1000) / n) / 10;
  const btn = (act: string, word: string): string => `<button type="button" class="${L.btn.secondary}" data-act="adp:o_cal:${act}">${esc(t(word))}</button>`;
  return `<h2>${esc(t("adp_pl_calendar"))}</h2><p><strong>${esc(`${L.day(first)} – ${L.day(first + n - 1)}`)}</strong></p><p class="sv-btns">${first > today ? btn("back", "adp_pl_earlier") : ""}${btn("on", "adp_pl_later")}</p>
    ${on.length ? `<ul class="sv-rows ad-cal">${on.map((r) => { const a = Math.max(0, r.start - first), b = Math.min(n, r.end - first + 1);
      return `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(names[r.id] ?? "")}</span><span class="sv-sub">${esc(`${L.day(r.start)} – ${L.day(r.end)} · ${L.money(r.total)}`)}</span><span class="ad-line" aria-hidden="true"><i style="inset-inline-start:${pct(a)}%;inline-size:${pct(b - a)}%"></i>${r.busy.filter(([x, y]) => y >= first && x < first + n).map(([x, y]) => `<b style="inset-inline-start:${pct(Math.max(0, x - first))}%;inline-size:${pct(Math.min(n, y - first + 1) - Math.max(0, x - first))}%"></b>`).join("")}</span></span></li>`; }).join("")}</ul>
      <h3>${esc(t("adp_all"))}</h3><ul class="sv-rows">${Array.from({ length: AD_WEEKS }, (_, w) => `<li><span class="sv-main"><span class="sv-nm">${esc(`${L.day(first + w * 7)} – ${L.day(first + w * 7 + 6)}`)}</span></span><span class="ad-num"><strong>${esc(L.money(days.slice(w * 7, w * 7 + 7).reduce((s, d) => s + d[2], 0)))}</strong></span></li>`).join("")}</ul>` : `<p class="sv-note">${esc(t("adp_none"))}</p>`}
    ${adClashes(on).map(([a, b, k]) => noticeHtml(t, { level: "info", text: t("adp_pl_clash", { a: names[a] ?? "", b: names[b] ?? "", name: k.map(platform).join(", ") }) })).join("")}`;
}
/** Let the money go day by day, and give busy days more of it. */
export function adBusyHtml(L: AdplLook, pace: boolean, busy: AdBusy, form: { b1: string; b2: string; bx: string }): string {
  const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), box = (id: string, word: string, k: string, v: string): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><input class="text" type="date" id="${id}" data-in="adp:o_${k}" placeholder="" value="${esc(v)}" autocomplete="off"></label>`;
  return `<label class="ad-tick" for="adoPace"><input type="checkbox" id="adoPace" data-act="adp:o_pace"${pace ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${esc(t("adp_pl_pace"))}</span><span class="sv-sub">${esc(t("adp_pl_pace_h"))}</span></span></label>${pace ? `<h3>${esc(t("adp_pl_busy"))}</h3>
    ${busy.length ? `<ul class="sv-rows">${busy.map(([a, b, x], n) => `<li><span class="sv-main"><span class="sv-nm">${esc(`${L.day(a)} – ${L.day(b)}`)}</span><span class="sv-sub">× ${num(x)}</span></span><button type="button" class="${L.btn.secondary}" data-act="adp:o_busy_off:${n}" aria-label="${esc(`${t("adp_c_remove")}: ${L.day(a)}`)}">${esc(t("adp_c_remove"))}</button></li>`).join("")}</ul>` : ""}
    ${busy.length < AD_BUSY ? `<div class="ad-rule">${box("adoB1", "adp_first", "b1", form.b1)}${box("adoB2", "adp_last", "b2", form.b2)}<label class="sv-field" for="adoBx"><span>${esc(t("adp_pl_times"))}</span><select id="adoBx" data-in="adp:o_bx">${Array.from({ length: AD_TIMES[1] - AD_TIMES[0] + 1 }, (_, i) => String(AD_TIMES[0] + i)).map((x) => `<option value="${x}"${x === form.bx ? " selected" : ""}>${num(Number(x))}</option>`).join("")}</select></label></div><p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_busy">${esc(t("adp_pl_add"))}</button></p>` : ""}` : ""}`;
}
