/* LynkOmni Account (account.lynkomni.com) in a browser window and on a phone (build section 2). Every part of the frame comes
 * from ts/src/shell.ts and every rule from ts/src/account.ts; this file holds the sample person, the screens and the event log.
 * Words come from web/shell/strings.en.json (the shell) and strings.en.json (this site) and their language packs. */
import { late, lateReady, madeLater, whenLate } from "../../../ts/src/later.js";
import { copyIconHtml } from "../../../ts/src/copyfield.js";
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import { PAGE_RETRY, PageWait, skeletonHtml } from "../../../ts/src/placeholder.js";
import { hintFor } from "../../../ts/src/hints.js";
import { STATE_PICTURE, Undo, accountMenu, viewSheet, IFACE_NAME, commandBar, connectionChip, esc, filterRegions, globeSheet, regionName, header, helpPanel, launcher, maskId, search, state, comingSoon, syncSheet, translator, undoToast, usernameField } from "../../../ts/src/shell.js";
import type { AddressMap, Entry, Icon, Link, Pic, StateKind, SyncInfo, T, UsernameStatus, Viewport } from "../../../ts/src/shell.js";
import { DAY, PAGES, RECOVERY, REGISTRATION_STEPS, SECURITY_EVENT_KEY, SIGN_UP_STEPS, applicationStatus, canSubmit, closesAt, consentState, nextSignUpStep, pagePath, payoutChange, recoveryPath, recoveryReady, recoveryReadyAt, signInAlertNeeded } from "../../../ts/src/account.js";
import type { ApplicationStatus, Consent, Page, RecoveryPath, RegistrationStep, SignUpState } from "../../../ts/src/account.js";
import type { UserState } from "../../../ts/src/pos.js";
import { brandMark, markFor } from "../../../ts/src/brand.js";
import { buildFooter, mainFooterHtml, newsArt, FOOTER_EMAIL_ID } from "../../../ts/src/footer.js";
import { emailFieldHtml, wireEmails } from "../../../ts/src/emailfield.js";
import { outLinkHtml, wireOutLinks } from "../../../ts/src/outlink.js";
import { AccessGate, ACCESS_KINDS, accessRowHtml, accessState, openCamera, openMicrophone, permissionsPageHtml, takeContactEmail, watchPlace } from "../../../ts/src/permissions.js";
import { SoundHost, soundChoiceHtml } from "../../../ts/src/soundview.js";
import { takeBackOutside } from "../../../ts/src/noticeout.js";
import { NoticeHost, healthCardHtml, muchCardHtml } from "../../../ts/src/noticecards.js";
import { awayCardHtml, copyCardHtml, diaryCardHtml, mayCardHtml, pauseCardHtml } from "../../../ts/src/noticemore.js";
import type { CopyState } from "../../../ts/src/noticemore.js";
import { ComingList } from "../../../ts/src/noticekept.js";
import { ringFor } from "../../../ts/src/soundplay.js";
import { noticeSound } from "../../../ts/src/notice.js";
import type { Access, AccessState } from "../../../ts/src/permissions.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { eyeValueHtml, eyeWords } from "../../../ts/src/eye.js";
import { signUpHtml, signInHtml, recoverHtml, lostPhoneHtml, securityHtml, waysStart, waysAct, waysInput, waysTyped, stepUpHtml, stepUpOpen } from "../../../ts/src/waysview.js";
import type { WaysLook } from "../../../ts/src/waysview.js";
import { elAppsHtml, elClosingHtml, elCodeHtml, elYesHtml } from "../../../ts/src/elsewhereview.js";
import type { ElApp, ElShown, ElStopped } from "../../../ts/src/elsewhereview.js";
import { passAskHtml, passWalletHtml, psWallet } from "../../../ts/src/passview.js";
import type { PsLook } from "../../../ts/src/passview.js";
import { outsideShown } from "../../../ts/src/waysin.js";
import { codeFieldHtml, wireCodes } from "../../../ts/src/codefield.js";
import { phoneFieldHtml, wireFields, countryNamer, type FieldCtx } from "../../../ts/src/fields.js";
import type { BrandPlaces } from "../../../ts/src/brand.js";
import { Tracking } from "../../../ts/src/tracking.js";
import type { View as TrackView } from "../../../ts/src/tracking.js";
import { REGISTER } from "../../../ts/src/tracking.generated.js";
import { trackerHtml } from "../../../ts/src/trackview.js";
import { homeItem, homeNeed, homeSays, trackHome, trackHomeHtml } from "../../../ts/src/trackhome.js";
import type { HomeItem } from "../../../ts/src/trackhome.js";
import { browserFacts, chooseInterface, layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout } from "../../../ts/src/turn.js";
import type { Choice } from "../../../ts/src/interfaces.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { arrowNav, gestures } from "../../../ts/src/gestures.js";
import { bell, messagesList, noticeTap, whySheet } from "../../../ts/src/notify.js";
import { newSme, sentMeHtml, smeAct } from "../../../ts/src/sentme.js";
import type { Line, Sent } from "../../../ts/src/notify.js";
import { MESSAGES } from "../../../ts/src/parts.generated.js";
import { askBox, buildPack, confirmCard, decide, kpMore, lookup, receipt } from "../../../ts/src/assist.js";
import { idcn } from "../../../ts/src/attendance.js";
import { ticketCard } from "../../../ts/src/peopleparts.js";
import type { MyAddresses } from "../../../ts/src/myaddresses.js";
import { wayArrive, wayBackHtml, wayBackTo, wayRecentHtml } from "../../../ts/src/wayback.js";
import { breadcrumbBar, siblings, trail, wireCrumbs } from "../../../ts/src/breadcrumbs.js";
import { loadPrefs, savePrefs } from "../../../ts/src/soundprefs.js";
import type { SoundPrefs, Volume } from "../../../ts/src/soundprefs.js";
import type { ptBuyerHtml, ptStatementDoc } from "../../../ts/src/portalbuyer.js";
import type { PT_SAMPLE } from "../../../ts/src/portalsample.generated.js";
import type { suSupplierHtml } from "../../../ts/src/supplierpage.js";
import type { skSupplierHtml, skTyped } from "../../../ts/src/supacctpage.js";
import type { AcSupplierView } from "../../../ts/src/supacclive.js";
import type { frSupplierHtml } from "../../../ts/src/fairpage.js";
import type { FrSupplierView } from "../../../ts/src/fairlive.js";
import type { SU_SAMPLE } from "../../../ts/src/supsample.generated.js";
import type { SuView } from "../../../ts/src/supportal.js";
import type { PtView } from "../../../ts/src/portallive.js";
import type { Leaving, MyIdeas, MyPicture, OwnLook, ownSample, ownServices } from "../../../ts/src/myown.js";
import type { IdeasHost } from "../../../ts/src/ideasview.js";
import type { setBrandPlaceholders } from "../../../ts/src/avatar.js";
import { setMenuViewer } from "../../../ts/src/menuorder.js";
import { TERMS_IN_FORCE, cardPlanName, contactWaitSeconds, coolOffSeconds, mayNow } from "../../../ts/src/protection.js";
import { watchNames, namePair, nameEntries, namesChoice, namesAct, namesSheet, namesFocusOf, focusName, renameNotices, renameAct } from "../../../ts/src/names.js";
import { NAME_INFO_KEYS } from "../../../ts/src/nameinfo.js";
import { focusHeadHtml, payHtml, personBarHtml, placeMenuHtml, oneScanHtml, PLACE_START } from "../../../ts/src/personframe.js";
import { watchCode } from "../../../ts/src/qrwatch.js";
import type { PersonLook } from "../../../ts/src/personframe.js";
import { payLeaveAsks, payMove, personPlaceOf, readCode } from "../../../ts/src/personscan.js";
import type { CodeRead, PayStep } from "../../../ts/src/personscan.js";
import { paymentOptions } from "../../../ts/src/payments.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { LeaveGuard, ScreenTrail, wireBrowserBar } from "../../../ts/src/history.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import type { RianDemo } from "../../../ts/src/riandemo.js";
import type { rpEntry } from "../../../ts/src/rianplans.js";
import { mask } from "../../../ts/src/chat.js";
import { chatDigest, chatHeaderHtml, chatPictureHtml, chatToEnd, codeWords, prepareSend, setChatPictures, threadHtml } from "../../../ts/src/chatview.js";
import { chatStyled } from "../../../ts/src/chatstyle.js";
import { chatWords } from "../../../ts/src/chatlinks.js";
import type { ChatLook, ChatMsg } from "../../../ts/src/chatview.js";
import { dkBackWhy, dkFixWhy } from "../../../ts/src/chatdesk.js";
import type { DkMsg } from "../../../ts/src/chatdesk.js";
import { pcControlsHtml, pcDesk, pcFirstContact, pcHeadHtml, pcInboxHtml, pcLookAlike, pcMay } from "../../../ts/src/personchats.js";
import type { PcLook } from "../../../ts/src/personchats.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { SavedShelf, spHomeHtml, spListHtml, spReadHtml } from "../../../ts/src/savedposts.js";
import type { SpAnswer, SpLook } from "../../../ts/src/savedposts.js";
import type { acSample, LearnView } from "../../../ts/src/academylearn.js";
import type { MyWallet, wlSample } from "../../../ts/src/mywallet.js";
import type { MyNames } from "../../../ts/src/mynames.js";
import { ckParseAmount } from "../../../ts/src/checkout.js";
import type { PeopleView } from "../../../ts/src/peopleview.js";
import type { chatBytes } from "../../../ts/src/chatfiles.js";
import type { OwnChatView, OcMsg } from "../../../ts/src/ownchatview.js";
import type { MyCards, kdSample } from "../../../ts/src/mycards.js";
import type { rwAddDays } from "../../../ts/src/rewardslive.js";
import { WALLET } from "../../../ts/src/wallet.generated.js";
import { ScanCam } from "../../../ts/src/scancam.js";
import { readBar } from "../../../ts/src/barread.js";
import type { MyDocuments, dsSample } from "../../../ts/src/mydocuments.js";
import type { MyWork, mwAhead } from "../../../ts/src/mywork.js";
import type { MW_SAMPLE } from "../../../ts/src/worksample.generated.js";
import type { MwView } from "../../../ts/src/workdoor.js";
import type { MyDevice } from "../../../ts/src/mydevice.js";
import type { DeviceCare, deviceLineHtml, giveCardHtml, lightDayHtml, setupCardHtml } from "../../../ts/src/noticedevices.js";
import { betAdultAge } from "../../../ts/src/betting.js";
import type { BetSelfView, bfSample } from "../../../ts/src/betself.js";
import type { LiveEssential, esSample } from "../../../ts/src/essentiallive.js";
import { sampleQuote } from "../../../ts/src/samplefx.js";
import type { EssentialView } from "../../../ts/src/essentialview.js";
import type { MyReceipts, rpDoc, rpSample, RpRow } from "../../../ts/src/myreceipts.js";
import type { MyExpenses, xpSample } from "../../../ts/src/myexpenses.js";
import type { MyPapers, MyRewards, rwPapers, rwSample } from "../../../ts/src/myrewards.js";
import { MyVotes, myVotesHtml, voteCardHtml } from "../../../ts/src/myvotes.js";
import type { MvLook, MvVote } from "../../../ts/src/myvotes.js";
import { MyChecks, mcDoc, myChecksHtml } from "../../../ts/src/mychecks.js";
import type { McLook } from "../../../ts/src/mychecks.js";
import { MyDataPage, myDataHtml } from "../../../ts/src/mydata.js";
import { clearKept, clearMySettings, forgetVisit, keepValue, keptBytes, keptValue } from "../../../ts/src/storage.js";
import { TakeData, takeDataHtml, tdFile, tdPartWord, tdSettings } from "../../../ts/src/takedata.js";
import { YesAnswer, ynFromLink } from "../../../ts/src/yesno.js";
import { deliverOutput, OUTPUT_KINDS } from "../../../ts/src/outputs.js";
import { SP_SAMPLE } from "../../../ts/src/savedsample.generated.js";
import type { BlSaved } from "../../../ts/src/bloglive.js";
const HEADER_ROOM = { computer: 160, tablet: 160, phone: 160 } as const;   // px the shell header gives its brand place at each size; web-header shows the logo from 96 px (brand/surfaces.v1.json), so every size has room for it

interface CountryPack { code: string; name: string; currency: string; tz: string; locale: string; sample: boolean; card_networks: string[]; wallets: string[]; providers: string[]; ready: Record<string, { ok: boolean; message: string }>; services: { service: string; id?: string; name: string; icon: string; plain: string; href?: string; state: "available" | "coming_soon" }[] }
interface BuildData {
  icons: Record<string, string>;
  brand: { body: string; receipt: string; places: BrandPlaces; identity?: import("../../../ts/src/brand.js").IdentityPictures };
  pictures: { offLight: string; offDark: string; offAlt: string; newsLight?: string; newsDark?: string };
  statePictures: Record<string, Record<"light" | "dark", { svg: string; alt: string; contrast?: string }>>;
  packs: Record<string, CountryPack>; packOrder: string[];
  addresses: AddressMap;
  storefront: { tiers: string[]; prices_usd: Record<string, number>; share_bps: Record<string, number>; min_age: number };
  i18n: Record<string, { native: string; dir: "ltr" | "rtl"; texts: Record<string, string> }>;
}
declare const DATA: BuildData;
interface Ev { n: number; type: string; origin: "device" | "server"; payload: unknown; sync: UserState; at: number }

const PACKS = DATA.i18n;
const EN: Record<string, string> = PACKS.en?.texts ?? {};
const TEST_LANGS = ["xx", "xx-rtl"];
type Overlay = null | "launcher" | "account" | "globe" | "cmd" | "help" | "bell" | "why" | "sync" | "stepup" | "pages" | "view" | "names";
/** The views a browser can show the account site in (DEVICE, 48.17); the size follows the chosen view. */
const VIEWS = ["universal", "phone.touch", "tablet.touch", "computer.touch", "computer.pointer"] as const;
const SIZE_OF_CLASS: Record<string, Viewport> = { phone: "phone", watch: "phone", voice: "phone", tablet: "tablet", eink: "tablet", computer: "computer", tv: "computer" };
const TEST_VIEW: Record<string, string> = { computer: "computer.pointer", tablet: "tablet.touch", phone: "phone.touch", phone_side: "phone.touch" };
type Screen = "signin" | "signup" | "recover" | "authorize" | "code" | "showpass" | "pay" | Page;
const SCREENS: Screen[] = ["signin", "signup", "recover", "authorize", "code", ...PAGES, "showpass", "pay"];
/** Sample credential ids in the one public id format (core/ids.py: valid check digits; tests/test_emulators.py checks every id written here). */
const SAMPLE_CRD = ["LOCRD-0001-0002-0015", "LOCRD-0001-0002-0023", "LOCRD-0001-0002-0031", "LOCRD-0001-0002-0049", "LOCRD-0001-0002-0056", "LOCRD-0001-0002-0064", "LOCRD-0001-0002-0072", "LOCRD-0001-0002-0080"];
// The sample account opened before the LynkLedger and LynkDash name changes, so its owner sees each one-time notice once.
const ACCOUNT_SINCE = "2026-10-01";
const LYNKID = "LOID-4821-9035-7715";           // the sample person: illustrative, never an allocated identifier
const SHOP_OID = "LOOID-7351-2064-8911";
const T_NOW = (): number => Math.floor(Date.now() / 1000);

interface Standing { losub: string; merchant: string; cap: number; active: boolean }
const S = {
  size: "computer" as Viewport, lang: "en", theme: "light" as "light" | "dark", mode: "" as "" | "lite" | "sunlight", fullMode: false, link: "good" as Link, country: "", realUser: false,
  screen: "overview" as Screen, overlay: null as Overlay, namesFocus: "", query: "", pending: 0, lastSync: null as number | null, events: [] as Ev[], undo: new Undo(), seen: new Set<string>(), notified: new Set<string>(),
  signUp: {} as SignUpState, username: "", cloud: null as UsernameStatus, recoveryCode: "7F3K-9Q2M-X81B-4TZC",
  recover: { otherDevice: null as boolean | null, hasCode: null as boolean | null, started: null as { path: RecoveryPath; startedAt: number; approvals: number; cancelled?: boolean } | null },
  passkeys: [{ locrd: SAMPLE_CRD[0] as string, device: "device_phone", at: T_NOW() - 40 * DAY, here: true }, { locrd: SAMPLE_CRD[1] as string, device: "device_laptop", at: T_NOW() - 12 * DAY, here: false }],
  sessions: [{ tail: "a1f3", site: "account", device: "device_phone", place: "sample_city", at: T_NOW() - 600 }, { tail: "9c0e", site: "merchant", device: "device_laptop", place: "sample_city", at: T_NOW() - 3 * 3600 }],
  seenDevices: [{ device: "device_phone", place: "sample_city" }, { device: "device_laptop", place: "sample_city" }],
  track: { kind: null as string | null, open: null as string | null },
  secEvents: [{ type: "SessionStarted", at: T_NOW() - 600 }, { type: "PasskeyEnrolled", at: T_NOW() - 12 * DAY }, { type: "ConsentGranted", at: T_NOW() - 20 * DAY }] as { type: string; at: number }[],
  consents: [{ scope: "accountant", grantee: "LOID-1100-2200-3302", purpose: "monthly books", expires: T_NOW() + 5 * DAY }] as Consent[],
  stepup: null as null | { ok: boolean; then: string },
  payout: null as null | { status: "applied" | "waiting"; readyAt: number },
  closing: null as null | number, marketing: { email: false, push: true },
  standing: [{ losub: "LOSUB-5100-0200-0030", merchant: "Blue Taxi", cap: 300000, active: true }] as Standing[],
  app: null as null | { status: ApplicationStatus; steps: Record<RegistrationStep, boolean>; lynkoid?: string },
  restrictedUntil: 0,
  // INTERFACE UPDATE 73.9 (section 7): the one Scan and the pay focus frame
  scan: { text: "", read: null as CodeRead | null, camera: "off" as "off" | "on" | "none" }, pay: { step: "review" as PayStep, way: "", ref: "", at: 0, trip: "", amount: 1850 } as { step: PayStep; way: string; ref: string; at: number; trip: string; amount: number; /** A bill in a chat. */ bill?: string }, payRefused: false,
  workspaces: [] as { entity: "person" | "company" | "organisation" }[],
  testSize: "auto", override: null as string | null, choice: null as Choice | null,
  idCheck: null as null | "sent" | "confirmed", cases: [] as { side: "internal" | "external"; ref: string }[],
  // Arrive Safe and Collect Pass (NEW UPDATE 1): shares end by themselves; a trip plan is watched by the cloud
  shareNo: "", shares: [] as { id: string; scope: "live" | "trips" | "zones"; until: number }[], plan: null as null | { due: number; checked: boolean }, trusted: "none" as "none" | "asking" | "invited" | "accepted", passWindow: 0,
  // NEW UPDATE 4 section 2: My details (LynkAttend), My tickets (LynkQueue), My answers and the Panel (LynkSurvey)
  att: "closed" as "closed" | "code_sent" | "open", attShow: "" as "" | "pin" | "idcn", attRequest: null as null | { kind: "delete_my_details" | "dispute"; at: number }, wasThisYou: true,
  tkLate: false, tkLeft: false, answers: ["sv1", "sv2"] as string[], optOut: [] as string[], panel: false, ptCompany: "", ptF: {} as Record<string, string>, ptNote: "", suF: {} as Record<string, string>, suNote: "", suAcct: madeLater(() => late<typeof skTyped>("skTyped")()),
  // MASTER UPDATE section 2: protections (identity/protection.py decides; the page shows), the bell and Messages, LynkAssist
  coolOffUntil: 0, locked: false, advanced: false, secondWay: true, held: "" as "" | "locked" | "cool_off",
  contactChange: null as null | { until: number }, signupWay: "phone" as "phone" | "email",
  nset: { off: [] as string[], muted: [] as string[], paused: false, dnd: false, summary: false, lock: "neutral" as "neutral" | "full" | "none", deputy: null as null | number, tested: false, health: false, reminders: [] as { id: string; at: number }[] },
  learn: "", pcThread: "", ppThread: "", pcDraft: "", pcFix: "", pcNo: "", pcWarn: [] as string[], pcDetails: "", pcReport: false,
  lines: [] as Line[], sent: [] as Sent[], bellFilter: "all", lastOpened: 0, whyNid: "",
  history: [] as { id: string; action: string; ran: boolean; why: string; at: number; undone: boolean; was?: string }[], pendingAssist: null as null | string, assistFresh: false, ask: "",
};
/** Sample identity check and case references in the one public id format (core/ids.py; tests/test_emulators.py checks them). */
const SAMPLE_LOVER = "LOVER-3301-0442-1905";
const SAMPLE_MEMBER = "01a1ccc3-fe6e-7222-b62f-dff0086a4e75";   // a labelled sample record (NEW UPDATE 4); real ones come from the cloud
const SAMPLE_CASES = ["LOCASE-2101-7710-0042", "LOCASE-2101-7710-0059"];
const choose = (): Choice => chooseInterface(DEVICES, { ...browserFacts(window), override: S.testSize !== "auto" ? TEST_VIEW[S.testSize] ?? null : S.override });
const pct = (bps: number): string => { try { return new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 2 }).format(bps / 10000); } catch { return `${bps / 100}%`; } };
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const PSEUDO: Record<string, string> = { a: "à", c: "ç", e: "é", i: "î", n: "ñ", o: "ö", s: "š", u: "ü", y: "ý" };
const pseudo = (s: string): string => `[${s.replace(/[aceinosuy]/g, (c) => PSEUDO[c] ?? c)} ${"~".repeat(Math.max(1, Math.round(s.length * 0.4)))}]`;
const isTest = (): boolean => TEST_LANGS.includes(S.lang);
const t: T = (k, vars) => (isTest() ? pseudo(translator(EN)(k, vars)) : translator(PACKS[S.lang]?.texts ?? EN, EN)(k, vars));
const icon: Icon = (id, cls = "ic") => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const pack = (): CountryPack => DATA.packs[S.country] ?? (DATA.packs[DATA.packOrder[0] ?? ""] as CountryPack);
/** The main footer (blueprint 26 A and B): every word from the language packs, payment methods from the chosen country's pack,
 *  the copyright line fixed and never translated. */
/** The footer's newsletter email (section 4C point 1): drawn by the shared email part, its text kept across redraws. */
const NEWS = { text: "" };
const newsBox = (label: string): string => emailFieldHtml({ t }, { id: FOOTER_EMAIL_ID, label, text: NEWS.text });
const newsWire = (root: ParentNode): void => wireEmails(root, { t, onEmail: (id, v) => { if (id === "smeFrom" || id === "tcEmail") WY_FIELDS[id] = v.text; else NEWS.text = v.text; } });
const appFooter = (): string => {
  const p = pack();
  return mainFooterHtml(buildFooter({ now: new Date(), lang: S.lang, words: (k) => (k in EN ? t(k) : undefined),
    pack: { code: p.code, name: p.name, currency: p.currency, tz: p.tz, languages: [], providers: p.providers, card_networks: p.card_networks, wallets: p.wallets } }), esc, (id) => DATA.icons[id] ?? "", (href, label) => outLinkHtml({ href, label, newTab: t("ol_new_tab") }), 
    { light: markFor(DATA.brand.places, "web-footer", false, FOOTER_LOGO_ROOM[S.size]).svg, dark: markFor(DATA.brand.places, "web-footer", true, FOOTER_LOGO_ROOM[S.size]).svg }, newsBox, newsArt(DATA));
};
/** The footer changes only with the language, the size and the country, so it is built once for each and the same element is put
 *  back after every redraw instead of being parsed again (speed budget: a tap never re-parses the footer and its pictures). */
const FOOT: { key: string; el: HTMLElement | null } = { key: "", el: null };
const footKey = (): string => `${S.lang}|${S.size}|${pack().code}|${signedIn()}|${S.screen === "pay"}`;
function placeFooter(root: HTMLElement): void {
  const slot = root.querySelector<HTMLElement>("#footSlot"); if (!slot) return;
  // Building the whole main footer costs a slow phone about a seventh of its first screen, and it stands below it: it comes two frames later.
  if (document.documentElement.dataset["shown"] === undefined) { requestAnimationFrame(() => requestAnimationFrame(() => placeFooter(root))); return; }
  if (!FOOT.el || FOOT.key !== footKey()) {
    const box = document.createElement("div"); box.innerHTML = appFooter();
    FOOT.el = box.firstElementChild as HTMLElement | null; FOOT.key = footKey();
  }
  if (FOOT.el) slot.replaceWith(FOOT.el); else slot.remove();
}
/** The box a person is typing in keeps its caret when the page is drawn again by itself (a message arrives, a friend answers, a notice
 *  ends): otherwise the next letters would go nowhere. Returns the step that puts the caret back into the box with the same id. */
function typedIn(d: HTMLElement): () => void {
  const el = document.activeElement as HTMLInputElement | null;
  if (!el?.id || !d.contains(el) || !["INPUT", "TEXTAREA"].includes(el.tagName) || ["checkbox", "radio", "file", "button"].includes(el.type)) return () => undefined;
  let a: number | null = null, z: number | null = null, way: "forward" | "backward" | "none" = "none"; try { a = el.selectionStart; z = el.selectionEnd; way = el.selectionDirection ?? "none"; } catch { /* a date or email box keeps no caret */ }
  return () => {
    const now = document.getElementById(el.id) as HTMLInputElement | null; if (!now || now === document.activeElement || !d.contains(now) || now.disabled) return;
    now.focus({ preventScroll: true }); if (a !== null) try { now.setSelectionRange(a, z, way); } catch { /* no caret in this kind of box */ }
  };
}
/** A redraw with the same frame (size, language, country, signed in or not) keeps the footer where it is and swaps everything else
 *  around it, so the browser never lays the footer out again for a tap; anything else draws the whole screen. */
function patchShell(d: HTMLElement, html: string): boolean {
  const live = d.querySelector<HTMLElement>(":scope > .shell"), foot = FOOT.el, liveMain = live?.querySelector<HTMLElement>("#main");
  if (!live || !foot || !liveMain || foot.parentElement !== liveMain || FOOT.key !== footKey()) return false;
  const tpl = document.createElement("template"); tpl.innerHTML = html;
  const next = tpl.content.querySelector<HTMLElement>(".shell"), nextMain = next?.querySelector<HTMLElement>("#main");
  if (!next || !nextMain || next.children.length !== live.children.length) return false;
  nextMain.querySelector("#footSlot")?.remove();
  while (liveMain.firstChild && liveMain.firstChild !== foot) liveMain.firstChild.remove();
  for (const n of [...nextMain.childNodes]) liveMain.insertBefore(n, foot);
  const nextBody = nextMain.parentElement, liveBody = liveMain.parentElement;
  const nextKids = [...next.children];
  [...live.children].forEach((old, i) => {
    const nu = nextKids[i] as HTMLElement;
    if (old === liveBody && nu === nextBody) {
      const nuKids = [...nu.children];
      [...old.children].forEach((o, j) => { const n = nuKids[j]; if (o !== liveMain && n) o.replaceWith(n); });
    } else old.replaceWith(nu);
  });
  return true;
}
/** Room for the footer logo (brand surface web-footer): the full logo whenever 120 px or more is free, which is every size here. */
const FOOTER_LOGO_ROOM: Record<string, number> = { computer: 180, tablet: 180, phone: 160 };
const locale = (): string => `${isTest() ? "en" : S.lang}-${pack().code}`;
const money = (minor: number): string => { try { return new Intl.NumberFormat(locale(), { style: "currency", currency: pack().currency }).format(minor / 100); } catch { return `${pack().currency} ${(minor / 100).toFixed(2)}`; } };
/** One formatter per language, time zone and style: building a formatter is slow, so a page with many dates reuses it. */
const FORMATTERS = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>();
const dtf = (style: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
  const key = `d|${style}|${locale()}|${pack().tz}`;
  let f = FORMATTERS.get(key) as Intl.DateTimeFormat | undefined;
  if (!f) { f = new Intl.DateTimeFormat(locale(), { timeZone: pack().tz, ...opts }); FORMATTERS.set(key, f); }
  return f;
};
const clock = (ms: number): string => dtf("clock", { hour: "2-digit", minute: "2-digit" }).format(ms);
const dateOf = (s: number): string => { try { return dtf("date", { dateStyle: "medium" }).format(s * 1000); } catch { return new Date(s * 1000).toISOString().slice(0, 10); } };
const whenOf = (s: number): string => { try { return dtf("when", { dateStyle: "medium", timeStyle: "short" }).format(s * 1000); } catch { return new Date(s * 1000).toISOString().slice(0, 16); } };
const langName = (code: string): string => PACKS[code]?.native ?? code;
const n = (x: number): string => {
  try {
    const key = `n|${locale()}`;
    let f = FORMATTERS.get(key) as Intl.NumberFormat | undefined;
    if (!f) { f = new Intl.NumberFormat(locale()); FORMATTERS.set(key, f); }
    return f.format(x);
  } catch { return String(x); }
};
/** Sign-up, sign-in, Can't sign in? and the security page come from the shared part ts/src/waysview.ts (section 4C points 3 and 5). */
/** Sample codes only (labelled Sample on screen): a fixed, seeded sequence so the demo shows the same sample each time; real codes
 *  are made by the cloud (identity/ways_in.py) and never on a page. */
