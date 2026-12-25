/** NOTICE's cards about what came and who may send (owner 2026-12-25, points 42, 70, 88, 126, 132 and 136): While you were away and Waiting
 *  on you, what each business may send, which sound that was, a copy for somebody the person trusts, and Stop everything about this.
 *  Pure drawing: the page hands in its lines and settings. Words: nx_ in web/notice. */
import { noticeFamily } from "./notice.js";
import type { Line } from "./notify.js";
import type { T } from "./shell.js";

const nmEsc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nmBtn = (act: string, label: string, on?: boolean): string => `<button type="button" class="nx-btn" data-act="${nmEsc(act)}"${on === undefined ? "" : ` aria-pressed="${on}"`}>${nmEsc(label)}</button>`;
const nmCard = (title: string, body: string): string => `<section class="nx-card" aria-label="${nmEsc(title)}"><h2>${nmEsc(title)}</h2>${body}</section>`;
/** Three lines at most, danger first; and one list of what waits for the person, from every service. */
export function awayCardHtml(lines: readonly Line[], since: number, t: T, o: { time: (ms: number) => string; num: (n: number) => string; back?: boolean }): string {
  const fresh = lines.filter((l) => l.at > since && !l.read), rank = (l: Line): number => (noticeFamily(l.kind) === "danger" ? 0 : noticeFamily(l.kind) === "security" ? 1 : 2);
  const three = [...fresh].sort((a, b) => rank(a) - rank(b) || b.at - a.at).slice(0, 3), waiting = lines.filter((l) => l.actions?.length && !l.doneBy && !l.acknowledged);
  const list = (ls: readonly Line[]): string => `<ul class="nx-checks">${ls.map((l) => `<li><span>${nmEsc(l.title)}</span>${nmBtn(`ntf:open:${l.nid}`, t("nx_open"))}</li>`).join("")}</ul>`;
  return nmCard(t("nx_m_away"), `${o.back ? `<p role="status">${nmEsc(t("nx_o_back", { time: o.time(since), n: o.num(fresh.length) }))}</p>` : ""}${three.length ? list(three) : `<p>${nmEsc(t("nx_nothing"))}</p>`}${fresh.length > 3 ? `<p>${nmEsc(t("nx_new_n", { n: o.num(fresh.length) }))}</p>` : ""}
    <h3>${nmEsc(t("nx_m_waiting"))}</h3>${waiting.length ? list(waiting) : `<p>${nmEsc(t("nx_m_none"))}</p>`}`);
}
/** One page for what every business may send: order news always, offers only with a yes, one bundle a day. */
export function mayCardHtml(rows: readonly { id: string; name: string; offers: boolean }[], t: T, act: string): string {
  return nmCard(t("nx_g_may"), `<ul class="nx-checks">${rows.map((r) => `<li><span><strong>${nmEsc(r.name)}</strong> · ${nmEsc(t("nx_g_news"))}</span>${nmBtn(`${act}:${r.id}`, t("nx_g_offers"), r.offers)}</li>`).join("")}</ul><p>${nmEsc(t("nx_g_still"))} ${nmEsc(t("nx_g_daily"))}</p>`);
}
/** Which sound was that? The last ten, newest first; Change it opens that group on the sound screen. */
export function diaryCardHtml(rung: readonly { title: string; group: string; at: number }[], t: T, o: { time: (ms: number) => string; group: (g: string) => string }): string {
  const rows = rung.slice(-10).reverse().map((r) => `<li><span>${nmEsc(o.time(r.at))} · ${nmEsc(r.title)} · ${nmEsc(o.group(r.group))}</span>${nmBtn(`sy:open:${r.group}`, t("nx_f_change"))}</li>`).join("");
  return nmCard(t("nx_f_which"), `<p>${nmEsc(t("nx_f_which_note"))}</p>${rows ? `<ul class="nx-checks">${rows}</ul>` : `<p>${nmEsc(t("nx_f_none"))}</p>`}`);
}
export type CopyState = "" | "asked" | "yes";
export function copyCardHtml(name: string, state: CopyState, t: T): string {
  return nmCard(t("nx_f_copy"), `<p>${nmEsc(t("nx_f_copy_note"))}</p>${state === "asked" ? `<p role="status">${nmEsc(t("nx_f_copy_wait"))}</p>` : ""}<div class="nx-row">${state === "" ? nmBtn("nm:copy:ask", t("nx_f_copy_ask", { name })) : nmBtn("nm:copy:end", t("nx_f_copy_end"))}</div>`);
}
/** After a loss or a change of plans. No reason is asked, no picture, no cheerful word. */
export function pauseCardHtml(rows: readonly { id: string; title: string; stopped: boolean }[], t: T): string {
  return nmCard(t("nx_f_pause"), `<p>${nmEsc(t("nx_f_pause_note"))}</p><ul class="nx-checks">${rows.map((r) => `<li><span>${nmEsc(r.title)}${r.stopped ? ` · ${nmEsc(t("nx_f_paused"))}` : ""}</span>${nmBtn(`nm:pause:${r.id}`, r.stopped ? t("nx_f_again") : t("nx_f_pause"))}</li>`).join("")}</ul>`);
}
/** For a guest without an account: only for this one order or ticket, and it ends by itself. */
export function guestCardHtml(on: boolean, t: T): string {
  return `<div class="nx-row">${on ? `<p role="status">${nmEsc(t("nx_g_told"))}</p>` : nmBtn("nm:guest", t("nx_g_tell"))}</div><p class="nx-small">${nmEsc(t("nx_g_ends"))}</p>`;
}
/** For the owner: what rang most, by kind and never by person; jobs that get too much; devices that receive nothing. */
export function noiseCardHtml(kinds: readonly { name: string; n: number }[], roles: readonly string[], silent: readonly string[], t: T, num: (n: number) => string): string {
  const most = Math.max(...kinds.map((k) => k.n), 1);
  return nmCard(t("nx_t_noise"), `<p>${nmEsc(t("nx_t_noise_note"))}</p><ul class="nx-checks">${kinds.map((k) => `<li><span>${nmEsc(k.name)}</span><progress max="${most}" value="${k.n}" aria-label="${nmEsc(k.name)}"></progress><strong>${num(k.n)}</strong></li>`).join("")}</ul>
    ${roles.map((r) => `<p>${nmEsc(t("nx_f_limit", { role: r }))}</p>`).join("")}${silent.map((d) => `<p>${nmEsc(t("nx_t_silent_device", { device: d }))}</p>`).join("")}`);
}
