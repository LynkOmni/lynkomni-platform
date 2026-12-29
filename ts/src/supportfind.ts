/** How the search for a person stands, for the ring around the LynkSupport picture (SUPPORT, owner locked 2026-12-25, section 2), and the
 *  person's own list of support tickets. The state is read from the ticket itself, never made up: the ring turns only while someone is
 *  really looked for, "Online" is shown only once the helper is in this chat, and nothing turns while support is closed or a known
 *  problem is being fixed. The states' words and looks live in catalog/chat.v1.json identity.finding. Names here start with sf. */
import type { LiveSupport, SuCase, SuDeskId } from "./supportlive.js";

export interface SfLook { /** Display name. */ name: (id: string) => string; team: (d: SuDeskId) => string; when: (at: number) => string }
export interface SfState { state: string; values: Record<string, string> }
export function sfState(H: LiveSupport, c: SuCase, now: number, online: boolean, L: SfLook): SfState | null {
  if (c.step === "resolved" || c.step === "closed") return c.asked === null ? null : { state: "solved", values: {} };
  if (c.step === "assistant" || c.step === "joined") return null;                               // LynkAssist is always there
  if (!online) return { state: "offline", values: {} };
  if (c.step === "waiting") {
    if (H.later(c.id, now)) return null;                                                         // they chose a time: nobody waits, so nothing turns
    if (c.incident !== null) return null;                                                        // a known problem: nobody is looked for
    if (!H.openFor(c.id, now)) return { state: "closed", values: { when: L.when(c.promise!) } };
    const last = [...c.audit].reverse().find((a) => a.what === "back_in_line" || a.what === "wrong_said");
    if (last?.what === "back_in_line") return { state: "lost", values: { name: L.name(last.why) } };
    if (last) return { state: "team", values: { team: L.team(c.desk) } };
    return { state: H.place(c.id, now)?.position === 1 ? "next" : "looking", values: {} };
  }
  const h = H.helpers.find((x) => x.id === c.helper), name = c.helper ? L.name(c.helper) : ""; if (!h) return null;
  if (h.lost !== undefined) return { state: "back", values: { name } };
  if (c.on === null && c.answered === null) return { state: "reading", values: { name } };
  const lead = c.with[0] ?? (h.lead ? h.id : "");
  return lead ? { state: "supervisor", values: { name: L.name(lead) } } : { state: "online", values: { name } };
}
/** The step of a ticket in the person's words. */
export const sfStep = (c: SuCase): string => ({ assistant: "sup_s_received", waiting: c.time ? "sup_s_received" : "ch_find_looking", assigned: c.on === null && c.answered === null ? "ch_find_looking" : "sup_s_with", waiting_for_person: "sup_s_waiting_for_you", resolved: "sup_s_resolved", closed: "sup_s_closed", joined: "sup_s_closed" })[c.step];
export const sfOpen = (c: SuCase): boolean => !["resolved", "closed", "joined"].includes(c.step);
/** A person's own tickets, newest first: never a joined copy, never work between teams. */
export function sfMine(H: LiveSupport, account: string, show: "all" | "open" | "solved" = "all", words = ""): SuCase[] {
  const w = words.trim().toLowerCase(), fit = (c: SuCase): boolean => w === "" || c.ref.toLowerCase().includes(w) || c.text.toLowerCase().includes(w) || c.messages.some((m) => m.from !== "note" && m.text.toLowerCase().includes(w));
  return H.cases.filter((c) => (c.account === account || H.isMate(c, account)) && c.step !== "joined" && c.task === null && (show === "all" || (show === "open") === sfOpen(c)) && fit(c)).reverse();
}
