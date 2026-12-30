/** LynkAds on every platform (build section 12): one advert, one budget, stopped everywhere with one press, and one honest count of orders,
 *  on ts/src/adformats.ts and ts/src/adreach.ts. Drawn only here, inside Your adverts, in the browser and in the Business app. Words adp_. The
 *  platforms answer in the cloud (services/ad_outside.py); on a page that is not in the cloud yet they are practice platforms. */
import { AdCodesPage } from "./adcodesview.js";
import type { AdAdvice, AdCodesRun, AdPrintCode } from "./adcodesview.js";
import { adShopSumHtml } from "./adshopsumview.js";
import type { AdShopSaid } from "./adshopsumview.js";
import { adFormatMisses, adFormatFind, adFormatRow, adFormatRows, adFormatStatus, adMayJoin, adPlanLimit, adPlatforms } from "./adformats.js";
import type { AdBrief } from "./adformats.js";
import { AD_GOALS, AD_KM, AD_LEAST, AD_OWN, adCampaignProblems, adPlatformOf, adShares } from "./adcampaign.js";
import type { AdCampaign, AdHours } from "./adcampaign.js";
import { AD_FORMATS } from "./adformats.generated.js";
import { adMargin } from "./addetail.js";
import type { AdExtraValue, AdOffer } from "./adextras.js";
import { AdExtrasPage, adExtrasNone } from "./adextrasview.js";
import type { AdExtrasForm } from "./adextrasview.js";
import type { AdCounted } from "./addetail.js";
import { AdLeadPage, adLeadNone, ALV_COUNT } from "./adleadview.js";
import type { AdLeadPhone, AdLeadSet } from "./adleadview.js";
import type { AdLeadAsk } from "./adlead.js";
import { AdDetailPage } from "./addetailview.js";
import type { AdDetailRun, AdSaid } from "./addetailview.js";
import { businessCurrency, glDecimals } from "./glcore.js";
import { adReadsRight } from "./adlayoutview.js";
import { AD_AREAS, adNewcomer } from "./adareas.js";
import type { AdArea, AdSent, AdSide } from "./adareas.js";
import { AdButtonPage } from "./adbuttonview.js";
import type { AdButtonSet } from "./adbuttonview.js";
import type { AdEventRow } from "./adchoices.js";
import { AD_EVERYBODY, AD_LEARN, adChoices, adChoicesUsed, adChoiceEntry, adOpenDays, adLooks, adShuts, adLeaves, adMisses, adMoneyAsk, adOffered } from "./adchoices.js";
import type { AdAsk } from "./adchoices.js";
import { adChoiceNoteHtml } from "./adchoicesview.js";
import { AdFigurePage, AdOwnPage, adOwnMoney } from "./adownview.js";
import { AD_PLACE_NEAR, adOnePlace, adWhereOnly } from "./adwhere.js";
import type { AdPlace, AdPlaceName, AdSized, AdWhereWho } from "./adwhere.js";
import { AdWherePage, adLand, adPlacesText, adSeenWho } from "./adwhereview.js";
import type { AdSeen, AdTouch } from "./adwhereview.js";
import { AdBetterPage } from "./adbetterview.js";
import { AdMorePage } from "./admoreview.js";
import type { AmvCamp } from "./admoreview.js";
import type { AdWorthOrder } from "./admore.js";
import { adForeignRows } from "./admore.js";
import { AdRestPage, adOwnNone } from "./adrestview.js";
import type { AdOwnForm } from "./adrestview.js";
import type { AdBookedNow, AdGoneNow, AdSaid as AdSaidNow } from "./adbetterview.js";
import { adApart, adSamePeople, adTimesSeen, adTired, adWorked } from "./adbetter.js";
import { AdBidPage, adBidNone } from "./adbidview.js";
import { AdFairPage } from "./adfairview.js";
import { AdSitePage } from "./adsiteview.js";
import type { AdBidRun, AdBidSet, AdBidWait } from "./adbidview.js";
import { AF_KIND, adChoiceWord } from "./adchoicewords.js";
import { AdWhoPage, adNobody, adPeopleWho, adSubject } from "./adwhoview.js";
import type { AdPeopleSet } from "./adwhoview.js";
import { AdReadyPage } from "./adreadyview.js";
import { mcHolidays } from "./mapcountry.js";
import type { LocPlace } from "./location.js";
import { AD_TEST, adGuess, adGuessCheck, adKnees, adKnown, adPairs, adVerdict } from "./adlearn.js";
import type { AdKnown, AdPair } from "./adlearn.js";
import { adBusyCut, adLastWrong, adMany, adSwap } from "./adchange.js";
import type { AdLookDays } from "./adchange.js";
import { AD_CHANGE } from "./adchange.generated.js";
import { AdChangePage, adPreviewPaint } from "./adchangeview.js";
import { AdControlPage } from "./adcontrolview.js";
import { AdInboxPage } from "./adinboxview.js";
import type { AdTalk } from "./adinboxview.js";
import { AdCreatorsPage } from "./adcreatorsview.js";
import type { AcpDeal } from "./adcreatorsview.js";
import { AdLettersPage } from "./adlettersview.js";
import { adCreditHtml, adFixHtml, adFixWords, adKindsHtml, adMixHtml } from "./adfixview.js";
import type { AfxNo, AfxSale } from "./adfixview.js";
import type { AdCredit } from "./adcredit.js";
import type { AdMoneyOrder, AdPathRow } from "./adinsight.js";
import { adRows, adStateNow, adTooDear } from "./admanage.js";
import type { AdRow, AdStateNow } from "./admanage.js";
import { adBase, adBusyWrong, adFirstOf, adGrant, adReleased } from "./adplan.js";
import type { AdHold, AdRun } from "./adplan.js";
import { AD_WEEKS, adBusyHtml, adCalendarHtml } from "./adplanview.js";
import { AD_WAVES, adBrandWrong, adStep, adWaveMoney, adWavesWrong, adWent } from "./adworld.js";
import type { AdWave, AdWent } from "./adworld.js";
import { ADW_WHY, adLaunchesHtml, adWavesHtml } from "./adworldview.js";
import { AdReach, adSplit, adTruth } from "./adreach.js";
import type { AdTruth } from "./adreach.js";
import { adMediaHtml } from "./admediaview.js";
import type { AdGood } from "./admediaview.js";
import type { AdShape } from "./admedia.js";
import { AdStudio } from "./adstudio.js";
import type { StudioLook } from "./adstudio.js";
import { AdTogether } from "./adtogetherview.js";
import { adEach, adResultTable } from "./adresults.js";
import type { AdDays } from "./adresults.js";
import { adResultsHtml } from "./adresultsview.js";
import { noticeHtml, summaryHtml } from "./errorbox.js";
import { OUTPUT_KINDS, deliverOutput, saveFile } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";
import { draftSafe } from "./placeholder.js";
import { keepValue, keptValue, storageItemFor } from "./storage.js";
import type { Notice } from "./errorbox.js";

export interface AdoLook extends StudioLook { lang: string; money: (cents: number) => string; language: string; day: (day: number) => string; country: (code: string) => string }
export interface AdoHost { /** the languages an ad may be written in on LynkOmni; does this device have a keyboard of its own */ languages?: () => readonly string[]; keyboard?: () => boolean; /** the events the joined platforms list themselves (AdOutside.events) */ events?: () => readonly AdEventRow[]; /** asks a platform for its own yes to ads for homes and loans (services/ad_fair.py permit) */ permit?: (platform: string, done: (state: string) => void) => void; /** the business's own page that its ads open */ page?: () => string; /** the shared phone field of the page that shows this */ phone?: AdLeadPhone; /** the pages or profiles a platform's account may speak as */ faces?: (platform: string) => readonly string[]; /** how far two audiences hold the same people, as each platform says (services/ad_audiences.py overlap) */ both?: (who: Record<string, unknown>, other: AdSeen, platforms: readonly string[], done: (x: Readonly<Record<string, number | null>>) => void) => void; /** places by name, where the shop delivers, its branches, and the size each platform says (services/ad_audiences.py) */ names?: () => readonly AdPlaceName[]; area?: () => { name: string; cc: string; points: readonly LocPlace[] } | null; shops?: () => readonly AdPlaceName[]; size?: (who: Record<string, unknown>, platforms: readonly string[], done: (x: AdSized) => void) => void; products?: () => readonly AdGood[]; /** the shop's own offers, those that run and those that come */ offers?: () => Readonly<Record<string, AdOffer>>; /** the shop's own name, colour and logo (Brand look), for ready layouts */ brand?: () => { name: string; colour: string; logo: string }; today: () => number; countries: () => string[]; home: () => string; paid?: () => number; index?: (country: string) => number; online: () => boolean; plan: string; practice: boolean; later: (fn: () => void) => void; log: (type: string, payload: Record<string, unknown>) => void }
interface AdoCamp { /** how often seen and pressed so far, by day and platform; null where it does not say */ looks?: AdLookDays; /** put away: over, and no longer in the list */ away?: boolean; /** a place left out in one half of a test */ less?: string[]; /** what people meet after the tap, as sent and as typed */ lead?: AdLeadAsk; leadF?: AdLeadSet; own?: AdOwnForm; id: string; /** the team's own note, the business's order number and cost centre; the size of its biggest file; clicks its own page counted */ note?: string; order?: string; centre?: string; bytes?: number; clicks?: Record<string, { id: string; at: number; from: string }[]>; /** how many people each platform says it reached; null: it does not say */ people?: Record<string, number | null>; /** what each group of people cost in two stretches of days (services/ad_better.py tired) */ groups2?: [Record<string, [number, number]>, Record<string, [number, number]>]; /** choices a platform took away that its owner let go there */ without?: Record<string, string[]>; /** its codes to print, and what each platform suggests itself (services/ad_codes.py, AdOutside.advice) */ codes?: AdPrintCode[]; advice?: Record<string, AdAdvice[]>; /** what a shop on the platform says beside its ad (services/ad_shopsum.py) */ shop?: Record<string, AdShopSaid>; extras?: Record<string, AdExtraValue>; /** what each platform says about it, and the days a sale counts there (services/ad_detail.py) */ said?: Record<string, AdSaid>; counts?: Record<string, AdCounted[]>; /** when each platform began, or began to learn again, and the changes that wait for each other (services/ad_steady.py) */ at?: Record<string, [number, number]>; wait?: AdBidWait | null; /** what each platform began with, so a corrected ad gets its own part back */ first?: Record<string, number>; areas?: AdoAreas; brief?: AdBrief; ticks?: { side: AdSide; off: string[]; spots?: AdPlace[]; aud?: string; crowd?: AdPeopleSet }[]; name: string; text: string; reach: AdReach; by: Record<string, string[]>; results: Record<string, number>; truth: AdTruth | null; why: string[]; c?: AdCampaign; loss?: number; days?: AdDays; known?: AdKnown; label?: string; most?: number; path?: Record<string, AdPathRow>; whole?: number; pace?: boolean; busy?: [number, number, number][]; more?: Record<string, string[]> }
/** Which areas a running advert may use: what its business unticked, the lists before (Undo), what each platform was sent and who still waits. */
interface AdoAreas { side: AdSide; off: string[]; past: string[][]; sent: Record<string, AdSent>; later: string[]; had: Record<string, number>; gone?: Record<string, number> }
/** What is different between the two ads of a test. */
type AdoBy = "who" | "photo" | "page" | "places" | "hours" | "bid";
const ADO_BY: Readonly<Record<AdoBy, string>> = { who: "adp_who", photo: "adp_files", page: "adp_ex_page", places: "adp_ch_t_place", hours: "adp_hours", bid: "adp_bd_title" };
/** Two campaigns that differ in their words only (services/ad_outside.py test): its last day is fixed, and a person chooses. */
interface AdoTest { by?: AdoBy; id: string; arms: [string, string]; first: number; last: number; chosen: boolean }
/** A start country by country (services/ad_world.py): each country becomes a campaign on its day; why: it waits for a person. */
interface AdoLaunch { id: string; name: string; start: number; end: number; waves: AdWave[]; cents: number[]; camps: string[]; most: number | null; why: string; off: boolean; make: (n: number, start: number) => AdoCamp }
/** A campaign kept on this device until it is sent: its words and choices, never its photos (files are too big to keep). */
interface AdoDraft { lead?: AdLeadSet; line?: string; own?: AdOwnForm; id: number; extras?: AdExtrasForm; quick: boolean; name: string; text: string; head: string; goal: string; total: string; first: string; last: string; long: string; loss: string; files: boolean; groups: AdoGroup[]; test?: boolean; other?: string; tdays?: string; of?: string; much?: Record<string, string>; tops?: Record<string, string>; label?: string; most?: string; heads?: string; texts?: string; pace?: boolean; busy?: [number, number, number][]; waves?: { where: string; after: number }[] | null; bid?: AdBidSet; about?: string }
const ADO_MORE = 4;                                                                 // beside the first one: five in all
const ADO_PEOPLE = AD_FORMATS.lists.least;
const ADO_DRAFTS = "lynk.draft.adverts", ADO_PLACES = "lynkomni.ads.places.v1";
const ADO_FAM: Readonly<Record<string, string>> = { search: "adp_fam_search", answers: "adp_fam_answers", photo: "adp_photo", short: "adp_fam_short", video: "adp_video", cards: "adp_cards", shopping: "adp_fam_shopping", creators: "adp_fam_creators", messages: "adp_fam_messages", leads: "adp_fam_leads", interactive: "adp_fam_interactive", apps: "adp_fam_apps", banners: "adp_fam_banners", sound: "adp_fam_sound", world: "adp_fam_world" };
const ADO_STATE: Readonly<Record<string, string>> = { queued: "adp_o_waits", sent: "adp_o_waits", confirmed: "adp_s_approved", failed: "adp_s_refused", stopped: "adp_o_stopped" };

const ADO_GOAL: Readonly<Record<string, string>> = { seen: "adp_g_seen", visits: "adp_g_visits", messages: "adp_fam_messages", contacts: "adp_g_contacts", sales: "adp_sales", bookings: "adp_g_bookings", place: "adp_g_place", apps: "adp_g_apps", watch: "adp_g_watch", follow: "adp_g_follow", profile: "adp_g_profile", calls: "adp_g_calls", event: "adp_g_event", app_back: "adp_g_app_back" };
/** Why an advert rests by itself (services/ad_automations.py); every reason but safety can be passed over by its owner. */
const ADO_REST: Readonly<Record<string, string>> = { sold_out: "adp_w_sold_out", busy: "adp_w_busy", page: "adp_w_page", link: "adp_w_link", price: "adp_w_price", gone: "adp_w_gone", rights: "adp_w_rights", loss: "adp_w_loss", no_profit: "adp_w_no_profit", security: "adp_w_security", stopped: "adp_w_halted", paused: "adp_w_paused", no_area: "adp_w_no_area" };
/** What one group of a campaign has of its own; the group on the screen lives in the page's own fields. */
interface AdoGroup { list?: string; side?: AdSide; off?: string[]; chosen: string[]; spots: AdPlace[]; aud: string; crowd: AdPeopleSet; adults: boolean; timed: boolean; days: number[]; from: string; to: string; share: string; /** other days with other hours */ also?: [number[], string, string][] }
const ADO_SHOW = ["all", "on", "rest", "off", "away"] as const;
const ADO_SHOWS: Readonly<Record<string, string>> = { all: "adp_f_all", on: "adp_s_approved", rest: "adp_o_rests", off: "adp_o_stopped", away: "adp_ch_away" };
const adoTime = (n: number): string => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
const adoMinute = (v: string): number => { const m = /^(\d\d):(\d\d)$/.exec(v); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; };
const adoDay = (iso: string): number => { const m = Date.parse(`${iso}T00:00:00Z`); return Number.isFinite(m) ? Math.floor(m / 86_400_000) : -1; };
/** Sample events for practice. */
const adoEvents = (today: number): AdEventRow[] => [{ id: "e1", name: "Kofare Cup", start: today + 9, end: today + 11 }, { id: "e2", name: "Nyota Music Week", start: today + 26, end: today + 32 }];
const adoIso = (day: number): string => new Date(day * 86_400_000).toISOString().slice(0, 10);

/** The clients an agency works for: a client's adverts open only after its own yes, with the role it allowed (services/ad_control.py client). */
interface AdoClients { at: string; own: AdOut; list: { id: string; name: string; role: "" | "manager" | "maker" | "reader"; out: AdOut }[] }
const ADO_NOW: Readonly<Record<AdStateNow, string>> = { shows: "adp_s_approved", stopped: "adp_o_stopped", ended: "adp_s_ended", later: "adp_n_later", used: "adp_n_used", now: "adp_n_now", rests: "adp_o_rests", refused: "adp_s_refused", waits: "adp_o_waits", hours: "adp_n_hours" };
/** A list of people who said yes to exactly this at exactly this platform (services/ad_lists.py): numbers only, never who is on it. */
interface AdoList { id: string; name: string; platform: string; kind: "show" | "leave"; on: number }

