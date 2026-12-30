/** The shop page (MARKETPLACE UPDATE, blueprint 104; section 7): LynkMarket and a shop as a buyer sees them, with no account needed
 *  to look (shop.lynkomni.com). The pages are ts/src/marketview.ts on the rules of ts/src/market.ts; the payment is the one shared pay
 *  focus frame (ts/src/personframe.ts payHtml) and counts only on the provider's answer, which the cloud writes; the sandbox
 *  provider here answers after a moment. An order gets its tracking code only from LynkOmni. */
import { mabFee, mabWeight } from "../../../ts/src/marketabroad.js";
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, pageWaiting, panelChange, panelHtml, publicId, randomBelow, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark, markFor } from "../../../ts/src/brand.js";
import { avatarHtml, setBrandPlaceholders } from "../../../ts/src/avatar.js";
import { mkAbove, mkFirstDay, mkAct, mkAddress, mkHints, mkHtml, mkInput, mkPlaceName, mkReceive, mkStart } from "../../../ts/src/marketview.js";
import type { MkLook, MkPlace, MkShopInfo, MkState, MkWorld } from "../../../ts/src/marketview.js";
import { pfFix, pfRead } from "../../../ts/src/picturefile.js";
import type { PfRead } from "../../../ts/src/picturefile.js";
import { tokens } from "../../../ts/src/tokens.js";
import { MARKET } from "../../../ts/src/market.generated.js";
import { MarketOrders } from "../../../ts/src/marketorders.js";
import type { MoOrder } from "../../../ts/src/marketorders.js";
import type { MkStep } from "../../../ts/src/market.js";
import { Tracking } from "../../../ts/src/tracking.js";
import { REGISTER } from "../../../ts/src/tracking.generated.js";
import { trackerHtml } from "../../../ts/src/trackview.js";
import { mlFile, mlOf } from "../../../ts/src/marketlook.js";
import { plLook } from "../../../ts/src/picturelook.js";
import type { PlLook } from "../../../ts/src/picturelook.js";
import { mkRegularMost, mkSpreadBack } from "../../../ts/src/market.js";
import { MC_LINES } from "../../../ts/src/marketcare.js";
import type { McRegular } from "../../../ts/src/marketcare.js";
import { ReadAloud, readAloudHtml, readAloudNote } from "../../../ts/src/readaloud.js";
import { mpStart } from "../../../ts/src/marketpayview.js";
import type { MpShop } from "../../../ts/src/marketpayview.js";
import { mwSlots, mwStart } from "../../../ts/src/marketwishview.js";
import type { MwShop } from "../../../ts/src/marketwishview.js";
import type { MoOffer } from "../../../ts/src/marketoffers.js";
import type { MkListing, MkReturnRule } from "../../../ts/src/market.js";
import { ownLookVars } from "../../../ts/src/ownhead.js";
import { outLinkHtml, wireOutLinks } from "../../../ts/src/outlink.js";
import { wayArrive, wayBackHtml, wayBackTo } from "../../../ts/src/wayback.js";
import { LeaveGuard, ScreenTrail, wireBrowserBar, wireSystemBack } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { focusHeadHtml, payHtml } from "../../../ts/src/personframe.js";
import { payLeaveAsks, payMove } from "../../../ts/src/personscan.js";
import type { PayStep } from "../../../ts/src/personscan.js";
import { paymentOptions } from "../../../ts/src/payments.js";
import { hintFor } from "../../../ts/src/hints.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { eyeOpen } from "../../../ts/src/eye.js";
import { PageWait, clearDraft } from "../../../ts/src/placeholder.js";
import { BetSelfView, bfSample } from "../../../ts/src/betself.js";
import { CourseShopView, CS_STATES, csSample, csState } from "../../../ts/src/courseshop.js";
import { betAdultAge } from "../../../ts/src/betting.js";
import { ckPageHtml, ktIssuersHtml, ktReportHtml } from "../../../ts/src/checkpage.js";
import type { KtLook } from "../../../ts/src/checkpage.js";
import { CkScan } from "../../../ts/src/scanview.js";
import type { KtIssuer, KtPage } from "../../../ts/src/checktrustlive.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build & { deliveryShareBps: number; slugs: Record<string, Record<string, string>> };
const SAMPLES = [...CS_STATES, "home", "check", "check_answer", "check_name", "check_bad", "check_empty", "check_issuer", "check_issuers", "check_no_issuer", "check_tell", "betting", "betting_answer", "search", "search_hints", "nothing_found", "category", "offers", "offers_none", "item", "item_offer", "item_steps", "item_questions", "item_ask", "item_reviews", "item_reviews_none", "item_sizes", "item_size_out", "item_size_guide", "out_of_stock", "shop", "shop_away", "links", "compare", "compare_full", "adults", "adults_age", "adults_late", "adults_ok", "medicine", "medicine_many", "basket", "basket_later", "buy_now", "ahead", "ahead_ordered", "ahead_here", "item_goes", "basket_empty", "basket_split", "basket_offer", "receive", "receive_code", "receive_code_wrong", "receive_code_over", "receive_delivery", "receive_no_address", "receive_abroad", "receive_abroad_no", "receive_time", "receive_hours", "receive_gift", "receive_away", "receive_cards", "receive_cards_all", "receive_card_wrong", "receive_company", "receive_expense", "bill_company", "too_far", "pay_review", "pay_waiting", "pay_done", "pay_failed", "ordered", "run_accepted", "run_kept", "run_receiver", "run_change", "run_change_less", "run_change_none", "run_way", "run_code", "run_cash", "run_lines", "run_failed", "saved", "saved_empty", "saved_two", "saved_shared", "list_opened", "list_together", "topic", "guide", "again", "again_empty", "ask", "ask_found", "ask_each", "ask_over", "ask_lost", "ask_again", "ask_put", "ask_item", "ask_silent", "ask_report", "look", "look_code", "look_alike", "look_none", "look_bad", "order", "order_offer", "order_support", "order_cash_back", "report", "report_missing", "return_item", "return_exchange", "return_swapped", "review", "review_contact", "review_pictures", "review_refused", "picture", "repeat", "regular", "regular_waiting"] as const;
type Sample = (typeof SAMPLES)[number];
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0 };
const M: MkState = mkStart();
/** `check`: LynkCheck's public pages (blueprint 117.8), a shop's check page or the list of checked issuers; null is the market. */
const P = { step: null as PayStep | null, way: "", id: "", at: 0, order: "", notified: false, far: false, none: false, check: null as null | "issuers" | "betting" | "courses" | { shop: string }, find: "", kind: "", tell: false, late: false, noDeals: false, ahead: false, away: false, abroad: "" as "" | "yes" | "no", adult: null as number | null, course: null as unknown };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
const cur = (): string => C.pack().currency;
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur() }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
/** Sample amounts are written in the currency's own smallest unit. */
const unit = (major: number): number => Math.round(major * 10 ** decimals());