let WY_SEED = 20261126;
const wySample = (k: number): number => { WY_SEED = (WY_SEED * 1103515245 + 12345) % 2147483648; return Math.floor((WY_SEED / 2147483648) * k); };
const WY = waysStart(T_NOW(), wySample);
const WY_FIELDS: Record<string, string> = {};
/** Did LynkOmni send me this? (build section 6): a doubtful email or text beside the list of what was really sent. Nothing typed is kept. */
const SME = newSme();
function sentMe(): string {
  return sentMeHtml(S.sent.map((m) => ({ ...m, title: t(m.title) })), SME, { t, esc, when: (ms) => whenOf(ms / 1000), emailField: (id, label) => emailFieldHtml({ t }, { id, label, text: WY_FIELDS[id] ?? "" }) }, Date.now(), S.link !== "offline");
}
let WY_FIELD_CTX: { key: string; ctx: FieldCtx } | null = null;
const WY_FULL: Record<string, string> = {};       // the whole number, only once it is complete
function wyFieldCtx(): FieldCtx {
  const key = `${locale()}|${S.lang}`;
  if (WY_FIELD_CTX?.key !== key) WY_FIELD_CTX = { key, ctx: { t, lang: locale(), packs: DATA.packs as unknown as FieldCtx["packs"], packOrder: DATA.packOrder, countryName: countryNamer(locale(), DATA.packs as unknown as FieldCtx["packs"], t("sample_country")), onPhone: (id, v) => { WY_FIELDS[id] = v.digits; WY_FULL[id] = v.valid ? v.international : ""; } } };
  return WY_FIELD_CTX.ctx;
}
const wyLook = (): WaysLook => ({ lang: S.lang, outside: outsideShown("computer"), t, icon: (id) => icon(id), when: whenOf, num: n, btn: { primary: "primary", secondary: "secondary" },
  phoneField: (id, label) => phoneFieldHtml(wyFieldCtx(), { id, label, country: S.country, digits: WY_FIELDS[id] ?? "" }),
  emailField: (id, label) => emailFieldHtml({ t }, { id, label, text: WY_FIELDS[id] ?? "" }),
  codeField: (id, label) => codeFieldHtml({ t, lang: locale() }, { id, label, value: WY_FIELDS[id] ?? "" }) });
const wySync = (): void => { WY.now = T_NOW(); WY.online = S.link !== "offline"; WY.minAge = DATA.storefront.min_age; };
const ready = (service: "paylinks" | "registration"): boolean => !S.realUser || (service === "paylinks" ? pack().ready["mobile_money"]?.ok === true : false);   // Start a business: no gateway is signed anywhere yet

function record(type: string, origin: "device" | "server", payload: unknown): void {
  const sync: UserState = origin === "server" ? "confirmed" : S.link === "offline" ? "queued" : "sent";
  S.events.unshift({ n: S.events.length + 1, type, origin, payload, sync, at: Date.now() });
  if (sync === "queued") S.pending++;
  drawLog();
}
/** The person's orders and requests (they are the customer, so the customer's view: no ids, addresses or positions), each a tracker from the shared engine (catalog/tracking.v1.json) replaying the cloud's
 *  events: the same steps the shop's phone, the rider's phone and the tracking page show. Sample records only. */
const TRK = new Tracking(REGISTER);
const ORDER_NOW = "0001-ord-now", ORDER_PAST = "0002-ord-past", DLV_NOW = "0003-dlv-now", DLV_PAST = "0004-dlv-past", ORDER_COLLECT = "0005-ord-collect", REPAIR = "0006-repair", TICKET = "0007-ticket", DATA_REQ = "data-1";
(() => {
  const at = T_NOW() - 1500, ev = (type: string, payload: Record<string, unknown>, dt: number): void => { TRK.apply({ type, payload, at: at + dt }, "shop"); };
  ev("OrderSentToKitchen", { order_id: ORDER_PAST, lines: [{ line_no: 0 }] }, -2 * DAY);
  ev("KitchenItemReady", { order_id: ORDER_PAST, line_no: 0 }, -2 * DAY + 600);
  ev("DeliveryRequested", { delivery_id: DLV_PAST, order_id: ORDER_PAST }, -2 * DAY + 650);
  ev("DeliveryAccepted", { delivery_id: DLV_PAST }, -2 * DAY + 700);
  ev("DeliveryPickedUp", { delivery_id: DLV_PAST }, -2 * DAY + 900);
  ev("DeliveryDelivered", { delivery_id: DLV_PAST, proof: "code" }, -2 * DAY + 1800);
  ev("OrderSentToKitchen", { order_id: ORDER_NOW, lines: [{ line_no: 0 }, { line_no: 1 }] }, 0);
  ev("KitchenItemReady", { order_id: ORDER_NOW, line_no: 0 }, 300);
  ev("KitchenItemReady", { order_id: ORDER_NOW, line_no: 1 }, 600);
  ev("DeliveryRequested", { delivery_id: DLV_NOW, order_id: ORDER_NOW }, 700);
  ev("DeliveryAccepted", { delivery_id: DLV_NOW, eta: new Date((at + 2700) * 1000).toISOString().slice(0, 19) + "Z" }, 760);
  ev("DeliveryPickedUp", { delivery_id: DLV_NOW }, 900);
  TRK.setProgress("delivery", DLV_NOW, 0.55);
  ev("OrderSentToKitchen", { order_id: ORDER_COLLECT, lines: [{ line_no: 0 }] }, -3000);
  ev("KitchenItemReady", { order_id: ORDER_COLLECT, line_no: 0 }, -1200);
  ev("RepairTicketOpened", { ticket_id: REPAIR }, -DAY);
  ev("RepairStatusChanged", { ticket_id: REPAIR, to_status: "diagnosing" }, -DAY + 3600);
  ev("TicketIssued", { ticket_id: TICKET }, 600);
})();
const trackLook = () => ({ t, esc, icon: (id: string) => icon(id), time: (iso: string) => { try { return clock(Date.parse(iso)); } catch { return iso.slice(11, 16); } }, chip: (st: UserState) => `<span class="chip st-${st}">${icon(`status-${st}`)}<span>${esc(t(`st_${st}`))}</span></span>` });
/** The Track home (TRACKING UPDATE 72.3, ts/src/trackhome.ts): everything this person waits on, from every service and business.
 *  The names on screen are the shop and the kind; the record's own key stays in this table and never shows. */
const TRACKED: Record<string, { kind: string; record: string; from?: string }> = {
  t1: { kind: "order", record: ORDER_NOW, from: "shop_name" }, t2: { kind: "order", record: ORDER_PAST, from: "client_pharmacy" }, t3: { kind: "order", record: ORDER_COLLECT, from: "client_pharmacy" },
  t4: { kind: "repair", record: REPAIR, from: "shop_name" }, t5: { kind: "queue_ticket", record: TICKET, from: "client_pharmacy" }, t6: { kind: "data_request", record: DATA_REQ },
};
const trackTitle = (ref: string): string => { const x = TRACKED[ref]; if (!x) return ""; return x.kind === "order" && x.from ? t("order_from", { shop: t(x.from) }) : `${t(`trk_k_${x.kind}`)}${x.from ? ` · ${t(x.from)}` : ""}`; };
/** What this person waits for, for LynkAssist's chat ("Where is my order?"): the same words as on the Track page. */
const trackWaits = (): { title: string; says: string; ended: boolean; more: boolean }[] => Object.entries(TRACKED).flatMap(([ref, x]) => {
  const now = T_NOW(), v = TRK.view(x.kind, x.record, "customer", now), i = homeItem(TRK, x.kind, x.record, ref, now); return v && i ? [{ title: trackTitle(ref), says: homeSays(v, i.late, trackLook()), ended: i.ended, more: ["order", "market_order", "delivery", "shipment"].includes(x.kind) }] : [];
});
/** The Ask box answers from what this person waits for first, then from the price list, then from the saved answers. */
const askFirst = (q: string): ReturnType<typeof rpEntry> => { if (!lateReady()) return []; const own = RO.asked(q); return own ? [{ id: "records", topic: "status_word", ...own, source: "records" }] : late<typeof rpEntry>("rpEntry")(q, knowledge(), t, S.lang); };
const pageAt = (path: string): Page | null => PAGES.find((p) => pagePath(p) === path) ?? null;
function trackPage(now: number): string {
  const items = Object.entries(TRACKED).map(([ref, x]) => homeItem(TRK, x.kind, x.record, ref, now)).filter((x): x is HomeItem => x !== null);
  return trackHomeHtml(trackHome(items, now, S.track.kind), { ...trackLook(), title: trackTitle, view: (ref) => { const x = TRACKED[ref]; return x ? TRK.view(x.kind, x.record, "customer", now) : null; },
    btn: { primary: "primary", secondary: "secondary" }, can: (p) => pageAt(p) !== null, offline: S.link === "offline" }, S.track.open);
}
const tracker = (kind: string, id: string, title?: string): string => { const v: TrackView | null = TRK.view(kind, id, "customer", T_NOW()); return v ? trackerHtml(v, trackLook(), title) : ""; };
const secEvent = (type: string): void => { S.secEvents.unshift({ type, at: T_NOW() }); record(type, "server", { lynkid: LYNKID }); };

// ---------------------------------------------------------------- MASTER UPDATE section 2: the bell, Messages, protections, LynkAssist
/** A security or account message: one line in the bell and one record per channel on the Messages page. The sender address
 *  and the actions come from catalog/messages.v1.json (through parts.generated.ts), never typed here. */
const ACT_WORD: Record<string, string> = { this_was_not_me: "ntf_act_this_was_not_me", cancel_recovery: "ntf_act_cancel_recovery", cancel_change: "ntf_act_cancel_change", i_am_here: "ntf_act_i_am_here", snooze: "ntf_act_snooze", done: "ntf_act_done", cancel_close: "ntf_act_cancel_close" };
const AREAS = ["security", "account", "safety", "selling", "stock", "people"];
function tell(kind: string, title: string, at = Date.now()): void {
  const k = MESSAGES.kinds[kind]; if (!k) return;
  const nid = `n${S.lines.length + 1}`;
  S.lines.unshift({ nid, kind, title, at });
  const channels: Sent["channel"][] = k.priority === "critical" ? ["push", "email", "text"] : k.area === "security" ? ["push", "email"] : k.area === "support" ? ["email"] : ["push"];
  for (const ch of channels) S.sent.unshift({ ...(k.speaker ? { who: k.speaker } : {}), id: `${nid}-${ch}`, channel: ch, sender: ch === "email" ? k.sender : "LynkOmni", title, at, state: S.link === "offline" ? "queued" : "sent" });
}
const shownLines = (): Line[] => S.lines.map((l) => ({ ...l, title: t(l.title), actions: (MESSAGES.kinds[l.kind]?.actions ?? []).filter((a) => ACT_WORD[a]).map((a) => ({ id: a, label: t(ACT_WORD[a]!) })) }));
(() => { const at = Date.now(); tell("new_sign_in", "notice_signin", at - 60_000); tell("consent_ending", "notice_consent", at - 3_600_000); tell("support_request_received", "spm_received", at - 7_200_000); S.lines.forEach((l) => { l.read = l.kind !== "new_sign_in"; }); S.lastOpened = at - 1_800_000; })();
let kpack: { lang: string; entries: ReturnType<typeof buildPack> } | null = null;
const knowledge = () => { const lang = isTest() ? "en" : S.lang; if (!kpack || kpack.lang !== lang) kpack = { lang, entries: buildPack({ ...EN, ...(PACKS[lang]?.texts ?? {}) }) }; return kpack.entries; };
/** The protections the cloud enforces, shown before the person tries: a locked account or a cool-off holds these acts. */
const holds = (act: string): "" | "locked" | "cool_off" => { const r = mayNow(act, { locked: S.locked, heldUntil: S.coolOffUntil, now: T_NOW() }); return r.ok ? "" : (r.why ?? ""); };
const heldNote = (why: string): string => (why === "locked" ? off(t("lock_done")) : why === "cool_off" ? wait(t("held_note", { when: whenOf(S.coolOffUntil) })) : "");
/** A step that needs a fresh check that it is the person: true when the check just passed for this very step. */
const fresh = (then: string): boolean => { if (S.stepup?.ok && S.stepup.then === then) { S.stepup = null; return true; } stepUp(then); return false; };
/** A place's own name for the Back arrow and Recent (NAVIGATION UPDATE 102.10); a chat, a sign-in page or a payment has none. */
const placeName = (address: string): string => { const [path = "", view] = address.split("?"), p = PAGES.find((x) => pagePath(x) === path); return p ? t(`page_${p}`) : path === "/" && !view ? t("page_overview") : ""; };
const wayLook = () => ({ t: (k: string) => t(k), word: "back", name: placeName });
/** How the page was opened, from the review panel: a link, an email, a notification, a QR code and a search result all build the path behind it. */
function arrived(page: Page): void {
  S.overlay = null; S.screen = page; draw();
  const behind = trail("account.lynkomni.com", screenPath()).slice(0, -1).map((address) => ({ address, copy: { ...Object.fromEntries(PLACE_KEYS.map((k) => [k, S[k]])), screen: PAGES.find((x) => pagePath(x) === address) ?? "overview" } as Place }));
  if (TRAIL) wayArrive(TRAIL, behind); draw();
}
function crumbs(): string {
  if (!signedIn()) return "";
  if (S.screen === "messages" && (S.pcThread || S.ppThread)) return "";   // an open chat has its own way back to all chats
  if (S.size === "phone") { const back = wayBackHtml(wayLook(), wayBackTo(TRAIL)); if (back) return back; }   // no browser bar here: the arrow says where it goes
  let steps: string[] = []; try { steps = trail("account.lynkomni.com", screenPath()); } catch { return ""; }
  const label = (p: string) => (p === "/" ? t("page_overview") : t(`page_${PAGES.find((x) => pagePath(x) === p) ?? "overview"}`));
  const sibs = siblings("account.lynkomni.com", screenPath()).filter((p) => PAGES.some((x) => pagePath(x) === p)).map((p) => ({ path: p, label: label(p) }));
  return breadcrumbBar(steps.map((p) => ({ path: p, label: label(p) })), S.size === "phone", t, { siblings: sibs, link: `https://account.lynkomni.com${screenPath()}` });
}
function securityCenter(now: number): string {
  const findings: { key: string; fix: string }[] = [];
  if (S.passkeys.length < 2 && !S.secondWay) findings.push({ key: "find_two_ways", fix: "passkey:add" });
  if (!S.advanced) findings.push({ key: "find_advanced", fix: "adv:on" });
  const checkup = `<div class="card wide"><h2>${esc(t("checkup_title"))}</h2>${heldNote(S.held)}${findings.length ? rows(findings.map((f) => kv(esc(t(f.key)), "", `<button class="secondary" data-act="${f.fix}">${esc(t("as_fix_this"))}</button>`))) : ok(t("checkup_all_good"))}</div>`;
  const cool = S.coolOffUntil > now ? `<div class="card wide">${noticeHtml(t, { level: "warning", text: t("cooloff_note", { when: whenOf(S.coolOffUntil) }) })}<div class="actions"><button class="secondary" data-act="notme">${esc(t("ntf_act_this_was_not_me"))}</button></div></div>` : "";
  const two = `<div class="card"><h2>${esc(t("two_ways_title"))}</h2>${S.passkeys.length > 1 || S.secondWay ? ok(t("two_ways_ok")) : wait(t("two_ways_one"))}</div>`;
  const lock = `<div class="card"><h2>${esc(t("lock_title"))}</h2>${S.locked ? `${off(t("lock_done"))}<p class="muted">${esc(t("unlock_note"))}</p><div class="actions"><button class="primary" data-act="lock:undo">${esc(t("unlock"))}</button></div>` : `<p class="muted">${esc(t("lock_body"))}</p><div class="actions"><button class="primary" data-act="lock:start">${icon("ui-lock")}<span>${esc(t("lock_title"))}</span></button></div>`}</div>`;
  const adv = `<div class="card"><h2>${esc(t("adv_title"))}</h2><p class="muted">${esc(t("adv_body", { days: n(coolOffSeconds(true) / DAY), days2: n(contactWaitSeconds(true) / DAY) }))}</p>${S.advanced ? `${ok(t("adv_on"))}<div class="actions"><button class="secondary" data-act="adv:off">${esc(t("turn_off"))}</button></div>` : S.passkeys.length < 2 ? wait(t("adv_needs_two")) : `<div class="actions"><button class="primary" data-act="adv:on">${esc(t("turn_on"))}</button></div>`}</div>`;
  const staff = `<div class="card"><h2>${esc(t("staff_title"))}</h2>${rows([kv(esc(t("staff_line", { what: t("page_billing"), ref: SAMPLE_CASES[0] as string })), esc(whenOf(now - 4 * DAY)))])}</div>`;
  const succ = `<div class="card">${comingSoon(t("successor_title"), t, null, S.notified.has(t("successor_title")))}<p class="muted">${esc(t("successor_note"))}</p></div>`;
  return `${checkup}${cool}${two}${lock}${adv}${staff}${succ}`;
}
/** Why a trip is not shared: this browser may not tell where it is. */
function shareNoHtml(): string {
  const text = `${t("pm_k_location")}: ${t(`pm_st_${S.shareNo}`)}`;
  return S.shareNo === "ask" ? noticeHtml(t, { level: "info", text, how: t("pm_change_ask"), cls: "gap" }) : noticeHtml(t, { level: "error", text, how: t("pm_change_blocked"), cls: "gap" });
}
function notificationSettings(): string {
  const sw = (act: string, on: boolean, label: string, locked = false) => `<label class="switch"><input type="checkbox" data-act="toggle:${act}"${on ? " checked" : ""}${locked ? ' disabled data-why="shown"' : ""}><span>${esc(label)}</span></label>`;
  const chans: Sent["channel"][] = ["push", "email", "text", "bell"];
  const grid = AREAS.map((a) => { const locked = a === "security" || a === "safety"; return kv(`${esc(t(`ntf_area_${a}`))}${locked ? `<span class="sub">${esc(t("nset_locked"))}</span>` : ""}`, `<span class="wrapline">${chans.map((c) => sw(`grid:${a}:${c}`, locked || !S.nset.off.includes(`${a}:${c}`), t(`msg_ch_${c}`), locked)).join("")}</span>`); });
  const lockChoice = (["neutral", "full", "none"] as const).map((m) => `<button type="button" class="chipbtn${S.nset.lock === m ? " on" : ""}" aria-pressed="${S.nset.lock === m}" data-act="nset:lock:${m}">${esc(t(`nset_lock_${m}`))}</button>`).join("");
  const deputy = S.nset.deputy ? `${ok(t("nset_deputy_on", { name: t("role_manager"), when: dateOf(S.nset.deputy) }))}<div class="actions"><button class="secondary" data-act="nset:enddeputy">${esc(t("nset_end"))}</button></div>` : `<div class="actions"><button class="secondary" data-act="nset:deputy">${esc(t("nset_deputy_set"))}</button></div>`;
  const reminders = S.nset.reminders.length ? rows(S.nset.reminders.map((r) => kv(esc(t("remind_sample")), esc(whenOf(r.at)), `<button class="secondary" data-act="nset:snooze:${r.id}">${esc(t("ntf_act_snooze"))}</button><button class="secondary" data-act="nset:done:${r.id}">${esc(t("ntf_act_done"))}</button>`))) : "";
  const me = loadPrefs();   // Sounds and vibration: one choice for every device and page (catalog/sounds.v1.json)
  const vol = (["low", "medium", "high"] as const).map((v) => `<button type="button" class="chipbtn${me.volume === v ? " on" : ""}" aria-pressed="${me.volume === v}" data-act="nset:vol:${v}">${esc(t(`snd_vol_${v}`))}</button>`).join("");
  const sounds = `<div class="card"><h2>${esc(t("snd_title"))}</h2>${rows([sw("snd:tones", me.tones, t("snd_tones")), sw("snd:vibration", me.vibration, t("snd_vibration")), sw("snd:notification_sounds", me.notification_sounds, t("snd_notifications"))])}<div class="nfilters" role="group" aria-label="${esc(t("snd_volume"))}">${vol}</div><p class="muted">${esc(t("snd_note"))}</p></div>`;
  pmLoad();
  return `${pageTitle("notifications")}<div class="cards">
    <div class="card wide"><ul class="pm-list" role="list">${accessRowHtml(t, "notifications", PM_STATES["notifications"] ?? "ask")}</ul></div>
    <div class="card">${awayCardHtml(shownLines(), S.lastOpened, t, { time: (ms) => clock(ms), num: (n) => new Intl.NumberFormat(S.lang).format(n) })}</div>
    <div class="card">${healthCardHtml(NOTE_HOST, t, { lang: S.lang })}<div class="actions"><button class="secondary" data-act="go:device">${esc(t("nx_d_set"))}</button></div></div>
    <div class="card">${muchCardHtml(NOTE_HOST, t, S.lines, S.lang)}</div>
    <div class="card wide"><h2>${esc(t("nset_grid"))}</h2>${rows(grid)}<p class="muted">${esc(t("security_always"))}</p></div>
    <div class="card">${mayCardHtml([["b1", t("shop_name")], ["b2", t("client_pharmacy")]].map(([id, name]) => ({ id: id ?? "", name: name ?? "", offers: !S.nset.muted.includes(id ?? "") })), t, "toggle:biz")}</div>
    <div class="card"><h2>${esc(t("quiet_hours"))}</h2>${rows([sw("pause", S.nset.paused, t("nset_pause")), sw("dnd", S.nset.dnd, t("nset_dnd")), sw("summary", S.nset.summary, t("nset_summary"))])}${S.nset.paused ? `<p class="muted">${esc(t("nset_paused"))}</p>` : ""}<p class="muted">${esc(t("quiet_hours_line", { start: clock(Date.UTC(2026, 0, 1, 22)), end: clock(Date.UTC(2026, 0, 1, 7)) }))}</p></div>
    ${sounds}
    <div class="card wide">${soundChoiceHtml(SOUND_HOST, t, icon, S.lang)}</div>
    <div class="card"><h2>${esc(t("nset_lock"))}</h2><div class="nfilters" role="group" aria-label="${esc(t("nset_lock"))}">${lockChoice}</div></div>
    <div class="card">${diaryCardHtml(S.lines.slice().reverse().map((l) => ({ title: t(l.title), group: noticeSound(l.kind), at: l.at })), t, { time: (ms) => clock(ms), group: (g) => t(SOUND_GROUP[g] ?? "sy_g_other") })}</div>
    <div class="card">${copyCardHtml("Ama", MORE.copy, t)}</div>
    <div class="card">${pauseCardHtml([{ id: "r1", title: t("remind_sample"), stopped: MORE.stopped.includes("r1") }], t)}</div>
    <div class="card"><h2>${esc(t("nset_deputy"))}</h2><p class="muted">${esc(t("nset_deputy_body"))}</p>${deputy}</div>
    <div class="card"><h2>${esc(t("nset_remind"))}</h2>${reminders}<div class="actions"><button class="secondary" data-act="nset:remind">${icon("ui-plus")}<span>${esc(t("nset_remind_add"))}</span></button></div>${S.nset.reminders.length ? `<p class="muted">${esc(t("nx_o_kept"))}</p>` : ""}</div>
  </div>`;
}
/** LynkAssist's chat (ts/src/rianview.ts) for a person, from the page's later part; its models are a sample here, its ready answers are the real ones. */
const RO: RianDemo = madeLater<RianDemo>((): RianDemo => new (late<typeof RianDemo>("RianDemo"))({ t, icon, picture: (place) => chatPictureHtml(CHAT, "assistant", place), day: new Date(T_NOW() * 1000).toISOString().slice(0, 10),
  number: (n) => new Intl.NumberFormat(locale()).format(n), dayText: (d) => new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(d)), lang: () => S.lang, langName: () => PACKS[S.lang]?.native ?? S.lang,
  country: () => S.country, online: () => S.link !== "offline", redraw: () => roDraw(), run: (a) => act(a), ready: () => knowledge(), role: () => "person", waits: () => trackWaits(), memory: { lines: () => (MDP.memoryOn ? MD_MEM.map((m) => (m.own ? m.what : t(m.what))) : []), keep: (text) => mdKeep(text), forget: (x) => { MD_MEM = MD_MEM.filter((m) => (m.own ? m.what : t(m.what)) !== x); }, on: () => MDP.memoryOn, turn: (on) => { MDP.memoryOn = on; } }, plan: "free", trade: () => "person", canRead: ["message"] }));
function roDraw(): void { const f = document.activeElement as HTMLTextAreaElement | null, id = f?.id ?? "", at = f && "selectionStart" in f ? f.selectionStart : null; draw(); if (!id.startsWith("rn-")) return; const n = document.getElementById(id) as HTMLTextAreaElement | null; n?.focus({ preventScroll: true }); if (n && at !== null) n.setSelectionRange(at, at); }
const roHtml = (): string => { if (lateReady()) return RO.html(); whenLate(() => { if (S.screen === "assist") draw(); }); return skeletonHtml("list", t("loading")); };
const ASSIST_DEMO: Record<string, string> = { change_language: "ah_demo_lang", lock_everything: "lock_title" };
function assistPage(): string {
  const now = Date.now();
  const pend = S.pendingAssist;
  const card = pend ? confirmCard({ what: t(ASSIST_DEMO[pend] ?? pend), d: decide(pend, { role: "person", fresh_check: S.assistFresh }) }, t, icon) : `<div class="actions">${Object.entries(ASSIST_DEMO).map(([id, key]) => `<button class="secondary" data-act="assistc:${id}">${icon("product-assist")}<span>${esc(t(key))}</span></button>`).join("")}</div>`;
  const last = S.history[0];
  const rec = last && last.ran && !pend ? receipt({ what: t(ASSIST_DEMO[last.action] ?? last.action), undoable: last.action === "change_language" && !last.undone, secondsLeft: Math.max(0, 30 - Math.round((now - last.at) / 1000)) }, t, icon) : "";
  const list = S.history.length ? rows(S.history.map((h) => kv(esc(t(ASSIST_DEMO[h.action] ?? h.action)), esc(whenOf(h.at / 1000)), h.undone ? off(t("undone")) : h.ran ? ok(t("done")) : off(t(h.why))))) : `<p class="muted">${esc(t("ah_empty"))}</p>`;
  return `${pageTitle("assist")}${roHtml()}<div class="cards"><div class="card wide">${card}${rec}</div><div class="card wide"><h2>${esc(t("ah_title"))}</h2>${list}<p class="suggested">${esc(t("suggested_by_assist"))}</p></div></div>`;
}
function cardsByGroup(): string {
  if (S.realUser) return `<div class="card">${comingSoon("LynkVCard", t, statePic("coming_soon"), S.notified.has("LynkVCard"))}</div>`;
  const cards = [{ group: "prepaid", tier: "edge", last4: "4242" }, { group: "credit", tier: "hub", last4: "1881" }];
  const groups = ["prepaid", "debit", "credit"].filter((g) => cards.some((c) => c.group === g));
  return `<div class="card wide"><h2>${esc(t("cards_title"))}</h2>${groups.map((g) => `<h3>${esc(t(`card_${g}`))}</h3>${rows(cards.filter((c) => c.group === g).map((c) => kv(esc(t("card_line", { name: cardPlanName(c.group, c.tier), last4: c.last4 })), S.locked ? wait(t("card_freeze_sent")) : ok(t("st_confirmed")))))}${g === "credit" ? `<p class="muted">${esc(t("credit_note"))}</p>` : ""}`).join("")}<div class="actions"><button class="secondary" data-act="go:cards">${esc(t("page_cards"))}</button></div></div>`;
}
function doLock(by: "in_person" | "not_me" | "assist"): void {
  S.locked = true; S.sessions = S.sessions.slice(0, 1);
  record("EverythingLocked", "server", { by, sessions_ended: true, cards: "freeze_sent", keys: "paused", shares_kept: S.shares.length });
  if (by === "not_me") record("NotMeReported", "server", { rolled_back: ["sessions", "contact_change"] });
  S.contactChange = null; tell("everything_locked", "lock_done"); TRAIL?.clear("lock_everything");   // nothing behind, and Recent is forgotten
}

// ---------------------------------------------------------------- navigation
const signedIn = (): boolean => !["signin", "signup", "recover", "authorize", "code", "showpass"].includes(S.screen);
/** The personal account frame (INTERFACE UPDATE 73.9): the five places, the pages of the open one, the one Scan and the pay focus
 *  frame are drawn only by ts/src/personframe.ts on catalog/person-app.v1.json. */
// Saved posts (section 7): LynkBlog posts kept on this device (ts/src/savedposts.ts); the sample's packs and the cloud's later
// answers are made by the real LynkBlog engine (tools/saved_sample.mjs), each text as its word name in web/blog.
const SHELF = new SavedShelf();
const SPV = { open: null as string | null, told: null as null | { level: "success" | "error"; word: string } };
const SP_OFFERED = SP_SAMPLE.offered as unknown as readonly BlSaved[];
const spAnswer = (p: BlSaved): SpAnswer => ((SP_SAMPLE.later as unknown as Record<string, SpAnswer>)[p.key] ?? { state: "current" });
const spView = () => ({ shelf: SHELF, online: S.link !== "offline", open: SPV.open, offered: SP_OFFERED, told: SPV.told });
const spLook = (): SpLook => ({ t, esc, icon, tx: (s) => (/^lb_s[12]?_[a-z0-9_]+$/.test(s) ? t(s) : s), btn: { primary: "primary", secondary: "secondary" },
  date: (ms) => dateOf(ms / 1000), num: (n) => { try { return new Intl.NumberFormat(locale()).format(n); } catch { return String(n); } }, tier: (id) => (id ? t(`plan_${id}`) : ""),
  usd: (c) => { try { return new Intl.NumberFormat(locale(), { style: "currency", currency: "USD" }).format(c / 100); } catch { return `USD ${(c / 100).toFixed(2)}`; } } });
