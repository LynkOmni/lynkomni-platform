/** LynkOmni's Control Center (build section 12): LynkOmni's own staff screen at staff.lynkomni.com/control-center, in a browser on a
 *  staff laptop. Its first part is the feedback desk (FEEDBACK UPDATE 115). Each person signs in with their own staff PIN. The page
 *  holds no rule of its own: the work is the engine (ts/src/ideaslive.ts), drawn by ts/src/ideasdesk.ts. */
import { PageWait } from "../../../ts/src/placeholder.js";
import { randomBelow, Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { hardwareNoneHtml, turnFixedHtml } from "../../../ts/src/devicenote.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { DeviceMode, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { brandMark } from "../../../ts/src/brand.js";
import { nameById, plainOf, watchNames } from "../../../ts/src/names.js";
import { LeaveGuard, ScreenTrail, wireBrowserBar } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { ideasService } from "../../../ts/src/ideasview.js";
import { LiveIdeas } from "../../../ts/src/ideaslive.js";
import type { IdKind, IdStatus } from "../../../ts/src/ideaslive.js";
import { ccDeskAct, ccDeskHtml, ccDeskInput, ccLoad, ccMayWeek, newCcView } from "../../../ts/src/ideasdesk.js";
import type { CcLook } from "../../../ts/src/ideasdesk.js";
import { cpAct, cpBarHtml, cpFindsHtml, cpHealthHtml, cpNamesHtml, cpParts, cpSaverAct, cpSaverHtml } from "../../../ts/src/controlview.js";
import type { CpBy, CpData, CpLook, CpSaver, CpSaverLook, CpView } from "../../../ts/src/controlview.js";
import { earnAct, earnHtml, newEvView } from "../../../ts/src/earnview.js";
import type { EvData } from "../../../ts/src/earnview.js";
import { lmDayOf, lmEarn, lmEntry, lmLeft, lmReceive, lmRefund, lmRows, lmShare } from "../../../ts/src/layoutmoney.js";
import { LAYOUT_MONEY } from "../../../ts/src/layoutmoney.generated.js";
import { cwTotals } from "../../../ts/src/controlwatch.js";
import type { CwPart, CwRow } from "../../../ts/src/controlwatch.js";
import { LiveQuality } from "../../../ts/src/assistquality.js";
import type { AqTotals } from "../../../ts/src/assistquality.js";
import { newAqView, qualityAct, qualityDeskHtml, qualityInput } from "../../../ts/src/qualityview.js";
import type { AqLook, AqServer } from "../../../ts/src/qualityview.js";
import { RyCeiling } from "../../../ts/src/riandesk.js";
import { CheckDesk } from "../../../ts/src/checkdesk.js";
import { checkDeskAct, checkDeskHtml, checkDeskInput, crReasonWord, crTopicWord, newCrView } from "../../../ts/src/checkdeskview.js";
import type { CrLook, CrTraining } from "../../../ts/src/checkdeskview.js";
import { CheckReports, FairnessFile, RegulatorViews, ctReport } from "../../../ts/src/checktrust.js";
import type { CtCase, CtRow, CtYear } from "../../../ts/src/checktrust.js";
import { checkTrustAct, checkTrustHtml, checkTrustInput, newCtvView } from "../../../ts/src/checktrustview.js";
import type { CtvData, CtvLook } from "../../../ts/src/checktrustview.js";

import { LookDesk } from "../../../ts/src/lookreview.js";
import { lookReviewAct, lookReviewHtml, lookReviewInput, newLrvView } from "../../../ts/src/lookreviewview.js";
import type { LrvLook, LrvSeen } from "../../../ts/src/lookreviewview.js";
import { LegalNames, LegalRequests } from "../../../ts/src/legaldesk.js";
import { legalDeskAct, legalDeskHtml, legalDeskInput, newLdvView } from "../../../ts/src/legaldeskview.js";
import type { LdvData, LdvLook } from "../../../ts/src/legaldeskview.js";
import type { SdeCase, SdeDoor } from "../../../ts/src/senderdesk.js";
import { newSdeView, senderDeskAct, senderDeskHtml } from "../../../ts/src/senderdesk.js";
import { AdSalesDesk } from "../../../ts/src/adsales.js";
import type { AdPlan } from "../../../ts/src/adsales.js";
import { adSalesAct, adSalesHtml, adSalesInput, newAsvView } from "../../../ts/src/adsalesview.js";
import type { AsvData, AsvLook } from "../../../ts/src/adsalesview.js";
import { AdtDesk, adStaffAct, adStaffHtml, adStaffInput, newAdtView } from "../../../ts/src/adstaffview.js";
import type { AdtLook } from "../../../ts/src/adstaffview.js";
import { HelpDesk } from "../../../ts/src/helpdesk.js";
import { helpDeskAct, helpDeskHtml, helpDeskInput, newHdView } from "../../../ts/src/helpdeskview.js";
import type { HdLook } from "../../../ts/src/helpdeskview.js";
import type { HlpKind } from "../../../ts/src/helplive.js";
import { LiveStatus } from "../../../ts/src/statuslive.js";
import { StatusDesk, newSkView, skTemplate, statusDeskAct, statusDeskHtml, statusDeskInput } from "../../../ts/src/statusdesk.js";
import type { SkLook } from "../../../ts/src/statusdesk.js";
import { SafetyDesk } from "../../../ts/src/safetydesk.js";
import { GoodsCheck } from "../../../ts/src/goodscheck.js";
import type { GcOffer } from "../../../ts/src/goodscheck.js";
import { gcAct, gcBrandsHtml, gcInput, gcSignsHtml, newGcView } from "../../../ts/src/goodscheckview.js";
import type { SzBody } from "../../../ts/src/safetydesk.js";
import { newSzView, safetyDeskAct, safetyDeskHtml, safetyDeskInput } from "../../../ts/src/safetydeskview.js";
import type { SzLook } from "../../../ts/src/safetydeskview.js";
import { HealthDesk } from "../../../ts/src/healthdesk.js";
import { healthDeskAct, healthDeskHtml, healthDeskInput, newHzvView } from "../../../ts/src/healthdeskview.js";
import type { HzvLook } from "../../../ts/src/healthdeskview.js";
import type { SaReason, SaThing } from "../../../ts/src/safetylive.js";
import { tokens } from "../../../ts/src/tokens.js";
import { SignInDesk, newSiView, signInDeskAct, signInDeskHtml, signInDeskInput, siSample } from "../../../ts/src/signindesk.js";

import { LiveSwitches } from "../../../ts/src/switches.js";
import { SWITCH_JOINED } from "../../../ts/src/switches.generated.js";
import { SwitchView } from "../../../ts/src/switchview.js";
import { stepUpHtml, stepUpOpen, waysAct, waysInput, waysStart, waysTyped, type WaysLook } from "../../../ts/src/waysview.js";
import { codeFieldHtml, wireCodes } from "../../../ts/src/codefield.js";
import type { SxLook } from "../../../ts/src/switchview.js";
import { STATUS_SERVICES } from "../../../ts/src/status.generated.js";

declare const DATA: Build & { adPhoto: string };
const STAGES = ["signed_in", "switches", "switch_asked", "switch_emergency", "switch_unconfirmed", "switch_opening", "switch_all_off", "switch_log", "lock_screen", "duress", "ideas_to_check", "idea_open", "idea_done", "ratings", "rating_drop", "many_reports", "week", "nothing_yet", "names", "searches", "saver", "all_is_fine", "something_fell", "layouts_earned", "layouts_differ", "answers_to_read", "answer_could_harm", "scores_got_worse", "switched_off", "next_check", "check_open", "check_training", "checks_board", "apps_waiting", "app_open", "app_reported", "app_stopped", "fairness", "regulator_view", "report_draft", "report_public", "picture_reported", "name_reported", "another_look", "looks_waiting", "sender_held", "sender_again", "legal_new", "legal_second", "legal_answer", "legal_name", "advert_waiting", "advert_new_words", "advert_photo", "advert_video", "odd_clicks", "link_changed", "words_to_look_at", "platform_changed", "country_to_stop", "adverts_board", "articles_board", "article_sent_back", "article_new", "article_second_yes", "article_ready", "article_old", "trouble_seen", "trouble_new", "trouble_open", "trouble_over", "work_planned", "safety_first", "safety_decision", "safety_two_people", "safety_look_again", "safety_year", "check_saw", "brand_waits", "brand_new", "health_licences", "health_second_yes", "health_reports", "health_report_answer", "health_file", "health_plus"] as const;
type Stage = (typeof STAGES)[number];
const S: PanelState & { stage: Stage } = { online: true, fail: false, type: "shop", tier: "max", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "ideas_to_check" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
/** Sample staff (a real staff laptop keeps a slow salted hash). 1590 is the duress PIN: the screen looks the same while the alert leaves silently. */
const STAFF = new StaffLock([
  { person: "noor", name: "Noor", role: "feedback_lead", pin: "2468", duress: "1590" },
  { person: "ben", name: "Ben", role: "feedback_staff", pin: "1357" },
  { person: "ola", name: "Ola", role: "owner", pin: "8024" },
  { person: "mina", name: "Mina", role: "assist_lead", pin: "5937" },
  { person: "theo", name: "Theo", role: "assist_staff", pin: "4681" },
  { person: "ada", name: "Ada", role: "check_lead", pin: "6274" },
  { person: "sami", name: "Sami", role: "check_reviewer", pin: "9035" },
  { person: "lin", name: "Lin", role: "check_reviewer", pin: "7418" },
  { person: "eva", name: "Eva", role: "check_reviewer", pin: "5812" },
  { person: "lea", name: "Lea", role: "legal_reviewer", pin: "6350" },
  { person: "femi", name: "Femi", role: "fairness_reviewer", pin: "7206" },
  { person: "max", name: "Max", role: "signin_staff", pin: "3479" },
  { person: "ivy", name: "Ivy", role: "signin_lead", pin: "8150" },
  { person: "rui", name: "Rui", role: "status_lead", pin: "2795" },
  { person: "yan", name: "Yan", role: "engineer_on_call", pin: "6413" },
  { person: "tia", name: "Tia", role: "ads_reviewer", pin: "3816" },
  { person: "nia", name: "Nia", role: "safety_lead", pin: "7384" },
  { person: "omar", name: "Omar", role: "safety_staff", pin: "1946" },
  { person: "hal", name: "Hal", role: "health_lead", pin: "4175" },
  { person: "rae", name: "Rae", role: "health_reviewer", pin: "9362" },
  { person: "cat", name: "Cat", role: "safety_officer", pin: "6829" },
  { person: "zoe", name: "Zoe", role: "help_writer", pin: "4926" },
  { person: "ines", name: "Ines", role: "help_editor", pin: "7153" },
  { person: "kofi", name: "Kofi", role: "claims_reviewer", pin: "2860" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "control-center", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); }, onLock: () => { LGV.shown = ""; TRAIL?.clear("staff_lock"); } });
const DM = new DeviceMode(DEVICES, "computer", "non_touch");
const NOW = Math.floor(Date.now() / 3_600_000) * 3_600_000, HOUR = 3_600_000, DAYMS = 24 * HOUR;
const team = (): LiveIdeas => { const L = new LiveIdeas(); L.staff.set("noor", "feedback_lead"); L.staff.set("ben", "feedback_staff"); L.staff.set("ola", "owner"); return L; };
let D = team();
/** What the duress PIN opens: a quiet desk with nothing in it, while the alert leaves silently. */
const QUIET = team();
const V = newCcView("noor");
/** Which part of the Control Center is open, and its totals (samples; services/name_asks.py, services/menu_finds.py and services/control.py in real use). */
let PART: CwPart = "feedback", DATA2: CpData = { names: [], finds: [], rows: [], min: 5 };
const role = (): string => GATE.me()?.role ?? "";
const plook = (): CpLook => ({ t, esc, lang: C.locale(), name: (id) => nameById(id) ?? id, plain: (id) => plainOf(nameById(id) ?? id, t), language: (code) => { try { return new Intl.DisplayNames([S.lang], { type: "language" }).of(code) ?? code; } catch { return code; } } });
let SVL: CpSaverLook = { view: "month", by: "service" };
/** Sample sales of the last weeks, added up as services/control.py saver_line does it. Too few sellers in a country stay hidden. */
function saverLine(view: CpView, by: CpBy): CpSaver[] {
  const three = DATA.packOrder.filter((c) => !DATA.packs[c]!.sample).slice(0, 3);      // three real countries, whichever come first in the register
  const S1: [number, string, number, number, number, number][] = [[1, "pos", 0, 0, 18_40, 6_10], [2, "market", 0, 0, 22_75, 22_75], [3, "checkout", 1, 0, 9_30, 9_30], [4, "plans", 1, 41_65, 0, 0], [9, "pos", 0, 0, 31_20, 12_00], [12, "market", 1, 0, -1_70, -1_70], [33, "plans", 0, 63_00, 0, 0], [35, "checkout", 0, 0, 27_45, 27_45], [36, "pos", 2, 0, 12_05, 12_05]];
  const out = new Map<string, CpSaver>();
  for (const [ago, service, at, own, earned, received] of S1) {
    const country = three[at]!, currency = DATA.packs[country]!.currency;
    const d = new Date(NOW - ago * DAYMS), iso = d.toISOString().slice(0, 10), th = new Date(d.getTime() + (3 - ((d.getUTCDay() + 6) % 7)) * DAYMS), y = th.getUTCFullYear(), wk = 1 + Math.floor((th.getTime() - Date.UTC(y, 0, 1)) / (7 * DAYMS));
    const period = view === "day" ? iso : view === "month" ? iso.slice(0, 7) : view === "year" ? iso.slice(0, 4) : `${y}-W${String(wk).padStart(2, "0")}`, group = { service, country, currency }[by], id = `${period} ${group}`, x = out.get(id) ?? { period, group, own: 0, earned: 0, received: 0, apart: [] };
    if (by === "country" && at === 2) out.set(id, { ...x, own: null, earned: null, received: null }); else out.set(id, { ...x, own: x.own! + own, earned: x.earned! + earned, received: x.received! + received });
  }
  return [...out.values()];
}
function totals(k: Stage): CpData {
  const day = (ago: number): string => new Date(NOW - ago * DAYMS).toISOString().slice(0, 10), since = day(30);
  const rate = (kind: "delivery" | "email" | "review" | "partner", id: string, good: number, all: number, g: number, a: number): CwRow => ({ kind, id, now: { good, all }, before: { good: g, all: a } }), fell = k === "something_fell";
  return { min: 5, saver: saverLine, steps: [{ plans: 1, customers: 214, pay: 3_842_10, saved: 0 }, { plans: 2, customers: 96, pay: 3_110_40, saved: 345_60 }, { plans: 3, customers: 41, pay: 2_006_00, saved: 354_00 }, { plans: 4, customers: 17, pay: 1_142_40, saved: 285_60 }, { plans: 5, customers: null, pay: null, saved: null }], names: cwTotals({ [day(40)]: { flow: 90 }, [day(12)]: { stat: 21, mesh: 9, crm: 3 }, [day(2)]: { stat: 13, mesh: 8, proof: 6, crm: 1 } }, since, 5),
    finds: cwTotals({ [day(9)]: { "en\tpayroll": 14, "sw\tmshahara": 6, "fr\tfiche de paie": 4 }, [day(1)]: { "en\tpayroll": 5, "sw\tmshahara": 5, "fr\tfiche de paie": 3, "en\tbarcode": 2 } }, since, 5),
    rows: [{ kind: "revenue", id: "all", now: { cents: fell ? 1_310_000 : 1_890_000, businesses: 240 }, before: { cents: 1_820_000, businesses: 236 } }, rate("delivery", "all", 1_962, 1_980, 1_890, 1_905), rate("email", "all", fell ? 4_610 : 5_020, 5_060, 4_900, 4_940),
      rate("review", "all", 118, 122, 109, 112), rate("partner", t("cp_x_partner", { n: 1 }), 968, 1_000, 971, 1_000), rate("partner", t("cp_x_partner", { n: 2 }), 11, 12, 0, 0)] };
}
/** What layouts brought LynkOmni (samples; services/layout_money.py and services/layout_books.py in real use). */
const TODAY = lmDayOf(Math.floor(NOW / 1000)); let EV = newEvView(TODAY);
function earned(k: Stage): EvData {
  const sorts = [["E2", 90_000, "online"], ["E1h", 52_000, "cash"], ["E1g", 14_000, "online"], ["E3s", 41_000, "online"], ["E3r", 8_500, "online"], ["E14", 7_000, "online"], ["E15", 24_000, "cash"]] as const, home = DATA.packOrder.filter((c) => DATA.packs[c]).slice(0, 3), lands = home.map((c, i): [string, string, number] => [c, i ? LAYOUT_MONEY.rates.currency : DATA.packs[c]!.currency, i ? 1 : 14]), l = [];
  for (let i = 0; i < 260; i++) { const [e, base, how] = sorts[i % 7]!, [land, cur, big] = lands[i % lands.length]!, n = Math.round((base * big * (60 + ((i * 37) % 80))) / 100), at = Math.floor(NOW / 1000) - ((i * 53) % 300) * 86_400; let x = lmEntry(`s${i}`, e, how, cur, n, lmShare(e, n, { cur }), at, land); if (i % 11 === 5) x = lmRefund(x, n, at + 3 * 86_400); const day = at + (8 + (i % 20)) * 86_400; if (day * 1000 < NOW) { x = lmEarn(x, day); if (lmLeft(x) && (day + 5 * 86_400) * 1000 < NOW && i % 5) x = lmReceive(x, lmLeft(x), day + 5 * 86_400); } l.push(x); }
  return { rows: lmRows(l), today: TODAY, wrong: k === "layouts_differ" ? [{ what: "payout", ref: "LOTRP-4820-5137-3967", by: 100, cur: "USD" }] : [] };
}
/** LynkAssist's quality desk (samples; services/assist_quality.py in real use). TOLD: the wrong answers handed on to the people who correct them. */
/** LynkRian's server (a sample: its cost and limit; services tell the real ones). */
const RIAN: AqServer = { ceiling: new RyCeiling(), month: new Date(NOW).toISOString().slice(0, 7), currency: "USD" }; RIAN.ceiling.spend(RIAN.month, 41_250);
let AQ = new LiveQuality(), AQV = newAqView(); const TOLD: { answer: string; reason: string }[] = [];
const qlook = (): AqLook => ({ ...plook(), country: look().country, person: (id) => STAFF.staff.find((x) => x.person === id)?.name ?? id, day: look().day });
function quality(k: Stage): LiveQuality {
  const D2 = new LiveQuality(), bad = k === "scores_got_worse", tot = (answers: number, solved: number, handed: number, said: number, read: number, wrong: number, rated: number, happy: number): AqTotals => ({ answers, solved, handed, said, read, wrong, rated, happy });
  D2.services = [{ id: "queue", now: tot(4_200, 3_360, 630, 21, 84, 1, 610, 561), before: tot(4_000, 3_160, 640, 24, 80, 1, 590, 536) }, { id: "stock", now: tot(2_600, bad ? 1_690 : 1_898, bad ? 754 : 572, 18, 52, bad ? 3 : 1, 380, 323), before: tot(2_500, 1_800, 575, 20, 50, 1, 360, 306) },
    { id: "selling", now: tot(6_100, 5_063, 793, 30, 122, 2, 900, 819), before: tot(5_900, 4_838, 826, 35, 118, 2, 880, 792) }, { id: "betting", now: tot(41, 30, 8, 0, 9, 0, 6, 5), before: tot(38, 27, 9, 1, 8, 0, 5, 4) }];
  D2.languages = [{ id: "en", now: tot(7_400, 6_068, 1_036, 37, 148, 2, 1_100, 1_001), before: tot(7_100, 5_751, 1_065, 42, 142, 2, 1_080, 972) }, { id: "sw", now: tot(3_300, 2_541, 594, 26, 66, 1, 500, 445), before: tot(3_150, 2_394, 599, 28, 63, 1, 480, 422) }, { id: "rw", now: tot(180, 101, 60, 6, 24, 1, 30, 23), before: tot(160, 88, 56, 6, 20, 1, 26, 20) }];
  D2.skills = { queue: { runs: 1_240, accepted: 1_203, wrong: 4 }, selling: { runs: 3_020, accepted: 2_930, wrong: 9 }, stock: { runs: 312, accepted: 301, wrong: 1 } };
  D2.answers = [["queue", "aq_x_q1", "aq_x_a1"], ["selling", "aq_x_q2", "aq_x_a2"], ["stock", "aq_x_q3", "aq_x_a3"]].map(([service = "", q = "", a = ""], n) => ({ id: `a${n + 1}`, service, language: S.lang, title: t(q), question: t(q), sentences: [t(a)], read: "" }));
  if (k === "answer_could_harm") D2.read("assist_staff", "a3", "unsafe");
  if (k === "switched_off") { D2.switches.off("theo", "assist_staff", "stock", t("aq_x_why"), NOW - HOUR); D2.switches.off("mina", "assist_lead", "language:rw", t("aq_x_why2"), NOW - 5 * HOUR); }
  return D2;
}
/** The average of solved support cases (ts/src/supportauto.ts ratings(); a sample here). */
let CASES: { n: number; average100: number } | null = null;
const look = (): CcLook => ({ t, esc, lang: C.locale(), service: (id) => ideasService(id).name, title: (i) => i.title,
  day: (at) => new Intl.DateTimeFormat(C.locale(), { day: "numeric", month: "short", timeZone: "UTC" }).format(at),
  country: (code) => { try { return new Intl.DisplayNames([S.lang], { type: "region" }).of(code) ?? code; } catch { return code; } } });

/** LynkCheck's review desk (samples; services/check_desk.py in real use). */
const AT = Math.floor(NOW / 60_000), CHECK_STAGE: Partial<Record<Stage, string>> = { next_check: "sami", check_open: "sami", check_training: "lin", checks_board: "ada" };
let CD = new CheckDesk({}), CDV = newCrView();
const LESSONS: readonly CrTraining[] = [{ topic: "connected", service: "lynkid", signs: { same_device: 4 }, outcome: "fine" }, { topic: "fake", service: "lynkfiles", signs: { reported: 9, many_scans: 3_000 }, outcome: "not_fine" }, { topic: "result", service: "lynkid", signs: { says_wrong: 1 }, outcome: "fine" }, { topic: "issuer", service: "lynkacademy", signs: { new_issuer: 1 }, outcome: "fine" }];
const clook = (): CrLook => ({ ...plook(), service: (id) => nameById(id.replace(/^lynk/, "")) ?? id, person: qlook().person, when: (m) => new Intl.DateTimeFormat(C.locale(), { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(m * 60_000) });
function checks(k: Stage): CheckDesk {
  const d = new CheckDesk({ ada: "check_lead", sami: "check_reviewer", lin: "check_reviewer", eva: "check_reviewer", ola: "owner" }, () => true);
  for (const p of ["ada", "sami", "eva"]) for (let n = 0; n < 10; n++) d.train(p, true); if (k === "checks_board") for (let n = 0; n < 10; n++) d.train("lin", true); else for (let n = 0; n < 6; n++) d.train("lin", n !== 2);
  const one = (who: string, o: "fine" | "not_fine"): void => { const [id] = d.next(who, AT); if (id) d.decide(who, id, o, o === "fine" ? "match" : "no_match", "ok", ["both", "source", "shared", "registry"], AT); };
  if (k === "checks_board") { for (let n = 0; n < 12; n++) d.open(`d${n}`, "fake", "lynkfiles", { reported: 1 }, AT - 60); for (let n = 0; n < 12; n++) one("sami", "fine"); for (let n = 0; n < 12; n++) one("eva", n === 5 ? "not_fine" : "fine"); one("ada", "not_fine"); }
  d.open("c1", "connected", "lynkid", { same_device: 40, new_sim: 6 }, AT - 3_500); d.open("c2", "result_sensitive", "lynkid", { says_wrong: 1 }, AT - 900); d.open("c3", "fake", "lynkfiles", { reported: 4, many_scans: 3_000 }, AT - 200);
  d.open("c4", "issuer", "lynkacademy", { new_issuer: 1 }, AT - 100); d.open("c5", "not_me", "lynkhr", { not_started: 1 }, AT - (k === "checks_board" ? 1_500 : 30));
  if (k === "check_open") d.next("sami", AT); return d;
}
/** LynkCheck's fairness file, regulators' views and yearly report (samples; services/check_trust.py in real use). */
const TRUST_STAGE: Partial<Record<Stage, string>> = { fairness: "femi", regulator_view: "lea", report_draft: "ada", report_public: "ada" };
let TR: CtvData = { file: new FairnessFile("", []), views: new RegulatorViews(), reports: new CheckReports(), cases: [] }, TRV = newCtvView();
const trlook = (): CtvLook => ({ t, esc, lang: C.locale(), country: look().country, countries: DATA.packOrder, language: plook().language, service: clook().service, group: () => "people", topic: (x) => t(crTopicWord(x)), reason: (x) => t(crReasonWord(x)) });
function trust(k: Stage): CtvData {
  const row = (by: CtRow["by"], group: string, all: number, passed: number, not_passed: number, look: number, asked: number, changed: number): CtRow => ({ kind: "account.identity", by, group, all, passed, not_passed, look, left: all - passed - not_passed - look, asked, changed });
  const d: CtvData = { file: new FairnessFile("2026-Q4", [row("way", "phone", 9_200, 8_300, 420, 180, 60, 9), row("way", "basic", 1_100, 610, 230, 40, 30, 5), row("way", "desk", 74, 66, 4, 1, 2, 0), row("language", "en", 4_900, 4_440, 200, 100, 40, 5), row("language", "sw", 3_300, 2_890, 180, 70, 30, 6), row("language", "rw", 2_174, 1_646, 274, 51, 22, 9)]), views: new RegulatorViews(), reports: new CheckReports(), cases: [] };
  const one = (id: string, topic: string, service: string, ago: number, outcome: string, reason: string): CtCase => ({ id, topic, service, country: "RW", at: AT - ago * 1440 - 900, closed: AT - ago * 1440, outcome, changed: false, looks: [{ reason }] });
  d.cases = [one("C-1048", "result", "lynkhr", 40, "fine", "match"), one("C-1077", "fake", "lynkfiles", 21, "not_fine", "copied"), one("C-1102", "connected", "lynkid", 6, "fine", "shared")];
  d.views.ask("legal_reviewer", "ola", "view-1", t("ctv_body_hint"), "LODOC-4820-5137-3967", "RW", ["result", "fake", "connected"], Math.floor(AT / 1440) - 365, Math.floor(AT / 1440), 7);
  if (k !== "regulator_view") d.views.approve("legal_reviewer", "lea", "view-1", AT - 1440);
  const x: CtYear = { checks: { people: { passed: 41_200, not_passed: 2_310, look: 640 }, businesses: { passed: 5_120, not_passed: 402, look: 88 }, documents: { passed: 18_900, not_passed: 1_204, look: 3 } }, wrong: { asked: 212, changed: 31, in_time: 205 }, stolen: 9, authority: { RW: { received: 7, answered: 5, refused: 2 }, KE: { received: 3, answered: 1, refused: 2 } }, fairness: { looked: 6, mended: 4 } };
  // the first report comes in January 2027: until then the page shows a sample of it
  if (k === "report_public") d.reports.public.push({ report: ctReport(2026, x), edition: 1, reason: "", day: Math.floor(AT / 1440) }); else d.reports.drafts[2026] = { report: ctReport(2026, x), edition: 1, reason: "", yes: [] };
  return d;
}
/** Names and pictures people reported (samples; services/look_review.py in real use). The picture is drawn here from the design tokens. */
const LOOK_STAGE: Partial<Record<Stage, string>> = { picture_reported: "sami", name_reported: "sami", another_look: "eva", looks_waiting: "ada" };
let LK = new LookDesk({}), LKV = newLrvView();
function samplePicture(): string {
  const c = document.createElement("canvas"); c.width = c.height = 480; const g = c.getContext("2d"); if (!g) return "";
  const k = tokens.light; g.fillStyle = k["accent-booking"]; g.fillRect(0, 0, 480, 480); g.fillStyle = k["accent-exchange"]; g.beginPath(); g.arc(240, 210, 130, 0, Math.PI * 2); g.fill();
  g.fillStyle = k["bg-surface"]; g.fillRect(60, 372, 360, 60); g.fillStyle = k["text-primary"]; g.font = "700 40px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("-50%", 240, 404); return c.toDataURL("image/png");
}
const seen = (id: string): LrvSeen => (id.startsWith("name:") ? { name: "Kivu Bank", username: "kivu.bank.help", earlier: ["Eric K", "Kivu Bank Team"] } : { of: "product_photo", src: samplePicture(), found: ["text"] });
const lklook = (): LrvLook => ({ t, esc, lang: C.locale(), when: clook().when, seen });
function looks(k: Stage): LookDesk {
  const d = new LookDesk({ ada: "check_lead", sami: "check_reviewer", lin: "check_reviewer", eva: "check_reviewer", ola: "owner" });
  if (k !== "name_reported") d.tell("P-3301", "picture", "asked", AT - 700, "", "m1"), d.tell("P-3301", "picture", "copies", AT - 600, "z", "m1");
  d.tell("name:p7", "name", "copies", AT - 300, "a", "p7"); d.tell("name:p7", "name", "copies", AT - 200, "b", "p7"); d.tell("P-3318", "picture", "not_theirs", AT - 100, "c", "m2");
  if (k === "another_look") { d.next("sami", AT - 60); d.decide("sami", "P-3301", "not_fine", "rules", "ok", AT - 50); d.again("P-3301", "m1", AT - 3_000); }
  if (k === "another_look") for (const id of ["name:p7", "P-3318"]) d.drop(id);
  const who = LOOK_STAGE[k]; if (who && who !== "ada") d.next(who, AT); return d;
}
/** Senders that reports held (samples; services/chat_world.py sender_cases in real use). */
const SENDER_STAGE: Partial<Record<Stage, string>> = { sender_held: "sami", sender_again: "eva" };
let SD = senders("sender_held"), SDV = newSdeView();
function senders(k: Stage): SdeDoor {
  const row = (sender: string, days: number, sent: number, reports: number, linked: number, new_people_a_day: number | null, asks_again = false): SdeCase => ({ sender, days, sent, reports, linked, new_people_a_day, asks_again, decided_by: asks_again ? "sami" : null });
  let all = k === "sender_again" ? [row("city.taxi", 60, 900, 21, 1, 2000, true), row("prize.club", 3, 400, 12, 2, 50)] : [row("prize.club", 3, 400, 12, 2, 50), row("city.taxi", 60, 900, 21, 1, 2000)];
  const done = (id: string): boolean => { all = all.filter((x) => x.sender !== id); return true; };
  return { cases: () => all, decide: done, hear: (id, staff) => all.find((x) => x.sender === id)?.decided_by !== staff && done(id) };
}
/** Legal requests and names seen with a yes (samples; services/legal_desk.py in real use). */
const LEGAL_STAGE: Partial<Record<Stage, string>> = { legal_new: "lea", legal_second: "ola", legal_answer: "lea", legal_name: "lea" };
let LG: LdvData = { requests: new LegalRequests(), names: new LegalNames() }, LGV = newLdvView();
const lglook = (): LdvLook => ({ t, esc, lang: C.locale(), country: look().country, countries: DATA.packOrder, when: clook().when, name: () => "Grace Uwase", answer: () => ({ username: "grace.k", opened: look().day(NOW - 400 * DAYMS), country: look().country("RW"), display_names: "Grace", contact: "grace@example.com", legal_name: "Grace Uwase" }) });
function legal(k: Stage): LdvData {
  const d: LdvData = { requests: new LegalRequests(), names: new LegalNames() }, r = d.requests, L1 = "legal_reviewer", who = "LOID-4821-9035-7715", court = t("ldv_body_hint");
  if (k === "legal_name") { d.names.ask(L1, "lea", "name-1", "LOCASE-1001", who, "papers_differ", AT - 300); d.names.says("name-1", who, true, AT - 200); d.names.ask(L1, "lea", "name-2", "LOCASE-1002", "LOID-1100-2200-3302", "payout_name", AT - 60); return d; }
  r.open(L1, "lea", "legal-1", court, "RW", "LODOC-4820-5137-3967", "court_order", who, ["username", "opened", "legal_name", "activity"], AT - 1_500);
  if (k !== "legal_new") { r.confirm(L1, "legal-1", "official_number"); r.propose(L1, "lea", "legal-1", ["username", "opened", "legal_name"], "", t("ldv_words_hint"), 30); }
  if (k === "legal_answer") r.approve("owner", "ola", "legal-1", AT - 60); else r.open(L1, "lea", "legal-2", court, "KE", "LODOC-4820-5137-3967", "life_in_danger", who, ["contact"], AT - 40), r.confirm(L1, "legal-2", "in_person");
  return d;
}
/** The review desk for Continue with LynkOmni (samples; identity/elsewhere_more.py desk and reported in real use). */
let SI = new SignInDesk([]), SIV = newSiView(); const SIGNIN_STAGE: Partial<Record<Stage, string>> = { apps_waiting: "max", app_open: "max", app_reported: "max", app_stopped: "max" };
/** Adverts waiting for a person, clicks to look at and invoices (samples; services/ad_sales.py in real use). */
const AD_STAGE: Partial<Record<Stage, string>> = { advert_waiting: "tia", advert_new_words: "tia", advert_photo: "tia", advert_video: "tia", odd_clicks: "ola", link_changed: "ola", words_to_look_at: "tia", platform_changed: "tia", country_to_stop: "ola", adverts_board: "tia" };
const ADV_NAME: Readonly<Record<string, string>> = { "ad-shop": "Kivu Beds", "ad-bakery": "Imena Bakery", "ad-money": "Quick Gains" };
let ADV: AsvData = { desk: new AdSalesDesk({}), odd: [] }, ADVV = newAsvView();
const advlook = (): AsvLook => ({ t, esc, lang: C.locale(), money: (c) => new Intl.NumberFormat(C.locale(), { style: "currency", currency: "USD" }).format(c / 100), day: (d) => look().day(d * DAYMS), when: clook().when, name: (id) => ADV_NAME[id] ?? id, country: look().country, language: plook().language });
function adverts(k: Stage): AsvData {
  const d = new AdSalesDesk({ una: "ad-bakery", kim: "ad-shop", max: "ad-money", tia: "staff", ola: "staff", rafa: "staff" }), day = Math.floor(AT / 1440), lands = { RW: { index: 100, blocked: [], allowed: [], on: true }, KE: { index: 100, blocked: [], allowed: [], on: true } };
  const put = (id: string, who: string, word: string, ago: number, more: Partial<AdPlan> = {}): void => { d.draft(who, id, { name: id, stream: "listings", how: "cpc", places: ["shop_search_sponsored"], countries: ["RW"], category: "food", licensed: [], price: 12, day: 500, total: 5_000, start: day, end: day + 13, words: { [S.lang]: word }, managed: false, ...more }); d.send(who, id, lands, AT - ago); };
  put("ad1", "una", t("asv_x_bread"), 1_300); d.look("tia", "ad1", "approved", "", "", AT - 1_200);
  if (k === "advert_new_words") { d.words("una", "ad1", { [S.lang]: `${t("asv_x_bread")}!!` }, AT - 60); return { desk: d, odd: [] }; }
  // a sample photo: LynkOmni's own drawing, never a stock picture
  const pic = { type: "webp", w: 1600, h: 1600, bytes: 90_000, alt: t("asv_x_alt"), crop: {}, src: `data:image/svg+xml,${encodeURIComponent(DATA.adPhoto as unknown as string)}` }, media = { format: "photo" as const, files: [pic], cover: null, cut: [0, 0] as [number, number], quiet: false, captions: [], products: [] };
  if (k === "advert_photo") { put("ad3", "kim", t("asv_x_beds"), 200, { stream: "places", how: "cpm", places: ["discover_listing"], price: 200, media: { ...media, files: [{ ...pic, asked: true }] } }); return { desk: d, odd: [], seen: { ad3: ["copied", "alike"] } }; }
  if (k === "advert_video") { put("ad3", "kim", t("asv_x_beds"), 200, { stream: "screens", how: "cpm", places: ["dscreen_signage"], price: 300, media: { ...media, format: "video", cover: { ...pic, w: 1920, h: 1920 }, cut: [2_000, 12_500], quiet: true, files: [{ type: "mp4", w: 1920, h: 1080, bytes: 6_000_000, alt: t("asv_x_alt"), crop: {}, ms: 21_000, codec: "h264", sound: true }] } }); return { desk: d, odd: [] }; }
  if (k === "advert_waiting") put("ad2", "max", `${t("asv_x_money")} +250 788 000 000`, 400, { stream: "till", how: "cpm", places: ["pos_idle"], price: 100, countries: ["RW", "KE"] }), put("ad3", "kim", t("asv_x_beds"), 200);
  if (k === "adverts_board") { put("ad3", "kim", t("asv_x_beds"), 900); d.look("rafa", "ad3", "approved", "", "", AT - 800); d.close_month("ad-shop", "a", { ad3: 1_860 }, AT - 25 * 1440); d.close_month("ad-bakery", "a", { ad1: 2_496 }, AT - 5 * 1440); d.close_month("ad-bakery", "b", { ad1: 2_424 }, AT - 60); }
  if (k === "link_changed") return { desk: d, odd: [], links: [{ campaign: "out1", advertiser: "ad-money", text: t("asv_x_beds"), was: "beds.example/offers", now: "prizes.example/win-now" }, { campaign: "out2", advertiser: "ad-bakery", text: t("asv_x_bread"), was: "bakery.example/bread", now: "bakery.example/fresh-bread" }] };
  return { desk: d, odd: k === "odd_clicks" ? [{ ad: "ad1", sign: "burst", shop: "s1", device: "d1", clicks: ["c1", "c2", "c3", "c4", "c5", "c6"] }, { ad: "ad1", sign: "rate", shop: "s2", device: "", clicks: Array.from({ length: 24 }, (_, n) => `e${n}`) }] : [] };
}
/** The service switches (samples; core/switches.py in real use). Nothing here reaches a real service. */
const SWITCH_STAGE: Partial<Record<Stage, string>> = { switches: "rui", switch_asked: "yan", switch_emergency: "rui", switch_unconfirmed: "yan", switch_opening: "rui", switch_all_off: "rui", switch_log: "rui" };
const SW_LANDS = (): [string, string][] => DATA.packOrder.filter((c) => !DATA.packs[c]?.sample).map((c): [string, string] => [c, look().country(c)]).sort((a, b) => a[1].localeCompare(b[1], S.lang === "xx-rtl" ? "ar" : S.lang === "xx" ? "en" : S.lang));
const swLook = (): SxLook => ({ t, esc, icon: (id) => icon(id), lang: C.locale(), now: () => AT, me: () => GATE.me()?.person ?? "", who: qlook().person, time: (m) => clook().when(m), minutes: (n) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: n % 60 ? "minute" : "hour", unitDisplay: "long" }).format(n % 60 ? n : n / 60),
  num: (n) => new Intl.NumberFormat(C.locale()).format(n), running: () => ({ payments: 3, deliveries: 2 }), countries: SW_LANDS(), joined: (id) => SWITCH_JOINED[id] ?? [], mark: (id) => icon(`product-${id}` in DATA.icons ? `product-${id}` : "ui-grid") });
const swMade = (): SwitchView => new SwitchView(new LiveSwitches({ rui: "status_lead", yan: "engineer_on_call", ola: "owner" }, STATUS_SERVICES.map((x) => x.id)), swLook);
let SWV = swMade();
/** A switch is a crucial action: the shared step-up card asks who it is once more (sample: any password). */
const wySample = (k: number): number => randomBelow(k), WY = waysStart(Math.floor(Date.now() / 1000), wySample);
const wyLook = (): WaysLook => ({ lang: S.lang, t, icon: (id) => icon(id), when: () => "", num: (n) => new Intl.NumberFormat(C.locale()).format(Number(n)), btn: { primary: "primary", secondary: "secondary" }, phoneField: () => "", emailField: () => "", codeField: (id, label) => codeFieldHtml({ t, lang: S.lang }, { id, label, value: "" }) });
function switches(k: Stage): SwitchView {
  const x = swMade(), X = x.X, why = t("sw_why_hint"), off = (what: string, at: number, to = "off"): void => { X.switch({ by: "rui", what, to, why, minutes: 60 }, at); X.answer(what, "yan", true, at + 2); };
  if (k === "switch_asked") { X.switch({ by: "rui", what: "chat", to: "look", why, minutes: 60 }, AT - 4); x.open = "chat"; }
  if (k === "switch_emergency" || k === "switch_unconfirmed") { X.switch({ by: "rui", what: "files", to: "off", why, minutes: 30, emergency: true }, AT - (k === "switch_emergency" ? 5 : 20)); x.open = "files"; }
  if (k === "switch_opening" || k === "switch_log") { off("booking", AT - 40, "look"); X.open("booking", "rui", "staff", AT - 6, true); if (k === "switch_log") x.tab = "log"; else x.open = "booking"; }
  if (k === "switch_all_off") { off("everything", AT - 12); x.open = "everything"; }
  return x;
}
/** Ads on other companies' platforms (samples; services/ad_fair.py, ad_watch.py and ad_stop.py in real use). */
let ADT = new AdtDesk(), ADTV = newAdtView();
const adtlook = (): AdtLook => ({ t, esc, lang: C.locale(), name: (id) => ADV_NAME[id] ?? id, country: look().country, person: qlook().person, today: () => Math.floor(NOW / DAYMS) });
function elsewhere(k: Stage): AdtDesk {
  return new AdtDesk(k === "words_to_look_at" ? [{ n: 1, maker: "una", shop: "ad-bakery", seems: "homes", words: [t("asv_x_bread"), t("adt_words_hint")] }] : [], k === "platform_changed" ? [{ n: 1, platform: "X", kind: "choice", id: "fans", what: "gone", ads: 14 }, { n: 2, platform: "TikTok", kind: "format", id: "cards", word: "adp_cards", what: "new", ads: 0 }] : [], k === "country_to_stop" ? [{ n: 1, land: "KE", on: true, by: "tia", why: t("adt_stop_hint") }] : [], DATA.packOrder);
}
/** LynkFAQ's staff desk: writing, checking and publishing help articles (samples; the same articles the help pages show). */
const HELP_STAGE: Partial<Record<Stage, string>> = { articles_board: "ines", article_sent_back: "zoe", article_new: "zoe", article_second_yes: "kofi", article_ready: "ines", article_old: "zoe" };
let HD = new HelpDesk({}, {}), HDV = newHdView();
const hdlook = (): HdLook => ({ t, esc, lang: C.locale(), words: S.lang, service: (id) => nameById(id) ?? id, person: qlook().person, day: (d) => look().day(Date.parse(`${d}T00:00:00Z`)) });
function helpSample(k: Stage): HelpDesk {
  const d = new HelpDesk(Object.fromEntries(STAFF.staff.map((p) => [p.person, p.role])), {}), ago = (n: number): number => NOW - n * DAYMS;
  const put = (id: string, kind: HlpKind, service: string, n: number): void => { d.write("zoe", { id, kind, service, audience: "everyone", title: t(`hd_a_${id}_t`), summary: t(`hd_a_${id}_s`), body: [t(`hd_a_${id}_b1`)] }, ago(n)); d.submit("zoe", id, ago(n - 1)); };
  put("offline", "how_to", "pos", 403); d.approve("ines", "offline", ago(401)); d.publish("ines", "offline", ago(400));
  put("report", "safety", "safety", 86); d.approve("ines", "report", ago(84)); d.approve("kofi", "report", ago(82)); d.publish("ines", "report", ago(80));
  put("lite", "how_to", "", 40); d.approve("ines", "lite", ago(38)); d.publish("ines", "lite", ago(37));
  put("money", "money", "", 3); d.approve("ines", "money", ago(1));
  put("names", "names", "", 2); if (k === "article_ready") d.approve("kofi", "names", ago(1)); else d.sendBack("ines", "names", t("hd_note_hint"), ago(1));
  const at = (n: number): { account: string; signedIn: boolean; businessStaff: boolean; partner: boolean; staff: boolean } => ({ account: `r${n}`, signedIn: true, businessStaff: false, partner: false, staff: false }), day = new Date(NOW).toISOString().slice(0, 10);
  for (let n = 0; n < 12; n++) d.help.helpful(at(n), "lite", n >= 7, n < 5 ? "hard_to_follow" : "did_not_work", day);
  for (let n = 0; n < 11; n++) d.help.search(at(n), t("aq_s_shifts"), day, S.lang); for (let n = 0; n < 6; n++) d.help.search(at(n), t("aq_s_orders"), day, S.lang);
  return d;
}
/** LynkStatus's staff desk: what people read on the public status page, sent only from here (samples). */
const STATUS_STAGE: Partial<Record<Stage, string>> = { trouble_seen: "yan", trouble_new: "yan", trouble_open: "yan", trouble_over: "rui", work_planned: "yan" };
let SKD = new StatusDesk(new LiveStatus({}, 0)), SKV = newSkView();
const sdlook = (): SkLook => ({ t, esc, lang: C.locale(), service: (id) => nameById(id) ?? id, person: qlook().person, when: clook().when, country: look().country, countries: DATA.packOrder.filter((c) => c !== "XX") });
function troubles(k: Stage): StatusDesk {
  const S2 = new LiveStatus({ rui: "status_lead", yan: "engineer_on_call", probe: "signal" }, AT - 30 * 1440), d = new StatusDesk(S2);
  if (k === "trouble_seen") S2.suggest("probe", { kind: "messages_late", state: "slow", services: ["chat", "support"], countries: [], partner: "", at: AT - 6 });
  if (k === "trouble_open" || k === "trouble_over") {
    const r = S2.suggest("yan", { kind: "sign_in", state: "down", services: ["pos", "acc"], countries: ["RW", "KE"], partner: "", at: AT - 130 }), id = r.id ?? ""; S2.confirm("yan", id, AT - 126); d.note("yan", id, t("sk_note_hint"), AT - 120); S2.update("yan", id, "identified", AT - 45);
    if (k === "trouble_over") S2.update("yan", id, "resolved", AT - 20); else SKV.open = id;
  }
  S2.plan("rui", { services: ["files"], countries: [], from: AT + 3 * 1440, to: AT + 3 * 1440 + 120 }, AT - 60); return d;
}
/** LynkSafety's staff desk (samples). Nobody who reported is ever shown. */
/** LynkMedix's staff side (ts/src/healthdesk.ts): samples only, no real place and never a patient. */
const HEALTH_STAGE: Partial<Record<Stage, string>> = { health_licences: "rae", health_second_yes: "hal", health_reports: "rae", health_report_answer: "rae", health_file: "cat", health_plus: "hal" }, HEALTH_VERSION = "1.0";
let HZD = new HealthDesk({}, () => 0), HZV = newHzvView();
const hzlook = (): HzvLook => ({ t, esc, lang: C.locale(), person: qlook().person, country: (code) => { try { return new Intl.DisplayNames([S.lang], { type: "region" }).of(code) ?? code; } catch { return code; } }, day: (d) => C.date(Date.parse(`${d}T12:00:00Z`)), when: clook().when });
function healthSample(k: Stage): HealthDesk {
  const d = new HealthDesk({ hal: "health_lead", rae: "health_reviewer", lee: "health_reviewer", cat: "safety_officer", ola: "owner" }, () => AT), day = (n: number): string => new Date((AT + n * 1440) * 60_000).toISOString().slice(0, 10), all = ["in_register", "same_name", "same_work", "same_day"] as const, land = C.pack().sample ? "RW" : C.pack().code; HZV = newHzvView();
  const put = (org: string, name: string, kind: "clinic" | "pharmacy" | "insurer" | "supplier", n: number, controlled: string | null = null): string => d.send({ org, name, kind, country: land, ref: `H-${1040 + n}`, authority: "health.example", to: day(n), controlled }).id ?? "", ok = (id: string): void => { d.check("lee", id, all, "health.example"); d.approve("hal", id); };
  ok(put("p1", "Hill House", "clinic", 300)); ok(put("p2", "Harbour", "insurer", 200)); const wait = put("p3", "Riverside", "pharmacy", 420, day(420)); put("p4", "Northern", "supplier", 150);
  if (k === "health_second_yes") { d.check("rae", wait, all, "health.example"); HZV.open = wait; }
  const line = d.line("lee", { what: t("hz_k_wrong_person"), before: [5, 3], after: [5, 1], did: t("hz_x_did"), test: "MED-32" }).id ?? d.line("hal", { what: t("hz_k_wrong_person"), before: [5, 3], after: [5, 1], did: t("hz_x_did"), test: "MED-32" }).id!; d.passed(line, HEALTH_VERSION); const lost = d.line("hal", { what: t("hz_k_result_lost"), before: [4, 3], after: [4, 1], did: t("hz_x_cause"), test: "MED-07" }).id!; d.passed(lost, HEALTH_VERSION);
  if (k === "health_reports" || k === "health_report_answer") { HZV.tab = "reports"; const r = d.report({ org: "p1", kind: "screen_wrong", harm: "almost", words: t("hz_x_report") }).id!; d.report({ org: "p3", kind: "too_slow", harm: "none", words: t("hz_k_too_slow") }); if (k === "health_report_answer") { d.take("rae", r); d.switchOff("rae", "listening", r); HZV.open = r; } }
  if (k === "health_file") HZV.tab = "file"; if (k === "health_plus") { HZV.tab = "free"; d.ask("rae", { org: "p1", as: "charity", proof: "charity_register", ref: "CH-9" }); } return d;
}
const SAFETY_STAGE: Partial<Record<Stage, string>> = { safety_first: "omar", safety_decision: "omar", safety_two_people: "nia", safety_look_again: "nia", safety_year: "nia", check_saw: "omar", brand_waits: "omar", brand_new: "nia" };
let SFD = new SafetyDesk({}, () => "", () => ""), SFV = newSzView(), GCK = new GoodsCheck(SFD), GCV = newGcView();
const sflook = (): SzLook => ({ t, esc, lang: C.locale(), person: qlook().person, when: clook().when });
function safetySample(k: Stage): SafetyDesk {
  let n = 0; const bodies: SzBody[] = [{ id: "b1", name: t("sz_x_body"), reasons: ["counterfeit", "scam", "illegal"], until: AT + 200 * 1440, stopped: false }];
  const d = new SafetyDesk({ nia: "safety_lead", omar: "safety_staff", lee: "safety_staff" }, () => `LORPT-SAMPLE-${++n}`, () => "LOLST-", bodies);
  const one = (label: string, kind: SaThing, reason: SaReason, text: string, ago: number, who = `p${n}`): string => { const x = { target: { kind, ref: `LOLST-SAMPLE-${label.length}-${n}`, label, owner: "shop1", lang: S.lang }, reason, text, at: AT - ago }, r = who === "body" ? d.bodyReport("b1", x) : d.live.report({ ...x, reporter: who }); return d.live.reports.find((y) => y.id === r.id)!.case; };
  const bag = t("sz_x_item"), facts = t("sz_x_facts");
  if (k === "safety_year") for (let i = 0; i < 14; i++) { const at = AT - 400 * 1440 + i * 90, c = d.live.find(d.live.report({ reporter: `y${i}`, target: { kind: "offer", ref: `LOLST-SAMPLE-Y${i}`, label: bag, owner: `s${i}`, lang: "" }, reason: i % 2 ? "counterfeit" : "untrue", text: "", at }).id ? d.live.cases.at(-1)!.id : "")!; d.live.take("omar", c.id, at + 60); d.decide("omar", c.id, { decision: i < 6 ? "no_action" : "remove", rule: c.reason, facts: i < 6 ? "" : facts }, at + 60 * (i + 2)); if (i >= 6) d.live.second("lee", c.id, true, at + 60 * (i + 2)); }
  if (k === "safety_first") one(t("asv_x_beds"), "message", "threat", "", 30);
  const c = one(bag, "offer", "counterfeit", t("sz_x_wrote"), 600, "body"); one(t("asv_x_bread"), "advert", "untrue", "", 300);
  if (k === "safety_decision") { d.live.take("omar", c, AT - 20); SFV.open = c; SFV.decision = "remove"; }
  if (k === "safety_two_people") { d.live.take("omar", c, AT - 60); d.decide("omar", c, { decision: "close_account", rule: "counterfeit", facts }, AT - 30); SFV.open = c; }
  if (k === "safety_look_again") { d.live.take("omar", c, AT - 500); d.decide("omar", c, { decision: "remove", rule: "counterfeit", facts }, AT - 400); d.live.second("lee", c, true, AT - 390); d.live.appeal("shop1", c, t("sz_x_say"), AT - 90); }
  if (k === "safety_year") d.draft("nia", new Date(NOW - 400 * DAYMS).getUTCFullYear(), AT);
  d.triage(AT); GCK = new GoodsCheck(d); GCV = newGcView(); const brand = "Amara", proof = "LODOC-SAMPLE-1";
  const b = GCK.addBrand("nia", { name: brand, words: [], sellers: ["amara.shop"], proof, days: 365 }, AT - 9 * 1440).id!; if (k !== "brand_waits") GCK.approveBrand("omar", b);
  if (k === "brand_new") GCV.open = true;
  if (k === "check_saw") { const x: GcOffer = { id: "LOLST-SAMPLE-90", shop: "shop9", handle: "night.market", name: `${brand}: ${bag}`, text: "", category: "fashion", price: 1, currency: "", code: "0", picture: "p", at: AT, live: true, lang: S.lang }; const near = [5, 6, 7, 8, 9].map((price, i): GcOffer => ({ ...x, id: `LOLST-SAMPLE-8${i}`, shop: `o${i}`, handle: "amara.shop", price, at: AT - 1440 })); SFV.open = GCK.run([x, ...near], AT)[0] ?? ""; }
  return d;
}
const ASSIST_STAGE: Partial<Record<Stage, true>> = { answers_to_read: true, answer_could_harm: true, scores_got_worse: true, switched_off: true };
/** Sample ideas and ratings up to a stage, made by the engine's own steps. */
function stage(k: Stage): void {
  S.stage = k; D = team(); Object.assign(V, newCcView(V.me)); CASES = null; DATA2 = totals(k); SWV = switches(k); SI = new SignInDesk(siSample(t("si_x_why"), t("si_x_stop"))); SIV = newSiView(); SIV.open = k === "app_open" ? "wait/night-bus" : k === "app_reported" ? "rep/prize-club" : k === "app_stopped" ? "off/fast-gifts" : "";
  PART = k in HEALTH_STAGE ? "medix" : k in SWITCH_STAGE ? "switches" : k === "layouts_earned" || k === "layouts_differ" ? "layouts" : k in SAFETY_STAGE ? "safety" : k in HELP_STAGE ? "articles" : k in STATUS_STAGE ? "status" : k in SIGNIN_STAGE ? "apps" : k === "names" ? "names" : k === "searches" ? "finds" : k === "saver" ? "saver" : k === "all_is_fine" || k === "something_fell" ? "health" : k in ASSIST_STAGE ? "assist" : k in CHECK_STAGE ? "checks" : k in LEGAL_STAGE ? "legal" : k in AD_STAGE ? "adverts" : k in LOOK_STAGE ? "looks" : k in SENDER_STAGE ? "senders" : k in TRUST_STAGE ? "trust" : "feedback"; AQ = quality(k); CD = checks(k); CDV = newCrView(); LG = legal(k); LGV = newLdvView(); ADV = adverts(k); ADVV = newAsvView(); ADT = elsewhere(k); ADTV = newAdtView(); LK = looks(k); LKV = newLrvView(); TR = trust(k); TRV = newCtvView(); AQV = newAqView(DATA.packOrder); if (k === "nothing_yet") { DATA2 = { names: [], finds: [], rows: [], min: 5 }; return; }
  CASES = { n: 38, average100: 442 };
  SKV = newSkView(); SKD = troubles(k); if (k === "trouble_new") SKV.form = { ...skTemplate("payments_waiting"), services: ["pos"] };
  HZD = healthSample(k); SFV = newSzView(); SFD = safetySample(k); SD = senders(k); SDV = newSdeView(); HD = helpSample(k); HDV = newHdView(); HDV.open = k === "article_sent_back" || k === "article_ready" ? "names" : k === "article_second_yes" ? "money" : k === "article_old" ? "offline" : "";
  if (k === "article_new") HDV.edit = { id: "", kind: "how_to", audience: "everyone", service: "", title: "", summary: "", rest: "" };
  const idea = (key: string, service: string, kind: IdKind, country: string, daysAgo: number, votes: number, path: IdStatus[] = [], check = false): string => {
    const at = NOW - daysAgo * DAYMS, r = D.suggest(`p-${key}`, { kind, service, title: t(key), text: "", lang: S.lang, country, public: true }, at), id = r.ok && "id" in r.value ? r.value.id : "";
    if (check) return id;
    D.moderate("ben", id, true, at + HOUR); for (let n = 1; n < votes; n++) D.get(id)!.votes.add(`v-${key}-${n}`);
    path.forEach((to, j) => D.setStatus("noor", id, to, { note: t("fk_note_sample"), version: to === "done" ? "0.286.0" : undefined }, at + (j + 2) * HOUR)); return id;
  };
  const split = idea("fk_s1", "lynkpos", "idea", "RW", 2, 1, [], true); idea("cc_x_split", "lynkpos", "missing", "KE", 1, 1, [], true);
  idea("fk_s2", "lynkinv", "missing", "KE", 5, 27); const chats = idea("fk_s3", "lynkchat", "hard_to_use", "NG", 6, 63, ["planned", "in_progress"]); idea("fk_s4", "lynkacc", "idea", "GH", 20, 12, ["planned"]);
  D.tag("noor", chats, "many_asked");
  const lands = ["RW", "KE", "GB", "RW", "IN"], drop = k === "rating_drop";
  for (let w = 0; w < 8; w++) for (let n = 0; n < 10; n++) for (const [service, base] of [["lynkpos", drop && w === 0 ? 3 : 4], ["lynkinv", 4]] as const)
    D.rate(`r-${service}-${w}-${n}`, service, Math.min(5, base + (n % 3 === 0 ? 1 : 0) - (n % 7 === 6 ? 1 : 0)), { service, country: lands[n % 5], plan: n % 2 ? "plus" : "pro", device_kind: n % 2 ? "phone" : "tablet", language: n % 2 ? "en" : "sw", app_version: w === 0 ? "0.286.0" : "0.285.1" }, NOW - w * 7 * DAYMS - (n + 1) * HOUR);
  for (let n = 0; n < 20; n++) D.recommend(`y-${n}`, n < 11 ? 9 + (n % 2) : n < 16 ? 8 : 5, NOW - (n + 1) * DAYMS);
  if (k === "many_reports") for (let n = 0; n < 23; n++) D.rate(`m-${n}`, "lynkpos", 1, { service: "lynkpos" }, NOW - n * 60_000);
  if (k === "idea_open") V.open = split;
  if (k === "idea_done") { V.which = "in_progress"; V.open = chats; V.to = "done"; }
  if (k === "ratings" || k === "rating_drop") { V.tab = "ratings"; V.service = "lynkpos"; }
  if (k === "week" && ccMayWeek(D, V.me)) V.tab = "week";
  ccLoad(D, V, NOW);
}
function signedIn(): void { const p = GATE.me()?.person ?? "noor"; if (p !== V.me) { V.me = p; stage(S.stage); } }

let SW_SEEN = 0;
function act(a: string): void {
  if (GATE.act(a)) return;
  const sl = cpSaverAct(SVL, a); if (sl) { SVL = sl; draw(); return; }
  const p = cpAct(role(), a); if (p) { PART = p; V.msg = null; draw(); return; }
  if (PART === "assist" && !GATE.limited && qualityAct(AQ, AQV, qlook(), GATE.me()?.person ?? "", role(), S.online, NOW, a, (answer, reason) => { TOLD.push({ answer, reason }); LOG.emit("assist.answer_read", { answer, verdict: reason }, "server"); }, RIAN)) { if (/^aq:o/.test(a) && AQV.msg?.level === "success") LOG.emit("assist.switched", { on: a.startsWith("aq:on") }, "server"); draw(); return; }
  if (PART === "checks" && !GATE.limited && checkDeskAct(CD, CDV, t, GATE.me()?.person ?? "", S.online, AT, LESSONS, a)) { if (a === "crv:decide" && CDV.msg?.level === "success") LOG.emit("check.desk_decided", {}, "server"); draw(); return; }
  if (PART === "legal" && !GATE.limited && legalDeskAct(LG, LGV, t, { person: GATE.me()?.person ?? "", role: role() }, S.online, AT, a, (type, payload) => LOG.emit(type, payload, "server"))) { draw(); return; }
  if (PART === "adverts" && !GATE.limited && (role() === "owner" || role() === "ads_reviewer") && adStaffAct(ADT, ADTV, adtlook(), GATE.me()?.person ?? "", S.online, a, (type, payload) => LOG.emit(type, payload, "server"))) { draw(); return; }
  if (PART === "adverts" && !GATE.limited && adSalesAct(ADV, ADVV, t, GATE.me()?.person ?? "", role(), S.online, AT, a, (type, payload) => LOG.emit(type, payload, "server"))) { draw(); return; }
  if (PART === "looks" && !GATE.limited && lookReviewAct(LK, LKV, t, GATE.me()?.person ?? "", S.online, AT, a, (type, payload) => LOG.emit(type, payload, "server"))) { draw(); return; }
  if (PART === "senders" && !GATE.limited && senderDeskAct(SD, SDV, t, GATE.me()?.person ?? "", S.online, AT, a, (type, payload) => LOG.emit(type, payload, "server"))) { draw(); return; }
  if (PART === "trust" && !GATE.limited && checkTrustAct(TR, TRV, t, { person: GATE.me()?.person ?? "", role: role() }, S.online, AT, a, (type, payload) => LOG.emit(type, payload, "server"))) { draw(); return; }
  if (PART === "articles" && !GATE.limited && helpDeskAct(HD, HDV, hdlook(), GATE.me()?.person ?? "", S.online, NOW, a, (article, did, version) => LOG.emit("help.article_moved", { article, did, version }, "server"))) { draw(); return; }
  if (PART === "status" && !GATE.limited && statusDeskAct(SKD, SKV, sdlook(), GATE.me()?.person ?? "", S.online, AT, a, (what, about) => LOG.emit("status.desk_step", { what, about }, "server"))) { draw(); return; }
  if (PART === "medix" && !GATE.limited && healthDeskAct(HZD, HZV, hzlook(), GATE.me()?.person ?? "", S.online, HEALTH_VERSION, a, (what, about) => LOG.emit("health.desk_step", { what, about }, "server"))) { draw(); return; }
  if (PART === "safety" && !GATE.limited && gcAct(GCK, GCV, sflook(), GATE.me()?.person ?? "", S.online, AT, a, (about, what) => LOG.emit("safety.brand_step", { about, what }, "server"))) { draw(); return; }
  if (PART === "safety" && !GATE.limited && safetyDeskAct(SFD, SFV, sflook(), GATE.me()?.person ?? "", S.online, AT, a, (about, what) => { LOG.emit("safety.desk_step", { about, what }, "server"); for (const x of SFD.notices()) LOG.emit("safety.told", { message: x.message, about: x.about }, "server"); })) { draw(); return; }
  if (PART === "apps" && !GATE.limited && signInDeskAct(SI, SIV, t, GATE.me()?.person ?? "", S.online, a, (type, app) => LOG.emit(type, { app_id: app }, "server"))) { draw(); return; }
  if (a.startsWith("wy:") && PART === "switches" && !GATE.limited) { WY.now = Math.floor(Date.now() / 1000); WY.online = S.online; const r = waysAct(WY, a, wySample); if (r.go === "switch" && S.online) { WY.step = null; const p = SWV.pending; act(p); } else { if (!WY.step) SWV.pending = ""; draw(); } return; }
  if (PART === "switches" && !GATE.limited && SWV.act(a)) {
    if (SWV.pending) { stepUpOpen(WY, "service_switch", "go:switch"); draw(); document.querySelector("#screen .hub-main")?.scrollTo(0, 0); return; }
    const l = SWV.X.log.at(-1); if (l && SWV.X.log.length !== SW_SEEN) LOG.emit(`switch.${l.act}`, { what: l.what, to: l.to, countries: l.countries }, "server"); SW_SEEN = SWV.X.log.length; draw(); if (/^sx:(open|tab|shut)/.test(a)) document.querySelector("#screen .hub-main")?.scrollTo(0, 0); return; }
  if (PART === "layouts" && !GATE.limited && earnAct(EV, TODAY, a)) { draw(); return; }
  const n = D.events.length;
  if (!ccDeskAct(D, V, t, S.online, NOW, a)) return;
  for (const e of D.events.slice(n)) LOG.emit(e.type, { idea: e.ref, ...(e.to ? { to: e.to } : {}) }, "server");
  draw();
}
function screen(): string {
  const head = `<header class="hub-head">${brandMark(DATA.brand.places, "web-header", S.dark, "hub-logo", 110)}<strong>${esc(t("title"))}</strong></header>`;
  if (!GATE.open) return `${head}<main class="hub-main">${GATE.view("dk-gate dk-scroll")}</main>`;
  const wrap = (body: string): string => `${head}<main class="hub-main" id="main" tabindex="-1">${GATE.whoRow()}<div data-wait-area data-shape="list" class="cc-desk">${body}</div></main>`;
  if (GATE.limited) return wrap(ccDeskHtml(QUIET, look(), newCcView("ben"), NOW, null));
  signedIn(); { const mine = cpParts(role()); if (!mine.includes(PART)) PART = mine[0] ?? "feedback"; }
  const L = plook(); return wrap(`${cpBarHtml(L, role(), PART)}${PART === "switches" ? (SWV.pending && WY.step ? `<div class="sx">${stepUpHtml(wyLook(), WY)}</div>` : SWV.html()) : PART === "names" ? cpNamesHtml(L, DATA2) : PART === "finds" ? cpFindsHtml(L, DATA2) : PART === "health" ? cpHealthHtml(L, DATA2) : PART === "saver" ? cpSaverHtml(L, DATA2, SVL) : PART === "layouts" ? earnHtml({ t, esc, lang: C.locale(), country: look().country }, earned(S.stage), EV) : PART === "medix" ? healthDeskHtml(HZD, hzlook(), HZV, GATE.me()?.person ?? "", AT, HEALTH_VERSION) : PART === "safety" ? safetyDeskHtml(SFD, sflook(), SFV, GATE.me()?.person ?? "", AT, (id) => gcSignsHtml(GCK, sflook(), id), gcBrandsHtml(GCK, sflook(), GCV, GATE.me()?.person ?? "", AT)) : PART === "status" ? statusDeskHtml(SKD, sdlook(), SKV, GATE.me()?.person ?? "", AT) : PART === "articles" ? helpDeskHtml(HD, hdlook(), HDV, GATE.me()?.person ?? "", NOW) : PART === "apps" ? signInDeskHtml(SI, { t, esc, lang: C.locale(), person: qlook().person }, SIV, GATE.me()?.person ?? "") : PART === "checks" ? checkDeskHtml(CD, clook(), CDV, GATE.me()?.person ?? "", role(), AT, LESSONS) : PART === "senders" ? senderDeskHtml(SD, { t, esc, lang: C.locale() }, SDV, GATE.me()?.person ?? "", AT) : PART === "legal" ? legalDeskHtml(lglook(), LG, LGV, GATE.me()?.person ?? "", role(), AT) : PART === "adverts" ? adSalesHtml(ADV, advlook(), ADVV, GATE.me()?.person ?? "", role(), AT) + (GATE.limited ? "" : adStaffHtml(ADT, adtlook(), ADTV, GATE.me()?.person ?? "")) : PART === "looks" ? lookReviewHtml(LK, lklook(), LKV, GATE.me()?.person ?? "", role(), AT) : PART === "trust" ? checkTrustHtml(trlook(), TR, TRV, role(), AT) : PART === "assist" ? qualityDeskHtml(AQ, qlook(), AQV, GATE.me()?.person ?? "", role(), RIAN) : ccDeskHtml(D, look(), V, NOW, CASES)}`);
}
function draw(): void {
  const el = $("#screen"); DM.apply(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const keep = document.querySelector<HTMLElement>("#screen .hub-main")?.scrollTop ?? 0;
  el.innerHTML = `<div class="bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${navButtons()}<span class="url">${icon("ui-lock")}<span>staff.lynkomni.com${place()}</span></span></div>${screen()}`;
  const m = el.querySelector<HTMLElement>(".hub-main"); if (m) m.scrollTop = keep;
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://staff.lynkomni.com${place()}`;
  wireNotices(el); wireCodes(el, { t, lang: S.lang }); pageWaiting(WAIT, { online: S.online, firstOpen: S.firstOpen }, el, t, draw);
  TRAIL?.seen(); BAR?.();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang"], S, W, C) + deviceChoiceHtml(DM, t) + turnFixedHtml(t, "turn_fixed_laptop") + hardwareNoneHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); GATE.open = false; draw(); return; }
    // a part that belongs to one role asks for that person's PIN; any other page asks for Noor's again
    const whose = (x: string): string => (x === "saver" || x === "all_is_fine" || x.startsWith("layouts_") || x === "something_fell" ? "ola" : x in SWITCH_STAGE ? SWITCH_STAGE[x as Stage]! : x in ASSIST_STAGE ? "mina" : CHECK_STAGE[x as Stage] ?? SIGNIN_STAGE[x as Stage] ?? HELP_STAGE[x as Stage] ?? SAFETY_STAGE[x as Stage] ?? HEALTH_STAGE[x as Stage] ?? STATUS_STAGE[x as Stage] ?? TRUST_STAGE[x as Stage] ?? LOOK_STAGE[x as Stage] ?? SENDER_STAGE[x as Stage] ?? LEGAL_STAGE[x as Stage] ?? AD_STAGE[x as Stage] ?? "noor"), swap = k !== "signed_in" && whose(k) !== (GATE.me()?.person ?? GATE.who) && (whose(k) !== "noor" || whose(S.stage) !== "noor"); if (swap) GATE.lockNow();
    if (k !== "signed_in") stage(k as Stage);
    if (swap) { GATE.open = false; GATE.who = whose(k); }
    GATE.goAfterPin(() => draw()); draw();                                            // the PIN is never skipped
  });
}
/** Back and Forward (NAVIGATION UPDATE 102): the open page or idea is a step of the one address. A staff Lock clears the trail. */
const place = (): string => "/control-center";
type Place = { part: CwPart; tab: typeof V.tab; open: string; article: string };
let TRAIL: ScreenTrail<Place> | null = null;
let BAR: (() => void) | null = null;
const navButtons = (): string => `<span class="navbtns">${(["back", "forward", "reload"] as const).map((w) => `<button type="button" class="navb${w === "forward" ? " fwd" : ""}" id="${w === "back" ? "hBack" : w === "forward" ? "hFwd" : "hReload"}" data-hist="${w}" aria-label="${esc(t(`key_${w}`))}" title="${esc(t(`key_${w}`))}"${w === "back" && !TRAIL?.canBack() ? " disabled" : w === "forward" && !TRAIL?.canForward() ? " disabled" : ""}>${icon(w === "reload" ? "ui-sync" : "ui-arrow-left")}</button>`).join("")}</span>`;
function startTrail(): void {
  TRAIL = new ScreenTrail<Place>(HISTORY_RULES, {
    address: () => (GATE.open && !GATE.limited ? `${place()}?step=${PART === "articles" && HDV.open ? HDV.open : PART !== "feedback" ? PART : V.tab === "ideas" ? V.open || "ideas" : V.tab}` : ""),
    snapshot: () => ({ part: PART, tab: V.tab, open: V.open, article: HDV.open }),
    restore: (c) => { V.open = c.open; V.tab = c.tab; PART = c.part; HDV.open = c.article; HDV.edit = null; HDV.msg = null; V.msg = null; ccLoad(D, V, NOW); draw(); },
    view: () => ({ scroll: document.querySelector<HTMLElement>("#screen .hub-main")?.scrollTop ?? 0 }),
  }, { device: "computer", keys: true, guard: new LeaveGuard(HISTORY_RULES, () => document.getElementById("screen"), (k) => t(k)) });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  BAR();
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; stage("ideas_to_check"); panel(); draw(); startTrail();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"]; if (k?.startsWith("wy:")) { waysInput(WY, k, i.value, i.checked); waysTyped(document, WY, k, t); return; } if (k?.startsWith("sx:")) { SWV.input(k, i.value, i.checked); return; } if (k && gcInput(GCV, k, i.value)) return; if (k && (i.tagName === "INPUT" || i.tagName === "TEXTAREA") && helpDeskInput(HD, HDV, GATE.me()?.person ?? "", NOW, k, i.value) === "typed") return; if (k && i.tagName !== "SELECT" && healthDeskInput(HZV, k, i.value) === "typed") return; if (k && i.tagName !== "SELECT" && safetyDeskInput(SFV, k, i.value) === "typed") return; if (k && i.tagName !== "SELECT" && statusDeskInput(SKV, k, i.value) === "typed") return; if (k && i.tagName === "INPUT" && !signInDeskInput(SIV, k, i.value) && !qualityInput(AQV, k, i.value) && !lookReviewInput(LKV, k, i.value) && !legalDeskInput(LGV, k, i.value, i.checked) && !adSalesInput(ADVV, k, i.value) && !adStaffInput(ADTV, k, i.value) && !checkDeskInput(CDV, k, i.value, i.checked) && !checkTrustInput(TRV, k, i.value)) ccDeskInput(D, V, NOW, k, i.value); });
  document.addEventListener("keydown", (e) => { GATE.key(e); });
  document.addEventListener("change", (e) => { const i = e.target as HTMLSelectElement, k = i.dataset?.["in"]; if (k && i.tagName === "SELECT" && healthDeskInput(HZV, k, i.value) === "chosen") { draw(); return; } if (k && i.tagName === "SELECT" && safetyDeskInput(SFV, k, i.value) === "chosen") { draw(); return; } if (k && i.tagName === "SELECT" && statusDeskInput(SKV, k, i.value) === "chosen") { draw(); return; } if (k && i.tagName === "SELECT" && helpDeskInput(HD, HDV, GATE.me()?.person ?? "", NOW, k, i.value, (article) => LOG.emit("help.article_moved", { article, did: "given" }, "server")) === "chosen") { draw(); return; } if (k && i.tagName === "SELECT" && !checkTrustInput(TRV, k, i.value) && !legalDeskInput(LGV, k, i.value) && (adStaffInput(ADTV, k, i.value) || adSalesInput(ADVV, k, i.value) || lookReviewInput(LKV, k, i.value) || qualityInput(AQV, k, i.value) || checkDeskInput(CDV, k, i.value) || ccDeskInput(D, V, NOW, k, i.value)) === "chosen") draw(); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["ctl"] === "version") { DM.version = el.value === "touch" ? "touch" : "non_touch"; panel(); draw(); return; } const lang = S.lang; if (panelChange(el as unknown as HTMLSelectElement, S, DATA)) panel(); if (S.lang !== lang) stage(S.stage); draw(); });
  window.setInterval(() => { if (GATE.tick()) draw(); }, 1000);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 1180);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
