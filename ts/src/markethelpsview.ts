/** The smaller helps on LynkMarket's screens: suggestions under the search box, what goes well together, and what is saved for later
 *  (rules: ts/src/markethelps.ts). Words: web/market (prefix mko_x_). */
import { copyFieldHtml } from "./copyfield.js";
import { mxSuggest } from "./markethelps.js";
import type { MkListing } from "./market.js";
import type { MkLook } from "./marketview.js";

/** An item taken out of the basket for later, with how many. It lives on the person's own device, like the basket. */
export type MxLater = Record<string, number>;
/** The suggestions for what is typed now; empty when there are none. The host puts it in #mkHints while the person types. */
export function mxHintsHtml(listings: readonly MkListing[], typed: string, labels: Record<string, string>, o: Pick<MkLook, "t" | "esc" | "icon">): string {
  const { t, esc } = o, found = mxSuggest(listings, typed, labels);
  return found.length ? `<ul class="mk-hints" aria-label="${esc(t("ph_suggested"))}" data-order="fixed" data-why="most_used">${found.map((x) => `<li><button type="button" data-act="mk:hint:${x.kind}:${esc(x.id)}">${o.icon(x.kind === "item" ? "ui-search" : "ui-grid")}<span>${esc(x.text)}</span></button></li>`).join("")}</ul>` : "";
}
/** What the shop says goes well with an item: each with its price, and one button for all of them. */
export function mxGoesHtml(id: string, cards: readonly string[], together: string, o: MkLook): string {
  const { t, esc } = o; if (!cards.length) return "";
  return `<section class="mk-goes"><h2>${esc(t("mko_x_goes"))}</h2><p class="mk-sub">${esc(t("mko_x_goes_by"))}</p><ul class="mk-list" data-order="fixed" data-why="most_used">${cards.join("")}</ul><p><strong>${esc(t("mko_x_together", { price: together }))}</strong></p><button type="button" class="${o.btn.secondary}" data-act="mk:goesall:${esc(id)}">${o.icon("ui-cart")}<span>${esc(t("mko_x_all"))}</span></button></section>`;
}
/** What was saved for later, under the basket: put back with one tap, or taken out. */
export function mxLaterHtml(rows: readonly { x: MkListing; qty: number; name: string }[], o: MkLook): string {
  const { t, esc } = o; if (!rows.length) return "";
  return `<section class="mk-box"><h2>${esc(t("mko_x_laters"))}</h2><ul class="mk-lines" data-order="fixed" data-why="time_size">${rows.map(({ x, qty, name }) => `<li><span class="mk-lname mk-inrow">${esc(name)}${qty > 1 ? ` × ${esc(o.num(qty))}` : ""}${x.in_stock ? "" : `<span class="mk-out">${esc(t("mk_out"))}</span>`}</span><span class="mk-line">${esc(o.money(x.price * qty, x.currency))}</span><span class="mk-acts mk-laterdo">${x.in_stock ? `<button type="button" class="${o.btn.secondary}" data-act="mk:putback:${esc(x.id)}" aria-label="${esc(`${t("mko_x_back")}: ${name}`)}">${esc(t("mko_x_back"))}</button>` : ""}<button type="button" class="${o.btn.secondary}" data-act="mk:laterout:${esc(x.id)}" aria-label="${esc(`${t("mk_remove")}: ${name}`)}">${esc(t("mk_remove"))}</button></span></li>`).join("")}</ul></section>`;
}
/** An item's own address to give to somebody: it says nothing about who shared it. */
export function mxShareHtml(name: string, address: string, o: MkLook): string {
  return `<details class="mk-tools"><summary>${o.esc(o.t("mko_s_share"))}</summary><p class="mk-note">${o.esc(o.t("mko_s_how"))}</p>${copyFieldHtml(o.t, { name, value: address, ltr: true })}</details>`;
}
