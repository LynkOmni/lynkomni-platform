/** LynkOmni Business app on a phone or a tablet (blueprint 41 E, with 5, 7, 42 C, 42 I and 44 L row 3). Draws an original LynkOmni
 *  phone (or tablet) and runs the Business app inside it exactly as 41 E lays it out: getting in (sign in, choose the business,
 *  register this device, the language and region card, the setup checklist, the first sale), the top bar (emblem, screen title,
 *  connection chip, notifications, account), tabs by business type (a side rail on a tablet), Sell with every payment method and
 *  receipt, today's sales, shifts, practice mode, Stock, Chats and every Business section and setting. Every screen is listed in
 *  catalog/business-app.v1.json with its address; tests/test_business_app.py checks the emulator shows each one. Rules come from
 *  ts/src/pos.ts, merchant.ts, business.ts and agent.ts; payments and the cloud are sandboxes (test money only).
 *  Draft until a designer reviews it. Built into one offline HTML file by web/build.mjs; colours only from the design tokens. */
import { wireCardDrag } from "../../../ts/src/carddrag.js";
import { StatusDemo } from "../../../ts/src/statussay.js";
import { copyFieldHtml, copyIconHtml } from "../../../ts/src/copyfield.js";
import type { sampleAdverts } from "../../../ts/src/adpagesview.js";
import type { studioFile } from "../../../ts/src/adstudio.js";
import type { AdPages, AdpHost, AdpLook } from "../../../ts/src/adpagesview.js";
import { qrSvg } from "../../../ts/src/qr.js";
import { SHARED_PAGES, sampleShared, sharedPage, sharedTitle, sharedAct, sharedInput, plansLimitsHtml } from "../../../ts/src/sharedview.js";
import type { PlansPage, PpLook, PpProduct } from "../../../ts/src/planspage.js";
import type { saverDoor } from "../../../ts/src/saverdoor.js";
import type { SaverTool, SxLook } from "../../../ts/src/savertoolview.js";
import type { SharedLook, SharedPage, ConsentLink } from "../../../ts/src/sharedview.js";
import { hintFor } from "../../../ts/src/hints.js";
import { logoInitialsHtml, skeletonHtml } from "../../../ts/src/placeholder.js";
import { phoneFieldHtml, wireFields, countryNamer, phoneValue, phoneDisplay, type FieldCtx } from "../../../ts/src/fields.js";
import { codeFieldHtml, resendWait, asciiDigits } from "../../../ts/src/codefield.js";
import { signUpHtml, signInHtml, recoverHtml, lostPhoneHtml, waysStart, waysAct, waysInput, waysTyped, stepUpHtml, stepUpOpen } from "../../../ts/src/waysview.js";
import { OwnRoles } from "../../../ts/src/ownroles.js";
import { ACCESS_KINDS, AccessGate, BASE_ROLES, accessState, deviceAccessHtml, permissionsPageHtml, pmRoleChange, teamRolesHtml } from "../../../ts/src/permissions.js";
import type { Access, AccessState, PmPerson } from "../../../ts/src/permissions.js";
import type { WaysLook } from "../../../ts/src/waysview.js";
import { outsideShown } from "../../../ts/src/waysin.js";
import { brandSettingsHtml, brandStart, brandAct, brandInput, brandPicture, brandColourFrom, fitBox, trimBox, smallerSize } from "../../../ts/src/brandview.js";
import { avatarHtml, setBrandPlaceholders } from "../../../ts/src/avatar.js";
import { BRANDING } from "../../../ts/src/branding.generated.js";
import type { BrandPic } from "../../../ts/src/brandview.js";
import { tokens } from "../../../ts/src/tokens.js";
import { palette } from "../../../ts/src/branding.js";
import { emailFieldHtml } from "../../../ts/src/emailfield.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { eyeMoneyHtml } from "../../../ts/src/eye.js";
import { LiveTill } from "../../../ts/src/tilllive.js";
import { TablePart } from "../../../ts/src/tablepart.js";
import { TillCart, tcItem, tcShop } from "../../../ts/src/tillcart.js";
import type { TcItem } from "../../../ts/src/tillcart.js";
import { TillPart } from "../../../ts/src/tillpart.js";
import { Cart, PosError, change, formatMoney, lineTotal, paymentPayload, paymentState, qtyText, quickCash, salePayload, uuid7 } from "../../../ts/src/pos.js";
import type { PaymentMethod, PaymentPayload, PaymentStatus, Product, SalePayload, UserState } from "../../../ts/src/pos.js";
import { adjust, afterSale, canChangeSettings, canSeeProfit, counted, daySummary, homeBlocks, insight, maySync, mode, pending, stockAlerts, stockState } from "../../../ts/src/merchant.js";
import type { DaySale, Levels, Link, Role, StockItem } from "../../../ts/src/merchant.js";
import { CHAT_FILTERS, COUNT_KINDS, FIRST_PRODUCT_WAYS, HUB, PAY_WAYS, REMOVE_REASONS, RETURN_REASONS, SETTINGS, SETUP_CHECKLIST, STOCK_FILTERS, TABS, THREAD_ACTIONS, VOID_REASONS,
  creditNeedsCustomer, moveStock, nextChecklistStep, parseVoice, payWay, receiptOptions, returnLine, secondCurrency, fxEstimate, splitCheck, stockFilter, webRule } from "../../../ts/src/business.js";
import type { BusinessType, ChecklistStep, PosEntitlement, Entity, Workspaces } from "../../../ts/src/business.js";
import { workspaceTabs, workspaceWord } from "../../../ts/src/business.js";
import { Tracking } from "../../../ts/src/tracking.js";
import type { View as TrackView } from "../../../ts/src/tracking.js";
import { REGISTER } from "../../../ts/src/tracking.generated.js";
import { trackerHtml, trackerLine } from "../../../ts/src/trackview.js";
import { AGENT_SERVICES, COLLECTION_KINDS, FINANCE_PRODUCTS, combinedLimits, commission, floatForecastDays, limitCheck, lowFloat, mayHandOverCash } from "../../../ts/src/agent.js";
import type { AgentState, Limits } from "../../../ts/src/agent.js";
import { TEST_LANGS, esc, newId, pick, pseudo, publicId, randomBelow, randomBytes, toastGone } from "../../../ts/src/emulator.js";
import { ADS } from "../../../ts/src/ads.generated.js";
import { brandMark, markFor } from "../../../ts/src/brand.js";
import { shortFooterHtml } from "../../../ts/src/footer.js";
import { check, handleFieldHtml, HANDLE_LABEL } from "../../../ts/src/usernames.js";
import { kitchenOutput, restaurantLimits } from "../../../ts/src/restaurant.js";
import type { BrandPlaces } from "../../../ts/src/brand.js";
import { DeviceShell, screenArticles } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { Reservations } from "../../../ts/src/reservations.js";
import { practiceShop } from "../../../ts/src/hwlive.js";
import { practicePrinting, printingAct, printingHtml } from "../../../ts/src/printview.js";
import { dvState, hardwareAct, hardwarePageHtml } from "../../../ts/src/hwview.js";
import { driverFallback, driverState, needsInstall } from "../../../ts/src/drivers.js";
import { DRIVERS } from "../../../ts/src/drivers.generated.js";
import { DeviceMode, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { bell } from "../../../ts/src/notify.js";
import type { Line } from "../../../ts/src/notify.js";
import { StaffGate, StaffLock, cardFormFields, cardName, cardWord, decideOffline, knowledgeFor, packDay, needsManager } from "../../../ts/src/devicekit.js";
import { PeopleHub, devicesCard, doorWhere, setupCard, surveyCard } from "../../../ts/src/peoplehub.js";
import { EmulatorPanelDesk, panelPath, panelView } from "../../../ts/src/emulatorpanel.js";
import type { PanelLook } from "../../../ts/src/emulatorpanel.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { QueueVideo } from "../../../ts/src/queuevideo.js";
import { pairCode, pairCodeAt, quCDisplayView, quCounterView, quCountersView, quDevicesView, quKioskView, quPublicView, quReceptionView, quReportsView, quScreenView, quSecName, quSectionsView, quSetupView, quTicketsView, quReadIn } from "../../../ts/src/queuedesk.js";
import type { QuLook, QuPlan } from "../../../ts/src/queuedesk.js";
import { svBuilderView, svCDisplayView, svDevicesView, svKioskView, svPhoneView, svPlanView, svResearchView, svResultsView, svRewardsView, svScreenView, svSurveysView, svTasksView } from "../../../ts/src/surveydesk.js";
import type { SvLook, SvPlan } from "../../../ts/src/surveydesk.js";
import { doorSamples, atDoor, checkInsView, checkersView, devicesView, eventsView, leaveView, peopleView, registerView, reportsView, shiftsView, visitorsView, wasThisYou } from "../../../ts/src/attenddesk.js";
import type { AtLook, AtPlan, AtTier } from "../../../ts/src/attenddesk.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { LeaveGuard, ScreenTrail, wireSystemBack } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { passDeskHtml, psDesk } from "../../../ts/src/passview.js";
import type { PsLook } from "../../../ts/src/passview.js";
import { WorkApps, waSample, workAppsHtml } from "../../../ts/src/workapps.js";
import { SuggestHost, sgCardHtml, sgCentreHtml } from "../../../ts/src/suggestview.js";
import { sgLinksFor } from "../../../ts/src/suggest.js";
import type { SgLook } from "../../../ts/src/suggestview.js";
let TRAIL: ScreenTrail<Place> | null = null;   // Back and Forward (set up by startTrail once the app has drawn)
import { quickCreateButton, quickCreateHtml, tabsHtml } from "../../../ts/src/appshell.js";
import type { BarLook } from "../../../ts/src/appshell.js";
import { NAV } from "../../../ts/src/navigation.generated.js";
import { isFocus } from "../../../ts/src/navigation.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout } from "../../../ts/src/turn.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import { routeSupport } from "../../../ts/src/chat.js";
import { chatDigest, chatToEnd, codeWords, inboxRowHtml, muteHtml, playChat, prepareSend, setChatPictures, threadHtml } from "../../../ts/src/chatview.js";
import type { ChatField, ChatLook, ChatMsg } from "../../../ts/src/chatview.js";
import { TRUST } from "../../../ts/src/assisttrust.generated.js";
import { certainty, guard, remember, warning, work } from "../../../ts/src/assisttrust.js";
import { answerHtml, askButtonHtml, controlsHtml, previewHtml, stoppedHtml, warningLineHtml, acrossHtml } from "../../../ts/src/assistview.js";
import { sharedMay, sharedBaseRole } from "../../../ts/src/shared.js";
import type { LaLook } from "../../../ts/src/assistview.js";
import { watchNames, namesChoice, namesAct, nameById, nameOpened, welcomeCard, welcomeAct, forFamily, iconOf } from "../../../ts/src/names.js";
import { NAME_INFO_KEYS } from "../../../ts/src/nameinfo.js";
import { OFFICE_PAGES, WORK_PAGES } from "../../../ts/src/officepages.js";
import type { OfficeService, WorkService } from "../../../ts/src/officepages.js";
import { outAddressHtml } from "../../../ts/src/outlink.js";
import type { OfficeView } from "../../../ts/src/officeview.js";
import type { WorkView } from "../../../ts/src/workview.js";
import type { pfInvoicerFor } from "../../../ts/src/portlive.js";
import type { AttendPlace } from "../../../ts/src/attendplace.js";
import { late, lateReady, madeLater, whenLate } from "../../../ts/src/later.js";
import type { MeshDemo } from "../../../ts/src/meshdemo.js";
import type { DdLook, DeskDemo } from "../../../ts/src/deskdemo.js";
import type { OtOrder, OutsideDesk, otSample } from "../../../ts/src/outsideview.js";
import { paymentOptions } from "../../../ts/src/payments.js";
import type { CartDemo, CpLook } from "../../../ts/src/cartdemo.js";
import { spAct, spCardHtml, spInput, spNew, spNewForm } from "../../../ts/src/screenplan.js";
import { LiveArrivals, abAct, abNewForm, abStaffHtml, abWall } from "../../../ts/src/arriveboard.js";
import { ScreenShow, ssAct, ssInput, ssManageHtml, ssNewForm, ssToday } from "../../../ts/src/screenshow.js";
import type { OcFull, OcLook, OcStay } from "../../../ts/src/occupancylive.js";
import type { PublicDemo } from "../../../ts/src/marketpublic.js";
import { LiveVisits } from "../../../ts/src/visitorlive.js";
import { quJourneysHtml } from "../../../ts/src/queuejourneys.js";
import { QueueRulesPage } from "../../../ts/src/queuerulesview.js";
import type { QueueManagePage } from "../../../ts/src/queuemanageview.js";
import type { TimecardPage } from "../../../ts/src/timecardview.js";
import type { AttendInsidePage } from "../../../ts/src/attendinsideview.js";
import type { VisitDesk } from "../../../ts/src/visitdesk.js";
import type { AttendPlanPage } from "../../../ts/src/attendplanview.js";
import { QueueCounterPage } from "../../../ts/src/queuecounterview.js";

interface BuildData {
  people: { attend: Record<AtTier, AtPlan>; queue: Record<AtTier, QuPlan>; survey: Record<AtTier, SvPlan> };
  storefront?: { tiers: string[]; prices_usd: Record<string, number>; share_bps: Record<string, number>; min_age: number };
  icons: Record<string, string>;
  brand: { body: string; receipt: string; places: BrandPlaces; identity?: import("../../../ts/src/brand.js").IdentityPictures };
  pictures: { offLight: string; offDark: string; offAlt: string };
  agentPicture: { light: string; dark: string };
  states: Record<string, { label: string; meaning: string }>;
  /** Every country pack, the neutral sample pack first (Step 0): the chooser never opens on a real country. */
  packs: Record<string, CountryPack>;
  packOrder: string[];
  i18n: Record<string, { native: string; dir: "ltr" | "rtl"; texts: Record<string, string> }>;
  entitlements: Record<string, PosEntitlement>;
  fx: Record<string, number>; fxDecimals: Record<string, number>;
  screens: { id: string; path: string; items: string[] }[];
  /** LynkPOS standard monthly prices in USD by tier, from services/billing.py FAMILIES (locked prices, version 3). */
  plans: number[];
  automations: { id: string; level: string }[];
  /** the shared parts (CONNECT UPDATE 71.3): limits per tier from billing and the links that need the business's consent */
  saverPlans: PpProduct[];
  planLimits: Record<string, Record<string, Record<string, number | null>>>;
  consentLinks: ConsentLink[];
  /** LynkAssist's questions a month by tier, from billing FEATURES (null: no limit) */
  assistLimits: Record<string, number | null>;
  taxBp: Record<string, number>;
  /** who the app is for (catalog/workspaces.v1.json): a person, a company or an organisation */
  workspaces: Workspaces;
}
interface CountryPack {
  code: string; name: string; currency: string; tz: string; locale: string; sample: boolean; card_networks: string[]; wallets: string[]; providers: string[];
  ready: Record<string, { ok: boolean; message: string }>;
  services: { service: string; name: string; icon: string; state: "available" | "coming_soon" }[];
}
declare const DATA: BuildData & { sgFamilies: Record<string, { name: string; from_cents: number }> };
/** The country the emulator shows. Read from the country pack and the provider ledger; nothing about a country lives in this code. */
const pack = (): CountryPack => DATA.packs[S.country] ?? DATA.packs[DATA.packOrder[0] ?? ""] as CountryPack;

type Tab = "home" | "sell" | "stock" | "chats" | "business" | "services" | "float" | "invoices" | "customers" | "tables" | "kitchen" | "books";
/** One name per screen of the register (catalog/business-app.v1.json), plus the in-between steps of a flow. */
type View = "main" | "basket" | "pay" | "cash" | "momo" | "split" | "credit" | "waiting" | "done" | "receipt" | "off" | "sales" | "sale" | "shift" | "practice"
  | "item" | "add" | "received" | "count" | "remove" | "move" | "suppliers" | "reorder" | "marketplace" | "labels" | "import" | "thread" | "svc" | "deliveries" | "delivery"
  | "notifications" | "account" | "hub" | "setting" | "cashcheck"
  | "storefront" | "sflistings" | "sfnew" | "sfstock" | "sfchats" | "sfpayouts" | "driver" | "brand";
/** Agent point mode (blueprint 42 C and 42 I): the sample partners are sandbox partners; the float sits in the agent's own
 *  account at each partner and is only read from it. The device asks; the partner alone confirms. */
interface Partner { id: string; name: string; float: number; limits: Limits; bps: number }
interface AgentReq { id: string; partner: string; service: string; number: string; amount: number; fee: number; commission: number; state: AgentState; ref: string; reason: string; at: number; outlet: string; receipt: string }
interface Invoice { id: string; number: string; customer: string; amount: number; state: UserState }
const PARTNERS: Partner[] = [{ id: newId(), name: "partner_a", float: 400_000, limits: { per_transaction: 200_000, per_day: 2_000_000 }, bps: 100 }, { id: newId(), name: "partner_b", float: 30_000, limits: { per_transaction: 100_000, per_day: 1_000_000 }, bps: 120 }];
const AGENT_ALL = [...AGENT_SERVICES, ...COLLECTION_KINDS, ...FINANCE_PRODUCTS] as const;
interface Ev { n: number; type: string; origin: "device" | "server"; payload: unknown; sync: UserState; at: number }
interface Sale extends DaySale { till?: string; at: number; tendered?: number; customer?: string; note?: string; returned: number }
/** A message as the chat part draws it (ts/src/chatview.ts); text that is a word key (support_welcome, ch_*) is translated when drawn. */
interface Msg extends Omit<ChatMsg, "choices" | "state"> { state: UserState; lang?: string; choices?: string[] }
/** A conversation (LOCNV-; cid is its uuid in the events). Live signs live only here, never in an event. */
interface Thread { id: string; cid: string; name: string; msgs: Msg[]; unread: number; order: boolean; assigned: string; lang: string; support?: boolean;
  sign?: { sign: string; author: string; vars?: Record<string, string | number> }; muted?: string | null; unreadFrom?: string; reason?: string; person?: boolean;
  /** the LynkSupport person on the chat now (display name only; CHAT IDENTITY 119) */
  agent?: { name: string; supervisor?: boolean } }
interface Item extends TcItem, StockItem { unit: string; variants: string[]; branch: string; supplier: string }
interface Customer { id: string; name: string; owes: number }
/** A delivery booked from a sale: the shop's own rider or a partner; its steps come from the tracking engine. */
interface Delivery { id: string; pid: string; order: string; receipt: string; own: boolean; timer: number }
interface Staff { id: string; name: string; role: Role; pin: boolean }
interface Notice { id: string; key: string; vars: Record<string, string | number>; at: number; read: boolean; kind?: string; request?: string; doneBy?: string; acked?: boolean }

/** Screen words: English in strings.en.json, every other language from the packs in i18n/<lang>.json (translated by Claude and
 *  checked by tools/translation/claude_packs.py), all embedded by web/build.mjs so every language works offline. */
const PACKS = DATA.i18n;
const EN: Record<string, string> = PACKS.en?.texts ?? {};

const P = (milli: number): number => milli * 1000;
const CATALOG: Item[] = ([
  ["Rice 1 kg", 1500, 1150, "food", 10, "6001234500017", "kg", "main", "s1"], ["Sugar 1 kg", 1400, 1100, "food", 8, "6001234500024", "kg", "main", "s1"], ["Beans 1 kg", 1200, 900, "food", 10, "6001234500031", "kg", "main", "s1"],
  ["Cooking oil 1 L", 3200, 2600, "food", 5, "6001234500048", "l", "main", "s2"], ["Bread", 1000, 700, "food", 6, "6001234500055", "pc", "main", "s2"], ["Eggs, tray of 30", 4500, 3800, "food", 3, "6001234500062", "pc", "north", "s2"],
  ["Milk 500 ml", 600, 420, "drinks", 10, "6001234500079", "pc", "main", "s2"], ["Water 1.5 L", 700, 450, "drinks", 12, "6001234500086", "pc", "main", "s1"], ["Soda 300 ml", 500, 330, "drinks", 12, "6001234500093", "pc", "north", "s1"],
  ["Tea leaves 100 g", 900, 600, "drinks", 5, "6001234500109", "pc", "main", "s1"], ["Soap bar", 500, 320, "home", 6, "6001234500116", "pc", "main", "s2"], ["Matches, pack", 300, 180, "home", 10, "6001234500123", "pc", "north", "s2"],
] as const).map(([name, price, cost, category, reorder, barcode, unit, branch, supplier]) => { const id = newId(); return { id, productId: id, name, price, cost, category, reorderAtMilli: P(reorder), barcode, unit, variants: [], branch, supplier }; });
const START: Levels = Object.fromEntries(CATALOG.map((p, i) => [p.id, P([24, 6, 30, 2, 12, 1, 20, 36, 40, 15, 18, 50][i] ?? 0)]));
const COSTS = Object.fromEntries(CATALOG.map((p) => [p.id, p.cost]));
const NOTES = [500, 1000, 2000, 5000, 10000];
const BUSINESSES = ["Sample shop", "Sample shop, north branch"];
const BRANCHES = ["main", "north"];
const SUPPLIERS = [{ id: "s1", name: "Sample mill" }, { id: "s2", name: "Sample drinks company" }];
const DEVICE = "MP";
const CODE = "123456";
const ago = (min: number): number => Date.now() - min * 60_000;
const CUSTOMERS: Customer[] = [{ id: newId(), name: "Aline", owes: 0 }, { id: newId(), name: "Eric", owes: 4500 }, { id: newId(), name: "Grace", owes: 0 }];
const THREADS: Thread[] = [
  { id: publicId("CNV"), cid: newId(), name: "LynkSupport", unread: 0, order: false, assigned: "", lang: "en", support: true, reason: "assistant_first",
    msgs: [{ id: newId(), author: "assistant", out: false, text: "support_welcome", at: ago(600), state: "accepted", choices: ["ch_c_order", "ch_c_payment", "ch_c_person"] }] },
  { id: publicId("CNV"), cid: newId(), name: "Aline", unread: 1, order: false, assigned: "", lang: "fr", reason: "least_busy",
    msgs: [{ id: newId(), author: "customer", out: false, text: "Do you have cooking oil today?", at: ago(12), state: "accepted", lang: "fr", card: { kind: "product", label: "Cooking oil 1 L" } }] },
  { id: publicId("CNV"), cid: newId(), name: "Eric", unread: 1, order: true, assigned: "", lang: "en", reason: "rule",
    msgs: [{ id: newId(), author: "customer", out: false, text: "Can you keep 2 trays of eggs for me until 5 pm?", at: ago(40), state: "accepted", card: { kind: "order", label: "ORD" } }] },
  { id: publicId("CNV"), cid: newId(), name: "Grace", unread: 0, order: false, assigned: "me", lang: "en", reason: "rule",
    msgs: [{ id: newId(), author: "customer", out: false, text: "Thank you for the delivery!", at: ago(180), state: "accepted" }, { id: newId(), author: "business", out: true, text: "You are welcome. See you soon.", at: ago(175), state: "confirmed", times: { written: ago(175), sent: ago(175), accepted: ago(175), confirmed: ago(170) } }] },
];
for (const th of THREADS) if (th.unread) th.unreadFrom = th.msgs[th.msgs.length - th.unread]?.id;
const SAVED_REPLIES = ["reply_open", "reply_kept", "reply_thanks"];
const TIERS = ["free", "plus", "pro", "max"] as const;

const S = {
  screen: "phone" as "phone" | "code" | "signup" | "recover" | "enrol" | "choose" | "locale" | "setup" | "app", tab: "home" as Tab, view: "main" as View, sheet: false,
  size: "phone" as "phone" | "side" | "tablet" | "web", tier: "free" as (typeof TIERS)[number],
  btype: "shop" as BusinessType, business: 0, setupDone: new Set<string>(), setupSkipped: new Set<string>(), shopName: "", firstWay: "",
  svc: "bills" as string, partner: PARTNERS[0]?.id ?? "", number: "", amount: "", reqs: [] as AgentReq[], req: "", cashIn: 150_000, usedToday: 0, outlet: "all", outletList: ["Main outlet", "Market outlet"], cashChecks: new Set<string>(),
  lang: "en", theme: "light" as "light" | "dark", link: "good" as Link, forced: false, realUser: false, country: "", outcome: "confirm" as "confirm" | "fail" | "silent",
  role: "owner" as Role, perms: { staffSeeProfit: false }, phoneCc: {} as Record<string, string>, codeSent: [] as number[], phone: "", code: "", input: "", note: "", flash: "", category: "all", search: "",
  cart: new Cart(), current: null as Sale | null, sales: [] as Sale[], events: [] as Ev[], levels: { ...START } as Levels, flagged: new Set<string>(),
  branchLevels: {} as Record<string, Record<string, number>>,
  saleNote: "", customer: "", parts: [] as { way: string; amount: number }[], receiptWay: "",
  selected: "", reason: "", returnQty: 1, restock: true,
  shift: null as null | { id: string; float: number; openedAt: number }, countKind: "day_end" as (typeof COUNT_KINDS)[number], practice: false, practiceFloat: 50_000,
  stockFilter: "all" as (typeof STOCK_FILTERS)[number], branch: "all", moveTo: "north", addWay: "scan", countMode: "full" as "full" | "partial",
  threads: THREADS, thread: "", draft: "", chatFilter: "all" as (typeof CHAT_FILTERS)[number], showOriginal: false, chatWarn: [] as string[], chatDetails: "", chatBack: 0, lastChatSound: 0,
  product: "", qty: 1, notified: new Set<string>(), receiptNo: 0, lastSync: 0, ticks: 0, enrolled: false,
  hub: "", setting: "", notices: [] as Notice[], staff: [{ id: newId(), name: "Owner", role: "owner", pin: true }, { id: newId(), name: "Aline", role: "cashier", pin: true }] as Staff[],
  orders: [] as { id: string; supplier: string; lines: number; state: "draft" | "sent" }[], shared: new Set<string>(), passport: false, englishOnce: false,
  invoices: [] as Invoice[], devices: [] as { id: string; name: string; revoked: boolean }[], runs: [] as { auto: string; at: number }[], autoOff: new Set<string>(),
  toggles: new Set<string>(["n_sales", "n_stock", "n_chats", "pin_lock", "idle_lock", "receipt_qr", "ads_never_protected"]), username: "", userDraft: "", takenNames: new Set<string>(["sampleshop"]),
  ask: "", answer: "", clockedIn: false, clockId: "", staffPhone: "", supplier: "s1", lynkTail: "7715",
  entity: "company" as Entity, kind: "business", deliveries: [] as Delivery[], delivery: "", qc: false, qcOrder: null as string[] | null, qcArr: false,
};
/** Shared staff till (owner rule 2026-11-24): when a phone or tablet is a till that staff share (Business settings, Lock), it opens on
 *  the staff PIN lock: each person signs in with their own PIN, so every sale and cash count is tied to a person; it locks after two
 *  minutes without use; 8642 is the cashier's sample duress PIN (the quiet limited view: selling for cash and the receipt only, while
 *  the alert leaves silently). Samples only: a real device keeps a slow salted hash in its encrypted database. */
const TILL = new StaffLock([
  { person: "c1", name: "Aline", role: "cashier", pin: "1234", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(TILL, { t: (k, v) => t(k, v), icon: (id) => icon(id), device: "merchant-phone", online: () => online(), redraw: () => draw(), onLock: () => TRAIL?.clear("staff_lock"),
  emit: (type, payload, origin) => { emit(type, payload, origin ?? "device"); } });
GATE.open = true;                                                   // only a shared staff till locks; the owner's own phone does not
const staffTill = (): boolean => S.toggles.has("staff_till");
/** One till, one basket (ts/src/tillcart.ts), with the sample shop's offer and its code. The shop sets both in Tills and prices. */
const nowSell = (): number => Math.floor(Date.now() / 1000), sellBy = (): string => (staffTill() ? GATE.who : TILL.staff.find((x) => x.role === S.role)?.person ?? TILL.staff[0]!.person);
/** What the kitchen knows of each thing on the menu: its station, its course and what is in it (sample values; a shop sets them in Tills and prices). */
const MENU: Record<string, Partial<TcItem>> = { Bread: { station: "kitchen", course: 1, allergens: ["gluten"] }, "Eggs, tray of 30": { station: "kitchen", course: 2, allergens: ["eggs"] }, "Milk 500 ml": { station: "bar", course: 1, allergens: ["milk"] }, "Water 1.5 L": { station: "bar", course: 1, allergens: [] }, "Soda 300 ml": { station: "bar", course: 1, allergens: [] } };
const SERVICE_LINE: TcItem = { id: newId(), name: "tb_service", price: 0, category: "service", no_offers: true };   // the service charge is a line of its own on a table's bill
const SELL = new LiveTill(tcShop({ items: [...CATALOG, SERVICE_LINE], people: TILL.staff, currency: "", offers: [{ id: "tp_s_offer", kind: "n_for", from: 0, to: 9e9, skus: [CATALOG.find((p) => p.name === "Bread")!.id], n: 3, price: 2400 }, { id: "SAVE10", kind: "percent", from: 0, to: 9e9, bp: 1000, code: "SAVE10" }] }), "MP", nowSell);
const BASKET = new TillCart(SELL, () => [...CATALOG, { ...SERVICE_LINE, name: t("tb_service") }], sellBy); S.cart = BASKET;
/** Tables on the waiter's phone, the same part as on the counter (ts/src/tablepart.ts); the sample house adds 10 % from six guests on. */
let AT_TABLE = false;   // the payment on screen is a table's bill
const TABLES: TablePart = new TablePart(BASKET, CATALOG.filter((p) => MENU[p.name]).map((p) => tcItem({ ...p, ...MENU[p.name] })), (sku) => CATALOG.find((p) => p.id === sku)?.price ?? null, {
  t: (k, v) => t(k, v), icon: (id) => icon(id), money: (n) => money(n), name: (id) => CATALOG.find((p) => p.id === id)?.name ?? t(id), clock: (ms) => clock(ms), now: nowSell, who: sellBy, id: () => newId(), service: SERVICE_LINE.id,
  limits: () => { const l = restaurantLimits(ent()); return { tables: l.tables, split: l.splitBills }; }, emit: (type, payload) => { emit(type, payload); }, second: (run, done) => PART.second(run, done), manager: (p) => ["manager", "owner"].includes(TILL.find(p)?.role ?? ""), buttons: () => ({ primary: "primary", ghost: "ghost", link: "ghost" }),
  pay: (n) => { AT_TABLE = true; PART.asks(n); S.input = ""; if (PART.ready()) { S.tab = "sell"; S.view = "pay"; } }, resumed: (cart) => { S.current = cart ? S.sales.find((x) => x.till === cart) ?? null : null; } }, { bp: 1000, from_guests: 6 });
const PART: TillPart = new TillPart(BASKET, { t: (k, v) => t(k, v), icon: (id) => icon(id), money: (n) => money(n), name: (id) => (id.startsWith("tp_") ? t(id) : CATALOG.find((p) => p.id === id)?.name ?? id), staff: TILL, who: sellBy, now: nowSell, clock: (ms) => clock(ms), decimals: () => 0, digits: (x) => x, buttons: () => ({ primary: "primary", ghost: "ghost", link: "ghost" }),
  gaveBack: (id, sku, qty, amount, why) => {
    const s = S.sales.find((x) => x.till === id), l = s?.sale.lines.find((x) => x.product_id === sku); if (!s || !l) return; const shelf = why !== "damaged";
    emit("ReturnRecorded", { return_id: newId(), sale_id: s.sale.sale_id, lines: [{ line_no: l.line_no, product_id: sku, quantity_milli: qty, restock: shelf, refund_amount: amount }], refund_total: amount, reason_code: why === "damaged" ? "defective" : why === "wrong_item" ? "wrong_item" : "price_error", currency: pack().currency });
    if (shelf) S.levels = { ...S.levels, [sku]: level(sku) + qty }; s.returned += amount;
  } });
/** In the quiet duress view only selling for cash and the receipt work (identity/device_access.py DURESS_VIEW). */
const DURESS_ACTS = new Set(["add", "cash", "cat", "dec", "inc", "newsale", "paycash", "receipt", "scan", "way", "view", "tab"]);
function duressBlocks(k: string, v: string): boolean {
  if (!DURESS_ACTS.has(k)) return true;
  return (k === "way" && v !== "cash") || (k === "tab" && v !== "sell") || (k === "view" && !["main", "cash", "done", "receipt"].includes(v));
}
/** MASTER UPDATE section 3 in the Business app: the register-driven bell with role routing and "Done by", Ask the owner,
 *  LynkAssist's owner controls and history, the owner's thresholds and summary, remote lock and wipe, and "Get a card". */
const M3 = {
  filter: "all", lastOpened: 0,
  requests: [] as { id: string; action: string; by: string; role: Role; amount: number; sale: string; state: "asked" | "approve" | "deny"; kind?: "round"; items?: number }[],
  areasOff: new Set<string>(), askFirst: new Set<string>(), standing: new Set<string>(), history: [] as { action: string; state: string; at: number; by: string }[],
  cashDiff: 500, stockLow: 5, discountBps: 1000, summary: { period: "day", channel: "email", consent: false },
  devState: {} as Record<string, "" | "lock_sent" | "locked" | "wipe_confirm" | "wipe_sent">, integrity: false,
  card: { group: "prepaid", tier: "edge", state: "" as "" | "sent" | "confirmed", list: [{ group: "prepaid", tier: "edge", last4: "4242" }] as { group: string; tier: string; last4: string }[] },
};
/** Notices raised before the register carried them map to their message kind (catalog/messages.v1.json). */
const NOTICE_KIND: Record<string, string> = { n_agent_confirmed: "agent_confirmed", n_below_zero: "stock_negative", n_cash_difference: "cash_difference", n_day_closed: "day_close_ready",
  n_staff_request: "staff_request", n_device_integrity: "device_integrity", n_large_void: "large_void", n_duress: "duress_alert", n_assist_done: "assist_fix_done" };
const ACT_LABEL: Record<string, string> = { approve: "ntf_act_approve", deny: "ntf_act_deny", open: "ntf_act_open" };
const bellLines = (): Line[] => S.notices.map((n): Line => {
  const kind = n.kind ?? NOTICE_KIND[n.key] ?? "sync_retried";
  const acts = n.request && M3.requests.find((r) => r.id === n.request)?.state === "asked" ? ["approve", "deny"] : kind === "device_integrity" || kind === "large_void" ? ["open"] : [];
  return { nid: n.id, kind, title: t(n.key, n.vars), at: n.at, read: n.read, seen: n.at <= M3.lastOpened, acknowledged: n.acked, ...(n.doneBy ? { doneBy: n.doneBy } : {}), actions: acts.map((a) => ({ id: a, label: t(ACT_LABEL[a] ?? a) })) };
});
/** Every tracked thing on this phone (deliveries, kitchen orders, payments, agent requests) follows the shared engine (ts/src/tracking.ts). */
const TRK = new Tracking(REGISTER);

const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const isTest = (): boolean => (TEST_LANGS as readonly string[]).includes(S.lang);
const t = (k: string, vars: Record<string, string | number> = {}): string => {
  const en = EN[k] ?? k, raw = isTest() ? pseudo(en) : PACKS[S.lang]?.texts[k] ?? en;
  return raw.replace(/\{(\w+)\}/g, (m, v: string) => (v in vars ? String(vars[v]) : m));
};
const locale = (): string => `${isTest() ? "en" : S.lang}-${pack().code}`;
const money = (n: number): string => formatMoney(n, pack().currency, locale());
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const clock = (ms: number): string => new Intl.DateTimeFormat(locale(), { timeZone: pack().tz, hour: "2-digit", minute: "2-digit" }).format(ms);
const reduced = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
const online = (): boolean => mode(S.link, S.forced) === "online";
const ent = (): PosEntitlement => DATA.entitlements[S.tier] ?? {};
/** A payment way works when it needs no partner, or its partner is signed for the chosen country (the provider ledger, via the pack). */
const wayOk = (id: string): boolean => { const w = payWay(id); if (!w || !w.provider) return true; if (!S.realUser) return true; return pack().ready[w.provider]?.ok ?? pack().ready[w.method]?.ok ?? false; };
const item = (id: string): Item | undefined => CATALOG.find((p) => p.id === id);
const level = (id: string): number => S.levels[id] ?? 0;
const unread = (): number => S.threads.reduce((a, th) => a + th.unread, 0);
const unreadNotices = (): number => S.notices.filter((n) => !n.read).length;
const shop = (): string => S.shopName || BUSINESSES[S.business] || "";
const toast = (msg: string): void => { S.flash = msg; draw(); window.setTimeout(() => { S.flash = ""; toastGone(); }, 1600); };
const notice = (key: string, vars: Record<string, string | number> = {}, extra: Partial<Notice> = {}): void => { S.notices.unshift({ id: newId(), key, vars, at: Date.now(), read: false, ...extra }); };
/** Every automation run is shown in history with "Why did this happen?" (45 D); ids come from catalog/automations.v1.json. */
const run = (auto: string): void => { if (!S.autoOff.has(auto)) S.runs.unshift({ auto, at: Date.now() }); };
const key = (id: string): string => id.replace(/-/g, "_");
/** A language's name in the reader's language, from the browser (no name table in the file). */
const langName = (code: string): string => { try { return new Intl.DisplayNames([isTest() ? "en" : S.lang], { type: "language" }).of(code) ?? code; } catch { return code; } };
const cust = (id = S.customer): Customer | undefined => CUSTOMERS.find((c) => c.id === id);
const total = (): number => PART.asked() || S.cart.total();   // a table's bill asks for its own amount only
/** The address of the screen shown (41 B deep links), from the register. */
function address(): string {
  const id = screenId(), p = DATA.screens.find((s) => s.id === id)?.path ?? "/";
  if (p.startsWith("account.")) return p;
  const dl = S.deliveries.find((x) => x.id === S.delivery) ?? S.deliveries[0];
  return `app.lynkomni.com${p.replace("{product_id}", S.product || "new").replace("{LOCNV}", S.thread || "").replace("{LODLV}", dl?.pid ?? "")}`;
}

// ---- event log and the simulated cloud --------------------------------------------------------------------------
/** Practice mode (7): a clearly marked training copy; nothing it does is real and nothing is sent. */
function emit(type: string, payload: unknown, origin: "device" | "server" = "device"): Ev {
  const e: Ev = { n: S.events.length + 1, type, origin, payload, sync: origin === "server" ? "accepted" : "queued", at: Date.now() };
  if (S.practice) return e;
  S.events.unshift(e); TRK.apply({ type, payload: payload as Record<string, unknown>, at: e.at / 1000 }, "me"); drawLog(); return e;
}
/** LynkAttend, LynkQueue and LynkSurvey on this phone (ts/src/peoplehub.ts): the same engine as LynkPOS, writing to this log. */
const PH = new PeopleHub((type, payload, origin) => { emit(type, payload, origin); }, Date.now, DATA.people.attend, DATA.people.queue, DATA.people.survey);
PH.currency = () => pack().currency;
/** The Emulator Panel (EMULATOR UPDATE, build section 3A): the overall panel in the business settings and each service's own panel
 *  (ts/src/emulatorpanel.ts), on the sandbox devices of this business. */
const EMP = new EmulatorPanelDesk(EMULATOR_REGISTER, (type, payload, origin) => { emit(type, payload, origin); });
const EM_PAGES: Record<string, { family: string | null; back: string }> = { emulators: { family: null, back: "view:main" }, sell_emulators: { family: "lynkpos", back: "view:main" },
  stock_emulators: { family: "lynkstock", back: "view:main" }, attendance_emulators: { family: "lynkattend", back: "hub:attendance" }, queue_emulators: { family: "lynkqueue", back: "hub:queue" },
  survey_emulators: { family: "lynksurvey", back: "hub:survey" } };
const EM_SCREEN: Record<string, string> = Object.fromEntries(Object.entries(EM_PAGES).map(([id, p]) => [p.family ?? "", id]));
const SERVICE_PATH = (family: string): string => (DATA.screens.find((s) => s.id === EM_SCREEN[family])?.path ?? "/business/emulators").replace(/\/emulators$/, "");
const empLook = (): PanelLook => ({ t, icon, online: online(), mayManage: S.role === "owner" || S.role === "manager", tier: S.tier, clock, money: (c) => formatMoney(c, "USD", locale()),
  familyName: (f) => EMULATOR_REGISTER.names[f] ?? f, go: (f) => `hub:${EM_SCREEN[f ?? ""] ?? "emulators"}` });
function emulatorPage(id: string): string {
  const pg = EM_PAGES[id]; if (!pg) return "";
  EMP.service = pg.family; EMP.tier = S.tier;
  const path = panelPath(pg.family, EMP.side, SERVICE_PATH);
  return `${topBar(t("emp_bar"), pg.back)}<div class="body">${webNote()}${panelView(EMP, empLook(), !pg.family, path)}${flash()}</div>`;
}
/** LynkAttend in full (ts/src/attenddesk.ts): each sub-page of app.lynkomni.com/attendance, its title and what draws it. */
const atLook = (): AtLook => ({ t, icon, clock, money: (c) => formatMoney(c, "USD", locale()), online: online(), partner: !S.realUser, mayManage: S.role === "owner" || S.role === "manager" });
const SPEAK = { t: (lang: string) => (k: string, vars: Record<string, string | number> = {}): string => (isTest() ? t(k, vars) : (PACKS[lang]?.texts[k] ?? PACKS["en"]?.texts[k] ?? k).replace(/\{(\w+)\}/g, (m, v: string) => (v in vars ? String(vars[v]) : m))),
  dir: (lang: string): "ltr" | "rtl" => (S.lang === "xx-rtl" ? "rtl" : isTest() ? "ltr" : PACKS[lang]?.dir ?? "ltr"), code: (lang: string): string => (isTest() ? "en" : lang), own: (): string => S.lang, native: (lang: string): string => PACKS[lang]?.native ?? lang };
/** The door of each place of work on LynkMap, and whether this device stands at it (ts/src/attendplace.ts): only the answer is kept. */
const ATP: AttendPlace = madeLater<AttendPlace>((): AttendPlace => { const p = new (late<typeof AttendPlace>("AttendPlace"))({ t, ns: "atp", slot: "atp", places: OV.places, root: () => document.getElementById("display"), draw: () => draw(), may: () => S.role === "owner" || S.role === "manager",
  who: () => S.role, now: Date.now, clock, devices: () => PH.att.devices.filter((d) => !d.locked), mine: () => PH.att.deviceId }); p.sample([["Riverside", [-1_303_200, 36_848_600], 50]]); return p; });
/** The timecards of LynkAttend (ts/src/timecardview.ts, a later part). */
let TC_PAGE: TimecardPage | null = null; const tcPage = (): TimecardPage => (TC_PAGE ??= new (late<typeof TimecardPage>("TimecardPage"))(PH.att, { look: () => atLook(), locale, tz: () => pack().tz }));
/** The plan of LynkAttend (ts/src/attendplanview.ts, a later part): shifts, patterns, leave, groups and managers. */
let AP_PAGE: AttendPlanPage | null = null; const apPage = (): AttendPlanPage => (AP_PAGE ??= new (late<typeof AttendPlanPage>("AttendPlanPage"))(PH.att, { look: () => atLook(), locale, tz: () => pack().tz, country: () => pack().code, place: shop }));
let AI_PAGE: AttendInsidePage | null = null; const aiPage = (): AttendInsidePage => (AI_PAGE ??= new (late<typeof AttendInsidePage>("AttendInsidePage"))(PH.att, { look: () => atLook(), locale, dir: () => SPEAK.dir(S.lang), tz: () => pack().tz, places: () => [{ id: PH.att.placeId, name: BUSINESSES[0]! }, { id: "north", name: BUSINESSES[1]! }], recs: () => { const here = new Set(PH.att.recs.map((r) => r.id)), away = PH.att.people[3]?.id; return tcPage().stays().map((r) => (r.person === away && !here.has(r.id) ? { ...r, place: "north" } : r)); } }));
const insideLook = (): AtLook => (lateReady() ? { ...atLook(), inside: { fire: () => aiPage().fireHtml(), events: () => aiPage().eventsHtml(), devices: () => aiPage().devicesHtml(), places: () => aiPage().placesHtml(), report: () => aiPage().reportHtml() } } : atLook());
const planLook = (): AtLook => ({ ...atLook(), ...(lateReady() ? { plan: { shifts: () => apPage().shiftsHtml(), leave: () => apPage().leaveHtml(), groups: () => apPage().groupsHtml() } } : {}) });
const attendPlaceHtml = (): string => { if (!lateReady()) { whenLate(() => draw()); return skeletonHtml("cards", t("loading")); } return ATP.html(); };
const AT_PAGES: Record<string, { title: string; draw: () => string }> = {
  attendance_people: { title: "ppl_people", draw: () => peopleView(PH.att, planLook()) }, attendance_new: { title: "ppl_at_register", draw: () => registerView(PH.att, atLook()) },
  attendance_check_ins: { title: "ppl_at_check_ins", draw: () => checkInsView(PH.att, atLook()) + wasThisYou(PH.att, atLook()) }, attendance_visitors: { title: "ppl_at_visitors", draw: () => (visitSample(), lateReady() ? visitDesk().html() : (whenLate(() => draw()), "")) + visitorsView(PH.att, lateReady() ? { ...insideLook(), visits: () => "" } : atLook()) },
  attendance_checkers: { title: "ppl_checkers", draw: () => checkersView(PH.att, atLook()) }, attendance_shifts: { title: "ppl_at_shifts", draw: () => shiftsView(PH.att, planLook()) },
  attendance_leave: { title: "ppl_at_leave", draw: () => leaveView(PH.att, planLook()) }, attendance_events: { title: "ppl_at_events", draw: () => eventsView(PH.att, insideLook()) },
  attendance_devices: { title: "ppl_at_door_devices", draw: () => devicesView(PH.att, insideLook()) + attendPlaceHtml() + `<div data-item="att_add_device">${devicesCard(PH, "attendance", DEVICES, t, icon, mayAddDevice())}</div>` },
  attendance_door: { title: "ppl_door_title", draw: () => atDoor(PH.att, atLook(), SPEAK, true) + wasThisYou(PH.att, atLook()) + `<p class="sub">${doorSamples(PH.att, t).map((x) => esc(x)).join("<br>")}</p>` },
  attendance_reports: { title: "ppl_reports", draw: () => reportsView(PH.att, { ...insideLook(), ...(lateReady() ? { cards: () => tcPage().html() } : {}) }) + fullCards() },
};
/** LynkQueue in full (ts/src/queuedesk.ts): each sub-page of app.lynkomni.com/queue. The kiosk and the calling screen also run here,
 *  on a tablet on a stand or any screen with a browser; LynkKiosk, LynkDScreen and LynkCDisplay have their own emulators. */
/** Being served by video (ts/src/queuevideo.ts): the manager's switch for each section, and the counter's side of it. */
const QV = new QueueVideo({ t, now: Date.now, ready: () => !S.realUser, find: (id) => PH.q.tk(id), may: () => S.role === "owner" || S.role === "manager" });
/** The owner's own rules for the sections, counters and calling. */
quReadIn(() => S.lang); let QL_PAGE: QueueRulesPage | null = null; const qlPage = (): QueueRulesPage => (QL_PAGE ??= new QueueRulesPage(PH.q, () => locale(), () => PH.members.map((m) => ({ id: m.id, name: m.display ?? m.name })), () => Object.keys(DATA.i18n)));
let QN_PAGE: QueueCounterPage | null = null; const qnPage = (): QueueCounterPage => (QN_PAGE ??= new QueueCounterPage(PH.q, (n) => `https://shop.lynkomni.com/sample.place/queue#${n}`, PH.members[0]?.id ?? null));      // what more a counter and reception can do
let QM_PAGE: QueueManagePage | null = null; const qmPage = (): QueueManagePage => (QM_PAGE ??= new (late<typeof QueueManagePage>("QueueManagePage"))(PH.q, { look: () => quLook(), locale, plans: DATA.people.queue, chip: (s) => chip(s), redraw: () => draw() }));      // messages, all places, screens and reports
const quLook = (): QuLook => ({ ...atLook(), ...(lateReady() ? { manage: { live: () => qmPage().live(), screens: () => qmPage().screens(), report: () => qmPage().report() } } : {}), more: { serving: (c, tk) => qnPage().serving(c, tk, quLook()), free: (c) => qnPage().free(c, quLook()), reception: () => qnPage().reception(quLook()), given: (tk) => qnPage().given(tk, quLook()) }, rules: { section: (sc) => qlPage().section(sc, quLook()), counter: (id) => qlPage().counter(id, quLook()), calling: () => qlPage().calling(quLook()) }, video: { phone: (id) => QV.phoneHtml(id), counter: (id) => QV.counterHtml(id), setup: () => QV.setupHtml(PH.q.sections.map((s) => ({ code: s.code, name: quSecName(s, t) }))) }, place: shop(), powered: `<small class="pb">${esc(t("ppl_qu_powered", { brand: "LynkOmni" }))}</small>`, journeys: (d) => quJourneysHtml(d, quLook()) });
/** Visitors invited before the day (ts/src/visitorlive.ts): expected visitors, the paper they sign and, for managers, the names to check. */
const VISIT = new LiveVisits({ now: Date.now, tz: () => pack().tz, id: newId, digits: (n) => Array.from({ length: n }, () => randomBelow(10)).join(""), people: () => PH.att.people,
  signIn: (v, doc, waits) => { PH.att.vdraft = { name: v.name, host: v.host, doc, guardian: false }; PH.att.visitorIn(waits); return PH.att.visitors[0]!.id; }, emit: (type, payload) => { emit(type, payload, "server"); } });
/** How full the place is (ts/src/occupancylive.ts, a later part). The past weeks are sample stays without a person; today is this device's own check-ins and visitors. */
let ocPast: { key: string; stays: OcStay[] } | null = null;
function ocStays(): OcStay[] {
  const today = Math.floor(Date.now() / 86_400_000), key = `${today} ${pack().tz}`;
  if (ocPast?.key !== key) {
    const stays: OcStay[] = [], off = Math.round((Date.parse(new Date().toLocaleString("en-US", { timeZone: pack().tz })) - Date.parse(new Date().toLocaleString("en-US", { timeZone: "UTC" }))) / 1000);
    for (let d = today - 57; d < today; d++) { const w = (d + 3) % 7; if (w === 6) continue; for (let i = 0; i < 9 + ((w * 5 + d) % 6); i++) { const a = (d * 86_400) - off + (7 + ((i * 3 + d) % 5)) * 3600 + ((i * 17 + d * 7) % 60) * 60; stays.push([a, a + (3 + ((i + w) % 6)) * 3600 + ((i * 11) % 60) * 60]); } }
    ocPast = { key, stays };
  }
  const s = (x: number): number => Math.floor(x / 1000);
  return [...ocPast.stays, ...PH.att.recs.map((r): OcStay => [s(r.inAt), r.outAt === null ? null : s(r.outAt)]), ...PH.att.visitors.filter((v) => v.state === "inside").map((): OcStay => [s(Date.now()) - 60, null])];
}
const FULLNESS: OcFull = madeLater<OcFull>((): OcFull => new (late<typeof OcFull>("OcFull"))({ now: Date.now, tz: () => pack().tz, stays: ocStays }));
const ocLook = (): OcLook => ({ t, locale: locale(), dir: SPEAK.dir(S.lang), place: shop(), sample: true });
function fullCards(): string { if (!lateReady()) { whenLate(() => draw()); return skeletonHtml("cards", t("loading")); } return FULLNESS.html(ocLook()); }
const visitWho = (): { id: string; boss: boolean } => ({ id: PH.att.me, boss: S.role === "owner" || S.role === "manager" });
function visitSample(): void {
  for (const x of PH.att.visitors) if (x.state === "left" || x.state === "refused") VISIT.left(x.id);
  if (VISIT.visits.length || VISIT.paper) return; VISIT.setPaper(t("vp_paper"), t("ppl_at_fire_note")); const p = PH.att.people, d = VISIT.today(); if (p[1] && p[2]) { VISIT.invite({ names: ["Ama Mensah"], host: p[1].id, from: d, until: d, start: 0, end: 1439, paper: true }, { id: p[2].id, boss: false }); VISIT.shown = []; }
}
let VD_PAGE: VisitDesk | null = null; const visitDesk = (): VisitDesk => { if (!VD_PAGE) { VD_PAGE = new (late<typeof VisitDesk>("VisitDesk"))(PH.att, VISIT, { look: () => atLook(), locale, tz: () => pack().tz, place: shop, dir: () => SPEAK.dir(S.lang), boss: () => visitWho().boss, me: () => visitWho().id }); VD_PAGE.sample(); } return VD_PAGE; };
/** The business's own news and offers on its calling screen and order board (ts/src/screenshow.ts). */
const SHOW = new ScreenShow(), showToday = (): string => ssToday(Date.now(), pack().tz), showWho = (): { id: string; role: string } => ({ id: "me", role: S.role }); let SHOW_FORM = ssNewForm(new Date().toISOString().slice(0, 10));
function showCard(): string {
  const d = showToday(); if (!SHOW.log.length) { SHOW.add({ kind: "news", title: t("ss_h_title"), text: t("ss_h_text"), from: d, until: "" }, { id: "c1", role: "cashier" }, Date.now(), d); SHOW_FORM = ssNewForm(d); }
  return `<div class="card">${ssManageHtml(SHOW, SHOW_FORM, S.role, d, { t, icon: (id) => icon(id), day: (x) => new Intl.DateTimeFormat(locale(), { timeZone: "UTC", day: "numeric", month: "long" }).format(Date.parse(x)) })}</div>`;
}
/** What arrives and leaves at the business's place, for its big screens (ts/src/arriveboard.ts). Staff say what happens; an owner or a manager adds times. */
const ARR = new LiveArrivals((h, d) => abWall(h, d, pack().tz, Date.now())), ARR_FORM = abNewForm();
const arrTime = (ms: number): string => new Intl.DateTimeFormat(locale(), { timeZone: pack().tz, hour: "2-digit", minute: "2-digit" }).format(ms);
function arriveCard(): string {
  return `<div class="card" data-item="arrivals_board"><h2>${esc(t("ab_in"))} · ${esc(t("ab_out"))}</h2><p class="sub">${esc(t("ab_help"))}</p>${abStaffHtml(ARR, Date.now(), { t, locale: locale(), clock: arrTime, icon: (id) => icon(id), sample: "Accra" }, S.role === "owner" || S.role === "manager" ? ARR_FORM : undefined)}</div>`;
}
/** What the big screen shows, which way and when it rests (ts/src/screenplan.ts): the owner's or a manager's choice. */
const PLAN = spNew(), PLAN_FORM = spNewForm(), planMay = (): boolean => S.role === "owner" || S.role === "manager";
const planCard = (): string => `<div class="card">${spCardHtml(PLAN, PLAN_FORM, { t, may: planMay(), time: (m) => new Intl.DateTimeFormat(locale(), { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }).format(m * 60_000) })}</div>`;
const quQr = (): string => pairCodeAt(Math.floor(Date.now() / 180_000));
const QU_PAGES: Record<string, { title: string; draw: () => string }> = {
  queue_places: { title: "ppl_qu_place", draw: () => quSetupView(PH.q, quLook()) + `<div class="card" data-item="q_public_preview"><h2>${esc(t("ppl_qu_public"))}</h2>${quPublicView(PH.q, quLook())}</div>` },
  queue_sections: { title: "ppl_sections", draw: () => quSectionsView(PH.q, quLook()) }, queue_counters: { title: "ppl_counters", draw: () => quCountersView(PH.q, quLook()) },
  queue_tickets: { title: "ppl_qu_tickets", draw: () => quTicketsView(PH.q, quLook()) }, queue_devices: { title: "ppl_qu_devices", draw: () => quDevicesView(PH.q, quLook()) },
  queue_reports: { title: "ppl_reports", draw: () => quReportsView(PH.q, quLook()) }, queue_reception: { title: "ppl_reception_title", draw: () => quReceptionView(PH.q, quLook()) },
  queue_counter: { title: "ppl_counter_title", draw: () => quCounterView(PH.q, quLook()) },
  queue_kiosk: { title: "ppl_qu_kiosk", draw: () => `<div class="card" data-item="kiosk_tickets">${quKioskView(PH.q, quLook())}</div>` },
  queue_screen: { title: "ppl_qu_screen", draw: () => `<div class="card" data-item="calling_screen">${quScreenView(PH.q, quLook(), SPEAK.t, quQr())}</div><div class="card ph-cds" data-item="counter_displays"><h2>LynkCDisplay</h2>${PH.q.counters.map((c) => quCDisplayView(PH.q, c.id, quLook())).join("")}</div>${planCard()}${arriveCard()}${showCard()}` },
};
/** LynkSurvey in full (ts/src/surveydesk.ts): each sub-page of app.lynkomni.com/survey. LynkKiosk, LynkDScreen, LynkCDisplay and the
 *  person's phone have their own emulators; their screens are shown here too, as a tablet on a stand or any screen would show them. */
const svLook = (): SvLook => ({ ...atLook(), place: shop(), powered: `<small class="pb">${esc(t("ppl_qu_powered", { brand: "LynkOmni" }))}</small>` });
const SV_PAGES: Record<string, { title: string; draw: () => string }> = {
  survey_surveys: { title: "ppl_surveys", draw: () => svSurveysView(PH.s, svLook()) }, survey_new: { title: "ppl_sv_new", draw: () => svBuilderView(PH.s, svLook()) },
  survey_results: { title: "ppl_results", draw: () => svResultsView(PH.s, svLook()) }, survey_research: { title: "ppl_sv_research", draw: () => svResearchView(PH.s, svLook()) },
  survey_tasks: { title: "ppl_sv_call_back", draw: () => svTasksView(PH.s, svLook()) }, survey_panel: { title: "ppl_sv_rewards_panel", draw: () => svRewardsView(PH.s, svLook()) },
  survey_devices: { title: "ppl_sv_devices", draw: () => svDevicesView(PH.s, svLook()) + svPlanView(PH.s, svLook()) },
  survey_kiosk: { title: "ppl_sv_answering", draw: () => `<div class="card" data-item="sv_kiosk"><h2>LynkKiosk</h2>${svKioskView(PH.s, svLook())}</div><div class="card" data-item="sv_screen"><h2>LynkDScreen</h2>${svScreenView(PH.s, svLook())}</div>
    <div class="card" data-item="sv_cdisplay"><h2>LynkCDisplay</h2>${svCDisplayView(PH.s, 1, svLook())}</div><div class="card" data-item="sv_phone"><h2>LynkMobile</h2>${svPhoneView(PH.s, svLook())}</div>` },
};
const SV_HOME: Record<string, string> = { sv_emulators: "survey_emulators", sv_surveys: "survey_surveys", sv_new: "survey_new", sv_results: "survey_results", sv_research: "survey_research", sv_tasks: "survey_tasks", sv_panel_home: "survey_panel",
  sv_kiosk_home: "survey_kiosk", sv_devices_home: "survey_devices" };
const QU_HOME: Record<string, string> = { q_emulators: "queue_emulators", q_places: "queue_places", q_sections: "queue_sections", q_counters: "queue_counters", q_tickets: "queue_tickets", q_reception: "queue_reception", q_counter: "queue_counter", q_kiosk: "queue_kiosk",
  q_screen: "queue_screen", q_devices: "queue_devices", q_reports: "queue_reports" };
const AT_HOME: Record<string, string> = { att_emulators: "attendance_emulators", att_people: "attendance_people", att_check_ins: "attendance_check_ins", att_visitors: "attendance_visitors", att_checkers: "attendance_checkers", att_shifts: "attendance_shifts",
  att_leave: "attendance_leave", att_events: "attendance_events", att_devices: "attendance_devices", att_door: "attendance_door", att_reports: "attendance_reports" };
const mayAddDevice = (): boolean => S.role === "owner" || S.role === "manager";
function tick(): void {
  S.ticks += 1;
  if (S.screen === "app" && staffTill() && GATE.tick()) draw();
  if (!maySync(S.link, S.forced) || (S.link === "weak" && S.ticks % 4)) return;   // a weak link sends now and then
  PH.onlineAgain(draw); PH.s.onlineAgain();                                                   // a device added offline gets its code checked once the link is back
  const now = Date.now();
  let changed = false;
  for (const e of [...S.events].reverse()) {
    if (e.sync === "queued") { e.sync = "sent"; e.at = now; changed = true; }
    else if (e.sync === "sent" && now - e.at > 700) { e.sync = "accepted"; changed = true; if (e.type === "SaleRecorded") cloudChecksStock(e); }
  }
  for (const th of S.threads) for (const m of th.msgs) if (m.out && m.state === "queued") { m.state = "sent"; changed = true; }
  if (online()) for (const s of S.sales) for (const p of s.payments) if (p.status === "pending_confirmation" && !asking.has(p.payment_id)) askProvider(s, p);
  if (changed || !pending(S.events.map((e) => e.sync)).count) S.lastSync = now;
  if (changed) { drawLog(); draw(); }
}
/** The cloud never blocks a sale; it flags stock that went below zero so the owner can count it (server-only event). */
function cloudChecksStock(e: Ev): void {
  for (const l of (e.payload as SalePayload).lines) {
    if (level(l.product_id) < 0 && !S.flagged.has(l.product_id)) {
      S.flagged.add(l.product_id);
      emit("NegativeStockFlagged", { product_id: l.product_id, projected_milli: level(l.product_id), as_of_cursor: e.n }, "server");
      notice("n_below_zero", { product: item(l.product_id)?.name ?? "" }); run("negative-stock-flag");
    }
  }
}
const asking = new Set<string>();
/** The sandbox provider answers after a short wait: confirmed, failed, or (with "stays silent") never, so the payment stays sent. */
function askProvider(s: Sale, p: PaymentPayload): void {
  if (S.outcome === "silent") return;
  asking.add(p.payment_id);
  window.setTimeout(() => {
    asking.delete(p.payment_id);
    if (!online()) return;
    const to: PaymentStatus = S.outcome === "confirm" ? "confirmed" : "failed";
    emit("PaymentStatusChanged", { payment_id: p.payment_id, from_status: p.status, to_status: to, source: "provider_callback", provider_reference: `SBX-${p.payment_id.slice(-8).toUpperCase()}` }, "server");
    p.status = to; BASKET.answered(p.payment_id, to === "confirmed"); if (TABLES.answered(p.payment_id, to === "confirmed") && S.current === s && S.view === "waiting" && (to === "failed" || BASKET.due() > 0)) toTable();
    if (S.current === s && S.view === "waiting" && s.payments.every((x) => x.status !== "pending_confirmation")) S.view = s.payments.some((x) => x.status === "failed") ? "waiting" : "receipt";
    notice(to === "confirmed" ? "n_payment_confirmed" : "n_payment_failed", { amount: money(p.amount) });
    draw();
  }, reduced() ? 300 : 2600);
}

// ---- selling ------------------------------------------------------------------------------------------------------
function recordSale(): Sale {
  if (S.current) return S.current;
  S.receiptNo += 1;
  const sale = salePayload(S.cart, newId(), `${DEVICE}-${S.receiptNo}`, pack().currency);
  emit("SaleRecorded", sale);
  emit("ReceiptIssued", { receipt_id: newId(), sale_id: sale.sale_id, receipt_number_local: sale.receipt_number_local, copy_number: 1, validity: "provisional" });
  if (!S.practice) S.levels = afterSale(S.levels, sale);   // never blocked: stock may go below zero and is flagged instead
  const s: Sale = { sale, till: BASKET.id, payments: [], voided: false, at: Date.now(), customer: S.customer || undefined, note: S.saleNote || undefined, returned: 0 };
  if (!S.practice) S.sales.unshift(s);
  S.current = s;
  return s;
}
/** Food and drinks brought to somebody's place (LynkLayout): an ordinary sale of this till, with its own receipt number. The same one twice is one. */
function broughtSale(x: { sale: Omit<SalePayload, "receipt_number_local">; payment: PaymentPayload }): void {
  if (S.events.some((e) => e.type === "SaleRecorded" && (e.payload as SalePayload).sale_id === x.sale.sale_id)) return;
  S.receiptNo += 1; const sale: SalePayload = { ...x.sale, receipt_number_local: `${DEVICE}-${S.receiptNo}` };
  emit("SaleRecorded", sale); emit("PaymentRecorded", x.payment); S.levels = afterSale(S.levels, sale);
  S.sales.unshift({ sale, payments: [{ ...x.payment }], voided: false, at: Date.now(), returned: 0 }); draw();
}
/** Record one payment (or one part of a split). Cash and credit settle on the device; every other way waits for its provider. */
function payPart(wayId: string, amount: number, tendered?: number): PaymentPayload | null {
  const w = payWay(wayId); if (!w) return null;
  const id = newId(); if (!BASKET.took({ payment_id: id, method: w.method as PaymentMethod, amount }, wayId === "cash" ? Math.max(amount, tendered ?? amount) : undefined)) { toast(PART.refused()); return null; }
  if (wayId === "credit") BASKET.answered(id, true);   // the shop's own credit book counts at once
  TABLES.began(id); if (["cash", "credit"].includes(wayId)) TABLES.answered(id, true); PART.took();
  const s = recordSale();
  const p = paymentPayload(id, s.sale.sale_id, w.method as PaymentMethod, amount);
  s.payments.push(p); emit("PaymentRecorded", { ...p, currency: pack().currency });
  if (wayId === "credit") {
    const c = cust(); if (c) { c.owes += amount; emit("CustomerCreditRecorded", { credit_id: newId(), customer_id: c.id, sale_id: s.sale.sale_id, amount, currency: pack().currency }); }
  }
  if (wayId === "cash") s.tendered = tendered;
  return p;
}
function finishPay(): void {
  const s = S.current; if (!s) return;
  S.view = s.payments.some((p) => p.status === "pending_confirmation") ? "waiting" : "receipt"; if (AT_TABLE && S.view === "receipt" && BASKET.due() > 0) toTable();
  draw();
}
/** Back to the bill of the table: a part is paid, or nothing was. */
function toTable(): void { AT_TABLE = false; TABLES.drop(); PART.took(); S.tab = "tables"; S.view = "main"; TABLES.act(`tb:go:${TABLES.now()}`); }
/** The sign-in note through the shared part (section 4C point 2): a wrong code points at the code box, anything else needs the internet. */
const mpNote = (): string => !S.note ? `<p class="note" aria-live="polite"></p>` : S.note === t("wrong_code")
  ? noticeHtml(t, { level: "error", text: S.note, field: "codeIn", how: t("fd_type_again") }) : noticeHtml(t, { level: "error", text: S.note, how: t("fd_go_online") });
function newSale(): void { S.cart.clear(); S.current = null; S.input = ""; S.note = ""; PART.shut(); S.saleNote = ""; S.customer = ""; S.parts = []; S.receiptWay = ""; S.tab = AT_TABLE ? "tables" : "sell"; S.view = "main"; if (AT_TABLE && TABLES.now()) toTable(); AT_TABLE = false; draw(); }
const lastPayment = (): PaymentPayload | undefined => S.current?.payments[S.current.payments.length - 1];
/** Ask the owner: one tap. Approving carries out the act as the owner confirmed it; the line clears for everyone with "Done by". */
function answerRequest(id: string, ans: "approve" | "deny"): void {
  const r = M3.requests.find((x) => x.id === id); if (!r || r.state !== "asked" || !laMayAnswer(r)) return;
  r.state = ans;
  if (r.kind === "round") { laApproved(r, ans); return; }
  emit("OwnerAnswered", { request_id: id, answer: ans, by: "owner" }, "server");
  if (ans === "approve") { const s = S.sales.find((x) => x.sale.sale_id === r.sale); if (s && !s.voided) { emit("SaleVoided", { sale_id: s.sale.sale_id, reason_code: "other" }); s.voided = true; BASKET.voided(s.till ?? ""); } }
  S.notices.forEach((n) => { if (n.request === id) { n.read = true; n.doneBy = t("role_owner"); } });
  M3.history.unshift({ action: "void_sale_within_rules", state: ans === "approve" ? "done" : "not_done", at: Date.now(), by: t("role_owner") });
  toast(t(ans === "approve" ? "m3_approved" : "m3_denied"));
}
function voidSale(reason: string): void {
  const s = S.sales.find((x) => x.sale.sale_id === S.selected); if (!s || s.voided) return;
  if (S.role !== "owner" && (needsManager(S.role, "void", s.sale.total) || M3.askFirst.has("void_sale_within_rules"))) {   // above the role's limit: Ask the owner
    if (!online()) { toast(t("m3_needs_manager_pin")); return; }
    const id = newId();
    M3.requests.unshift({ id, action: "void_sale_within_rules", by: t("role_" + S.role), role: S.role, amount: s.sale.total, sale: s.sale.sale_id, state: "asked" });
    emit("OwnerAsked", { request_id: id, action: "void_sale_within_rules", person: S.role, role: S.role, facts: { amount: s.sale.total, reason } }, "server");
    notice("n_staff_request", { who: t("role_" + S.role), amount: money(s.sale.total) }, { kind: "staff_request", request: id });
    toast(t("m3_asked_owner")); return;
  }
  emit("SaleVoided", { sale_id: s.sale.sale_id, reason_code: pick(VOID_REASONS as readonly string[], reason, "other") });
  s.voided = true; BASKET.voided(s.till ?? ""); toast(t("voided"));
}
function returnSale(reason: string): void {
  const s = S.sales.find((x) => x.sale.sale_id === S.selected); const l = s?.sale.lines[0]; if (!s || !l) return;
  const q = returnLine(l.quantity_milli, l.unit_price, P(S.returnQty)), r = { ...q, refund_amount: Math.round(l.line_total * q.quantity_milli / l.quantity_milli) };   // what it really cost, after offers
  if (!r.quantity_milli) return;
  { const x = SELL.sale(s.till ?? ""), y = x?.lines.find((z) => z.sku === l.product_id); if (x && y) { if ((x.back[y.id] ?? 0) + r.quantity_milli > y.qty) { toast(t("tp_why_more")); return; } x.back[y.id] = (x.back[y.id] ?? 0) + r.quantity_milli; } }
  emit("ReturnRecorded", { return_id: newId(), sale_id: s.sale.sale_id, lines: [{ line_no: l.line_no, product_id: l.product_id, quantity_milli: r.quantity_milli, restock: S.restock, refund_amount: r.refund_amount }],
    refund_total: r.refund_amount, reason_code: pick(RETURN_REASONS as readonly string[], reason, "other"), currency: pack().currency });
  if (S.restock) S.levels = { ...S.levels, [l.product_id]: level(l.product_id) + r.quantity_milli };
  s.returned += r.refund_amount; toast(t("refund_recorded", { amount: money(r.refund_amount) }));
}

// ---- shifts and cash counts (42 I): differences are flagged for the owner, never blocking --------------------------------
const expectedCash = (): number => (S.shift?.float ?? 0) + daySummary(S.sales.filter((s) => s.at >= (S.shift?.openedAt ?? 0)), COSTS).cash + pickupCash();
function openShift(): void {
  const float = Number(S.input || "0");
  S.shift = { id: newId(), float, openedAt: Date.now() };
  emit("ShiftOpened", { shift_id: S.shift.id, float_amount: float, currency: pack().currency });
  S.input = ""; toast(t("shift_opened"));
}
function countCash(close: boolean): void {
  if (!S.shift) return;
  const got = Number(S.input || "0"), exp = expectedCash(), countId = newId();
  emit("CashCounted", { count_id: countId, shift_id: S.shift.id, kind: close ? "day_end" : S.countKind, counted_cash: got, expected_cash: exp, currency: pack().currency });
  if (got !== exp) { emit("CashDifferenceFlagged", { count_id: countId, difference: got - exp, currency: pack().currency }, "server"); notice("n_cash_difference", { amount: money(got - exp) }); run("cash-difference-flag"); }
  if (close) { emit("ShiftClosed", { shift_id: S.shift.id, counted_cash: got, expected_cash: exp, currency: pack().currency }); S.shift = null; }
  S.input = ""; toast(t(got === exp ? "no_difference" : "difference_flagged"));
}

// ---- stock ----------------------------------------------------------------------------------------------------------
function stockAct(kind: string): void {
  const p = item(S.product); if (!p) return;
  const q = P(S.qty);
  if (kind === "received") {
    emit("StockReceived", { stock_receipt_id: newId(), lines: [{ product_id: p.id, quantity_milli: q, unit_cost: p.cost }] });
    S.levels = { ...S.levels, [p.id]: level(p.id) + q };
  } else if (kind === "count") {
    emit("StockCounted", { count_id: newId(), product_id: p.id, counted_milli: q, device_view_milli: level(p.id) });
    S.levels = counted(S.levels, p.id, q).levels; S.flagged.delete(p.id);
  } else if (kind === "move") {
    S.branchLevels = moveStock({ [p.branch]: { [p.id]: level(p.id) }, [S.moveTo]: S.branchLevels[S.moveTo] ?? {} }, p.id, p.branch, S.moveTo, q);
    emit("StockAdjusted", { adjustment_id: newId(), product_id: p.id, delta_milli: -q, reason_code: "other", note: `move ${p.branch} > ${S.moveTo}` });
    emit("StockAdjusted", { adjustment_id: newId(), product_id: p.id, delta_milli: q, reason_code: "other", note: `move ${p.branch} > ${S.moveTo}` });
  } else {
    emit("StockAdjusted", { adjustment_id: newId(), product_id: p.id, delta_milli: -q, reason_code: pick(REMOVE_REASONS as readonly string[], kind, "other") });
    S.levels = adjust(S.levels, p.id, -q);
  }
  toast(t("saved"));
}
function addProduct(way: string): void {
  const id = newId(), name = t(`sample_new_${way}`);
  CATALOG.push({ id, productId: id, name, price: 800, cost: 500, category: "home", reorderAtMilli: P(3), barcode: way === "scan" ? "6001234500130" : undefined, unit: "pc", variants: [], branch: "main", supplier: "s1" });
  S.levels = { ...S.levels, [id]: 0 };
  emit("ProductCreated", { product_id: id, name, unit: "pc", price: 800, track_stock: true, currency: pack().currency, ...(way === "scan" ? { barcode: "6001234500130" } : {}) });
  S.product = id; S.view = "item"; toast(t("saved"));
}
function draftOrder(): void {
  const low = stockAlerts(CATALOG, S.levels); const ids = [...low.negative, ...low.low];
  const bySupplier = new Map<string, number>();
  for (const id of ids) { const s = item(id)?.supplier ?? "s1"; bySupplier.set(s, (bySupplier.get(s) ?? 0) + 1); }
  for (const [supplier, lines] of bySupplier) S.orders.unshift({ id: newId(), supplier, lines, state: "draft" });
  emit("AutomationDrafted", { run_id: newId() }, "server"); run("low-stock-reorder");   // the low-stock-reorder automation's draft (catalog/automations.v1.json)
  toast(t("drafted"));
}

// ---- chats (CHAT UPDATE 74, section 4 step C2): customer-business and support only, drawn by the shared chat part ---------------
/** Text that is a word key is translated when drawn; a person's own words are shown as they are. */
const chatText = (x: string): string => (x === "support_welcome" || x.startsWith("ch_") ? t(x) : x);
/** A chat event's tone and vibration (catalog/chat.v1.json sounds, design tokens chat_*), following the device's switches, silent
 *  and quiet hours, the conversation's mute, and never inside a payment or cash count. */
function chatSound(event: string): void {
  const th = S.threads.find((x) => x.id === S.thread), now = KIT.now();
  const out = playChat(CHAT, EMULATOR_REGISTER.sounds, event, { sounds: now.tones, vibration: now.vibration, silent: KIT.silent, quiet_hours: KIT.quietHours,
    muted: !!th?.muted, screen: isFocus(NAV, screenId()) ? "payment" : screenId(), chat_open: S.view === "thread", since_last_ms: Date.now() - S.lastChatSound }, now.volume as "low" | "medium" | "high");
  if (out.tone || out.vibrate) S.lastChatSound = Date.now();
}
/** Sends a message: masked before it is queued (warning first), written as MessagePosted with only its fingerprint, then sent when
 *  the device is online; the cloud alone says it reached the other side or was seen. */
function sendMsg(card?: { kind: string; label: string }, confirmed = false, given?: string): void {
  const th = S.threads.find((x) => x.id === S.thread); if (!th) return;
  let text = "", found: string[] = [];
  if (!card) {
    const r = prepareSend(CHAT, t, given ?? S.draft); text = r.text; found = r.found;
    if (!text) return;
    if (found.length && !confirmed) { S.chatWarn = found; draw(); return; }
  }
  const now = Date.now();
  const m: Msg = { id: newId(), author: "business", out: true, text, at: now, state: "queued", card, times: { written: now } };
  th.msgs.push(m); th.unreadFrom = undefined;
  if (given === undefined && !card) S.draft = "";
  S.chatWarn = [];
  emit("MessagePosted", { message_id: m.id, conversation_id: th.cid, author: "business", body: card ? "card" : "text", device_seq: S.events.length, masked: found.length > 0,
    content_sha256: chatDigest(text || `${card?.kind ?? ""}:${card?.label ?? ""}`) }, "device");
  chatSound("sent"); deliver(th, m); draw();
}
/** Online, a queued message leaves the device (sent); the cloud then says it reached the other side (accepted). */
function deliver(th: Thread, m: Msg): void {
  if (!online() || m.state !== "queued") return;
  m.state = "sent"; (m.times ??= {}).sent = Date.now();
  setTimeout(() => {
    if (m.state !== "sent") return;
    m.state = "accepted"; m.times!.accepted = Date.now();
    emit("MessageStateChanged", { message_id: m.id, state: "accepted" }, "server"); draw();
    if (!th.support && !m.card) customerReplies(th, m);
  }, 700);
}
/** When the connection comes back, queued messages send by themselves, in order, never doubled; the chat says how many. */
function flushChats(): void {
  let n = 0;
  for (const th of S.threads) for (const m of th.msgs) if (m.out && m.state === "queued") { deliver(th, m); n++; }
  if (n) { S.chatBack = n; setTimeout(() => { S.chatBack = 0; draw(); }, 4000); }
}
/** The sample customer reads the message (seen, written by the cloud), types (a live sign, never what is typed) and answers. */
function customerReplies(th: Thread, m: Msg): void {
  setTimeout(() => {
    if (!online()) return;
    th.sign = { sign: "typing", author: "customer" }; draw();
    setTimeout(() => {
      th.sign = undefined;
      if (m.state === "accepted") { m.state = "confirmed"; m.times!.confirmed = Date.now(); emit("MessageStateChanged", { message_id: m.id, state: "confirmed" }, "server"); }
      const r: Msg = { id: newId(), author: "customer", out: false, text: t("ch_sample_reply"), at: Date.now(), state: "accepted" };
      th.msgs.push(r);
      if (S.thread !== th.id || S.view !== "thread") { th.unread++; th.unreadFrom ??= r.id; }
      chatSound("received"); draw();
    }, 2200);
  }, 600);
}
/** LynkAssist's answer as it is written: its stages, then word by word, with Stop; a form may follow. */
function streamAnswer(th: Thread, key: string, form?: ChatField[]): void {
  const m: Msg = { id: newId(), author: "assistant", out: false, text: "", at: Date.now(), state: "accepted", stream: { stage: "assist_thinking" } };
  th.msgs.push(m); draw();
  const words = t(key).split(" ");
  let i = 0;
  const tick = (): void => {
    if (m.stream?.stopped) return;
    m.text = words.slice(0, ++i).join(" ");
    if (i < words.length) { draw(); setTimeout(tick, 70); return; }
    m.stream = { stage: "assist_writing", done: true }; if (form) m.form = form;
    chatSound("assist_answer"); draw();
  };
  setTimeout(() => { if (m.stream?.stopped) return; m.stream = { stage: "assist_checking" }; draw();
    setTimeout(() => { if (m.stream?.stopped) return; m.stream = { stage: "assist_writing" }; tick(); }, 700); }, 600);
}
const SUPPORT_HELPERS = [{ id: newId(), available: true, on_shift: true, open: 2, topics: ["orders", "payments", "general"], languages: ["en", "fr", "rw", "sw"] }];
/** 'Talk to a person': the routing register picks the helper (the cloud writes ConversationRouted); the line and the join show as signs. */
function toPerson(th: Thread): void {
  th.person = true;
  const r = routeSupport(CHAT, { topic: "orders", wants_person: true, language: S.lang, side: "internal" }, SUPPORT_HELPERS);
  th.reason = r.reason; th.sign = { sign: "finding_helper", author: "system", vars: { place: 2 } }; draw();
  setTimeout(() => {
    th.sign = undefined;
    if (online()) emit("ConversationRouted", { conversation_id: th.cid, to: r.to, desk: "orders", ...(r.helper ? { helper_id: r.helper } : {}), reason: r.reason, translate: r.translate }, "server");
    // CHAT IDENTITY 119: nobody joins silently; the join is a line that stays in the conversation, and every message of the
    // person carries 'Amina · LynkSupport' (display name only, never a photo)
    th.agent = { name: "Amina" };
    th.msgs.push({ id: newId(), author: "system", out: false, text: "", at: Date.now(), state: "accepted", line: { kind: "joined", values: { name: th.agent.name } } });
    th.msgs.push({ id: newId(), author: "support", out: false, text: "ch_sample_agent", at: Date.now(), state: "accepted", from: { name: th.agent.name } });
    chatSound("support_joined"); draw();
  }, 2000);
}
/** A tap on a button sends the choice as the person's own message; LynkAssist answers. */
function supportChoice(th: Thread, m: Msg, c: string): void {
  m.chosen = c; sendMsg(undefined, true, t(c));
  if (c === "ch_c_person") { toPerson(th); return; }
  streamAnswer(th, c === "ch_c_order" ? "ch_assist_order" : "ch_assist_payment", c === "ch_c_order" ? [{ id: "order", kind: "short_text", label: t("ch_f_order"), hint: publicId("ORD") }] : undefined);
}
/** A small form's answer is sent as the person's own message (masked like any message). */
function formSend(th: Thread, m: Msg): void {
  const el = document.getElementById(`chf-${m.id}-order`) as HTMLInputElement | null;
  const v = el?.value.trim() ?? "";
  if (!v) { el?.focus(); return; }
  m.answered = true; sendMsg(undefined, false, v); streamAnswer(th, "ch_assist_found");
}
/** A photo leaves with progress (pause, carry on, cancel); a broken upload carries on where it stopped. */
function startUpload(th: Thread): void {
  const m: Msg = { id: newId(), author: "business", out: true, text: "", at: Date.now(), state: "queued", upload: { kind: "photo", pct: 0 }, times: { written: Date.now() } };
  th.msgs.push(m); draw();
  const step = (): void => {
    const u = m.upload; if (!u || !th.msgs.includes(m)) return;
    if (u.paused || !online()) { draw(); return; }
    u.pct = Math.min(100, u.pct + 20);
    if (u.pct < 100) { draw(); setTimeout(step, 350); return; }
    m.upload = undefined; m.card = { kind: "photo", label: "" };
    emit("MessagePosted", { message_id: m.id, conversation_id: th.cid, author: "business", body: "photo", device_seq: S.events.length, masked: false, content_sha256: chatDigest(`photo:${m.id}`) }, "device");
    chatSound("sent"); deliver(th, m); draw();
  };
  setTimeout(step, 350);
  (m as Msg & { resume?: () => void }).resume = step;
}
function chatAct(rest: string): void {
  const [k = "", id = "", c = ""] = rest.split(":");
  const th = S.threads.find((x) => x.id === S.thread); if (!th) return;
  const m = th.msgs.find((x) => x.id === id);
  switch (k) {
    case "send": sendMsg(); return;
    case "sendmasked": sendMsg(undefined, true); return;
    case "edit": S.chatWarn = []; draw(); document.getElementById("chIn")?.focus(); return;
    case "details": S.chatDetails = id; draw(); return;
    case "closedetails": S.chatDetails = ""; draw(); return;
    case "retry": if (m) { m.state = "queued"; deliver(th, m); draw(); } return;
    case "stop": if (m?.stream) { m.stream = { ...m.stream, stopped: true }; draw(); } return;
    case "pause": if (m?.upload) { m.upload.paused = true; draw(); } return;
    case "resume": if (m?.upload) { m.upload.paused = false; (m as Msg & { resume?: () => void }).resume?.(); } return;
    case "cancelup": th.msgs = th.msgs.filter((x) => x.id !== id); draw(); return;
    case "choice": if (m && !m.chosen) supportChoice(th, m, c); return;
    case "form": if (m && !m.answered) formSend(th, m); return;
    case "person": if (!th.person) { sendMsg(undefined, true, t("ch_c_person")); toPerson(th); } return;
    case "attach": startUpload(th); return;
    case "record": threadAct("voice_note"); return;
    case "mute": th.muted = id; S.setting = ""; draw(); return;
    case "unmute": th.muted = null; S.setting = ""; draw(); return;
  }
}

// ---- ASSIST UPDATE (section 4 step C3b): LynkAssist's trust layer on this device (core/assist_trust.py, ts/src/assisttrust.ts) ---
const LA = {
  paused: false, off: new Set<string>(), approverMajor: 500, pace: "normal", memoryOn: true, draft: "",
  memory: [] as { id: string; text: string; scope: string; role_min: string }[], answer: "",
  preview: null as null | { kind: "price" | "round"; price: number }, fine: new Set<string>(), shown: 0,
};
const laLook = (): LaLook => ({ t, icon: (id, cls) => icon(id, cls), money: (m) => money(m) });
const laDecimals = (): number => new Intl.NumberFormat("en", { style: "currency", currency: pack().currency }).resolvedOptions().maximumFractionDigits ?? 2;
const laMinor = (major: number): number => Math.round(major * 10 ** laDecimals());
const laRoleOff = (area: string): boolean => LA.off.has(`${S.role}:${area}`);
/** Who may answer a request: a big change by the owner or a manager who is not the person asking; the rest by the owner only. */
const laMayAnswer = (r: { kind?: string; role: Role }): boolean => (r.kind === "round" ? (S.role === "owner" || S.role === "manager") && S.role !== r.role : owner());
/** Today's sales, worked out from the records twice; "likely" while some sales still wait to reach the cloud. */
function laSalesAnswer(): string {
  const cur = pack().currency;
  const parts = S.sales.filter((x) => !x.voided).map((x) => ({ label: x.sale.receipt_number_local, minor: x.sale.total }));
  const w = work(parts.length ? parts.map((x) => ({ minor: x.minor, currency: cur })) : [{ minor: 0, currency: cur }]);
  const waiting = S.events.some((e) => e.type === "SaleRecorded" && e.sync !== "accepted");
  return answerHtml(TRUST, laLook(), { title: t("today_sales"), value: w.ok ? money(w.total ?? 0) : undefined, sure: certainty({ sources: 1, checked: w.ok, missing: waiting }), working: { w, parts } });
}
const laRound = (minor: number): number => Math.max(100, Math.round(minor / 100) * 100);
/** The before-and-after preview for a price fix (one product) or rounding every price (many: a sample, maybe a second approver). */
function laPreview(): string {
  const p = LA.preview; if (!p) return "";
  const prod = CATALOG[0]!;
  const many = p.kind === "round";
  const rows = many ? CATALOG.map((x) => ({ label: x.name, before: money(x.price), after: money(laRound(x.price)) })) : [{ label: prod.name, before: money(prod.price), after: money(p.price) }];
  const items = many ? CATALOG.length : 1;
  const amount = many ? CATALOG.reduce((a, x) => a + Math.abs(laRound(x.price) - x.price), 0) : Math.abs(p.price - prod.price);
  const d = decideOffline("correct_price", { role: S.role === "owner" ? "owner" : "manager", confirmed: false, standing: [...M3.standing] }, online());
  const base = { register_needs: d.needs, register_run: d.run, cls: d.class, paused: LA.paused, role_off: laRoleOff("stock"), practice: S.practice, items, amount_minor: amount, owner_amount: laMinor(LA.approverMajor), asker: S.role };
  const first = guard(TRUST, base);
  if (["paused", "role_off", "over_limit", "content_not_instructions", "register"].includes(first.outcome)) return `<div class="card" data-item="assist_preview">${stoppedHtml(laLook(), first.outcome === "register" ? "register" : first.outcome)}<button class="ghost inline" data-act="la:deny">${esc(t("at_close"))}</button></div>`;
  const after = guard(TRUST, { ...base, confirmed: true });
  const w = !many && p.price < prod.cost ? warning(TRUST, "price_below_cost", { screen: screenId(), shown_today: LA.shown, pace: LA.pace, fine: LA.fine.has("price_below_cost") }) : { show: false, why: "" };
  const extra = (many ? "" : `<label class="field"><span>${esc(t("at_new_price"))}</span><input id="laPrice" aria-label="${esc(t("at_new_price"))}" data-in="la:price" type="number" inputmode="decimal" min="0" value="${p.price / 10 ** laDecimals()}" placeholder="${esc(t("at_hint_price"))}"></label>`)
    + (w.show && w.words ? warningLineHtml(laLook(), w.words, { cost: money(prod.cost) }, "price_below_cost") : "");
  return previewHtml(laLook(), { action: t(many ? "at_round_all" : "m3_act_correct_price"), rows, items, cost: t("at_no_cost"), told: t(many ? "at_told_team" : "at_told_none"), guard: after,
    practice: S.practice, approverRole: S.role === "owner" ? "manager" : "owner", extraHtml: extra });
}
function laConfirm(approved = false): void {
  const p = LA.preview; if (!p) return;
  const prod = CATALOG[0]!;
  if (p.kind === "round") { if (!approved) return; for (const x of CATALOG) x.price = laRound(x.price); }
  else if (!S.practice) prod.price = p.price;
  emit("AssistActionRecorded", { action: "correct_price", class: "B", needs: "none", ran: !S.practice }, "server");
  M3.history.unshift({ action: "correct_price", state: S.practice ? "not_done" : "done", at: Date.now(), by: t("role_" + S.role) });
  LA.preview = null; toast(t(S.practice ? "at_practice_done" : "m3_done"));
}
/** A big change goes to a second approver (OwnerAsked with the reason), never the person asking. */
function laAskApprover(): void {
  const items = CATALOG.length, amount = CATALOG.reduce((a, x) => a + Math.abs(laRound(x.price) - x.price), 0), id = newId();
  M3.requests.unshift({ id, action: "correct_price", by: t("role_" + S.role), role: S.role, amount, sale: "", state: "asked", kind: "round", items });
  emit("OwnerAsked", { request_id: id, action: "correct_price", person: S.role, role: S.role, facts: { reason: "big_change", items, amount } }, "server");
  LA.preview = null; toast(t("at_sent_approver"));
}
function laApproved(r: { id: string; role: Role }, ans: "approve" | "deny"): void {
  emit("OwnerAnswered", { request_id: r.id, answer: ans, by: S.role }, "server");
  if (ans === "approve") { LA.preview = { kind: "round", price: 0 }; laConfirm(true); }
  else { M3.history.unshift({ action: "correct_price", state: "not_done", at: Date.now(), by: t("role_" + S.role) }); toast(t("m3_denied")); }
}
// ---- LynkAssist across services (CONNECT UPDATE 71.6): sample counts, labelled Sample; what a role may see follows ts/src/shared.ts ----
const AX = { brief: false, answer: "", saved: new Set<string>(), plan: "", asked: 0 };
const AX_SAMPLE: Record<string, number> = { sales: 12, payments: 3, owed: 4, overdue: 2, bills: 1, due_today: 2, drafts: 2, needs_person: 1 };
const AX_SOURCE: Record<string, string> = { sales: "lynkpos", payments: "lynkinv", owed: "lynkinv", overdue: "lynkinv", bills: "lynkacc", due_today: "lynkinv", drafts: "lynkflow", needs_person: "lynkflow" };
const AX_AREA: Record<string, string> = { sales: "pos", payments: "inv", owed: "inv", overdue: "inv", bills: "acc", due_today: "inv", drafts: "assist", needs_person: "assist" };
const AX_KINDS: Record<string, string[]> = { week: ["sales", "payments", "owed", "bills"], owed: ["owed", "overdue"], due_soon: ["due_today", "bills", "drafts"] };
const axSees = (part: string): boolean => { let base = "staff"; try { base = sharedBaseRole("device", S.role); } catch { base = "staff"; } return sharedMay("base", base, AX_AREA[part] ?? "assist", "view"); };
function laAcross(): string {
  const brief = ["sales", "payments", "due_today", "bills", "drafts", "needs_person"];
  const pick = (names: string[]): Record<string, number> => Object.fromEntries(names.filter(axSees).map((n) => [n, AX_SAMPLE[n] ?? 0]));
  const ans = AX.answer ? { kind: AX.answer, parts: Object.fromEntries((AX_KINDS[AX.answer] ?? []).filter(axSees).map((n) => [n, { count: AX_SAMPLE[n] ?? 0, source: AX_SOURCE[n] ?? "lynkassist" }])), hidden: (AX_KINDS[AX.answer] ?? []).some((n) => !axSees(n)) } : null;
  const goalSteps: Record<string, number> = { chase_overdue: AX_SAMPLE["overdue"] ?? 0, month_end: 4 };
  return acrossHtml(laLook(), { used: AX.asked, limit: DATA.assistLimits["plus"] ?? null, brief: { on: AX.brief, parts: pick(brief), hidden: brief.some((n) => !axSees(n)) },
    answer: ans, saved: [...AX.saved], plan: AX.plan ? { goal: AX.plan, steps: goalSteps[AX.plan] ?? 0 } : null, owner: owner(), name: (f) => forFamily(f) ?? f });
}
function laControls(): string {
  return laAcross() + controlsHtml(TRUST, laLook(), { owner: owner(), paused: LA.paused, roles: ["manager", "cashier"], areas: ["selling", "stock", "cash"], off: LA.off,
    approverAmount: String(LA.approverMajor), pace: LA.pace, memoryOn: LA.memoryOn, draft: LA.draft, areaLabel: (a) => t("m3_area_" + a),
    memory: LA.memory.filter((m) => m.scope === "business" && (m.role_min !== "owner" || owner())) });
}
function laAct(rest: string): void {
  const [k = "", a = "", b = ""] = rest.split(":");
  switch (k) {
    case "across": AX.answer = a; AX.asked += 1; draw(); return;
    case "save": AX.saved.add(a); emit("AssistQuestionSaved", { person: S.role, question: a, every: "daily" }, "device"); draw(); return;
    case "plan": if (owner()) { AX.plan = a; emit("AssistPlanChanged", { plan: `plan-${a}`, state: "draft", by: S.role }, "device"); } draw(); return;
    case "ask": LA.answer = `${a}:${b}`; draw(); return;
    case "close": LA.answer = ""; draw(); return;
    case "try": LA.preview = { kind: a === "round" ? "round" : "price", price: Math.max(0, (CATALOG[0]?.price ?? 0) - laMinor(1)) }; draw(); return;
    case "deny": LA.preview = null; draw(); return;
    case "confirm": {
      const p = LA.preview; if (!p) return;
      if (p.kind === "round") { laAskApprover(); return; }
      laConfirm(); return;
    }
    case "askapprover": laAskApprover(); return;
    case "fix": if (a === "price_below_cost" && LA.preview) { LA.preview.price = (CATALOG[0]?.cost ?? 0) + laMinor(1); LA.shown += 1; } draw(); return;
    case "fine": LA.fine.add(a); LA.shown += 1; draw(); return;
    case "pace": LA.pace = ["less", "normal", "more"].includes(a) ? a : "normal"; draw(); return;   // each person sets their own pace
    case "remember": {
      const r = remember(TRUST, CHAT, { kind: "remember_that", scope: "business", text: LA.draft.trim(), ctx_scope: "business", memory_on: LA.memoryOn, count: LA.memory.length, code_words: codeWords(t) });
      if (LA.draft.trim() && r.keep) { LA.memory.unshift({ id: newId(), text: LA.draft.trim(), scope: "business", role_min: S.role === "owner" ? "owner" : "cashier" }); LA.draft = ""; toast(t("at_remembered")); }
      else toast(t(r.why === "never_secrets" ? "at_never_secrets" : r.why === "memory_off" ? "at_memory_off" : "at_not_kept"));
      return;
    }
    case "forget": LA.memory = LA.memory.filter((m) => m.id !== a); toast(t("at_forgotten")); return;
  }
}
function laChange(k: string, el: HTMLInputElement): void {
  const [, what = "", r = "", area = ""] = k.split(":");
  if (what === "remember") { LA.draft = el.value.slice(0, 200); return; }
  if (what === "price") { const v = Number(el.value); if (Number.isFinite(v) && v >= 0 && LA.preview) { LA.preview.price = laMinor(v); draw(); } return; }
  if (!owner()) { draw(); return; }
  if (what === "pause") { LA.paused = el.checked; emit("AssistPaused", { on: LA.paused, by: "owner" }, "server"); }
  if (what === "role") { const key = `${r}:${area}`; if (el.checked) LA.off.delete(key); else LA.off.add(key); emit("AssistRoleSet", { role: r, target: area, on: el.checked, by: "owner" }, "server"); }
  if (what === "approver") { const v = Number(el.value); if (Number.isFinite(v) && v >= 0) LA.approverMajor = Math.floor(v); }
  if (what === "memory") LA.memoryOn = el.checked;
  draw();
}

// ---- shell parts (41 B) inside the Business app (41 E) ------------------------------------------------------------------
/** 41 E fixes the top bar at five parts (emblem, title, chip, notifications, account), so the 41 B parts sit around them
 *  (decided 9 November 2026): help (?) beside the screen title, "Find or do anything" as a search field on Home and the Business
 *  hub, the account menu and sync sheet stay the app's own (account screen, chip sheet) and the language card stays in getting in. */
const DSH = new DeviceShell({
  t, icon: (id) => icon(id), clock,
  screen: () => ({ id: screenId(), title: document.querySelector("#app .top h1")?.textContent?.trim() || t("tab_home"), path: address() }),
  articles: (id) => screenArticles(t, id, document.querySelector("#app .top h1")?.textContent?.trim() || t("tab_home")),
  entries: (): Entry[] => [
    { id: "new_sale", kind: "action", title: t("new_sale"), act: "newsale" },
    ...(TABS[S.btype] as readonly Tab[]).map((k): Entry => ({ id: `tab-${k}`, kind: "action", title: t(`tab_${k}`), act: `tab:${k}` })),
    ...HUB.map((h): Entry => ({ id: `hub-${h.id}`, kind: h.id === "reports" ? "report" : "setting", title: t("it_" + h.id), act: `hub:${h.id}` })),
    { id: "adverts", kind: "setting", title: t("adp_title"), act: "hub:adverts" },
    { id: "sf-home", kind: "action", title: t("sf_switch_to", { side: t("sf_title") }), act: "side:external" }, { id: "sf-offers", kind: "setting", title: t("sf_offers"), act: "view:sflistings" },
    { id: "sf-stock", kind: "setting", title: t("sf_stock"), act: "view:sfstock" }, { id: "sf-plans", kind: "setting", title: t("sf_plan"), act: "hub:plans_billing" }, { id: "drv", kind: "setting", title: "LynkDriver", act: "view:driver" },
    ...CATALOG.map((p): Entry => ({ id: p.id, kind: "product", title: t(p.name), subtitle: money(p.price), act: `product:${p.id}` })),
    ...CUSTOMERS.map((c): Entry => ({ id: c.id, kind: "customer", title: c.name, subtitle: c.owes ? money(c.owes) : "", act: "hub:customers" })),
    ...S.sales.slice(0, 5).map((x): Entry => ({ id: x.sale.sale_id, kind: "order", title: x.sale.receipt_number_local, subtitle: money(x.sale.total), act: `sale:${x.sale.sale_id}` })),
  ],
  sync: () => ({ link: S.link === "none" ? "offline" : S.link, pending: pending(S.events.map((e) => e.sync)).count, lastSync: S.lastSync || null, dataSaver: S.toggles.has("data_saver"), forcedOffline: S.forced }),
  account: () => null,
  locale: () => ({ language: PACKS[S.lang]?.native ?? S.lang, region: pack().sample ? t("sample_country") : pack().name, currency: pack().currency, english: S.lang === "en" }),
  run: (a) => { if (a === "pictures") { if (DSH.pictures) S.toggles.add("low_literacy"); else S.toggles.delete("low_literacy"); return; } S.screen = "app"; act(a); }, redraw: () => draw(),
  lines: () => bellLines(), knowledge: () => knowledgeFor(PACKS, S.lang), packMade: () => packDay(locale()),
  crumbLabel: (at) => { const own = (s: string): string => s.replace(/^[a-z.]+(?=\/)/, "").split("?")[0]!, p = own(at), bare = (x: { path: string }): string => own(x.path); if (p === "/e/business") return t("sf_title"); if (TITLE && p === own(address())) return TITLE;   // the trail hands over the whole address; a part with no screen of its own takes the first screen below it
    const reg = DATA.screens.find((x) => bare(x) === p) ?? DATA.screens.find((x) => bare(x).startsWith(`${p}/`)); if (reg && EM_PAGES[reg.id]) return t(reg.id === "emulators" ? "emp_title" : "emp_bar"); if (reg && AT_PAGES[reg.id]) return t(AT_PAGES[reg.id]!.title); if (reg && QU_PAGES[reg.id]) return t(QU_PAGES[reg.id]!.title); if (reg && SV_PAGES[reg.id]) return t(SV_PAGES[reg.id]!.title); if (reg?.id === "work_apps") return t("pm_wa_title"); if (reg?.id === "suggestions") return t("cx_title"); return reg ? t("it_" + reg.id) === "it_" + reg.id ? t("tab_" + reg.id) : t("it_" + reg.id) : p === "/" ? t("tab_home") : t("tab_" + (p.split("/")[1] ?? "home")); },
}, { firstRun: false });

// ---- chrome ---------------------------------------------------------------------------------------------------------
/** The top bar (41 E): emblem, screen title, connection chip, notifications, account. A back arrow takes the emblem's place
 *  inside a flow. */
let TITLE = "";   // the title of the screen being drawn: its own place in the path says the same
function topBar(title: string, back?: string): string {
  const p = pending(S.events.map((e) => e.sync)), off = !online(), n = unreadNotices();
  const initials = (S.staff.find((x) => x.role === S.role)?.name ?? "O").slice(0, 1);
  const focus = isFocus(NAV, screenId());   // a payment or cash count keeps only Back and the connection chip (73.2 focus header)
  return `<div class="top${focus ? " focus" : ""}">${back ? `<button class="iconbtn back" data-act="${back}" aria-label="${esc(t("back"))}">${icon("ui-arrow-left")}</button>` : `${brandMark(DATA.brand.places, "app-top-bar", S.theme === "dark", "logo")}`}
    <h1>${esc(title)}</h1>${focus ? "" : DSH.helpButton() + quickCreateButton(NAV, barLook(), { role: S.role, screen: screenId(), act: "qc" })}<button class="netchip${off ? " off" : ""}" data-act="sheet" aria-label="${esc(t(off ? "offline" : "online"))}. ${esc(t("sync"))}${p.count ? ` · ${p.count}` : ""}">${icon(off ? "ui-offline" : "ui-sync")}${p.count ? `<span class="count">${p.count}</span>` : ""}</button>
    ${focus ? "" : `<button class="iconbtn bell" data-act="view:notifications" aria-label="${esc(t("notifications"))}${n ? ` (${n})` : ""}">${icon("ui-bell")}${n ? `<span class="dot">${n}</span>` : ""}</button>
    <button class="iconbtn avatarbtn" data-act="view:account" aria-label="${esc(t("account"))}">${avatarHtml({ name: initials, size: "s", kind: "person", label: t("account") })}</button>`}</div>${focus ? "" : ((TITLE = title), DSH.crumbs(S.size === "phone" || S.size === "side"))}`;
}
const TAB_ICON: Record<string, string> = { home: "ui-home", sell: "ui-cart", stock: "product-stock", chats: "product-chat", business: "product-dash", services: "ui-grid", float: "ui-float",
  invoices: "ui-receipt", customers: "ui-user", tables: "ui-grid", kitchen: "ui-receipt", books: "ui-doc" };
/** The tabs of this workspace: the business type's tabs, or an office workspace's (a person's or an organisation's, no till). */
const tabs = (): readonly Tab[] => workspaceTabs(DATA.workspaces, S.entity, S.btype) as readonly Tab[];
/** A word as this workspace says it (catalog/workspaces.v1.json): customers are contacts for a person, members for an organisation. */
const ww = (k: string): string => t(workspaceWord(DATA.workspaces, S.entity, k));
const office = (): boolean => S.entity !== "company" && S.btype === "no_till";
/** Tabs follow the business type (5, 42 H): bottom tabs on a phone, the same tabs in a side rail on a tablet (41 E). */
/** The screen's shape (TURN UPDATE 76): the layout comes only from the device register (ts/src/interfaces.ts layoutFor). */
/** The shape each emulated device stands for: a phone held upright or turned sideways, the tablet on its side, a computer. */
const SHAPE = { phone: { interface: "phone.touch", width: 390, height: 844 }, side: { interface: "phone.touch", width: 844, height: 390 }, tablet: { interface: "tablet.touch", width: 1024, height: 768 }, web: { interface: "computer.pointer", width: 1280, height: 800 } } as const;
const layout = () => layoutFor(DEVICES, SHAPE[S.size]);
/** The app shell's words and icons for this workspace's tabs (ts/src/appshell.ts, INTERFACE UPDATE 73.4). */
const barLook = (): BarLook => ({ t, icon: (id, cls) => icon(id, cls), label: (k) => ww(`tab_${k}`), tabIcon: (k) => TAB_ICON[k], badge: (k) => (k === "chats" ? unread() : 0) });
/** Tabs come from the navigation register: bottom tabs on a phone held upright, a side rail on a tablet or a computer, none on a focus screen. */
function tabBar(): string {
  return tabsHtml(NAV, barLook(), { kind: S.btype, layout: layout(), screen: screenId(), current: S.tab, tabs: tabs() });
}
/** Quick create (+), by role (INTERFACE UPDATE 73.2): each item opens the screen the register names. */
function openQuickCreate(id: string): void {
  S.qc = false;
  if (id === "new_sale") { act("tab:sell"); return; }
  if (id === "new_product") { S.tab = "stock"; S.view = "add"; draw(); return; }
  if (id === "new_invoice") { act(tabs().includes("invoices" as Tab) ? "tab:invoices" : "hub:invoicing"); return; }
  if (id === "new_customer") { act(tabs().includes("customers" as Tab) ? "tab:customers" : "hub:customers"); return; }
  draw();
}
const summary = () => daySummary(S.sales, COSTS);
const flash = (): string => (S.flash ? `<div class="toast" role="status">${icon("ui-check")}<span>${esc(S.flash)}</span></div>` : "");
const row = (label: string, value: string, act = ""): string => act
  ? `<li><button class="rowbtn" data-act="${act}"><span class="main"><span class="nm">${esc(label)}</span>${value ? `<span class="sub">${esc(value)}</span>` : ""}</span>${icon("ui-chevron-right", "ic fwd")}</button></li>`
  : `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(label)}</span>${value ? `<span class="sub">${esc(value)}</span>` : ""}</span></div></li>`;
const practiceBanner = (): string => (S.practice ? `<p class="practice" role="status">${icon("ui-warning")}<span>${esc(t("practice_banner"))}</span></p>` : "");

// ---- tracking (owner, 9 November 2026): everything on its way, from the shared engine and drawn the same everywhere ----------
const trackLook = { t, esc, icon: (id: string) => icon(id), time: (iso: string) => clock(Date.parse(iso)), chip: (st: TrackView["state"]) => chip(st) };
const trackTitle = (v: TrackView): string => {
  const d = S.deliveries.find((x) => x.id === v.record);
  return d ? `${t("trk_k_delivery")} · ${t("receipt")} ${d.receipt}` : t(v.label);
};
function onTheWayCard(): string {
  const act = TRK.active("me").filter((v) => v.kind === "delivery" || v.kind === "order");
  return `<div class="card" data-item="on_the_way"><h2>${icon("ui-cart")}<span>${esc(t("trk_on_the_way"))}</span></h2>${act.length
    ? `<ul class="list">${act.slice(0, 3).map((v) => trackerLine(v, trackLook, trackTitle(v), v.kind === "delivery" ? `delivery:${v.record}` : "view:deliveries")).join("")}</ul><button class="ghost inline" data-act="view:deliveries">${esc(t("deliveries"))}</button>`
    : `<p>${esc(t("trk_none"))}</p>`}</div>`;
}
function deliveriesScreen(): string {
  const all = TRK.active("me"), done = S.deliveries.map((d) => TRK.view("delivery", d.id, "merchant")).filter((v): v is TrackView => !!v && v.ended);
  return `${topBar(t("deliveries"), "tab:home")}<div class="body"><ul class="list card" data-item="trackers">${[...all, ...done].map((v) => trackerLine(v, trackLook, trackTitle(v), v.kind === "delivery" ? `delivery:${v.record}` : "view:deliveries")).join("") || `<li><p class="info">${esc(t("trk_none"))}</p></li>`}</ul>${flash()}</div>`;
}
function deliveryScreen(): string {
  const d = S.deliveries.find((x) => x.id === S.delivery) ?? S.deliveries[0];
  const v = d ? TRK.view("delivery", d.id, "merchant") : null;
  if (!d || !v) return deliveriesScreen();
  return `${topBar(t("trk_k_delivery"), "view:deliveries")}<div class="body">${trackerHtml(v, trackLook, trackTitle(v))}
    <div class="card" data-item="track_link"><h2>${esc(t("trk_link"))}</h2>${copyFieldHtml(t, { name: t("trk_link"), value: `https://shop.lynkomni.com/track/${d.pid}`, shown: `shop.lynkomni.com/track/${d.pid}` })}</div>
    <p class="sub" data-item="tracking_privacy">${esc(t("trk_privacy"))}</p><p class="sub">${esc(t(d.own ? "own_rider" : "partner"))}</p>${flash()}</div>`;
}
/** Book a delivery for the sale just made: the shop's own rider when the plan has one, else the sandbox partner. The partner (or the
 *  rider's phone) reports each step; here a timer plays that part, and progress is a share of the trip, never a position. */
function bookDelivery(): void {
  const c = S.current; if (!c || S.deliveries.some((d) => d.order === c.sale.sale_id)) return;
  const own = (ent().own_riders ?? 0) !== 0, id = newId();
  const d: Delivery = { id, pid: publicId("DLV"), order: c.sale.sale_id, receipt: c.sale.receipt_number_local, own, timer: 0 };
  S.deliveries.unshift(d); S.delivery = id;
  emit("DeliveryRequested", { delivery_id: id, order_id: c.sale.sale_id, own_rider: own, price: own ? 0 : 1500, currency: pack().currency });
  const eta = new Date(Date.now() + 30 * 60_000).toISOString().slice(0, 19) + "Z";
  const steps: [number, () => void][] = [
    [700, () => { emit("DeliveryAccepted", { delivery_id: id, partner_reference: own ? "own-rider" : "SBXD-SAMPLE", eta }, "server"); }],
    [2200, () => { emit("DeliveryPickedUp", { delivery_id: id }, own ? "device" : "server"); TRK.setProgress("delivery", id, 0.1); }],
    [3600, () => { TRK.setProgress("delivery", id, 0.45); }], [5000, () => { TRK.setProgress("delivery", id, 0.8); }],
    [6400, () => { emit("DeliveryDelivered", { delivery_id: id, proof: "code" }, own ? "device" : "server"); toast(t("delivered")); }]];
  let i = 0;
  const next = (): void => { const st = steps[i]; if (!st) return; d.timer = window.setTimeout(() => { if (online()) { st[1](); i += 1; } next(); draw(); }, reduced() ? 150 : st[0] - (steps[i - 1]?.[0] ?? 0)); };
  next(); S.tab = "home"; S.view = "delivery"; draw();
}

function home(): string {
  if (office()) return officeHome();
  const blocks = homeBlocks(S.role, S.perms), sm = summary(), out: string[] = [`<p class="greet">${esc(t("hello", { shop: shop() }))}</p>`, DSH.searchField()];
  const kpis = blocks.filter((b) => b === "sales" || b === "profit").map((b) => `<div class="card kpi" data-item="${b === "sales" ? "today_sales" : "today_profit"}"${b === "sales" ? ' data-ask="number:today_sales"' : ""}><span>${esc(t(b === "sales" ? "today_sales" : "today_profit"))}</span><strong>${eyeMoneyHtml(t, { id: b === "sales" ? "today_sales" : "today_profit", value: money(b === "sales" ? sm.total : sm.profit), name: t(b === "sales" ? "today_sales" : "today_profit") })}</strong>${b === "sales" ? `<small>${esc(t("sales_count", { n: sm.count }))}</small>` : ""}</div>`);
  if (kpis.length) out.push(kpis.length === 2 ? `<div class="duo">${kpis.join("")}</div>` : kpis.join(""));
  if (blocks.includes("sales")) out.push(LA.answer === "number:today_sales" ? laSalesAnswer() : `<div data-item="ask_about">${askButtonHtml(laLook(), "number", "today_sales")}</div>`);
  for (const b of blocks) {
    if (b === "new_sale") out.push(`<button class="big" data-act="newsale" data-item="new_sale">${icon("ui-plus")}<span>${esc(t("new_sale"))}</span></button>`);
    if (b === "stock_check") out.push(`<button class="ghost" data-act="tab:stock">${esc(t("stock_check"))}</button>`);
    if (b === "alerts") {
      const a = stockAlerts(CATALOG, S.levels);
      const rows = [...a.negative.map((id) => [id, "neg", "below_zero"]), ...a.low.map((id) => [id, "low", "low_stock"])].slice(0, 4)
        .map(([id, c, k]) => `<button class="alertrow ${c}" data-act="product:${id}">${icon("ui-warning")}<span><b>${esc(item(id ?? "")?.name ?? "")}</b>${esc(t(k ?? ""))}</span>${icon("ui-chevron-right", "ic fwd")}</button>`);
      out.push(`<div class="card" data-item="stock_alerts"><h2>${esc(t("attention"))}</h2>${rows.join("") || `<p>${esc(t("stock_fine"))}</p>`}</div>`);
    }
    if (b === "chats") out.push(`<button class="card rowbtn" data-act="tab:chats" data-item="chats">${icon("product-chat")}<span class="main"><span class="nm">${esc(t("tab_chats"))}</span><span class="sub">${esc(unread() ? t("unread", { n: unread() }) : t("no_unread"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button>`);
    if (b === "insight") { const best = insight(S.sales); out.push(`<div class="card" data-item="insight"><h2>${icon("product-grow")}<span>${esc(t("insight"))}</span></h2><p>${esc(best ? t("best_seller", { product: best.name, qty: qtyText(best.qtyMilli) }) : t("no_insight"))}</p></div>`); }
    if (b === "pending") { out.push(onTheWayCard()); const p = pending(S.events.map((e) => e.sync)); out.push(`<button class="card rowbtn" data-act="sheet" data-item="pending_sync">${chip(p.state)}<span class="main"><span class="sub">${esc(p.count ? t("waiting_send", { n: p.count }) : t("all_sent"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button>`); }
  }
  out.push(plpHome()); out.push(sgHomeCard());
  return `${topBar(t("tab_home"))}<div class="body">${practiceBanner()}${out.join("")}</div>`;
}
// ---- Suggested connections (owner, locked 2026-12-16; blueprint section 113): only through ts/src/suggestview.ts ----------------
/** The gain is this phone's own sales (a sale's customer could have earned loyalty points): no card until the pattern is real.
 *  Owners and managers see the card; staff only send it to the owner. Never in practice mode, never on a customer's screen. */
const SGP = new SuggestHost(Math.floor(Date.now() / 86_400_000), ["lynkpos", "lynkstock", "lynkchat", "lynkacc", "lynkinv", "lynkcrm"], "business");
const sgpCounts = (): Record<string, number> => Object.fromEntries(sgLinksFor("lynkpos").filter((l) => l.other === "lynkrewards").map((l) => [l.id, S.sales.length]));
const sgpStaff = (): boolean => S.role !== "owner" && S.role !== "manager";
function sgHomeCard(): string {
  if (S.practice) return "";
  if (!SGP.open["home"]) SGP.card("home", "lynkpos", "home", sgpStaff() ? "owner" : S.role, sgpCounts());
  return sgCardHtml(SGP, "home", sgpLook(), sgpCounts(), sgpStaff());
}
function sgpLook(): SgLook {
  const usd = (c: number): string => formatMoney(c, "USD", locale());
  return { t, online: online(), lite: S.toggles.has("lite_mode"), name: (f) => forFamily(f) ?? DATA.sgFamilies[f]?.name ?? f,
    price: (f) => { const c = DATA.sgFamilies[f]?.from_cents; return c ? t("cx_from", { price: usd(c) }) : null; } };
}

/** Home of an office workspace (a person or an organisation without a till): money in and out this month, invoices waiting, things on their way. */
function officeHome(): string {
  const paid = S.invoices.filter((v) => v.state === "confirmed").reduce((a, v) => a + v.amount, 0), waiting = S.invoices.filter((v) => v.state !== "confirmed").length;
  return `${topBar(t("tab_home"))}<div class="body">${practiceBanner()}<p class="greet">${esc(t("hello", { shop: shop() }))}</p>${DSH.searchField()}
    <div class="duo"><div class="card kpi" data-item="today_sales"><span>${esc(t("money_in"))}</span><strong>${eyeMoneyHtml(t, { id: "money_in", value: money(paid), name: t("money_in") })}</strong></div><div class="card kpi" data-item="today_profit"><span>${esc(t("money_out"))}</span><strong>${eyeMoneyHtml(t, { id: "money_out", value: money(0), name: t("money_out") })}</strong></div></div>
    <button class="big" data-act="newinvoice" data-item="new_sale">${icon("ui-plus")}<span>${esc(t("new_invoice"))}</span></button>
    <button class="card rowbtn" data-act="tab:invoices" data-item="stock_alerts">${icon("ui-receipt")}<span class="main"><span class="nm">${esc(t("tab_invoices"))}</span><span class="sub">${esc(waiting ? t("waiting_send", { n: waiting }) : t("no_invoices"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button>
    <button class="card rowbtn" data-act="tab:books" data-item="insight">${icon("ui-doc")}<span class="main"><span class="nm">${esc(t("tab_books"))}</span><span class="sub">${esc(t("office_note"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button>
    <button class="card rowbtn" data-act="tab:customers" data-item="chats">${icon("ui-user")}<span class="main"><span class="nm">${esc(ww("tab_customers"))}</span><span class="sub">${esc(t("people_n", { n: CUSTOMERS.length }))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button>
    ${onTheWayCard()}<button class="card rowbtn" data-act="sheet" data-item="pending_sync">${chip(pending(S.events.map((e) => e.sync)).state)}<span class="main"><span class="sub">${esc(pending(S.events.map((e) => e.sync)).count ? t("waiting_send", { n: pending(S.events.map((e) => e.sync)).count }) : t("all_sent"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button></div>`;
}
/** Books of an office workspace: the categories this entity uses, each posting to one account of the global chart, and an organisation's funds. */
function booksTab(): string {
  const e = DATA.workspaces.entities[S.entity], cats = e?.categories, funds = e?.funds ?? [];
  const list = (side: "income" | "expense"): string => `<ul class="list card">${(cats?.[side] ?? []).map((c) => row(t("cat_" + c.id), "")).join("")}</ul>`;
  return `${topBar(t("tab_books"))}<div class="body"><div class="card" data-item="profit_loss"><h2>${esc(t("it_profit_loss"))}</h2><div class="kv"><span>${esc(t("money_in"))}</span><strong>${esc(money(0))}</strong></div><div class="kv"><span>${esc(t("money_out"))}</span><strong>${esc(money(0))}</strong></div></div>
    <h2 class="sect" data-item="expenses">${esc(t("categories_income"))}</h2>${list("income")}<h2 class="sect" data-item="cash_book">${esc(t("categories_expense"))}</h2>${list("expense")}
    ${funds.length ? `<h2 class="sect">${esc(t("funds"))}</h2><ul class="list card">${funds.map((f) => row(t("fund_" + f), "")).join("")}</ul>` : ""}
    <p class="sub" data-item="owed_to_me">${esc(t("office_note"))}</p><p class="sub" data-item="audit_export">${esc(t("full_pages_web", { path: "/accounting" }))}</p><span data-item="accountant_access" hidden></span>${flash()}</div>`;
}

function sell(): string {
  const c = S.current, tot = total();
  const due = (n: number): string => {
    const two = secondCurrency(n, pack().currency, pack().currency === "USD" ? "EUR" : "USD", fxEstimate(DATA.fx, DATA.fxDecimals));
    return `<div class="due"><span>${esc(t("total"))}</span><strong>${esc(money(n))}</strong></div>${two ? `<p class="sub second" data-item="second_currency">${esc(t("second_currency", { amount: formatMoney(two.amount, two.currency, locale()), currency: pack().currency }))}</p>` : ""}`;
  };
  if (PART.view && ["main", "basket", "pay", "sales"].includes(S.view)) return `${topBar(t("tab_sell"))}<div class="body">${PART.html()}</div>`;
  switch (S.view) {
    case "basket": {
      const c2 = cust();
      return `${topBar(t("basket"), "view:main")}<div class="body">${practiceBanner()}<ul class="list">${S.cart.lines().map((l) => `<li><div class="rowbtn"><span class="main"><span class="nm">${esc(l.product.name)}</span><span class="sub">${esc(money(l.product.price))}</span></span>
        <span class="stepper" data-item="quantity"><button class="iconbtn" data-act="dec:${l.product.id}" aria-label="-1 ${esc(l.product.name)}">${icon(l.qtyMilli > 1000 ? "ui-minus" : "ui-trash")}</button><output>${qtyText(l.qtyMilli)}</output><button class="iconbtn" data-act="inc:${l.product.id}" aria-label="+1 ${esc(l.product.name)}">${icon("ui-plus")}</button></span></div></li>`).join("") || `<li><p class="info">${esc(t("empty_basket"))}</p></li>`}</ul>${PART.basketHtml()}
        <label class="field" data-item="note"><span>${esc(t("sale_note"))}</span><input id="noteIn" autocomplete="off" value="${esc(S.saleNote)}" data-in="salenote" data-draft="salenote" placeholder="${esc(t("hint_note"))}" aria-label="${esc(t("sale_note"))}"></label>
        <label class="field" data-item="attach_customer"><span>${esc(t("attach_customer"))}</span><select id="custSel" data-in="customer"><option value="">${esc(t("no_customer"))}</option>${CUSTOMERS.map((x) => `<option value="${x.id}" ${x.id === S.customer ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
        ${c2 ? `<p class="sub">${esc(t("customer_attached", { name: c2.name }))}</p>` : ""}</div>
        <div class="foot"><div class="sum"><span>${esc(t("items", { n: S.cart.count() }))}</span><strong>${esc(money(tot))}</strong></div><span data-item="discount">${PART.moreHtml("iconbtn")}</span><button class="primary" data-act="view:pay" ${S.cart.count() ? "" : "disabled"}>${esc(t("charge"))}</button></div>`;
    }
    case "pay":
      return `${topBar(t("charge"), "view:basket")}<div class="body">${due(tot)}<p class="info">${esc(t("how_pay"))}</p>
        ${PAY_WAYS.map((w) => { const ok = wayOk(w.id), off = w.online && !online(); return `<button class="method${ok ? "" : " off"}" data-act="way:${w.id}" data-item="${w.id}">${icon(w.id === "cash" ? "ui-receipt" : w.id === "credit" ? "ui-user" : w.id === "qr" || w.id === "pay_link" ? "ui-qr" : w.id === "bank_transfer" ? "ui-pay-bank" : w.id === "mobile_money" ? "ui-pay-mobile-money" : "ui-pay-card")}<span>${esc(t("way_" + w.id))}</span>${!ok ? `<em>${esc(t("coming_soon"))}</em>` : off ? `<em>${esc(t("st_queued"))}</em>` : w.online ? `<em>${esc(t("sandbox"))}</em>` : ""}${icon("ui-chevron-right", "ic fwd")}</button>`; }).join("")}
        ${AT_TABLE ? "" : `<button class="method" data-act="view:split" data-item="split">${icon("ui-grid")}<span>${esc(t("way_split"))}</span>${icon("ui-chevron-right", "ic fwd")}</button>`}
        <p class="info" data-item="proof_warning">${icon("ui-warning")}<span>${esc(t("proof_warning"))}</span></p></div>`;
    case "cash": {
      const given = Number(S.input || "0"), enough = given >= tot;
      return `${topBar(t("way_cash"), "view:pay")}<div class="body">${due(tot)}
        <label class="field"><span>${esc(t("cash_given"))}</span><input id="cashIn" inputmode="numeric" autocomplete="off" value="${esc(S.input)}" data-in="cash" placeholder="${esc(hintFor("amount", t, locale()))}" aria-label="${esc(t("cash_given"))}"></label>
        <div class="quick">${quickCash(tot, NOTES).map((v) => `<button data-act="cash:${v}">${esc(money(v))}</button>`).join("")}</div>
        <div class="change ${enough ? "ok" : ""}"><span>${esc(t("change"))}</span><strong>${enough ? esc(money(change(tot, given))) : "–"}</strong></div></div>
        <div class="foot"><button class="primary" data-act="paycash" ${enough ? "" : "disabled"}>${esc(t("complete"))}</button></div>`;
    }
    case "momo": {
      const w = payWay(S.receiptWay || "mobile_money");
      const needsNumber = w?.id === "mobile_money";
      return `${topBar(t("way_" + (w?.id ?? "mobile_money")), "view:pay")}<div class="body">${due(tot)}
        ${needsNumber ? phoneField("momoIn", t("customer_phone"), S.input) : ""}
        ${w?.id === "qr" ? `<div class="qrbox" role="img" aria-label="${esc(t("pay_qr_shown"))}">${icon("ui-qr", "bigqr")}<p>${esc(t("pay_qr_shown"))}</p></div>` : ""}
        ${w?.id === "pay_link" ? `<p class="info">${icon("ui-info")}<span>${esc(t("pay_link_sent"))}</span></p>` : ""}
        ${w?.id === "tap_to_pay" || w?.id === "card" ? `<div class="tapbox">${icon("ui-pay-card", "bigqr")}<p>${esc(t(w.id === "tap_to_pay" ? "tap_phone" : "tap_terminal"))}</p></div>` : ""}
        <p class="info sbx">${icon("ui-info")}<span>${esc(t("sandbox"))}: ${esc(t("test_money"))}</span></p></div>
        <div class="foot"><button class="primary" data-act="payonline" data-wait ${!needsNumber || phoneOk("momoIn") ? "" : "disabled"}>${esc(t("send_to_partner"))}</button></div>`;
    }
    case "credit": {
      const c2 = cust(), need = creditNeedsCustomer("credit", S.customer || null);
      return `${topBar(t("way_credit"), "view:pay")}<div class="body">${due(tot)}
        <label class="field"><span>${esc(t("attach_customer"))}</span><select data-in="customer"><option value="">${esc(t("no_customer"))}</option>${CUSTOMERS.map((x) => `<option value="${x.id}" ${x.id === S.customer ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
        ${need ? noticeHtml(t, { level: "error", text: t("credit_needs_customer"), field: "custSel", fix: { label: t("fd_go_to", { field: t("attach_customer") }), focus: "custSel" } }) : `<p class="sub">${esc(t("credit_book_line", { name: c2?.name ?? "", amount: money((c2?.owes ?? 0) + tot) }))}</p>`}</div>
        <div class="foot"><button class="primary" data-act="paycredit" ${need ? "disabled" : ""}>${esc(t("complete"))}</button></div>`;
    }
    case "split": {
      const parts = S.parts, left = tot - parts.reduce((a, p) => a + p.amount, 0), chk = splitCheck(tot, parts.map((p) => p.amount));
      return `${topBar(t("way_split"), "view:pay")}<div class="body">${due(tot)}<ul class="list card">${parts.map((p, i) => row(`${t("way_" + p.way)} · ${money(p.amount)}`, "", `unsplit:${i}`)).join("") || `<li><p class="info">${esc(t("split_hint"))}</p></li>`}</ul>
        <p class="sub">${esc(t("split_left", { amount: money(Math.max(0, left)) }))}</p>
        <label class="field"><span>${esc(t("amount"))}</span><input id="splitIn" inputmode="numeric" autocomplete="off" value="${esc(S.input)}" data-in="split" placeholder="${esc(hintFor("amount", t, locale()))}" aria-label="${esc(t("amount"))}"></label>
        <div class="quick">${["cash", "mobile_money", "credit"].map((w) => `<button data-act="splitadd:${w}" ${Number(S.input || "0") > 0 && Number(S.input) <= left && wayOk(w) ? "" : "disabled"}>${esc(t("way_" + w))}</button>`).join("")}</div></div>
        <div class="foot"><button class="primary" data-act="paysplit" data-wait ${chk === "ok" && !(parts.some((p) => p.way === "credit") && !S.customer) ? "" : "disabled"}>${esc(t("complete"))}</button></div>`;
    }
    case "waiting": {
      const p = lastPayment(); if (!p || !c) return "";
      const st = paymentState(p.status, online()), failed = st === "failed";
      return `${topBar(t("way_" + (S.receiptWay || "mobile_money")), failed ? "view:pay" : undefined)}<div class="center">${due(c.sale.total)}${failed ? "" : `<div class="spinner" aria-hidden="true"></div>`}${st !== "cash" && st !== "credit" ? chip(st) : ""}
        <p>${esc(failed ? t("failed_note") : st === "queued" ? t("queued_note") : t("wait_momo"))}</p><p class="sub">${esc(t("proof_warning"))}</p></div>
        ${st === "queued" || st === "sent" ? `<div class="foot"><button class="primary" data-act="newsale">${esc(t("new_sale"))}</button></div>` : ""}
        ${failed ? `<div class="foot two"><button class="ghost" data-act="view:pay">${esc(t("other_method"))}</button><button class="primary" data-act="retry">${esc(t("try_again"))}</button></div>` : ""}`;
    }
    case "done": case "receipt": {
      if (!c) return "";
      const opts = receiptOptions(ent());
      return `${topBar(t("receipt"))}<div class="body"><div class="center">${icon("ui-check", "bigcheck")}<h1>${esc(t("done"))}</h1><p class="amount">${esc(money(c.sale.total))}</p>
        ${c.tendered !== undefined ? `<p>${esc(t("change"))}: <strong>${esc(money(change(c.sale.total, c.tendered)))}</strong></p>` : ""}</div>
        <div class="receipt"><span class="nm">${esc(t("receipt"))} ${esc(c.sale.receipt_number_local)}</span>${c.payments.map((p) => `<span>${esc(t("method_" + p.method))} · ${esc(money(p.amount))} ${p.status === "pending_confirmation" ? chip("sent") : p.status === "confirmed" ? chip("confirmed") : p.status === "failed" ? chip("failed") : ""}</span>`).join("")}
          <span>${esc(t("provisional"))}</span><span data-item="not_tax_receipt">${esc(t("not_tax"))}</span><span class="verify" data-item="verify_qr">${icon("ui-qr")}<span>${esc(t("verify_receipt"))}</span></span></div>
        <h2 class="sect">${esc(t("send_receipt"))}</h2><div class="quick">${["print", "qr", "chat_link", "sms_link"].map((o) => `<button data-act="receipt:${o}" data-item="${o}" ${opts.includes(o) ? "" : "disabled"}>${esc(t("rc_" + o))}</button>`).join("")}</div>
        ${opts.includes("chat_link") ? "" : `<p class="sub">${esc(t("message_receipts_plan"))}</p>`}
        <button class="ghost inline" data-act="deliver" ${S.deliveries.some((d) => d.order === c.sale.sale_id) ? "disabled" : ""}>${icon("ui-cart")}<span>${esc(t("deliver_order"))}</span></button>${flash()}</div>
        <div class="foot"><button class="primary" data-act="newsale">${esc(t("new_sale"))}</button></div>`;
    }
    case "off":
      return `${topBar(t("charge"), "view:pay")}<div class="center"><span class="pic" role="img" aria-label="${esc(DATA.pictures.offAlt)}">${S.theme === "dark" ? DATA.pictures.offDark : DATA.pictures.offLight}</span>
        <p class="nm">${esc(t("coming_soon"))}</p>${notifyBtn("payments")}</div><div class="foot"><button class="primary" data-act="view:pay">${esc(t("other_method"))}</button></div>`;
    case "sales": return salesToday();
    case "sale": return saleDetail();
    case "shift": return shiftScreen();
    case "practice": return practiceScreen();
    default: {
      const cats = ["all", "food", "drinks", "home"];
      const q = S.search.trim().toLowerCase();
      const items = CATALOG.filter((p) => (S.category === "all" || p.category === S.category) && (!q || p.name.toLowerCase().includes(q) || (p.barcode ?? "").includes(q)));
      return `${topBar(t("tab_sell"))}${practiceBanner()}<div class="selltools"><label class="search" data-item="search"><span class="sr">${esc(t("search"))}</span><input id="searchIn" data-in="search" aria-label="${esc(t("search"))}" placeholder="${esc(t("hint_search"))}" value="${esc(S.search)}" autocomplete="off"></label>
        <button class="iconbtn" data-act="scan" data-item="scan" aria-label="${esc(t("scan"))}">${icon("ui-qr")}</button><button class="iconbtn" data-act="voice" data-item="voice" aria-label="${esc(t("sell_by_voice"))}">${icon("ui-mic")}</button></div>
        <div class="cats" data-item="categories">${cats.map((k) => `<button data-act="cat:${k}" aria-pressed="${S.category === k}">${esc(t(k === "home" ? "household" : k))}</button>`).join("")}</div>
        <div class="body"><div class="grid">${items.map((p) => { const ql = S.cart.lines().find((l) => l.product.id === p.id); return `<button class="tile" data-act="add:${p.id}"><span class="nm">${esc(p.name)}</span><span class="pr">${esc(money(p.price))}</span>${ql ? `<span class="qty">${qtyText(ql.qtyMilli)}</span>` : ""}</button>`; }).join("") || `<p class="info">${esc(t("no_results"))}</p>`}</div>
        <div class="quick sellmore"><button data-act="view:sales">${esc(t("sales_today"))}</button><button data-act="view:shift">${esc(t("shift"))}</button><button data-act="tab:services">${esc(t("services_for_customers"))}</button><button data-act="view:practice">${esc(t("practice_mode"))}</button></div>${flash()}</div>
        <div class="foot"><div class="sum"><span>${esc(t("items", { n: S.cart.count() }))}</span><strong>${esc(money(tot))}</strong></div><button class="primary" data-act="view:basket" data-item="basket" ${S.cart.count() ? "" : "disabled"}>${esc(t("basket"))}</button></div>`;
    }
  }
}
function notifyBtn(service: string): string {
  return S.notified.has(service) ? `<p class="info">${icon("ui-bell")}<span>${esc(t("notify_done"))}</span></p>` : `<button class="linkbtn" data-act="notify:${service}">${esc(t("notify_me"))}</button>`;
}

// ---- inside Sell: today's sales, shifts, practice mode (41 E) -----------------------------------------------------------
function salesToday(): string {
  return `${topBar(t("sales_today"), "view:main")}<div class="body"><ul class="list card">${S.sales.map((s) => { const p = s.payments[s.payments.length - 1]; const ps = p ? paymentState(p.status, online()) : null;
    return `<li><button class="rowbtn" data-act="sale:${s.sale.sale_id}"><span class="main"><span class="nm">${esc(s.sale.receipt_number_local)} · ${esc(clock(s.at))}${s.voided ? ` · ${esc(t("voided"))}` : ""}</span><span class="sub">${esc(money(s.sale.total))}${s.returned ? ` · ${esc(t("refunded", { amount: money(s.returned) }))}` : ""}</span></span>${ps && ps !== "cash" && ps !== "credit" ? chip(ps) : ""}${icon("ui-chevron-right", "ic fwd")}</button></li>`; }).join("") || `<li><p class="info">${esc(t("no_sales_yet"))}</p></li>`}</ul></div>`;
}
function saleDetail(): string {
  const s = S.sales.find((x) => x.sale.sale_id === S.selected);
  if (!s) return salesToday();
  return `${topBar(s.sale.receipt_number_local, "view:sales")}<div class="body"><div class="card">${s.sale.lines.map((l) => `<div class="kv"><span>${esc(l.product_name)} × ${qtyText(l.quantity_milli)}</span><strong>${esc(money(l.line_total))}</strong></div>`).join("")}
    <div class="kv"><span>${esc(t("total"))}</span><strong>${esc(money(s.sale.total))}</strong></div></div>
    <button class="ghost inline" data-act="reprint" data-item="reprint">${esc(t("reprint"))}</button>
    ${s.voided ? `<p class="info">${esc(t("voided"))}</p>` : `<div class="card" data-item="void_reason"><h2>${esc(t("void_sale"))}</h2><div class="reasons">${VOID_REASONS.map((r) => `<button data-act="void:${r}">${esc(t("vr_" + r))}</button>`).join("")}</div></div>
    <div class="card" data-item="return_refund"><h2>${esc(t("return_refund"))}</h2><div class="stepper"><button class="iconbtn" data-act="rqty:-1" aria-label="-1">${icon("ui-minus")}</button><output>${S.returnQty}</output><button class="iconbtn" data-act="rqty:1" aria-label="+1">${icon("ui-plus")}</button></div>
      <label class="switch"><span>${esc(t("restock"))}</span><input type="checkbox" data-in="restock" ${S.restock ? "checked" : ""}></label>
      <div class="reasons">${RETURN_REASONS.map((r) => `<button data-act="return:${r}">${esc(t("rr_" + r))}</button>`).join("")}</div></div>`}${flash()}</div>`;
}
function shiftScreen(): string {
  const sh = S.shift;
  if (!sh) return `${topBar(t("shift"), "view:main")}<div class="body"><div class="card" data-item="open_float"><h2>${esc(t("open_shift"))}</h2>
    <label class="field"><span>${esc(t("opening_float"))}</span><input id="floatIn" inputmode="numeric" autocomplete="off" value="${esc(S.input)}" data-in="cashnum" placeholder="${esc(hintFor("amount", t, locale()))}" aria-label="${esc(t("opening_float"))}"></label>
    <button class="primary inline" data-act="openshift">${esc(t("open_shift"))}</button></div>${flash()}</div>`;
  return `${topBar(t("shift"), "view:main")}<div class="body"><div class="card" data-item="open_float"><div class="kv"><span>${esc(t("opening_float"))}</span><strong>${esc(money(sh.float))}</strong></div><div class="kv"><span>${esc(t("expected_in_drawer"))}</span><strong>${esc(money(expectedCash()))}</strong></div></div>
    <div class="card" data-item="cash_count"><h2>${esc(t("count_cash"))}</h2><label class="field"><span>${esc(t("counted"))}</span><input id="countIn" inputmode="numeric" autocomplete="off" value="${esc(S.input)}" data-in="cashnum" placeholder="${esc(hintFor("amount", t, locale()))}" aria-label="${esc(t("counted"))}"></label>
      <div class="reasons">${COUNT_KINDS.filter((k) => k !== "day_end").map((k) => `<button data-act="countkind:${k}" data-item="${k}" aria-pressed="${S.countKind === k}">${esc(t("ck_" + k))}</button>`).join("")}</div>
      <div class="foot two inline"><button class="ghost" data-act="countcash">${esc(t("count_cash"))}</button><button class="primary" data-act="closeshift" data-item="close_discrepancy">${esc(t("close_shift"))}</button></div>
      <p class="sub">${esc(t("difference_never_blocks"))}</p></div>${flash()}</div>`;
}
function practiceScreen(): string {
  return `${topBar(t("practice_mode"), "view:main")}<div class="body"><p class="info" data-item="marked_copy">${icon("ui-info")}<span>${esc(t("practice_mode_help"))}</span></p>
    <label class="switch"><span>${esc(t("practice_mode"))}</span><input type="checkbox" data-in="practice" ${S.practice ? "checked" : ""}></label>
    ${S.practice ? `<div class="card" data-item="practice_float"><div class="kv"><span>${esc(t("practice_float"))}</span><strong>${esc(money(S.practiceFloat))}</strong></div><p class="sub">${esc(t("practice_float_help"))}</p></div>` : ""}</div>`;
}

// ---- Stock (41 E) ------------------------------------------------------------------------------------------------------
function stock(): string {
  const p = item(S.product);
  const qtyPick = `<div class="card" data-item="quantity"><span class="sub">${esc(t("quantity"))}</span><div class="stepper"><button class="iconbtn" data-act="qty:-1" aria-label="-1">${icon("ui-minus")}</button><output>${S.qty}</output><button class="iconbtn" data-act="qty:1" aria-label="+1">${icon("ui-plus")}</button></div></div>`;
  const prodPick = `<label class="field"><span>${esc(t("product"))}</span><select data-in="product">${CATALOG.map((x) => `<option value="${x.id}" ${x.id === S.product ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>`;
  switch (S.view) {
    case "item": {
      if (!p) return "";
      const lv = level(p.id), st = stockState(lv, p.reorderAtMilli), hist = S.events.filter((e) => JSON.stringify(e.payload).includes(p.id)).slice(0, 5);
      return `${topBar(p.name, "view:main")}<div class="body"><div class="card"><div class="duo"><div class="kpi"><span>${esc(t("in_stock"))}</span><strong>${qtyText(lv)}</strong></div><div class="kpi"><span>${esc(t("reorder_at"))}</span><strong>${qtyText(p.reorderAtMilli)}</strong></div></div>
        ${st === "negative" ? `<p class="info">${icon("ui-warning")}<span>${esc(t("never_blocked"))}</span></p>` : ""}</div>
        <ul class="list card">${lineItem("price", t("price"), money(p.price))}${lineItem("cost", t("cost"), money(p.cost))}${lineItem("barcode", t("barcode"), p.barcode ?? "–")}${lineItem("variants", t("variants"), p.variants.length ? p.variants.join(", ") : t("no_variants"))}${lineItem("units", t("unit"), t("unit_" + p.unit))}
          ${lineItem("photos", t("photos"), t("add_photo"))}</ul><ul class="list card" data-item="stock_per_branch">${BRANCHES.map((b) => row(t("stock_at_branch", { branch: t("branch_" + b) }), qtyText(b === p.branch ? lv : S.branchLevels[b]?.[p.id] ?? 0))).join("")}</ul>
        <div class="card" data-item="history"><h2>${esc(t("history"))}</h2>${hist.map((e) => `<div class="kv"><span>${esc(e.type)}</span>${chip(e.sync)}</div>`).join("") || `<p class="sub">${esc(t("no_history"))}</p>`}</div>
        <div class="quick"><button data-act="view:received">${esc(t("received"))}</button><button data-act="view:count">${esc(t("count_set"))}</button><button data-act="view:remove">${esc(t("remove"))}</button><button data-act="view:move">${esc(t("move_branch"))}</button></div>${flash()}</div>`;
    }
    case "add":
      return `${topBar(t("add_product"), "view:main")}<div class="body"><p class="info">${esc(t("add_product_ways"))}</p>${FIRST_PRODUCT_WAYS.map((w) => `<button class="method" data-act="addway:${w}" data-item="${w}">${icon(w === "scan" ? "ui-qr" : w === "voice" ? "ui-mic" : w === "import" ? "ui-doc" : w === "photo" ? "ui-edit" : "ui-grid")}<span>${esc(t("way_add_" + w))}</span>${icon("ui-chevron-right", "ic fwd")}</button>`).join("")}${flash()}</div>`;
    case "received":
      return `${topBar(t("received"), "view:main")}<div class="body">${prodPick}<label class="field" data-item="supplier"><span>${esc(t("supplier"))}</span><select data-in="supplier">${SUPPLIERS.map((x) => `<option value="${x.id}" ${x.id === S.supplier ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>${qtyPick}
        <button class="primary inline" data-act="stock:received">${esc(t("save"))}</button>${flash()}</div>`;
    case "count":
      return `${topBar(t("count_set"), "view:main")}<div class="body"><div class="reasons">${(["full", "partial"] as const).map((m) => `<button data-act="countmode:${m}" data-item="${m}" aria-pressed="${S.countMode === m}">${esc(t("count_" + m))}</button>`).join("")}</div>
        <p class="sub">${esc(t(S.countMode === "full" ? "count_full_help" : "count_partial_help"))}</p>${prodPick}${qtyPick}<button class="primary inline" data-act="stock:count">${esc(t("save"))}</button>${flash()}</div>`;
    case "remove":
      return `${topBar(t("remove"), "view:main")}<div class="body">${prodPick}${qtyPick}<div class="card"><h2>${esc(t("reason"))}</h2><div class="reasons">${REMOVE_REASONS.map((r) => `<button data-act="stock:${r}" data-item="${REMOVE_ITEM[r] ?? r}">${esc(t("r_" + r))}</button>`).join("")}</div></div>${flash()}</div>`;
    case "move":
      return `${topBar(t("move_branch"), "view:main")}<div class="body">${prodPick}${lineItem("from_branch", t("branch"), t("branch_" + (p?.branch ?? "main")))}<label class="field" data-item="to_branch"><span>${esc(t("to_branch"))}</span><select data-in="moveto">${BRANCHES.map((b) => `<option value="${b}" ${b === S.moveTo ? "selected" : ""}>${esc(t("branch_" + b))}</option>`).join("")}</select></label>${qtyPick}
        <p class="sub">${esc(t("move_help"))}</p><button class="primary inline" data-act="stock:move">${esc(t("save"))}</button>${flash()}</div>`;
    case "suppliers":
      return `${topBar(t("suppliers"), "view:main")}<div class="body"><ul class="list card" data-item="supplier_list">${SUPPLIERS.map((s) => row(s.name, t("products_n", { n: CATALOG.filter((x) => x.supplier === s.id).length }))).join("")}</ul></div>`;
    case "reorder":
      return `${topBar(t("reorder"), "view:main")}<div class="body"><button class="primary inline" data-act="draftorder" data-item="drafts">${esc(t("draft_reorder"))}</button>
        <ul class="list card" data-item="purchase_orders">${S.orders.map((o) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(SUPPLIERS.find((x) => x.id === o.supplier)?.name ?? "")}</span><span class="sub">${esc(t("lines_n", { n: o.lines }))} · ${esc(t(o.state === "draft" ? "draft" : "purchase_order_sent"))}</span></span>${o.state === "draft" ? `<button class="ghost small" data-act="sendorder:${o.id}">${esc(t("confirm_send"))}</button>` : ""}</div></li>`).join("") || `<li><p class="info">${esc(t("no_drafts"))}</p></li>`}</ul>${flash()}</div>`;
    case "marketplace":
      return `${topBar(t("marketplace"), "view:main")}<div class="body"><ul class="list card" data-item="supplier_marketplace">${SUPPLIERS.map((s) => row(s.name, t("marketplace_line"))).join("")}</ul>
        <div class="card" data-item="buy_together"><h2>${esc(t("buy_together"))}</h2><p class="sub">${esc(t("buy_together_help"))}</p></div></div>`;
    case "labels":
      return `${topBar(t("labels"), "view:main")}<div class="body">${prodPick}<div class="label" data-item="labels">${esc(p?.name ?? "")}<strong>${esc(money(p?.price ?? 0))}</strong><span class="bars" aria-hidden="true" data-item="barcodes">${"|".repeat(28)}</span><span>${esc(p?.barcode ?? "")}</span></div>
        <button class="primary inline" data-act="printlabel">${esc(t("print_label"))}</button>${flash()}</div>`;
    case "import":
      return `${topBar(t("import_export"), "view:main")}<div class="body"><button class="method" data-act="importfile" data-item="import">${icon("ui-doc")}<span>${esc(t("import_products"))}</span>${icon("ui-chevron-right", "ic fwd")}</button>
        <button class="method" data-act="exportfile" data-item="export">${icon("ui-doc")}<span>${esc(t("export_products"))}</span>${icon("ui-chevron-right", "ic fwd")}</button><p class="sub">${esc(t("your_data_yours"))}</p>${flash()}</div>`;
  }
  const rank = { negative: 0, low: 1, ok: 2 } as const;
  const shown = stockFilter(CATALOG, S.levels, { state: S.stockFilter, category: S.category, branch: S.branch });
  const rows = [...shown].sort((a, b) => rank[stockState(level(a.id), a.reorderAtMilli)] - rank[stockState(level(b.id), b.reorderAtMilli)]).map((x) => {
    const st = stockState(level(x.id), x.reorderAtMilli);
    return `<li><button class="rowbtn" data-act="product:${x.id}">${icon("product-stock", "prod")}<span class="main"><span class="nm">${esc(x.name)}</span><span class="sub">${esc(t("in_stock"))}: ${qtyText(level(x.id))} · ${esc(t("branch_" + x.branch))}</span></span>
      ${st === "ok" ? "" : `<span class="pill ${st === "negative" ? "neg" : "low"}">${esc(t(st === "negative" ? "below_zero" : "low_stock"))}</span>`}</button></li>`;
  });
  return `${topBar(t("tab_stock"))}<div class="cats">${STOCK_FILTERS.map((f) => `<button data-act="sfilter:${f}" data-item="filter_${f}" aria-pressed="${S.stockFilter === f}">${esc(t("sf_" + f))}</button>`).join("")}</div>
    <div class="filters"><label class="field" data-item="filter_category"><span>${esc(t("category"))}</span><select data-in="category">${["all", "food", "drinks", "home"].map((k) => `<option value="${k}" ${S.category === k ? "selected" : ""}>${esc(t(k === "home" ? "household" : k))}</option>`).join("")}</select></label>
      <label class="field" data-item="filter_branch"><span>${esc(t("branch"))}</span><select data-in="branch">${["all", ...BRANCHES].map((b) => `<option value="${b}" ${S.branch === b ? "selected" : ""}>${esc(t(b === "all" ? "all" : "branch_" + b))}</option>`).join("")}</select></label></div>
    <div class="body"><ul class="list card">${rows.join("") || `<li><p class="info">${esc(t("no_results"))}</p></li>`}</ul>
    <div class="quick"><button data-act="view:add">${esc(t("add_product"))}</button><button data-act="view:received">${esc(t("received"))}</button><button data-act="view:count">${esc(t("count_set"))}</button><button data-act="view:remove">${esc(t("remove"))}</button>
      <button data-act="view:move">${esc(t("move_branch"))}</button><button data-act="view:suppliers">${esc(t("suppliers"))}</button><button data-act="view:reorder">${esc(t("reorder"))}</button><button data-act="view:marketplace">${esc(t("marketplace"))}</button>
      <button data-act="view:labels">${esc(t("labels"))}</button><button data-act="view:import">${esc(t("import_export"))}</button></div></div>`;
}

// ---- Chats (41 E, 44 E): customer-business and support only; LynkSupport pinned at the top ---------------------------
function chats(): string {
  const th = S.threads.find((x) => x.id === S.thread);
  if (S.view === "thread" && th) {
    if (online()) flushChats();
    const translated = th.lang !== "en" && !isTest() && th.lang !== S.lang;
    const actions = THREAD_ACTIONS.map((k) => `<button data-act="tact:${k}" data-item="${k}">${esc(t("ta_" + k))}</button>`).join("");
    const card = (kind: string, label: string): string => `<span class="mcard" data-item="attached_card">${icon(kind === "order" ? "ui-cart" : kind === "pay_link" ? "ui-qr" : kind === "receipt" ? "ui-receipt" : kind === "quote" ? "ui-doc" : kind === "photo" ? "ui-doc" : "product-stock")}<span>${esc(t("card_" + kind))}${label ? ` · ${esc(label)}` : ""}</span></span>`;
    const look: ChatLook = { t, icon: (id, cls) => icon(id, cls), chip: (st) => chip(st), card, clock, reducedMotion: reduced() };
    const msgs: ChatMsg[] = th.msgs.map((m) => ({ ...m, text: chatText(m.text), choices: m.choices?.map((c) => ({ id: c, label: t(c) })),
      noteHtml: !m.out && m.lang && m.lang !== "en" && translated ? `<button class="linkbtn small" data-act="original" data-item="translated_note">${esc(t(S.showOriginal ? "show_translation" : "translated_from", { lang: langName(m.lang) }))}</button>` : undefined }));
    const queued = th.msgs.filter((m) => m.out && m.state === "queued").length;
    const tools = `<div class="tactions" role="group" aria-label="${esc(t("chat_actions"))}">${actions}<button data-act="tact:mute" data-item="mute_chat" aria-pressed="${!!th.muted}">${esc(t(th.muted ? "ch_muted" : "ch_mute"))}</button></div>
      ${S.setting === "replies" ? `<div class="quick">${SAVED_REPLIES.map((r) => `<button data-act="reply:${r}">${esc(t(r))}</button>`).join("")}</div>` : ""}${S.setting === "mute" ? muteHtml(CHAT, look, th.muted) : ""}`;
    return `${topBar(th.name, "view:main")}${th.support ? `<p class="info">${icon("ui-info")}<span>${esc(t("support_pinned"))}</span></p>` : ""}
      ${th.assigned ? `<p class="sub">${esc(t("assigned_to", { name: th.assigned === "me" ? t("me") : th.assigned }))}</p>` : ""}
      ${threadHtml(CHAT, look, { id: th.id, kind: th.support ? "support" : "customer_business", title: th.name, side: "internal", msgs, sign: th.sign, online: online(),
        wasOffline: S.chatBack > 0, queued: online() ? S.chatBack : queued, unreadFrom: th.unreadFrom, reader: th.support ? "support" : "customer", teamView: true,
        draft: S.draft, draftHint: t("ch_hint_message"), warning: S.chatWarn, muted: th.muted, assistFirst: !!th.support && !th.person, reason: th.reason,
        details: S.chatDetails, beforeCompose: tools,
        ...(th.support ? { identity: th.agent ? { who: "support" as const, name: th.agent.name, supervisor: th.agent.supervisor } : { who: "assistant" as const } } : {}) })}`;
  }
  const shown = S.threads.filter((x) => x.support || S.chatFilter === "all" || (S.chatFilter === "unread" && x.unread > 0) || (S.chatFilter === "assigned" && x.assigned === "me") || (S.chatFilter === "orders" && x.order));
  const look: ChatLook = { t, icon: (id, cls) => icon(id, cls), chip: (st) => chip(st), clock, reducedMotion: reduced() };
  return `${topBar(t("tab_chats"))}<div class="cats">${CHAT_FILTERS.map((f) => `<button data-act="cfilter:${f}" data-item="filter_${f}" aria-pressed="${S.chatFilter === f}">${esc(t("cf_" + f))}</button>`).join("")}</div>
    <div class="body"><p class="info">${icon("ui-info")}<span>${esc(t("business_chat"))}</span></p><ul class="list card">${shown.map((x) => { const last = x.msgs[x.msgs.length - 1];
    const lastText = last?.card && !last.text ? t("card_" + last.card.kind) : chatText(last?.text ?? "");
    return inboxRowHtml(CHAT, look, { id: x.id, name: x.name, last: lastText, at: last ? last.at : null, unread: x.unread, support: x.support, sign: x.sign, muted: !!x.muted }, { online: online(), act: "thread", pinnedWord: t("pinned") }); }).join("")}</ul></div>`;
}
function threadAct(k: string): void {
  const th = S.threads.find((x) => x.id === S.thread); if (!th) return;
  if (k === "saved_replies") { S.setting = S.setting === "replies" ? "" : "replies"; draw(); return; }
  if (k === "mute") { S.setting = S.setting === "mute" ? "" : "mute"; draw(); return; }
  if (k === "photo") { startUpload(th); return; }
  if (k === "voice_note") { chatSound("record_start"); th.sign = undefined; setTimeout(() => { chatSound("record_stop"); sendMsg({ kind: "voice_note", label: "" }); }, 900); return; }
  if (k === "assign_staff") { th.assigned = th.assigned ? "" : (S.staff[1]?.name ?? "me"); toast(t(th.assigned ? "assigned_to" : "unassigned", { name: th.assigned })); return; }
  const kind = k === "send_product" ? "product" : k === "send_quote" ? "quote" : k === "send_pay_link" ? "pay_link" : k === "send_receipt" ? "receipt" : k === "photo" ? "photo" : "voice_note";
  const label = kind === "product" ? CATALOG[0]?.name ?? "" : kind === "quote" ? publicId("QUO") : kind === "pay_link" ? money(CATALOG[3]?.price ?? 0) : kind === "receipt" ? S.sales[0]?.sale.receipt_number_local ?? "" : "";
  sendMsg({ kind, label });
}

// ---- the Business hub (41 E): every section, in the blueprint's order, then the services waiting for a partner ---------------
/** Regulated parts open only when their licensed partner is signed for the country; until then "Coming to your country soon."
 *  with Notify me (global availability rule). The service each regulated item waits for: */
const REGULATED: Record<string, string> = { recovery: "recovery", evidence_packs: "payments", payout_splits: "payments", cards: "vcard", spend: "vcard", approvals: "vcard",
  issuer_display: "vcard", financing: "financing", protection: "insurance", brand_offers: "ads", received: "payments", payouts: "payments", fees: "payments" };
const serviceOn = (svc: string): boolean => {
  if (!S.realUser) return true;   // the sample country runs every partner as a sandbox
  const s = pack().services.find((x) => x.service === svc);
  return s ? s.state === "available" : false;
};
const lineItem = (id: string, label: string, value: string, act = ""): string => {
  const svc = REGULATED[id];
  if (svc && !serviceOn(svc)) return `<li data-item="${id}"><div class="rowbtn static"><span class="main"><span class="nm">${esc(label)}</span><span class="sub">${esc(t("coming_soon"))}</span></span>${notifyBtn(svc)}</div></li>`;
  return row(label, value, act).replace("<li>", `<li data-item="${id}">`);
};
function hubValue(item: string): string {
  const sm = summary(), a = stockAlerts(CATALOG, S.levels), owed = CUSTOMERS.reduce((x, c) => x + c.owes, 0);
  const com = S.reqs.filter((r) => r.state === "confirmed").reduce((x, r) => x + r.commission, 0);
  switch (item) {
    case "att_check_ins": case "att_people": return t("ppl_in_count", { n: PH.inCount(), of: PH.members.length });
    case "att_visitors": return t("ppl_at_inside_n", { n: PH.att.visitors.filter((v) => v.state === "inside").length });
    case "att_checkers": return String(PH.att.checkers.length);
    case "att_setup": case "sv_setup": return t(`ppl_setup_${PH.setup[item === "att_setup" ? "attendance" : "survey"]}`);
    case "q_places": return t(`ppl_setup_${PH.q.setup}`);
    case "q_sections": return String(PH.q.sections.length);
    case "q_tickets": return t("ppl_waiting_n", { n: PH.q.waiting().length });
    case "q_counters": return t("ppl_open_n", { n: PH.q.openCounters(), of: PH.q.counters.length });
    case "q_devices": return String(PH.q.devices.filter((x) => !x.locked).length);
    case "sv_after_payment": return t(PH.afterPayment ? "ppl_on" : "ppl_off");
    case "sv_results": return t("ppl_answers_n", { n: PH.s.rows().length });
    case "sv_surveys": return t("ppl_sv_open_n", { n: PH.s.liveCount() });
    case "sv_tasks": return String(PH.s.tasks.filter((x) => x.state === "created").length);
    case "sv_devices_home": return String(PH.s.devices.filter((x) => !x.locked).length);
    case "sales": return t("sales_count", { n: sm.count }) + " · " + money(sm.total);
    case "profit": return canSeeProfit(S.role, S.perms) ? money(sm.profit) : t("owner_only");
    case "payments": case "received": return money(sm.confirmed);
    case "cash_expected": return money(expectedCash());
    case "confirmed": return money(sm.confirmed);
    case "waiting": return money(sm.waiting);
    case "failed": return money(sm.failed);
    case "running_low": return t("products_n", { n: a.low.length + a.negative.length });
    case "unusual": return t("unusual_n", { n: S.notices.filter((n) => n.key === "n_cash_difference" || n.key === "n_below_zero").length });
    case "products": return t("products_n", { n: CATALOG.length });
    case "staff": return t("people_n", { n: S.staff.length });
    case "branches": return t("branches_n", { n: BRANCHES.length });
    case "period": return t("today");
    case "refunds": return money(S.sales.reduce((x, s) => x + s.returned, 0));
    case "who_owes_me": case "owed_to_me": return money(owed);
    case "directory": return t("people_n", { n: CUSTOMERS.length });
    case "commissions": return money(com);
    case "float": return money(PARTNERS.reduce((x, p) => x + p.float, 0));
    case "limits": { const l = combinedLimits(partner().limits); return t("limit_line", { per: money(l.per_transaction), day: money(l.per_day) }); }
    case "outlets": return ent().outlets === 0 || ent().outlets === undefined ? t("outlets_plan") : t("outlets_n", { n: S.outletList.length });
    case "seats": return t("people_n", { n: S.staff.length });
    case "devices": return t("devices_n", { n: S.devices.length });
    case "next_bill": return PLP_MADE ? formatMoney(PLP_MADE.nextBill(), "USD", locale()) : "";
    case "username": return S.username ? `@${S.username}` : t("not_set");
    case "link": case "shop_page": return S.username ? `shop.lynkomni.com/${S.username}` : t("not_set");
    case "online_orders": return t("orders_n", { n: S.threads.filter((x) => x.order).length });
    case "history": return t("runs_n", { n: S.runs.length });
    case "lessons": return t("lessons_n", { n: ACADEMY.length });
    default: return "";
  }
}
const REMOVE_ITEM: Record<string, string> = { damage: "damaged", loss: "lost", expiry: "expired" };
/** The rows of the LynkAttend, LynkQueue and LynkSurvey hub screens use the shared people words (web/shell "ppl_"), one translation everywhere. */
const PEOPLE_ITEM: Record<string, string> = { att_emulators: "emp_title", q_emulators: "emp_title", sv_emulators: "emp_title", emulators: "emp_title", att_setup: "ppl_setup_title", att_people: "ppl_people", att_check_ins: "ppl_at_check_ins", att_visitors: "ppl_at_visitors", att_checkers: "ppl_checkers", att_shifts: "ppl_at_shifts", att_leave: "ppl_at_leave",
  att_events: "ppl_at_events", att_devices: "ppl_at_door_devices", att_door: "ppl_door_title", att_reports: "ppl_reports",
  q_places: "ppl_qu_place", q_sections: "ppl_sections", q_counters: "ppl_counters", q_tickets: "ppl_qu_tickets", q_reception: "ppl_reception_title", q_counter: "ppl_counter_title", q_kiosk: "ppl_qu_kiosk", q_screen: "ppl_qu_screen",
  q_devices: "ppl_qu_devices", q_reports: "ppl_reports",
  sv_setup: "ppl_setup_title", sv_after_payment: "ppl_after_payment", sv_surveys: "ppl_surveys", sv_results: "ppl_results", sv_add_device: "ppl_add_device", sv_new: "ppl_sv_new",
  sv_research: "ppl_sv_research", sv_tasks: "ppl_sv_call_back", sv_panel_home: "ppl_sv_rewards_panel", sv_kiosk_home: "ppl_sv_answering", sv_devices_home: "ppl_sv_devices" };
const ACADEMY = ["lesson_first_sale", "lesson_stock", "lesson_cash", "lesson_credit", "lesson_proof"];
const HUB_ICON: Record<string, string> = { reports: "product-stat", daily_close: "ui-receipt", money: "product-mpay", invoicing: "product-inv", customers: "product-crm", loyalty: "product-rewards", books: "product-acc",
  growth: "product-grow", assistant: "ui-info", cards: "product-vcard", online_shop: "product-checkout", agent_earnings: "ui-commission", pickup_point: "ui-qr", attendance: "product-attend", queue: "product-queue", survey: "product-survey", team: "ui-user", branches_devices: "ui-grid", emulators: "ui-grid",
  plans_billing: "ui-receipt", settings: "ui-settings", academy: "ui-info", automations: "ui-sync" };
// ---- BIZZ & DEVICE section 3: the Storefront side of the Business app, stock held at online checkout, and LynkDriver --------
/** The Storefront side (core/sides.py): the same products, stock and money, offered to others; addresses are /e + the workspace path. */
const SF = { side: "internal" as "internal" | "external", listings: [] as { id: string; product: string; published: boolean }[], idCheck: "" as "" | "sent" | "confirmed",
  orders: [] as { id: string; hold: string; product: string; qty: number; state: UserState }[], flags: [] as string[] };
const SAMPLE_LST = ["LOLST-5260-1815-9081", "LOLST-3016-6131-8602", "LOLST-9139-0996-0308"];
const SAMPLE_ORD = "LOORD-8246-2819-4824";
const nowS = (): number => Math.floor(Date.now() / 1000);
/** Stock held for online checkout (ts/src/reservations.ts, same rules as core/reservations.py). */
const HOLDS = new Reservations((type, payload) => { emit(type, payload, "server"); });
/** LynkDriver on this device (testing control in the panel: up to date, not installed, update due, update overdue). */
const DRV = { installed: "1.4.0" as string | null, days: 0, attached: ["receipt_printer", "barcode_scanner", "cash_drawer"] };
/** All hardware of the business (DRIVER UPDATE D26), on practice hardware here. */
const HWL = practiceShop(nowS), HWS = dvState(), PRT = practicePrinting(nowS, "me");
const drvNow = (): number => DRIVERS.pack.released_at + DRV.days * 86400;
const drv = () => driverState(DRIVERS, DRV.installed, drvNow());
const SF_VIEW: Record<string, string> = { storefront: "storefront", storefront_listings: "sflistings", storefront_new_listing: "sfnew", storefront_orders: "sforders", storefront_pay_links: "sfcart", storefront_public_page: "sfpublic", storefront_stock: "sfstock", storefront_chats: "sfchats", storefront_payouts: "sfpayouts", driver: "driver", brand_settings: "brand", assistant_chat: "aichat" };
const sfBar = (title: string, back: string): string => `${topBar(title, back)}<p class="sidechip sf" data-side="external">${icon("ui-cart")}<span>${esc(t("sf_title"))}</span></p>`;
const sfPlanLine = (): string => t("sf_plan_line", { plan: t("tier_free"), share: new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 2 }).format((DATA.storefront?.share_bps.free ?? 0) / 10000) });
function heldList(): string {
  const now = nowS(), rows = CATALOG.filter((p) => HOLDS.held(p.id, now) > 0).map((p) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(p.name)}</span><span class="sub">${esc(t("sf_held_line", { qty: qtyText(HOLDS.held(p.id, now)) }))}</span></span></div></li>`);
  return `<div class="card" data-item="reserved_stock"><h2>${esc(t("sf_reserved"))}</h2>${rows.length ? `<ul class="list">${rows.join("")}</ul>` : `<p class="sub">${esc(t("sf_none_held"))}</p>`}<p class="sub">${esc(t("sf_stock_note"))}</p></div>`;
}
/** LynkMarket orders, problems, returns, reviews and figures (ts/src/marketdesk.ts), from the page's later part; the answers here are the sandbox's. */
let MESH_NEAR: MeshDemo | null = null;                       // nearby devices (LynkMesh), on a labelled sample
function nearBox(): string {
  if (!lateReady()) { whenLate(() => draw()); return `<div class="card">${skeletonHtml("list", t("loading"))}</div>`; }
  MESH_NEAR ??= new (late<typeof MeshDemo>("MeshDemo"))(nowS); return MESH_NEAR.html({ t, icon, time: (s) => clock(s * 1000), btn: "ghost small", owner: canChangeSettings(S.role) });
}
let MD: { key: string; desk: DeskDemo } | null = null;
function mdDesk(): DeskDemo {
  const key = S.country;
  if (MD?.key !== key) MD = { key, desk: new (late<typeof DeskDemo>("DeskDemo"))(CATALOG.map((p) => ({ name: p.name, price: p.price })), pack().currency, nowS(), t("mk_tell_hint"), () => draw()) };
  return MD.desk;
}
/** Orders from other sales channels (ts/src/outsideview.ts): handed over as an ordinary sale on this device. */
let OTD: { key: string; desk: OutsideDesk } | null = null;
function otDesk(): OutsideDesk {
  const key = S.country;
  if (OTD?.key !== key) OTD = { key, desk: new (late<typeof OutsideDesk>("OutsideDesk"))(late<typeof otSample>("otSample")(CATALOG.map((p) => ({ id: p.id, name: p.name, price: p.price })), nowS()), otSell) };
  return OTD.desk;
}
function otSell(o: OtOrder, total: number): void {
  S.receiptNo += 1; const cur = pack().currency, sale: SalePayload = { sale_id: newId(), receipt_number_local: `${DEVICE}-${S.receiptNo}`, subtotal: total, discount_total: 0, tax_total: 0, tax_mode: "none", total, currency: cur,
    lines: o.lines.map((l, i) => ({ line_no: i + 1, product_id: l.product, product_name: l.name, quantity_milli: l.qtyMilli, unit_price: l.price, discount: 0, line_total: otLineOf(l) })) };
  const p = paymentPayload(newId(), sale.sale_id, o.cash ? "cash" : "credit", total); emit("SaleRecorded", sale); emit("PaymentRecorded", { ...p, currency: cur });
  S.levels = afterSale(S.levels, sale); S.sales.unshift({ sale, payments: [p], voided: false, at: Date.now(), returned: 0 }); toast(t("saved"));
}
const otLineOf = (l: OtOrder["lines"][number]): number => lineTotal(l.qtyMilli, l.price, 0);
const mdDecimals = (): number => new Intl.NumberFormat("en", { style: "currency", currency: pack().currency }).resolvedOptions().maximumFractionDigits ?? 2;
const mdLook = (): DdLook => ({ t, esc, icon: (id) => icon(id, "ic fwd"), lang: locale(), dir: $("#display").dir === "rtl" ? "rtl" : "ltr", money: (n, c) => formatMoney(n, c, locale()), online: online(), now: nowS(), decimals: mdDecimals(),
  num: (n, d = 0) => new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n), clock: (s) => new Intl.DateTimeFormat(locale(), { timeZone: pack().tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(s * 1000) });
/** LynkAssist's chat (ts/src/rianview.ts) with the whole screen to itself, from the page's later part; its models are a sample here. */
function assistantChat(): string {
  const bar = topBar(t("it_assistant_chat"), "hub:assistant");
  if (!lateReady()) { whenLate(() => draw()); return `${bar}<div class="body" data-item="assistant_chat">${skeletonHtml("list", t("loading"))}</div>`; }
  return `${bar}<div class="body rn-body" data-item="assistant_chat">${OV.ro!.html(true)}</div>`;
}
function storefrontOrders(): string {
  if (!lateReady()) { whenLate(() => draw()); return `${sfBar(t("sf_orders"), "view:storefront")}<div class="body">${skeletonHtml("list", t("loading"))}</div>`; }
  return `${sfBar(t("sf_orders"), "view:storefront")}<div class="body">${mdDesk().html(mdLook())}<p class="sub">${esc(t("code_hint"))}</p>${mdDesk().desk.tab === "orders" && !mdDesk().desk.open ? `<div class="ms">${otDesk().html({ ...mdLook(), currency: pack().currency })}</div>` : ""}</div>`;
}
/** LynkCart for the seller (ts/src/cartdesk.ts), from the page's later part; the answers here are the sandbox's. */
let CARTD: { key: string; desk: CartDemo } | null = null;
function cdDesk(): CartDemo {
  const key = `${S.country}|${S.tier}`, i = ["free", "plus", "pro", "max"].indexOf(S.tier);
  if (CARTD?.key !== key) CARTD = { key, desk: new (late<typeof CartDemo>("CartDemo"))(CATALOG.map((p) => ({ name: p.name, price: p.price })), paymentOptions(pack(), true).map((w) => w.id), { codes: i > 0, plans: i > 1, domain: i > 2 }) };
  return CARTD.desk;
}
const cdLook = (): CpLook => ({ t, esc, icon: (id) => icon(id, "ic fwd"), money: (n) => money(n), num: mdLook().num, decimals: mdDecimals(), online: online(), day: (iso) => new Intl.DateTimeFormat(locale(), { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${iso}T00:00:00Z`)),
  hints: { amount: hintFor("amount", t, locale()), about: t("ckd_hint"), number: new Intl.NumberFormat(locale()).format(10) }, wayName: (id) => paymentOptions(pack(), true).find((w) => w.id === id)?.label ?? id });
function storefrontCart(): string {
  if (!lateReady()) { whenLate(() => draw()); return `${sfBar(t("it_pay_links"), "view:storefront")}<div class="body">${skeletonHtml("list", t("loading"))}</div>`; }
  return `${sfBar(t("it_pay_links"), "view:storefront")}<div class="body">${cdDesk().html(cdLook())}</div>`;
}
/** Who can find the shop, its own web address and deleting the Storefront (ts/src/marketpublic.ts), from the page's later part. */
let PUBD: { key: string; page: PublicDemo } | null = null;
function pbDesk(): PublicDemo {
  const key = `${S.country}|${S.tier}|${S.role}|${S.username}`;
  if (PUBD?.key !== key) PUBD = { key, page: new (late<typeof PublicDemo>("PublicDemo"))(S.username, CATALOG.map((p) => p.name), 0, S.role, S.tier === "max") };
  return PUBD.page;
}
function storefrontPublic(): string {
  if (!lateReady()) { whenLate(() => draw()); return `${sfBar(t("mkd_pb_title"), "view:storefront")}<div class="body">${skeletonHtml("list", t("loading"))}</div>`; }
  return `${sfBar(t("mkd_pb_title"), "view:storefront")}<div class="body">${pbDesk().page.html({ t, esc, num: (n) => mdLook().num(n), online: online(), handle: t(HANDLE_LABEL.shop), step: WY.step?.action === "storefront_delete" ? stepUpHtml(wyLook(), wySync()) : "" })}</div>`;
}
function storefrontHome(): string {
  return `${sfBar(t("tab_home"), "side:internal")}<div class="body">
    <div class="card" data-item="side_switch"><p class="sub">${esc(t("sf_side_note"))}</p><button class="ghost inline" data-act="side:internal">${icon("ui-home")}<span>${esc(t("sf_switch_to", { side: t("sf_business") }))}</span></button></div>
    <div class="card" data-item="storefront_plan"><h2>${esc(t("sf_plan"))}</h2><p>${esc(sfPlanLine())}</p></div>
    <ul class="list card"><li data-item="offers"><button class="rowbtn" data-act="view:sflistings">${icon("product-pos", "prod")}<span class="main"><span class="nm">${esc(t("sf_offers"))}</span><span class="sub">${esc(t("sf_n_offers", { n: SF.listings.filter((l) => l.published).length }))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button></li>
      <li data-item="market_orders"><button class="rowbtn" data-act="view:sforders">${icon("ui-cart", "prod")}<span class="main"><span class="nm">${esc(t("sf_orders"))}</span></span>${lateReady() && mdDesk().waiting + otDesk().waiting ? `<span class="ms-n">${esc(mdLook().num(mdDesk().waiting + otDesk().waiting))}</span>` : ""}${icon("ui-chevron-right", "ic fwd")}</button></li>
      <li data-item="cart_desk"><button class="rowbtn" data-act="view:sfcart">${icon("product-checkout", "prod")}<span class="main"><span class="nm">${esc(t("it_pay_links"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button></li>
      <li data-item="public_page"><button class="rowbtn" data-act="view:sfpublic">${icon("ui-search", "prod")}<span class="main"><span class="nm">${esc(t("mkd_pb_title"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button></li>
      <li data-item="orders"><button class="rowbtn" data-act="view:sfstock">${icon("product-stock", "prod")}<span class="main"><span class="nm">${esc(t("sf_stock"))}</span><span class="sub">${esc(t("sf_n_orders", { n: SF.orders.length }))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button></li>
      <li data-item="payouts"><button class="rowbtn" data-act="view:sfpayouts">${icon("product-mpay", "prod")}<span class="main"><span class="nm">${esc(t("sf_payouts"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button></li>
      <li><button class="rowbtn" data-act="view:sfchats">${icon("product-chat", "prod")}<span class="main"><span class="nm">${esc(t("sf_buyer_chats"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button></li>
      <li data-item="seller_support"><button class="rowbtn" data-act="dsh:help">${icon("ui-info", "prod")}<span class="main"><span class="nm">${esc(t("sf_seller_support"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button></li></ul>
    ${heldList()}${flash()}</div>`;
}
function storefrontListings(): string {
  const rows = SF.listings.map((l) => { const p = CATALOG.find((x) => x.id === l.product); return p ? `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(p.name)}</span><span class="sub">${esc(money(p.price))} · ${esc(l.published ? t("sf_published") : t("sf_waiting_identity"))} · <code>${esc(l.id)}</code></span></span>${l.published ? `<button class="ghost small" data-act="sfcheckout:${l.id}">${esc(t("sf_test_checkout"))}</button>` : ""}</div></li>` : ""; }).join("");
  return `${sfBar(t("sf_offers"), "view:storefront")}<div class="body"><div class="card" data-item="listings">${rows ? `<ul class="list">${rows}</ul>` : `<p class="sub">${esc(t("sf_no_offers"))}</p>`}</div>
    <button class="primary inline" data-item="new_listing" data-act="view:sfnew">${icon("ui-plus")}<span>${esc(t("sf_new_listing"))}</span></button>
    <div class="card" data-item="online_orders"><h2>${esc(t("sf_orders"))}</h2>${SF.orders.length ? `<ul class="list">${SF.orders.map((o) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(CATALOG.find((p) => p.id === o.product)?.name ?? "")} × ${o.qty}</span><span class="sub"><code>${esc(o.id)}</code></span></span>${chip(o.state)}</div></li>`).join("")}</ul>` : `<p class="sub">${esc(t("sf_no_orders"))}</p>`}</div>
    ${heldList()}${flash()}</div>`;
}
function storefrontNew(): string {
  const p = CATALOG[0] as Item;
  const id = SF.idCheck === "confirmed" ? `<p class="info">${icon("ui-check")}<span>${esc(t("sf_identity_ok"))}</span></p>` : SF.idCheck === "sent" ? `<p class="info">${icon("ui-sync")}<span>${esc(t("sf_identity_sent"))}</span></p>`
    : `<p class="sub">${esc(t("sf_needs_identity"))}</p><button class="ghost inline" data-act="sfidentity">${esc(t("sf_check_identity"))}</button>`;
  return `${sfBar(t("sf_new_listing"), "view:sflistings")}<div class="body"><div class="card"><p data-item="product"><strong>${esc(p.name)}</strong></p><p data-item="price">${esc(money(p.price))}</p>
    <p class="sub" data-item="stock_hold">${esc(t("sf_hold_note"))}</p></div>
    <div class="card" data-item="identity_check"><h2>${esc(t("sf_identity"))}</h2>${S.realUser ? `<p class="info">${icon("ui-info")}<span>${esc(t("coming_soon"))}</span></p>${notifyBtn("identity")}` : id}</div>
    <button class="primary inline" data-item="publish" data-act="sfpublish">${esc(t("sf_publish"))}</button>${flash()}</div>`;
}
function storefrontStock(): string {
  const rows = CATALOG.slice(0, 6).map((p) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(p.name)}</span><span class="sub">${esc(t("sf_free_line", { free: qtyText(HOLDS.free(p.id, level(p.id), nowS())), held: qtyText(HOLDS.held(p.id, nowS())) }))}</span></span></div></li>`).join("");
  return `${sfBar(t("sf_stock"), "view:storefront")}<div class="body"><ul class="list card" data-item="listings">${rows}</ul>${heldList()}<p class="sub" data-item="shared_stock">${esc(t("sf_shared_stock"))}</p>
    ${SF.flags.map((f) => `<p class="info warn">${icon("ui-warning")}<span>${esc(t("sf_conflict", { name: f }))}</span></p>`).join("")}${flash()}</div>`;
}
function storefrontChats(): string {
  return `${sfBar(t("sf_buyer_chats"), "view:storefront")}<div class="body"><p class="sub" data-item="buyer_chats">${esc(t("sf_buyer_chats_note"))}</p><div class="chips" data-item="filter_orders"><button class="pill" aria-pressed="true">${esc(t("sf_orders"))}</button></div><p class="sub">${esc(t("sf_no_chats"))}</p></div>`;
}
function storefrontPayouts(): string {
  return `${sfBar(t("sf_payouts"), "view:storefront")}<div class="body"><div class="card" data-item="payouts"><p class="sub">${esc(t("sf_no_payouts"))}</p></div><p data-item="share">${esc(sfPlanLine())}</p><p class="sub" data-item="provider">${esc(t("sf_payouts_note"))}</p></div>`;
}
const driverLine = (): string => { const d = drv(); return d.state === "current" ? t("drv_current", { v: d.latest }) : d.state === "not_installed" ? t("drv_not_installed") : d.state === "available" ? t("drv_due", { date: dateOnly((d.deadline ?? 0) * 1000) }) : t("drv_overdue_short"); };
const dateOnly = (ms: number): string => { try { return new Intl.DateTimeFormat(locale(), { timeZone: pack().tz, dateStyle: "medium" }).format(ms); } catch { return new Date(ms).toISOString().slice(0, 10); } };
function driverScreen(): string {
  const d = drv(), prompt = needsInstall(DRIVERS, DRV.attached, DRV.installed);
  const tone = d.state === "overdue" || d.state === "not_installed" ? "warn" : "";
  const virt = d.hardware === "virtual" ? DRV.attached.map((k) => `<li>${esc(t("drv_k_" + k))}: ${esc(t("drv_v_" + (driverFallback(DRIVERS, k) ?? "none")))}</li>`).join("") : "";
  return `${topBar(t("drv_title"), "hub:branches_devices")}<div class="body"><p class="sub">LynkDriver</p>
    <div class="card"><div class="kv" data-item="installed_version"><span>${esc(t("drv_installed"))}</span><strong>${esc(DRV.installed ?? t("drv_not_installed"))}</strong></div>
      <div class="kv" data-item="latest_version"><span>${esc(t("drv_latest"))}</span><strong>${esc(d.latest)}</strong></div>
      <p class="info ${tone}" data-item="update_deadline" role="status">${icon(tone ? "ui-warning" : "ui-check")}<span>${esc(d.state === "overdue" ? t("drv_overdue") : driverLine())}</span></p>
      <button class="primary inline" data-item="install_online" data-act="drvinstall" ${d.state === "current" ? "disabled" : ""}>${esc(t(DRV.installed ? "drv_update" : "drv_install"))}</button>
      <p class="sub" data-item="install_offline">${esc(t("drv_offline", { path: "lynkomni.com" + DRIVERS.where.offline }))}</p></div>
    <div class="card" data-item="attached_hardware"><h2>${esc(t("drv_attached"))}</h2><ul class="list">${DRV.attached.map((k) => `<li>${esc(t("drv_k_" + k))}${prompt.includes(k) ? ` · <strong>${esc(t("drv_needs"))}</strong>` : ""}</li>`).join("")}</ul></div>
    <div class="card" data-item="virtual_devices"><h2>${esc(t("drv_virtual"))}</h2>${virt ? `<ul class="list">${virt}</ul>` : `<p class="sub">${esc(t("drv_virtual_none"))}</p>`}<p class="sub">${esc(t("drv_never_blocks"))}</p></div>${flash()}</div>`;
}
// ---- Brand settings (PROFILE AND BRAND UPDATE 106, build table 106.9 section 5): logo, cover, colours and a live preview ---------
const BS = brandStart("");
/** The placeholder pictures (owner 2026-12-01): the person placeholder, LynkOmni's emblem for a business and its cover, from the brand module. */
setChatPictures(DATA.brand.identity);   // LynkAssist's and LynkSupport's profile pictures (CHAT IDENTITY 119)
setBrandPlaceholders({ person: DATA.icons["ui-user"] ?? "", business: markFor(DATA.brand.places, "placeholder-picture", false).svg,
  cover: markFor(DATA.brand.places, "placeholder-cover", false).svg, edit: DATA.icons["ui-edit"] ?? "" });
let bdPreviewPicked = false;   // the preview starts in the app's own theme until the owner picks one
const bdLook = () => ({ t, icon: (id: string) => icon(id), btn: { primary: "primary inline", secondary: "ghost inline" } });
/** A labelled sample picture drawn here from the design tokens (never stock or web art), so the page can be tried without a file. */
function bdSample(kind: "logo" | "cover"): BrandPic | null {
  const w = kind === "logo" ? 256 : 1500, h = kind === "logo" ? 256 : 500;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); if (!g) return null;
  const tk = tokens.light;
  g.fillStyle = kind === "logo" ? tk["accent-booking"] : tk["accent-essential"]; g.fillRect(0, 0, w, h);
  g.fillStyle = tk["accent-exchange"];
  if (kind === "logo") { g.beginPath(); g.arc(w / 2, h / 2, w * 0.3, 0, Math.PI * 2); g.fill(); }
  else { for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * (0.1 + i * 0.17), h * (i % 2 ? 0.3 : 0.7), h * 0.22, 0, Math.PI * 2); g.fill(); } }
  return { src: c.toDataURL("image/png"), w, h, sample: true };
}
function brandScreen(): string {
  BS.name = shop();
  if (!bdPreviewPicked) BS.preview = S.theme;
  return `${topBar(t("bd_title"), "hub:settings")}<div class="body">${brandSettingsHtml(bdLook(), BS)}${flash()}</div>`;
}
function bdAct(a: string): void {
  if (a === "bd:fromlogo") {
    const src = BS.logo?.src; if (!src) return;
    const img = new Image();
    img.onload = () => { const c = document.createElement("canvas"); c.width = 64; c.height = 64; const g = c.getContext("2d"); if (!g) return;
      g.drawImage(img, 0, 0, 64, 64); const hex = brandColourFrom(g.getImageData(0, 0, 64, 64).data);
      if (hex) { brandInput(BS, "bd:main", hex); } else toast(t("bd_no_colour_in_logo")); draw(); };
    img.src = src; return;
  }
  if (a.startsWith("bd:preview:")) bdPreviewPicked = true;
  if (a === "bd:pick:logo" || a === "bd:pick:cover") { document.getElementById(`bdFile${a.slice(8)}`)?.click(); return; }   // Change on the picture opens the file picker
  const fix = /^bd:(logo|cover):(fit|shrink|trim)$/.exec(a);
  if (fix) { bdFix(fix[1] as "logo" | "cover", fix[2] ?? ""); return; }
  const ask = /^bd:(logo|cover):ask$/.exec(a);
  const r = brandAct(BS, a, bdSample);
  if (ask && BS.why?.asked && bdLast) {   // the picture waits hidden for a person at LynkOmni
    const kind = ask[1] as "logo" | "cover", img = bdLast.img;
    const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d")?.drawImage(img, 0, 0);
    c.toBlob((b) => { if (b) void b.arrayBuffer().then((buf) => bdSend(kind, new Uint8Array(buf), "held")); }, "image/png");
  }
  if (r.record) {
    const p = palette(r.record.main), q = palette(r.record.second);
    if (p) emit("BrandColoursSet", { main: p.colour, ...(q ? { second: q.colour } : {}), adjusted: p.adjusted || !!q?.adjusted, near_lynkomni: p.near_lynkomni });
    else if (a === "bd:reset") emit("BrandLookReset", {});
    if (a === "bd:save") toast(t("bd_saved"));
  }
  if (r.redraw) draw();
}
/** The last chosen picture, kept on the device only while its problems show, so Crop to fit, Make it smaller and Trim the edges can
 *  work on it; nothing of it is sent before every rule passes. */
const PICTURE_SCAN_SIZE = BRANDING.pictures.scan.size;
let bdLast: { kind: "logo" | "cover"; img: HTMLImageElement; name: string } | null = null;
function bdScanCopy(img: HTMLImageElement): { w: number; h: number; rgba: Uint8ClampedArray } | null {
  const f = Math.max(1, Math.ceil(Math.max(img.naturalWidth, img.naturalHeight) / PICTURE_SCAN_SIZE));
  const w = Math.max(1, Math.floor(img.naturalWidth / f)), h = Math.max(1, Math.floor(img.naturalHeight / f));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); if (!g) return null;
  g.drawImage(img, 0, 0, w, h);
  return { w, h, rgba: g.getImageData(0, 0, w, h).data };
}
function bdCheck(kind: "logo" | "cover", bytes: Uint8Array<ArrayBuffer>, name: string, type: string): void {
  // the page only shows pictures from data addresses (web/pagesafety.v1.json img-src data:), so the file is read as one first
  const r = new FileReader();
  r.onload = () => {
    const src = String(r.result), img = new Image();
    img.onload = () => {
      if (!brandPicture(BS, kind, bytes, img.naturalWidth, img.naturalHeight, src, name, bdScanCopy(img))) { bdLast = { kind, img, name }; draw(); return; }
      bdLast = null;
      bdSend(kind, bytes, "shown");
    };
    img.onerror = () => { brandPicture(BS, kind, bytes, 0, 0, "", name); draw(); };
    img.src = src;
  };
  r.readAsDataURL(new Blob([bytes], { type }));
}
function bdSend(kind: "logo" | "cover", bytes: Uint8Array<ArrayBuffer>, result: "shown" | "held"): void {
  void crypto.subtle.digest("SHA-256", bytes).then((d) => {   // queued here; the cloud checks it again, cleans, sizes and scans it before it shows
    const pid = uuid7(Date.now(), (n) => crypto.getRandomValues(new Uint8Array(n)));
    emit("PictureAdded", { picture_id: pid, kind, sha256: Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, "0")).join("") });
    draw();
    if (online()) window.setTimeout(() => {
      emit("PictureChecked", { picture_id: pid, result }, "server");
      const pic = BS[kind]; if (result === "shown" && pic && pic.state === "queued") pic.state = "confirmed";
      draw();
    }, 700);
  });
}
function bdFile(el: HTMLInputElement): void {
  const kind = el.dataset["file"] === "bd:cover" ? "cover" : "logo", f = el.files?.[0];
  if (!f) return;
  void f.arrayBuffer().then((buf) => { bdCheck(kind, new Uint8Array(buf), f.name, f.type || "image/png"); el.value = ""; });
}
/** Crop to fit, Make it smaller and Trim the edges: the device redraws the picture and checks it again from the start. */
function bdFix(kind: "logo" | "cover", how: string): void {
  const last = bdLast; if (!last || last.kind !== kind) return;
  const W = last.img.naturalWidth, H = last.img.naturalHeight;
  let box: [number, number, number, number] = [0, 0, W, H];
  if (how === "fit") box = fitBox(kind, W, H);
  if (how === "trim") box = trimBox(BS.why?.problems ?? [], W, H) ?? box;
  const [ow, oh] = how === "shrink" || how === "fit" ? smallerSize(kind, box[2], box[3]) : [box[2], box[3]];
  const c = document.createElement("canvas"); c.width = ow; c.height = oh;
  const g = c.getContext("2d"); if (!g) return;
  g.drawImage(last.img, box[0], box[1], box[2], box[3], 0, 0, ow, oh);
  c.toBlob((b) => { if (b) void b.arrayBuffer().then((buf) => bdCheck(kind, new Uint8Array(buf), last.name, b.type)); }, "image/webp", 0.9);
}
const SF_SCREENS: Record<string, () => string> = { storefront: storefrontHome, sflistings: storefrontListings, sfnew: storefrontNew, sforders: storefrontOrders, sfcart: storefrontCart, sfpublic: storefrontPublic, sfstock: storefrontStock, sfchats: storefrontChats, sfpayouts: storefrontPayouts, driver: driverScreen, brand: brandScreen, aichat: assistantChat };
function business(): string {
  if (S.view === "hub" && S.hub) return hubSection(S.hub);
  if (S.view === "setting" && S.setting) return settingScreen(S.setting);
  const waiting = pack().services.filter((s) => s.state !== "available");
  const sideCard = `<div class="card sidecard" data-item="side_switch"><p class="sidechip">${icon("ui-home")}<span>${esc(t("sf_business"))}</span></p><button class="ghost inline" data-act="side:external">${icon("ui-cart")}<span>${esc(t("sf_switch_to", { side: t("sf_title") }))}</span></button></div>`;
  return `${topBar(t("tab_business"))}<div class="body">${webNote()}${sideCard}${DSH.searchField()}<ul class="list card">${HUB.map((h) => `<li data-item="${h.id}"><button class="rowbtn" data-act="hub:${h.id}">${icon(HUB_ICON[h.id] ?? "ui-grid", "prod")}<span class="main"><span class="nm">${esc(t("it_" + h.id))}</span>${hubValue(h.id === "daily_close" ? "sales" : h.id === "agent_earnings" ? "commissions" : "") ? `<span class="sub">${esc(hubValue(h.id === "daily_close" ? "sales" : "commissions"))}</span>` : ""}</span>${icon("ui-chevron-right", "ic fwd")}</button></li>`).join("")}</ul>
    <div class="card" data-item="waiting_services"><h2>${esc(t("it_waiting_services"))}</h2><ul class="list">${(waiting.length ? waiting : pack().services).map((s) => `<li class="svc">${icon(s.icon, "prod")}<span class="main"><span class="nm">${esc(s.name)}</span>
      <span class="sub">${esc(t(s.state === "available" ? "available" : "coming_soon"))}</span></span>${s.state === "available" ? `<span class="pill ok">${icon("ui-check")}</span>` : notifyBtn(s.service)}</li>`).join("")}</ul></div>${flash()}</div>`;
}
/** 44 C: a computer that is not a registered device sees the Business app as a web view, "View only on this computer". */
const webNote = (): string => (S.size === "web" ? `<p class="info" data-item="web_view">${icon("ui-info")}<span>${esc(t("view_only_computer"))}</span></p>` : "");
/** Pickup-point mode (NEW UPDATE 1, build section 3): parcels waiting here are handed over with the parcel's own code (works
 *  offline) or the person's Collect Pass (checked by the cloud, so it needs the network). When money is due, the pickup point
 *  chooses how the customer pays: cash is counted and the parcel handed over at once, also offline (a cash sale is never blocked;
 *  the cash is this shop's own and joins the till's expected cash); an electronic payment hands over only after the provider
 *  confirms. Each hand-over is one sealed record (ShipmentHandedOver, method and seal). Cash collected for another seller's parcel
 *  is recorded with the Open Delivery Network in build section 7B. */
interface Parcel { id: string; sale: string; ref: string; name: string; code: string; due: number; state: "waiting" | "choose" | "paying" | "handed"; method: "code" | "collect_pass"; failed: boolean; cash: boolean; seal: string }
const sixDigits = (): string => Array.from({ length: 6 }, () => String(randomBelow(10))).join("");
const PP = { input: "", passCode: sixDigits(), note: "", cash: [] as { at: number; amount: number }[],
  parcels: [{ name: "Aline", due: 0 }, { name: "Eric", due: 4500 }, { name: "Grace", due: 2000 }].map((x): Parcel => ({ id: newId(), sale: newId(), ref: publicId("SHP"), name: x.name, code: sixDigits(), due: x.due, state: "waiting", method: "code", failed: false, cash: false, seal: "" })) };
/** Cash taken at the pickup counter since the shift opened: part of what the drawer should hold. */
const pickupCash = (): number => PP.cash.filter((c) => c.at >= (S.shift?.openedAt ?? 0)).reduce((n, c) => n + c.amount, 0);
async function handOver(p: Parcel, paid: "none" | "cash" | "electronic"): Promise<void> {
  const handover_id = newId(), method = p.method;
  const bytes = new TextEncoder().encode(JSON.stringify({ shipment_id: p.id, handover_id, from_role: "pickup_point", to_role: "receiver", method, paid, amount: paid === "none" ? 0 : p.due, at: Math.floor(Date.now() / 1000) }));
  const seal = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
  p.state = "handed"; p.failed = false; p.cash = paid === "cash"; p.seal = seal; PP.note = "pp_handed";
  emit("ShipmentHandedOver", { shipment_id: p.id, handover_id, from_role: "pickup_point", to_role: "receiver", method, seal });
  draw();
}
function collectParcel(): void {
  const code = PP.input.trim(), waiting = PP.parcels.filter((p) => p.state === "waiting");
  let p = waiting.find((x) => x.code === code), method: "code" | "collect_pass" = "code";
  if (!p && code === PP.passCode) {
    if (!online()) { PP.note = "pp_pass_online"; draw(); return; }      // the Collect Pass is checked by the cloud
    p = waiting[0]; method = "collect_pass";
  }
  if (!p) { PP.note = "pp_code_bad"; draw(); return; }
  PP.input = ""; PP.note = ""; p.method = method;
  if (p.due <= 0) { void handOver(p, "none"); return; }
  p.state = "choose"; draw();                                            // money is due: cash or electronic
}
/** Cash on collection: counted by the staff, recorded as a cash payment and handed over at once. Works offline. */
function payCash(): void {
  const p = PP.parcels.find((x) => x.state === "choose"); if (!p) return;
  PP.cash.push({ at: Date.now(), amount: p.due });
  emit("PaymentRecorded", { ...paymentPayload(newId(), p.sale, "cash", p.due), currency: pack().currency });
  void handOver(p, "cash");
}
/** Electronic payment on collection: the parcel is handed over only after the provider confirms. */
function payElectronic(): void {
  const p = PP.parcels.find((x) => x.state === "choose"); if (!p) return;
  if (!online()) { PP.note = "pp_pay_online"; draw(); return; }
  p.state = "paying"; p.failed = false; PP.note = ""; draw();
  if (S.outcome === "silent") return;                                    // the provider stays silent: the parcel stays here
  window.setTimeout(() => {
    if (S.outcome === "confirm") void handOver(p, "electronic"); else { p.state = "choose"; p.failed = true; PP.note = "pp_pay_failed"; draw(); }
  }, reduced() ? 300 : 2600);
}
const ppState = (p: Parcel): UserState => (p.state === "handed" ? "confirmed" : p.state === "paying" ? "sent" : p.failed ? "failed" : "queued");
function pickupPoint(): string {
  const ask = PP.parcels.find((x) => x.state === "choose");
  return `<p class="sub">${esc(t("pp_help"))}</p><ul class="list card">${PP.parcels.map((p) => `<li data-parcel="${p.state}"><div class="rowbtn static"><span class="main"><span class="nm">${esc(p.name)} · ${esc(p.ref)}</span>
    <span class="sub">${esc(p.cash ? t("pp_paid_cash", { amount: money(p.due) }) : p.due > 0 && p.state !== "handed" ? t("pp_due", { amount: money(p.due) }) : t("pp_paid"))}${p.state === "waiting" ? ` · ${esc(t("pp_sample_code", { code: p.code }))}` : ""}</span>
    ${p.state === "paying" ? `<span class="sub">${esc(t("pp_waiting_provider"))}</span>` : ""}${p.seal ? `<span class="sub">${esc(t("pp_sealed", { hash: p.seal.slice(0, 12) }))}</span>` : ""}</span>${chip(ppState(p))}</div></li>`).join("")}</ul>
    ${ask ? `<div class="card" data-pay-choice><p><strong>${esc(t("pp_choose", { amount: money(ask.due) }))}</strong></p>
      <button class="primary inline" data-act="ppcash">${esc(t("pp_cash"))}</button> <button class="ghost inline" data-act="ppelec">${esc(t("pp_electronic"))}</button></div>`
    : `<label class="field"><span>${esc(t("pp_enter_code"))}</span><input id="ppIn" data-in="ppcode" inputmode="numeric" value="${esc(PP.input)}" autocomplete="off"></label>
    <button class="primary inline" data-act="ppcollect" ${PP.input.length === 6 ? "" : "disabled"}>${esc(t("pp_hand_over"))}</button>
    <p class="sub">${esc(t("pp_sample_pass", { code: PP.passCode }))}</p>`}${PP.note ? `<p class="info" role="status">${icon("ui-info")}<span>${esc(t(PP.note))}</span></p>` : ""}`;
}
// ---- MASTER UPDATE section 3: the owner's side of LynkAssist, thresholds and summary, remote lock and wipe, Get a card ------
const owner = (): boolean => S.role === "owner";
const m3Switch = (inKey: string, on: boolean, label: string, disabled = false): string => `<label class="switch"><span>${esc(label)}</span><input type="checkbox" data-in="${inKey}" ${on ? "checked" : ""} ${disabled ? 'disabled data-why="owner_only"' : ""}></label>`;
function m3Assistant(): string {
  const areas = ["selling", "stock", "devices", "shifts", "cash"];
  const asked = M3.requests.filter((r) => r.state === "asked");
  const reqs = asked.length ? `<ul class="list card" data-item="ask_owner">${asked.map((r) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(t("m3_request_line", { who: r.by, amount: money(r.amount) }))}</span><span class="sub">${esc(t("as_card_title"))}</span></span>
    ${laMayAnswer(r) ? `<button class="primary small" data-act="m3req:approve:${r.id}">${esc(t("ntf_act_approve"))}</button><button class="ghost small" data-act="m3req:deny:${r.id}">${esc(t("ntf_act_deny"))}</button>` : ""}</div></li>`).join("")}</ul>` : "";
  const hist = M3.history.length ? `<ul class="list card" data-item="assist_history">${M3.history.slice(0, 5).map((h) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(t("m3_act_" + h.action))}</span><span class="sub">${esc(h.by)} · ${esc(clock(h.at))}</span></span>${chip(h.state === "queued" ? "queued" : h.state === "done" ? "confirmed" : "failed")}</div></li>`).join("")}</ul>` : `<p class="sub">${esc(t("m3_none_yet"))}</p>`;
  const d = decideOffline("correct_price", { role: S.role === "owner" ? "owner" : "manager", confirmed: true, standing: [...M3.standing] }, online());
  return `<div class="card" data-item="assist_controls"><h2>${esc(t("m3_controls"))}</h2>${owner() ? "" : `<p class="sub">${esc(t("owner_only"))}</p>`}
    ${areas.map((a) => m3Switch(`m3area:${a}`, !M3.areasOff.has(a), t("m3_area_" + a), !owner())).join("")}
    ${m3Switch("m3ask:void_sale_within_rules", M3.askFirst.has("void_sale_within_rules"), t("m3_ask_first_void"), !owner())}
    ${m3Switch("m3standing:correct_price", M3.standing.has("correct_price"), t("m3_standing_price"), !owner())}<p class="sub">${esc(t("m3_standing_note"))}</p></div>
    <div class="card" data-item="assist_fix"><h2>${esc(t("m3_try_fix"))}</h2><p>${esc(t("m3_act_correct_price"))}</p><p class="sub">${esc(d.needs === "none" ? t("m3_runs_now") : d.offline === "queue" ? t("m3_queued_note") : t(String(d.why).startsWith("as_") ? String(d.why) : "as_why_confirm"))}</p>
      <div class="la-tries"><button class="ghost inline" data-act="la:try:price" ${M3.areasOff.has("stock") ? "disabled" : ""}>${esc(t("at_try_price"))}</button><button class="ghost inline" data-act="la:try:round" ${M3.areasOff.has("stock") ? "disabled" : ""}>${esc(t("at_round_all"))}</button></div></div>
    ${reqs}<h2>${esc(t("m3_history"))}</h2>${hist}`;
}
function m3Settings(): string {
  const ro = !owner();
  const num = (k: string, v: number, label: string): string => `<label class="field"><span>${esc(label)}</span><input inputmode="numeric" autocomplete="off" data-in="m3num:${k}" value="${v}" ${ro ? 'disabled data-why="owner_only"' : ""} placeholder="${esc(hintFor("count", t, locale()))}" aria-label="${esc(label)}"></label>`;
  return `<div class="card" data-item="business_notifications"><h2>${esc(t("m3_thresholds"))}</h2>${num("cashDiff", M3.cashDiff, t("m3_cash_diff", { currency: pack().currency }))}${num("stockLow", M3.stockLow, t("m3_stock_low"))}
    ${num("discountBps", M3.discountBps / 100, t("m3_cashier_discount"))}<p class="sub">${esc(t("m3_limits_note"))}</p></div>
    <div class="card" data-item="owner_summary"><h2>${esc(t("m3_summary"))}</h2>${m3Switch("m3sum:consent", M3.summary.consent, t("m3_summary_on"), ro)}
      <label class="field"><span>${esc(t("m3_summary_when"))}</span><select data-in="m3sum:period" ${ro ? 'disabled data-why="owner_only"' : ""}><option value="day" ${M3.summary.period === "day" ? "selected" : ""}>${esc(t("m3_daily"))}</option><option value="week" ${M3.summary.period === "week" ? "selected" : ""}>${esc(t("m3_weekly"))}</option></select></label>
      <label class="field"><span>${esc(t("m3_summary_channel"))}</span><select data-in="m3sum:channel" ${ro ? 'disabled data-why="owner_only"' : ""}>${["bell", "email", "text"].map((c) => `<option value="${c}" ${M3.summary.channel === c ? "selected" : ""}>${esc(t("msg_ch_" + c))}</option>`).join("")}</select></label>
      <p class="sub">${esc(t("m3_summary_note"))}</p></div>`;
}
function m3Devices(): string {
  const devs = [{ id: "pt", name: t("m3_dev_terminal") }, { id: "ct", name: t("m3_dev_tablet") }];
  const line = (id: string): string => { const st = M3.devState[id] ?? ""; return st === "lock_sent" || st === "wipe_sent" ? t(st === "lock_sent" ? "m3_lock_sent" : "m3_wipe_sent") : st === "locked" ? t("m3_locked") : t("active"); };
  return `<div class="card" data-item="remote_lock"><h2>${esc(t("m3_remote"))}</h2><ul class="list">${devs.map((d) => { const st = M3.devState[d.id] ?? "";
    return `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(d.name)}</span><span class="sub">${esc(line(d.id))}${d.id === "pt" && M3.integrity ? ` · ${esc(t("m3_integrity_held"))}` : ""}</span></span>
      ${st === "wipe_confirm" ? `<span class="sub">${esc(t("m3_wipe_unsent", { n: 3 }))}</span><button class="primary small" data-act="m3dev:wipeok:${d.id}" ${owner() ? "" : "disabled"}>${esc(t("m3_wipe_anyway"))}</button>`
      : `<button class="ghost small" data-act="m3dev:lock:${d.id}" ${owner() || S.role === "manager" ? "" : "disabled"}>${esc(t("m3_lock"))}</button><button class="ghost small" data-act="m3dev:wipe:${d.id}" ${owner() ? "" : "disabled"}>${esc(t("m3_wipe"))}</button>`}</div></li>`; }).join("")}</ul>
    <p class="sub">${esc(t("m3_remote_note"))}</p></div>`;
}
function m3Cards(): string {
  if (S.realUser) return `<div class="card"><p class="info">${icon("ui-info")}<span>${esc(t("coming_soon"))}</span></p>${notifyBtn("vcard")}</div>`;
  const c = M3.card, groups = ["prepaid", "debit", "credit"];
  const mine = `<ul class="list card" data-item="card_groups">${c.list.map((x) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(cardName(x.group, x.tier))}</span><span class="sub">${esc(cardWord(x.group))} · ${esc(t("m3_ending", { last4: x.last4 }))}${x.group === "credit" ? ` · ${esc(t("card_lender"))}` : ""}</span></span></div></li>`).join("")}</ul>`;
  const compare = `<ul class="list card" data-item="card_compare">${groups.map((g) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(cardName(g, c.tier))} · ${esc(cardWord(g))}</span><span class="sub">${esc(t("m3_group_" + g))}</span></span></div></li>`).join("")}</ul>`;
  const form = c.state === "sent" ? `<p class="info" role="status">${icon("status-sent")}<span>${esc(t("card_sent"))}</span></p>` : c.state === "confirmed" ? `<p class="info" role="status">${icon("status-confirmed")}<span>${esc(t("card_confirmed"))}</span></p>`
    : `<label class="field"><span>${esc(t("card_which"))}</span><select data-in="m3card:group">${groups.map((g) => `<option value="${g}" ${c.group === g ? "selected" : ""}>${esc(cardName(g, c.tier))}</option>`).join("")}</select></label>
      ${cardFormFields(c.group).filter((f) => f !== "holder" && f !== "form").map((f) => f.endsWith("consent") ? m3Switch(`m3cardf:${f}`, false, t(`card_f_${f}`)) : `<label class="field"><span>${esc(t(`card_f_${f}`))}</span><input autocomplete="off" data-in="m3cardf:${f}" ${f === "account" ? "data-sensitive" : `placeholder="${esc(f === "credit_kind" ? t("card_f_credit_kind") : hintFor("amount", t, locale()))}"`} aria-label="${esc(t(`card_f_${f}`))}"></label>`).join("")}
      <button class="primary inline" data-act="m3card:send" ${online() ? "" : "disabled"}>${esc(t("card_send"))}</button>${online() ? "" : `<p class="sub">${esc(t("m3_card_online"))}</p>`}`;
  return `${mine}<div class="card" data-item="get_a_card"><h2>${esc(t("card_get"))}</h2>${compare}${form}<p class="sub">${esc(t("m3_card_note"))}</p></div>`;
}
// The first time a person opens a service, one card shows what it is and where to start (catalog/names.v1.json welcome_rule).
const HUB_NAME: Record<string, string> = { attendance: "attend", queue: "queue", survey: "survey", invoicing: "inv", customers: "crm", books: "acc", reports: "stat", loyalty: "rewards", growth: "grow", assistant: "assist", cards: "vcard" };
function hubWelcome(id: string): string {
  const name = nameById(HUB_NAME[id] ?? ""), reg = DATA.screens.find((s) => s.id === id); if (!name || !reg) return "";
  const go = (i: string): string => AT_HOME[i] ? `hub:${AT_HOME[i]}` : QU_HOME[i] ? `hub:${QU_HOME[i]}` : SV_HOME[i] ? `hub:${SV_HOME[i]}` : "";
  return welcomeCard(name, t, reg.items.slice(0, 3).map((i) => ({ label: itemLabel(i), act: go(i) })), { act: "nmw", icon });
}
function hubSection(id: string): string {
  const html = hubBody(id), w = hubWelcome(id);
  return w ? html.replace('<div class="body">', `<div class="body">${w}`) : html;
}
// ---- the parts every service shares (CONNECT UPDATE 71.3, section 4 row 71.9 step 2b): drawn by ts/src/sharedview.ts ----
const SHV = sampleShared(Math.floor(Date.now() / 1000));
const shvLook = (): SharedLook => ({ t, esc, icon: (id) => icon(id), name: (f) => forFamily(f) ?? f,
  date: (secs) => new Intl.DateTimeFormat(locale(), { timeZone: pack().tz, day: "numeric", month: "short" }).format(secs * 1000), btn: { primary: "primary inline", secondary: "ghost inline" },
  toggle: (on, act, label, why) => `<label class="switch mini"><span class="sr">${esc(label)}</span><input type="checkbox" data-act="${esc(act)}"${on ? " checked" : ""}${why ? ` disabled data-why="${esc(why)}"` : ""}></label>` });
/** The business's own adverts (build section 12, blueprint 93.6): samples here, services/ad_sales.py in real use. */
const adpHost: AdpHost = { phone: { html: (id, label, country, digits, submitted) => phoneFieldHtml(fieldCtx(), { id, label, country, digits, submitted }), value: (country, digits) => phoneValue(fieldCtx(), country, digits) }, languages: () => Object.keys(DATA.i18n), brand: () => ({ name: shop(), colour: BS.main, logo: BS.logo?.src ?? "" }), me: "u-owner", org: "sample-shop", at: () => Math.floor(Date.now() / 60_000), online: () => online(), later: (fn) => { window.setTimeout(() => { fn(); draw(); }, 700); }, home: () => pack().code, sample: true, products: () => CATALOG.map((p) => ({ id: p.id, name: p.name, price: money(p.price), left: Math.floor((START[p.id] ?? 0) / 1000), cents: p.price })), countries: () => Object.fromEntries(DATA.packOrder.map((c) => [c, { index: 100, blocked: [], allowed: [], on: true }])), log: (type, payload) => { emit(type, payload, "server"); } };
let ADP: AdPages | null = null;
const adp = (): AdPages => (ADP ??= late<typeof sampleAdverts>("sampleAdverts")(adpHost, S.lang, { bread: t("adp_x_bread"), beds: t("adp_x_beds"), why: t("adp_x_why") }));
const adpMoney = (c: number): string => new Intl.NumberFormat(locale(), { style: "currency", currency: "USD" }).format(c / 100);
const adpLook = (): AdpLook => ({ t, esc, icon: (id) => icon(id), lang: S.lang, locale: locale(), btn: { primary: "primary inline", secondary: "ghost inline" }, money: adpMoney, day: (d) => new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", timeZone: "UTC" }).format(d * 86_400_000),
  country: countryNamer(locale(), DATA.packs as unknown as FieldCtx["packs"], t("sample_country")), language: DATA.i18n[S.lang]?.native ?? S.lang });
const SHV_BACK: Record<SharedPage, string> = { calendar: "view:main", contacts: "view:main", recycle_bin: "hub:settings", audit: "hub:settings", consents: "hub:settings", test_copy: "hub:settings",
  role_inbox: "view:main", broadcast: "view:main", message_results: "view:main", email_in: "hub:settings", message_wording: "hub:settings" };
const shvBuilt = (section: string): boolean => section === "4" || ["1", "2", "3", "3A", "3B"].includes(section);
/** LynkSaver (SAVER 9c and 10.6): the same Plans page as in the browser, made from the later part. */
let PLP_MADE: PlansPage | null = null, plpTier = "";
function plp(): PlansPage {
  if (!PLP_MADE || plpTier !== S.tier) { plpTier = S.tier; PLP_MADE = new (late<typeof PlansPage>("PlansPage"))(DATA.saverPlans, "2026-11-25", [...(S.tier === "free" ? [] : [["2026-08-03", "lynkpos", S.tier] as const]), ["2026-08-20", "lynkinv", "plus"], ["2026-09-12", "lynkacc", "plus"]], () => S.toggles.has("lite_mode"), [{ id: "lake", name: "Lake Bakery", held: [["2026-11-03", "lynkpos", "plus"], ["2026-11-03", "lynkstock", "plus"]], proven: true }, { id: "hill", name: "Hill Tailors", held: [["2026-11-12", "lynkinv", "plus"]], proven: false }], { branches: ["Kimironko", "Nyamirambo", "Huye"] }); }
  return PLP_MADE;
}
/** LynkSaver for the business's own customers (SAVER everywhere, part 4): sample goods, sample sales and one discount that is on. */
let SX_MADE: SaverTool | null = null;
function sxt(): SaverTool {
  const cur = pack().currency; if (SX_MADE?.currency === cur) return SX_MADE;
  const g: [string, string, number, number][] = [["rice", t("p_rice"), 1800, 1350], ["beans", t("p_beans"), 2000, 1500], ["oil", t("p_oil"), 3500, 2800], ["sugar", t("p_sugar"), 1900, 1450], ["soap", t("p_soap"), 800, 500], ["water", t("p_water"), 1000, 600]];
  SX_MADE = new (late<typeof SaverTool>("SaverTool"))(g.map(([id, name, price, cost]) => ({ id, name, price, cost })), ["lynkpos.sale", "lynkcheckout.basket", "market.basket", "lynkinv.contracts", "lynkstock.orders"], "pro", [["rice", "oil", "sugar"], ["soap"], ["rice", "beans", "oil", "sugar", "soap"], ["water", "soap"], ["beans", "oil", "water"], ["oil"]], cur).sample("2026-10-15", t("sx_name_hint"));
  OV.inv.L.saver = late<typeof saverDoor>("saverDoor")(() => SX_MADE!.E, "lynkinv.contracts");
  OV.sales.sales.saver = late<typeof saverDoor>("saverDoor")(() => SX_MADE!.E, "lynkstock.orders");          // the same rules price a client's subscriptions in LynkInv
  SX_MADE.shops = [{ id: "lake", name: "Lake Bakery" }, { id: "hill", name: "Hill Tailors" }];
  return SX_MADE;
}
const sxLook = (): SxLook => ({ t: (k, v) => t(k, v), money, locale: locale(), today: "2026-11-25", may: S.role === "owner" || S.role === "manager", label: (f) => forFamily(f) ?? nameById(f) ?? f, esc, per: 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: pack().currency }).resolvedOptions().maximumFractionDigits ?? 2), btn: "primary inline", ghost: "ghost inline" });
function saverToolPhone(): string { if (!lateReady()) { whenLate(() => draw()); return skeletonHtml("list", t("loading")); } return sxt().page(sxLook()); }
const plpLook = (): PpLook => ({ t: (k, v) => t(k, v), money: (c) => formatMoney(c, "USD", locale()), locale: locale(), online: online(), still: S.toggles.has("lite_mode"), may: S.role === "owner", today: "2026-11-25", label: (f) => forFamily(f) ?? f, tier: (x) => t(`card_${x}`), mark: (f) => { const id = iconOf(forFamily(f) ?? f); return id ? icon(id) : ""; }, esc, btn: "primary inline", ghost: "ghost inline" });
function plpAct(a: string): boolean {
  if (!lateReady() || !/^(ob|pl):/.test(a)) return false; const p = plp(), r = p.act(a, plpLook()); if (!r) return false;
  if (r === "page") { S.tab = "business"; S.view = "setting"; S.hub = "settings"; S.setting = "plans_billing"; }
  const sync = (): void => { const at = p.clock.plans["lynkpos"]?.tier ?? "free"; if (at !== S.tier) { plpTier = at; act(`tier:${at}`); } else draw(); };
  sync(); if (r === "wait") setTimeout(() => { p.answer(online()); sync(); }, 1400);
  document.querySelector<HTMLElement>(`#app [data-act="${CSS.escape(a)}"]`)?.focus({ preventScroll: true }); return true;
}
/** After each draw: the panel over the screen when it is open, and the one orbit that moves. */
function plpAfter(): void {
  document.getElementById("plpPanel")?.remove(); if (!PLP_MADE || S.screen !== "app") return;
  const h = PLP_MADE.panelHtml(plpLook()); if (h) { const d = document.createElement("div"); d.id = "plpPanel"; d.innerHTML = h; $("#app").append(d); } PLP_MADE.wire($("#app"));
}
/** Home: the owner sees the small orbit with the next step; staff never see the business's plans or money. */
const plpHome = (): string => S.role !== "owner" || S.practice ? "" : `<div class="card pl-home" data-item="saver">${lateReady() ? plp().small(plpLook()) : ""}</div>`;
whenLate(() => { const slot = document.querySelector("#app .pl-home"); if (slot && !slot.innerHTML) { slot.innerHTML = plp().small(plpLook()); plp().wire($("#app")); } });
/** The Me page: LynkSaver in words only, for the owner. */
const plpMe = (): string => S.role !== "owner" || S.practice || !lateReady() ? "" : `<button type="button" class="ob-side card" data-act="setting:plans_billing">${plp().line(plpLook())}</button>`;
function shvPlans(): string {
  if (!lateReady()) { whenLate(() => draw()); return skeletonHtml("list", t("loading")); }
  const p = plp(), rows = Object.entries(DATA.planLimits).map(([family, tiers]) => { const tier = p.clock.plans[family]?.tier ?? "free"; const lim = tiers[tier] ?? {};
    return { family, tier, limits: Object.entries(lim).map(([key, limit]) => ({ key, limit, used: key === "customers" ? 37 : 12 })) }; });
  return p.page(plpLook()) + (S.role === "owner" ? plansLimitsHtml(rows, shvLook()) : "");
}
// ---- LynkAcc, LynkInv, LynkCRM and LynkStat in the Business app (section 4 row 66.10): the same office pages as the browser, drawn by ts/src/officeview.ts ----
const OF_HUB: Record<string, OfficeService> = { books: "lynkacc", invoicing: "lynkinv", customers: "lynkcrm", reports: "lynkstat", contact_centre: "lynkchat", feedback_programme: "lynksurvey", agents: "lynkassist", flows: "lynkflow", campaigns: "lynkgrow", protect: "lynkguard", till_office: "lynkpos", card_office: "lynkvcard", shipments: "lynktrace", bookings: "lynkbooking", driving: "lynkmotion_land", sailing: "lynkmotion_sea", flying: "lynkmotion_air", developers: "lynkdev", school: "lynkschool", property: "lynkproperty", exchange: "lynkexchange", own_apps: "own_apps", checks: "lynkcheck", academy: "lynkacademy", loyalty: "lynkrewards", buy_many: "lynkessential", betting: "lynkbet" };
// the office views are made from the later part the first time they are used (ts/src/later.ts): the first screen never waits for them
const OV: OfficeView = madeLater<OfficeView>((): OfficeView => new (late<typeof OfficeView>("OfficeView"))({ langs: () => Object.entries(PACKS).map(([code, p]) => ({ code, name: p.native, dir: p.dir })), say: (l, k, v = {}) => (PACKS[l]?.texts[k] ?? EN[k] ?? k).replace(/\{(\w+)\}/g, (m, x: string) => (x in v ? String(v[x]) : m)), sold: broughtSale, lang: () => S.lang, out: (href, label) => `<h3>${esc(label)}</h3>${outAddressHtml(t, href)}`, projects: (page, title) => WV.port.door(page, title), portfolio: () => WV.port.P, workforce: () => WV.wf.E, payroll: () => WV.pay.P, openAct: (f) => { const h = Object.keys(OF_HUB).find((x) => OF_HUB[x] === f) ?? Object.keys(WK_HUB).find((x) => WK_HUB[x] === f); return h ? `hub:${h}` : ""; }, t, money, icon, chip, nav: NAV, role: "owner", user: "u-owner", business: () => shop(), today: "2026-11-20", taxBp: () => DATA.taxBp[S.country] ?? 0, dark: () => S.theme === "dark", country: () => S.country, online: () => online(),
  chat: { number: (n) => new Intl.NumberFormat(locale()).format(n), dayText: (d) => new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(d)), lang: () => S.lang, langName: () => PACKS[S.lang]?.native ?? S.lang, country: () => S.country, online: () => online(), redraw: () => rnDraw(), run: (a) => act(a), mic: async () => (await PM_GATE.need("microphone")) === "use", ready: () => knowledgeFor(PACKS, S.lang), currency: () => pack().currency, locale: () => locale(), trade: () => (S.btype === "restaurant" ? "food" : S.btype === "no_till" ? "services" : "shop") }, redraw: () => draw(), gate: () => PM_GATE, tier: () => S.tier }));
let OFP = "";                                       // the office page open inside its hub
const ofPages = (svc: OfficeService): readonly { id: string; slot: string }[] => OFFICE_PAGES[svc].filter((p) => p.id !== "ag_chat");   // the chat has its own screen on a phone (assistantChat)
const ofCurrent = (svc: OfficeService): string => (ofPages(svc).some((p) => p.id === OFP) ? OFP : ofPages(svc)[0]!.id);
function officeHub(id: string, svc: OfficeService): string {
  const cur = ofCurrent(svc);
  const menu = `<div class="pk-chips of-pages" role="group" aria-label="${esc(t("it_" + id))}">${ofPages(svc).map((p) => `<button class="pk-chip" data-act="page:${esc(p.id)}" aria-pressed="${p.id === cur}">${esc(t(`of_page_${p.id}`))}</button>`).join("")}</div>`;
  if (!lateReady()) { whenLate(() => draw()); return `${menu}<div class="of-phone">${skeletonHtml("list", t("loading"))}</div>`; }   // the later part is still arriving
  if (svc === "lynkexchange" && OV.xd.pending && WY.step?.action === "exchange_money") return `<div class="xd-step">${stepUpHtml(wyLook(), wySync())}</div>`;   // paying abroad asks for the shared card first
  return `${menu}<div class="of-phone">${OV.draw(svc, cur)}</div>`;
}
// ---- LynkHR, LynkProj and LynkFiles in the Business app (build section 4B step 4): the same pages as the browser, drawn by ts/src/workview.ts ----
const WK_HUB: Record<string, WorkService> = { people: "lynkhr", projects: "lynkproject", documents: "lynkfiles" };
const WV: WorkView = madeLater<WorkView>((): WorkView => new (late<typeof WorkView>("WorkView"))({ phone: adpHost.phone!, places: OV.places, country: () => S.country, invoicer: () => late<typeof pfInvoicerFor>("pfInvoicerFor")(OV.inv.L), t, money, icon, chip, nav: NAV, today: "2026-11-25", dealPlans: () => OV.pipe.deals.plans(OV.pipe.who), contracts: () => OV.ct.draw("fl_contracts"), contractBook: () => OV.ct, exitSurvey: () => OV.fb.exitDoor(), books: () => OV.acc.books, expenses: (page) => OV.exp.draw(page), commission: (page) => OV.com.draw(page), success: (page) => OV.cs.draw(page), revenue: (page) => OV.rev.draw(page), capital: (page) => OV.fa.draw(page), controlling: (page) => OV.co.draw(page), assist: (page) => OV.rd.draw(page), forecast: (page) => OV.fc.draw(page) }));
let WKP = "";                                       // the page open inside its hub
const WK_IDS = new Set(Object.values(WORK_PAGES).flatMap((ps) => ps.map((p) => p.id)));
const wkCurrent = (svc: WorkService): string => (WORK_PAGES[svc].some((p) => p.id === WKP) ? WKP : WORK_PAGES[svc][0]!.id);
const OF_IDS = new Set(Object.values(OFFICE_PAGES).flatMap((ps) => ps.map((p) => p.id)));
const itemLabel = (i: string): string => WK_IDS.has(i) ? t(`wk_page_${i}`) : OF_IDS.has(i) ? t(`of_page_${i}`) : t(PEOPLE_ITEM[i] ?? "it_" + i);
function workHub(id: string, svc: WorkService): string {
  const cur = wkCurrent(svc);
  const menu = `<div class="pk-chips of-pages" role="group" aria-label="${esc(t("it_" + id))}">${WORK_PAGES[svc].map((p) => `<button class="pk-chip" data-act="page:${esc(p.id)}" aria-pressed="${p.id === cur}">${esc(t(`wk_page_${p.id}`))}</button>`).join("")}</div>`;
  if (!lateReady()) { whenLate(() => draw()); return `${menu}<div class="of-phone">${skeletonHtml("list", t("loading"))}</div>`; }
  return `${menu}<div class="of-phone">${WV.draw(svc, cur)}</div>`;
}
/** A page of a hub is drawn under the hub's own list, so a tap on a row brings the page into view; without this the tap looks dead. */
function hubPageInView(): void { document.querySelector(".of-phone")?.scrollIntoView({ block: "start" }); }
function hubBody(id: string): string {
  const reg = DATA.screens.find((s) => s.id === id); if (!reg) return "";
  if ((SHARED_PAGES as readonly string[]).includes(id)) { SHV.role = S.role === "owner" ? "owner" : S.role === "manager" ? "manager" : "staff";
    return `${topBar(t(sharedTitle(id as SharedPage)), SHV_BACK[id as SharedPage])}<div class="body">${webNote()}${sharedPage(id as SharedPage, SHV, shvLook(), { links: DATA.consentLinks, built: shvBuilt })}${flash()}</div>`; }
  if (id === "passes") return `${topBar(t("ps_b_title"), "hub:settings")}<div class="body">${webNote()}${passDeskHtml(PD, psLook(), psLeads())}${flash()}</div>`;
  if (id === "saver_tool") return `${topBar(t("sx_title"), "hub:settings")}<div class="body">${saverToolPhone()}${flash()}</div>`;
  if (id === "work_apps") return `${topBar(t("pm_wa_title"), "hub:settings")}<div class="body">${webNote()}${waPage()}${flash()}</div>`;
  if (id === "adverts" && !lateReady()) { whenLate(() => draw()); return `${topBar(t("adp_title"), "hub:growth")}<div class="body">${skeletonHtml("list", t("loading"))}</div>`; }
  if (id === "adverts") return `${topBar(t("adp_title"), "hub:growth")}<div class="body">${webNote()}${adp().html(adpLook())}${flash()}</div>`;   // the business's own adverts (build section 12)
  if (id === "suggestions") return `${topBar(t("cx_title"), "hub:settings")}<div class="body">${webNote()}${sgCentreHtml(SGP, [...SGP.on], sgpLook())}${flash()}</div>`;   // the owner's control centre (suggested connections)
  const page = AT_PAGES[id];
  if (page) return `${topBar(t(page.title), "hub:attendance")}<div class="body">${webNote()}${page.draw()}${flash()}</div>`;
  const qpage = QU_PAGES[id];
  if (qpage) return `${topBar(t(qpage.title), "hub:queue")}<div class="body">${webNote()}${qpage.draw()}${flash()}</div>`;
  if (EM_PAGES[id]) return emulatorPage(id);
  const spage = SV_PAGES[id];
  if (spage) return `${topBar(t(spage.title), "hub:survey")}<div class="body">${webNote()}${spage.draw()}${flash()}</div>`;
  const back = "view:main";
  const rows = (items: readonly string[], act: (i: string) => string = () => ""): string => `<ul class="list card">${items.map((i) => lineItem(i, itemLabel(i), hubValue(i), act(i))).join("")}</ul>`;
  let extra = "";
  switch (id) {
    case "daily_close": extra = `<p class="sub">${esc(t("daily_close_help"))}</p><button class="primary inline" data-act="closeday">${esc(t("close_day"))}</button>`; break;
    case "reports": case "invoicing": case "customers": case "books": case "contact_centre": case "feedback_programme": case "agents": case "flows": case "campaigns": case "protect": case "till_office": case "card_office": case "shipments": case "bookings": case "driving": case "sailing": case "flying": case "developers": case "checks": case "own_apps": case "loyalty": case "exchange": case "school": case "property": case "buy_many": case "betting": extra = officeHub(id, OF_HUB[id]!); break;
    case "people": case "projects": case "documents": extra = workHub(id, WK_HUB[id]!); break;
    case "assistant": extra = `<button class="primary inline" data-act="view:aichat">${icon("product-assist")}<span>${esc(t("of_page_ag_chat"))}</span></button><label class="field"><span>${esc(t("it_ask"))}</span><input id="askIn" data-in="ask" value="${esc(S.ask)}" autocomplete="off" placeholder="${esc(t("hint_ask"))}" aria-label="${esc(t("it_ask"))}"></label><button class="ghost inline" data-act="ask">${esc(t("send"))}</button>
      ${S.answer ? laSalesAnswer() : ""}<p class="sub">${esc(t("assist_never"))}</p>${laPreview()}${m3Assistant()}${laControls()}`; break;
    case "cards": extra = `<p class="sub">${esc(t("cards_issuer"))}</p>${m3Cards()}`; break;
    case "online_shop": extra = `${handleFieldHtml({ id: "userIn", kind: "shop", value: S.userDraft, label: t(HANDLE_LABEL.shop), attrs: `data-in="username"` })}
      <p class="sub" role="status">${esc(usernameNote())}</p><button class="primary inline" data-act="takeusername" ${check(S.userDraft).ok ? "" : "disabled"}>${esc(t("save"))}</button>
      ${S.username ? `<div class="qrbox" data-item="qr" role="img" aria-label="${esc(t("shop_qr"))}">${icon("ui-qr", "bigqr")}<p>${esc(t("shop_qr"))}</p></div>` : ""}`; break;
    case "agent_earnings": extra = `<p class="sub">${esc(t("commission_partner_pays"))}</p>${(ent().outlets ?? 0) !== 0 ? `<ul class="list card">${S.outletList.map((o) => row(o, t("outlet_line"), `outlet:${o}`)).join("")}</ul>` : ""}`; break;
    case "team": extra = `<label class="switch"><span>${esc(t("staff_profit"))}</span><input type="checkbox" data-in="perm" ${S.perms.staffSeeProfit ? "checked" : ""} ${canChangeSettings(S.role) ? "" : 'disabled data-why="owner_only"'}></label>
      ${canChangeSettings(S.role) ? "" : `<p>${esc(t("owner_only"))}</p>`}<ul class="list card">${S.staff.map((x) => row(x.name, t("role_" + x.role))).join("")}</ul>
      <button class="ghost inline" data-act="invite">${esc(t("invite_staff"))}</button><button class="ghost inline" data-act="clock">${esc(t(S.clockedIn ? "clock_out" : "clock_in"))}</button>${pmTeam()}`; break;
    case "branches_devices": extra = `<button class="rowbtn card" data-item="emulators_link" data-act="hub:emulators">${icon("ui-grid", "prod")}<span class="main"><span class="nm">${esc(t("emp_title"))}</span><span class="sub">${esc(t("emp_intro"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button><button class="rowbtn card" data-act="view:driver">${icon("ui-settings", "prod")}<span class="main"><span class="nm">LynkDriver</span><span class="sub">${esc(driverLine())}</span></span>${icon("ui-chevron-right", "ic fwd")}</button>`; extra += `<ul class="list card">${S.devices.map((d) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(d.name)}</span><span class="sub">${esc(t(d.revoked ? "revoked" : "active"))}</span></span>${d.revoked ? "" : `<button class="ghost small" data-act="revoke:${d.id}">${esc(t("it_revoke"))}</button>`}</div></li>`).join("")}</ul><p class="sub">${esc(t("wipe_help"))}</p>${m3Devices()}`; extra += `<h2>${esc(t("dv_title"))}</h2>${hardwarePageHtml(HWL, HWS, { t, icon, when: (x) => clock(x * 1000), role: S.role, primary: "primary inline", secondary: "ghost small", n: (x) => new Intl.NumberFormat(locale()).format(x) })}${printingHtml(PRT, { t, icon, when: (x) => clock(x * 1000), role: S.role, primary: "primary inline", secondary: "ghost small", n: (x) => new Intl.NumberFormat(locale()).format(x), me: "me", money, team: (x) => t(`dv_p_${x}`) })}`; extra += nearBox(); break;
    case "plans_billing": extra = shvPlans() + `<p class="sub">${esc(t("prices_usd_note"))}</p>
      <div class="card" data-item="storefront_plans"><h2>${esc(t("sf_plan"))}</h2><ul class="list">${(DATA.storefront?.tiers ?? []).filter((k) => k in (DATA.storefront?.prices_usd ?? {})).map((k) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(t("tier_" + k))}</span><span class="sub">${esc(t("per_month", { amount: formatMoney((DATA.storefront?.prices_usd[k] ?? 0) * 100, "USD", locale()) }))} · ${esc(new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 2 }).format((DATA.storefront?.share_bps[k] ?? 0) / 10000))}</span></span></div></li>`).join("")}</ul></div>`; break;
    case "automations": extra = `<ul class="list card">${DATA.automations.map((a) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(t("auto_" + key(a.id)))}</span><span class="sub">${esc(t("level_" + a.level))}</span></span><label class="switch mini"><span class="sr">${esc(t("it_off_switch"))}</span><input type="checkbox" data-in="auto:${a.id}" ${S.autoOff.has(a.id) ? "" : "checked"}></label></div></li>`).join("")}</ul>
      ${S.runs.slice(0, 3).map((r) => `<div class="card"><p class="nm">${esc(t("auto_" + key(r.auto)))} · ${esc(clock(r.at))}</p><p class="sub">${esc(t("why_" + key(r.auto)))}</p></div>`).join("")}`; break;
    case "academy": extra = `${officeHub(id, OF_HUB[id]!)}<h2>${esc(t("it_lessons"))}</h2><ul class="list card">${ACADEMY.map((l) => row(t(l), t("minutes_n", { n: 2 }))).join("")}</ul>`; break;
    case "pickup_point": extra = pickupPoint(); break;
    // NEW UPDATE 4 (section 3): LynkAttend, LynkQueue and LynkSurvey on the phone; the door, reception and counter also run on LynkPOS
    case "attendance": extra = setupCard(PH, "attendance", t) + doorWhere(DEVICES, t); break;
    case "queue": extra = `<p class="sub">${esc(t("ppl_qu_where", { devices: "LynkMobile, LynkTab, LynkPC, LynkPOS, LynkKiosk, LynkDScreen, LynkCDisplay" }))}</p>`; break;
    case "survey": extra = setupCard(PH, "survey", t) + surveyCard(PH, t, mayAddDevice()) + devicesCard(PH, "survey", DEVICES, t, icon, mayAddDevice()); break;
    case "growth": extra = `<label class="switch"><span>${esc(t("passport_share"))}</span><input type="checkbox" data-in="passport" ${S.passport ? "checked" : ""}></label><p class="sub">${esc(t("passport_help"))}</p><button class="rowbtn card" data-item="adverts_link" data-act="hub:adverts">${icon("product-grow", "prod")}<span class="main"><span class="nm">${esc(t("adp_title"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button>`; break;
  }
  if (id === "settings") extra += m3Settings();
  if (id === "settings") extra += [["saver_tool", "sx_title", "ui-receipt"], ["work_apps", "pm_wa_title", "ui-lock"], ["passes", "ps_b_title", "ui-qr"], ["suggestions", "cx_title", "ui-grid"]].map(([i, w, ic]) => `<button class="rowbtn card" data-item="${i}_link" data-act="hub:${i}">${icon(ic!, "prod")}<span class="main"><span class="nm">${esc(t(w!))}</span></span></button>`).join("");
  if (id === "settings") extra += `<button class="rowbtn card" data-item="brand_link" data-act="view:brand">${avatarHtml({ name: shop(), src: BS.logo?.src ?? null, size: "s", shape: "square", label: t("bd_title") })}<span class="main"><span class="nm">${esc(t("bd_title"))}</span><span class="sub">${esc(t("bd_link_sub"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button>`;
  if (id === "settings") extra += `<button class="rowbtn card" data-item="driver_link" data-act="view:driver">${icon("ui-settings", "prod")}<span class="main"><span class="nm">LynkDriver</span><span class="sub">${esc(driverLine())}</span></span>${icon("ui-chevron-right", "ic fwd")}</button><button class="rowbtn card" data-item="storefront_plans_link" data-act="hub:plans_billing">${icon("ui-cart", "prod")}<span class="main"><span class="nm">${esc(t("sf_plan"))}</span><span class="sub">${esc(sfPlanLine())}</span></span>${icon("ui-chevron-right", "ic fwd")}</button>`;
  const act = (i: string): string => AT_HOME[i] ? `hub:${AT_HOME[i]}` : QU_HOME[i] ? `hub:${QU_HOME[i]}` : SV_HOME[i] ? `hub:${SV_HOME[i]}` : id === "settings" ? `setting:${i}` : WK_IDS.has(i) || OF_IDS.has(i) ? `page:${i}` : i === "statement_match" ? "matchstatement" : i === "wipe" ? "" : "";
  return `${topBar(t("it_" + id), back)}<div class="body">${webNote()}${rows(reg.items, act)}${extra}${flash()}</div>`;
}
function usernameNote(): string {
  if (!S.userDraft) return t("username_rules");
  const c = check(S.userDraft);
  return c.ok ? (S.takenNames.has(c.username) ? t("username_taken") : t("username_free", { name: `@${c.username}` })) : t("username_bad_" + c.reason);
}

// ---- Settings (41 E, 44 L): owner changes; on a computer that is not registered a change needs a fresh check (44 C) ------------
const SETTING_ITEMS: Record<string, string[]> = {
  business_profile: ["shop_name", "business_type", "address", "logo"], receipts: ["receipt_footer", "receipt_qr", "receipt_language"], taxes: ["tax_rate", "prices_include_tax", "tax_pending"],
  payment_methods: PAY_WAYS.map((w) => "way_" + w.id), printers_scanners: ["printer", "scanner", "drawer"], language_region: ["language", "region", "currency"],
  notifications: ["n_sales", "n_stock", "n_chats", "quiet_hours"], data_saver: ["lite_mode", "images_wifi"], modes: ["low_literacy", "practice_mode", "sunlight"],
  ad_categories: ["ads_contextual", "ads_never_protected"], lock: ["pin_lock", "idle_lock", "staff_till"], data_privacy: ["export_data", "delete_business"],
  connected_apps: ["no_apps"], data_sharing: ["share_supplier", "share_health", "share_passport"],
};
/** Ads in business settings (ADS UPDATE 79, section 4 row 79.10): the receipt line the shop may host and earn from, categories it never
 *  wants, blocked advertisers and this month's ad earnings. Settings screens never show an ad themselves; a paid plan shows none. */
function adSettings(sw: (k: string) => string, owner: boolean): string {
  const pct = Math.round((ADS.share_bps["receipt_footer"] ?? 0) / 100);
  const host = `<li data-item="ads_host"><label class="switch"><span>${esc(t("ads_host_receipt", { pct }))}</span><input type="checkbox" data-in="set:ads_host" ${S.toggles.has("ads_host") ? "checked" : ""} ${owner ? "" : 'disabled data-why="owner_only"'}></label></li>`;
  const blk = (k: string): string => `<li data-item="${k}"><label class="switch"><span>${esc(t(k))}</span><input type="checkbox" data-in="set:${k}" ${S.toggles.has(k) ? "checked" : ""} ${owner ? "" : 'disabled data-why="owner_only"'}></label></li>`;
  return `${S.tier === "free" ? "" : `<p class="info">${esc(t("ads_ad_free"))}</p>`}<p class="sub">${esc(t("ads_off_country"))}</p>
    <ul class="list card">${sw("ads_contextual")}${sw("ads_never_protected")}${host}${blk("ads_block_age")}${blk("ads_block_regulated")}</ul>
    <ul class="list card" data-item="ads_blocked"><li><div class="rowbtn static"><span class="main"><span class="sub">${esc(t("ads_blocked_none"))}</span></span></div></li></ul>
    <ul class="list card" data-item="ads_earnings">${row(t("ads_earnings"), money(0))}</ul>`;
}
function settingScreen(id: string): string {
  const owner = canChangeSettings(S.role), fresh = S.size === "web" && webRule("settings_change", false) === "step_up";
  const items = SETTING_ITEMS[id] ?? [];
  const sw = (k: string): string => `<li data-item="${k}"><label class="switch"><span>${esc(t(k.startsWith("way_") ? k : "st_" + k))}</span><input type="checkbox" data-in="set:${k}" ${S.toggles.has(k) ? "checked" : ""} ${owner ? "" : 'disabled data-why="owner_only"'}></label></li>`;
  const body = id === "language_region"
    ? `<ul class="list card">${row(t("st_language"), PACKS[S.lang]?.native ?? S.lang)}${row(t("st_region"), pack().sample ? t("sample_country") : pack().name)}${row(t("st_currency"), pack().currency)}</ul><button class="ghost inline" data-act="localecard">${esc(t("change"))}</button>${namesChoice(t, { scope: "device", act: "nmc", canChange: owner })}`
    : id === "connected_apps" ? `<p class="info">${esc(t("st_no_apps"))}</p>`
    : id === "ad_categories" ? adSettings(sw, owner)
    : id === "taxes" ? `<ul class="list card">${row(t("st_tax_rate"), t("from_country_pack"))}${sw("prices_include_tax")}</ul><p class="sub">${esc(t("not_tax"))}</p>`
    : id === "business_profile" ? `<ul class="list card">${row(t("st_shop_name"), shop())}${row(t("st_business_type"), t("type_" + S.btype))}${row(t("st_address"), t("not_set"))}<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(t("st_logo"))}</span><span class="ph-logo-row">${BS.logo && BS.logo.state && BS.logo.state !== "confirmed" ? logoInitialsHtml(shop(), t) : avatarHtml({ name: shop(), src: BS.logo?.src ?? null, size: "m", shape: "square", label: t("st_logo"), changeAct: "view:brand", changeLabel: t("bd_change") })}</span><span class="sub">${esc(t("logo_rule"))}</span></span><button class="ghost small" data-act="view:brand">${esc(t("bd_title"))}</button></div></li></ul>`
    : id === "data_privacy" ? `<ul class="list card">${row(t("st_export_data"), "", "exportfile")}${row(t("st_delete_business"), t("owner_only"))}</ul>`
    : `<ul class="list card">${items.map(sw).join("")}</ul>`;
  return `${topBar(t("it_" + id), "hub:settings")}<div class="body" data-setting="${id}">${fresh ? `<p class="info">${icon("ui-info")}<span>${esc(t("fresh_check"))}</span></p>` : ""}${owner ? "" : `<p class="info">${esc(t("owner_only"))}</p>`}${body}${flash()}</div>`;
}

// ---- notifications and the account menu (41 B) ---------------------------------------------------------------------------
function notifications(): string {
  return `${topBar(t("notifications"), "view:main")}<div class="body" data-item="list">${bell(bellLines(), { filter: M3.filter, lastOpened: M3.lastOpened, areas: [] }, t, (id) => icon(id), clock)}</div>`;
}
function account(): string {
  const it = (k: string, value: string, act = ""): string => row(t("am_" + k), value, act).replace("<li>", `<li data-item="${k}">`);
  return `${topBar(t("account"), "view:main")}<div class="body">${plpMe()}<ul class="list card">${it("name_lynkid", "LOID-····-····-" + S.lynkTail).replace("</li>", `${copyIconHtml(t, { name: "LynkID", value: `LOID-4821-9035-${S.lynkTail}` })}</li>`)}${it("switch_business", shop(), "view:choose")}${it("switch_role", t("role_" + S.role), "switchrole")}${row(t("sf_switch_to", { side: SF.side === "external" ? t("sf_business") : t("sf_title") }), "", SF.side === "external" ? "side:internal" : "side:external").replace("<li>", '<li data-item="side_switch">')}${row(t("sf_plan"), sfPlanLine(), "hub:plans_billing").replace("<li>", '<li data-item="storefront_plans">')}
    ${it("language_region", `${PACKS[S.lang]?.native ?? S.lang} · ${pack().currency}`, "localecard")}${it("theme", t("theme_" + S.theme), "theme")}${it("security_center", "account.lynkomni.com/security")}${it("help", "", "help")}${it("sign_out", "", "signout")}</ul>${flash()}</div>`;
}

// ---- agent point mode (42 C, 42 I): online only; the partner alone confirms; the cash is the agent's own --------------------
const partner = (id = S.partner): Partner => PARTNERS.find((p) => p.id === id) ?? (PARTNERS[0] as Partner);
const usual = (p: Partner): number => Math.max(...S.reqs.filter((r) => r.partner === p.id && r.state === "confirmed").map(() => 120_000), 120_000);
const feeFor = (amount: number): number => Math.max(100, Math.floor(amount / 100));
/** What the agent types is in whole units of the money (500, not 50000 cents); the event carries integer minor units. */
const toMinor = (typed: string): number => { const d = new Intl.NumberFormat("en", { style: "currency", currency: pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; return Number(typed || 0) * 10 ** d; };
const outletsAllowed = (): boolean => (ent().outlets ?? 0) !== 0;
function agentHome(): string {
  const mine = S.reqs.filter((r) => S.outlet === "all" || r.outlet === S.outlet), today = mine.filter((r) => r.state === "confirmed");
  const com = today.reduce((a, r) => a + r.commission, 0);
  const floats = PARTNERS.map((p) => `<div class="kv"><span>${esc(t("float_at", { partner: t(p.name) }))}</span><strong>${esc(money(p.float))}</strong></div>${lowFloat(p.float, usual(p)) ? noticeHtml(t, { level: "warning", text: t("low_float") }) : ""}`).join("");
  const outletPick = outletsAllowed() ? `<label class="field" data-item="outlets"><span>${esc(t("outlet"))}</span><select data-in="outlet"><option value="all" ${S.outlet === "all" ? "selected" : ""}>${esc(t("all_outlets"))}</option>${S.outletList.map((o) => `<option value="${esc(o)}" ${o === S.outlet ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`
    : `<p class="sub" data-item="outlets">${esc(t("outlets_plan"))}</p>`;
  const pic = S.toggles.has("lite_mode") ? "" : `<figure class="agentpic" role="img" aria-label="${esc(t("agent_point_picture"))}">${S.theme === "dark" ? DATA.agentPicture.dark : DATA.agentPicture.light}</figure>`;   // decorative pictures hide in lite mode
  return `${topBar(t("agent_point"))}<div class="body">${pic}${outletPick}<div class="card"><h2>${esc(t("float"))}</h2>${floats}<p class="sub">${esc(t("float_read_live"))}</p></div>
    <div class="duo"><div class="card kpi"><span>${esc(t("cash_in_drawer"))}</span><strong>${esc(money(S.cashIn))}</strong></div><div class="card kpi"><span>${esc(t("commission"))}</span><strong>${esc(money(com))}</strong><small>${esc(t("today_services", { n: today.length, amount: money(com) }))}</small></div></div>
    ${S.cashChecks.has("day_start") ? "" : `<button class="alertrow low" data-act="view:cashcheck">${icon("ui-warning")}<span>${esc(t("day_start_check"))}</span>${icon("ui-chevron-right", "ic fwd")}</button>`}
    <button class="big" data-act="tab:services">${icon("ui-grid")}<span>${esc(t("services"))}</span></button>
    <div class="quick"><button data-act="view:cashcheck">${esc(t("cash_check"))}</button><button data-act="hub:agent_earnings">${esc(t("it_agent_earnings"))}</button><button data-act="hub:daily_close">${esc(t("it_daily_close"))}</button></div>
    <div class="card"><h2>${esc(t("commissions"))}</h2>${mine.slice(0, 4).map((r) => `<div class="kv"><span>${esc(t(`svc_${r.service}`))} · ${esc(money(r.amount))}</span>${chip(r.state)}</div>`).join("") || `<p>${esc(t("no_sales_yet"))}</p>`}</div>
    <label class="switch" data-item="health_consent"><span>${esc(t("health_consent"))}</span><input type="checkbox" data-in="health" ${S.shared.has("health") ? "checked" : ""}></label><p class="sub">${esc(t("health_consent_help"))}</p></div>`;
}
function agentServices(): string {
  const tile = (k: string, group: string): string => `<button class="tile" data-act="svc:${k}">${icon(group === "agent" ? "ui-pay-mobile-money" : group === "collect" ? "ui-receipt" : "ui-pay-bank")}<span>${esc(t(`svc_${k}`))}</span></button>`;
  return `${topBar(t("services"))}<div class="body">${online() ? "" : noticeHtml(t, { level: "warning", text: t("online_only"), how: t("fd_go_online") })}
    <h2 class="sect">${esc(t("agent"))}</h2><div class="tiles">${AGENT_SERVICES.map((k) => tile(k, "agent")).join("")}</div>
    <h2 class="sect">${esc(t("collection_point"))}</h2><div class="tiles">${COLLECTION_KINDS.map((k) => tile(k, "collect")).join("")}</div>
    <h2 class="sect">${esc(t("partner_finance"))}</h2><div class="tiles">${FINANCE_PRODUCTS.map((k) => tile(k, "finance")).join("")}</div></div>`;
}
function agentFlow(): string {
  const p = partner(), amount = toMinor(S.amount), fee = feeFor(amount), lim = combinedLimits(p.limits), r = S.reqs.find((x) => x.id === S.req);
  const isFinance = (FINANCE_PRODUCTS as readonly string[]).includes(S.svc);
  if (r) {
    const done = r.state === "confirmed", cashOut = r.service === "cash_withdrawal";
    return `${topBar(t(`svc_${r.service}`), "tab:services")}<div class="body"><div class="card center"><p class="amt">${esc(money(r.amount))}</p>${chip(r.state)}
      <p>${esc(t(r.state === "sent" ? "request_sent" : done ? "request_confirmed" : "request_failed"))}</p>${r.reason ? `<p class="sub">${esc(r.reason)}</p>` : ""}
      ${done ? `<div class="kv"><span>${esc(t("commission"))}</span><strong>${esc(money(r.commission))}</strong></div>` : ""}</div>
      ${done || r.state === "sent" ? `<div class="receipt" data-item="one_receipt"><span class="nm">${esc(t("receipt"))} ${esc(r.receipt)}</span><span>${esc(t("partner_ref"))}: ${esc(r.ref || t("st_sent"))}</span><span>${chip(r.state)}</span><span class="verify">${icon("ui-qr")}<span>${esc(t("verify_receipt"))}</span></span></div>` : ""}
      ${cashOut ? `<button class="primary inline" data-act="handcash" ${mayHandOverCash(r.state) ? "" : "disabled"}>${esc(t("hand_over_cash"))}</button><p class="note">${esc(t("never_before_confirmed"))}</p>` : ""}
      ${r.state === "sent" && S.outcome === "silent" ? `<p class="info">${icon("ui-info")}<span>${esc(t("partner_silent"))}</span></p>` : ""}
      ${done || r.state === "failed" ? `<button class="ghost inline" data-act="tab:services">${esc(t("close"))}</button>` : ""}</div>`;
  }
  return `${topBar(t(`svc_${S.svc}`), "tab:services")}<div class="body">
    <label class="field"><span>${esc(t("partner"))}</span><select data-in="partner">${PARTNERS.map((x) => `<option value="${x.id}" ${x.id === p.id ? "selected" : ""}>${esc(t(x.name))}</option>`).join("")}</select></label>
    ${phoneField("anumIn", t("customer_number"), S.number)}
    ${isFinance ? "" : `<label class="field"><span>${esc(t("amount"))}</span><input inputmode="numeric" autocomplete="off" data-in="aamt" id="aamtIn" value="${esc(S.amount)}" placeholder="${esc(hintFor("amount", t, locale()))}" aria-label="${esc(t("amount"))}"></label>
    <div class="card"><div class="kv"><span>${esc(t("fee"))}</span><strong>${esc(money(fee))}</strong></div><div class="kv"><span>${esc(t("commission"))}</span><strong>${esc(money(commission(amount, p.bps)))}</strong></div>
      <p class="sub">${esc(t("limit_line", { per: money(lim.per_transaction), day: money(lim.per_day) }))}</p></div>
    ${amount && limitCheck(amount, S.usedToday, lim) !== "ok" ? noticeHtml(t, { level: "error", text: t("limit_exceeded"), field: "aamtIn", how: t("fd_smaller_amount") }) : ""}`}
    <p class="info">${icon("ui-info")}<span>${esc(t(isFinance ? "referred" : "identity_check"))}</span></p>
    ${online() ? "" : noticeHtml(t, { level: "warning", text: t("online_only"), how: t("fd_go_online") })}
    <button class="primary inline" data-act="agentsend" data-wait ${online() && phoneOk("anumIn") && (isFinance || (amount > 0 && limitCheck(amount, S.usedToday, lim) === "ok")) ? "" : "disabled"}>${esc(t("send_to_partner"))}</button></div>`;
}
function agentFloat(): string {
  return `${topBar(t("float"))}<div class="body">${PARTNERS.map((p) => { const days = floatForecastDays(p.float, usual(p));
    return `<div class="card"><h2>${esc(t(p.name))}</h2><div class="kv"><span>${esc(t("float"))}</span><strong>${esc(money(p.float))}</strong></div>${lowFloat(p.float, usual(p)) ? noticeHtml(t, { level: "warning", text: t("low_float") }) : ""}
      ${days !== null ? `<p class="sub">${esc(t("float_forecast", { days: days.toFixed(1) }))}</p>` : ""}<p class="sub">${esc(t("topup_partner"))}</p></div>`; }).join("")}
    <div class="card"><div class="kv"><span>${esc(t("cash_in_drawer"))}</span><strong>${esc(money(S.cashIn))}</strong></div><button class="ghost" data-act="view:cashcheck">${esc(t("cash_check"))}</button></div><p class="info">${icon("ui-info")}<span>${esc(t("float_read_live"))}</span></p></div>`;
}
/** Cash checks at day start, day end and shift handover (42 I): a difference is flagged for the owner, never blocking. */
function cashCheck(): string {
  return `${topBar(t("cash_check"), "view:main")}<div class="body"><div class="reasons">${COUNT_KINDS.filter((k) => k !== "spot").map((k) => `<button data-act="checkkind:${k}" aria-pressed="${S.countKind === k}" data-item="${k}">${esc(t("ck_" + k))}${S.cashChecks.has(k) ? " ✓" : ""}</button>`).join("")}</div>
    <div class="kv"><span>${esc(t("expected_in_drawer"))}</span><strong>${esc(money(S.cashIn))}</strong></div>
    <label class="field"><span>${esc(t("counted"))}</span><input id="checkIn" inputmode="numeric" autocomplete="off" value="${esc(S.input)}" data-in="cashnum" placeholder="${esc(hintFor("amount", t, locale()))}" aria-label="${esc(t("counted"))}"></label>
    <button class="primary inline" data-act="agentcount" ${S.input ? "" : "disabled"}>${esc(t("save"))}</button><p class="sub">${esc(t("difference_never_blocks"))}</p>${flash()}</div>`;
}
function agentCount(): void {
  const got = toMinor(S.input), countId = newId();
  emit("CashCounted", { count_id: countId, shift_id: S.shift?.id ?? newId(), kind: S.countKind, counted_cash: got, expected_cash: S.cashIn, currency: pack().currency });
  if (got !== S.cashIn) { emit("CashDifferenceFlagged", { count_id: countId, difference: got - S.cashIn, currency: pack().currency }, "server"); notice("n_cash_difference", { amount: money(got - S.cashIn) }); }
  S.cashChecks.add(S.countKind); S.input = ""; toast(t(got === S.cashIn ? "no_difference" : "difference_flagged"));
}
function agentSend(): void {
  if (!online() || webRule("agent_service", true) !== "ok") return;
  const p = partner(), isFinance = (FINANCE_PRODUCTS as readonly string[]).includes(S.svc), amount = isFinance ? 0 : toMinor(S.amount);
  const r: AgentReq = { id: newId(), partner: p.id, service: S.svc, number: S.number, amount, fee: feeFor(amount), commission: 0, state: "sent", ref: "", reason: "", at: Date.now(), outlet: S.outlet === "all" ? (S.outletList[0] ?? "") : S.outlet, receipt: publicId("RCP") };
  S.reqs.unshift(r); S.req = r.id;
  if (isFinance) emit("PartnerReferralRecorded", { referral_id: r.id, partner_id: p.id, product: S.svc, fee: 0, currency: pack().currency }, "server");
  else emit("AgentRequestCreated", { request_id: r.id, partner_id: p.id, service: (AGENT_SERVICES as readonly string[]).includes(S.svc) ? S.svc : S.svc === "voucher" || S.svc === "pickup" ? "bills" : S.svc, amount, fee: r.fee, currency: pack().currency, customer_reference: "ref-" + S.number.slice(-4) });
  draw();
  if (S.outcome === "silent" && !isFinance) return;   // the practice partner can stay silent: the request stays sent, no cash changes hands
  window.setTimeout(() => {
    if (isFinance) { r.state = "confirmed"; draw(); return; }
    if (!online()) { r.state = "failed"; r.reason = t("request_failed"); emit("AgentRequestFailed", { request_id: r.id, reason_code: "timeout" }, "server"); draw(); return; }
    const out = S.svc === "cash_deposit" ? 0 : amount;
    if (S.outcome === "fail" || out > p.float) { r.state = "failed"; r.reason = t(out > p.float ? "low_float" : "request_failed"); emit("AgentRequestFailed", { request_id: r.id, reason_code: out > p.float ? "insufficient_float" : "partner_declined" }, "server"); draw(); return; }
    r.state = "confirmed"; r.ref = `SBX-${r.id.slice(-8).toUpperCase()}`; r.commission = commission(amount, p.bps); S.usedToday += amount;
    p.float += S.svc === "cash_deposit" ? amount : -amount;
    if (S.svc === "cash_deposit") S.cashIn += amount + r.fee; else S.cashIn += r.fee;
    emit("AgentRequestConfirmed", { request_id: r.id, partner_reference: r.ref, amount, fee: r.fee, commission: r.commission, currency: pack().currency }, "server");
    emit("CommissionRecorded", { commission_id: newId(), request_id: r.id, partner_id: p.id, amount: r.commission, currency: pack().currency, period: new Date().toISOString().slice(0, 10) }, "server");
    notice("n_agent_confirmed", { amount: money(amount) });
    draw();
  }, reduced() ? 300 : 2200);
}

// ---- a business without a till (41 E: Home, Invoices, Customers, Chats, Business) -----------------------------------------
/** Invoicing is LynkInv (services/invoicing.py, a cloud service): issued invoices never change (a credit note instead), every
 *  invoice is paid through a LynkCart pay link, and an electronic payment counts only when the provider confirms it. */
function invoices(): string {
  return `${topBar(t("tab_invoices"))}<div class="body"><button class="big" data-act="newinvoice">${icon("ui-plus")}<span>${esc(t("new_invoice"))}</span></button>
    <ul class="list card">${S.invoices.map((v) => `<li><div class="rowbtn static"><span class="main"><span class="nm">${esc(v.number)} · ${esc(v.customer)}</span><span class="sub">${esc(v.id)} · ${esc(money(v.amount))}</span></span>${chip(v.state)}</div></li>`).join("") || `<li><p class="info">${esc(t("no_invoices"))}</p></li>`}</ul>
    <p class="sub">${esc(t("invoice_rules"))}</p><p class="sub">${esc(t("full_pages_web", { path: "/invoicing" }))}</p>${flash()}</div>`;
}
function customersTab(): string {
  return `${topBar(ww("tab_customers"))}<div class="body"><ul class="list card">${CUSTOMERS.map((c) => `<li><div class="rowbtn static"><span class="avatar" aria-hidden="true">${icon("ui-user")}</span><span class="main"><span class="nm">${esc(c.name)}</span><span class="sub">${esc(c.owes ? t("owes", { name: c.name, amount: money(c.owes) }) : t("owes_nothing"))}</span></span>
    ${c.owes ? `<button class="ghost small" data-act="paidcredit:${c.id}">${esc(t("record_paid"))}</button>` : ""}</div></li>`).join("")}</ul>
    <p class="sub">${esc(t("credit_reminders"))}</p><p class="sub">${esc(t("full_pages_web", { path: "/crm" }))}</p>${flash()}</div>`;
}

// ---- restaurant (41 E, 44 I N1: Home, Tables, Kitchen, Chats, Business) -------------------------------------------------
function tablesTab(): string {
  const lim = restaurantLimits(ent()); if (PART.view) return `${topBar(t("tab_tables"))}<div class="body">${PART.html()}</div>`;
  return `${topBar(t("tab_tables"))}<div class="body">${TABLES.html()}${TABLES.view ? "" : `<p class="sub">${esc(t(kitchenOutput(lim) === "screen" ? "kitchen_screen" : "printed_tickets"))}</p>`}${flash()}</div>`;
}
function kitchenTab(): string { return `${topBar(t("tab_kitchen"))}<div class="body">${TABLES.kitchenHtml()}</div>`; }

// ---- sign-up, sign-in and Can't sign in? come from the shared part ts/src/waysview.ts (section 4C points 3 and 5) -----------
let WY_SEED = 20261126;
/** Sample codes only (labelled Sample): a fixed, seeded sequence; real codes come only from the cloud (identity/ways_in.py). */
const wySample = (k: number): number => { WY_SEED = (WY_SEED * 1103515245 + 12345) % 2147483648; return Math.floor((WY_SEED / 2147483648) * k); };
const WY = waysStart(Math.floor(Date.now() / 1000), wySample);
const WY_TYPED: Record<string, string> = {};
const wyLook = (): WaysLook => ({ lang: S.lang, outside: outsideShown(S.toggles.has("staff_till") ? "shared_staff_device" : "own_phone"), t, icon: (id) => icon(id), when: (s0) => clock(s0 * 1000), num: (n) => String(n), btn: { primary: "primary", secondary: "ghost" },
  phoneField: (id, label) => phoneField(id, label, WY_TYPED[id] ?? ""),
  emailField: (id, label) => emailFieldHtml({ t }, { id, label, text: WY_TYPED[id] ?? "" }),
  codeField: (id, label) => codeFieldHtml(fieldCtx(), { id, label, value: WY_TYPED[id] ?? "" }) });
const wySync = (): typeof WY => { WY.now = Math.floor(Date.now() / 1000); WY.online = online(); return WY; };
// ---- PERMISSIONS UPDATE (section 109): this shared device's access and the team's roles --------------------------------------
/** A shared staff device's access is decided once by the owner or a manager; staff are never asked. Roles use the one base role
 *  system (catalog/enterprise.v1.json); a change needs the step-up card (staff_role_change), is audit-logged and the person is told. */
const PM = { open: null as string | null, roles: {} as Record<string, string>, pending: null as { id: string; role: string } | null };
const PM_AREAS = ["acc", "inv", "crm", "stat"] as const;
const pmBase = (r: string): string => (BASE_ROLES.includes(r) ? r : "staff");
/** The organisation's own roles (ts/src/ownroles.ts), for the Max plan with an Enterprise agreement. */
const OR = new OwnRoles((id) => pmPeople().filter((p) => p.role === id).length);
const orIds = (): string[] => OR.roles.map((x) => x.id), orMay = (): boolean => !pmRoleChange(pmMe().id, pmMe().role, "-", "staff", "auditor");
const pmPeople = (): PmPerson[] => S.staff.map((x) => ({ id: x.id, name: x.name, role: PM.roles[x.id] ?? pmBase(x.role) }));
const pmMe = (): PmPerson => pmPeople().find((p) => p.role === pmBase(S.role)) ?? { id: "me", name: "", role: pmBase(S.role) };
function pmTeam(): string {
  const step = (PM.pending || OR.pending) && WY.step?.action === "staff_role_change" ? stepUpHtml(wyLook(), wySync()) : "";
  // a shared till: the owner or a manager decides this device's access once (the same setting as the device's own settings sheet);
  // the owner's own phone: what this phone lets LynkOmni use, with Ask now through LynkOmni's card
  const access = staffTill() ? deviceAccessHtml(t, KIT.access, KIT.mayChangeAccess()) : permissionsPageHtml(t, PM_STATES);
  if (!staffTill()) pmLoad();
  return `${access}${teamRolesHtml(t, pmPeople(), pmMe(), PM.open, PM_AREAS, OR.roles)}${OR.html(t, PM_AREAS, orMay(), S.tier === "max")}${step}`;
}
const PM_STATES: Partial<Record<Access, AccessState>> = {};
let pmLoaded = false;
function pmLoad(): void {
  if (pmLoaded) return;
  pmLoaded = true;
  void Promise.all(ACCESS_KINDS.map(async (k) => { PM_STATES[k] = await accessState(k); })).then(() => draw());
}
const PM_GATE = new AccessGate({ root: () => document.querySelector<HTMLElement>("#display"), t: () => t, device: "own", where: "android", icon: (id) => icon(id) });
async function pmAsk(kind: Access): Promise<void> {
  const d = await PM_GATE.need(kind);
  PM_STATES[kind] = d === "use" ? "allowed" : await accessState(kind);
  draw();
}
const WA = new WorkApps(waSample(), 3);
/** Passes for customers (ts/src/passview.ts), the same page as on a computer: anyone on the team checks one, only the owner or a manager gives and cancels. */
const PD = psDesk();
const psLeads = (): boolean => S.role === "owner" || S.role === "manager";
const psLook = (): PsLook => ({ t, esc, num: (n) => new Intl.NumberFormat(locale()).format(n), date: (iso) => { try { return new Intl.DateTimeFormat(locale(), { dateStyle: "medium", ...(iso.length > 10 ? { timeStyle: "short" as const } : {}) }).format(new Date(iso.replace(" ", "T"))); } catch { return iso; } }, btn: { primary: "primary", secondary: "secondary" } });
function psAct(k: string): void {
  const me = S.staff.find((x) => x.role === S.role), e = PD.act(k, t, { name: me?.name ?? "", leads: psLeads() }, new Intl.DateTimeFormat(locale(), { dateStyle: "medium" }).format(Date.now()), online());
  if (e === null) return; if (e) emit(e, { by: me?.id ?? "" }, "server"); draw();
}
/** Work apps (ts/src/workapps.ts), the same page as on a computer: every change waits for the step-up card, then the cloud writes it down. */
function waPage(): string {
  const f = fieldCtx();
  return `${workAppsHtml(WA, { t, owner: S.role === "owner" && online(), country: f.countryName, countries: DATA.packOrder.filter((c) => c !== "XX"), num: (n) => new Intl.NumberFormat(locale()).format(n), notice: (level, text) => noticeHtml(t, level === "error" ? { level, text, how: t("fd_type_again") } : { level, text }) })}${WA.wait && WY.step?.action === "work_apps" ? stepUpHtml(wyLook(), wySync()) : ""}`;
}
function waAct(k: string): void { if (WA.act(k, t)) { if (WA.wait) stepUpOpen(WY, "work_apps", "go:workapps"); draw(); } }
function pmChange(k: string, el: HTMLInputElement & HTMLSelectElement): void {
  if (k.startsWith("device:")) { KIT.setAccess(k.slice(7), el.checked); draw(); return; }
  if (!k.startsWith("role:")) return;
  const who = pmPeople().find((p) => p.id === k.slice(5)), me = pmMe();
  if (!who || pmRoleChange(me.id, me.role, who.id, who.role, el.value, orIds())) { draw(); return; }
  PM.pending = { id: who.id, role: el.value };
  stepUpOpen(WY, "staff_role_change", "go:pmrole");
  draw();
}
function pmRoleDone(): void {
  if (OR.pending) { const o = OR.pending; OR.done(); emit(o.do === "build" ? "role.built" : "role.dropped", { role: o.do === "build" ? o.role.id : o.id, by: pmMe().id }, "server"); return; }
  const p = PM.pending; PM.pending = null;
  if (!p) return;
  const who = pmPeople().find((x) => x.id === p.id), me = pmMe();
  if (!who || pmRoleChange(me.id, me.role, who.id, who.role, p.role, orIds())) return;
  PM.roles[p.id] = p.role;
  emit("role.set", { person: p.id, role: p.role, by: me.id }, "server");   // the audit line, written by the cloud
  toast(t("pm_role_changed", { name: who.name, role: OR.roles.find((x) => x.id === p.role)?.name ?? t(`pm_role_${p.role}`) }));
}
function wyAct(a: string): void {
  const r = waysAct(WY, a, wySample);
  for (const e of r.also ?? []) emit(e, {}, "server");
  if (r.go === "signup" || r.go === "recover") { S.screen = r.go; if (r.go === "signup") { WY.su.done = []; if (!WY.out.provider) WY.su.start = null; } }
  if (r.go === "signin") S.screen = "phone";
  if (r.go === "sfdelete" && lateReady()) pbDesk().deleted();   // the step-up card passed for storefront_delete
  if (r.go === "workapps") { const me = S.staff.find((x) => x.role === "owner"), x = WA.proved(t, me?.name ?? "", new Intl.DateTimeFormat(locale(), { dateStyle: "medium" }).format(Date.now())); if (x) emit(x.event, { app: x.app, by: me?.id ?? "" }, "server"); }
  if (!WY.step) WA.wait = null;
  if (r.go === "exchange" && online() && lateReady()) { WY.step = null; OV.xd.passed(); }   // LynkExchange for the business: what waited for the card goes on
  if (!WY.step && lateReady()) OV.xd.pending = null;
  if (r.go === "pmrole") pmRoleDone();   // the step-up card passed for staff_role_change
  // account events are written by the cloud only (identity/events.v1.json), so the log shows them as the cloud's
  if (r.event === "SessionStarted" || r.event === "AccountCreated") { emit(r.event, { site: "merchant" }, "server"); S.screen = "choose"; }
  else if (r.event) emit(r.event, {}, "server");
  draw();
}

// ---- getting in (41 E): sign in, choose the business, register this device, the language and region card, setup, first sale --
function signin(): string {
  const mark = brandMark(DATA.brand.places, "auth-onboarding", S.theme === "dark", "mark");   // sign-in and onboarding: the full logo (30)
  if (S.screen === "phone") {
    // section 4C points 3 and 5: one box for a username, an email or a phone number, then the ways this person has (passkey, a code by
    // email or by text, QR); the shared part draws it (owner 2026-11-26: email and phone both kept, either one signs in)
    return `<div class="signin" data-gi="sign_in">${mark}${signInHtml(wyLook(), wySync())}</div>`;
  }
  if (S.screen === "signup") return `<div class="signin" data-gi="sign_up">${mark}${signUpHtml(wyLook(), wySync())}</div>`;
  if (S.screen === "recover") return `<div class="signin" data-gi="recover">${mark}<div class="wy-stack">${recoverHtml(wyLook(), wySync())}${WY.rc.problem === "lost_phone" ? lostPhoneHtml(wyLook(), WY) : ""}</div></div>`;
  if (S.screen === "code") {
    return `<div class="signin" data-gi="sign_in">${mark}<h1>${esc(t("verify"))}</h1><p dir="auto">${esc(t("enter_code", { phone: phoneDisplay(fieldCtx(), cc("phoneIn"), S.phone) }))}</p>
      ${codeFieldHtml(fieldCtx(), { id: "codeIn", label: t("verify"), value: S.code, act: "code", resendAct: "resendcode", sent: S.codeSent })}
      ${mpNote()}<p class="info sbx">${icon("ui-info")}<span>${esc(t("sandbox"))}: ${esc(t("code_hint"))}</span></p><div class="grow"></div>
      <button class="primary" data-act="verify" ${S.code.length === 6 ? "" : "disabled"}>${esc(t("verify"))}</button></div>`;
  }
  if (S.screen === "choose") {
    return `<div class="signin" data-gi="choose_business">${mark}<h1>${esc(t("choose_business"))}</h1><ul class="list card">${BUSINESSES.map((b, i) => `<li><button class="rowbtn" data-act="business:${i}"><span class="main"><span class="nm">${esc(b)}</span><span class="sub">${esc(t("role_owner"))}</span></span>${icon("ui-chevron-right", "ic fwd")}</button></li>`).join("")}
      <li><button class="rowbtn" data-act="business:new"><span class="main"><span class="nm">${esc(t("create_business"))}</span></span>${icon("ui-plus", "ic fwd")}</button></li></ul></div>`;
  }
  if (S.screen === "locale") {
    const native = PACKS[S.lang]?.native ?? S.lang;
    return `<div class="signin" data-gi="locale_card">${mark}<h1>${esc(t("locale_title"))}</h1><div class="card"><div class="kv"><span>${esc(t("st_language"))}</span><strong>${esc(native)}</strong></div>
      <div class="kv"><span>${esc(t("st_region"))}</span><strong>${esc(pack().sample ? t("sample_country") : pack().name)}</strong></div><div class="kv"><span>${esc(t("st_currency"))}</span><strong>${esc(pack().currency)}</strong></div></div>
      <div class="grow"></div><button class="primary" data-act="localeok">${esc(t("looks_right"))}</button>${S.lang === "en" ? "" : `<button class="ghost" data-act="english" lang="en" dir="ltr">English</button>`}<button class="linkbtn" data-act="localechange">${esc(t("change_setting"))}</button></div>`;
  }
  if (S.screen === "setup") return setup();
  return `<div class="signin" data-gi="register_device">${mark}${S.enrolled ? `<h1>${esc(t("welcome"))}</h1><p>${esc(t("registered"))}</p><div class="grow"></div><button class="primary" data-act="start">${esc(t("start"))}</button>`
    : `<h1>${esc(t("registering"))}</h1><div class="center"><div class="spinner" aria-hidden="true"></div></div>`}</div>`;
}
/** The setup checklist (41 E): under two minutes, every step skippable, then the first sale. */
function setup(): string {
  const next = nextChecklistStep(S.setupDone, S.setupSkipped);
  const step = (k: ChecklistStep): string => `<li data-item="${k}"><div class="rowbtn static"><span class="main"><span class="nm">${esc(t("cl_" + k))}</span><span class="sub">${esc(S.setupDone.has(k) ? t("done") : S.setupSkipped.has(k) ? t("skipped") : "")}</span></span>${S.setupDone.has(k) ? icon("ui-check") : ""}</div></li>`;
  let body = "";
  switch (next) {
    case "who_for": {
      const kinds = DATA.workspaces.entities[S.entity]?.kinds ?? [];
      body = `<div class="reasons who">${(["person", "company", "organisation"] as Entity[]).map((e) => `<button data-act="entity:${e}" aria-pressed="${S.entity === e}"><strong>${esc(t("entity_" + e))}</strong><span>${esc(t("entity_" + e + "_help"))}</span></button>`).join("")}</div>
        ${kinds.length > 1 ? `<div class="reasons">${kinds.map((k) => `<button data-act="kind:${k}" aria-pressed="${S.kind === k}">${esc(t("kind_" + k))}</button>`).join("")}</div>` : ""}<p class="sub">${esc(t("office_note"))}</p>`; break;
    }
    case "business_name_type": body = `<label class="field"><span>${esc(t("st_shop_name"))}</span><input id="shopIn" data-in="shopname" value="${esc(S.shopName)}" autocomplete="off" placeholder="${esc(t("hint_shop"))}" aria-label="${esc(t("st_shop_name"))}"></label>
      <div class="reasons">${(["shop", "no_till", "agent_point", "restaurant"] as BusinessType[]).map((b) => `<button data-act="btype:${b}" aria-pressed="${S.btype === b}">${esc(t("type_" + b))}</button>`).join("")}</div>`; break;
    case "currency": body = `<p class="kv"><span>${esc(t("st_currency"))}</span><strong>${esc(pack().currency)}</strong></p><p class="sub">${esc(t("currency_from_region"))}</p>`; break;
    case "first_products": body = `<div class="quick">${FIRST_PRODUCT_WAYS.map((w) => `<button data-act="firstway:${w}" aria-pressed="${S.firstWay === w}">${esc(t("way_add_" + w))}</button>`).join("")}</div>`; break;
    case "invite_staff": body = phoneField("staffIn", t("staff_phone"), S.staffPhone); break;
    case "print_shop_qr": body = `<div class="qrbox" role="img" aria-label="${esc(t("shop_qr"))}">${icon("ui-qr", "bigqr")}<p>${esc(t("shop_qr"))}</p></div>`; break;
    default: body = `<p>${esc(t("setup_ready"))}</p>`;
  }
  return `<div class="signin setup" data-gi="setup"><h1>${esc(t("setup_title"))}</h1><p class="sub">${esc(t("setup_help"))}</p><ul class="list card">${SETUP_CHECKLIST.map(step).join("")}</ul>
    ${next ? `<div class="card"><h2>${esc(t("cl_" + next))}</h2>${body}</div><div class="foot two inline"><button class="ghost" data-act="skipstep:${next}">${esc(t("skip"))}</button><button class="primary" data-act="donestep:${next}">${esc(t("next"))}</button></div>`
      : `<button class="primary" data-act="firstsale" data-gi="first_sale">${esc(t("first_sale"))}</button>`}</div>`;
}

// ---- the router: which register screen is shown, and its address (41 B deep links) --------------------------------------
const TAB_PATHS: Record<string, string> = { services: "/services", float: "/float", tables: "/pos/tables", kitchen: "/pos/kitchen" };
const VIEW_SCREEN: Record<string, string> = { basket: "basket", pay: "pay", cash: "pay", momo: "pay", split: "pay", credit: "pay", waiting: "pay", off: "pay", receipt: "receipt", done: "receipt",
  sales: "sales_today", sale: "sales_today", shift: "shift", practice: "practice", item: "product", add: "add_product", received: "stock_received", count: "stock_count", remove: "stock_remove",
  move: "stock_move", suppliers: "suppliers", reorder: "reorder", marketplace: "marketplace", labels: "labels", import: "import_export", thread: "thread", notifications: "notifications",
  account: "account", setting: "settings", cashcheck: "shift", deliveries: "deliveries", delivery: "delivery",
  storefront: "storefront", sflistings: "storefront_listings", sfnew: "storefront_new_listing", sforders: "storefront_orders", sfcart: "storefront_pay_links", sfpublic: "storefront_public_page", sfstock: "storefront_stock", sfchats: "storefront_chats", sfpayouts: "storefront_payouts", driver: "driver", brand: "brand_settings", aichat: "assistant_chat" };
function screenId(): string {
  if (S.view === "hub") return S.hub || "business";
  if (S.view === "svc") return "services";
  if (S.view !== "main") return VIEW_SCREEN[S.view] ?? S.tab;
  return S.tab === "invoices" ? "invoicing" : S.tab;
}
const screenPath = (id: string): string => DATA.screens.find((s) => s.id === id)?.path ?? TAB_PATHS[id] ?? "/";

function syncSheet(): string {
  const p = pending(S.events.map((e) => e.sync)), off = !online();
  return `<div class="scrim" data-act="closesheet"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(t("sync"))}" data-stop="1"><h2>${esc(t("sync"))}</h2>
    <p class="info">${icon(off ? "ui-offline" : "ui-sync")}<span>${esc(t(off ? "offline" : "online"))}</span></p>
    <div class="kv"><span>${esc(p.count ? t("waiting_send", { n: p.count }) : t("all_sent"))}</span>${chip(p.state)}</div>
    <div class="kv"><span>${esc(t("last_sync"))}</span><strong>${esc(S.lastSync ? clock(S.lastSync) : t("not_yet"))}</strong></div>
    ${S.link === "weak" && !S.forced ? `<p class="info">${icon("ui-info")}<span>${esc(t("weak_note"))}</span></p>` : ""}
    <label class="switch"><span>${esc(t("stay_offline"))}</span><input type="checkbox" data-in="forced" ${S.forced ? "checked" : ""}></label>
    <p class="info">${icon("ui-info")}<span>${esc(t("needs_net"))}</span></p>
    <button class="primary" data-act="closesheet">${esc(t("close"))}</button></div></div>`;
}

function view(): string {
  if (S.screen !== "app") return signin();
  if (staffTill() && !GATE.open) return `<div class="screen" data-screen="staff_lock">${GATE.view()}</div>`;
  if (staffTill() && GATE.signed) { S.role = GATE.role() as Role; if (GATE.limited) { S.tab = "sell"; if (!["main", "cash", "done", "receipt"].includes(S.view)) S.view = "main"; } }
  const agent = S.btype === "agent_point";
  let body: string;
  if (S.view === "notifications") body = notifications();
  else if (S.view === "deliveries") body = deliveriesScreen();
  else if (S.view === "delivery") body = deliveryScreen();
  else if (S.view === "account") body = account();
  else if (S.view === "svc") body = agentFlow();
  else if (S.view === "cashcheck") body = cashCheck();
  else if (S.view === "hub" || S.view === "setting") body = business();
  else if (S.view in SF_SCREENS) body = SF_SCREENS[S.view]!();
  else switch (S.tab) {
    case "services": body = agentServices(); break;
    case "float": body = agentFloat(); break;
    case "sell": body = sell(); break;
    case "stock": body = stock(); break;
    case "chats": body = chats(); break;
    case "invoices": body = invoices(); break;
    case "customers": body = customersTab(); break;
    case "books": body = booksTab(); break;
    case "tables": body = tablesTab(); break;
    case "kitchen": body = kitchenTab(); break;
    case "business": body = business() + shortFooterHtml(new Date(), pack().tz); break;   // the one-line short footer inside apps (26 C)
    default: body = agent ? agentHome() : home();
  }
  const noTabs = S.tab === "sell" && !["main", "done", "receipt", "sales", "shift", "practice"].includes(S.view) || S.view === "thread" || S.view === "svc";
  const qc = S.qc ? quickCreateHtml(NAV, barLook(), { role: S.role, close: "qcclose", order: S.qcOrder, arranging: S.qcArr, lang: isTest() ? "en" : S.lang }) : "";
  return `<div class="screen" data-screen="${esc(screenId())}">${staffTill() ? GATE.whoRow() : ""}${body}</div>${noTabs || (staffTill() && GATE.limited) ? "" : tabBar()}${S.sheet ? syncSheet() : ""}${qc}${DSH.overlay()}`;
}

/** The Business app on a phone or tablet is the touch version (catalog/devices.v1.json smartphone, tablet). */
const DM = new DeviceMode(DEVICES, "smartphone");
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A): the connect request, the disconnected and locked screens,
 *  practice mode, key tones and vibration, the hardware helper and the delivery menu. */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "pos.merchant_phone", "Phone", { short_side: 390, touch: true, camera: true, speaker: true, device_print: true }, "android"), (type, payload, origin) => { emit(type, payload, origin); });
KIT.keepQr = (address, label) => qrSvg(address, label, esc);   // "To their LynkOmni account" (70.16): the customer scans it
KIT.role = () => staffTill() ? (GATE.role() || null) : S.role;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => online(), redraw: () => draw() });
/** The part of the screen that scrolls. A tap on a page keeps the reader where they were; only another place starts at its top. */
const scroller = (): HTMLElement => document.querySelector<HTMLElement>("#app .body") ?? $("#app");
let LAST_PLACE = "";
/** What the page's message says; a new message is always brought into view, so nobody misses that something was saved or went wrong. */
const pageSays = (): string => document.querySelector(".of-phone .ebx")?.textContent ?? "";
const placeKey = (): string => JSON.stringify([PLACE_KEYS.map((k) => S[k]), OFP, WKP]);
/** A press on a page redraws it: it stays where it was, unless it went to another page or has something new to say at the top (as on the owner's computer). */
let stoodAt = "";
const newsOf = (el: Element | null): string => [...(el?.querySelectorAll(".lf-msg") ?? [])].filter((x) => !x.closest(".pp-toast")).map((x) => x.textContent ?? "").join("\n");
function standsAt(): () => void {
  const was = document.querySelector<HTMLElement>("#app .body"), top = was?.scrollTop ?? 0, said = newsOf(was);
  return () => { const now = document.querySelector<HTMLElement>("#app .body"), here = `${address()}|${JSON.stringify(PLACE_KEYS.map((k) => S[k] ?? null))}`, say = newsOf(now); if (now && top && here === stoodAt && (!say || say === said)) { now.scrollTop = top; now.style.overflowAnchor = "none"; /* drop-downs and names above grow a moment later; the place stays, not the pixel count */ window.setTimeout(() => { now.style.overflowAnchor = ""; }, 300); } stoodAt = here; };
}
/** The service line, only when something touches this person (ts/src/statusline.ts; its words come from the cloud). */
const SVC_LINE = new StatusDemo({ panel: "aside.panel", t: (k, v) => t(k, v), services: ["pos", "chat"], country: () => S.country, redraw: () => draw() });
function draw(): void { SVC_LINE.refresh();
  if (AT_TABLE && !PART.view) { if (S.tab !== "sell") { AT_TABLE = false; if (TABLES.busy()) { TABLES.drop(); PART.took(); } } else if (!["pay", "cash", "momo", "credit", "waiting", "receipt", "done"].includes(S.view)) toTable(); }   // the payment of a table's bill was left
  if (!AT_TABLE && S.tab !== "tables" && TABLES.view) TABLES.shut();
  const dv = document.getElementById("cDevice"); if (dv) dv.innerHTML = deviceChoiceHtml(DM, t);   /* how this device is used (owner, 2026-11-26) */ const stay = standsAt(); const at = scroller().scrollTop, here = placeKey(), said = pageSays(); drawScreen(); plpAfter(); stay(); if (here === LAST_PLACE && at) { scroller().scrollTop = at; const n = pageSays(); if (n && n !== said) document.querySelector(".of-phone .ebx")?.scrollIntoView({ block: "center" }); } LAST_PLACE = here; chatToEnd(document); KW.after($("#app")); wireFields($("#app"), fieldCtx()); wireNotices($("#app")); TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): every place of the app has its address from the screen register; the shared
 *  history part watches after each draw, and Back (the phone's edge swipe, Alt with the Left arrow, the panel's Back) puts the
 *  earlier place back. Finished sales and sign-up leave no step to go back into; signing out or locking clears the trail. */
const PLACE_KEYS = ["screen", "tab", "view", "sheet", "hub", "setting", "thread", "product", "selected", "svc"] as const;
type Place = Pick<typeof S, (typeof PLACE_KEYS)[number]>;
function placeAddress(): string {
  if (S.screen === "phone" || S.screen === "code") return "/sign-in";
  if (S.screen === "signup") return "/sign-up";
  if (S.screen === "recover") return "/recover";
  if (S.screen !== "app") return "";
  const fill: Record<string, string> = { product_id: S.product, LOCNV: S.thread };
  const path = screenPath(screenId());
  return path.replace(/\/\{([A-Za-z_]+)\}/g, (_, k: string) => (fill[k] ? `/${fill[k]}` : ""));
}
const FLOWS: Record<string, string> = { "/pos/basket": "payment", "/pos/payment": "payment", "/sign-up": "sign_up", "/sign-in": "sign_in", "/recover": "recovery" };
function startTrail(): void {
  TRAIL = new ScreenTrail<Place>(HISTORY_RULES, {
    address: placeAddress,
    snapshot: () => Object.fromEntries(PLACE_KEYS.map((k) => [k, S[k]])) as Place,
    restore: (c) => { Object.assign(S, c); draw(); },
    view: () => ({ scroll: scroller().scrollTop }),
    putView: (v) => { requestAnimationFrame(() => { scroller().scrollTop = typeof v["scroll"] === "number" ? v["scroll"] : 0; }); },
    flowOf: (a) => FLOWS[a.split("?")[0] ?? a] ?? null,
    popup: () => (S.sheet ? "sheet" : null),
    closePopup: () => { S.sheet = false; draw(); },
  }, { device: "phone", keys: true, guard: new LeaveGuard(HISTORY_RULES, () => document.getElementById("display"), (k) => t(k)) });
  wireSystemBack($("#display"), () => { if (PART.back() || (S.tab === "tables" && TABLES.back())) draw(); else TRAIL?.back(); });
  document.getElementById("hBack")?.addEventListener("click", () => { if (PART.back() || (S.tab === "tables" && TABLES.back())) draw(); else TRAIL?.back(); });
  document.getElementById("hFwd")?.addEventListener("click", () => TRAIL?.forward());
}
// Section 4C point 1: every phone field is the shared part (ts/src/fields.ts); its country starts on the device's country.
const fieldState: Record<string, (d: string) => void> = { phoneIn: (d) => { S.phone = d; }, staffIn: (d) => { S.staffPhone = d; }, momoIn: (d) => { S.input = d; }, anumIn: (d) => { S.number = d; } };
const cc = (id: string): string => S.phoneCc[id] ?? pack().code;
let FIELD_CTX: { key: string; ctx: FieldCtx } | null = null;
function fieldCtx(): FieldCtx {
  const key = `${locale()}|${S.lang}`;
  if (FIELD_CTX?.key === key) return FIELD_CTX.ctx;
  FIELD_CTX = { key, ctx: makeFieldCtx() };
  return FIELD_CTX.ctx;
}
function makeFieldCtx(): FieldCtx {
  return { t, lang: locale(), packs: DATA.packs as unknown as FieldCtx["packs"], packOrder: DATA.packOrder, countryName: countryNamer(locale(), DATA.packs as unknown as FieldCtx["packs"], t("sample_country")),
    onPhone: (id, v) => { if (id.startsWith("adLdCall")) { adp().phoneTyped(id, v.country, v.digits); return; } if (id === "lrCPhone") { WV.phoneTyped(id, v.country, v.digits); return; } if (id.startsWith("wy")) { WY_TYPED[id] = v.digits; S.phoneCc[id] = v.country; return; }   // sign-up keeps what is typed and never redraws on the last digit (owner report 2026-11-26)
      const was = phoneOk(id); S.phoneCc[id] = v.country; fieldState[id]?.(v.digits); if (was !== v.valid && id !== "phoneIn" && id !== "staffIn") draw(); } };
}
const phoneOk = (id: string, digits?: string): boolean => phoneValue(fieldCtx(), cc(id), digits ?? ({ phoneIn: S.phone, staffIn: S.staffPhone, momoIn: S.input, anumIn: S.number } as Record<string, string>)[id] ?? "").valid;
const phoneField = (id: string, label: string, digits: string): string => phoneFieldHtml(fieldCtx(), { id, label, country: cc(id), digits });
function drawScreen(): void {
  const d = $("#display"); DM.device = S.size === "tablet" ? "tablet" : S.size === "web" ? "computer" : "smartphone"; DM.version = S.size === "web" ? "non_touch" : "touch"; DM.apply(d);
  const ae = document.activeElement, focus = (ae instanceof HTMLInputElement || ae instanceof HTMLTextAreaElement) && d.contains(ae) ? { id: ae.id, key: ae.dataset["in"] ?? "", at: ae.selectionStart } : null;   // typed text keeps its place across a redraw
  DSH.pictures = S.toggles.has("low_literacy");
  d.className = `display ${S.theme} ${S.size}${S.toggles.has("low_literacy") ? " lowlit" : ""}`;   // picture mode (S4, 43 G): bigger pictures, the word always beside them
  const wantLang = S.lang === "xx-rtl" ? "ar" : S.lang === "xx" ? "en" : S.lang;
  if (d.lang !== wantLang) d.lang = wantLang;   // only on a change: setting the same value still restyles the whole screen
  const wantDir = S.lang === "xx-rtl" ? "rtl" : S.lang === "xx" ? "ltr" : PACKS[S.lang]?.dir ?? "ltr";
  if (d.dir !== wantDir) d.dir = wantDir;
  for (const p of document.querySelectorAll<HTMLElement>("#panel, #log, #emkCtl")) { if (p.lang !== d.lang) p.lang = d.lang; if (p.dir !== d.dir) p.dir = d.dir; }   // the "Try it" controls speak the same language
  applyLayout(d, layout());   // the shape's layout as attributes on the screen root: a turn never redraws (ts/src/turn.ts)
  $("#app").innerHTML = view();
  if (focus && (focus.id || focus.key)) { const el = (focus.id ? document.getElementById(focus.id) : d.querySelector(`[data-in="${CSS.escape(focus.key)}"]`)) as HTMLInputElement | HTMLTextAreaElement | null; if (el && "setSelectionRange" in el) { el.focus(); if (focus.at !== null) el.setSelectionRange(focus.at, focus.at); } }
  drawStatus();
  const a = document.getElementById("address"); if (a) a.textContent = S.screen === "app" ? address() : S.screen === "signup" ? "account.lynkomni.com/sign-up" : S.screen === "recover" ? "account.lynkomni.com/recover" : "account.lynkomni.com/sign-in";
}
function drawStatus(): void {
  const bars = S.link === "good" ? 4 : S.link === "weak" ? 1 : 0;
  $("#statusbar").innerHTML = `<span class="time">${esc(clock(Date.now()))}</span><span class="cam" aria-hidden="true"></span>${S.realUser ? "" : `<span class="chip st-queued">${esc(t("sandbox"))}</span>`}
    <span class="bars" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<i class="${i < bars ? "" : "off"}"></i>`).join("")}</span><span class="batt" aria-hidden="true"><i></i></span>`;
}
function drawLog(): void {
  $("#log").innerHTML = S.events.slice(0, 40).map((e) => `<li><span class="n">#${e.n}</span><code>${esc(e.type)}</code><span class="org">${e.origin}</span>${chip(e.sync)}
    <details><summary>payload</summary><pre>${esc(JSON.stringify(e.payload, null, 1))}</pre></details></li>`).join("") || `<li class="empty">No events yet. Sign in and make a sale.</li>`;
}

async function enrol(): Promise<void> {
  S.screen = "enrol"; draw();
  let raw: Uint8Array;
  try {   // a real P-256 key pair; the private key never leaves the phone (hardware-backed keys come with the native apps)
    const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
    raw = new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey));
  } catch { raw = new Uint8Array([4, ...randomBytes(64)]); }
  const b64 = btoa(String.fromCharCode(...raw)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  window.setTimeout(() => {
    const id = newId();
    emit("DeviceEnrolled", { device_id: id, device_name: "Sample phone", platform: "android", public_key: b64, enrolled_by_user_id: newId() }, "server");
    S.devices.unshift({ id, name: "Sample phone", revoked: false });
    S.enrolled = true; draw();
  }, reduced() ? 0 : 700);
}

// ---- what each tap does -----------------------------------------------------------------------------------------------
function payWith(wayId: string): void {
  const w = payWay(wayId); if (!w) return;
  S.receiptWay = wayId; S.input = "";
  S.view = !wayOk(wayId) ? "off" : wayId === "cash" ? "cash" : wayId === "credit" ? "credit" : "momo";
  draw();
}
function closeDay(): void {
  const sm = summary();
  // the daily closing summary is a LynkStat projection of the day's events (no event of its own); the automation only informs
  run("day-close-prepare"); notice("n_day_closed", { amount: money(sm.total) }); toast(t("saved"));
}
function act(a: string): void {
  if (S.screen === "app" && staffTill() && GATE.act(a)) return;
  const [k, v = ""] = a.split(/:(.*)/s);
  if (S.screen === "app" && staffTill() && GATE.limited && duressBlocks(k ?? "", v)) return;   // the quiet duress view only sells for cash
  if (TABLES.act(a)) { if (S.tab === "tables") { const x = TABLES.said(); if (x) { toast(x); return; } } draw(); return; }
  if (PART.act(a)) { if (PART.goesOn()) S.view = "pay"; else if (["main", "basket"].includes(S.view) && !S.cart.lines().length) S.view = "main"; const x = PART.said(); if (x) toast(x); else draw(); return; }   // the shared selling part
  if (hardwareAct(HWL, HWS, a, S.role) || printingAct(PRT, a, "me", S.role)) { draw(); return; }        // the Hardware page (DRIVER UPDATE D26)
  if (lateReady() && a.startsWith("sx:") && sxt().act(a, sxLook())) { draw(); document.querySelector<HTMLElement>(`#app [data-act="${CSS.escape(a)}"]`)?.focus({ preventScroll: true }); return; }
  if (plpAct(a)) return;                                          // LynkSaver: the orbit and the Plans page
  if (a.startsWith("adp:") && a !== "adp:support" && adp().act(a, t, adpMoney, S.lang)) { draw(); return; }
  if (sharedAct(SHV, a)) { draw(); return; }                      // the shared pages (CONNECT UPDATE 71.3)
  if (SGP.act(a, online())) { draw(); return; }                   // a suggestion card's choice (suggested connections)
  if (k === "page" && S.view === "hub" && WK_HUB[S.hub]) { WKP = v; if (lateReady()) WV.reset(); draw(); hubPageInView(); return; }   // a LynkHR, LynkProj or LynkFiles page inside its hub
  if (k === "wk" && lateReady() && WV.act(a)) { const j = WV.takeJump(); if (j) WKP = j; draw(); if (j) hubPageInView(); return; }
  if ((k === "cd" || a.startsWith("toggle:cd:")) && lateReady()) { cdDesk().act(a.slice(a.indexOf("cd:") + 3), cdLook()); draw(); return; }   // LynkCart for the seller
  if ((k === "pb" || a.startsWith("toggle:pb:")) && lateReady()) { const r = pbDesk().act(a.slice(a.indexOf("pb:") + 3), online()); if (r.ask === "delete") stepUpOpen(WY, "storefront_delete", "go:sfdelete"); draw(); return; }   // the Storefront's public page
  if (k === "ot" && lateReady()) { otDesk().act(a.slice(3), { online: online(), now: nowS() }); draw(); return; }                 // an order from another sales channel
  if ((k === "ms" || a.startsWith("toggle:ms:")) && lateReady()) { mdDesk().act(a.slice(a.indexOf("ms:") + 3), mdLook()); draw(); return; }   // the shop's side of LynkMarket
  if (k === "page" && S.view === "hub" && OF_HUB[S.hub]) { OFP = v; if (lateReady()) OV.reset(); draw(); hubPageInView(); return; }   // an office page inside its hub
  if (k === "rn" && lateReady() && OV.act(a)) { draw(); return; }
  if (k === "mesh" && MESH_NEAR?.act(a.slice(5), t)) { draw(); return; }
  if (k === "of" && lateReady() && OV.act(a)) { if (OV.xd.pending) stepUpOpen(WY, "exchange_money", "go:exchange"); if (a.startsWith("of:go:")) { OFP = a.slice(6); OV.reset(); } const j = OV.takeJump(); if (j) OFP = j; draw(); return; }
  if (namesAct(a, "nmc", "device")) { draw(); return; }   // the owner's choice of how names show on this device
  if (welcomeAct(a, "nmw")) { draw(); return; }           // the first-time welcome card closed: never again on this device
  if (k === "wy") { wyAct(a); return; }
  if (k === "bd") { bdAct(a); return; }
  if (a === "qc") { S.qc = true; draw(); return; }
  if (a === "qcclose") { S.qc = false; draw(); return; }
  // MENU ORDER part 6 point 8: the business arranges quick create in its own order (kept per business) or goes back to A to Z
  if (a === "qc:arrange") { S.qcArr = !S.qcArr; draw(); return; }
  if (a === "qc:az") { S.qcOrder = []; S.qcArr = false; draw(); return; }
  if (a.startsWith("qc:up:")) {
    const id = a.slice(6);
    const now = [...document.querySelectorAll<HTMLElement>(".ash-qc [data-item]")].map((el) => el.dataset["item"] ?? "");
    const i = now.indexOf(id);
    if (i > 0) { [now[i - 1], now[i]] = [now[i]!, now[i - 1]!]; S.qcOrder = now; }
    draw(); return;
  }
  if (k === "qc") { openQuickCreate(v); return; }
  if (a.startsWith("at:")) {
    PH.att.act(a, { online: online(), partner: !S.realUser, typed: (document.getElementById("atFull") as HTMLInputElement | null)?.value ?? "" });
    if (a === "at:new") S.hub = "attendance_new"; else if (a === "at:donenew") S.hub = "attendance_people";
    draw(); return;
  }
  if (a.startsWith("atp:")) { if (lateReady()) ATP.act(a); draw(); return; }
  if (a.startsWith("oc:") && FULLNESS.act(a, ocLook)) { draw(); return; }
  if (spAct(a, PLAN, PLAN_FORM, planMay())) { draw(); return; }
  if (abAct(a, ARR, Date.now(), newId, ARR_FORM, (h) => abWall(h, 0, pack().tz, Date.now()))) { draw(); return; }
  if (ssAct(a, SHOW, SHOW_FORM, showWho(), Date.now(), showToday())) { draw(); return; }
  if (QV.act(a)) { draw(); return; }
  if (a.startsWith("qu:")) { PH.q.mayManage = atLook().mayManage; PH.q.act(a, { online: online(), partner: !S.realUser, pairCode, redraw: draw }); draw(); return; }
  if (a.startsWith("sv:")) { PH.s.act(a, { online: online(), partner: !S.realUser, redraw: draw }); if (a === "sv:new" || a.startsWith("sv:edit:")) S.hub = "survey_new"; draw(); return; }
  if (a.startsWith("ch:")) { chatAct(a.slice(3)); return; }
  if (a.startsWith("la:")) { laAct(a.slice(3)); return; }
  if (a.startsWith("emp:")) { EMP.act(a, { online: online(), busy: false, redraw: draw }); draw(); return; }
  if (a.startsWith("ph:")) { if (!a.startsWith("ph:afterpay") || mayAddDevice()) PH.act(a, { online: online(), redraw: draw, language: S.lang }); draw(); return; }
  try {
    switch (k) {
      // BIZZ & DEVICE: sides, Storefront offers and holds, LynkDriver
      case "side": SF.side = v === "external" ? "external" : "internal"; S.tab = "business"; S.hub = ""; S.view = SF.side === "external" ? "storefront" : "main"; emit("SideSwitched", { side: SF.side }); draw(); return;
      case "sfidentity": if (!SF.idCheck) { SF.idCheck = "sent"; emit("IdentityCheckRequested", { purpose: "first_paid_offer" }); window.setTimeout(() => { if (online()) { SF.idCheck = "confirmed"; emit("IdentityCheckConfirmed", { by: "partner" }, "server"); draw(); } }, 1500); } draw(); return;
      case "sfpublish": { const p = CATALOG[0] as Item; const id = SAMPLE_LST[SF.listings.length % SAMPLE_LST.length] as string; const ok = SF.idCheck === "confirmed";
        if (!SF.listings.some((l) => l.id === id)) SF.listings.unshift({ id, product: p.id, published: ok });
        emit(ok ? "ListingPublished" : "ListingHeld", { listing: id, reason: ok ? null : "identity_check" }); S.view = "sflistings"; toast(t(ok ? "sf_published" : "sf_waiting_identity")); return; }
      case "sfcheckout": { const l = SF.listings.find((x) => x.id === v); const p = l && CATALOG.find((x) => x.id === l.product); if (!p || !l) return;
        const hold = `h${SF.orders.length + 1}`, r = HOLDS.reserve(hold, p.id, 1000, SAMPLE_ORD, level(p.id), nowS());
        if (!r.ok) { toast(t("sf_not_enough")); return; }
        SF.orders.unshift({ id: SAMPLE_ORD, hold, product: p.id, qty: 1, state: "sent" });
        window.setTimeout(() => { const o = SF.orders.find((x) => x.hold === hold); if (!o) return; const st = S.outcome === "fail" ? "failed" : "confirmed";
          if (S.outcome !== "silent") { HOLDS.onPayment(hold, st, nowS()); o.state = st; if (st === "confirmed") { S.levels[p.id] = level(p.id) - 1000; } draw(); } }, 1500);
        toast(t("sf_checkout_held", { name: p.name })); return; }
      case "drvinstall": { const from = DRV.installed; DRV.installed = DRIVERS.pack.version; DRV.days = 0; emit(from ? "DriverUpdated" : "DriverInstalled", from ? { device_id: "this", from_version: from, to_version: DRV.installed } : { device_id: "this", version: DRV.installed, how: "online" }); toast(t("drv_done")); return; }
      // getting in
      case "sendcode": if (!maySync(S.link, S.forced)) { S.note = t("code_needs_net"); draw(); return; } S.note = ""; S.codeSent = [Date.now() / 1000]; S.screen = "code"; draw(); return;
      case "resendcode": if (!maySync(S.link, S.forced)) { S.note = t("code_needs_net"); draw(); return; } if (!resendWait(S.codeSent, Date.now() / 1000)) { S.codeSent = [...S.codeSent, Date.now() / 1000]; S.code = ""; S.note = t("fd_code_sent"); } draw(); return;
      case "verify": if (S.code === CODE) { S.note = ""; S.screen = "choose"; draw(); } else { S.note = t("wrong_code"); S.code = ""; draw(); } return;
      case "business": if (v === "new") { S.business = 0; S.shopName = ""; S.setupDone.clear(); } else S.business = Number(v) || 0; if (S.enrolled) { S.screen = "locale"; draw(); } else void enrol(); return;
      case "start": S.screen = S.englishOnce || S.setupDone.size ? "app" : "locale"; S.tab = "home"; S.view = "main"; draw(); return;
      case "localeok": S.englishOnce = true; S.screen = S.setupDone.size || S.setupSkipped.size ? "app" : "setup"; draw(); return;
      case "english": S.lang = "en"; ($("#cLang") as HTMLSelectElement).value = "en"; act("localeok"); return;
      case "localechange": case "localecard": $("#cLang").focus(); S.screen = S.screen === "app" ? "app" : "locale"; toast(t("change_with_globe")); return;
      case "btype": S.btype = pick(["shop", "no_till", "agent_point", "restaurant"] as BusinessType[], v, "shop"); ($("#cType") as HTMLSelectElement).value = S.btype; draw(); return;
      case "firstway": S.firstWay = v; draw(); return;
      case "donestep":
        if (v === "first_products" && S.firstWay) addProduct(S.firstWay);
        if (v === "invite_staff" && S.staffPhone) { S.staff.push({ id: newId(), name: S.staffPhone, role: "cashier", pin: false }); S.staffPhone = ""; }
        S.setupDone.add(v); S.screen = "setup"; S.tab = "home"; S.view = "main"; draw(); return;
      case "skipstep": S.setupSkipped.add(v); draw(); return;
      case "firstsale": S.screen = "app"; S.tab = S.btype === "shop" ? "sell" : tabs()[1] as Tab; S.view = "main"; draw(); return;
      case "entity": { const e = pick(["person", "company", "organisation"] as Entity[], v, "company"); S.entity = e; S.kind = DATA.workspaces.entities[e]?.kinds[0] ?? "business";
        S.btype = DATA.workspaces.entities[e]?.default_type ?? "shop"; ($("#cEntity") as HTMLSelectElement).value = e; ($("#cType") as HTMLSelectElement).value = S.btype; draw(); return; }
      case "kind": S.kind = pick([...(DATA.workspaces.entities[S.entity]?.kinds ?? ["business"])], v, S.kind); draw(); return;
      case "deliver": bookDelivery(); return;
      case "delivery": S.delivery = S.deliveries.some((x) => x.id === v) ? v : ""; S.view = "delivery"; draw(); return;
      // navigation
      case "tab": S.tab = pick(tabs(), v, "home"); S.view = "main"; S.note = ""; S.req = ""; S.hub = ""; S.setting = "";
        if (S.tab === "float") for (const p of PARTNERS) emit("FloatBalanceRead", { partner_id: p.id, balance: p.float, currency: pack().currency, read_at: new Date().toISOString().slice(0, 19) + "Z" }, "server");
        draw(); return;
      case "view": if (v === "choose") { S.screen = "choose"; draw(); return; } if (v === "pay" && S.view === "basket" && !PART.ready()) { draw(); return; } PART.view = ""; S.view = v as View; S.input = ""; S.note = ""; if (v === "notifications") window.setTimeout(() => S.notices.forEach((n) => { n.read = true; }), 0); draw(); return;
      case "hub": S.tab = "business"; S.hub = v; S.setting = ""; S.view = "hub"; { const n = nameById(HUB_NAME[v] ?? ""); if (n) nameOpened(n); } draw(); return;
      case "m3req": { const [ans = "", id = ""] = v.split(":"); answerRequest(id, ans === "approve" ? "approve" : "deny"); return; }
      case "m3fix": {                                                         // LynkAssist: the register decides, offline it queues sealed
        const d = decideOffline("correct_price", { role: owner() ? "owner" : "manager", confirmed: true, standing: [...M3.standing] }, online());
        const state = d.run ? (d.offline === "queue" ? "queued" : "done") : "not_done";
        M3.history.unshift({ action: "correct_price", state, at: Date.now(), by: t("role_" + S.role) });
        emit(state === "queued" ? "AssistActionQueued" : "AssistActionRecorded", state === "queued" ? { device_id: DEVICE, action: "correct_price", person: S.role, expires_at: Date.now() + 604_800_000 } : { action: "correct_price", class: d.class, needs: d.needs, ran: d.run }, state === "queued" ? "device" : "server");
        if (state === "done") notice("n_assist_done", {}, { kind: "assist_fix_done" });
        toast(t(state === "queued" ? "m3_queued_note" : state === "done" ? "m3_done" : "m3_not_done")); return;
      }
      case "m3dev": {
        const [what = "", id = ""] = v.split(":");
        if (what === "lock") { M3.devState[id] = "lock_sent"; emit("DeviceLockRequested", { device_id: id, by_role: S.role }, "server"); window.setTimeout(() => { M3.devState[id] = "locked"; draw(); }, 900); }
        if (what === "wipe") M3.devState[id] = "wipe_confirm";                // told first how many records the device never sent
        if (what === "wipeok" && owner()) { M3.devState[id] = "wipe_sent"; emit("DeviceWipeRequested", { device_id: id, unsent: 3 }, "server"); }
        draw(); return;
      }
      case "m3card": {                                                        // online only; the card appears only when the partner confirms
        if (v === "send" && online()) { M3.card.state = "sent"; emit("CardRequested", { group: M3.card.group, tier: M3.card.tier }, "device"); draw();
          window.setTimeout(() => { M3.card.state = "confirmed"; M3.card.list.push({ group: M3.card.group, tier: M3.card.tier, last4: "1881" }); emit("CardRequestConfirmed", { group: M3.card.group, by: "partner" }, "server"); draw(); }, 1200); }
        return;
      }
      case "setting": S.setting = v; S.view = "setting"; draw(); return;
      case "sheet": S.sheet = true; draw(); return;
      case "closesheet": S.sheet = false; draw(); return;
      // selling
      case "newsale": newSale(); return;
      case "cat": S.category = v; draw(); return;
      case "add": { const p = item(v); if (p) S.cart.add(p); if (BASKET.why) { toast(PART.refused()); return; } draw(); return; }
      case "inc": { const l = S.cart.lines().find((x) => x.product.id === v); if (l) S.cart.setQty(v, l.qtyMilli + 1000); draw(); return; }
      case "dec": { const l = S.cart.lines().find((x) => x.product.id === v); if (l) S.cart.setQty(v, l.qtyMilli - 1000); if (!S.cart.lines().length) S.view = "main"; draw(); return; }
      case "scan": { const p = CATALOG.find((x) => x.barcode); if (p) { S.cart.add(p); toast(t("scanned", { product: p.name })); } return; }
      case "voice": { for (const [id, q] of parseVoice(t("voice_sample"), CATALOG)) { const p = item(id); if (p) S.cart.add(p, P(q)); } toast(t("heard", { text: t("voice_sample") })); return; }
      case "way": payWith(v); return;
      case "cash": S.input = v; draw(); return;
      case "paycash": { const g = Number(S.input || "0"); if (g >= total()) { payPart("cash", total(), g); finishPay(); } return; }
      case "payonline": { const p = payPart(S.receiptWay || "mobile_money", total()); if (p && online()) askProvider(S.current as Sale, p); finishPay(); return; }
      case "paycredit": if (!creditNeedsCustomer("credit", S.customer || null)) { payPart("credit", total()); finishPay(); } return;
      case "splitadd": { const n = Number(S.input || "0"); if (n > 0) S.parts.push({ way: v, amount: n }); S.input = ""; draw(); return; }
      case "unsplit": S.parts.splice(Number(v), 1); draw(); return;
      case "paysplit": if (splitCheck(total(), S.parts.map((p) => p.amount)) === "ok") { const tot = total(); for (const p of S.parts) { const q = payPart(p.way, p.amount, p.way === "cash" ? p.amount : undefined); if (q && payWay(p.way)?.online && online()) askProvider(S.current as Sale, q); } void tot; finishPay(); } return;
      case "retry": { const s = S.current, p = lastPayment(); if (s && p) { const q = paymentPayload(newId(), s.sale.sale_id, p.method, p.amount); if (!BASKET.took(q)) { S.view = "pay"; draw(); return; } s.payments.push(q); emit("PaymentRecorded", { ...q, currency: pack().currency }); if (online()) askProvider(s, q); S.view = "waiting"; draw(); } return; }
      case "receipt": S.receiptWay = v; if (v !== "print" && v !== "qr" && !online()) { toast(t("st_queued")); return; } toast(t("rc_done_" + v)); return;
      case "sale": S.selected = v; S.returnQty = 1; S.view = "sale"; draw(); return;
      case "reprint": { const s = S.sales.find((x) => x.sale.sale_id === S.selected); if (s) emit("ReceiptIssued", { receipt_id: newId(), sale_id: s.sale.sale_id, receipt_number_local: s.sale.receipt_number_local, copy_number: 2, validity: "provisional" }); toast(t("reprinted")); return; }
      case "void": voidSale(v); return;
      case "return": returnSale(v); return;
      case "rqty": S.returnQty = Math.max(1, S.returnQty + Number(v)); draw(); return;
      case "openshift": openShift(); return;
      case "countkind": S.countKind = pick(COUNT_KINDS as readonly string[], v, "spot") as (typeof COUNT_KINDS)[number]; draw(); return;
      case "countcash": countCash(false); return;
      case "closeshift": countCash(true); return;
      case "notify": S.notified.add(v); toast(t("notify_done")); return;
      case "ntf": {                                                            // the register's bell (role routing and "Done by")
        const [what = "", nid = "", extra = ""] = v.split(":");
        const n = S.notices.find((x) => x.id === nid);
        if (what === "allread") S.notices.forEach((x) => { x.read = true; });
        else if (n && what === "read") n.read = !n.read;
        else if (n && (what === "ack" || what === "dismiss")) { n.acked = true; n.read = true; }
        else if (n && what === "act" && n.request) answerRequest(n.request, extra === "approve" ? "approve" : "deny");
        else if (n && (what === "open" || what === "act")) { n.read = true; const k = n.kind ?? NOTICE_KIND[n.key]; S.tab = "business"; S.view = "hub"; S.hub = k === "device_integrity" ? "branches_devices" : k === "staff_request" ? "assistant" : "reports"; }
        M3.lastOpened = Date.now(); draw(); return;
      }
      // stock
      case "product": S.product = v; S.qty = 1; S.tab = "stock"; S.view = "item"; draw(); return;
      case "qty": S.qty = Math.max(1, S.qty + Number(v)); draw(); return;
      case "stock": stockAct(v); return;
      case "sfilter": S.stockFilter = pick(STOCK_FILTERS as readonly string[], v, "all") as (typeof STOCK_FILTERS)[number]; draw(); return;
      case "addway": addProduct(v); return;
      case "countmode": S.countMode = v === "partial" ? "partial" : "full"; draw(); return;
      case "draftorder": draftOrder(); return;
      case "sendorder": { const o = S.orders.find((x) => x.id === v); if (o) { o.state = "sent"; toast(t("purchase_order_sent")); } return; }
      case "printlabel": toast(t("label_printed")); return;
      case "importfile": toast(t("import_done")); return;
      case "exportfile": toast(t("export_done")); return;
      // chats
      case "cfilter": S.chatFilter = pick(CHAT_FILTERS as readonly string[], v, "all") as (typeof CHAT_FILTERS)[number]; draw(); return;
      case "thread": { S.thread = v; S.view = "thread"; S.setting = ""; const th = S.threads.find((x) => x.id === v); if (th) th.unread = 0; draw(); return; }
      case "send": sendMsg(); return;
      case "tact": threadAct(v); return;
      case "reply": S.draft = t(v); S.setting = ""; draw(); return;
      case "original": S.showOriginal = !S.showOriginal; draw(); return;
      // the Business hub
      case "closeday": closeDay(); return;
      case "ppcollect": collectParcel(); return;
      case "ppcash": payCash(); return;
      case "ppelec": payElectronic(); return;
      case "ask": S.answer = S.ask.trim() ? t("assist_answer", { sales: money(summary().total), n: summary().count }) : ""; draw(); return;
      case "takeusername": { const c = check(S.userDraft); if (c.ok && !S.takenNames.has(c.username)) { S.username = c.username; S.takenNames.add(c.username); toast(t("saved")); } else draw(); return; }
      case "outlet": S.outlet = v; S.tab = "home"; S.view = "main"; draw(); return;
      case "invite": toast(t("invite_sent")); return;
      case "clock": S.clockedIn = !S.clockedIn; if (S.clockedIn) S.clockId = newId(); emit(S.clockedIn ? "ClockedIn" : "ClockedOut", { clock_id: S.clockId, employee_id: S.staff[0]?.id ?? newId() }); draw(); return;
      case "revoke": { const d = S.devices.find((x) => x.id === v); if (d) { d.revoked = true; emit("DeviceRevoked", { device_id: d.id, revoked_by_user_id: S.staff[0]?.id ?? newId(), reason: "other" }, "server"); toast(t("revoked")); } return; }
      case "tier": S.tier = pick(TIERS as readonly string[], v, "free") as (typeof TIERS)[number]; PH.att.tier = S.tier; PH.q.tier = S.tier; PH.s.tier = S.tier; ($("#cTier") as HTMLSelectElement).value = S.tier; draw(); return;
      case "matchstatement": toast(t("statement_matched", { n: S.reqs.filter((r) => r.state === "confirmed").length })); return;
      // account menu
      case "switchrole": S.role = S.role === "owner" ? "manager" : S.role === "manager" ? "cashier" : "owner"; ($("#cRole") as HTMLSelectElement).value = S.role; draw(); return;
      case "theme": S.theme = S.theme === "dark" ? "light" : "dark"; ($("#cDark") as HTMLInputElement).checked = S.theme === "dark"; draw(); return;
      case "help": DSH.act("dsh:help"); return;
      case "signout": S.screen = "phone"; S.code = ""; S.view = "main"; S.tab = "home"; draw(); TRAIL?.clear("sign_out"); return;   // Back never shows the app after sign-out
      // agent point
      case "svc": S.svc = pick(AGENT_ALL as readonly string[], v, "bills"); S.view = "svc"; S.req = ""; S.amount = ""; S.number = ""; draw(); return;
      case "agentsend": agentSend(); return;
      case "handcash": { const r = S.reqs.find((x) => x.id === S.req); if (r && mayHandOverCash(r.state)) { S.cashIn -= r.amount; toast(t("done")); } return; }
      case "checkkind": S.countKind = pick(COUNT_KINDS as readonly string[], v, "day_start") as (typeof COUNT_KINDS)[number]; draw(); return;
      case "agentcount": agentCount(); return;
      // without a till
      case "newinvoice": { const c = CUSTOMERS[S.invoices.length % CUSTOMERS.length] as Customer; S.invoices.unshift({ id: publicId("INV"), number: `A-${String(S.invoices.length + 1).padStart(4, "0")}`, customer: c.name, amount: 25_000, state: online() ? "sent" : "queued" }); toast(t("invoice_created")); return; }
      case "paidcredit": { const c = cust(v); if (c && c.owes) { emit("CustomerCreditPaid", { payment_id: newId(), credit_id: newId(), amount: c.owes, currency: pack().currency, method: "cash" }); c.owes = 0; toast(t("saved")); } return; }
    }
  } catch (e) { S.note = e instanceof PosError ? e.reason : String(e); draw(); }
}

// ---- controls beside the phone ---------------------------------------------------------------------------------------
/** Typing in an office field keeps the caret where it was after the page is drawn again. */
/** LynkAssist's chat asks for a redraw while it writes: the box the person types in keeps its place. */
function rnDraw(): void { const id = (document.activeElement as HTMLElement | null)?.id ?? ""; draw(); if (id.startsWith("rn-")) keepOf(id); }
function keepOf(id: string): void { if (!id) return; const el = document.getElementById(id) as HTMLInputElement | null; if (el) { const n = el.value.length; el.focus(); try { el.setSelectionRange(n, n); } catch { /* not a text field */ } } }
function onInput(el: HTMLInputElement): void {
  const k = el.dataset["in"] ?? "", digits = (n: number): string => asciiDigits(el.value).replace(/[^0-9]/g, "").slice(0, n);
  if (k.startsWith("ps:")) { if (el.tagName !== "SELECT") PD.input(k.slice(3), el.value); return; }
  if (el.dataset["waIn"]) { if (el.type !== "checkbox" && el.tagName !== "SELECT") WA.input(el.dataset["waIn"], el.value, el.checked); return; }
  if (el.id.startsWith("wy") && !k && !el.closest("[data-phone]")) WY_TYPED[el.id] = el.value;   // sign-up email and code boxes keep their text
  if (k === "or:name") { OR.input(k, el.value); return; }
  if (k === "la:remember") { LA.draft = el.value.slice(0, 200); return; }
  if (k.startsWith("wy:")) { waysInput(WY, k, el.value, el.checked); if (el.type === "checkbox") draw(); else waysTyped(document, WY, k, t); return; }
  if (k.startsWith("bd:")) { brandInput(BS, k, el.value); if (el.type === "color") draw(); return; }
  if (el.id === "ofSearch" && lateReady()) { OV.search(el.value); draw(); keepOf(el.id); return; }
  if (k.startsWith("atp:")) { if (lateReady()) ATP.input(k, el.value); return; }
  if (k.startsWith("of:")) { if (el.tagName !== "SELECT" && lateReady() && OV.input(k, el.value)) { draw(); keepOf(el.id); } return; }
  if (k.startsWith("wk:")) { if (el.tagName !== "SELECT" && lateReady()) WV.input(k, el.value); return; }   // LynkHR, LynkProj and LynkFiles: what is typed is kept, and typing never redraws the box
  if (k.startsWith("pb:")) { if (lateReady()) pbDesk().page.input(k.slice(3), el.value); return; }
  if (k.startsWith("rn:")) { if (lateReady() && OV.input(k, el.value)) { draw(); keepOf(el.id); } return; }   // LynkAssist's chat: typing never redraws the box
  if (k.startsWith("cd:")) { if (lateReady()) cdDesk().input(k.slice(3), el.value); return; }
  if (k.startsWith("ms:")) { if (lateReady()) mdDesk().input(k.slice(3), el.value); return; }   // typed and kept, never redrawn
  if ((el.dataset["in"] ?? "").startsWith("pl:")) { if (plp().input(el.dataset["in"] ?? "", el.value)) draw(); return; }
  if (k.startsWith("sx:")) { const c = el as unknown as HTMLInputElement; sxt().input(k, c.type === "checkbox" ? String(c.checked) : el.value); return; }
  if (k.startsWith("adp:")) { if (el.tagName !== "SELECT" && adp().input(k, el.value) === "redraw") draw(); else { adp().left(document, { t }); if (/^adp:stu_(x|y|zoom)$/.test(k)) adp().desk.moved(document, esc); } return; }
  if (k.startsWith("shv:")) { if (el.tagName !== "SELECT" && sharedInput(SHV, k, el.value)) draw(); return; }   // the message pages (CONNECT UPDATE 71.7)
  if (k.startsWith("at:")) { if (el.tagName !== "SELECT" && PH.att.input(k, el.value)) draw(); return; }
  if (spInput(k, el.value, PLAN, PLAN_FORM)) return;
  if (k === "ab:line" || k === "ab:place" || k === "ab:bay" || k === "ab:time") { ARR_FORM[k.slice(3) as "line"] = el.value.slice(0, 60); return; }
  if (ssInput(k, el.value, SHOW_FORM) || (k === "oc:room" && FULLNESS.input(k, el.value))) return;
  if (k.startsWith("qu:")) { if (el.tagName !== "SELECT" && PH.q.input(k, el.value)) draw(); return; }
  if (k.startsWith("sv:")) { if (el.tagName !== "SELECT" && PH.s.input(k, el.value)) draw(); return; }
  if (k === "emp_filter") { EMP.filter = el.value.slice(0, 40); draw(); return; }
  switch (k) {
    case "cash": case "split": case "cashnum": S.input = digits(9); draw(); return;
    case "code": S.code = digits(6); draw(); return;
    case "chat": S.draft = el.value.slice(0, 500); return;
    case "aamt": S.amount = digits(9); draw(); return;
    case "salenote": S.saleNote = el.value.slice(0, 140); return;
    case "search": S.search = el.value.slice(0, 60); draw(); return;
    case "ask": S.ask = el.value.slice(0, 200); return;
    case "ppcode": PP.input = el.value.replace(/\D/g, "").slice(0, 6); PP.note = ""; draw(); return;
    case "username": S.userDraft = el.value.trim().replace(/^@/, "").toLowerCase().slice(0, 40); draw(); return;
    case "shopname": S.shopName = el.value.slice(0, 60); return;
  }
}
function m3Change(k: string, el: HTMLInputElement & HTMLSelectElement): void {
  const [what = "", x = ""] = k.split(":");
  if (what === "m3card") { M3.card.group = pick(["prepaid", "debit", "credit"], el.value, "prepaid"); draw(); return; }
  if (what === "m3cardf") return;
  if (!owner()) { draw(); return; }                                       // only the owner changes these
  if (what === "m3area") { if (el.checked) M3.areasOff.delete(x); else M3.areasOff.add(x); emit("AssistSwitched", { target: x, on: el.checked, by: "owner" }, "server"); }
  if (what === "m3ask") { if (el.checked) M3.askFirst.add(x); else M3.askFirst.delete(x); }
  if (what === "m3standing") { if (el.checked) M3.standing.add(x); else M3.standing.delete(x); emit("StandingPermissionSet", { action: x, on: el.checked, per_day: 200, max_minor: null, by: "owner" }, "server"); }
  if (what === "m3num") { const v = Math.max(0, Math.round(Number(el.value.replace(/[^\d.]/g, "")) || 0));
    if (x === "cashDiff") M3.cashDiff = v; if (x === "stockLow") M3.stockLow = v; if (x === "discountBps") M3.discountBps = Math.min(v * 100, 1000); SELL.shop.limits = { discount_bp: { cashier: M3.discountBps } };   // lowered, never above the platform's limit
    emit(x === "discountBps" ? "OfflineLimitChanged" : "ThresholdChanged", x === "discountBps" ? { device_id: "all", role: "cashier", limit: "discount_bps", value: M3.discountBps } : { threshold: x === "cashDiff" ? "cash_difference_minor" : "stock_low_milli", value: x === "cashDiff" ? v : v * 1000, by: "owner" }, "server"); }
  if (what === "m3sum") { if (x === "consent") M3.summary.consent = el.checked; else if (x === "period") M3.summary.period = el.value === "week" ? "week" : "day"; else M3.summary.channel = pick(["bell", "email", "text"], el.value, "email"); }
  draw();
}
function onChange(el: HTMLInputElement & HTMLSelectElement): void {
  const k = el.dataset["in"] ?? "";
  if ((el.dataset["act"] ?? "").startsWith("ps:")) { psAct((el.dataset["act"] ?? "").slice(3)); return; }
  if (k.startsWith("ps:")) { if (PD.input(k.slice(3), el.value)) draw(); return; }
  if (el.dataset["waIn"]) { if (WA.input(el.dataset["waIn"], el.value, (el as HTMLInputElement).checked)) draw(); return; }
  if (el.dataset["pmIn"]) { pmChange(el.dataset["pmIn"], el); return; }   // PERMISSIONS UPDATE: this device's access, a team member's role
  if (k.startsWith("or:")) { OR.input(k, el.value, el.checked); if (k !== "or:name") draw(); return; }
  if ((el.dataset["act"] ?? "") === "ppl:checker") { PH.pickChecker(el.value); draw(); return; }
  if (k === "la:brief") { AX.brief = (el as HTMLInputElement).checked; draw(); return; }
  if (k.startsWith("wy:")) { waysInput(WY, k, el.value, (el as HTMLInputElement).checked); if ((el as HTMLInputElement).type === "checkbox" || el.tagName === "SELECT") draw(); return; }   // typing already updated in place
  if ((el.dataset["file"] ?? "").startsWith("adp:")) { late<typeof studioFile>("studioFile")(el as HTMLInputElement, adp().desk, () => draw()); return; }
  if ((el.dataset["file"] ?? "").startsWith("bd:")) { bdFile(el as HTMLInputElement); return; }
  if ((el.dataset["file"] ?? "").startsWith("of:")) { const inp = el as HTMLInputElement, f = inp.files?.[0]; if (f && inp.dataset["file"] === "of:ac:std") { void f.arrayBuffer().then((b) => OV.ac.file("of:ac:std", f.name, new Uint8Array(b))).then(() => draw()); return; } if (f && inp.dataset["file"]!.startsWith("of:hb:")) { OV.dp.hb.file(inp.dataset["file"]!, f, f.name, draw); return; } if (f && inp.dataset["file"]!.startsWith("of:kd:")) { void f.arrayBuffer().then((b) => { OV.kd.file(inp.dataset["file"]!, new Uint8Array(b), f.name); draw(); }); return; } if (f) void f.arrayBuffer().then((b) => OV.acc.fileIn(inp.dataset["file"] ?? "", f.name, new Uint8Array(b))).then(() => draw()); return; }   // a statement or cashbook file for LynkAcc
  if (k.startsWith("bd:")) { brandInput(BS, k, el.value); draw(); return; }   // a colour typed in full, or the zoom let go
  if ((el.dataset["in"] ?? "").startsWith("pl:")) { if (plp().input(el.dataset["in"] ?? "", el.value)) draw(); return; }
  if (k.startsWith("sx:")) { const c = el as unknown as HTMLInputElement; sxt().input(k, c.type === "checkbox" ? String(c.checked) : el.value); return; }
  if (k.startsWith("adp:")) { if (el.tagName === "SELECT" && adp().input(k, el.value) === "redraw") draw(); return; }
  if (k.startsWith("shv:")) { if (el.tagName === "SELECT" && sharedInput(SHV, k, el.value)) draw(); return; }
  if (k.startsWith("of:")) { if (el.tagName === "SELECT" && lateReady() && OV.input(k, el.value)) draw(); return; }
  if (k.startsWith("wk:")) { if (el.tagName === "SELECT" && lateReady() && WV.input(k, el.value)) draw(); return; }
  if (k.startsWith("la:")) { if (k !== "la:remember") laChange(k, el); return; }
  if (k.startsWith("at:")) { if (el.tagName === "SELECT") { PH.att.input(k, el.value); draw(); } return; }
  if (k.startsWith("qu:")) { if (el.tagName === "SELECT") { PH.q.input(k, el.value); draw(); } return; }
  if (k.startsWith("sv:")) { if (el.tagName === "SELECT") { PH.s.input(k, el.value); draw(); } return; }
  if (k.startsWith("set:")) { if (canChangeSettings(S.role)) { const x = k.slice(4); if (el.checked) S.toggles.add(x); else S.toggles.delete(x); if (x === "practice_mode") S.practice = el.checked;
      if (x === "staff_till") { GATE.lockNow(); GATE.open = !el.checked; } } draw(); return; }
  if (k.startsWith("auto:")) { const x = k.slice(5); if (el.checked) S.autoOff.delete(x); else S.autoOff.add(x); draw(); return; }
  if (k.startsWith("m3")) { m3Change(k, el); return; }
  switch (k) {
    case "perm": if (canChangeSettings(S.role)) S.perms = { staffSeeProfit: el.checked }; break;
    case "forced": S.forced = el.checked; if (!S.forced) flushChats(); break;
    case "restock": S.restock = el.checked; break;
    case "practice": S.practice = el.checked; SELL.practice = S.practice; if (el.checked) S.toggles.add("practice_mode"); else S.toggles.delete("practice_mode"); break;
    case "mesh:carry": MESH_NEAR?.act("carry", t, el.checked); break;
    case "passport": S.passport = el.checked; break;
    case "health": if (el.checked) S.shared.add("health"); else S.shared.delete("health"); break;
    case "partner": S.partner = pick(PARTNERS.map((p) => p.id), el.value, PARTNERS[0]?.id ?? ""); break;
    case "customer": S.customer = CUSTOMERS.some((c) => c.id === el.value) ? el.value : ""; break;
    case "product": S.product = item(el.value) ? el.value : S.product; break;
    case "supplier": S.supplier = el.value; break;
    case "moveto": S.moveTo = pick(BRANCHES, el.value, "north"); break;
    case "category": S.category = el.value; break;
    case "branch": S.branch = el.value === "all" ? "all" : pick(BRANCHES, el.value, "main"); break;
    case "outlet": S.outlet = el.value; break;
    default: return;
  }
  draw();
}
/** Test and demo hook: open any register screen directly (its deep link), as tests/test_business_app.py does. */
function go(id: string): void {
  S.screen = "app"; S.sheet = false; S.hub = ""; S.setting = ""; S.practice = id === "practice";
  SF.side = id.startsWith("storefront") ? "external" : "internal";      // the side is read from the address (core/sides.py)
  const sell: Record<string, View> = { sell: "main", basket: "basket", pay: "pay", receipt: "receipt", sales_today: "sales", shift: "shift", practice: "practice" };
  const stockV: Record<string, View> = { stock: "main", product: "item", add_product: "add", stock_received: "received", stock_count: "count", stock_remove: "remove", stock_move: "move", suppliers: "suppliers", reorder: "reorder", marketplace: "marketplace", labels: "labels", import_export: "import" };
  if (id in sell) {
    if (S.btype !== "shop") S.btype = "shop";
    S.tab = "sell"; S.view = sell[id] as View;
    if ((id === "basket" || id === "pay" || id === "receipt") && !S.cart.count()) S.cart.add(CATALOG[0] as Item);
    if (id === "receipt" && !S.current) { payPart("cash", total(), total()); }
    if (id === "sales_today") { if (!S.sales.length) { S.cart.add(CATALOG[0] as Item); payPart("cash", total(), total()); S.current = null; S.cart.clear(); } S.selected = S.sales[0]?.sale.sale_id ?? ""; S.view = "sale"; }
    if (id === "shift" && !S.shift) { S.input = "0"; openShift(); S.flash = ""; }
    if (id === "practice") S.practice = true;
  } else if (id in stockV) { S.btype = "shop"; S.tab = "stock"; S.view = stockV[id] as View; if (id === "product") S.product = CATALOG[0]?.id ?? ""; }
  else if (Object.values(OFFICE_PAGES).some((ps) => ps.some((p) => p.id === id))) {   // an office page opens inside its hub
    const svc = (Object.keys(OFFICE_PAGES) as OfficeService[]).find((x) => OFFICE_PAGES[x].some((p) => p.id === id))!;
    S.tab = "business"; S.view = "hub"; S.hub = Object.keys(OF_HUB).find((h) => OF_HUB[h] === svc)!; OFP = id; if (lateReady()) OV.reset();
  }
  else if (WK_IDS.has(id)) {   // a LynkHR, LynkProj or LynkFiles page opens inside its hub
    const svc = (Object.keys(WORK_PAGES) as WorkService[]).find((x) => WORK_PAGES[x].some((p) => p.id === id))!;
    S.tab = "business"; S.view = "hub"; S.hub = Object.keys(WK_HUB).find((h) => WK_HUB[h] === svc)!; WKP = id; if (lateReady()) WV.reset();
  }
  else if (id === "home") { S.tab = "home"; S.view = "main"; }
  else if (id === "chats") { S.tab = "chats"; S.view = "main"; }
  else if (id === "thread") { S.tab = "chats"; S.thread = S.threads[1]?.id ?? ""; S.view = "thread"; }
  else if (id === "business") { S.tab = "business"; S.view = "main"; }
  else if (id === "settings") { S.tab = "business"; S.hub = "settings"; S.view = "hub"; }
  else if (id === "notifications" || id === "account") { S.view = id; }
  else if (id in SF_VIEW) { S.tab = "business"; SF.side = id === "driver" || id === "brand_settings" || id === "assistant_chat" ? "internal" : "external"; S.view = SF_VIEW[id] as View; }
  else if (id === "deliveries" || id === "delivery") { S.tab = "home"; S.view = id;
    if (!S.deliveries.length) { S.btype = "shop"; S.cart.add(CATALOG[0] as Item); payPart("cash", total(), total()); bookDelivery(); } S.view = id; }
  else { S.tab = "business"; S.hub = id; S.view = "hub"; }
  draw();
}
function wire(): void {
  wireCardDrag(document.body, act);                                  // a card dragged to another column (LynkProj's board)
  document.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement;
    const pmAskB = target.closest<HTMLElement>('[data-pm^="ask:"]');
    const pmK = ACCESS_KINDS.find((x) => `ask:${x}` === pmAskB?.dataset["pm"]);
    if (pmK) { void pmAsk(pmK); return; }
    const psB = target.closest<HTMLElement>('[data-act^="ps:"]'); if (psB) { if (psB.tagName !== "INPUT") psAct((psB.dataset["act"] ?? "").slice(3)); return; }
    const waK = target.closest<HTMLElement>("[data-wa]")?.dataset["wa"]; if (waK) { waAct(waK); return; }
    const pmB = target.closest<HTMLElement>('[data-pm^="rights:"]');
    if (pmB) { const id = (pmB.dataset["pm"] ?? "").slice(7); PM.open = PM.open === id ? null : id; draw(); return; }
    const el = target.closest<HTMLElement>("[data-act]");
    if (!el || (el as HTMLButtonElement).disabled) return;
    if (el.dataset["act"] === "closesheet" && el.classList.contains("scrim") && target.closest("[data-stop]")) return;   // taps inside the sheet
    const a = el.dataset["act"] ?? "";
    if (a.startsWith("or:")) { if (OR.act(a, orMay()) === "ask") { if (online()) stepUpOpen(WY, "staff_role_change", "go:pmrole"); else OR.pending = null; } draw(); return; }
    if (el.classList.contains("dsh-scrim") && target.closest("[data-stop]")) return;
    if ((a.startsWith("dsh:") || DSH.panel) && DSH.act(a)) return;   // the shell panels (search, help) handle their own taps
    act(a);
  });
  const display = $("#display");
  display.addEventListener("input", (ev) => { const e0 = ev.target as HTMLInputElement; if (e0.dataset["tp"] && PART.input(e0.dataset["tp"], e0.value)) return; if (!DSH.input(ev.target as HTMLInputElement)) onInput(ev.target as HTMLInputElement); });
  display.addEventListener("change", (ev) => onChange(ev.target as HTMLInputElement & HTMLSelectElement));
  // "Ask about this": press and hold a figure (TRUST.ask_about.hold_ms); the Ask button does the same for keyboards and buttons-only screens
  let holdTimer = 0;
  display.addEventListener("pointerdown", (ev) => { const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-ask]"); if (!el) return;
    holdTimer = window.setTimeout(() => { act(`la:ask:${el.dataset["ask"] ?? ""}`); }, TRUST.ask_about.hold_ms); });
  for (const end of ["pointerup", "pointerleave", "pointercancel"]) display.addEventListener(end, () => window.clearTimeout(holdTimer));
  display.addEventListener("keydown", (ev) => {
    const el = ev.target as HTMLElement;
    if (ev.key === "Enter" && el.dataset["in"] === "chat") { S.draft = (el as HTMLInputElement).value; sendMsg(); ev.preventDefault(); }
    if (ev.key === "Escape" && S.sheet) { S.sheet = false; draw(); }
  });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && (ev.target as HTMLElement).id === "rn-text") { ev.preventDefault(); act("rn:send"); return; } if (S.screen === "app" && staffTill() && GATE.key(ev)) return; if (S.screen === "app" && !S.sheet) DSH.key(ev); });
  $("#cTill").addEventListener("change", () => { const on = ($("#cTill") as HTMLInputElement).checked; if (on) S.toggles.add("staff_till"); else S.toggles.delete("staff_till"); GATE.lockNow(); GATE.open = !on; draw(); });
  const bind = (id: string, f: (el: HTMLInputElement & HTMLSelectElement) => void): void => { const el = $<HTMLInputElement & HTMLSelectElement>(id); el.addEventListener("change", () => f(el)); };
  bind("#cLink", (el) => { S.link = el.value as Link; flushChats(); draw(); });
  bind("#cRole", (el) => { S.role = pick(["owner", "manager", "cashier"] as Role[], el.value, "owner"); draw(); });
  $("#cIntegrity").addEventListener("click", () => { M3.integrity = true; emit("DeviceIntegrityFailed", { device_id: "pt", failed: ["app_signature"] }, "server"); notice("n_device_integrity", { device: t("m3_dev_terminal") }, { kind: "device_integrity" }); draw(); });
  $("#cDuress").addEventListener("click", () => { emit("DuressSignalled", { device_id: "pt", person: "cashier", path: "internet", at: Date.now() }, "server"); notice("n_duress", { device: t("m3_dev_terminal") }, { kind: "duress_alert" }); draw(); });
  bind("#cDriver", (el) => { const v = el.value; DRV.installed = v === "none" ? null : v === "current" ? DRIVERS.pack.version : "1.3.2"; DRV.days = v === "due" ? 2 : v === "overdue" ? 9 : 0; draw(); });
  bind("#cType", (el) => { S.btype = pick(["shop", "no_till", "agent_point", "restaurant"] as BusinessType[], el.value, "shop"); S.tab = "home"; S.view = "main"; S.hub = ""; draw(); });
  bind("#cEntity", (el) => { act(`entity:${el.value}`); S.tab = "home"; S.view = "main"; S.hub = ""; draw(); });
  bind("#cSize", (el) => { S.size = el.value === "tablet" ? "tablet" : el.value === "web" ? "web" : el.value === "side" ? "side" : "phone"; $("#device").className = `device ${S.size}`; fit(); draw(); });
  bind("#cTier", (el) => { S.tier = pick(TIERS as readonly string[], el.value, "free") as (typeof TIERS)[number]; PH.att.tier = S.tier; PH.q.tier = S.tier; PH.s.tier = S.tier; draw(); });   // the sandbox plan applies to LynkAttend too
  bind("#cOutcome", (el) => { S.outcome = el.value === "fail" ? "fail" : el.value === "silent" ? "silent" : "confirm"; });
  bind("#cDark", (el) => { S.theme = el.checked ? "dark" : "light"; draw(); });
  bind("#cReal", (el) => { S.realUser = el.checked; draw(); });
  const country = $<HTMLSelectElement>("#cCountry");
  country.innerHTML = DATA.packOrder.map((c) => { const p = DATA.packs[c] as CountryPack; return `<option value="${esc(c)}">${esc(p.sample ? t("sample_country") : p.name)}</option>`; }).join("");
  country.addEventListener("change", (e) => { S.country = (e.target as HTMLSelectElement).value; draw(); });
  const sel = $<HTMLSelectElement>("#cLang");
  sel.insertAdjacentHTML("afterbegin", Object.entries(PACKS).map(([code, p]) => `<option value="${esc(code)}" lang="${esc(code)}" dir="${p.dir}">${esc(p.native)}</option>`).join(""));
  sel.value = "en";
  sel.addEventListener("change", () => { S.lang = sel.value; draw(); });
  const screens = $<HTMLSelectElement>("#cScreen");
  screens.innerHTML = DATA.screens.map((s) => `<option value="${esc(s.id)}">${esc(s.path)}</option>`).join("");
  screens.addEventListener("change", () => go(screens.value));
  addEventListener("resize", fit); fit();
  window.setInterval(tick, 350);
  window.setInterval(drawStatus, 30000);
}
function fit(): void {   // scale the whole device down on small screens, never up
  const s = Math.min(1, ($("#rig").clientWidth - 8) / $("#device").offsetWidth);
  document.documentElement.style.setProperty("--fit", String(s));
}

(window as unknown as { __go: (id: string) => void }).__go = go;
wire(); draw(); startTrail(); drawLog();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
void NAME_INFO_KEYS;   // this page carries the one-line descriptions, so search and the name notes say what each product does
