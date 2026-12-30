/** LynkMarket for buyers, on screen (MARKETPLACE UPDATE, blueprint 104 and 104.7; section 7 row 104.6): browse and search, one item,
 *  compare, the baskets (one for each shop) and how an order is received, with the full amount before paying. Every rule is
 *  ts/src/market.ts; the payment itself is the shared pay focus frame (ts/src/personframe.ts). Words: web/market (prefix mk_). */
import { mabTotals } from "./marketabroad.js";
import { mabwHtml, mabwSums, type MavAbroad } from "./marketabroadview.js";
import { mpvHtml, mpvSays, type MpvPage } from "./marketpageview.js";
import { MARKET } from "./market.generated.js";
import { mavGuideHtml, mavListHtml, mavStart, mavTap, mavTopicHtml, mavTopicsHtml, mavTopicWord, type MavList, type MavState } from "./marketaroundview.js";
import { mcaHtml } from "./marketcarryview.js";
import { mcaProblem } from "./marketcarry.js";
import type { AdOpen } from "./openhours.js";
import { maNotYet } from "./marketahead.js";
import { maAt, maItemHtml, maListHtml } from "./marketaheadview.js";
import type { MaMine } from "./marketaheadview.js";
import { mpBad, mpHtml, mpInput, mpRewardOff, mpSplit, mpStart, mpSumsHtml, mpTap } from "./marketpayview.js";
import type { MpShop, MpState } from "./marketpayview.js";
import { caSplit } from "./cart.js";
import { mxGoes } from "./markethelps.js";
import { mxGoesHtml, mxHintsHtml, mxLaterHtml, mxShareHtml } from "./markethelpsview.js";
import type { MxLater } from "./markethelpsview.js";
import { mkItemPart, mkMayRepeat, mkRegularMost, mkRegularPrice, mkAlertDue, mkBasketWays, mkBuyAgain, mkCompare, mkCounts, mkDeliveryChoices, mkFind, mkStars, mkTotals, mkUnitPrice, mkWays } from "./market.js";
import type { MkCategory, MkReturnRule, MkAlert, MkChoice, MkFilters, MkListing, MkOffer, MkShop } from "./market.js";
import { mcRegularsHtml, mcRepeatHtml, mcForm, mcMissing, mcOrderHtml, mcReportHtml, mcReturnHtml, mcReviewHtml, mcRuleText, mcSent, mcTap } from "./marketcare.js";
import type { McForm, McOrder, McRegular, McSaid } from "./marketcare.js";
import { mhAskHtml, mhFill, mhFillHtml, mhItemHtml, mhStart, mhTap, mhTyped } from "./markethelp.js";
import type { MhState, MhWorld } from "./markethelp.js";
import { mlHtml } from "./marketlook.js";
import type { MlRead } from "./marketlook.js";
import { menuOrder } from "./navigation.js";
import { noticeHtml } from "./errorbox.js";
import { mrItemHtml, mrStop, mrStopHtml } from "./marketrulesview.js";
import { personNameHtml, type ShownName } from "./personname.js";
import { pictureHtml } from "./placeholder.js";
import { moCodeAnswer, moCodeOf, moOff, moOnePrice, moStepPrice } from "./marketoffers.js";
import type { MoLine, MoOffer, MoWhy } from "./marketoffers.js";
import { mofCodeHtml, mofFound, mofGroups, mofItemHtml, mofPriceHtml, mofSavedHtml, mofSays } from "./marketofferview.js";
import { mwAway, mwAwayHtml, mwChosen, mwGiftHtml, mwInput, mwKeptHtml, mwOtherHtml, mwStart, mwTap, mwWhenHtml, mwWrap } from "./marketwishview.js";
import type { MwShop, MwState } from "./marketwishview.js";
import { miChange } from "./markettimes.js";
import { mvHere, mvInput, mvOpen, mvPick, mvStart, mvTalkHtml, mvTap, mvToolsHtml, type MvState } from "./markettalkview.js";
import type { MtQuestion } from "./markettalk.js";
import { chCard } from "./marketchoice.js";
import type { ChChart, ChFit, ChUnit } from "./marketchoice.js";
import { cwhChooseHtml, cwhFitHtml, cwhGuideHtml, cwhPicturesHtml, cwhTitle } from "./marketchoiceview.js";
import { slPageHtml, type SlLink } from "./shoplinks.js";

export interface MkShopInfo extends MkShop { id: string; name: string; handle: string; metres: number | null; avatarHtml: string; /** The business's own website, if it gave one: always opened through the leaving notice. */ site?: string; /** Its own links on its links page (ts/src/shoplinks.ts). */ links?: readonly SlLink[]; returns?: MkReturnRule | null }
export interface MkLook {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; lang: string;
  money: (minor: number, currency: string) => string; num: (n: number, digits?: number) => string; btn: { primary: string; secondary: string }; searchHint: string; listHint: string; amountHint: string;
  /** Draws a link: inside LynkOmni plain, outside through the leaving notice (ts/src/outlink.ts outLinkHtml). */ link?: (href: string, label: string) => string;
  /** The button that reads a text aloud with the device's own voice (ts/src/readaloud.ts). */ aloud?: (id: string, text: string) => string;
  /** A moment in the reader's own words, seconds. */ clock?: (s: number) => string;
}
export type MkPlace = { at: "home" } | { at: "category"; id: string } | { at: "item"; id: string } | { at: "picture"; item: string; pic: string } | { at: "shop"; id: string } | { at: "links"; id: string } | { at: "offers" } | { at: "topic"; id: string } | { at: "compare" } | { at: "basket" } | { at: "saved"; list: string } | { at: "again" } | { at: "ask" } | { at: "look" } | { at: "order" | "report" | "return" | "review" | "change"; order: string } | { at: "list"; name: string; items: string[]; code?: string } | { at: "receive"; shop: string; /** Buy now: only this item, whatever is in the basket. */ only?: { id: string; qty: number } };
/** A saved list: the price on the day an item was saved, so a lower one can be shown. `share` is the address of the link, or "". */
export interface MkList { id: string; name: string; items: { id: string; price: number; currency: string; /** Added by somebody with the link. */ by?: boolean; got?: boolean }[]; share: string; /** Whoever has the link may add to it. */ adds?: boolean }
/** The person's own orders, newest first (ts/src/marketcare.ts). */
export type MkPast = McOrder;
export interface MkState {
  place: MkPlace; query: string; filters: MkFilters; priceText: string; sort: string; compare: string[]; baskets: Record<string, Record<string, number>>;
  /** The picture shown large and the unit of the size guide. */ shot: number; unit: ChUnit; /** What is typed as a code, and the code each shop was asked about. */ codeText: string; codes: Record<string, string>; /** Reading reviews and asking about an item. */ talk: MvState; /** Ordered before it was on sale. */ ahead: MaMine; /** The shop's cards, a reward and a company for the bill. */ pay: MpState; /** Taken out of the basket for later. */ later: MxLater; /** What is added to an order, and how many of each line while one is changed. */ wish: MwState; qty: Record<string, number>;
  lists: MkList[]; /** Lists others shared with this person, open by their link. */ guests: MavList[]; guide: MavState; newList: string; alerts: (MkAlert & { item: string })[]; past: MkPast[]; care: McForm; help: MhState; look: MlRead | null; lookBad: boolean; regulars: McRegular[]; often: string; mostPct: number; reported: string[]; /** the saved address the order goes to; "" is the first one */ to: string;
  way: string; choice: string; told: { level: "success" | "info" | "error"; word: string; how?: string; vars?: Record<string, string | number> } | null;
}
export interface MkWorld { /** For a shop in another country: the cloud's answer for this basket; null for a shop in the buyer's own country. */ abroad?: (shop: string, goods: number, lines: readonly { id: string; qty: number }[]) => MavAbroad | null; /** What each item's own page says (services/market_page.py). */ pages?: Record<string, MpvPage>; listings: readonly MkListing[]; shops: readonly MkShopInfo[]; offers: readonly MkOffer[]; currency: string; shareBps: number; online: boolean; decimals?: number; tracker?: (order: string) => string; now?: number; said?: Record<string, McSaid[]>; me?: ShownName | null; /** Every shop's offers; one with a code is never shown, only answered. */ deals?: readonly MoOffer[]; /** By shop: this person's cards and rewards there. */ wallet?: Record<string, MpShop>; /** By shop: its times, its days away and what wrapping costs. */ wish?: Record<string, MwShop>; /** Public questions by item (in sizes: by the item they belong to). */ questions?: Record<string, MtQuestion[]>; /** By item in sizes: its size guide and how buyers said it fits (null under five answers). */ about?: Record<string, { chart: ChChart | null; fit: ChFit | null }>;
  /** The person's saved addresses (LynkID), the one used first on top, with how far each is from a shop as the cloud worked it out (null: no pin). */ mine?: readonly MkMine[];
  /** The age of the person's own passed age check, or nothing: a yes, never a date of birth. */ adult?: number | null }
export interface MkMine { id: string; label: string; line: string; away: Record<string, number | null>; /** When somebody is there; none: at any time. */ open?: AdOpen | null }

