/** What can be done with an email where it lies now. A button stands only where it does something: what is in the trash is not deleted a second time, what is archived goes back to the inbox. */
import type { Conv } from "./door.js";
export interface Can { archive: boolean; /** The word for bringing it back, when it lies somewhere else. */ inbox: "" | "a_inbox" | "a_not_spam"; trash: boolean; /** Only from the trash, and only for good. */ forever: boolean; snooze: boolean; spam: boolean; mute: "mute" | "unmute" | ""; /** Drafts are thrown away, nothing else. */ drop: boolean; /** Labels, read and unread. */ marks: boolean }
export function can(l: readonly Conv[]): Can {
  const all = (...p: string[]): boolean => l.length > 0 && l.every((c) => p.includes(c.place)), none = (...p: string[]): boolean => l.length > 0 && !l.some((c) => p.includes(c.place)), own = none("drafts", "scheduled"), bin = !none("trash", "spam", "door", "held"), theirs = l.some((c) => c.place !== "sent");
  return { archive: own && !bin && l.some((c) => c.place === "inbox"), inbox: all("spam") ? "a_not_spam" : all("archive", "snoozed", "trash", "spam", "door", "held") ? "a_inbox" : "", trash: own && none("trash"), forever: all("trash"), snooze: own && !bin && none("sent"), spam: own && !bin && theirs, mute: own && !bin ? l.every((c) => c.muted) ? "unmute" : "mute" : "", drop: all("drafts"), marks: own };
}
