/** LynkQuery: a text that others read and comment on through a link, without signing in (services/query_share.py; catalog/query.v1.json "passing").
 *  Nobody is asked for a name; a comment with an email address or a phone number is refused on the device already, and again in the cloud. */
import { asciiDigits } from "./codefield.js";
import { QUERY_REG } from "./query.generated.js";

/** One comment: on which paragraph (from 1; 0 is the whole text), what it says and its day. */
export type QyRemark = [part: number, text: string, day: string];
export interface QyPassed { id: number; title: string; by: string; ends: string; /** How each paragraph begins. */ parts: string[]; remarks: QyRemark[] }
export interface QyReading { title: string; parts: string[]; lang: string; until: string; remarks: QyRemark[]; look?: { logo: string | null; colour: string | null } }

/** The paragraphs of a text as people typed it. */
export const qyParagraphs = (text: string): string[] => text.split(/\r?\n/).map((x) => x.split(/\s+/).filter(Boolean).join(" ")).filter(Boolean);
/** Why a comment is not taken; null when it is. */
export function qyRemarkWhy(text: string, had: number): "fields" | "too_long" | "private" | "full" | null {
  const P = QUERY_REG.passing, x = text.trim(); return !x ? "fields" : x.length > P.remark_max ? "too_long" : x.includes("@") || /\d{7,}/.test(asciiDigits(x).replace(/[\s().+/-]/g, "")) ? "private" : had >= P.remarks_most ? "full" : null;
}
