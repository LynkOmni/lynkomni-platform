/** Three figures for a shop on a platform, on the page (ADS piece 9; improvement 192): what the shop there says, what the ad says and what is left, with every step
 *  between them. Rules: ts/src/adshopsum.ts; cloud: services/ad_shopsum.py. Words adp_tt_ of web/advert. */
import { adShopThree } from "./adshopsum.js";
import type { AdShopOrder, AdShopStep } from "./adshopsum.js";

export interface AdShopSaid { shop: number; ads: number; orders: readonly AdShopOrder[] }
export interface AdShopLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; money: (cents: number) => string }
const ASV_STEP: Readonly<Record<string, string>> = { rest: "adp_tt_rest", rest_ads: "adp_tt_rest", tax: "adp_tt_tax", help: "adp_tt_help", back: "adp_tt_back", creator: "adp_tt_creator", fees: "adp_tt_fees", goods: "adp_c_goods", delivery: "adp_tt_way", spent: "adp_spent" };
export function adShopSumHtml(L: AdShopLook, name: string, said: AdShopSaid, spent: number): string {
  const { t, esc } = L, r = adShopThree(said.shop, said.ads, spent, said.orders), num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), of = (n: number | null): string => (n === null ? "–" : L.money(n));
  const big = (word: string, n: number | null, more = ""): string => `<tr><th scope="row">${esc(word)}${more ? ` <span class="sv-sub">${esc(more)}</span>` : ""}</th><td class="of-num"><strong>${esc(of(n))}</strong></td></tr>`;
  const step = ([k, n]: AdShopStep): string => `<tr><th scope="row" class="ad-step">${esc(t(ASV_STEP[k]!, { name }))}</th><td class="of-num" dir="ltr">${n > 0 ? "+" : "−"}${esc(L.money(Math.abs(n)))}</td></tr>`;
  return `<h3>${esc(t("adp_tt_title"))}</h3><div class="ad-table" tabindex="0" role="region" aria-label="${esc(t("adp_tt_title"))}"><table class="of-table"><tbody>${big(t("adp_tt_shop", { name }), r.shop)}${r.a.map(step).join("")}${big(t("adp_tt_ads"), r.ads, r.own ? t("adp_tt_own", { n: L.money(r.own) }) : "")}${r.b.map(step).join("")}${big(t("adp_tt_books"), r.books)}</tbody></table></div>
    ${r.unknown ? `<p class="sv-note">${esc(t("adp_tt_unknown", { n: num(r.unknown) }))}</p>` : ""}${r.back[0] === null ? "" : `<h4>${esc(t("adp_tt_each", { n: L.money(100) }))}</h4><ul class="sv-rows">${([["adp_tt_ads", r.back[0]], ["adp_tt_each2", r.back[1]], ["adp_tt_books", r.back[2]]] as const).map(([k, n]) => `<li><span class="sv-main"><span class="sv-nm">${esc(t(k))}</span></span><strong>${esc(of(n))}</strong></li>`).join("")}</ul>`}`;
}
