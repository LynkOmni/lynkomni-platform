/** LynkQuery: a text that others read and comment on through a link, without signing in (services/query_share.py; catalog/query.v1.json "passing").
 *  Nobody is asked for a name; a comment with an email address or a phone number is refused on the device already, and again in the cloud. */
import { asciiDigits } from "./codefield.js";
import { QUERY_REG } from "./query.generated.js";

/** One comment: on which paragraph (from 1; 0 is the whole text), what it says, its day, its number and, when it proposes another wording for the paragraph, what became of it. */
export type QyRemark = [part: number, text: string, day: string, id?: number, state?: "" | "new" | "taken" | "left"];
export interface QyPassed { id: number; title: string; by: string; ends: string; /** How each paragraph begins. */ parts: string[]; remarks: QyRemark[] }
export interface QyReading { title: string; parts: string[]; lang: string; until: string; remarks: QyRemark[]; look?: { logo: string | null; colour: string | null } }

/** The paragraphs of a text as people typed it. */
export const qyParagraphs = (text: string): string[] => text.split(/\r?\n/).map((x) => x.split(/\s+/).filter(Boolean).join(" ")).filter(Boolean);
/** Why a comment is not taken; null when it is. */
export function qyRemarkWhy(text: string, had: number, old: string | null = null): "fields" | "too_long" | "private" | "full" | null {
  const P = QUERY_REG.passing, x = text.split(/\s+/).filter(Boolean).join(" "), own = (y: string): boolean => y.includes("@") || /\d{7,}/.test(asciiDigits(y).replace(/[\s().+/-]/g, "")); return !x || x === old ? "fields" : x.length > (old === null ? P.remark_max : P.wording_max) ? "too_long" : own(x) && !(old !== null && own(old)) ? "private" : had >= P.remarks_most ? "full" : null;
}
