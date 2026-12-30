/** The shop page (MARKETPLACE UPDATE, blueprint 104; section 7): LynkMarket and a shop as a buyer sees them, with no account needed
 *  to look (shop.lynkomni.com). The pages are ts/src/marketview.ts on the rules of ts/src/market.ts; the payment is the one shared pay
 *  focus frame (ts/src/personframe.ts payHtml) and counts only on the provider's answer, which the cloud writes; the sandbox
 *  provider here answers after a moment. An order gets its tracking code only from LynkOmni. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, pageWaiting, panelChange, panelHtml, publicId, randomBelow, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark, markFor } from "../../../ts/src/brand.js";
import { avatarHtml, setBrandPlaceholders } from "../../../ts/src/avatar.js";
import { mkAbove, mkFirstDay, mkAct, mkAddress, mkHtml, mkInput, mkPlaceName, mkReceive, mkStart, mkTogether } from "../../../ts/src/marketview.js";
import type { MkJoint, MkSaved, MkLook, MkPlace, MkShopInfo, MkState, MkWorld } from "../../../ts/src/marketview.js";
import { pfFix, pfRead } from "../../../ts/src/picturefile.js";
import type { PfRead } from "../../../ts/src/picturefile.js";
import { tokens } from "../../../ts/src/tokens.js";
import { MARKET } from "../../../ts/src/market.generated.js";
import { svPrice, svPercent } from "../../../ts/src/saver.js";
import { SAVER_AREAS, SAVER_MARKET_GOODS } from "../../../ts/src/savertool.generated.js";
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
import { betAdultAge } from "../../../ts/src/betting.js";
import { ckPageHtml, ktIssuersHtml, ktReportHtml } from "../../../ts/src/checkpage.js";
import type { KtLook } from "../../../ts/src/checkpage.js";
import { CkScan } from "../../../ts/src/scanview.js";
import type { KtIssuer, KtPage } from "../../../ts/src/checktrustlive.js";
import { GC_SIGN, GuestChat } from "../../../ts/src/guestchat.js";
import { cvDays, cvFind } from "../../../ts/src/chatvisit.js";
import { chatBytes, chatFileHtml } from "../../../ts/src/chatfiles.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import { countryNamer, phoneFieldHtml, wireFields } from "../../../ts/src/fields.js";
import type { FieldCtx } from "../../../ts/src/fields.js";
import { setChatPictures } from "../../../ts/src/chatview.js";
import type { ChatMsg } from "../../../ts/src/chatview.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build & { deliveryShareBps: number; slugs: Record<string, Record<string, string>> };
const SAMPLES = ["home", "check", "check_answer", "check_name", "check_bad", "check_empty", "check_issuer", "check_issuers", "check_no_issuer", "check_tell", "betting", "betting_answer", "chat_asks", "chat_open", "chat_closed", "search", "nothing_found", "category", "item", "out_of_stock", "shop", "compare", "compare_full", "basket", "basket_empty", "basket_split", "basket_saver", "basket_together", "together", "together_pay", "together_sent", "receive_saver", "receive", "receive_delivery", "receive_no_address", "too_far", "pay_review", "pay_waiting", "pay_done", "pay_failed", "ordered", "run_accepted", "run_way", "run_code", "run_cash", "run_failed", "saved", "saved_empty", "saved_two", "saved_shared", "list_opened", "again", "again_empty", "ask", "ask_found", "ask_each", "ask_over", "ask_lost", "ask_again", "ask_put", "ask_item", "ask_silent", "ask_report", "look", "look_code", "look_alike", "look_none", "look_bad", "order", "order_offer", "order_support", "order_cash_back", "report", "report_missing", "return_item", "review", "review_contact", "review_pictures", "review_refused", "picture", "repeat", "regular", "regular_waiting"] as const;
type Sample = (typeof SAMPLES)[number];
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0 };
const M: MkState = mkStart();
/** `check`: LynkCheck's public pages (blueprint 117.8), a shop's check page or the list of checked issuers; null is the market. */
const P = { step: null as PayStep | null, way: "", id: "", at: 0, order: "", notified: false, far: false, none: false, check: null as null | "issuers" | "betting" | { shop: string }, chat: "", find: "", kind: "", tell: false, sum: null as { name: string; what: string; total: number } | null };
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

