/** "Message senders" in LynkOmni's Control Center (CHAT, build section 12, table 125.4), drawn only here on what services/chat_world.py gives:
 *  the senders that reports held and those that ask for another look. It shows counts, never a customer, who reported or what anyone wrote.
 *  A decision holds for every linked account; whoever decided never hears the second look. sdeDoor joins it to
 *  the same rules on a device (ts/src/chattrust.ts Senders). Words sde_, crv_ and cp_ (the page's own pack). Acts are sde:<what>:<number of the case>. */
import type { Senders, TrSender } from "./chattrust.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

export interface SdeLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string }
export interface SdeView { msg: Notice | null }
export const newSdeView = (): SdeView => ({ msg: null });
/** One row of sender_cases: one for each group of linked accounts, those asking for another look first. */
export interface SdeCase { sender: string; days: number; sent: number; reports: number; linked: number; new_people_a_day: number | null; asks_again: boolean; decided_by: string | null }
export interface SdeDoor { cases(at: number): SdeCase[]; decide(sender: string, staff: string, limit: boolean): boolean; hear(sender: string, staff: string, lift: boolean): boolean }
export const sdeDoor = (S: Senders): SdeDoor => ({
  cases(at) {
    const seen = new Set<string>(), row = (s: TrSender): SdeCase => ({ sender: s.id, days: Math.floor((at - s.since) / 1440), sent: s.sent, reports: s.bad, linked: S.linked(s.id).length, new_people_a_day: S.daily(s.id, at), asks_again: s.appeal === "open", decided_by: s.decidedBy });
    const all = [...S.all.values()], out = all.filter((s) => s.appeal === "open"); for (const s of all) if (s.state === "held" && s.appeal !== "open" && !seen.has(s.id)) { for (const g of S.linked(s.id)) seen.add(g); out.push(s); } return out.map(row);
  },
  decide: (id, staff, limit) => S.decide(id, staff, limit).ok, hear: (id, staff, lift) => S.hear(id, staff, lift).ok,
});
export function senderDeskHtml(D: SdeDoor, L: SdeLook, v: SdeView, me: string, at: number): string {
  const { t, esc } = L, n = (x: number): string => new Intl.NumberFormat(L.lang).format(x), li = (w: string): string => `<li>${esc(w)}</li>`, btn = (act: string, word: string, cls: string): string => `<button type="button" class="${cls}" data-act="${act}">${esc(t(word))}</button>`;
  const cases = D.cases(at).map((s, i) => {
    const again = s.asks_again, own = again && s.decided_by === me;
    const why = [...(again ? [t("sde_second")] : []), t("crv_s_reported", { n: n(s.reports) }), t("sde_sent", { n: n(s.sent) }), t("sde_age", { n: n(s.days) }), ...(s.linked > 1 ? [t("sde_linked", { n: n(s.linked) })] : []), ...(s.new_people_a_day === null ? [] : [t("sde_new", { n: n(s.new_people_a_day) })])];
    return `<section class="cc-block"><h2 data-names="off" dir="ltr">@${esc(s.sender)}</h2><h3>${esc(t("crv_why"))}</h3><ul class="cc-rows">${why.map(li).join("")}</ul>${own ? `<p class="cc-small">${esc(t("sde_own"))}</p>` : `<div class="cc-acts">${btn(`sde:lift:${i}`, "sde_lift", "btn")}${btn(`sde:limit:${i}`, "sde_limit", "btn ghost")}</div>${again ? "" : `<p class="cc-small">${esc(t("sde_told"))}</p>`}`}</section>`;
  });
  return `${v.msg ? `<div class="cc-msg">${noticeHtml(t, v.msg)}</div>` : ""}<section class="cc-block"><h2>${esc(t("cp_senders"))}</h2><p>${esc(t("sde_rule"))}</p>${cases.length ? "" : `<p class="cc-empty">${esc(t("sde_none"))}</p>`}</section>${cases.join("")}`;
}
/** One press; true when it was this part's. log gets the step with the sender's own reference only. */
export function senderDeskAct(D: SdeDoor, v: SdeView, t: SdeLook["t"], me: string, online: boolean, at: number, act: string, log: (type: string, payload: Record<string, unknown>) => void): boolean {
  const [a, w = "", x = ""] = act.split(":"); if (a !== "sde") return false; v.msg = null;
  if (!online) { v.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  const s = D.cases(at)[Number(x)], lift = w === "lift"; if (!s || !me || (!lift && w !== "limit")) return false;
  const again = s.asks_again;
  if (again ? D.hear(s.sender, me, lift) : D.decide(s.sender, me, !lift)) { v.msg = { level: "success", text: t("cc_ok") }; log("sender.decided", { sender: s.sender, outcome: lift ? "ok" : "limited", second: again }); } else v.msg = { level: "info", text: t("sde_own") };
  return true;
}
