/** LynkQueue by video on the screens (build section 8; the rules are people/queue_video.py): a person who waits with their phone may be
 *  served from where they are. The line does not change: the same ticket, the same place, the same Call next. It is offered only where
 *  every counter of the section has a camera, the person says yes first, and may come in after all without losing their place. Nothing is
 *  recorded. Drawn only here (words ppl_qu_v_ in web/people); ts/src/queuedesk.ts keeps the ticket and hands the taps over. */
import type { QuCounter, QueueDesk, QuLook, QuTicket } from "./queuedesk.js";

const qvE = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const qvBtn = (act: string, word: string, cls: string, off = false): string => `<button type="button" class="${cls}" data-act="qu:${act}" ${off ? "disabled" : ""}>${qvE(word)}</button>`;

export type QvWhy = "yes" | "off" | "coming_soon" | "counters";
export function qvOffered(d: QueueDesk, section: string, partner: boolean): QvWhy {
  if (!d.sec(section)?.video) return "off"; if (!partner) return "coming_soon";
  const mine = d.counters.filter((c) => c.sections.includes(section)); return mine.length > 0 && mine.every((c) => c.video) ? "yes" : "counters";
}
/** Served by video now? A ticket sent on to a section without video is not. */
export const qvOn = (d: QueueDesk, tk: QuTicket, partner: boolean): boolean => tk.video === "yes" && qvOffered(d, tk.section, partner) === "yes";

/** One tap of these screens; false when it is not one of them. */
export function qvAct(d: QueueDesk, k: string, v: string, partner: boolean): boolean {
  const tk = d.tk(d.phone.ticket);
  if (k === "vsec") { const s = d.sec(v); if (s) s.video = !s.video; }
  else if (k === "vcam") { const c = d.counter(v); if (c) c.video = !c.video; }
  else if (k === "vask") { if (tk && tk.state === "waiting" && qvOffered(d, tk.section, partner) === "yes") tk.video = "asked"; }
  else if (k === "vyes") { if (tk?.video === "asked" && tk.state === "waiting" && qvOffered(d, tk.section, partner) === "yes") tk.video = "yes"; }
  else if (k === "vno") { if (tk && (tk.state === "waiting" || tk.state === "called")) { delete tk.video; delete tk.inRoom; } }
  else if (k === "vin") { if (tk && tk.state === "called" && qvOn(d, tk, partner)) tk.inRoom = { person: true, counter: tk.inRoom?.counter === true, call: tk.counter }; }
  else if (k === "vdesk") { const x = d.tk(d.counter(v)?.serving ?? null); if (x && qvOn(d, x, partner)) x.inRoom = { person: x.inRoom?.person === true, counter: true, call: x.counter }; }
  else return false;
  return true;
}
/** The room, for as long as this ticket is being served at this counter. */
const qvRoom = (tk: QuTicket): { person: boolean; counter: boolean } => (tk.state === "called" && tk.inRoom?.call === tk.counter ? tk.inRoom! : { person: false, counter: false });
function qvRoomHtml(tk: QuTicket, L: QuLook, me: "person" | "counter", names: readonly [string, string]): string {
  const r = qvRoom(tk), t = L.t, both = r.person && r.counter, pane = (name: string, here: boolean): string => `<div class="qv-pane${here ? " in" : ""}"><strong><bdi>${qvE(name)}</bdi></strong></div>`;
  return `<div class="qv-room" role="group" aria-label="${qvE(t("ppl_qu_v_tag"))}">${pane(names[0], r.counter)}${pane(names[1], r.person)}</div><p class="${both ? "ok" : "notice"}" role="status">${qvE(t(both ? "ppl_qu_v_both" : me === "person" ? "ppl_qu_v_wait" : "ppl_qu_v_wait_person"))}</p><p class="sub">${qvE(t("ppl_qu_v_sample"))}</p>`;
}
/** On the person's own phone, under the ticket. */
export function qvPhoneHtml(d: QueueDesk, tk: QuTicket, L: QuLook): string {
  const t = L.t, why = qvOffered(d, tk.section, L.partner); if ((tk.state !== "waiting" && tk.state !== "called") || (why !== "yes" && why !== "coming_soon")) return "";
  if (why === "coming_soon") return tk.state === "waiting" ? `<p class="sub">${qvE(t("ppl_qu_v_meet"))}: ${qvE(t("coming_soon"))}</p>` : "";
  if (tk.video === "asked" && tk.state === "waiting") return `<div class="ph-detail"><p>${qvE(t("ppl_qu_v_how"))}</p><div class="ph-row">${qvBtn("vyes", t("ppl_qu_v_agree"), "primary", !L.online)}${qvBtn("vno", t("ppl_qu_v_come"), "ghost")}</div></div>`;
  if (tk.video !== "yes") return tk.state === "waiting" ? qvBtn("vask", t("ppl_qu_v_meet"), "ghost inline", !L.online) : "";
  const back = qvBtn("vno", t("ppl_qu_v_come"), "ghost");
  if (tk.state === "waiting") return `<p class="notice" role="status">${qvE(t("ppl_qu_v_on"))}</p>${back}`;
  const c = d.counter(tk.counter ?? "");
  return `${qvRoom(tk).person ? qvRoomHtml(tk, L, "person", [c ? t("ppl_counter_n", { n: c.n }) : "", d.number(tk)]) : ""}<div class="ph-row">${qvRoom(tk).person ? "" : qvBtn("vin", t("ppl_qu_v_join"), "primary", !L.online)}${back}</div>`;
}
/** At the counter, under the ticket being served. */
export function qvCounterHtml(d: QueueDesk, c: QuCounter, tk: QuTicket, L: QuLook): string {
  if (!qvOn(d, tk, L.partner)) return "";
  return `<p class="nm"><span class="tag">${qvE(L.t("ppl_qu_v_tag"))}</span></p>${qvRoom(tk).counter ? qvRoomHtml(tk, L, "counter", [L.t("ppl_counter_n", { n: c.n }), d.number(tk)]) : qvBtn(`vdesk:${c.id}`, L.t("ppl_qu_v_join"), "primary inline", !L.online)}`;
}
/** For the manager: the switch of one section, with what is still missing, and the camera of one counter. */
export function qvSectionHtml(d: QueueDesk, section: string, L: QuLook): string {
  const on = d.sec(section)?.video === true, why = qvOffered(d, section, L.partner);
  return `<button type="button" class="ph-toggle" data-act="qu:vsec:${qvE(section)}" aria-pressed="${on}" ${L.mayManage ? "" : "disabled"}><span>${qvE(L.t("ppl_qu_v_tag"))}</span><strong>${qvE(L.t(on ? "ppl_on" : "ppl_off"))}</strong></button>${why === "counters" ? `<p class="sub">${qvE(L.t("ppl_qu_v_all"))}</p>` : why === "coming_soon" ? `<p class="sub">${qvE(L.t("coming_soon"))}</p>` : ""}`;
}
export const qvCameraHtml = (c: QuCounter, L: QuLook): string => `<button type="button" class="ph-toggle" data-act="qu:vcam:${qvE(c.id)}" aria-pressed="${c.video === true}" ${L.mayManage ? "" : "disabled"}><span>${qvE(L.t("ppl_qu_v_camera"))}</span><strong>${qvE(L.t(c.video ? "ppl_on" : "ppl_off"))}</strong></button>`;