const IDS = ["chicken", "juice", "rice", "rice5", "oil", "soap", "headphones", "lesson", "book"].map((k) => [k, publicId("LST")] as const);
const ID = Object.fromEntries(IDS) as Record<string, string>;
/** Drawn sample pictures for the review screens: the person's own come from their device. */
const samplePic = (id: string, back: string, front: string): { id: string; src: string; state: "confirmed" } => ({ id, state: "confirmed", src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${back}"/><path d="M36 44h48l8 56a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8z" fill="${front}"/><path d="M40 44c0-20 40-20 40 0" fill="none" stroke="${front}" stroke-width="6"/></svg>`)}` });
const SAMPLE_PICS = [samplePic("sample-1", tokens.light["accent-essential"], tokens.light["brand-primary"]), samplePic("sample-2", tokens.light["accent-booking"], tokens.light["brand-ink"])];
/** Drawn sample pictures of a few items, as a shop would show them, and what they look like (worked out here, as the cloud does for real ones). */
const itemPic = (shape: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120"><rect width="120" height="120" fill="white"/>${shape}</svg>`)}`;
const TL = tokens.light, ITEM_PICS: Record<string, string> = {
  rice: itemPic(`<path d="M34 20h52l8 84a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8z" fill="${TL["accent-essential"]}"/><rect x="38" y="48" width="44" height="28" fill="white"/>`),
  oil: itemPic(`<path d="M52 10h16v18l10 14v64a8 8 0 0 1-8 8H50a8 8 0 0 1-8-8V42l10-14z" fill="${TL["brand-primary"]}"/>`),
  headphones: itemPic(`<path d="M22 78V62a38 38 0 0 1 76 0v16" fill="none" stroke="${TL["text-primary"]}" stroke-width="9"/><rect x="14" y="70" width="22" height="36" rx="9" fill="${TL["brand-ink"]}"/><rect x="84" y="70" width="22" height="36" rx="9" fill="${TL["brand-ink"]}"/>`),
};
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
/** The sample shop's own rule, answered as the cloud would (services/saver_tool.py): the steps every new rule starts with. */
function saverOf(shop: string, lines: readonly { id: string; price: number }[]): MkSaved | null {
  if (shop !== "kitchen") return null;
  const p = svPrice(lines.map((l) => ({ ...l, counts: !SAVER_MARKET_GOODS[world().listings.find((x) => x.id === l.id)?.category ?? ""] })), SAVER_AREAS["market.basket"]!.steps);
  return { count: p.count, saved: p.saved, percent: svPercent(p), next: p.next, off: lines.map((l, i) => l.price - p.lines[i]!) };
}
/** The two sample food shops' joint offer (services/saver_joint.py): only when it takes off more than their own discounts do. */
function jointOf(all: Readonly<Record<string, readonly { id: string; price: number }[]>>): MkJoint | null {
  const shops = ["kitchen", "corner"], lines = shops.flatMap((m) => (all[m] ?? []).map((l) => ({ ...l, m }))); if (shops.some((m) => !all[m]?.length)) return null;
  const p = svPrice(lines.map((l) => ({ id: l.id, price: l.price, counts: !SAVER_MARKET_GOODS[world().listings.find((x) => x.id === l.id)?.category ?? ""] })), SAVER_AREAS["market.basket"]!.steps);
  if (p.saved <= shops.reduce((n, m) => n + (saverOf(m, all[m]!)?.saved ?? 0), 0)) return null;
  return { count: p.count, saved: p.saved, percent: svPercent(p), off: Object.fromEntries(shops.map((m) => [m, lines.flatMap((l, i) => (l.m === m ? [l.price - p.lines[i]!] : []))])) };
}
function world(): MkWorld {
  const now = Math.floor(Date.now() / 1000), at = (n: number): number => now - n * 86_400;
  const L = (k: string, shop: string, name: string, category: string, price: number, n: number, more: Partial<MkListing> = {}): MkListing => ({ id: ID[k]!, shop, name: t("pn_sample", { what: t(name) }), category, price: unit(price), currency: cur(), live: true, in_stock: true, listed: at(n), slug: DATA.slugs[S.lang]?.[name] ?? "", ...(ITEM_PICS[k] ? { pic: ITEM_PICS[k] } : {}), ...(ITEM_LOOKS[k] ? { looks: [ITEM_LOOKS[k]] } : {}), ...more });
  const shop = (id: string, word: string, handle: string, metres: number, more: Partial<MkShopInfo>): MkShopInfo => ({ id, name: t(word), handle, returns: RULES[id] ?? null, metres: P.far ? 90_000 : metres, avatarHtml: avatarHtml({ name: t(word), shape: "square", size: "m" }), ...more });
  return { currency: cur(), tracker, saver: saverOf, joint: jointOf, decimals: decimals(), online: S.online, me: { name: "Grace K.", username: "grace.k" }, said: { [ID["rice"]!]: [{ stars: 5, text: t("hint_answer"), answer: null, pics: SAMPLE_PICS, by: { name: "Amina B.", username: "amina.b", checked: true } }, { stars: 3, text: t("hint_yousaid"), answer: t("hint_answer") }] }, shareBps: DATA.deliveryShareBps,
    listings: [
      L("chicken", "kitchen", "p_chicken", "restaurants", 8, 1, { stars_sum: 92, reviews: 20, metres: 900 }), L("juice", "kitchen", "p_juice", "drinks", 2, 5, { stars_sum: 13, reviews: 3, metres: 900 }),
      L("rice", "corner", "p_rice", "pantry", 3, 9, { text: t("mk_h_sample"), code: "4006381333931", unit: { qty_milli: 1000, per: "kg" }, stars_sum: 45, reviews: 10, metres: 2400 }), L("rice5", "kitchen", "p_rice_plate", "restaurants", 5, 3, { metres: 900 }),
      L("oil", "corner", "p_oil", "pantry", 5, 7, { unit: { qty_milli: 1000, per: "l" }, stars_sum: 33, reviews: 8, metres: 2400 }), L("soap", "corner", "p_soap", "household_supplies", 1, 12, { unit: { qty_milli: 1000, per: "piece" }, metres: 2400, in_stock: false }),
      L("headphones", "music", "sh_headphones", "electronics", 25, 2, { condition: "new", stars_sum: 42, reviews: 9, metres: 5200, ways: ["pickup", "delivery"] }), L("lesson", "music", "sh_lesson", "lessons", 15, 4, { stars_sum: 49, reviews: 10, metres: 5200, ways: ["at_business", "online"] }),
      L("book", "kitchen", "sh_book", "ebooks_and_guides", 6, 6),
    ],
    shops: [
      shop("kitchen", "sample_shop", "mamas.kitchen", 900, { own: { rule: "fixed", fee: unit(1.5), free_from: unit(20), by: "own_rider", minutes: 35 }, show_offers: true }),
      shop("corner", "hint_shop", "corner.shop", 2400, { regular_off_bps: 500, own: { rule: "distance", base: unit(1), per_km: unit(0.5), most_metres: 10_000, by: "own_rider", minutes: 60 }, show_offers: true, pays_up_to: unit(1), site: "https://corner-shop.example/" }),
      shop("music", "sh_music_shop", "sound.house", 5200, { show_offers: true }),
    ],
    mine: P.none ? [] : [{ id: "home", label: "home", line: "12 Market Street", away: { kitchen: P.far ? 90_000 : 900, corner: P.far ? 90_000 : 2400, music: P.far ? 90_000 : 5200 } }, { id: "work", label: "work", line: "Main Road 4", away: {} }],   // the cloud works each distance out (services/my_addresses.py)
    offers: P.far ? [] : [{ id: "partner-1", verified: true, fee: unit(2.5), minutes: 25, stars: 47 }, { id: "partner-2", verified: true, fee: unit(2), minutes: 70, stars: null }] };
}
/** The chat with a shop, with no account (ts/src/guestchat.ts). One sample shop asks for a name and a yes to its privacy note; one is closed now. The cloud answers each message after a moment. */
setChatPictures(DATA.brand.identity);
/** The one phone field (ts/src/fields.ts): what is typed is kept here, so nothing is lost when a message arrives. */
const TEL = { country: "", digits: "" };
let FCTX: { key: string; ctx: FieldCtx } | null = null;
function fieldCtx(): FieldCtx {
  const key = `${W.htmlLang()}|${S.lang}`; if (FCTX?.key === key) return FCTX.ctx; const packs = DATA.packs as unknown as FieldCtx["packs"];
  const ctx: FieldCtx = { t, lang: W.htmlLang(), packs, packOrder: DATA.packOrder, countryName: countryNamer(W.htmlLang(), packs, t("sample_country")), onPhone: (_id, v) => { TEL.country = v.country; TEL.digits = v.digits; if (P.chat) talk(P.chat).c.typed("phone", v.valid ? v.international : ""); } };
  FCTX = { key, ctx }; return ctx;
}
/** Each sample shop shows something else: the kitchen has a line, a notice, answers to search in and more than one matter; the corner shop's link brings first words; the music shop takes no files, and its visitor came from another website. */
interface Talk { c: GuestChat; msgs: ChatMsg[]; all: { id: string; subject: string; msgs: ChatMsg[] }[]; on: string; next: string }
const TALKS: Record<string, Talk> = {};
const dayFrom = (n: number): string => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const opensAt = (): string => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return new Intl.DateTimeFormat(W.htmlLang(), { weekday: "long", hour: "2-digit", minute: "2-digit" }).format(d); };
function talk(id: string): Talk {
  const had = TALKS[id]; if (had) return had; const T: Talk = { c: null as unknown as GuestChat, msgs: [], all: [], on: "", next: "" }, hours = (): string[] => cvDays({ days: [1, 2, 3, 4, 5, 6], open: 480, close: 1080 }, W.htmlLang()), kitchen = id === "kitchen", asks = id === "corner", open = id !== "music";
  const c = new GuestChat({ look: () => ({ t, icon: (i) => icon(i), chip, clock: (m) => C.clock(m * 60_000) }), reg: CHAT, shop: () => world().shops.find((x) => x.id === id)?.name ?? "", site: () => ({ picture: "sign", side: "right", size: "medium", words: "", closed: "", askName: asks, askCompany: asks, askPrivacy: asks,
      hideClosed: false, pages: [], hosts: open ? [] : ["music.example"], files: open, find: kitchen, notice: kitchen ? { text: t("ch_g_notice_eg"), ends: dayFrom(3) } : null, about: t(kitchen ? "mk_c_restaurants" : asks ? "mk_g_groceries" : "mk_c_music_and_sound"), address: "12 Market Street", greet: kitchen ? { text: t("ch_g_hi_eg"), page: "/", after: 5 } : null }),
    page: () => ({ at: "/", seconds: HI.shop === id ? (Date.now() - HI.since) / 1000 : 0 }),
    today: () => dayFrom(0), lang: () => W.htmlLang(), days: hours, from: () => (open ? "" : "other-site.example"), first: () => (asks ? t("ch_g_message_eg") : ""),
    line: () => (kitchen && T.msgs.length ? { place: 2, minutes: 5 } : null), find: (q) => cvFind([{ id: "sunday", title: t("ch_g_message_eg"), texts: { [W.htmlLang()]: { ask: [t("ch_g_a_open")], answer: hours().join(" ") } } }], q, W.htmlLang()),
    matters: () => T.all.map((m) => ({ id: m.id, subject: m.subject, on: m.id === T.on })), newMatter: (s) => { if (!s.trim()) return { ok: false, why: "empty" }; if (T.all.length >= 5) return { ok: false, why: "matters" }; T.next = s.trim(); T.on = ""; T.msgs = []; return { ok: true }; }, goMatter: (m) => { const x = T.all.find((y) => y.id === m); if (x) { T.on = m; T.msgs = x.msgs; } },
    now: () => Math.floor(Date.now() / 60_000), online: () => S.online, hours: () => ({ open, opens: open ? "" : opensAt(), answer: "" }), details: (d) => (asks && !d.yes ? { ok: false, why: "privacy" } : { ok: true }), msgs: () => T.msgs, phone: (i, label) => phoneFieldHtml(fieldCtx(), { id: i, label, country: TEL.country || S.country, digits: TEL.digits }), waits: () => !open && T.msgs.length > 0, reach: () => true,
    write: (text, ref, files, greeted) => { if (greeted && !T.on && !T.next) T.next = t("ch_g_hi_eg"); const m: ChatMsg = { id: `g${ref}`, author: "customer", out: true, text, ...(files.length ? { noteHtml: files.map((f) => chatFileHtml(f, { photo: t("ch_attach"), bytes: (n) => chatBytes(n, W.htmlLang()), esc })).join("") } : {}), at: Math.floor(Date.now() / 60_000), state: S.online ? "sent" : "queued" }; if (!T.on) { T.on = `t${T.all.length + 1}`; T.all.push({ id: T.on, subject: T.next, msgs: T.msgs }); T.next = ""; } T.msgs.push(m); if (S.online) later(() => { m.state = S.fail ? "failed" : "accepted"; }); return { ok: true }; } }, "gt");
  T.c = c; return (TALKS[id] = T);
}
const look = (): MkLook => ({ chat: (id) => `<button type="button" class="secondary" data-act="gt:to:${esc(id)}">${GC_SIGN}<span>${esc(t("ch_g_with_us"))}</span></button>`, link: (href, label) => outLinkHtml({ href, label, newTab: t("ol_new_tab"), cls: "mk-link" }), t, esc, icon: (id) => icon(id), lang: W.htmlLang(), money: (n) => C.money(n), num: (n, d = 0) => new Intl.NumberFormat(W.htmlLang(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n), btn: { primary: "primary", secondary: "secondary" }, searchHint: t("p_rice"), listHint: t("mk_g_groceries"), amountHint: hintFor("amount", t, W.htmlLang()) });
/** Digits in any of the page's scripts, one decimal mark, whole minor units; null for anything else. */
function parse(text: string): number | null {
  const plain = text.trim().replace(/\p{Nd}/gu, (d) => { let z = d.codePointAt(0)!; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && d.codePointAt(0)! - z < 9) z--; return String(d.codePointAt(0)! - z); }).replace(/[٫,]/g, ".");
  const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(plain); if (!m || (m[2]?.length ?? 0) > decimals()) return null;
  return Number(m[1]! + (m[2] ?? "").padEnd(decimals(), "0"));
}
const ready = (): boolean => !S.realUser || (C.pack().ready["paylinks"]?.ok ?? false);
const ways = () => paymentOptions(C.pack(), C.pack().sample).map((m) => ({ id: m.id, label: m.label, icon: m.icon }));
const shopId = (): string => (M.place.at === "receive" ? M.place.shop : "kitchen");
const address = (): string => { if (P.chat) return `/${world().shops.find((x) => x.id === P.chat)?.handle ?? ""}/chat`; if (P.check === "betting") return `/${BET_SHOP.handle}/betting`; if (P.check) return P.check === "issuers" ? "/explore/issuers" : `/${world().shops.find((x) => x.id === (P.check as { shop: string }).shop)?.handle ?? ""}/check`; const w = world(), a = mkAddress(M.place, w); return P.step ? a.replace("step=receive", "step=pay") : a; };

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
  M.regulars = [one, ...M.regulars]; delete M.baskets[shopId()]; M.often = ""; M.place = { at: "again" }; M.told = { level: "success", word: "mk_reg_set" };
  LOG.emit("MarketRegularChanged", { regular_id: one.id, state: one.state }, "server");
  if (!cash) later(() => { if (one.state === "waiting") one.state = S.fail ? "stopped" : "on"; });
}
/** The order service (the sandbox here; the cloud's is services/market.py, and both move an order alike) and each order's one tracker. */
const TRK = new Tracking({ ...REGISTER, kinds: REGISTER.kinds.filter((k) => k.id === "market_order") }), secs = (): number => Math.floor(Date.now() / 1000);
const CLOUD = new MarketOrders(randomBelow, (o, state, at) => {
  TRK.feedState("market_order", o.id, state, at); const p = M.past.find((x) => x.order === o.id); if (p) { p.step = o.step; p.since = o.receivedAt ?? o.placedAt ?? at; }
  LOG.emit("MarketOrderMoved", { order_id: o.id, to: state }, "server");
});
const tracker = (id: string): string => { const v = TRK.view("market_order", id, "customer", secs()); return v ? trackerHtml(v, { t, esc, icon: (x) => icon(x), time: (iso) => C.clock(Date.parse(iso)), chip }) : ""; };
/** Puts a placed order among the person's own and takes it out of the basket. */
function keepOrder(run: MoOrder, shop: string, r = mkReceive(M, world(), shop)): void {
  if (!r.lines.length) return;
  M.past = [{ order: run.id, shop, step: run.step, since: run.placedAt ?? run.at, delivery: r.totals?.delivery ?? 0, back: 0, cash: run.cash, rule: RULES[shop] ?? null, problem: null, rets: {}, revs: {}, owed: null, run, when: new Intl.DateTimeFormat(W.htmlLang(), { dateStyle: "medium" }).format(new Date()), lines: r.lines.map(({ x, qty }, i) => ({ id: x.id, name: x.name, category: x.category, price: x.price, currency: x.currency, qty, off: r.off[i]! })) }, ...M.past]; delete M.baskets[shop];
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
function buyNow(cash = false, upto: MkStep | null = null): void {
  const shop = shopId(), r = mkReceive(M, world(), shop); if (!r.lines.length) return;
  const o = CLOUD.place(publicId("ORD"), r.way, cash, r.totals?.total ?? 0, secs()); P.order = o.id; P.step = null; keepOrder(o, shop); if (!cash) CLOUD.paid(o, true, secs());
  if (upto) for (const x of ["accepted", "ready", "on_the_way"] as const) { if (o.step === upto) break; CLOUD.move(o, x, "shop", secs()); }
  if (upto === "received") CLOUD.handOver(o, CLOUD.showCode(o) ?? "", secs());
  M.place = { at: "order", order: o.id }; if (!upto) { M.told = { level: "success", word: "mk_sent" }; shopWorks(o); }
}
/** One yes for all shops: an order for each. Cash is paid to each shop; online each order waits for the provider's own answer. */
function orderedAll(cash: boolean): void {
  const q = mkTogether(M, world()); if (!q || !S.online) return;
  const all = q.shops.map((x) => ({ ...x, o: CLOUD.place(publicId("ORD"), x.r.way, cash, x.total, secs()) }));
  const keep = (list: typeof all): void => { for (const x of list) { keepOrder(x.o, x.id, x.r); shopWorks(x.o); } };
  if (cash) { keep(all); M.place = { at: "again" }; M.told = { level: "success", word: "mk_all_sent" }; return; }
  P.step = payMove("review", "waiting"); P.id = newId(); const id = P.id; P.order = "";
  for (const x of all) LOG.emit("CheckoutPaymentAsked", { payment_id: x.o.id, amount: x.total, currency: cur() }, "server");
  window.setTimeout(() => {
    for (const x of all) { CLOUD.paid(x.o, !S.fail, secs()); LOG.emit("PaymentStatusChanged", { payment_id: x.o.id, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); }
    P.sum = { name: q.shops.map((x) => x.r.shop!.name).join(", "), what: whatAll(q), total: q.total }; keep(all.filter((x) => x.o.paid));
    if (P.id === id && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); }
    draw();
  }, 1200);
}
const whatAll = (q: NonNullable<ReturnType<typeof mkTogether>>): string => q.shops.flatMap((x) => x.r.lines).map((l) => `${l.x.name} × ${look().num(l.qty)}`).join(", ");
/** From the paid step to the order itself. */
function seeOrder(): void { P.step = null; if (M.place.at === "together") { M.place = { at: "again" }; return; } if (M.past.some((x) => x.order === P.order)) M.place = { at: "order", order: P.order }; }
/** Asks the provider (the sandbox here): the order waits, and only the provider's answer makes it paid or failed. */
function send(): void {
  const r = mkReceive(M, world(), shopId()); if (P.step !== "review" || !S.online || !r.totals) return;
  P.step = payMove("review", "waiting"); P.id = newId(); const id = P.id, shop = shopId(), o = CLOUD.place(publicId("ORD"), r.way, false, r.totals.total, secs()); P.order = o.id;
  LOG.emit("CheckoutPaymentAsked", { payment_id: id, amount: r.totals.total, currency: cur() }, "server");
  window.setTimeout(() => {
    CLOUD.paid(o, !S.fail, secs()); if (o.paid) { keepOrder(o, shop); shopWorks(o); }          // the provider's answer counts wherever the person has gone meanwhile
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
function checkBody(): string {
  if (P.check === "betting") return BETS.shopHtml(BET_SHOP);
  const l = ktLook(), told = P.tell ? ktReportHtml(l) : "";
  if (P.check === "issuers") return told + ktIssuersHtml(l, ISSUERS(), P.find, P.kind);
  const s = world().shops.find((x) => x.id === (P.check as { shop: string }).shop)!;
  return `${told}${ckPageHtml(l, { business: s.name, handle: s.handle, ...(TRUST[s.id] ?? { marks: [], issuer: null }) }, CKS, s.avatarHtml)}<div class="kt-acts"><button type="button" class="secondary" data-act="mk:shop:${esc(s.id)}">${icon("ui-cart")}<span>${esc(s.name)}</span></button></div>`;
}
function body(): string {
  if (P.chat) return talk(P.chat).c.html();
  if (P.check) return checkBody();
  const w = world();
  if (P.step) {
    const all = M.place.at === "together" ? mkTogether(M, w) : null, sum = all ? { name: all.shops.map((x) => x.r.shop!.name).join(", "), what: whatAll(all), total: all.total } : M.place.at === "together" ? P.sum : null;
    const r = mkReceive(M, w, shopId()), pl = { t, icon, lang: W.htmlLang() }, list = ways();
    if (!ready()) return P.notified ? noticeHtml(t, { level: "success", text: t("done") }) : noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } });
    return (P.step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step: P.step, name: sum?.name ?? r.shop?.name ?? "", handle: sum ? "" : r.shop?.handle ?? "", what: sum?.what ?? r.lines.map((x) => `${x.x.name} × ${look().num(x.qty)}`).join(", "), amount: C.money(sum?.total ?? r.totals?.total ?? 0), ways: list, way: P.way || list[0]?.id || "", online: S.online, ...(P.at ? { when: C.clock(P.at) } : {}) })
      + (P.step === "done" ? `<div class="mk-acts"><button type="button" class="primary" data-act="mk:track">${esc(t("mk_track"))}</button></div>` : "");
  }
  return mkHtml(M, w, look());
}
const nav = (["back", "forward"] as const).map((k) => `<button type="button" class="navb ${k === "back" ? "bk" : "fwd"}" id="${k === "back" ? "hBack" : "hFwd"}" data-hist="${k}"`);
function page(): string {
  return `<div class="urlbar">${nav[0]} aria-label="${esc(t("key_back"))}">${icon("ui-arrow-left")}</button>${nav[1]} aria-label="${esc(t("key_forward"))}">${icon("ui-arrow-left")}</button>${icon("ui-lock")}<span class="u">${esc(`shop.lynkomni.com${address()}`)}</span></div><div class="pbody"><div>${brandMark(DATA.brand.places, "web-header", S.dark, "plogo", 96)}</div>
    ${P.step ? "" : wayBackHtml({ t, name: placeName }, wayBackTo(TRAIL))}<div class="pwait" data-wait-area data-shape="cards">${body()}</div>${appShortFooter(C)}<div class="gc-hi-at" id="gcHi"></div></div>`;
}
setBrandPlaceholders({ person: DATA.icons["ui-user"] ?? "", business: markFor(DATA.brand.places, "placeholder-picture", false).svg, cover: markFor(DATA.brand.places, "placeholder-cover", false).svg, edit: DATA.icons["ui-edit"] ?? "" });
type Copy = { M: MkState; P: typeof P };
const GUARD = new LeaveGuard(HISTORY_RULES, () => $("#screen"), (k) => t(k));
/** What the Back arrow names: the place kept for that address (a payment step or a check has none of its own). */
const placeName = (a: string): string => { const c = TRAIL?.copies.get(a); return !c || c.P.step ? "" : c.P.check === "betting" ? BET_SHOP.name : c.P.check === "issuers" ? t("kt_issuers") : c.P.check ? mkPlaceName({ at: "shop", id: c.P.check.shop }, c.M, world(), t) : mkPlaceName(c.M.place, c.M, world(), t); };
let TRAIL: ScreenTrail<Copy> | null = null, BAR: (() => void) | null = null, shown = "";
/** A shop's own pages carry its colour; LynkMarket itself, a payment and another shop's page never do (106.9). */
const COLOURS: Record<string, string> = { corner: "#15803D", music: "#B45309" };
function ownLook(el: HTMLElement): void {
  const p = M.place, id = P.chat || P.step || P.check ? P.chat : p.at === "shop" ? p.id : p.at === "receive" ? p.shop : p.at === "item" ? world().listings.find((x) => x.id === p.id)?.shop ?? "" : "", body = el.querySelector<HTMLElement>(".pwait");
  if (body && id) body.style.cssText = ownLookVars(p.at === "item" ? "product_page" : "storefront", { name: "", colour: COLOURS[id] ?? null }, S.dark ? "dark" : "light");
}
/** The shop writes first: which shop's page is open and since when. Only this open page knows it. */
const HI = { shop: "", since: 0, timer: 0 };
/** Puts the message in its own place at the foot of the page, without drawing the page again: nothing moves and nothing typed is lost. */
function hiShow(): void { const el = document.getElementById("gcHi"); if (el) el.innerHTML = HI.shop ? talk(HI.shop).c.greet() : ""; }
function hiPlace(): void {
  const id = P.chat || P.step || P.check || M.place.at !== "shop" ? "" : M.place.id; if (id !== HI.shop) { HI.shop = id; HI.since = Date.now(); window.clearTimeout(HI.timer); if (id) HI.timer = window.setTimeout(hiShow, 5050); }
  hiShow();
}
function draw(): void {
  const el = $("#screen"), was = el.querySelector(".pbody")?.scrollTop ?? 0; el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const ae = document.activeElement, box = ae instanceof HTMLInputElement || ae instanceof HTMLTextAreaElement ? { id: ae.id, at: ae.selectionStart } : null;
  el.innerHTML = page();
  if (box?.id.startsWith("gc_")) { const b = document.getElementById(box.id) as HTMLInputElement | HTMLTextAreaElement | null; b?.focus({ preventScroll: true }); if (b && b.type !== "email" && b.type !== "checkbox") b.setSelectionRange(box.at, box.at); }   // a message that arrives never takes the box away from who is typing
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = address(), out = document.getElementById("address"); if (out) out.textContent = `shop.lynkomni.com${a}`;
  if (a === shown) { const b = el.querySelector(".pbody"); if (b) b.scrollTop = was; }   // the same place keeps its scroll
  ownLook(el);
  shown = a; if (P.chat) wireFields(el, fieldCtx()); wireNotices(el); wireOutLinks(el, { t: () => t, icon: (id) => DATA.icons[id] ?? "", protectedNow: () => (P.step ? "payment" : null) });
  pageWaiting(WAIT, S, el, t, draw);                                  // PLACEHOLDER UPDATE 83: the page waits well on a first open
  hiPlace(); TRAIL?.seen(); BAR?.();
}
function act(a: string): void {
  const [k = "", ...rest] = a.split(":"), v = rest.join(":");
  if (a === "way:back") { TRAIL?.back(); return; }
  if (k === "notify") P.notified = true;
  if (k === "ck") {
    P.tell = v === "report" && !P.tell; const [w = "", id = ""] = v.split(":");
    if (w === "page") { P.check = { shop: id }; CKS.reset(); } else if (w === "issuers") P.check = "issuers"; else if (w === "scan") { CKS.act(v.slice(5)); }
    draw(); return;
  }
  if (k === "bf") { BETS.doAct(a); draw(); return; }
  if (k === "gt") { if (v.startsWith("to:")) { P.chat = v.slice(3); talk(P.chat).c.doAct("open"); } else if (v === "close") P.chat = ""; else if (v === "hi") { const id = HI.shop; if (id) { talk(id).c.doAct(v); P.chat = id; } } else if (v === "nohi") { if (HI.shop) talk(HI.shop).c.doAct(v); hiShow(); return; } else if (P.chat) talk(P.chat).c.doAct(v); draw(); return; }
  if (k === "mk") { P.check = null; P.chat = ""; }
  if (k === "mk" && /^pic:(fit|shrink|trim)$/.test(v)) { if (LAST) pfFix("review_photo", v.slice(4), LAST, prints(), chosen); return; }
  if (k === "mk" && v === "pic:ask") { if (LAST) { M.care.pics = [...M.care.pics, { id: newId(), src: LAST.src, state: "held", print: LAST.print, name: LAST.name }]; M.care.why = null; LAST = null; } draw(); return; }
  if (k === "mk") {
    if (v === "track") seeOrder();
    else { const asked = mkAct(M, world(), v, look()); if (asked === "pay" && M.place.at !== "together" && mkReceive(M, world(), shopId()).repeat) { if (ready()) repeats(false); else P.step = "review"; }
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
    if (asked === "cash" && M.place.at === "together") orderedAll(true);
    else if (asked === "cash" && mkReceive(M, world(), shopId()).repeat) repeats(true);
    else if (asked === "cash") buyNow(true); }
  }
  if (k === "pay") { if (v === "send") { if (M.place.at === "together") { if (P.step === "review") orderedAll(false); } else send(); } if (v === "again") P.step = payMove("failed", "review"); if (v === "close") { if (P.step === "done") seeOrder(); else P.step = null; } }
  draw();
}
/** While someone types a name only the list changes, so the box keeps what is typed. */
function ktList(): void { const box = document.createElement("div"); box.innerHTML = checkBody(); const now = document.querySelector("#screen .kt-list, #screen .kt > p.kt-card"), next = box.querySelector(".kt-list, .kt > p.kt-card"); if (now && next) now.replaceWith(next); }
function load(k: Sample): void {
  Object.assign(M, mkStart()); Object.assign(P, { step: null, way: "", id: "", at: 0, order: "", notified: false, far: k === "too_far", none: k === "receive_no_address", check: null, chat: "", find: "", kind: "", tell: false }); CKS.reset();
  const go = (p: MkPlace): void => { M.place = p; }, put = (...ids: string[]): void => ids.forEach((i) => mkAct(M, world(), `add:${ID[i]}`));
  if (k === "search") M.query = t("p_rice").split(" ")[0] ?? "";
  if (k === "nothing_found") M.query = "zzzz";
  if (k === "category") go({ at: "category", id: "pantry" });
  if (k === "item" || k === "out_of_stock") go({ at: "item", id: ID[k === "item" ? "rice" : "soap"]! });
  if (k === "shop") go({ at: "shop", id: "kitchen" });
  if (k.startsWith("chat_")) { P.chat = k === "chat_asks" ? "corner" : k === "chat_open" ? "kitchen" : "music"; delete TALKS[P.chat]; const x = talk(P.chat); x.c.doAct("open"); if (k === "chat_closed") { x.c.typed("text", t("ch_g_message_eg")); x.c.doAct("send"); } }
  if (k.startsWith("betting")) { P.check = "betting"; BETS.typed = ""; BETS.got = null; BETS.bad = ""; if (k === "betting_answer") { BETS.typed = "SAMPLEWIN1"; BETS.doAct("bf:check"); } }
  if (k.startsWith("check")) { P.check = k === "check_issuers" || k === "check_no_issuer" ? "issuers" : { shop: k === "check_empty" ? "corner" : k === "check_issuer" ? "music" : "kitchen" }; if (k === "check_no_issuer") P.find = "zzzz"; if (k === "check_answer") CKS.act("try:real"); if (k === "check_name") CKS.act("try:name"); if (k === "check_bad") CKS.act("try:recalled"); if (k === "check_tell") P.tell = true; }
  if (k === "compare") { M.compare = [ID["rice"]!, ID["oil"]!, ID["headphones"]!]; go({ at: "compare" }); }
  if (k === "compare_full") { M.compare = [ID["rice"]!, ID["oil"]!, ID["headphones"]!, ID["chicken"]!]; mkAct(M, world(), `compare:${ID["book"]}`); }
  if (k === "basket") { put("chicken", "chicken", "rice"); go({ at: "basket" }); }
  if (k === "basket_empty") go({ at: "basket" });
  if (k === "basket_split") { put("headphones", "lesson"); go({ at: "basket" }); }
  if (k === "basket_together" || k === "together" || k === "together_pay" || k === "together_sent") { put("chicken", "juice", "rice", "oil"); go({ at: k === "basket_together" ? "basket" : "together" }); if (k === "together_pay") P.step = "review"; if (k === "together_sent") orderedAll(true); }
  if (k === "basket_saver") { put("chicken", "juice", "rice5"); go({ at: "basket" }); }
  if (k.startsWith("receive") || k === "too_far" || k.startsWith("pay_")) { const own = k === "receive_saver"; put(...(own ? ["chicken", "juice", "rice5"] : ["rice", "oil"])); go({ at: "receive", shop: own ? "kitchen" : "corner" }); if (k !== "receive") M.way = "delivery"; }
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
    if (["ask_again", "ask_put", "ask_report"].includes(k)) { put("rice", "oil"); go({ at: "receive", shop: "corner" }); buyNow(false, "received"); }
    go({ at: "ask" }); if (typed[k]) { h.text = typed[k]!; mkAct(M, world(), "h_ask"); }
    if (k === "ask_again" || k === "ask_put") mkAct(M, world(), "h_again"); if (k === "ask_put") mkAct(M, world(), `h_yes:${M.past[0]!.order}`);
    if (k === "ask_item" || k === "ask_silent") { const id = ID["rice"]!; go({ at: "item", id }); mkInput(M, `h_q:${id}`, k === "ask_item" ? t("mk_h_sample") : "zzzz", parse); mkAct(M, world(), `h_item:${id}`); }
    if (k === "ask_report") { go({ at: "report", order: M.past[0]!.order }); M.care.text = `${t("p_oil")} ${t("mk_k_damaged")}`; mkAct(M, world(), "h_fill", look()); }
  }
  if (k === "list_opened") go({ at: "list", name: t("mk_g_groceries"), items: ["rice", "oil", "soap"].map((i) => ID[i]!) });   // the page of a list's link, as its reader sees it
  if (k.startsWith("again")) {
    if (k === "again") { put("rice", "oil", "soap"); go({ at: "receive", shop: "corner" }); buyNow(false, "received"); const p = M.past[0]!; p.lines[0]!.price = unit(4); const x = world().listings.find((y) => y.id === ID["soap"])!; p.lines.push({ id: x.id, name: x.name, category: x.category, price: x.price, currency: x.currency, qty: 2 }); }
    go({ at: "again" });
  }
  if (/^(order_|order$|report|return|review)/.test(k)) {
    put("rice", "oil", "oil"); go({ at: "receive", shop: "corner" }); M.way = "delivery"; buyNow(k === "order_cash_back", "received"); const p = M.past[0]!;
    if (k === "order_offer") p.problem = { kind: "damaged", step: "offered", offer: { outcome: "refund", amount: unit(2) }, outcome: "" };
    if (k === "order_support") { p.problem = { kind: "damaged", step: "with_support", offer: null, outcome: "" }; p.rets[ID["rice"]!] = "accepted"; p.revs[ID["oil"]!] = 4; }
    if (k === "order_cash_back") { p.problem = { kind: "damaged", step: "settled", offer: null, outcome: "refund" }; p.owed = { amount: unit(5), done: false }; }
    go({ at: k.startsWith("report") ? "report" : k === "return_item" ? "return" : k.startsWith("review") ? "review" : "order", order: p.order });
    if (k === "report") Object.assign(M.care, { kind: "damaged", picked: [ID["oil"]!] });
    if (k === "report_missing") M.care.tried = true;
    if (k === "return_item") M.care.picked = [ID["oil"]!];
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
    put("rice"); go({ at: "receive", shop: "corner" }); M.way = "delivery"; buyNow(k === "run_cash", k === "ordered" ? "placed" : k === "run_accepted" || k === "run_failed" ? "accepted" : "on_the_way"); const o = CLOUD.all.get(P.order)!;
    if (k === "run_code") CLOUD.showCode(o); if (k === "run_failed") CLOUD.move(o, "failed", "shop", secs());
  }
  if (k !== "compare_full" && k !== "together_sent") M.told = null;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "fail", "real", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), SAMPLES, (k) => { load(k as Sample); draw(); if (k === "list_opened") { if (TRAIL) wayArrive(TRAIL, mkAbove(M.place, world()).map((place) => ({ address: mkAddress(place, world()), copy: structuredClone({ M: { ...M, place }, P }) }))); draw(); } });   // opened from a link: the path is built behind it
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  load("home"); panel(); draw();
  TRAIL = new ScreenTrail<Copy>(HISTORY_RULES, {
    address, snapshot: () => structuredClone({ M, P }), restore: (c) => { const { baskets, compare, lists, alerts, past, regulars, reported } = M; Object.assign(M, c.M, { baskets, compare, lists, alerts, past, regulars, reported, told: null }); Object.assign(P, c.P); draw(); },   // Back changes the place, never what is in a basket: a sent order is never offered twice
    view: () => ({ scroll: document.querySelector("#screen .pbody")?.scrollTop ?? 0 }), putView: (v) => { const b = document.querySelector("#screen .pbody"); if (b) b.scrollTop = typeof v["scroll"] === "number" ? v["scroll"] : 0; },
    flowOf: (a) => (/step=(receive|together|pay)$/.test(a) ? "payment" : null),
    leaving: () => ({ screen: P.step && payLeaveAsks(P.step) ? "payment" : null, dirty: false }), ask: (q) => GUARD.ask(q, address()),   // a payment asks before it is left
  }, { device: "phone", keys: true });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  draw(); wireSystemBack($("#screen"), () => TRAIL?.back());
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled") && (b.tagName !== "INPUT" || b.id === "gc_yes")) act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => {
    if ((e.target as HTMLElement).dataset["file"] === "gt:file" && P.chat) { const i = e.target as HTMLInputElement, f = i.files?.[0]; if (f) void talk(P.chat).c.take(f).then(draw); i.value = ""; return; }
    if ((e.target as HTMLElement).dataset["file"] === "mk:look") { const i = e.target as HTMLInputElement, f = i.files?.[0]; if (f) mlFile(f, (r) => { if (M.place.at !== "look") return; M.look = r; M.lookBad = !r; draw(); }); i.value = ""; return; }
    if ((e.target as HTMLElement).dataset["file"] === "mk:pic") { const i = e.target as HTMLInputElement, f = i.files?.[0]; if (f) pfRead("review_photo", f, f.name, prints(), chosen); i.value = ""; return; }
    const el = e.target as HTMLInputElement, a = el.dataset["act"] ?? "", f = el.dataset["in"] ?? "";
    if (a.startsWith("toggle:payway:")) { P.way = a.slice(14); draw(); } else if (a.startsWith("toggle:")) act(a.slice(7));
    else if (f === "ck:kind") { P.kind = el.value; draw(); }
    else if (f.startsWith("mk:") && el.tagName === "SELECT" && mkInput(M, f.slice(3), el.value, parse)) draw();
  });
  $("#screen").addEventListener("input", (e) => { const el = e.target as HTMLInputElement, f = el.dataset["in"] ?? ""; if (f.startsWith("ck:scan:")) CKS.input(f.slice(8), el.value); if (f.startsWith("bf:")) BETS.input(f, el.value); if (f.startsWith("gt:") && P.chat) talk(P.chat).c.typed(f.slice(3), el.value); if (f === "ck:find") { P.find = el.value; ktList(); } if (f.startsWith("mk:") && el.tagName !== "SELECT") mkInput(M, f.slice(3), el.value, parse); });   // typing never redraws: nothing typed is lost
  $("#screen").addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter" && (e.target as HTMLElement).tagName !== "TEXTAREA" && ["mk:query", "mk:price"].includes((e.target as HTMLElement).dataset["in"] ?? "")) act("mk:search"); });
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
