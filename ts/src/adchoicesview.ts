/** How each platform takes a choice, said beside it (ADS piece 1, improvement 214): exact needs no word, a hint and "not possible" are always said. Words adp_ch_. */
import type { AdWay, AdWhyNot } from "./adchoices.js";

export interface AdChoiceLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string }
export function adChoiceNoteHtml(L: AdChoiceLook, ways: Readonly<Record<string, readonly [AdWay, AdWhyNot]>>, name: (platform: string) => string): string {
  const of = (w: AdWay): string => new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(Object.keys(ways).filter((k) => ways[k]![0] === w).map(name)), hint = of("hint"), no = of("no");
  return `${hint ? `<p class="sv-note">${L.esc(L.t("adp_ch_hint", { name: hint }))}</p>` : ""}${no ? `<p class="sv-note">${L.esc(L.t("adp_ch_no", { name: no }))}</p>` : ""}`;
}
