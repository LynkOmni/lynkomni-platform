/** What happens now at a business's own help desk and the days behind it, drawn as bars (SUPPORT; claude/lynkomni-options-lynksupport.md, rows B).
 *  One colour for one thing, each chart its own figure, and the same figures as rows under it, so nothing is told by a picture or a colour alone. */
import type { OhDays, OhLive } from "./ownhelp.js";

export interface OvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; percent: (part: number, of: number) => string; team: (id: string) => string; helper: (id: string) => string; rest: (id: string) => string; wait: (minutes: number) => string; day: (day: number, long: boolean) => string; hour: (h: number, long: boolean) => string }
interface OvBar { label: string; about: string; value: number; says: string }
/** Bars from one line up, under a line that carries the highest figure. Every bar says its own when pointed at, and all are in the rows below. */
export function ovBars(L: OvLook, title: string, bars: readonly OvBar[], full = ""): string {
  const { t, esc } = L, best = bars.reduce((x, b) => (b.value > x.value ? b : x), bars[0]!), top = full ? 100 : Math.max(1, best.value), every = Math.max(1, Math.ceil(bars.length / 5)), ticks = bars.filter((_, i) => i % every === 0);
  return `<figure class="ov-chart"><figcaption>${esc(title)}</figcaption><div aria-hidden="true"><p class="ov-top">${esc(full || best.says)}</p><div class="ov-bars">${bars.map((b) => `<span class="ov-col" title="${esc(`${b.about}: ${b.says}`)}"><i style="--ov:${(b.value / top).toFixed(3)}"${b.value > 0 ? "" : ` class="ov-zero"`}></i></span>`).join("")}</div><div class="ov-ticks">${ticks.map((b, i) => `<small style="flex-grow:${Math.min(every, bars.length - i * every)}">${esc(b.label)}</small>`).join("")}</div></div>
    <details class="owp-may"><summary>${esc(t("ohe_rows"))}</summary><dl class="sow-rows">${bars.map((b) => `<div class="sow-row"><dt>${esc(b.about)}</dt><dd>${esc(b.says)}</dd></div>`).join("")}</dl></details></figure>`;
}
/** The desk at this minute. */
export function ovLiveHtml(L: OvLook, x: OhLive): string {
  const { t, esc, num } = L, tile = (label: string, value: string): string => `<div class="ov-tile"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`, row = (a: string, b: string): string => `<div class="sow-row"><dt dir="auto">${esc(a)}</dt><dd>${esc(b)}</dd></div>`;
  return `<section class="sup-card"><h2>${esc(t("ohp_now"))}</h2><div class="ov-tiles">${tile(t("sud_waiting"), num(x.waiting))}${tile(t("ohe_longest"), L.wait(x.longest))}${tile(t("ohw_late"), num(x.late))}${tile(t("sup_s_with"), num(x.with_helper))}${tile(t("ohw_customer"), num(x.for_customer))}</div>
    ${x.teams.length > 1 ? `<h3>${esc(t("sow_l_teams"))}</h3><dl class="sow-rows">${x.teams.map((m) => row(L.team(m.id), `${t("sud_waiting")}: ${num(m.waiting)} · ${t("ohw_open")}: ${num(m.open)}`)).join("")}</dl>` : ""}<h3>${esc(t("ohe_here"))}</h3>${x.here.length || x.away.length ? `<dl class="sow-rows">${x.here.map((p) => row(L.helper(p.id), `${num(p.open)} / ${num(p.most)}`)).join("")}${x.away.map((p) => row(L.helper(p.id), L.rest(p.break))).join("")}</dl>` : `<p>${esc(t("ohr_nobody"))}</p>`}</section>`;
}
/** The days behind: how many asked, how many were solved, how many answers came in time, and at which hour customers ask. */
export function ovDaysHtml(L: OvLook, x: OhDays): string {
  const { t, esc, num } = L, by = (value: (d: OhDays["days"][number]) => number, says: (d: OhDays["days"][number]) => string): OvBar[] => x.days.map((d) => ({ label: L.day(d.day, false), about: L.day(d.day, true), value: value(d), says: says(d) }));
  if (!x.days.some((d) => d.asked || d.solved)) return "";
  return `<section class="sup-card"><h2>${esc(t("ohe_days"))}</h2><div class="ov-charts">${ovBars(L, t("ohv_work"), by((d) => d.asked, (d) => num(d.asked)))}${ovBars(L, t("sup_s_resolved"), by((d) => d.solved, (d) => num(d.solved)))}${ovBars(L, t("ore_open_end"), by((d) => d.open, (d) => num(d.open)))}${ovBars(L, t("ohv_in_time"), by((d) => (d.answered ? (d.in_time / d.answered) * 100 : 0), (d) => (d.answered ? L.percent(d.in_time, d.answered) : "–")), L.percent(1, 1))}${ovBars(L, `${t("ohv_work")} · ${t("ohr_hour")}`, x.hours.map((n, h) => ({ label: L.hour(h, false), about: L.hour(h, true), value: n, says: num(n) })))}</div></section>`;
}
