/** NOTICE's cards about what came and who may send (owner 2026-12-25, points 42, 70, 88, 126, 132 and 136): While you were away and Waiting
 *  on you, what each business may send, which sound that was, a copy for somebody the person trusts, and Stop everything about this.
 *  Pure drawing: the page hands in its lines and settings. Words: nx_ in web/notice. */
import { noticeFamily } from "./notice.js";
import { NOTICE_OUT } from "./notice.generated.js";
import type { Line } from "./notify.js";
import type { T } from "./shell.js";

const nwEsc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nwBtn = (act: string, label: string, on?: boolean): string => `<button type="button" class="nx-btn" data-act="${nwEsc(act)}"${on === undefined ? "" : ` aria-pressed="${on}"`}>${nwEsc(label)}</button>`;
const nwCard = (title: string, body: string): string => `<section class="nx-card" aria-label="${nwEsc(title)}"><h2>${nwEsc(title)}</h2>${body}</section>`;
/** Three lines at most, danger first; and one list of what waits for the person, from every service. */
export function awayCardHtml(lines: readonly Line[], since: number, t: T, o: { time: (ms: number) => string; num: (n: number) => string; back?: boolean }): string {
  const fresh = lines.filter((l) => l.at > since && !l.read), rank = (l: Line): number => (noticeFamily(l.kind) === "danger" ? 0 : noticeFamily(l.kind) === "security" ? 1 : 2);
  const three = [...fresh].sort((a, b) => rank(a) - rank(b) || b.at - a.at).slice(0, 3), waiting = lines.filter((l) => l.actions?.length && !l.doneBy && !l.acknowledged);
  const list = (ls: readonly Line[]): string => `<ul class="nx-checks">${ls.map((l) => `<li><span>${nwEsc(l.title)}</span>${nwBtn(`ntf:open:${l.nid}`, t("nx_open"))}</li>`).join("")}</ul>`;
  return nwCard(t("nx_m_away"), `${o.back ? `<p role="status">${nwEsc(t("nx_o_back", { time: o.time(since), n: o.num(fresh.length) }))}</p>` : ""}${three.length ? list(three) : `<p>${nwEsc(t("nx_nothing"))}</p>`}${fresh.length > 3 ? `<p>${nwEsc(t("nx_new_n", { n: o.num(fresh.length) }))}</p>` : ""}
    <h3>${nwEsc(t("nx_m_waiting"))}</h3>${waiting.length ? list(waiting) : `<p>${nwEsc(t("nx_m_none"))}</p>`}`);
}
/** One page for what every business may send: order news always, offers only with a yes, one bundle a day. */
export function mayCardHtml(rows: readonly { id: string; name: string; offers: boolean }[], t: T, act: string): string {
  return nwCard(t("nx_g_may"), `<ul class="nx-checks">${rows.map((r) => `<li><span><strong>${nwEsc(r.name)}</strong> · ${nwEsc(t("nx_g_news"))}</span>${nwBtn(`${act}:${r.id}`, t("nx_g_offers"), r.offers)}</li>`).join("")}</ul><p>${nwEsc(t("nx_g_still"))} ${nwEsc(t("nx_g_daily"))}</p>`);
}
/** Which sound was that? The last ten, newest first; Change it opens that group on the sound screen. */
export function diaryCardHtml(rung: readonly { title: string; group: string; at: number }[], t: T, o: { time: (ms: number) => string; group: (g: string) => string }): string {
  const rows = rung.slice(-10).reverse().map((r) => `<li><span>${nwEsc(o.time(r.at))} · ${nwEsc(r.title)} · ${nwEsc(o.group(r.group))}</span>${nwBtn(`sy:open:${r.group}`, t("nx_f_change"))}</li>`).join("");
  return nwCard(t("nx_f_which"), `<p>${nwEsc(t("nx_f_which_note"))}</p>${rows ? `<ul class="nx-checks">${rows}</ul>` : `<p>${nwEsc(t("nx_f_none"))}</p>`}`);
}
export type CopyState = "" | "asked" | "yes";
export function copyCardHtml(name: string, state: CopyState, t: T): string {
  return nwCard(t("nx_f_copy"), `<p>${nwEsc(t("nx_f_copy_note"))}</p>${state === "asked" ? `<p role="status">${nwEsc(t("nx_f_copy_wait"))}</p>` : ""}<div class="nx-row">${state === "" ? nwBtn("nm:copy:ask", t("nx_f_copy_ask", { name })) : nwBtn("nm:copy:end", t("nx_f_copy_end"))}</div>`);
}
/** After a loss or a change of plans. No reason is asked, no picture, no cheerful word. */
export function pauseCardHtml(rows: readonly { id: string; title: string; stopped: boolean }[], t: T): string {
  return nwCard(t("nx_f_pause"), `<p>${nwEsc(t("nx_f_pause_note"))}</p><ul class="nx-checks">${rows.map((r) => `<li><span>${nwEsc(r.title)}${r.stopped ? ` · ${nwEsc(t("nx_f_paused"))}` : ""}</span>${nwBtn(`nm:pause:${r.id}`, r.stopped ? t("nx_f_again") : t("nx_f_pause"))}</li>`).join("")}</ul>`);
}
/** For a guest without an account: only for this one order or ticket, and it ends by itself. */
export function guestCardHtml(on: boolean, t: T): string {
  return `<div class="nx-row">${on ? `<p role="status">${nwEsc(t("nx_g_told"))}</p>` : nwBtn("nm:guest", t("nx_g_tell"))}</div><p class="nx-small">${nwEsc(t("nx_g_ends"))}</p>`;
}
/** For the owner: what rang most, by kind and never by person; jobs that get too much; devices that receive nothing. */
export function noiseCardHtml(kinds: readonly { name: string; n: number }[], roles: readonly string[], silent: readonly string[], t: T, num: (n: number) => string): string {
  const most = Math.max(...kinds.map((k) => k.n), 1);
  return nwCard(t("nx_t_noise"), `<p>${nwEsc(t("nx_t_noise_note"))}</p><ul class="nx-checks">${kinds.map((k) => `<li><span>${nwEsc(k.name)}</span><progress max="${most}" value="${k.n}" aria-label="${nwEsc(k.name)}"></progress><strong>${num(k.n)}</strong></li>`).join("")}</ul>
    ${roles.map((r) => `<p>${nwEsc(t("nx_f_limit", { role: r }))}</p>`).join("")}${silent.map((d) => `<p>${nwEsc(t("nx_t_silent_device", { device: d }))}</p>`).join("")}`);
}
/** How a notification looks before it goes out (point 137): the same words where they are read, cut where that place cuts them. The lengths are what each
 *  place shows at least (catalog/notice.v1.json outside fits), so what fits here fits there. */
