/** Did LynkOmni send me this? (build section 6, CONNECT UPDATE 71.7: "What LynkOmni sent me" and "report a fake email"). A person with a
 *  doubtful email or text compares it with the list of what LynkOmni really sent them. An address can be copied by anyone, so a known
 *  address alone never proves a message: the person finds their own message in the list, or it is not there and they can report it.
 *  What the outcome means is asked of LynkCheck's engine (kind account.sent_me). Nothing typed here is kept or sent.
 *  Words sme_ (web/shell). Acts sme:. */
import { checkResult } from "./checks.js";
import { noticeHtml } from "./errorbox.js";
import type { Sent } from "./notify.js";
import { SENT_ME } from "./sentme.generated.js";

type SmeT = (k: string, v?: Record<string, string | number>) => string;
export type SmeOutcome = "not_ours" | "person" | "choose" | "sent" | "not_listed" | "offline";
export interface SmeState { way: "email" | "text"; from: string; asked: boolean; picked: string }
export const newSme = (): SmeState => ({ way: "email", from: "", asked: false, picked: "" });
const SME_DAY = 86_400_000;

/** The address inside what was pasted: "LynkOmni <no-reply@...>" or the plain address, in small letters. */
export const smeAddress = (raw: string): string => (/<([^<>]+)>\s*$/.exec(raw)?.[1] ?? raw).trim().toLowerCase().replace(/^mailto:/, "");
/** The messages LynkOmni sent this person this way, from this address, newest first, as long as the list is kept. */
export function smeListed(sent: readonly Sent[], s: Pick<SmeState, "way" | "from">, now: number): Sent[] {
  const from = smeAddress(s.from);
  return sent.filter((m) => m.channel === s.way && m.state !== "queued" && m.at >= now - SENT_ME.history_days * SME_DAY && (s.way === "text" || m.sender.toLowerCase() === from)).sort((a, b) => b.at - a.at);
}
export function smeOutcome(sent: readonly Sent[], s: SmeState, now: number, online: boolean): SmeOutcome {
  const from = smeAddress(s.from);
  if (s.way === "email" && !(SENT_ME.senders as readonly string[]).includes(from)) return (SENT_ME.people as readonly string[]).includes(from) ? "person" : "not_ours";
  const list = smeListed(sent, s, now);
  if (s.picked === "none") return online ? "not_listed" : "offline";
  if (list.some((m) => m.id === s.picked)) return "sent";
  return list.length > 0 ? "choose" : online ? "not_listed" : "offline";
}
export interface SmeLook { t: SmeT; esc: (s: string) => string; when: (ms: number) => string; emailField: (id: string, label: string) => string }
const smeBtn = (L: SmeLook, act: string, key: string, cls = "secondary", more = ""): string => `<button type="button" class="${cls}" data-act="sme:${act}"${more}>${L.esc(L.t(key))}</button>`;
export function sentMeHtml(sent: readonly Sent[], s: SmeState, L: SmeLook, now: number, online: boolean): string {
  const o = s.asked ? smeOutcome(sent, s, now, online) : null, list = o === "choose" || o === "sent" ? smeListed(sent, s, now) : [];
  const res = o ? checkResult("account.sent_me", o) : null, hit = list.find((m) => m.id === s.picked);
  const answer = o === null ? "" : o === "choose"
    ? `<h3>${L.esc(L.t("sme_choose"))}</h3><div class="actions sme-list" data-order="fixed" data-why="time_size">${list.slice(0, 8).map((m) => `<button type="button" class="secondary" data-act="sme:pick:${L.esc(m.id)}">${L.esc(m.title)} · ${L.esc(L.when(m.at))}</button>`).join("")}${smeBtn(L, "pick:none", "sme_none")}</div>`
    : `${noticeHtml(L.t, { level: res === "passed" ? "success" : res === "waiting" ? "info" : "warning", text: o === "sent" ? L.t("sme_sent", { when: L.when(hit!.at) }) : L.t(`sme_o_${o}`), ...(res === "passed" ? {} : { how: L.t(o === "offline" ? "fd_go_online" : o === "person" ? "sme_how_person" : "sme_how_fake") }) })}<div class="actions">${res === "not_passed" || o === "not_listed" ? `<a class="secondary sme-go" href="/safety" data-act="go:support">${L.esc(L.t("sme_report"))}</a>` : ""}${smeBtn(L, "again", "sme_again")}</div>`;
  const ways = (["email", "text"] as const).map((w) => smeBtn(L, `way:${w}`, `msg_ch_${w}`, "secondary", ` aria-pressed="${s.way === w}"`)).join("");
  return `<section class="card sme"><h2>${L.esc(L.t("sme_title"))}</h2><p class="muted">${L.esc(L.t("sme_note"))}</p>${o === null ? `<div class="actions" data-order="fixed" data-why="own_order">${ways}</div>${s.way === "email" ? L.emailField("smeFrom", L.t("sme_from")) : ""}<div class="actions">${smeBtn(L, "look", "sme_look", "primary")}</div>` : `<div role="status">${answer}</div>`}</section>`;
}
/** True when the page should be drawn again. */
export function smeAct(s: SmeState, act: string): boolean {
  if (!act.startsWith("sme:")) return false;
  const what = act.slice(4);
  if (what === "way:email" || what === "way:text") Object.assign(s, { way: what.slice(4), asked: false, picked: "" });
  else if (what === "look") { if (s.way === "email" && smeAddress(s.from) === "") return false; Object.assign(s, { asked: true, picked: "" }); }
  else if (what.startsWith("pick:")) s.picked = what.slice(5);
  else if (what === "again") Object.assign(s, newSme());
  else return false;
  return true;
}
