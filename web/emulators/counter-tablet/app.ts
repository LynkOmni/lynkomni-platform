/** LynkPOS counter tablet (the agreed counter till, blueprint 42 I and 44 I N1): a tablet on a stand with a customer-facing
 *  display, receipt printer, scanner, cash drawer and card tap area. Runs the real rules from ts/src (sale, payments, stock,
 *  tabs by business type, tier limits, restaurant mode, shifts and cash counts, the web rule) on sandbox partners. Nothing
 *  about a country or a maker lives here: the country comes from its pack, the hardware is an original LynkOmni design. */
import { qrSvg } from "../../../ts/src/qr.js";
import { deviceTrail, wireSystemBack, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { hintFor } from "../../../ts/src/hints.js";
import { noticeHtml } from "../../../ts/src/errorbox.js";
import { Cart, PosError, change, paymentPayload, paymentState, qtyText, quickCash, receiptLines, salePayload } from "../../../ts/src/pos.js";
import type { PaymentMethod, PaymentPayload, PaymentStatus, Product, SalePayload, UserState } from "../../../ts/src/pos.js";
import { afterSale, daySummary, insight } from "../../../ts/src/merchant.js";
import type { DaySale, Levels } from "../../../ts/src/merchant.js";
import { BUSINESS_TYPES, HANDHELD_TILES, IDLE_LOCK_S, TABS, mayShowConfirmed, practiceLabel, receiptChannels, secondCurrency, fxEstimate, webRule } from "../../../ts/src/business.js";
import type { BusinessType, PosEntitlement } from "../../../ts/src/business.js";
import { chargedWhen, deliveryEntitlement, groupOutcome, kitchenOutput, mayAddRider, mayOpenGroup, mayRequestPartnerDelivery, pickQuotes, restaurantLimits } from "../../../ts/src/restaurant.js";
import { SETUP_STEPS, nextSetupStep, parseVoice } from "../../../ts/src/business.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, pick, plain, randomBelow, reducedMotion, appShortFooter, toastGone } from "../../../ts/src/emulator.js";
import type { Build } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import { StaffLock, deviceBanners, knowledgeFor, packDay, raiseLocal, staffPicker, staffWhoRow, lockWhoButton } from "../../../ts/src/devicekit.js";
import type { Line } from "../../../ts/src/notify.js";
/** MASTER UPDATE section 3: each person their own PIN on the tablet (samples; a real device keeps only a slow salted hash).
 *  8642 is Aline's sample duress PIN: the quiet limited view (selling for cash) opens and the alert leaves by the first path out. */
const STAFF = new StaffLock([
  { person: "c1", name: "Aline", role: "cashier", pin: "1234", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
let WHO = "c1", PICKING = false, LIMITED = false, PINNOTE = "", PINHARD = false;
let LINES: Line[] = [];
import type { Entry } from "../../../ts/src/shell.js";
import { DeviceMode, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { tabsHtml } from "../../../ts/src/appshell.js";
import { NAV } from "../../../ts/src/navigation.generated.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { CounterChats } from "../../../ts/src/placechat.js";
import { chatToEnd, setChatPictures } from "../../../ts/src/chatview.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import type { ChatRegister } from "../../../ts/src/chat.js";
import { loadPrefs, savePrefs } from "../../../ts/src/soundprefs.js";
import { watchNames } from "../../../ts/src/names.js";
import { LiveTill } from "../../../ts/src/tilllive.js";
import { countryNamer, wireFields, type FieldCtx } from "../../../ts/src/fields.js";
import { TillContact } from "../../../ts/src/tillcontact.js";
import { TC_LABEL, TillCart, tcItem, tcNext, tcShop } from "../../../ts/src/tillcart.js";
import { LiveGoodEye, geDrawn, geGrab, type GeDrawn } from "../../../ts/src/goodeye.js";
import { AccessGate } from "../../../ts/src/permissions.js";
import { ScanCam } from "../../../ts/src/scancam.js";
import { sfSample } from "../../../ts/src/selflive.js";
import type { TcItem } from "../../../ts/src/tillcart.js";
import { TillPart } from "../../../ts/src/tillpart.js";
import { tillDoors } from "../../../ts/src/tilldoors.js";
import { AdHold, mayShow, slotHtml, whyHtml } from "../../../ts/src/ads.js";
import { TablePart } from "../../../ts/src/tablepart.js";
import { rpSample } from "../../../ts/src/roomplan.js";
import { TC_EMPTIES, tcForeign, tcRewards, tpPictureState, TC_REWARD_OFF } from "../../../ts/src/tillsample.js";
import { TillOrders, toSample } from "../../../ts/src/tillorders.js";
import type { Ad, AdLook } from "../../../ts/src/ads.js";

declare const DATA: Build & { entitlements: Record<string, PosEntitlement>; fx: Record<string, number>; fxDecimals: Record<string, number> };
type Tab = "home" | "sell" | "stock" | "chats" | "business" | "tables" | "kitchen" | "invoices" | "customers" | "services" | "float";
type View = "main" | "pay" | "cash" | "waiting" | "done" | "shift" | "dayclose" | "locked" | "staff" | "deliver" | "group" | "setup" | "credit" | "voice";
const SUBVIEWS: View[] = ["shift", "dayclose", "pay", "main", "staff", "deliver", "group", "setup", "credit", "voice"];
const TIERS = ["free", "plus", "pro", "max"] as const;
interface Sale extends DaySale { till?: string; at: number; tendered?: number; give?: number; tip?: number }
interface Item extends TcItem { cost: number; barcode: string; level: number }

const S = {
  lang: "en", country: "", dark: false, online: true, fail: false, realUser: false, practice: false, tier: "plus" as (typeof TIERS)[number], type: "shop" as BusinessType,
  tab: "sell" as Tab, view: "locked" as View, pin: "", unlocked: false, idleTicks: 0, cat: "all", cart: new Cart(), current: null as Sale | null, sales: [] as Sale[], levels: {} as Levels,
  method: "cash" as PaymentMethod, tendered: 0, flash: "", shift: null as { id: string; float: number; cash: number } | null, counted: "", seen: false, receiptNo: 0, ticks: 0,
  cdisplay: "welcome" as "welcome" | "basket" | "pay" | "thanks", registered: true, lastInput: Date.now(),
  clocked: {} as Record<string, number>, deliveries: [] as { id: string; partner: string; price: number; state: UserState }[], prefer: "cheapest" as "cheapest" | "fastest", riders: 0,
  group: { total: 6_000_000, target: 10_000_000, joined: false, outcome: "" as "" | "reached" | "failed" }, setup: new Set<string>(), credit: [{ name: "Aline", owes: 4500, due: 3 }, { name: "Eric", owes: 12000, due: -2 }] as { name: string; owes: number; due: number }[], heard: "",
};
const DPARTNERS = [{ partnerId: "da", price: 1500, etaS: 2700 }, { partnerId: "db", price: 2200, etaS: 1500 }];
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const ent = (): PosEntitlement => DATA.entitlements[S.tier] ?? {};
const P = (n: number): number => n * 1000;

/** What the kitchen knows of each dish: its station, its course and what is in it. Only the sample menu has these here; a shop sets them in Tills and prices. */
const WITH = [{ id: "tb_with", least: 1, most: 1, options: [{ id: "p_rice_plate", price: 0 }, { id: "p_bread", price: 0 }] }];
const KITCHEN: Record<string, Partial<TcItem>> = { p_bread: { station: "kitchen", course: 1, allergens: ["gluten"] }, p_soup: { station: "kitchen", course: 1, allergens: ["milk"] }, p_chicken: { station: "kitchen", course: 2, allergens: [], choices: WITH }, p_juice: { station: "bar", course: 1, allergens: [] }, p_water: { station: "bar", course: 1, allergens: [] }, p_soda: { station: "bar", course: 1, allergens: [] }, p_wine: { station: "bar", course: 1 } };
/** Goods sold by weight: their number on the scale's labels, and how the practice camera draws them. */
const LOOSE: Record<string, readonly [string, GeDrawn]> = { p_apples: ["2345", "apples"], p_bananas: ["2346", "bananas"], p_tomatoes: ["2347", "tomatoes"] };
const CATALOG: Item[] = ([["p_rice", 1500, 1150, "food", 24, "6001"], ["p_sugar", 1400, 1100, "food", 6, "6002"], ["p_beans", 1200, 900, "food", 30, "6003"], ["p_oil", 3200, 2600, "food", 2, "6004"],
  ["p_bread", 1000, 700, "food", 12, "6005"], ["p_eggs", 4500, 3800, "food", 1, "6006"], ["p_milk", 600, 420, "drinks", 20, "6007"], ["p_water", 700, 450, "drinks", 36, "6008"],
  ["p_soda", 500, 330, "drinks", 40, "6009"], ["p_soup", 2500, 1200, "food", 50, "6010"], ["p_chicken", 6000, 3500, "food", 50, "6011"], ["p_juice", 1500, 600, "drinks", 50, "6012"], ["p_wine", 8000, 5200, "drinks", 12, "6013"], ["p_apples", 1800, 1100, "food", 25, "6014"], ["p_bananas", 1200, 700, "food", 30, "6015"], ["p_tomatoes", 1500, 900, "food", 20, "6016"], ["tp_tshirt", 9000, 5200, "home", 12, "6017"]] as const)
  .map(([key, price, cost, category, level, barcode]) => ({ id: newId(), name: key, price, cost, category, barcode, level: P(level), ...(key === "p_wine" ? { age: 18 } : {}), ...(key === "tp_tshirt" ? { choices: [{ id: "tp_size", least: 1, most: 1, options: ["S", "M", "L"].map((id) => ({ id, price: 0 })) }] } : {}), ...(LOOSE[key] ? { scale: LOOSE[key]![0] } : {}), ...KITCHEN[key] }));
S.levels = Object.fromEntries(CATALOG.map((p) => [p.id, p.level]));
/** One till, one basket (ts/src/tillcart.ts), with the sample shop's offer and its code. The shop sets both in Tills and prices. */
const nowSec = (): number => Math.floor(Date.now() / 1000), BREAD = CATALOG.find((p) => p.name === "p_bread")!.id;
const SERVICE: TcItem = { id: newId(), name: "tb_service", price: 0, category: "service", no_offers: true };
/** Any amount without an item: one for each kind of goods this shop sells. */
const ANY: TcItem[] = ["food", "drinks", "home"].map((k) => ({ id: newId(), name: `cat_${k}`, price: 0, category: k }));   // the service charge is a line of its own on a table's bill
const TILL = new LiveTill(tcShop({ items: [...CATALOG, SERVICE, ...ANY], people: STAFF.staff, currency: "", sample_tax: true, offers: [{ id: "tp_s_offer", kind: "n_for", from: 0, to: 9e9, skus: [BREAD], n: 3, price: 2400 }, { id: "SAVE10", kind: "percent", from: 0, to: 9e9, bp: 1000, code: "SAVE10" }] }), "CT", nowSec);
const CART = new TillCart(TILL, () => [...CATALOG, SERVICE, ...ANY], () => WHO); S.cart = CART;
/** Customers the shop knows. Grace is in its group of regular customers, with a bread price of their own. */
TILL.shop.prices.push({ sku: BREAD, price: 900, from: 0, customers: "regular" }); const BUYERS = [{ id: newId(), name: "Aline" }, { id: newId(), name: "Eric" }, { id: newId(), name: "Grace", group: "regular" }];
/** The counter next door: a basket held there can go on here. */
const NEXT = tcNext(TILL.shop, nowSec, [BREAD, BREAD]), SELFS = sfSample(TILL.shop, nowSec, BREAD, CATALOG.find((p) => p.age)!.id);
/** The camera above the self-checkouts' scale learns from staff here: with this tablet's camera, or on drawn goods, labelled Sample. */
const PLATE = new LiveGoodEye(), CAM = new ScanCam(new AccessGate({ root: () => $("#screen"), t: () => t, device: "shared", where: "android", icon: (id) => icon(id), deviceOn: () => KIT.access }), () => undefined, () => draw(), "tpVideo"); let turns = 0;
function plateHtml(): string { const c = CAM.view(); return `${c.state === "on" ? `<video class="slf-eye" id="tpVideo" muted playsinline aria-label="${esc(t("slf_l_look"))}"></video>` : `<p class="note">${esc(t("slf_try"))}</p>`}${c.state === "none" ? "" : `<button type="button" data-act="platecam">${esc(t(c.state === "on" ? "slf_camera_off" : "slf_camera"))}</button>`}`; }
/** The phone and the email of a new customer, in the page's own fields. */
function fieldCtx(): FieldCtx { const packs = (DATA as unknown as { packs: FieldCtx["packs"] }).packs; return { t, lang: C.locale(), packs, packOrder: (DATA as unknown as { packOrder: string[] }).packOrder, countryName: countryNamer(C.locale(), packs, t("sample_country")), onPhone: (id, v) => { BUYER_TEL.onPhone(id, v); }, onEmail: (id, v) => { BUYER_TEL.onEmail(id, v); } }; }
const BUYER_TEL = new TillContact(() => fieldCtx(), () => C.pack().code);
const SHIRTS_LEFT: Record<string, number> = { S: 4, M: 7, L: 1 };
const minorDigits = (): number => new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 0;
const REWARDS = tcRewards(), WEB = toSample(CATALOG.slice(0, 5).map((p) => ({ name: t(p.name), price: p.price })), nowSec());
let ROOM: { lang: string; room: ReturnType<typeof rpSample> } | null = null;
const roomNow = (): ReturnType<typeof rpSample> => { if (ROOM?.lang !== S.lang) ROOM = { lang: S.lang, room: rpSample((k) => t(k), esc, (n) => new Intl.NumberFormat(S.lang).format(n)) }; return ROOM.room; };
/** The licensed partner's answer in the preview: a short wait, then yes, or no when payments are set to fail. */
const partnerSays = (done: (ok: boolean) => void): void => { window.setTimeout(() => { done(!S.fail); draw(); }, reducedMotion() ? 300 : 2200); };
const PART: TillPart = new TillPart(CART, { pics: { draw: () => draw(), online: () => S.online, id: () => newId(), emit: (type, payload) => { LOG.emit(type, payload); } }, rewards: () => REWARDS, rewardOff: TC_REWARD_OFF, today: () => new Date(Date.now()).toISOString().slice(0, 10), giftWays: () => (["cash", "card", "mobile_money"] as PaymentMethod[]).filter((m) => C.methodOk(m, S.realUser)).map((m) => [m, t(m)] as const), online: (u) => new TillOrders({ orders: () => (S.online && !LIMITED ? WEB.list : null), moveOrder: WEB.move }, u, nowSec),
  empties: () => TC_EMPTIES, sellers: () => (LIMITED ? [] : STAFF.staff.map((x) => ({ id: x.person, name: x.name }))), foreign: () => tcForeign(C.pack().currency, minorDigits(), (n) => money(n)), foreignCash: (worth) => { const due = CART.due(); if (worth < due) PART.pays(worth); pay("cash", worth); },
  cancelled: (sale, why) => { const x = S.sales.find((y) => y.till === sale); if (!x) return; x.voided = true; LOG.emit("SaleVoided", { sale_id: x.sale.sale_id, reason_code: why }); const back = x.payments.filter((p) => p.method === "cash").reduce((a, p) => a + p.amount, 0); if (S.shift && back) { S.shift.cash -= back; openDrawer(); } for (const l of x.sale.lines) S.levels = { ...S.levels, [l.product_id]: (S.levels[l.product_id] ?? 0) + l.quantity_milli }; },
  invoiced: () => undefined, stock: (sku, o) => (CATALOG.find((p) => p.id === sku)?.name === "tp_tshirt" ? (SHIRTS_LEFT[o] ?? null) : null), contact: BUYER_TEL, tell: (x) => { toast(x); },
  newBuyer: (b) => { b.id = newId(); BUYERS.push(b); LOG.emit("CustomerRecordCreated", { record_id: b.id, kind: "customer", source: "sale" }); return true; },
  keepItem: (x, isNew) => { const id = x.id || newId(), had = CATALOG.find((p) => p.id === id); if (had) { had.price = x.price; if (x.barcode) had.barcode = x.barcode; } else { CATALOG.push({ id, name: x.name, price: x.price, cost: 0, category: "food", barcode: x.barcode, level: 0 } as Item); S.levels[id] = 0; }
    LOG.emit(isNew ? "ProductCreated" : "ProductUpdated", isNew ? { product_id: id, name: x.name, unit: "piece", price: x.price, track_stock: true, currency: C.pack().currency, ...(x.barcode ? { barcode: x.barcode } : {}) } : { product_id: id, base_version: 1, changes: { price: x.price, ...(x.barcode ? { barcode: x.barcode } : {}) }, currency: C.pack().currency }); return id; },
  again: (sale, how) => { const x = S.sales.find((y) => y.till === sale); if (!x) return; if (how === "gift") { giftSlip(x); return; } if (how === "print") { const now = S.current; S.current = x; LOG.emit("ReceiptIssued", { receipt_id: newId(), sale_id: x.sale.sale_id, receipt_number_local: x.sale.receipt_number_local, copy_number: 2, validity: "provisional" }); printReceipt(); S.current = now; } else toast(t(S.online ? "send_receipt" : "st_queued")); },  t: (k, v) => t(k, v), icon: (id) => icon(id), money: (n) => money(n), name: (id) => (id.startsWith("tp_") ? t(id) : t([...CATALOG, ...ANY].find((p) => p.id === id)?.name ?? "") || id), staff: STAFF, kinds: () => ANY.map((p) => [p.id, t(p.name)] as const), buyers: () => (LIMITED ? [] : BUYERS), tips: () => restaurantLimits(ent()).tips, who: () => WHO, now: nowSec, clock: (ms) => C.clock(ms), decimals: () => minorDigits(), digits: (x) => plain(x), gaveBack, day: (ms) => new Intl.DateTimeFormat(S.lang, { dateStyle: "medium" }).format(ms),
  tills: () => (S.online ? [{ n: 2, till: NEXT }] : []), selfs: () => (S.online ? SELFS : []), eye: { eye: PLATE, html: plateHtml, look: (sku) => { const v = document.getElementById("tpVideo") as HTMLVideoElement | null, x = LOOSE[CATALOG.find((p) => p.id === sku)?.name ?? ""]; return v ? geGrab(v) : x ? geDrawn(x[1], ++turns) : null; } }, weight: (g) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "gram" }).format(g), 
  ...tillDoors(CART, { emit: (type, p) => { LOG.emit(type, p); }, currency: () => C.pack().currency, id: newId, digit: () => randomBelow(10), record: () => recordSale().sale, handed: () => { const now = S.current; S.current = null; recordSale(); S.current = now; }, shelf: (sku, n) => { S.levels = { ...S.levels, [sku]: (S.levels[sku] ?? 0) + n }; },
    paid: () => { const left = CART.due() > 0; S.view = left ? "pay" : "done"; S.cdisplay = left ? "pay" : "thanks"; }, gift: (way, n, done) => { if (way !== "cash") { partnerSays(done); return; } if (S.shift) { S.shift.cash += n; S.seen = false; } openDrawer(); done(true); }, drawer: { cash: () => S.shift?.cash ?? 0, add: (n) => { if (S.shift) { S.shift.cash += n; S.seen = false; } openDrawer(); } } }) });
/** Tables, shared with every LynkPOS screen (ts/src/tablepart.ts): the sample house adds 10 % from six guests on. */
const TABLES: TablePart = new TablePart(CART, CATALOG.filter((p) => p.station).map(tcItem), (sku) => CATALOG.find((p) => p.id === sku)?.price ?? null, {
  t: (k, v) => t(k, v), icon: (id) => icon(id), money: (n) => money(n), name: (id) => t(CATALOG.find((p) => p.id === id)?.name ?? id), clock: (ms) => C.clock(ms), now: nowSec, who: () => WHO, id: () => newId(), service: SERVICE.id,
  limits: () => { const l = restaurantLimits(ent()); return { tables: l.tables, split: l.splitBills }; }, emit: (type, payload) => { LOG.emit(type, payload); }, second: (run, done) => PART.second(run, done), manager: (p) => ["manager", "owner"].includes(STAFF.find(p)?.role ?? ""),
  team: () => STAFF.staff.map((x) => ({ id: x.person, name: x.name })), room: () => roomNow(), pic: (sku) => PART.pic(sku), about: (sku) => { const w = { p_soup: "tb_d_soup", p_chicken: "tb_d_chicken", p_juice: "tb_d_juice" }[CATALOG.find((p) => p.id === sku)?.name ?? ""]; return w ? t(w) : ""; }, digits: (x) => plain(x), decimals: () => minorDigits(),
  card: { soon: () => !C.methodOk("card", S.realUser), ask: (_n, done) => { partnerSays(done); }, pay: (n) => { PART.asks(n); if (PART.ready()) { S.method = "card"; pay("card"); } } },
  pay: (n) => { PART.asks(n); if (PART.ready()) S.view = "pay"; S.cdisplay = "basket"; }, resumed: (cart) => { S.current = S.sales.find((x) => x.till === cart) ?? null; } }, { bp: 1000, from_guests: 6 });
/** Goods given back at what they really cost (ReturnRecorded); a damaged piece never goes on the shelf again. */
function gaveBack(tillSale: string, sku: string, qty: number, amount: number, why: string): void {
  const s = S.sales.find((x) => x.till === tillSale), l = s?.sale.lines.find((x) => x.product_id === sku); if (!s || !l) return; const shelf = why !== "damaged";
  LOG.emit("ReturnRecorded", { return_id: newId(), sale_id: s.sale.sale_id, lines: [{ line_no: l.line_no, product_id: sku, quantity_milli: qty, restock: shelf, refund_amount: amount }], refund_total: amount, reason_code: why === "damaged" ? "defective" : why === "wrong_item" ? "wrong_item" : "price_error", currency: C.pack().currency });
  if (shelf) S.levels = { ...S.levels, [sku]: (S.levels[sku] ?? 0) + qty }; if (S.shift && s.payments.some((p) => p.method === "cash")) { S.shift.cash -= amount; openDrawer(); }
}
const COSTS = Object.fromEntries(CATALOG.map((p) => [p.id, p.cost]));
/** The app address of each place (catalog/addresses.v1.json app_paths), shown in the address line and used by search and help. */
const TAB_PATH: Record<Tab, string> = { home: "/", sell: "/pos", stock: "/stock", chats: "/chat", business: "/business", tables: "/pos/tables", kitchen: "/pos/kitchen", invoices: "/invoicing", customers: "/crm", services: "/services", float: "/float" };
const VIEW_PATH: Partial<Record<View, string>> = { pay: "/pos/payment", cash: "/pos/payment", waiting: "/pos/payment", done: "/pos/receipt", shift: "/pos/shifts", dayclose: "/business/daily-close", staff: "/business/team", deliver: "/deliveries", group: "/stock/marketplace/buy-together", setup: "/business/settings", credit: "/crm", voice: "/pos" };
/** Back and Forward (NAVIGATION UPDATE 102): the cash and waiting steps, a table and talking to the till are steps of one address. */
const VIEW_STEP: Partial<Record<View, true>> = { cash: true, waiting: true, voice: true, credit: true };
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, {
    where: () => (!S.unlocked ? null : S.view !== "main" ? { id: S.view, path: VIEW_PATH[S.view] ?? "/", step: VIEW_STEP[S.view] ? S.view : undefined } : { id: S.tab, path: TAB_PATH[S.tab] }),
    state: S, keys: ["tab", "view"], draw: () => draw(), flows: { "/pos/payment": "payment" }, hold: () => S.view === "waiting",
    scroll: () => $("#screen").querySelector<HTMLElement>(".body"), device: "tablet",
  });
  wireSystemBack($("#screen"), () => goBack());
}
/** The tablet's own Back (edge swipe, Alt with the Left arrow): never while a payment waits for the provider or the till is locked. */
function goBack(): void { if (!S.unlocked || S.view === "waiting") return; if (PART.back() || (S.view === "main" && S.tab === "tables" && TABLES.back())) { draw(); return; } TRAIL?.back(); }
const named = (p: Product): Product => ({ ...p, name: t(p.name) });
const money = (n: number): string => C.money(n);
const toast = (m: string): void => { S.flash = m; draw(); window.setTimeout(() => { S.flash = ""; toastGone(); }, 1500); };

// ---- the sandbox cloud: stock flags and provider answers
function onAccepted(e: { type: string; payload: unknown; n: number }): void {
  if (e.type === "SaleRecorded") for (const l of (e.payload as SalePayload).lines) if (CATALOG.some((p) => p.id === l.product_id) && (S.levels[l.product_id] ?? 0) < 0) LOG.emit("NegativeStockFlagged", { product_id: l.product_id, projected_milli: S.levels[l.product_id], as_of_cursor: e.n }, "server");
}
/** Counter mode (CHAT UPDATE 74.9): chats from the shop's own LynkKiosk come to this counter, and it rings until somebody opens them. */
setChatPictures(DATA.brand.identity);
const CC = new CounterChats({ now: Date.now, id: newId, online: () => S.online, reg: CHAT as unknown as ChatRegister, emit: (type, payload, origin) => { LOG.emit(type, payload, origin, origin === "server" ? "accepted" : undefined); }, print: () => { S.flash = t("pl_f_printed"); } });
const mayRing = (): boolean => { const role = STAFF.find(WHO)?.role; return role === "owner" || role === "manager"; };
const chatClock = (ms: number): string => new Intl.DateTimeFormat(`${W.htmlLang()}-${C.pack().code}`, { timeZone: C.pack().tz, hour: "2-digit", minute: "2-digit" }).format(ms);
const chatsScreen = (): string => CC.html({ t, icon, chip, clock: chatClock, reducedMotion: reducedMotion(), ring: { on: loadPrefs().counter !== false, may: mayRing() } });
/** Paying, counting cash and typing a PIN are never disturbed; the quiet duress view shows and says nothing. */
const quietScreen = (): string | undefined => (!S.unlocked ? (S.pin || PICKING ? "pin" : undefined) : ["pay", "cash", "waiting"].includes(S.view) ? "payment" : ["shift", "dayclose"].includes(S.view) ? "cash_count" : undefined);
const chatLine = (): string => ((S.unlocked && LIMITED) || quietScreen() || (S.unlocked && S.view === "main" && S.tab === "chats") ? "" : CC.lineHtml({ t, icon }, S.unlocked ? "tab:chats" : null));
function ringTick(): void {
  if ((S.unlocked && LIMITED) || S.practice) return; const p = loadPrefs();
  CC.ring(EMULATOR_REGISTER.sounds, { screen: quietScreen(), tones: KIT.user.tones !== false, vibration: KIT.user.vibration !== false, volume: loadPrefs().volume, ring: p.counter !== false });
}
/** The demo's kiosk: somebody writes there. */
function kioskWrites(): void { CC.arrive(newId(), "LynkKiosk", newId(), t("pl_sample")); }
/** The demo's phone sends two papers: one is safe, one is still being checked. */
function phoneFiles(): void { const id = newId(); CC.file(id, "LynkKiosk", { id: newId(), type: "pdf", kb: 240, check: "safe" }); CC.file(id, "LynkKiosk", { id: newId(), type: "jpg", kb: 1830, check: "looking" }); CC.file(id, "LynkKiosk", { id: newId(), type: "docm", kb: 96, check: "held" }); }
const asking = new Set<string>();
function askProvider(s: Sale, p: PaymentPayload): void {
  asking.add(p.payment_id);
  window.setTimeout(() => {
    asking.delete(p.payment_id); if (!S.online) return;
    const to: PaymentStatus = S.fail ? "failed" : "confirmed";
    LOG.emit("PaymentStatusChanged", { payment_id: p.payment_id, from_status: p.status, to_status: to, source: "provider_callback", provider_reference: `SBX-${p.payment_id.slice(-8).toUpperCase()}` }, "server");
    p.status = to; CART.answered(p.payment_id, to === "confirmed"); const table = TABLES.answered(p.payment_id, to === "confirmed"); if (S.current === s && S.view === "waiting") { const all = to === "confirmed" && CART.due() <= 0; S.view = all ? "done" : table ? "main" : "pay"; if (table && !all) { TABLES.again(); if (to === "failed") toast(t("failed_try_again")); } if (all) S.cdisplay = "thanks"; }
    draw();
  }, reducedMotion() ? 300 : 2200);
}
function tick(): void {
  S.ticks += 1;
  if (S.unlocked && Date.now() - S.lastInput > IDLE_LOCK_S * 1000 && !W.isTest()) { S.unlocked = false; S.view = "locked"; S.pin = ""; LOG.emit("DeviceLocked", { device_id: "tablet", after_s: IDLE_LOCK_S }, "device", "accepted"); draw(); }
  ringTick();
  if (S.practice) return;                                   // a practice device never syncs
  const changed = LOG.tick(S.online, false, S.ticks, onAccepted);
  if (S.online) for (const s of S.sales) for (const p of s.payments) if (p.status === "pending_confirmation" && !asking.has(p.payment_id)) askProvider(s, p);
  if (CC.tick() || changed) { if (document.activeElement?.id !== "chIn") draw(); }
}

// ---- selling
function recordSale(): Sale {
  if (S.current) return S.current;
  S.receiptNo += 1;
  const sale = salePayload({ lines: () => S.cart.lines().map((l) => ({ ...l, product: named(l.product) })) }, newId(), `CT-${S.receiptNo}`, C.pack().currency);
  LOG.emit("SaleRecorded", sale); LOG.emit("ReceiptIssued", { receipt_id: newId(), sale_id: sale.sale_id, receipt_number_local: sale.receipt_number_local, copy_number: 1, validity: "provisional" });
  S.levels = afterSale(S.levels, sale);
  const s: Sale = { sale, payments: [], voided: false, at: Date.now(), till: CART.id };
  S.sales.unshift(s); S.current = s; return s;
}
function pay(method: PaymentMethod, tendered?: number): void {
  const amount = PART.takes(); if (!amount) { draw(); return; } const extra = PART.sell.tipOn(amount); if (tendered !== undefined) tendered -= extra; const whole = amount === total();
  const id = newId(); if (!CART.took({ payment_id: id, method, amount }, method === "cash" ? Math.max(amount, tendered ?? amount) : undefined)) { toast(PART.refused()); return; } PART.took();
  const s = recordSale(), table = TABLES.busy(); TABLES.began(id); const p = paymentPayload(id, s.sale.sale_id, method, amount);
  s.payments.push(p); LOG.emit("PaymentRecorded", p);
  if (method === "cash") { if (whole) s.tendered = tendered; else if ((tendered ?? 0) > amount) s.give = tendered! - amount; if (S.shift) { S.shift.cash += amount; S.seen = false; } TABLES.answered(id, true); const left = CART.due() > 0; S.view = left ? (table ? "main" : "pay") : "done"; S.cdisplay = left ? "pay" : "thanks"; openDrawer(); } else { S.view = "waiting"; S.cdisplay = "pay"; }
  const tip = PART.sell.tipTake(amount); if (tip) { if (table) TABLES.tipped(id, tip); s.tip = (s.tip ?? 0) + tip; LOG.emit("TipRecorded", { tip_id: newId(), sale_id: s.sale.sale_id, amount: tip, currency: C.pack().currency }); }
  draw();
}
function newSale(): void { S.cart.clear(); PART.shut(); S.current = null; S.tendered = 0; S.view = "main"; S.tab = S.type === "restaurant" ? "tables" : "sell"; S.cdisplay = "welcome"; draw(); }
const last = (): PaymentPayload | undefined => S.current?.payments[S.current.payments.length - 1];
function openDrawer(): void { const d = $("#drawer"); d.classList.add("open"); $("#drawerStatus").textContent = t("cash_in_drawer"); window.setTimeout(() => { d.classList.remove("open"); $("#drawerStatus").textContent = ""; }, reducedMotion() ? 200 : 1800); }
function printReceipt(): void {
  const s = S.current; if (!s) return;
  const words = Object.fromEntries(["provisional", "receipt", "total", "tendered", "change", "thanks", "not_tax", "method_cash", "method_card", "method_mobile_money", "method_bank_transfer", "method_credit", "method_other", "state_pending_confirmation", "state_confirmed", "state_failed", "state_credit_open"].map((k) => [k, k.startsWith("state_") ? t(`st_${k.slice(6) === "pending_confirmation" ? "sent" : k.slice(6) === "credit_open" ? "queued" : k.slice(6)}`) : t(k)]));
  const lines = receiptLines({ shop: t("sample_shop") + (S.practice ? ` (${t("practice")})` : ""), sale: s.sale, payments: s.payments, tendered: s.tendered, when: `${C.date(s.at)} ${C.clock(s.at)}`, money, words, width: 32, ad: receiptAd() });
  $("#paper").innerHTML = `<div class="rhead">${DATA.brand.receipt}</div><pre class="rtext">${esc(lines.join("\n"))}</pre>`;
  $("#paperWrap").hidden = false; $("#paperWrap").classList.remove("torn"); $("#printerStatus").textContent = t("print");
  window.setTimeout(() => { $("#printerStatus").textContent = ""; }, 1500);
}
/** The same receipt for whoever gets the gift: what it is and the number to swap it with, never what it cost. */
function giftSlip(x: Sale): void {
  const lines = [t("sample_shop"), `${C.date(x.at)} ${C.clock(x.at)}`, t("tp_gift_slip"), "", ...x.sale.lines.map((l) => `${l.quantity_milli / 1000} × ${l.product_name}`), "", x.sale.receipt_number_local];
  $("#paper").innerHTML = `<div class="rhead">${DATA.brand.receipt}</div><pre class="rtext">${esc(lines.join("\n"))}</pre>`; $("#paperWrap").hidden = false; $("#paperWrap").classList.remove("torn");
}
let SCANS = 0; const SCAN_CODES = CATALOG.filter((x) => !x.choices).map((x) => x.barcode);
function scan(): void {
  if (S.view !== "main" || S.tab !== "sell") { S.tab = "sell"; S.view = "main"; }
  // the sample goods in front of the scanner: a label of the scale with 639 grams, then other goods by their own codes
  const p = CART.scan(SCANS++ % 3 === 1 ? TC_LABEL : SCAN_CODES[randomBelow(SCAN_CODES.length)]!); S.cdisplay = "basket"; if (!p) { toast(PART.refused()); return; } toast(t("scanned", { name: t(p.name) }));
}

// ---- screens
const total = (): number => S.cart.total();
const where = (): { id: string; path: string } => !S.unlocked ? { id: "locked", path: "/" } : S.view !== "main" ? { id: S.view, path: VIEW_PATH[S.view] ?? "/" } : { id: S.tab, path: TAB_PATH[S.tab] };
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ ...where(), title: document.querySelector("#screen .body h2")?.textContent?.trim() || t(S.unlocked ? (S.view === "main" ? S.tab : "sample_shop") : "enter_pin") }),
  entries: (): Entry[] => !S.unlocked ? [] : [
    { id: "new", kind: "action", title: t("new_sale"), act: "new" }, { id: "count", kind: "action", title: t("count_cash"), act: "go:shift" }, { id: "close", kind: "action", title: t("day_close"), act: "go:dayclose" },
    ...TABS[S.type].map((k): Entry => ({ id: `tab-${k}`, kind: "action", title: t(k), act: `tab:${k}` })),
    ...CATALOG.map((p): Entry => ({ id: p.id, kind: "product", title: t(p.name), subtitle: money(p.price), act: `add:${p.id}` })),
    ...S.credit.map((c, i): Entry => ({ id: `c${i}`, kind: "customer", title: c.name, subtitle: money(c.owes), act: "go:credit" })),
    ...S.sales.slice(0, 5).map((x): Entry => ({ id: x.sale.sale_id, kind: "order", title: x.sale.receipt_number_local, subtitle: money(x.sale.total), act: "tab:home" })),
  ],
  account: () => sampleAccount(t, "cashier", ["cashier", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { if (a === "role:cashier" || a.startsWith("role:") || a.startsWith("business:")) return; if (a.startsWith("ntf:")) { const nid = a.split(":")[2]; LINES.forEach((l) => { if (l.nid === nid || a === "ntf:allread") { l.read = true; l.acknowledged = true; } }); return; } act(a); }, redraw: () => { syncPanel(); draw(); }, firstRun: true,
  lines: () => LINES, knowledge: () => knowledgeFor(DATA.i18n, S.lang), packMade: () => packDay(C.locale()), crumbLabel: (p) => t(CRUMB[p] ?? "sample_shop"),
});
const CRUMB: Record<string, string> = { "/": "sample_shop", "/chat": "chats", "/pos": "sell", "/stock": "stock", "/business": "business", "/pos/payment": "pay", "/pos/receipt": "receipt", "/pos/shifts": "count_cash", "/pos/tables": "tables", "/pos/kitchen": "kitchen", "/business/team": "staff", "/business/daily-close": "day_close", "/crm": "customers" };
function syncPanel(): void { ($("#cLang") as HTMLSelectElement).value = S.lang; ($("#cDark") as HTMLInputElement).checked = S.dark; ($("#cOnline") as HTMLInputElement).checked = S.online; }
/** The counter tablet is a tablet on its side, fixed at the counter (catalog/devices.v1.json shapes). */
let TURN: "upright" | "sideways" = "sideways";      // TURN UPDATE 76.8: on its side at the counter by default, tried upright too
const counterLayout = () => layoutFor(DEVICES, turnedShape(TURN === "sideways" ? "upright" : "sideways", { interface: "tablet.touch", width: 1024, height: 768, device: "wall-tablet" }));
function tabBar(): string {
  const tabs = TABS[S.type];
  const ic: Record<string, string> = { home: "ui-home", sell: "ui-cart", stock: "product-stock", chats: "product-chat", business: "ui-grid", tables: "ui-grid", kitchen: "ui-bolt", invoices: "ui-doc", customers: "ui-user", services: "ui-grid", float: "ui-float" };
  // the tabs come from the navigation register through the app shell (INTERFACE UPDATE 73.4): a tablet on its side gets a side rail; a cash count hides it
  return tabsHtml(NAV, { t, icon: (id) => icon(id), label: (k) => t(k), tabIcon: (k) => ic[k] ?? "ui-grid" }, { kind: S.type, layout: counterLayout(), screen: S.view === "shift" ? "shift" : S.view === "pay" ? "pay" : "home", current: S.tab, tabs });
}
function top(title: string): string {
  return `<header class="top">${brandMark(DATA.brand.places, "app-top-bar", S.dark, "brandmark")}<h1>${esc(title)}</h1>${S.practice ? `<span class="practice">${esc(t("practice"))}</span>` : ""}
    ${S.unlocked ? DSH.bar() : DSH.bar({ search: false, account: false })}</header>${S.unlocked ? chatLine() : ""}${S.unlocked ? DSH.crumbs(false) + deviceBanners(LINES, t, (id) => icon(id)) : ""}`;
}
function sellScreen(): string {
  const cats = ["all", "food", "drinks", "home"];
  const items = PART.sell.order(CATALOG.filter((p) => S.cat === "all" || p.category === S.cat));
  const cur = C.pack().currency, second = total() === 0 ? null : secondCurrency(total(), cur, cur === "USD" ? "EUR" : "USD", fxEstimate(DATA.fx, DATA.fxDecimals));
  return `<div class="sell"><div class="grid-side">${PART.sell.toolsHtml(`<button class="mic" data-act="voice" aria-label="${esc(t("voice"))}" title="${esc(t("voice"))}">${icon("ui-mic")}</button>`)}<div class="cats">${cats.map((c) => `<button class="pill${S.cat === c ? " on" : ""}" data-act="cat:${c}">${esc(t(`cat_${c}`))}</button>`).join("")}</div>
    <div class="pgrid">${items.map((p) => `<button class="prod${(S.levels[p.id] ?? 0) <= 0 ? " out" : ""}" data-act="add:${p.id}">${PART.pic(p.id)}<span class="nm">${esc(t(p.name))}</span><span class="pr">${esc(money(p.price))}</span><span class="lv">${esc(t("in_stock", { n: qtyText(S.levels[p.id] ?? 0) }))}</span></button>`).join("")}</div></div>
    <div class="basket"><h2>${esc(t("basket"))}</h2><ul>${S.cart.lines().map((l) => `<li>${PART.sell.lineHtml(l, t(l.product.name))}<span class="q"><button data-act="tp:less:${l.line}" aria-label="${esc(t("tp_take_out"))}: ${esc(t(l.product.name))}">${icon("ui-minus")}</button>${qtyText(l.qtyMilli)}<button data-act="tp:plus:${l.line}" aria-label="${esc(t("tp_add"))}: ${esc(t(l.product.name))}">${icon("ui-plus")}</button></span><span class="pr">${esc(money(l.product.price * l.qtyMilli / 1000))}</span></li>`).join("") || `<li class="empty">${esc(t("new_sale"))}</li>`}</ul>
    ${PART.basketHtml()}<div class="tot"><span>${esc(t("total"))}</span><strong>${esc(money(total()))}</strong></div>${second ? `<p class="second">${esc(t("second_currency", { amount: C.money(second.amount, second.currency), currency: cur }))}</p>` : ""}
    <div class="bact">${PART.moreHtml("mic")}<button class="primary" data-act="charge" ${S.cart.lines().length ? "" : "disabled"}>${esc(t("charge"))}</button></div></div></div>`;
}
function payScreen(): string {
  const methods: PaymentMethod[] = ["cash", "card", "mobile_money", "bank_transfer"];
  const l = last(); const failed = l && l.status === "failed";
  return `<div class="paybox"><h2>${esc(money(PART.asked() || CART.due() || total()))}</h2>${failed ? noticeHtml(t, { level: "error", text: t("failed_try_again"), how: t("fd_choose_other") }) : ""}<p class="note">${esc(t("not_proof"))}</p>${PART.payHtml()}
    <div class="methods">${methods.map((m) => { const ok = C.methodOk(m, S.realUser); return `<button class="method" data-act="method:${m}" ${ok ? "" : 'aria-disabled="true"'}>${icon(m === "cash" ? "ui-pay-wallet" : m === "card" ? "ui-pay-card" : m === "mobile_money" ? "ui-pay-mobile-money" : "ui-pay-bank")}<span>${esc(t(m))}</span>${ok ? "" : `<small>${esc(t("coming_soon"))}</small>`}</button>`; }).join("")}</div>
    ${PART.sell.tipHtml(PART.takes() || CART.due())}
    <button class="link" data-act="back">${esc(t("back"))}</button></div>`;
}
function cashScreen(): string {
  const pays = PART.takes() || CART.due(), tot = pays + PART.sell.tipOn(pays);
  return `<div class="paybox"><h2>${esc(t("tendered"))}</h2><div class="quick">${quickCash(tot, [500, 1000, 2000, 5000, 10000]).map((n) => `<button class="pill${S.tendered === n ? " on" : ""}" data-act="tender:${n}">${esc(money(n))}</button>`).join("")}</div>
    <p class="big">${esc(t("change"))}: <strong>${esc(S.tendered >= tot ? money(change(tot, S.tendered)) : "—")}</strong></p><button class="primary" data-act="paycash" ${S.tendered >= tot ? "" : "disabled"}>${esc(t("confirm"))}</button><button class="link" data-act="go:pay">${esc(t("back"))}</button></div>`;
}
function waitingScreen(): string {
  const l = last(); const st = l ? paymentState(l.status, S.online) : "sent";
  return `<div class="paybox center"><p class="big">${esc(money(l?.amount ?? total()))}</p><p>${esc(t("waiting_partner"))}</p>${chip(st === "cash" || st === "credit" ? "sent" : st)}<p class="note">${esc(t("not_proof"))}</p>${S.method === "card" ? `<p class="note">${esc(t("card"))}: ${esc(t("scan"))}</p>` : ""}<button class="link" data-act="back">${esc(t("cancel"))}</button></div>`;
}
// ADS UPDATE 79 (section 4 row 79.10): the idle home screen and after a sale on LynkPOS Free; the receipt line once the shop hosts it
const AD = { on: false, host: false, why: false, reported: false };
/** Without internet the till shows only what it was lent: a sample of 5 showings here, for 12 hours (ts/src/ads.ts AdHold). */
let HOLD: AdHold | null = null;
const adHeld = (): AdHold | null => { if (S.online) HOLD = null; else HOLD ??= new AdHold(5, Math.floor(Date.now() / 60_000) + 720); return HOLD; };
const SAMPLE_AD = (): Ad => ({ id: "sample-ad", text: t("ad_sample_text"), sample: true });
const adLook = (): AdLook => ({ t, esc, icon: (id) => icon(id) });
function adBlock(place: string, screen: string): string {
  const at = Math.floor(Date.now() / 60_000), held = adHeld(), where = `${place}:${screen}`;
  if (!mayShow(place, { screen, country_on: AD.on, hosting: AD.host, held: held?.for(where, at) ?? null, at })) return "";
  held?.show(where, at);
  return slotHtml(place, SAMPLE_AD(), adLook()) + (AD.why ? whyHtml(adLook()) : "") + (AD.reported ? `<p class="ad-why" role="status">${esc(t("ad_reported"))}</p>` : "");
}
const receiptAd = (): { label: string; text: string } | null =>
  mayShow("receipt_footer", { screen: "receipt", country_on: AD.on, hosting: AD.host }) ? { label: `${t("ad_sponsored")} · ${t("ad_sample")}`, text: SAMPLE_AD().text } : null;
