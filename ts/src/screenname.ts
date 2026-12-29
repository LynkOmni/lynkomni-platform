/** The name a screen many people see may show (REAL NAME UPDATE, blueprint 103.9 section 13; catalog/shared-screens.v1.json names):
 *  the display name the person chose, else only the first word of the business's own record, or initials when the business prefers.
 *  Never a whole name from a record, a contact detail or anything else. The same rules as core/shared_screens.py (shared cases). */
import { SHARED_SCREENS } from "./sharedscreens.generated.js";

export type NameHow = "display" | "initials";
export interface ScreenPerson { name: string; /** The display name the person chose themself. */ display?: string }
const snMax = SHARED_SCREENS.names.max_letters;
/** Written without a space between the family name and the given name, so one word may be the whole name. */
const snWhole = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
/** Letters that join: a space keeps two initials from reading as a word. */
const snJoined = /\p{Script=Arabic}/u;
const snWords = (s: string): string[] => s.split(/\s+/u).filter((w) => /[\p{L}\p{N}]/u.test(w));
const snContact = (s: string): boolean => /@|:\/\/|www\./iu.test(s) || [...s].filter((c) => /\p{Nd}/u.test(c)).length >= 7;
const snLetter = (w: string): string => /[\p{L}\p{N}]\p{M}*/u.exec(w)?.[0] ?? "";
export function screenName(p: ScreenPerson, how: NameHow = "display"): string {
  const own = snContact(p.display ?? "") ? "" : snWords(p.display ?? "").join(" "), rec = snWords(p.name); if ((!own && snContact(p.name)) || (!own && !rec.length)) return "";
  if (how === "initials") { const w = own ? own.split(" ") : rec, a = snLetter(w[0]!); return w.length === 1 || snWhole.test(a) ? a : a + (snJoined.test(a) ? " " : "") + snLetter(w[w.length - 1]!); }
  const all = own || (rec.length === 1 && snWhole.test(rec[0]!) ? snLetter(rec[0]!) : rec[0]!), cut = [...all];
  return cut.length > snMax ? cut.slice(0, snMax - 1).join("").trimEnd() + "…" : all;
}
/** Several people in one list: two who would read the same get the first letter of their last word, and a number if that is the same too. */
export function screenNames(people: readonly ScreenPerson[], how: NameHow = "display"): string[] {
  const one = people.map((p) => screenName(p, how)), same = (l: readonly string[], x: string): boolean => l.filter((y) => y === x).length > 1;
  const two = one.map((x, i) => { const w = snWords(people[i]!.name); return x && how === "display" && same(one, x) && w.length > 1 ? `${x} ${snLetter(w[w.length - 1]!)}.` : x; }), n: Record<string, number> = {};
  return two.map((x) => (x && same(two, x) ? `${x} ${(n[x] = (n[x] ?? 0) + 1)}` : x));
}
