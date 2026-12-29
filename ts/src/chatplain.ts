/** Words as they are compared in LynkChat and LynkSupport (core/chat_answers.py plain is the reference). */
export const CA_PAIRS = /^(ja|zh|th|lo|km|my)/;   // written without spaces: compared by pairs of letters
/** Digits of every script as 0 to 9, so "2" typed in Arabic, Bengali or Hindi digits is still 2. */
const caDigits = (s: string): string => s.replace(/\p{Nd}/gu, (ch) => { const p = ch.codePointAt(0)!, low = p & 15; return String(/\p{Nd}/u.test(String.fromCodePoint(p - low)) ? low : low - 6); });
export const caPlain = (s: string): string => caDigits(s.normalize("NFKC")).toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