// My checks (LynkCheck, blueprint 117.6): sample checks of this person; in use the cloud sends them (services/check_cases.py mine)
const mcDay = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const mcPassed = (...steps: string[]) => steps.map((step) => ({ step, result: "passed" as const }));
const MCK = new MyChecks([
  { id: "c1", name: "Mama's Kitchen", handle: "mamas.kitchen", why: "mc_eg_ride", months: 12, fee: 0, steps: [{ step: "identity", result: "waiting" }, { step: "reference", result: "waiting" }], reuse: ["identity"], state: "asked", looked: 0 },
  { id: "c2", name: "Hillside Homes", handle: "hillside.homes", why: "mc_eg_home", months: 6, fee: 66, steps: [...mcPassed("identity"), { step: "address", result: "not_passed", fix: "recent_paper" }], reuse: [], state: "not_passed", looked: 2 },
  { id: "c3", name: "City Pharmacy", handle: "city.pharmacy", why: "mc_eg_job", months: 12, fee: 0, steps: mcPassed("identity", "right_to_work", "qualification"), reuse: [], state: "passed", looked: 3, until: mcDay(410) },
  { id: "c4", name: "Blue Bird School", handle: "bluebird.school", why: "mc_eg_job", months: 12, fee: 0, steps: [...mcPassed("identity"), { step: "child_clearance", result: "please_check" }], reuse: [], state: "review", looked: 1 },
], () => mcDay(3), (c) => (c.id === "c3" ? mcDay(365) : null),
  { detail: "address", who: [{ id: "u1", name: "City Pharmacy" }, { id: "u2", name: "Hillside Homes" }], on: [] },
  [{ kind: "check_request", at: mcDay(0), name: "Mama's Kitchen" }, { kind: "check_dispute_open", at: mcDay(-1), day: mcDay(3) }, { kind: "check_not_passed", at: mcDay(-6) }, { kind: "check_paper_ending", at: mcDay(-9), day: mcDay(21) }],
  new YesAnswer((code) => { const q = { ADUT: { question: "adult", can: true }, WXRK: { question: "work", can: true }, QUAL: { question: "qualified", can: false } }[code.slice(0, 4)]; return q ? { name: "Corner Shop", handle: "corner.shop", country: S.country === "sample" ? "" : S.country, ...q } : null; }, () => true, ["ADUT-2345-6789", "WXRK-2345-6789", "QUAL-2345-6789"]));   // sample codes ADUT, WXRK and QUAL; in use the cloud reads the code (services/check_yes.py)