const IDS = ["chicken", "juice", "rice", "rice5", "oil", "soap", "headphones", "lesson", "book", "wine", "syrup", "milk", "nuts", "sb", "sw", "mb", "mw", "lb", "lw"].map((k) => [k, publicId("LST")] as const);
const ID = Object.fromEntries(IDS) as Record<string, string>;
/** Drawn sample pictures for the review screens: the person's own come from their device. */
const samplePic = (id: string, back: string, front: string): { id: string; src: string; state: "confirmed" } => ({ id, state: "confirmed", src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${back}"/><path d="M36 44h48l8 56a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8z" fill="${front}"/><path d="M40 44c0-20 40-20 40 0" fill="none" stroke="${front}" stroke-width="6"/></svg>`)}` });
const SAMPLE_PICS = [samplePic("sample-1", tokens.light["accent-essential"], tokens.light["brand-primary"]), samplePic("sample-2", tokens.light["accent-booking"], tokens.light["brand-ink"])];
/** Drawn sample pictures of a few items, as a shop would show them, and what they look like (worked out here, as the cloud does for real ones). */
const itemPic = (shape: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120"><rect width="120" height="120" fill="white"/>${shape}</svg>`)}`;
const TL = tokens.light, ITEM_PICS: Record<string, string> = {
  rice: itemPic(`<path d="M34 20h52l8 84a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8z" fill="${TL["accent-essential"]}"/><rect x="38" y="48" width="44" height="28" fill="white"/>`),
  milk: itemPic(`<path d="M38 40 48 20h24l10 20v68a4 4 0 0 1-4 4H42a4 4 0 0 1-4-4z" fill="${TL["accent-essential"]}"/><path d="M38 40h44" stroke="white" stroke-width="4"/><rect x="48" y="58" width="24" height="32" rx="4" fill="white"/>`),
  nuts: itemPic(`<path d="M46 22c-14 0-20 12-16 24 3 8 3 12 0 22-4 14 6 30 22 30 14 0 22-12 18-26-3-9-3-14 0-22 4-14-8-28-24-28z" fill="${TL["brand-primary"]}"/><path d="M76 40c-10 0-14 8-12 18 2 6 2 10 0 18-2 12 6 24 16 24 12 0 18-12 14-24-2-6-2-10 0-16 4-10-6-20-18-20z" fill="${TL["brand-ink"]}"/>`),
  oil: itemPic(`<path d="M52 10h16v18l10 14v64a8 8 0 0 1-8 8H50a8 8 0 0 1-8-8V42l10-14z" fill="${TL["brand-primary"]}"/>`),
  headphones: itemPic(`<path d="M22 78V62a38 38 0 0 1 76 0v16" fill="none" stroke="${TL["text-primary"]}" stroke-width="9"/><rect x="14" y="70" width="22" height="36" rx="9" fill="${TL["brand-ink"]}"/><rect x="84" y="70" width="22" height="36" rx="9" fill="${TL["brand-ink"]}"/>`),
};
const shirtPic = (front: string, turned = false): string => itemPic(`<path d="M42 18 18 34l10 22 12-6v56h40V50l12 6 10-22-24-16c-6 10-30 10-36 0z" fill="${front}" stroke="${TL["text-primary"]}" stroke-width="2"/>${turned ? `<path d="M60 28v78" stroke="${TL["text-primary"]}" stroke-width="2"/>` : ""}`);
const SHIRT_PICS: Record<string, string[]> = { b: [shirtPic(TL["brand-primary"]), shirtPic(TL["brand-primary"], true)], w: [shirtPic("white"), shirtPic("white", true)] };
const ITEM_LOOKS: Record<string, PlLook> = {};
/** Draws a picture address on a canvas and hands over its points. */
const points = (src: string, dim: number, done: (d: { data: Uint8ClampedArray; width: number; height: number }) => void): void => { const i = new Image(); i.onload = () => { const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = c.height = 240; if (!g) return; g.filter = `brightness(${dim})`; g.drawImage(i, 0, 0, 240, 240); done(g.getImageData(0, 0, 240, 240)); }; i.src = src; };
for (const [k, src] of Object.entries(ITEM_PICS)) points(src, 1, (d) => { const l = plLook(d); if (l) ITEM_LOOKS[k] = l; });
/** The last chosen picture, kept on the device only while its problems show, so a fix can work on it. */
let LAST: PfRead | null = null;
const prints = (): string[] => M.care.pics.flatMap((x) => (x.print ? [x.print] : []));
function chosen(r: PfRead): void {
  const f = M.care; if (M.place.at !== "review") return;
  LAST = r.problems.length ? r : null; f.why = r.problems.length ? { problems: r.problems, src: r.src } : null;
  if (!r.problems.length && f.pics.length < MARKET.reviews.pictures.most) f.pics = [...f.pics, { id: newId(), src: r.src, state: "queued", print: r.print, name: r.name }];
  draw();
}
/** The sample shops' times in their own clock: one hands over every day by the hour, one is away for some days. */
function wishes(): Record<string, MwShop> {
  const f = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: C.pack().tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, Number(x.value)])), day = Date.UTC(f["year"]!, f["month"]! - 1, f["day"]!) / 86_400_000, minute = f["hour"]! * 60 + f["minute"]!;
  const times = { hours: Object.fromEntries([1, 2, 3, 4, 5, 6].map((d) => [String(d), [[480, 780], [840, 1140]]])), slot: 60, ahead: 7, lead: 60, most: 4 };
  return { corner: { times, wrap: unit(1), taken: { [`${day + 1}:480`]: 4 }, day, minute }, kitchen: { times: { ...times, hours: { ...times.hours, "7": [[600, 840]] } }, away: P.away ? { from: day - 1, to: day + 2 } : null, wrap: 0, day, minute } };
}
function world(): MkWorld {
  const now = Math.floor(Date.now() / 1000), at = (n: number): number => now - n * 86_400;
  const L = (k: string, shop: string, name: string, category: string, price: number, n: number, more: Partial<MkListing> = {}): MkListing => ({ id: ID[k]!, shop, name: t("pn_sample", { what: t(name) }), category, price: unit(price), currency: cur(), live: true, in_stock: true, listed: at(n), slug: DATA.slugs[S.lang]?.[name] ?? "", ...(ITEM_PICS[k] ? { pic: ITEM_PICS[k] } : {}), ...(ITEM_LOOKS[k] ? { looks: [ITEM_LOOKS[k]] } : {}), ...more });
  const shop = (id: string, word: string, handle: string, metres: number, more: Partial<MkShopInfo>): MkShopInfo => ({ id, name: t(word), handle, returns: RULES[id] ?? null, metres: P.far ? 90_000 : metres, avatarHtml: avatarHtml({ name: t(word), shape: "square", size: "m" }), ...more });
  const shirt = (["s", "m", "l"] as const).flatMap((s, i) => (["b", "w"] as const).map((c): MkListing => { const pick = { size: s.toUpperCase(), colour: t(c === "b" ? "mko_x_blue" : "mko_x_white") }, title = t("pn_sample", { what: t("mko_x_shirt") }); return L(s + c, "music", "mko_x_shirt", "fashion", i === 2 ? 14 : 12, 3 + i, { group: "shirt", title, name: `${title} (${pick.size}, ${pick.colour})`, pick, pic: SHIRT_PICS[c]![0]!, pics: [SHIRT_PICS[c]![1]!], metres: 5200, ways: ["pickup", "delivery"], stars_sum: 44, reviews: 10, in_stock: s + c !== "mw" }); }));       // one item in three sizes and two colours; one of them is gone
  // the shops' own offers: a part off with its true price before, a piece free, two items together, a sum, and codes only their holder knows
  const run = (d: Partial<MoOffer> & Pick<MoOffer, "id" | "kind" | "shop">): MoOffer => ({ from: at(3), to: now + 4 * 86_400, ...d });
  const deals: MoOffer[] = P.noDeals ? [] : [run({ id: "d1", shop: "music", kind: "percent", bp: 2000, skus: [ID["headphones"]!] }), run({ id: "d2", shop: "corner", kind: "n_pay", n: 3, pay: 2, skus: [ID["oil"]!] }), run({ id: "d3", shop: "kitchen", kind: "together", skus: [ID["chicken"]!], with: [ID["juice"]!], price: unit(9) }),
    run({ id: "d4", shop: "corner", kind: "spend", least: unit(30), bp: 1000 }), run({ id: "d5", shop: "corner", kind: "amount", off: unit(1), skus: [ID["rice"]!], code: "SPRING10", once: true }), run({ id: "d6", shop: "corner", kind: "percent", bp: 1000, code: "AUTUMN", from: at(40), to: at(10) })];
  // SANDBOX: a shop in another country with the partner's made-up rates (services/import_cost_partners.py); real ones come only from the partner
  const far = S.country === "FR" ? "US" : "FR", land = (c: string): string => C.nameOf(c, t("sample_country")), abroad: NonNullable<MkWorld["abroad"]> = (s, goods, lines) => { if (!P.abroad || s !== "music") return null; const f = mabFee({ fee: unit(9), more: unit(4) }, mabWeight(lines.map((x) => ({ grams: 250, qty_milli: x.qty * 1000 })))), duty = Math.round(goods * 0.05); return { from: land(far), to: land(S.country), days: [6, 12], fee: f, costs: P.abroad === "no" ? null : { duty, tax: Math.round((goods + f + duty) * 0.15), clearance: Math.round(goods * 0.01) }, why: P.abroad === "no" ? "not_there" : null }; };
  return { abroad, pages: { [ID["rice"]!]: { details: { contents: t("mkp_x_contents"), keep: t("mkp_x_keep") }, parts: [{ head: t("mkp_x_head"), text: t("mkp_x_text"), picture: SAMPLE_PICS[1]!.src }] } }, currency: cur(), tracker, deals, wallet: WALLET(), wish: wishes(), questions: { [ID["rice"]!]: [{ id: "q1", text: t("mk_h_q_hint"), at: at(2), answers: [], may: true }, { id: "q2", text: t("mk_h_q_hint"), at: at(6), answers: [{ id: "a1", by: "shop", text: t("mk_h_sample"), at: at(5) }, { id: "a2", by: "buyer", text: t("hint_answer"), at: at(4) }] }] }, about: { shirt: { chart: { measures: ["chest", "length"], rows: { S: [960, 680], M: [1020, 700], L: [1080, 720] } }, fit: "small" } }, decimals: decimals(), online: S.online, me: { name: "Grace K.", username: "grace.k" }, said: { [ID["rice"]!]: [{ stars: 5, text: t("hint_answer"), answer: null, pics: SAMPLE_PICS, by: { name: "Amina B.", username: "amina.b", checked: true } }, { stars: 3, text: t("hint_yousaid"), answer: t("hint_answer") }] }, shareBps: DATA.deliveryShareBps,
    listings: [
      ...shirt,
      L("chicken", "kitchen", "p_chicken", "restaurants", 8, 1, { stars_sum: 92, reviews: 20, metres: 900, facts: { allergens: ["milk", "mustard"], hot_minutes: 45 } }), L("juice", "kitchen", "p_juice", "drinks", 2, 5, { ...(P.ahead ? { from_day: Math.floor(secs() / 86_400) + 12 } : {}), stars_sum: 13, reviews: 3, metres: 900, facts: { allergens: [] } }),
      L("rice", "corner", "p_rice", "pantry", 3, 9, { goes: [ID["oil"]!, ID["soap"]!], steps: [{ from: 10, price: unit(2.8) }, { from: 25, price: unit(2.5) }], text: t("mk_h_sample"), code: "4006381333931", unit: { qty_milli: 1000, per: "kg" }, stars_sum: 45, reviews: 10, metres: 2400, facts: { by_weight: true } }), L("rice5", "kitchen", "p_rice_plate", "restaurants", 5, 3, { metres: 900, facts: { allergens: "ask" } }),
      L("milk", "kitchen", "mk_al_milk", "pantry", 2, 6, { unit: { qty_milli: 1000, per: "l" }, stars_sum: 47, reviews: 10, metres: 900 }), L("nuts", "kitchen", "mk_al_peanut", "pantry", 7, 5, { unit: { qty_milli: 500, per: "kg" }, stars_sum: 44, reviews: 9, metres: 900 }),
      L("oil", "corner", "p_oil", "pantry", 5, 7, { unit: { qty_milli: 1000, per: "l" }, stars_sum: 33, reviews: 8, metres: 2400 }), L("soap", "corner", "p_soap", "household_supplies", 1, 12, { unit: { qty_milli: 1000, per: "piece" }, metres: 2400, in_stock: false }),
      L("headphones", "music", "sh_headphones", "electronics", 25, 60, { condition: "new", stars_sum: 42, reviews: 9, metres: 5200, ways: ["pickup", "delivery"] }), L("lesson", "music", "sh_lesson", "lessons", 15, 4, { stars_sum: 49, reviews: 10, metres: 5200, ways: ["at_business", "online"] }),
      L("book", "kitchen", "sh_book", "ebooks_and_guides", 6, 6),
      L("wine", "corner", "mk_c_alcohol", "alcohol", 9, 8, { metres: 2400, open: true, rule: { no: P.late ? "not_now" : null, age: 18, delivery: true } }), L("syrup", "corner", "mk_c_pharmacy", "pharmacy", 4, 8, { metres: 2400, open: true, rule: { delivery: false } }),
    ],
    shops: [
      shop("kitchen", "sample_shop", "mamas.kitchen", 900, { own: { rule: "fixed", fee: unit(1.5), free_from: unit(20), by: "own_rider", minutes: 35 }, show_offers: true, links: [{ id: "l1", name: "Sample blog", url: "https://blog.example/kitchen" }, { id: "l2", name: "Sample videos", url: "https://videos.example/kitchen" }] }),
      shop("corner", "hint_shop", "corner.shop", 2400, { regular_off_bps: 500, own: { rule: "distance", base: unit(1), per_km: unit(0.5), most_metres: 10_000, by: "own_rider", minutes: 60 }, show_offers: true, pays_up_to: unit(1), site: "https://corner-shop.example/" }),
      shop("music", "sh_music_shop", "sound.house", 5200, { show_offers: true }),
    ],
    mine: P.none ? [] : [{ id: "home", label: "home", line: "12 Market Street", away: { kitchen: P.far ? 90_000 : 900, corner: P.far ? 90_000 : 2400, music: P.far ? 90_000 : 5200 } }, { id: "work", label: "work", line: "Main Road 4", away: { corner: 1200 }, open: { days: [1, 2, 3, 4, 5], from: 480, to: 780 } }],   // the cloud works each distance out (services/my_addresses.py)
    adult: P.adult, offers: P.far ? [] : [{ id: "partner-1", verified: true, fee: unit(2.5), minutes: 25, stars: 47 }, { id: "partner-2", verified: true, fee: unit(2), minutes: 70, stars: null }] };
}
/** Reads an item aloud with the device's own voice; it stops with the same button or when the person goes on. */
const ALOUD: ReadAloud = new ReadAloud(() => draw()); let SAID = "";
const look = (): MkLook => ({ aloud: (id, text) => { SAID = text; return `<div class="mk-acts mk-aloud">${readAloudHtml(t, esc, ALOUD, id)}</div>${readAloudNote(t, ALOUD, id)}`; }, clock: (s) => new Intl.DateTimeFormat(W.htmlLang(), { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: C.pack().tz }).format(s * 1000), link: (href, label) => outLinkHtml({ href, label, newTab: t("ol_new_tab"), cls: "mk-link" }), t, esc, icon: (id) => icon(id), lang: W.htmlLang(), money: (n) => C.money(n), num: (n, d = 0) => new Intl.NumberFormat(W.htmlLang(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n), btn: { primary: "primary", secondary: "secondary" }, searchHint: t("p_rice"), listHint: t("mk_g_groceries"), amountHint: hintFor("amount", t, W.htmlLang()) });
/** Digits in any of the page's scripts, one decimal mark, whole minor units; null for anything else. */
function shParse(text: string): number | null {
  const plain = text.trim().replace(/\p{Nd}/gu, (d) => { let z = d.codePointAt(0)!; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && d.codePointAt(0)! - z < 9) z--; return String(d.codePointAt(0)! - z); }).replace(/[٫,]/g, ".");
  const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(plain); if (!m || (m[2]?.length ?? 0) > decimals()) return null;
  return Number(m[1]! + (m[2] ?? "").padEnd(decimals(), "0"));
}
const ready = (): boolean => !S.realUser || (C.pack().ready["paylinks"]?.ok ?? false);
const ways = () => paymentOptions(C.pack(), C.pack().sample).map((m) => ({ id: m.id, label: m.label, icon: m.icon }));
const shopId = (): string => (M.place.at === "receive" ? M.place.shop : "kitchen");
const address = (): string => { if (P.check === "courses") return CSV.address(); if (P.check === "betting") return `/${BET_SHOP.handle}/betting`; if (P.check) return P.check === "issuers" ? "/explore/issuers" : `/${world().shops.find((x) => x.id === (P.check as { shop: string }).shop)?.handle ?? ""}/check`; const w = world(), a = mkAddress(M.place, w); return P.step ? a.replace("step=receive", "step=pay") : a; };