export class AdOut {
  accounts: string[] = []; camps: AdoCamp[] = []; open = ""; form = false; msg: Notice | null = null; wrong: { field: string; text: string }[] = [];
  name = ""; text = ""; head = ""; total = "50.00"; chosen: string[] = []; studio = new AdStudio("places", () => this.h.products?.() ?? [], true); private n = 0;
  about = ""; bid: AdBidSet = adBidNone(); quick = false; goal = "visits"; spots: AdPlace[] = []; aud = ""; crowd: AdPeopleSet = adNobody(); adults = false; timed = false; days: number[] = [0, 1, 2, 3, 4]; from = "08:00"; to = "18:00"; first = ""; last = ""; long = "7"; loss = "";
  share = "1"; at = 0; groups: AdoGroup[] = []; show: (typeof ADO_SHOW)[number] = "all"; find = ""; picked: string[] = []; heads = ""; texts = ""; pace = false; busy: [number, number, number][] = []; b1 = ""; b2 = ""; bx = "3"; cal = 0; wave = false; waves: { where: string; after: number }[] = []; wc = ""; wa = "7"; launches: AdoLaunch[] = []; page: "wall" | "share" | "lift" | "calendar" | "list" | "letters" | "creators" | "finder" | "known" | "ready" | "website" | "results" | "inbox" | "control" | "bring" | "own" | "book" = "list"; span = 7; private doc: OutDoc | null = null; private from_ = 0; private look: AdoLook | null = null;
  money: AdMoneyOrder[] = []; clients: AdoClients | null = null; id = ""; label = ""; most = ""; bring = ""; report: (AdRow & { head?: string; link?: string })[] | null = null; brought = false;
  note = ""; own: string[] = []; looks = false; wish = "visits"; has: string[] = ["words"]; links: { until: number; off: boolean }[] = []; fixText = ""; fixHead = ""; credit: AdCredit = "last"; sales: AfxSale[] = []; came: { sale: number; booking: number; call: number; sign_up?: number; basket?: number; form?: number } = { sale: 0, booking: 0, call: 0 }; weeks: { spent: Record<string, number[]>; sold: number[] } = { spent: {}, sold: [] };
  lists: AdoList[] = []; list = ""; tests: AdoTest[] = []; test = false; other = ""; tdays = "14"; testBy: "" | AdoBy = ""; /** what the second ad of a test has of its own */ b: { page: string; place: string; from: string; to: string; bid: string } = { page: "", place: "", from: "08:00", to: "12:00", bid: "" }; studioB = new AdStudio("places", () => this.h.products?.() ?? [], true); half: 0 | 1 = 0; also: [number[], string, string][] = []; otherAud = ""; order = ""; centre = ""; toCheck: string[] = []; views: { name: string; show: (typeof ADO_SHOW)[number]; find: string }[] = []; view = ""; sure: "" | "pause" | "go" | "stop" = "";
  /** The shop's own orders by place, what worked in ads that are over, choices a platform takes away and booked places (ADS piece 12). */
  orders: Record<string, number> = {}; past: { goal: string; seen: AdSeen; spent: number; results: number }[] = []; going: { platform: string; choice: string; day: number }[] = []; booked: AdBookedNow[] = []; private alone = new Set<string>(); private joins: Record<string, string> = {};
  /** What booked places cost before the yes, and the prices this business said yes to (services/ad_outside.py offers, agree). */
  offers: Record<string, { id: string; cents: number; least: number; until: number }> = {}; took: Record<string, string> = {}; creators: AdCreatorsPage; private deal: AcpDeal | null = null;
  inbox: AdInboxPage; letters: AdLettersPage; /** what runs at a platform already, made there or with another tool */ found: Record<string, { name: string; limit: number; spent: number; results: number }[]> = {}; control: AdControlPage; changeP: AdChangePage; together: AdTogether; button: AdButtonPage; private seenAt = 0; private runs1: AdButtonPage;
  constructor(private h: AdoHost, private cents: (v: string) => number) {
    const shop = h.products; h = this.h = { ...h, products: () => [...(shop?.() ?? []), ...this.ownP.goods.map((g) => ({ id: g.id, name: g.name, price: g.cents === null ? "" : adOwnMoney(this.look?.locale ?? "en", this.cur(), g.cents, this.dec()), left: g.left, ...(g.cents === null ? {} : { cents: g.cents }) }))] };
    const ctx = { ctx: () => ({ plan: h.plan, live: adPlatforms().map((p) => p.id), mine: this.accounts, refused: [], on: true, locked: [], booked: this.priced(true), ask: this.priced(false), cannot: this.cannot(), lands: this.lands() }), own: () => [...AD_OWN], paid: () => this.paidFree(), known: () => adKnown(this.runs(), h.today()) as unknown as Record<string, number[]>, owner: () => this.control.team.find((x) => x.id === "me")?.role !== "reader",
      guess: (cents: Record<string, number>, days: number) => adGuess(adKnown(this.runs(), h.today()), cents, days), knees: () => adKnees(this.runs(), h.today()), index: () => h.index?.(this.lands()[0] ?? h.home()) ?? 100, cents, one: () => this.quick || !(this.test || this.list || this.groups.length > 1 || (this.wave && this.waves.length)), kind: () => ADO_FAM[(AD_FORMATS.goals as unknown as Record<string, string[]>)[this.quick ? "visits" : this.goal]![0]!]!, preview: (): string => "", right: (): [number, number] => { const g = this.camps.filter((c) => c.known && this.is(c) === "off").map((c) => adGuessCheck(c.known!, Object.fromEntries(Object.entries(c.reach.p).map(([k, x]) => [k, x.spent])), c.results)).filter((x) => x !== null); return [g.filter((x) => x!.low <= x!.got && x!.got <= x!.high).length, g.length]; } };
    const said = (): AdBrief => { const b = this.brief(); return this.text.trim() ? b : { ...b, words: { ...b.words, text: ["…"], headline: ["…"], description: ["…"], long_headline: ["…"] } }; };      // before the words are written the list shows what words will open
    this.button = new AdButtonPage({ ...ctx, brief: said, ready: () => { const b = said(); return this.places().flatMap((k) => this.fit(k, b).ready); }, goal: () => (this.quick ? "visits" : this.goal), preview: (_, a) => this.lookHtml(a) });
    this.button.onSets = (s) => this.setsKeep(s);
    this.runs1 = new AdButtonPage({ ...ctx, brief: () => this.camps.find((c) => c.id === this.open)?.brief ?? this.brief(), ready: () => { const c = this.camps.find((x) => x.id === this.open); return c ? this.places().flatMap((k) => this.fit(k, c.brief).ready) : []; }, goal: () => this.camps.find((c) => c.id === this.open)?.c?.goal ?? "visits" });
    this.changeP = new AdChangePage({ cents, goods: () => h.products?.() ?? [], team: () => this.control.team, log: h.log, stops: (id, words) => { const c = this.camps.find((x) => x.id === id)!; return this.stopsWords(c, { ...(c.brief ?? { files: [], products: [] }), words } as AdBrief); } });
    this.creators = new AdCreatorsPage({ today: h.today, cents, log: h.log, ask: (fn) => { if (h.practice) h.later(fn); }, start: (d) => { this.page = "list"; this.fresh(false); this.deal = d; this.text = `${d.label}. `; this.name = d.name; if (adoDay(this.last) > d.last) this.last = adoIso(d.last); } });
    this.letters = new AdLettersPage({ today: h.today, cents, log: h.log });
    this.inbox = new AdInboxPage({ now: () => Date.now() / 1000, platform: (k) => this.name_(k), campaign: (id) => this.camps.find((c) => c.id === id)?.name ?? "", ask: (fn) => { if (h.practice) h.later(fn); }, log: h.log });
    this.together = new AdTogether({ today: h.today, spent: (id) => { const c = this.camps.find((x) => x.id === id); return c ? this.spent(c) : 0; }, name: (id) => this.camps.find((x) => x.id === id)?.name ?? "", cents, ask: (fn) => { if (h.practice) h.later(fn); }, log: h.log }, "me");
    const of = (id: string): AdoCamp => this.camps.find((c) => c.id === id)!, goal = (id: string): number => this.whole(of(id));
    this.control = new AdControlPage({ me: "me", now: () => Date.now() / 60_000, campaign: (id) => of(id).name, goal, resize: (id, n) => this.resize(of(id), n), lands: () => this.h.countries(), caps: () => { this.fill(); }, paused: (id) => of(id).why.includes("paused"), pause: (id, on) => { this.rest(of(id), on); }, cents, least: AD_LEAST, log: h.log });
  }
  /** Booked places whose price was agreed and still holds, or those whose price must be agreed first. */
  private priced(yes: boolean): string[] { return this.accounts.filter((k) => { const o = this.offers[k]; return o && (this.took[k] === o.id && Date.now() / 1000 <= o.until) === yes; }); }
  private bookedHtml(L: AdoLook): string {
    const { t, esc } = L, rows = this.accounts.filter((k) => this.offers[k]); if (!rows.length) return "";
    return `<h3>${esc(t("adp_bk_title"))}</h3><ul class="sv-rows">${rows.map((k) => { const o = this.offers[k]!, over = Date.now() / 1000 > o.until, yes = !over && this.took[k] === o.id; return `<li><span class="sv-main"><span class="sv-nm" data-names="off">${esc(this.name_(k))}</span><span class="sv-sub">${esc(t("adp_bk_price", { n: L.money(o.cents), k: new Intl.NumberFormat(L.locale).format(1000), m: L.money(o.least) }))}</span><span class="sv-sub">${esc(over ? t("adp_bk_late") : t("adp_bk_until", { n: L.day(Math.floor(o.until / 86_400)) }))}</span></span>${over ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_bk_ask:${k}">${esc(t("adp_bk_ask"))}</button>` : `<label class="ad-tick" for="adoBk_${k}"><input type="checkbox" id="adoBk_${k}" data-act="adp:o_bk:${k}"${yes ? " checked" : ""}><span>${esc(t("adp_bk_yes"))}</span></label>`}</li>`; }).join("")}</ul>`;
  }
  /** Figures and files that were still open (ADS piece 13; ts/src/admoreview.ts). */
  /** Practice for somebody who learns: the real ads wait untouched, and nothing made here is sent (services/ad_rest.py desk). */
  private real: { camps: AdoCamp[]; tests: AdoTest[]; launches: AdoLaunch[]; talks: AdTalk[] } | null = null;
  private small(w: string, v: string, t: (k: string) => string): true {
    if (w === "o_re_learn") { this.restP.learning = !this.restP.learning; if (this.real) { ({ camps: this.camps, tests: this.tests, launches: this.launches, talks: this.inbox.items } = this.real); this.real = null; } else { this.real = { camps: this.camps, tests: this.tests, launches: this.launches, talks: this.inbox.items }; this.camps = []; this.tests = []; this.launches = []; this.inbox.items = []; } this.open = ""; this.picked = []; this.h.log("adteam.practice", { on: this.restP.learning }); return true; }
    const bad = this.restP.act(w, v); if (bad) this.wrong = [{ field: bad, text: t("adp_re_miss") }]; return true;
  }
  /** A key pressed on a computer: what it opens, or false when it is not one of these. */
  key(k: string, typing: boolean, held: boolean): boolean {
    if (this.form) return false; const a = this.restP.key(k, typing, held); if (!a) return false; if (a === "new") return this.act("o_new", "", (x) => x, (n) => String(n)); this.open = ""; this.page = a === "results" ? "results" : a === "calendar" ? "calendar" : "list"; return true;
  }
  readonly restP: AdRestPage = new AdRestPage({ today: () => this.h.today(), languages: () => this.h.languages?.() ?? [], log: (a, b) => { this.h.log(a, b); } });
  readonly moreP: AdMorePage = new AdMorePage({ known: () => { const all = adKnown(this.runs(), this.h.today()) as unknown as Record<string, number[]>, on = Object.keys(this.button.sent()); return Object.fromEntries(Object.entries(all).filter(([p]) => on.includes(p))); }, least: AD_LEAST, accounts: () => [...this.accounts], name: (k) => this.name_(k), today: () => this.h.today(), online: () => this.h.online(), practice: () => this.h.practice, later: (f) => { this.h.later(f); }, log: (a, b) => { this.h.log(a, b); },
    camps: () => this.camps.map((c) => this.moreOf(c)), take: (m) => { for (const [k, n] of Object.entries(m)) this.button.tops[k] = (n / 100).toFixed(2); }, totals: (days) => { const d = this.h.today(); return Object.fromEntries(adResultTable(this.runs(), "platform", d - days + 1, d).map((r): [string, [number, number]] => [String(r[0]), [r[1], r[2]]])); },
    state: (p) => { const keys = this.camps.filter((c) => !c.reach.stopping).flatMap((c) => c.reach.waiting().filter((k) => adPlatformOf(k) === p)).length, heard = this.camps.some((c) => Object.entries(c.reach.p).some(([k, x]) => adPlatformOf(k) === p && ["confirmed", "stopped"].includes(x.state))); return { state: heard ? "ok" : "never", waits: keys }; },
    fresh: (i, layout) => { const c = this.camps.find((x) => x.id === i); if (c?.c) { this.copy(c); this.studio.lay.id = layout as "sale"; } } });
  private moreOf(c: AdoCamp): AmvCamp {
    const s = this.is(c), tr = c.truth; return { id: c.id, name: c.name, text: c.text, platforms: [...new Set(Object.keys(c.by).map(adPlatformOf))], total: this.whole(c), first: c.c?.start ?? this.h.today(), last: c.c?.end ?? this.h.today(), spent: this.spent(c), results: Object.values(c.results).reduce((a, b) => a + b, 0), live: s === "on", needs: s !== "off" && (c.why.length > 0 || this.no(c).length > 0), seen: Object.values(c.path ?? {}).reduce((a, x) => a + (x.seen ?? 0), 0), bytes: c.bytes ?? 0, claimed: tr?.claimed ?? 0, orders: tr?.orders ?? 0, clicks: c.clicks ?? {} };
  }
  /** What no single platform does (ADS piece 12; ts/src/adbetter.ts). */
  readonly betterP: AdBetterPage = new AdBetterPage({ orders: () => this.orders, chosen: () => this.spots.map((p) => p.name), addPlace: (n) => { this.whereP.addOne(n); }, place: (n) => this.whereP.line(n), sample: () => this.h.practice, today: () => this.h.today(), name: (k) => this.name_(k), family: (id) => ADO_FAM[id] ?? "adp_photo", choice: adChoiceWord, platforms: () => this.usable(),
    start: (s) => {
      this.goal = s.goal; this.crowd = { ...this.crowd, interests: [...s.interests] }; const [d, a, b] = s.hours as [number[], number, number] | []; this.timed = Boolean(d); if (d) { this.days = [...d]; this.from = adoTime(a!); this.to = adoTime(b!); }
      const shop = this.h.shops?.()[0]; if (shop && s.km && this.spots.every((p) => p.kind === "country" || p.id === shop.id)) this.spots = [{ kind: "pin", cc: shop.cc, name: shop.names[0]!, id: shop.id, at: shop.at, km: s.km, out: false }];
    },
    said: (x) => { this.saidNow(x); }, worked: () => this.workedNow().map(([w, spent, results], n) => ({ text: this.whoText(w), each: adEach(spent, results) ?? 0, use: n })), use: (n) => { const s = this.workedNow()[n]?.[3]; if (s) { this.spots = s.spots.map((p) => ({ ...p })); this.crowd = structuredClone(s.crowd); this.adults = s.adults; this.aud = ""; } },
    video: () => { const m = this.studio.media(), f = m?.files.find((x) => x.ms); if (!m || !f) return null; const n = m.cut[1] > m.cut[0] ? m.cut[1] - m.cut[0] : f.ms!; return { shapes: [f.h > f.w * 1.2 ? "v" : f.w > f.h * 1.2 ? "h" : "s"], ms: n, sound: Boolean(f.sound) && !m.quiet, captions: m.captions.length > 0 }; },
    pairs: () => {
      if (!this.mayWith("budget")) return []; this.joined(); const name = (i: string): string => this.camps.find((c) => c.id === i)?.name ?? "", at = (c: AdoCamp): string[] => Object.keys(c.by).filter((k) => !["stopped", "failed"].includes(c.reach.p[k]?.state ?? "failed")), waits = Object.entries(this.joins).map(([b, a]) => ({ a, b, an: name(a), bn: name(b), platforms: [], waits: at(this.camps.find((c) => c.id === b)!).map((k) => this.name_(k)).join(", ") }));
      const runs = this.camps.filter((c) => c.c && this.is(c) !== "off" && !c.reach.stopping).reverse().map((c) => ({ id: c.id, start: c.c!.start, end: c.c!.end, of: this.tests.find((x) => x.arms.includes(c.id))?.id ?? this.launches.find((l) => l.camps.includes(c.id))?.id ?? "", groups: c.c!.groups.map((g, n) => ({ who: this.asWho(g.who), hours: g.hours, platforms: at(c).filter((k) => Number(k.split(".")[1] ?? 1) - 1 === n).map(adPlatformOf) })).filter((g) => g.platforms.length) }));
      return [...waits, ...adSamePeople(runs).filter(([a, b]) => !this.alone.has(`${a}~${b}`)).map(([a, b, ps]) => ({ a, b, an: name(a), bn: name(b), platforms: ps.map((k) => this.name_(k)), waits: "" }))];
    },
    join: (a, b) => { const y = this.camps.find((c) => c.id === b), x = this.camps.find((c) => c.id === a); if (!x || !y || x.reach.stopping) return; if (!y.reach.stopping) { y.reach.stop(); this.h.log("adreach.stopping", { campaign: b }); this.turn(y); } this.joins[b] = a; this.joined(); }, leave: (a, b) => { this.alone.add(`${a}~${b}`); },
    apart: (a, b) => { const two = [a, b].map((i) => this.camps.find((c) => c.id === i)!); if (two.some((c) => c.c!.groups.some((g) => g.hours.length))) return "adp_sm_hours"; adApart().forEach((h, n) => { const c = two[n]!; for (const g of c.c!.groups) g.hours = structuredClone(h); this.steady(c, true); this.control.keep("me", "bid", c.id, 0, 1); this.turn(c); }); return ""; },
    gone: () => this.goneNow(), booked: () => this.booked, fixGone: (x, how) => {
      const c = this.camps.find((y) => y.id === x.campaign); if (!c) return; if (how === "without") { (c.without ??= {})[x.platform] = [...(c.without[x.platform] ?? []), x.choice]; this.steady(c, true); } else { c.reach.drop(x.platform); if (Object.entries(c.reach.p).every(([k, r]) => c.reach.off.has(k) || ["stopped", "failed"].includes(r.state)) && !c.why.includes("no_area")) c.why.push("no_area"); } this.control.keep("me", "bid", c.id, 0, 1); this.h.log("adwatch.fixed", { campaign: c.id, platform: x.platform, choice: x.choice, how }); this.turn(c);
    },
    answer: (key, how) => { const r = this.booked.find((x) => x.key === key); if (!r) return ""; if (how === "keep") { r.off = null; return ""; } if (this.h.today() > r.cancel_by) return "adp_bo_late"; const done = (): void => { r.state = "cancelled"; this.h.log("adbooked.cancelled", { campaign: r.campaign, platform: r.platform }); }; if (this.h.practice) this.h.later(done); return "adp_o_waits"; } });
  /** What the newer ad did not use goes to the older one, only once every platform of the newer has said that it stopped. */
  private joined(): void { for (const [b, a] of Object.entries(this.joins)) { const x = this.camps.find((c) => c.id === a)!, y = this.camps.find((c) => c.id === b)!; if (!Object.values(y.reach.p).every((r) => r.state === "stopped" || r.state === "failed")) continue; delete this.joins[b]; const left = this.whole(y) - this.spent(y); if (left > 0) { const was = this.whole(x); if (!this.resize(x, was + left)) this.control.keep("me", "budget", a, was, was + left); } this.h.log("adbetter.joined", { into: a, out: b, cents: left }); } }
  private workedNow(): [Readonly<Record<string, unknown>>, number, number, AdSeen][] {
    const own = this.camps.filter((c) => c.c && this.is(c) === "off").flatMap((c) => c.c!.groups.map((g, n) => { const ks = Object.keys(c.by).filter((k) => Number(k.split(".")[1] ?? 1) - 1 === n), s = c.ticks?.[n]; return { goal: c.c!.goal, seen: { spots: (s?.spots ?? g.who.countries.map(adLand)).map((p) => ({ ...p })), adults: Boolean(g.who.adults), list: "", crowd: structuredClone(s?.crowd ?? adNobody()) } as AdSeen, spent: ks.reduce((v, k) => v + (c.reach.p[k]?.spent ?? 0), 0), results: ks.reduce((v, k) => v + (c.results[k] ?? 0), 0) }; }));
    const all = [...this.past, ...own].map((x) => ({ ...x, who: { ...adSeenWho(x.seen) } as Record<string, unknown> })); return adWorked(all, this.goal).map(([w, a, b]) => [w, a, b, all.find((x) => JSON.stringify(x.who) === JSON.stringify(w))!.seen]);
  }
  private goneNow(): AdGoneNow[] {
    return this.camps.filter((c) => c.c && this.is(c) !== "off" && !c.reach.stopping).flatMap((c) => Object.keys(c.by).filter((k) => !c.reach.off.has(k) && !["stopped", "failed"].includes(c.reach.p[k]?.state ?? "failed")).flatMap((k) => { const g = c.c!.groups[Number(k.split(".")[1] ?? 1) - 1]!, on = adChoicesUsed(this.whole_(this.asWho(g.who), c.c!)); return this.going.filter((x) => x.platform === adPlatformOf(k) && on.includes(x.choice) && !c.without?.[k]?.includes(x.choice)).map((x) => ({ campaign: c.id, name: c.name, platform: k, of: this.name_(k), choice: x.choice, day: x.day, fix: adChoices().find((y) => y.id === x.choice)?.kind === "who" ? ["without", "stop"] : ["stop"] })); })).sort((a, b) => a.day - b.day);
  }
  private saidNow(x: AdSaidNow): void {
    if (x.text && !this.text.trim()) this.text = x.text; if (x.gender) this.crowd = { ...this.crowd, gender: x.gender }; if (x.age) this.crowd = { ...this.crowd, from: String(x.age[0]), to: x.age[1] === null ? "" : String(x.age[1]) }; if (x.interests.length) this.crowd = { ...this.crowd, interests: [...new Set([...this.crowd.interests, ...x.interests])] };
    for (const p of x.places) this.whereP.addOne(p); if (x.area) { if (!this.h.area?.()) this.betterP.left.push(this.look?.t("adp_wh_area") ?? ""); else { this.whereP.act("o_pl_area", "", this.look!.t); if (x.area === "out") this.spots = this.spots.map((p) => (p.id.startsWith("area:") ? { ...p, out: true } : p)); } }
  }
  /** Who sees it, in words: places, ages, women or men, and interests. */
  private whoText(w: Readonly<Record<string, unknown>>): string {
    const L = this.look!, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), age = w["age"] as [number, number | null] | undefined, on = (f: string): string[] => ((w[f] as string[] | undefined) ?? []).map((k) => (adSubject(k) ? L.t(adSubject(k)!) : k));
    return [adPlacesText(L, w as Partial<AdWhereWho>), age ? (age[1] === null ? `${num(age[0])}+` : `${num(age[0])} – ${num(age[1])}`) : "", ...on("gender"), ...on("interests").slice(0, 4), w["adults"] ? L.t("adp_adults") : ""].filter(Boolean).join(" · ");
  }
  private timesText(L: AdoLook, rows: Record<string, [number, number | null]>): string {
    const [n, no] = adTimesSeen(rows), num = (v: number): string => new Intl.NumberFormat(L.locale, { maximumFractionDigits: 1 }).format(v / 100); return [n ? L.t("adp_tm", { a: num(n[0]), b: num(n[1]) }) : "", n && no.length ? L.t("adp_tm_no", { name: no.map((k) => this.name_(k)).join(", ") }) : ""].filter(Boolean).join(" ");
  }
  /** In plain words before it goes: who, where, which days, how often and the most it can cost (improvement 232); what it may bring stands beside it. */
  private sumHtml(L: AdoLook): string {
    const cents = this.cents(this.total), a = adoDay(this.first), b = adoDay(this.last), on = Object.keys(this.button.sent()); if (cents < AD_LEAST || a < 0 || b < a || !on.length) return ""; const size = this.whereP.sizer.now ?? {}, rows = Object.fromEntries(Object.entries(size).filter(([p, x]) => on.includes(p) && x.people && x.seen).map(([p, x]): [string, [number, number | null]] => [p, [Math.round((x.seen![0] + x.seen![1]) / 2), Math.round((x.people![0] + x.people![1]) / 2)]]));
    return `<h3>${L.esc(L.t("adp_su_title"))}</h3><p>${L.esc([L.t("adp_su", { who: this.groups.length > 1 ? L.t("adp_su_groups", { n: new Intl.NumberFormat(L.locale).format(this.groups.length) }) : this.whoText(this.seenBy(this.held(), true) as unknown as Record<string, unknown>), name: on.map((k) => (k === "lynkomni" ? "LynkOmni" : this.name_(k))).join(", "), a: L.day(a), b: L.day(b) }), this.timesText(L, rows), L.t("adp_o_most", { n: L.money(cents) })].filter(Boolean).join(" "))}</p>`;
  }
  /** Groups of people that have seen this ad enough, and how often one person may have seen it. */
  private seenHtml(L: AdoLook, c: AdoCamp): string {
    const keys = Object.keys(c.path ?? {}).filter((k) => c.path![k]!.seen !== null), times = this.timesText(L, Object.fromEntries(keys.map((k): [string, [number, number | null]] => [k, [c.path![k]!.seen!, c.people?.[k] ?? null]]))), word = (k: string): string => { const [p, g = ""] = k.split(":"); return p === "gender" ? L.t(adSubject(g) ?? "adp_who") : g.replace(/\d+/g, (n) => new Intl.NumberFormat(L.locale).format(Number(n))).replace("-", " – "); };
    const tired = c.groups2 ? Object.entries(adTired(...c.groups2)).filter(([, v]) => v === "tired").map(([k]) => word(k)) : [];
    return `${times ? `<p class="sv-note">${L.esc(times)}</p>` : ""}${tired.length && !c.reach.stopping ? `${noticeHtml(L.t, { level: "info", text: L.t("adp_bt_tired", { n: new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(tired) }) })}` : ""}`;
  }
  private places(): string[] { return ["lynkomni", ...this.accounts]; }
  /** What is paid ahead for LynkOmni's own places and not promised to another advert yet. */
  private paidFree(but = ""): number { return Math.max(0, (this.h.paid?.() ?? 0) - this.camps.filter((c) => c.id !== but && !c.reach.stopping).reduce((s, c) => s + Object.entries(c.reach.p).reduce((n, [k, x]) => n + (adPlatformOf(k) === "lynkomni" ? (x.state === "failed" ? x.spent : Math.max(x.want, x.spent)) : 0), 0), 0)); }
  private fresh(quick: boolean): void { this.deal = null; this.shows = []; this.also = []; this.half = 0; this.studioB = new AdStudio("places", () => this.h.products?.() ?? [], true); this.b = { page: "", place: "", from: "08:00", to: "12:00", bid: "" }; const d = this.h.today(); this.from_ = 0; this.name = this.text = this.head = ""; this.studio = new AdStudio("places", () => this.h.products?.() ?? [], true); this.quick = quick; this.form = true; this.looks = false; this.button.fresh(); this.setsRead(); this.chosen = this.places(); this.spots = [adLand(this.h.home())]; this.aud = ""; this.crowd = adNobody(); this.about = ""; this.bid = adBidNone(); this.extraP.f = adExtrasNone(); this.leadP.f = adLeadNone(); this.leadP.seen = false; this.line = ""; this.restP.f = adOwnNone(); this.whereP.fresh(); this.whoP.fresh(); this.betterP.fresh(); this.toCheck = []; this.order = this.centre = ""; this.testBy = ""; this.otherAud = ""; this.first = adoIso(d); this.last = adoIso(d + 6); this.timed = false; this.loss = ""; this.share = "1"; this.at = 0; this.adults = this.test = false; this.list = this.label = this.most = ""; this.other = this.heads = this.texts = this.b1 = this.b2 = ""; this.pace = this.wave = false; this.busy = []; this.waves = []; this.wc = ""; this.wa = "7"; this.bx = "3"; this.tdays = "14"; this.groups = [this.held()]; this.total = quick ? "20.00" : "50.00"; }
  /** The adverts on the screen: these, or those of the client chosen. */
  now(): AdOut { const c = this.clients; return (c?.at ? c.list.find((x) => x.id === c.at && x.role)?.out : c?.own) ?? this; }
  /** Where the ad shows, its size and the audiences kept under a name (ADS piece 2). */
  readonly whereP: AdWherePage = new AdWherePage({ countries: () => this.h.countries(), names: () => this.h.names?.() ?? [], area: () => this.h.area?.() ?? null, shops: () => this.h.shops?.() ?? [], sample: () => this.h.practice, get: () => ({ spots: this.spots, adults: this.adults, list: this.list, crowd: this.crowd, aud: this.aud }), set: (x) => { Object.assign(this, x); },
    platforms: () => this.usable(), goal: () => this.goal, name: (k) => this.name_(k), who: () => this.asWho(this.seenBy(this.held(), true)), keeps: (p) => !this.shut(p, this.whole_(this.seenBy(this.held(), true), this.asks()), this.goal).length, may: () => this.control.team.find((x) => x.id === "me")?.role !== "reader", size: (who, ps, done) => { if (this.h.size && this.h.online()) this.h.size(who, ps, done); else done(Object.fromEntries(ps.map((p) => [p, { people: null }]))); }, both: (who, other, ps, done) => { if (this.h.both && this.h.online()) this.h.both(who, other, ps, done); else done(Object.fromEntries(ps.map((p) => [p, null]))); },
    touches: (id, seen) => this.touches(id, seen), change: (id, seen) => this.audienceTo(id, seen), log: (a, b) => this.h.log(a, b) });
  private asWho(w: object): Record<string, unknown> { const x = w as Record<string, unknown>, l = (x["lists"] as string[] | undefined) ?? [], out = l.filter((i) => this.lists.find((y) => y.id === i)?.kind === "leave"); const c = this.form ? null : this.camps.find((y) => y.id === this.open)?.c, run = c ? [c.start, c.end] : [adoDay(this.first), adoDay(this.last)], yes = Object.keys(this.permits).filter((p) => this.permits[p] === "yes"); return { ...x, lists: l.filter((i) => !out.includes(i)), lists_out: out, ...(run.every((d) => d >= 0) ? { run } : {}), ...(yes.length ? { permits: yes } : {}) }; }
  /** What a platform said about ads for homes and loans (services/ad_fair.py permit). */
  permits: Record<string, string> = {};
  /** Age, interests, lists and the rest, only outside LynkOmni (ADS piece 3). */
  readonly whoP: AdWhoPage = new AdWhoPage({ get: () => this.crowd, set: (x) => { this.crowd = { ...this.crowd, ...x }; }, platforms: () => this.usable(), goal: () => this.goal, lands: () => this.lands(), who: () => this.asWho(this.seenBy(this.held(), true)), name: (k) => this.name_(k), closed: () => this.fairP.closed(), tagless: () => this.accounts.filter((p) => !this.siteP.tags.includes(p)), lists: () => this.lists.map((l) => ({ id: l.id, name: l.name, platform: l.platform, kind: l.kind, ready: l.on >= ADO_PEOPLE })), events: () => this.eventsNow(), languages: () => this.tongues(), sample: () => this.h.practice && !this.h.events });
  /** Both days of every event a running ad is for: when it opens and when it closes there. */
  private eventDays(): [string, string, number, number][] {
    const all = this.camps.flatMap((c) => (c.c?.groups ?? []).flatMap((g) => ((g.who as { events?: AdEventRow[] }).events ?? []).flatMap((e) => Object.keys(c.reach.p).map(adPlatformOf).filter((p) => adChoiceEntry(p, "events")?.opens !== undefined).map((p): [string, string, number, number] => [p, e.name, ...adOpenDays(p, [e], -1e9, 1e9)]))));
    return [...new Map(all.map((x) => [x.join("|"), x])).values()].sort((a, b) => a[2] - b[2]);
  }
  /** The main language of every country, those of the countries of this ad first. */
  private tongues(): string[] { return [...new Set([...this.lands(), ...this.h.countries()].map((c) => new Intl.Locale(`und-${c}`).maximize().language).concat((this.h.languages?.() ?? []).map((x) => x.split("-")[0]!)).filter((x) => x !== "und"))]; }
  /** The events the joined platforms list that may be chosen for the days of this ad. */
  private eventsNow(): AdEventRow[] { const a = adoDay(this.first), b = adoDay(this.last), all = this.h.events?.() ?? (this.h.practice ? adoEvents(this.h.today()) : []); return a < 0 || b < 0 ? [] : all.filter((e) => { const [x, y] = adOpenDays("x", [e], -1e9, 1e9); return x <= b && y >= a; }); }
  /** How to bid, how often, and letting a platform learn (ADS piece 4). */
  readonly bidP: AdBidPage = new AdBidPage({ cents: (v) => this.cents(v), platforms: () => this.usable(), goal: () => this.goal, lands: () => this.lands(), name: (k) => this.name_(k), now: () => Math.floor(Date.now() / 1000), of: adPlatformOf, left: () => adMargin([...this.money].reverse()) });
  /** What goes with an ad beyond its video and words (ADS piece 8). */
  readonly extraP: AdExtrasPage = new AdExtrasPage({ places: () => (this.h.shops?.() ?? []).map((p) => ({ id: p.id, name: p.names[0]!, cc: p.cc })), formats: () => { const s = this.button.sent(), on = Object.values(s).flatMap((x) => x.formats); return [...on, ...adFormatRows().filter((x) => x.post && s[x.platform] && !on.includes(x.id) && adFormatStatus(x.id, this.h.plan, adPlatforms().map((p) => p.id), this.accounts) === "open").map((x) => x.id)]; }, goal: () => (this.quick ? "" : this.goal), name: (k) => this.name_(k), goods: () => this.h.products?.() ?? [], offers: () => this.h.offers?.() ?? {}, first: () => (this.quick ? this.h.today() : adoDay(this.first)), last: () => (this.quick ? this.h.today() + Math.max(0, Number(this.long) - 1 || 0) : adoDay(this.last)), page: () => this.leadP.f.page.trim() });
  /** What people meet after the tap (EVERY OPTION piece 1): in a new ad, and in one that runs. */
  readonly leadP: AdLeadPage = new AdLeadPage({ ...this.leadHost(), opens: () => this.opensOf(Object.values(this.button.sent()).flatMap((x) => x.formats)), platforms: () => Object.keys(this.button.sent()), lands: () => (this.quick ? [this.h.home()] : this.lands()), goal: () => (this.quick ? "visits" : this.goal) });
  readonly leadR: AdLeadPage = new AdLeadPage({ ...this.leadHost(), opens: () => this.opensOf(Object.values(this.camps.find((c) => c.id === this.open)?.by ?? {}).flat()), platforms: () => [...new Set(Object.keys(this.camps.find((c) => c.id === this.open)?.by ?? {}).map(adPlatformOf))], lands: () => (this.camps.find((c) => c.id === this.open)?.c?.groups ?? []).flatMap((g) => g.who.countries), goal: () => this.camps.find((c) => c.id === this.open)?.c?.goal ?? "visits" }, "R");
  private leading = ""; line = ""; faces: Record<string, string> = {};
  private leadHost(): { name: (k: string) => string; page: () => string; brand: () => string; home: () => string; phone: () => AdLeadPhone | null } { return { name: (k) => (k === "lynkomni" ? "LynkOmni" : this.name_(k)), page: () => this.h.page?.() ?? "", brand: () => this.h.brand?.().name ?? "", home: () => this.h.home(), phone: () => this.h.phone ?? null }; }
  private opensOf(formats: readonly string[]): string[] { return [...new Set(formats.flatMap((f) => [...((adFormatRow(f) as { opens?: readonly string[] }).opens ?? [])]))]; }
  /** What was typed in the shared phone field. */
  phoneTyped(id: string, country: string, digits: string): void { (id.endsWith("R") ? this.leadR : this.leadP).phone(country, digits); }
  /** Another page, button, number or form while the ad runs; a page of another website waits for LynkOmni's look (services/ad_lead.py change). */
  private leadTo(c: AdoCamp): void {
    const bad = this.look ? this.leadR.wrong(this.look) : []; if (bad.length) { this.wrong = bad; return; }
    const v = this.leadR.ask(), site = (u?: string): string => /^https:\/\/([^/?#]+)/i.exec(u || this.h.page?.() || "")?.[1]?.toLowerCase() ?? "", moved = Boolean(v.page && c.lead?.page !== v.page && site(v.page) !== site(c.lead?.page)); c.lead = v; c.leadF = structuredClone(this.leadR.f); this.leading = "";
    if (moved && !c.why.includes("link")) { c.why.push("link"); c.reach.rest(true); } this.control.keep("me", "lead", c.id, 0, 1); this.h.log("adlead.changed", { campaign: c.id, parts: Object.keys(v).sort() }); this.turn(c); this.msg = { level: "success", text: this.look!.t("adp_ok_kept") };
  }
  private leadHtml(L: AdoLook, c: AdoCamp): string {
    if (this.leading === c.id) return `${this.leadR.html(L)}<p class="sv-note">${L.esc(L.t("adp_ld_other_site"))}</p><p class="sv-btns">${this.btn(L, "o_le_save", "adp_save", true)}${this.btn(L, "o_le_back", "adp_back")}</p>`;
    const rows = AdLeadPage.facts(L, c.lead); return `${rows.length ? `<ul class="sv-rows">${rows.map(([k, v]) => `<li><span class="sv-main"><span class="sv-nm">${L.esc(L.t(k))}</span></span><bdi data-names="off">${L.esc(v)}</bdi></li>`).join("")}</ul>` : ""}${c.c && !c.reach.stopping && this.is(c) !== "off" ? `<p class="sv-btns">${this.btn(L, "o_le_open", "adp_ld_change")}</p>` : ""}`;
  }
  /** What each platform says about an ad, and for how long it counts a sale (ADS piece 7). */
  readonly detailP: AdDetailPage = new AdDetailPage({ place: (id) => this.button.placeName(this.look!.t, id), leave: (k, word) => { const c = this.camps.find((x) => x.id === this.open), p = adPlatformOf(k), id = p === "google" ? "g_words" : p === "microsoft" ? "m_words" : ""; return Boolean(id && c?.extras?.[id] && !((c.extras[`${id}_no`] as string[] | undefined) ?? []).includes(word)); }, of: adPlatformOf, name: (k) => this.name_(k), may: () => this.mayWith("budget"), online: () => this.h.online(), today: () => this.h.today(), log: (a, b) => this.h.log(a, b) });
  private mayWith(_what: string): boolean { const r = this.clients?.list.find((x) => x.out === this)?.role; return !r || r === "manager"; }
  private detailOf(c: AdoCamp): AdDetailRun { return { id: c.id, keys: Object.keys(c.reach.p).filter((k) => c.reach.p[k]!.state !== "failed"), said: c.said ?? {}, spent: (k) => c.reach.p[k]?.spent ?? 0, results: (k) => c.results[k] ?? 0, counts: (c.counts ??= {}), live: !c.reach.stopping }; }
  /** What it is about, and nobody shut out of a home, a job or a loan (ADS piece 5). */
  readonly fairP: AdFairPage = new AdFairPage({ about: () => this.about, texts: () => [this.text, this.head, ...(this.quick ? [] : [...this.more()["headline"]!, ...this.more()["text"]!]), ...(this.test ? [this.other] : [])], who: () => this.asWho(this.quick ? { countries: this.lands() } : this.seenBy(this.held(), true)), lands: () => this.lands(), platforms: () => this.usable(), name: (k) => this.name_(k), permit: (p) => this.permits[p] ?? "" });
  /** The studio the person works in now: the ad that is written, the second ad of a test, or a running ad that gets another photo. */
  get desk(): AdStudio { return this.form ? (this.test && !this.quick && this.testBy === "photo" && this.half ? this.studioB : this.studio) : this.changeP.studio; }
  /** What stands in the way of new words or files for a running ad, in a sentence; "" when nothing does (services/ad_change.py looks_wrong). */
  private stopsWords(c: AdoCamp, b: AdBrief): string {
    const t = this.look!.t, say = Object.values(b.words).flat(), seems = adLooks(say), kind = c.c?.about ?? ""; if (!b.words["text"]?.length) return t("adp_e_words"); if (this.tests.some((x) => x.arms.includes(c.id) && !x.chosen)) return t("adp_ch_e_held");
    if (AD_EVERYBODY.includes(seems) && !AF_KIND[kind] && (c.c?.groups ?? []).some((g) => adShuts(this.asWho(g.who)).length)) return t("adp_fa_looks", { n: t(AF_KIND[seems]!) });
    for (const [code, what] of adBrandWrong(this.control.brand, say, "", [], 0, {})) return t(code === "must" ? "adp_e_must" : "adp_e_never", { n: what });
    const no = Object.entries(c.by).filter(([k, fs]) => adPlatformOf(k) !== "lynkomni" && fs.length && !["stopped", "failed"].includes(c.reach.p[k]?.state ?? "") && fs.every((f) => adFormatMisses(f, b).length)).map(([k]) => this.name_(k)); return no.length ? t("adp_ch_e_fit", { name: [...new Set(no)].join(", ") }) : "";
  }
  /** New words, files or a new last day for a running ad: everywhere in one go, or nowhere (services/ad_change.py change). */
  private changeTo(c: AdoCamp, t: AdoLook["t"]): void {
    const P = this.changeP, text = P.text.trim(), head = P.head.trim() || text, m = P.again ? P.studio.media() : null, last = adoDay(P.last), was = c.c!.end, w0 = c.brief?.words ?? { text: [c.text], headline: [c.text] }, saidH = w0["headline"]?.[0] ?? c.text;
    if (!text) { this.wrong = [{ field: "adChText", text: t("adp_e_words") }]; return; } if (P.again && !m?.files.length) { this.wrong = [{ field: "adChPhoto", text: t("adp_ch_e_photo") }]; return; }
    const words = text !== c.text || head !== saidH || Boolean(m), b: AdBrief = { ...(c.brief ?? { files: [], products: [] }), ...(m ? { files: this.filesOf(P.studio) } : {}), words: { ...w0, text: [text, ...(w0["text"] ?? []).slice(1)], headline: [head, ...(w0["headline"] ?? []).slice(1)], description: [w0["description"]?.[0] === c.text ? text : w0["description"]?.[0] ?? text], long_headline: [text] } };
    if (words) { const no = this.stopsWords(c, b); if (no) this.wrong.push({ field: "adChText", text: no }); }
    if (last !== was) { const why = adLastWrong(c.c!.start, was, last, this.h.today(), this.tests.some((x) => x.arms.includes(c.id) && !x.chosen) || Object.values(c.by).flat().some((f) => adFormatRow(f).buy === "booked")); if (why) this.wrong.push({ field: "adChLast", text: t(why === "past" ? "adp_e_past" : why === "longest" ? "adp_e_longest" : "adp_ch_e_days", { n: AD_FORMATS.campaign.longest }) }); }
    if (this.wrong.length) return; if (words) this.say_(c, b); if (last !== was) { c.c = { ...c.c!, end: last }; if (c.busy) c.busy = adBusyCut(c.busy, last); this.control.keep("me", "last", c.id, was, last); }
    if (!words && last === was) { P.at = ""; return; } this.h.log("adchange.sent", { campaign: c.id, words, last: last !== was }); this.steady(c, words); this.turn(c); P.at = ""; this.msg = { level: "success", text: t("adp_o_sent") };
  }
  private say_(c: AdoCamp, b: AdBrief): void { c.brief = b; c.text = b.words["text"]?.[0] ?? c.text; if (c.more) c.more = { headline: (b.words["headline"] ?? []).slice(1), text: (b.words["text"] ?? []).slice(1) }; this.control.keep("me", "words", c.id, 0, 1); }
  private ticked(): AdoCamp[] { return this.shown().filter((c) => this.picked.includes(c.id)); }
  private adOf(c: AdoCamp): { id: string; name: string; text: string; words: Record<string, string[]>; whole: number; spent: number } { return { id: c.id, name: c.name, text: c.text, words: Object.fromEntries(Object.entries(c.brief?.words ?? { text: [c.text] }).map(([k, v]) => [k, [...v]])), whole: this.whole(c), spent: this.spent(c) }; }
  /** Many at once, after they were shown: each budget goes through the business's own second person and steps. */
  private manyGo(t: AdoLook["t"]): void {
    const P = this.changeP, ads = this.ticked().filter((c) => this.is(c) !== "off"), left: string[] = []; let asked = false;
    if (P.tool === "budget") { const m = adMany(Object.fromEntries(ads.map((c) => [c.id, [this.whole(c), this.spent(c)] as const])), P.way, P.amount()); for (const c of ads) { const [n, why] = m[c.id]!; if (why) { left.push(c.name); continue; } const r = this.control.budgetTo(c.id, n); if (r === "asked") asked = true; else if (r) left.push(c.name); } }
    else for (const c of ads) { const a = this.adOf(c), w = adSwap(a.words, P.find, P.put); if (JSON.stringify(w) === JSON.stringify(a.words)) continue; const b = { ...(c.brief ?? { files: [], products: [] }), words: w } as AdBrief; if (this.stopsWords(c, b)) { left.push(c.name); continue; } this.say_(c, b); this.steady(c, true); this.turn(c); }
    this.h.log("adchange.many", { what: P.tool, n: ads.length - left.length }); P.tool = ""; P.seen = false; this.picked = []; this.msg = left.length ? { level: "warning", text: t("adp_ch_left", { name: left.join(", ") }), how: t("adp_edit") } : { level: asked ? "info" : "success", text: t(asked ? "adp_c_asked" : "adp_ok_kept") };
  }
  /** One picture of the ad to show somebody: saved on this device, or behind a LynkFiles link that ends by itself (services/ad_change.py preview). */
  private async pictureOf(L: AdoLook): Promise<Blob | null> {
    const src = this.studio.media()?.files.find((f) => f.src && !f.ms)?.src ?? "", img = src ? await new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => { ok(i); }; i.onerror = () => { ok(null); }; i.src = src; }) : null, c = document.createElement("canvas"); c.width = 1080; c.height = img ? 1350 : 540; const g = c.getContext("2d"); if (!g) return null;
    const css = getComputedStyle(document.querySelector("#app") ?? document.body), v = (k: string, d: string): string => css.getPropertyValue(k).trim() || d; await document.fonts?.ready;
    adPreviewPaint(g, c.width, c.height, { label: L.t("adp_sponsored"), shop: this.h.brand?.().name ?? "", head: this.head.trim(), text: this.text.trim(), button: this.leadP.f.button ? this.leadP.buttonWord(L.t) : "", rtl: css.direction === "rtl", lang: L.lang, font: css.fontFamily, colours: { back: v("--bg-surface", "Canvas"), text: v("--text-primary", "CanvasText"), soft: v("--text-secondary", "CanvasText"), fill: v("--brand-ink", "CanvasText"), on: v("--bg-surface", "Canvas") } }, img ? { img, w: img.naturalWidth, h: img.naturalHeight } : null);
    return new Promise((ok) => { c.toBlob((b) => { ok(b); }, "image/png"); });
  }
  /** Takes off what shuts somebody out. */
  private openUp(): void {
    this.crowd = { ...this.crowd, from: "18", to: "", gender: "", similar: [], leave: [], fans: "", carriers: "", cheap: "", dear: "", interests: this.crowd.interests.filter((x) => x !== "wedding") }; this.spots = this.spots.filter((p) => !p.out && p.kind !== "postcode"); if (!this.spots.length) this.spots = [adLand(this.h.home())];
    if (this.lists.find((l) => l.id === this.list)?.kind === "leave") this.list = "";
  }
  /** Who sees it, with the goal, the bid and how often: all that a platform must keep to. */
  private whole_(who: object, a: AdAsk): Record<string, unknown> { return { ...who, ...adMoneyAsk(a) }; }
  private asks(): AdAsk { return { goal: this.goal, ...this.fairP.ask(), ...this.bidP.ask(this.bid, true) }; }
  private runOf(c: AdoCamp): AdBidRun {
    const r = c.reach, days = Object.keys(c.days ?? {}).map(Number), first = Math.min(this.h.today(), ...days, ...(c.c ? [c.c.start] : [])) * 86_400;
    return { id: c.id, goal: c.c?.goal ?? "visits", ask: { bid: c.c?.bid ?? null, often: c.c?.often ?? null }, total: this.whole(c), live: Object.keys(r.p).filter((k) => r.p[k]!.state !== "failed" && r.p[k]!.state !== "stopped" && !r.off.has(k)), results: c.results, at: Object.fromEntries(Object.keys(r.p).map((k): [string, [number, number]] => [k, c.at?.[k] ?? [first, 0]])), wait: c.wait ?? null, who: (p) => this.asWho((c.c?.groups[Number(p.split(".")[1] ?? 1) - 1] ?? c.c?.groups[0])?.who ?? { countries: [this.h.home()] }) };
  }
  /** A change that starts the learning again: it waits with the others, or it is there now and the learning begins anew. */
  private steady(c: AdoCamp, may: boolean): void {
    const r = this.runOf(c), at = may ? this.bidP.when(r) : 0, now = Math.floor(Date.now() / 1000);
    if (at > now) { c.wait = { ...c.wait, at: c.wait?.at ?? at, only: false }; this.h.log("adsteady.waits", { campaign: c.id }); } else this.anew(c, c.wait?.budget);
  }
  private anew(c: AdoCamp, budget?: number): void {
    const now = Math.floor(Date.now() / 1000); c.at = Object.fromEntries(Object.keys(c.reach.p).map((k): [string, [number, number]] => [k, [now, c.results[k] ?? 0]])); c.wait = budget === undefined ? null : c.wait ?? null;
  }
  /** What has waited long enough, or what the person wants now. */
  private goes(c: AdoCamp): void { const n = c.wait?.budget; c.wait = null; if (n !== undefined && this.rebudget(c, n)) return; this.anew(c); this.h.log("adsteady.sent", { campaign: c.id }); }
  private resize(c: AdoCamp, n: number): string {
    const was = this.whole(c), at = n * 100 > was * (100 + AD_LEARN.budget_pct) ? this.bidP.when(this.runOf(c)) : 0; if (c.wait) { if (c.wait.budget !== undefined && c.wait.only) c.wait = null; else delete c.wait.budget; } if (n === was) return "";
    if (at > Math.floor(Date.now() / 1000)) { c.wait = { at: c.wait?.at ?? at, budget: n, only: !c.wait }; this.h.log("adsteady.waits", { campaign: c.id }); return ""; } return this.rebudget(c, n);
  }
  private bidTo(c: AdoCamp, yes: boolean, t: AdoLook["t"], money: (n: number) => string): void {
    const r = this.runOf(c), s = this.bidP.take(r), bad = this.bidP.wrong(t, money, s, r.total, "adoRun"); if (bad.length) { this.wrong = bad; return; }
    const { bid, often } = this.bidP.ask(s), a: AdAsk = { bid: bid ?? null, often: often ?? null }; if (JSON.stringify([a.bid ?? null, a.often ?? null]) === JSON.stringify([r.ask.bid ?? null, r.ask.often ?? null])) return;
    const stops = this.bidP.stops(r, a); if (stops.length && !yes) { this.bidP.sure = true; return; }
    const at = this.bidP.waits(r, a); c.c = { ...c.c!, bid: a.bid ?? null, often: a.often ?? null }; for (const k of stops) c.reach.drop(k); this.bidP.edit = null; this.bidP.sure = false;
    if (stops.length === r.live.length && !c.why.includes("no_area")) { c.why.push("no_area"); c.reach.rest(true); } this.steady(c, at > 0); this.turn(c); this.control.keep("me", "bid", c.id, 0, 1); this.msg = { level: "success", text: t("adp_ok_kept") };
  }
  /** What this platform cannot keep to, with the lists it does not have (services/ad_lists.py turned): without its list the ad would reach others. */
  private shut(p: string, who: object, goal: string): [string, string][] {
    const w = this.asWho(who), no: [string, string][] = adMisses(p, w, goal); if (no.length) return no;
    const k = w["knows"] as { how: string[] } | undefined; if (k && k.how.every((x) => x === "website") && !this.siteP.tags.includes(p)) return [["knows", "tag"]];
    for (const [f, c] of [["lists", "lists"], ["lists_out", "left_out"], ["similar", "similar"]] as const) { const v = (w[f] as string[] | undefined) ?? []; if (v.length && !v.some((i) => this.lists.find((l) => l.id === i)?.platform === p)) return [[c, "list"]]; } return [];
  }
  /** The parts of a running ad that were made from this audience (services/ad_audiences.py). */
  private made_from(c: AdoCamp, id: string): string[] { return this.is(c) === "off" || c.reach.stopping ? [] : Object.keys(c.by).filter((k) => c.ticks?.[Number(k.split(".")[1] ?? 1) - 1]?.aud === id && !["stopped", "failed"].includes(c.reach.p[k]!.state) && !c.reach.off.has(k)); }
  private touches(id: string, seen: AdSeen): AdTouch[] { const w = adSeenWho(seen); return this.camps.flatMap((c) => { const ks = this.made_from(c, id); return ks.length ? [{ id: c.id, name: c.name, stops: [...new Set(ks.map(adPlatformOf))].filter((p) => this.shut(p, this.whole_(w, c.c ?? {}), c.c?.goal ?? "visits").length) }] : []; }); }
  private audienceTo(id: string, seen: AdSeen): void {
    const who = adSeenWho(seen);
    for (const x of this.touches(id, seen)) {
      const c = this.camps.find((y) => y.id === x.id)!, old = c.c?.groups[c.ticks?.findIndex((g) => g.aud === id) ?? 0]?.who; this.steady(c, !old || !adLeaves(old as unknown as Record<string, unknown>, who as unknown as Record<string, unknown>)); for (const k of this.made_from(c, id)) if (x.stops.includes(adPlatformOf(k))) c.reach.drop(k);
      c.ticks!.forEach((g, n) => { if (g.aud !== id) return; g.spots = seen.spots.map((p) => ({ ...p })); g.crowd = structuredClone(seen.crowd); if (c.c?.groups[n]) c.c.groups[n] = { ...c.c.groups[n]!, who }; }); if (Object.keys(c.by).every((k) => c.reach.off.has(k) || ["stopped", "failed"].includes(c.reach.p[k]!.state)) && !c.why.includes("no_area")) c.why.push("no_area"); this.turn(c);
    }
  }
  // ---- drafts kept on this device
  drafts(): AdoDraft[] { return this.kept().filter((d) => (d.of ?? "") === this.id); }
  private kept(): AdoDraft[] { try { const x: unknown = JSON.parse(keptValue(ADO_DRAFTS) ?? "[]"); return Array.isArray(x) ? (x as AdoDraft[]).filter((d) => Number.isInteger(d?.id)) : []; } catch { return []; } }
  /** The sets of places kept under a name, on this device and for this business only (BTN-4); too many bytes keep the newest. */
  private setsOf(): Record<string, AdButtonSet[]> { try { const x: unknown = JSON.parse(keptValue(ADO_PLACES) ?? "{}"); return x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, AdButtonSet[]>) : {}; } catch { return {}; } }
  private setsRead(): void { const sets = this.setsOf()[this.id]; if (Array.isArray(sets)) this.button.sets = sets.filter((s) => typeof s?.name === "string" && Array.isArray(s.off)).slice(-AD_AREAS.sets); }
  private setsKeep(sets: readonly AdButtonSet[]): void { const all = this.setsOf(), room = storageItemFor("local_storage", ADO_PLACES)?.max_bytes ?? 0, mine = sets.map((s) => ({ ...s, name: draftSafe(s.name) })), text = (): string => JSON.stringify({ ...all, [this.id]: mine }); while (mine.length && new TextEncoder().encode(text()).length > room) mine.shift(); keepValue(ADO_PLACES, text()); }
  /** Days off, the product list and what the ads stay away from (improvements 94, 130, 149). */
  readonly getready: AdReadyPage = new AdReadyPage({ today: () => this.h.today(), days: () => mcHolidays(this.h.home()), goods: () => (this.h.products?.() ?? []).map((g) => ({ id: g.id, name: g.name, cents: g.cents ?? null, left: g.left, photo: g.photo ?? null })), may: () => { const r = this.clients?.list.find((x) => x.out === this)?.role; return !r || r === "manager"; },
    plan: (s) => { this.page = "list"; this.fresh(false); this.first = adoIso(s.first); this.last = adoIso(s.day); }, changed: (subjects, sites) => this.h.log("ads.avoid", { subjects, sites }), mine: () => this.accounts.map((p) => ({ id: p, name: this.name_(p) })) });
  /** Orders on the business's own website (ADS piece 6). */
  readonly codesP: AdCodesPage = new AdCodesPage({ may: () => this.control.team.find((x) => x.id === "me")?.role !== "reader", log: (a, b) => this.h.log(a, b), name: (k) => this.name_(adPlatformOf(k)) });
  private codesOf(c: AdoCamp): AdCodesRun { return { id: c.id, link: this.h.page?.() ?? "", codes: (c.codes ??= []), advice: c.advice ?? {}, live: this.is(c) !== "off" && !c.reach.stopping }; }
  // ---- what the business brings itself (ts/src/adownview.ts)
  private cur(): string { return businessCurrency(null, this.h.home()); }
  private dec(): number { return glDecimals(this.cur()) ?? 2; }
  private had: string[] = [];
  readonly ownP: AdOwnPage = new AdOwnPage({ may: () => this.mayWith("settings"), practice: () => this.h.practice, today: () => this.h.today(), currency: () => this.cur(), decimals: () => this.dec(), had: () => this.had, log: (a, b) => { this.h.log(a, b); },
    codes: () => Object.fromEntries(this.camps.flatMap((c) => [...Object.keys(c.by).map((k): [string, string] => [`${c.id}.${k}`, `${c.id}.${k}`]), ...(c.codes ?? []).flatMap((r): [string, string][] => [[`${c.id}.print~${r.n}`, `${c.id}.print~${r.n}`], [r.name, `${c.id}.print~${r.n}`]])])),
    sold: (rows) => { for (const s of rows) { const [id, k = ""] = s.code.split("."), c = this.camps.find((x) => x.id === id), r = c?.truth?.platforms[k], print = k.startsWith("print~") ? (c?.codes ?? []).find((x) => `print~${x.n}` === k) : undefined; this.had.push(s.id); this.came.sale++; if (r) r.counted++; if (print) print.orders++; } } });
  readonly figP: AdFigurePage = new AdFigurePage((a, b) => { this.h.log(a, b); });
  readonly siteP: AdSitePage = new AdSitePage({ platforms: () => this.accounts.filter((p) => !(AD_FORMATS.website.no_tag as readonly string[]).includes(p)), currency: () => businessCurrency(null, this.h.home()), name: (k) => this.name_(k), may: () => { const r = this.clients?.list.find((x) => x.out === this)?.role; return !r || r === "manager"; }, online: () => this.h.online(), practice: () => this.h.practice, log: (a, b) => this.h.log(a, b) });
  private store(mine: AdoDraft[]): boolean { const d = [...mine.map((x) => ({ ...x, of: this.id })), ...this.kept().filter((x) => (x.of ?? "") !== this.id)], v = d.length ? JSON.stringify(d) : null, room = storageItemFor("local_storage", ADO_DRAFTS)?.max_bytes ?? 0; if (v !== null && new TextEncoder().encode(v).length > room) return false; keepValue(ADO_DRAFTS, v); return true; }
  private keep(): boolean {
    const all = this.drafts().filter((x) => x.id !== this.from_), id = this.from_ || Math.max(0, ...all.map((x) => x.id)) + 1; this.groups[this.at] = this.held();
    const ok = this.store([{ id, bid: { ...this.bid }, extras: structuredClone(this.extraP.f), lead: structuredClone(this.leadP.f), line: draftSafe(this.line), own: structuredClone(this.restP.f), about: this.about, quick: this.quick, name: draftSafe(this.name), text: draftSafe(this.text), head: draftSafe(this.head), goal: this.goal, total: this.total, first: this.first, last: this.last, long: this.long, loss: this.loss, files: Boolean(this.studio.media()?.files.length), groups: this.groups, test: this.test, other: draftSafe(this.other), tdays: this.tdays, label: draftSafe(this.label), most: this.most, heads: draftSafe(this.heads), texts: draftSafe(this.texts), pace: this.pace, busy: this.busy, waves: this.wave ? this.waves : null, much: this.button.much, tops: this.button.tops }, ...all]); if (ok) this.from_ = id; return ok;
  }
  private goOn(id: number, t: AdoLook["t"]): void {
    const d = this.drafts().find((x) => x.id === id); if (!d) return; this.fresh(d.quick); this.from_ = id;
    Object.assign(this, { name: d.name, text: d.text, head: d.head, goal: d.goal, total: d.total, long: d.long, loss: d.loss, label: d.label ?? "", most: d.most ?? "", heads: d.heads ?? "", texts: d.texts ?? "", pace: Boolean(d.pace), busy: d.busy ?? [], wave: Boolean(d.waves), waves: d.waves ?? [], test: Boolean(d.test), other: d.other ?? "", tdays: d.tdays ?? "14", groups: d.groups.map((g) => ({ ...g, spots: Array.isArray(g.spots) ? g.spots : [adLand(this.h.home())], aud: g.aud ?? "", crowd: { ...adNobody(), ...g.crowd }, chosen: g.chosen.filter((k) => this.places().includes(k)) })) });
    this.about = d.about ?? ""; this.bid = { ...adBidNone(), ...d.bid }; this.extraP.f = { ...adExtrasNone(), ...structuredClone(d.extras ?? {}) }; this.leadP.f = { ...adLeadNone(), ...structuredClone(d.lead ?? {}) }; this.line = d.line ?? ""; this.restP.f = { ...adOwnNone(), ...structuredClone(d.own ?? {}) }; if (adoDay(d.first) >= this.h.today()) { this.first = d.first; this.last = d.last; } else this.busy = this.busy.filter(([a]) => a >= this.h.today());                                  // days that are over start again today
    this.turnTo(0, false); this.button.much = { ...d.much }; this.button.tops = { ...d.tops }; if (d.files) this.msg = { level: "info", text: t("adp_d_photo") };
  }
  private held(): AdoGroup { return { ...this.button.held(), list: this.list, chosen: [...this.chosen], spots: this.spots.map((p) => ({ ...p })), aud: this.aud, crowd: structuredClone(this.crowd), adults: this.adults, timed: this.timed, days: [...this.days], from: this.from, to: this.to, share: this.share, also: this.also.map(([d, a, b]) => [[...d], a, b]) }; }
  /** Puts away the group on the screen and shows another. */
  private turnTo(n: number, away = true): void { if (away) this.groups[this.at] = this.held(); const g = this.groups[n]!; const { side, off, ...rest } = g; Object.assign(this, { list: "", also: [], ...rest, chosen: [...g.chosen], spots: g.spots.map((p) => ({ ...p })), crowd: structuredClone(g.crowd), days: [...g.days] }); this.button.take({ side, off }); this.at = n; }
  /** What the form says now, as one campaign with its groups. */
  /** Who sees a group's ad, by the fields of the register of choices. half: while a distance is still being typed, a middle one stands for it. */
  private seenBy(g: AdoGroup, half = false): AdCampaign["groups"][number]["who"] {
    return adSeenWho(half ? { ...g, spots: g.spots.map((p) => (p.kind === "pin" && !p.km ? { ...p, km: AD_PLACE_NEAR } : p)) } : g);
  }
  private asked: AdoGroup | null = null;
  /** The platforms that cannot keep to who was chosen; in a running ad, to what it was sent with. */
  private cannot(): string[] {
    const c = this.form ? null : this.camps.find((x) => x.id === this.open), goal = c ? c.c?.goal ?? "visits" : this.quick ? "visits" : this.goal;
    const whos = c ? (c.c?.groups ?? []).map((g) => g.who) : [this.quick ? { countries: this.lands() } : this.seenBy(this.asked ?? this.held(), true)], a: AdAsk = c ? c.c ?? {} : this.quick ? this.fairP.ask() : this.asks();
    const b = this.form && this.test && !this.quick && this.testBy ? this.whereP.kept.find((x) => x.id === this.otherAud) : undefined, two = b ? this.whole_(adSeenWho(b.seen), a) : null;      // a fair test of two audiences runs only where both can be kept to
    return whos.length ? adPlatforms().map((p) => p.id).filter((p) => whos.every((w) => this.shut(p, this.whole_(w, a), goal).length) || (two && this.shut(p, two, goal).length > 0)) : [];
  }
  private made(): AdCampaign {
    const d = this.h.today(), ready = this.places().flatMap((k) => this.fit(k).ready), total = this.cents(this.total);
    if (!this.quick) this.groups[this.at] = this.held();
    const fed = (g: AdoGroup): string[] => { this.button.take(g); this.asked = g; const out = Object.entries(this.button.sent()).flatMap(([k, x]) => (k === "lynkomni" ? this.fit(k).ready.slice(0, 1) : x.formats)); this.asked = null; return out; }, mine = this.button.held();
    const groups = this.quick ? [{ formats: fed({ ...this.held(), ...mine }), weight: 1, hours: [] as AdHours, who: { countries: this.lands() } }] : this.groups.map((g) => ({
      formats: g.list ? ready.filter((f) => this.lists.find((l) => l.id === g.list)?.platform === adFormatRow(f).platform) : fed(g), weight: this.groups.length === 1 ? 1 : /^[1-9]\d?$|^100$/.test(g.share.trim()) ? Number(g.share) : 0,
      hours: (g.timed ? [[g.days, g.from, g.to] as const, ...(g.also ?? [])].map(([d, a, b]) => [[...d].sort(), adoMinute(a), adoMinute(b)]) : []) as unknown as AdHours,
      who: this.seenBy(g) }));
    this.button.take(mine); const start = this.quick ? d : adoDay(this.first), end = this.quick ? d + (/^\d+$/.test(this.long.trim()) ? Number(this.long) : 0) - 1 : adoDay(this.last);
    return { name: this.quick ? [...this.text.trim()].slice(0, 40).join("") : this.name, goal: this.quick ? "visits" : this.goal, ...this.fairP.ask(), ...(this.quick ? {} : this.bidP.ask(this.bid)), total, start, end, groups };
  }

  /** Beside the label of an ad with a picture or video made with AI. */
  private madeWith(L: AdoLook): string { return this.studio.media()?.files.some((f) => f.ai) ? ` · ${L.esc(L.t("adp_ai"))}` : ""; }
  private filesOf(x: AdStudio): AdBrief["files"] { return (x.media()?.files ?? []).map((f) => ({ w: f.w, h: f.h, ...(f.ms ? { ms: f.ms } : {}), ...(f.ai ? { ai: true } : {}) })); }
  brief(): AdBrief { const m = this.studio.media(), one = (v: string): string[] => (v.trim() ? [v.trim()] : []); return { files: this.filesOf(this.studio), ...(this.extraP.post() ? { post: true } : {}), words: { text: one(this.text), headline: one(this.head || this.text), description: one(this.line || this.text), long_headline: one(this.text), name: one(this.name), subject: one(this.head) }, products: m?.format === "collection" ? m.products : [] }; }
  /** The other headlines and texts, one on each line, at most four beside the first. */
  private more(): Record<string, string[]> { const l = (s: string): string[] => [...new Set(s.split("\n").map((x) => x.trim()).filter(Boolean))].slice(0, ADO_MORE); return { headline: l(this.heads), text: l(this.texts) }; }
  // ---- days and ceilings (services/ad_outside.py advance)
  private whole(c: AdoCamp): number { return c.whole ?? c.reach.goal ?? c.reach.total; }
  private holds(): Record<string, AdHold> {
    const today = this.h.today(); return Object.fromEntries(this.camps.map((c): [string, AdHold] => {
      const r = c.reach, most = r.total, now = r.goal ?? most, whole = this.whole(c), d = Object.keys(c.days ?? {}).map(Number).sort((a, b) => a - b), opened: Record<string, number> = { [d[0] ?? today]: 0 };
      d.slice(1).forEach((x, i) => { opened[x] = Object.values(c.days![String(d[i]!)]!).reduce((s, v) => s + v[0], 0); });
      return [c.id, { plan: c.pace && c.c ? adReleased(whole, c.c.start, c.c.end, c.busy ?? [], today, AD_LEAST * Object.keys(c.by).length) : whole, now, most, spent: this.spent(c), base: { day: adBase(opened, adFirstOf("day", today)), month: adBase(opened, adFirstOf("month", today)) }, open: !r.stopping && Object.values(r.p).some((x) => x.state !== "stopped" && x.state !== "failed") }];
    }));
  }
  private fill(): void { const rows = this.holds(); for (const [i, n] of Object.entries(adGrant(rows, this.control.most))) if (n !== rows[i]!.now) { const c = this.camps.find((x) => x.id === i)!; if (c.whole === undefined) c.whole = rows[i]!.now; if (!c.reach.resize(n)) this.turn(c); } }
  private rebudget(c: AdoCamp, n: number): string {
    if (n < this.spent(c)) return "spent"; const now = c.reach.goal ?? c.reach.total, held = c.pace || this.control.most.day !== null || this.control.most.month !== null;
    if (n < now || !held) { const r = c.reach.resize(n); if (r) return r; } c.whole = n; this.fill(); this.turn(c); return "";
  }
  /** What of these parts would need more money paid ahead than there is, when nothing outside can take it. */
  private beyond(all: Record<string, number>): number { const own = Object.entries(all).filter(([k]) => adPlatformOf(k) === "lynkomni").reduce((s, [, n]) => s + n, 0); return own && own === Object.values(all).reduce((s, n) => s + n, 0) ? Math.max(0, own - this.paidFree()) : 0; }
  /** The same parts, with LynkOmni's never above what is paid ahead: the rest goes to the platforms outside. */
  private within(all: Record<string, number>): Record<string, number> {
    const own = Object.fromEntries(Object.entries(all).filter(([k]) => adPlatformOf(k) === "lynkomni")), sum = Object.values(own).reduce((s, n) => s + n, 0), free = this.paidFree(), rest = Object.fromEntries(Object.entries(all).filter(([k]) => adPlatformOf(k) !== "lynkomni")); if (sum <= free || !Object.keys(rest).length) return all;
    const less = adSplit(free, own), more = adSplit(sum - free, rest); return Object.fromEntries(Object.entries(all).map(([k, n]): [string, number] => [k, k in own ? less[k]! : n + more[k]!]).filter(([, n]) => n > 0));
  }
  // ---- country by country
  /** What this business's ads that run may spend in each country; one for several countries counts in full for each. */
  private landMoney(): Record<string, number> { const out: Record<string, number> = {}; for (const c of this.camps) if (this.is(c) !== "off") for (const k of new Set((c.c?.groups ?? []).flatMap((g) => g.who.countries ?? []))) out[k] = (out[k] ?? 0) + this.whole(c); return out; }
  private wavesNow(): AdWave[] { return [{ countries: this.lands(), after: 0, weight: 1 }, ...this.waves.map((w) => ({ countries: [w.where], after: w.after, weight: 1 }))]; }
  private freeLand(): string[] { return this.h.countries().filter((c) => !this.lands().includes(c) && !this.waves.some((w) => w.where === c)); }
  private went(l: AdoLaunch): AdWent { const c = this.camps.find((x) => x.id === l.camps[l.camps.length - 1])!; return adWent({ spent: this.spent(c), results: Object.values(c.results).reduce((s, n) => s + n, 0), states: Object.values(c.reach.p).map((x) => x.state), stopped: c.reach.stopping || c.why.includes("security") }, l.most); }
  /** "" when it started; else why not: the plan's number of running adverts, or no room under the business's own limit for a day or a month. */
  private openWave(l: AdoLaunch): "" | "adp_e_room" | "adp_wd_room" {
    const n = l.camps.length, max = adPlanLimit(this.h.plan, "running"); if (max >= 0 && this.camps.filter((y) => this.is(y) !== "off").length + 1 > max) return "adp_e_room";
    const c = l.make(n, Math.max(this.h.today(), l.start + l.waves[n]!.after)), plan = c.reach.total, rows = Object.fromEntries(Object.entries(this.holds()).map(([i, x]) => [i, { ...x, plan: x.now }]));
    if (adGrant({ ...rows, new: { plan, now: 0, most: 0, spent: 0, base: { day: 0, month: 0 }, open: true } }, this.control.most)["new"]! < plan) return "adp_wd_room";
    l.camps.push(c.id); l.why = ""; this.camps.unshift(c); this.h.log("adworld.wave", { launch: l.id, wave: n + 1 }); this.turn(c); return "";
  }
  /** The countries whose day has come; one after a country that went wrong waits for a person. */
  private roll(): void {
    const d = this.h.today(); for (const l of this.launches) {
      const n = l.camps.length; if (l.off || l.why || n >= l.waves.length || d > l.end || d < l.start + l.waves[n]!.after) continue;
      const [step, why] = adStep(l.waves, n, l.start, d, this.went(l), false); if (step === "open") l.why = this.openWave(l); else if (step === "held" && why) l.why = ADW_WHY[why];
    }
  }
  private runs_(): AdRun[] { const d = this.h.today(); return this.camps.filter((c) => c.c && this.is(c) !== "off").map((c) => ({ id: c.id, start: c.c!.start, end: c.c!.end, of: this.tests.find((x) => x.arms.includes(c.id))?.id ?? "", total: this.whole(c), busy: c.busy ?? [], groups: Object.keys(c.by).map((k) => { const g = c.c!.groups[Number(k.split(".")[1] ?? 1) - 1]!; return { places: [adPlatformOf(k)], countries: g.who.countries, near: adOnePlace(g.who), hours: g.hours }; }) })).filter((r) => r.end >= d); }
  /** For one platform: the formats that are ready, and what would open more of them. */
  fit(k: string, b: AdBrief = this.brief()): { ready: string[]; more: string[] } {
    const ready: string[] = [], good = new Set<string>(), more = new Map<string, Set<string>>();
    for (const x of adFormatRows()) {
      if (x.platform !== k || (k === "lynkomni" && !AD_OWN.includes(x.id)) || adFormatStatus(x.id, this.h.plan, [k], [k], [], this.priced(true), this.priced(false)) !== "open") continue;
      const miss = adFormatMisses(x.id, b); if (!miss.length) { ready.push(x.id); good.add(x.family); continue; }
      const has = (f: (m: [string, string, number]) => boolean): boolean => miss.some(f);
      if (has(([p]) => p === "post")) continue;                                                // it shows a post that is there already: offered under "Add to this ad"
      const need = has(([p]) => p === "products") ? "adp_products" : has(([, c]) => c === "video" || c === "short") ? "adp_video" : has(([p, c]) => p === "files" && c === "few") ? "adp_cards" : has(([p, c]) => p.startsWith("file") && (c === "none" || c === "small")) ? "adp_photo" : has(([p]) => p === "headline") ? "adp_o_head" : "adp_words";
      if (!more.has(x.family)) more.set(x.family, new Set()); more.get(x.family)!.add(need);
    }
    return { ready, more: ["adp_words", "adp_o_head", "adp_photo", "adp_video", "adp_cards", "adp_products"].filter((n) => [...more].some(([f, v]) => !good.has(f) && v.has(n))) };
  }
  private join(k: string): void { if (k && !this.accounts.includes(k) && adMayJoin(this.h.plan, this.accounts)) { this.accounts.push(k); this.chosen.push(k); this.h.log("adplatform.connected", { platform: k }); } }

  // ---- drawing
  private name_(k: string): string { const x = adPlatforms().find((y) => y.id === adPlatformOf(k)), w = `adp_pf_${x?.id ?? ""}`, s = this.look?.t(w); return s && s !== w ? s : x?.name ?? k; }
  private btn(L: AdoLook, act: string, word: string, main = false): string { return `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${L.esc(act)}">${L.esc(L.t(word))}</button>`; }
  html(L: AdoLook): string {
    const c = this.camps.find((x) => x.id === this.open); this.look = L; for (const x of [this.studio, this.studioB, this.changeP.studio]) { x.decimals = this.dec(); x.own = (k, b) => this.ownP.file(k === "sales" ? "sales" : "goods", b); }
    return `${this.wrong.length ? summaryHtml(L.t, this.wrong) : this.msg ? noticeHtml(L.t, this.msg) : ""}${this.form ? this.formHtml(L) : c ? this.one(L, c) : this.page === "results" ? this.results(L) : this.page === "bring" ? this.bringHtml(L) : this.page === "own" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${this.ownP.html(L)}` : this.page === "wall" ? this.moreP.wallHtml(L) : this.page === "book" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${this.restP.bookHtml(L, "")}` : this.page === "share" || this.page === "lift" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${this.h.practice ? `<p class="sv-note sv-sample">${L.esc(L.t("adp_o_practice"))}</p>` : ""}${this.page === "share" ? this.together.shareHtml(L, this.camps.filter((x) => this.is(x) !== "off")) : this.together.liftHtml(L)}` : this.page === "calendar" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${adCalendarHtml(L, this.runs_(), Object.fromEntries(this.camps.map((x) => [x.id, x.name])), (k) => this.name_(k), this.h.today() + this.cal * 7 * AD_WEEKS, this.h.today(), this.eventDays())}${this.betterP.bookedHtml(L, this.h.today() + this.cal * 7 * AD_WEEKS, this.h.today() + (this.cal + 1) * 7 * AD_WEEKS - 1)}` : this.page === "control" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${this.control.html(L)}${this.restP.teamHtml(L, this.h.keyboard?.() ?? false)}` : this.page === "finder" || this.page === "known" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${this.page === "finder" ? this.findHtml(L) : this.knowHtml(L)}` : this.page === "ready" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${this.getready.html(L, (x, how) => noticeHtml(L.t, { level: "error", text: x, how: how ?? L.t("adp_rd_site_x") }))}` : this.page === "website" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${this.h.practice ? `<p class="sv-note sv-sample">${L.esc(L.t("adp_o_practice"))}</p>` : ""}${this.siteP.html(L, (x) => noticeHtml(L.t, { level: "error", text: x, how: L.t("adp_rd_site_x") }))}` : this.page === "creators" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${this.h.practice ? `<p class="sv-note sv-sample">${L.esc(L.t("adp_o_practice"))}</p>` : ""}${this.creators.html(L)}` : this.page === "letters" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${this.h.practice ? `<p class="sv-note sv-sample">${L.esc(L.t("adp_o_practice"))}</p>` : ""}${this.letters.html(L)}` : this.page === "inbox" ? `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p>${this.h.practice ? `<p class="sv-note sv-sample">${L.esc(L.t("adp_o_practice"))}</p>` : ""}${this.inbox.html(L)}` : this.listHtml(L)}`;
  }
  private results(L: AdoLook): string {
    const orders: Record<string, [number, number]> = {}; for (const c of this.camps) for (const [k, r] of Object.entries(c.truth?.platforms ?? {})) { const o = (orders[adPlatformOf(k)] ??= [0, 0]); o[0] += r.counted; o[1] += r.claimed; }
    const looks = this.camps.map((c) => ({ id: c.id, days: c.looks ?? (Object.fromEntries(Object.entries(c.days ?? {}).map(([d, v]) => [d, Object.fromEntries(Object.keys(v).map((k) => [k, [null, null]]))])) as AdLookDays) })), r = adResultsHtml(L, { figs: this.changeP.figs, own: this.figP.list, looks, figsHtml: `${this.changeP.figsHtml(L)}${this.mayWith("settings") ? this.figP.html(L) : ""}`, runs: this.camps.map((c) => ({ id: c.id, days: c.days ?? {} })), names: Object.fromEntries(this.camps.map((c) => [c.id, c.name])), today: this.h.today(), span: this.span, orders, platform: (k) => this.name_(k), money: this.money, spent: Object.fromEntries(this.camps.map((c) => [c.id, this.spent(c)])), path: Object.assign({}, ...this.camps.map((c) => c.path ?? {})) as Record<string, AdPathRow>, extra: `${adKindsHtml(L, this.came)}${adCreditHtml(L, this.credit, this.sales, (k) => this.camps.find((c) => c.id === k)?.name ?? k)}${adMixHtml(L, this.weeks.spent, this.weeks.sold, (k) => this.name_(k))}${this.detailP.countedHtml(L, this.camps.map((c) => this.detailOf(c)), this.h.today() - this.span + 1, this.h.today())}${this.moreP.resultsHtml(L)}${this.lessonsHtml(L)}${this.linksHtml(L)}${this.mayWith("budget") ? this.changeP.mailHtml(L) : ""}` }); this.doc = r.doc;
    return `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p><h2>${L.esc(L.t("adp_o_results"))}</h2>${this.h.practice ? `<p class="sv-note sv-sample">${L.esc(L.t("adp_o_practice"))}</p>` : ""}${r.html}`;
  }
  /** The ad as this place would draw it: a line on a receipt, a wide picture on a screen, a card elsewhere; an outside platform in the shape of its format. */
  private lookHtml(a: AdArea): string {
    const L = this.look; if (!L) return ""; const m = this.studio.media(), words = this.text.trim() || L.t("adp_x_bread"), sent = this.button.sent()[a.platform], f = sent?.formats[0], shapes = f ? adFormatRow(f).shapes : [], shape: AdShape = a.stream === "receipts" ? "square" : a.stream === "screens" ? "wide" : a.side === "in" ? "square" : (["square", "card", "wide", "tall"] as const).find((s) => shapes.includes(s)) ?? "square";
    const pic = a.stream === "receipts" || (f && !shapes.length) ? "" : adMediaHtml(L, m, shape, this.h.products?.() ?? [], a.side === "out"), head = this.head.trim();
    return a.stream === "receipts" ? `<p class="ad-text ad-on-paper"><span class="ad-label">${L.esc(L.t("adp_sponsored"))}</span> <span dir="auto" data-names="off">${L.esc(words)}</span></p>` : `<aside class="ad-slot"><span class="ad-label">${L.esc(L.t("adp_sponsored"))}${this.madeWith(L)}</span>${a.side === "out" && head ? `<p dir="auto" data-names="off"><strong>${L.esc(head)}</strong></p>` : ""}${pic}<p class="ad-text" dir="auto" data-names="off">${L.esc(words)}</p></aside>`;
  }
  private sidesHtml(L: AdoLook): string {
    const n = this.quick ? (/^\d+$/.test(this.long.trim()) ? Number(this.long) : 1) : adoDay(this.last) - adoDay(this.first) + 1; if (this.h.online()) this.seenAt = Date.now();
    return `${this.button.sidesHtml(L, Math.max(0, this.cents(this.total)), Math.max(1, n), AD_LEAST)}${this.h.online() || !this.seenAt ? "" : `<p class="sv-note">${L.esc(L.t("adp_b_asof", { n: new Intl.DateTimeFormat(L.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(this.seenAt)) }))}</p>`}`;
  }
  /** The one button. An advert with several groups has several choices, so there it only sends. */
  private sendBtn(L: AdoLook): string { return `<button type="button" id="adoSend" class="${L.btn.primary}" data-act="adp:o_send">${L.esc(!this.quick && this.groups.length > 1 ? L.t("adp_send") : this.button.goWord(L))}</button>`; }
  private whereHtml(L: AdoLook): string { return `<h3>${L.esc(L.t("adp_where"))}</h3><div id="adoSides" aria-live="polite">${this.sidesHtml(L)}</div>${this.bookedHtml(L)}<p class="sv-btns"><button type="button" class="${L.btn.secondary}" aria-expanded="${this.looks}" data-act="adp:o_looks">${L.esc(L.t("adp_br_looks"))}</button></p>${this.allHtml(L)}<div id="adoAreas">${this.button.html(L)}</div>`; }
  // ---- areas of a running advert (services/ad_button.py tick)
  /** The person's change of ticks, or its Undo: what an area lets go moves to the others once its platform has said so. */
  private areasTo(c: AdoCamp, off: string[]): boolean {
    const a = c.areas!, r = c.reach, now = this.runs1.sent(a.side, off); if (!Object.keys(now).length) return false;
    const now_ = Math.floor(Date.now() / 60_000), was = new Set(a.sent["lynkomni"]?.places), is = new Set(now["lynkomni"]?.places); a.gone = { ...a.gone }; for (const p of is) delete a.gone[p]; for (const p of was) if (!is.has(p)) a.gone[p] = now_ + AD_AREAS.lent.minutes;      // nothing is lent after the untick
    a.off = off; for (const [k, x] of Object.entries(r.p)) if (!now[k] && !r.off.has(k) && x.state !== "failed" && x.state !== "stopped") { a.had[k] = Math.max(0, (r.kept?.[k] ?? x.want) - x.spent); r.drop(k); }
    a.later = a.later.filter((k) => now[k]);
    for (const [k, x] of Object.entries(now)) {
      if (r.off.has(k)) { r.add(k, k === "lynkomni" ? Math.min(a.had[k] ?? 0, this.paidFree(c.id)) : a.had[k] ?? 0); delete a.had[k]; } else if (!r.p[k] && !a.later.includes(k)) a.later.push(k);
      if (x.formats.length) c.by[k] = x.formats;
    }
    a.sent = now; this.turn(c); return true;
  }
  /** The next area waiting for its turn, once every one that runs has brought enough results. */
  private spread(c: AdoCamp): void {
    const a = c.areas, r = c.reach; if (!a?.later.length || r.stopping || r.kept || !Object.keys(r.p).every((k) => r.off.has(k) || (c.results[k] ?? 0) >= AD_FORMATS.reach.judge_results)) return;
    const k = a.later[0]!, n = adNewcomer(this.whole(c) - this.spent(c), AD_LEAST); if (!n || (k === "lynkomni" && this.paidFree(c.id) < n)) return; r.add(k, n); a.later.shift(); c.by[k] = a.sent[k]!.formats.length ? a.sent[k]!.formats : AD_OWN.slice(0, 1); this.turn(c);
  }
  private areasHtml(L: AdoLook, c: AdoCamp): string {
    const a = c.areas, r = c.reach; if (!a || r.stopping) return ""; this.runs1.take(a); this.spread(c);
    const at = new Map(this.runs1.areas.map((x) => [x.id, x])), say = (id: string): string => { const x = at.get(id)!, p = r.p[x.platform], on = a.sent[x.platform] && !a.sent[x.platform]!.without.includes(id); return L.t(!on ? (r.off.has(x.platform) && (p?.asked !== null || p.has > 0) ? "adp_b_stopping" : "adp_o_stopped") : !p ? "adp_b_later" : ADO_STATE[p.state]!) + (on && p && c.results[x.platform] !== undefined && this.runs1.areas.filter((y) => y.platform === x.platform && !a.sent[x.platform]!.without.includes(y.id)).length === 1 ? ` · ${L.t("adp_o_results")}: ${new Intl.NumberFormat(L.locale).format(c.results[x.platform]!)}` : ""); };
    const held = (id: string): string => { const n = a.gone?.[id]; return n !== undefined && n * 60_000 > Date.now() && ["till", "receipts", "screens"].includes(at.get(id)!.stream) ? ` · ${L.t("adp_b_until", { n: new Intl.DateTimeFormat(L.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(n * 60_000)) })}` : ""; };
    return `<h3>${L.esc(L.t("adp_where"))}</h3>${this.runs1.listHtml(L, (id) => say(id) + held(id))}${a.past.length ? `<p class="sv-btns">${this.btn(L, "o_b_undo", "adp_c_undo")}</p>` : ""}`;
  }
  /** What this money could bring, from this business's own last days only, or the plain word that they say too little. */
  private guessHtml(L: AdoLook): string {
    const { t, esc } = L, c = this.made(), num = (n: number): string => new Intl.NumberFormat(L.locale).format(n); if (c.total < AD_LEAST || !c.groups.some((g) => g.formats.length)) return "";
    const g = adGuess(adKnown(this.runs(), this.h.today()), adShares(c.total, c.groups.map((x) => ({ ...x, weight: Math.max(1, x.weight) }))), Math.max(0, c.end - c.start + 1)), line = (s: string): string => `<p class="sv-note">${esc(s)}</p>`;
    return g ? `${line(`${L.money(c.total)}. ${t("adp_h_guess", { n: num(g.likely), a: num(g.low), b: num(g.high) })}`)}${g.beyond ? line(t("adp_h_beyond")) : ""}${g.unknown.length ? line(`${g.unknown.map((k) => this.name_(k)).join(", ")}: ${t("adp_h_none")}`) : ""}` : line(t("adp_h_none"));
  }
  private runs(): { id: string; days: AdDays }[] { return this.camps.map((c) => ({ id: c.id, days: c.days ?? {} })); }
  private checkHtml(L: AdoLook, c: AdoCamp): string {
    if (!c.known || !(this.is(c) === "off" || (c.c && c.c.end < this.h.today()) || this.spent(c) >= this.whole(c))) return "";
    const num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), g = adGuessCheck(c.known, Object.fromEntries(Object.entries(c.reach.p).map(([k, x]) => [k, x.spent])), c.results);
    return g ? `<p class="sv-note">${L.esc(L.t("adp_h_check", { n: num(g.likely), a: num(g.low), b: num(g.high), m: num(g.got) }))}</p>` : "";
  }
  private says(x: AdoTest): { verdict: ReturnType<typeof adVerdict>; rows: AdPair[] } {
    const [a, b] = x.arms.map((id) => this.camps.find((c) => c.id === id)!) as [AdoCamp, AdoCamp], p = adPairs(a.days ?? {}, b.days ?? {}, x.first, Math.min(x.last, this.h.today()));
    return { verdict: adVerdict(p, this.h.today() > x.last), rows: Object.values(p) };
  }
  private testsHtml(L: AdoLook): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n); if (!this.tests.length) return "";
    return `<h2>${esc(t("adp_t_two"))}</h2>${this.tests.map((x) => {
      const s = this.says(x), name = (n: number): string => this.camps.find((c) => c.id === x.arms[n]!)!.name, sum = (n: number): number => s.rows.reduce((v, r) => v + r[n]!, 0);
      const say = s.verdict === "running" ? t("adp_t_wait", { n: L.day(x.last) }) : s.verdict === "few" ? t("adp_t_few") : s.verdict === "same" ? t("adp_t_same") : t("adp_t_win", { name: name(s.verdict === "a" ? 0 : 1) });
      return `<section class="ad-test" aria-label="${esc(name(0))}"><p><strong>${esc(say)}</strong></p><ul class="sv-rows">${[0, 1].map((n) => { const c = adEach(sum(2 * n), sum(2 * n + 1)); return `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(name(n))}</span><span class="sv-sub">${esc(L.money(sum(2 * n)))} · ${esc(t("adp_o_results"))}: ${num(sum(2 * n + 1))}${c === null ? "" : ` · ${esc(t("adp_r_each"))}: ${esc(L.money(c))}`}</span></span>${s.verdict === "running" || x.chosen ? "" : `<button type="button" class="${L.btn.secondary}" data-act="adp:o_use:${x.id}.${n}" aria-label="${esc(`${t("adp_t_use")}: ${name(n)}`)}">${esc(t("adp_t_use"))}</button>`}</li>`; }).join("")}</ul></section>`; }).join("")}`;
  }
  private draftsHtml(L: AdoLook): string {
    const { t, esc } = L, d = this.drafts(); if (!d.length) return "";
    return `<h2>${esc(t("adp_drafts"))}</h2><ul class="sv-rows">${d.map((x) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(x.name || x.text || "–")}</span><span class="sv-sub">${esc(L.money(Math.max(0, this.cents(x.total))))}</span></span><button type="button" class="${L.btn.secondary}" data-act="adp:o_go:${esc(String(x.id))}">${esc(t("adp_d_go"))}</button><button type="button" class="${L.btn.secondary}" data-act="adp:o_throw:${esc(String(x.id))}">${esc(t("adp_d_drop"))}</button></li>`).join("")}</ul>`;
  }
  /** An agency's clients: whose adverts are on the screen, and each one's figures beside the others. */
  private clientsHtml(L: AdoLook): string {
    const { t, esc } = L, c = this.clients, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n); if (!c?.list.length) return "";
    const sum = (o: AdOut): string => `${esc(L.money(o.camps.reduce((s, x) => s + o.spent(x), 0)))} · ${esc(t("adp_o_results"))}: ${num(o.camps.reduce((s, x) => s + Object.values(x.results).reduce((a, n) => a + n, 0), 0))}`;
    return `<label class="sv-field" for="adoClient"><span>${esc(t("adp_a_client"))}</span><select id="adoClient" data-in="adp:o_client"><option value="">${esc(t("adp_a_own"))}</option>${c.list.filter((x) => x.role).map((x) => `<option value="${esc(x.id)}"${x.id === c.at ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>${c.at ? "" : `<ul class="sv-rows">${c.list.map((x) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(x.name)}</span><span class="sv-sub">${x.role ? sum(x.out) : esc(t("adp_a_wait"))}</span></span></li>`).join("")}</ul>`}`;
  }
  /** Rows pasted from a spreadsheet: every row checked, the wrong ones named with their reason, the good ones kept as drafts. */
  private bringHtml(L: AdoLook): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), day = adoIso(this.h.today()), good = this.report?.filter((r) => !r.wrong.length).length ?? 0;
    const say: Readonly<Record<string, () => string>> = { known: () => t("adp_e_known"), name: () => t("adp_e_name"), words: () => t("adp_e_words"), platform: () => t("adp_e_platform"), least: () => t("adp_e_least", { n: L.money(AD_LEAST) }), date: () => t("adp_e_date", { n: day }), past: () => t("adp_e_past"), order: () => t("adp_e_order"), longest: () => t("adp_e_longest", { n: 366 }) };
    return `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p><h2>${esc(t("adp_m_title"))}</h2><p class="sv-note" id="adoBringHow">${esc(t("adp_m_hint", { n: day }))}</p>
      <label class="sv-field" for="adoBring"><span>${esc(t("adp_m_title"))}</span><textarea id="adoBring" rows="5" data-in="adp:o_bring" data-draft="adp:o_bring" aria-describedby="adoBringHow" placeholder="${esc(`${t("adp_x_bread")}; ${t("adp_x_bread")}; TikTok; 50; ${day}; ${day}`)}">${esc(this.bring)}</textarea></label><p class="sv-btns">${this.btn(L, "o_check", "adp_m_rows", !good)}</p>
      ${this.report ? `<p><strong>${esc(t("adp_m_ready", { n: num(good) }))}</strong></p>${this.brought ? `<p class="sv-note">${esc(t("adp_mo_brought"))}</p>` : ""}${good ? `<p class="sv-btns">${this.btn(L, "o_takein", "adp_m_keep", true)}</p>` : ""}${this.report.some((r) => r.wrong.length) ? `<ul class="sv-rows">${this.report.filter((r) => r.wrong.length).map((r) => `<li><span class="sv-main"><span class="sv-nm">${esc(t("adp_m_row", { n: num(r.row) }))}${r.name ? ` · <bdi data-names="off">${esc(r.name)}</bdi>` : ""}</span>${r.wrong.map((w) => `<span class="sv-sub">${esc(say[w]!())}</span>`).join("")}</span></li>`).join("")}</ul>` : ""}` : ""}`;
  }
  private takeIn(): boolean {
    const good = (this.report ?? []).filter((r) => !r.wrong.length), all = this.drafts(); let id = Math.max(0, ...all.map((x) => x.id));
    const made = good.map((r): AdoDraft => ({ id: ++id, quick: false, name: draftSafe(r.name), text: draftSafe(r.words), head: draftSafe(r.head ?? ""), goal: "visits", total: (r.total / 100).toFixed(2), first: r.first, last: r.last, long: "7", loss: "", files: false, groups: [{ list: "", chosen: r.places, spots: [adLand(this.h.home())], aud: "", crowd: adNobody(), adults: false, timed: false, days: [0, 1, 2, 3, 4], from: "08:00", to: "18:00", share: "1" }] }));
    if (!this.store([...made, ...all])) return false; this.bring = ""; this.report = null; this.page = "list"; return true;
  }
  /** Which kinds of ads suit what the business wants and has, the best first (improvement 66). */
  private findHtml(L: AdoLook): string {
    const { t, esc } = L, live = adPlatforms().map((p) => p.id), fs = adFormatFind(this.wish, this.has, this.h.plan, live, live, []), fams = [...new Set(fs.map((f) => adFormatRow(f).family))];
    return `<h2>${esc(t("adp_ff_title"))}</h2><label class="sv-field" for="adoWish"><span>${esc(t("adp_goal"))}</span><select id="adoWish" data-in="adp:o_wish">${AD_GOALS.map((g) => `<option value="${g}"${g === this.wish ? " selected" : ""}>${esc(t(ADO_GOAL[g]!))}</option>`).join("")}</select></label>
      <fieldset class="ad-pickgoods"><legend>${esc(t("adp_ff_have"))}</legend>${([["photo", "adp_photo"], ["video", "adp_video"], ["products", "adp_products"]] as const).map(([k, w]) => `<label class="ad-tick" for="adoHas_${k}"><input type="checkbox" id="adoHas_${k}" data-act="adp:o_has:${k}"${this.has.includes(k) ? " checked" : ""}><span>${esc(t(w))}</span></label>`).join("")}</fieldset>
      ${fams.length ? `<ol class="sv-rows">${fams.slice(0, 6).map((x) => { const on = [...new Set(fs.filter((f) => adFormatRow(f).family === x).map((f) => this.name_(adFormatRow(f).platform).split(",")[0]!))]; return `<li><span class="sv-main"><span class="sv-nm">${esc(t(ADO_FAM[x]!))}</span><span class="sv-sub" data-names="off">${esc(on.slice(0, 5).join(", "))}${on.length > 5 ? ` +${new Intl.NumberFormat(L.locale).format(on.length - 5)}` : ""}</span></span></li>`; }).join("")}</ol>` : `<p class="sv-note">${esc(t("adp_ff_none"))}</p>`}<p class="sv-btns"><button type="button" class="${L.btn.primary}" data-act="adp:o_wished">${esc(t("adp_new"))}</button></p>`;
  }
  /** What an ad may use about a screen, and what is never used about a person (improvement 34). */
  private knowHtml(L: AdoLook): string {
    const list = (head: string, w: readonly string[]): string => `<h3>${L.esc(L.t(head))}</h3><ul class="sv-rows">${w.map((k) => `<li><span class="sv-main"><span class="sv-nm">${L.esc(L.t(k))}</span></span></li>`).join("")}</ul>`;
    return `<h2>${L.esc(L.t("adp_kn_title"))}</h2>${list("adp_kn_yes", ["adp_kn_page", "adp_kn_land", "adp_kn_hour"])}${list("adp_kn_no", ["adp_kn_who", "adp_kn_age", "adp_kn_goes", "adp_kn_did"])}<p class="sv-note">${L.esc(L.t("adp_kn_out"))}</p>`;
  }
  /** A report for a client behind a link that ends by itself: totals only (services/ad_outside.py report_link). */
  private lessonsHtml(L: AdoLook): string {
    const { t, esc } = L, who = new Set(this.tests.filter((x) => x.by === "who").flatMap((x) => x.arms)), part = new Set(this.tests.filter((x) => x.by && x.by !== "who").flatMap((x) => x.arms)), name = (id: string): string => { const c = this.camps.find((y) => y.id === id); return c ? (part.has(id) ? c.name : who.has(id) ? this.whoText((c.c?.groups[0]?.who ?? {}) as Record<string, unknown>) : c.text) : ""; }, says: string[] = [];
    for (const x of this.tests) { const v = this.says(x).verdict; if (v === "a" || v === "b") says.push(t("adp_ls_test", { a: name(x.arms[v === "a" ? 0 : 1]!), b: name(x.arms[v === "a" ? 1 : 0]!) })); }
    const known = Object.entries(adKnown(this.runs(), this.h.today())).map(([k, x]) => [k, adEach(x[0]!, x[1]!)!] as const).sort((a, b) => a[1] - b[1]); if (known.length > 1) says.push(t("adp_ls_best", { name: this.name_(known[0]![0]), n: L.money(known[0]![1]) }));
    return `<h3>${esc(t("adp_ls_title"))}</h3>${says.length || this.own.length ? `<ul class="ad-why">${says.map((s) => `<li dir="auto">${esc(s)}</li>`).join("")}${this.own.map((s, i) => `<li><bdi data-names="off">${esc(s)}</bdi> <button type="button" class="${L.btn.secondary}" data-act="adp:o_ls_off:${i}" aria-label="${esc(`${t("adp_c_remove")}: ${s}`)}">${esc(t("adp_c_remove"))}</button></li>`).join("")}</ul>` : ""}<label class="sv-field" for="adoNote"><span>${esc(t("adp_ls_own"))}</span><input class="text" id="adoNote" maxlength="160" data-in="adp:o_ls" placeholder="${esc(t("adp_ls_x"))}" value="${esc(this.note)}" autocomplete="off"></label><p class="sv-btns">${this.btn(L, "o_ls_add", "adp_save")}</p>`;
  }
  /** Every place this ad goes to, one look for each platform and each kind of place of LynkOmni, beside each other (improvement 71, BTN-3). */
  private allHtml(L: AdoLook): string {
    if (!this.looks) return ""; const on = new Set(this.button.rows().filter((r) => r.on && (this.button.side === "all" || r.side === this.button.side)).map((r) => r.id)), seen = new Set<string>();
    return `<ul class="ad-looks">${this.button.areas.filter((a) => { const k = a.platform === "lynkomni" ? a.stream : a.platform; return on.has(a.id) && !seen.has(k) && Boolean(seen.add(k)); }).map((a) => `<li><strong${a.name ? ' data-names="off"' : ""}>${L.esc(this.button.placeName(L.t, a.id))}</strong>${this.lookHtml(a)}</li>`).join("")}</ul>`;
  }
  private linksHtml(L: AdoLook): string {
    const { t, esc } = L, open = this.links.map((x, i) => ({ ...x, i })).filter((x) => !x.off && x.until > this.h.today());
    return `<h3>${esc(t("adp_rp_title"))}</h3>${open.length ? `<ul class="sv-rows">${open.map((x) => `<li><span class="sv-main"><span class="sv-nm">${esc(t("adp_rp_on", { n: L.day(x.until) }))}</span></span><button type="button" class="${L.btn.secondary}" data-act="adp:o_rp_off:${x.i}">${esc(t("adp_rp_off"))}</button></li>`).join("")}</ul>` : ""}<p class="sv-note">${esc(t("adp_rp_note", { n: new Intl.NumberFormat(L.locale).format(7) }))}</p><p class="sv-btns">${this.btn(L, "o_rp", "adp_rp_make")}</p>`;
  }
  private listsHtml(L: AdoLook): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n); if (!this.lists.length) return "";
    return `<h2>${esc(t("adp_l_title"))}</h2><p class="sv-note">${esc(t("adp_l_note"))}</p><ul class="sv-rows">${this.lists.map((l) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(l.name)}</span><span class="sv-sub">${esc(this.name_(l.platform))} · ${esc(t(l.kind === "show" ? "adp_l_show" : "adp_l_leave"))} · ${esc(t("adp_l_on", { n: num(l.on) }))}</span>${l.on < ADO_PEOPLE ? `<span class="sv-sub">${esc(t("adp_l_few", { n: num(ADO_PEOPLE) }))}</span>` : ""}</span></li>`).join("")}</ul>`;
  }
  /** Which of the business's pages or profiles speaks there; with one only, it is said. */
  private faceHtml(L: AdoLook, k: string): string {
    const all = this.h.faces?.(k) ?? (this.h.practice ? [...new Set([this.h.brand?.().name ?? "", ...(this.h.shops?.() ?? []).slice(0, 1).map((x) => x.names[0]!)])].filter(Boolean) : []), now = this.faces[k] ?? all[0] ?? ""; if (!all.length) return ""; const w = L.t("adp_ld_as");
    return all.length === 1 ? `<span class="sv-sub">${L.esc(w)}: <bdi data-names="off">${L.esc(now)}</bdi></span>` : `<label class="sv-field" for="adoFace_${k}"><span>${L.esc(w)}</span><select id="adoFace_${k}" data-in="adp:o_face_${k}" data-names="off">${all.map((x) => `<option value="${L.esc(x)}"${x === now ? " selected" : ""}>${L.esc(x)}</option>`).join("")}</select></label>`;
  }
  private accountsHtml(L: AdoLook): string {
    const { t, esc } = L, max = adPlanLimit(this.h.plan, "platforms"), more = adPlatforms().filter((x) => x.id !== "lynkomni" && !this.accounts.includes(x.id) && adFormatRows().some((f) => f.platform === x.id && f.buy === "self"));
    return `<h2>${esc(t("adp_o_accounts"))}</h2>${max > 0 ? `<p class="sv-note">${esc(t("adp_o_count", { n: this.accounts.length, m: max }))}</p>` : ""}<ul class="sv-rows">${this.accounts.map((k) => `<li><span class="sv-main"><span class="sv-nm" data-names="off">${esc(this.name_(k))}</span>${this.faceHtml(L, k)}${this.found[k]?.length ? `<span class="sv-sub">${esc(t("adp_ad_found", { n: new Intl.NumberFormat(L.locale).format(this.found[k]!.length) }))}</span><span class="sv-sub">${esc(t("adp_ad_note"))}</span>` : ""}</span>${this.found[k]?.length ? `<button type="button" class="${L.btn.primary}" data-act="adp:o_adopt:${k}" aria-label="${esc(`${t("adp_ad_take")}: ${this.name_(k)}`)}">${esc(t("adp_ad_take"))}</button>` : ""}<button type="button" class="${L.btn.secondary}" data-act="adp:o_leave:${k}" aria-label="${esc(`${t("adp_o_leave")}: ${this.name_(k)}`)}">${esc(t("adp_o_leave"))}</button></li>`).join("")}</ul>
      ${adMayJoin(this.h.plan, this.accounts) ? `<label class="sv-field" for="adpJoin"><span>${esc(t("adp_o_add"))}</span><select id="adpJoin" data-in="adp:o_join"><option value="">${esc(t("adp_o_add"))}</option>${more.map((x) => `<option value="${x.id}">${esc(this.name_(x.id))}</option>`).join("")}</select></label>` : ""}`;
  }
  private listHtml(L: AdoLook): string {
    const { t, esc } = L;
    return `${this.clientsHtml(L)}${this.real ? noticeHtml(t, { level: "info", text: t("adp_re_learn_h") }) : ""}${this.h.practice ? `<p class="sv-note sv-sample">${esc(t("adp_o_practice"))}</p>` : ""}<p class="sv-note">${esc(t("adp_o_intro"))}</p><p class="sv-btns">${this.btn(L, "o_quick", "adp_q_new", true)}${this.btn(L, "o_new", "adp_new")}${this.camps.length ? `${this.btn(L, "o_page:results", "adp_o_results")}${this.btn(L, "o_page:calendar", "adp_pl_calendar")}${this.btn(L, "o_page:wall", "adp_mo_wall")}${this.btn(L, "o_page:lift", "adp_lf_title")}${this.btn(L, "o_page:share", "adp_sc_title")}` : ""}${this.camps.length || this.inbox.items.length ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_page:inbox">${esc(t("adp_i_title"))}${this.inbox.need() ? ` (${new Intl.NumberFormat(L.locale).format(this.inbox.need())})` : ""}</button>` : ""}<button type="button" class="${L.btn.secondary}" data-act="adp:o_page:control">${esc(`${t("adp_c_rules")} · ${t("adp_c_team")}`)}</button>${this.btn(L, "o_page:bring", "adp_m_title")}${this.btn(L, "o_page:own", "adp_ow_title")}${this.btn(L, "o_page:book", "adp_re_book")}${this.btn(L, "o_page:letters", "adp_b_direct")}${this.btn(L, "o_page:finder", "adp_ff_title")}${this.btn(L, "o_page:known", "adp_kn_title")}${this.btn(L, "o_page:ready", "adp_rd_title")}${this.btn(L, "o_page:website", "adp_ws_title")}${this.creators.known.length ? this.btn(L, "o_page:creators", "adp_fam_creators") : ""}</p><p class="sv-note">${esc(t("adp_q_hint"))}</p>${this.control.asksHtml(L)}
      ${this.betterP.listHtml(L)}${this.camps.length ? this.manage(L) : `<p class="sv-note">${esc(t("adp_none"))}</p>`}${adLaunchesHtml(L, this.launches.filter((l) => !l.off && l.camps.length < l.waves.length && l.end >= this.h.today()).map((l) => ({ id: l.id, name: l.name, open: true, why: l.why, waves: l.waves.map((w, n) => ({ where: w.countries[0]!, day: l.start + w.after, cents: l.cents[n]!, started: n < l.camps.length })) })))}${this.testsHtml(L)}${this.draftsHtml(L)}${this.listsHtml(L)}${this.accountsHtml(L)}${this.moreP.healthHtml(L)}`;
  }
  /** The one true reason why it shows or does not, in the clock of this device. */
  private state(c: AdoCamp): AdStateNow {
    const d = new Date(), today = this.h.today(), rows = Object.entries(c.reach.p).map(([k, x]) => ({ state: x.state, hours: c.c?.groups[Number(k.split(".")[1] ?? 1) - 1]?.hours ?? [] }));
    return adStateNow({ start: c.c?.start ?? today, end: c.c?.end ?? today, total: this.whole(c), spent: this.spent(c), ...((c.reach.goal ?? c.reach.total) < this.whole(c) ? { out: c.reach.goal ?? c.reach.total } : {}), stopping: c.reach.stopping, why: c.why, rows }, today, ((d.getDay() + 6) % 7) * 1440 + d.getHours() * 60 + d.getMinutes());
  }
  private stateWord(L: AdoLook, c: AdoCamp): string { const s = this.state(c); return L.t(ADO_NOW[s], s === "later" ? { n: L.day(c.c!.start) } : undefined); }
  private is(c: AdoCamp): "on" | "rest" | "off" { const s = this.state(c); return s === "stopped" || s === "ended" || s === "refused" || s === "used" ? "off" : s === "rests" ? "rest" : "on"; }
  shown(): AdoCamp[] { const q = this.find.trim().toLocaleLowerCase(); return this.camps.filter((c) => (this.show === "away" ? Boolean(c.away) : !c.away && (this.show === "all" || this.is(c) === this.show)) && (!q || `${c.name} ${c.label ?? ""}`.toLocaleLowerCase().includes(q))); }
  /** Every campaign in one list: found by name, shown by state, ticked to pause, show again or stop many at once. */
  private manage(L: AdoLook): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), rows = this.shown(), some = rows.filter((c) => this.picked.includes(c.id)).length;
    return `<div class="sv-chips" role="group" aria-label="${esc(t("adp_title"))}">${ADO_SHOW.filter((k) => k !== "away" || this.show === "away" || this.camps.some((c) => c.away)).map((k) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${k === this.show}" data-act="adp:o_show:${k}">${esc(t(ADO_SHOWS[k]!))} (${num(this.camps.filter((c) => (k === "away" ? Boolean(c.away) : !c.away && (k === "all" || this.is(c) === k))).length)})</button>`).join("")}</div>
      <label class="sv-field" for="adoFind"><span>${esc(t("adp_find"))}</span><input class="text" id="adoFind" data-in="adp:o_find" data-recents="adverts" placeholder="${esc(t("adp_x_bread"))}" value="${esc(this.find)}" autocomplete="off"></label>
      ${rows.length ? `<ul class="sv-rows ad-manage">${rows.map((c) => { const on = this.picked.includes(c.id), res = Object.values(c.results).reduce((s, n) => s + n, 0); return `<li><label class="ad-tick" for="adoT_${c.id}"><input type="checkbox" id="adoT_${c.id}" data-act="adp:o_tick:${c.id}"${on ? " checked" : ""}><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(c.name)}</span><span class="sv-sub"><strong>${esc(this.stateWord(L, c))}</strong>${c.label ? ` · <bdi data-names="off">${esc(c.label)}</bdi>` : ""} · ${esc(L.money(this.spent(c)))} / ${esc(L.money(this.whole(c)))} · ${esc(t("adp_o_results"))}: ${num(res)}</span><span class="sv-sub" data-names="off">${esc([...new Set(Object.keys(c.by).map((k) => this.name_(k).split(",")[0]!))].join(", "))}</span></span></label><button type="button" class="${L.btn.secondary}" data-act="adp:o_open:${c.id}" aria-label="${esc(`${t("adp_open")}: ${c.name}`)}">${esc(t("adp_open"))}</button></li>`; }).join("")}</ul>` : `<p class="sv-note">${esc(t("adp_no_match"))}</p>`}
      ${some ? `<p class="sv-btns" role="group" aria-label="${num(some)}">${this.btn(L, "o_sure:pause", "adp_pause")}${this.btn(L, "o_sure:go", "adp_resume")}${this.btn(L, "o_sure:stop", "adp_o_stop")}${this.show === "away" ? this.btn(L, "o_ch_away:back", "adp_ch_back") : rows.some((c) => this.picked.includes(c.id) && this.is(c) === "off") ? this.btn(L, "o_ch_away:on", "adp_ch_put_away") : ""}</p>${this.mayWith("budget") ? this.changeP.manyHtml(L, this.ticked().filter((c) => this.is(c) !== "off").map((c) => this.adOf(c))) : ""}${this.sure ? `<div role="group" aria-label="${esc(t("adp_mo_will"))}"><p><strong>${esc(t("adp_mo_will"))}</strong></p><ul class="ad-why">${rows.filter((c) => this.picked.includes(c.id)).map((c) => `<li><bdi data-names="off">${esc(c.name)}</bdi>: ${esc(this.stateWord(L, c))} <span class="ad-to">→</span> ${esc(t(this.sure === "pause" ? "adp_o_rests" : this.sure === "go" ? "adp_s_approved" : "adp_o_stopped"))}</li>`).join("")}</ul><p class="sv-btns">${this.btn(L, `o_many:${this.sure}`, "adp_mo_do", true)}${this.btn(L, "o_sure:", "adp_back")}</p></div>` : ""}` : ""}
      <div class="sv-chips" role="group" aria-label="${esc(t("adp_mo_view"))}">${this.views.map((x, i) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${x.show === this.show && x.find === this.find}" data-act="adp:o_view_go:${i}"><bdi data-names="off">${esc(x.name)}</bdi></button><button type="button" class="${L.btn.secondary}" data-act="adp:o_view_off:${i}" aria-label="${esc(`${t("adp_c_remove")}: ${x.name}`)}">${esc(t("adp_c_remove"))}</button>`).join("")}</div>${this.find || this.show !== "all" ? `<label class="sv-field" for="adoView"><span>${esc(t("adp_mo_view"))}</span><input class="text" id="adoView" maxlength="40" data-in="adp:o_view" placeholder="${esc(t("adp_x_town"))}" value="${esc(this.view)}" autocomplete="off"></label><p class="sv-btns">${this.btn(L, "o_view_add", "adp_save")}</p>` : ""}`;
  }
  private rest(c: AdoCamp, on: boolean): void { if (this.is(c) === "off" || c.why.includes("paused") === on) return; c.why = on ? [...c.why, "paused"] : c.why.filter((x) => x !== "paused"); c.reach.rest(c.why.length > 0); this.h.log(on ? "adreach.resting" : "adreach.awake", { campaign: c.id, why: "paused" }); this.turn(c); }
  private spent(c: AdoCamp): number { return Object.values(c.reach.p).reduce((s, x) => s + x.spent, 0); }
  private one(L: AdoLook, c: AdoCamp): string {
    const { t, esc } = L, order = this.ranked(c), rows = order.map((x) => [x.key, c.reach.p[x.key]!] as const), num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), run_ = this.runOf(c), late = c.reach.stopping ? rows.filter(([, x]) => x.state !== "stopped" && x.state !== "failed").map(([k]) => this.name_(k)) : [], over = c.reach.stopping && !late.length, tr = c.truth;
    return `<p class="sv-btns">${this.btn(L, "o_back", "adp_back")}</p><h2 dir="auto" data-names="off">${esc(c.name)}</h2>${c.text === c.name ? "" : `<p class="ad-text" dir="auto" data-names="off">${esc(c.text)}</p>`}<p><strong>${esc(t("adp_spent"))}: ${esc(L.money(this.spent(c)))} / ${esc(L.money(this.whole(c)))}</strong></p><p class="sv-note">${esc(t("adp_o_most", { n: L.money(this.whole(c)) }))}${over || (c.reach.goal ?? c.reach.total) >= this.whole(c) ? "" : ` ${esc(t("adp_pl_now", { n: L.money(c.reach.goal ?? c.reach.total) }))}`}</p>${this.checkHtml(L, c)}${["rests", "stopped"].includes(this.state(c)) ? "" : `<p><strong>${esc(this.stateWord(L, c))}</strong></p>`}${adTooDear(this.spent(c), Object.values(c.results).reduce((s, n) => s + n, 0), c.most ?? null) ? noticeHtml(t, { level: "warning", text: t("adp_g_over", { n: L.money(adEach(this.spent(c), Math.max(1, Object.values(c.results).reduce((s, n) => s + n, 0)))!) }), how: t("adp_edit") }) : ""}
      ${over ? "" : c.why.map((w) => `${noticeHtml(t, { level: "info", text: t(ADO_REST[w]!) })}${w === "security" || w === "link" || w === "stopped" ? "" : `<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_anyway:${w}">${esc(t(w === "paused" ? "adp_resume" : "adp_anyway"))}</button></p>`}`).join("")}${c.c ? `<ul class="sv-rows">${this.facts(L, c.c)}${(c.busy ?? []).map(([a, b, x]) => `<li><span class="sv-main"><span class="sv-nm">${esc(t("adp_pl_busy"))}</span></span><span>${esc(`${L.day(a)} – ${L.day(b)} · × ${num(x)}`)}</span></li>`).join("")}${c.loss ? `<li><span class="sv-main"><span class="sv-nm">${esc(t("adp_loss"))}</span></span><span>${esc(L.money(c.loss))}</span></li>` : ""}</ul>` : ""}
      ${late.length ? noticeHtml(t, { level: "warning", text: t("adp_o_wait", { name: late.join(", ") }) }) : ""}
      <ul class="sv-rows">${rows.map(([k, x]) => `<li><span class="sv-main"><span class="sv-nm" data-names="off">${esc(this.name_(k))}${(c.c?.groups.length ?? 1) > 1 ? ` · ${esc(t("adp_group", { n: num(Number(k.split(".")[1] ?? 1)) }))}` : ""}</span><span class="sv-sub">${esc(t(c.why.length && x.state === "confirmed" ? "adp_o_rests" : ADO_STATE[x.state]!))} · ${esc(L.money(x.spent))}${x.state === "stopped" ? "" : ` / ${esc(L.money(Math.max(x.has, x.asked ?? 0)))}`}</span><span class="sv-sub">${esc([...new Set((c.by[k] ?? []).map((f) => t(ADO_FAM[adFormatRow(f).family]!)))].join(", "))}</span>${((s) => (s ? `<span class="sv-sub">${esc(s)}</span>` : ""))(x.state === "confirmed" && !c.why.length ? this.bidP.learning(L, run_, k) : "")}</span><span class="ad-num"><strong>${num(c.results[k] ?? 0)}</strong> ${esc(t("adp_o_results"))}</span>${((r) => `${r.each === null ? "" : `<span class="sv-sub">${esc(t("adp_r_each"))}: ${esc(L.money(r.each))}</span>`}${r.weak ? `<span class="sv-sub">${esc(t("adp_br_weak"))}</span>` : ""}${c.areas && !c.reach.stopping && order.length > 1 && x.state !== "failed" && x.state !== "stopped" && !c.reach.off.has(k) ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_b_off:${k}" aria-label="${esc(`${t("adp_br_off")}: ${this.name_(k)}`)}">${esc(t("adp_br_off"))}</button>` : ""}`)(order.find((y) => y.key === k)!)}</li>`).join("")}</ul>
      ${over || c.reach.stopping ? "" : adFixHtml(L, this.no(c), this.fixText, this.fixHead)}${this.areasHtml(L, c)}${this.seenHtml(L, c)}${this.moreP.oneHtml(L, this.moreOf(c), Boolean(c.groups2 && Object.values(adTired(...c.groups2)).includes("tired")))}${this.noteHtml(L, c)}${tr ? `<p><strong>${esc(c.lead?.counts && c.lead.counts !== "order" ? t("adp_ct_truth", { name: t(ALV_COUNT[c.lead.counts]!), n: num(tr.orders), m: num(tr.claimed) }) : t("adp_o_truth", { n: num(tr.orders), m: num(tr.claimed) }))}</strong></p>` : ""}${c.c && !c.reach.stopping ? this.bidP.runHtml(L, run_) : ""}${this.extraP.runHtml(L, c.extras, this.h.today())}${this.leadHtml(L, c)}${c.c && this.mayWith("start") ? this.changeP.oneHtml(L, c.id, !c.reach.stopping && this.is(c) !== "off", !Object.values(c.by).flat().some((f) => adFormatRow(f).post)) : ""}${this.detailP.html(L, this.detailOf(c))}${this.codesP.html(L, this.codesOf(c))}${Object.entries(c.shop ?? {}).map(([k, s]) => adShopSumHtml(L, this.name_(adPlatformOf(k)), s, c.reach.p[k]?.spent ?? 0)).join("")}${this.control.campaignHtml(L, c.id, !c.reach.stopping)}${over ? "" : `<p class="sv-btns">${c.reach.stopping ? "" : `${c.why.includes("paused") ? "" : this.btn(L, "o_pause", "adp_pause")}${c.c ? this.btn(L, "o_copy", "adp_copy") : ""}<button type="button" class="${L.btn.secondary}" data-act="adp:o_stop">${esc(t("adp_o_stop"))}</button>`}</p>`}`;
  }
  /** The team's own note, and the same ad for another country. */
  private noteHtml(L: AdoLook, c: AdoCamp): string {
    const { t, esc } = L, now = c.c?.groups.flatMap((g) => g.who.countries) ?? [], free = this.h.countries().filter((x) => !now.includes(x));
    return `<label class="sv-field" for="adoOwnNote"><span>${esc(t("adp_mo_note"))}</span><textarea id="adoOwnNote" rows="2" maxlength="500" data-in="adp:o_note" data-draft="adp:o_note" placeholder="${esc(t("adp_ls_x"))}">${esc(c.note ?? "")}</textarea></label>${c.c && free.length ? `<label class="sv-field" for="adoCopyTo"><span>${esc(t("adp_mo_copy"))}</span><select id="adoCopyTo" data-in="adp:o_copy_to"><option value="">${esc(t("adp_se_one"))}</option>${free.map((x): [string, string] => [x, L.country(x)]).sort((a, b) => a[1].localeCompare(b[1], L.locale)).map(([x, n]) => `<option value="${x}">${esc(n)}</option>`).join("")}</select></label>` : ""}`;
  }
  /** The platforms that refused this ad; LynkOmni's own places go through the staff look instead. */
  /** The places of a campaign, the cheapest result first; one that costs more than twice the best is named, never dropped in silence (BTN-18). */
  private ranked(c: AdoCamp): { key: string; each: number | null; weak: boolean }[] {
    const all = Object.entries(c.reach.p).map(([key, x]) => ({ key, each: adEach(x.spent, c.results[key] ?? 0), live: x.state !== "failed" && x.state !== "stopped", n: c.results[key] ?? 0, spent: x.spent })), best = Math.min(...all.flatMap((x) => (x.n >= 5 && x.each !== null ? [x.each] : [])));
    return all.sort((a, b) => Number(b.live) - Number(a.live) || (a.each ?? Infinity) - (b.each ?? Infinity) || b.spent - a.spent).map(({ key, each, live, spent }) => ({ key, each, weak: live && Number.isFinite(best) && (each === null ? spent > 2 * best * 5 : each > 2 * best) }));
  }
  /** The choices that may show for the platforms, the goal and the country of this ad (ts/src/adchoices.ts). */
  private mayChoose(): ReturnType<typeof adOffered> { return adOffered(this.usable(), this.goal, this.lands()); }
  private lands(): string[] { return [...new Set(this.spots.filter((p) => !p.out).map((p) => p.cc))]; }
  private choiceNote(L: AdoLook, c: string, on: boolean): string { return on ? adChoiceNoteHtml(L, this.mayChoose()[c] ?? {}, (k) => (k === "lynkomni" ? "LynkOmni" : this.name_(k))) : ""; }
  /** The platforms this ad could go to, whatever was chosen about who sees it. */
  private usable(): string[] { const ids = new Set(this.button.rows().filter((r) => (r.on || r.why === "choice") && (this.button.side === "all" || r.side === this.button.side)).map((r) => r.id)); return [...new Set(this.button.areas.filter((a) => ids.has(a.id)).map((a) => a.platform))]; }
  private no(c: AdoCamp): AfxNo[] { return Object.entries(c.reach.p).filter(([k, x]) => x.state === "failed" && !c.reach.off.has(k) && adPlatformOf(k) !== "lynkomni").map(([k, x]) => ({ key: k, name: this.name_(k), why: x.why, closed: x.why === "blocked" })); }
  /** The corrected ad to every platform that refused it, each with the part it began with; the budget never grows (services/ad_outside.py fix). */
  private fix(c: AdoCamp, t: AdoLook["t"]): void {
    const text = this.fixText.trim(), head = this.fixHead.trim() || text, no = this.no(c).filter((x) => !x.closed); if (!no.length) return;
    if (!text) { this.wrong = [{ field: "adoFixText", text: t("adp_e_words") }]; return; }
    if (text === c.text && head === (c.brief?.words["headline"]?.[0] ?? c.text) && no.some((x) => adFixWords(x.why))) { this.wrong = [{ field: "adoFixText", text: t("adp_fx_same") }]; return; }
    const seems = adLooks([text, head]), now_ = c.c?.about ?? ""; if (AD_EVERYBODY.includes(seems) && !AF_KIND[now_] && (c.c?.groups ?? []).some((g) => adShuts(this.asWho(g.who)).length)) { this.wrong = [{ field: "adoFixText", text: t("adp_fa_looks", { n: t(AF_KIND[seems]!) }) }]; return; }
    for (const [code, what] of adBrandWrong(this.control.brand, [text, head], "", [], 0, {})) this.wrong.push({ field: "adoFixText", text: t(code === "must" ? "adp_e_must" : "adp_e_never", { n: what }) }); if (this.wrong.length) return;
    const b: AdBrief = { ...(c.brief ?? { files: [], products: [] }), words: { ...c.brief?.words, text: [text], headline: [head], description: [text], long_headline: [head] } }, parts: Record<string, number> = {}, even = adSplit(this.whole(c), Object.fromEntries(Object.keys(c.by).map((k) => [k, 1])));
    for (const { key: k } of no) { c.reach.back(k); if (c.reach.p[k]!.has) continue; c.reach.off.add(k); parts[k] = c.first?.[k] ?? even[k]!; }
    if (Object.keys(parts).length) c.reach.join(parts); c.text = text; c.brief = b; this.h.log("adreach.fixed", { campaign: c.id, platforms: no.map((x) => x.key).sort() }); this.msg = { level: "success", text: t("adp_o_sent") }; this.turn(c);
  }
  private dayName(L: AdoLook, d: number): string { return new Intl.DateTimeFormat(L.locale, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + d))); }
  private facts(L: AdoLook, c: AdCampaign): string {
    const row = (word: string, v: string): string => `<li><span class="sv-main"><span class="sv-nm">${L.esc(L.t(word))}</span></span><span>${L.esc(v)}</span></li>`;
    return `${row("adp_goal", L.t(ADO_GOAL[c.goal]!))}${c.about && AF_KIND[c.about] ? row("adp_fa_title", L.t(AF_KIND[c.about]!)) : ""}${this.bidP.facts(L, c).map(([k, v]) => row(k, v)).join("")}${c.groups.map((g, n) => { const h = g.hours[0], of = c.groups.length > 1 ? `${L.t("adp_group", { n: new Intl.NumberFormat(L.locale).format(n + 1) })}: ` : ""; return `${row("adp_who", of + this.whoText(g.who as unknown as Record<string, unknown>))}${h ? row("adp_hours", of + g.hours.map((x) => `${x[0].map((d) => this.dayName(L, d)).join(", ")} · ${adoTime(x[1])} – ${adoTime(x[2])}`).join("; ")) : ""}`; }).join("")}${row("adp_dates", `${L.day(c.start)} – ${L.day(c.end)}`)}${((x) => `${x?.order ? row("adp_mo_order", x.order) : ""}${x?.centre ? row("adp_mo_centre", x.centre) : ""}${x?.less?.length ? row("adp_ch_t_less", x.less.map((a) => this.button.placeName(L.t, a)).join(", ")) : ""}`)(this.camps.find((y) => y.c === c))}`;
  }
  private quickHtml(L: AdoLook): string {
    const { t, esc } = L, box = (id: string, word: string, k: string, v: string, hint: string, mode: string): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}${k === "total" ? " ($)" : ""}</span><input class="text" id="${id}" data-in="adp:o_${k}" inputmode="${mode}" placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"></label>`;
    return `<p class="sv-btns">${this.btn(L, "o_back", "adp_back")}</p><h2>${esc(t("adp_q_new"))}</h2><p class="sv-note">${esc(t("adp_q_hint"))}</p>
      <label class="sv-field" for="adoText"><span>${esc(t("adp_words"))} (${esc(L.language)})</span><textarea id="adoText" rows="2" data-in="adp:o_text" data-draft="adp:o_text" placeholder="${esc(t("adp_x_bread"))}">${esc(this.text)}</textarea></label>${this.fairP.html(L, false)}${this.studio.html(L)}${this.extraP.html(L)}${this.leadP.html(L)}
      ${box("adoTotal", "adp_all", "total", this.total, "20.00", "decimal")}${box("adoLong", "adp_days_n", "long", this.long, "7", "numeric")}
      ${this.whereHtml(L)}<p class="sv-btns">${this.sendBtn(L)}${this.btn(L, "o_more", "adp_edit")}${this.btn(L, "o_keep", "adp_keep")}</p>`;
  }
  private groupsHtml(L: AdoLook): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), many = this.groups.length > 1;
    return `${many ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_group_add"))}">${this.groups.map((_, n) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${n === this.at}" data-act="adp:o_group:${n}">${esc(t("adp_group", { n: num(n + 1) }))}</button>`).join("")}</div>
      <label class="sv-field" for="adoShare"><span>${esc(t("adp_share"))}</span><input class="text" id="adoShare" data-in="adp:o_share" inputmode="numeric" placeholder="1" value="${esc(this.share)}" autocomplete="off"></label>` : ""}<p class="sv-btns">${this.groups.length < 10 ? this.btn(L, "o_group:new", "adp_group_add") : ""}${many ? this.btn(L, "o_group:drop", "adp_group_drop") : ""}</p>`;
  }
  private whoHtml(L: AdoLook): string {
    const { t, esc } = L, box = (id: string, word: string, k: string, v: string, hint: string, type = "text", mode = ""): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}${k === "loss" || k === "most" ? " ($)" : ""}</span><input class="text" type="${type}" id="${id}" data-in="adp:o_${k}"${mode ? ` inputmode="${mode}"` : ""} placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"></label>`;
    const chip = (act: string, on: boolean, text: string): string => `<button type="button" class="${L.btn.secondary}" aria-pressed="${on}" data-act="adp:${act}">${esc(text)}</button>`;
    const can = this.mayChoose(), note = (c: string, on: boolean): string => `<div id="adoCh_${c}" aria-live="polite">${this.choiceNote(L, c, on)}</div>`;
    return `${this.whereP.html(L, can)}${this.betterP.areasHtml(L)}<h3>${esc(t("adp_who"))}</h3>
      ${this.lists.some((l) => l.on >= ADO_PEOPLE) ? `<label class="sv-field" for="adoList"><span>${esc(t("adp_l_title"))}</span><select id="adoList" data-in="adp:o_list"><option value="">${esc(t("adp_l_all"))}</option>${this.lists.filter((l) => l.on >= ADO_PEOPLE).map((l) => `<option value="${esc(l.id)}"${l.id === this.list ? " selected" : ""}>${esc(`${l.name}: ${t(l.kind === "show" ? "adp_l_show" : "adp_l_leave")}`)}</option>`).join("")}</select></label>${this.list ? `<p class="sv-note">${esc(t("adp_l_only", { name: this.name_(this.lists.find((l) => l.id === this.list)!.platform) }))}</p>` : ""}` : ""}
      ${this.whoP.html(L)}${(can["adults"] && this.crowd.from === "18" && !this.crowd.to) || this.adults ? `<label class="ad-tick" for="adoAdults"><input type="checkbox" id="adoAdults" data-act="adp:o_adults"${this.adults ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${esc(t("adp_adults"))}</span></span></label>${note("adults", this.adults)}` : ""}
      <h3>${esc(t("adp_hours"))}</h3><div class="sv-chips" role="group" aria-label="${esc(t("adp_hours"))}">${chip("o_timed:0", !this.timed, t("adp_always"))}${chip("o_timed:1", this.timed, t("adp_some_hours"))}</div>${this.timed ? `<div class="sv-chips" id="adoDays" tabindex="-1" role="group" aria-label="${esc(t("adp_dates"))}">${[0, 1, 2, 3, 4, 5, 6].map((d) => chip(`o_day:${d}`, this.days.includes(d), this.dayName(L, d))).join("")}</div>${box("adoFrom", "adp_from", "from", this.from, "08:00", "time")}${box("adoTo", "adp_until", "to", this.to, "18:00", "time")}${this.also.length ? `<ul class="sv-rows">${this.also.map(([d, a, b], i) => `<li><span class="sv-main"><span class="sv-nm">${esc(`${d.map((x) => this.dayName(L, x)).join(", ")} · ${a} – ${b}`)}</span></span><button type="button" class="${L.btn.secondary}" data-act="adp:o_ch_hoff:${i}" aria-label="${esc(`${t("adp_c_remove")}: ${a} – ${b}`)}">${esc(t("adp_c_remove"))}</button></li>`).join("")}</ul>` : ""}${this.also.length + 1 < AD_CHANGE.stretches ? `<p class="sv-btns">${this.btn(L, "o_ch_hours", "adp_ch_hours")}</p>` : ""}` : ""}
      ${box("adoFirst", "adp_first", "first", this.first, "", "date")}${box("adoLast", "adp_last", "last", this.last, "", "date")}${box("adoLoss", "adp_loss", "loss", this.loss, "10.00", "text", "decimal")}${box("adoMost", "adp_g_most", "most", this.most, "2.00", "text", "decimal")}${box("adoLabel", "adp_label", "label", this.label, t("adp_x_town"))}${box("adoOrder", "adp_mo_order", "order", this.order, "PO-1024")}${box("adoCentre", "adp_mo_centre", "centre", this.centre, t("adp_x_town"))}`;
  }
  /** What ready layouts are made from: the shop's own look, products, offers and page (ts/src/adlayoutview.ts). */
  private kit(L: AdoLook): void {
    for (const x of [this.studio, this.studioB, this.changeP.studio]) { x.again = () => { this.h.later(() => undefined); }; } this.studio.kit = { brand: () => this.h.brand?.() ?? { name: "", colour: "", logo: "" }, goods: () => this.h.products?.() ?? [], offers: () => Object.fromEntries(Object.entries(this.h.offers?.() ?? {}).filter(([, o]) => o.last >= this.h.today()).map(([k, o]) => [k, { name: o.name, last: o.last }])), day: L.day, say: () => ({ head: this.head, text: this.text }), link: () => this.h.page?.() ?? "", lang: () => L.lang, rtl: adReadsRight };
  }
  shows: number[] = [];
  /** The places of one platform of which one may be left out in B: a platform with a single place could not be compared. */
  private testPlaces(): AdArea[] { const ids = new Set(this.button.rows().filter((r) => r.on && (this.button.side === "all" || r.side === this.button.side)).map((r) => r.id)), on = this.button.areas.filter((a) => a.platform !== "lynkomni" && ids.has(a.id)); return on.filter((a) => on.filter((x) => x.platform === a.platform).length > 1); }
  private testHtml(L: AdoLook): string {
    const { t, esc } = L, by = this.testBy, B = (w: string): string => `${t(w)}: B`, box = (id: string, word: string, k: string, v: string, hint: string, type = "text", mode = ""): string => `<label class="sv-field" for="${id}"><span>${esc(word)}</span><input class="text" type="${type}" id="${id}" data-in="adp:o_ch_b${k}"${mode ? ` inputmode="${mode}"` : ""} placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"></label>`;
    const own = !by ? `<label class="sv-field" for="adoOther"><span>${esc(t("adp_words"))}: B (${esc(L.language)})</span><textarea id="adoOther" rows="2" data-in="adp:o_other" data-draft="adp:o_other" placeholder="${esc(t("adp_x_beds"))}">${esc(this.other)}</textarea></label>`
      : by === "who" ? (this.whereP.kept.length ? `<label class="sv-field" for="adoTaud"><span>${esc(t("adp_tw_aud"))}</span><select id="adoTaud" data-in="adp:o_taud"><option value="">${esc(t("adp_se_one"))}</option>${this.whereP.kept.map((a) => `<option value="${esc(a.id)}"${a.id === this.otherAud ? " selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>` : `<p class="sv-note">${esc(t("adp_tw_e"))}</p>`)
      : by === "photo" ? `<p class="sv-btns">${this.btn(L, "o_ch_half:1", "adp_ch_t_b")}</p>` : by === "page" ? box("adChBpage", B("adp_ex_page"), "page", this.b.page, "https://", "url") : by === "hours" ? `${box("adChBfrom", B("adp_from"), "from", this.b.from, "08:00", "time")}${box("adChBto", B("adp_until"), "to", this.b.to, "12:00", "time")}` : by === "bid" ? box("adChBbid", `${B("adp_bd_title")} (${this.bid.how === "profit" ? "%" : "$"})`, "bid", this.b.bid, "2.00", "text", "decimal")
      : `<label class="sv-field" for="adChBplace"><span>${esc(t("adp_ch_t_less"))}</span><select id="adChBplace" data-in="adp:o_ch_bplace" data-names="off"><option value="">${esc(t("adp_se_one"))}</option>${this.testPlaces().map((a) => `<option value="${esc(a.id)}"${a.id === this.b.place ? " selected" : ""}>${esc(this.button.placeName(t, a.id))}</option>`).join("")}</select></label>`;
    return `<label class="sv-field" for="adoTby"><span>${esc(t("adp_tw_by"))}</span><select id="adoTby" data-in="adp:o_tby"><option value="">${esc(t("adp_words"))}</option>${(Object.entries(ADO_BY) as [AdoBy, string][]).map(([k, w]) => `<option value="${k}"${k === by ? " selected" : ""}>${esc(t(w))}</option>`).join("")}</select></label>${own}`;
  }
  /** What is wrong with the second ad of a test; exactly one thing may differ, and it must. */
  private testWrong(m: AdCampaign): [string, string] | null {
    const x = this.b, by = this.testBy; if (by === "photo") return this.studioB.media()?.files.length && this.studio.media()?.files.length ? null : ["adoTby", "adp_ch_e_two"]; if (by === "page") return /^https:\/\/[^\s/]+\.[^\s]+$/i.test(x.page.trim()) && x.page.trim() !== (this.leadP.ask().page ?? this.h.page?.() ?? "") ? null : ["adChBpage", "adp_ch_e_b"];
    if (by === "hours") { const a = adoMinute(x.from), b = adoMinute(x.to), h = m.groups[0]?.hours[0]; return a >= 0 && b > a && !(h && m.groups[0]!.hours.length === 1 && h[1] === a && h[2] === b && h[0].length === 7) ? null : ["adChBto", "adp_ch_e_b"]; }
    if (by === "bid") { const now = m.bid; return !now || !("n" in now) ? ["adoTby", "adp_ch_e_bid"] : this.bidB(m) ? null : ["adChBbid", "adp_ch_e_b"]; } if (by === "places") return this.testPlaces().some((a) => a.id === x.place) ? null : ["adChBplace", "adp_se_one"]; return null;
  }
  private bidB(m: AdCampaign): AdCampaign["bid"] { const now = m.bid as { how: string; n: number } | null | undefined; if (!now) return null; const n = now.how === "profit" ? (/^\d{1,3}$/.test(this.b.bid.trim()) ? Number(this.b.bid) : 0) : this.cents(this.b.bid); return n > 0 && n !== now.n ? ({ ...now, n } as AdCampaign["bid"]) : null; }
  private formHtml(L: AdoLook): string {
    this.kit(L);
    if (this.quick) return this.quickHtml(L);
    const { t, esc } = L, input = (id: string, word: string, k: string, v: string, hint: string, money = false): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}${money ? " ($)" : ""}</span><input class="text" id="${id}" data-in="adp:o_${k}"${money ? ' inputmode="decimal"' : ""} placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"></label>`;
    return `<p class="sv-btns">${this.btn(L, "o_back", "adp_back")}</p><h2>${esc(t("adp_new"))}</h2>${this.toCheck.length ? `${noticeHtml(t, { level: "info", text: t("adp_mo_check") })}<ul class="ad-why">${this.toCheck.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${this.betterP.startHtml(L)}${input("adoName", "adp_name", "name", this.name, t("adp_x_bread"))}
      <label class="sv-field" for="adoGoal"><span>${esc(t("adp_goal"))}</span><select id="adoGoal" data-in="adp:o_goal">${AD_GOALS.map((g) => `<option value="${g}"${g === this.goal ? " selected" : ""}>${esc(t(ADO_GOAL[g]!))}</option>`).join("")}</select></label>
      <label class="sv-field" for="adoText"><span>${esc(t("adp_words"))} (${esc(L.language)})</span><textarea id="adoText" rows="2" data-in="adp:o_text" data-draft="adp:o_text" placeholder="${esc(t("adp_x_bread"))}">${esc(this.text)}</textarea></label>${input("adoHead", "adp_o_head", "head", this.head, t("adp_x_bread"))}${input("adoLine", "adp_ld_line", "line", this.line, t("adp_x_beds"))}${([["adoHeads", "adp_pl_heads", "heads", this.heads], ["adoTexts", "adp_pl_texts", "texts", this.texts]] as const).map(([id, word, k, v]) => `<label class="sv-field" for="${id}"><span>${esc(t(word, { n: new Intl.NumberFormat(L.locale).format(ADO_MORE) }))}</span><textarea id="${id}" rows="2" data-in="adp:o_${k}" data-draft="adp:o_${k}" placeholder="${esc(t("adp_x_beds"))}">${esc(v)}</textarea></label>`).join("")}
      ${this.fairP.html(L)}${this.test && this.testBy === "photo" ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_t_two"))}">${([0, 1] as const).map((n) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${this.half === n}" data-act="adp:o_ch_half:${n}">${esc(t("adp_files"))}: ${"AB"[n]!}</button>`).join("")}</div>` : ""}${this.desk.html(L)}${this.betterP.feelsHtml(L)}${this.extraP.html(L)}${this.leadP.html(L)}${this.studio.media()?.files.length || this.text.trim() ? `<h3>${esc(t("adp_looks"))}</h3><aside class="ad-slot"><span class="ad-label">${esc(t("adp_sponsored"))}${this.madeWith(L)}</span>${adMediaHtml(L, this.studio.media(), "square", this.h.products?.() ?? [])}<p class="ad-text" dir="auto" data-names="off">${esc(this.text)}</p>${this.leadP.f.button ? `<span class="ad-cta">${esc(this.leadP.buttonWord(t))}</span>` : ""}</aside><div class="dark ad-dark"><aside class="ad-slot" aria-hidden="true"><span class="ad-label">${esc(t("adp_sponsored"))}${this.madeWith(L)}</span>${adMediaHtml(L, this.studio.media(), "square", this.h.products?.() ?? [])}<p class="ad-text" dir="auto" data-names="off">${esc(this.text)}</p></aside></div>${this.text.trim() ? `<p class="ad-line ad-paper" aria-hidden="true"><span class="ad-label">${esc(t("adp_sponsored"))}</span> <bdi data-names="off">${esc(this.text)}</bdi></p>` : ""}<h4>${esc(t("adp_ch_show"))}</h4><p class="sv-note">${esc(t("adp_ch_show_h"))}</p><p class="sv-btns">${this.btn(L, "o_ch_pic", "adp_ch_pic")}${this.btn(L, "o_ch_link", "adp_rp_make")}</p>${this.shows.length ? `<ul class="sv-rows">${this.shows.map((x, i) => `<li><span class="sv-main"><span class="sv-nm">${esc(t("adp_rp_on", { n: L.day(x) }))}</span></span>${this.btn(L, `o_ch_unlink:${i}`, "adp_rp_off")}</li>`).join("")}</ul>` : ""}` : ""}
      ${this.groupsHtml(L)}${input("adoTotal", "adp_all", "total", this.total, "50.00", true)}${this.moreP.mixHtml(L, Math.max(0, this.cents(this.total)))}${this.bidP.html(L, this.bid)}${this.whereHtml(L)}
      ${this.whoHtml(L)}${this.button.sent()["lynkomni"] ? this.restP.ownHtml(L, this.text) : ""}${(this.crowd.events ?? []).length ? `<p class="sv-btns">${this.btn(L, "o_ev_busy", "adp_mo_events")}</p>` : ""}${adBusyHtml(L, this.pace, this.busy, this)}${this.test ? "" : adWavesHtml(L, this.wave, this.waves, this.waves.length + 1 < AD_WAVES ? this.freeLand() : [], this)}<div id="adoGuess" aria-live="polite">${this.sumHtml(L)}${this.guessHtml(L)}</div>${this.test ? "" : `<p class="sv-note">${esc(t("adp_o_move"))}</p>`}
      <label class="ad-tick" for="adoTest"><input type="checkbox" id="adoTest" data-act="adp:o_test"${this.test ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${esc(t("adp_t_two"))}</span>${this.testBy ? "" : `<span class="sv-sub">${esc(t("adp_t_hint"))}</span>`}</span></label>${this.test ? `${this.testHtml(L)}<label class="sv-field" for="adoTdays"><span>${esc(t("adp_days_n"))}</span><input class="text" id="adoTdays" data-in="adp:o_tdays" inputmode="numeric" placeholder="14" value="${esc(this.tdays)}" autocomplete="off"></label>` : ""}<p class="sv-btns">${this.sendBtn(L)}${this.btn(L, "o_keep", "adp_keep")}</p>`;
  }

  // ---- pressing and typing
  input(w: string, v: string): "redraw" | "typed" {
    if (w === "o_client" && this.clients) { this.clients.at = v; return "redraw"; }
    if (w.startsWith("o_bdr_")) { const r = this.camps.find((x) => x.id === this.open); if (r) { this.bidP.sure = false; const s = this.bidP.take(this.runOf(r)), did = AdBidPage.input(s, w, v); if (did === "typed" && this.look) this.bidP.retell(this.look, s, "adoRun"); return did; } return "typed"; }
    if (w.startsWith("o_bd_")) { const r = AdBidPage.input(this.bid, w, v); if (r === "redraw") return r; }
    if (w.startsWith("o_i_")) { this.inbox.input(w, v); return "typed"; }
    if (w.startsWith("o_l_")) { this.letters.input(w, v); return "typed"; }
    if (w.startsWith("o_q_")) { this.creators.input(w, v); return "typed"; }
    if (w.startsWith("o_b_")) { const r = (this.form ? this.button : this.runs1).input(w, v) || "typed"; if (w.startsWith("o_b_top_")) this.sums(); return r; }
    if (w.startsWith("o_c_")) return this.control.input(w, v);
    if (w.startsWith("o_s_")) { this.together.input(w, v); return "typed"; }
    if (w.startsWith("o_pl_")) { const r = this.whereP.input(w, v); if (r === "redraw") return r; w = w.startsWith("o_pl_km") ? w : "o_pl"; }
    if (w.startsWith("o_se_")) { const x = this.whoP.input(w, v); if (x === "redraw") return x; }
    if (w === "o_about") { this.about = v; return "redraw"; }
    if (w === "o_list") { this.list = v; const l = this.lists.find((x) => x.id === v); if (l) this.chosen = [l.platform]; return "redraw"; }
    if (w === "o_join") { this.join(v); return "redraw"; }
    if (w.startsWith("o_dt_")) { this.detailP.input(w, v); return "typed"; }
    if (w.startsWith("o_ex_")) { this.extraP.input(w, v); return "typed"; }
    if (w.startsWith("o_ld_")) return this.leadP.input(w, v); if (w.startsWith("o_le_")) return this.leadR.input(w, v);
    if (w.startsWith("o_face_")) { this.faces[w.slice(7)] = v; this.h.log("adplatform.face", { platform: w.slice(7) }); return "typed"; } if (w === "o_line") { this.line = v; return "typed"; }
    if (this.codesP.input(w, v)) return "typed";
    if (w.startsWith("o_ow_")) return this.ownP.input(w, v) || "typed"; if (w.startsWith("o_of_")) return this.figP.input(w, v) || "typed";
    if (w === "o_ws_site") return this.siteP.input(w, v) || "typed";
    if (w === "o_rd_site" || w === "o_rd_words" || w === "o_rd_accounts") return this.getready.input(w, v) || "typed";
    if (w.startsWith("o_ch_b") && w !== "o_ch_budget") { const k = w.slice(6) as keyof AdOut["b"]; if (k in this.b) this.b[k] = v; return "typed"; } if (w.startsWith("o_ch_")) return this.changeP.input(w, v);
    if (w === "o_tby") { this.testBy = Object.hasOwn(ADO_BY, v) ? (v as AdoBy) : ""; this.half = 0; return "redraw"; } if (w === "o_taud") { this.otherAud = v; return "redraw"; }
    if (w.startsWith("o_bt_")) { const r = this.betterP.input(w, v); if (r === "redraw") return r; return "typed"; }
    if (w === "o_note") { const x = this.camps.find((y) => y.id === this.open); if (x) x.note = v; return "typed"; } if (w === "o_copy_to") { const x = this.camps.find((y) => y.id === this.open); if (x?.c && v && this.look) this.copyTo(x, v); return "redraw"; } if (w === "o_view") { this.view = v; return "typed"; }
    if (w.startsWith("o_re_")) return this.restP.input(w, v);
    if (w.startsWith("o_mo_")) return this.moreP.input(w, v);
    if (w === "o_ls") { this.note = v; return "typed"; }
    if (w === "o_wish") { this.wish = v; return "redraw"; }
    if (w === "o_credit") { this.credit = v as AdCredit; this.h.log("adcredit.rule", { rule: v }); return "redraw"; }
    if (w === "o_fx_text") { this.fixText = v; return "typed"; } if (w === "o_fx_head") { this.fixHead = v; return "typed"; }
    if (w === "o_name") this.name = v; else if (w === "o_text") this.text = v; else if (w === "o_head") this.head = v; else if (w === "o_total") this.total = v; else if (w === "o_other") this.other = v; else if (w === "o_tdays") this.tdays = v; else if (w === "o_goal") { this.goal = v; return "redraw"; } else if (w === "o_share") this.share = v; else if (w === "o_find") { this.find = v; return "redraw"; }
    else if (w === "o_from") this.from = v; else if (w === "o_to") this.to = v; else if (w === "o_first") this.first = v; else if (w === "o_last") this.last = v; else if (w === "o_long") this.long = v; else if (w === "o_loss") this.loss = v; else if (w === "o_most") this.most = v; else if (w === "o_label") this.label = v; else if (w === "o_order") this.order = v.slice(0, 40); else if (w === "o_centre") this.centre = v.slice(0, 40); else if (w === "o_heads") this.heads = v; else if (w === "o_texts") this.texts = v; else if (w === "o_b1") this.b1 = v; else if (w === "o_b2") this.b2 = v; else if (w === "o_bx") this.bx = v; else if (w === "o_wc") this.wc = v; else if (w === "o_wa") this.wa = v; else if (w === "o_bring") this.bring = v;
    if (typeof document !== "undefined" && this.form && this.look) {                                 // the three estimates and the ticks follow the typing
      const a = document.getElementById("adoSides"), b = w === "o_text" || w.startsWith("o_pl_km") || w.startsWith("o_se_") ? document.getElementById("adoAreas") : null; if (a) a.innerHTML = this.sidesHtml(this.look); if (b) b.innerHTML = this.button.html(this.look); this.whereP.redraw(); this.whoP.redraw(this.look); if (!this.quick) this.bidP.redraw(this.look, this.bid); this.fairP.redraw(this.look); const g = document.getElementById("adoSend"); if (g && (this.quick || this.groups.length < 2)) g.textContent = this.button.goWord(this.look);
    }
    if (this.form) void this.studio.lay.follow(); const box = typeof document === "undefined" || !this.form || this.quick ? null : document.getElementById("adoGuess"); if (box && this.look) box.innerHTML = this.sumHtml(this.look) + this.guessHtml(this.look);   // the guess follows the typing, and no box is drawn again
    return "typed";
  }
  /** The three choices and each part of the budget follow the typing of a most; the box itself is not drawn again. */
  private sums(): void {
    if (typeof document === "undefined" || !this.form || !this.look) return; const x = document.createElement("template"); x.innerHTML = this.sidesHtml(this.look);
    for (const e of x.content.querySelectorAll<HTMLElement>(".ad-sides, [id^=abAmt_]")) (e.id ? document.getElementById(e.id) : document.querySelector("#adoSides .ad-sides"))?.replaceWith(e);
  }
  private change(w: string, v: string, c: AdoCamp | undefined, t: AdoLook["t"], money: (n: number) => string): boolean {
    const P = this.changeP; if (w === "o_ch_half") { this.half = v === "1" ? 1 : 0; return true; }
    if (w === "o_ch_hours") { const a = adoMinute(this.from), b = adoMinute(this.to); if (!this.days.length || a < 0 || b <= a) { this.wrong = [{ field: "adoTo", text: t("adp_e_hours") }]; return true; } this.also.push([[...this.days].sort(), this.from, this.to]); this.days = [0, 1, 2, 3, 4, 5, 6].filter((d) => !this.also.some((x) => x[0].includes(d))); return true; }
    if (w === "o_ch_hoff") { this.also.splice(Number(v), 1); return true; }
    if (w === "o_ch_pic") { if (this.look) void this.pictureOf(this.look).then((b) => { if (b) saveFile(`${this.name.trim() || this.text.trim().slice(0, 30)}.png`, b); }); return true; }
    if (w === "o_ch_open" && c) { P.open(c.id, c.text, c.brief?.words["headline"]?.[0] ?? c.text, adoIso(c.c!.end)); return true; }
    if (w === "o_ch_away") { const on = v === "on"; for (const x of this.ticked()) if (!on || this.is(x) === "off") x.away = on; this.h.log("adchange.away", { on }); this.picked = []; if (!on && !this.camps.some((x) => x.away)) this.show = "all"; this.msg = { level: "success", text: t("adp_ok_kept") }; return true; }
    if (!this.h.online() && ["o_ch_send", "o_ch_go", "o_ch_mail", "o_ch_link", "o_ch_unlink", "o_ch_no"].includes(w)) { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }                       // what was typed stays
    if (w === "o_ch_link") { this.shows.push(this.h.today() + AD_CHANGE.preview.days); this.h.log("adchange.preview", { days: AD_CHANGE.preview.days }); this.msg = { level: "success", text: t("adp_rp_on", { n: this.look!.day(this.shows[this.shows.length - 1]!) }) }; return true; } if (w === "o_ch_unlink") { this.shows.splice(Number(v), 1); return true; }
    if (w === "o_ch_send") { if (c) this.changeTo(c, t); return true; } if (w === "o_ch_go") { this.manyGo(t); return true; }
    if (w === "o_ch_no" && c) { const [k = "", i = ""] = v.split("~"), id = adPlatformOf(k) === "microsoft" ? "m_words_no" : "g_words_no", x = Object.keys(c.said?.[k]?.search ?? {})[Number(i)]; if (x) { c.extras = { ...c.extras, [id]: [...new Set([...((c.extras?.[id] as string[] | undefined) ?? []), x])] }; this.h.log("adchange.word_out", { campaign: c.id, platform: k }); this.turn(c); this.msg = { level: "success", text: t("adp_ok_kept") }; } return true; }
    const r = P.act(w, v, money); if (Array.isArray(r)) this.wrong = [{ field: r[0], text: t(r[1], r[2]) }]; else if (r) this.msg = { level: "success", text: t(r) }; return r !== null;
  }
  act(w: string, v: string, t: AdoLook["t"], money: (n: number) => string): boolean {
    this.roll(); for (const x of this.camps) if (x.wait && !x.reach.stopping && x.wait.at * 1000 <= Date.now()) this.goes(x); const c = this.camps.find((x) => x.id === this.open); this.msg = null; this.wrong = [];
    if (w.startsWith("o_ex_")) return this.extraP.act(w, v);
    if (w.startsWith("o_ld_")) return this.leadP.act(w, v);
    if (w.startsWith("o_le_") && c) {
      if (w === "o_le_open") { this.leading = c.id; if (c.leadF) this.leadR.f = structuredClone(c.leadF); else this.leadR.take(c.lead); return true; } if (w === "o_le_back") { this.leading = ""; return true; }
      if (w === "o_le_save") { if (!this.h.online()) this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; else this.leadTo(c); return true; } return this.leadR.act(w, v);
    }
    if (w.startsWith("stu")) return this.desk.act(w, v);
    if (w.startsWith("o_ch_")) return this.change(w, v, c, t, money);
    if (w === "o_new" || w === "o_quick") { this.fresh(w === "o_quick"); return true; }
    if (w === "o_more") { this.quick = false; this.name ||= [...this.text.trim()].slice(0, 40).join(""); return true; }
    if (w === "o_bd_save" || w === "o_bd_yes" || w === "o_bd_now" || w === "o_bd_back") { if (!c) return true; if (w === "o_bd_back") { this.bidP.sure = false; return true; } if (!this.h.online()) { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; } if (w === "o_bd_now") { this.goes(c); this.msg = { level: "success", text: t("adp_o_sent") }; } else this.bidTo(c, w === "o_bd_yes", t, money); return true; }
    if (w === "o_fa_permit") { if (!this.h.online()) this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; else if (this.h.permit) this.h.permit(v, (s) => { this.permits[v] = s; }); else this.permits[v] = "asked"; this.h.log("adfair.permit", { platform: v }); return true; }
    if (w === "o_fa_yes" || w === "o_fa_no" || w === "o_fa_off" || w === "o_fa_person") { if (w === "o_fa_off") this.openUp(); else if (w !== "o_fa_person") this.about = w === "o_fa_no" ? "none" : v; else if (this.h.online()) { this.fairP.person(); this.h.log("adfair.asked", {}); } else this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
    if (w === "o_adults") { this.adults = !this.adults; return true; }
    if (w === "o_test") { this.test = !this.test; const n = adoDay(this.last) - adoDay(this.first) + 1; if (this.test && n >= AD_TEST.days[0] && Number(this.tdays) > n) this.tdays = String(n); return true; }                       // never longer than the ad itself
    if (w === "o_timed") { this.timed = v === "1"; return true; }
    if (w === "o_day") { const d = Number(v); this.days = this.days.includes(d) ? this.days.filter((x) => x !== d) : [...this.days, d]; return true; }
    if (w.startsWith("o_co_") && c) return this.codesP.act(this.codesOf(c), w, v);
    if (w.startsWith("o_dt_") && c) { const was = JSON.stringify(c.counts ?? {}), did = this.detailP.act(this.detailOf(c), w, v); if (JSON.stringify(c.counts) !== was) this.control.keep("me", "count", c.id, 0, 1); return did; }
    if (w.startsWith("o_ws_")) { if (["o_ws_copy", "o_ws_said", "o_ws_try"].includes(w) || this.h.online()) return this.siteP.act(w, v); this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
    if (w.startsWith("o_rd_")) return this.getready.act(w, v);
    if (w.startsWith("o_re_")) return this.small(w, v, t);
    if (w.startsWith("o_mo_")) { const r = this.moreP.act(w, v, Math.max(0, this.cents(this.total))); this.msg = r === null ? { level: "error", text: t("offline"), how: t("fd_go_online") } : r ? { level: "success", text: t(r) } : null; return true; }
    if (w === "o_view_add") { const n = this.view.trim(); if (n && this.views.length < 12) { this.views = [...this.views.filter((x) => x.name !== n), { name: n, show: this.show, find: this.find }]; this.view = ""; } return true; } if (w === "o_view_go") { const x = this.views[Number(v)]; if (x) { this.show = x.show; this.find = x.find; } return true; } if (w === "o_view_off") { this.views.splice(Number(v), 1); return true; }
    if (w === "o_sure") { this.sure = v === "pause" || v === "go" || v === "stop" ? v : ""; return true; }
    if (w === "o_ev_busy") { this.pace = true; for (const e of this.crowd.events ?? []) { const a = Math.max(e.start, adoDay(this.first)), b = Math.min(e.end, adoDay(this.last)); if (a <= b && !this.busy.some((x) => x[0] <= b && x[1] >= a)) this.busy = [...this.busy, [a, b, 3] as [number, number, number]].sort((x, y) => x[0] - y[0]); } return true; }
    if (w.startsWith("o_bt_")) {
      const cloud = ["o_bt_join", "o_bt_apart", "o_bt_gone", "o_bt_booked"].includes(w); if (cloud && !this.h.online()) { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
      const say = this.betterP.act(w, v, t); this.msg = say ? { level: "info", text: t(say) } : cloud ? { level: "success", text: t("adp_ok_kept") } : null; if (cloud) return true; if (typeof document !== "undefined") this.whereP.follow(); return true;
    }
    if (w.startsWith("o_se_")) { this.whoP.act(w, v); return true; }
    if (w.startsWith("o_pl_")) { const r = this.whereP.act(w, v, t); this.wrong = r.wrong ?? []; if (r.ok) this.msg = { level: "success", text: t(r.ok) }; return true; }
    if (w === "o_page") { this.page = v === "book" || v === "finder" || v === "ready" || v === "website" || v === "wall" || v === "known" || v === "creators" || v === "letters" || v === "results" || v === "inbox" || v === "control" || v === "bring" || v === "own" || v === "calendar" || v === "share" || v === "lift" ? v : "list"; this.cal = 0; return true; }
    if (w === "o_cal") { this.cal = Math.max(0, this.cal + (v === "on" ? 1 : -1)); return true; }
    if (w === "o_pace") { this.pace = !this.pace; return true; }
    if (w === "o_waves") { this.wave = !this.wave; return true; }
    if (w === "o_wave_off") { this.waves.splice(Number(v), 1); return true; }
    if (w === "o_wave") {
      const where = this.freeLand().includes(this.wc) ? this.wc : [...this.freeLand()].sort((a, b) => (this.look ? this.look.country(a).localeCompare(this.look.country(b), this.look.locale) : 0))[0], after = /^\d+$/.test(this.wa.trim()) ? Number(this.wa) : 0, days = adoDay(this.last) - adoDay(this.first) + 1; if (!where) return true;
      if (after < 1 || after >= days || this.waves.some((x) => x.after === after)) { this.wrong = [{ field: "adoWa", text: t(after < 1 || after < days ? "adp_e_number" : "adp_e_outside") }]; return true; }
      this.waves = [...this.waves, { where, after }].sort((a, b) => a.after - b.after); this.wc = ""; this.wa = String(after + 7); return true;
    }
    if (w === "o_busy_off") { this.busy.splice(Number(v), 1); return true; }
    if (w === "o_busy") {
      const a = adoDay(this.b1), b = adoDay(this.b2), bad = adBusyWrong([[a, b, Number(this.bx)]], adoDay(this.first), adoDay(this.last)); if (bad.length) { this.wrong = [{ field: bad.includes("order") && a >= 0 ? "adoB2" : "adoB1", text: t(bad.includes("order") ? "adp_e_order" : "adp_e_outside") }]; return true; }
      this.busy = [...this.busy, [a, b, Number(this.bx)] as [number, number, number]].sort((x, y) => x[0] - y[0]); this.b1 = this.b2 = ""; return true;
    }
    if (w.startsWith("o_ow_") || w.startsWith("o_of_")) {
      if (!this.h.online()) { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
      const r = this.ownP.act(w, v) ?? this.figP.act(w, v); if (Array.isArray(r)) this.wrong = [{ field: r[0], text: t(r[1]) }]; else if (r) this.msg = { level: "success", text: t(r) }; return true;
    }
    if (w.startsWith("o_c_")) {
      if (!this.h.online()) { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
      const r = this.control.act(w, v, money); if (r === null) return false; if (Array.isArray(r)) this.wrong = [{ field: r[0], text: t(r[1], r[2]) }]; else if (r) this.msg = { level: r === "adp_ok_kept" ? "success" : r === "adp_c_asked" ? "info" : "warning", text: t(r), ...(r === "adp_c_spent" ? { how: t("adp_edit") } : {}) }; return true;
    }
    if (w.startsWith("o_s_")) {
      if (!this.h.online()) { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
      const r = this.together.act(w, this.camps.filter((x) => this.is(x) !== "off"), money); if (r === null) return false; if (typeof r === "string") this.msg = { level: "success", text: t(r) }; else this.wrong = r.map(([field, word, more]) => ({ field, text: t(word, more) })); return true;
    }
    if (w === "o_looks") { this.looks = !this.looks; return true; }
    if (w === "o_ls_add") { const s = this.note.trim(); if (s && this.own.length < 20) { this.own.unshift(s); this.note = ""; } return true; }
    if (w === "o_ls_off") { this.own.splice(Number(v), 1); return true; }
    if (w === "o_has") { this.has = this.has.includes(v) ? this.has.filter((x) => x !== v) : [...this.has, v]; return true; }
    if (w === "o_wished") { this.page = "list"; this.fresh(false); this.goal = this.wish; return true; }
    if (w === "o_rp" || w === "o_rp_off") {
      if (!this.h.online()) { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
      if (w === "o_rp") { this.links.push({ until: this.h.today() + 7, off: false }); this.h.log("adreach.report_shared", { days: 7 }); } else if (this.links[Number(v)]) { this.links[Number(v)]!.off = true; this.h.log("adreach.report_closed", {}); } return true;
    }
    if (w === "o_bk_ask" && this.offers[v]) { const o = this.offers[v]!; if (this.h.online()) this.offers[v] = { ...o, id: `${o.id}n`, until: Math.floor(Date.now() / 1000) + 7 * 86_400 }; else this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
    if (w === "o_bk" && this.offers[v]) { if (this.took[v] === this.offers[v]!.id) delete this.took[v]; else { this.took[v] = this.offers[v]!.id; this.h.log("adprice.agreed", { platform: v, cents: this.offers[v]!.cents }); } return true; }
    if (w.startsWith("o_q_")) {
      if (!this.h.online()) { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
      const bad = this.creators.act(w, v); if (!bad) return false; this.wrong = bad.map(([field, word]) => ({ field, text: t(word) })); if (!bad.length && (w === "o_q_ask" || w === "o_q_call")) this.msg = { level: "success", text: t("adp_ok_kept") }; return true;
    }
    if (w.startsWith("o_l_")) {
      if (!this.h.online()) { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
      const bad = this.letters.act(w, money); if (!bad) return false; this.wrong = bad.map(([field, word, more]) => ({ field, text: t(word, more) })); if (!bad.length && w === "o_l_go") this.msg = { level: "success", text: t("adp_o_sent") }; return true;
    }
    if (w.startsWith("o_i_")) {
      if (!this.h.online() && !["o_i_open", "o_i_on"].includes(w)) { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }          // what was typed stays
      const bad = this.inbox.act(w, v); if (!bad) return false; this.wrong = bad.map(([field, word]) => ({ field, text: t(word) })); if (w === "o_i_keepset" && !bad.length) this.msg = { level: "success", text: t("adp_ok_kept") }; return true;
    }
    if (w === "o_span") { this.span = Number(v); return true; }
    if (w === "o_out") { if (this.doc && (OUTPUT_KINDS as readonly string[]).includes(v)) deliverOutput(this.doc, v as OutputKind); return true; }
    if (w === "o_go") { this.goOn(Number(v), t); return true; }
    if (w === "o_throw") { this.store(this.drafts().filter((x) => x.id !== Number(v))); return true; }
    if (w === "o_show") { this.show = v as typeof this.show; return true; }
    if (w === "o_tick") { this.picked = this.picked.includes(v) ? this.picked.filter((x) => x !== v) : [...this.picked, v]; return true; }
    if (w === "o_group") { if (v === "new") { this.groups[this.at] = this.held(); this.groups.push(this.held()); this.turnTo(this.groups.length - 1); } else if (v === "drop") { this.groups.splice(this.at, 1); this.turnTo(Math.max(0, this.at - 1), false); } else this.turnTo(Number(v)); return true; }
    if (w === "o_copy" && c?.c) { this.copy(c); return true; }
    if (w === "o_back") { if (this.form) this.form = false; else this.open = ""; return true; }
    if (w === "o_open") { this.open = v; this.changeP.at = ""; const o = this.camps.find((x) => x.id === v); this.fixText = o?.text ?? ""; this.fixHead = o?.brief?.words["headline"]?.[0] ?? this.fixText; return true; }
    if (w === "o_b_join") { this.join(v); return true; }
    if (w === "o_b_open" || w === "o_b_how" || w === "o_b_look" || (this.form && w.startsWith("o_b_"))) return (this.form ? this.button : this.runs1).act(w, v, t);
    if (w === "o_check") {
      const known: Record<string, string> = {}; for (const k of this.places()) for (const n of [k, ...this.name_(k).split(",")]) known[n.trim().toLowerCase()] = k;
      const other = adForeignRows(this.bring, this.h.today()); this.brought = Boolean(other?.length);
      this.report = other?.length ? other.map((r) => ({ row: r.row, name: r.name, words: r.words, places: [], total: r.total, first: r.wrong.includes("date") ? "" : adoIso(r.first), last: r.wrong.includes("date") ? "" : adoIso(r.last), wrong: r.wrong, head: r.head, link: r.link })) : adRows(this.bring, known, this.h.today()); if (!this.report.length) { this.report = null; this.wrong = [{ field: "adoBring", text: t("adp_e_words") }]; } return true;
    }
    if (w === "o_takein") { this.msg = this.takeIn() ? { level: "success", text: t("adp_o_kept") } : { level: "error", text: t("adp_d_full"), how: t("adp_d_drop") }; return true; }
    if (w === "o_keep") { if (this.keep()) { this.form = false; this.msg = { level: "success", text: t("adp_o_kept") }; } else this.msg = { level: "error", text: t("adp_d_full"), how: t("adp_d_drop") }; return true; }
    if (!this.h.online()) { if (this.form) this.keep(); this.msg = { level: "error", text: t("offline"), how: t(this.form ? "adp_o_kept" : "fd_go_online") }; return true; }
    if (w.startsWith("o_b_") && c?.areas) {
      const a = c.areas; this.runs1.take(a); if (w === "o_b_undo") { const p = a.past.pop(); if (p) { this.areasTo(c, p); this.control.keep("me", "areas", c.id, 1, 0); } return true; }
      if (w === "o_b_off") { const was = [...a.off], off = [...new Set([...a.off, ...this.runs1.areas.filter((x) => x.platform === v).map((x) => x.id)])].sort(); if (this.areasTo(c, off)) { a.past.push(was); this.control.keep("me", "areas", c.id, 0, 1); this.h.log("adbutton.areas", { campaign: c.id, off: off.length }); } else this.msg = { level: "error", text: t("adp_b_last"), how: t("adp_o_stop") }; return true; }
      if (w === "o_b_tick") { this.runs1.act(w, v, t); const was = [...a.off], off = this.runs1.off; if (this.areasTo(c, off)) { a.past.push(was); this.control.keep("me", "areas", c.id, 0, 1); this.h.log("adbutton.areas", { campaign: c.id, off: off.length }); } else this.msg = { level: "error", text: t("adp_b_last"), how: t("adp_o_stop") }; return true; }
      return true;
    }
    if (w === "o_adopt" && this.found[v]?.length) {                                    // the same ads, limits and money spent; nothing is made again (services/ad_outside.py adopt)
      const rows = this.found[v]!, max = adPlanLimit(this.h.plan, "running"); if (max >= 0 && this.camps.filter((x) => this.is(x) !== "off").length + rows.length > max) { this.msg = { level: "error", text: t("adp_e_room"), how: t("adp_o_stop") }; return true; }
      for (const r of rows) { const reach = new AdReach(r.limit, { [v]: r.limit }); reach.ask(); reach.answer(v, true); reach.spent(v, r.spent); this.camps.push({ id: `in${++this.n}`, name: r.name, text: r.name, first: { [v]: r.limit }, reach, by: { [v]: [] }, results: { [v]: r.results }, truth: null, why: [], days: { [String(this.h.today())]: { [v]: [r.spent, r.results] } } }); }
      this.found = { ...this.found, [v]: [] }; this.h.log("adreach.adopted", { platform: v, campaigns: rows.length }); this.msg = { level: "success", text: t("adp_ok_kept") }; return true;
    }
    if (w === "o_leave") { if (this.camps.some((x) => x.reach.p[v] && !["stopped", "failed"].includes(x.reach.p[v]!.state)) || this.camps.some((x) => Object.entries(x.reach.p).some(([k, r]) => k !== v && adPlatformOf(k) === v && !["stopped", "failed"].includes(r.state)))) { this.msg = { level: "error", text: t("adp_o_running", { name: this.name_(v) }), how: t("adp_o_stop") }; return true; } this.accounts = this.accounts.filter((x) => x !== v); this.chosen = this.chosen.filter((x) => x !== v); this.h.log("adplatform.left", { platform: v }); return true; }
    if (w === "o_send") {
      const m = this.made(), total = m.total, at: Readonly<Record<string, string>> = { name: "adoName", total: "adoTotal", start: this.quick ? "adoLong" : "adoFirst", end: this.quick ? "adoLong" : "adoLast", hours: "adoFrom", who: "adoPlace", weight: "adoShare", formats: "abFind" };
      const say: Readonly<Record<string, () => string>> = { name: () => t("adp_e_name"), least: () => t("adp_e_least", { n: money(AD_LEAST) }), past: () => t("adp_e_past"), order: () => t(this.quick ? "adp_e_number" : "adp_e_order"), longest: () => t("adp_e_longest", { n: 366 }), hours: () => t("adp_e_hours"), weight: () => t("adp_e_share"), none: () => t("adp_e_platform"), near: () => t("adp_e_near", { a: AD_KM[0], b: AD_KM[1] }), countries: () => t("adp_wh_e_empty"), elsewhere: () => t("adp_wh_e_out") };
      if (!this.text.trim()) this.wrong.push({ field: "adoText", text: t("adp_e_words") });
      const unfair = this.look ? this.fairP.wrong(this.look) : []; this.wrong.push(...unfair, ...(this.look ? [...this.extraP.wrong(this.look), ...this.leadP.wrong(this.look)] : [])); if (!this.quick) this.wrong.push(...this.whoP.wrong(t), ...this.bidP.wrong(t, money, this.bid, total));
      for (const [f, code] of this.studio.kind === "words" ? [] : this.studio.problems()) this.wrong.push({ field: this.studio.box(f, code), text: this.studio.why(t, f, code) });
      const bad = adCampaignProblems(m, this.h.today()).filter(([, , code]) => say[code] && !(this.quick && code === "name") && !(code === "none" && unfair.length) && !(code === "none" && !this.text.trim())), first_ = bad.find(([n]) => n >= 0)?.[0] ?? -1;
      if (!this.quick && first_ >= 0 && !bad.some(([n]) => n === this.at)) this.turnTo(first_);                          // the group with something wrong comes to the screen
      for (const [n, f, code] of bad) if (n < 0 || this.quick || n === this.at) { const money_ = Object.keys(adMoneyAsk(this.asks())).length > 0, shut = code === "none" && !this.quick && this.cannot().length && Boolean(money_ || this.adults || Object.keys(adPeopleWho(this.crowd)).length || this.crowd.leave.length || this.spots.some((p) => p.kind !== "country" || p.out)); this.wrong.push({ field: shut ? (money_ ? "adoGoal" : this.adults ? "adoAdults" : this.spots.some((p) => p.kind !== "country" || p.out) ? "adoPlace" : "adoSeFrom") : code === "countries" ? "adoCountry" : at[f]!, text: shut ? t("adp_ch_none") : say[code]!() }); }
      if (this.deal) for (const x of AdCreatorsPage.wrong(this.deal, [this.text, ...(this.quick ? [] : this.more()["text"]!), ...(this.test ? [this.other] : [])], m.end)) this.wrong.push(x === "end" ? { field: this.quick ? "adoLong" : "adoLast", text: t("adp_cp_e_end", { n: this.look ? this.look.day(this.deal.last) : "" }) } : { field: "adoText", text: x === "yes" ? t("adp_st_waits", { name: this.deal.name }) : t("adp_cp_e_label", { n: this.deal.label }) });
      if (this.pace && !this.quick && m.end >= m.start && adBusyWrong(this.busy, m.start, m.end).length) this.wrong.push({ field: "adoLast", text: t("adp_e_outside") });
      if (this.loss.trim() && !this.quick && this.cents(this.loss) < 1) this.wrong.push({ field: "adoLoss", text: t("adp_e_least", { n: money(1) }) });
      if (this.most.trim() && !this.quick && this.cents(this.most) < 1) this.wrong.push({ field: "adoMost", text: t("adp_e_least", { n: money(1) }) });
      for (const [k, n] of Object.entries(this.button.most())) if (n < AD_LEAST) this.wrong.push({ field: `abTop_${k}`, text: t("adp_e_least", { n: money(AD_LEAST) }) });
      const waves = this.wave && !this.quick && !this.test && this.waves.length ? this.wavesNow() : null; if (waves) { const e = adWavesWrong(waves, total, m.end - m.start + 1).map(([, x]) => x); if (e.includes("late")) this.wrong.push({ field: "adoWa", text: t("adp_e_outside") }); if (e.includes("twice")) this.wrong.push({ field: "adoCountry", text: t("adp_wd_twice") }); if (e.includes("least") && total >= AD_LEAST) this.wrong.push({ field: "adoTotal", text: t("adp_e_least", { n: money(AD_LEAST * waves.length) }) }); }
      for (const [code, what] of this.text.trim() ? adBrandWrong(this.control.brand, [this.text, this.head, ...(this.quick ? [] : [...this.more()["headline"]!, ...this.more()["text"]!]), ...(this.test ? [this.other] : [])], "", [], total, {}) : []) this.wrong.push({ field: "adoText", text: t(code === "must" ? "adp_e_must" : "adp_e_never", { n: what }) });
      const page_ = this.quick ? "" : this.leadP.f.page.trim() || (this.h.page?.() ?? ""), lands_ = [...new Set([...m.groups.flatMap((g) => g.who.countries ?? []), ...(waves ?? []).flatMap((x) => x.countries)])], runs_ = this.landMoney();
      for (const [code, what] of adBrandWrong({ ...this.control.brand, must: [], never: [] }, [], page_, lands_, total, runs_)) this.wrong.push(code === "site" ? { field: "adLdPage", text: t("adp_lk_e_site", { n: this.control.brand.sites.join(", ") }) } : { field: "adoTotal", text: t("adp_lk_e_most", { name: this.look?.country(what) ?? what, n: money(this.control.brand.most[what]!) }) });
      if (!this.control.covers("me", lands_)) this.wrong.push({ field: "adoPlace", text: t("adp_lk_e_land") });
      const two = this.test && !this.quick, days = /^\d+$/.test(this.tdays.trim()) ? Number(this.tdays) : 0, most = Math.min(AD_TEST.days[1], m.end - m.start + 1), room = adPlanLimit(this.h.plan, "running");
      const aud2 = this.testBy === "who" ? this.whereP.kept.find((a) => a.id === this.otherAud) : undefined, who2 = aud2 ? adSeenWho(aud2.seen) : null;
      if (two && this.testBy && this.testBy !== "who") { const e = m.groups.length > 1 ? (["adoTby", "adp_ch_e_group"] as [string, string]) : this.testWrong(m); if (e) this.wrong.push({ field: e[0], text: t(e[1]) }); } else if (two && this.testBy) { const no = who2 ? Object.keys(this.button.sent()).filter((p) => this.shut(p, this.whole_(who2, this.asks()), this.goal).length) : []; if (!who2 || JSON.stringify(who2) === JSON.stringify(m.groups[0]!.who) || m.groups.length > 1) this.wrong.push({ field: this.whereP.kept.length ? "adoTaud" : "adoTby", text: t("adp_tw_e") }); else if (no.length) this.wrong.push({ field: "adoTaud", text: t("adp_wh_stops", { name: no.map((k) => this.name_(k)).join(", ") }) }); }
      if (two && !this.testBy && (!this.other.trim() || this.other.trim() === this.text.trim())) this.wrong.push({ field: "adoOther", text: t("adp_e_tsame") });
      if (two && (days < AD_TEST.days[0] || days > most)) this.wrong.push({ field: "adoTdays", text: t("adp_e_tdays", { a: AD_TEST.days[0], b: Math.max(AD_TEST.days[0], most) }) });
      if (two && total >= AD_LEAST && total < 2 * AD_LEAST) this.wrong.push({ field: "adoTotal", text: t("adp_e_least", { n: money(2 * AD_LEAST) }) });
      const single = !two && !waves && m.groups.length === 1 && !m.groups[0]!.who.lists, plan = single ? this.button.share(total, this.button.side, AD_LEAST) : null, over = plan ? plan.pay : this.beyond(adShares(total, m.groups));
      for (const [k, n] of Object.entries(plan?.cents ?? adShares(total, m.groups))) { const o = this.offers[adPlatformOf(k)]; if (o && n < o.least) this.wrong.push({ field: "adoTotal", text: `${this.name_(k)}: ${t("adp_e_least", { n: money(o.least) })}` }); }
      if (!this.wrong.length && over > 0) { this.keep(); this.msg = { level: "error", text: t("adp_b_pay", { n: money(over) }), how: t("adp_m_add") }; return true; }
      if (this.wrong.length) return true;
      if (room >= 0 && this.camps.filter((y) => this.is(y) !== "off").length + (two ? 2 : 1) > room) { this.keep(); this.msg = { level: "error", text: t("adp_e_room"), how: t("adp_o_kept") }; return true; }
      const known = adKnown(this.runs(), this.h.today()), cents = waves ? adWaveMoney(total, waves) : [], cut = two ? adSplit(total, { 0: 1, 1: 1 }) : { 0: waves ? cents[0]! : total };
      const least_ = (n: number): number => AD_LEAST * Object.keys(plan?.cents ?? adShares(cut[n as 0 | 1]!, m.groups)).length, due = (two ? [0, 1] : [0]).map((n) => (this.pace && !this.quick ? adReleased(cut[n as 0 | 1]!, m.start, m.end, this.busy, this.h.today(), least_(n)) : cut[n as 0 | 1]!));
      const held_ = Object.fromEntries(Object.entries(this.holds()).map(([i, x]) => [i, { ...x, plan: x.now }])), new_ = adGrant({ ...held_, ...Object.fromEntries(due.map((plan, n) => [`new${n}`, { plan, now: 0, most: 0, spent: 0, base: { day: 0, month: 0 }, open: true }])) }, this.control.most), room_ = due.map((_, n) => new_[`new${n}`]!);
      const short = room_.findIndex((x, n) => x < Math.min(cut[n as 0 | 1]!, least_(n))); if (short >= 0) { this.keep(); this.msg = { level: "error", text: t("adp_e_ceiling", { n: money(room_.reduce((a, b) => a + b, 0)) }), how: t("adp_o_kept") }; return true; }
      const make = (n: number): AdoCamp => {
        const sum = cut[n as 0 | 1]!, whole_ = plan?.cents ?? this.within(adShares(sum, m.groups)), out = room_[n]!, first = out < sum ? adSplit(out, whole_) : whole_, by: Record<string, string[]> = Object.fromEntries(Object.keys(first).map((k) => [k, (plan && k !== "lynkomni" ? plan.sent[k]!.formats : m.groups[Number(k.split(".")[1] ?? 1) - 1]!.formats.filter((f) => adFormatRow(f).platform === adPlatformOf(k)))])), name = `${m.name.trim()}${two ? ` ${"AB"[n]!}` : ""}`;
        return { id: `out${++this.n + 1}`, name, text: (n && !this.testBy ? this.other : this.text).trim(), by, first, reach: new AdReach(out, first), results: {}, truth: null, why: [], c: { ...m, name, total: sum, ...(n && who2 ? { groups: [{ ...m.groups[0]!, who: who2 }] } : {}), ...(n && two && this.testBy === "hours" ? { groups: [{ ...m.groups[0]!, hours: [[[0, 1, 2, 3, 4, 5, 6], adoMinute(this.b.from), adoMinute(this.b.to)]] as unknown as AdHours }] } : {}), ...(n && two && this.testBy === "bid" ? { bid: this.bidB(m) ?? null } : {}) }, ...(n && two && this.testBy === "places" ? { less: [this.b.place] } : {}), known, whole: sum, extras: this.extraP.ask(), lead: { ...this.leadP.ask(), ...(n && two && this.testBy === "page" ? { page: this.b.page.trim() } : {}) }, leadF: structuredClone(this.leadP.f), ...(!this.quick && by["lynkomni"] ? { own: structuredClone(this.restP.f) } : {}), brief: n && two && this.testBy === "photo" ? { ...this.brief(), files: this.filesOf(this.studioB) } : this.brief(), ticks: this.quick ? [this.button.held()] : this.groups.map((g) => ({ side: g.side ?? "all", off: [...(g.off ?? [])], spots: g.spots.map((p) => ({ ...p })), crowd: structuredClone(g.crowd), aud: this.whereP.same(g, g.aud) })), ...(plan ? { areas: { ...this.button.held(), past: [], sent: plan.sent, later: plan.later, had: {} } } : {}), ...(this.quick ? {} : { more: this.more(), ...(this.pace ? { pace: true, busy: this.busy } : {}) }), ...(this.loss.trim() && !this.quick ? { loss: this.cents(this.loss) } : {}), ...(this.most.trim() && !this.quick ? { most: this.cents(this.most) } : {}), ...(this.label.trim() && !this.quick ? { label: this.label.trim() } : {}), ...(this.order.trim() && !this.quick ? { order: this.order.trim() } : {}), ...(this.centre.trim() && !this.quick ? { centre: this.centre.trim() } : {}), bytes: Math.max(0, ...(this.studio.media()?.files.map((f) => f.bytes) ?? [0])) };
      };
      const made = two ? [make(0), make(1)] : [make(0)], one = made[0]!; if (plan) for (const [k, n] of Object.entries(this.button.most())) one.reach.most(k, n);
      const busy_ = this.pace ? this.busy : null;
      const launch: AdoLaunch | null = waves && { id: `l${this.n}`, name: m.name.trim(), start: m.start, end: m.end, waves, cents, camps: [one.id], most: one.most ?? null, why: "", off: false, make: (n, start) => {
        const groups = m.groups.map((g) => ({ ...g, who: adWhereOnly(g.who, waves[n]!.countries) })), c = { ...m, name: `${m.name.trim()} ${n + 1}`, total: cents[n]!, start, groups }, all = this.within(adShares(c.total, groups)), busy = (busy_ ?? []).filter((b) => b[1] >= start).map((b): [number, number, number] => [Math.max(b[0], start), b[1], b[2]]);
        const out = busy_ ? adReleased(c.total, start, m.end, busy, this.h.today(), AD_LEAST * Object.keys(all).length) : c.total;
        return { ...one, id: `out${++this.n + 1}`, name: c.name, by: Object.fromEntries(Object.keys(all).map((k) => [k, one.by[k] ?? []])), reach: new AdReach(out, adSplit(out, all)), results: {}, truth: null, why: [], days: {}, path: {}, c, known: {}, whole: c.total, ...(busy_ ? { busy } : {}) };
      } };
      const start_ = (): void => { if (launch) { one.name = one.c!.name = `${launch.name} 1`; this.launches.unshift(launch); this.h.log("adworld.launched", { launch: launch.id, waves: launch.waves.length }); } }; if (two) { this.tests.unshift({ id: `t${this.n}`, arms: [made[0]!.id, made[1]!.id], first: m.start, last: m.start + days - 1, chosen: false, ...(this.testBy ? { by: this.testBy } : {}) }); this.h.log("adtest.started", { part: this.testBy || "words", days }); }
      if (this.deal) { this.deal.used = true; this.deal = null; }
      if (this.from_) this.store(this.drafts().filter((y) => y.id !== this.from_));
      if (this.control.waits(total)) { this.form = false; this.control.ask("me", "start", "", m.name.trim(), 0, total, () => { start_(); this.camps.unshift(...made); for (const x of made) { this.h.log("adreach.started", { campaign: x.id, platforms: Object.keys(x.by), total: this.whole(x) }); this.turn(x); } }); this.msg = { level: "info", text: t("adp_c_asked") }; return true; }
      start_(); this.camps.unshift(...made); this.form = false; this.open = two || launch ? "" : one.id; this.name = this.text = this.head = this.heads = this.texts = ""; this.studio = new AdStudio("places", () => this.h.products?.() ?? [], true); this.msg = { level: "success", text: t("adp_o_sent") }; for (const x of made) { this.h.log("adreach.started", { campaign: x.id, platforms: Object.keys(x.by), total: this.whole(x) }); this.turn(x); } return true;
    }
    if (w === "o_wd_go" || w === "o_wd_off") {
      const l = this.launches.find((x) => x.id === v); if (!l || l.off) return true; if (w === "o_wd_off") { l.off = true; this.h.log("adworld.off", { launch: l.id }); this.msg = { level: "success", text: t("adp_ok_kept") }; return true; }
      const no = this.openWave(l); this.msg = no ? { level: "error", text: t(no), how: t(no === "adp_e_room" ? "adp_o_stop" : "adp_c_rules") } : { level: "success", text: t("adp_o_sent") }; return true;
    }
    if (w === "o_use") {
      const [id, n] = v.split("."), x = this.tests.find((y) => y.id === id); if (!x || x.chosen || this.says(x).verdict === "running") return true;
      const lose = this.camps.find((y) => y.id === x.arms[n === "0" ? 1 : 0])!; x.chosen = true; if (!lose.reach.stopping) { lose.reach.stop(); this.h.log("adreach.stopping", { campaign: lose.id }); this.turn(lose); } this.h.log("adtest.chosen", { test: x.id, side: n === "0" ? "a" : "b" }); this.msg = { level: "success", text: t("adp_ok_kept") }; return true;
    }
    if (w === "o_fx_go" && c) { this.fix(c, t); return true; }
    if (w === "o_pause" && c) { this.rest(c, true); this.control.keep("me", "pause", c.id, 0, 1); return true; }
    if (w === "o_many") { for (const x of this.shown().filter((y) => this.picked.includes(y.id))) { if (v === "stop") { if (!x.reach.stopping) { x.reach.stop(); this.h.log("adreach.stopping", { campaign: x.id }); this.turn(x); } } else this.rest(x, v === "pause"); } this.picked = []; this.sure = ""; this.msg = { level: "success", text: t("adp_ok_kept") }; return true; }
    if (w === "o_anyway" && c && v !== "security" && v !== "link" && v !== "stopped") { if (v === "paused") this.control.keep("me", "pause", c.id, 1, 0); c.why = c.why.filter((x) => x !== v); if (!c.why.length) c.reach.rest(false); this.h.log("adreach.awake", { campaign: c.id, why: v }); this.turn(c); return true; }
    if (w === "o_stop" && c) { c.reach.stop(); this.h.log("adreach.stopping", { campaign: c.id }); this.turn(c); return true; }
    return false;
  }
  /** A copy for another country, with what a person must look at there: places left behind, another language, a price in the words, platforms that are not there. */
  private copyTo(c: AdoCamp, cc: string): void {
    const L = this.look!, t = L.t, left = (c.ticks ?? []).flatMap((x) => x.spots ?? []).filter((p) => p.kind !== "country" && !p.out).map((p) => p.name), said = [c.text, ...(c.more?.["text"] ?? []), ...(c.more?.["headline"] ?? [])].join(" "); this.copy(c); this.groups = this.groups.map((g) => ({ ...g, spots: [adLand(cc)], aud: "" })); this.turnTo(0, false); const lang = new Intl.Locale(`und-${cc}`).maximize().language, name = new Intl.DisplayNames([L.locale], { type: "language" }).of(lang) ?? lang;
    this.toCheck = [...(left.length ? [t("adp_mo_k_places", { n: left.join(", ") })] : []), ...(lang !== new Intl.Locale(L.lang).language ? [t("adp_mo_k_lang", { n: name })] : []), ...(/\p{Sc}|\d/u.test(said) ? [t("adp_mo_k_price")] : []), t("adp_mo_k_rules", { n: L.country(cc) })];
  }
  /** A copy opens as a new form: everything is there, the days start today, and nothing is sent. */
  private copy(c: AdoCamp): void {
    const m = c.c!, d = this.h.today(); this.fresh(false); this.name = c.name; this.text = c.text; this.goal = m.goal; this.bid = AdBidPage.typed(m); this.about = m.about ?? ""; this.total = (this.whole(c) / 100).toFixed(2); this.heads = (c.more?.["headline"] ?? []).join("\n"); this.texts = (c.more?.["text"] ?? []).join("\n"); this.pace = Boolean(c.pace); this.busy = (c.busy ?? []).map(([a, b, x]) => [a + d - m.start, b + d - m.start, x]); this.last = adoIso(d + m.end - m.start); this.loss = c.loss ? (c.loss / 100).toFixed(2) : ""; this.most = c.most ? (c.most / 100).toFixed(2) : ""; this.label = c.label ?? ""; if (c.leadF) this.leadP.f = structuredClone(c.leadF); this.line = c.brief?.words["description"]?.[0] === c.text ? "" : c.brief?.words["description"]?.[0] ?? "";
    this.groups = m.groups.map((g, n) => ({ ...this.held(), ...(c.ticks?.[n] ?? { side: "all" as AdSide, off: this.button.areas.filter((a) => !g.formats.some((f) => adFormatRow(f).platform === a.platform)).map((a) => a.id) }), chosen: [...new Set(g.formats.map((f) => adFormatRow(f).platform))], spots: (c.ticks?.[n]?.spots ?? g.who.countries.map(adLand)).map((p) => ({ ...p })), aud: c.ticks?.[n]?.aud ?? "", crowd: structuredClone(c.ticks?.[n]?.crowd ?? adNobody()), adults: Boolean(g.who.adults), timed: g.hours.length > 0, share: String(g.weight), ...(g.hours[0] ? { days: [...g.hours[0][0]], from: adoTime(g.hours[0][1]), to: adoTime(g.hours[0][2]) } : {}), also: g.hours.slice(1).map((x): [number[], string, string] => [[...x[0]], adoTime(x[1]), adoTime(x[2])]) }));
    this.turnTo(0, false);
  }
  /** Ask, and take in the practice platforms' answers a moment later: nothing shows as running or stopped before its answer. */
  private turn(c: AdoCamp): void { c.reach.ask(); const w = c.reach.waiting(); if (w.length && this.h.practice) this.h.later(() => { for (const k of w) c.reach.answer(k, true); if (c.reach.ask().length) this.turn(c); }); }

  /** A sample campaign that has run for a while. */
  static sample(h: AdoHost, cents: (v: string) => number, words: string, second = "", third = ""): AdOut {
    const o = new AdOut(h, cents); o.accounts = ["meta", "google", "tiktok"];
    const by = { meta: ["meta_feed", "meta_cards"], google: ["google_search", "google_demand"], tiktok: ["tiktok_feed"] }, r = new AdReach(30_000, { meta: 13_000, google: 10_000, tiktok: 7_000 }); r.ask(); for (const k of Object.keys(by)) r.answer(k, true);
    r.spent("meta", 8_450); r.spent("google", 5_120); r.spent("tiktok", 4_980);
    const orders = Array.from({ length: 58 }, (_, i) => ({ id: `o${i}`, by: i < 21 ? "meta" : i < 37 ? "google" : i < 42 ? "tiktok" : "", state: i % 29 === 3 ? "returned" : "confirmed" })), claims = { meta: 47, google: 33, tiktok: 24 };
    o.camps = [{ id: "out0", name: words, text: words, reach: r, by, results: claims, truth: adTruth(orders, claims), why: [], c: { name: words, goal: "sales", total: 30_000, start: h.today() - 6, end: h.today() + 8, groups: [{ formats: Object.values(by).flat(), weight: 1, hours: [[[0, 1, 2, 3, 4, 5], 360, 1200]], who: { countries: [h.home()] } }] } }];
    o.camps[0]!.brief = { files: [{ w: 1080, h: 1080 }, { w: 1080, h: 1080 }, { w: 1080, h: 1920, ms: 15_000 }], words: { text: [words], headline: [words], description: [words] }, products: [] }; o.open = "out0"; const at = { side: "out" as AdSide, off: ["meta:threads"] }; o.camps[0]!.areas = { ...at, past: [[]], sent: o.runs1.sent(at.side, at.off), later: [], had: {} }; o.open = "";
    const q = new AdReach(5_000, { meta: 5_000 }); q.ask(); q.answer("meta", true); q.spent("meta", 1_240); q.rest(); q.ask(); q.answer("meta", true);      // one that rests because the product is sold out
    const run = (all: Record<string, [number, number]>, back: number): AdDays => Object.fromEntries(Array.from({ length: back }, (_, i) => [String(h.today() - back + 1 + i), Object.fromEntries(Object.entries(all).map(([k, [s, n]], j) => { const p = (i + 1) * 10 + ((i * 7 + j * 3) % 5), all_ = back * 10 + (((back - 1) * 7 + j * 3) % 5); return [k, [Math.floor((s * p) / all_), Math.floor((n * p) / all_)] as const]; }))]));
    o.camps[0]!.days = run({ meta: [8_450, 47], google: [5_120, 33], tiktok: [4_980, 24] }, 12);
    const five = Math.floor(Date.now() / 1000) - 5 * 3_600; o.camps[0]!.at = { meta: [five, 40], google: [five, 28], tiktok: [five, 20] };                    // its last big change was five hours ago, so the next one waits for the others
    if (second) o.camps.push({ id: "out1", name: second, text: second, reach: q, by: { meta: ["meta_feed"] }, results: { meta: 11 }, truth: null, why: ["sold_out"], days: run({ meta: [1_240, 11] }, 9) });
    o.together.deal = { campaign: "out0", parts: { me: 60, "sunny.bakery": 20, "corner.bread": 20 }, said: ["sunny.bakery"], most: { "corner.bread": 5_000 }, billed: { "sunny.bakery": 1_800 } };
    o.together.tests = [{ on: Array.from({ length: 10 }, (_, n) => String.fromCharCode(65 + 2 * n)), off: Array.from({ length: 10 }, (_, n) => String.fromCharCode(66 + 2 * n)), last: h.today() - 1, rows: [[41, 27, 40, 20], [38, 22, 39, 19], [36, 24, 35, 18], [33, 21, 34, 16], [31, 19, 30, 16], [29, 13, 28, 15], [26, 18, 26, 12], [22, 15, 23, 11], [20, 9, 19, 10], [17, 13, 18, 8]], before: 28, days: 14, spent: 18_550 }];
    const land = h.countries().filter((c) => c !== h.home()).slice(0, 2), first = o.camps[0]!;                          // a start country by country: the first one costs more than the owner wants, so the next waits
    if (land.length) o.launches = [{ id: "l0", name: words, start: h.today() - 6, end: h.today() + 24, waves: [{ countries: [h.home()], after: 0, weight: 1 }, ...land.map((c, n) => ({ countries: [c], after: 6 + 7 * n, weight: 1 }))], cents: [30_000, 10_000, 10_000].slice(0, land.length + 1), camps: ["out0"], most: 150, why: "", off: false,
      make: (n, start) => { const c = { ...first.c!, name: `${words} ${n + 1}`, total: 10_000, start, end: h.today() + 24, groups: first.c!.groups.map((g) => ({ ...g, who: { countries: [land[n - 1]!] } })) }, all = adShares(c.total, c.groups); return { ...first, id: `l0w${n}`, name: c.name, reach: new AdReach(c.total, all), results: {}, truth: null, days: {}, path: {}, why: [], c, whole: c.total }; } }];
    for (const [n, got] of [[0, 21], [1, 48]] as const) {                                                             // a test of two adverts that ended yesterday
      const x = new AdReach(4_000, { meta: 4_000 }), name = `${words} ${"AB"[n]!}`; x.ask(); x.answer("meta", true); x.spent("meta", 3_010 + n * 40);
      o.camps.push({ id: `test${n}`, name, text: n ? second || words : words, reach: x, by: { meta: ["meta_feed"] }, results: { meta: got }, truth: null, why: [], days: run({ meta: [3_010 + n * 40, got] }, 15), known: { meta: [20_000, 200, 1_000, 2_400] }, c: { name, goal: "visits", total: 4_000, start: h.today() - 14, end: h.today() + 5, groups: [{ formats: ["meta_feed"], weight: 1, hours: [], who: { countries: [h.home()] } }] } });
    }
    const now = Date.now() / 1000, talk = (id: string, who: string, text: string, ago: number, platform: string, more: Partial<AdTalk> = {}): AdTalk => ({ id, kind: "comment", who, text, at: now - ago * 60, platform, campaign: "out0", why: [], hidden: false, looked: false, answered: false, done: false, waits: [], ...more });
    o.inbox.items = [talk("k1", "Ana", third || words, 190, "meta"), talk("k2", "Zed", `${second || words} www.win.example`, 45, "tiktok", { why: ["link"], hidden: true }), talk("k3", "Ben", `${words}?`, 12, "google", { kind: "message" }), talk("k4", "Mia", `${words}!`, 1500, "meta", { answered: true })];
    o.control.team = [{ id: "me", name: "Una", role: "owner" }, { id: "max", name: "Max", role: "manager" }, { id: "kim", name: "Kim", role: "maker" }]; o.control.line = 50_000; o.control.second = "500.00"; o.control.rules = [{ n: 0, if: "none", over: 2_000, days: 3, then: "pause" }];
    o.control.keep("max", "budget", "out0", 25_000, 30_000, Date.now() / 60_000 - 2 * 1440, false); o.control.ask("kim", "budget", "out0", words, 30_000, 35_000, undefined, false);
    o.lists = [{ id: "l1", name: words, platform: "meta", kind: "show", on: 240 }, { id: "l2", name: words, platform: "meta", kind: "leave", on: 41 }];
    const other = (id: string, name: string, role: "" | "manager"): AdoClients["list"][number] => { const x = new AdOut(h, cents); x.id = id; x.accounts = ["meta"]; if (role) { const r_ = new AdReach(9_000, { meta: 9_000 }); r_.ask(); r_.answer("meta", true); r_.spent("meta", 3_120); x.camps = [{ id: `${id}0`, name: words, text: words, reach: r_, by: { meta: ["meta_feed"] }, results: { meta: 26 }, truth: null, why: [], days: run({ meta: [3_120, 26] }, 6), c: { name: words, goal: "visits", total: 9_000, start: h.today() - 5, end: h.today() + 9, groups: [{ formats: ["meta_feed"], weight: 1, hours: [], who: { countries: [h.home()] } }] } }]; } x.control.team = [{ id: "me", name: "Una", role: role || "reader" }]; return { id, name, role, out: x }; };
    o.clients = { at: "", own: o, list: [other("luna", "Cafe Luna", "manager"), other("mira", "Hotel Mira", "")] }; for (const c of o.clients.list) c.out.clients = o.clients;
    o.camps[0]!.said = { meta: { age: { "18-24": [1_900, 6], "25-34": [2_600, 19], "35-44": [2_150, 15], "45-54": [1_200, 4], "55+": [600, 3] }, gender: { women: [4_900, 31], men: [3_200, 14], unknown: [350, 2] }, device: { phone: [7_600, 45], tablet: [250, 1], computer: [600, 1] }, hour: { "7": [900, 3], "12": [1_850, 12], "18": [3_000, 21], "20": [2_700, 11] }, video: [12_400, 6_100, 4_050, 3_300, 2_700], judged: { fit: 2, pull: 3, page: 1 }, seen: 41_200, country: { [h.home()]: [8_450, 47] }, town: { Huye: [4_900, 30], Kofare: [2_700, 14], Nyota: [850, 3] }, shown: { "meta:instagram/feed": [3_600, 22], "meta:instagram/stories": [2_050, 13], "meta:facebook/feed": [2_300, 11], "meta:facebook/short": [500, 1] } },
      google: { device: { phone: [3_400, 24], computer: [1_720, 9] }, hour: { "9": [1_100, 9], "15": [4_020, 24] }, judged: { fit: 3, pull: 2, page: 2 }, seen: 9_800, country: { [h.home()]: [5_120, 33] }, search: { [words.toLocaleLowerCase()]: [2_300, 19], "kofare": [1_150, 9], "nyota 24": [900, 0] } }, tiktok: { gender: { women: [3_300, 18], men: [1_680, 6] }, video: [30_500, 9_800, 5_200, 3_900, 3_100] } };
    o.camps[0]!.shop = { tiktok: { shop: 20_520, ads: 19_500, orders: [{ paid: 8_640, tax: 640, help: 500, coupon: 400, creator: 800, fees: 520, goods: 3_450, delivery: 600 }, { paid: 6_480, tax: 480, creator: 0, fees: 360, goods: 2_300, delivery: 400, own: true }, { paid: 5_400, tax: 400, back: 5_000, creator: 0, fees: 300, goods: 0, delivery: 400 }] } };
    o.camps[0]!.extras = { ...o.camps[0]!.extras, g_words: [words.toLocaleLowerCase()] }; o.camps[0]!.codes = [{ n: 1, name: "Kofare", scans: 214, orders: 9 }, { n: 2, name: "Nyota", scans: 61, orders: 11 }]; o.camps[0]!.advice = { google: [{ id: "a1", kind: "budget", cents: 40_000 }], meta: [{ id: "a2", kind: "picture", cents: null }] };
    o.camps[0]!.looks = Object.fromEntries(Object.entries(run({ meta: [41_200, 610], google: [9_800, 402] }, 12)).map(([d, v]) => [d, { ...v, tiktok: [null, null] as const }]));
    o.camps[0]!.path = { meta: { seen: 41_200, clicks: 610 }, google: { seen: 9_800, clicks: 402 }, tiktok: { seen: null, clicks: null } };
    o.money = orders.filter((x) => x.by).map((x, i): AdMoneyOrder => ({ by: "out0", state: x.state, value: 2_500, goods: i === 5 || i === 20 ? null : 1_150, delivery: 200, fees: 75, tax: 0, first: i % 3 !== 0 }));
    const no = new AdReach(9_000, { meta: 3_000, google: 3_000, tiktok: 3_000 }), again = second || words; no.ask(); no.answer("meta", true); no.answer("google", false, "landing_page"); no.answer("tiktok", false, "price_words"); no.ask(); no.answer("meta", true); no.spent("meta", 640);      // one that two platforms refused, each for its own reason
    o.camps.push({ id: "no0", name: `${again} 2`, text: again, first: { meta: 3_000, google: 3_000, tiktok: 3_000 }, reach: no, by: { meta: ["meta_feed"], google: ["google_search"], tiktok: ["tiktok_feed"] }, results: { meta: 5 }, truth: null, why: [], days: run({ meta: [640, 5] }, 3), brief: { files: [{ w: 1080, h: 1080 }], words: { text: [again], headline: [[...again].slice(0, 14).join("").trim()], description: [again] }, products: [] }, c: { name: `${again} 2`, goal: "visits", total: 9_000, start: h.today() - 2, end: h.today() + 12, groups: [{ formats: ["meta_feed", "google_search", "tiktok_feed"], weight: 1, hours: [], who: { countries: [h.home()] } }] } });
    o.letters.people = AdLettersPage.sample({ today: h.today, cents, log: h.log }).people; o.found = { meta: [{ name: `${words} 3`, limit: 6_000, spent: 2_310, results: 19 }, { name: `${words} 4`, limit: 4_500, spent: 380, results: 2 }] };
    const now_ = Math.floor(Date.now() / 1000); o.accounts.push("streets", "radio"); o.offers = { streets: { id: "s1", cents: 900, least: 2_000, until: now_ + 5 * 86_400 }, radio: { id: "r1", cents: 650, least: 5_000, until: now_ - 3_600 } };      // one price that waits for a yes, one that is over
    o.creators.known = ["Ana", "Leo", "Noor"]; o.creators.deals = [{ n: 101, name: "Ana", last: h.today() + 24, fee: 4_000, label: "", state: "yes", used: true, paid: false }, { n: 102, name: "Leo", last: h.today() + 40, fee: 0, label: "", state: "asked", used: false, paid: false }];
    o.control.steps = [{ role: "me", from_minor: 30_000, stand_in: "max" }, { role: "max", from_minor: 100_000, stand_in: null }];
    o.came = { sale: 40, booking: 12, call: 30, sign_up: 9, basket: 21, form: 6 }; o.sales = [{ touches: [["out1", h.today() - 160], ["out0", h.today() - 70], ["no0", h.today() - 4]], cents: 240_000, day: h.today() }, { touches: [["out0", h.today() - 40], ["out1", h.today() - 9]], cents: 65_000, day: h.today() - 1 }];
    let z = 7; const rnd = (n: number): number => (z = (z * 48_271) % 2_147_483_647) % n, wk = (n: number): number[] => Array.from({ length: 104 }, () => rnd(n)), sp = { meta: wk(30_000), google: wk(24_000), tiktok: wk(9_000) };
    o.weeks = { spent: sp, sold: sp.meta.map((v, i) => 400_000 + Math.round(1.6 * v + 3.1 * sp.google[i]! + 0.1 * sp.tiktok[i]! + 60_000 * Math.sin((2 * Math.PI * i) / 52)) + rnd(48_000)) };
    o.orders = Object.fromEntries((h.shops?.() ?? []).flatMap((p, i) => [[p.names[0]!, [41, 17][i] ?? 6]])); const near = (h.shops?.() ?? [])[0], seen = (km: number, more: Partial<AdPeopleSet>): AdSeen => ({ spots: near ? [{ kind: "pin", cc: near.cc, name: near.names[0]!, id: near.id, at: near.at, km, out: false }] : [adLand(h.home())], adults: false, list: "", crowd: { ...adNobody(), ...more } });
    o.past = [{ goal: "visits", seen: seen(10, { from: "25", to: "44", interests: ["food"] }), spent: 8_400, results: 70 }, { goal: "visits", seen: seen(25, { gender: "women" }), spent: 6_900, results: 41 }];
    o.camps[0]!.people = { meta: 15_600, google: null }; o.camps[0]!.groups2 = [{ "age:18-24": [900, 9], "age:25-34": [1_200, 12], "gender:women": [2_300, 23], "gender:men": [1_500, 12] }, { "age:18-24": [1_900, 6], "age:25-34": [1_250, 13], "gender:women": [2_400, 22], "gender:men": [1_600, 13] }];
    if (o.camps[0]!.c) { o.camps[0]!.c.groups = o.camps[0]!.c.groups.map((g) => ({ ...g, who: { ...g.who, interests: ["food"] } as typeof g.who })); o.going = [{ platform: "tiktok", choice: "interests", day: h.today() + 12 }]; }
    o.moreP.shops = { mine: [21_000, 69], others: [[18_000, 71], [30_500, 88], [9_900, 40], [27_000, 61], [22_400, 95], [15_000, 34]] }; o.moreP.worth = Array.from({ length: 14 }, (_, n): AdWorthOrder[] => [{ by: "out0", who: `c${n}`, day: h.today() - 120 - n, left: 900 + 40 * n, first: true }, ...(n % 3 ? [{ by: "", who: `c${n}`, day: h.today() - 70 - n, left: 1_250, first: false }] : [])]).flat();
    o.camps[0]!.bytes = 214_000; o.camps[0]!.clicks = { meta: Array.from({ length: 40 }, (_, n) => ({ id: `k${n}`, at: n < 24 ? 500 : 500 + n * 9, from: n < 24 ? "a" : `v${n}` })) };
    o.booked = [{ key: "b1", campaign: "out0", name: words, platform: "X Timeline", days: [h.today() + 9, h.today() + 9], cents: 90_000, book_by: null, cancel_by: h.today() + 6, off: [h.today() + 12, h.today() + 14], state: "booked" }, { key: "b2", campaign: "", name: "", platform: "Meta", days: [h.today() + 20, h.today() + 24], cents: 45_000, book_by: h.today() + 11, cancel_by: h.today() + 17, off: null, state: "offered" }];
    for (const c of o.camps) if (!c.looks && c.days) c.looks = Object.fromEntries(Object.entries(c.days).map(([d, v]) => [d, Object.fromEntries(Object.entries(v).map(([k, [, n]]) => [k, [n * 830, n * 13] as const]))]));
    o.tests = [{ id: "s", arms: ["test0", "test1"], first: h.today() - 14, last: h.today() - 1, chosen: false }]; return o;
  }
}