function doneScreen(): string {
  const s = S.current; const l = last(); const confirmed = l ? mayShowConfirmed(l.status) || l.status === "cash_received" : !!s;
  const channels = receiptChannels(ent());
  return `<div class="paybox center"><span class="bigcheck">${icon("ui-check")}</span><h2>${esc(confirmed ? t("done") : t("st_sent"))}</h2><p class="big">${esc(money(s?.sale.total ?? 0))}</p>${s?.tendered !== undefined ? `<p>${esc(t("change"))}: ${esc(money(change(s.sale.total, s.tendered)))}</p>` : s?.give ? `<p>${esc(t("change"))}: ${esc(money(s.give))}</p>` : ""}
    <div class="row">${channels.includes("print") ? `<button data-act="print">${icon("ui-receipt")}${esc(t("print"))}</button>` : ""}${channels.includes("qr") ? `<button data-act="qr">${icon("ui-qr")}${esc(t("show_qr"))}</button>` : ""}${channels.includes("message") ? `<button data-act="msg">${icon("ui-bell")}${esc(t("send_receipt"))}</button>` : ""}</div>
    <div class="row"><button class="primary" data-act="new">${esc(t("new_sale"))}</button><button data-act="go:deliver">${icon("ui-chevron-right")}${esc(t("deliver"))}</button></div>${adBlock("pos_after_sale", "after_sale")}</div>`;
}
/** The panel's steps of a table, on a table opened for it. */
function tableState(x: string): void {
  S.type = "restaurant"; S.tab = "tables"; S.view = "main"; TABLES.shut(); const at = TABLES.tables.tables.find((y) => !y.closed), B = (a: string): void => { TABLES.act(`tb:${a}`); };
  if (at) B(`go:${at.id}`); else { B("sit:3"); B("open"); for (const p of CATALOG.filter((y) => y.station && !y.choices).slice(0, 2)) B(`dish:${p.id}`); } const id = TABLES.now(), t0 = TABLES.tables.get(id)!; if (TABLES.view === "bill") B("totable");
  if (x === "list") { B("close"); B("as:list"); } else B("as:plan"); if (x === "asks" || x === "list") { TABLES.tables.asked({ id: "ask-4", table: "4", at: nowSec(), dishes: [{ sku: t0.dishes[0]!.sku, qty: 2, seat: 1 }] }); B("close"); } if (x === "dish") B(`note:${t0.dishes[0]!.id}`); if (x === "guests") B("guests2"); if (x === "about") B(`tell:${CATALOG.find((p) => p.name === "p_soup")!.id}`); if (x === "house") B(`house:${t0.dishes[0]!.id}`); if (x === "waiter" || x === "hold") B(x);
  if (["bill", "paid", "cut"].includes(x)) { for (const c of [...new Set(t0.dishes.filter((d) => d.state === "waiting").map((d) => d.course))]) B(`send:${c}`); B("bill"); }
  if (x === "cut") B("cut"); if (x === "paid") { TABLES.tables.paid(id, t0.bills[0]!.id); TABLES.tables.tipFor(id, 200); TABLES.shut(); S.cart.clear(); B("paidlist"); } draw();
}
function tablesScreen(): string {
  const lim = restaurantLimits(ent());
  return `<div class="tables">${TABLES.view ? "" : `<h2>${esc(t("tables"))}</h2>`}${TABLES.html()}${TABLES.view ? "" : `<p class="note">${esc(kitchenOutput(lim) === "screen" ? t("kitchen") : t("printed_tickets"))}${lim.tableQrOrdering ? ` · ${esc(t("order_qr"))}` : ""}</p>`}</div>`;
}
function kitchenScreen(): string {
  return `<div class="kitchen"><h2>${esc(t("kitchen_queue"))}</h2>${kitchenOutput(restaurantLimits(ent())) === "screen" ? "" : `<p class="note">${esc(t("printed_tickets"))}</p>`}${TABLES.kitchenHtml()}</div>`;
}
function shiftScreen(): string {
  const sh = S.shift; const counted = Number(S.counted || 0);
  return `<div class="paybox"><h2>${esc(t("shift"))}</h2>${sh ? `${S.seen ? `<p>${esc(t("expected_cash"))}: <strong>${esc(money(sh.cash))}</strong></p>` : ""}<label>${esc(t("counted_cash"))} <input inputmode="numeric" id="counted" value="${esc(S.counted)}" data-filter="counted" ${S.seen ? `disabled data-why="shown"` : ""} aria-label="${esc(t("counted_cash"))}" placeholder="${esc(hintFor("amount", t, S.lang))}"></label>
    ${S.seen ? `<p>${esc(t("difference"))}: ${esc(money(counted - sh.cash))}</p>` : ""}<div class="row"><button class="${S.seen ? "" : "primary"}" data-act="countcash" ${S.seen ? "disabled" : ""}>${esc(t("count_cash"))}</button><button class="${S.seen ? "primary" : ""}" data-act="closeshift" ${S.seen ? "" : `disabled data-why="${esc(t("tp_count_first"))}"`}>${esc(t("close_shift"))}</button></div><p class="note">${esc(t(S.seen ? "difference_flagged" : "tp_count_first"))}</p>`
    : `<p>${esc(t("float_amount"))}</p><div class="quick">${[0, 2000, 5000, 10000].map((n) => `<button class="pill" data-act="openshift:${n}">${esc(money(n))}</button>`).join("")}</div>`}<button class="link" data-act="tab:business">${esc(t("back"))}</button></div>`;
}
function homeScreen(): string {
  const sm = daySummary(S.sales, COSTS); const best = insight(S.sales);
  return `<div class="home"><div class="cards"><div class="card"><span>${esc(t("today_sales"))}</span><strong>${esc(money(sm.total))}</strong><small>${sm.count}</small></div><div class="card"><span>${esc(t("today_profit"))}</span><strong>${esc(money(sm.profit))}</strong></div>
    <div class="card"><span>${esc(t("cash_in_drawer"))}</span><strong>${esc(STAFF.find(WHO)?.role === "cashier" && S.shift && !S.seen ? "–" : money(S.shift ? S.shift.cash : sm.cash))}</strong></div><div class="card"><span>${esc(t("insight"))}</span><strong>${esc(best ? t("best_seller", { name: best.name }) : t("no_sales_yet"))}</strong></div></div>
    <div class="row"><button class="primary" data-act="new">${esc(t("new_sale"))}</button><button data-act="go:shift">${esc(t(S.shift ? "count_cash" : "open_shift"))}</button><button data-act="go:dayclose">${esc(t("day_close"))}</button><button data-act="tp:open:back">${esc(t("tp_give_back"))}</button></div><p class="note">${esc(t("setup_done_in"))}</p>${S.sales.length ? "" : designedState("empty", t, DATA.statePictures, S.dark, { label: t("new_sale"), act: "new" })}${adBlock("pos_idle", "home")}</div>`;
}
function dayCloseScreen(): string {
  const sm = daySummary(S.sales, COSTS); const low = CATALOG.filter((p) => (S.levels[p.id] ?? 0) <= P(5)).map((p) => t(p.name));
  return `<div class="paybox"><h2>${esc(t("day_close"))}</h2><p>${esc(t("day_close_body", { sales: sm.count, total: money(sm.total), cash: money(sm.cash), confirmed: money(sm.confirmed), waiting: money(sm.waiting) }))}</p>
    <p>${esc(t("low_stock"))}: ${esc(low.join(", ") || "—")}</p><p class="note">${esc(sm.failed ? t("st_failed") + ": " + money(sm.failed) : t("nothing_unusual"))}</p><button class="link" data-act="tab:home">${esc(t("back"))}</button></div>`;
}
function stockScreen(): string {
  return `<div class="stocklist"><h2>${esc(t("stock"))}</h2><ul>${CATALOG.map((p) => { const lv = S.levels[p.id] ?? 0; return `<li><span class="nm">${esc(t(p.name))}</span><span>${qtyText(lv)}</span>${lv < 0 ? `<span class="neg-tag">${esc(t("negative_stock"))}</span>` : lv <= P(5) ? `<span class="low">${esc(t("low_stock"))}</span>` : ""}<button class="pill" data-act="count:${p.id}">${esc(t("count"))}</button></li>`; }).join("")}</ul></div>`;
}
function businessScreen(): string {
  const items: [string, string][] = [["shift", "shift"], ["dayclose", "day_close"], ["staff", "staff"], ["credit", "credit_book"], ["deliver", "deliveries"], ["group", "buy_together"], ["setup", "settings"], ["devices", "devices"], ["reports", "reports"], ["automations", "automations"], ["academy", "academy"]];
  return `<div class="biz"><h2>${esc(t("business"))}</h2><ul class="menu">${items.map(([k, w]) => `<li><button data-act="go:${k}">${esc(t(w))}${icon("ui-chevron-right")}</button></li>`).join("")}</ul>
    <p class="note">${esc(t("needs_registered_device"))} ${esc(webRule("sell", S.registered) === "ok" ? t("device_registered") : t("register_device"))}</p><p class="note">${esc(t("academy_hint"))}</p></div>`;
}
function staffScreen(): string {
  const people = ["sample_staff_1", "sample_staff_2"];
  return `<div class="paybox"><h2>${esc(t("staff"))}</h2><ul class="orders">${people.map((p) => { const at = S.clocked[p]; return `<li><span>${esc(t(p))}</span>${at ? `<span class="note">${esc(t("clocked_in", { name: t(p), when: C.clock(at) }))}</span><button class="pill" data-act="clockout:${p}">${esc(t("clock_out"))}</button>` : `<button class="pill" data-act="clockin:${p}">${esc(t("clock_in"))}</button>`}</li>`; }).join("")}</ul><button class="link" data-act="tab:business">${esc(t("back"))}</button></div>`;
}
function deliverScreen(): string {
  const e = deliveryEntitlement(ent(), ent()), quotes = pickQuotes(DPARTNERS, e.routing, S.prefer), used = S.deliveries.length;
  return `<div class="paybox"><h2>${esc(t("deliver"))}</h2>${S.online ? "" : noticeHtml(t, { level: "warning", text: t("online_only"), how: t("fd_go_online") })}
    ${e.routing ? `<div class="row"><button class="pill${S.prefer === "cheapest" ? " on" : ""}" data-act="prefer:cheapest">${esc(t("cheapest"))}</button><button class="pill${S.prefer === "fastest" ? " on" : ""}" data-act="prefer:fastest">${esc(t("fastest"))}</button></div>` : ""}
    <ul class="orders">${quotes.map((q) => `<li><span>${esc(t("partner_price", { partner: t(q.partnerId === "da" ? "partner_a" : "partner_b"), price: money(q.price), min: Math.round(q.etaS / 60) }))}</span><button class="pill" data-act="book:${q.partnerId}" ${S.online && mayRequestPartnerDelivery(used, e) ? "" : "disabled"}>${esc(t("book_delivery"))}</button></li>`).join("")}
      <li><span>${esc(t("own_rider"))} (${S.riders})</span><button class="pill" data-act="book:own" ${S.online && S.riders > 0 ? "" : "disabled"}>${esc(t("book_delivery"))}</button><button class="pill" data-act="addrider" ${mayAddRider(S.riders, e) ? "" : "disabled"}>+</button></li></ul>
    <ul class="orders">${S.deliveries.map((d) => `<li><span>${esc(d.partner)}</span><span>${esc(money(d.price))}</span>${chip(d.state)}</li>`).join("")}</ul><p class="note">${esc(t("proof_photo"))}</p><button class="link" data-act="tab:business">${esc(t("back"))}</button></div>`;
}
function groupScreen(): string {
  const g = S.group;
  return `<div class="paybox"><h2>${esc(t("buy_together"))}</h2><p>${esc(t("group_order", { total: money(g.total), target: money(g.target), when: C.date(Date.now() + 2 * 86400000) }))}</p>
    ${g.outcome ? `<p class="${g.outcome === "reached" ? "note" : "warn"}">${esc(t(g.outcome === "reached" ? "group_reached" : "group_failed"))}</p>` : g.joined ? `<p class="note">${esc(t("joined"))}</p>` : `<button class="primary" data-act="joingroup">${esc(t("join_group"))}</button>`}
    <div class="row"><button class="pill" data-act="closegroup:short">${esc(t("group_failed"))}</button><button class="pill" data-act="closegroup:reach">${esc(t("group_reached"))}</button></div>
    ${mayOpenGroup(S.tier) ? "" : `<p class="note">${esc(t("start_group_pro"))}</p>`}<button class="link" data-act="tab:business">${esc(t("back"))}</button></div>`;
}
function setupScreen(): string {
  const next = nextSetupStep(S.setup);
  return `<div class="paybox"><h2>${esc(t("settings"))}</h2><p class="note">${esc(t("setup_done_in"))}</p><ol class="orders">${SETUP_STEPS.map((st) => `<li><span>${esc(t(st === "locale_card" ? "locale_card" : st === "business_name" ? "name_business" : st === "business_type" ? "pick_type" : "first_product"))}</span>${S.setup.has(st) ? chip("confirmed") : st === next ? `<button class="pill" data-act="setup:${st}">${esc(t("next"))}</button>` : ""}</li>`).join("")}</ol>
    <button class="link" data-act="tab:business">${esc(t("back"))}</button></div>`;
}
function creditScreen(): string {
  return `<div class="paybox"><h2>${esc(t("credit_book"))}</h2><ul class="orders">${S.credit.map((c, i) => `<li><span>${esc(t("owes", { name: c.name, amount: money(c.owes) }))}</span><span class="note">${esc(t("due_on", { when: C.date(Date.now() + c.due * 86400000) }))}</span>
    <button class="pill" data-act="creditpay:${i}" ${c.owes ? "" : "disabled"}>${esc(t("record_payment"))}</button><button class="pill" data-act="remind:${i}" ${c.owes ? "" : "disabled"}>${esc(t("remind"))}</button></li>`).join("")}</ul>
    <button class="primary" data-act="sellcredit" ${S.cart.lines().length ? "" : "disabled"}>${esc(t("sell_on_credit"))}</button><button class="link" data-act="tab:business">${esc(t("back"))}</button></div>`;
}
function voiceScreen(): string {
  return `<div class="paybox center"><span class="bigcheck">${icon("ui-mic")}</span><h2>${esc(t("voice"))}</h2><p class="note">${esc(t("voice_hint"))}</p>${S.heard ? `<p>${esc(t("voice_heard", { text: S.heard }))}</p>` : ""}
    <div class="row"><button class="primary" data-act="listen">${icon("ui-mic")}${esc(t("voice"))}</button><button class="link" data-act="back">${esc(t("basket"))}</button></div></div>`;
}
function lockedScreen(): string {
  if (PICKING) return `<div class="lock">${staffPicker(STAFF.staff, t, (id) => icon(id))}</div>`;
  const me = STAFF.find(WHO);
  return `<div class="lock">${chatLine()}${brandMark(DATA.brand.places, "auth-onboarding", S.dark, "locklogo")}<p class="who">${lockWhoButton(me?.name ?? "", me?.role ?? "cashier", t, (id) => icon(id))}</p><h1>${esc(t("enter_pin"))}</h1>${PINNOTE ? noticeHtml(t, PINHARD ? { level: "error", text: PINNOTE, how: t("fd_ask_manager") } : { level: "warning", text: PINNOTE, how: t("fd_type_again") }) : S.idleTicks ? noticeHtml(t, { level: "info", text: t("locked_idle") }) : ""}<div class="dots">${Array.from({ length: STAFF.lengthOf(WHO) }, (_, i) => i).map((i) => `<i class="${S.pin.length > i ? "on" : ""}"></i>`).join("")}</div>
    <div class="soft">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-act="d${d}">${d}</button>`).join("")}<button data-act="clear" aria-label="${esc(t("cancel"))}">${icon("ui-arrow-left")}</button><button data-act="d0">0</button><button data-act="enter" aria-label="${esc(t("unlock"))}">${icon("ui-check")}</button></div><p class="hint">${esc(t("dk_pin_sample", { list: STAFF.staff.map((x) => `${t(`role_${x.role}`)} ${x.pin}`).join(", ") }))}</p>${me?.duress ? `<p class="hint">${esc(t("dk_duress_sample", { pin: me.duress }))}</p>` : ""}</div>`;
}
function page(): string {
  if (!S.unlocked) return lockedScreen(); const step = PART.view && (S.view === "main" || ["yes", "credit", "diff", "tipown", "foreign"].includes(PART.view)) ? PART.html() : "";
  const me = STAFF.find(WHO);
  return (me ? staffWhoRow(me.name, me.role, t, (id) => icon(id)) : "") + (step || unlockedPage());   // who is serving, with Lock (owner, 2026-11-25)
}
/** Lock now: the same as two minutes without use, by the person's own choice. */
/** The screen a panel button chose, opened once a correct PIN is typed (owner, 2026-11-26: the panel never skips the PIN). */
let THEN: (() => void) | null = null;
function lockNow(): void { S.unlocked = false; PART.shut(); TABLES.shut(); S.view = "locked"; S.pin = ""; PINNOTE = ""; THEN = null; LOG.emit("DeviceLocked", { device_id: "tablet", after_s: 0 }, "device", "accepted"); }
function unlockedPage(): string {
  switch (S.view) {
    case "pay": return payScreen(); case "cash": return cashScreen(); case "waiting": return waitingScreen(); case "done": return doneScreen();
    case "shift": return shiftScreen(); case "dayclose": return dayCloseScreen();
    case "staff": return staffScreen(); case "deliver": return deliverScreen(); case "group": return groupScreen(); case "setup": return setupScreen(); case "credit": return creditScreen(); case "voice": return voiceScreen();
    default: break;
  }
  switch (S.tab) {
    case "home": return homeScreen(); case "sell": return sellScreen(); case "stock": return stockScreen(); case "tables": return tablesScreen(); case "kitchen": return kitchenScreen();
    case "chats": return chatsScreen();
    case "business": return businessScreen() + appShortFooter(C);   // the one-line short footer inside apps (26 C)
    default: return `<div class="paybox"><h2>${esc(t(S.tab))}</h2><p class="note">${esc(t("sandbox_note"))}</p></div>`;
  }
}
function customerDisplay(): string {
  const cur = C.pack().currency;
  if (S.cdisplay === "welcome" || !S.unlocked || (S.cdisplay === "basket" && !S.cart.lines().length)) return `<div class="cwelcome">${brandMark(DATA.brand.places, "customer-welcome", S.dark, "cmark", 200)}<h2>${esc(t("welcome"))}</h2><p>${esc(t("sample_shop"))}</p></div>`;
  if (S.cdisplay === "thanks") return `<div class="cwelcome"><h2>${esc(t("thank_you_visit"))}</h2><p>${esc(money(S.current?.sale.total ?? 0))}</p></div>`;
  const second = secondCurrency(total(), cur, cur === "USD" ? "EUR" : "USD", fxEstimate(DATA.fx, DATA.fxDecimals));
  return `<div class="cbasket"><ul>${S.cart.lines().map((l) => `<li><span class="cwithpic">${PART.pic(l.product.id, true)}<span>${esc(t(l.product.name))}${l.chosen?.length ? ` (${esc(l.chosen.join(", "))})` : ""} × ${qtyText(l.qtyMilli)}</span></span><span>${esc(money(l.product.price * l.qtyMilli / 1000))}</span></li>`).join("")}${CART.offers().map(([n, x]) => `<li><span>${esc(n.startsWith("tp_") ? t(n) : n)}</span><span>${esc(money(-x))}</span></li>`).join("")}</ul><div class="ctot"><span>${esc(t("your_total"))}</span><strong>${esc(money(total()))}</strong></div>${second ? `<small>${esc(t("second_currency", { amount: C.money(second.amount, second.currency), currency: cur }))}</small>` : ""}${S.cdisplay === "pay" && S.method !== "cash" ? `<p class="cpay">${icon("ui-qr")} ${esc(t("pay_by_qr"))}</p>` : ""}${S.tier === "free" && S.cdisplay !== "pay" ? `<small class="pb">${esc(t("powered_by"))} LynkOmni</small>` : ""}</div>`;   // never on the payment step (powered_by rule)
}

/** A counter tablet is made with a touch screen only (catalog/devices.v1.json wall-tablet, dual-screen-pos): its screen carries that interface. */
const DM = new DeviceMode(DEVICES, "wall-tablet");
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A): the connect request, the disconnected and locked screens,
 *  practice mode, key tones and vibration, the hardware helper and the delivery menu. */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "pos.counter_tablet", "Counter tablet", { short_side: 800, touch: true, camera: true, speaker: true, device_print: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.keepQr = (address, label) => qrSvg(address, label, esc);   // "To their LynkOmni account" (70.16): the customer scans it
KIT.role = () => STAFF.find(WHO)?.role ?? null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
function draw(): void {
  if (TABLES.busy() && !PART.view && !["pay", "cash"].includes(S.view)) { TABLES.drop(); PART.took(); }   // the payment of a table's bill was left
  const dv = document.getElementById("cDevice"); if (dv) dv.innerHTML = deviceChoiceHtml(DM, t);   /* how this device is used (owner, 2026-11-26) */ drawScreen(); KW.after($("#screen").querySelector(".app") as HTMLElement); wireFields($("#screen"), fieldCtx()); if (!S.unlocked) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
function drawScreen(): void {
  const screen = $("#screen"), app = screen.querySelector(".app") as HTMLElement; DM.apply(screen);
  screen.classList.toggle("light", !S.dark); screen.classList.toggle("dark", S.dark); screen.classList.toggle("lowlit", DSH.pictures); applyRoot(screen, W);
  const cs = $("#cscreen"); cs.classList.toggle("light", !S.dark); cs.classList.toggle("dark", S.dark); applyRoot(cs, W);
  applyLayout(app, counterLayout()); document.querySelector(".counter")?.setAttribute("data-turn", TURN);
  app.innerHTML = `${top(t("sample_shop"))}<div class="mid">${S.unlocked && ["main", "shift", "dayclose"].includes(S.view) ? tabBar() : ""}<div class="body">${page()}</div></div>${S.flash ? `<div class="toast" role="status">${esc(S.flash)}</div>` : ""}${DSH.overlay()}`;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  cs.innerHTML = customerDisplay(); chatToEnd(app);
}
function act(a: string): void {
  if (S.unlocked && !LIMITED && CC.act(a, t)) { S.lastInput = Date.now(); draw(); return; }
  S.lastInput = Date.now();
  if (a.startsWith("ad:why:")) { AD.why = !AD.why; draw(); return; }
  if (a.startsWith("ad:report:")) { AD.reported = true; draw(); return; }
  const [k = "", v = "", v2 = ""] = a.split(":");
  if (!S.unlocked) {
    if (k.startsWith("d") && k.length === 2) S.pin = (S.pin + k[1]).slice(0, STAFF.lengthOf(WHO));   // this person's PIN length, never a digit more
    else if (k === "clear") S.pin = S.pin.slice(0, -1);
    else if (k === "staff" && v === "change") PICKING = true;
    else if (k === "staff" && v === "pick") { WHO = v2; PICKING = false; S.pin = ""; PINNOTE = ""; }
    if ((k === "enter" || S.pin.length === STAFF.lengthOf(WHO)) && S.pin) {
      const r = STAFF.signIn(WHO, S.pin, Date.now()); S.pin = "";
      if (r.ok) { S.unlocked = true; S.view = "main"; LIMITED = r.view === "limited"; S.tab = LIMITED || S.type !== "restaurant" ? "sell" : "tables"; PINNOTE = "";
        const go = THEN; THEN = null; if (go && !LIMITED) go();   // the screen chosen in the panel, never past a duress PIN
        const n = STAFF.pathsOut(S.online ? ["internet"] : []); for (let i = 0; i < n; i++) LOG.emit("DuressSignalled", { device_id: "tablet", person: WHO, path: "internet", at: Date.now() }, "server", "accepted"); }
      else { PINNOTE = r.reason === "wrong" ? t("wrong_pin") : r.reason === "wait" ? t("dk_wait", { s: r.seconds ?? 0 }) : t("dk_hard_locked"); PINHARD = r.reason !== "wrong" && r.reason !== "wait";
        if (r.reason === "hard_locked") LINES = raiseLocal(LINES, "device_hard_locked", t("dk_hard_locked"), Date.now()); }
    }
    draw(); return;
  }
  if (a === "gate:lock") { lockNow(); draw(); return; }
  if (a === "platecam") { CAM.view().toggle(); draw(); return; }
  if (PART.act(a)) { S.cdisplay = S.cart.lines().length ? "basket" : "welcome"; if (PART.goesOn()) S.view = "pay"; const said = PART.said(); if (said) toast(said); else draw(); return; }
  if (TABLES.act(a)) { draw(); return; }
  const prod = CATALOG.find((p) => p.id === v);
  switch (k) {
    case "tab": S.tab = LIMITED ? "sell" : pick([...TABS[S.type]] as Tab[], v, "home"); S.view = "main";   /* the duress view only sells */ PART.shut(); TABLES.shut(); if (S.tab === "sell") S.cdisplay = S.cart.lines().length ? "basket" : "welcome"; break;
    case "cat": S.cat = pick(["all", "food", "drinks", "home"], v, "all"); break;
    case "add": if (prod) { if (PART.tap(prod)) break; S.cart.add(prod); S.cdisplay = "basket"; if (CART.why) { toast(PART.refused()); return; } } break;
    case "charge": if (webRule("sell", S.registered) !== "ok") { toast(t("needs_registered_device")); return; } if (PART.ready()) { S.view = "pay"; S.cdisplay = "basket"; } break;
    case "method": { const m = pick(["cash", "card", "mobile_money", "bank_transfer"] as PaymentMethod[], v, "cash"); if (!C.methodOk(m, S.realUser)) { toast(t("coming_soon")); return; } S.method = m; if (m === "cash") { const part = PART.takes(); if (!part) break; S.view = "cash"; S.tendered = part + PART.sell.tipOn(part); } else { S.cdisplay = "pay"; pay(m); return; } break; }
    case "tender": S.tendered = Math.max(0, Number(v) || 0); break;
    case "paycash": try { pay("cash", S.tendered); return; } catch (e) { toast((e as PosError).reason ?? "error"); return; }
    case "go": S.view = pick(SUBVIEWS, v, "main"); if (!(SUBVIEWS as string[]).includes(v)) { toast(t(pick(["devices", "reports", "automations", "academy"], v, "devices"))); } break;
    case "clockin": S.clocked[v] = Date.now(); LOG.emit("ClockedIn", { clock_id: newId(), employee_id: newId() }); break;
    case "clockout": delete S.clocked[v]; LOG.emit("ClockedOut", { clock_id: newId(), employee_id: newId() }); break;
    case "prefer": S.prefer = v === "fastest" ? "fastest" : "cheapest"; break;
    case "addrider": if (mayAddRider(S.riders, deliveryEntitlement(ent(), ent()))) S.riders += 1; break;
    case "book": { if (!S.online) break; const own = v === "own", q = DPARTNERS.find((x) => x.partnerId === v); const d = { id: newId(), partner: own ? t("own_rider") : t(v === "da" ? "partner_a" : "partner_b"), price: own ? 0 : q?.price ?? 0, state: "sent" as UserState };
      S.deliveries.unshift(d); LOG.emit("DeliveryRequested", { delivery_id: d.id, order_id: newId(), own_rider: own, price: d.price, currency: C.pack().currency, ...(own ? {} : { partner_id: v }) });
      window.setTimeout(() => { d.state = S.fail ? "failed" : "accepted"; LOG.emit(S.fail ? "DeliveryFailed" : "DeliveryAccepted", S.fail ? { delivery_id: d.id, reason_code: "partner_declined" } : { delivery_id: d.id, partner_reference: own ? "own-rider" : `SBXD-${d.id.slice(-6)}` }, "server"); draw(); }, reducedMotion() ? 300 : 1500); break; }
    case "joingroup": S.group.joined = true; S.group.total += 2_000_000; LOG.emit("GroupOrderJoined", { group_id: newId(), order_id: newId(), amount: 2_000_000, currency: C.pack().currency }); break;
    case "closegroup": { const out = v === "reach" ? "reached" : groupOutcome(S.group.total, S.group.target + 10_000_000); S.group.outcome = out; LOG.emit(out === "reached" ? "GroupOrderReached" : "GroupOrderFailed", { group_id: newId() }, "server"); if (!chargedWhen(out)) S.group.joined = false; break; }
    case "setup": if ((SETUP_STEPS as readonly string[]).includes(v)) S.setup.add(v); break;
    case "creditpay": { const c = S.credit[Number(v)]; if (c && c.owes) { LOG.emit("CustomerCreditPaid", { payment_id: newId(), credit_id: newId(), amount: c.owes, currency: C.pack().currency, method: "cash" }); if (S.shift) S.shift.cash += c.owes; c.owes = 0; } break; }
    case "remind": toast(t("reminder_sent")); return;     // sent by chat or SMS only to a customer who agreed to reminders
    case "sellcredit": { if (!PART.ready()) { S.view = "main"; S.tab = "sell"; break; } const s = recordSale(); { const cid = newId(); CART.took({ payment_id: cid, method: "credit", amount: CART.due() }); CART.answered(cid, true); } const name = "Aline"; LOG.emit("CustomerCreditRecorded", { credit_id: newId(), customer_id: newId(), sale_id: s.sale.sale_id, amount: s.sale.total, currency: C.pack().currency }); const c = S.credit.find((x) => x.name === name); if (c) c.owes += s.sale.total; S.cart.clear(); S.current = null; break; }
    case "voice": S.view = "voice"; S.heard = ""; break;
    case "listen": { const phrase = "two bags of rice, one soap"; S.heard = phrase; const lines = parseVoice(phrase, CATALOG.map((p) => ({ id: p.id, name: t(p.name).replace(/ \d.*$/, "") }))); for (const [id, q] of lines) { const p = CATALOG.find((x) => x.id === id); if (p) S.cart.add(p, q); } if (!lines.length) toast(t("nothing_understood")); break; }
    case "back": S.view = "main"; S.cdisplay = S.cart.lines().length ? "basket" : "welcome"; break;
    case "new": newSale(); return;
    case "print": printReceipt(); break;
    case "qr": KIT.toAccount(); break;   // the customer scans it into their own account
    case "msg": LOG.emit("ReceiptDelivered", { sale_id: S.current?.sale.sale_id, channel: "message", by_automation: "receipt-delivery" }, "server"); toast(t("receipt_sent")); return;
    case "openshift": { const f = Math.max(0, Number(v) || 0); S.shift = { id: newId(), float: f, cash: f }; CART.float(f); LOG.emit("ShiftOpened", { shift_id: S.shift.id, float_amount: f, currency: C.pack().currency }); break; }
    case "countcash": if (S.shift && /\d/.test(S.counted)) { S.seen = true; const c = Math.max(0, Number(S.counted) || 0); const id = newId(); LOG.emit("CashCounted", { count_id: id, shift_id: S.shift.id, kind: "spot", counted_cash: c, expected_cash: S.shift.cash, currency: C.pack().currency }); if (c !== S.shift.cash) LOG.emit("CashDifferenceFlagged", { count_id: id, difference: c - S.shift.cash, currency: C.pack().currency }, "server"); toast(t(c === S.shift.cash ? "no_difference" : "difference_flagged")); return; } break;
    case "closeshift": if (S.shift && S.seen) { const h = S.shift, c = Math.max(0, Number(S.counted) || 0); PART.counted(c - h.cash, (why) => { LOG.emit("ShiftClosed", { shift_id: h.id, counted_cash: c, expected_cash: h.cash, currency: C.pack().currency }); CART.shut(c, why); S.shift = null; S.counted = ""; S.seen = false; S.view = "main"; S.tab = "home"; }); } break;
    case "count": if (prod) { LOG.emit("StockCounted", { count_id: newId(), product_id: prod.id, counted_milli: Math.max(S.levels[prod.id] ?? 0, 0), device_view_milli: S.levels[prod.id] ?? 0 }); S.levels = { ...S.levels, [prod.id]: Math.max(S.levels[prod.id] ?? 0, 0) }; toast(t("saved")); return; } break;
    default: break;
  }
  draw();
}

function bindPanel(): void {
  const set = (id: string, text: string): void => { const el = document.getElementById(id); if (el) el.textContent = text; };
  set("pTry", t("try_it")); set("pHelp", `${t("sandbox_note")} PIN 1234.`); set("pCond", t("conditions")); set("lOnline", t("internet")); set("lFail", t("provider_declines")); set("lType", t("business_type")); set("lPlan", t("plan"));
  set("lCountry", t("country")); set("lReal", t("real_user")); set("lPractice", t("practice_mode")); set("lDark", t("dark_screen")); set("lAds", t("ad_sponsored")); set("lAdHost", t("ad_sponsored") + ": " + t("receipt")); set("lTurn", t("screen_turn")); { const o = ($("#cSize") as HTMLSelectElement).options; o[0]!.textContent = t("turn_sideways"); o[1]!.textContent = t("turn_upright"); } set("lLang", t("language")); set("pLog", t("event_log"));
  $("#cType").innerHTML = BUSINESS_TYPES.map((x) => `<option value="${x}" ${x === S.type ? "selected" : ""}>${esc(t(`type_${x}`))}</option>`).join("");
  $("#cPlan").innerHTML = TIERS.map((x) => `<option value="${x}" ${x === S.tier ? "selected" : ""}>${esc(t(`card_${x}`))}</option>`).join("");
  $("#cCountry").innerHTML = C.options(t("sample_country"));
  ($("#cCountry") as HTMLSelectElement).value = S.country || DATA.packOrder[0] || "";
  $("#cLang").innerHTML = W.options(t("long_text_test"), t("rtl_test")); ($("#cLang") as HTMLSelectElement).value = S.lang;
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  bindPanel(); draw(); startTrail();
  document.addEventListener("click", (e) => { const tg = e.target as HTMLElement, b = tg.closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("aria-disabled")) return;
    const a = b.dataset["act"] ?? ""; if (b.classList.contains("dsh-scrim") && tg.closest("[data-stop]")) return; if (DSH.act(a)) return; act(a); });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.target as HTMLElement).id === "chIn") { act("cc:send"); e.preventDefault(); return; } if (S.unlocked || DSH.panel || DSH.firstRun) DSH.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { DSH.input(e.target as HTMLInputElement); const el = e.target as HTMLInputElement; if (el.dataset["tp"] && PART.input(el.dataset["tp"], el.value)) return; if (el.dataset["tb"] && TABLES.input(el.dataset["tb"], el.value)) return; if (el.dataset["filter"] === "counted") { S.counted = plain(el.value).replace(/\D/g, ""); } CC.input(el.dataset["in"] ?? "", el.value); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (PART.file(el)) return; if (el.dataset["plring"] === undefined || !mayRing()) return; savePrefs({ counter: el.checked }); draw(); });
  $("#cOnline").addEventListener("change", (e) => { S.online = (e.target as HTMLInputElement).checked; draw(); });
  $("#cFail").addEventListener("change", (e) => { S.fail = (e.target as HTMLInputElement).checked; });
  $("#cReal").addEventListener("change", (e) => { S.realUser = (e.target as HTMLInputElement).checked; draw(); });
  $("#cPractice").addEventListener("change", (e) => { S.practice = (e.target as HTMLInputElement).checked; TILL.practice = S.practice; draw(); });
  $("#cDark").addEventListener("change", (e) => { S.dark = (e.target as HTMLInputElement).checked; draw(); });
  $("#cAds").addEventListener("change", (e) => { AD.on = (e.target as HTMLInputElement).checked; AD.why = false; AD.reported = false; draw(); });
  $("#cAdHost").addEventListener("change", (e) => { AD.host = (e.target as HTMLInputElement).checked; draw(); });
  $("#cSize").addEventListener("change", (e) => { TURN = (e.target as HTMLSelectElement).value === "upright" ? "upright" : "sideways"; draw(); fitToWidth($("#rig"), TURN === "upright" ? 774 : 1046); });
  $("#cType").addEventListener("change", (e) => { S.type = pick(BUSINESS_TYPES, (e.target as HTMLSelectElement).value, "shop"); S.tab = S.type === "restaurant" ? "tables" : "home"; S.view = "main"; draw(); });
  $("#cPlan").addEventListener("change", (e) => { S.tier = pick(TIERS, (e.target as HTMLSelectElement).value, "plus"); draw(); });
  $("#cCountry").addEventListener("change", (e) => { S.country = pick(DATA.packOrder, (e.target as HTMLSelectElement).value, S.country); draw(); });
  $("#cLang").addEventListener("change", (e) => { const v = (e.target as HTMLSelectElement).value; S.lang = v in DATA.i18n || v === "xx" || v === "xx-rtl" ? v : "en"; bindPanel(); draw(); });
  $("#scanKey").addEventListener("click", () => { if (S.unlocked) scan(); });
  $("#tapzone").addEventListener("click", () => { if (S.unlocked && S.view === "pay") act("method:card"); });
  $("#tearBtn").addEventListener("click", () => { $("#paperWrap").classList.add("torn"); window.setTimeout(() => { $("#paperWrap").hidden = true; }, 500); });
  $("#stateButtons").innerHTML = ["locked", "sell", "pay", "cash", "done", "tables", "kitchen", "shift", "dayclose", "stock", "business", "staff", "deliver", "group", "setup", "credit", "voice", "chats", "chat-new", "chat-open", "chat-files", ...["more", "any", "find", "line", "note", "buyer", "tiles", "tipown", "cut", "held", "pick", "how", "notax", "swap", "sales", "holdname", "outs", "newbuyer", "item", "itemform", "picture", "picture-small", "gift", "club", "orders", "free", "price", "empties", "seller", "foreign"].map((x) => `till-${x}`), ...["list", "open", "house", "waiter", "hold", "bill", "paid", "asks", "dish", "guests", "about", "cut"].map((x) => `table-${x}`)].map((k) => `<button type="button" data-state="${k}">${esc(k)}</button>`).join("");
  $("#stateButtons").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-state]"); if (!b) return; const k = b.dataset["state"] ?? ""; S.lastInput = Date.now(); DSH.settle();
    if (k === "locked") { S.unlocked = false; S.pin = ""; THEN = null; draw(); return; }
    const go = (): void => { PART.shut(); if (k.startsWith("table-")) { tableState(k.slice(6)); return; } if (k.startsWith("till-")) { if (!S.cart.lines().length) S.cart.add(CATALOG[0]!); S.tab = "sell"; S.view = "main"; const x = k.slice(5); if (x.startsWith("picture")) { tpPictureState(PART, CATALOG.find((p) => p.name === "p_soup")!.id, x === "picture-small"); draw(); return; } if (x === "pick") { PART.tap(CATALOG.find((p) => p.name === "tp_tshirt")!); draw(); return; } if (x === "club") { const b = BUYERS[2]!; TILL.buyer(CART.id, b); REWARDS.join(b.id, b.name, true, "2026-12-29"); } PART.act(x === "free" || x === "price" ? `tp:line1:${S.cart.lines()[0]!.line}` : "tp:close"); PART.act(x === "line" ? `tp:line1:${S.cart.lines()[0]!.line}` : `tp:open:${x}`); draw(); return; } if (k.startsWith("chat")) { CC.threads = []; CC.open = ""; if (k === "chat-files") phoneFiles(); else kioskWrites(); S.view = "main"; S.tab = k === "chat-new" ? "sell" : "chats"; if (k === "chat-open" || k === "chat-files") CC.act(`cc:open:${CC.threads[0]!.id}`, t); draw(); return; } if (["sell", "stock", "tables", "kitchen", "business"].includes(k)) { if (k === "tables" || k === "kitchen") S.type = "restaurant"; S.tab = k as Tab; S.view = "main"; } else { if (!S.cart.lines().length && CATALOG[0]) S.cart.add(CATALOG[0]); if (k === "done") { S.view = "cash"; S.tendered = total(); pay("cash", S.tendered); return; } S.view = pick(["pay", "cash", "shift", "dayclose", "staff", "deliver", "group", "setup", "credit", "voice"] as View[], k, "main"); if (k === "cash") S.tendered = total(); } draw(); };
    if (S.unlocked && !LIMITED) { go(); return; }
    if (S.unlocked) lockNow();   // never out of the quiet duress view: lock, then a normal PIN
    S.view = "locked"; PICKING = false; THEN = go; draw(); });
  window.setInterval(tick, 400);
  fitToWidth($("#rig"), 1046);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
