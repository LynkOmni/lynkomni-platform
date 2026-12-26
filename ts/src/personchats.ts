/** A person's side of LynkChat (CHAT UPDATE, blueprint 74; section 7 row 74.9): the one inbox, the controls over a business (mute,
 *  stop, block, report), the first-contact notice, the verified mark and the look-alike warning. The rules come only from
 *  catalog/person-chats.v1.json (personchats.generated.ts); core/person_chats.py is the reference and
 *  contract/vectors/person-chats.v1.json proves both agree. Every screen draws these with the functions below, on the shared
 *  chat part (ts/src/chatview.ts) for the rows and the conversation itself. */
import { PERSON_CHATS } from "./personchats.generated.js";
import { skeleton } from "./usernames.js";
import { noticeHtml } from "./errorbox.js";
import { inboxRowHtml, muteHtml, type ChatLook, type InboxRow } from "./chatview.js";
import type { ChatRegister } from "./chat.js";

export interface PcRow { id: string; business: string; support?: boolean; at: number | null }
export type PcControl = keyof typeof PERSON_CHATS.controls;
const PC_CONTROLS = PERSON_CHATS.controls as Record<string, { support: boolean; holds: readonly string[] }>;

export function pcInbox<R extends PcRow>(rows: readonly R[], blocked: readonly string[] = []): { list: string[]; blocked: string[] } {
  const by = (a: R, b: R): number => (a.support ? 0 : 1) - (b.support ? 0 : 1) || (b.at ?? 0) - (a.at ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const gone = (r: R): boolean => !r.support && blocked.includes(r.business);
  return { list: rows.filter((r) => !gone(r)).sort(by).map((r) => r.id), blocked: rows.filter(gone).sort(by).map((r) => r.id) };
}
export const pcMay = (control: string, support = false): boolean => { const c = PC_CONTROLS[control]; return !!c && (c.support || !support); };
export function pcDelivers(kind: string, stopped = false, blocked = false): boolean {
  if (!(PERSON_CHATS.kinds as readonly string[]).includes(kind)) return false;
  return !((blocked && PC_CONTROLS["block"]!.holds.includes(kind)) || (stopped && PC_CONTROLS["stop"]!.holds.includes(kind)));
}
export const pcDesk = (reason: string): string | null => (PERSON_CHATS.report_reasons as Record<string, string>)[reason] ?? null;
export const pcFirstContact = (startedBy: string, myMessages: number, myOrders: number): boolean => startedBy === "business" && myMessages === 0 && myOrders === 0;
const pcFold = (text: string | undefined): string => skeleton([...(text ?? "").toLowerCase()].filter((ch) => /[\p{L}\p{N}]/u.test(ch)).join(""));
export interface PcBusiness { username: string; name: string; verified?: boolean }
export function pcLookAlike(b: PcBusiness, verified: readonly PcBusiness[]): string | null {
  if (b.verified) return null;
  const mine = [pcFold(b.name), pcFold(b.username)].filter(Boolean);
  for (const v of verified) {
    if (v.username === b.username) continue;
    if ([pcFold(v.name), pcFold(v.username)].some((x) => x && mine.includes(x))) return v.username;
  }
  return null;
}

// ---- on screen -----------------------------------------------------------------------------------------------------------
export interface PcLook extends ChatLook { esc: (s: string) => string; btn: { primary: string; secondary: string }; online: boolean }
export interface PcShown extends InboxRow { business: string; verified?: boolean }
/** The one inbox: LynkSupport pinned, every business newest first, the blocked ones apart with Unblock. */
export function pcInboxHtml(reg: ChatRegister, rows: readonly PcShown[], blocked: readonly string[], o: PcLook, pinnedWord: string): string {
  const order = pcInbox(rows.map((r) => ({ id: r.id, business: r.business, support: r.support, at: r.at })), blocked), by = new Map(rows.map((r) => [r.id, r]));
  const row = (id: string): string => { const r = by.get(id)!; return inboxRowHtml(reg, o, { ...r, name: r.name }, { online: o.online, act: "pc:open", pinnedWord }); };
  const none = order.list.length <= rows.filter((r) => r.support).length ? `<p class="pc-note">${o.icon("ui-info")}<span>${o.esc(o.t("pc_none"))}</span></p>` : "";
  const gone = order.blocked.length ? `<section class="pc-blocked" aria-labelledby="pc-blocked-h"><h3 id="pc-blocked-h">${o.esc(o.t("pc_blocked"))}</h3><ul class="pc-list" role="list" data-order="alpha" data-menu="chats:blocked">${order.blocked.map((id) => { const r = by.get(id)!;
    return `<li class="pc-gone" data-label="${o.esc(r.name)}"><span>${o.esc(r.name)}</span><button type="button" class="${o.btn.secondary}" data-act="pc:unblock:${o.esc(r.business)}">${o.esc(o.t("pc_unblock"))}</button></li>`; }).join("")}</ul></section>` : "";
  return `<ul class="list pc-inbox" role="list" data-order="fixed" data-why="time_size">${order.list.map(row).join("")}</ul>${none}${gone}<p class="pc-note">${o.icon("ui-lock")}<span>${o.esc(o.t("ch_protected_note"))}</span></p>`;
}
/** Above a conversation with a business: who it is (verified, in words), the look-alike warning and the first-contact notice. */
export function pcHeadHtml(b: PcBusiness, o: PcLook, x: { lookAlike: PcBusiness | null; firstContact: boolean; /** Who is there, with the ring, drawn by the shared chat header; it holds the business's name. */ whoHtml?: string }): string {
  const mark = b.verified ? `<span class="pc-verified">${o.icon("ui-check")}<span>${o.esc(o.t("pc_verified"))}</span></span>` : "";
  const warn = x.lookAlike ? noticeHtml(o.t, { level: "warning", text: o.t("pc_lookalike", { name: `${x.lookAlike.name} (@${x.lookAlike.username})` }) }) : "";
  const first = x.firstContact ? noticeHtml(o.t, { level: "info", text: o.t("pc_first") }) : "";
  return `<header class="pc-head"><span class="pc-who">${x.whoHtml || `<span class="pc-name" data-names="off">${o.esc(b.name)}</span>`}<span class="pc-user" dir="ltr">@${o.esc(b.username)}</span></span>${mark}</header>${warn}${first}`;
}
export interface PcState { muted: string | null; stopped: boolean; blocked: boolean; reportOpen: boolean; reported: boolean }
/** The person's choices for one conversation: mute, stop its offers, block, report with a reason. LynkSupport offers mute only. */
export function pcControlsHtml(reg: ChatRegister, s: PcState, o: PcLook, support = false): string {
  const e = o.esc, off = o.online ? "" : " disabled";
  const sw = (act: string, on: boolean, label: string): string => `<button type="button" class="pc-switch" role="switch" aria-checked="${on}" data-act="pc:${act}"${off}><span class="pc-sw" aria-hidden="true"></span><span>${e(label)}</span></button>`;
  const stop = pcMay("stop", support) ? `${sw("stop", s.stopped, o.t("pc_stop"))}<p class="pc-sub">${e(o.t("pc_stop_note"))}</p>` : "";
  const block = pcMay("block", support) ? `${sw("block", s.blocked, o.t("pc_block"))}${s.blocked ? `<p class="pc-sub">${e(o.t("pc_blocked_note"))}</p>` : ""}` : "";
  const report = !pcMay("report", support) ? "" : s.reported ? noticeHtml(o.t, { level: "success", text: o.t("pc_reported") })
    : `<button type="button" class="${o.btn.secondary}" data-act="pc:report" aria-expanded="${s.reportOpen}" aria-controls="pc-why">${e(o.t("pc_report"))}</button><div id="pc-why"${s.reportOpen ? "" : " hidden"}>${s.reportOpen ? `<p class="pc-sub" id="pc-why-h">${e(o.t("pc_report_why"))}</p><div class="pc-picks" role="group" aria-labelledby="pc-why-h" data-order="fixed" data-why="most_used">${Object.keys(PERSON_CHATS.report_reasons).map((r) => `<button type="button" class="${o.btn.secondary}" data-act="pc:reason:${r}" data-wait${off}>${e(o.t(`pc_r_${r}`))}</button>`).join("")}</div>` : ""}</div>`;
  return `<section class="pc-controls" aria-labelledby="pc-controls-h"><h3 id="pc-controls-h">${e(o.t("pc_controls"))}</h3>${muteHtml(reg, o, s.muted, "pc")}${stop}${block}${report}${o.online ? "" : `<p class="pc-note" role="status">${o.icon("ui-offline")}<span>${e(o.t("fd_go_online"))}</span></p>`}</section>`;
}
