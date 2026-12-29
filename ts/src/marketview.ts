/** LynkMarket for buyers, on screen (MARKETPLACE UPDATE, blueprint 104 and 104.7; section 7 row 104.6): browse and search, one item,
 *  compare, the baskets (one for each shop) and how an order is received, with the full amount before paying. Every rule is
 *  ts/src/market.ts; the payment itself is the shared pay focus frame (ts/src/personframe.ts). Words: web/market (prefix mk_). */
import { saverLineHtml } from "./saverline.js";
import type { SaverSaid } from "./saverline.js";
import { MARKET } from "./market.generated.js";
import { mkItemPart, mkMayRepeat, mkRegularMost, mkRegularPrice, mkAlertDue, mkBasketWays, mkBuyAgain, mkCompare, mkCounts, mkDeliveryChoices, mkFind, mkFindable, mkStars, mkTotals, mkUnitPrice, mkWays } from "./market.js";
import type { MkCategory, MkReturnRule, MkAlert, MkChoice, MkFilters, MkListing, MkOffer, MkShop } from "./market.js";
import { mcRegularsHtml, mcRepeatHtml, mcForm, mcMissing, mcOrderHtml, mcReportHtml, mcReturnHtml, mcReviewHtml, mcRuleText, mcSent, mcTap } from "./marketcare.js";
import type { McForm, McOrder, McRegular, McSaid } from "./marketcare.js";
import { mhAskHtml, mhFill, mhFillHtml, mhItemHtml, mhStart, mhTap, mhTyped } from "./markethelp.js";
import type { MhState, MhWorld } from "./markethelp.js";
import { mlHtml } from "./marketlook.js";
import type { MlRead } from "./marketlook.js";
import { menuOrder } from "./navigation.js";
import { noticeHtml } from "./errorbox.js";
import { personNameHtml, type ShownName } from "./personname.js";
import { pictureHtml } from "./placeholder.js";

export interface MkShopInfo extends MkShop { id: string; name: string; handle: string; metres: number | null; avatarHtml: string; /** The business's own website, if it gave one: always opened through the leaving notice. */ site?: string; returns?: MkReturnRule | null }
export interface MkLook {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; lang: string;
  money: (minor: number, currency: string) => string; num: (n: number, digits?: number) => string; btn: { primary: string; secondary: string }; searchHint: string; listHint: string; amountHint: string;
  /** Draws a link: inside LynkOmni plain, outside through the leaving notice (ts/src/outlink.ts outLinkHtml). */ link?: (href: string, label: string) => string;
  /** The report form with the thing attached (ts/src/reportform.ts); a page without it shows no way to report. */
  report?: () => string;
}
export type MkPlace = { at: "home" } | { at: "category"; id: string } | { at: "item"; id: string } | { at: "picture"; item: string; pic: string } | { at: "flag"; what: "offer" | "shop"; id: string } | { at: "flag"; what: "review"; id: string; item: string } | { at: "shop"; id: string } | { at: "compare" } | { at: "basket" } | { at: "together" } | { at: "saved"; list: string } | { at: "again" } | { at: "ask" } | { at: "look" } | { at: "order" | "report" | "return" | "review"; order: string } | { at: "list"; name: string; items: string[] } | { at: "receive"; shop: string };
/** A saved list: the price on the day an item was saved, so a lower one can be shown. `share` is the address of the link, or "". */
export interface MkList { id: string; name: string; items: { id: string; price: number; currency: string }[]; share: string }
/** The person's own orders, newest first (ts/src/marketcare.ts). */
export type MkPast = McOrder;
export interface MkState {
  place: MkPlace; query: string; filters: MkFilters; priceText: string; sort: string; compare: string[]; baskets: Record<string, Record<string, number>>;
  lists: MkList[]; newList: string; alerts: (MkAlert & { item: string })[]; past: MkPast[]; care: McForm; help: MhState; look: MlRead | null; lookBad: boolean; regulars: McRegular[]; often: string; mostPct: number; reported: string[]; /** the saved address the order goes to; "" is the first one */ to: string;
  way: string; choice: string; each: Record<string, { way: string; choice: string }>; told: { level: "success" | "info" | "error"; word: string; how?: string; vars?: Record<string, string | number> } | null;
}
export interface MkWorld { listings: readonly MkListing[]; shops: readonly MkShopInfo[]; offers: readonly MkOffer[]; currency: string; shareBps: number; online: boolean; decimals?: number; tracker?: (order: string) => string; now?: number; said?: Record<string, McSaid[]>;
  /** The seller's own LynkSaver rule on this basket, as the cloud answers it; null when none is on. */
  saver?: (shop: string, lines: readonly { id: string; price: number }[]) => MkSaved | null;
  /** The joint offer of several shops on all baskets, as the cloud answers it (services/market.py together): what comes off each shop's lines; null when none gives more than the shops' own. */
  joint?: (baskets: Readonly<Record<string, readonly { id: string; price: number }[]>>) => MkJoint | null; me?: ShownName | null;
  /** The person's saved addresses (LynkID), the one used first on top, with how far each is from a shop as the cloud worked it out (null: no pin). */ mine?: readonly MkMine[] }
export interface MkJoint { count: number; saved: number; percent: number; off: Record<string, number[]> }
export interface MkSaved extends SaverSaid { off: number[] }
export interface MkMine { id: string; label: string; line: string; away: Record<string, number | null> }

export const mkStart = (): MkState => ({ place: { at: "home" }, query: "", filters: {}, priceText: "", sort: "best", compare: [], baskets: {}, lists: [{ id: "first", name: "", items: [], share: "" }], newList: "", alerts: [], past: [], care: mcForm(), help: mhStart(), look: null, lookBad: false, regulars: [], often: "", mostPct: 10, reported: [], to: "", way: "", choice: "", each: {}, told: null });
const GROUP_ICON: Record<string, string> = { food_and_drink: "ui-cart", groceries: "ui-cart", goods: "ui-grid", services: "ui-user", digital: "ui-doc" };
const slug = (id: string): string => id.replace(/_/g, "-");
/** The address of a place (catalog/addresses.v1.json): LynkMarket at /, /explore/(category), /(shop), and one item under its shop. */
export function mkAddress(p: MkPlace, w: MkWorld): string {
  const shop = (id: string): string => w.shops.find((s) => s.id === id)?.handle ?? id;
  switch (p.at) {
    case "category": return `/explore/${slug(p.id)}`;
    case "shop": return `/${shop(p.id)}`;
    case "item": { const x = w.listings.find((y) => y.id === p.id); return x ? `/${shop(x.shop)}/${slug(x.category)}/${mkItemPart(x)}` : "/"; }
    case "picture": { const x = mkAddress({ at: "item", id: p.item }, w); return x === "/" ? x : `${x}?step=picture`; }
    case "flag": { const x = mkAddress(p.what !== "shop" ? { at: "item", id: p.what === "review" ? p.item : p.id } : { at: "shop", id: p.id }, w); return x === "/" ? x : `${x}?step=flag`; }
    case "compare": return "/?step=compare";
    case "basket": return "/?step=basket";
    case "together": return "/?step=together";
    case "saved": return "/?step=saved";
    case "again": return "/?step=again";
    case "ask": return "/?step=ask";
    case "look": return "/?step=look";
    case "order": return `/track/${p.order}`;
    case "report": case "return": case "review": return `/?step=${p.at}`;
    case "list": return "/?step=list";
    case "receive": return `/${shop(p.shop)}?step=receive`;
    default: return "/";
  }
}
/** A place's own name, for the Back arrow that names where it goes (NAVIGATION UPDATE 102.10). */
export function mkPlaceName(p: MkPlace, s: MkState, w: MkWorld, t: MkLook["t"]): string {
  const item = (id: string): string => w.listings.find((x) => x.id === id)?.name ?? "LynkMarket", shop = (id: string): string => w.shops.find((x) => x.id === id)?.name ?? "LynkMarket";
  switch (p.at) {
    case "category": return p.id ? t(`mk_c_${p.id}`) : "LynkMarket";
    case "item": return item(p.id);
    case "picture": return item(p.item);
    case "shop": return shop(p.id);
    case "receive": return shop(p.shop);
    case "compare": return t("mk_compare");
    case "basket": return t("mk_basket");
    case "saved": return s.lists.find((l) => l.id === p.list)?.name || t("mk_saved");
    case "list": return p.name || t("mk_list_first");
    case "again": case "order": return t("mk_again");
    case "report": case "return": case "review": return t(`mk_${p.at}`);
    case "ask": return t("ask_assist_short");
    case "look": return t("mk_q_title");
    default: return "LynkMarket";
  }
}
/** The places above this one, the start first: built behind a page that was opened from a link, a code or a search result. */
export function mkAbove(p: MkPlace, w: MkWorld): MkPlace[] {
  const home: MkPlace = { at: "home" };
  if (p.at === "home") return [];
  if (p.at === "item") { const x = w.listings.find((y) => y.id === p.id); return x ? [home, { at: "shop", id: x.shop }] : [home]; }
  if (p.at === "picture") { const i: MkPlace = { at: "item", id: p.item }; return [...mkAbove(i, w), i]; }
  return ["order", "report", "return", "review"].includes(p.at) ? [home, { at: "again" }] : [home];
}
const shopOf = (w: MkWorld, id: string): MkShopInfo | undefined => w.shops.find((s) => s.id === id);
export const mkBasketCount = (s: MkState): number => Object.values(s.baskets).reduce((n, b) => n + Object.values(b).reduce((a, q) => a + q, 0), 0);
const linesOf = (s: MkState, w: MkWorld, shop: string): { x: MkListing; qty: number }[] => Object.entries(s.baskets[shop] ?? {}).flatMap(([id, qty]) => { const x = w.listings.find((y) => y.id === id); return x && qty > 0 ? [{ x, qty }] : []; });
/** The first list is called Saved items in the reader's language until it is given a name. */
const listName = (l: MkList, o: MkLook): string => l.name || o.t("mk_list_first");
const helpWorld = (w: MkWorld): MhWorld => ({ listings: w.listings, currency: w.currency, decimals: w.decimals ?? 2, shopName: (id) => shopOf(w, id)?.name ?? "" });
const savedCount = (s: MkState): number => new Set(s.lists.flatMap((l) => l.items.map((i) => i.id))).size;
const goodsOf = (lines: readonly { x: MkListing; qty: number }[]): number => lines.reduce((n, l) => n + l.x.price * l.qty, 0);