/** A list's link: its code is made by the cloud and kept there only as a digest (services/market.py share_list). */
const shareLink = (): string => `shop.lynkomni.com/?step=list#${newId()}`;
/** Each sample shop's own return rule, as it states it before anyone pays. */
const RULES: Record<string, MkReturnRule | null> = { corner: { days: 14, who_pays: "buyer" }, music: { days: 30, who_pays: "shop" }, kitchen: null };
/** The shop's or a person's answer (the sandbox here): what the cloud would write after a moment. */
function later(run: () => void): void { window.setTimeout(() => { run(); draw(); }, 1200); }
/** The person asked for it to repeat: nothing is paid now; online it waits for the partner that holds their instruction. */
function repeats(cash: boolean): void {
  const r = mkReceive(M, world(), shopId()); if (!r.totals || !r.repeat) return;
  const one: McRegular = { id: newId(), shop: shopId(), what: r.lines.map(({ x, qty }) => `${x.name} × ${look().num(qty)}`).join(", "), every: M.often as McRegular["every"], first: mkFirstDay(world()), n: 0, total: r.totals.total, most: mkRegularMost(r.totals.total, M.mostPct), currency: cur(), state: cash ? "on" : "waiting" };
  M.regulars = [one, ...M.regulars]; if (!(M.place.at === "receive" && M.place.only)) delete M.baskets[shopId()]; M.often = ""; M.place = { at: "again" }; M.told = { level: "success", word: "mk_reg_set" };
  LOG.emit("MarketRegularChanged", { regular_id: one.id, state: one.state }, "server");
  if (!cash) later(() => { if (one.state === "waiting") one.state = S.fail ? "stopped" : "on"; });
}
/** The order service (the sandbox here; the cloud's is services/market.py, and both move an order alike) and each order's one tracker. */
const TRK = new Tracking({ ...REGISTER, kinds: REGISTER.kinds.filter((k) => k.id === "market_order") }), secs = (): number => Math.floor(Date.now() / 1000);
const CLOUD = new MarketOrders(randomBelow, (o, state, at) => {
  TRK.feedState("market_order", o.id, state, at); const p = M.past.find((x) => x.order === o.id); if (p) { p.step = o.step; p.since = o.receivedAt ?? o.placedAt ?? at; if (o.step === "received" && p.wish?.firm) p.wish = { ...p.wish, firm: { ...p.wish.firm, bill: "INV-1042" } }; }
  LOG.emit("MarketOrderMoved", { order_id: o.id, to: state }, "server");
});
const tracker = (id: string): string => { const v = TRK.view("market_order", id, "customer", secs()); return v ? trackerHtml(v, { t, esc, icon: (x) => icon(x), time: (iso) => C.clock(Date.parse(iso)), chip }) : ""; };
/** Puts a placed order among the person's own and takes it out of the basket. */
/** Sample: a gift card and store credit this person has at the shop, a reward from LynkRewards, and one printed code that is known. */
const WALLET = (): Record<string, MpShop> => ({ corner: { cards: [{ id: "g1", held: unit(4), ends: "7K2M" }], rewards: [{ id: "r1", what: t("p_soap") }, { id: "r2", what: t("mko_p_s_off"), kind: "amount", off: unit(5), basket: unit(20) }], gives: (goods) => ({ points: Math.floor(goods / unit(1)), member: false }), firms: [{ id: "b1", name: "Kilimo Foods Ltd", number: "P051234567X" }], look: (code) => (code === "7F3A90BC12DE" ? { id: "g2", held: unit(20), ends: "12DE" } : null) } });
function keepOrder(run: MoOrder, shop: string, r = mkReceive(M, world(), shop), only = M.place.at === "receive" && !!M.place.only): void {
  if (!r.lines.length) return;
  M.past = [{ order: run.id, shop, step: run.step, since: run.placedAt ?? run.at, delivery: r.totals?.delivery ?? 0, back: 0, cash: run.cash, rule: RULES[shop] ?? null, problem: null, rets: {}, revs: {}, owed: null, run, when: new Intl.DateTimeFormat(W.htmlLang(), { dateStyle: "medium" }).format(new Date()), wish: { slot: r.slot, gift: M.wish.gift ? { words: M.wish.words.trim(), wrap: M.wish.wrap } : null, note: M.wish.note.trim(), wrap: r.wrap, ...(r.cards.length ? { cards: r.cards.reduce((n, x) => n + x.amount, 0) } : {}), ...(M.pay.reward ? { reward: WALLET()[shop]?.rewards.find((x) => x.id === M.pay.reward)?.what ?? "" } : {}), firm: M.pay.company ? { name: M.pay.name.trim(), number: M.pay.number.trim(), ...(M.pay.send && M.pay.books ? { sent: WALLET()[shop]?.firms?.find((f) => f.id === M.pay.books)?.name ?? "" } : {}) } : null }, held: r.cards.map((x) => ({ id: x.id, held: [...(WALLET()[shop]?.cards ?? []), ...M.pay.found].find((y) => y.id === x.id)?.held ?? x.amount })), ...(r.code && !r.why ? { code: r.code } : {}), offers: Object.keys(r.offers), lines: r.lines.map(({ x, qty, off }) => ({ id: x.id, name: x.name, category: x.category, price: x.price, currency: x.currency, qty, ...(off ? { off } : {}) })) }, ...M.past]; if (!only) delete M.baskets[shop]; delete M.codes[shop]; M.wish = mwStart(); M.pay = { ...mpStart(), name: M.pay.name, number: M.pay.number };
}
/** The sample shop at work: it accepts, prepares and sends out, one step at a time, and takes the code once the buyer has shown it. */
function shopWorks(o: MoOrder): void {
  window.setTimeout(() => {
    const next: Partial<Record<MkStep, MkStep>> = { placed: "accepted", accepted: "ready", ...(o.way === "delivery" ? { ready: "on_the_way" } : {}) }, to = next[o.step];
    if (!to && o.step !== "ready" && o.step !== "on_the_way") return;
    if (to) CLOUD.move(o, to, "shop", secs()); else if (o.code) CLOUD.handOver(o, o.code, secs());
    if (to || o.step === "received") draw(); shopWorks(o);
  }, 3500);
}
/** An order placed now. A sample asks for a later step and then stands still; one the person placed goes on by itself. */
function ordered(cash = false, upto: MkStep | null = null): void {
  const shop = shopId(), r = mkReceive(M, world(), shop); if (!r.lines.length) return;
  const o = CLOUD.place(publicId("ORD"), r.way, cash, r.rest, secs()); P.order = o.id; P.step = null; keepOrder(o, shop); if (!cash) CLOUD.paid(o, true, secs());
  if (upto) for (const x of ["accepted", "ready", "on_the_way"] as const) { if (o.step === upto) break; CLOUD.move(o, x, "shop", secs()); }
  if (upto === "received") CLOUD.handOver(o, CLOUD.showCode(o) ?? "", secs());
  M.place = { at: "order", order: o.id }; if (!upto) { M.told = { level: "success", word: "mk_sent" }; shopWorks(o); }
}
/** From the paid step to the order itself. */
function seeOrder(): void { P.step = null; if (M.past.some((x) => x.order === P.order)) M.place = { at: "order", order: P.order }; }
/** Asks the provider (the sandbox here): the order waits, and only the provider's answer makes it paid or failed. */
function send(): void {
  const r = mkReceive(M, world(), shopId()); if (P.step !== "review" || !S.online || !r.totals) return;
  P.step = payMove("review", "waiting"); P.id = newId(); const only = M.place.at === "receive" && !!M.place.only, id = P.id, shop = shopId(), o = CLOUD.place(publicId("ORD"), r.way, false, r.rest, secs()); P.order = o.id;
  LOG.emit("CheckoutPaymentAsked", { payment_id: id, amount: r.rest, currency: cur() }, "server");
  window.setTimeout(() => {
    CLOUD.paid(o, !S.fail, secs()); if (o.paid) { keepOrder(o, shop, r, only); shopWorks(o); }          // the provider's answer counts wherever the person has gone meanwhile
    if (P.id !== id || P.step !== "waiting") { draw(); return; }
    P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now();
    LOG.emit("PaymentStatusChanged", { payment_id: id, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server");
    draw();
  }, 1200);
}
/** Each sample shop's own marks; in use services/check_trust_page.py works them out when the page is opened. */
const ktDay = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const TRUST: Record<string, Omit<KtPage, "business" | "handle">> = { kitchen: { marks: [{ what: "registry", checked: ktDay(-40), until: ktDay(325) }, { what: "insurance", checked: ktDay(-200), until: ktDay(165) }], issuer: null }, music: { marks: [{ what: "registry", checked: ktDay(-90), until: ktDay(275) }], issuer: { kind: "training_centre", since: ktDay(-60) } } };
const ISSUERS = (): KtIssuer[] => [["Hill University", "university", 300], ["Lake Exam Board", "exam_board", 210], ["Blue Bird School", "school", 120], ["Riverside Health Council", "licensing_body", 95], [world().shops.find((x) => x.id === "music")!.name, "training_centre", 60]].map(([business, kind, d]) => ({ business: String(business), kind: String(kind), since: ktDay(-Number(d)) }));
const CKS = new CkScan({ t, icon: (id) => icon(id), now: () => Math.floor(Date.now() / 1000), day: (s) => new Date(s * 1000).toISOString().slice(0, 10), online: () => S.online, lang: () => W.htmlLang(), redraw: () => draw() }, undefined, "ck:scan:", false);
const ktLook = (): KtLook => ({ t, icon: (id) => icon(id), date: (iso) => new Intl.DateTimeFormat(W.htmlLang(), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`)), prefix: "ck:", btn: { primary: "primary", secondary: "secondary" } });
/** A betting shop's public page (blueprint 86), only where the law allows: a sample shop; the operator answers each ticket check. */
const BET_SHOP = { name: "Sample Betting Shop", handle: "sample.betting", address: "Sample Street 1", hours: "08:00 – 20:00", phone: "+000 000 0000", operators: [{ name: "Sample Operator 1", licence: "SAMPLE-0001" }, { name: "Sample Operator 2", licence: "SAMPLE-0002" }] };
const BETS = new BetSelfView(bfSample(() => Math.floor(Date.now() / 1000), 100, betAdultAge(null)), { t, icon: (id) => icon(id), lang: () => W.htmlLang(), prefix: "bf:", online: () => S.online, ready: () => !S.realUser, money: (n) => C.money(n), when: (x) => C.date(x * 1000), hour: (x) => C.clock(x * 1000), days: String, chip: () => "", draw: () => draw(), classes: { primary: "primary", secondary: "secondary" } }, false);
/** Courses (LynkAcademy, every option on screen, piece 1): the list, a course's page, buying it for oneself, as a present or for a team. SANDBOX: invented sellers and a sample partner that says yes; in use the cloud and the licensed partner answer. */
const CS = { s: null as ReturnType<typeof csSample> | null, v: null as CourseShopView | null, cur: "" }, csDay = (): string => new Date().toISOString().slice(0, 10);
function csFresh(): CourseShopView {
  CS.s = csSample(csDay(), cur(), unit, () => publicId("LST")); CS.cur = cur();
  return CS.v = new CourseShopView(CS.s.L, CS.s.all, "me", { t, icon: (id) => icon(id), lang: () => W.htmlLang(), num: (n) => look().num(n), money: (n) => C.money(n), today: csDay, online: () => S.online, ready, way: () => !!TRAIL && !!wayBackTo(TRAIL), redraw: () => draw(), draw: randomBelow, aloud: (id, text) => look().aloud!(id, text), note: (type, id) => LOG.emit(type, { order_id: id }, "server"),
    learn: () => outLinkHtml({ href: "https://account.lynkomni.com/learning", label: t("cs_go_on"), cls: "primary cs-learnlink" }),
    pay: (step, v) => { const pl = { t, icon, lang: W.htmlLang() }, list = ways(); return (step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step, ...v, ways: list, way: P.way || list[0]?.id || "", online: S.online }); },
    ask: (_o, answer) => { window.setTimeout(() => answer(!S.fail), 1200); } });
}
const CSV = { get v(): CourseShopView { return CS.v && CS.cur === cur() ? CS.v : csFresh(); }, address: (): string => CSV.v.address() };
function checkBody(): string {
  if (P.check === "courses") return CSV.v.html();
  if (P.check === "betting") return BETS.shopHtml(BET_SHOP);
  const l = ktLook(), told = P.tell ? ktReportHtml(l) : "";
  if (P.check === "issuers") return told + ktIssuersHtml(l, ISSUERS(), P.find, P.kind);
  const s = world().shops.find((x) => x.id === (P.check as { shop: string }).shop)!;
  return `${told}${ckPageHtml(l, { business: s.name, handle: s.handle, ...(TRUST[s.id] ?? { marks: [], issuer: null }) }, CKS, s.avatarHtml)}<div class="kt-acts"><button type="button" class="secondary" data-act="mk:shop:${esc(s.id)}">${icon("ui-cart")}<span>${esc(s.name)}</span></button></div>`;
}
function body(): string {
  if (P.check) return checkBody();
  const w = world();
  if (P.step) {
    const r = mkReceive(M, w, shopId()), pl = { t, icon, lang: W.htmlLang() }, list = ways();
    if (!ready()) return P.notified ? noticeHtml(t, { level: "success", text: t("done") }) : noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } });
    return (P.step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step: P.step, name: r.shop?.name ?? "", handle: r.shop?.handle ?? "", what: r.lines.map((x) => `${x.x.name} × ${look().num(x.qty)}`).join(", "), amount: C.money(r.rest), ways: list, way: P.way || list[0]?.id || "", online: S.online, ...(P.at ? { when: C.clock(P.at) } : {}) })
      + (P.step === "done" ? `<div class="mk-acts"><button type="button" class="primary" data-act="mk:track">${esc(t("mk_track"))}</button></div>` : "");
  }
  return mkHtml(M, w, look()) + (M.place.at === "home" && !M.query ? `<div class="mk-acts"><button type="button" class="secondary" data-act="cs:list">${icon("ui-doc")}<span>${esc(t("cs_title"))}</span></button></div>` : "");
}
const nav = (["back", "forward"] as const).map((k) => `<button type="button" class="navb ${k === "back" ? "bk" : "fwd"}" id="${k === "back" ? "hBack" : "hFwd"}" data-hist="${k}"`);
function page(): string {
  return `<div class="urlbar">${nav[0]} aria-label="${esc(t("key_back"))}">${icon("ui-arrow-left")}</button>${nav[1]} aria-label="${esc(t("key_forward"))}">${icon("ui-arrow-left")}</button>${icon("ui-lock")}<span class="u">${esc(`shop.lynkomni.com${address()}`)}</span></div><div class="pbody"><div>${brandMark(DATA.brand.places, "web-header", S.dark, "plogo", 96)}</div>
    ${P.step ? "" : wayBackHtml({ t, name: placeName }, wayBackTo(TRAIL))}<div class="pwait" data-wait-area data-shape="cards">${body()}</div>${appShortFooter(C)}</div>`;
}
setBrandPlaceholders({ person: DATA.icons["ui-user"] ?? "", business: markFor(DATA.brand.places, "placeholder-picture", false).svg, cover: markFor(DATA.brand.places, "placeholder-cover", false).svg, edit: DATA.icons["ui-edit"] ?? "" });
type Copy = { M: MkState; P: typeof P };
const GUARD = new LeaveGuard(HISTORY_RULES, () => $("#screen"), (k) => t(k));
/** What the Back arrow names: the place kept for that address (a payment step or a check has none of its own). */
const placeName = (a: string): string => { const c = TRAIL?.copies.get(a); return !c || c.P.step ? "" : c.P.check === "courses" ? t("cs_title") : c.P.check === "betting" ? BET_SHOP.name : c.P.check === "issuers" ? t("kt_issuers") : c.P.check ? mkPlaceName({ at: "shop", id: c.P.check.shop }, c.M, world(), t) : mkPlaceName(c.M.place, c.M, world(), t); };
let TRAIL: ScreenTrail<Copy> | null = null, BAR: (() => void) | null = null, shown = "";
/** A shop's own pages carry its colour; LynkMarket itself, a payment and another shop's page never do (106.9). */
const COLOURS: Record<string, string> = { corner: "#15803D", music: "#B45309" };
function ownLook(el: HTMLElement): void {
  const p = M.place, id = P.step || P.check ? "" : p.at === "shop" || p.at === "links" ? p.id : p.at === "receive" ? p.shop : p.at === "item" ? world().listings.find((x) => x.id === p.id)?.shop ?? "" : "", body = el.querySelector<HTMLElement>(".pwait");
  if (body && id) body.style.cssText = ownLookVars(p.at === "item" ? "product_page" : "storefront", { name: "", colour: COLOURS[id] ?? null }, S.dark ? "dark" : "light");
}
function draw(): void {
  const el = $("#screen"), was = el.querySelector(".pbody")?.scrollTop ?? 0; el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = address(), out = document.getElementById("address"); if (out) out.textContent = `shop.lynkomni.com${a}`;
  if (a === shown) { const b = el.querySelector(".pbody"); if (b) b.scrollTop = was; }   // the same place keeps its scroll
  ownLook(el);
  shown = a; wireNotices(el); wireOutLinks(el, { t: () => t, icon: (id) => DATA.icons[id] ?? "", protectedNow: () => (P.step || (P.check === "courses" && CSV.v.place.at === "pay") ? "payment" : null) });
  pageWaiting(WAIT, S, el, t, draw);                                  // PLACEHOLDER UPDATE 83: the page waits well on a first open
  TRAIL?.seen(); BAR?.();
}
/** What fits the words typed so far, under the search box; the page itself is not drawn again. */
function hints(): void { const h = document.getElementById("mkHints"); if (h) h.innerHTML = mkHints(M, world(), look()); }
function act(a: string): void {
  const [k = "", ...rest] = a.split(":"), v = rest.join(":");
  if (k === "ra") { ALOUD.press(v, SAID, W.htmlLang()); return; } ALOUD.stop();
  if (a === "way:back") { TRAIL?.back(); return; }
  if (k === "notify") P.notified = true;
  if (k === "ck") {
    P.tell = v === "report" && !P.tell; const [w = "", id = ""] = v.split(":");
    if (w === "page") { P.check = { shop: id }; CKS.reset(); } else if (w === "issuers") P.check = "issuers"; else if (w === "scan") { CKS.act(v.slice(5)); }
    draw(); return;
  }
  if (k === "bf") { BETS.doAct(a); draw(); return; }
  if (P.check === "courses" && (k === "cs" || k === "pay")) { CSV.v.act(a); draw(); return; } if (a === "cs:list") { P.check = "courses"; CSV.v.go({ at: "list" }); draw(); return; }
  if (k === "mk") P.check = null;
  if (k === "mk" && /^pic:(fit|shrink|trim)$/.test(v)) { if (LAST) pfFix("review_photo", v.slice(4), LAST, prints(), chosen); return; }
  if (k === "mk" && v === "pic:ask") { if (LAST) { M.care.pics = [...M.care.pics, { id: newId(), src: LAST.src, state: "held", print: LAST.print, name: LAST.name }]; M.care.why = null; LAST = null; } draw(); return; }
  if (k === "mk") {
    if (v === "age") { setTimeout(() => { P.adult = 18; draw(); }, 1200); return; }                     // the sample partner says yes; in use My checks asks a licensed partner
    if (v === "track") seeOrder();
    else { const asked = mkAct(M, world(), v, look()); if (asked === "pay" && mkReceive(M, world(), shopId()).repeat) { if (ready()) repeats(false); else P.step = "review"; }
    else if (asked === "pay") { P.step = "review"; P.at = 0; } if (asked === "share") { const l = M.lists.find((x) => x.id === v.slice(6)); if (l) l.share = shareLink(); } if (asked === "send") {
      const p = M.place.at === "order" ? M.past.find((x) => x.order === (M.place as { order: string }).order) : undefined; for (const k of ["report", "review"]) clearDraft(`market:${k}:${p?.order ?? ""}`); LOG.emit("MarketProblemReported", { order_id: p?.order ?? "" }, "server");
      const mine = Object.values(p?.said ?? {}).flatMap((x) => x.pics ?? []).filter((x) => x.state === "queued");
      for (const x of mine) LOG.emit("MarketReviewPictureAdded", { picture_id: x.id }, "server");
      if (mine.length) later(() => { for (const x of mine) x.state = S.fail ? "held" : "confirmed"; });      // the cloud's own scan answers
      if (p?.problem?.step === "open") later(() => { if (p.problem?.step === "open") p.problem = { ...p.problem, step: "offered", offer: { outcome: "refund", amount: Math.floor((p.lines[0]?.price ?? 0) / 2) } }; });
    }
    if (asked === "code" || asked === "cancel") {
      const o = M.place.at === "order" ? CLOUD.all.get(M.place.order) : undefined; if (o && S.online) { if (asked === "code") { CLOUD.showCode(o); eyeOpen(`mk-${o.id}`); } else { CLOUD.move(o, "cancelled", "buyer", secs()); if (CLOUD.refund(o)) later(() => CLOUD.refunded(o, !S.fail)); } }
    }
    if (asked === "yes" || asked === "no" || asked === "gotback") {
      const p = M.past.find((x) => M.place.at === "order" && x.order === M.place.order);
      if (p && asked === "gotback" && p.owed) p.owed.done = true;
      if (p?.problem?.step === "offered" && asked === "no") p.problem.step = "with_support";
      if (p?.problem?.step === "offered" && asked === "yes") { const a = p.problem.offer?.amount ?? 0; p.problem.step = "settled"; p.given = mkSpreadBack(MC_LINES(p), p.problem.picked ?? p.lines.map((l) => l.id), a, p.given); p.back += a; if (a) { p.owed = { amount: a, done: false }; if (!p.cash) later(() => { if (p.owed && !S.fail) p.owed.done = true; }); } }
    }
    if (asked === "cash" && mkReceive(M, world(), shopId()).repeat) repeats(true);
    else if (asked === "receiver") { const p = M.past.find((x) => M.place.at === "order" && x.order === M.place.order); if (p) p.wish = { ...p.wish, link: `https://shop.lynkomni.com/track/shared#${newId()}` }; }
    else if (asked === "cash") ordered(true); else if (asked === "pay" && !mkReceive(M, world(), shopId()).rest) ordered(); }
  }
  if (k === "pay") { if (v === "send") send(); if (v === "again") P.step = payMove("failed", "review"); if (v === "close") { if (P.step === "done") seeOrder(); else P.step = null; } }
  draw();
}
/** While someone types a name only the list changes, so the box keeps what is typed. */
function ktList(): void { const box = document.createElement("div"); box.innerHTML = checkBody(); const now = document.querySelector("#screen .kt-list, #screen .kt > p.kt-card"), next = box.querySelector(".kt-list, .kt > p.kt-card"); if (now && next) now.replaceWith(next); }
function load(k: Sample): void {
  Object.assign(M, mkStart()); Object.assign(P, { step: null, way: "", id: "", at: 0, order: "", notified: false, far: k === "too_far", none: k === "receive_no_address", check: null, find: "", kind: "", tell: false, late: false, adult: null }); CKS.reset();
  const go = (p: MkPlace): void => { M.place = p; }, put = (...ids: string[]): void => ids.forEach((i) => mkAct(M, world(), `add:${ID[i]}`));
  if (k === "search") M.query = t("p_rice").split(" ")[0] ?? "";
  if (k === "search_hints") M.query = [...t("p_rice")].slice(0, 2).join("");
  if (k === "nothing_found") M.query = "zzzz";
  if (k === "category") go({ at: "category", id: "pantry" });
  if (k === "item" || k === "out_of_stock") go({ at: "item", id: ID[k === "item" ? "rice" : "soap"]! });
  if (k === "shop") go({ at: "shop", id: "kitchen" });
  if (k === "links") go({ at: "links", id: "kitchen" });
  if ((CS_STATES as readonly string[]).includes(k)) { P.check = "courses"; const V = csFresh(); csState(V, CS.s!, k, csDay()); }
  if (k.startsWith("betting")) { P.check = "betting"; BETS.typed = ""; BETS.got = null; BETS.bad = ""; if (k === "betting_answer") { BETS.typed = "SAMPLEWIN1"; BETS.doAct("bf:check"); } }
  if (k.startsWith("check")) { P.check = k === "check_issuers" || k === "check_no_issuer" ? "issuers" : { shop: k === "check_empty" ? "corner" : k === "check_issuer" ? "music" : "kitchen" }; if (k === "check_no_issuer") P.find = "zzzz"; if (k === "check_answer") CKS.act("try:real"); if (k === "check_name") CKS.act("try:name"); if (k === "check_bad") CKS.act("try:recalled"); if (k === "check_tell") P.tell = true; }
  if (k === "compare") { M.compare = [ID["rice"]!, ID["oil"]!, ID["headphones"]!]; go({ at: "compare" }); }
  if (k === "compare_full") { M.compare = [ID["rice"]!, ID["oil"]!, ID["headphones"]!, ID["chicken"]!]; mkAct(M, world(), `compare:${ID["book"]}`); }
  P.ahead = k.startsWith("ahead") && k !== "ahead_here"; P.noDeals = k === "offers_none"; if (k.startsWith("offers")) go({ at: "offers" });
  if (k === "item_offer" || k === "item_steps") go({ at: "item", id: ID[k === "item_offer" ? "headphones" : "rice"]! });
  P.abroad = k === "receive_abroad" ? "yes" : k === "receive_abroad_no" ? "no" : "";
  P.away = k === "receive_away" || k === "shop_away"; if (k === "shop_away") go({ at: "shop", id: "kitchen" });
  if (["item_questions", "item_ask", "item_reviews", "item_reviews_none"].includes(k)) {
    go({ at: "item", id: ID["rice"]! }); if (k === "item_ask") mkAct(M, world(), "v_ask"); if (k === "item_questions") mkAct(M, world(), "v_open:q1"); if (k === "item_reviews") mkInput(M, "v_sort", "lowest", shParse); if (k === "item_reviews_none") { mkAct(M, world(), "v_star:3"); mkAct(M, world(), "v_pics"); }
  }
  if (k === "basket_offer") { put("oil", "oil", "oil", "chicken", "juice"); go({ at: "basket" }); }
  if (k.startsWith("receive_code")) { put("rice", "rice"); mkAct(M, world(), "receive:corner"); M.codeText = k === "receive_code" ? "SPRING-10" : k === "receive_code_over" ? "AUTUMN" : "SPRING11"; mkAct(M, world(), "usecode:corner"); }
  if (k.startsWith("item_size")) go({ at: "item", id: ID[k === "item_size_out" ? "mw" : "mb"]! });
  if (k === "medicine" || k === "adults") go({ at: "item", id: ID[k === "adults" ? "wine" : "syrup"]! });
  if (k.startsWith("adults_") || k === "medicine_many") { put(...(k === "medicine_many" ? ["syrup", "syrup", "syrup", "syrup"] : ["wine"])); P.late = k === "adults_late"; if (k === "adults_ok") P.adult = 18; go({ at: "receive", shop: "corner" }); }
  if (k === "basket") { put("chicken", "chicken", "rice"); go({ at: "basket" }); }
  if (k === "basket_later") { put("rice", "oil", "oil"); go({ at: "basket" }); mkAct(M, world(), `later:${ID["oil"]}`); }
  if (k === "buy_now" || k === "item_goes") { go({ at: "item", id: ID["rice"]! }); if (k === "buy_now") { put("oil"); mkAct(M, world(), `now:${ID["rice"]}`); } }
  if (k.startsWith("ahead")) { go({ at: "item", id: ID[k === "ahead_here" ? "oil" : "juice"]! }); if (k === "ahead_ordered") mkAct(M, world(), `a_do:${ID["juice"]}`); if (k === "ahead_here") M.ahead = { [ID["oil"]!]: { qty: 1, price: unit(4), until: Math.floor(secs() / 86_400) + 3 } }; }
  if (k === "basket_empty") go({ at: "basket" });
  if (k === "basket_split") { put("headphones", "lesson"); go({ at: "basket" }); }
  const first = (n = 0): void => { const f = mwSlots(wishes()[shopId()])[n]; if (f) M.wish.slot = `${f[0]}:${f[1]}`; };
  if (k === "receive_away") { put("chicken"); mkAct(M, world(), "receive:kitchen"); return; }
  if (k.startsWith("run_change") || k === "run_kept" || k === "run_receiver") {
    put("rice", "rice", "oil"); mkAct(M, world(), "receive:corner"); M.way = "delivery"; first(2); Object.assign(M.wish, { gift: true, words: t("mko_w_words_eg"), wrap: true, note: t("mko_w_note_eg") }); ordered(false, "placed"); const id = P.order; M.told = null;
    if (k === "run_receiver") M.past[0]!.wish!.link = `https://shop.lynkomni.com/track/shared#${newId()}`;
    if (k.startsWith("run_change")) { mkAct(M, world(), `change:${id}`); if (k === "run_change_less") mkAct(M, world(), `c_less:${ID["rice"]}`); if (k === "run_change_none") for (const i of ["rice", "rice", "oil"]) mkAct(M, world(), `c_less:${ID[i]}`); } return;
  }
  if (P.abroad) { put("sb", "headphones"); go({ at: "receive", shop: "music" }); return; }
  if (k.startsWith("receive") || k === "too_far" || k.startsWith("pay_")) { put("rice", "oil"); go({ at: "receive", shop: "corner" }); if (k !== "receive") M.way = "delivery"; if (k === "receive_hours") M.to = "work"; if (k === "receive_time") first(3); if (k === "receive_gift") Object.assign(M.wish, { gift: true, wrap: true, words: t("mko_w_words_eg") });
    if (k.startsWith("receive_card")) { mkAct(M, world(), "p_card:g1"); if (k !== "receive_cards") { M.pay.typed = k === "receive_card_wrong" ? "1111-2222-3333" : "7F3A-90BC-12DE"; mkAct(M, world(), "p_use"); } } if (k === "receive_expense") Object.assign(M.pay, { company: true, books: "b1", name: "Kilimo Foods Ltd", number: "P051234567X" }); if (k === "receive_company") Object.assign(M.pay, { company: true, number: "P-", tried: true }); }
  if (k === "bill_company") { put("rice", "oil"); go({ at: "receive", shop: "corner" }); M.way = "delivery"; Object.assign(M.pay, { company: true, books: "b1", send: true, name: "Kilimo Foods Ltd", number: "P051234567X", reward: "r1" }); mkAct(M, world(), "p_card:g1"); ordered(false, "received"); }
  if (k.startsWith("pay_")) { P.step = k.slice(4) as PayStep; if (k === "pay_done") P.at = Date.now(); }
  if (k.startsWith("saved")) {
    if (k === "saved_two") { M.newList = t("mk_g_groceries"); mkAct(M, world(), "newlist"); mkAct(M, world(), `keep:l1~${ID["oil"]}`); }
    if (k !== "saved_empty") { for (const i of ["rice", "soap", "headphones"]) mkAct(M, world(), `keep:first~${ID[i]}`); M.lists[0]!.items[0]!.price = unit(4); mkAct(M, world(), `tell:back_in_stock~${ID["soap"]}`); }   // saved when it cost more
    if (k === "saved_shared") M.lists[0]!.share = shareLink();
    go({ at: "saved", list: k === "saved_two" ? "l1" : "first" });
  }
  if (k.startsWith("look")) {
    go({ at: "look" }); const none = { src: SAMPLE_PICS[1]!.src, code: null, link: null, look: null };
    if (k === "look_code") M.look = { ...none, src: ITEM_PICS["rice"]!, code: "04006381333931" };
    if (k === "look_alike") points(ITEM_PICS["headphones"]!, 0.85, (d) => { if (M.place.at === "look") { M.look = mlOf(d, ITEM_PICS["headphones"]!); draw(); } });
    if (k === "look_none") M.look = none;
    if (k === "look_bad") M.lookBad = true;
  }
  if (k.startsWith("ask")) {
    const typed: Record<string, string> = { ask_found: `${t("p_rice")} 10`, ask_each: `${t("p_oil")}, ${t("p_soap")}, ${t("sh_headphones")}`, ask_over: `${t("sh_headphones")} 2`, ask_lost: "zzzz" }, h = M.help;
    if (["ask_again", "ask_put", "ask_report"].includes(k)) { put("rice", "oil"); go({ at: "receive", shop: "corner" }); ordered(false, "received"); }
    go({ at: "ask" }); if (typed[k]) { h.text = typed[k]!; mkAct(M, world(), "h_ask"); }
    if (k === "ask_again" || k === "ask_put") mkAct(M, world(), "h_again"); if (k === "ask_put") mkAct(M, world(), `h_yes:${M.past[0]!.order}`);
    if (k === "ask_item" || k === "ask_silent") { const id = ID["rice"]!; go({ at: "item", id }); mkInput(M, `h_q:${id}`, k === "ask_item" ? t("mk_h_sample") : "zzzz", shParse); mkAct(M, world(), `h_item:${id}`); }
    if (k === "ask_report") { go({ at: "report", order: M.past[0]!.order }); M.care.text = `${t("p_oil")} ${t("mk_k_damaged")}`; mkAct(M, world(), "h_fill", look()); }
  }
  if (k === "topic") go({ at: "topic", id: "family_meal" });
  if (k === "guide") { go({ at: "category", id: "pantry" }); mkAct(M, world(), "g_band:pantry~"); }
  if (k === "list_together") { M.guests = [{ id: "g1", name: t("mk_g_groceries"), items: ["rice", "oil", "soap"].map((i) => ID[i]!), adds: true, got: [ID["oil"]!], mine: [ID["soap"]!] }]; go({ at: "list", name: t("mk_g_groceries"), items: [], code: "g1" }); }
  if (k === "list_opened") go({ at: "list", name: t("mk_g_groceries"), items: ["rice", "oil", "soap"].map((i) => ID[i]!) });   // the page of a list's link, as its reader sees it
  if (k.startsWith("again")) {
    if (k === "again") { put("rice", "oil", "soap"); go({ at: "receive", shop: "corner" }); ordered(false, "received"); const p = M.past[0]!; p.lines[0]!.price = unit(4); const x = world().listings.find((y) => y.id === ID["soap"])!; p.lines.push({ id: x.id, name: x.name, category: x.category, price: x.price, currency: x.currency, qty: 2 }); }
    go({ at: "again" });
  }
  if (/^(order_|order$|report|return|review)/.test(k)) {
    put("rice", "oil", "oil"); go({ at: "receive", shop: "corner" }); M.way = "delivery"; ordered(k === "order_cash_back", "received"); const p = M.past[0]!;
    if (k === "order_offer") p.problem = { kind: "damaged", step: "offered", offer: { outcome: "refund", amount: unit(2) }, outcome: "" };
    if (k === "order_support") { p.problem = { kind: "damaged", step: "with_support", offer: null, outcome: "" }; p.rets[ID["rice"]!] = "accepted"; p.revs[ID["oil"]!] = 4; }
    if (k === "order_cash_back") { p.problem = { kind: "damaged", step: "settled", offer: null, outcome: "refund" }; p.owed = { amount: unit(5), done: false }; }
    go({ at: k.startsWith("report") ? "report" : k === "return_item" ? "return" : k.startsWith("review") ? "review" : "order", order: p.order });
    if (k === "report") Object.assign(M.care, { kind: "damaged", picked: [ID["oil"]!] });
    if (k === "report_missing") M.care.tried = true;
    if (k === "return_item") M.care.picked = [ID["oil"]!];
    if (k === "return_exchange" || k === "return_swapped") { const x = world().listings.find((y) => y.id === ID["lb"])!; p.rule = RULES["music"]!; p.lines = [{ id: x.id, name: x.name, category: x.category, price: x.price, currency: x.currency, qty: 1 }]; Object.assign(M.care, { picked: [x.id], swap: ID["mb"]! }); go({ at: "return", order: p.order }); if (k === "return_swapped") mkAct(M, world(), "send:return"); }
    if (k === "review_contact") Object.assign(M.care, { picked: [ID["rice"]!], stars: 4, text: "0123456789", tried: true });
  }
  if (k === "review_pictures") Object.assign(M.care, { picked: [ID["rice"]!], stars: 4, pics: SAMPLE_PICS.map((x, i) => ({ ...x, state: i ? "held" : "queued" })) });
  if (k === "review_refused") Object.assign(M.care, { picked: [ID["rice"]!], stars: 4, why: { src: SAMPLE_PICS[0]!.src, problems: [{ reason: "wrong_shape", have: [1200, 900] }, { reason: "text", boxes: [[30, 60, 60, 30]], size: [120, 120] }] } });
  if (k === "picture") go({ at: "picture", item: ID["rice"]!, pic: "sample-1" });
  if (k === "repeat" || k.startsWith("regular")) {
    put("rice", "oil"); go({ at: "receive", shop: "corner" }); M.way = "delivery"; M.often = "week";
    if (k !== "repeat") { repeats(true); if (k === "regular_waiting") M.regulars[0]!.state = "waiting"; }
  }
  if (k === "ordered" || k.startsWith("run_")) {
    put("rice"); go({ at: "receive", shop: "corner" }); M.way = "delivery"; ordered(k === "run_cash", k === "ordered" ? "placed" : k === "run_accepted" || k === "run_failed" ? "accepted" : "on_the_way"); const o = CLOUD.all.get(P.order)!;
    if (k === "run_lines") M.past[0]!.carry = [{ by: "carrier", line: "late" }, { by: "buyer", line: "wait" }, { by: "carrier", line: "here" }]; if (k === "run_code") CLOUD.showCode(o); if (k === "run_failed") CLOUD.move(o, "failed", "shop", secs());
  }
  if (k !== "compare_full") M.told = null;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "fail", "real", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), SAMPLES, (k) => { load(k as Sample); draw(); if (k === "search_hints") hints(); if (k === "list_opened") { if (TRAIL) wayArrive(TRAIL, mkAbove(M.place, world()).map((place) => ({ address: mkAddress(place, world()), copy: structuredClone({ M: { ...M, place }, P }) }))); draw(); } });   // opened from a link: the path is built behind it
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  load("home"); panel(); draw();
  TRAIL = new ScreenTrail<Copy>(HISTORY_RULES, {
    address, snapshot: () => { P.course = P.check === "courses" ? CSV.v.place : null; return structuredClone({ M, P }); }, restore: (c) => { const { baskets, later, ahead, compare, lists, alerts, past, regulars, reported } = M; Object.assign(M, c.M, { baskets, later, ahead, compare, lists, alerts, past, regulars, reported, told: null }); Object.assign(P, c.P); if (P.check === "courses" && c.P.course) CSV.v.go(c.P.course as Parameters<CourseShopView["go"]>[0]); draw(); },   // Back changes the place, never what is in a basket: a sent order is never offered twice
    view: () => ({ scroll: document.querySelector("#screen .pbody")?.scrollTop ?? 0 }), putView: (v) => { const b = document.querySelector("#screen .pbody"); if (b) b.scrollTop = typeof v["scroll"] === "number" ? v["scroll"] : 0; },
    flowOf: (a) => (/step=(receive|pay)$/.test(a) ? "payment" : null),
    leaving: () => ({ screen: P.step && payLeaveAsks(P.step) ? "payment" : null, dirty: false }), ask: (q) => GUARD.ask(q, address()),   // a payment asks before it is left
  }, { device: "phone", keys: true });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  draw(); wireSystemBack($("#screen"), () => TRAIL?.back());
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled") && b.tagName !== "INPUT") act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => {
    if ((e.target as HTMLElement).dataset["file"] === "mk:look") { const i = e.target as HTMLInputElement, f = i.files?.[0]; if (f) mlFile(f, (r) => { if (M.place.at !== "look") return; M.look = r; M.lookBad = !r; draw(); }); i.value = ""; return; }
    if ((e.target as HTMLElement).dataset["file"] === "mk:pic") { const i = e.target as HTMLInputElement, f = i.files?.[0]; if (f) pfRead("review_photo", f, f.name, prints(), chosen); i.value = ""; return; }
    const el = e.target as HTMLInputElement, a = el.dataset["act"] ?? "", f = el.dataset["in"] ?? "";
    if (a.startsWith("toggle:payway:")) { P.way = a.slice(14); draw(); } else if (a.startsWith("cs:")) act(a); else if (a.startsWith("toggle:")) act(a.slice(7));
    else if (f.startsWith("cs:") && el.tagName === "SELECT") { if (CSV.v.input(f.slice(3), el.value)) draw(); }
    else if (f === "ck:kind") { P.kind = el.value; draw(); }
    else if (f.startsWith("mk:") && el.tagName === "SELECT" && mkInput(M, f.slice(3), el.value, shParse, world())) draw();
  });
  $("#screen").addEventListener("input", (e) => { const el = e.target as HTMLInputElement, f = el.dataset["in"] ?? ""; if (f.startsWith("cs:") && el.tagName !== "SELECT") CSV.v.input(f.slice(3), el.value); if (f.startsWith("ck:scan:")) CKS.input(f.slice(8), el.value); if (f.startsWith("bf:")) BETS.input(f, el.value); if (f === "ck:find") { P.find = el.value; ktList(); } if (f.startsWith("mk:") && el.tagName !== "SELECT") mkInput(M, f.slice(3), el.value, shParse, world()); if (f === "mk:query") hints(); });   // typing never redraws: nothing typed is lost
  $("#screen").addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter" && (e.target as HTMLElement).tagName !== "TEXTAREA" && ["mk:query", "mk:price"].includes((e.target as HTMLElement).dataset["in"] ?? "")) act("mk:search"); });
  $("#screen").addEventListener("keydown", (e) => { const f = (e.target as HTMLElement).dataset["in"] ?? "", to = ({ "cs:query": "cs:find", "cs:gift": "cs:usecode", "cs:typed": "cs:code" } as Record<string, string>)[f]; if ((e as KeyboardEvent).key !== "Enter" || !to) return; e.preventDefault(); act(to); });
  $("#screen").addEventListener("keydown", (e) => { const f = (e.target as HTMLElement).dataset["in"] ?? ""; if ((e as KeyboardEvent).key !== "Enter" || !/^mk:h_(text$|q:)/.test(f)) return; e.preventDefault(); act(f === "mk:h_text" ? "mk:h_ask" : f.replace("mk:h_q:", "mk:h_item:")); });   // Enter asks; it never adds a line
  $("#panel").addEventListener("change", (e) => { panelChange(e.target as HTMLSelectElement, S, DATA) && panel(); draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