export function noticePreviewHtml(from: string, text: string, t: T): string {
  const place = (key: "bar" | "locked" | "computer" | "watch" | "basic", label: string): string => {
    const most = NOTICE_OUT.outside.fits[key], all = [...text], cut = all.length > most;
    return `<li class="nx-seen nx-on-${key}"><strong>${nwEsc(label)}</strong><div class="nx-paper"><span class="nx-from">${nwEsc(from)}</span><span dir="auto">${nwEsc(cut ? `${all.slice(0, most - 1).join("").trimEnd()}…` : text)}</span></div>${cut ? `<p class="nx-small" role="status">${nwEsc(t("nx_v_cut"))}</p>` : ""}</li>`;
  };
  return `<section class="nx-preview" aria-label="${nwEsc(t("nx_v_title"))}"><h3>${nwEsc(t("nx_v_title"))}</h3><ul>${place("bar", t("nx_v_bar"))}${place("locked", t("nx_v_lock"))}${place("computer", t("nx_v_computer"))}${place("watch", t("nx_v_watch"))}${place("basic", t("nx_v_basic"))}</ul></section>`;
}
/** Proof of sending for a notice the law asks for (point 140): the time, the way and the seal, never the words or the person. */
export function proofCardHtml(rows: readonly { name: string; at: string; way: string; seal: string }[], t: T): string {
  return nwCard(t("nx_x_proof"), `<p>${nwEsc(t("nx_x_note"))}</p><ul class="nx-checks">${rows.map((r) => `<li><span>${nwEsc(r.name)} · ${nwEsc(r.at)} · ${nwEsc(r.way)}</span><code dir="ltr">${nwEsc(r.seal.slice(0, 12))}</code></li>`).join("")}</ul>`);
}