const TO_WORD: Record<string, string> = { home: "mk_to_home", work: "mk_to_work", other: "mk_to_other" };
/** Where a delivery goes: the address the person picked, else the one they use first. */
export const mkTo = (s: MkState, w: MkWorld): MkMine | null => w.mine?.find((a) => a.id === s.to) ?? w.mine?.[0] ?? null;
/** Everything about receiving one shop's basket: the ways, the delivery choices and the full amount (null until all is chosen). */
export function mkReceive(s: MkState, w: MkWorld, shopId: string) {
  const lines = linesOf(s, w, shopId), shop = shopOf(w, shopId), { ways, split } = mkBasketWays(lines.map((l) => l.x));
  const repeat = s.often !== "" && typeof shop?.regular_off_bps === "number" && mkMayRepeat(lines.map((l) => l.x));
  const said = w.saver?.(shopId, lines.map((l) => ({ id: l.x.id, price: l.x.price * l.qty }))) ?? null, less = repeat ? lines.map((l) => ({ ...l, x: { ...l.x, price: mkRegularPrice(l.x.price, shop!.regular_off_bps!) } })) : lines;
  const on = !!said && said.saved > 0 && goodsOf(lines) - said.saved < goodsOf(less), saver = said && (on || !repeat) ? said : null, before = goodsOf(on ? lines : less);          // the shop's discount for a regular order or LynkSaver: the bigger one, never both
  if (!on) lines.splice(0, lines.length, ...less);
  const off = lines.map((_, i) => (on ? said!.off[i] ?? 0 : 0)), goods = before - (on ? said!.saved : 0);
  const way = ways.includes(s.way) ? s.way : ways[0] ?? "", d = shop && way === "delivery" ? mkDeliveryChoices(shop, goods, w.mine ? mkTo(s, w)?.away[shop.id] ?? null : shop.metres, null, repeat ? [] : w.offers, w.shareBps) : { choices: [] as MkChoice[], closed: null };
  const choice = d.choices.find((c) => c.id === s.choice) ?? d.choices[0] ?? null;
  return { repeat, lines, off, before, saver, on, shop, ways, split, way, choices: d.choices, closed: d.closed, choice, totals: way === "delivery" && w.mine && !mkTo(s, w) ? null : mkTotals(lines.map((l, i) => ({ price: l.x.price, qty_milli: l.qty * 1000, off: off[i]! })), way, choice) };
}
/** All the shops of the basket in one go: each shop's own order at its full amount, with the shops' joint offer where there is one. Null when fewer
 *  than two shops can be ordered from like this: things that cannot be received the same way, or another currency, are ordered shop by shop. */
export function mkTogether(s: MkState, w: MkWorld): { shops: { id: string; r: MkReceived; total: number }[]; saver: MkJoint | null; total: number; cash: boolean; currency: string } | null {
  const own = w.shops.map((x) => ({ id: x.id, lines: linesOf(s, w, x.id) })).filter((x) => x.lines.length), currency = own[0]?.lines[0]?.x.currency ?? "";
  if (own.length < 2 || own.some((x) => x.lines.some((l) => l.x.currency !== currency))) return null;
  const saver = w.joint?.(Object.fromEntries(own.map((x) => [x.id, x.lines.map((l) => ({ id: l.x.id, price: l.x.price * l.qty }))]))) ?? null;
  const shops = own.flatMap(({ id }) => {
    const part = saver?.off[id], mine = part ? { ...w, saver: () => ({ count: saver.count, saved: part.reduce((n, x) => n + x, 0), percent: saver.percent, next: null, off: part }) } : w;
    let r = mkReceive({ ...s, often: "", way: "", choice: "", ...s.each[id] }, mine, id);
    if (w.mine && !mkTo(s, w) && r.ways.some((x) => x !== "delivery")) { const ways = r.ways.filter((x) => x !== "delivery"); r = { ...mkReceive({ ...s, often: "", choice: "", way: ways.includes(s.each[id]?.way ?? "") ? s.each[id]!.way : ways[0]! }, mine, id), ways }; }   // no saved address: nothing can be brought
    return r.totals && !r.split ? [{ id, r, total: r.totals.total }] : [];
  });
  if (shops.length !== own.length) return null;
  return { shops, saver, total: shops.reduce((n, x) => n + x.total, 0), cash: shops.every((x) => x.r.totals!.cash), currency };
}

