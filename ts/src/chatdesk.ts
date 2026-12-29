/** The everyday steps of a chat: correcting or taking back a message, lists, their order and labels (core/chat_desk.py is the reference;
 *  rules in catalog/service.v1.json contact_centre.desk). Used by the team's inbox and by a person's own chats. It brings in nothing. */
export interface DkMsg { mine: boolean; words: boolean; at: number; removed: boolean; answered: boolean }
export interface DkRule { fix_minutes: number; labels_max: number; label_chars: number }
const dkOwn = (m: DkMsg, now: number, r: Pick<DkRule, "fix_minutes">): string => (!m.mine ? "not_yours" : m.removed ? "gone" : !m.words ? "stays" : now - m.at > r.fix_minutes ? "too_late" : "");
/** Only one's own words, for a short time, and never once the other side has answered them. */
export const dkFixWhy = (m: DkMsg, text: string, now: number, r: Pick<DkRule, "fix_minutes">): string => dkOwn(m, now, r) || (m.answered ? "answered" : !text.trim() ? "empty" : "");
export const dkBackWhy = (m: DkMsg, now: number, r: Pick<DkRule, "fix_minutes">): string => dkOwn(m, now, r);
export const DK_LISTS = ["all", "mine", "nobody", "ours", "late"] as const;
export const DK_ORDERS = ["due", "urgent", "new", "old"] as const;
export type DkList = (typeof DK_LISTS)[number];
export type DkOrder = (typeof DK_ORDERS)[number];
export interface DkConv { id: string; seq: number; last: number; due: number | null; priority: string; assignee: string | null; open: boolean; /** The customer waits for the team. */ ours: boolean; late: boolean }
export const dkInList = (name: DkList, c: DkConv, who: string): boolean => (name === "mine" ? c.assignee === who : name === "nobody" ? c.assignee === null && c.open : name === "ours" ? c.open && c.ours : name === "late" ? c.open && c.late : true);
export function dkOrder<C extends DkConv>(cs: readonly C[], how: DkOrder): C[] {
  const rank = (p: string): number => ["low", "normal", "high", "urgent"].indexOf(p), due = (a: C, b: C): number => Number(a.due === null) - Number(b.due === null) || (a.due ?? 0) - (b.due ?? 0);
  return [...cs].sort((a, b) => (how === "due" ? due(a, b) : how === "new" ? b.last - a.last : how === "old" ? a.last - b.last : rank(b.priority) - rank(a.priority) || due(a, b)) || a.seq - b.seq);
}
export const dkLabel = (text: string): string => text.split(/\s+/).filter(Boolean).join(" ");
export const dkLabelWhy = (text: string, has: readonly string[], r: DkRule): string => { const t = dkLabel(text), n = [...t].length; return n < 1 || n > r.label_chars || (has.length >= r.labels_max && !has.some((x) => x.toLowerCase() === t.toLowerCase())) ? "label" : ""; };