if (/^#join=[\w-]{8,64}$/.test(location.hash)) pcLink(location.hash.slice(6));
MCK.yes.typed = ynFromLink(location.hash);   // a business's Check button brings the code along; the person still sees who asks and says yes
const mcLook = (): McLook => ({ t, esc, icon, prefix: "mc:", usd: spLook().usd, lang: isTest() ? "en" : S.lang, day: (iso) => dateOf(Date.parse(iso) / 1000) });
// My votes (LynkVote, VOTE UPDATE 68.14): sample votes of this person; in use the cloud sends them (services/vote_voter.py mine)
const MV = new MyVotes([
  { id: "v1", title: "av_eg_chair", from: "Hillside Cooperative", when: "open", opens: Date.now() - 86_400_000, closes: Date.now() + 2 * 86_400_000, voted: false, again: true, receipt: null, results: false },
  { id: "v2", title: "av_eg_sunday", from: "Blue Bird School", when: "open", opens: Date.now() - 86_400_000, closes: Date.now() + 86_400_000, voted: true, again: true, receipt: "3f9a0c2e81bd4476a90e5b1c7d2f6083", results: false },
  { id: "v3", title: "av_eg_project", from: "Green Market", when: "closed", opens: Date.now() - 20 * 86_400_000, closes: Date.now() - 12 * 86_400_000, voted: true, again: true, receipt: null, results: true }]);
const mvLook = (): MvLook => ({ t, esc, icon, prefix: "mv:", when: (at) => dateOf(at / 1000) }), mvIn = (x: MvVote): MvVote => ({ ...x, title: t(x.title) });
const mvPage = (): string => myVotesHtml(Object.assign(Object.create(MV) as MyVotes, { list: MV.list.map(mvIn) }), mvLook());
// My learning (LynkAcademy, ACADEMY UPDATE 78.4): a sample business's courses for this person; in use the cloud sends them
const ptCash = (minor: number, cur: string): string => { try { return new Intl.NumberFormat(locale(), { style: "currency", currency: cur }).format(minor / 100); } catch { return `${cur} ${(minor / 100).toFixed(2)}`; } };
const lvDay = (): string => new Date(T_NOW() * 1000).toISOString().slice(0, 10);
const LV: LearnView = madeLater((): LearnView => new (late<typeof LearnView>("LearnView"))({ t, icon: (id) => icon(id), today: lvDay, lang: () => (isTest() ? "en" : S.lang), prefix: "al:", online: () => S.link !== "offline", now: () => Date.now() }, late<typeof acSample>("acSample")(lvDay()), "amina"));
// My points, stamps, rewards and clubs (LynkRewards, SERVICES UPDATE 67.4): a sample café and pharmacy; in use the cloud sends them (services/rewards.py mine)
const mrDec = (): number => new Intl.NumberFormat("en", { style: "currency", currency: pack().currency }).resolvedOptions().maximumFractionDigits ?? 2;
const mrMoney = (n: number): string => new Intl.NumberFormat(locale(), { style: "currency", currency: pack().currency }).format(n / 10 ** mrDec());
const MR: MyRewards = madeLater((): MyRewards => new (late<typeof MyRewards>("MyRewards"))({ t, icon: (id) => icon(id), today: lvDay, lang: () => (isTest() ? "en" : S.lang), prefix: "mr:", online: () => S.link !== "offline", money: mrMoney }, late<typeof rwSample>("rwSample")(lvDay(), mrDec() ? 10 ** mrDec() : 100), "amina"));
// Gift cards, store credit, orders waiting and scan and pay yourself (SERVICES UPDATE 67.2): a sample; in use the cloud answers (services/wallet.py)
/** A fair draw from 0 up to n - 1 (n at most 256): a number that is too big is drawn again. This page does not carry ts/src/emulator.ts. */
const wlDraw = (n: number): number => { const b = new Uint8Array(1); for (;;) { crypto.getRandomValues(b); const v = b[0]! >>> (n === 1 ? 8 : 8 - (32 - Math.clz32(n - 1))); if (v < n) return v; } };
const wlDigits = (): string => Array.from({ length: WALLET.show.digits }, () => wlDraw(10)).join("");
const wlGo = (to: "shopping" | "pay" | boolean): void => { if (to === "shopping" || to === "pay") S.screen = to; draw(); };
let WL_CAM: ScanCam | null = null;
const MW: MyWallet = madeLater((): MyWallet => new (late<typeof MyWallet>("MyWallet"))({ t, icon: (id) => icon(id), today: lvDay, lang: () => (isTest() ? "en" : S.lang), prefix: "wl:", online: () => S.link !== "offline", money: mrMoney }, {
  me: () => ({ name: MNS.display(), username: "grace.k", checked: MNS.d.mark && MNS.d.checked }), code: wlDigits, gift: () => Array.from({ length: 24 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[wlDraw(31)]).join(""), look: () => wlDraw(WALLET.scan_pay.check_one_in_default) === 0,
  later: (fn) => { window.setTimeout(() => { fn(); if (S.screen === "shopping") draw(); }, 1500); },
  camera: () => (WL_CAM ??= new ScanCam(PM_GATE, (text) => { MW.read(text); draw(); }, () => draw(), "wlVideo", readBar)).view(), pay: (total, shop) => { S.pay = { step: "review", way: "", ref: `trip-${Date.now()}`, at: 0, trip: shop, amount: total }; } }, late<typeof wlSample>("wlSample")(mrDec() ? 10 ** mrDec() : 100)));
// My expenses for the business they work for (OFFICE UPDATE 66.10): a sample employer on LynkAcc's own expense engine
const XP: MyExpenses = madeLater((): MyExpenses => new (late<typeof MyExpenses>("MyExpenses"))({ ...OWN_LOOK, today: lvDay, prefix: "xp:", money: mrMoney, decimals: mrDec }, late<typeof xpSample>("xpSample")(lvDay(), 10 ** mrDec(), pack().currency, t), "me"));
// Documents to sign or read (LynkFiles, 69.7): a sample; in use the cloud sends them and writes every signature
const MDS: MyDocuments = madeLater((): MyDocuments => { const s = late<typeof dsSample>("dsSample")(lvDay(), t); return new (late<typeof MyDocuments>("MyDocuments"))({ ...OWN_LOOK, prefix: "ds:", code: () => BigInt(`${wlDigits()}${wlDigits()}`.slice(0, 12)), download: (d) => deliverOutput({ title: d.title, about: [d.from], file: d.title, lang: isTest() ? "en" : S.lang, dir: document.querySelector("#display")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr", sections: [{ heading: "", lines: d.pages }] }, "pdf") }, s.docs, s.sign, "me"); });
// My work (SIX SERVICES UPDATE 69.14): the frozen view the business's LynkHR and LynkAttend give (ts/src/workdoor.ts); a sample until a business adds the person
const MWK: MyWork = madeLater((): MyWork => { const s = late<typeof MW_SAMPLE>("MW_SAMPLE"); return new (late<typeof MyWork>("MyWork"))({ ...OWN_LOOK, today: lvDay, prefix: "mw:" }, late<typeof mwAhead>("mwAhead")({ today: s.today, view: s.view as unknown as MwView }, lvDay())); });
// This device (LITE UPDATE 96): what the page keeps here is read from the browser; the services and this month's data are a sample
const MDV: MyDevice = madeLater((): MyDevice => new (late<typeof MyDevice>("MyDevice"))({ ...OWN_LOOK, today: lvDay, prefix: "dv:", light: () => (S.mode === "lite" ? "on" : S.fullMode ? "off" : "auto"), setLight: (v) => { S.mode = v === "on" ? "lite" : S.mode === "lite" ? "" : S.mode; S.fullMode = v === "off"; },
  kept: () => ({ essential: keptBytes("essential"), your_choice: keptBytes("your_choice"), files: new Blob([document.documentElement.outerHTML]).size }), waiting: () => S.pending, clear: () => { clearMySettings(); }, keep: (v) => keepValue("lynkomni.data.v1", v), read: () => keptValue("lynkomni.data.v1") },
  ([["LynkBooking", 1_900_000, "here", 0], ["LynkChat", 1_100_000, "here", 0], ["LynkSurvey", 800_000, "away", 0], ["LynkVote", 1_400_000, "away", 0], ["LynkAcademy", 2_300_000, "away", 0]] as const).map(([name, bytes, state, unsent]) => ({ id: name.toLowerCase(), name, plain: namePair(name, t).sub, bytes, state, unsent })).sort((a, b) => a.name.localeCompare(b.name)),
  { month: lvDay().slice(0, 7), by: { pages: 31_400_000, pictures: 46_200_000, messages: 3_100_000, updates: 6_800_000 }, wifi: 210_000_000 }));
/** This device from setting it up to giving it away (NOTICE points 142 to 147). CARE_TRY: the review panel plays what a real device would say. */
let CARE_TRY = "";
const CARE_LOOK = { host: null as unknown as NoticeHost, redraw: () => { if (S.screen === "device" || S.screen === "overview") draw(); }, online: () => S.link !== "offline", waiting: () => S.pending, sendNow: () => { window.setTimeout(() => { S.pending = 0; CARE_LOOK.redraw(); }, 1200); }, day: (iso: string) => dateOf(Date.parse(`${iso}T12:00:00Z`) / 1000),
  num: (n: number) => new Intl.NumberFormat(locale()).format(n), today: lvDay, home: () => CARE_TRY !== "away" && (Intl.DateTimeFormat().resolvedOptions().timeZone === pack().tz || CARE_TRY === ""), light: () => S.mode === "lite",
  line: (): "wifi" | "mobile" | null => { const c = (navigator as { connection?: { type?: string } }).connection?.type; return CARE_TRY === "away" ? "mobile" : c === "cellular" ? "mobile" : c === "wifi" ? "wifi" : null; },
  open: async (step: string) => { if (step === "notifications") { await NOTE_HOST.allow(); return; } if (step === "test") { void NOTE_HOST.test(t, "/device").then(() => draw()); return; } if (step === "install") { NOTE_HOST.act("nc:install:full", t); return; } if (step === "sounds") act("go:notifications"); else { draw(); document.querySelector("#display .dv")?.scrollIntoView({ block: "start" }); } },
  lightDay: (on: boolean) => { if (on) { S.mode = "lite"; } else if (S.mode === "lite") S.mode = ""; }, ending: undefined as { browser: string; below: number; on: string }[] | undefined,
  /** The order is the register's: what was sent out is over, then every trace of the person leaves this browser. */
  give: async (step: string) => {
    if (step === "notifications") { const r = await noticeReg(); await takeBackOutside(r as never); try { await (await (r as { pushManager?: PushManager } | null)?.pushManager?.getSubscription())?.unsubscribe(); } catch { /* none was made here */ } }
    else if (step === "sounds" || step === "choices") { clearMySettings(); } else if (step === "drafts") forgetVisit([]);
    else if (step === "sign_out") { record("SessionRevoked", "server", { by: "self" }); TRAIL?.clear("sign_out"); }
  } };
const CARE: DeviceCare = madeLater((): DeviceCare => { CARE_LOOK.host = NOTE_HOST; return new (late<typeof DeviceCare>("DeviceCare"))(CARE_LOOK as never); });
const careLine = (): string => { if (!lateReady()) { whenLate(() => { if (S.screen === "overview") draw(); }); return ""; } const line = late<typeof deviceLineHtml>("deviceLineHtml")(CARE, CARE_LOOK as never, t); return line ? `<div class="cards"><div class="card wide">${line}</div></div>` : ""; };
const careCards = (): string => `<div class="cards"><div class="card">${late<typeof setupCardHtml>("setupCardHtml")(CARE, t)}</div><div class="card">${late<typeof lightDayHtml>("lightDayHtml")(CARE, t)}</div></div>`;
function careTry(v: string): void {
  CARE_TRY = v; const d = (NOTE_HOST.c.device ??= {}); delete d.lost; delete d.old_said; delete d.day_said; delete d.day; if (S.mode === "lite") S.mode = ""; CARE_LOOK.ending = v === "old" ? [{ browser: "chromium", below: 9999, on: new Date((T_NOW() + 120 * DAY) * 1000).toISOString().slice(0, 10) }, { browser: "firefox", below: 9999, on: new Date((T_NOW() + 120 * DAY) * 1000).toISOString().slice(0, 10) }, { browser: "safari", below: 9999, on: new Date((T_NOW() + 120 * DAY) * 1000).toISOString().slice(0, 10) }] : undefined;
  if (v === "lost") d.lost = T_NOW(); if (v === "waiting") S.pending = Math.max(S.pending, 2); S.screen = "device"; S.overlay = null; whenLate(() => { CARE.giving = v === "waiting" ? "sure" : ""; draw(); }); draw();
}
// My bets (BETTING UPDATE 86): a person's own tickets, codes for the counter, limits and breaks; sample games and tickets, and the operator writes every answer
let BF_MADE: { country: string; view: BetSelfView } | null = null;
function bfView(): BetSelfView {
  if (BF_MADE?.country === S.country) return BF_MADE.view; BF_MADE?.view.quiet();
  const cur = pack().currency, dec = new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2, unit = 10 ** dec * (dec ? 1 : 100), k = late<typeof bfSample>("bfSample")(T_NOW, unit, betAdultAge(null));
  const view = new (late<typeof BetSelfView>("BetSelfView"))(k, { ...OWN_LOOK, prefix: "bf:", classes: { primary: "primary", secondary: "secondary" }, money: (n) => new Intl.NumberFormat(locale(), { style: "currency", currency: cur }).format(n / 10 ** dec), when: dateOf, hour: (x) => new Intl.DateTimeFormat(locale(), { timeStyle: "short" }).format(x * 1000), days: (n) => new Intl.NumberFormat(locale(), { style: "unit", unit: "day", unitDisplay: "long" }).format(n), ready: () => !S.realUser, chip: (s) => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>` }, true);
  k.keep("SAMPLEWIN1"); k.keep("SAMPLEWAIT"); BF_MADE = { country: S.country, view }; return view;
}
// Pay a provider (PAY A PROVIDER UPDATE 85): sample providers whose names say so; in use the offers are the providers' own and the cloud writes every answer
let ES_MADE: { country: string; view: EssentialView } | null = null;
function esView(): EssentialView {
  if (ES_MADE?.country === S.country) return ES_MADE.view;
  const cur = pack().currency, places = (c: string): number => new Intl.NumberFormat("en", { style: "currency", currency: c }).resolvedOptions().maximumFractionDigits ?? 2, unit = 10 ** places(cur) * (places(cur) ? 1 : 100);
  const k = new (late<typeof LiveEssential>("LiveEssential"))(late<typeof esSample>("esSample")(S.country, cur, unit, Math.floor(T_NOW() / DAY), () => "delivered", DATA.packOrder.filter((c) => c !== S.country && !(DATA.packs[c] as CountryPack).sample)), "me", T_NOW, (from, to, at) => { const num = sampleQuote(from, to, 1_000_000); return num ? { num, den: 1_000_000, source: "sample", at } : null; }, { ready: () => !S.realUser });
  k.save("Home", { service: "power_token", provider: "sp", country: S.country, detail: "79927398713" }); k.save("Home bill", { service: "power_bill", provider: "sp", country: S.country, detail: "20260101" }, true);
  const view = new (late<typeof EssentialView>("EssentialView"))(k, { ...OWN_LOOK, prefix: "es:", country: () => S.country, now: T_NOW, money: (n, c) => new Intl.NumberFormat(locale(), { style: "currency", currency: c }).format(n / 10 ** places(c)), decimals: places,
    phone: (id, label, country) => phoneFieldHtml(wyFieldCtx(), { id, label, country, digits: WY_FIELDS[id] ?? "" }), number: (id) => WY_FULL[id] || null, chip: (s) => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`,
    receipt: (b, rows) => deliverOutput({ title: t(`es_s_${b.quote.ask.service}`), about: [new Intl.DateTimeFormat(locale(), { dateStyle: "long", timeStyle: "short" }).format(b.delivered_at! * 1000), t("es_not_tax")], sections: [{ heading: t("es_receipt"), lines: rows.map((r) => `${r[0]}: ${r[1]}`) }], lang: isTest() ? "en" : S.lang, dir: document.documentElement.dir === "rtl" ? "rtl" : "ltr", file: `${t("es_receipt")} ${b.id}` }, "pdf"),
    pay: (_b, answer) => { setTimeout(() => answer(!S.payRefused), 1200); }, stepUp: (then) => then(), abroad: { countries: () => DATA.packOrder.map((c) => [c, wyFieldCtx().countryName(c)] as const).sort((a, b) => a[1].localeCompare(b[1], locale())), mine: () => pack().currency } });
  ES_MADE = { country: S.country, view }; return view;
}
// My receipts (EMULATOR UPDATE 70.16): a sample; in use the cloud answers a scanned code (services/person_side.py keep) and sends the person's own
let RP_ASKED = 0;
/** Where the person is now, once, through the one gate; the position goes nowhere but into the address they are writing. */
async function hereNow(): Promise<{ pin: readonly [number, number] } | { why: string }> {
  const no = async (): Promise<{ why: string }> => ({ why: `${t("pm_k_location")}: ${t(`pm_st_${await accessState("location")}`)}. ${t("pm_in_choose_place")}` });
  if ((await PM_GATE.need("location")) !== "use") return no();
  return new Promise((done) => { const stop = watchPlace((f) => { stop(); done({ pin: f.at }); }, () => { stop(); void no().then(done); }); });
}
const MAD: MyAddresses = madeLater((): MyAddresses => new (late<typeof MyAddresses>("MyAddresses"))({ t: (k, x) => t(k, x), icon: (id) => icon(id), prefix: "ad:", online: () => S.link !== "offline", draw: () => draw(), here: hereNow }, TKD.addresses));
const RPV: MyReceipts = madeLater((): MyReceipts => { const cash = (n: number, cur: string): string => new Intl.NumberFormat(locale(), { style: "currency", currency: cur }).format(n / 10 ** mrDec()), rows = late<typeof rpSample>("rpSample")(lvDay(), 10 ** mrDec(), pack().currency, t);
  const fresh = (): RpRow => ({ ...late<typeof rpSample>("rpSample")(lvDay(), 10 ** mrDec(), pack().currency, t)[0]!, id: `n${++RP_ASKED}`, number: `A-${430 + RP_ASKED}`, day: lvDay() });
  return new (late<typeof MyReceipts>("MyReceipts"))({ ...OWN_LOOK, prefix: "rp:", money: cash, keep: (code) => (code.startsWith("SAMPLE-LATE") ? "waiting" : code.length < 4 ? "ended" : fresh()),
    expense: (r) => XP.fromReceipt(r.shop, r.day, r.total, r.number), download: (r) => deliverOutput(late<typeof rpDoc>("rpDoc")(r, t, cash, isTest() ? "en" : S.lang, document.querySelector("#display")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr"), "pdf") }, rows); });
// Your names (REAL NAME UPDATE 103): a sample; in use the cloud answers (identity/account.py) and the legal name comes from the vault for this person alone
// The person's own picture, ideas and ratings (ts/src/myown.ts); in use the cloud scans the picture (services/images.py) and keeps the ideas
setMenuViewer({ id: "me", recent: true });   // MENU ORDER: a person's own pins and Recent, with their own switch
const OWN_LOOK: OwnLook = { t, icon: (id) => icon(id), lang: () => (isTest() ? "en" : S.lang), online: () => S.link !== "offline", chip: (s) => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`, later: (fn) => { setTimeout(fn, 3000); }, draw: () => draw() };
const MPIC: MyPicture = madeLater((): MyPicture => { late<typeof setBrandPlaceholders>("setBrandPlaceholders")({ person: DATA.icons["ui-user"] ?? "", business: "", cover: "", edit: DATA.icons["ui-edit"] ?? "" }); return new (late<typeof MyPicture>("MyPicture"))(OWN_LOOK, () => MNS.display()); });
const IDH: IdeasHost = madeLater((): IdeasHost => late<typeof ownSample>("ownSample")(new (late<typeof IdeasHost>("IdeasHost"))("me", () => ({ service: "lynkomni", language: isTest() ? "en" : S.lang, country: S.country }), (k) => EN[k] ?? k, T_NOW() * 1000), (k) => EN[k] ?? "", T_NOW()));
const MIDEAS: MyIdeas = madeLater((): MyIdeas => new (late<typeof MyIdeas>("MyIdeas"))(OWN_LOOK, IDH, late<typeof ownServices>("ownServices"))), LEAVE: Leaving = madeLater((): Leaving => new (late<typeof Leaving>("Leaving"))(OWN_LOOK, IDH));
// LynkChat for people (CHAT step 2): friends, family and groups on Messages; a practice version until its gates are done
const PP_NAMES: Readonly<Record<string, string>> = { "aline.m": "Aline", "ben.k": "Ben", "mum.w": "Marie", "sam.o": "Sam" };
const ppDec = (cur: string): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const PPL: PeopleView = madeLater((): PeopleView => new (late<typeof PeopleView>("PeopleView"))({ money: (n, cur) => { try { return new Intl.NumberFormat(locale(), { style: "currency", currency: cur }).format(n / 10 ** ppDec(cur)); } catch { return `${cur} ${n}`; } }, parse: (x) => ckParseAmount(x, mrDec()), phone: { id: "ppPhone", html: (label) => phoneFieldHtml(wyFieldCtx(), { id: "ppPhone", label, country: S.country, digits: WY_FIELDS["ppPhone"] ?? "" }), value: () => WY_FIELDS["ppPhone"] ?? "" }, currency: () => pack().currency, unit: () => 10 ** mrDec(), names: (x) => { try { return new Intl.ListFormat(locale(), { type: "unit", style: "short" }).format(x); } catch { return x.join(", "); } }, day: (d) => dateOf(Date.parse(`${d}T12:00:00Z`) / 1000), ...pcLook(), t: (k, v) => t(k, v), prefix: "pp:", me: () => S.signUp.username || "grace.k", online: pcOnline, now: () => Math.floor(Date.now() / 60_000), again: () => { S.ppThread = PPL.open; draw(); if (PPL.jump) { PPL.jump = false; document.querySelector(".pp .ch-msgs")?.scrollIntoView({ block: "center" }); } }, name: (u) => PP_NAMES[u] ?? (u === (S.signUp.username || "grace.k") ? t("person_name") : `@${u}`) }));
const MNS: MyNames = madeLater((): MyNames => new (late<typeof MyNames>("MyNames"))({ t, icon: (id) => icon(id), lang: () => (isTest() ? "en" : S.lang), prefix: "mn:", online: () => S.link !== "offline", now: () => T_NOW(), chip: (s) => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`,
  later: (fn) => { window.setTimeout(() => { fn(); if (S.screen === "names") draw(); }, 1500); } },
  { history: [["Grace U.", T_NOW() - 200 * DAY], ["Grace K.", T_NOW() - 5 * DAY]], latin: "", username: "grace.k", legal: "Grace Uwase Kamana", signedUp: T_NOW() - 200 * DAY, checked: true, mark: false, asked: null, partner: true,
    went: [{ use: "phone_owner_check", at: T_NOW() - 190 * DAY }, { use: "identity_check", at: T_NOW() - 120 * DAY }, { use: "employment", at: T_NOW() - 40 * DAY }] }));
// My cards (LynkVCard, SERVICES UPDATE 67.11): a sample; in use the cloud answers and only the issuer confirms (services/card_side.py)
const MCD: MyCards = madeLater((): MyCards => new (late<typeof MyCards>("MyCards"))({ t, icon: (id) => icon(id), today: lvDay, lang: () => (isTest() ? "en" : S.lang), prefix: "kd:", online: () => S.link !== "offline", money: mrMoney, chip: (s) => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`,
  country: (c) => regionName(c, isTest() ? "en" : S.lang, (DATA.packs[c] as CountryPack | undefined)?.name ?? c), countries: () => DATA.packOrder.filter((c) => !(DATA.packs[c] as CountryPack).sample), dec: mrDec, later: (fn) => { window.setTimeout(() => { fn(); if (S.screen === "cards") draw(); }, 1500); }, stepUp: (then) => stepUp(then) },
  late<typeof kdSample>("kdSample")(lvDay(), mrDec() ? 10 ** mrDec() : 100, (n) => late<typeof rwAddDays>("rwAddDays")(lvDay(), -n)), (name, last4) => { const [g = "", tier = ""] = name.split(":"); return t("card_line", { name: cardPlanName(g, tier), last4 }); }));
const MRP: MyPapers = madeLater((): MyPapers => new (late<typeof MyPapers>("MyPapers"))({ t, icon: (id) => icon(id), today: lvDay, lang: () => (isTest() ? "en" : S.lang), prefix: "mrp:", online: () => S.link !== "offline" }, late<typeof rwPapers>("rwPapers")(lvDay())));
// LynkID: what LynkOmni keeps about this person and the privacy checkup (ts/src/mydata.ts); in use the cloud sends it (identity/my_data.py kept and checkup)
let MD_MEM: { id: string; what: string; at: number; own?: boolean }[] = [{ id: "1", what: "pd_eg_shop", at: T_NOW() - 30 * DAY }, { id: "2", what: "pd_eg_short", at: T_NOW() - 90 * DAY }];
/** "Remember that…" in LynkAssist's chat: kept on the page What LynkOmni keeps, never a card number or a code. */
function mdKeep(text: string): "rn_mem_done" | "rn_mem_off" | "rn_mem_secret" | "rn_mem_no" {
  const what = text.trim(); if (!MDP.memoryOn) return "rn_mem_off"; if (!what || MD_MEM.length >= 200) return "rn_mem_no"; if (mask(CHAT, what, codeWords(t)).found.length) return "rn_mem_secret";
  if (!MD_MEM.some((m) => m.own && m.what === what)) MD_MEM = [{ id: `own${T_NOW()}-${MD_MEM.length}`, what, at: T_NOW(), own: true }, ...MD_MEM]; return "rn_mem_done";
}
const mdSafe = (m: { id: string }): boolean => { const l = S.lines.find((x) => m.id.startsWith(`${x.nid}-`)); return !!l && !l.read && ["security", "safety"].includes(MESSAGES.kinds[l.kind]?.area ?? ""); };   // a safety message not read yet stays
const mdDrop = <T,>(list: T[], keep: (x: T) => boolean): boolean => { const n = list.length, left = list.filter(keep); list.splice(0, n, ...left); return left.length < n; };
const MDP = new MyDataPage({
  assist: { lines: () => S.history.map((h) => ({ id: String(h.at), what: t(ASSIST_DEMO[h.action] ?? h.action), at: h.at / 1000 })), drop: (id) => mdDrop(S.history, (h) => String(h.at) !== id) },
  memory: { lines: () => MD_MEM.map((m) => ({ id: m.id, at: m.at, what: m.own ? m.what : t(m.what) })), drop: (id) => { const n = MD_MEM.length; MD_MEM = MD_MEM.filter((m) => m.id !== id); return MD_MEM.length < n; } },
  messages: { lines: () => [...S.sent].sort((a, b) => b.at - a.at).map((m) => ({ id: m.id.replace(/:/g, "."), what: t(m.title), at: m.at / 1000, stays: mdSafe(m) })), drop: (id) => mdDrop(S.sent, (m) => m.id.replace(/:/g, ".") !== id || mdSafe(m)) },
  searches: { clear: () => clearKept("recent_searches") }, checks: { count: () => MCK.list.length }, votes: { count: () => MV.list.length }, sign_ins: { count: () => S.sessions.length }, orders: {},
}, (step, page) => {
  const live = S.consents.filter((c) => !c.withdrawn && c.expires > T_NOW());
  if (step === "sharing") return { lines: live.map((c) => t(`role_${c.scope}`)), marks: live.map((c) => `${c.scope}:${c.grantee}`) };
  if (step === "picture") return { lines: [t(MPIC.see === "nobody" ? "bd_me_nobody" : `pd_vis_${MPIC.see}`)], marks: [MPIC.see] };
  if (step === "places") return { lines: S.shares.map((x) => `${t("share_with_sample")} · ${t(`share_scope_${x.scope}`)}`), marks: S.shares.map((x) => x.id) };
  if (step === "memory") return { lines: page.lines("memory").map((l) => l.what), marks: [String(page.memoryOn)] };
  if (step === "kept") { const a = page.days("assist"), m = page.days("messages"); return { lines: [`${t("pd_k_assist")}: ${a === null ? t("pd_never") : t("pd_days", { n: a })}`, `${t("pd_k_messages")}: ${t("pd_days", { n: m ?? 0 })}`], marks: [`a${a}`, `m${m}`] }; }
  return { lines: [], marks: [] };
}, T_NOW);
// LynkID: the file a person takes away, choices that follow them and saved addresses (ts/src/takedata.ts); in use the cloud makes the file (identity/take_data.py)
const TKD = new TakeData([{ id: "a0", label: "home", text: "KG 7 Ave, Kigali" }]);
const tkRows = (): Record<string, unknown> => ({ profile: { lynkid: LYNKID, username: S.signUp.username || "grace.k", display_name: t("person_name"), language: S.lang }, settings: { choices: { language: isTest() ? "en" : S.lang, theme: S.theme }, keep_days: { assist: MDP.days("assist"), messages: MDP.days("messages") }, assist_memory: MDP.memoryOn },
  sharing: S.consents, assist: MDP.lines("assist"), memory: MDP.lines("memory"), messages: MDP.lines("messages"), checks: MCK.list.map((c) => ({ business: c.name, state: c.state })), votes: MV.list.map((x) => ({ vote: t(x.title), from: x.from, voted: x.voted, receipt: x.receipt })), sign_ins: S.sessions.map((x) => ({ site: x.site, device: t(x.device), at: x.at })), orders: [], addresses: TKD.addresses.map(({ label, text }) => ({ label, text })) });
async function takeFile(to: "make" | "send"): Promise<void> {
  const now = T_NOW(); record("DataRequestOpened", "server", { due_at: now }); record("DataRequestReady", "server", { expires_at: now + 7 * DAY });
  const data = await tdFile(tkRows(), [...TKD.parts], (p) => t(tdPartWord(p)), isTest() ? "en" : S.lang, document.querySelector("#display")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr", new Date().toISOString().slice(0, 19) + "Z");
  record("DataTaken", "server", { parts: [...TKD.parts], to: to === "make" ? "download" : "own_storage" });
  if (to === "make") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data as BlobPart], { type: "application/zip" })); a.download = "lynkomni-my-data.zip"; document.body.appendChild(a); a.click(); a.remove(); TKD.say("pd_ok_made"); }
  else { TKD.copy = "sent"; setTimeout(() => { TKD.answer("file", true); draw(); }, 4000); }                       // the sample storage answers after a moment
  draw();
}
async function takeBack(bytes: Uint8Array): Promise<void> {
  const got = await tdSettings(bytes); let n = 0;
  if (!got) TKD.say("pd_err_file", "pd_how_file");
  else {
    const c = (got["choices"] ?? {}) as Record<string, unknown>, k = (got["keep_days"] ?? {}) as Record<string, number | null>;
    if (typeof c["language"] === "string" && c["language"] in PACKS) { S.lang = c["language"]; $<HTMLSelectElement>("#cLang").value = S.lang; n++; }
    if (c["theme"] === "dark" || c["theme"] === "light") { S.theme = c["theme"]; $<HTMLInputElement>("#cDark").checked = S.theme === "dark"; n++; }
    for (const [kind, d] of Object.entries(k)) if (d !== MDP.days(kind) && MDP.keepFor(kind, d === null ? "" : String(d), true)) n++;
    if (typeof got["assist_memory"] === "boolean" && got["assist_memory"] !== MDP.memoryOn) { MDP.memoryOn = got["assist_memory"]; n++; }
    MDP.told = null; TKD.say("pd_ok_back", undefined, n); record("SettingsBroughtBack", "server", { count: n });
  }
  draw();
}
const personLook = (): PersonLook => ({ t, icon, lang: isTest() ? "en" : S.lang });
const turned = (): boolean => S.testSize === "phone_side" && S.size === "phone";      // TURN UPDATE 76.8: the phone turned sideways (844 by 390)
const pageLayout = () => layoutFor(DEVICES, { interface: S.choice?.interface ?? "universal", ...(turned() ? { width: 844, height: 390 } : { width: { computer: 1280, tablet: 800, phone: 390 }[S.size] ?? 1280, height: { computer: 800, tablet: 1280, phone: 844 }[S.size] ?? 800 }) });
const placeMenu = (look: "row" | "column" | "list"): string => placeMenuHtml(personLook(), { page: S.screen, look, of: (p) => ({ label: t(`page_${p}`), icon: PAGE_ICON[p as Page] ?? "ui-grid" }) });
const PAGE_ICON: Record<Page, string> = { addresses: "ui-home", learning: "ui-doc", overview: "ui-home", profile: "ui-user", security: "ui-lock", businesses: "ui-grid", orders: "ui-cart", transactions: "ui-receipt", wallet: "ui-pay-wallet", billing: "ui-pay-card", memberships: "ui-check", privacy: "ui-doc", permissions: "ui-lock", notifications: "ui-bell", support: "ui-info", payslips: "ui-doc", payments: "ui-pay-instant", start: "ui-bolt", storefront: "ui-cart", trips: "ui-globe", collect: "ui-qr", messages: "product-chat", assist: "product-assist",
  attendance: "product-attend", tickets: "product-queue", answers: "product-survey", panel: "product-survey", invoices: "product-inv", buyers: "product-stock", scan: "ui-qr", me: "ui-user", saved: "ui-doc", passes: "ui-qr", checks: "ui-check", votes: "product-vote", shopping: "ui-cart", cards: "ui-pay-card", names: "ui-user", ideas: "ui-bolt", expenses: "ui-receipt", device: "ui-grid", work: "ui-user", documents: "ui-doc", essential: "ui-pay-instant", bets: "product-bet" };
const screenPath = (): string => (S.screen === "signin" ? "/sign-in" : S.screen === "signup" ? "/sign-up" : S.screen === "recover" ? "/recover" : S.screen === "authorize" ? "/authorize" : S.screen === "code" ? "/code" : S.screen === "showpass" ? "/passes/show" : S.screen === "pay" ? "/pay" : pagePath(S.screen));
const sync = (): SyncInfo => ({ link: S.link, pending: S.pending, lastSync: S.lastSync, dataSaver: false, forcedOffline: false });
const statePic = (kind: StateKind): Pic | null => {
  const id = STATE_PICTURE[kind];
  if (!id || S.mode === "lite") return null;
  const p = DATA.statePictures[id]?.[S.mode === "sunlight" ? "light" : S.theme];
  return p ? { svg: S.mode === "sunlight" ? (p.contrast ?? p.svg) : p.svg, alt: p.alt } : null;
};
// ---- Chats (CHAT UPDATE 74; section 7 row 74.9): a person's one inbox with businesses and LynkSupport, on the shared chat part ----
/** A sample conversation. Its business words are the business's own; a text that is a word name is translated when drawn. */
interface PcThread { id: string; business: string; name: string; verified?: boolean; support?: boolean; /** The helper who is in this chat now. */ helper?: string; /** A shared chat about one order, with other customers. */ shared?: boolean; startedBy: "me" | "business"; orders: number; unread: number; msgs: (ChatMsg & { /** The language it was written in, when it is another one than the business's own page shows. */ lang?: string })[]; /** LynkSupport: someone is looked for, or here. */ person?: "asked" | "here"; /** The business lets its own assistant answer first. */ assist?: boolean; sign?: { sign: string; author: string; vars?: Record<string, string | number> } }
const PC_AGO = (minutes: number): number => Date.now() - minutes * 60_000;
const pcSample = (id: string, out: boolean, author: string, text: string, minutes: number): ChatMsg => { const at = PC_AGO(minutes);
  return { id, out, author, text, at, state: out ? "confirmed" : "accepted", times: out ? { written: at, sent: at, accepted: at, confirmed: at + 60_000 } : { written: at, accepted: at } }; };
/** In the inbox a time today shows as a time and an older one as its day, so a row stays short. */
const pcShort = (at: number): string => { try { return dtf(Date.now() - at < 20 * 3600_000 ? "pc_time" : "pc_day", Date.now() - at < 20 * 3600_000 ? { timeStyle: "short" } : { dateStyle: "medium" }).format(at); } catch { return whenOf(at / 1000); } };
setChatPictures(DATA.brand.identity);   // LynkAssist's and LynkSupport's profile pictures (CHAT IDENTITY 119)
const PC = {
  threads: [
    { id: "support", business: "lynksupport", name: "LynkSupport", support: true, startedBy: "me", orders: 0, unread: 0, msgs: [pcSample("s1", true, "customer", "ch_c_order", 4320), pcSample("s2", false, "assistant", "ch_assist_order", 4319)] },
    { id: "kitchen", business: "mamas.kitchen", name: "Mama's Kitchen", verified: true, helper: "Ama", startedBy: "me", orders: 2, unread: 1, msgs: [pcSample("k1", true, "customer", "ch_hint_message", 95), pcSample("k2", false, "business", "ch_sample_reply", 90), pcSample("k3", false, "business", "https://mamas-kitchen.example/menu", 89), { ...pcSample("k4", false, "business", "", 88), card: { kind: "invoice", label: "b1" } }] },
    { id: "coop", business: "hillside.coop", name: "Hillside Cooperative", startedBy: "business", assist: true, orders: 1, unread: 1, msgs: [{ ...pcSample("h2", false, "business", "pc_sample_open", 42), lang: "fr" }, { ...pcSample("h1", false, "business", "", 40), card: { kind: "vote_invitation", label: "v1" } }] },
    { id: "lunch", business: "", get name(): string { return t("oc_g_title"); }, shared: true, startedBy: "me", orders: 1, unread: 1, msgs: [{ ...pcSample("g1", false, "customer", "", 38), from: { name: "Grace", guest: true }, card: { kind: "poll", label: "" } }, { ...pcSample("g2", false, "customer", "oc_g_s2", 36), from: { name: "Paul", guest: true } }] },
    { id: "copy", business: "mamas_kitchen", name: "Mamas Kitchen", startedBy: "business", orders: 0, unread: 1, msgs: [pcSample("c1", false, "business", "pc_sample_open", 30), pcSample("c2", false, "business", "https://lynk-omni.example/pay", 29)] },
  ] as PcThread[],
  muted: {} as Record<string, string | null>, stopped: new Set<string>(), blocked: new Set<string>(), reported: new Set<string>(), seq: 0,
};
/** Bills sent into a chat (samples): paid only when the payment provider says so. */
const PC_BILLS: Record<string, { amount: number; what: string; paid: boolean; name: string; handle: string }> = { b1: { amount: 1850, what: "pn_sample_item", paid: false, name: "Mama's Kitchen", handle: "mamas.kitchen" } };
/** A message as the person reads it: in their own language when it came in another. A sample comes from its own word pack, read here as LynkOmni's own servers would. */
const pcRead = (m: ChatMsg & { lang?: string }): { text: string; note: string } => { if (!m.lang || !lateReady()) return { text: pcText(m.text), note: "" }; const own = PACKS[m.lang]?.texts[m.text] ?? pcText(m.text); PC_FROM.set(own, m.text); return OCV.read(m.id, own, m.lang); };
const PC_FROM = new Map<string, string>();
const pcText = (x: string): string => (/^(ch|pc|oc_g)_[a-z_]+[0-9]?$/.test(x) ? t(x) : x);
/** A person corrects or takes back their own message for a short time (ts/src/chatdesk.ts), never once the other side has answered it. */
const pcSaid = (th: PcThread, m: ChatMsg): DkMsg => ({ mine: m.out, words: !m.card, at: m.at / 60_000, removed: !!m.removed, answered: th.msgs.slice(th.msgs.indexOf(m) + 1).some((x) => !x.out && x.author !== "assistant") });
const PC_FIX = { fix_minutes: CHAT.edit.window_minutes };
const pcMine = (th: PcThread, m: ChatMsg): { fix: boolean; back: boolean } => ({ fix: dkFixWhy(pcSaid(th, m), "x", Date.now() / 60_000, PC_FIX) === "", back: dkBackWhy(pcSaid(th, m), Date.now() / 60_000, PC_FIX) === "" });
function pcChange(th: PcThread, m: ChatMsg | undefined, text: string | null): void {
  if (!m) return; const r = text === null ? null : prepareSend(CHAT, t, text), now = Date.now(), why = r ? dkFixWhy(pcSaid(th, m), r.text, now / 60_000, PC_FIX) : dkBackWhy(pcSaid(th, m), now / 60_000, PC_FIX);
  if (why === "empty") return;
  S.pcFix = ""; S.pcDetails = ""; S.pcDraft = "";
  if (why) { S.pcNo = why === "answered" ? t("ch_fix_answered") : t("ch_fix_late", { n: PC_FIX.fix_minutes }); draw(); return; }
  if (r) { if (r.text !== m.text) { m.text = r.text; m.edited = true; (m.times ??= {}).edited = now; } } else { m.text = ""; m.removed = true; m.edited = false; }
  record("MessageEdited", "device", { message_id: m.id, content_sha256: chatDigest(m.text) }); draw();
}
const pcOnline = (): boolean => S.link !== "offline";
const pcChip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const pcLook = (): PcLook => ({ words: (x) => chatStyled(x, (y) => chatWords(y, t("ol_new_tab"))), t, icon: (id, cls) => icon(id, cls), chip: pcChip, clock: (at) => whenOf(at / 1000), esc, btn: { primary: "primary", secondary: "secondary" }, online: pcOnline(),
  card: (kind, label) => (kind === "photo" || kind === "file") && lateReady() && OCV.files.has(label) ? OCV.fileHtml(OCV.files.get(label)!) : kind === "place" && lateReady() ? OCV.placeHtml(label) : kind === "invoice" && lateReady() && PC_BILLS[label] ? OCV.billHtml(label, { amount: money(PC_BILLS[label]!.amount), what: t(PC_BILLS[label]!.what), paid: PC_BILLS[label]!.paid }) : kind === "poll" && lateReady() ? OCV.more.pollHtml(label) : kind === "vote_invitation" && MV.list.some((x) => x.id === label) ? `<span class="pc-card">${icon("product-vote")}${voteCardHtml(mvIn(MV.list.find((x) => x.id === label)!), mvLook())}</span>` : `<span class="pc-card">${icon("ui-doc")}<span>${esc(t(`pc_card_${kind}`))}</span></span>`,
  reducedMotion: S.mode === "lite" || matchMedia("(prefers-reduced-motion: reduce)").matches });
/** What the person can do in their own chats beside writing (ts/src/ownchatview.ts): find, mark, answer one, send a photo or a file, archive, delete, lock, end, rate, keep a copy. */
const pcName = (m: ChatMsg, conv: string): string => m.out ? t("oc_you") : m.from?.guest ? m.from.name ?? "" : m.author === "assistant" ? "LynkAssist" : PC.threads.find((x) => x.id === conv)?.name ?? "";
const pcBytes = (n: number): string => late<typeof chatBytes>("chatBytes")(n, locale());
/** The chats a message can be sent on to, and a business that can be called: not locked, not blocked, not left. */
const pcCanWrite = (): { id: string; name: string }[] => PC.threads.filter((x) => (x.support || !PC.blocked.has(x.business)) && OCV.may(x.id) && !(OCV.own.isGone(x.id) && !pcLeft(x).length) && (!x.shared || OCV.more.isIn(x.id))).map((x) => ({ id: x.id, name: x.name }));
/** What the business says on the practice call: its sample line in French, or in Swahili for a reader of French. */
const pcSaidOnCall = (): { lang: string; text: string } => { const lang = S.lang.startsWith("fr") ? "sw" : "fr", text = PACKS[lang]?.texts["pc_sample_open"] ?? t("pc_sample_open"); PC_FROM.set(text, "pc_sample_open"); return { lang, text }; };
const OCV: OwnChatView = madeLater((): OwnChatView => pcShared(new (late<typeof OwnChatView>("OwnChatView"))({ t, icon: (id, cls) => icon(id, cls), esc, lang: () => (isTest() ? "en" : S.lang), clock: (at) => whenOf(at / 1000), bytes: pcBytes, now: () => Date.now(), draw: () => draw(), online: pcOnline,
  emit: (type, origin, payload) => record(type, origin, payload), words: (m) => pcRead(m).text, here: async () => { const x = await hereNow(); return "why" in x ? `${t("pm_k_location")}: ${t(`pm_st_${await accessState("location")}`)}` : ""; }, reads: (text) => { const k = PC_FROM.get(text); return k ? t(k) : undefined; }, by: pcName, chats: pcCanWrite, name: (conv) => PC.threads.find((x) => x.id === conv)?.name ?? "", said: pcSaidOnCall, chip: (x) => pcChip(x), money, code: () => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join(""), link: (code) => `https://account.lynkomni.com${pagePath("messages")}#join=${code}`, check: (conv) => act(`oc:opened:${conv}`), save: deliverOutput, dir: () => (document.querySelector("#display")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr") })));
/** The sample shared chat starts with one question everyone answers. */
function pcShared(v: OwnChatView): OwnChatView { const th = PC.threads.find((x) => x.shared)!, id = v.more.sample(th.id, { record: th.name, opener: "Grace", friend: "Paul", staff: "Ama · Mama's Kitchen", me: t("oc_you"), question: t("oc_g_s1"), options: [t("oc_g_o1"), t("oc_g_o2"), t("oc_g_o3")], order: [["g1", "pizza", 1200], ["g2", "rice", 900], ["me", "salad", 1100]], shared: 500 }); th.msgs[0]!.card!.label = id; return v; }
const pcLeft = (x: PcThread): ChatMsg[] => (lateReady() ? OCV.own.left(x.id, x.msgs, 60_000) : x.msgs);
/** The marks, archives and photos of the person's own chats: what the part asks of the page is done here. */
function ocAct(rest: string): void {
  if (!lateReady()) return; const [k = "", id = ""] = rest.split(/:(.*)/s);
  if (k === "opened") { if (fresh(`oc:opened:${id}`)) { OCV.opened(id); draw(); } return; }                 // PIN or passkey first
  const th = pcOpen(), g = OCV.act(rest, th?.id ?? "");
  if (g.go) { S.pcThread = ""; pcAct(`open:${g.go.conv}`); OCV.here = g.go.msg; draw(); return; }
  if (g.put) { S.pcDraft = `${S.pcDraft}${S.pcDraft && !/\s$/.test(S.pcDraft) ? " " : ""}${g.put}`; draw(); document.getElementById("chIn")?.focus(); return; }
  if (k === "pay") { if (PC.threads.some((x) => x.id === id && x.shared)) PC_BILLS[id] = { amount: OCV.more.mine(id), what: "oc_g_title", paid: false, name: "Mama's Kitchen", handle: "mamas.kitchen" }; const b = PC_BILLS[id]; if (b && !b.paid && pcOnline()) { S.pay = { step: "review", way: "", ref: `chat-${id}-${Date.now()}`, at: 0, trip: "", amount: b.amount, bill: id }; S.screen = "pay"; } draw(); return; }
  if (k === "share" && th && pcOnline()) { void OCV.share(th.id, th.name, Number(id)).then((got) => { if (!got) return; pcSend({ kind: "place", label: got }); window.setTimeout(() => { if (S.screen === "messages") draw(); }, Number(id) * 60_000 + 500); }); return; }
  if (g.save && th) deliverOutput(OCV.doc(th.id, th.name, pcLeft(th)), g.save);
  if (g.joined) { const { id: at, about } = g.joined; if (!PC.threads.some((x) => x.id === at)) PC.threads.push({ id: at, business: "", get name(): string { return t(`oc_ab_${about}`); }, shared: true, startedBy: "me", orders: 0, unread: 0, msgs: [] }); pcAct(`open:${at}`); return; }
  if (g.on && th) { pcSendOn(th, g.on.msg, g.on.to); return; }
  if (g.card) { const label = g.card.label; pcSend(g.card); setTimeout(() => { OCV.more.others(label); if (S.screen === "messages") draw(); }, 1500); return; }
  if (g.back) { S.pcThread = ""; S.pcDetails = ""; }
  if (k === "reply" || k === "mark" || k === "word" || k === "on") S.pcDetails = "";
  draw(); if (k === "reply") document.getElementById("chIn")?.focus();
}
/** Asking for a person, at LynkSupport or at a business whose assistant answers first: someone is looked for, joins, and is seen writing. */
function pcPerson(th: PcThread): void {
  if (th.person || !pcOnline()) return; th.person = "asked"; const name = th.support ? "Daniel" : "Nadia", author = th.support ? "support" : "business", again = (): void => { if (S.screen === "messages") draw(); };
  record("ConversationRouted", "server", { conversation_id: th.id, to: "person", reason: "assistant_first" }); again();
  setTimeout(() => { th.person = "here"; if (!th.support) th.helper = name; th.msgs.push({ id: `p${++PC.seq}`, author, out: false, text: "", at: Date.now(), state: "accepted", line: { kind: th.support ? "joined" : "business_joined", values: { name } } }); th.sign = { sign: "typing", author }; again(); }, 2500);
  setTimeout(() => { th.sign = undefined; const at = Date.now(); th.msgs.push({ id: `p${++PC.seq}`, author, out: false, text: "ch_sample_agent", at, state: "accepted", from: { name, ...(th.support ? {} : { business: th.name }) }, times: { written: at, accepted: at } }); again(); }, 5000);
}
const pcOpen = (): PcThread | undefined => PC.threads.find((x) => x.id === S.pcThread);
/** Online, a queued message leaves the device (sent); the cloud alone then says it reached the other side (accepted). */
function pcDeliver(m: ChatMsg): void {
  if (!pcOnline() || m.state !== "queued") return;
  m.state = "sent"; (m.times ??= {}).sent = Date.now();
  setTimeout(() => { if (m.state !== "sent") return; m.state = "accepted"; m.times!.accepted = Date.now(); record("MessageStateChanged", "server", { message_id: m.id, state: "accepted" }); if (S.screen === "messages") draw(); }, 700);
}
/** Sends what was typed: card numbers and codes are hidden on the device first (a warning before sending), and only the
 *  message's fingerprint goes into the record. Offline it waits as queued and sends by itself. */
function pcSend(card?: { kind: string; label: string }, confirmed = false): void {
  const th = pcOpen(); if (!th || (!th.support && PC.blocked.has(th.business))) return;
  let text = "", found: string[] = [];
  if (!card) { const r = prepareSend(CHAT, t, S.pcDraft); text = r.text; found = r.found; if (!text && !(lateReady() && OCV.file)) return; if (found.length && !confirmed) { S.pcWarn = found; draw(); return; } }
  const got = card || !lateReady() ? { file: null, replyTo: "" } : OCV.takeOut(), f = got.file; if (f) card = { kind: f.kind, label: f.id };
  const now = Date.now(), m: ChatMsg = { id: `p${++PC.seq}`, author: "customer", out: true, text, at: now, state: "queued", card, ...(got.replyTo ? { replyTo: got.replyTo } : {}), times: { written: now } };
  th.msgs.push(m); if (!card || f) S.pcDraft = ""; if (lateReady()) OCV.own.came(th.id, !!PC.muted[th.id]); S.pcWarn = [];
  record("MessagePosted", "device", { message_id: m.id, conversation_id: th.id, author: "customer", body: !card ? "text" : card.kind === "photo" || card.kind === "file" ? card.kind : "card", ...(m.replyTo ? { reply_to: m.replyTo } : {}), masked: found.length > 0, content_sha256: f?.print ?? chatDigest(text || `${card?.kind ?? ""}:${m.id}`) });
  pcDeliver(m); draw();
}
/** One message sent on to other chats: its words are checked again on the device, and nobody is told who wrote it. */
function pcSendOn(from: PcThread, id: string, to: readonly string[]): void {
  const m = from.msgs.find((x) => x.id === id); if (!m || m.removed || m.line) return; const now = Date.now(), lang = (m as PcThread["msgs"][number]).lang, first = !m.text ? "" : lang ? PACKS[lang]?.texts[m.text] ?? pcText(m.text) : pcText(m.text), text = first ? prepareSend(CHAT, t, first).text : "";   // the first words, never a translation
  for (const th of PC.threads.filter((x) => to.includes(x.id))) {
    const n: ChatMsg = { id: `p${++PC.seq}`, author: "customer", out: true, text, at: now, state: "queued", ...(m.card ? { card: m.card } : {}), times: { written: now } }; OCV.more.sentOn.add(n.id); th.msgs.push(n); OCV.own.came(th.id, !!PC.muted[th.id]);
    record("MessagePosted", "device", { message_id: n.id, conversation_id: th.id, author: "customer", body: m.card ? m.card.kind : "text", masked: text !== first, content_sha256: OCV.files.get(m.card?.label ?? "")?.print ?? chatDigest(text) }); pcDeliver(n);
  }
  if (to.length === 1) pcAct(`open:${to[0]!}`); else draw();
}
/** Somebody's link to a shared chat was opened (#join=, which never reaches a server); without a code, the review panel's sample link. */
function pcLink(code: string): void { S.screen = "messages"; S.overlay = null; S.pcThread = ""; whenLate(() => { OCV.more.opening = code || OCV.more.sampleLink("Nadia", t("oc_ab_trip")); draw(); }); }
function pcAct(rest: string): void {
  const [k = "", id = ""] = rest.split(/:(.*)/s), th = pcOpen(); S.pcNo = "";
  if (k === "open") { const x = PC.threads.find((y) => y.id === id); if (x) { S.pcThread = x.id; if (lateReady()) { OCV.leave(); OCV.q = ""; if (OCV.may(x.id)) x.unread = 0; } else x.unread = 0; S.pcDraft = ""; S.pcFix = ""; S.pcWarn = []; S.pcDetails = ""; S.pcReport = false; } draw(); return; }
  if (k === "back") { S.pcThread = ""; if (lateReady()) OCV.leave(); draw(); return; }
  if (k === "unblock") { if (pcOnline() && PC.blocked.delete(id)) record("BusinessUnblocked", "server", { business: id }); draw(); return; }
  if (!th) return;
  const m = th.msgs.find((x) => x.id === id), change = pcOnline();   // stop, block and report are asked of the cloud: online only
  switch (k) {
    case "send": if (S.pcFix) pcChange(th, th.msgs.find((x) => x.id === S.pcFix), S.pcDraft); else pcSend(); return;
    case "fix": if (m) { S.pcFix = m.id; S.pcDraft = m.text; S.pcDetails = ""; } draw(); document.getElementById("chIn")?.focus(); return;
    case "fixoff": S.pcFix = ""; S.pcDraft = ""; draw(); return;
    case "back1": pcChange(th, m, null); return;
    case "sendmasked": pcSend(undefined, true); return;
    case "edit": S.pcWarn = []; draw(); document.getElementById("chIn")?.focus(); return;
    case "details": S.pcDetails = id; draw(); return;
    case "closedetails": S.pcDetails = ""; draw(); return;
    case "retry": if (m) { m.state = "queued"; pcDeliver(m); draw(); } return;
    case "attach": ocAct("add"); return;
    case "person": pcPerson(th); return;
    case "mute": PC.muted[th.id] = id; draw(); return;
    case "unmute": PC.muted[th.id] = null; draw(); return;
    case "stop": if (change && pcMay("stop", !!th.support)) { if (!PC.stopped.delete(th.business)) PC.stopped.add(th.business); record("ConsentChanged", "server", { business: th.business, optional: !PC.stopped.has(th.business) }); } draw(); return;
    case "block": if (change && pcMay("block", !!th.support)) { const on = !PC.blocked.delete(th.business); if (on) { PC.blocked.add(th.business); if (lateReady()) OCV.stopHere(th.id); } record(on ? "BusinessBlocked" : "BusinessUnblocked", "server", { business: th.business }); } draw(); return;
    case "report": S.pcReport = !S.pcReport; draw(); return;
    case "reason": { const desk = pcDesk(id); if (!change || !desk || !pcMay("report", !!th.support)) { draw(); return; }
      PC.reported.add(th.business); PC.blocked.add(th.business); if (lateReady()) OCV.stopHere(th.id); S.pcReport = false; record("BusinessReported", "server", { business: th.business, reason: id, desk }); draw(); return; }
  }
}
/** Who is there at a business: its helper by name while they are in this chat, looking while the person waits for a first answer, else nothing. */
function pcWho(th: PcThread): { state?: string; values?: Record<string, string> } {
  const last = th.msgs[th.msgs.length - 1]; if (!pcOnline()) return { state: "offline" };
  return th.person === "asked" ? { state: "looking" } : th.helper ? { state: "online", values: { name: th.helper } } : last?.out && last.state !== "queued" ? { state: "looking" } : {};
}
/** The Chats part of Messages: the one inbox, or one conversation with who it is, the warnings and the person's choices. */
function pcPage(): string {
  const look = pcLook(), th = pcOpen();
  if (!th) {
    const rest = lateReady(), rows = PC.threads.map((x) => { const got = pcLeft(x).filter((m) => !m.line), last = got[got.length - 1]; return { id: x.id, business: x.business, name: x.name, support: x.support, verified: x.verified, last: ((w: string): string => (rest ? OCV.last(x.id, w) : w))(last ? last.removed ? t("ch_removed") : last.card ? t(`pc_card_${last.card.kind}`) : pcRead(last).text : ""), at: last?.at ?? null, unread: x.unread, muted: !!PC.muted[x.id] }; });
    return `<section class="card pc" aria-labelledby="pc-h"><h2 id="pc-h">${esc(t("pc_chats"))}</h2>${rest ? OCV.topHtml(PC.threads.flatMap((x): OcMsg[] => pcLeft(x).filter((m) => !m.line).map((m) => ({ ...m, conv: x.id })))) : ""}${rest ? OCV.more.joinHtml() : ""}${rest && OCV.q.trim() ? "" : pcInboxHtml(CHAT, rest ? OCV.shown(rows) : rows, rest && OCV.list !== "all" ? [] : [...PC.blocked], { ...look, clock: pcShort }, t("pc_pinned"))}</section>`;
  }
  for (const m of th.msgs) if (m.out && m.state === "queued") pcDeliver(m);
  const more = lateReady(), allBack = `<button type="button" class="linkbtn pc-back" data-act="pc:back">${icon("ui-chevron-right", "ic pc-bk")}<span>${esc(t("pc_all"))}</span></button>`, seen = pcLeft(th);
  if (more && !OCV.may(th.id)) return `<section class="card pc pc-thread" aria-label="${esc(th.name)}">${allBack}<h2 dir="auto">${esc(th.name)}</h2>${OCV.lockedHtml(th.id)}</section>`;
  const known = PC.threads.filter((x) => x.verified).map((x) => ({ username: x.business, name: x.name, verified: true }));
  const me = { username: th.business, name: th.name, verified: th.verified }, like = th.support || th.shared ? null : pcLookAlike(me, known);
  const shared = !!th.shared && more, inside = !shared || OCV.more.isIn(th.id), blocked = !th.shared && !th.support && PC.blocked.has(th.business);
  const head = th.shared ? (shared ? OCV.more.groupHead(th.id) : "") : pcHeadHtml(me, look, { lookAlike: like ? known.find((x) => x.username === like) ?? null : null, whoHtml: th.support ? "" : chatHeaderHtml(CHAT, look, { who: "business", business: th.name, ...pcWho(th) }), firstContact: !th.support && pcFirstContact(th.startedBy, th.msgs.filter((m) => m.out).length, th.orders) });
  const fixing = blocked ? "" : `${S.pcNo ? noticeHtml(t, { level: "warning", text: S.pcNo }) : ""}${S.pcFix ? `<p class="pc-fix" role="status"><strong>${esc(t("ch_fix"))}</strong> <button type="button" class="secondary" data-act="pc:fixoff">${esc(t("ch_cancel"))}</button></p>` : more ? OCV.beforeHtml(th.id, seen) : ""}`;
  const talk = blocked ? "" : threadHtml(CHAT, look, { id: th.id, kind: th.support ? "support" : "customer_business", title: th.name, side: "internal", msgs: seen.map((m) => ({ ...m, text: m.removed ? t("ch_removed") : pcRead(m).text, mine: pcMine(th, m), ...(more ? { noteHtml: `${pcRead(m).note}${OCV.noteOf(m)}` } : {}) })), ...(more ? { moreFor: (m: ChatMsg) => OCV.moreFor(m), here: OCV.here } : {}), ...(inside ? {} : { closed: true }), sign: th.sign, assistFirst: !!(th.support || th.assist) && !th.person,
    online: pcOnline(), queued: th.msgs.filter((m) => m.out && m.state === "queued").length, reader: th.support ? "support" : "business", draft: S.pcDraft, draftHint: t("ch_hint_message"),
    warning: S.pcWarn, muted: PC.muted[th.id], details: S.pcDetails, act: "pc", beforeCompose: fixing, ...(th.support ? { identity: th.person === "here" ? { who: "support" as const, name: "Daniel" } : th.person ? { who: "support" as const, state: "looking" } : { who: "assistant" as const } } : {}) });
  const controls = th.shared ? "" : pcControlsHtml(CHAT, { muted: PC.muted[th.id] ?? null, stopped: PC.stopped.has(th.business), blocked, reportOpen: S.pcReport, reported: PC.reported.has(th.business) }, look, !!th.support);
  return `<section class="card pc pc-thread" aria-label="${esc(th.name)}">${allBack}${head}${talk}</section><div class="card pc">${more ? OCV.chatHtml(th.id, th.name, !!th.support) : ""}${controls}</div>`;
}
const pageTitle = (page: Page): string => `<div class="pagetitle"><h1>${esc(t(`page_${page}`))}</h1>${connectionChip(sync(), t, icon)}</div>`;
const rows = (items: string[]): string => `<ul class="rows">${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
const kv = (k: string, v: string, action = ""): string => `<span class="k">${k}</span><span class="v">${v}</span>${action}`;
const ok = (s: string): string => `<span class="status-ok">${icon("ui-check")}<span>${esc(s)}</span></span>`;
const wait = (s: string): string => `<span class="status-wait">${icon("ui-sync")}<span>${esc(s)}</span></span>`;
const off = (s: string): string => `<span class="status-off">${icon("ui-info")}<span>${esc(s)}</span></span>`;

// ---------------------------------------------------------------- sign-in, sign-up, recovery
/** Sign-up, sign-in and Can't sign in? open with the LynkOmni logo centred above the box (brand place auth-onboarding; owner,
 *  2 December 2026), like the Business app. */
const authMark = (): string => `<div class="auth-mark">${brandMark(DATA.brand.places, "auth-onboarding", S.theme === "dark", "mark")}</div><p class="auth-tag"><strong>${esc(t("ft_tagline"))}</strong><span>${esc(t("auth_line"))}</span></p>`;   // the first screen of the LynkOmni app: the locked tag phrase and plain line (blueprint 81.2)
function authSignIn(): string { wySync(); return authMark() + signInHtml(wyLook(), WY); }
function authSignUp(): string { wySync(); return authMark() + signUpHtml(wyLook(), WY); }
/** Continue with LynkOmni (build section 11): a made-up app asks, the person says yes to each fact, and the app joins their list. The second made-up app
 *  was not used for six months, so the list shows what happens then. */
/** Passes and certificates (ts/src/passview.ts): closed for real users until the security review; here everything is a sample. */
const PASSES = psWallet();
const psLook = (): PsLook => ({ t, esc, num: (n) => { try { return new Intl.NumberFormat(locale()).format(n); } catch { return String(n); } }, date: (iso) => { const d = new Date(iso.replace(" ", "T")), clock = iso.length > 10; try { return new Intl.DateTimeFormat(locale(), { dateStyle: "medium", ...(clock ? { timeStyle: "short" as const } : {}) }).format(d); } catch { return iso; } }, btn: { primary: "primary", secondary: "secondary" } });
function psAct(k: string): void {
  const e = PASSES.act(k, t, dateOf(T_NOW()), S.link !== "offline"); if (e === null || k.startsWith("pick:")) return;   // the tick already shows it
  if (e) record(e, "server", { kind: "sample" });
  S.screen = PASSES.ask ? "showpass" : "passes"; draw();
}
const EL_APP = { app: "book-club", name: "Book Club", company: "Book Club Ltd", site: "bookclub.example.com" };
const EL_TV = { app: "film-night", name: "Film Night", company: "Film Night Ltd", screen: "Living Room TV", code: "K7M2-QX9D", number: "47", numbers: ["27", "47", "83"] };
const EL = { asking: "", hide: false, typed: "", found: false, bad: "", pick: new Set<string>(), as: "", told: "", stopped: [] as ElStopped[], old: true, apps: [] as (ElApp & { at: number })[] };
const elApps = (): ElApp[] => [...EL.apps.map((a) => ({ ...a, since: dateOf(a.at), last: dateOf(a.at) })), ...(EL.old ? [{ app: "recipe-box", name: "Recipe Box", company: "Recipe Box Ltd", org: "", facts: ["name", "language"], since: dateOf(T_NOW() - 400 * DAY), last: dateOf(T_NOW() - 200 * DAY), ends: dateOf(T_NOW() + 165 * DAY) }] : [])];
const elAsk = (): ElShown => {
  const had = EL.apps.find((a) => a.app === EL_APP.app && a.org === (EL.as ? t("shop_name") : ""));
  const facts = [{ fact: "name", needed: true, value: t("person_name") }, { fact: "email", needed: false, value: "grace@example.com" }, { fact: "country", needed: false, value: regionName(S.country, locale(), S.country) }, { fact: "adult", needed: false, value: "" }];
  return { app: EL_APP.name, company: EL_APP.company, purpose: "So your books are there on every device.", goesTo: EL_APP.site, teamOnly: false, stays: true, again: !!had, me: { name: t("person_name"), username: S.signUp.username || "grace.k" },
    workspaces: [{ id: "shop", name: t("shop_name") }], as: EL.as, hide: EL.hide, facts: had ? facts.filter((f) => had.facts.includes(f.fact)) : facts };
};
function elAct(k: string, v: string): void {
  const [app = "", org = ""] = v.split("|"), it = elApps().find((a) => a.app === app && a.org === org), drop = (): void => { if (app === "recipe-box") EL.old = false; else EL.apps = EL.apps.filter((a) => !(a.app === app && a.org === org)); };
  if (k === "pick") { if (EL.pick.has(v)) EL.pick.delete(v); else EL.pick.add(v); return; }   // the tick already shows it: nothing is drawn again
  if (k === "hide") { EL.hide = !EL.hide; return; }
  if (k === "code" || k === "codeno") { EL.typed = ""; EL.found = false; EL.bad = ""; EL.told = ""; S.screen = k === "code" ? "code" : "security"; }
  else if (k === "codenext") { EL.found = EL.typed.toUpperCase().replace(/[^0-9A-Z]/g, "") === EL_TV.code.replace("-", ""); EL.bad = EL.found ? "" : "wy_el_code_bad"; }
  else if (k === "number") {
    if (v !== EL_TV.number) { EL.found = false; EL.typed = ""; EL.bad = "wy_el_wrong"; }
    else { EL.apps = [{ app: EL_TV.app, name: EL_TV.name, company: EL_TV.company, org: "", facts: ["name"], since: "", last: "", ends: "", at: T_NOW() }, ...EL.apps.filter((a) => a.app !== EL_TV.app)]; EL.told = t("wy_el_code_ok", { screen: EL_TV.screen }); EL.bad = ""; record("ConsentGranted", "server", { scope: "developer-app" }); record("SignedInElsewhere", "server", { app: EL_TV.app, first: true }); S.screen = "security"; }
  }
  else if (k === "mail" && it) EL.apps = EL.apps.map((a) => (a.app === app && a.org === org ? { ...a, mail: a.mail === "on" ? "off" as const : "on" as const } : a));
  else if (k === "show") { EL.pick.clear(); EL.hide = false; EL.told = ""; S.screen = "authorize"; }
  else if (k === "stop" && it) { drop(); EL.stopped = [{ name: it.name, state: "asked" }, ...EL.stopped]; EL.told = t("wy_el_stopped", { app: it.name }); record("ConsentWithdrawn", "server", { scope: "developer-app" }); }
  else if (k === "out" && it) { EL.told = `${it.name}: ${t("ev_session_revoked")}`; record("SessionRevoked", "server", { by: "self" }); }
  else if (k === "keep" && it) { EL.old = false; EL.apps.push({ ...it, ends: "", at: T_NOW() }); }
  else if (k === "report") EL.asking = EL.asking === app ? "" : app;
  else if (k === "why") { EL.asking = ""; EL.told = t("wy_el_reported"); }
  else if (k === "yes" || k === "no") {
    if (k === "yes") { const o = EL.as ? t("shop_name") : "", had = elAsk().again; if (!had) { EL.apps = [{ app: EL_APP.app, name: EL_APP.name, company: EL_APP.company, org: o, facts: ["name", ...EL.pick], since: "", last: "", ends: "", at: T_NOW(), ...(EL.hide && EL.pick.has("email") ? { mail: "on" as const } : {}) }, ...EL.apps]; record("ConsentGranted", "server", { scope: "developer-app" }); } EL.told = t("wy_el_signed", { app: EL_APP.name }); record("SignedInElsewhere", "server", { app: EL_APP.app, first: !had }); }
    S.screen = "security";
  }
  draw();
}
function authRecover(): string { wySync(); return `${authMark()}<div class="wy-stack">${recoverHtml(wyLook(), WY)}${WY.rc.problem === "lost_phone" ? lostPhoneHtml(wyLook(), WY) : ""}</div>`; }

// ---------------------------------------------------------------- the one Scan and the pay focus frame
/** Labelled samples: they go through the same check as a real code (ts/src/personscan.ts readCode). */
const SCAN_SAMPLES = [
  { kind: "pay", text: "https://pay.lynkomni.com/listings/LOLST-2026-1222-0014" }, { kind: "collect", text: "https://shop.lynkomni.com/track/LOSHP-2026-1222-0030" },
  { kind: "join_queue", text: "https://shop.lynkomni.com/mamas.kitchen/queue" }, { kind: "connect_emulator", text: "https://app.lynkomni.com/business/emulators?code=K7M2QX" },
  { kind: "open_ballot", text: "https://vote.lynkomni.com/ballot#k3Jd-88xQ_2" }, { kind: "open", text: "https://shop.lynkomni.com/track/LOORD-2026-1222-0048" },
  { kind: "gift", text: "https://account.lynkomni.com/wallet#SAMPLE-GIFT" }, { kind: "shop_trip", text: "https://shop.lynkomni.com/corner.shop/scan-and-pay" }, { kind: "keep_paper", text: "https://account.lynkomni.com/keep#SAMPLE-RECEIPT" }];
/** The country's own ways to pay from its pack, never cash (a remote payment). */
const payWays = () => paymentOptions(pack(), pack().sample).map((m) => ({ id: m.id, label: `ft_pm_${m.id}` in EN ? t(`ft_pm_${m.id}`) : m.label, icon: m.icon }));   // brands stay names; the general ways are translated
let CAM: { stream: MediaStream; stop: () => void } | null = null;
function camOff(): void { CAM?.stop(); CAM?.stream.getTracks().forEach((tr) => tr.stop()); CAM = null; if (S.scan.camera === "on") S.scan.camera = "off"; }
const readScan = (text: string): void => { S.scan.text = text; S.scan.read = readCode(text); };
const video = (): HTMLVideoElement | null => document.querySelector<HTMLVideoElement>("#pnVideo");
async function camOn(): Promise<void> {
  if ((await PM_GATE.need("camera")) !== "use") { S.scan.camera = "none"; draw(); return; }
  const stream = await openCamera();
  if (!stream || S.screen !== "scan") { stream?.getTracks().forEach((tr) => tr.stop()); S.scan.camera = stream ? "off" : "none"; draw(); return; }
  S.scan.camera = "on";
  const stop = watchCode(video, (text) => { camOff(); readScan(text); draw(); });
  CAM = { stream, stop }; draw();
}
/** After every draw: the camera's picture goes back into the new screen, and the camera closes as soon as the person leaves Scan. */
function camSeen(): void {
  if (CAM && S.screen !== "scan") camOff();
  const menu = document.querySelector<HTMLElement>(".pn-row .pn-items"), here = menu?.querySelector<HTMLElement>('[aria-current="page"]');   // the open page stays in view in the place's row
  if (menu && here && menu.scrollWidth > menu.clientWidth) menu.scrollLeft = here.offsetLeft - menu.offsetLeft - (menu.clientWidth - here.offsetWidth) / 2;
  const v = video(); if (CAM && v && v.srcObject !== CAM.stream) { v.srcObject = CAM.stream; void v.play().catch(() => undefined); }
}
/** The step a code opens. Nothing is paid, joined, collected or connected by the scan itself. */
function openCode(r: CodeRead): void {
  record("CodeOpened", "device", { kind: r.kind, host: r.host, path: r.path });
  const raw = S.scan.text; S.scan = { text: "", read: null, camera: "off" };   // a gift's code goes straight to the wallet and into no record
  if (r.kind === "pay") { S.pay = { step: "review", way: "", ref: r.value, at: 0, trip: "", amount: 1850 }; S.screen = "pay"; }
  else if (r.kind === "gift") { S.screen = "wallet"; whenLate(() => { MW.openGift(raw); draw(); }); }
  else if (r.kind === "keep_paper") { S.screen = "transactions"; whenLate(() => { RPV.scanned(raw); draw(); }); }
  else if (r.kind === "shop_trip") { S.screen = "shopping"; whenLate(() => { MW.startAt("corner"); draw(); }); }
  else S.screen = r.kind === "collect" ? "collect" : r.kind === "join_queue" ? "tickets" : r.kind === "connect_emulator" ? "businesses" : r.kind === "open_ballot" ? "votes" : r.path.startsWith("/track/") ? "orders" : "overview";
}
function paySend(): void {
  if (S.pay.step !== "review" || S.link === "offline") return;
  S.pay.step = payMove("review", "waiting"); const ref = S.pay.ref;
  record("PaymentRequested", "device", { for: ref, way: S.pay.way || payWays()[0]?.id, amount_minor: S.pay.amount, currency: pack().currency });
  window.setTimeout(() => {   // the sandbox provider's answer: written by the cloud, never by the device
    if (S.pay.ref !== ref || S.pay.step !== "waiting") return;
    S.pay.step = payMove("waiting", S.payRefused ? "failed" : "done"); S.pay.at = T_NOW();
    record(S.pay.step === "done" ? "PaymentConfirmed" : "PaymentFailed", "server", { for: ref }); if (S.pay.trip && S.pay.step === "done") MW.answered(true); const b = S.pay.bill ? PC_BILLS[S.pay.bill] : undefined; if (b && S.pay.step === "done") { b.paid = true; if (OCV.more.groups.has(S.pay.bill!)) OCV.more.mePaid(S.pay.bill!, b.amount, ref); } draw();
  }, 1200);
}

// ---------------------------------------------------------------- pages
/** Pages whose parts load right after the first screen (LITE UPDATE 96): until then they wait in their own shape. */
const LATE_PAGES = new Set<string>(["addresses", "learning", "shopping", "cards", "names", "ideas", "profile", "wallet", "memberships", "privacy", "invoices", "buyers", "expenses", "device", "work", "documents", "transactions", "essential", "bets"]);
function page(): string {
  if (!lateReady() && LATE_PAGES.has(S.screen)) { whenLate(() => draw()); return `${pageTitle(S.screen as Page)}<div class="card">${skeletonHtml("list", t("loading"))}</div>`; }
  const now = T_NOW();
  if (lateReady() && CARE.giving === "done" && S.screen !== "device") { CARE.giving = ""; S.screen = "signin"; }   // the device knows nobody any more
  if (S.screen === "showpass" && !PASSES.ask) S.screen = "passes";   // nobody asks any more: back to the passes
  switch (S.screen) {
    case "signin": return authSignIn();
    case "signup": return authSignUp();
    case "recover": return authRecover();
    case "checks": return `${pageTitle("checks")}${myChecksHtml(MCK, mcLook())}`;
    case "votes": return `${pageTitle("votes")}${mvPage()}`;
    case "learning": S.learn = LV.place(); return `${pageTitle("learning")}<p class="note">${esc(t("ac_mine"))}</p>${LV.html()}`;
    case "documents": return `${pageTitle("documents")}<p class="muted xp-sample">${esc(t("ds_sample"))}</p>${MDS.html()}`;
    case "work": return `${pageTitle("work")}<p class="muted xp-sample">${esc(t("mw_sample"))}</p>${MWK.html()}<div class="actions"><button class="secondary" data-act="go:payslips">${esc(t("page_payslips"))}</button><button class="secondary" data-act="go:expenses">${esc(t("page_expenses"))}</button><button class="secondary" data-act="go:learning">${esc(t("page_learning"))}</button></div>`;
    case "essential": return `${pageTitle("essential")}<p class="muted xp-sample">${esc(t("es_sample"))}</p>${esView().html()}`;
    case "bets": return `${pageTitle("bets")}${bfView().html()}`;
    case "device": if (CARE.giving === "done") return `<div class="cards"><div class="card wide">${late<typeof giveCardHtml>("giveCardHtml")(CARE, CARE_LOOK as never, t)}<div class="actions"><button class="primary" data-act="go:signin">${esc(t("sign_in"))}</button></div></div></div>`;
      return `${pageTitle("device")}<p class="muted xp-sample">${esc(t("dv_sample"))}</p>${careLine()}${careCards()}${MDV.html()}<div class="cards"><div class="card wide">${late<typeof giveCardHtml>("giveCardHtml")(CARE, CARE_LOOK as never, t)}</div></div>`;
    case "expenses": return `${pageTitle("expenses")}<p class="muted xp-sample">${esc(t("xp_sample_on"))}</p>${XP.html()}`;   // sent to the person's manager; the answers come from their business
    case "passes": return `${pageTitle("passes")}${passWalletHtml(PASSES, psLook())}`;
    case "showpass": return PASSES.ask ? authMark() + passAskHtml(PASSES, psLook()) : "";
    case "authorize": return authMark() + elYesHtml(wyLook(), elAsk(), EL.pick);
    case "code": return `${authMark()}${EL.bad ? noticeHtml(t, { level: "error", text: t(EL.bad), field: "wyElCode", how: t("fd_type_again") }) : ""}${elCodeHtml(wyLook(), { typed: EL.typed, ask: EL.found ? { app: EL_TV.name, screen: EL_TV.screen, purpose: "So your films carry on where you stopped.", numbers: EL_TV.numbers, facts: [{ fact: "name", needed: true, value: t("person_name") }] } : null, sample: { code: EL_TV.code, number: EL_TV.number, screen: EL_TV.screen } })}`;
    case "shopping": if (S.pay.trip && (S.pay.step === "review" || S.pay.step === "failed")) { MW.answered(false); S.pay.trip = ""; } return `${pageTitle("shopping")}${MW.shoppingHtml()}`;   // back from paying: the bag as it was
    case "cards": return `${pageTitle("cards")}${S.realUser ? `<div class="cards">${cardsByGroup()}</div>` : MCD.html()}`;
    case "names": MNS.d.partner = !S.realUser; return `${pageTitle("names")}${MNS.html()}`;
    case "ideas": return `${pageTitle("ideas")}${MIDEAS.html()}`;
    case "saved": return `${pageTitle("saved")}<div class="sp">${SPV.open ? spReadHtml(spView(), spLook()) : spListHtml(spView(), spLook())}</div>`;
    case "scan": return `${pageTitle("scan")}${oneScanHtml(personLook(), { ...S.scan, online: S.link !== "offline", samples: SCAN_SAMPLES })}`;
    case "me": return `${pageTitle("me")}<div class="card"><h2>${esc(t("person_name"))}</h2><p class="muted"><span dir="ltr">@${esc(S.signUp.username || "grace.k")}</span></p><div class="lynkid-box"><span>${esc(maskId(LYNKID))}</span></div></div>${S.size === "computer" ? "" : `<div class="card pn-mecard">${placeMenu("list")}</div>`}`;
    case "pay": {
      if (!ready("paylinks")) return `<div class="card pn-pay">${comingSoon(t("pn_k_pay"), t, statePic("coming_soon"), S.notified.has("paylinks"))}</div>`;
      return payHtml(personLook(), { step: S.pay.step, ...(S.pay.trip ? { name: t(S.pay.trip), handle: "corner.shop", what: t("wl_bag"), amount: mrMoney(S.pay.amount) } : S.pay.bill && PC_BILLS[S.pay.bill] ? { name: PC_BILLS[S.pay.bill]!.name, handle: PC_BILLS[S.pay.bill]!.handle, what: t(PC_BILLS[S.pay.bill]!.what), amount: money(S.pay.amount) } : { name: t("shop_name"), handle: "mamas.kitchen", what: t("pn_sample_item"), amount: money(1850) }), ways: payWays(), way: S.pay.way || payWays()[0]?.id || "", online: S.link !== "offline", ...(S.pay.at ? { when: whenOf(S.pay.at) } : {}) });
    }
    case "overview": {
      const todo = S.passkeys.length < 2;
      return `${pageTitle("overview")}${careLine()}<div class="cards">${renameNotices(t, ACCOUNT_SINCE, { act: "nmr" })}
        <div class="card"><h2>${esc(t("overview_welcome", { name: t("person_name") }))}</h2><div class="muted">${esc(t("your_lynkid"))}</div><div class="lynkid-box"><span>${esc(maskId(LYNKID))}</span>${copyIconHtml(t, { name: "LynkID", value: LYNKID })}</div></div>
        <div class="card"><h2>${esc(t("page_security"))}</h2>${todo ? wait(t("overview_security_todo")) : ok(t("overview_security_ok", { n: S.passkeys.length }))}<div class="actions"><button class="secondary" data-act="go:security">${esc(t("page_security"))}</button></div></div>
        <div class="card wide"><h2>${esc(t("shortcuts"))}</h2><div class="actions">${(["businesses", "wallet", "billing", "privacy", "payments", "start"] as Page[]).map((p) => `<button class="secondary" data-act="go:${p}">${icon(PAGE_ICON[p])}<span>${esc(t(`page_${p}`))}</span></button>`).join("")}</div></div>
        ${spHomeHtml(SHELF.onHome(SP_OFFERED, S.link !== "offline"), spLook())}
        ${wayRecentHtml(wayLook(), TRAIL?.nav.trail.recent() ?? [], "/")}
      </div>`;
    }
    case "profile": return `${pageTitle("profile")}${MPIC.html()}<div class="card">${rows([
      kv(esc(t("profile_name")), esc(MNS.display()), `<button class="secondary" data-act="go:names">${esc(t("change"))}</button>`),
      kv(esc(t("profile_username")), "@grace.k", `<button class="secondary" data-act="edit:username">${esc(t("change"))}</button>`),
      kv(esc(t("profile_phone")), `•••• 0471 ${S.contactChange ? wait(t("contact_wait", { when: whenOf(S.contactChange.until) })) : ok(t("verified"))}`, S.contactChange ? `<button class="secondary" data-act="contact:cancel">${esc(t("ntf_act_cancel_change"))}</button>` : `<button class="secondary" data-act="contact:start">${esc(t("change"))}</button>`), kv(esc(t("profile_email")), `g•••@example.org ${ok(t("verified"))}`),
      kv(esc(t("profile_language")), esc(langName(isTest() ? "en" : S.lang)), `<button class="secondary" data-act="shell:globe">${esc(t("change"))}</button>`),
      kv(esc(t("profile_region")), esc(pack().sample ? t("sample_country") : pack().name)), kv(esc(t("profile_timezone")), esc(pack().tz)),
    ])}<p class="muted">${esc(t("username_change_note"))}</p></div>`;
    case "security": return `${pageTitle("security")}${(wySync(), securityHtml(wyLook(), WY))}<div class="cards">${securityCenter(now)}
      <div class="card"><h2>${esc(t("passkeys_devices"))}</h2>${rows(S.passkeys.map((p) => kv(esc(p.device.startsWith("device_") ? t(p.device) : p.device) + (p.here ? ` ${ok(t("this_device"))}` : ""), esc(t("added_on", { when: dateOf(p.at) })), `<button class="secondary" data-act="passkey:remove:${p.locrd}">${esc(t("remove"))}</button>`)))}<div class="actions"><button class="primary" data-act="passkey:add">${icon("ui-plus")}<span>${esc(t("add_passkey"))}</span></button></div><p class="muted">${esc(t("keep_one_passkey"))}</p></div>
      <div class="card"><h2>${esc(t("active_sessions"))}</h2>${rows(S.sessions.map((s) => kv(esc(t("session_line", { site: t(`site_${s.site}`), device: t(s.device), place: t(s.place) })), esc(whenOf(s.at)), `<button class="secondary" data-act="session:revoke:${s.tail}">${esc(t("remove"))}</button>`)))}<div class="actions"><button class="secondary" data-act="session:all">${icon("ui-signout")}<span>${esc(t("sign_out_everywhere"))}</span></button></div></div>
      <div class="card"><h2>${esc(t("recent_events"))}</h2><ul class="evlist">${S.secEvents.slice(0, 8).map((e) => `<li><span class="t">${esc(whenOf(e.at))}</span><span class="w">${esc(t(SECURITY_EVENT_KEY[e.type] ?? e.type))}</span></li>`).join("")}</ul></div>
      <div class="card"><h2>${esc(t("recovery_settings"))}</h2>${rows([ok(t("recovery_code_set")) + `<button class="secondary" data-act="recovery:newcode">${esc(t("new_recovery_code"))}</button>`, kv(esc(t("backup_contact")), "•••• 2210"), kv(esc(t("second_device")), S.passkeys.length > 1 ? ok(t("verified")) : wait(t("not_yet")))])}</div>
      <div class="card wide">${EL.told ? noticeHtml(t, { level: "success", text: EL.told }) : ""}${elAppsHtml(wyLook(), elApps(), EL.stopped, t("revoke"), EL.asking)}</div>
      <div class="card wide"><h2>${esc(t("connected_apps"))}</h2>${S.consents.length ? rows(S.consents.map((c, i) => { const st = consentState(c, now); return kv(esc(`${c.scope}: ${c.purpose}`), st === "ending_soon" ? wait(t("consent_ending", { n: Math.ceil((c.expires - now) / DAY) })) : st === "active" ? ok(t("consent_active", { when: dateOf(c.expires) })) : off(t("ev_consent_withdrawn")), st === "active" || st === "ending_soon" ? `<button class="secondary" data-act="consent:withdraw:${i}">${esc(t("revoke"))}</button>` : ""); })) : `<p class="muted">${esc(t("no_connected_apps"))}</p>`}</div>
    </div>`;
    case "businesses": return `${pageTitle("businesses")}<div class="cards">
      <div class="card"><h2>${esc(t("your_businesses"))}</h2>${rows([kv(esc(t("shop_name")), `${esc(maskId(SHOP_OID))} · ${esc(t("role_owner"))}`, `<button class="primary" data-act="open:business">${esc(t("switch_to"))}</button><button class="secondary" data-act="leave:owner">${esc(t("leave"))}</button>`)])}<p class="muted">${esc(t("last_owner_note"))}</p><div class="actions"><button class="secondary" data-act="go:start">${icon("ui-plus")}<span>${esc(t("create_business"))}</span></button></div></div>
      <div class="card"><h2>${esc(t("ws_title"))}</h2><p class="muted">${esc(t("ws_help"))}</p>${S.workspaces.length ? rows(S.workspaces.map((w) => kv(esc(t(`ws_name_${w.entity}`)), `${esc(t(`ws_kind_${w.entity}`))} · ${esc(t("role_owner"))}`, `<button class="primary" data-act="open:business">${esc(t("switch_to"))}</button>`))) : ""}<div class="actions">${(["person", "company", "organisation"] as const).map((e) => `<button class="secondary" data-act="ws:${e}">${icon(e === "person" ? "ui-user" : e === "company" ? "ui-grid" : "ui-home")}<span>${esc(t(`ws_${e}`))}</span></button>`).join("")}</div><p class="muted">${esc(t("ws_note"))}</p></div>
      <div class="card"><h2>${esc(t("client_businesses"))}</h2>${rows([
        kv(esc(t("client_pharmacy")), `${esc(t("role_accountant"))} · ${ok(t("consent_active", { when: dateOf(now + 300 * DAY) }))}`, `<button class="primary" data-act="open:client1">${esc(t("switch_to"))}</button>`),
        kv(esc(t("client_taxi")), `${esc(t("role_accountant"))} · ${wait(t("consent_missing"))}`, `<button class="secondary" disabled>${esc(t("switch_to"))}</button>`),
      ])}</div></div>`;
    case "orders": return `${pageTitle("orders")}${trackPage(now)}<p class="muted">${esc(t("trk_privacy"))}</p>`;
    case "transactions": return `${pageTitle("transactions")}${RPV.html()}<div class="card"><h2>${esc(t("rp_owed"))}</h2>${rows([kv(esc(t("client_taxi")), `${esc(whenOf(now - 5 * DAY))} · ${esc(money(4200))} · ${wait(t("refund_owed", { amount: money(4200) }))}`)])}</div>`;
    case "addresses": return `${pageTitle("addresses")}${MAD.html()}`;
    case "wallet": return `${pageTitle("wallet")}<div class="rw-cards">
      <div class="card rw-card"><h2>${esc(t("wallet_points"))}</h2>${rows(MR.points().map((x) => kv(esc(x), "")))}<div class="actions"><button class="secondary" data-act="go:memberships">${esc(t("page_memberships"))}</button></div></div>
      <div class="card rw-card"><h2>${esc(t("wallet_vouchers"))}</h2>${rows(MR.vouchers().map((x) => kv(esc(x.what), esc(x.until))))}</div>
      ${MW.walletHtml()}<div class="card rw-card"><h2>${esc(t("rw_kept_h"))}</h2>${MRP.html()}</div></div><div class="cards">${cardsByGroup()}</div>`;
    case "billing": return `${pageTitle("billing")}<div class="cards">
      <div class="card"><h2>${esc(t("shop_name"))}</h2>${rows([kv(esc(t("plan_line", { family: "LynkPOS", tier: "Plus" })), esc(t("next_bill", { amount: money(1200), when: dateOf(now + 7 * DAY) })), `<button class="secondary" data-act="plan:change">${esc(t("change_plan"))}</button>`)])}<div class="actions"><button class="secondary" data-act="go:transactions">${esc(t("invoices"))}</button><button class="secondary" data-act="open:methods">${esc(t("payment_methods"))}</button></div></div>
      <div class="card"><h2>${esc(t("movement_plans"))}</h2>${rows([kv(esc(t("plan_line", { family: "LynkMotion", tier: "Free" })), esc(t("plan_free_note"))), kv(esc(t("plan_line", { family: "LynkGuard", tier: "Free" })), esc(t("plan_free_note")))])}<p class="muted">${esc(t("movement_plans_note"))}</p><div class="actions"><button class="secondary" data-act="plan:change">${esc(t("change_plan"))}</button></div></div>
      <div class="card"><h2>${esc(t("client_pharmacy"))}</h2><p class="muted">${esc(t("no_plans"))}</p></div></div>`;
    case "memberships": return `${pageTitle("memberships")}${MR.html()}<div class="card"><p class="muted">${esc(t("memberships_body"))}</p></div>`;
    case "privacy": return `${pageTitle("privacy")}<div class="card wide">${myDataHtml(MDP, { t, icon, day: dateOf, prefix: "md:", go: "go:" })}</div><div class="card wide md-next">${takeDataHtml(TKD, { t, icon, prefix: "td:", soon: S.realUser ? comingSoon(t("pd_copy"), t, statePic("coming_soon"), S.notified.has(t("pd_copy"))) : null, held: heldNote(S.held) })}</div><div class="cards">
      <div class="card"><h2>${esc(t("terms_title"))}</h2>${rows([kv(esc(t("terms_doc_terms")), esc(t("terms_line", { date: dateOf(Date.parse(TERMS_IN_FORCE.terms) / 1000) }))), kv(esc(t("terms_doc_privacy")), esc(t("terms_line", { date: dateOf(Date.parse(TERMS_IN_FORCE.privacy) / 1000) })))])}</div>
      <div class="card"><h2>${esc(t("page_device"))}</h2><p class="muted">${esc(t("dv_data_rule"))}</p><div class="actions"><button class="secondary" data-act="go:device">${esc(t("dv_space"))}</button></div></div>
      <div class="card"><h2>${esc(t("consent_log"))}</h2>${rows(S.consents.map((c) => kv(esc(`${c.scope}: ${c.purpose}`), esc(dateOf(c.expires)))))}</div>
      <div class="card"><h2>${esc(t("marketing_choices"))}</h2>${rows([`<label class="switch"><input type="checkbox" data-act="toggle:mkemail" ${S.marketing.email ? "checked" : ""}><span>${esc(t("marketing_email"))}</span></label>`, `<label class="switch"><input type="checkbox" data-act="toggle:mkpush" ${S.marketing.push ? "checked" : ""}><span>${esc(t("marketing_push"))}</span></label>`])}</div>
      <div class="card"><h2>${esc(t("close_account"))}</h2><p class="muted">${esc(t("close_hint"))}</p>${elClosingHtml(wyLook(), elApps())}${S.closing ? `${wait(t("close_requested", { when: dateOf(S.closing) }))}<div class="actions"><button class="primary" data-act="close:cancel">${esc(t("keep_account"))}</button></div>${LEAVE.html()}` : `<div class="actions"><button class="secondary" data-act="stepup:close">${esc(t("close_account"))}</button></div>`}</div></div>`;
    case "permissions": pmLoad(); return `<div class="card wide">${permissionsPageHtml(t, PM_STATES)}</div>`;   // PERMISSIONS UPDATE: what this browser lets LynkOmni use
    case "notifications": return notificationSettings();
    case "messages": if (S.ppThread && lateReady()) { PPL.open = S.ppThread; return `${pageTitle("messages")}${PPL.html()}`; } if (lateReady()) PPL.open = "";
      return `${pageTitle("messages")}${pcPage()}${S.pcThread || !lateReady() ? "" : PPL.html()}${S.pcThread ? "" : `<div class="card">${messagesList([...S.sent].sort((x, y) => y.at - x.at).map((m) => ({ ...m, title: t(m.title) })), t, icon, (ms) => whenOf(ms / 1000))}</div>${sentMe()}`}`;
    case "assist": return assistPage();
    case "support": {
      const desk = (side: "internal" | "external") => t(side === "external" ? "support_seller" : "support_workspace");
      const list = S.cases.length ? rows(S.cases.map((c) => kv(esc(t("support_case_line", { desk: desk(c.side), ref: c.ref })), wait(t(S.link === "offline" ? "st_queued" : "st_sent"))))) : `<p class="muted">${esc(t("support_empty"))}</p>`;
      return `${pageTitle("support")}<div class="card">${list}<div class="actions"><button class="primary" data-act="support:internal">${icon("ui-home")}<span>${esc(desk("internal"))}</span></button><button class="secondary" data-act="support:external">${icon("ui-cart")}<span>${esc(desk("external"))}</span></button></div><p class="muted">${esc(t("support_side_note"))}</p><p class="muted">${esc(t("exchange_link"))}</p></div>`;
    }
    case "storefront": {
      const sf = DATA.storefront, tier = "free";
      const handle = S.signUp.username || "grace.k";
      const id = S.idCheck === "confirmed" ? ok(t("sf_identity_done", { ref: SAMPLE_LOVER })) : S.idCheck === "sent" ? `${wait(t("sf_identity_sent"))}<div class="actions"><button class="secondary" data-act="idcheck:poll" data-wait>${esc(t("sf_identity_poll"))}</button></div>`
        : `<div class="actions"><button class="primary" data-act="idcheck:start" data-wait>${icon("ui-lock")}<span>${esc(t("sf_identity_start"))}</span></button></div>`;
      const idCard = S.realUser ? comingSoon(t("sf_identity"), t, statePic("coming_soon"), S.notified.has("identity")) : `<p class="muted">${esc(t("sf_identity_why"))}</p>${id}`;
      return `${pageTitle("storefront")}<div class="cards">
        <div class="card wide"><p class="muted">${esc(t("sf_intro"))}</p><div class="muted">${esc(t("sf_address"))}</div><div class="lynkid-box"><span class="deeplink">shop.lynkomni.com/${esc(handle)}</span></div><div class="actions"><button class="secondary" data-act="open:storefront">${esc(t("sf_open"))}</button></div></div>
        <div class="card"><h2>${esc(t("sf_plan"))}</h2><p>${esc(t("sf_plan_line", { plan: t(`plan_${tier}`), share: pct(sf.share_bps[tier] ?? 0) }))}</p><div class="actions"><button class="secondary" data-act="go:billing">${esc(t("sf_plans_link"))}</button></div></div>
        <div class="card"><h2>${esc(t("sf_identity"))}</h2>${idCard}</div>
        <div class="card wide"><p class="muted">${esc(t("sf_age", { age: n(sf.min_age) }))}</p></div>
      </div>`;
    }
    case "trips": {
      const scopes = ["live", "trips", "zones"] as const;
      const list = S.shares.length ? rows(S.shares.map((x) => kv(esc(`${t("share_with_sample")} · ${t(`share_scope_${x.scope}`)}`), esc(t("share_until", { time: clock(x.until * 1000) })), `<button class="secondary" data-act="share:stop:${esc(x.id)}">${esc(t("share_stop"))}</button>`)))
        : `<p class="muted">${esc(t("share_none"))}</p>`;
      const plan = S.plan ? (S.plan.checked ? ok(t("plan_done")) : `${wait(t("plan_due", { time: clock(S.plan.due * 1000) }))}<p>${esc(t("plan_contacts", { count: n(1) }))}</p><div class="actions"><button class="primary" data-act="plan:checkin">${icon("ui-check")}<span>${esc(t("plan_check_in"))}</span></button></div>`)
        : `<div class="actions"><button class="primary" data-act="plan:set"${S.trusted === "accepted" ? "" : ` disabled data-why="${esc(t("plan_needs_contact"))}"`}>${icon("ui-bolt")}<span>${esc(t("plan_set"))}</span></button></div>`;
      const tc = S.trusted === "none" ? `<div class="actions"><button class="secondary" data-act="tc:ask">${esc(t("tc_invite"))}</button></div>`
        : S.trusted === "asking" ? `${emailFieldHtml({ t }, { id: "tcEmail", label: t("profile_email"), text: WY_FIELDS["tcEmail"] ?? "" })}<div class="actions"><button class="primary" data-act="tc:invite" data-needs-email="tcEmail">${esc(t("tc_invite"))}</button>${PM_STATES["contacts"] === "not_on_device" ? "" : `<button class="secondary" data-act="tc:pick">${icon("ui-user")}<span>${esc(t("pm_k_contacts"))}</span></button>`}<button class="secondary" data-act="tc:remove">${esc(t("cancel"))}</button></div>`
        : S.trusted === "invited" ? `${wait(t("tc_invited"))}<p class="muted">${esc(t("share_with_sample"))}</p><div class="actions"><button class="secondary" data-act="tc:accept">${esc(t("tc_sample_accept"))}</button><button class="secondary" data-act="tc:remove">${esc(t("tc_remove"))}</button></div>`
        : `${ok(t("tc_accepted"))}<p class="muted">${esc(t("share_with_sample"))}</p><div class="actions"><button class="secondary" data-act="tc:remove">${esc(t("tc_remove"))}</button></div>`;
      return `${pageTitle("trips")}<div class="cards">
        <div class="card wide"><p class="muted">${esc(t("trips_intro"))}</p>${S.shareNo ? shareNoHtml() : ""}${list}<div class="actions">${scopes.map((sc) => `<button class="secondary" data-act="share:start:${sc}">${esc(t(`share_scope_${sc}`))}</button>`).join("")}</div><p class="muted">${esc(t("share_visible"))}</p></div>
        <div class="card"><h2>${esc(t("tc_title"))}</h2><p class="muted">${esc(t("tc_note"))}</p>${tc}</div>
        <div class="card"><h2>${esc(t("plan_title"))}</h2><p class="muted">${esc(t("plan_intro"))}</p>${S.trusted === "accepted" || S.plan ? "" : `<p class="muted">${esc(t("plan_needs_contact"))}</p>`}${plan}</div></div>`;
    }
    case "collect": {
      const w = Math.floor(now / 60) + S.passWindow;
      const code = String((w * 7919 + 271828) % 1000000).padStart(6, "0");      // a labelled sample; the real code is made by the cloud (identity/arrive_safe.py)
      return `${pageTitle("collect")}<div class="cards">
        <div class="card wide"><p class="muted">${esc(t("collect_intro"))}</p><div class="lynkid-box"><span class="deeplink" aria-label="${esc(t("page_collect"))}">${esc(code.slice(0, 3) + " " + code.slice(3))}</span></div><p class="muted">${esc(t("collect_changes"))}</p><div class="actions"><button class="secondary" data-act="pass:next">${esc(t("collect_refresh"))}</button></div></div>
        <div class="card"><p>${esc(t("collect_waiting", { count: n(2) }))}</p><p class="muted">${esc(t("collect_once"))}</p></div></div>`;
    }
    case "attendance": {
      if (S.att !== "open") {
        const step = S.att === "closed" ? `<div class="actions"><button class="primary" data-act="att:code">${icon("ui-lock")}<span>${esc(t("att_send_code"))}</span></button></div>`
          : `${wait(t("att_code_sent"))}<div class="actions"><button class="primary" data-act="att:open">${esc(t("att_open"))}</button></div>`;
        return `${pageTitle("attendance")}<div class="card"><p class="muted">${esc(t("att_intro"))}</p>${rows([kv(esc(t("att_org")), esc(t("att_sample_org"))), kv(esc(t("att_pin")), "••••••")])}${step}</div>`;
      }
      const sample = idcn("NIN 1985 0412 3301") ?? "";
      const hidden = (what: "pin" | "idcn", value: string): string => eyeValueHtml({ id: `att-${what}`, value, on: S.attShow === what, act: `att:show:${what}`, words: eyeWords(t, t(`att_${what}`)) });
      const req = S.attRequest ? `${wait(t(S.attRequest.kind === "dispute" ? "att_dispute_sent" : "att_delete_sent", { date: new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeZone: pack().tz }).format((S.attRequest.at + 30 * 86400) * 1000) }))}<p class="muted">${esc(t("att_reminders"))}</p>`
        : `<div class="actions"><button class="secondary" data-act="att:req:delete_my_details">${esc(t("att_delete"))}</button><button class="secondary" data-act="att:req:dispute">${esc(t("att_dispute"))}</button></div>`;
      return `${pageTitle("attendance")}<div class="cards">
        <div class="card"><h2>${esc(t("att_sample_org"))}</h2>${rows([kv(esc(t("att_set")), esc(t("att_set_face_idcn"))), kv(esc(t("att_pin")), hidden("pin", "482915")), kv(esc(t("att_idcn")), hidden("idcn", sample))])}<p class="muted">${esc(t("att_keep_private"))}</p></div>
        <div class="card"><h2>${esc(t("att_records"))}</h2>${rows([kv(esc(t("att_today")), esc(t("att_in_at", { time: "07:58" }))), kv(esc(t("att_yesterday")), esc(t("att_in_out", { a: "07:55", b: "17:04", h: n(9), m: n(9) })))])}<div class="actions"><button class="secondary" data-act="att:proof">${icon("ui-doc")}<span>${esc(t("att_proof"))}</span></button></div><label class="switch"><input type="checkbox" data-act="toggle:wty"${S.wasThisYou ? " checked" : ""}><span>${esc(t("att_was_this_you"))}</span></label></div>
        <div class="card wide"><h2>${esc(t("att_your_details"))}</h2><p class="muted">${esc(t("att_only_manager_edits"))}</p>${req}</div></div>`;
    }
    case "tickets": {
      const live = S.tkLeft ? `<p class="muted">${esc(t("tk_left"))}</p>` : `${ticketCard({ section: "LAB", sectionName: t("tk_sample_section"), code: "A2K9P2", place: S.tkLate ? 7 : 4, waitMinutes: S.tkLate ? 21 : 12 }, t, icon)}<div class="actions"><button class="secondary" data-act="tk:late" ${S.tkLate ? "disabled" : ""}>${esc(t("tk_running_late"))}</button><button class="secondary" data-act="tk:leave">${esc(t("tk_leave"))}</button></div>${S.tkLate ? `<p class="muted">${esc(t("tk_late_once"))}</p>` : ""}`;
      return `${pageTitle("tickets")}<div class="cards"><div class="card">${live}</div><div class="card"><h2>${esc(t("tk_earlier"))}</h2>${rows([kv(`<span dir="ltr">PHA-B8P4T7</span>`, ok(t("tk_done")))])}<p class="muted">${esc(t("tk_no_account"))}</p></div></div>`;
    }
    case "answers": {
      const ORGS = ["sv1", "sv2"];
      const list = S.answers.length ? rows(S.answers.map((id) => kv(esc(t(`ans_${id}`)), "", `<button class="secondary" data-act="ans:del:${id}">${esc(t("ans_delete"))}</button>`))) : `<p class="muted">${esc(t("ans_none"))}</p>`;
      const stop = rows(ORGS.map((o) => kv(esc(t(`ans_org_${o}`)), S.optOut.includes(o) ? off(t("ans_stopped")) : "", S.optOut.includes(o) ? "" : `<button class="secondary" data-act="ans:stop:${o}">${esc(t("ans_dont_ask"))}</button>`)));
      return `${pageTitle("answers")}<div class="cards"><div class="card"><h2>${esc(t("ans_mine"))}</h2>${list}<p class="muted">${esc(t("ans_anonymous_note"))}</p></div><div class="card"><h2>${esc(t("ans_dont_ask"))}</h2>${stop}</div></div>`;
    }
    case "panel": {
      const pay = S.realUser ? comingSoon(t("panel_rewards"), t, statePic("coming_soon"), S.notified.has("survey_rewards")) : `<p class="muted">${esc(t("panel_rewards_sample"))}</p>`;
      const body = S.panel ? `${ok(t("panel_joined"))}<p class="muted">${esc(t("panel_never_seen"))}</p><div class="actions"><button class="secondary" data-act="panel:leave">${esc(t("panel_leave"))}</button></div>`
        : `<p class="muted">${esc(t("panel_intro"))}</p><div class="actions"><button class="primary" data-act="panel:join">${esc(t("panel_join"))}</button></div>`;
      return `${pageTitle("panel")}<div class="cards"><div class="card">${body}</div><div class="card"><h2>${esc(t("panel_rewards"))}</h2>${pay}</div></div>`;
    }
    case "invoices": { const PT_S = late<typeof PT_SAMPLE>("PT_SAMPLE");   // LynkInv's customer portal: the businesses you buy from on account (catalog/portal.v1.json; ts/src/portalbuyer.ts)
      const note = S.ptNote ? noticeHtml(t, { level: "info", text: t(S.ptNote) }) : "";
      return `${pageTitle("invoices")}<div class="card"><p class="muted">${esc(t("pt_sample_on"))}</p>${note}${late<typeof ptBuyerHtml>("ptBuyerHtml")(PT_S.views as unknown as PtView[], S.ptCompany, { t, money: ptCash, icon, prefix: "pt:", role: PT_S.role }, { ...S.ptF, today: PT_S.today })}</div>`;
    }
    case "buyers": { const SU_S = late<typeof SU_SAMPLE>("SU_SAMPLE");   // LynkStock's supplier portal: the businesses you supply (catalog/sourcing.v1.json portal; ts/src/supplierpage.ts)
      const cash = (minor: number, cur: string): string => { try { return new Intl.NumberFormat(locale(), { style: "currency", currency: cur }).format(minor / 100); } catch { return `${cur} ${(minor / 100).toFixed(2)}`; } };
      const note = S.suNote ? noticeHtml(t, { level: "info", text: t(S.suNote) }) : "";
      return `${pageTitle("buyers")}<div class="card"><p class="muted">${esc(t("su_sample_on"))}</p>${note}<div class="of-col">${late<typeof suSupplierHtml>("suSupplierHtml")(SU_S.view as unknown as SuView, { t, money: cash, icon, prefix: "su:", role: SU_S.role }, S.suF)}${late<typeof frSupplierHtml>("frSupplierHtml")(SU_S.fair as unknown as FrSupplierView, { t, money: cash, icon, prefix: "su:", role: SU_S.role }, S.suF)}${late<typeof skSupplierHtml>("skSupplierHtml")(SU_S.account as unknown as AcSupplierView, { t, money: cash, icon, prefix: "su:", role: SU_S.role }, SU_S.view.currency, S.suAcct)}</div></div>`;
    }
    case "payslips": return `${pageTitle("payslips")}<div class="card">${rows([kv(esc(t("payslip_line", { period: "2026-10", employer: t("client_pharmacy") })), "LODOC-9001-0044-2814", `<button class="secondary" data-act="open:payslip">${esc(t("switch_to"))}</button>`)])}<p class="muted">${esc(t("payslips_empty"))}</p></div>`;
    case "payments": {
      if (!ready("paylinks")) return `${pageTitle("payments")}<div class="card">${comingSoon("LynkCart", t, statePic("coming_soon"), S.notified.has("paylinks"))}</div>`;
      return `${pageTitle("payments")}<div class="card"><p class="muted">${esc(t("standing_intro"))}</p>${S.standing.length ? rows(S.standing.map((s, i) => kv(esc(t("standing_line", { merchant: s.merchant, cap: money(s.cap) })), s.active ? ok(t("standing_told")) : off(t("ev_consent_withdrawn")), s.active ? `<button class="secondary" data-act="standing:revoke:${i}">${esc(t("revoke"))}</button>` : ""))) : `<p class="muted">${esc(t("standing_empty"))}</p>`}</div>`;
    }
    case "start": {
      if (!ready("registration")) return `${pageTitle("start")}<div class="card">${comingSoon(t("page_start"), t, statePic("coming_soon"), S.notified.has("registration"))}</div>`;
      const a = S.app;
      if (!a) return `${pageTitle("start")}<div class="card"><p class="muted">${esc(t("start_intro"))}</p><div class="actions"><button class="primary" data-act="start:begin">${icon("ui-bolt")}<span>${esc(t("start_begin"))}</span></button></div></div>`;
      const stepRows = REGISTRATION_STEPS.map((st) => kv(esc(t(`start_step_${st}`)), a.steps[st] ? ok(t("done")) : off(t("not_yet")), a.status === "started" && !a.steps[st] ? `<button class="secondary" data-act="start:step:${st}">${esc(t("done"))}</button>` : ""));
      const foot = a.status === "started" ? `<div class="actions"><button class="primary" data-act="start:submit" data-wait ${canSubmit(a.steps) ? "" : "disabled"}>${esc(t("start_submit"))}</button></div>`
        : a.status === "submitted" ? `${wait(t("start_submitted"))}<div class="actions"><button class="secondary" data-act="start:poll">${esc(t("continue"))}</button></div>` : ok(t("start_approved", { lynkoid: a.lynkoid ?? "" }));
      return `${pageTitle("start")}<div class="card">${rows(stepRows)}${foot}<p class="muted">${esc(t("start_not_before"))}</p></div>`;
    }
  }
  return "";
}

function overlay(): string {
  const wrap = (cls: string, inner: string) => `<div class="overlay ${cls}" data-act="closeoverlay">${inner.replace(/^<(div|aside)/, '<$1 data-act="keep"')}</div>`;
  switch (S.overlay) {
    case "launcher": return wrap("", launcher(pack().services.map((s) => ({ id: s.id ?? s.service, name: namePair(s.name, t).main, plain: namePair(s.name, t).sub, icon: s.icon, href: s.href ?? `/${s.service}`, state: S.realUser ? s.state : "available" })), t, icon));
    case "pages": return wrap("", launcher(PAGES.map((p) => ({ id: `page-${p}`, name: t(`page_${p}`), icon: PAGE_ICON[p], href: pagePath(p), state: "available" as const })), t, icon));
    case "account": return wrap("end", accountMenu({ name: t("person_name"), lynkId: LYNKID, businesses: [{ id: "b1", name: t("shop_name"), current: true }, { id: "b2", name: t("client_pharmacy"), current: false }], role: "owner", roles: ["owner", "manager"], theme: S.mode === "lite" ? "lite" : S.mode === "sunlight" ? "sunlight" : S.theme, language: langName(isTest() ? "en" : S.lang), region: pack().sample ? t("sample_country") : pack().name, view: { name: t(IFACE_NAME[S.choice?.interface ?? "universal"] ?? "iface_universal") },
      links: [{ act: "go:storefront", label: t("page_storefront"), icon: "ui-cart" }, { act: "go:support", label: t("support_seller"), icon: "ui-info" }, { act: "go:trips", label: t("page_trips"), icon: "ui-globe" }, { act: "go:collect", label: t("page_collect"), icon: "ui-qr" }, { act: "go:messages", label: t("page_messages"), icon: "product-chat" }, { act: "go:assist", label: t("page_assist"), icon: "product-assist" }, { act: "lock:start", label: t("lock_title"), icon: "ui-lock" }] }, t, icon));
    case "view": return wrap("", viewSheet({ current: S.choice?.interface ?? "universal", rule: S.choice?.rule ?? "safe_default", options: [...VIEWS], ownerOnly: false, canChange: true }, t, icon));
    case "globe": return wrap("", globeSheet(Object.entries(PACKS).map(([code, p]) => ({ code, native: p.native, dir: p.dir })), DATA.packOrder.map((c) => ({ code: c, name: (DATA.packs[c] as CountryPack).sample ? t("sample_country") : regionName(c, isTest() ? "en" : S.lang, (DATA.packs[c] as CountryPack).name) })), { language: isTest() ? "en" : S.lang, region: pack().code }, t) + namesChoice(t, { scope: "person", act: "nmc", canChange: true }));
    case "cmd": {
      const index: Entry[] = [...PAGES.map((p): Entry => ({ id: p, kind: "setting", title: t(`page_${p}`), act: `go:${p}` })), { id: "h1", kind: "help", title: t("help_article_1"), act: "shell:help" }, { id: "h2", kind: "help", title: t("help_article_2"), act: "shell:help" }, { id: "a1", kind: "action", title: t("sign_out_everywhere"), act: "session:all" }, { id: "a2", kind: "action", title: t("support_seller"), act: "support:external" }, { id: "h3", kind: "help", title: t("help_storefront"), act: "shell:help" }, { id: "v1", kind: "setting", title: t("change_view"), act: "shell:view" }, { id: "a3", kind: "action", title: t("lock_title"), act: "lock:start" }];
      return wrap("", commandBar(S.query, search([...index, { id: "names-az", kind: "help", title: t("nm_az_title"), act: "open:names-az" }, ...nameEntries(t)], S.query), t, icon, true, index.filter((e) => e.kind === "action").slice(0, 3).map((e) => e.title)));
    }
    case "help": return wrap("end", helpPanel(t(`page_${signedIn() ? (S.screen as Page) : "security"}`), [...(S.screen === "storefront" || S.screen === "support" ? [{ id: "3", title: t("help_storefront"), href: "/faq/storefront/start" }] : []), ...(S.screen === "security" || S.screen === "messages" || S.screen === "assist" || S.screen === "notifications" ? [{ id: "4", title: t("lock_title"), href: "/faq/account/lock-everything" }, { id: "5", title: t("page_messages"), href: "/faq/account/messages" }, { id: "6", title: t("page_assist"), href: "/faq/assist/history" }] : []), { id: "1", title: t("help_article_1"), href: "/faq/account/recovery" }, { id: "2", title: t("help_article_2"), href: "/faq/account/passkeys" }, { id: "names", title: t("nm_az_title"), href: "/names" }], t, icon,
      askBox({ query: S.ask, results: S.ask ? kpMore(askFirst(S.ask), lookup(knowledge(), S.ask)) : [], suggest: knowledge().slice(0, 3).map((e) => e.q), online: S.link !== "offline", builtOn: dateOf(T_NOW()) }, t, icon)));
    case "bell": {
      const present = AREAS.filter((a) => S.lines.some((l) => MESSAGES.kinds[l.kind]?.area === a)).map((a) => ({ id: a, label: t(`ntf_area_${a}`) }));
      return wrap("end", bell(shownLines(), { filter: S.bellFilter, lastOpened: S.lastOpened, areas: present }, t, icon, (ms) => clock(ms)));
    }
    case "why": { const l = shownLines().find((x) => x.nid === S.whyNid); return l ? wrap("", whySheet(l, t, icon)) : ""; }
    case "sync": return wrap("bottom", syncSheet(sync(), t, icon, clock));
    case "names": return wrap("", namesSheet(t, S.namesFocus, { close: "closeoverlay", icon }));
    case "stepup": return wrap("", `<div class="sheet" role="dialog" aria-labelledby="wyStepT">${(wySync(), stepUpHtml(wyLook(), WY))}</div>`);   // password, passkey and 2FA: any one (PASSWORD UPDATE 107)
    default: return "";
  }
}

let lastOverlay: Overlay = null;
const WAIT = new PageWait(), FIRST = { on: false };
/** Words beside the screen are written again only when they change: the same words put back would make the browser lay the page out again. */
const DRAWN = new Map<string, string>();
const drawnOnce = (id: string, v: string, put: (el: HTMLElement) => void): void => { if (DRAWN.get(id) === v) return; const el = document.getElementById(id); if (!el) return; put(el); DRAWN.set(id, v); };
const textOnce = (id: string, v: string): void => drawnOnce(id, v, (el) => { el.textContent = v; });
/** Draws the page while somebody types: the box they are in keeps the focus and the caret. */
function drawTyping(el: HTMLInputElement): void {
  const a = el.selectionStart, z = el.selectionEnd; draw(); const again = el.id ? document.getElementById(el.id) as HTMLInputElement | null : null;
  if (again && again !== el && again.tagName !== "SELECT") { again.focus({ preventScroll: true }); try { again.setSelectionRange(a, z); } catch { /* this kind of box keeps no caret */ } }
}
function draw(): void { if (S.screen === "showpass" && !PASSES.ask) S.screen = "passes";   /* nobody asks any more: back to the passes */ const dh = anyDeviceHtml(t); drawnOnce("cDevice", dh, (el) => { el.innerHTML = dh; });   /* how this device is used (owner, 2026-11-26) */
  if (lastOverlay === "bell" && S.overlay !== "bell" && S.overlay !== "why") S.lastOpened = Date.now();   // New becomes Earlier once the bell was seen
  if (S.overlay === "bell") S.lines.forEach((l) => { l.seen = true; });
  lastOverlay = S.overlay;
  S.choice = choose(); S.size = SIZE_OF_CLASS[S.choice.class] ?? "computer";
  const d = $("#display");
  if (d.dataset["deviceClass"] !== S.choice.class) d.dataset["deviceClass"] = S.choice.class; if (d.dataset["interface"] !== S.choice.interface) d.dataset["interface"] = S.choice.interface;      // type scale and focus rules per device (design tokens)
  if (d.className !== `display ${S.theme}`) d.className = `display ${S.theme}`;
  if ((S.mode || null) !== d.getAttribute("data-mode")) { if (S.mode) d.setAttribute("data-mode", S.mode); else d.removeAttribute("data-mode"); }
  const wantLang = S.lang === "xx-rtl" ? "ar" : S.lang === "xx" ? "en" : S.lang;
  if (d.lang !== wantLang) d.lang = wantLang;   // only on a change: setting the same value still restyles the whole screen
  const wantDir = S.lang === "xx-rtl" ? "rtl" : S.lang === "xx" ? "ltr" : PACKS[S.lang]?.dir ?? "ltr";
  if (d.dir !== wantDir) d.dir = wantDir;
  for (const p of document.querySelectorAll<HTMLElement>("#panel, #log, #emkCtl")) { if (p.lang !== d.lang) p.lang = d.lang; if (p.dir !== d.dir) p.dir = d.dir; }   // the "Try it" controls speak the same language
  const logo = brandMark(DATA.brand.places, "web-header", S.theme === "dark", "brandfill", HEADER_ROOM[S.size]);
  const paying = S.screen === "pay";
  const head = paying ? focusHeadHtml(personLook(), { chip: connectionChip(sync(), t, icon), act: "pay:back", cancel: payLeaveAsks(S.pay.step) }) : header({ logo, nav: [], notifications: signedIn() ? S.lines.filter((l) => !l.read && MESSAGES.priorities[MESSAGES.kinds[l.kind]?.priority ?? "low"]?.raises_count).length : 0, signedIn: signedIn(), title: S.size === "computer" || !signedIn() ? undefined : t("site_short"), surface: "app" }, S.size, t, icon);
  const layout = pageLayout();
  const nav = signedIn() ? personBarHtml(personLook(), { layout, screen: paying ? "pay" : "home", page: S.screen }) : "";
  const beside = nav.includes("ash-rail"), column = signedIn() && S.size === "computer" ? placeMenu("column") : "";
  const row = signedIn() && !column && personPlaceOf(S.screen) !== "me" ? placeMenu("row") : "";   // Me lists its many pages on its own page, one tap away; a short place shows them all, wrapped
  const toasts = S.undo.openToasts(Date.now()).map((u) => undoToast(u, Date.now(), t, icon)).join("");
  const shellHtml = `<div class="shell">${head}<div class="shell-body">${beside ? nav : "<i hidden></i>"}${column || "<i hidden></i>"}<main class="shell-main" id="main"><div data-wait-area data-wrap>${paying ? "" : crumbs()}${row}${page()}</div>${paying ? "" : `<div class="footer-line">${esc(S.realUser ? "" : t("sandbox"))} <span class="deeplink">account.lynkomni.com${esc(screenPath())}</span></div><div id="footSlot"></div>`}</main></div>${beside ? "" : nav}${overlay()}<div class="toasts">${toasts}</div></div>`;
  const typing = typedIn(d);
  if (!patchShell(d, shellHtml)) { d.innerHTML = shellHtml; placeFooter(d); }
  typing();
  const drawnNow = `${screenPath()}|${S.pcThread}|${S.ppThread}`;
  if (drawnAt !== drawnNow) { if (scrolled) { const m = document.getElementById("main"); if (m) m.scrollTop = 0; scrolled = false; } drawnAt = drawnNow; }   // another page or chat starts at its top; Back puts the kept scroll back after this
  const dc = `device ${S.size}${turned() ? " side" : ""}`; if ($("#device").className !== dc) $("#device").className = dc;
  if (S.testSize !== "auto") applyLayout(d, layout);
  if ($("#tab").className !== `tab ${S.theme}`) $("#tab").className = `tab ${S.theme}`;                       // the tab and its icon follow the page theme (brand surface "favicon")
  textOnce("url", `https://account.lynkomni.com${screenPath()}`);
  textOnce("tabTitle", t("site_title"));
  textOnce("screensHint", t("screens_hint"));
  document.querySelectorAll<HTMLElement>("#stateButtons button").forEach((b) => b.classList.toggle("on", b.dataset["state"] === S.screen));
  if (WAIT.firstOpen !== FIRST.on) WAIT.setFirstOpen(FIRST.on);      // PLACEHOLDER UPDATE 83: the page waits well on a first open
  wireOutLinks(d, { t: () => t, icon: (id) => DATA.icons[id] ?? "" });   // every link that leaves LynkOmni asks first (EXTERNAL LINKS)
  newsWire(d); wireFields(d, wyFieldCtx()); wireCodes(d, { t, lang: locale() }); wireNotices(d); if (S.screen === "documents" && lateReady()) MDS.wire(d); chatToEnd(d);
  WAIT.apply(d, { t, online: () => S.link !== "offline", redraw: draw, retryAct: PAGE_RETRY, retryClass: "ph-retry" });
  camSeen();
  TRAIL?.seen(); BAR?.();
}
// ---- PERMISSIONS UPDATE (section 109): this browser's access, read from the browser itself; Ask now goes through the one gate ----
const PM_STATES: Partial<Record<Access, AccessState>> = {};
let pmLoaded = false;
function pmLoad(): void {
  if (pmLoaded) return;
  pmLoaded = true;
  void Promise.all(ACCESS_KINDS.map(async (k) => { PM_STATES[k] = await accessState(k); })).then(() => { if (S.screen === "permissions" || S.screen === "notifications") draw(); });
}
const PM_GATE = new AccessGate({ root: () => document.getElementById("device"),   // the whole device, so the card stays in view however far the page is scrolled
  t: () => t, device: "own", screen: () => null, icon: (id) => DATA.icons[id] ?? "" });
/** Choose your sounds (NOTICE): the person's own sound for each group, chosen and edited on this device. */
const SOUND_HOST = new SoundHost({ redraw: () => { if (S.screen === "notifications") draw(); }, mic: async () => ((await PM_GATE.need("microphone")) === "use" ? openMicrophone() : null) });
/** What is coming is kept on this device and rings here without internet (ts/src/noticekept.ts). */
const COMING = new ComingList({ due: (d) => { for (const c of [...d.ring, ...d.bell]) tell(c.kind, "remind_sample"); if (d.ring.length) ringFor("reminders", () => undefined, { kind: "personal_reminder" }); if (S.screen === "notifications") draw(); } });
const MORE = { copy: "" as CopyState, stopped: [] as string[] };
const SOUND_GROUP: Record<string, string> = { danger: "sy_g_danger", security: "sy_g_security", messages: "sy_g_messages", orders: "sy_g_orders", money: "sy_g_money", work: "sy_g_work", reminders: "sy_g_reminders", other: "sy_g_other" };
/** NOTICE: whether notifications reach this device, how much may reach the person and when it is quiet (kept on this device). */
const NOTE_HOST = new NoticeHost({ redraw: () => { if (S.screen === "notifications") draw(); }, mayAsk: async () => (await PM_GATE.need("notifications")) === "use",
  reg: async () => (await noticeReg()) as never });
/** The page's background program, or null where this browser gives none (a page opened as a file). */
async function noticeReg(): Promise<ServiceWorkerRegistration | null> { try { return (typeof navigator !== "undefined" && "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null) ?? null; } catch { return null; } }
async function pmAsk(kind: Access): Promise<void> {
  const d = await PM_GATE.need(kind);
  PM_STATES[kind] = d === "use" ? "allowed" : await accessState(kind);
  draw();
}
function drawLog(): void {
  const box = $("#log");
  const chip = (s: UserState) => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
  box.innerHTML = S.events.slice(0, 40).map((e) => `<li><span class="n">#${e.n}</span><code>${esc(e.type)}</code><span class="org">${e.origin}</span>${chip(e.sync)}</li>`).join("") || `<li class="empty">No events yet. Try the page.</li>`;
}

/** Text from the page never carries HTML characters into state; a choice is only ever one of the known values. */
const plain = (s: string): string => s.replace(/[<>"'&]/g, "");
const pick = <V extends string>(allowed: readonly V[], value: string, fallback: V): V => allowed.find((x) => x === value) ?? fallback;
/** Which crucial action (catalog/ways-in.v1.json step_up.actions) a step on this page is. */
const stepAction = (then: string): string => then.startsWith("lock:start") ? "sign_out_everywhere" : then.startsWith("lock:") ? "unlock_everything" : then.startsWith("adv:") ? "advanced_protection_change"
  : then.startsWith("contact:") ? "contact_change" : then.startsWith("assistc:") ? "assist_sensitive_action" : then.startsWith("passkey:") ? "remove_passkey" : then === "close" ? "close_account"
  : then.startsWith("recovery:") ? "new_recovery_code" : then.startsWith("merge:") ? "account_merge" : then.startsWith("kd:") ? "card_rules_loosen" : then.startsWith("oc:") ? "chat_open" : "close_account";
const stepUp = (then: string): void => { S.stepup = { ok: false, then }; stepUpOpen(WY, stepAction(then), "go:stepok", "sheet"); S.overlay = "stepup"; draw(); };
function act(a: string): void {
  if (SOUND_HOST.act(plain(a))) return;                          // Choose your sounds
  if (a === "nm:copy:ask" || a === "nm:copy:end") { MORE.copy = a.endsWith("ask") ? "asked" : ""; record("NotificationChoiceChanged", "server", { copy: MORE.copy || "ended" }); draw(); return; }
  if (a.startsWith("nm:pause:")) { const id = plain(a.slice(9)); MORE.stopped = MORE.stopped.includes(id) ? MORE.stopped.filter((x) => x !== id) : [...MORE.stopped, id]; record("NotificationChoiceChanged", "server", { records_stopped: MORE.stopped.length }); draw(); return; }
  if (NOTE_HOST.act(plain(a), t)) return;                         // whether notifications arrive, how much and when
  if (namesAct(plain(a), "nmc", "person")) { draw(); return; }   // the person's own choice of how names show, on every device
  if (renameAct(plain(a), "nmr")) { draw(); return; }             // a one-time "has a new name" notice, closed
  const nf = namesFocusOf(plain(a));                              // Names A to Z and "Which one do I need?" from search and help
  if (a.startsWith("rn:")) { if (lateReady() && RO.act(a)) draw(); return; }   // LynkAssist's chat
  if (nf !== null) { S.namesFocus = nf; S.overlay = "names"; draw(); focusName(document, nf); return; }
  SME.from = WY_FIELDS["smeFrom"] ?? "";
  if (smeAct(SME, plain(a))) { if (a === "sme:again") delete WY_FIELDS["smeFrom"]; draw(); return; }
  if (a.startsWith("ps:")) { psAct(a.slice(3)); return; }
  const [k, v = ""] = plain(a).split(/:(.*)/s);
  const now = T_NOW();
  switch (k) {
    case "keep": return;
    case "pt": {   // the customer portal: every action is a request the business or the provider answers; it shows here once confirmed
      const [what = "", ref = ""] = v.split(/:(.*)/s);
      if (what === "stmt") { const S_ = late<typeof PT_SAMPLE>("PT_SAMPLE"), view = (S_.views as unknown as PtView[]).find((x) => x.customer === S.ptCompany) ?? (S_.views as unknown as PtView[])[0], kind = OUTPUT_KINDS.find((x) => x === ref); if (view && kind) deliverOutput(late<typeof ptStatementDoc>("ptStatementDoc")(view, t, ptCash, S_.today, isTest() ? "en" : S.lang, document.querySelector("#display")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr"), kind); return; }
      if (what === "company") { S.ptCompany = ref; S.ptNote = ""; }
      else S.ptNote = what === "download" ? "pt_ok_downloaded_sample" : what === "pay" || what === "payall" ? "pt_ok_sent" : what === "dispute" ? "pt_ok_disputed" : what === "promise" ? "pt_ok_promised" : what === "plan" ? "pt_ok_plan_asked" : what === "accept" ? "pt_ok_accepted" : "pt_ok_turned_down";
      draw(); return;
    }
    case "su": {   // the supplier portal sample: every action is a request the business answers; it shows here once accepted
      if (v.startsWith("sk:skc:")) S.suAcct.grid.act(v.slice(3)); else S.suNote = "su_ok_sample";   // the catalogue table itself works here
      draw(); return;
    }
    case "wy": {
      const r = waysAct(WY, plain(a), wySample);
      for (const e of r.also ?? []) record(e, "server", e === "StepUpPassed" ? { scope: "sensitive" } : {});
      if (r.go === "stepok") { act("stepup:ok"); return; }                                       // the step-up card passed: the page's own step goes on
      if (S.overlay === "stepup" && !WY.step) { S.overlay = null; S.stepup = null; draw(); return; } // Cancel on the step-up card
      // a sign-in goes through the account's own sign-in step (new device alert and cool-off); a passkey on this device is known
      if (r.event === "SessionStarted") { act(`signin:${plain(a) === "wy:si:way:passkey" ? "passkey" : "other"}`); return; }
      if (r.event) record(r.event, "server", {});
      if (r.go === "signup" || r.go === "recover" || r.go === "signin" || r.go === "security") S.screen = r.go;
      if (r.go?.startsWith("focus:")) { draw(); $<HTMLInputElement>(`#${r.go.slice(6)}`)?.focus(); return; }
      if (r.event === "SessionStarted" || r.event === "AccountCreated") S.screen = "overview";
      draw(); return;
    }
    case "closeoverlay": case "closesheet": S.overlay = null; draw(); return;
    case "shell": {
      const map: Record<string, Overlay> = { launcher: "launcher", account: "account", globe: "globe", search: "cmd", help: "help", bell: "bell", sync: "sync", menu: "launcher" };
      if (v === "theme") { S.theme = S.theme === "dark" ? "light" : "dark"; $<HTMLInputElement>("#cDark").checked = S.theme === "dark"; S.overlay = null; draw(); return; }
      if (v === "signout") { S.screen = "signin"; S.overlay = null; record("SessionRevoked", "server", { by: "self" }); draw(); TRAIL?.clear("sign_out"); return; }
      if (v === "signin") { S.screen = "signin"; S.overlay = null; draw(); return; }
      if (v === "voice") { S.overlay = null; draw(); return; }
      if (v === "view" || v === "why") { S.overlay = "view"; draw(); if (v === "why") $("#whyView")?.focus(); return; }
      S.overlay = S.overlay === map[v] ? null : (map[v] ?? null); S.query = ""; draw();
      if (S.overlay === "cmd") $<HTMLInputElement>("#cmdIn")?.focus();
      return;
    }
    case "track": {   // the Track home: open an item to its steps, choose a kind, or go where it needs the person
      const [what = "", w = ""] = v.split(":");
      if (what === "kind") { S.track = { kind: w || null, open: null }; draw(); return; }
      if (what === "need") { const x = TRACKED[w], i = x ? homeItem(TRK, x.kind, x.record, w, now) : null, to = i ? homeNeed(i) : null, p = to ? pageAt(to.page) : null; if (p) { S.screen = p; S.overlay = null; } draw(); return; }
      S.track.open = S.track.open === w ? null : w; draw(); return;
    }
    case "way": {   // the Back arrow that names where it goes, and Recent (NAVIGATION UPDATE 102.10)
      if (v === "back") { TRAIL?.back(); return; }
      const to = PAGES.find((x) => pagePath(x) === v.slice(3)); if (to) { S.screen = to; S.pcThread = ""; S.ppThread = ""; S.overlay = null; draw(); } return;
    }
    case "nav": { if (v === "more") { S.overlay = S.overlay === "pages" ? null : "pages"; draw(); return; } S.screen = pick(SCREENS, v, S.screen); S.overlay = null; draw(); return; }
    case "ptab": { const to = PLACE_START[v]; if (to) S.screen = pick(SCREENS, to, S.screen); S.overlay = null; draw(); return; }
    case "sp": {   // Saved posts: save (online only), read, remove; online again, the cloud's answer settles each copy
      const [what = "", key = ""] = v.split(":"); SPV.told = null;
      if (what === "save" && S.link !== "offline") { const r = SHELF.save(SP_OFFERED.find((x) => x.key === key) ?? null); SPV.told = r.ok ? { level: "success", word: "lb_sv_ok_saved" } : { level: "error", word: r.why }; }
      if (what === "open" && SHELF.has(key)) { if (S.link !== "offline") SHELF.settle(spAnswer); SPV.open = key; }
      if (what === "remove" && SHELF.remove(key)) { SPV.open = null; SPV.told = { level: "success", word: "lb_sv_ok_removed" }; }
      if (what === "back") SPV.open = null;
      if (what === "home") SHELF.showOnHome(!SHELF.home);
      if (what === "away") SHELF.putAway(key);
      draw(); return;
    }
    case "td": {
      if (v === "make" || v === "send") {
        S.held = holds("data_export"); if (S.held) { record("SensitiveActHeld", "server", { act: "data_export", why: S.held }); draw(); return; }
        const what = TKD.act(v, S.link !== "offline"); if (what && fresh(a)) void takeFile(what); else draw(); return;
      }
      TKD.act(v, S.link !== "offline"); if (v === "connect" && TKD.storage === "asked") setTimeout(() => { TKD.answer("consent", true); draw(); }, 3000);   // the person says yes on the sample storage's page
      draw(); return;
    }
    case "md": MDP.act(v, S.link !== "offline"); draw(); return;   // LynkID: what is kept, deleted by the person
    case "wl": wlGo(MW.act(`wl:${v}`)); return;   // gift cards, orders waiting, scan and pay yourself
    case "op": MPIC.act(`op:${v}`); return;
    case "oi": MIDEAS.act(`oi:${v}`); draw(); return;
    case "ol": LEAVE.act(`ol:${v}`); draw(); return;
    case "fk": IDH.act(`fk:${v}`, T_NOW() * 1000); draw(); return;
    case "pp": PPL.act(`pp:${v}`); S.ppThread = PPL.open; draw(); return;   // friends and family
    case "mn": MNS.act(`mn:${v}`); draw(); return;   // your names
    case "kd": MCD.act(`kd:${v}`); if (S.overlay !== "stepup") draw(); return;   // my cards
    case "mrp": MRP.act(`mrp:${v}`); draw(); return;   // the wallet's own copies
    case "ds": MDS.act(`ds:${v}`); draw(); return;   // Documents: signing needs the internet and the version they opened
    case "mw": MWK.act(`mw:${v}`); draw(); return;   // My work: each ask is a request the manager answers
    case "bf": bfView().doAct(`bf:${v}`); draw(); return;   // My bets
    case "es": esView().doAct(`es:${v}`); draw(); return;   // Pay a provider
    case "dv": MDV.act(`dv:${v}`); draw(); return;   // This device
    case "nd": CARE.act(plain(a)); return;           // set it up, use less data today, give it away
    case "ad": MAD.act(`ad:${v}`); draw(); return;   // saved addresses and delivery wishes
    case "rp": RPV.act(`rp:${v}`); draw(); return;   // My receipts: a scanned paper joins only on the person's yes
    case "xp": XP.act(`xp:${v}`); draw(); return;   // My expenses
    case "mr": MR.act(`mr:${v}`); draw(); return;   // My points and rewards
    case "al": LV.act(`al:${v}`); draw(); return;   // My learning
    case "mv": { const [what = "", id = ""] = v.split(":"), to = MV.act(what, id, S.link !== "offline"); if (S.screen === "messages") S.screen = "votes"; if (to) record("PageOpened", "device", { address: to }); draw(); return; }   // My votes: the ballot opens at vote.lynkomni.com
    case "mc": { const [what = "", id = ""] = v.split(":"), out = OUTPUT_KINDS.find((x) => x === id); if (what === "out" && out) { deliverOutput(mcDoc(MCK, mcLook(), t("page_checks"), isTest() ? "en" : S.lang, document.querySelector("#display")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr"), out); return; } MCK.act(what, id, S.link !== "offline"); draw(); return; }   // My checks: every act is the person's own
    case "scan": {
      const [what = "", x = ""] = v.split(":");
      if (what === "camera") { void camOn(); return; }
      if (what === "stop") camOff();
      if (what === "check") readScan(S.scan.text);
      if (what === "clear") S.scan = { text: "", read: null, camera: "off" };
      if (what === "sample") { const s = SCAN_SAMPLES[Number(x)]; if (s) { camOff(); readScan(s.text); } }
      if (what === "go" && S.scan.read && S.link !== "offline") openCode(S.scan.read);
      draw(); if (what === "sample" || what === "check") document.getElementById("pnRead")?.scrollIntoView({ block: "nearest" }); return;
    }
    case "pay": {
      if (v === "send") paySend();
      if (v === "again") S.pay.step = payMove("failed", "review");
      if (v === "back") { if (TRAIL?.canBack()) TRAIL.back(); else { S.screen = "scan"; draw(); } return; }
      if (v === "close") S.screen = S.pay.trip ? "shopping" : S.pay.bill ? "messages" : "transactions";
      draw(); return;
    }
    case "pc": pcAct(v); return;
    case "oc": ocAct(v); return;
    case "go": S.screen = pick(SCREENS, v, S.screen); S.overlay = null; S.pcThread = ""; S.ppThread = ""; if (v === "recover") S.recover = { otherDevice: null, hasCode: null, started: null }; draw(); return;
    case "place": { const p = v.replace(/^page-/, ""); if (v.startsWith("page-")) S.screen = pick(SCREENS, p, S.screen); S.overlay = null; draw(); return; }
    case "lang": S.lang = pick(Object.keys(PACKS), v, S.lang); $<HTMLSelectElement>("#cLang").value = S.lang; S.overlay = null; draw(); return;
    case "view": S.override = v === "auto" ? null : (VIEWS as readonly string[]).includes(v) ? v : null; S.overlay = null; draw(); record("InterfaceChosen", "device", { interface: S.choice?.interface, rule: S.choice?.rule }); return;
    case "support": {
      if (v !== "internal" && v !== "external") { S.overlay = null; record("AccountAction", "device", { action: a }); draw(); return; }
      const ref = SAMPLE_CASES[S.cases.length % SAMPLE_CASES.length] as string;
      S.cases.unshift({ side: v, ref }); S.screen = "support"; S.overlay = null;
      record("SupportCaseOpened", S.link === "offline" ? "device" : "server", { case: ref, side: v, channel: v === "external" ? "seller_support" : "support" }); draw(); return;
    }
    case "att": {
      const [what = "", x = ""] = v.split(":");
      if (what === "code") S.att = "code_sent";
      else if (what === "open") S.att = "open";
      else if (what === "show") { S.attShow = S.attShow === x ? "" : (x === "pin" ? "pin" : "idcn"); if (S.attShow === "pin") record("AttendancePinShown", "server", { member_id: SAMPLE_MEMBER, by: SAMPLE_MEMBER }); }
      else if (what === "req" && (x === "delete_my_details" || x === "dispute")) { S.attRequest = { kind: x, at: now }; record("AttendanceRequestRaised", "server", { member_id: SAMPLE_MEMBER, request_id: SAMPLE_MEMBER, kind: x }); }
      else if (what === "proof") record("AccountAction", "device", { action: "proof_of_attendance" });
      draw(); return;
    }
    case "tk": {
      if (v === "late" && !S.tkLate) { S.tkLate = true; record("TicketRunningLate", "server", { ticket_id: SAMPLE_MEMBER }); }
      if (v === "leave") { S.tkLeft = true; record("TicketLeft", "server", { ticket_id: SAMPLE_MEMBER }); }
      draw(); return;
    }
    case "ans": {
      const [what = "", x = ""] = v.split(":");
      if (what === "del") { S.answers = S.answers.filter((y) => y !== x); record("SurveyAnswerDeleted", "server", { answer_id: SAMPLE_MEMBER }); }
      if (what === "stop" && !S.optOut.includes(x)) { S.optOut.push(x); record("SurveyOptOut", "server", { organisation_id: SAMPLE_MEMBER }); }
      draw(); return;
    }
    case "panel": {
      S.panel = v === "join"; record("PanelMembership", "server", { member_ref: SAMPLE_MEMBER, state: S.panel ? "joined" : "left" }); draw(); return;
    }
    case "share": {
      const [what, x] = [v.split(":")[0], v.split(":").slice(1).join(":")];
      if (what === "start" && (x === "live" || x === "trips" || x === "zones")) { void PM_GATE.need("location").then(async (d) => {   // a trip is shared only once this device may tell where it is
        const said = await accessState("location"); PM_STATES["location"] = said; S.shareNo = d === "use" ? "" : said === "allowed" ? "blocked" : said; if (d !== "use") { draw(); return; }
        const at = T_NOW(), id = `share-${S.shares.length + 1}`; S.shares.push({ id, scope: x, until: at + 3 * 3600 }); record("LocationShareStarted", "device", { share_id: id, scope: x, ends_at: at + 3 * 3600 }); draw(); }); return; }
      if (what === "stop") { S.shares = S.shares.filter((y) => y.id !== x); record("LocationShareEnded", "device", { share_id: x, reason: "stopped" }); }
      draw(); return;
    }
    case "pass": S.passWindow += 1; draw(); return;
    case "idcheck": {
      if (v === "start" && !S.idCheck) { S.idCheck = "sent"; record("IdentityCheckRequested", "device", { purpose: "first_paid_offer", partner: "sandbox" }); }
      if (v === "poll" && S.idCheck === "sent" && S.link !== "offline") { S.idCheck = "confirmed"; record("IdentityCheckConfirmed", "server", { lover: SAMPLE_LOVER, by: "partner" }); }
      draw(); return;
    }
    case "tc":   // trusted contacts: invited first; safety alerts go only to a contact who accepted (free, in the app or by email)
      if (v === "ask") { S.trusted = "asking"; pmLoad(); draw(); return; }
      if (v === "pick") { void PM_GATE.need("contacts").then((d) => { const got = d === "use" ? takeContactEmail() : ""; if (got) WY_FIELDS["tcEmail"] = got; draw(); }); return; }   // one contact, picked in the device's own list
      if (v === "invite") { S.trusted = "invited"; delete WY_FIELDS["tcEmail"]; record("TrustedContactInvited", "server", {}); draw(); return; }
      if (v === "accept" && S.trusted === "invited") { S.trusted = "accepted"; record("TrustedContactAccepted", "server", {}); draw(); return; }
      if (v === "remove" && S.trusted === "asking") { S.trusted = "none"; delete WY_FIELDS["tcEmail"]; draw(); return; }
      if (v === "remove") { S.trusted = "none"; S.plan = null; record("TrustedContactRemoved", "server", { by: "person" }); draw(); return; }
      return;
    case "plan": if (v === "set" && S.trusted !== "accepted") return;
      if (v === "set") { S.plan = { due: now + 2 * 3600, checked: false }; record("TripPlanSet", "device", { due_at: S.plan.due, contacts: 1 }); draw(); return; }
      if (v === "checkin" && S.plan) { S.plan.checked = true; record("TripPlanCheckedIn", "device", {}); draw(); return; }
      S.overlay = null; record("AccountAction", "device", { action: a }); draw(); return;
    case "business": case "role": case "region": case "open": case "notice": case "help": case "copy": case "edit": S.overlay = null; record("AccountAction", "device", { action: a }); draw(); return;
    case "signin": {
      const dev = v === "other" ? "device_unknown" : "device_phone";
      const alert = signInAlertNeeded(S.seenDevices, dev, "sample_city");
      S.sessions.unshift({ tail: Math.random().toString(16).slice(2, 6), site: "account", device: dev, place: "sample_city", at: now });
      secEvent("SessionStarted"); if (alert.alert) { secEvent("SecurityAlertSent"); S.secEvents[0]!.type = "SecurityAlertSent"; }
      if (alert.alert) { S.coolOffUntil = now + coolOffSeconds(S.advanced); record("CoolOffStarted", "server", { until: S.coolOffUntil }); tell("cool_off_started", "cooloff_title"); }
      S.screen = "overview"; draw(); return;
    }
    case "username": S.username = v.trim().replace(/^@/, "").toLowerCase(); S.cloud = S.link === "offline" ? "checking" : v === "mamas.kitchen" ? "taken" : v.length >= 3 ? "available" : null; draw(); return;
    case "signup": {
      if (v.startsWith("way:")) { S.signupWay = v === "way:email" ? "email" : "phone"; draw(); return; }
      if (v === "username" && S.cloud === "available") S.signUp.username = S.username;
      if (v === "contact") S.signUp.contactVerified = true;
      if (v === "passkey") { S.signUp.passkey = true; secEvent("PasskeyEnrolled"); }
      if (v === "code") { S.signUp.recoveryCodeConfirmed = true; record("AccountCreated", "server", { lynkid: LYNKID, username: S.signUp.username }); }
      draw(); return;
    }
    case "recover": {
      const [q, ans] = v.split(":");
      if (q === "device") S.recover.otherDevice = ans === "yes";
      if (q === "code") S.recover.hasCode = ans === "yes";
      if (q === "start") { const path = pick(["device", "code", "assisted"] as RecoveryPath[], ans ?? "", recoveryPath({ otherDevice: !!S.recover.otherDevice, recoveryCode: !!S.recover.hasCode, smsOk: true })); S.recover.started = { path, startedAt: now, approvals: 0 }; secEvent("RecoveryStarted"); if (path === "device") { S.restrictedUntil = now + DAY; secEvent("RecoveryCompleted"); } }
      if (q === "cancel" && S.recover.started) { S.recover.started = null; S.recover = { otherDevice: null, hasCode: null, started: null }; secEvent("RecoveryCancelled"); }
      draw(); return;
    }
    case "passkey": {
      if (v === "add") { S.passkeys.push({ locrd: SAMPLE_CRD[Math.min(S.passkeys.length, SAMPLE_CRD.length - 1)] as string, device: t("device_n", { n: S.passkeys.length + 1 }), at: now, here: false }); secEvent("PasskeyEnrolled"); draw(); return; }
      const locrd = v.replace(/^remove:/, "");
      if (S.passkeys.length <= (S.advanced ? 2 : 1)) { draw(); return; }                              // advanced protection keeps two passkeys
      S.held = holds("remove_passkey"); if (S.held) { record("SensitiveActHeld", "server", { act: "remove_passkey", why: S.held }); draw(); return; }
      if (!S.stepup?.ok) { stepUp(a); return; }
      S.passkeys = S.passkeys.filter((p) => p.locrd !== locrd); S.stepup = null; secEvent("PasskeyRevoked"); draw(); return;
    }
    case "session": {
      if (v === "all") { S.sessions = []; secEvent("SessionRevoked"); S.screen = "signin"; draw(); return; }
      const tail = v.replace(/^revoke:/, ""); S.sessions = S.sessions.filter((s) => s.tail !== tail); secEvent("SessionRevoked"); draw(); return;
    }
    case "recovery": if (v === "newcode") { stepUp(a); } return;
    case "el": { const [k = "", id = ""] = v.split(":"); elAct(k, id); return; }
    case "consent": { const i = Number(v.replace(/^withdraw:/, "")); const c = S.consents[i]; if (c) { c.withdrawn = now; secEvent("ConsentWithdrawn"); } draw(); return; }
    case "stepup": {
      if (v === "ok") { const then = S.stepup?.then ?? ""; S.stepup = { ok: true, then }; S.overlay = null;
        if (/^(lock|adv|contact|merge|assistc|td|oc):/.test(then)) { act(then); return; } if (then.startsWith("passkey:")) act(then); else if (then === "close") { S.closing = closesAt(now); record("AccountCloseRequested", "server", { closes_at: S.closing }); } else if (then === "recovery:newcode") { S.recoveryCode = "2B8N-4KQ7-M1XZ-9RCD"; record("RecoveryCodeRotated", "server", {}); } S.stepup = null; draw(); return; }
      stepUp(v); return;
    }
    case "ws": if (v === "person" || v === "company" || v === "organisation") { S.workspaces.push({ entity: v }); record("BusinessCreated", "server", { entity: v, kind: v === "person" ? "household" : v === "company" ? "business" : "nonprofit", type: v === "company" ? "shop" : "no_till" }); } draw(); return;
    case "close": if (v === "cancel") { S.closing = null; record("AccountCloseCancelled", "server", {}); } draw(); return;
    case "toggle":
      if (v.startsWith("payway:")) { S.pay.way = pick(payWays().map((w) => w.id), v.slice(7), S.pay.way); return; }
      if (v === "wty") { S.wasThisYou = !S.wasThisYou; record("NotificationChoiceChanged", "server", { choice: "attend_was_this_you", on: S.wasThisYou }); draw(); return; }
      if (v.startsWith("snd:")) { const k = v.slice(4) as "tones" | "vibration" | "notification_sounds"; const me: SoundPrefs = savePrefs({ [k]: !loadPrefs()[k] }); record("NotificationChoiceChanged", "server", { sounds: k, on: me[k] }); draw(); return; }
      if (v.startsWith("grid:")) { const key = v.slice(5); S.nset.off = S.nset.off.includes(key) ? S.nset.off.filter((y) => y !== key) : [...S.nset.off, key]; record("NotificationChoiceChanged", "server", { choice: key, on: !S.nset.off.includes(key) }); draw(); return; }
      if (v.startsWith("biz:")) { const b = v.slice(4); S.nset.muted = S.nset.muted.includes(b) ? S.nset.muted.filter((y) => y !== b) : [...S.nset.muted, b]; record("NotificationChoiceChanged", "server", { business: b, muted: S.nset.muted.includes(b) }); draw(); return; }
      if (v === "pause" || v === "dnd" || v === "summary") { const key = v === "pause" ? "paused" : v; S.nset[key] = !S.nset[key]; record("NotificationChoiceChanged", "server", { [key]: S.nset[key] }); draw(); return; } if (v === "mkemail") S.marketing.email = !S.marketing.email; if (v === "mkpush") S.marketing.push = !S.marketing.push; record("MarketingChoiceChanged", "server", { ...S.marketing }); draw(); return;
    case "standing": { const i = Number(v.replace(/^revoke:/, "")); const s = S.standing[i]; if (s) { s.active = false; record("StandingPaymentRevoked", "server", { losub: s.losub, by: "self" }); } draw(); return; }
    case "start": {
      if (v === "begin") { S.app = { status: "started", steps: { profile: false, registration: false, tax_number: false, bank_account: false } }; record("RegistrationStarted", "server", { country: pack().code }); }
      else if (v.startsWith("step:")) { const st = pick(REGISTRATION_STEPS, v.slice(5), "profile"); if (S.app) S.app.steps[st] = true; }
      else if (v === "submit" && S.app && canSubmit(S.app.steps)) { S.app.status = "submitted"; record("RegistrationSubmitted", "server", { gateway: "registration_gateway" }); }
      else if (v === "poll" && S.app) { S.app.status = applicationStatus(S.app.status, "approved"); S.app.lynkoid = "LOOID-2026-1108-0005"; record("RegistrationApproved", "server", { lynkoid: S.app.lynkoid }); }
      draw(); return;
    }
    case "leave": draw(); return;                                                                    // the last owner cannot leave (note on the page)
    case "ntf": {
      if (noticeTap(`ntf:${v}`)) { draw(); return; }
      const [what = "", nid = "", extra = ""] = v.split(":");
      const l = S.lines.find((x) => x.nid === nid);
      if (what === "filter") { S.bellFilter = nid; draw(); return; }
      if (what === "allread") { S.lines.forEach((x) => { x.read = true; }); record("NotificationsRead", "device", { all: true, at: now }); draw(); return; }   // read on one device is read on every device (services/messages.py)
      if (!l) return;
      if (what === "read") { l.read = !l.read; record(l.read ? "NotificationRead" : "NotificationUnread", "device", { nid }); }
      if (what === "open") { l.read = true; S.overlay = null; S.screen = MESSAGES.kinds[l.kind]?.area === "security" ? "security" : "notifications"; record("NotificationOpened", "device", { nid, kind: l.kind }); }
      if (what === "why") { S.whyNid = nid; S.overlay = "why"; }
      if (what === "ack") { l.acknowledged = true; l.read = true; record("NotificationAcknowledged", "device", { nid, kind: l.kind }); }
      if (what === "act") {
        l.read = true; record("NotificationActed", "device", { nid, kind: l.kind, action: extra });
        if (extra === "this_was_not_me") { S.overlay = null; S.screen = "security"; doLock("not_me"); }
        if (extra === "cancel_change") { S.contactChange = null; record("ContactChangeCancelled", "server", { by: "old_contact" }); }
        if (extra === "done" || extra === "snooze") act(`nset:${extra}:${S.nset.reminders[0]?.id ?? ""}`);
      }
      draw(); return;
    }
    case "notme": S.screen = "security"; doLock("not_me"); draw(); return;
    case "lock": {
      if (v === "start" && !S.locked) { if (!fresh("lock:start")) return; doLock("in_person"); S.screen = "security"; S.overlay = null; }
      if (v === "undo" && S.locked) { if (!fresh("lock:undo")) return; S.locked = false; record("EverythingUnlocked", "server", { verified: true }); }
      draw(); return;
    }
    case "adv": {
      if (v === "on" && S.passkeys.length >= 2) { if (!fresh("adv:on")) return; S.advanced = true; record("AdvancedProtectionTurnedOn", "server", { passkeys: S.passkeys.length }); }
      if (v === "off") { if (!fresh("adv:off")) return; S.advanced = false; record("AdvancedProtectionTurnedOff", "server", {}); }
      draw(); return;
    }
    case "contact": {
      if (v === "start") { if (holds("contact_change")) { S.held = holds("contact_change"); record("SensitiveActHeld", "server", { act: "contact_change", why: S.held }); draw(); return; } if (!fresh("contact:start")) return;
        S.contactChange = { until: now + contactWaitSeconds(S.advanced) }; record("ContactChangeRequested", "server", { kind: "phone", applies_at: S.contactChange.until }); tell("contact_change_requested", "contact_title"); }
      if (v === "cancel" && S.contactChange) { S.contactChange = null; record("ContactChangeCancelled", "server", { by: "owner" }); }
      draw(); return;
    }
    case "nset": {
      const [what = "", x = ""] = v.split(":");
      if (what === "vol") { const me = savePrefs({ volume: pick(["low", "medium", "high"] as const, x, loadPrefs().volume) as Volume }); record("NotificationChoiceChanged", "server", { sounds: "volume", volume: me.volume }); }
      if (what === "lock") S.nset.lock = pick(["neutral", "full", "none"] as const, x, S.nset.lock);
      if (what === "deputy") { S.nset.deputy = now + 14 * DAY; record("DeputyNamed", "server", { role: "manager", until: S.nset.deputy, personal_areas_stay: true }); }
      if (what === "enddeputy") { S.nset.deputy = null; record("DeputyEnded", "server", {}); }
      if (what === "test") { S.nset.tested = true; record("NotificationTestSent", "server", { channels: ["push", "email", "text", "bell"] }); }
      if (what === "health") S.nset.health = true;
      if (what === "remind") { const id = `r${S.nset.reminders.length + 1}`; S.nset.reminders.push({ id, at: now + DAY }); COMING.add({ id, kind: "personal_reminder", record: id, at: now + DAY }); record("ReminderSet", "device", { reminder: id, due_at: now + DAY }); tell("personal_reminder", "remind_sample"); }
      if (what === "snooze") { const r = S.nset.reminders.find((y) => y.id === x); if (r) { r.at += 3600; COMING.add({ id: r.id, kind: "personal_reminder", record: r.id, at: r.at }); record("ReminderSet", "device", { reminder: x, due_at: r.at, snoozed: true }); } }
      if (what === "done") { S.nset.reminders = S.nset.reminders.filter((y) => y.id !== x); COMING.remove(x); record("ReminderCleared", "device", { reminder: x }); }
      draw(); return;
    }
    case "assistc": {
      if (v === "checked") { S.stepup = null; S.assistFresh = true; draw(); return; }
      S.pendingAssist = v in ASSIST_DEMO ? v : null; S.assistFresh = false; S.screen = "assist"; S.overlay = null; draw(); return;
    }
    case "assist": {
      const id = S.pendingAssist;
      if (v === "check" && id) { if (fresh("assistc:checked")) { S.assistFresh = true; draw(); } return; }
      if ((v === "confirm" || v === "deny") && id) {
        const d = decide(id, { role: "person", fresh_check: S.assistFresh, confirmed: v === "confirm" });
        const entry = { id: `h${S.history.length + 1}`, action: id, ran: v === "confirm" && d.run, why: v === "deny" ? "as_deny" : d.why, at: Date.now(), undone: false, was: S.lang };
        S.history.unshift(entry); S.pendingAssist = null; S.assistFresh = false;
        if (entry.ran && id === "change_language") S.lang = S.lang === "fr" ? "en" : "fr";
        if (entry.ran && id === "lock_everything") doLock("assist");
        record("AssistActionRecorded", "server", { action: id, class: d.class, needs: d.needs, ran: entry.ran });
        draw(); return;
      }
      if (v === "undo") { const h = S.history[0]; if (h && h.ran && !h.undone && h.action === "change_language" && Date.now() - h.at < 30_000) { S.lang = h.was ?? "en"; h.undone = true; record("AssistActionUndone", "device", { action: h.action }); } draw(); return; }
      if (v === "why") { S.overlay = "help"; draw(); return; }
      S.overlay = null; record("AccountAction", "device", { action: a }); draw(); return;
    }
    case "notify": S.notified.add(v); record("NotifyMeSubscribed", "device", { service: v }); draw(); return;
    case "payout": { const r = payoutChange(v === "second", now); S.payout = r; record(r.status === "applied" ? "PayoutChangeApplied" : "PayoutChangeRequested", "server", r); draw(); return; }
    case "undo": { const r = S.undo.undo(v, Date.now()); record("AutomationUndone", "device", { id: v, result: r }); draw(); return; }
    case "sync": if (S.link !== "offline") { S.lastSync = Date.now(); S.events.forEach((e) => { if (e.sync === "queued") e.sync = "sent"; }); S.pending = 0; record("SyncCompleted", "server", {}); } S.overlay = null; draw(); return;
  }
}

function init(): void {
  const bind = (sel: string, fn: (el: HTMLInputElement) => void) => $<HTMLInputElement>(sel).addEventListener("change", (e) => fn(e.target as HTMLInputElement));
  bind("#cSize", (el) => { S.testSize = pick(["auto", "computer", "tablet", "phone", "phone_side"], el.value, S.testSize); S.overlay = null; draw(); });
  bind("#cLink", (el) => { S.link = pick(["good", "weak", "offline"] as Link[], el.value, S.link); draw(); });
  bind("#cDark", (el) => { S.theme = el.checked ? "dark" : "light"; draw(); });
  bind("#cFirst", (el) => { FIRST.on = el.checked; draw(); });
  bind("#cMode", (el) => { S.mode = pick(["", "lite", "sunlight"] as ("" | "lite" | "sunlight")[], el.value, S.mode); draw(); });
  $<HTMLSelectElement>("#cFrom").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement, to = PAGES.find((x) => x === el.value); if (to) arrived(to); el.value = ""; });
  bind("#cCare", (el) => { careTry(["lost", "old", "away", "waiting"].find((x) => x === el.value) ?? ""); });
  bind("#cPayNo", (el) => { S.payRefused = el.checked; });
  bind("#cReal", (el) => { S.realUser = el.checked; draw(); });
  const country = $<HTMLSelectElement>("#cCountry");
  country.innerHTML = DATA.packOrder.map((c) => { const p = DATA.packs[c] as CountryPack; return `<option value="${esc(c)}">${esc(p.sample ? t("sample_country") : p.name)}</option>`; }).join("");
  country.addEventListener("change", (e) => { S.country = pick(DATA.packOrder, (e.target as HTMLSelectElement).value, S.country); draw(); });
  const sel = $<HTMLSelectElement>("#cLang");
  sel.insertAdjacentHTML("afterbegin", Object.entries(PACKS).map(([code, p]) => `<option value="${esc(code)}" lang="${esc(code)}" dir="${p.dir}">${esc(p.native)}</option>`).join(""));
  sel.value = "en";
  sel.addEventListener("change", (e) => { S.lang = pick(Object.keys(PACKS).concat(["xx", "xx-rtl"]), (e.target as HTMLSelectElement).value, S.lang); draw(); });
  $("#stateButtons").innerHTML = SCREENS.map((k) => `<button type="button" data-state="${k}">${esc(k === "signin" ? "Sign in" : k === "signup" ? "Sign up" : k === "recover" ? "Recover" : k === "authorize" ? "Sign in to another app" : k === "code" ? "Sign in on another screen" : k === "showpass" ? "Show a pass" : k)}</button>`).join("") + `<button type="button" data-state="chatlink">A link to a shared chat</button>`;
  $("#stateButtons").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("button[data-state]"); if (b) { const picked = SCREENS.find((k) => k === b.dataset["state"]); if (b.dataset["state"] === "chatlink") pcLink(""); if (picked) { S.screen = picked; S.overlay = null; if (picked === "showpass") PASSES.open(dateOf(T_NOW())); if (picked === "shopping") whenLate(() => { if (!MW.trip) { MW.sampleBag(); draw(); } });   // the review panel opens a bag that is already filled
     if (picked === "pay") S.pay = { step: "review", way: "", ref: "LOLST-2026-1222-0014", at: 0, trip: "", amount: 1850 }; if (picked === "recover") { S.recover = { otherDevice: null, hasCode: null, started: null }; Object.assign(WY.rc, waysStart(T_NOW(), wySample).rc); } if (picked === "signup") { S.signUp = {}; S.username = ""; S.cloud = null; WY.su.done = []; WY.su.start = null; WY.out.provider = null; WY.out.cancelled = null; WY.su.ageOk = false; WY.su.ageConfirm = false; WY.su.birth = { d: "", m: "", y: "" }; } if (picked === "signin") { WY.si.step = "who"; WY.si.via = null; WY.out.provider = null; WY.out.cancelled = null; } draw(); } } });
  $("#display").addEventListener("click", (e) => {   // Ask now on the Permissions page (the gate shows LynkOmni's card first)
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pm^="ask:"]');
    const k = ACCESS_KINDS.find((x) => `ask:${x}` === b?.dataset["pm"]);
    if (k) { e.stopPropagation(); void pmAsk(k); }
  });
  $("#display").addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!el) return;
    if (el.tagName === "A") e.preventDefault();
    if (el.tagName === "INPUT") return;                                       // switches act on change, not click
    if (el.dataset["act"] === "closeoverlay" && e.target !== el && !(el.tagName === "BUTTON")) return;
    act(el.dataset["act"]!);
  });
  $("#display").addEventListener("input", (e) => {
    if (SOUND_HOST.input(e.target as HTMLInputElement, false)) return;
    const el = e.target as HTMLInputElement;
    if (el.dataset["filter"] === "regions") { const list = $("#regionList"); if (list) filterRegions(list, el.value); return; }
    if (el.id === "cmdIn") { S.query = plain(el.value); const list = $("#cmdList"); const index = overlay(); const m = /<ul id="cmdList"[^>]*>([\s\S]*?)<\/ul>/.exec(index); if (list && m) list.innerHTML = m[1]!; }
    if (el.dataset["in"]?.startsWith("wy:")) { waysInput(WY, el.dataset["in"], el.value, el.checked); if (el.type === "checkbox") draw(); else waysTyped(document, WY, el.dataset["in"], t); return; }
    if (el.dataset["in"]?.startsWith("rn:")) { if (lateReady() && RO.input(el.dataset["in"], el.value)) roDraw(); return; }
    if (el.dataset["in"] === "el:code") { EL.typed = el.value; return; }
    if (/^oc:p[qo]/.test(el.dataset["in"] ?? "")) { OCV.more.typed(el.dataset["in"]!.slice(3), el.value); return; }
    if (el.dataset["in"] === "oc:q") { OCV.q = el.value; drawTyping(el); return; }
    if (el.dataset["in"] === "chat") { if (S.ppThread) PPL.input("chat", el.value); else S.pcDraft = el.value; return; }
    if (el.dataset["in"]?.startsWith("pp:")) { if (PPL.input(el.dataset["in"], el.value)) draw(); return; }
    if (el.dataset["in"]?.startsWith("pt:f:")) { S.ptF[el.dataset["in"].slice(5)] = el.value; return; }
    if (el.dataset["file"]?.startsWith("su:")) { S.suNote = "su_ok_sample"; draw(); return; }
    if (el.dataset["in"]?.startsWith("su:sk:f:")) { S.suAcct.f[el.dataset["in"].slice(8)] = el.value; return; }
    if (el.dataset["in"]?.startsWith("su:sk:skc:")) { S.suAcct.grid.input(el.dataset["in"].slice(6), el.value); return; }
    if (el.dataset["file"] === "xp:file") { const f = el.files?.[0]; if (f) XP.take(f); el.value = ""; return; }
    if (el.dataset["file"] === "oc:file") { const f = el.files?.[0]; if (f) void OCV.take(f); el.value = ""; return; }
    if (el.dataset["file"] === "op:pic") { const f = el.files?.[0]; if (f) MPIC.file(f); el.value = ""; return; }
    if (el.dataset["in"]?.startsWith("op:")) { MPIC.input(el.dataset["in"], el.value); return; }
    if (el.dataset["in"]?.startsWith("fk:")) { IDH.input(el.dataset["in"], el.value); return; }
    if (el.dataset["in"]?.startsWith("mn:")) { MNS.input(el.dataset["in"], el.value); return; }
    if (el.dataset["in"]?.startsWith("kd:")) { if (MCD.input(el.dataset["in"], el.value)) drawTyping(el); return; }
    if (el.dataset["in"]?.startsWith("wl:")) { MW.input(el.dataset["in"], el.value); return; }
    if (el.dataset["in"]?.startsWith("ad:")) { if (MAD.input(el.dataset["in"], el.value)) drawTyping(el); return; }
    if (el.dataset["in"] === "rp:q") { RPV.input("rp:q", el.value); drawTyping(el); return; }
    if (el.dataset["in"]?.startsWith("ds:")) { MDS.input(el.dataset["in"], el.value); return; }
    if (el.dataset["in"]?.startsWith("xp:")) { XP.input(el.dataset["in"], el.value); return; }
    if (el.dataset["in"]?.startsWith("mr:")) { MR.input(el.dataset["in"], el.value); return; }
    if (el.dataset["in"]?.startsWith("al:")) { if (!LV.redraws(el.dataset["in"])) LV.input(el.dataset["in"], el.value); return; }
    if (el.dataset["in"] === "mc:yncode") { MCK.yes.typed = el.value; return; }
    if (el.dataset["in"] === "mc:words") { MCK.words = el.value; return; }
    if (el.dataset["in"]?.startsWith("su:fr:f:")) { S.suF[el.dataset["in"].slice(8)] = el.value; if (el.dataset["in"].startsWith("su:fr:f:a:")) draw(); return; }
    if (el.dataset["in"]?.startsWith("su:f:")) { S.suF[el.dataset["in"].slice(5)] = el.value; return; }
    if (el.dataset["in"]?.startsWith("es:")) { if (esView().input(el.dataset["in"], el.value)) { const at = (el as HTMLInputElement).selectionStart; draw(); const n = document.getElementById(el.id) as HTMLInputElement | null; n?.focus(); if (typeof at === "number") n?.setSelectionRange(at, at); } return; }
    if (el.dataset["in"]?.startsWith("bf:")) { bfView().input(el.dataset["in"], el.value, el.checked); return; }
    if (el.dataset["in"] === "pn:code") { S.scan.text = el.value; return; }
    if (el.id === "usernameIn") { act(`username:${el.value}`); const inp = $<HTMLInputElement>("#usernameIn"); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  $("#display").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (SOUND_HOST.input(el, true) || NOTE_HOST.input(el)) return; if (el.dataset["in"] === "el:as") { EL.as = el.value; draw(); return; } if (el.dataset["in"]?.startsWith("mw:")) { MWK.input(el.dataset["in"], el.value); draw(); return; } if (el.dataset["in"] === "dv:limit") { MDV.input("dv:limit", el.value); draw(); return; } if (el.dataset["in"] === "oi:service") { MIDEAS.input("oi:service", el.value); draw(); return; } if (/^(toggle|mc|md|td|kd|mn|op|oi|mw|ds|sp|es):/.test(el.dataset["act"] ?? "") || el.dataset["act"]?.startsWith("ps:") || el.dataset["act"]?.startsWith("el:pick:") || el.dataset["act"] === "el:hide") act(el.dataset["act"]!); else if (LV.redraws(el.dataset["in"] ?? "")) { LV.input(el.dataset["in"]!, el.value); draw(); } else if (el.dataset["in"]?.startsWith("md:time:")) { MDP.keepFor(el.dataset["in"].slice(8), el.value, S.link !== "offline"); draw(); } else if (el.dataset["in"] === "ad:label") MAD.input("ad:label", el.value); else if (el.dataset["file"] === "td:back" && el.files?.[0]) void el.files[0].arrayBuffer().then((b) => takeBack(new Uint8Array(b))); });   // a tick acts once, on change
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !(e.target as HTMLElement).matches("input,select,textarea")) { e.preventDefault(); act("shell:search"); }
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && (e.target as HTMLElement).id === "rn-text") { e.preventDefault(); act("rn:send"); return; }
    if (e.key === "Enter" && (e.target as HTMLElement).dataset?.["in"] === "chat") { e.preventDefault(); if (S.ppThread) { PPL.input("chat", (e.target as HTMLInputElement).value); PPL.act("pp:send"); draw(); return; } S.pcDraft = (e.target as HTMLInputElement).value; pcAct("send"); return; }
    if (e.key === "Escape" && S.overlay) { S.overlay = null; draw(); return; }
    const group = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".ash-bottom, .ash-rail, .pn-menu, .lgrid, .choices");
    if (group) arrowNav(e, group, $("#display").dir === "rtl");                   // keyboard, remote and switch access move inside a group
  });
  gestures($("#display"), {
    edgeSwipe: () => { if (!S.overlay && signedIn()) act("shell:launcher"); },
    swipeDown: (el) => { if (S.overlay && el.closest(".overlay")) { S.overlay = null; draw(); } },
    longPress: (el) => { if (el.closest(".ash-bottom button, .ash-rail button")) { S.overlay = "help"; draw(); } },
  }, () => $("#display").dir === "rtl");
  const fit = () => { const w = $("#rig").clientWidth - 8, dev = S.testSize === "phone_side" ? 844 : { computer: 1280, tablet: 800, phone: 390 }[S.size] ?? 1280; document.documentElement.style.setProperty("--fit", String(Math.min(1, w / dev))); };
  new ResizeObserver(fit).observe($("#rig")); fit();
  bind("#cSize", () => fit());
  window.setInterval(() => { if (S.undo.openToasts(Date.now()).length || $(".toasts").children.length) draw(); }, 1000);
  draw(); startTrail(); drawLog();
  // The home screen shows no dates or numbers, so the formatters are first built on the first tap, which then feels slow on a weak
  // phone. They are built once the first screen is up and the page is idle instead (web/budgets.v1.json tap_ms).
  window.setTimeout(() => { try { n(0); clock(0); dateOf(0); whenOf(0); money(0); } catch { /* the formatter is built on first use instead */ } }, 0);
}
/** Back and Forward (NAVIGATION UPDATE 102): every page has its address (screenPath), the shared history part watches after
 *  each draw, and the browser bar's Back, Forward and Reload, Alt with the arrows and the mouse's buttons work. An open panel
 *  closes on Back first on a phone; a finished sign-in or sign-up leaves history, and signing out clears it. */
const PLACE_KEYS = ["screen", "pcThread", "ppThread", "learn"] as const;
type Place = { [K in (typeof PLACE_KEYS)[number]]: (typeof S)[K] };
let drawnAt = "", scrolled = false;
document.addEventListener("scroll", (e) => { if ((e.target as HTMLElement).id === "main") scrolled = true; }, { capture: true, passive: true });
let TRAIL: ScreenTrail<Place> | null = null;
let BAR: (() => void) | null = null;
const FLOWS: Record<string, string> = { "/sign-in": "sign_in", "/sign-up": "sign_up", "/recover": "recovery", "/pay": "payment" };
const GUARD = new LeaveGuard(HISTORY_RULES, () => document.getElementById("display"), (k) => t(k));
function startTrail(): void {
  TRAIL = new ScreenTrail<Place>(HISTORY_RULES, {
    address: () => (S.screen === "messages" && (S.pcThread || S.ppThread) ? `${screenPath()}?step=chat` : S.screen === "learning" && lateReady() && LV.place() ? `${screenPath()}?step=${LV.place().replace(".", "-")}` : screenPath()),
    snapshot: () => Object.fromEntries(PLACE_KEYS.map((k) => [k, S[k]])) as Place,
    restore: (c) => { Object.assign(S, c); if (S.screen === "learning") whenLate(() => { LV.goto(S.learn); draw(); }); S.overlay = null; draw(); },
    view: () => ({ scroll: document.getElementById("main")?.scrollTop ?? 0 }),
    putView: (v) => { requestAnimationFrame(() => { const m = document.getElementById("main"); if (m) m.scrollTop = typeof v["scroll"] === "number" ? v["scroll"] : 0; }); },
    flowOf: (a) => FLOWS[a.split("?")[0] ?? a] ?? null,
    popup: () => S.overlay,
    closePopup: () => { S.overlay = null; draw(); },
    leaving: () => (S.screen === "pay" && payLeaveAsks(S.pay.step) ? { screen: "payment", dirty: false } : { screen: null, dirty: GUARD.dirty }),
    ask: (q) => GUARD.ask(q, screenPath()),
  }, { device: S.size === "phone" ? "phone" : S.size === "tablet" ? "tablet" : "computer", keys: true, guard: GUARD });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  BAR();
}

init();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
wireCrumbs(document);   // the up key and Copy link of the breadcrumb trail (CONNECT UPDATE 71.5)
/** The browser prepares the one big tap handler while nothing else happens, so the first real tap does not wait for it ("keep" does nothing). */
((globalThis as { requestIdleCallback?: (f: () => void, o: { timeout: number }) => number }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200)))(() => act("keep"), { timeout: 1500 });
void NAME_INFO_KEYS;   // this page carries the one-line descriptions, so search and the name notes say what each product does

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("display"), (k) => t(k), () => ["phone", "tablet"].includes(document.getElementById("display")?.dataset["deviceClass"] ?? ""));