function starsHtml(x: MkListing, o: MkLook): string {
  const s = mkStars(x);
  return s === null ? "" : `<span class="mk-stars">${o.esc(o.t("mk_stars", { stars: o.num(s / 10, 1), n: o.num(x.reviews ?? 0) }))}</span>`;
}
const unitHtml = (x: MkListing, o: MkLook): string => { const u = mkUnitPrice(x); return u ? `<span class="mk-unit">${o.esc(o.t(`mk_per_${u.per}`, { price: o.money(u.amount, x.currency) }))}</span>` : ""; };
const catIcon = (x: MkListing, o: MkLook): string => o.icon(GROUP_ICON[(MARKET.categories as Record<string, { group: string }>)[x.category]?.group ?? "goods"] ?? "ui-grid");
function cardHtml(x: MkListing, s: MkState, w: MkWorld, o: MkLook, more = ""): string {
  const { t, esc } = o, on = s.compare.includes(x.id);
  return `<li class="mk-card"><button type="button" class="mk-open" data-act="mk:item:${esc(x.id)}"><span class="mk-pic" aria-hidden="true">${x.pic ? pictureHtml(x.pic, "", "1 / 1") : catIcon(x, o)}</span><span class="mk-text"><strong>${esc(x.name)}</strong>
    <span class="mk-sub">${esc(t("mk_from", { shop: shopOf(w, x.shop)?.name ?? "" }))}</span><span class="mk-price">${esc(o.money(x.price, x.currency))}</span>${unitHtml(x, o)}${starsHtml(x, o)}${x.in_stock ? "" : `<span class="mk-out">${esc(t("mk_out"))}</span>`}</span></button>
    <label class="mk-pickme"><input type="checkbox" data-act="toggle:mk:compare:${esc(x.id)}"${on ? " checked" : ""}><span>${esc(t("mk_compare"))}</span></label>${more}</li>`;
}
const told = (s: MkState, o: MkLook): string => (s.told ? noticeHtml(o.t, s.told.level === "error" ? { level: "error", text: o.t(s.told.word, s.told.vars), how: o.t(s.told.how ?? "mk_none_next") } : { level: s.told.level, text: o.t(s.told.word, s.told.vars) }) : "");
/** The bar that is always there: LynkMarket's start, the comparison once two are chosen, and the basket. */
function barHtml(s: MkState, o: MkLook): string {
  const { t, esc } = o, n = mkBasketCount(s);
  return `<div class="mk-bar">${s.place.at === "home" ? "" : `<button type="button" class="${o.btn.secondary}" data-act="mk:home">${o.icon("ui-home")}<span>LynkMarket</span></button>`}
    ${s.compare.length >= MARKET.compare.least && s.place.at !== "compare" ? `<button type="button" class="${o.btn.secondary}" data-act="mk:compare">${esc(`${t("mk_compare")} (${o.num(s.compare.length)})`)}</button>` : ""}
    ${s.place.at === "saved" ? "" : `<button type="button" class="${o.btn.secondary}" data-act="mk:saved">${o.icon("ui-doc")}<span>${esc(`${t("mk_saved")} (${o.num(savedCount(s))})`)}</span></button>`}
    ${s.place.at === "again" || !(s.past.length || s.regulars.length) ? "" : `<button type="button" class="${o.btn.secondary}" data-act="mk:again">${o.icon("ui-sync")}<span>${esc(t("mk_again"))}</span></button>`}
    ${s.place.at === "basket" ? "" : `<button type="button" class="${o.btn.secondary}" data-act="mk:basket">${o.icon("ui-cart")}<span>${esc(`${t("basket")} (${o.num(n)})`)}</span></button>`}</div>`;
}
function browseHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const { t, esc } = o, p = s.place, cat = p.at === "category" ? p.id : undefined, shop = p.at === "shop" ? shopOf(w, p.id) : undefined;
  const list = shop ? w.listings.filter((x) => x.shop === shop.id) : w.listings, here = mkCounts(list);
  const labels = Object.fromEntries(Object.keys(here).map((c) => [c, t(`mk_c_${c}`)]));
  const named = list.map((x) => ({ ...x, shop: shopOf(w, x.shop)?.name ?? "" })), f: MkFilters = { ...s.filters, currency: w.currency, ...(cat ? { category: cat } : {}) };
  const r = mkFind(named, s.query, f, s.sort, labels), found = r.ids.map((id) => list.find((x) => x.id === id)!);
  const head = shop ? `<header class="mk-shop">${shop.avatarHtml}<div><h1>${esc(shop.name)}</h1><p class="mk-sub" dir="ltr">@${esc(shop.handle)}</p><button type="button" class="${o.btn.secondary}" data-act="ck:page:${esc(shop.id)}">${o.icon("ui-check")}<span>${esc(t("kt_here"))}</span></button>${o.link ? `<p class="mk-links">${o.link(`https://shop.lynkomni.com/${shop.handle}/map`, t("mk_directions"))}${shop.site ? o.link(shop.site, shop.site.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")) : ""}</p>` : ""}</div></header>` : `<h1>${esc(cat ? t(`mk_c_${cat}`) : "LynkMarket")}</h1>`;
  const find = `<div class="mk-find"><label for="mkQ">${esc(t("mk_find"))}</label><div class="mk-findrow"><input id="mkQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(o.searchHint)}" value="${esc(s.query)}" data-in="mk:query" data-recents="market"><button type="button" class="${o.btn.primary}" data-act="mk:search">${o.icon("ui-search")}<span>${esc(t("mk_search"))}</span></button></div></div><div class="mk-acts"><button type="button" class="${o.btn.secondary}" data-act="mk:ask">${o.icon("product-assist")}<span>${esc(t("ask_assist_short"))}</span></button><button type="button" class="${o.btn.secondary}" data-act="mk:look">${o.icon("ui-qr")}<span>${esc(t("mk_q_title"))}</span></button></div>`;
  const cats = cat || shop || s.query ? "" : `<nav aria-labelledby="mkCats"><h2 id="mkCats">${esc(t("mk_categories"))}</h2>${MARKET.groups.map((g) => {
    const items = menuOrder(Object.keys(here).filter((c) => (MARKET.categories as Record<string, { group: string }>)[c]!.group === g).map((c) => ({ id: c, label: labels[c]! })), o.lang);
    return items.length ? `<h3>${esc(t(`mk_g_${g}`))}</h3><ul class="mk-cats" data-order="alpha" data-menu="market-${g}">${items.map((c) => `<li><button type="button" class="mk-chip" data-act="mk:category:${c.id}">${esc(c.label)}</button></li>`).join("")}</ul>` : "";
  }).join("")}</nav>`;
  const opt = (v: string, label: string, on: boolean): string => `<option value="${v}"${on ? " selected" : ""}>${esc(label)}</option>`;
  const ways = menuOrder(Object.keys(MARKET.ways).filter((x) => list.some((y) => mkWays(y).includes(x))).map((x) => ({ id: x, label: t(`mk_w_${x}`) })), o.lang);
  const tools = `<details class="mk-tools"${Object.keys(s.filters).length || s.sort !== "best" ? " open" : ""}><summary>${esc(t("mk_filters"))}</summary><div class="mk-grid">
    <label><span>${esc(t("mk_sort"))}</span><select data-in="mk:sort" data-order="fixed" data-why="most_used">${MARKET.find.sorts.map((x) => opt(x, t(`mk_s_${x}`), x === s.sort)).join("")}</select></label>
    <label><span>${esc(t("mk_way"))}</span><select data-in="mk:way" data-order="alpha">${opt("", t("mk_any"), !s.filters.way)}${ways.map((x) => opt(x.id, x.label, s.filters.way === x.id)).join("")}</select></label>
    <label for="mkPrice"><span>${esc(t("mk_price_to"))}</span><input id="mkPrice" type="text" inputmode="decimal" autocomplete="off" dir="ltr" placeholder="${esc(o.amountHint)}" value="${esc(s.priceText)}" data-in="mk:price" data-unsaved="off"></label>
    <label class="mk-check"><input type="checkbox" data-act="toggle:mk:stock"${s.filters.in_stock ? " checked" : ""}><span>${esc(t("mk_in_stock"))}</span></label></div>
    <div class="mk-acts"><button type="button" class="${o.btn.secondary}" data-act="mk:search">${esc(t("mk_show"))}</button><button type="button" class="${o.btn.secondary}" data-act="mk:clear">${esc(t("mk_clear"))}</button></div></details>`;
  const res = found.length ? `<ul class="mk-list" data-order="fixed" data-why="most_used">${found.slice(0, MARKET.find.page).map((x) => cardHtml(x, s, w, o)).join("")}</ul>`
    : `<div class="mk-empty">${o.icon("ui-search")}<p><strong>${esc(t("mk_none"))}</strong></p><p>${esc(t("mk_none_next"))}</p><button type="button" class="${o.btn.secondary}" data-act="mk:clear">${esc(t("mk_clear"))}</button></div>`;
  return `${head}${find}${cats}${tools}<p class="mk-count" role="status">${esc(t("mk_found", { n: o.num(found.length) }))}</p>${r.other_currency ? noticeHtml(t, { level: "info", text: t("mk_other_currency", { n: o.num(r.other_currency) }) }) : ""}${res}<p class="mk-note">${esc(t("mk_fair"))}</p>${shop ? flagButton("shop", shop.id, o) : ""}`;
}
/** Keeping an item: which lists hold it, and the messages the person asks for about it. Nothing is on until they switch it on. */
function keepHtml(s: MkState, x: MkListing, o: MkLook): string {
  const { t, esc } = o, tick = (act: string, on: boolean, word: string): string => `<label class="mk-pickme"><input type="checkbox" data-act="toggle:mk:${act}"${on ? " checked" : ""}><span>${esc(word)}</span></label>`;
  const kinds = [["price_drop", "mk_tell_price"], ...(x.in_stock ? [] : [["back_in_stock", "mk_tell_stock"]])] as const;
  return `<fieldset class="mk-keep" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_save_to"))}</legend>${s.lists.map((l) => tick(`keep:${esc(l.id)}~${esc(x.id)}`, l.items.some((i) => i.id === x.id), listName(l, o))).join("")}</fieldset>
    <fieldset class="mk-keep" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_tell"))}</legend>${kinds.map(([k, w]) => tick(`tell:${k}~${esc(x.id)}`, s.alerts.some((a) => a.item === x.id && a.kind === k), t(w!))).join("")}<p class="mk-note">${esc(t("mk_tell_note"))}</p></fieldset>`;
}
/** The person's lists: one at a time, each item with its price on the day it was saved when that changed. */
function savedHtml(s: MkState, w: MkWorld, o: MkLook, id: string): string {
  const { t, esc } = o, l = s.lists.find((x) => x.id === id) ?? s.lists[0]!, items = l.items.flatMap((i) => w.listings.filter((x) => x.id === i.id && mkWays(x).length).map((x) => ({ x, i })));
  const pick = s.lists.length > 1 ? `<fieldset class="mk-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_saved"))}</legend>${s.lists.map((x) => `<label><input type="radio" name="mkList" data-act="toggle:mk:saved:${esc(x.id)}"${x === l ? " checked" : ""}><span>${esc(`${listName(x, o)} (${o.num(x.items.length)})`)}</span></label>`).join("")}</fieldset>` : "";
  const rows = items.length ? `<ul class="mk-list" data-order="fixed" data-why="time_size">${items.map(({ x, i }) => `${cardHtml(x, s, w, o, `${i.currency === x.currency && i.price !== x.price ? `<p class="mk-sub">${esc(t("mk_was_saved", { price: o.money(i.price, i.currency) }))}</p>` : ""}<button type="button" class="${o.btn.secondary}" data-act="mk:keep:${esc(l.id)}~${esc(x.id)}" aria-label="${esc(`${t("mk_remove")}: ${x.name}`)}">${esc(t("mk_remove"))}</button>`)}`).join("")}</ul>`
    : `<div class="mk-empty">${o.icon("ui-doc")}<p><strong>${esc(t("mk_list_empty"))}</strong></p><p>${esc(t("mk_list_empty_next"))}</p><button type="button" class="${o.btn.primary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>`;
  const share = l.share ? `${noticeHtml(t, { level: "info", text: t("mk_list_shared"), how: l.share })}<button type="button" class="${o.btn.secondary}" data-act="mk:unshare:${esc(l.id)}">${esc(t("mk_list_stop"))}</button>` : items.length ? `<button type="button" class="${o.btn.secondary}" data-act="mk:share:${esc(l.id)}">${esc(t("mk_list_share"))}</button>` : "";
  return `<h1>${esc(listName(l, o))}</h1>${pick}${rows}<div class="mk-acts">${share}${l.id === "first" ? "" : `<button type="button" class="${o.btn.secondary}" data-act="mk:dropl:${esc(l.id)}">${esc(t("mk_list_delete"))}</button>`}</div>
    <div class="mk-find"><label for="mkList">${esc(t("mk_list_name"))}</label><div class="mk-findrow"><input id="mkList" type="text" autocomplete="off" placeholder="${esc(o.listHint)}" value="${esc(s.newList)}" data-in="mk:newlist"><button type="button" class="${o.btn.primary}" data-act="mk:newlist">${esc(t("mk_list_new"))}</button></div></div>`;
}
function careHtml(s: MkState, w: MkWorld, o: MkLook, at: string, id: string): string {
  const p = s.past.find((x) => x.order === id), now = w.now ?? Math.floor(Date.now() / 1000), l = { ...o, online: w.online };
  if (!p) return againHtml(s, w, o);
  return at === "report" ? mcReportHtml(p, s.care, now, l, mhFillHtml(s.help, s.care, o)) : at === "return" ? mcReturnHtml(p, s.care, now, l) : at === "review" ? mcReviewHtml(p, s.care, now, l, w.me ?? null) : mcOrderHtml(p, shopOf(w, p.shop)?.name ?? "", now, l, w.tracker?.(p.order) ?? "");
}
/** What someone with a list's link sees: its name and the items still sold. Never whose list it is, and nothing to change. */
function sharedHtml(s: MkState, w: MkWorld, o: MkLook, name: string, ids: readonly string[]): string {
  const items = ids.flatMap((id) => w.listings.filter((x) => x.id === id && mkWays(x).length));
  return `<h1>${o.esc(name || o.t("mk_list_first"))}</h1>${items.length ? `<ul class="mk-list" data-order="fixed" data-why="time_size">${items.map((x) => cardHtml(x, s, w, o)).join("")}</ul>` : `<div class="mk-empty">${o.icon("ui-doc")}<p><strong>${o.esc(o.t("mk_list_empty"))}</strong></p><button type="button" class="${o.btn.primary}" data-act="mk:home">${o.esc(o.t("mk_browse"))}</button></div>`}`;
}
/** Earlier orders: today's price beside the price paid then, for every line, before anything goes in the basket. */
function againHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const { t, esc } = o;
  const reg = mcRegularsHtml(s.regulars, (id) => shopOf(w, id)?.name ?? "", o.lang, { ...o, online: w.online });
  if (!s.past.length && reg) return `<h1>${esc(t("mk_again"))}</h1>${reg}`;
  if (!s.past.length) return `<h1>${esc(t("mk_again"))}</h1><div class="mk-empty">${o.icon("ui-sync")}<p><strong>${esc(t("mk_again_empty"))}</strong></p><button type="button" class="${o.btn.primary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>`;
  return `<h1>${esc(t("mk_again"))}</h1>${reg}${s.past.map((p) => { const rows = p.lines.map((l) => ({ l, r: mkBuyAgain(l, w.listings.find((x) => x.id === l.id) ?? null) })), can = rows.some(({ r }) => MK_CAN.includes(r.state));
    return `<section class="mk-box"><h2>${esc(t("mk_from", { shop: shopOf(w, p.shop)?.name ?? "" }))}</h2><p class="mk-sub">${esc(p.when)} · <span dir="ltr">${esc(p.order)}</span></p><ul class="mk-lines" data-order="fixed" data-why="time_size">${rows.map(({ l, r }) => `<li><span class="mk-lname">${esc(`${l.name} × ${o.num(l.qty)}`)}</span><span class="mk-sub">${esc(t(MK_THEN[r.state] ?? "mk_t_gone"))}${r.state === "lower" || r.state === "higher" ? `<br>${esc(t("mk_last_time", { price: o.money(l.price, l.currency) }))}` : ""}</span><span class="mk-line">${r.price === null || r.state === "other_currency" ? "" : esc(o.money(r.price, l.currency))}</span></li>`).join("")}</ul>
    ${can ? `<button type="button" class="${o.btn.primary}" data-act="mk:again:${esc(p.order)}">${esc(t("mk_again_add"))}</button>` : noticeHtml(t, { level: "info", text: t("mk_again_none") })}<button type="button" class="${o.btn.secondary}" data-act="mk:order:${esc(p.order)}">${esc(t("mk_help_order"))}</button></section>`; }).join("")}`;
}
const MK_CAN = ["same", "lower", "higher"], MK_THEN: Record<string, string> = { same: "mk_t_same", lower: "mk_t_lower", higher: "mk_t_higher", out_of_stock: "mk_out" };
/** The messages that go out now, for the host to hand to the message service. */
export const mkAlertsDue = (s: MkState, w: MkWorld, now: number): (MkAlert & { item: string })[] => s.alerts.filter((a) => { const x = w.listings.find((y) => y.id === a.item); return !!x && mkAlertDue(a, x, now); });
/** What buyers said about an item, the person's own review with the rest. A picture shows once it is checked, never after this person reported it. */
function saidOf(s: MkState, w: MkWorld, id: string): (McSaid & { shown: { id: string; src: string; n: number }[] })[] {
  let n = 0; const all = [...s.past.flatMap((p) => (p.said?.[id] ? [p.said[id]!] : [])), ...(w.said?.[id] ?? [])];
  return all.map((r) => ({ ...r, shown: (r.pics ?? []).filter((x) => x.state === "confirmed" && !s.reported.includes(x.id)).map((x) => ({ id: x.id, src: x.src, n: ++n })) }));
}
/** What buyers said, their pictures, and the shop's one answer; who wrote it only when they chose to show their name. */
function saidHtml(s: MkState, w: MkWorld, id: string, o: MkLook): string {
  const said = saidOf(s, w, id);
  return said.length ? `<h2>${o.esc(o.t("mk_reviews"))}</h2><ul class="mk-list" data-order="fixed" data-why="time_size">${said.map((r) => `<li class="mk-card">${r.by ? personNameHtml(r.by, o.t, o.icon("ui-check")) : ""}<p class="mk-lname">${o.esc(o.t("mk_out_of", { stars: o.num(r.stars) }))}</p>${r.text ? `<p>${o.esc(r.text)}</p>` : ""}${r.shown.length ? `<div class="mk-thumbs">${r.shown.map((x) => `<button type="button" class="mk-thumb" aria-label="${o.esc(o.t("mk_v_pic", { n: o.num(x.n) }))}" data-act="mk:picture:${o.esc(id)}~${o.esc(x.id)}">${pictureHtml(x.src, o.t("mk_v_pic", { n: o.num(x.n) }), "1 / 1")}</button>`).join("")}</div>` : ""}${r.answer ? `<p class="mk-sub">${o.esc(o.t("mk_v_answer", { text: r.answer }))}</p>` : ""}${r.id ? flagButton("review", `${id}~${r.id}`, o) : ""}</li>`).join("")}</ul><p class="mk-note">${o.esc(o.t("mk_v_rule"))}</p>` : "";
}
/** Report this offer or shop: the one report form of LynkSafety with the thing attached (ts/src/reportform.ts). Never on the person's own work: a report opens a case, nothing more. */
const FLAG = { offer: "mk_flag", shop: "mk_flag_shop", review: "mk_flag_review" } as const;
const flagButton = (what: keyof typeof FLAG, id: string, o: MkLook): string => (o.report ? `<button type="button" class="${o.btn.secondary}" data-act="mk:flag:${what}~${o.esc(id)}">${o.icon("ui-warning")}<span>${o.esc(o.t(FLAG[what]))}</span></button>` : "");
const flagHtml = (o: MkLook, what: keyof typeof FLAG): string => `<h1>${o.esc(o.t(FLAG[what]))}</h1><div class="mk-flag">${o.report?.() ?? ""}</div>`;
/** One picture from a review, large, with what was said beside it; anyone may report it. */
function pictureHtmlOf(s: MkState, w: MkWorld, o: MkLook, item: string, pic: string): string {
  const { t, esc } = o, r = saidOf(s, w, item).find((x) => x.shown.some((y) => y.id === pic)), x = r?.shown.find((y) => y.id === pic); if (!r || !x) return itemHtml(s, w, o, item);
  const alt = t("mk_v_pic", { n: o.num(x.n) });
  return `<h1>${esc(alt)}</h1><div class="mk-large">${pictureHtml(x.src, alt, "1 / 1")}</div>${r.by ? personNameHtml(r.by, t, o.icon("ui-check")) : ""}<p class="mk-lname">${esc(t("mk_out_of", { stars: o.num(r.stars) }))}</p>${r.text ? `<p>${esc(r.text)}</p>` : ""}<button type="button" class="${o.btn.secondary}" data-act="mk:item:${esc(item)}">${esc(t("mk_reviews"))}</button>
    <details class="mk-tools"><summary>${esc(t("mk_v_pic_report"))}</summary><div class="mk-help" data-order="fixed" data-why="most_used">${MARKET.reviews.pictures.report_reasons.map((y) => `<button type="button" class="${o.btn.secondary}" data-act="mk:picwhy:${y}">${esc(t(PIC_WHY[y]))}</button>`).join("")}</div></details>`;
}
const PIC_WHY = { harmful: "mk_v_pic_harmful", adult: "mk_v_pic_adult", copies_a_brand: "mk_v_pic_brand", not_theirs: "mk_v_pic_theirs", other: "mk_v_pic_other" } as const;
function itemHtml(s: MkState, w: MkWorld, o: MkLook, id: string): string {
  const { t, esc } = o, x = w.listings.find((y) => y.id === id), shop = x && shopOf(w, x.shop);
  if (!x || !shop) return noticeHtml(t, { level: "info", text: t("mk_none") });
  const same = w.listings.filter((y) => y.category === x.category && y.id !== x.id && mkFindable(y)).slice(0, 3);
  return `<article class="mk-item">${x.pic ? `<div class="mk-large">${pictureHtml(x.pic, x.name, "1 / 1")}</div>` : `<div class="mk-hero" aria-hidden="true">${catIcon(x, o)}</div>`}<h1>${esc(x.name)}</h1><p class="mk-big">${esc(o.money(x.price, x.currency))}</p>${unitHtml(x, o)}
    <p class="mk-sub">${esc(mkStars(x) === null ? t("mk_no_stars") : t("mk_stars", { stars: o.num(mkStars(x)! / 10, 1), n: o.num(x.reviews ?? 0) }))}</p>${x.text ? `<p>${esc(x.text)}</p>` : ""}
    <h2>${esc(t("mk_way"))}</h2><ul class="mk-ways" data-order="fixed" data-why="most_used">${mkWays(x).map((y) => `<li>${o.icon("ui-check")}<span>${esc(t(`mk_w_${y}`))}</span></li>`).join("")}</ul>
    ${MARKET.categories[x.category as MkCategory].kind === "goods" ? `<p class="mk-sub">${esc(mcRuleText(shop.returns, o))}</p>` : ""}
    ${x.in_stock ? `<button type="button" class="${o.btn.primary}" data-act="mk:add:${esc(x.id)}">${esc(t("mk_add"))}</button>` : noticeHtml(t, { level: "info", text: t("mk_out") })}
    ${mhItemHtml(s.help, x, helpWorld(w), o)}
    ${keepHtml(s, x, o)}
    <button type="button" class="mk-seller" data-act="mk:shop:${esc(shop.id)}">${shop.avatarHtml}<span><strong>${esc(shop.name)}</strong><span class="mk-sub">${esc(t("mk_visit"))}</span></span>${o.icon("ui-chevron-right")}</button>
    ${flagButton("offer", x.id, o)}</article>
    ${saidHtml(s, w, x.id, o)}${same.length ? `<h2>${esc(t("mk_similar"))}</h2><ul class="mk-list" data-order="fixed" data-why="most_used">${same.map((y) => cardHtml(y, s, w, o)).join("")}</ul>` : ""}`;
}
function mkCompareHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const { t, esc } = o, items = s.compare.flatMap((id) => w.listings.filter((x) => x.id === id)), rows = mkCompare(items);
  if (!rows) return `<h1>${esc(t("mk_compare"))}</h1><div class="mk-empty">${o.icon("ui-grid")}<p><strong>${esc(t("mk_compare_two"))}</strong></p><button type="button" class="${o.btn.secondary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>`;
  const best = (on: boolean, word: string): string => (on ? `<span class="mk-best">${o.icon("ui-check")}${esc(t(word))}</span>` : "");
  return `<h1>${esc(t("mk_compare"))}</h1><ul class="mk-cmp" data-order="fixed" data-why="most_used">${rows.map((r, i) => { const x = items[i]!; return `<li class="mk-cmpc"><h2>${esc(x.name)}</h2><p class="mk-sub">${esc(t("mk_from", { shop: shopOf(w, x.shop)?.name ?? "" }))}</p>
    <dl><div><dt>${esc(t("mk_price"))}</dt><dd>${esc(o.money(r.price, r.currency))}${best(r.best_price, "mk_s_price_low")}</dd></div>
    <div><dt>${esc(t("mk_size_price"))}</dt><dd>${r.unit ? `${esc(t(`mk_per_${r.unit.per}`, { price: o.money(r.unit.amount, r.currency) }))}${best(r.best_unit, "mk_best_value")}` : esc(t("mk_not_given"))}</dd></div>
    <div><dt>${esc(t("mk_rating"))}</dt><dd>${esc(r.stars === null ? t("mk_no_stars") : t("mk_stars", { stars: o.num(r.stars / 10, 1), n: o.num(x.reviews ?? 0) }))}${best(r.best_stars, "mk_s_rating")}</dd></div>
    <div><dt>${esc(t("mk_way"))}</dt><dd>${esc(r.ways.map((y) => t(`mk_w_${y}`)).join(" · "))}</dd></div></dl>
    <div class="mk-acts"><button type="button" class="${o.btn.primary}" data-act="mk:item:${esc(x.id)}">${esc(t("mk_open"))}</button><button type="button" class="${o.btn.secondary}" data-act="mk:uncompare:${esc(x.id)}">${esc(t("mk_remove"))}</button></div></li>`; }).join("")}</ul>`;
}
type MkReceived = ReturnType<typeof mkReceive>;
const savedRow = (r: MkReceived, o: MkLook, cur: string): string => (r.on ? `<div data-names="off"><dt>LynkSaver</dt><dd>${o.esc(o.money(-r.saver!.saved, cur))}</dd></div>` : "");
const saverSaid = (r: MkReceived, o: MkLook, shop: string, cur: string): string => saverLineHtml({ t: o.t, esc: o.esc, lang: o.lang, money: (n) => o.money(n, cur) }, shop, r.saver, r.on);
function basketHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const { t, esc } = o, shops = w.shops.filter((x) => linesOf(s, w, x.id).length);
  if (!shops.length) return `<h1>${esc(t("mk_basket"))}</h1><div class="mk-empty">${o.icon("ui-cart")}<p><strong>${esc(t("mk_empty"))}</strong></p><button type="button" class="${o.btn.primary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>`;
  return `<h1>${esc(t("mk_basket"))}</h1>${shops.map((shop) => { const r = mkReceive(s, w, shop.id), cur = r.lines[0]!.x.currency;
    return `<section class="mk-box"><h2>${esc(t("mk_from", { shop: shop.name }))}</h2><ul class="mk-lines" data-order="fixed" data-why="time_size">${r.lines.map(({ x, qty }) => `<li><span class="mk-lname">${esc(x.name)}</span><span class="mk-qty"><button type="button" class="mk-q" data-act="mk:less:${esc(x.id)}" aria-label="${esc(`${t("mk_less")}: ${x.name}`)}">${o.icon("ui-minus")}</button><span aria-live="polite">${esc(o.num(qty))}</span><button type="button" class="mk-q" data-act="mk:more:${esc(x.id)}" aria-label="${esc(`${t("mk_more")}: ${x.name}`)}">${o.icon("ui-plus")}</button></span><span class="mk-line">${esc(o.money(x.price * qty, x.currency))}</span></li>`).join("")}</ul>
    <dl class="mk-sums"><div><dt>${esc(t("products"))}</dt><dd>${esc(o.money(r.before, cur))}</dd></div>${savedRow(r, o, cur)}</dl>${saverSaid(r, o, shop.name, cur)}${r.split ? noticeHtml(t, { level: "warning", text: t("mk_split"), how: t("mk_split_how") }) : `<button type="button" class="${o.btn.primary}" data-act="mk:receive:${esc(shop.id)}">${esc(t("mk_continue"))}</button>`}</section>`; }).join("")}${allHtml(s, w, o)}`;
}
const jointSaid = (q: { saver: MkJoint | null; currency: string }, o: MkLook): string => (q.saver ? `<p class="ck-saver" role="status" data-names="off"><strong>LynkSaver</strong> · ${o.esc(o.t("mk_all_save", { amount: o.money(q.saver.saved, q.currency), pct: new Intl.NumberFormat(o.lang, { style: "percent", maximumFractionDigits: 2 }).format(q.saver.percent / 100) }))}</p>` : "");
/** Under the baskets: all shops with one yes, and what buying them together saves. */
function allHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const q = mkTogether(s, w); if (!q) return ""; const { t, esc } = o;
  return `<section class="mk-box"><h2>${esc(t("mk_all"))}</h2>${jointSaid(q, o)}<p class="mk-note">${esc(t("mk_all_note"))}</p><button type="button" class="${o.btn.secondary}" data-act="mk:together">${esc(t("mk_all_go"))}</button></section>`;
}
/** Every shop's own way and full amount on one page, then one amount and one yes. */
function togetherHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const q = mkTogether(s, w); if (!q) return basketHtml(s, w, o); const { t, esc } = o, off = w.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
  return `<h1>${esc(t("mk_all"))}</h1>${w.mine && (!mkTo(s, w) || q.shops.some((x) => x.r.way === "delivery")) ? `<section class="mk-box">${whereHtml(s, w, o, "")}</section>` : ""}${q.shops.map(({ id, r }) => `<section class="mk-box" data-item="all-${esc(id)}"><h2>${esc(t("mk_from", { shop: r.shop!.name }))}</h2><p class="mk-sub">${esc(r.lines.map((l) => `${l.x.name} × ${o.num(l.qty)}`).join(", "))}</p>${waysHtml(r, o, q.currency, id, w.mine ? awayHtml(s, w, o, id) : "")}${sumsHtml(r, o, q.currency)}</section>`).join("")}
    <section class="mk-box">${jointSaid(q, o)}<dl class="mk-sums"><div class="mk-total"><dt>${esc(t("mk_full"))}</dt><dd>${esc(o.money(q.total, q.currency))}</dd></div></dl><p class="mk-note">${esc(t("mk_all_note"))}</p>${w.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") })}
    <div class="mk-acts"><button type="button" class="${o.btn.primary}" data-act="mk:pay"${off}>${esc(t("mk_to_pay"))}</button>${q.cash ? `<button type="button" class="${o.btn.secondary}" data-act="mk:cash"${off}>${esc(t("mk_cash"))}</button>` : ""}</div></section>`;
}
/** How one shop's things are received and who brings them. `shop`: on the page of all shops, whose choice it is. */
const kmOf = (o: MkLook, m: number): string => new Intl.NumberFormat(o.lang, { style: "unit", unit: m < 1000 ? "meter" : "kilometer", maximumFractionDigits: 1 }).format(m < 1000 ? m : m / 1000);
/** How far the chosen address is from this shop. */
function awayHtml(s: MkState, w: MkWorld, o: MkLook, id: string): string { const far = mkTo(s, w)?.away[id] ?? null; return far === null ? noticeHtml(o.t, { level: "info", text: o.t("mk_where_pin") }) : `<p class="mk-sub">${o.esc(o.t("mk_away", { distance: kmOf(o, far) }))}</p>`; }
/** Where the delivery goes: one of the person's saved addresses; `more` stands under it. */
function whereHtml(s: MkState, w: MkWorld, o: MkLook, more: string): string {
  if (!w.mine) return ""; const { t, esc } = o, to = mkTo(s, w);
  return `<div class="mk-to">${to ? `<label for="mkTo">${esc(t("mk_where"))}</label><select id="mkTo" data-in="mk:to" data-order="fixed" data-why="most_used">${w.mine.map((a) => `<option value="${esc(a.id)}"${a === to ? " selected" : ""}>${esc(`${TO_WORD[a.label] ? t(TO_WORD[a.label]!) : a.label}: ${a.line}`)}</option>`).join("")}</select>${more}` : noticeHtml(t, { level: "info", text: t("mk_where_need") })}${o.link ? `<p class="mk-links">${o.link("https://account.lynkomni.com/addresses", t("mk_where_add"))}</p>` : ""}</div>`;
}
function waysHtml(r: MkReceived, o: MkLook, cur: string, shop = "", where = "", placed = true): string {
  const { t, esc } = o, fee = (n: number): string => (n ? o.money(n, cur) : t("mk_free")), of = shop ? `${esc(shop)}~` : "";
  const ways = `<fieldset class="mk-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_way"))}</legend>${r.ways.map((x) => `<label><input type="radio" name="mkWay${esc(shop)}" data-act="toggle:mk:way:${of}${x}"${x === r.way ? " checked" : ""}><span>${esc(t(`mk_w_${x}`))}</span></label>`).join("")}</fieldset>`;
  const named = (c: MkChoice): string => t(c.by === "matched" ? "mk_partner" : "mk_own");
  const from = r.way !== "delivery" || !placed ? "" : `${r.closed ? noticeHtml(t, { level: "info", text: t("mk_too_far") }) : ""}${r.choices.length ? `<fieldset class="mk-choose" data-order="fixed" data-why="time_size"><legend>${esc(t("mk_who_brings"))}</legend>${r.choices.map((c) => `<label><input type="radio" name="mkBy${esc(shop)}" data-act="toggle:mk:by:${of}${esc(c.id)}"${c.id === r.choice?.id ? " checked" : ""}><span class="mk-by"><strong>${esc(named(c))}</strong><span class="mk-fee">${esc(fee(c.buyer_pays))}</span>
    ${c.minutes === null ? "" : `<span class="mk-sub">${esc(t("mk_minutes", { n: o.num(c.minutes) }))}</span>`}${c.stars === null ? "" : `<span class="mk-sub">${esc(t("mk_out_of", { stars: o.num(c.stars / 10, 1) }))}</span>`}${c.seller_pays ? `<span class="mk-sub">${esc(t("mk_shop_pays", { amount: o.money(c.seller_pays, cur) }))}</span>` : ""}</span></label>`).join("")}</fieldset>` : ""}`;
  return `${ways}${r.way === "delivery" ? where : ""}${from}`;
}
function sumsHtml(r: MkReceived, o: MkLook, cur: string): string {
  const { t, esc } = o, fee = (n: number): string => (n ? o.money(n, cur) : t("mk_free"));
  return r.totals ? `<dl class="mk-sums"><div><dt>${esc(t("products"))}</dt><dd>${esc(o.money(r.before, cur))}</dd></div>${savedRow(r, o, cur)}${r.choice ? `<div><dt>${esc(t("mk_fee"))}</dt><dd>${esc(fee(r.totals.delivery))}</dd></div>` : ""}<div class="mk-total"><dt>${esc(t("mk_full"))}</dt><dd>${esc(o.money(r.totals.total, cur))}</dd></div></dl>` : "";
}
/** The first day a regular order may come: there is always time to tell the person first. */
export const mkFirstDay = (w: MkWorld): number => Math.floor((w.now ?? Date.now() / 1000) / 86_400) + MARKET.regular.tell_days;
function receiveHtml(s: MkState, w: MkWorld, o: MkLook, id: string): string {
  const { t, esc } = o, r = mkReceive(s, w, id); if (!r.shop || !r.lines.length) return basketHtml(s, w, o);
  const cur = r.lines[0]!.x.currency, sums = r.totals ? `${sumsHtml(r, o, cur)}${saverSaid(r, o, r.shop.name, cur)}` : "";
  const off = w.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
  return `<h1>${esc(t("mk_from", { shop: r.shop.name }))}</h1><section class="mk-box">${waysHtml(r, o, cur, "", whereHtml(s, w, o, awayHtml(s, w, o, id)), !w.mine || !!mkTo(s, w))}${mcRepeatHtml(r.lines.map((l) => l.x), r.shop.regular_off_bps, r.repeat ? s.often : "", s.mostPct, (p) => mkRegularMost(r.totals?.total ?? 0, p), cur, mkFirstDay(w), o.lang, { ...o, online: w.online })}${sums}${w.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") })}
    <div class="mk-acts"><button type="button" class="${o.btn.primary}" data-act="mk:pay"${r.totals ? off : " disabled"}>${esc(t(r.repeat ? "mk_reg_online" : "mk_to_pay"))}</button>${r.totals?.cash ? `<button type="button" class="${o.btn.secondary}" data-act="mk:cash"${off}>${esc(t("mk_cash"))}</button>` : ""}</div><p class="mk-note">${esc(t("mk_track_note"))}</p></section>`;
}
export function mkHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const p = s.place;
  const body = p.at === "item" ? itemHtml(s, w, o, p.id) : p.at === "picture" ? pictureHtmlOf(s, w, o, p.item, p.pic) : p.at === "flag" ? flagHtml(o, p.what) : p.at === "compare" ? mkCompareHtml(s, w, o) : p.at === "basket" ? basketHtml(s, w, o) : p.at === "together" ? togetherHtml(s, w, o) : p.at === "saved" ? savedHtml(s, w, o, p.list) : p.at === "again" ? againHtml(s, w, o) : p.at === "look" ? mlHtml(s.look, s.lookBad, w.listings, (x) => cardHtml(x, s, w, o), o) : p.at === "ask" ? mhAskHtml(s.help, helpWorld(w), s.past, (x, more) => cardHtml(x, s, w, o, more), o) : p.at === "order" || p.at === "report" || p.at === "return" || p.at === "review" ? careHtml(s, w, o, p.at, p.order) : p.at === "list" ? sharedHtml(s, w, o, p.name, p.items) : p.at === "receive" ? receiveHtml(s, w, o, p.shop) : browseHtml(s, w, o);
  return `<div class="mk">${barHtml(s, o)}${told(s, o)}${body}</div>`;
}

