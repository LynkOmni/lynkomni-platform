/** What a buyer sees of an item's own page (rules: ts/src/marketpage.ts; the cloud: services/market_page.py): its details, each one's
 *  name in the reader's language, and the shop's longer page in parts. Words: web/market (mkp_). */
import { MPG, type MpgDetails } from "./marketpage.js";
import { pictureHtml } from "./placeholder.js";

export interface MpvPage { details: MpgDetails; parts: readonly { head: string; text: string; picture: string | null }[] }
/** Which word names a detail; the keys stand here in full so that a page carries their words. */
export const MPV_WORD: Record<(typeof MPG.details)[number], string> = { made_of: "mkp_made_of", contents: "mkp_contents", size: "mko_size", for_whom: "mkp_for_whom", use: "mkp_use", care: "mkp_care", keep: "mkp_keep", origin: "mkp_origin", warranty: "mkp_warranty" };
export interface MpvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string }
export function mpvHtml(p: MpvPage | undefined, o: MpvLook): string {
  if (!p) return ""; const { t, esc } = o, rows = MPG.details.filter((k) => p.details[k]);
  const parts = p.parts.map((x) => `<section class="mk-part"><h3>${esc(x.head)}</h3>${x.picture ? pictureHtml(x.picture, x.head, "4 / 3") : ""}${x.text ? `<p>${esc(x.text)}</p>` : ""}</section>`).join("");
  return rows.length || parts ? `<section class="mk-about" aria-label="${esc(t("mkp_about"))}"><h2>${esc(t("mkp_about"))}</h2>${rows.length ? `<dl class="mk-facts">${rows.map((k) => `<div><dt>${esc(t(MPV_WORD[k]))}</dt><dd>${esc(p.details[k]!)}</dd></div>`).join("")}</dl>` : ""}${parts}</section>` : "";
}
/** The same, as it is read aloud. */
export const mpvSays = (p: MpvPage | undefined, o: MpvLook): string[] => (p ? [...MPG.details.filter((k) => p.details[k]).map((k) => `${o.t(MPV_WORD[k])}: ${p.details[k]!}`), ...p.parts.flatMap((x) => [x.head, x.text])] : []);
