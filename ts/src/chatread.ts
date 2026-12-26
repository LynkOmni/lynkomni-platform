/** Both sides write in their own language (CHAT 27): what the team reads. A message in another language is shown in the reader's, says so, and
 *  has the original one tap away. The words come from LynkOmni's own engine through the door (services/chat_world.py read_in; no text leaves
 *  LynkOmni's servers); a translation that changes a number, an amount, a date or a kept word is never shown (ts/src/chatexact.ts). */
import { checkMeaning } from "./chatexact.js";

/** A translation; null when the engine could not do it, undefined when it has not answered or is not there. */
export type CrDoor = (text: string, from: string, to: string) => string | null | undefined;
export interface CrRead { text: string; from: string; state: "own" | "translated" | "original" | "failed" | "waiting" }
const crBase = (l: string): string => l.toLowerCase().split("-")[0]!;
export function crRead(text: string, from: string, to: string, door: CrDoor | undefined, o: { original?: boolean; online?: boolean; kept?: readonly string[] } = {}): CrRead {
  const as = (state: CrRead["state"], shown = text): CrRead => ({ text: shown, from, state });
  if (!text.trim() || crBase(from) === crBase(to) || !door) return as("own");
  const got = door(text, from, to); if (got === undefined) return as(o.online === false ? "waiting" : "own");
  if (got === null || !got.trim() || !checkMeaning(text, from, got, to, o.kept ?? []).ok) return as("failed");
  return o.original ? as("original") : as("translated", got);
}
/** A language's name in the reader's language; its code where the device does not know it. */
export function crLang(code: string, reader: string): string { try { return new Intl.DisplayNames([reader], { type: "language" }).of(code) ?? code; } catch { return code; } }
