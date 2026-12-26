/** Right person, first time, and the ring, for a business's own chats (CHAT 34 and 35, catalog/chat-world.v1.json). The rules are SUPPORT's:
 *  who is chosen comes only from ts/src/supportroute.ts srChoose and how the search is shown only from the chat register (identity.finding).
 *  This door only says what LynkChat's inbox knows in the words those two ask for. A chat goes only to someone who can solve it, stays with
 *  them, and is passed on once at most; after that a lead takes it to the end. Nothing here reads a customer's value or a position. */
import { LiveInbox } from "./inboxlive.js";
import type { CcAgent, Conversation, InRes } from "./inboxlive.js";
import { srChoose } from "./supportroute.js";
import type { SrStep } from "./supportroute.js";
import { bizAdd, bizMinutes } from "./bizcal.js";

const FI_CAN = "chat", fiBase = (l: string): string => l.toLowerCase().split("-")[0]!;
export interface FiChoice { helper: string | null; step: SrStep }
export interface FiState { state: string; values: Record<string, string>; /** when a closed team opens again, in minutes since 1970 */ opens?: number }

const fiLead = (a: CcAgent): boolean => a.role === "lead" || a.role === "admin";
const fiConv = (X: LiveInbox, id: string): Conversation | undefined => X.conv(id);
/** The groups that may take it: the one it was handed to, else its queue's, else its own; none means everyone. */
function fiGroups(X: LiveInbox, c: Conversation): readonly string[] { if (c.handed) return [c.handed]; const q = X.queueOf(c); return q ? [...q.primary, ...q.fallback] : c.group ? [c.group] : []; }
/** Who helped this customer last, in this chat before it was passed on or in an earlier one. */
export function fiBefore(X: LiveInbox, c: Conversation): string | undefined {
  return X.convs.filter((x) => x.id !== c.id && x.customer === c.customer && x.org === c.org && x.seq < c.seq && x.assignee).sort((a, b) => b.last - a.last || b.seq - a.seq)[0]?.assignee ?? undefined;
}
/** The person this chat goes to. Someone away, full or without the skill is never offered it; `not` are people it must not go to. */
export function fiChoose(X: LiveInbox, conv: string, now: number, not: readonly string[] = []): FiChoice {
  const c = fiConv(X, conv); if (!c) return { helper: null, step: "lead" };
  const groups = fiGroups(X, c), need = c.handed ? [] : X.queueOf(c)?.skills ?? [], lang = fiBase(c.lang), before = fiBefore(X, c);
  const free = X.agents.filter((a) => !a.gone && a.role !== "observer" && a.status === "online" && (X.spare(a.id, c.channel, now) > 0 || c.assignee === a.id));
  return srChoose({ account: c.customer, desk: FI_CAN, skill: FI_CAN, right: null, country: "", region: null, lang, about: not, ...(before ? { before } : {}) },
    free.map((a) => ({ id: a.id, desk: FI_CAN, langs: a.langs.length ? a.langs.map(fiBase) : [lang], load: X.load(a.id, c.channel, now), last: a.lastAssigned[c.channel] ?? -1,
      skills: (!groups.length || a.groups.some((g) => groups.includes(g))) && need.every((s) => a.skills.includes(s)) ? [FI_CAN] : [] })));
}
/** How often a person passed it on. */
export const fiPasses = (c: Conversation): number => c.history.filter((h) => h.what === "transferred").length;
/** Gives a waiting chat to the right person; without one, to a lead who is here. */
export function fiGive(X: LiveInbox, conv: string, now: number, not: readonly string[] = []): InRes & FiChoice {
  const c = fiConv(X, conv), none: FiChoice = { helper: null, step: "lead" }; if (!c) return { ok: false, why: "conversation", ...none };
  if (c.state === "solved" || c.state === "closed") return { ok: false, why: "state", ...none };
  const pick = fiChoose(X, conv, now, not), to = pick.helper ?? X.agents.find((a) => fiLead(a) && !a.gone && a.status === "online" && !not.includes(a.id))?.id;
  if (!to) return { ok: false, why: "lead", ...none };
  return { ...X.assign(conv, to, now), helper: to, step: pick.step };
}
/** Passes a chat on, with a note, at most once. The second time it goes to a lead, who keeps it to the end; a lead cannot pass it again. */
export function fiPass(X: LiveInbox, conv: string, by: string, note: string, now: number): InRes & { helper?: string; last?: boolean } {
  const c = fiConv(X, conv), me = X.agent(by); if (!c || !me) return { ok: false, why: c ? "agent" : "conversation" };
  if (c.assignee !== by || c.state === "solved" || c.state === "closed") return { ok: false, why: "state" }; if (!note.trim()) return { ok: false, why: "note" };
  const last = fiPasses(c) >= 1; if (last && fiLead(me)) return { ok: false, why: "last" };
  const lead = X.agents.find((a) => fiLead(a) && !a.gone && a.status === "online" && a.id !== by)?.id ?? null, to = last ? lead : fiChoose(X, conv, now, [by]).helper ?? lead;
  if (!to) return { ok: false, why: "lead" };
  const w = X.write(conv, by, "note", note.trim(), now); if (!w.ok) return w;
  X.assign(conv, to, now); c.history.push({ at: now, what: "transferred", by });
  return { ok: true, helper: to, last };
}
/** What the customer sees while a person is looked for, and when one is here. `group` and `person` give names in the reader's language. */
export function fiState(X: LiveInbox, conv: string, now: number, name: { person: (id: string) => string; group: (id: string) => string }, online = true): FiState | null {
  const c = fiConv(X, conv); if (!c) return null; const say = (state: string, values: Record<string, string> = {}): FiState => ({ state, values });
  if (!online) return say("offline"); if (c.state === "solved" || c.state === "closed") return say("solved");
  const a = c.assignee ? X.agent(c.assignee) : undefined;
  if (a && !a.gone) {
    const n = { name: name.person(a.id) }; if (a.status !== "online") return say("back", n);
    if (!X.of(conv).some((m) => m.author === a.id && !m.fromCustomer && m.kind !== "note")) return say("reading", n);
    return say(fiLead(a) ? "supervisor" : "online", n);
  }
  const cal = X.cal(c.calendar); if (bizMinutes(cal, now, now + 1) !== 1) return { ...say("closed"), opens: bizAdd(cal, now, 1) - 1 };
  const last = c.history.at(-1); if (last?.what === "returned") return say("lost", { name: name.person(last.by) });
  if (c.handed) return say("team", { team: name.group(c.handed) });
  return say(X.waiting(now)[0]?.id === c.id ? "next" : "looking");
}