/** What a tap does (act without its "mk:"). Paying and ordering are the host's: this returns which of them was asked. */
export function mkAct(s: MkState, w: MkWorld, act: string, o?: MkLook): "pay" | "cash" | "share" | "send" | "yes" | "no" | "gotback" | "code" | "cancel" | null {
  const i = act.indexOf(":"), what = i < 0 ? act : act.slice(0, i), v = i < 0 ? "" : act.slice(i + 1), item = w.listings.find((x) => x.id === v);
  s.told = null; if (what !== "compare") { s.look = null; s.lookBad = false; }                    // a picture is forgotten as soon as the person goes on
  const add = (n: number): void => { if (!item) return; const b = (s.baskets[item.shop] ??= {}); b[item.id] = Math.min(999, Math.max(0, (b[item.id] ?? 0) + n)); if (!b[item.id]) delete b[item.id]; };
  if (mcTap(s.care, what, v) || mhTap(s.help, act, s.baskets, helpWorld(w), s.past)) return null;
  switch (what) {
    case "ask": s.place = { at: "ask" }; break;
    case "look": s.place = { at: "look" }; break;
    case "h_fill": { const at = s.place, p = at.at === "report" ? s.past.find((x) => x.order === at.order) : null; if (p && o) { mhFill(s.care, p, w.now ?? Math.floor(Date.now() / 1000), o); s.help.filled = p.order; } break; }
    case "order": case "report": case "return": case "review": s.care = mcForm(); s.help.filled = ""; s.place = { at: what, order: v }; break;
    case "send": {
      const at = s.place; if (at.at !== "report" && at.at !== "return" && at.at !== "review") break;
      const p = s.past.find((x) => x.order === at.order); s.care.tried = true;
      if (!p || !w.online || mcMissing(at.at, p, s.care, w.now ?? Math.floor(Date.now() / 1000))) break;
      mcSent(at.at, p, s.care, w.me ?? null); if (at.at === "review") s.told = { level: "success", word: "mk_v_done" }; s.care = mcForm(); s.place = { at: "order", order: at.order }; return "send";
    }
    case "often": s.often = v; break;
    case "most": s.mostPct = Number(v) || 0; break;
    case "skip": { const r = s.regulars.find((x) => x.id === v); if (r?.state === "on" && w.online) r.n += 1; break; }
    case "stop": { const r = s.regulars.find((x) => x.id === v); if (r && w.online) r.state = "stopped"; break; }
    case "offer": return v === "yes" ? "yes" : "no";
    case "gotback": case "code": case "cancel": return what;
    case "home": s.place = { at: "home" }; s.query = ""; s.filters = {}; s.priceText = ""; s.sort = "best"; break;
    case "category": s.place = { at: "category", id: v }; s.query = ""; break;
    case "item": if (item) s.place = { at: "item", id: v }; break;
    case "picture": { const [id = "", pic = ""] = v.split("~"); s.place = { at: "picture", item: id, pic }; break; }
    case "flag": { const [kind = "", id = "", rev = ""] = v.split("~"); if (kind === "review") { if (w.said?.[id]?.some((r) => r.id === rev)) s.place = { at: "flag", what: "review", id: rev, item: id }; } else if ((kind === "offer" ? w.listings.some((x) => x.id === id) : kind === "shop" && !!shopOf(w, id))) s.place = { at: "flag", what: kind as "offer" | "shop", id }; break; }
    case "picwhy": { const at = s.place; if (at.at === "picture") { s.reported = [...s.reported, at.pic]; s.told = { level: "success", word: "mk_v_pic_told" }; s.place = { at: "item", id: at.item }; } break; }
    case "pic": { const [what2 = "", n = ""] = v.split(":"); if (what2 === "drop") s.care.pics = s.care.pics.filter((_, k) => k !== Number(n)); break; }
    case "shop": s.place = { at: "shop", id: v }; s.query = ""; s.filters = {}; s.priceText = ""; break;
    case "basket": s.place = { at: "basket" }; break;
    case "together": s.place = { at: "together" }; s.each = {}; s.often = ""; break;
    case "receive": s.place = { at: "receive", shop: v }; s.way = ""; s.choice = ""; s.often = ""; s.mostPct = 10; break;
    case "clear": s.query = ""; s.filters = {}; s.priceText = ""; s.sort = "best"; break;
    case "add": if (item?.in_stock) { add(1); s.told = { level: "success", word: "mk_added" }; } break;
    case "more": add(1); break;
    case "less": add(-1); break;
    case "compare":
      if (!v) { s.place = { at: "compare" }; break; }
      if (s.compare.includes(v)) s.compare = s.compare.filter((x) => x !== v);
      else if (s.compare.length >= MARKET.compare.most) s.told = { level: "error", word: "mk_compare_full", how: "mk_compare_full_how", vars: { n: MARKET.compare.most } };
      else if (item) s.compare = [...s.compare, v];
      break;
    case "uncompare": s.compare = s.compare.filter((x) => x !== v); break;
    case "stock": if (s.filters.in_stock) delete s.filters.in_stock; else s.filters.in_stock = true; break;
    case "saved": s.place = { at: "saved", list: v || (s.place.at === "saved" ? s.place.list : "first") }; break;
    case "keep": {
      const [lid = "", id = ""] = v.split("~"), l = s.lists.find((x) => x.id === lid), x = w.listings.find((y) => y.id === id); if (!l || !x) break;
      if (l.items.some((y) => y.id === id)) { l.items = l.items.filter((y) => y.id !== id); if (!l.items.length) l.share = ""; }
      else if (l.items.length >= MARKET.lists.most_items) s.told = { level: "error", word: "mk_list_full", how: "mk_list_full_how" };
      else l.items = [...l.items, { id, price: x.price, currency: x.currency }];
      break;
    }
    case "tell": {
      const [kind = "", id = ""] = v.split("~"), x = w.listings.find((y) => y.id === id); if (!x || !(MARKET.alerts.kinds as readonly string[]).includes(kind)) break;
      if (s.alerts.some((a) => a.item === id && a.kind === kind)) s.alerts = s.alerts.filter((a) => !(a.item === id && a.kind === kind));
      else if (s.alerts.length >= MARKET.alerts.most) s.told = { level: "error", word: "mk_list_full", how: "mk_list_full_how" };
      else s.alerts = [...s.alerts, { item: id, kind, asked: Math.floor(Date.now() / 1000), price: x.price, currency: x.currency, told: null }];
      break;
    }
    case "newlist": {
      const name = s.newList.trim();
      if (!name || s.lists.some((l) => l.name === name)) { s.told = { level: "error", word: "mk_list_named", how: "mk_list_named_how" }; break; }
      if (s.lists.length >= MARKET.lists.most) { s.told = { level: "error", word: "mk_list_full", how: "mk_list_full_how" }; break; }
      const id = `l${Math.max(0, ...s.lists.map((l) => Number(l.id.slice(1)) || 0)) + 1}`;
      s.lists = [...s.lists, { id, name: name.slice(0, MARKET.lists.longest_name), items: [], share: "" }]; s.newList = ""; s.place = { at: "saved", list: id };
      break;
    }
    case "dropl": if (v !== "first") { s.lists = s.lists.filter((l) => l.id !== v); s.place = { at: "saved", list: "first" }; } break;
    case "unshare": { const l = s.lists.find((x) => x.id === v); if (l) l.share = ""; break; }
    case "share": { const l = s.lists.find((x) => x.id === v); return l?.items.length ? "share" : null; }
    case "again": {
      if (!v) { s.place = { at: "again" }; break; }
      const p = s.past.find((x) => x.order === v); if (!p) break;
      for (const l of p.lines) { const x = w.listings.find((y) => y.id === l.id); if (!x || !MK_CAN.includes(mkBuyAgain(l, x).state)) continue; const b = (s.baskets[x.shop] ??= {}); b[x.id] = Math.min(999, (b[x.id] ?? 0) + l.qty); }
      s.place = { at: "basket" }; break;
    }
    case "way": { const k = v.indexOf("~"); if (k < 0) { s.way = v; s.choice = ""; } else s.each = { ...s.each, [v.slice(0, k)]: { way: v.slice(k + 1), choice: "" } }; break; }
    case "by": { const k = v.indexOf("~"), id = v.slice(0, k); if (k < 0) s.choice = v; else s.each = { ...s.each, [id]: { way: mkTogether(s, w)?.shops.find((x) => x.id === id)?.r.way ?? "", choice: v.slice(k + 1) } }; break; }
    case "pay": case "cash": if (s.place.at === "together") return w.online && mkTogether(s, w) ? what : null; return s.place.at === "receive" && w.online && mkReceive(s, w, s.place.shop).totals ? what : null;
  }
  return null;
}
/** What typing or choosing does; true when the page should be drawn again (never while a person types). */
export function mkInput(s: MkState, field: string, value: string, parse: (text: string) => number | null): boolean {
  if (mhTyped(s.help, field, value)) return false;
  if (field === "caretext") { s.care.text = value; return false; }
  if (field === "newlist") { s.newList = value; return false; }
  if (field === "query") { s.query = value; return false; }
  if (field === "price") { s.priceText = value; const n = value.trim() ? parse(value) : null; if (n === null) delete s.filters.price_to; else s.filters.price_to = n; return false; }
  if (field === "sort") s.sort = value;
  if (field === "to") { s.to = value; s.choice = ""; for (const e of Object.values(s.each)) e.choice = ""; }
  if (field === "way") { if (value) s.filters.way = value; else delete s.filters.way; }
  return true;
}