export const mkStart = (): MkState => ({ place: { at: "home" }, query: "", filters: {}, priceText: "", sort: "best", compare: [], baskets: {}, lists: [{ id: "first", name: "", items: [], share: "" }], guests: [], guide: mavStart(), newList: "", alerts: [], past: [], care: mcForm(), help: mhStart(), look: null, lookBad: false, regulars: [], often: "", mostPct: 10, reported: [], to: "", way: "", choice: "", told: null, shot: 0, unit: "cm", codeText: "", codes: {}, talk: mvStart(), later: {}, ahead: {}, pay: mpStart(), wish: mwStart(), qty: {} });
const GROUP_ICON: Record<string, string> = { food_and_drink: "ui-cart", groceries: "ui-cart", goods: "ui-grid", services: "ui-user", digital: "ui-doc" };
const slug = (id: string): string => id.replace(/_/g, "-");
/** The address of a place (catalog/addresses.v1.json): LynkMarket at /, /explore/(category), /(shop), and one item under its shop. */
export function mkAddress(p: MkPlace, w: MkWorld): string {
  const shop = (id: string): string => w.shops.find((s) => s.id === id)?.handle ?? id;
  switch (p.at) {
    case "category": return `/explore/${slug(p.id)}`;
    case "shop": return `/${shop(p.id)}`;
    case "links": return `/${shop(p.id)}/links`;
    case "item": { const x = w.listings.find((y) => y.id === p.id); return x ? `/${shop(x.shop)}/${slug(x.category)}/${mkItemPart(x)}` : "/"; }
    case "picture": { const x = mkAddress({ at: "item", id: p.item }, w); return x === "/" ? x : `${x}?step=picture`; }
    case "offers": return "/explore/offers";
    case "topic": return `/explore/${slug(p.id)}`;
    case "compare": return "/?step=compare";
    case "basket": return "/?step=basket";
    case "saved": return "/?step=saved";
    case "again": return "/?step=again";
    case "ask": return "/?step=ask";
    case "look": return "/?step=look";
    case "order": return `/track/${p.order}`;
    case "report": case "return": case "review": case "change": return `/?step=${p.at}`;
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
    case "links": return t("mkd_pl_title");
    case "receive": return shop(p.shop);
    case "offers": return t("mko_offers");
    case "topic": return t(mavTopicWord(p.id));
    case "compare": return t("mk_compare");
    case "basket": return t("mk_basket");
    case "saved": return s.lists.find((l) => l.id === p.list)?.name || t("mk_saved");
    case "list": return p.name || t("mk_list_first");
    case "again": case "order": return t("mk_again");
    case "report": case "return": case "review": return t(p.at === "report" ? "mk_tell_problem" : `mk_${p.at}`);
    case "change": return t("mko_w_change");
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
  if (p.at === "links") return [home, { at: "shop", id: p.id }];
  return ["order", "report", "return", "review", "change"].includes(p.at) ? [home, { at: "again" }] : [home];
}
const shopOf = (w: MkWorld, id: string): MkShopInfo | undefined => w.shops.find((s) => s.id === id);
export const mkBasketCount = (s: MkState): number => Object.values(s.baskets).reduce((n, b) => n + Object.values(b).reduce((a, q) => a + q, 0), 0);
const nowOf = (w: MkWorld): number => w.now ?? Math.floor(Date.now() / 1000), todayOf = (w: MkWorld): number => Math.floor(nowOf(w) / 86_400);
const linesOf = (s: MkState, w: MkWorld, shop: string): { x: MkListing; qty: number; off?: number }[] => Object.entries(s.place.at === "receive" && s.place.shop === shop && s.place.only ? { [s.place.only.id]: s.place.only.qty } : s.baskets[shop] ?? {}).flatMap(([id, qty]) => { const x = w.listings.find((y) => y.id === id); return x && qty > 0 && !maNotYet(x.from_day, todayOf(w)) ? [{ x: maAt(x, s.ahead, todayOf(w)), qty }] : []; });
/** The first list is called Saved items in the reader's language until it is given a name. */
const listName = (l: MkList, o: MkLook): string => l.name || o.t("mk_list_first");
const helpWorld = (w: MkWorld): MhWorld => ({ listings: w.listings, currency: w.currency, decimals: w.decimals ?? 2, shopName: (id) => shopOf(w, id)?.name ?? "" });
const savedCount = (s: MkState): number => new Set(s.lists.flatMap((l) => l.items.map((i) => i.id))).size;
const goodsOf = (lines: readonly { x: MkListing; qty: number; off?: number }[]): number => lines.reduce((n, l) => n + l.x.price * l.qty - (l.off ?? 0), 0);
/** The item at the price a person would pay for one piece now, for sorting, filters and messages. */
const atPrice = (x: MkListing, w: MkWorld): MkListing => { const p = moOnePrice(x, (w.deals ?? []).filter((d) => d.shop === x.shop), nowOf(w)).price; return p === x.price ? x : { ...x, price: p }; };

const TO_WORD: Record<string, string> = { home: "mk_to_home", work: "mk_to_work", other: "mk_to_other" };
/** Where a delivery goes: the address the person picked, else the one they use first. */
export const mkTo = (s: MkState, w: MkWorld): MkMine | null => w.mine?.find((a) => a.id === s.to) ?? w.mine?.[0] ?? null;
/** A shop's times, only those when somebody is at the address it goes to. */
const wishOf = (s: MkState, w: MkWorld, shop: string, way: string | null): MwShop | undefined => { const x = w.wish?.[shop]; return x && way === "delivery" ? { ...x, there: mkTo(s, w)?.open ?? null } : x; };
const withWrap = <T extends { total: number }>(x: T | null, wrap: number): T | null => (x && wrap ? { ...x, total: x.total + wrap } : x);
/** Everything about receiving one shop's basket: the ways, the delivery choices and the full amount (null until all is chosen). */
export function mkReceive(s: MkState, w: MkWorld, shopId: string) {
  const lines = linesOf(s, w, shopId), shop = shopOf(w, shopId), { ways, split } = mkBasketWays(lines.map((l) => l.x));
  const repeat = s.often !== "" && typeof shop?.regular_off_bps === "number" && mkMayRepeat(lines.map((l) => l.x));
  const now = nowOf(w), deals = (w.deals ?? []).filter((d) => d.shop === shopId), code = s.codes[shopId] ?? "", had = s.past.flatMap((p) => p.offers ?? []);
  const base = lines.map((l): MoLine => [{ ...l.x, price: moStepPrice(l.x.price, l.x.steps, l.qty * 1000) }, l.qty * 1000]), open = deals.filter((d) => !d.once || !had.includes(d.id)), best = moOff(base, open, now, code ? [code] : []), why: MoWhy | null = code ? moCodeAnswer(deals, code, base, now, {}, had) : null;
  const plain = lines.map((l) => (repeat ? mkRegularPrice(l.x.price, shop!.regular_off_bps!) : l.x.price)), sum = (p: readonly number[]): number => p.reduce((n, x, i) => n + x * lines[i]!.qty, 0), regular = repeat && lines.length > 0 && sum(plain) <= sum(base.map(([x]) => x.price)) - best.sum;          // the shop's discount when it repeats, or the offers: whichever is lower, never both
  const offs = regular ? lines.map(() => 0) : best.off, hits = regular ? {} : best.offers; lines.forEach((l, i) => { l.x = { ...l.x, price: regular ? plain[i]! : base[i]![0].price }; l.off = offs[i]!; }); const cut = repeat ? lines.map(() => 0) : mpRewardOff(w.wallet?.[shopId], s.pay, lines.map((l) => goodsOf([l]))), before = goodsOf(lines); lines.forEach((l, i) => { l.off = l.off! + cut[i]!; });
  const ab = lines.length ? w.abroad?.(shopId, goodsOf(lines), lines.map((l) => ({ id: l.x.id, qty: l.qty }))) ?? null : null;
  const way = ab ? "delivery" : ways.includes(s.way) ? s.way : ways[0] ?? "", d = ab ? { choices: ab.why ? [] as MkChoice[] : [{ id: "abroad", by: "abroad", fee: ab.fee, seller_pays: 0, buyer_pays: ab.fee, share: 0, minutes: null, stars: null }], closed: null } : shop && way === "delivery" ? mkDeliveryChoices(shop, goodsOf(lines), w.mine ? mkTo(s, w)?.away[shop.id] ?? null : shop.metres, null, repeat ? [] : w.offers, w.shareBps) : { choices: [] as MkChoice[], closed: null };
  const wished = ab ? undefined : wishOf(s, w, shopId, way), wrap = mwWrap(wished, s.wish);
  const choice = d.choices.find((c) => c.id === s.choice) ?? d.choices[0] ?? null;
  const sum0 = way === "delivery" && (ab?.why || (w.mine && !mkTo(s, w))) ? null : mkTotals(lines.map((l) => ({ price: l.x.price, qty_milli: l.qty * 1000, off: l.off ?? 0 })), way, choice), totals = withWrap(sum0 && ab?.costs ? { ...sum0, cash: false, total: mabTotals(sum0.goods, ab.fee, ab.costs).total } : sum0, wrap); const own = totals && !repeat ? mpSplit(w.wallet?.[shopId], s.pay, totals.total) : { parts: [], rest: totals?.total ?? 0 };          // a regular order asks the provider each time, so cards are for one order
  return { abroad: ab, repeat, lines, shop, ways, split, way, choices: d.choices, closed: d.closed, choice, wrap, away: mwAway(wished), slot: mwChosen(wished, s.wish), totals, cards: own.parts, rest: own.rest, off: lines.reduce((n, l) => n + (l.off ?? 0), 0), before, offers: hits, code, why };
}

function starsHtml(x: MkListing, o: MkLook): string {
  const s = mkStars(x);
  return s === null ? "" : `<span class="mk-stars">${o.esc(o.t("mk_stars", { stars: o.num(s / 10, 1), n: o.num(x.reviews ?? 0) }))}</span>`;
}
const unitHtml = (x: MkListing, o: MkLook): string => { const u = mkUnitPrice(x); return u ? `<span class="mk-unit">${o.esc(o.t(`mk_per_${u.per}`, { price: o.money(u.amount, x.currency) }))}</span>` : ""; };
const catIcon = (x: MkListing, o: MkLook): string => o.icon(GROUP_ICON[(MARKET.categories as Record<string, { group: string }>)[x.category]?.group ?? "goods"] ?? "ui-grid");
/** The item in all its sizes and colours. */
const mkSizesOf = (w: MkWorld, x: MkListing): MkListing[] => (x.group ? w.listings.filter((y) => y.group === x.group) : [x]);
const nameIn = (w: MkWorld, id: string): string => { const x = w.listings.find((y) => y.id === id); return x ? cwhTitle(x) : ""; };
function cardHtml(x: MkListing, s: MkState, w: MkWorld, o: MkLook, more = ""): string {
  const { t, esc } = o, on = s.compare.includes(x.id), all = x.group && s.place.at !== "saved" && s.place.at !== "list" ? mkSizesOf(w, x) : [], c = all.length > 1 ? chCard(all.map((y) => atPrice(y, w))) : null;       // in the finding an item with choices is one item; in a list it is the choice that was saved
  return `<li class="mk-card"><button type="button" class="mk-open" data-act="mk:item:${esc(x.id)}"><span class="mk-pic" aria-hidden="true">${x.pic ? pictureHtml(x.pic, "", "1 / 1") : catIcon(x, o)}</span><span class="mk-text"><strong>${esc(c ? cwhTitle(x) : x.name)}</strong>
    <span class="mk-sub">${esc(t("mk_from_shop", { shop: shopOf(w, x.shop)?.name ?? "" }))}</span>${c && c.low < c.high ? `<span class="mk-price">${esc(t("mko_from", { price: o.money(c.low, x.currency) }))}</span>` : mofPriceHtml(x, w.deals, nowOf(w), o, "mk-price")}${mofGroups(x, w.deals, nowOf(w)).filter((d) => d.kind !== "spend").slice(0, 1).map((d) => `<span class="mk-deal">${esc(mofSays(d, d.with?.includes(x.id) ? (d.skus ?? []).map((i) => nameIn(w, i)).join(", ") : c ? cwhTitle(x) : x.name, (i) => nameIn(w, i), x.currency, o))}</span>`).join("")}${c ? `<span class="mk-sub">${esc(t("mko_n", { n: o.num(c.n) }))}</span>` : ""}${unitHtml(x, o)}${starsHtml(x, o)}${x.in_stock ? "" : `<span class="mk-out">${esc(t("mk_out"))}</span>`}</span></button>
    <label class="mk-pickme"><input type="checkbox" data-act="toggle:mk:compare:${esc(x.id)}"${on ? " checked" : ""}><span>${esc(t("mk_compare"))}</span></label>${more}</li>`;
}
const told = (s: MkState, o: MkLook): string => (s.told ? noticeHtml(o.t, s.told.level === "error" ? { level: "error", text: o.t(s.told.word, s.told.vars), how: o.t(s.told.how ?? "mk_none_next") } : { level: s.told.level, text: o.t(s.told.word, s.told.vars) }) : "");
/** The bar that is always there: LynkMarket's start, the comparison once two are chosen, and the basket. */
function barHtml(s: MkState, o: MkLook): string {
  const { t, esc } = o, n = mkBasketCount(s);
  return `<div class="mk-bar">${s.place.at === "home" ? "" : `<button type="button" class="${o.btn.secondary}" data-act="mk:home">${o.icon("ui-home")}<span>LynkMarket</span></button>`}
    ${s.compare.length >= MARKET.compare.least && s.place.at !== "compare" ? `<button type="button" class="${o.btn.secondary}" data-act="mk:compare">${esc(`${t("mk_compare")} (${o.num(s.compare.length)})`)}</button>` : ""}
    ${s.place.at === "saved" ? "" : `<button type="button" class="${o.btn.secondary}" data-act="mk:saved">${o.icon("ui-doc")}<span>${esc(`${t("mk_saved")} (${o.num(savedCount(s))})`)}</span></button>`}
    ${s.place.at === "again" || !(s.past.length || s.regulars.length || Object.keys(s.ahead).length) ? "" : `<button type="button" class="${o.btn.secondary}" data-act="mk:again">${o.icon("ui-sync")}<span>${esc(t("mk_again"))}</span></button>`}
    ${s.place.at === "basket" ? "" : `<button type="button" class="${o.btn.secondary}" data-act="mk:basket">${o.icon("ui-cart")}<span>${esc(`${t("basket")} (${o.num(n)})`)}</span></button>`}</div>`;
}
function browseHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const { t, esc } = o, p = s.place, cat = p.at === "category" ? p.id : undefined, shop = p.at === "shop" ? shopOf(w, p.id) : undefined;
  const list = shop ? w.listings.filter((x) => x.shop === shop.id) : w.listings, here = mkCounts(list);
  const labels = Object.fromEntries(Object.keys(here).map((c) => [c, t(`mk_c_${c}`)]));
  const named = list.map((x) => ({ ...atPrice(x, w), shop: shopOf(w, x.shop)?.name ?? "" })), f: MkFilters = { ...s.filters, currency: w.currency, ...(cat ? { category: cat } : {}) };
  const r = mkFind(named, s.query, f, s.sort, labels), found = r.ids.map((id) => list.find((x) => x.id === id)!);
  const head = shop ? `<header class="mk-shop">${shop.avatarHtml}<div><h1>${esc(shop.name)}</h1><p class="mk-sub" dir="ltr">@${esc(shop.handle)}</p><button type="button" class="${o.btn.secondary}" data-act="ck:page:${esc(shop.id)}">${o.icon("ui-check")}<span>${esc(t("kt_here"))}</span></button>${o.link ? `<p class="mk-links">${o.link(`https://shop.lynkomni.com/${shop.handle}/map`, t("mk_directions"))}${shop.site ? o.link(shop.site, shop.site.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")) : ""}</p>` : ""}</div></header>${mwAwayHtml(w.wish?.[shop.id], o)}` : `<h1>${esc(cat ? t(`mk_c_${cat}`) : "LynkMarket")}</h1>`;
  const find = `<div class="mk-find"><label for="mkQ">${esc(t("mk_find"))}</label><div class="mk-findrow"><input id="mkQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(o.searchHint)}" value="${esc(s.query)}" data-in="mk:query" data-recents="market" aria-controls="mkHints"><button type="button" class="${o.btn.primary}" data-act="mk:search">${o.icon("ui-search")}<span>${esc(t("mk_search"))}</span></button></div><div id="mkHints" aria-live="polite"></div></div><div class="mk-acts"><button type="button" class="${o.btn.secondary}" data-act="mk:ask">${o.icon("product-assist")}<span>${esc(t("ask_assist_short"))}</span></button><button type="button" class="${o.btn.secondary}" data-act="mk:look">${o.icon("ui-qr")}<span>${esc(t("mk_q_title"))}</span></button>${mofFound(w.listings, w.deals, nowOf(w)).length ? `<button type="button" class="${o.btn.secondary}" data-act="mk:offers">${o.icon("ui-commission")}<span>${esc(t("mko_offers"))}</span></button>` : ""}</div>`;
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
  const topics = cat || shop || s.query ? "" : mavTopicsHtml(w.listings, (x) => `<span>${x.pic ? pictureHtml(x.pic, "", "1 / 1") : catIcon(x, o)}</span>`, o), guide = cat && !s.query ? mavGuideHtml(cat, w.currency, w.listings.map((x) => atPrice(x, w)), s.guide, (x, more) => cardHtml(w.listings.find((y) => y.id === x.id) ?? x, s, w, o, more), o) : "";
  return `${head}${find}${topics}${cats}${guide}${tools}<p class="mk-count" role="status">${esc(t("mk_found", { n: o.num(found.length) }))}</p>${r.other_currency ? noticeHtml(t, { level: "info", text: t("mk_other_currency", { n: o.num(r.other_currency) }) }) : ""}${res}<p class="mk-note">${esc(t("mk_fair"))}</p>`;
}
/** Keeping an item: which lists hold it, and the messages the person asks for about it. Nothing is on until they switch it on. */
function keepHtml(s: MkState, x: MkListing, o: MkLook): string {
  const { t, esc } = o, tick = (act: string, on: boolean, word: string): string => `<label class="mk-pickme"><input type="checkbox" data-act="toggle:mk:${act}"${on ? " checked" : ""}><span>${esc(word)}</span></label>`;
  const kinds = [["price_drop", "mk_tell_price"], ...(x.in_stock ? [] : [["back_in_stock", "mk_tell_stock"]])] as const;
  return `<fieldset class="mk-keep" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_save_to"))}</legend>${s.lists.map((l) => tick(`keep:${esc(l.id)}~${esc(x.id)}`, l.items.some((i) => i.id === x.id), listName(l, o))).join("")}${s.guests.filter((l) => l.adds).map((l) => tick(`l_add:${esc(l.id)}~${esc(x.id)}`, l.items.includes(x.id), `${l.name || t("mk_list_first")} · ${t("mko_l_with")}`)).join("")}</fieldset>
    <fieldset class="mk-keep" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_tell"))}</legend>${kinds.map(([k, w]) => tick(`tell:${k}~${esc(x.id)}`, s.alerts.some((a) => a.item === x.id && a.kind === k), t(w!))).join("")}<p class="mk-note">${esc(t("mk_tell_note"))}</p></fieldset>`;
}
/** The person's lists: one at a time, each item with its price on the day it was saved when that changed. */
function savedHtml(s: MkState, w: MkWorld, o: MkLook, id: string): string {
  const { t, esc } = o, l = s.lists.find((x) => x.id === id) ?? s.lists[0]!, items = l.items.flatMap((i) => w.listings.filter((x) => x.id === i.id && mkWays(x).length).map((x) => ({ x, i })));
  const pick = s.lists.length > 1 ? `<fieldset class="mk-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_saved"))}</legend>${s.lists.map((x) => `<label><input type="radio" name="mkList" data-act="toggle:mk:saved:${esc(x.id)}"${x === l ? " checked" : ""}><span>${esc(`${listName(x, o)} (${o.num(x.items.length)})`)}</span></label>`).join("")}</fieldset>` : "";
  const rows = items.length ? `<ul class="mk-list" data-order="fixed" data-why="time_size">${items.map(({ x, i }) => `${cardHtml(x, s, w, o, `${i.currency === x.currency && i.price !== x.price ? `<p class="mk-sub">${esc(t("mk_was_saved", { price: o.money(i.price, i.currency) }))}</p>` : ""}<button type="button" class="${o.btn.secondary}" data-act="mk:keep:${esc(l.id)}~${esc(x.id)}" aria-label="${esc(`${t("mk_remove")}: ${x.name}`)}">${esc(t("mk_remove"))}</button>${i.by ? `<p class="mk-sub">${esc(t("mko_l_by"))}</p>` : ""}${i.got ? `<p class="mk-why"><span>${o.icon("ui-check")}${esc(t("mko_l_have"))}</span></p>` : ""}`)}`).join("")}</ul>`
    : `<div class="mk-empty">${o.icon("ui-doc")}<p><strong>${esc(t("mk_list_empty"))}</strong></p><p>${esc(t("mk_list_empty_next"))}</p><button type="button" class="${o.btn.primary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>`;
  const share = l.share ? `${noticeHtml(t, { level: "info", text: t("mk_list_shared"), how: l.share })}<button type="button" class="${o.btn.secondary}" data-act="mk:unshare:${esc(l.id)}">${esc(t("mk_list_stop"))}</button><label class="mk-tick"><input type="checkbox" data-act="toggle:mk:adds:${esc(l.id)}"${l.adds ? " checked" : ""}><span>${esc(t("mko_l_adds"))}</span></label><p class="mk-note">${esc(t("mko_l_adds_how"))}</p>` : items.length ? `<button type="button" class="${o.btn.secondary}" data-act="mk:share:${esc(l.id)}">${esc(t("mk_list_share"))}</button>` : "";
  return `<h1>${esc(listName(l, o))}</h1>${pick}${rows}<div class="mk-acts">${share}${l.id === "first" ? "" : `<button type="button" class="${o.btn.secondary}" data-act="mk:dropl:${esc(l.id)}">${esc(t("mk_list_delete"))}</button>`}</div>
    <div class="mk-find"><label for="mkList">${esc(t("mk_list_name"))}</label><div class="mk-findrow"><input id="mkList" type="text" autocomplete="off" placeholder="${esc(o.listHint)}" value="${esc(s.newList)}" data-in="mk:newlist"><button type="button" class="${o.btn.primary}" data-act="mk:newlist">${esc(t("mk_list_new"))}</button></div></div>`;
}
function careHtml(s: MkState, w: MkWorld, o: MkLook, at: string, id: string): string {
  const p = s.past.find((x) => x.order === id), now = w.now ?? Math.floor(Date.now() / 1000), l = { ...o, online: w.online };
  if (!p) return againHtml(s, w, o);
  return at === "report" ? mcReportHtml(p, s.care, now, l, mhFillHtml(s.help, s.care, o)) : at === "return" ? mcReturnHtml(p, s.care, now, l, w.listings) : at === "review" ? mcReviewHtml(p, s.care, now, l, w.me ?? null, w.listings) : mcOrderHtml(p, shopOf(w, p.shop)?.name ?? "", now, l, w.tracker?.(p.order) ?? "", mwKeptHtml(p.wish, o), (p.run?.way === "delivery" && p.run.step === "on_the_way" ? mcaHtml("buyer", p.carry ?? [], { t: o.t, esc: o.esc, online: w.online, cls: o.btn.secondary, act: "mk:carry:" }) : "") + (p.run && p.run.way === "delivery" && !["received", "failed", "refused", "cancelled", "lapsed", "payment_failed"].includes(p.run.step) ? mwOtherHtml(p.wish, w.online ? "" : ` disabled data-why="${o.esc(o.t("fd_go_online"))}"`, o) : ""));
}
/** What someone with a list's link sees: its name and the items still sold. Never whose list it is, and nothing to change. */
function sharedHtml(s: MkState, w: MkWorld, o: MkLook, name: string, ids: readonly string[]): string {
  const guest = s.place.at === "list" ? s.guests.find((g) => g.id === (s.place as { code?: string }).code) : undefined; if (guest) return mavListHtml(guest, w.listings, w.online, (x, more) => cardHtml(x, s, w, o, more), o);
  const items = ids.flatMap((id) => w.listings.filter((x) => x.id === id && mkWays(x).length));
  return `<h1>${o.esc(name || o.t("mk_list_first"))}</h1>${items.length ? `<ul class="mk-list" data-order="fixed" data-why="time_size">${items.map((x) => cardHtml(x, s, w, o)).join("")}</ul>` : `<div class="mk-empty">${o.icon("ui-doc")}<p><strong>${o.esc(o.t("mk_list_empty"))}</strong></p><button type="button" class="${o.btn.primary}" data-act="mk:home">${o.esc(o.t("mk_browse"))}</button></div>`}`;
}
/** Earlier orders: today's price beside the price paid then, for every line, before anything goes in the basket. */
function againHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const { t, esc } = o;
  const reg = maListHtml(w.listings, s.ahead, o) + mcRegularsHtml(s.regulars, (id) => shopOf(w, id)?.name ?? "", o.lang, { ...o, online: w.online });
  if (!s.past.length && reg) return `<h1>${esc(t("mk_again"))}</h1>${reg}`;
  if (!s.past.length) return `<h1>${esc(t("mk_again"))}</h1><div class="mk-empty">${o.icon("ui-sync")}<p><strong>${esc(t("mk_again_empty"))}</strong></p><button type="button" class="${o.btn.primary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>`;
  return `<h1>${esc(t("mk_again"))}</h1>${reg}${s.past.map((p) => { const rows = p.lines.map((l) => ({ l, r: mkBuyAgain(l, w.listings.find((x) => x.id === l.id) ?? null) })), can = rows.some(({ r }) => MK_CAN.includes(r.state));
    return `<section class="mk-box"><h2>${esc(t("mk_from_shop", { shop: shopOf(w, p.shop)?.name ?? "" }))}</h2><p class="mk-sub">${esc(p.when)} · <span dir="ltr">${esc(p.order)}</span></p><ul class="mk-lines" data-order="fixed" data-why="time_size">${rows.map(({ l, r }) => `<li><span class="mk-lname">${esc(`${l.name} × ${o.num(l.qty)}`)}</span><span class="mk-sub">${esc(t(MK_THEN[r.state] ?? "mk_t_gone"))}${r.state === "lower" || r.state === "higher" ? `<br>${esc(t("mk_last_time", { price: o.money(l.price, l.currency) }))}` : ""}</span><span class="mk-line">${r.price === null || r.state === "other_currency" ? "" : esc(o.money(r.price, l.currency))}</span></li>`).join("")}</ul>
    ${can ? `<button type="button" class="${o.btn.primary}" data-act="mk:again:${esc(p.order)}">${esc(t("mk_again_add"))}</button>` : noticeHtml(t, { level: "info", text: t("mk_again_none") })}<button type="button" class="${o.btn.secondary}" data-act="mk:order:${esc(p.order)}">${esc(t("mk_help_order"))}</button></section>`; }).join("")}`;
}
const MK_CAN = ["same", "lower", "higher"], MK_THEN: Record<string, string> = { same: "mk_t_same", lower: "mk_t_lower", higher: "mk_t_higher", out_of_stock: "mk_out" };
/** The messages that go out now, for the host to hand to the message service. */
export const mkAlertsDue = (s: MkState, w: MkWorld, now: number): (MkAlert & { item: string })[] => s.alerts.filter((a) => { const x = w.listings.find((y) => y.id === a.item); return !!x && mkAlertDue(a, atPrice(x, w), now); });
/** The item a page is about, in all its sizes. */
const talkKey = (w: MkWorld, id: string): string => w.listings.find((x) => x.id === id)?.group ?? id;
/** What buyers said about an item, the person's own review with the rest. A picture shows once it is checked, never after this person reported it. */
function saidOf(s: MkState, w: MkWorld, id: string): (McSaid & { shown: { id: string; src: string; n: number }[] })[] {
  let n = 0; const x = w.listings.find((y) => y.id === id), ids = x ? mkSizesOf(w, x).map((y) => y.id) : [id];        // an item in sizes is one item to a reader of reviews
  const all = ids.flatMap((i) => [...s.past.flatMap((p) => (p.said?.[i] ? [p.said[i]!] : [])), ...(w.said?.[i] ?? [])]);
  return all.map((r) => ({ ...r, shown: (r.pics ?? []).filter((x) => x.state === "confirmed" && !s.reported.includes(x.id)).map((x) => ({ id: x.id, src: x.src, n: ++n })) }));
}
/** What buyers said, their pictures, and the shop's one answer; who wrote it only when they chose to show their name. */
function saidHtml(s: MkState, w: MkWorld, id: string, o: MkLook): string {
  const every = saidOf(s, w, id), k = talkKey(w, id), v = mvHere(s.talk, k) ? s.talk : mvStart(), said = mvPick(every, v);
  return every.length ? `<h2>${o.esc(o.t("mk_reviews"))}</h2>${mvToolsHtml(every.map((r) => ({ stars: r.stars, pictures: r.shown.length })), v, o)}${said.length ? "" : `<p class="mk-sub" role="status">${o.esc(o.t("mko_t_none"))}</p>`}<ul class="mk-list" data-order="fixed" data-why="time_size">${said.map((r) => `<li class="mk-card">${r.by ? personNameHtml(r.by, o.t, o.icon("ui-check")) : ""}<p class="mk-lname">${o.esc(o.t("mk_out_of", { stars: o.num(r.stars) }))}</p>${r.text ? `<p>${o.esc(r.text)}</p>` : ""}${r.shown.length ? `<div class="mk-thumbs">${r.shown.map((x) => `<button type="button" class="mk-thumb" aria-label="${o.esc(o.t("mk_v_pic", { n: o.num(x.n) }))}" data-act="mk:picture:${o.esc(id)}~${o.esc(x.id)}">${pictureHtml(x.src, o.t("mk_v_pic", { n: o.num(x.n) }), "1 / 1")}</button>`).join("")}</div>` : ""}${r.answer ? `<p class="mk-sub">${o.esc(o.t("mk_v_answer", { text: r.answer }))}</p>` : ""}</li>`).join("")}</ul><p class="mk-note">${o.esc(o.t("mk_v_rule"))}</p>` : "";
}
/** One picture from a review, large, with what was said beside it; anyone may report it. */
function pictureHtmlOf(s: MkState, w: MkWorld, o: MkLook, item: string, pic: string): string {
  const { t, esc } = o, r = saidOf(s, w, item).find((x) => x.shown.some((y) => y.id === pic)), x = r?.shown.find((y) => y.id === pic); if (!r || !x) return itemHtml(s, w, o, item);
  const alt = t("mk_v_pic", { n: o.num(x.n) });
  return `<h1>${esc(alt)}</h1><div class="mk-large">${pictureHtml(x.src, alt, "1 / 1")}</div>${r.by ? personNameHtml(r.by, t, o.icon("ui-check")) : ""}<p class="mk-lname">${esc(t("mk_out_of", { stars: o.num(r.stars) }))}</p>${r.text ? `<p>${esc(r.text)}</p>` : ""}<button type="button" class="${o.btn.secondary}" data-act="mk:item:${esc(item)}">${esc(t("mk_reviews"))}</button>
    <details class="mk-tools"><summary>${esc(t("mk_v_pic_report"))}</summary><div class="mk-help" data-order="fixed" data-why="most_used">${MARKET.reviews.pictures.report_reasons.map((y) => `<button type="button" class="${o.btn.secondary}" data-act="mk:picwhy:${y}">${esc(t(PIC_WHY[y]))}</button>`).join("")}</div></details>`;
}
const PIC_WHY = { harmful: "mk_v_pic_harmful", adult: "mk_v_pic_adult", copies_a_brand: "mk_v_pic_brand", not_theirs: "mk_v_pic_theirs", other: "mk_v_pic_other" } as const;
/** What is read aloud of an item: its name, what it costs now, its stars, the shop's text and the three newest reviews. */
function itemSays(s: MkState, w: MkWorld, o: MkLook, x: MkListing): string {
  const stars = mkStars(x), one = atPrice(x, w), end = (v: string): string => (/[.!?؟۔।。]$/u.test(v.trim()) ? v.trim() : `${v.trim()}.`);
  return [cwhTitle(x), o.money(one.price, x.currency), stars === null ? o.t("mk_no_stars") : o.t("mk_stars", { stars: o.num(stars / 10, 1), n: o.num(x.reviews ?? 0) }), x.text ?? "", ...mpvSays(w.pages?.[x.id], o), ...saidOf(s, w, x.id).slice(0, 3).map((r) => r.text)].filter((v) => v.trim()).map(end).join(" ");
}
/** What goes well with an item, and what all of it costs together after every offer. */
function goesHtml(s: MkState, w: MkWorld, o: MkLook, x: MkListing): string {
  const with_ = mxGoes(w.listings, x.id).map((i) => w.listings.find((y) => y.id === i)!).filter((y) => y.currency === x.currency); if (!with_.length || !x.in_stock || maNotYet(x.from_day, todayOf(w))) return "";
  const all = [x, ...with_], off = moOff(all.map((y): MoLine => [y, 1000]), (w.deals ?? []).filter((d) => d.shop === x.shop), nowOf(w)).sum;
  return mxGoesHtml(x.id, with_.map((y) => cardHtml(y, s, w, o, `<button type="button" class="${o.btn.secondary}" data-act="mk:add:${o.esc(y.id)}" aria-label="${o.esc(`${o.t("mk_add")}: ${cwhTitle(y)}`)}">${o.esc(o.t("mk_add"))}</button>`)), o.money(all.reduce((n, y) => n + y.price, 0) - off, x.currency), o);
}
function itemHtml(s: MkState, w: MkWorld, o: MkLook, id: string): string {
  const { t, esc } = o, x = w.listings.find((y) => y.id === id), shop = x && shopOf(w, x.shop);
  if (!x || !shop) return noticeHtml(t, { level: "info", text: t("mk_none") });
  const all = mkSizesOf(w, x), more = x.group ? w.about?.[x.group] : undefined, same = mkFind(w.listings.filter((y) => y.category === x.category && y.id !== x.id && (!x.group || y.group !== x.group))).ids.slice(0, 3).map((i) => w.listings.find((y) => y.id === i)!);
  return `<article class="mk-item">${x.pic ? cwhPicturesHtml(x, s.shot, o) : `<div class="mk-hero" aria-hidden="true">${catIcon(x, o)}</div>`}<h1>${esc(cwhTitle(x))}</h1><p class="mk-big">${mofPriceHtml(x, w.deals, nowOf(w), o, "mk-now")}</p>${unitHtml(x, o)}
    <p class="mk-sub">${esc(mkStars(x) === null ? t("mk_no_stars") : t("mk_stars", { stars: o.num(mkStars(x)! / 10, 1), n: o.num(x.reviews ?? 0) }))}</p>${x.group ? `${cwhChooseHtml(x, all, o)}${cwhFitHtml(more?.fit, o)}${cwhGuideHtml(more?.chart, s.unit, x.pick?.["size"], o)}` : ""}${mofItemHtml(x, w.deals, nowOf(w), (i) => nameIn(w, i), o)}${x.text ? `<p class="mk-words">${esc(x.text)}</p>` : ""}${mpvHtml(w.pages?.[x.id], o)}
    ${mrItemHtml(x, o)}<h2>${esc(t("mk_way"))}</h2><ul class="mk-ways" data-order="fixed" data-why="most_used">${mkWays(x).map((y) => `<li>${o.icon("ui-check")}<span>${esc(t(`mk_w_${y}`))}</span></li>`).join("")}</ul>
    ${MARKET.categories[x.category as MkCategory].kind === "goods" ? `<p class="mk-sub">${esc(mcRuleText(shop.returns, o))}</p>` : ""}
    ${maItemHtml(x, s.ahead, todayOf(w), w.online, o)}${maNotYet(x.from_day, todayOf(w)) ? "" : x.in_stock ? `<button type="button" class="${o.btn.primary}" data-act="mk:add:${esc(x.id)}">${esc(t("mk_add"))}</button><button type="button" class="${o.btn.secondary}" data-act="mk:now:${esc(x.id)}">${esc(t("mko_x_now"))}</button>` : noticeHtml(t, { level: "info", text: t("mk_out") })}
    ${goesHtml(s, w, o, x)}${mhItemHtml(s.help, x, helpWorld(w), o)}
    ${o.aloud ? o.aloud("item", itemSays(s, w, o, x)) : ""}${mxShareHtml(cwhTitle(x), `https://shop.lynkomni.com${mkAddress({ at: "item", id: x.id }, w)}`, o)}${keepHtml(s, x, o)}
    <button type="button" class="mk-seller" data-act="mk:shop:${esc(shop.id)}">${shop.avatarHtml}<span><strong>${esc(shop.name)}</strong><span class="mk-sub">${esc(t("mk_visit"))}</span></span>${o.icon("ui-chevron-right")}</button></article>
    ${mvTalkHtml(talkKey(w, x.id), w.questions?.[talkKey(w, x.id)] ?? [], s.talk, w.online, o)}${saidHtml(s, w, x.id, o)}${same.length ? `<h2>${esc(t("mk_similar"))}</h2><ul class="mk-list" data-order="fixed" data-why="most_used">${same.map((y) => cardHtml(y, s, w, o)).join("")}</ul>` : ""}`;
}
function offersHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const { t, esc } = o, found = mofFound(w.listings, w.deals, nowOf(w));
  return `<h1>${esc(t("mko_offers"))}</h1>${found.length ? `<ul class="mk-list" data-order="fixed" data-why="most_used">${found.slice(0, MARKET.find.page).map((x) => cardHtml(x, s, w, o)).join("")}</ul>` : `<div class="mk-empty">${o.icon("ui-search")}<p><strong>${esc(t("mko_off_none"))}</strong></p><button type="button" class="${o.btn.primary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>`}<p class="mk-note">${esc(t("mko_off_note"))}</p>`;
}
function mkCompareHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const { t, esc } = o, items = s.compare.flatMap((id) => w.listings.filter((x) => x.id === id)), rows = mkCompare(items.map((x) => atPrice(x, w)));
  if (!rows) return `<h1>${esc(t("mk_compare"))}</h1><div class="mk-empty">${o.icon("ui-grid")}<p><strong>${esc(t("mk_compare_two"))}</strong></p><button type="button" class="${o.btn.secondary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>`;
  const best = (on: boolean, word: string): string => (on ? `<span class="mk-best">${o.icon("ui-check")}${esc(t(word))}</span>` : "");
  return `<h1>${esc(t("mk_compare"))}</h1><ul class="mk-cmp" data-order="fixed" data-why="most_used">${rows.map((r, i) => { const x = items[i]!; return `<li class="mk-cmpc"><h2>${esc(x.name)}</h2><p class="mk-sub">${esc(t("mk_from_shop", { shop: shopOf(w, x.shop)?.name ?? "" }))}</p>
    <dl><div><dt>${esc(t("mk_price"))}</dt><dd>${esc(o.money(r.price, r.currency))}${best(r.best_price, "mk_s_price_low")}</dd></div>
    <div><dt>${esc(t("mk_size_price"))}</dt><dd>${r.unit ? `${esc(t(`mk_per_${r.unit.per}`, { price: o.money(r.unit.amount, r.currency) }))}${best(r.best_unit, "mk_best_value")}` : esc(t("mk_not_given"))}</dd></div>
    <div><dt>${esc(t("mk_rating"))}</dt><dd>${esc(r.stars === null ? t("mk_no_stars") : t("mk_stars", { stars: o.num(r.stars / 10, 1), n: o.num(x.reviews ?? 0) }))}${best(r.best_stars, "mk_s_rating")}</dd></div>
    <div><dt>${esc(t("mk_way"))}</dt><dd>${esc(r.ways.map((y) => t(`mk_w_${y}`)).join(" · "))}</dd></div></dl>
    <div class="mk-acts"><button type="button" class="${o.btn.primary}" data-act="mk:item:${esc(x.id)}">${esc(t("mk_open"))}</button><button type="button" class="${o.btn.secondary}" data-act="mk:uncompare:${esc(x.id)}">${esc(t("mk_remove"))}</button></div></li>`; }).join("")}</ul>`;
}
function basketHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const { t, esc } = o, shops = w.shops.filter((x) => linesOf(s, w, x.id).length);
  const later = mxLaterHtml(Object.entries(s.later).flatMap(([id, qty]) => { const x = w.listings.find((y) => y.id === id); return x ? [{ x: atPrice(x, w), qty, name: x.name }] : []; }), o);
  if (!shops.length) return `<h1>${esc(t("mk_basket"))}</h1><div class="mk-empty">${o.icon("ui-cart")}<p><strong>${esc(t("mk_empty"))}</strong></p><button type="button" class="${o.btn.primary}" data-act="mk:home">${esc(t("mk_browse"))}</button></div>${later}`;
  return `<h1>${esc(t("mk_basket"))}</h1>${shops.map((shop) => { const r = mkReceive(s, w, shop.id), cur = r.lines[0]!.x.currency;
    return `<section class="mk-box"><h2>${esc(t("mk_from_shop", { shop: shop.name }))}</h2><ul class="mk-lines" data-order="fixed" data-why="time_size">${r.lines.map(({ x, qty, off }) => `<li><span class="mk-lname">${esc(x.name)}${off ? `<span class="mk-less">${esc(o.money(-off, x.currency))}</span>` : ""}</span><span class="mk-qty"><button type="button" class="mk-q" data-act="mk:less:${esc(x.id)}" aria-label="${esc(`${t("mk_less")}: ${x.name}`)}">${o.icon("ui-minus")}</button><span aria-live="polite">${esc(o.num(qty))}</span><button type="button" class="mk-q" data-act="mk:more:${esc(x.id)}" aria-label="${esc(`${t("mk_more")}: ${x.name}`)}">${o.icon("ui-plus")}</button></span><span class="mk-line">${esc(o.money(x.price * qty, x.currency))}</span><button type="button" class="mk-tolater" data-act="mk:later:${esc(x.id)}" aria-label="${esc(`${t("mko_x_later")}: ${x.name}`)}">${esc(t("mko_x_later"))}</button></li>`).join("")}</ul>
    <dl class="mk-sums"><div><dt>${esc(t("products"))}</dt><dd>${esc(o.money(goodsOf(r.lines) + r.off, cur))}</dd></div>${mofSavedHtml(r.off, cur, o)}</dl>${r.split ? noticeHtml(t, { level: "warning", text: t("mk_split"), how: t("mk_split_how") }) : `<button type="button" class="${o.btn.primary}" data-act="mk:receive:${esc(shop.id)}">${esc(t("mk_continue"))}</button>`}</section>`; }).join("")}${later}`;
}
/** The first day a regular order may come: there is always time to tell the person first. */
export const mkFirstDay = (w: MkWorld): number => Math.floor((w.now ?? Date.now() / 1000) / 86_400) + MARKET.regular.tell_days;
/** All is chosen and nothing stands between this basket and paying: the hour, the way, the most of a pharmacy item, the age check. */
const mayPay = (s: MkState, w: MkWorld, shop: string): boolean => { const r = mkReceive(s, w, shop); return !!r.totals && (r.away === null || !!r.slot) && !mrStop(r.lines, r.way, w.adult ?? null); };
const wrapLine = (wrap: number, cur: string, o: MkLook): string => (wrap ? `<div><dt>${o.esc(o.t("mko_w_wrap"))}</dt><dd>${o.esc(o.money(wrap, cur))}</dd></div>` : "");
/** The order as it would be after the change: the same shop, with the numbers, the way, the place and the time chosen now. */
function changed(s: MkState, w: MkWorld, p: McOrder) {
  const s2: MkState = { ...s, often: "", past: s.past.filter((x) => x !== p), baskets: { [p.shop]: Object.fromEntries(p.lines.map((l) => [l.id, s.qty[l.id] ?? l.qty])) }, wish: { ...s.wish, gift: !!p.wish?.gift, wrap: !!p.wish?.gift?.wrap }, codes: p.code ? { [p.shop]: p.code } : {}, pay: mpStart() };
  const r = mkReceive(s2, w, p.shop); return { r, s2, answer: r.totals && p.run ? miChange(p.run.step, p.cash ? "cash" : "online", p.run.paid, caSplit(r.totals.total, p.held ?? [])?.rest ?? r.totals.total) : null };
}
function changeHtml(s: MkState, w: MkWorld, o: MkLook, id: string): string {
  const { t, esc } = o, p = s.past.find((x) => x.order === id); if (!p?.run || p.run.step !== "placed") return careHtml(s, w, o, "order", id);
  const { r, s2, answer } = changed(s, w, p), cur = p.lines[0]!.currency, off = w.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`, dear = !!answer && "why" in answer && answer.why === "dearer", fee = (n: number): string => (n ? o.money(n, cur) : t("mk_free"));
  const steps = p.lines.map((l) => { const n = s.qty[l.id] ?? l.qty; return `<li><span class="mk-lname">${esc(l.name)}</span><span class="mk-qty"><button type="button" class="mk-q" data-act="mk:c_less:${esc(l.id)}" aria-label="${esc(`${t("mk_less")}: ${l.name}`)}"${n ? "" : ` disabled data-why="${esc(t("mko_w_none"))}"`}>${o.icon("ui-minus")}</button><span aria-live="polite">${esc(o.num(n))}</span><button type="button" class="mk-q" data-act="mk:c_more:${esc(l.id)}" aria-label="${esc(`${t("mk_more")}: ${l.name}`)}">${o.icon("ui-plus")}</button></span></li>`; }).join("");
  const to = mkTo(s, w), where = r.way === "delivery" && w.mine && to ? `<div class="mk-to"><label for="mkTo">${esc(t("mk_where"))}</label><select id="mkTo" data-in="mk:to" data-order="fixed" data-why="most_used">${w.mine.map((a) => `<option value="${esc(a.id)}"${a === to ? " selected" : ""}>${esc(`${TO_WORD[a.label] ? t(TO_WORD[a.label]!) : a.label}: ${a.line}`)}</option>`).join("")}</select></div>` : "";
  const sums = r.totals ? `<dl class="mk-sums"><div><dt>${esc(t("products"))}</dt><dd>${esc(o.money(r.totals.goods + r.off, cur))}</dd></div>${mofSavedHtml(r.off, cur, o)}${r.choice ? `<div><dt>${esc(t("mk_fee"))}</dt><dd>${esc(fee(r.totals.delivery))}</dd></div>` : ""}${wrapLine(r.wrap, cur, o)}<div class="mk-total"><dt>${esc(t("mk_full"))}</dt><dd>${esc(o.money(r.totals.total, cur))}</dd></div></dl>` : "";
  return `<h1>${esc(t("mko_w_change"))}</h1><section class="mk-box"><p class="mk-sub">${esc(t("mko_w_change_how"))}</p><ul class="mk-lines" data-order="fixed" data-why="time_size">${steps}</ul>${r.lines.length ? "" : noticeHtml(t, { level: "info", text: t("mko_w_none") })}
    ${r.ways.length ? `<fieldset class="mk-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_way"))}</legend>${r.ways.map((x) => `<label><input type="radio" name="mkWay" data-act="toggle:mk:way:${x}"${x === r.way ? " checked" : ""}><span>${esc(t(`mk_w_${x}`))}</span></label>`).join("")}</fieldset>` : ""}${where}${r.closed ? noticeHtml(t, { level: "info", text: t("mk_too_far") }) : ""}${mwWhenHtml(w.wish?.[p.shop], s2.wish, o)}${sums}
    ${dear ? noticeHtml(t, { level: "info", text: t("mko_w_dearer") }) : answer && "back" in answer && answer.back ? noticeHtml(t, { level: "info", text: t("mk_owed", { amount: o.money(answer.back, cur) }) }) : ""}<div class="mk-acts"><button type="button" class="${o.btn.primary}" data-send data-act="mk:c_save"${!r.totals || dear || !answer ? " disabled" : off}>${esc(t("mko_w_save"))}</button><button type="button" class="${o.btn.secondary}" data-act="mk:order:${esc(p.order)}">${esc(t("nv_back"))}</button></div></section>`;
}
/** Keeps the change on the order: what is less goes back, the amount is the one that was on the screen. */
function saveChange(s: MkState, w: MkWorld, p: McOrder): boolean {
  const { r, answer } = changed(s, w, p); if (!w.online || !r.totals || !answer || !("back" in answer) || !p.run) return false;
  p.lines = r.lines.map(({ x, qty, off }) => ({ id: x.id, name: x.name, category: x.category, price: x.price, currency: x.currency, qty, ...(off ? { off } : {}) })); p.offers = Object.keys(r.offers); p.delivery = r.totals.delivery; p.run.way = r.way; p.run.total = caSplit(r.totals.total, p.held ?? [])?.rest ?? r.totals.total; if (!p.cash) p.run.paid = p.run.total;
  p.wish = { ...p.wish, slot: r.slot }; if (answer.back) p.owed = { amount: answer.back, done: false }; return true;
}
/** Buying now: the item itself stands on top, with how many. */
function onlyHtml(s: MkState, lines: readonly { x: MkListing; qty: number }[], o: MkLook): string {
  const l = s.place.at === "receive" && s.place.only ? lines[0] : undefined, { t, esc } = o; if (!l) return "";
  return `<ul class="mk-lines" data-order="fixed" data-why="time_size"><li><span class="mk-lname">${esc(l.x.name)}</span><span class="mk-qty"><button type="button" class="mk-q" data-act="mk:now_less"${l.qty < 2 ? " disabled" : ""} aria-label="${esc(`${t("mk_less")}: ${l.x.name}`)}">${o.icon("ui-minus")}</button><span aria-live="polite">${esc(o.num(l.qty))}</span><button type="button" class="mk-q" data-act="mk:now_more" aria-label="${esc(`${t("mk_more")}: ${l.x.name}`)}">${o.icon("ui-plus")}</button></span><span class="mk-line">${esc(o.money(l.x.price * l.qty, l.x.currency))}</span></li></ul>`;
}
function receiveHtml(s: MkState, w: MkWorld, o: MkLook, id: string): string {
  const { t, esc } = o, r = mkReceive(s, w, id); if (!r.shop || !r.lines.length) return basketHtml(s, w, o);
  const cur = r.lines[0]!.x.currency, fee = (n: number): string => (n ? o.money(n, cur) : t("mk_free"));
  const ways = `<fieldset class="mk-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_way"))}</legend>${r.ways.map((x) => `<label><input type="radio" name="mkWay" data-act="toggle:mk:way:${x}"${x === r.way ? " checked" : ""}><span>${esc(t(`mk_w_${x}`))}</span></label>`).join("")}</fieldset>`;
  const named = (c: MkChoice): string => t(c.by === "matched" ? "mk_partner" : "mk_own");
  const to = mkTo(s, w), far = to?.away[id] ?? null, km = (m: number): string => new Intl.NumberFormat(o.lang, { style: "unit", unit: m < 1000 ? "meter" : "kilometer", maximumFractionDigits: 1 }).format(m < 1000 ? m : m / 1000);
  const where = r.way !== "delivery" || !w.mine ? "" : `<div class="mk-to">${to ? `<label for="mkTo">${esc(t("mk_where"))}</label><select id="mkTo" data-in="mk:to" data-order="fixed" data-why="most_used">${w.mine.map((a) => `<option value="${esc(a.id)}"${a === to ? " selected" : ""}>${esc(`${TO_WORD[a.label] ? t(TO_WORD[a.label]!) : a.label}: ${a.line}`)}</option>`).join("")}</select>${r.abroad ? "" : far === null ? noticeHtml(t, { level: "info", text: t("mk_where_pin") }) : `<p class="mk-sub">${esc(t("mk_away", { distance: km(far) }))}</p>`}` : noticeHtml(t, { level: "info", text: t("mk_where_need") })}${o.link ? `<p class="mk-links">${o.link("https://account.lynkomni.com/addresses", t("mk_where_add"))}</p>` : ""}</div>`;
  const from = r.abroad ? mabwHtml(r.abroad, o) : r.way !== "delivery" || (w.mine && !to) ? "" : `${r.closed ? noticeHtml(t, { level: "info", text: t("mk_too_far") }) : ""}${r.choices.length ? `<fieldset class="mk-choose" data-order="fixed" data-why="time_size"><legend>${esc(t("mk_who_brings"))}</legend>${r.choices.map((c) => `<label><input type="radio" name="mkBy" data-act="toggle:mk:by:${esc(c.id)}"${c.id === r.choice?.id ? " checked" : ""}><span class="mk-by"><strong>${esc(named(c))}</strong><span class="mk-fee">${esc(fee(c.buyer_pays))}</span>
    ${c.minutes === null ? "" : `<span class="mk-sub">${esc(t("mk_minutes", { n: o.num(c.minutes) }))}</span>`}${c.stars === null ? "" : `<span class="mk-sub">${esc(t("mk_out_of", { stars: o.num(c.stars / 10, 1) }))}</span>`}${c.seller_pays ? `<span class="mk-sub">${esc(t("mk_shop_pays", { amount: o.money(c.seller_pays, cur) }))}</span>` : ""}</span></label>`).join("")}</fieldset>` : ""}`;
  const sums = r.totals ? `<dl class="mk-sums"><div><dt>${esc(t("products"))}</dt><dd>${esc(o.money(r.totals.goods + r.off, cur))}</dd></div>${mofSavedHtml(r.off, cur, o)}${r.choice ? `<div><dt>${esc(t("mk_fee"))}</dt><dd>${esc(fee(r.totals.delivery))}</dd></div>` : ""}${r.abroad ? mabwSums(r.abroad, cur, o) : ""}${wrapLine(r.wrap, cur, o)}<div class="mk-total"><dt>${esc(t("mk_full"))}</dt><dd>${esc(o.money(r.totals.total, cur))}</dd></div></dl>` : "";
  const wished = r.abroad ? undefined : wishOf(s, w, id, r.way), closed = r.away !== null && !r.slot, stop = mrStop(r.lines, r.way, w.adult ?? null), off = w.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
  return `<h1>${esc(t("mk_from_shop", { shop: r.shop.name }))}</h1><section class="mk-box">${onlyHtml(s, r.lines, o)}${mwAwayHtml(wished, o)}${r.abroad ? "" : ways}${where}${from}${mwWhenHtml(wished, s.wish, o)}${r.abroad ? "" : mcRepeatHtml(r.lines.map((l) => l.x), r.shop.regular_off_bps, r.repeat ? s.often : "", s.mostPct, (p) => mkRegularMost(r.totals?.total ?? 0, p), cur, mkFirstDay(w), o.lang, { ...o, online: w.online })}${mwGiftHtml(wished, s.wish, cur, o)}${mofCodeHtml(id, s.codeText, r.code, r.why, o, w.online)}${r.repeat ? "" : mpHtml(w.wallet?.[id], s.pay, cur, o, w.online, r.totals?.goods ?? 0, r.before)}${sums}${r.totals ? mpSumsHtml(r.totals.total, r.rest, cur, o) : ""}${stop ? mrStopHtml(stop, o, o.btn.secondary) : ""}${w.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") })}
    <div class="mk-acts"><button type="button" class="${o.btn.primary}" data-act="mk:pay"${r.totals && !stop && !closed ? off : " disabled"}>${esc(t(r.repeat ? "mk_reg_online" : r.totals && !r.rest ? "mko_p_place" : "mk_to_pay"))}</button>${r.totals?.cash && r.rest ? `<button type="button" class="${o.btn.secondary}" data-act="mk:cash"${stop || closed ? " disabled" : off}>${esc(t("mk_cash"))}</button>` : ""}</div><p class="mk-note">${esc(t("mk_track_note"))}</p></section>`;
}
export function mkHtml(s: MkState, w: MkWorld, o: MkLook): string {
  const p = s.place;
  const lk = p.at === "links" ? shopOf(w, p.id) : undefined; if (lk) return slPageHtml({ ...lk, links: lk.links ?? [] }, `mk:shop:${lk.id}`, { t: o.t, esc: o.esc, icon: o.icon, link: o.link ?? ((h, l) => `<a href="${o.esc(h)}">${o.esc(l)}</a>`) });
  const body = p.at === "item" ? itemHtml(s, w, o, p.id) : p.at === "picture" ? pictureHtmlOf(s, w, o, p.item, p.pic) : p.at === "offers" ? offersHtml(s, w, o) : p.at === "topic" ? mavTopicHtml(p.id, w.listings, (x) => cardHtml(x, s, w, o), o) : p.at === "compare" ? mkCompareHtml(s, w, o) : p.at === "basket" ? basketHtml(s, w, o) : p.at === "saved" ? savedHtml(s, w, o, p.list) : p.at === "again" ? againHtml(s, w, o) : p.at === "look" ? mlHtml(s.look, s.lookBad, w.listings, (x) => cardHtml(x, s, w, o), o) : p.at === "ask" ? mhAskHtml(s.help, helpWorld(w), s.past, (x, more) => cardHtml(x, s, w, o, more), o) : p.at === "change" ? changeHtml(s, w, o, p.order) : p.at === "order" || p.at === "report" || p.at === "return" || p.at === "review" ? careHtml(s, w, o, p.at, p.order) : p.at === "list" ? sharedHtml(s, w, o, p.name, p.items) : p.at === "receive" ? receiveHtml(s, w, o, p.shop) : browseHtml(s, w, o);
  return `<div class="mk">${barHtml(s, o)}${told(s, o)}${body}</div>`;
}

/** What a tap does (act without its "mk:"). Paying and ordering are the host's: this returns which of them was asked. */
export function mkAct(s: MkState, w: MkWorld, act: string, o?: MkLook): "pay" | "cash" | "share" | "send" | "yes" | "no" | "gotback" | "code" | "cancel" | "age" | "receiver" | null {
  const i = act.indexOf(":"), what = i < 0 ? act : act.slice(0, i), v = i < 0 ? "" : act.slice(i + 1), item = w.listings.find((x) => x.id === v);
  s.told = null; if (what !== "compare") { s.look = null; s.lookBad = false; }                    // a picture is forgotten as soon as the person goes on
  const add = (n: number): void => { if (!item || maNotYet(item.from_day, todayOf(w))) return; const b = (s.baskets[item.shop] ??= {}); b[item.id] = Math.min(999, Math.max(0, (b[item.id] ?? 0) + n)); if (!b[item.id]) delete b[item.id]; };
  if (mwTap(s.wish, what) || (what.startsWith("p_") && s.place.at === "receive" && mpTap(s.pay, what, v, w.wallet?.[s.place.shop], w.online))) return null;
  if (what === "carry") { const p = s.place.at === "order" ? s.past.find((x) => x.order === (s.place as { order: string }).order) : undefined; if (p && w.online && mcaProblem("buyer", v, p.run?.step ?? "", p.carry ?? []) === null) p.carry = [...(p.carry ?? []), { by: "buyer", line: v }]; return null; }
  if (what === "change" || what === "c_less" || what === "c_more" || what === "c_save" || what === "w_link") {
    const at = s.place, id = what === "change" ? v : at.at === "order" || at.at === "change" ? at.order : "", p = s.past.find((x) => x.order === id); if (!p) return null;
    if (what === "w_link") return w.online ? "receiver" : null;
    if (what === "change") { s.place = { at: "change", order: v }; s.qty = {}; s.way = p.run?.way ?? ""; s.choice = ""; s.wish = { ...mwStart(), slot: p.wish?.slot ? `${p.wish.slot[0]}:${p.wish.slot[1]}` : "" }; return null; }
    if (what === "c_save") { if (saveChange(s, w, p)) { s.place = { at: "order", order: id }; s.wish = mwStart(); s.told = { level: "success", word: "mko_w_changed" }; } return null; }
    const l = p.lines.find((x) => x.id === v); if (l) s.qty = { ...s.qty, [v]: Math.min(999, Math.max(0, (s.qty[v] ?? l.qty) + (what === "c_more" ? 1 : -1))) }; return null;
  }
  if (what.startsWith("v_") && s.place.at === "item") { mvTap(s.talk, what, v, talkKey(w, s.place.id), w.online, nowOf(w), () => `q${Object.values(s.talk.asked).flat().length + 1}-${nowOf(w)}`); return null; }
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
      mcSent(at.at, p, s.care, w.me ?? null, w.listings); if (at.at === "review") s.told = { level: "success", word: "mk_v_done" }; s.care = mcForm(); s.place = { at: "order", order: at.order }; return "send";
    }
    case "often": s.often = v; break;
    case "most": s.mostPct = Number(v) || 0; break;
    case "skip": { const r = s.regulars.find((x) => x.id === v); if (r?.state === "on" && w.online) r.n += 1; break; }
    case "stop": { const r = s.regulars.find((x) => x.id === v); if (r && w.online) r.state = "stopped"; break; }
    case "offer": return v === "yes" ? "yes" : "no";
    case "gotback": case "code": case "cancel": return what;
    case "home": s.place = { at: "home" }; s.query = ""; s.filters = {}; s.priceText = ""; s.sort = "best"; break;
    case "category": s.place = { at: "category", id: v }; s.query = ""; break;
    case "item": if (item) { s.place = { at: "item", id: v }; s.shot = 0; s.talk = mvOpen(s.talk, talkKey(w, v)); } break;
    case "shot": s.shot = Number(v) || 0; break;
    case "unit": s.unit = v === "in" ? "in" : "cm"; break;
    case "picture": { const [id = "", pic = ""] = v.split("~"); s.place = { at: "picture", item: id, pic }; break; }
    case "picwhy": { const at = s.place; if (at.at === "picture") { s.reported = [...s.reported, at.pic]; s.told = { level: "success", word: "mk_v_pic_told" }; s.place = { at: "item", id: at.item }; } break; }
    case "pic": { const [what2 = "", n = ""] = v.split(":"); if (what2 === "drop") s.care.pics = s.care.pics.filter((_, k) => k !== Number(n)); break; }
    case "shop": s.place = { at: "shop", id: v }; s.query = ""; s.filters = {}; s.priceText = ""; break;
    case "offers": s.place = { at: "offers" }; break;
    case "topic": s.place = { at: "topic", id: v }; break;
    case "g_band": case "g_way": { const [of = "", x = ""] = v.split("~"); if (s.guide.of !== of) s.guide = { ...mavStart(), of }; s.guide[what === "g_band" ? "band" : "way"] = x; break; }
    case "l_got": case "l_off": case "l_add": { const [lid = "", id = ""] = v.split("~"), l = s.guests.find((x) => x.id === lid); if (l && w.online && mavTap(l, what, id, MARKET.lists.most_items) === "full") s.told = { level: "error", word: "mk_list_full", how: "mk_list_full_how" }; break; }
    case "adds": { const l = s.lists.find((x) => x.id === v); if (l?.share && w.online) l.adds = !l.adds; break; }
    case "usecode": if (w.online) s.codes = { ...s.codes, [v]: moCodeOf(s.codeText) }; break;
    case "basket": s.place = { at: "basket" }; break;
    case "now": if (!item?.in_stock || maNotYet(item.from_day, todayOf(w))) break;          // falls through: buying one item now is the same step, with that item only
    case "receive": s.place = what === "now" ? { at: "receive", shop: item!.shop, only: { id: v, qty: 1 } } : { at: "receive", shop: v }; s.way = ""; s.choice = ""; s.often = ""; s.mostPct = 10; s.codeText = s.codes[s.place.shop] ?? ""; s.wish = mwStart(); s.pay = { ...mpStart(), name: s.pay.name, number: s.pay.number }; break;
    case "clear": s.query = ""; s.filters = {}; s.priceText = ""; s.sort = "best"; break;
    case "a_do": if (item && w.online && maNotYet(item.from_day, todayOf(w))) s.ahead = { ...s.ahead, [v]: { qty: 1, price: item.price, until: null } }; break;
    case "a_drop": if (w.online) delete s.ahead[v]; break;
    case "add": if (item?.in_stock && !maNotYet(item.from_day, todayOf(w))) { add(1); s.told = { level: "success", word: "mk_added" }; } break;
    case "now_less": case "now_more": { const p = s.place; if (p.at === "receive" && p.only) s.place = { ...p, only: { ...p.only, qty: Math.min(999, Math.max(1, p.only.qty + (what === "now_more" ? 1 : -1))) } }; break; }
    case "goesall": if (item?.in_stock) { for (const id of [v, ...mxGoes(w.listings, v)]) { const y = w.listings.find((z) => z.id === id)!; const b = (s.baskets[y.shop] ??= {}); b[id] = Math.min(999, (b[id] ?? 0) + 1); } s.place = { at: "basket" }; } break;
    case "later": { const n = item && s.baskets[item.shop]?.[v]; if (!n) break; if (!s.later[v] && Object.keys(s.later).length >= MARKET.helps.later_most) { s.told = { level: "error", word: "mk_list_full", how: "mk_list_full_how" }; break; } s.later = { ...s.later, [v]: n }; delete s.baskets[item!.shop]![v]; break; }
    case "putback": if (item?.in_stock && s.later[v]) { add(s.later[v]!); delete s.later[v]; } break;
    case "laterout": delete s.later[v]; break;
    case "hint": { const [kind = "", id = ""] = v.split(":"); if (kind === "category") { s.place = { at: "category", id }; s.query = ""; } else return mkAct(s, w, `item:${id}`, o); break; }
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
    case "unshare": { const l = s.lists.find((x) => x.id === v); if (l) { l.share = ""; l.adds = false; } break; }
    case "share": { const l = s.lists.find((x) => x.id === v); return l?.items.length ? "share" : null; }
    case "again": {
      if (!v) { s.place = { at: "again" }; break; }
      const p = s.past.find((x) => x.order === v); if (!p) break;
      for (const l of p.lines) { const x = w.listings.find((y) => y.id === l.id); if (!x || !MK_CAN.includes(mkBuyAgain(l, x).state)) continue; const b = (s.baskets[x.shop] ??= {}); b[x.id] = Math.min(999, (b[x.id] ?? 0) + l.qty); }
      s.place = { at: "basket" }; break;
    }
    case "way": s.way = v; s.choice = ""; break;
    case "by": s.choice = v; break;
    case "pay": case "cash": s.pay.tried = true; return s.place.at === "receive" && w.online && !mpBad(s.pay) && mayPay(s, w, s.place.shop) ? what : null;
    case "age": return "age";
  }
  return null;
}
/** What typing or choosing does; true when the page should be drawn again (never while a person types). */
export function mkInput(s: MkState, field: string, value: string, parse: (text: string) => number | null, w?: MkWorld): boolean {
  if (field.startsWith("w_")) { const at = s.place, shop = at.at === "receive" ? at.shop : at.at === "change" ? s.past.find((x) => x.order === at.order)?.shop ?? "" : "", way = w && at.at === "receive" ? mkReceive(s, w, shop).way : s.way, r = mwInput(s.wish, field, value, w ? wishOf(s, w, shop, way) : undefined); if (r !== null) return r; }
  if (field.startsWith("p_")) { const p = mpInput(s.pay, field, value, s.place.at === "receive" ? w?.wallet?.[s.place.shop] : undefined); if (p !== null) return p; }
  if (mhTyped(s.help, field, value)) return false;
  if (field.startsWith("v_") && s.place.at === "item") { const r = mvInput(s.talk, field, value); if (r !== null) return r; }
  if (field === "caretext") { s.care.text = value; return false; }
  if (field === "newlist") { s.newList = value; return false; }
  if (field === "code") { s.codeText = value; return false; }
  if (field === "query") { s.query = value; return false; }
  if (field === "price") { s.priceText = value; const n = value.trim() ? parse(value) : null; if (n === null) delete s.filters.price_to; else s.filters.price_to = n; return false; }
  if (field === "sort") s.sort = value;
  if (field === "to") { s.to = value; s.choice = ""; }
  if (field === "way") { if (value) s.filters.way = value; else delete s.filters.way; }
  return true;
}
/** What the host shows under the search box while a person types: names from the reader's own page, nothing kept or sent. */
export function mkHints(s: MkState, w: MkWorld, o: MkLook): string {
  const p = s.place, list = p.at === "shop" ? w.listings.filter((x) => x.shop === p.id) : w.listings;
  return mxHintsHtml(list, s.query, Object.fromEntries(Object.keys(mkCounts(list)).map((c) => [c, o.t(`mk_c_${c}`)])), o);
}
