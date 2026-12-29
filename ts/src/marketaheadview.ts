/** Ordering an item before it is on sale, for the buyer (rules: ts/src/marketahead.ts; the cloud: services/market_ahead.py): nothing is
 *  paid before it is here, and letting go is one tap. Words: web/market (prefix mko_a_). */
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import type { MkListing } from "./market.js";
import { maNotYet, maPrice } from "./marketahead.js";
import type { MkLook } from "./marketview.js";

/** What a person ordered ahead, by item. `until` is the last day it is kept, once it is here. */
export type MaMine = Record<string, { qty: number; price: number; until: number | null }>;
export const maDate = (day: number, lang: string): string => new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(day * 86_400_000));
/** The item at the price this person pays: the one they saw when it is kept for them, or a lower one. */
export const maAt = (x: MkListing, mine: MaMine, today: number): MkListing => { const m = mine[x.id]; return m && m.until !== null && today <= m.until && maPrice(m.price, x.price) !== x.price ? { ...x, price: maPrice(m.price, x.price) } : x; };
/** On the item's page, in place of the basket button while it is not on sale; and above it once it is kept for this person. */
export function maItemHtml(x: MkListing, mine: MaMine, today: number, online: boolean, o: MkLook): string {
  const { t, esc } = o, m = mine[x.id], off = online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`, drop = `<button type="button" class="${o.btn.secondary}" data-act="mk:a_drop:${esc(x.id)}"${off}>${esc(t("mko_a_drop"))}</button>`;
  if (!maNotYet(x.from_day, today)) return m && m.until !== null && today <= m.until ? `${noticeHtml(t, { level: "success", text: t("mko_a_here", { date: maDate(m.until, o.lang) }) })}${drop}` : "";
  return `<p><strong>${esc(t("mko_a_from", { date: maDate(x.from_day!, o.lang) }))}</strong></p>${m ? `${noticeHtml(t, { level: "success", text: t("mko_a_done") })}${drop}` : `<button type="button" class="${o.btn.primary}" data-act="mk:a_do:${esc(x.id)}"${off}>${esc(t("mko_a_do"))}</button><p class="mk-note">${esc(t("mko_a_how", { n: o.num(MARKET.ahead.kept_days) }))}</p>`}`;
}
/** With the person's orders: everything they ordered ahead. */
export function maListHtml(listings: readonly MkListing[], mine: MaMine, o: MkLook): string {
  const { t, esc } = o, rows = Object.entries(mine).flatMap(([id, m]) => listings.filter((x) => x.id === id).map((x) => ({ x, m }))); if (!rows.length) return "";
  return `<section class="mk-box"><h2>${esc(t("mko_a_title"))}</h2><ul class="mk-lines" data-order="fixed" data-why="time_size">${rows.map(({ x, m }) => `<li><span class="mk-lname">${esc(x.name)}<span class="mk-sub mk-block">${esc(m.until === null ? (x.from_day ? t("mko_a_from", { date: maDate(x.from_day, o.lang) }) : t("mko_a_done")) : t("mko_a_here", { date: maDate(m.until, o.lang) }))}</span></span><span class="mk-acts mk-laterdo"><button type="button" class="${o.btn.secondary}" data-act="mk:item:${esc(x.id)}" aria-label="${esc(`${t("mk_open")}: ${x.name}`)}">${esc(t("mk_open"))}</button></span></li>`).join("")}</ul></section>`;
}
