/** Offers, codes and prices for larger numbers as a buyer sees them (rules: ts/src/marketoffers.ts): the price now with the true price
 *  before, what else saves money, the offers page, and a typed code with its answer. No countdown and nothing that hurries. Words:
 *  web/market (prefix mko_). */
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import type { MkListing } from "./market.js";
import { moIn, moShown, moTakesPart } from "./marketoffers.js";
import type { MoOffer, MoWhy } from "./marketoffers.js";

export interface MofLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number, digits?: number) => string; money: (minor: number, currency: string) => string; lang: string; btn: { primary: string; secondary: string } }
/** A shop's offers everybody may see: those with a code are known only to who has the code. */
export const mofOpen = (deals: readonly MoOffer[] | undefined, shop: string, now: number): MoOffer[] => (deals ?? []).filter((o) => o.shop === shop && !o.code && o.from <= now && now < o.to);
export const mofPct = (bp: number, lang: string, sign = false): string => new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: bp % 100 ? 1 : 0 }).format((sign ? -bp : bp) / 10_000);
const mofDay = (s: number, lang: string): string => new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(new Date(s * 1000));
/** The price beside an item: now, how much less, and the lowest price of the 30 days before, in words. */
export function mofPriceHtml(x: MkListing, deals: readonly MoOffer[] | undefined, now: number, o: MofLook, cls: string): string {
  const v = moShown(x, (deals ?? []).filter((y) => y.shop === x.shop), now), { t, esc } = o; if (v.before === null) return `<span class="${cls}">${esc(o.money(v.price, x.currency))}</span>`;
  return `<span class="${cls}">${esc(o.money(v.price, x.currency))} <span class="mk-less" dir="ltr">${esc(mofPct(v.off_bp - (v.off_bp % 100), o.lang, true))}</span></span><span class="mk-sub">${esc(t("mko_was", { n: o.num(MARKET.offers.before_days), price: o.money(v.before, x.currency) }))}</span>`;
}
/** One offer in words. name: an item's name by its id. */
export function mofSays(d: MoOffer, x: string, name: (id: string) => string, cur: string, o: MofLook): string {
  const { t } = o, off = d.bp !== undefined ? mofPct(d.bp, o.lang) : o.money(d.off ?? 0, cur);
  return d.kind === "percent" ? t("mko_says_percent", { p: off, x }) : d.kind === "amount" ? t("mko_says_amount", { price: off, x }) : d.kind === "n_pay" ? t("mko_says_n_pay", { n: o.num(d.n!), x, pay: o.num(d.pay!) }) : d.kind === "n_for" ? t("mko_says_n_for", { n: o.num(d.n!), x, price: o.money(d.price!, cur) })
    : d.kind === "together" ? t("mko_says_together", { x, y: (d.with ?? []).map(name).join(", "), price: o.money(d.price!, cur) }) : t("mko_says_spend", { least: o.money(d.least!, cur), price: off });
}
/** The offers that need more than one piece, or a sum, for this item. */
export const mofGroups = (x: MkListing, deals: readonly MoOffer[] | undefined, now: number): MoOffer[] => (moTakesPart(x) ? mofOpen(deals, x.shop, now).filter((d) => d.kind !== "percent" && d.kind !== "amount" && (moIn(d, x) || !!d.with?.includes(x.id))) : []);
export function mofItemHtml(x: MkListing, deals: readonly MoOffer[] | undefined, now: number, name: (id: string) => string, o: MofLook): string {
  const { t, esc } = o, list = [...mofGroups(x, deals, now).map((d) => `<li><strong>${esc(mofSays(d, d.with?.includes(x.id) ? (d.skus ?? []).map(name).join(", ") : x.title ?? x.name, d.with?.includes(x.id) ? () => x.title ?? x.name : name, x.currency, o))}</strong><span class="mk-sub">${esc(t("mko_until", { date: mofDay(d.to, o.lang) }))}</span></li>`)];
  const steps = (x.steps ?? []).map((s) => `<li>${esc(t("mko_step", { n: o.num(s.from), price: o.money(s.price, x.currency) }))}</li>`).join("");
  return `${list.length ? `<section class="mk-deals"><h2>${esc(t("mko_offers"))}</h2><ul data-order="fixed" data-why="most_used">${list.join("")}</ul></section>` : ""}${steps ? `<section class="mk-deals"><h2>${esc(t("mko_steps"))}</h2><ul data-order="fixed" data-why="time_size">${steps}</ul></section>` : ""}`;
}
/** What stands on the offers page: a truly lower price first, the largest part off on top, then what saves on more pieces. An item in sizes
 *  stands there once. */
export function mofFound(listings: readonly MkListing[], deals: readonly MoOffer[] | undefined, now: number): MkListing[] {
  const all = listings.filter((x) => x.live && x.in_stock).map((x) => ({ x, off: moShown(x, (deals ?? []).filter((y) => y.shop === x.shop && !y.code), now).off_bp, more: mofGroups(x, deals, now).some((d) => d.kind !== "spend") })).filter((r) => r.off || r.more).sort((a, b) => b.off - a.off || (a.x.id < b.x.id ? -1 : 1)), seen = new Set<string>();
  return all.filter(({ x }) => { const k = x.group ?? x.id; if (seen.has(k)) return false; seen.add(k); return true; }).map((r) => r.x);
}
const MOF_WHY: Record<MoWhy, string> = { unknown: "mko_unknown", not_yet: "mko_not_yet", over: "mko_code_over", used_up: "mko_used_up", used_before: "mko_used_before", not_these: "mko_not_these", spend_more: "mko_spend_more" };
/** A shop's code: typed once, answered at once, and why when it does nothing. */
export function mofCodeHtml(shop: string, typed: string, asked: string, why: MoWhy | null, o: MofLook, online: boolean): string {
  const { t, esc } = o, said = !asked ? "" : why === null ? noticeHtml(t, { level: "success", text: t("mko_code_ok") }) : why === "unknown" ? noticeHtml(t, { level: "error", text: t("mko_unknown"), field: "mkCode", how: t("fd_type_again") }) : noticeHtml(t, { level: "info", text: t(MOF_WHY[why]) });
  return `<details class="mk-tools mk-codebox"${asked || typed ? " open" : ""}><summary>${esc(t("mko_code"))}</summary><div class="mk-find"><label for="mkCode">${esc(t("mko_code"))}</label><div class="mk-findrow"><input id="mkCode" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" maxlength="${MARKET.offers.code.longest + 4}" placeholder="SPRING-10" value="${esc(typed)}" data-in="mk:code" data-unsaved="off"><button type="button" class="${o.btn.secondary}" data-act="mk:usecode:${esc(shop)}"${online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`}>${esc(t("mko_use_code"))}</button></div>${said}</div></details>`;
}
/** What the offers took off, above the full amount. */
export const mofSavedHtml = (sum: number, cur: string, o: MofLook): string => (sum ? `<div class="mk-save"><dt>${o.esc(o.t("mko_saved"))}</dt><dd>${o.esc(o.money(-sum, cur))}</dd></div>` : "");
